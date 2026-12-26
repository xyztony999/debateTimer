/**
 * Passkey endpoints (R27, module S-01-08, S-01 API v1.5 §4.4).
 *
 * Nine three-segment endpoints, mounted by createAuthRouter under
 * `/api/auth/passkey`:
 *   anonymous, pre-login (gate-exempt (b) group; shared per-IP limiter):
 *     POST /request-login   PASSKEY-LOGIN-OPTIONS
 *     POST /login           PASSKEY-LOGIN
 *     POST /request-verify  PASSKEY-VERIFY-OPTIONS (needs a pre-login ticket)
 *     POST /verify          PASSKEY-VERIFY
 *   signed in, gate-exempt after privacy consent (forced-enrolment second path):
 *     POST /setup           PASSKEY-SETUP   (password proof unless recent sign-in)
 *     POST /confirm         PASSKEY-CONFIRM
 *   signed in, gated (settings page):
 *     GET  /list            PASSKEY-LIST
 *     POST /rename          PASSKEY-RENAME
 *     POST /remove          PASSKEY-REMOVE  (always needs the password)
 *
 * Two rules run through everything here:
 *   - availability first: every endpoint answers 503 PASSKEY_UNAVAILABLE before
 *     touching any data when resolvePasskey() is not ready (I23);
 *   - passwordless login must not leak whether a credential belongs to an
 *     account: an unknown credential runs the same verification computation
 *     against a fixed placeholder key and answers the same uniform 401 — no
 *     code, no attemptsRemaining, no audit event, no failure count (D41/D311).
 *
 * The WebAuthn cryptography lives behind the injectable adapter
 * (server/lib/webauthn.js) created per request from the resolved rpId/origin;
 * this file only maps adapter result codes to the documented HTTP answers and
 * never logs library error text (it echoes authenticator data).
 */
import { Router } from 'express';
import { verifyPassword } from '../lib/password.js';
import { CONSENT, consentOf, createAuditRecorder } from '../lib/auditLog.js';
import { BRAND_NAME } from '../lib/mailTemplates.js';
import { CHALLENGE_PURPOSE } from '../lib/passkeyChallenges.js';
import { PASSKEY_UNAVAILABLE_MESSAGE } from '../lib/passkeyRp.js';
import {
    addPasskey,
    findByCredentialId,
    listPasskeys,
    normalizePasskeyName,
    passkeyCount,
    removePasskey,
    renamePasskey,
    touchPasskey,
    MAX_PASSKEYS_PER_USER,
} from '../lib/passkeyStore.js';
import {
    createWebAuthn,
    PASSKEY_PLACEHOLDER_CREDENTIAL,
    userHandleFromAccountId,
    WebAuthnVerificationError,
    WEBAUTHN_ERROR_CODES,
} from '../lib/webauthn.js';

const RECENT_PASSWORD_WINDOW_MS = 600_000;

// Documented messages (S-01 API v1.5 §3.4).
const CHALLENGE_INVALID_MESSAGE = 'The passkey request has expired, please try again';
const VERIFICATION_FAILED_MESSAGE = 'Passkey verification failed, please try again or use another device';
const TAKEN_MESSAGE = 'This passkey is already added';
const LIMIT_REACHED_MESSAGE = 'You can add at most 5 passkeys. Remove one to add another.';
const NAME_INVALID_MESSAGE = 'Passkey name must be 1–64 characters';
const NOT_FOUND_MESSAGE = 'Passkey not found';
const TICKET_INVALID_MESSAGE = 'Verification session expired or invalid';
const PASSWORD_REQUIRED_ADD_MESSAGE = 'Password is required to add a passkey';
const PASSWORD_REQUIRED_REMOVE_MESSAGE = 'Password is required to remove a passkey';
const PASSWORD_INCORRECT_MESSAGE = 'Password is incorrect';
const LAST_METHOD_MESSAGE = 'Administrators need two-factor verification or a passkey. '
    + 'Add another passkey or turn on two-factor verification before removing this one.';
