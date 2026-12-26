/**
 * Post-login gates (round R20, S-01; R27 extends the administrator rule).
 *
 * After a session exists, some accounts still owe a step before the rest of
 * the API is usable:
 *   privacy_consent — has not agreed to the CURRENT privacy notice version;
 *   totp_enroll     — administrator account with NEITHER an authenticator
 *                     binding NOR a passkey, while at least one method is
 *                     available on this server (R27 D279: identifier and
 *                     pending shape unchanged, only the rule moved — a
 *                     configured TOTP key or an available passkey suffices).
 *
 * The pending list is derived from the account document on every request and
 * never stored, so sessions that already existed at deploy time are gated the
 * same way as fresh ones without being destroyed or rewritten.
 *
 * Since R27 pendingGates is async: whether passkeys are available reads the
 * effective site address. `passkeyReady` is a function returning a boolean or
 * a Promise and is called ONLY when the account is an administrator with no
 * authenticator binding and no passkey — and only when the TOTP key is not
 * configured (short-circuit). Every other request adds zero reads.
 */
import { PRIVACY_NOTICE_VERSION } from './privacyNotices.js';
import { isTotpReady } from './totpCrypto.js';

export const AUTH_GATE = Object.freeze({
    PRIVACY_CONSENT: 'privacy_consent',
    TOTP_ENROLL: 'totp_enroll',
});

const DEFAULT_PASSKEY_READY = () => false;

function hasAnyPasskey(userDoc) {
    return Array.isArray(userDoc?.passkeys) && userDoc.passkeys.length > 0;
}

/**
 * Ordered list of steps the account still owes; empty when it can proceed.
 * Returns a Promise<Array> — every caller awaits it (R27 D36 / S-01 API §3.5).
 */
export async function pendingGates(
    userDoc,
    { totpReady = isTotpReady(), passkeyReady = DEFAULT_PASSKEY_READY } = {},
) {
    if (!userDoc) {
        return [];
    }
    const gates = [];
    if (userDoc.privacy?.version !== PRIVACY_NOTICE_VERSION) {
        gates.push(AUTH_GATE.PRIVACY_CONSENT);
    }
    if (userDoc.role === 'admin' && userDoc.totp?.enabled !== true && !hasAnyPasskey(userDoc)) {
        // At least one method must be usable for the requirement to apply;
        // with both unavailable the administrator is not locked out (same
        // stance as the pre-R27 keyless server). Short-circuit: a configured
        // TOTP key decides without reading the site address.
        const passkeysUsable = totpReady ? true : Boolean(await passkeyReady());
        if (passkeysUsable) {
            gates.push(AUTH_GATE.TOTP_ENROLL);
        }
    }
    return gates;
}

// Paths are relative to the /api mount point. Everything else is gated.
// (a) What an account needs to COMPLETE the steps it owes.
const GATE_EXEMPT = [
    ['POST', /^\/auth\/logout$/],
    ['GET', /^\/auth\/me$/],
    ['GET', /^\/auth\/totp\/status$/],
    ['GET', /^\/privacy\/notices\/current$/],
    ['POST', /^\/privacy\/consent\/accept$/],
    // (b) Pre-login endpoints never act on the caller's session. Gating them
    //     would only turn a repeated sign-in from a browser that still holds
    //     a gated session into a baffling 403; whatever session they produce
    //     is gated exactly the same.
    ['GET', /^\/auth\/status$/],
    ['POST', /^\/auth\/login$/],
    ['POST', /^\/auth\/register$/],
    ['POST', /^\/auth\/totp\/verify$/],
    ['POST', /^\/auth\/totp\/recover$/],
    // (R23) The two password-recovery endpoints act on a token, never on the
    // caller's session — same (b) group as the other pre-login endpoints. The
    // email-binding REQUEST endpoint is deliberately NOT listed: it is a
    // signed-in feature and stays gated, so a binding request can never carry
    // an IP before the consent step is done (R23 D103).
    ['POST', /^\/auth\/password\/request-reset$/],
    ['POST', /^\/auth\/password\/reset$/],
    // (R24 D29) EMAIL-VERIFY became single-factor — any browser may open the
    // link. It acts on the account the TOKEN belongs to, never on the
    // caller's session, exactly like the password reset above; the 24 h
    // single-use high-entropy token is the whole proof. The request endpoint
    // (with its password proof) keeps its gate.
    ['POST', /^\/auth\/email\/verify$/],
    // (R26, P-08) The two anonymous brand reads: the gate pages themselves
    // and the app shell around them show the site brand, so a session that
    // still owes a step keeps getting these public reads. The brand ADMIN
    // endpoints (/admin/site-branding/*) stay gated like every admin write.
    ['GET', /^\/site\/branding\/current$/],
    ['GET', /^\/site\/branding\/logo$/],
    // (R27, D35/D277) The four anonymous passkey endpoints in the pre-login
    // group: they act on a credential or a ticket, never on the caller's
    // session. The signed-in passkey list / rename / remove are settings-page
    // operations and stay gated; setup / confirm are in the group below.
    ['POST', /^\/auth\/passkey\/request-login$/],
    ['POST', /^\/auth\/passkey\/login$/],
    ['POST', /^\/auth\/passkey\/request-verify$/],
    ['POST', /^\/auth\/passkey\/verify$/],
];

// The steps have a fixed order, and enrolment comes second: a binding
// recorded before the consent step could not carry its IP. These open only
// once the account no longer owes the consent step.
const GATE_EXEMPT_AFTER_CONSENT = [
    ['POST', /^\/auth\/totp\/setup$/],
    ['POST', /^\/auth\/totp\/confirm$/],
    // (R27, D35) The forced-enrolment page's second path: a passkey can only
    // be registered after the account confirmed the current notice, so every
    // `passkey_added` event carries a consent basis for its IP.
    ['POST', /^\/auth\/passkey\/setup$/],
    ['POST', /^\/auth\/passkey\/confirm$/],
];

export const GATE_REQUIRED_CODE = 'GATE_REQUIRED';

export function createEnforceGates({
    derive = pendingGates,
    totpReady = isTotpReady,
    passkeyReady = DEFAULT_PASSKEY_READY,
} = {}) {
    return async function enforceGates(req, res, next) {
        try {
            // No session → nothing to gate; the route's own auth decides.
            if (!req.authUser) {
                next();
                return;
            }
            const gates = await derive(req.authUser, { totpReady: totpReady(), passkeyReady });
            const matches = ([method, pattern]) => req.method === method && pattern.test(req.path);
            const owesConsent = gates.includes(AUTH_GATE.PRIVACY_CONSENT);
            if (gates.length === 0
                || GATE_EXEMPT.some(matches)
                || (!owesConsent && GATE_EXEMPT_AFTER_CONSENT.some(matches))) {
                next();
                return;
            }
            res.status(403).json({
                success: false,
                code: GATE_REQUIRED_CODE,
                message: 'Additional steps are required before continuing',
                gates,
            });
        } catch (error) {
            next(error);
        }
    };
}