// Passwordless login: one uniform answer for unknown credential, failed
// verification, counter regression, concurrent miss and account-level limited.
const LOGIN_FAILED_MESSAGE = 'Passkey verification failed';
const ACCOUNT_DISABLED_MESSAGE = 'Account is disabled';
const TOO_MANY_ATTEMPTS_MESSAGE = 'Too many verification attempts, please try again later';

function fail(res, status, message, extra = {}) {
    return res.status(status).json({ success: false, message, ...extra });
}

// The challenge the browser signed lives in clientDataJSON (base64url JSON).
// Failure to read it is treated exactly like an unknown challenge.
function readClientChallenge(clientDataJSON) {
    if (typeof clientDataJSON !== 'string' || clientDataJSON.length === 0) {
        return null;
    }
    try {
        const parsed = JSON.parse(Buffer.from(clientDataJSON, 'base64url').toString('utf8'));
        return typeof parsed?.challenge === 'string' && parsed.challenge.length > 0
            ? parsed.challenge
            : null;
    } catch {
        return null;
    }
}

function isObject(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
}

// `{ assertion }` / `{ registration }` bodies must at least carry a string id
// and a response object; anything else is CHALLENGE_INVALID (shape step).
function hasCredentialShape(value) {
    return isObject(value)
        && typeof value.id === 'string' && value.id.length > 0
        && isObject(value.response);
}

function hasRegistrationShape(value) {
    return isObject(value) && isObject(value.response);
}

export function createPasskeyRouter({
    users,
    auditLogs,
    requireAuth,
    tickets,
    challenges,
    attemptLimiter,
    totpAttemptLimiter,
    rateLimit,
    resolvePasskey,
    webAuthnFactory = createWebAuthn,
    signIn,
}) {
    const router = Router();
    const audit = createAuditRecorder(auditLogs);

    function withErrors(route, handler) {
        return async (req, res) => {
            try {
                await handler(req, res);
            } catch (error) {
                // Adapter errors carry a fixed message only; library text is
                // never attached or logged (I27).
                console.error(route, error);
                if (!res.headersSent) {
                    res.status(500).json({ success: false, message: error.message });
                }
            }
        };
    }

    // Availability gate: 503 before anything else; returns the resolved rp
    // (with rpId/origin) or null after answering.
    async function requireReady(res) {
        const rp = await resolvePasskey();
        if (!rp?.ready) {
            fail(res, 503, PASSKEY_UNAVAILABLE_MESSAGE, { code: 'PASSKEY_UNAVAILABLE' });
            return null;
        }
        return rp;
    }

    function adapterFor(rp) {
        return webAuthnFactory({ rpId: rp.rpId, origin: rp.origin });
    }

    function tooManyAttempts(res, retryAfterSec) {
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(429).json({ success: false, message: TOO_MANY_ATTEMPTS_MESSAGE });
    }

    // "The password was proven recently": a session created within the last
    // ten minutes. Since R27 sessions can come from passkey sign-in too and
    // that sign-in already verified the person (S-01 PRD §13 G-8 default).
    function hasRecentPasswordProof(req) {
        const createdAt = req.sessionCreatedAt;
        if (createdAt instanceof Date && Date.now() - createdAt.getTime() <= RECENT_PASSWORD_WINDOW_MS) {
            return true;
        }
        if (typeof createdAt === 'number' && Date.now() - createdAt <= RECENT_PASSWORD_WINDOW_MS) {
            return true;
        }
        return false;
    }

    function passkeyListResponse(res, userDoc) {
        res.setHeader('Cache-Control', 'no-store');
        res.json({ success: true, data: listPasskeys(userDoc) });
    }

    async function freshUser(userId) {
        return users.findOne({ _id: userId });
    }

    // Resolves a pre-login ticket for the passkey second-factor path. The
    // ticket is NOT consumed here. A disabled account is deliberately let
    // through so PASSKEY-VERIFY can answer 403 after the assertion verifies
    // (the narrow window where the account was disabled after the password
    // step); an account whose authenticator binding is gone is not.
    async function userForTicket(req, res) {
        const ticket = req.body?.ticket;
        const userId = tickets.peek(ticket);
        if (!userId) {
            fail(res, 400, TICKET_INVALID_MESSAGE, { code: 'TICKET_INVALID' });
            return null;
        }
        const user = await users.findOne({ _id: userId });
        if (!user || user.totp?.enabled !== true) {
            tickets.revoke(ticket);
            fail(res, 400, TICKET_INVALID_MESSAGE, { code: 'TICKET_INVALID' });
            return null;
        }
        return user;
    }

    // ---------------------------------------------------------------- anonymous

    router.post('/request-login', rateLimit, withErrors('POST /api/auth/passkey/request-login', async (req, res) => {
        const rp = await requireReady(res);
        if (!rp) {
            return;
        }
        const { challenge, expiresIn } = challenges.issue(CHALLENGE_PURPOSE.LOGIN, null);
        const adapter = adapterFor(rp);
        const publicKey = adapter.authenticationOptions({ challenge, allowIds: [] });
        res.setHeader('Cache-Control', 'no-store');
        res.json({ success: true, data: { publicKey, expiresIn } });
    }));

    router.post('/login', rateLimit, withErrors('POST /api/auth/passkey/login', async (req, res) => {
        const rp = await requireReady(res);
        if (!rp) {
            return;
        }
        const assertion = req.body?.assertion;
        if (!hasCredentialShape(assertion)) {
            fail(res, 400, CHALLENGE_INVALID_MESSAGE, { code: 'CHALLENGE_INVALID' });
            return;
        }
        const challenge = readClientChallenge(assertion.response.clientDataJSON);
        if (!challenge || !challenges.consume(challenge, CHALLENGE_PURPOSE.LOGIN, null)) {
            fail(res, 400, CHALLENGE_INVALID_MESSAGE, { code: 'CHALLENGE_INVALID' });
            return;
        }
        const adapter = adapterFor(rp);

        // Credential id → account (index seek). Unknown credentials still run
        // the same verification against a fixed placeholder key and then fail
        // with the same uniform answer: no audit, no failure count.
        const found = await findByCredentialId(users, assertion.id);
        if (!found) {
            try {
                await adapter.verifyAuthentication(
                    assertion,
                    {
                        id: assertion.id,
                        publicKey: PASSKEY_PLACEHOLDER_CREDENTIAL.publicKey,
                        algorithm: PASSKEY_PLACEHOLDER_CREDENTIAL.algorithm,
                        counter: 0,
                    },
                    challenge,
                );
            } catch {
                // Expected to fail; either way the answer below is identical.
            }
            fail(res, 401, LOGIN_FAILED_MESSAGE);
            return;
        }
        const user = found;
        const passkey = found.passkey;
        const accountKey = String(user._id);

        // Account-level brake: answered exactly like a verification failure
        // (never 429 here — that would reveal the credential belongs to an
        // account). Checked before verification on purpose (documented
        // timing exception, S-01 API v1.5 PASSKEY-LOGIN step 5).
        if (attemptLimiter.isBlocked(accountKey).blocked) {
            fail(res, 401, LOGIN_FAILED_MESSAGE);
            return;
        }

        const storedCounter = Number.isInteger(passkey.counter) && passkey.counter >= 0 ? passkey.counter : 0;
        let verification;
        try {
            verification = await adapter.verifyAuthentication(
                assertion,
                {
                    id: passkey.id,
                    publicKey: passkey.publicKey,
                    algorithm: passkey.algorithm,
                    counter: storedCounter,
                },
                challenge,
                { expectedUserHandle: userHandleFromAccountId(user._id) },
            );
        } catch (error) {
            const reason = error instanceof WebAuthnVerificationError
                && error.code === WEBAUTHN_ERROR_CODES.COUNTER_REGRESSION
                ? 'counter_regression'
                : 'verification_failed';
            await audit.record({
                type: 'passkey_login_failed',
                result: 'failure',
                consent: CONSENT.ANONYMOUS_ATTEMPT,
                req,
                actorUserId: null,
                subjectUserId: user._id,
                detail: { reason },
            });
            attemptLimiter.recordFailure(accountKey);
            fail(res, 401, LOGIN_FAILED_MESSAGE);
            return;
        }

        if (user.disabled) {
            await audit.record({
                type: 'passkey_login_failed',
                result: 'failure',
                consent: consentOf(user),
                req,
                actorUserId: user._id,
                subjectUserId: user._id,
                detail: { reason: 'account_disabled' },
            });
            res.status(403).json({ success: false, message: ACCOUNT_DISABLED_MESSAGE });
            return;
        }

        const touched = await touchPasskey(
            users,
            user._id,
            passkey.id,
            storedCounter,
            verification.counter,
            Date.now(),
        );
        if (touched !== 1) {
            // A concurrent request used the same credential first. The
            // signature was valid — not a failure: no audit, no count.
            fail(res, 401, LOGIN_FAILED_MESSAGE);
            return;
        }

        attemptLimiter.reset(accountKey);
        totpAttemptLimiter?.reset(accountKey);
        await audit.record({
            type: 'passkey_login_succeeded',
            result: 'success',
            consent: consentOf(user),
            req,
            actorUserId: user._id,
            subjectUserId: user._id,
            detail: { path: 'passwordless' },
        });
        await signIn(req, res, user, { method: 'passkey' });
    }));

    router.post('/request-verify', rateLimit, withErrors('POST /api/auth/passkey/request-verify', async (req, res) => {
        const rp = await requireReady(res);
        if (!rp) {
            return;
        }
        const user = await userForTicket(req, res);
        if (!user) {
            return;
        }
        const { challenge, expiresIn } = challenges.issue(CHALLENGE_PURPOSE.SECOND, user._id);
        const adapter = adapterFor(rp);
        const allowIds = Array.isArray(user.passkeys) ? user.passkeys.map((entry) => entry.id) : [];
        const publicKey = adapter.authenticationOptions({ challenge, allowIds });
        res.setHeader('Cache-Control', 'no-store');
        res.json({ success: true, data: { publicKey, expiresIn } });
    }));

    router.post('/verify', rateLimit, withErrors('POST /api/auth/passkey/verify', async (req, res) => {
        const rp = await requireReady(res);
        if (!rp) {
            return;
        }
        const user = await userForTicket(req, res);
        if (!user) {
            return;
        }
        const ticket = req.body?.ticket;
        const assertion = req.body?.assertion;
        if (!hasCredentialShape(assertion)) {
            fail(res, 400, CHALLENGE_INVALID_MESSAGE, { code: 'CHALLENGE_INVALID' });
            return;
        }
        const challenge = readClientChallenge(assertion.response.clientDataJSON);
        if (!challenge || !challenges.consume(challenge, CHALLENGE_PURPOSE.SECOND, user._id)) {
            fail(res, 400, CHALLENGE_INVALID_MESSAGE, { code: 'CHALLENGE_INVALID' });
            return;
        }
        const accountKey = String(user._id);

        // Account-level brake: the second-factor page answers 429 and burns
        // the ticket (same shape as the TOTP path's fifth failure).
        const blocked = attemptLimiter.isBlocked(accountKey);
        if (blocked.blocked) {
            tickets.revoke(ticket);
            tooManyAttempts(res, blocked.retryAfterSec);
            return;
        }

        const passkey = Array.isArray(user.passkeys)
            ? user.passkeys.find((entry) => entry.id === assertion.id)
            : null;
        const adapter = adapterFor(rp);
        const storedCounter = Number.isInteger(passkey?.counter) && passkey.counter >= 0
            ? passkey.counter
            : 0;

        let verification = null;
        let failureReason = 'verification_failed';
        if (!passkey) {
            failureReason = 'verification_failed';
        } else {
            try {
                verification = await adapter.verifyAuthentication(
                    assertion,
                    {
                        id: passkey.id,
                        publicKey: passkey.publicKey,
                        algorithm: passkey.algorithm,
                        counter: storedCounter,
                    },
                    challenge,
                    { expectedUserHandle: userHandleFromAccountId(user._id) },
                );
            } catch (error) {
                failureReason = error instanceof WebAuthnVerificationError
                    && error.code === WEBAUTHN_ERROR_CODES.COUNTER_REGRESSION
                    ? 'counter_regression'
                    : 'verification_failed';
            }
        }

        if (!verification) {
            await audit.record({
                type: 'passkey_login_failed',
                result: 'failure',
                consent: CONSENT.ANONYMOUS_ATTEMPT,
                req,
                actorUserId: null,
                subjectUserId: user._id,
                detail: { reason: failureReason },
            });
            const outcome = attemptLimiter.recordFailure(accountKey);
            if (outcome.blocked) {
                tickets.revoke(ticket);
                tooManyAttempts(res, outcome.retryAfterSec);
                return;
            }
            fail(res, 401, LOGIN_FAILED_MESSAGE, { data: { attemptsRemaining: outcome.remaining } });
            return;
        }

        // Disabled after the ticket was issued: checked after verification
        // (only the holder of the credential sees this) and before the
        // counter update, like passwordless login.
        if (user.disabled) {
            await audit.record({
                type: 'passkey_login_failed',
                result: 'failure',
                consent: consentOf(user),
                req,
                actorUserId: user._id,
                subjectUserId: user._id,
                detail: { reason: 'account_disabled' },
            });
            res.status(403).json({ success: false, message: ACCOUNT_DISABLED_MESSAGE });
            return;
        }

        const touched = await touchPasskey(
            users,
            user._id,
            passkey.id,
            storedCounter,
            verification.counter,
            Date.now(),
        );
        if (touched !== 1) {
            // Concurrent reuse: valid signature, not a failure — no audit, no
            // count; report the current remaining attempts unchanged.
            fail(res, 401, LOGIN_FAILED_MESSAGE, {
                data: { attemptsRemaining: attemptLimiter.remaining(accountKey) },
            });
            return;
        }

        tickets.revoke(ticket);
        attemptLimiter.reset(accountKey);
        totpAttemptLimiter?.reset(accountKey);
        await audit.record({
            type: 'passkey_login_succeeded',
            result: 'success',
            consent: consentOf(user),
            req,
            actorUserId: user._id,
            subjectUserId: user._id,
            detail: { path: 'second_factor' },
        });
        // First factor was the password, so the session-establishment event
        // records method 'password' (P-04 PRD v1.6 §5.2).
        await signIn(req, res, user, { method: 'password' });
    }));

    // ---------------------------------------------------------------- signed in

    router.get('/list', requireAuth, withErrors('GET /api/auth/passkey/list', async (req, res) => {
        const user = req.authUser;
        if (!user) {
            fail(res, 401, 'Authentication required');
            return;
        }
        const rp = await requireReady(res);
        if (!rp) {
            return;
        }
        passkeyListResponse(res, user);
    }));

    router.post('/setup', requireAuth, withErrors('POST /api/auth/passkey/setup', async (req, res) => {
        const user = req.authUser;
        if (!user) {
            fail(res, 401, 'Authentication required');
            return;
        }
        const rp = await requireReady(res);
        if (!rp) {
            return;
        }
        // Password proof (same rule as TOTP-SETUP / rebind): a session born
        // within ten minutes needs no password; otherwise the current one.
        if (!hasRecentPasswordProof(req)) {
            const password = req.body?.password;
            if (typeof password !== 'string' || password.length === 0) {
                fail(res, 400, PASSWORD_REQUIRED_ADD_MESSAGE, { code: 'PASSWORD_REQUIRED' });
                return;
            }
            if (!(await verifyPassword(password, user.passwordHash))) {
                fail(res, 400, PASSWORD_INCORRECT_MESSAGE);
                return;
            }
        }
        if (passkeyCount(user) >= MAX_PASSKEYS_PER_USER) {
            fail(res, 400, LIMIT_REACHED_MESSAGE, { code: 'PASSKEY_LIMIT_REACHED' });
            return;
        }
        // Optional name pre-check (PASSKEY-CONFIRM validates the final name).
        if (req.body?.name !== undefined && normalizePasskeyName(req.body.name) === null) {
            fail(res, 400, NAME_INVALID_MESSAGE, { code: 'PASSKEY_NAME_INVALID' });
            return;
        }

        const { challenge, expiresIn } = challenges.issue(CHALLENGE_PURPOSE.REGISTER, user._id);
        const adapter = adapterFor(rp);
        const publicKey = adapter.registrationOptions({
            challenge,
            userHandle: userHandleFromAccountId(user._id),
            username: user.username,
            rpName: rp.siteName ?? BRAND_NAME,
            excludeIds: Array.isArray(user.passkeys) ? user.passkeys.map((entry) => entry.id) : [],
        });
        res.setHeader('Cache-Control', 'no-store');
        res.json({ success: true, data: { publicKey, expiresIn } });
    }));

    router.post('/confirm', requireAuth, withErrors('POST /api/auth/passkey/confirm', async (req, res) => {
        const user = req.authUser;
        if (!user) {
            fail(res, 401, 'Authentication required');
            return;
        }
        const rp = await requireReady(res);
        if (!rp) {
            return;
        }
        const name = normalizePasskeyName(req.body?.name);
        if (name === null) {
            fail(res, 400, NAME_INVALID_MESSAGE, { code: 'PASSKEY_NAME_INVALID' });
            return;
        }
        const registration = req.body?.registration;
        if (!hasRegistrationShape(registration)) {
            fail(res, 400, CHALLENGE_INVALID_MESSAGE, { code: 'CHALLENGE_INVALID' });
            return;
        }
        const challenge = readClientChallenge(registration.response.clientDataJSON);
        if (!challenge || !challenges.consume(challenge, CHALLENGE_PURPOSE.REGISTER, user._id)) {
            fail(res, 400, CHALLENGE_INVALID_MESSAGE, { code: 'CHALLENGE_INVALID' });
            return;
        }

        const adapter = adapterFor(rp);
        let verified;
        try {
            verified = await adapter.verifyRegistration(registration, challenge);
        } catch {
            fail(res, 400, VERIFICATION_FAILED_MESSAGE, { code: 'PASSKEY_VERIFICATION_FAILED' });
            return;
        }

        // Occupancy pre-check across ALL accounts (including this one).
        const taken = await users.findOne({ 'passkeys.id': verified.id });
        if (taken) {
            fail(res, 400, TAKEN_MESSAGE, { code: 'PASSKEY_TAKEN' });
            return;
        }

        const now = Date.now();
        let modified;
        try {
            modified = await addPasskey(users, user._id, {
                id: verified.id,
                publicKey: verified.publicKey,
                algorithm: verified.algorithm,
                counter: verified.counter,
                name,
                addedAt: now,
                lastUsedAt: null,
            });
        } catch (error) {
            // Someone registered the same credential id between the pre-check
            // and the write (multikey unique index on passkeys.id).
            if (error?.code === 11000) {
                fail(res, 400, TAKEN_MESSAGE, { code: 'PASSKEY_TAKEN' });
                return;
            }
            throw error;
        }
        if (modified !== 1) {
            fail(res, 400, LIMIT_REACHED_MESSAGE, { code: 'PASSKEY_LIMIT_REACHED' });
            return;
        }

        const fresh = await freshUser(user._id);
        const remaining = fresh ? passkeyCount(fresh) : passkeyCount(user) + 1;
        await audit.record({
            type: 'passkey_added',
            result: 'success',
            consent: consentOf(user),
            req,
            actorUserId: user._id,
            subjectUserId: user._id,
            detail: { remaining },
        });
        passkeyListResponse(res, fresh ?? user);
    }));

    router.post('/rename', requireAuth, withErrors('POST /api/auth/passkey/rename', async (req, res) => {
        const user = req.authUser;
        if (!user) {
            fail(res, 401, 'Authentication required');
            return;
        }
        const rp = await requireReady(res);
        if (!rp) {
            return;
        }
        const name = normalizePasskeyName(req.body?.name);
        if (name === null) {
            fail(res, 400, NAME_INVALID_MESSAGE, { code: 'PASSKEY_NAME_INVALID' });
            return;
        }
        const id = req.body?.id;
        const existing = Array.isArray(user.passkeys)
            ? user.passkeys.find((entry) => entry.id === id)
            : null;
        if (!existing) {
            fail(res, 404, NOT_FOUND_MESSAGE, { code: 'PASSKEY_NOT_FOUND' });
            return;
        }
        if (existing.name === name) {
            // Same-name replay: nothing to write, no audit event.
            passkeyListResponse(res, user);
            return;
        }
        const modified = await renamePasskey(users, user._id, id, name);
        if (modified !== 1) {
            fail(res, 404, NOT_FOUND_MESSAGE, { code: 'PASSKEY_NOT_FOUND' });
            return;
        }
        await audit.record({
            type: 'passkey_renamed',
            result: 'success',
            consent: consentOf(user),
            req,
            actorUserId: user._id,
            subjectUserId: user._id,
            detail: { nameLength: name.length },
        });
        passkeyListResponse(res, (await freshUser(user._id)) ?? user);
    }));

    router.post('/remove', requireAuth, withErrors('POST /api/auth/passkey/remove', async (req, res) => {
        const user = req.authUser;
        if (!user) {
            fail(res, 401, 'Authentication required');
            return;
        }
        const rp = await requireReady(res);
        if (!rp) {
            return;
        }
        const id = req.body?.id;
        const existing = Array.isArray(user.passkeys)
            ? user.passkeys.find((entry) => entry.id === id)
            : null;
        if (!existing) {
            fail(res, 404, NOT_FOUND_MESSAGE, { code: 'PASSKEY_NOT_FOUND' });
            return;
        }
        // Removing is a downgrade: always the password, however young the session.
        const password = req.body?.password;
        if (typeof password !== 'string' || password.length === 0) {
            fail(res, 400, PASSWORD_REQUIRED_REMOVE_MESSAGE, { code: 'PASSWORD_REQUIRED' });
            return;
        }
        if (!(await verifyPassword(password, user.passwordHash))) {
            fail(res, 400, PASSWORD_INCORRECT_MESSAGE);
            return;
        }
        // Administrator safeguard (D285 default): an admin without an
        // authenticator keeps at least one passkey.
        if (user.role === 'admin' && user.totp?.enabled !== true && passkeyCount(user) <= 1) {
            fail(res, 403, LAST_METHOD_MESSAGE, { code: 'PASSKEY_LAST_METHOD' });
            return;
        }
        const modified = await removePasskey(users, user._id, id);
        if (modified !== 1) {
            fail(res, 404, NOT_FOUND_MESSAGE, { code: 'PASSKEY_NOT_FOUND' });
            return;
        }
        const fresh = await freshUser(user._id);
        const remaining = fresh ? passkeyCount(fresh) : Math.max(0, passkeyCount(user) - 1);
        await audit.record({
            type: 'passkey_removed',
            result: 'success',
            consent: consentOf(user),
            req,
            actorUserId: user._id,
            subjectUserId: user._id,
            detail: { remaining },
        });
        passkeyListResponse(res, fresh ?? user);
    }));

    return router;
}
