import { Router } from 'express';
import {
    hashPassword,
    normalizeUsername,
    validatePassword,
    validateUsername,
    verifyPassword,
} from '../lib/password.js';
import {
    isRegistrationOpen,
    parseAllowRegistration,
    publicUser,
    REGISTRATION_SETTING_ID,
} from '../lib/authPolicy.js';
import { migrateLegacyConfigurations } from '../lib/migrateConfigurations.js';
import {
    createEmailBindRateLimiter,
    createLoginRateLimiter,
    createPasskeyAttemptLimiter,
    createPasskeyRateLimiter,
    createPasswordResetEmailRateLimiter,
    createPasswordResetRequestRateLimiter,
    createRegisterEmailRateLimiter,
    createRegisterRateLimiter,
    createTotpAttemptLimiter,
} from '../lib/rateLimits.js';
import {
    createSession,
    destroyOtherUserSessions,
    destroySession,
    destroyUserSessions,
    getCookieOptions,
    SESSION_COOKIE_NAME,
} from '../lib/session.js';
import { CONSENT, consentOf, createAuditRecorder } from '../lib/auditLog.js';
import {
    EMAIL_VERIFY_TTL_MS,
    hashToken,
    isValidAddress,
    isTokenShape,
    issueToken,
    maskEmail,
    normalizeAddress,
    PASSWORD_RESET_TTL_MS,
    publicLinkBase,
} from '../lib/resetTokens.js';
import { describeDeliveryError, deliverInBackground } from '../lib/mailer.js';
import * as mailerModule from '../lib/mailer.js';
import { decryptSecret, encryptSecret, isTotpReady } from '../lib/totpCrypto.js';
import {
    buildOtpauthUri,
    findMatchingStep,
    formatRecoveryCode,
    generateRecoveryCodes,
    generateSecret,
    hashRecoveryCode,
    isSixDigitCode,
    isValidRecoveryCode,
    normalizeRecoveryCode,
    toBase32,
} from '../lib/totp.js';
import {
    activateTotp,
    clearTotp,
    consumeRecoveryCode,
    consumeTotpStep,
    countRecoveryCodes,
    setPendingTotp,
} from '../lib/totpStore.js';
import { createPreloginTickets, TICKET_TTL_MS } from '../lib/preloginTickets.js';
import { pendingGates } from '../lib/authGates.js';
import { PRIVACY_NOTICE_VERSION } from '../lib/privacyNotices.js';
import { parseObjectId } from '../lib/ids.js';
import { createPasskeyChallenges } from '../lib/passkeyChallenges.js';
import { createWebAuthn } from '../lib/webauthn.js';
import { passkeyCount } from '../lib/passkeyStore.js';
import { createPasskeyRouter } from './passkey.js';

// Default readiness for isolated harnesses that did not inject a resolver:
// passkeys count as unavailable, which keeps pendingGates identical to v1.4.
const UNAVAILABLE_PASSKEY_RP = Object.freeze({
    ready: false, rpId: null, origin: null, source: null, reason: 'not_configured', siteName: null,
});

const USERNAME_RE = /^[a-z0-9_]{3,32}$/;
const RECENT_PASSWORD_WINDOW_MS = 600_000;
const PENDING_ENROLL_TTL_MS = 600_000;
const TOO_MANY_ATTEMPTS_MESSAGE = 'Too many verification attempts, please try again later';

// Failures carry an optional machine-readable `code` (and `data`) next to the
// user-facing `message`; clients branch on the code, never on the message.
function fail(res, status, message, extra = {}) {
    return res.status(status).json({ success: false, message, ...extra });
}

// Fallback for when the router is mounted without the app's auth middleware
// (isolated harnesses that only set req.user): production always injects the
// real one, which also attaches the full account document on req.authUser.
function makeFallbackRequireAuth(users) {
    return async function fallbackRequireAuth(req, res, next) {
        try {
            if (!req.user) {
                res.status(401).json({ success: false, message: 'Authentication required' });
                return;
            }
            if (!req.authUser) {
                const id = parseObjectId(req.user.id);
                req.authUser = id ? await users.findOne({ _id: id }) : null;
                if (!req.authUser) {
                    res.status(401).json({ success: false, message: 'Authentication required' });
                    return;
                }
            }
            next();
        } catch (error) {
            next(error);
        }
    };
}

export function createAuthRouter({
    users,
    sessions,
    configurations,
    appSettings,
    auditLogs,
    requireAuth,
    totpAttemptLimiter = createTotpAttemptLimiter(),
    tickets = createPreloginTickets(),
    mailer = mailerModule,
    passwordResetIpLimit = createPasswordResetRequestRateLimiter(),
    passwordResetEmailLimiter = createPasswordResetEmailRateLimiter(),
    emailBindLimiter = createEmailBindRateLimiter(),
    registerEmailLimiter = createRegisterEmailRateLimiter(),
    // R27 passkeys: the resolver, challenge store, attempt limiter and the
    // adapter factory are injectable so route tests need no real authenticator
    // and isolated harnesses keep the pre-R27 behaviour (passkeys unavailable).
    passkeyChallenges = createPasskeyChallenges(),
    passkeyAttemptLimiter = createPasskeyAttemptLimiter(),
    passkeyRateLimit = createPasskeyRateLimiter(),
    resolvePasskey = async () => UNAVAILABLE_PASSKEY_RP,
    passkeyReady,
    webAuthnFactory = createWebAuthn,
}) {
    const router = Router();
    const audit = createAuditRecorder(auditLogs);
    const authenticated = requireAuth ?? makeFallbackRequireAuth(users);

    // Credential endpoints get strict per-IP limits (env-tunable, see
    // server/.env.example): login is the only anonymous password check, so it
    // gets a brute-force brake on top of bcrypt; register stays counted even
    // while registration is closed. status/logout/me stay unlimited so a
    // rate-limited client can still log out cleanly.
    const loginLimit = createLoginRateLimiter();
    const registerLimit = createRegisterRateLimiter();

    // Same P-02 response shape for every rate limiter: 429 + Retry-After (s)
    // and the plain JSON message.
    function tooManyRequests(res, retryAfterSec) {
        res.setHeader('Retry-After', String(retryAfterSec));
        res.status(429).json({ success: false, message: 'Too many requests, please retry later' });
    }

    async function registrationState() {
        // One read per request: /status and /register share this snapshot so
        // the first-user role decision and the toggle can't disagree. The
        // admin-managed app_settings doc (singleton _id) wins over env when
        // present; without appSettings injected, behavior is env-only.
        const [userCount, setting] = await Promise.all([
            users.countDocuments(),
            appSettings
                ? appSettings.findOne({ _id: REGISTRATION_SETTING_ID })
                : Promise.resolve(null),
        ]);
        return {
            hasUsers: userCount > 0,
            registrationOpen: isRegistrationOpen(
                userCount,
                parseAllowRegistration(process.env.ALLOW_REGISTRATION),
                setting?.registrationOpen,
            ),
        };
    }

    // Whether passkeys are usable for the pending-gates rule (R27): the
    // caller-injected function, else derived from the per-request resolver.
    const isPasskeyReady = typeof passkeyReady === 'function'
        ? passkeyReady
        : async () => Boolean((await resolvePasskey())?.ready);

    // The shape every "you are signed in" response shares (R20): the public
    // projection plus the post-login steps the account still owes. Async
    // since R27 (the administrator enrolment rule may consult passkey
    // availability, which is read lazily only for that one case).
    async function sessionUser(userDoc) {
        return {
            status: 'ok',
            ...publicUser(userDoc),
            pending: await pendingGates(userDoc, { totpReady: isTotpReady(), passkeyReady: isPasskeyReady }),
        };
    }

    // R23 D25 — ME-only, self-visible email fields. The full address exists
    // nowhere else: login/register/2FA session responses don't carry it (the
    // settings page re-reads /me), publicUser is untouched, and the admin
    // surface gets maskedEmail only.
    function ownEmailFields(userDoc) {
        const pending = userDoc.emailPending;
        return {
            email: userDoc.email?.address ?? null,
            emailPending: pending
                ? {
                    address: pending.address,
                    requestedAt: pending.requestedAt instanceof Date
                        ? pending.requestedAt.getTime()
                        : pending.requestedAt ?? null,
                }
                : null,
        };
    }

    // Creates the session and records it. The audit write is awaited before
    // the cookie goes out, so a sign-in that cannot be recorded does not
    // hand out a session.
    // `method` (R27): how the session was established — 'password' for every
    // password-based path (including a passkey used as the second factor) and
    // 'passkey' for passwordless passkey sign-in (EP-IDENT-13).
    async function signIn(req, res, userDoc, { status = 200, extra = {}, method = 'password' } = {}) {
        const token = await createSession(sessions, userDoc._id);
        await audit.record({
            type: 'login_succeeded',
            result: 'success',
            consent: consentOf(userDoc),
            req,
            actorUserId: userDoc._id,
            subjectUserId: userDoc._id,
            detail: { method },
        });
        res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions());
        res.status(status).json({ success: true, data: { ...(await sessionUser(userDoc)), ...extra } });
    }

    router.get('/status', async (_req, res) => {
        try {
            // mailReady (R25 D189/D205): whether the user-facing mail surface
            // is open — the SECOND level (configured AND the privacy notice
            // covers email). This round that stays false even after an admin
            // saves mail settings (MAIL_USER_VISIBLE = false), so the
            // anonymous forgot-password page and the settings email card keep
            // hiding. Async since R25: the decision reads the database.
            const state = await registrationState();
            // passkeyReady (R27 D36): whether passkeys are usable on this
            // server at all — no account information, anonymous read.
            const passkey = await resolvePasskey();
            res.json({
                success: true,
                data: {
                    ...state,
                    mailReady: await mailer.isMailReady(appSettings),
                    passkeyReady: passkey?.ready === true,
                },
            });
        } catch (error) {
            console.error('GET /api/auth/status', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.post('/register', registerLimit, async (req, res) => {
        try {
            // Optional email (R24 D118): when the mail surface is configured,
            // a sign-up may carry an address — it becomes a verification
            // candidate and a verification mail goes out AFTER the response.
            // Without SMTP the field is ignored entirely, so the request and
            // the response stay byte-identical to the pre-R24 form (the page
            // does not show the field either). The per-address brake counts
            // BEFORE the toggle and the format check (R24 §9.1): whichever
            // way the request ends, one address cannot be mailed repeatedly.
            let candidate = null;
            const mailReady = await mailer.isMailReady(appSettings);
            const requestedEmail = typeof req.body?.email === 'string' ? req.body.email : '';
            if (mailReady && requestedEmail.trim() !== '') {
                candidate = normalizeAddress(requestedEmail);
                const emailLimit = registerEmailLimiter.hit(candidate);
                if (!emailLimit.allowed) {
                    tooManyRequests(res, emailLimit.retryAfterSec);
                    return;
                }
            }

            const state = await registrationState();
            if (!state.registrationOpen) {
                res.status(403).json({ success: false, message: 'Registration is closed' });
                return;
            }

            // Consent to the privacy notice must arrive WITH the sign-up
            // request and name the current notice version (R20 D50, D63).
            if (req.body?.agree !== true) {
                fail(res, 400, 'Privacy notice consent is required', { code: 'PRIVACY_CONSENT_REQUIRED' });
                return;
            }
            if (req.body?.privacyVersion !== PRIVACY_NOTICE_VERSION) {
                fail(res, 409, 'Privacy notice has been updated, please review and consent again', {
                    code: 'PRIVACY_NOTICE_UPDATED',
                });
                return;
            }

            const username = normalizeUsername(req.body?.username);
            const password = req.body?.password;
            const usernameError = validateUsername(username);
            const passwordError = validatePassword(password);
            if (usernameError || passwordError) {
                res.status(400).json({ success: false, message: usernameError || passwordError });
                return;
            }
            if (candidate !== null && !isValidAddress(candidate)) {
                fail(res, 400, 'Please enter a valid email address', { code: 'EMAIL_FORMAT' });
                return;
            }

            const existing = await users.findOne({ username });
            if (existing) {
                res.status(409).json({ success: false, message: 'Username already taken' });
                return;
            }
            // Occupancy pre-check against VERIFIED addresses only (R24
            // D142): another account's pending candidate blocks nobody —
            // whoever completes verification first owns the address, and the
            // partial unique index answers the loser (I14).
            if (candidate !== null && await users.findOne({ 'email.address': candidate })) {
                fail(res, 409, 'This email is already in use', { code: 'EMAIL_TAKEN' });
                return;
            }

            const verifyToken = candidate !== null ? issueToken() : null;
            const isFirstUser = !state.hasUsers;
            const now = Date.now();
            const result = await users.insertOne({
                username,
                passwordHash: await hashPassword(password),
                role: isFirstUser ? 'admin' : 'user',
                disabled: false,
                createdAt: now,
                privacy: { version: PRIVACY_NOTICE_VERSION, consentedAt: new Date() },
                ...(candidate !== null
                    ? {
                        emailPending: {
                            address: candidate,
                            tokenHash: hashToken(verifyToken),
                            expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
                            requestedAt: new Date(),
                        },
                    }
                    : {}),
            });

            if (isFirstUser && configurations) {
                const migrated = await migrateLegacyConfigurations(configurations, users);
                if (migrated.migrated) {
                    console.log(`Migrated ${migrated.migrated} legacy configuration(s) to first admin`);
                }
            }

            const user = await users.findOne({ _id: result.insertedId });
            await audit.record({
                type: 'registered',
                result: 'success',
                consent: CONSENT.CONSENTED,
                req,
                actorUserId: user._id,
                subjectUserId: user._id,
                detail: { role: user.role },
            });
            await audit.record({
                type: 'privacy_consented',
                result: 'success',
                consent: CONSENT.CONSENTED,
                req,
                actorUserId: user._id,
                subjectUserId: user._id,
                detail: { version: PRIVACY_NOTICE_VERSION, channel: 'register' },
            });

            const token = await createSession(sessions, user._id);
            res.cookie(SESSION_COOKIE_NAME, token, getCookieOptions());
            // The response shape does not change when an email rode along.
            res.status(201).json({ success: true, data: await sessionUser(user) });

            // After the response: deliver the verification mail (M-2
            // precedent). A failed delivery is logged redacted, drops the
            // audit event and does NOT roll the account back — the holder can
            // re-request from settings (R24 §9.5: the event only records a
            // mail that actually went out).
            if (candidate !== null) {
                const lng = mailer.resolveMailLang(req.body?.lng);
                deliverInBackground(async () => {
                    try {
                        await mailer.sendVerificationMail(
                            { to: candidate, lng, token: verifyToken, origin: publicLinkBase() },
                            { templates: appSettings ?? null },
                        );
                    } catch (deliveryError) {
                        console.error('POST /api/auth/register: delivery failed',
                            describeDeliveryError(deliveryError));
                        return;
                    }
                    await audit.record({
                        type: 'email_bind_requested',
                        result: 'success',
                        consent: CONSENT.CONSENTED,
                        req,
                        actorUserId: user._id,
                        subjectUserId: user._id,
                        detail: { action: 'register', maskedAddress: maskEmail(candidate) },
                    });
                }, (error) => {
                    // The response is already out — log-only, redacted (DB
                    // error texts can echo the full address).
                    console.error('POST /api/auth/register', describeDeliveryError(error));
                });
            }
        } catch (error) {
            console.error('POST /api/auth/register', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.post('/login', loginLimit, async (req, res) => {
        try {
            const username = normalizeUsername(req.body?.username);
            const password = req.body?.password;
            const user = await users.findOne({ username });
            if (!user || !(await verifyPassword(password, user.passwordHash))) {
                // Nonexistent account and wrong password are one
                // indistinguishable 401 — in the audit log too. A typed
                // username is only kept when it is well-formed and no such
                // account exists (it is the probe's input, not anyone's data).
                await audit.record({
                    type: 'login_failed',
                    result: 'failure',
                    consent: CONSENT.ANONYMOUS_ATTEMPT,
                    req,
                    subjectUserId: user?._id ?? null,
                    detail: {
                        reason: 'invalid_credentials',
                        ...(!user && USERNAME_RE.test(username) ? { attemptedUsername: username } : {}),
                    },
                });
                res.status(401).json({ success: false, message: 'Invalid username or password' });
                return;
            }
            if (user.disabled) {
                await audit.record({
                    type: 'login_failed',
                    result: 'failure',
                    consent: consentOf(user),
                    req,
                    actorUserId: user._id,
                    subjectUserId: user._id,
                    detail: { reason: 'account_disabled' },
                });
                res.status(403).json({ success: false, message: 'Account is disabled' });
                return;
            }

            // Second factor: no session until the code is verified. The
            // ticket only proves the password step; it lives in memory.
            if (user.totp?.enabled === true) {
                if (!isTotpReady()) {
                    fail(res, 503, 'Two-factor verification is unavailable', { code: 'TOTP_UNAVAILABLE' });
                    return;
                }
                const ticket = tickets.issue(user._id);
                res.json({
                    success: true,
                    data: {
                        status: 'totp_required',
                        ticket,
                        expiresIn: TICKET_TTL_MS / 1000,
                        // R27: how many passkeys the account has — only someone
                        // who passed the password step sees this number; the
                        // second-factor page shows its passkey entry when > 0.
                        passkeyCount: passkeyCount(user),
                    },
                });
                return;
            }

            await signIn(req, res, user);
        } catch (error) {
            console.error('POST /api/auth/login', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.post('/logout', async (req, res) => {
        try {
            await destroySession(sessions, req.cookies?.[SESSION_COOKIE_NAME]);
            res.clearCookie(SESSION_COOKIE_NAME, { ...getCookieOptions(), maxAge: 0 });
            res.json({ success: true });
        } catch (error) {
            console.error('POST /api/auth/logout', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.get('/me', async (req, res) => {
        try {
            if (!req.user) {
                res.status(401).json({ success: false, message: 'Authentication required' });
                return;
            }
            // req.authUser is the full document when the real auth middleware
            // ran; without it there is nothing to derive, so no steps are owed.
            const data = req.authUser
                ? { ...(await sessionUser(req.authUser)), ...ownEmailFields(req.authUser) }
                : { status: 'ok', ...req.user, pending: [] };
            res.json({ success: true, data });
        } catch (error) {
            console.error('GET /api/auth/me', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    // --- Two-factor verification (R20, S-01 PRD §5.5) ----------------------

    // "The password was proven recently": a session created within the last
    // ten minutes, or the password supplied again in the request.
    function needsPasswordProof(req) {
        const createdAt = req.sessionCreatedAt;
        if (createdAt instanceof Date && Date.now() - createdAt.getTime() <= RECENT_PASSWORD_WINDOW_MS) {
            return true;
        }
        if (typeof createdAt === 'number' && Date.now() - createdAt <= RECENT_PASSWORD_WINDOW_MS) {
            return true;
        }
        return false;
    }

    async function verifyPasswordProof(req, res, {
        requiredMessage = 'Password is required to change two-factor settings',
    } = {}) {
        const password = req.body?.password;
        if (typeof password !== 'string' || password.length === 0) {
            fail(res, 400, requiredMessage, {
                code: 'PASSWORD_REQUIRED',
            });
            return false;
        }
        if (!(await verifyPassword(password, req.authUser.passwordHash))) {
            fail(res, 400, 'Password is incorrect');
            return false;
        }
        return true;
    }

    router.get('/totp/status', authenticated, async (req, res) => {
        try {
            const user = req.authUser;
            if (!user) {
                fail(res, 401, 'Authentication required');
                return;
            }
            const enabled = user.totp?.enabled === true;
            // R27: the account's own passkey facts joined this endpoint
            // (passkeyReady: usable on this server; passkeyCount: 0–5).
            const passkey = await resolvePasskey();
            res.setHeader('Cache-Control', 'no-store');
            res.json({
                success: true,
                data: {
                    available: isTotpReady(),
                    enabled,
                    enforced: user.role === 'admin',
                    needsPassword: !needsPasswordProof(req),
                    recoveryCodesRemaining: enabled ? countRecoveryCodes(user) : null,
                    passkeyReady: passkey?.ready === true,
                    passkeyCount: passkeyCount(user),
                },
            });
        } catch (error) {
            console.error('GET /api/auth/totp/status', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.post('/totp/setup', authenticated, async (req, res) => {
        try {
            if (!isTotpReady()) {
                fail(res, 503, 'Two-factor authentication is not available on this server', {
                    code: 'TOTP_UNAVAILABLE',
                });
                return;
            }
            // Turning on (or re-binding) two-factor verification for an
            // account proves control of it: require a recent password proof so
            // someone at an unlocked device cannot enroll their own phone.
            if (needsPasswordProof(req) || await verifyPasswordProof(req, res)) {
                const user = req.authUser;
                const secret = generateSecret();
                const envelope = encryptSecret(user._id, secret);
                const pending = { ...envelope, expiresAt: new Date(Date.now() + PENDING_ENROLL_TTL_MS) };
                await setPendingTotp(users, user._id, pending);

                const secretBase32 = toBase32(secret);
                res.setHeader('Cache-Control', 'no-store');
                res.json({
                    success: true,
                    data: {
                        otpauthUri: buildOtpauthUri(user.username, secretBase32),
                        secret: secretBase32,
                        expiresIn: PENDING_ENROLL_TTL_MS / 1000,
                    },
                });
            }
        } catch (error) {
            console.error('POST /api/auth/totp/setup', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.post('/totp/confirm', authenticated, async (req, res) => {
        try {
            if (!isTotpReady()) {
                fail(res, 503, 'Two-factor authentication is not available on this server', {
                    code: 'TOTP_UNAVAILABLE',
                });
                return;
            }
            const user = req.authUser;
            const pending = user.totp?.pending;
            const pendingAlive = pending
                && typeof pending.secretEnc === 'string'
                && pending.expiresAt instanceof Date
                && pending.expiresAt.getTime() > Date.now();
            if (!pendingAlive) {
                fail(res, 400, 'Setup session expired, start again', { code: 'SETUP_EXPIRED' });
                return;
            }
            const code = String(req.body?.code ?? '');
            if (!isSixDigitCode(code)) {
                fail(res, 400, 'Verification code must be 6 digits');
                return;
            }

            // Same brake as the sign-in step (D56): the confirm code is a
            // six-digit secret too, and a session that slipped out must not be
            // free to guess it across the enrolment window. The counter is
            // shared with verify / recover for this account.
            const accountKey = String(user._id);
            const blocked = totpAttemptLimiter.isBlocked(accountKey);
            if (blocked.blocked) {
                tooManyAttempts(res, blocked.retryAfterSec);
                return;
            }

            let step = null;
            try {
                step = findMatchingStep(decryptSecret(user._id, pending), code);
            } catch {
                step = null; // wrong key / corrupted envelope: treated as a non-matching code
            }
            if (step === null) {
                await audit.record({
                    type: 'totp_failed',
                    result: 'failure',
                    consent: consentOf(user),
                    req,
                    actorUserId: user._id,
                    subjectUserId: user._id,
                    detail: { method: 'code' },
                });
                const outcome = totpAttemptLimiter.recordFailure(accountKey);
                if (outcome.blocked) {
                    tooManyAttempts(res, outcome.retryAfterSec);
                    return;
                }
                fail(res, 401, 'Invalid verification code', { data: { attemptsRemaining: outcome.remaining } });
                return;
            }

            const codes = generateRecoveryCodes();
            const wasEnabled = user.totp?.enabled === true;
            const activated = await activateTotp(users, user._id, pending.secretEnc, {
                enabled: true,
                secretEnc: pending.secretEnc,
                iv: pending.iv,
                authTag: pending.authTag,
                boundAt: new Date(),
                lastUsedStep: step,
                recoveryCodeHashes: codes.map(hashRecoveryCode),
            });
            if (!activated) {
                // The pending secret was replaced by a newer setup attempt.
                fail(res, 400, 'Setup session expired, start again', { code: 'SETUP_EXPIRED' });
                return;
            }
            totpAttemptLimiter.reset(accountKey);

            // Enrolling (or re-enrolling) kicks every other device out.
            await destroyOtherUserSessions(sessions, user._id, req.sessionTokenHash);
            await audit.record({
                type: 'totp_bound',
                result: 'success',
                consent: consentOf(user),
                req,
                actorUserId: user._id,
                subjectUserId: user._id,
                detail: {
                    channel: user.role === 'admin' && !wasEnabled ? 'forced_enrollment' : 'self',
                    rebind: wasEnabled,
                    recoveryCodeCount: codes.length,
                },
            });

            // The recovery codes exist in plain text only in this response.
            res.setHeader('Cache-Control', 'no-store');
            res.json({ success: true, data: { recoveryCodes: codes.map(formatRecoveryCode) } });
        } catch (error) {
            console.error('POST /api/auth/totp/confirm', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.post('/totp/disable', authenticated, async (req, res) => {
        try {
            const user = req.authUser;
            if (user.role === 'admin') {
                fail(res, 403, 'Administrators cannot disable two-factor authentication');
                return;
            }
            if (user.totp?.enabled !== true) {
                fail(res, 400, 'Two-factor authentication is not enabled');
                return;
            }
            // Always requires the password, however young the session: turning
            // the second factor off is the downgrade an intruder wants.
            if (!(await verifyPasswordProof(req, res))) {
                return;
            }
            await clearTotp(users, user._id);
            await audit.record({
                type: 'totp_unbound',
                result: 'success',
                consent: consentOf(user),
                req,
                actorUserId: user._id,
                subjectUserId: user._id,
                detail: { channel: 'self' },
            });
            res.json({ success: true, data: { enabled: false } });
        } catch (error) {
            console.error('POST /api/auth/totp/disable', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    // Resolves a pre-login ticket to the account that owes a second factor.
    // Responds with 400 itself when the ticket is missing or expired.
    async function accountForTicket(req, res) {
        const userId = tickets.peek(req.body?.ticket);
        if (!userId) {
            fail(res, 400, 'Verification session expired or invalid', { code: 'TICKET_INVALID' });
            return null;
        }
        const user = await users.findOne({ _id: userId });
        if (!user || user.disabled || user.totp?.enabled !== true) {
            tickets.revoke(req.body.ticket);
            fail(res, 400, 'Verification session expired or invalid', { code: 'TICKET_INVALID' });
            return null;
        }
        return user;
    }

    function secondFactorUnavailable(res) {
        return fail(res, 503, 'Two-factor verification is unavailable', { code: 'TOTP_UNAVAILABLE' });
    }

    function tooManyAttempts(res, retryAfterSec) {
        res.setHeader('Retry-After', String(retryAfterSec));
        return res.status(429).json({ success: false, message: TOO_MANY_ATTEMPTS_MESSAGE });
    }

    // Shared tail of the two second-factor endpoints: revoke the ticket,
    // clear the failure counter, audit, then establish the session.
    async function completeSecondFactor(req, res, user, { type, detail, extra = {} }) {
        tickets.revoke(req.body.ticket);
        totpAttemptLimiter.reset(String(user._id));
        const fresh = await users.findOne({ _id: user._id });
        await audit.record({
            type,
            result: 'success',
            consent: consentOf(fresh),
            req,
            actorUserId: user._id,
            subjectUserId: user._id,
            detail,
        });
        await signIn(req, res, fresh, { extra });
    }

    async function rejectSecondFactor(req, res, user, ticket, method, message) {
        const outcome = totpAttemptLimiter.recordFailure(String(user._id));
        await audit.record({
            type: 'totp_failed',
            result: 'failure',
            consent: CONSENT.ANONYMOUS_ATTEMPT,
            req,
            subjectUserId: user._id,
            detail: { method },
        });
        if (outcome.blocked) {
            tickets.revoke(ticket);
            tooManyAttempts(res, outcome.retryAfterSec);
            return;
        }
        fail(res, 401, message, { data: { attemptsRemaining: outcome.remaining } });
    }

    router.post('/totp/verify', async (req, res) => {
        try {
            const user = await accountForTicket(req, res);
            if (!user) {
                return;
            }
            if (!isSixDigitCode(req.body?.code)) {
                fail(res, 400, 'Verification code must be 6 digits');
                return;
            }
            const blocked = totpAttemptLimiter.isBlocked(String(user._id));
            if (blocked.blocked) {
                tickets.revoke(req.body.ticket);
                tooManyAttempts(res, blocked.retryAfterSec);
                return;
            }
            if (!isTotpReady()) {
                secondFactorUnavailable(res);
                return;
            }

            let step = null;
            try {
                const secret = decryptSecret(user._id, user.totp);
                step = findMatchingStep(secret, req.body.code, {
                    minStepExclusive: Number.isFinite(user.totp.lastUsedStep)
                        ? user.totp.lastUsedStep
                        : -Infinity,
                });
            } catch {
                step = null;
            }
            const consumed = step !== null
                && await consumeTotpStep(users, user._id, user.totp.secretEnc, step);
            if (!consumed) {
                await rejectSecondFactor(req, res, user, req.body.ticket, 'code', 'Invalid verification code');
                return;
            }
            await completeSecondFactor(req, res, user, { type: 'totp_succeeded', detail: {} });
        } catch (error) {
            console.error('POST /api/auth/totp/verify', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.post('/totp/recover', async (req, res) => {
        try {
            const user = await accountForTicket(req, res);
            if (!user) {
                return;
            }
            const code = normalizeRecoveryCode(req.body?.recoveryCode);
            if (!isValidRecoveryCode(code)) {
                fail(res, 400, 'Recovery code must be 10 characters');
                return;
            }
            const blocked = totpAttemptLimiter.isBlocked(String(user._id));
            if (blocked.blocked) {
                tickets.revoke(req.body.ticket);
                tooManyAttempts(res, blocked.retryAfterSec);
                return;
            }
            if (!isTotpReady()) {
                secondFactorUnavailable(res);
                return;
            }

            const remainingBefore = countRecoveryCodes(user) ?? 1;
            const used = await consumeRecoveryCode(users, user._id, hashRecoveryCode(code));
            if (!used) {
                await rejectSecondFactor(req, res, user, req.body.ticket, 'recovery_code', 'Invalid recovery code');
                return;
            }
            // The response tells the user how many codes are left (0 = "rebind").
            await completeSecondFactor(req, res, user, {
                type: 'recovery_code_used',
                detail: { remaining: Math.max(0, remainingBefore - 1) },
                extra: { recoveryCodesRemaining: Math.max(0, remainingBefore - 1) },
            });
        } catch (error) {
            console.error('POST /api/auth/totp/recover', error);
            res.status(500).json({ success: false, message: error.message });
        }
    });

    // --- Password recovery & email binding (R23, S-01 PRD §5.10/§5.11) ------

    // The mail surface answers with one indistinguishable success whether the
    // address matched an account or not — existence must not leak through the
    // response (D19/D94): not the body (identical for both), not the timing —
    // the success is sent before the account lookup and everything
    // account-related runs in the background (M-2). Differences are only
    // allowed for format (400), availability (503) and rate limits (429),
    // none of which say anything about accounts. Rate limiting (S-01 API
    // §4.4 step order): the per-IP limiter is mounted ahead of the handler
    // and counts every request, including ones answered 400/503; the
    // per-address limiter sits after the 503 check and the format check, so
    // those two responses never enter the address key.
    const EMAIL_UNAVAILABLE = 'Email features are not available on this server';
    const RESET_LINK_INVALID = 'Reset link is invalid or expired, please contact the administrator or request a new email';
    const VERIFY_LINK_INVALID = 'Verification link is invalid or expired, request a new email from settings';

    router.post('/password/request-reset', passwordResetIpLimit, async (req, res) => {
        try {
            if (!(await mailer.isMailReady(appSettings))) {
                fail(res, 503, EMAIL_UNAVAILABLE, { code: 'EMAIL_UNAVAILABLE' });
                return;
            }
            const address = normalizeAddress(req.body?.address);
            if (!isValidAddress(address)) {
                fail(res, 400, 'Please enter a valid email address', { code: 'EMAIL_FORMAT' });
                return;
            }

            // Per-address brake: counted no matter whether the address belongs
            // to an account, so the counting itself cannot probe existence.
            const emailLimit = passwordResetEmailLimiter.hit(address);
            if (!emailLimit.allowed) {
                tooManyRequests(res, emailLimit.retryAfterSec);
                return;
            }

            // The unified success goes out BEFORE anything account-related:
            // an address that belongs to an account takes hundreds of
            // milliseconds longer to answer (lookup, token, mail), and the
            // timing would give away exactly what the identical body hides
            // (D19/D94, M-2). Everything after this point runs in the
            // background; an unknown address writes nothing there.
            res.json({ success: true });
            deliverInBackground(async () => {
                // Only a VERIFIED address locates an account (the pending
                // candidate belongs to nobody yet).
                const user = await users.findOne({ 'email.address': address });
                if (!user) {
                    return;
                }
                const token = issueToken();
                // Overwrites any earlier token — the old link dies (I16).
                await users.updateOne({
                    _id: user._id,
                }, {
                    $set: {
                        passwordReset: {
                            tokenHash: hashToken(token),
                            channel: 'email',
                            expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
                            requestedAt: new Date(),
                        },
                    },
                });
                try {
                    // R24 D140: subject and body come from the editable
                    // template store (defaults when untouched, fallback on
                    // render failure — P-06 B1).
                    await mailer.sendResetMail(
                        { to: address, lng: mailer.resolveMailLang(req.body?.lng), token, origin: publicLinkBase() },
                        { templates: appSettings ?? null },
                    );
                } catch (deliveryError) {
                    // The unified success was already sent (D19). The failure
                    // is logged as the event name plus describeDeliveryError:
                    // provider bounce texts routinely echo the recipient
                    // address, so the raw error object never reaches the log
                    // — never the body, the link or the address.
                    console.error('POST /api/auth/password/request-reset: delivery failed',
                        describeDeliveryError(deliveryError));
                }
                await audit.record({
                    type: 'password_reset_email_requested',
                    result: 'success',
                    consent: CONSENT.ANONYMOUS_ATTEMPT,
                    req,
                    subjectUserId: user._id,
                    detail: { maskedAddress: maskEmail(address) },
                });
            }, (error) => {
                // The response is already out — this is log-only. Unique-index
                // conflicts and other DB errors echo the duplicate key value
                // (a full address); the log carries the redacted summary only.
                console.error('POST /api/auth/password/request-reset', describeDeliveryError(error));
            });
        } catch (error) {
            // The pre-response steps are synchronous; anything here is a
            // programming error, not an account lookup. Redacted summary only.
            console.error('POST /api/auth/password/request-reset', describeDeliveryError(error));
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.post('/password/reset', async (req, res) => {
        try {
            // Token shape first; a malformed token answers like any bad link
            // and this endpoint has no rate limit to save (D24).
            const token = req.body?.token;
            if (!isTokenShape(token)) {
                fail(res, 400, RESET_LINK_INVALID, { code: 'LINK_INVALID' });
                return;
            }
            // Password format BEFORE the token is touched: a doomed format
            // error must not burn the one-use token (I16).
            const passwordError = validatePassword(req.body?.password);
            if (passwordError) {
                res.status(400).json({ success: false, message: passwordError });
                return;
            }

            const tokenHash = hashToken(token);
            const now = new Date();
            const target = await users.findOne(
                { 'passwordReset.tokenHash': tokenHash },
                { projection: { _id: 1, 'passwordReset.channel': 1, 'passwordReset.expiresAt': 1 } },
            );
            if (!target) {
                fail(res, 400, RESET_LINK_INVALID, { code: 'LINK_INVALID' });
                return;
            }
            if (!(target.passwordReset?.expiresAt instanceof Date)
                || target.passwordReset.expiresAt.getTime() <= now.getTime()) {
                // Lazy expiry: no timer anywhere; the dead token is swept here.
                await users.updateOne(
                    { _id: target._id, 'passwordReset.tokenHash': tokenHash },
                    { $unset: { passwordReset: '' } },
                );
                fail(res, 400, RESET_LINK_INVALID, { code: 'LINK_INVALID' });
                return;
            }

            // One conditional update does everything (I16/I17): new password,
            // token consumed, in-flight email verification dropped with it —
            // a reset must not leave a pending takeover path behind.
            // The completion clears every passkey of the account in the same
            // write (R27 D330, I28): the authenticator binding stays.
            const result = await users.updateOne(
                { _id: target._id, 'passwordReset.tokenHash': tokenHash, 'passwordReset.expiresAt': { $gt: now } },
                {
                    $set: { passwordHash: await hashPassword(req.body.password) },
                    $unset: { passwordReset: '', emailPending: '', passkeys: '' },
                },
            );
            if (result.modifiedCount !== 1) {
                // Lost a race (a concurrent completion): the link is spent.
                fail(res, 400, RESET_LINK_INVALID, { code: 'LINK_INVALID' });
                return;
            }

            // The holder of the link proved control of the account — every
            // session dies. The two-factor binding stays untouched (D83).
            await destroyUserSessions(sessions, target._id);
            await audit.record({
                type: 'password_reset_completed',
                result: 'success',
                consent: consentOf(await users.findOne({ _id: target._id })),
                req,
                subjectUserId: target._id,
                detail: { channel: target.passwordReset?.channel ?? 'email' },
            });
            res.json({
                success: true,
                message: 'Password has been reset. You can now sign in with your new password.',
            });
        } catch (error) {
            // Same redaction: DB error texts can echo the full address
            // (unique-index conflict on the candidate or verified address).
            console.error('POST /api/auth/password/reset', describeDeliveryError(error));
            res.status(500).json({ success: false, message: error.message });
        }
    });

    router.post('/email/request-verification', authenticated, async (req, res) => {
        try {
            const user = req.authUser;
            if (!user) {
                fail(res, 401, 'Authentication required');
                return;
            }
            if (!(await mailer.isMailReady(appSettings))) {
                fail(res, 503, EMAIL_UNAVAILABLE, { code: 'EMAIL_UNAVAILABLE' });
                return;
            }
            const address = normalizeAddress(req.body?.address);
            if (!isValidAddress(address)) {
                fail(res, 400, 'Please enter a valid email address', { code: 'EMAIL_FORMAT' });
                return;
            }
            const lng = mailer.resolveMailLang(req.body?.lng);

            // Password proof (D22) runs BEFORE the per-account mail limit
            // (W-3): a wrong password must not spend the account's quota.
            if (!needsPasswordProof(req) && !(await verifyPasswordProof(req, res, {
                requiredMessage: 'Password is required to change email settings',
            }))) {
                return;
            }

            // The per-account limit comes BEFORE the taken pre-check (M-3):
            // registration is open, so an unthrottled 409 would let anyone
            // probe indefinitely whether a given address is bound somewhere.
            const bindLimit = emailBindLimiter.hit(String(user._id));
            if (!bindLimit.allowed) {
                tooManyRequests(res, bindLimit.retryAfterSec);
                return;
            }

            // Pre-check against VERIFIED addresses of OTHER accounts only —
            // races with someone else's pending candidate are caught by the
            // partial unique index when the verification completes (I14).
            const taken = await users.findOne({ _id: { $ne: user._id }, 'email.address': address });
            if (taken) {
                fail(res, 409, 'This email is already in use by another account', { code: 'EMAIL_TAKEN' });
                return;
            }

            const token = issueToken();
            // Overwrites any earlier candidate — the old verification link
            // dies; the verified address (if any) keeps working meanwhile.
            await users.updateOne({ _id: user._id }, {
                $set: {
                    emailPending: {
                        address,
                        tokenHash: hashToken(token),
                        expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
                        requestedAt: new Date(),
                    },
                },
            });

            const action = user.email ? 'change' : 'bind';
            try {
                // R24 D140: rendered through the editable template store.
                await mailer.sendVerificationMail(
                    { to: address, lng, token, origin: publicLinkBase() },
                    { templates: appSettings ?? null },
                );
            } catch (deliveryError) {
                // This one reports honestly: the caller is signed in, so there
                // is no existence to leak. The candidate is already stored —
                // a retry just overwrites it, within the per-account limit.
                // The log gets the redacted summary (bounce texts echo the
                // recipient address), not the raw error object.
                console.error('POST /api/auth/email/request-verification: delivery failed',
                    describeDeliveryError(deliveryError));
                fail(res, 500, 'Verification email could not be sent, please try again');
                return;
            }
            await audit.record({
                type: 'email_bind_requested',
                result: 'success',
                consent: consentOf(user),
                req,
                actorUserId: user._id,
                subjectUserId: user._id,
                detail: { action, maskedAddress: maskEmail(address) },
            });
            res.json({ success: true, data: { action, expiresIn: EMAIL_VERIFY_TTL_MS / 1000 } });
        } catch (error) {
            // Same redaction: DB error texts can echo the full address
            // (unique-index conflict on the candidate or verified address).
            console.error('POST /api/auth/email/request-verification', describeDeliveryError(error));
            res.status(500).json({ success: false, message: error.message });
        }
    });

    // The completion's `action` names where the candidate came from
    // (EP-IDENT-11): `change` when the account already had a verified
    // address, otherwise the source recorded when the candidate was created —
    // the sign-up path writes `email_bind_requested` with action `register`
    // right after its background delivery (R24 §9.5). The candidate
    // sub-document deliberately carries no source field (S-01 §1.4), so the
    // audit trail is the record of origin; when there is none (audit
    // disabled, or a request whose delivery never went out) the settings-page
    // default `bind` stands.
    async function resolveCompletedAction(holder) {
        if (holder.email) {
            return 'change';
        }
        if (!audit.enabled) {
            return 'bind';
        }
        const [last] = await auditLogs
            .find({ type: 'email_bind_requested', subjectUserId: holder._id })
            .sort({ at: -1, _id: -1 })
            .limit(1)
            .toArray();
        return last?.detail?.action === 'register' ? 'register' : 'bind';
    }

    // Single-factor since R24 (D29): the endpoint acts on the account the
    // TOKEN belongs to — any browser, with or without a session (the route is
    // in the gate-exempt (b) group). The 24 h single-use high-entropy token
    // is the whole proof of control over the candidate address.
    router.post('/email/verify', async (req, res) => {
        try {
            const token = req.body?.token;
            if (!isTokenShape(token)) {
                fail(res, 400, VERIFY_LINK_INVALID, { code: 'LINK_INVALID' });
                return;
            }

            const tokenHash = hashToken(token);
            const now = new Date();
            const holder = await users.findOne(
                { 'emailPending.tokenHash': tokenHash, 'emailPending.expiresAt': { $gt: now } },
                { projection: { _id: 1, email: 1, emailPending: 1 } },
            );
            if (!holder) {
                // Lazy sweep of an expired candidate matching this token.
                await users.updateOne(
                    { 'emailPending.tokenHash': tokenHash, 'emailPending.expiresAt': { $lte: now } },
                    { $unset: { emailPending: '' } },
                );
                fail(res, 400, VERIFY_LINK_INVALID, { code: 'LINK_INVALID' });
                return;
            }
            const pending = holder.emailPending;

            let promoted = false;
            try {
                // Conditional promotion (I15): the candidate becomes the
                // verified address only while its token still matches and it
                // has not expired. The pipeline reads the address from the
                // document itself, so a concurrent re-request cannot promote
                // a stale candidate.
                const result = await users.updateOne(
                    { _id: holder._id, 'emailPending.tokenHash': tokenHash, 'emailPending.expiresAt': { $gt: now } },
                    [
                        { $set: { email: { address: '$emailPending.address', verifiedAt: '$$NOW' } } },
                        { $unset: ['emailPending'] },
                    ],
                );
                promoted = result.modifiedCount === 1;
            } catch (error) {
                // Someone else verified this address first (E11000 from the
                // partial unique index): the candidate stays, the user picks
                // another address and requests again (I14).
                if (error?.code === 11000) {
                    fail(res, 409, 'This email is already in use by another account', { code: 'EMAIL_TAKEN' });
                    return;
                }
                throw error;
            }
            if (!promoted) {
                // Lost a race or the candidate expired between the lookup and
                // the update — the same one-line invalid answer.
                await users.updateOne(
                    { _id: holder._id, 'emailPending.expiresAt': { $lte: now } },
                    { $unset: { emailPending: '' } },
                );
                fail(res, 400, VERIFY_LINK_INVALID, { code: 'LINK_INVALID' });
                return;
            }

            const action = await resolveCompletedAction(holder);
            await audit.record({
                type: 'email_bind_completed',
                result: 'success',
                consent: consentOf(holder),
                req,
                actorUserId: holder._id,
                subjectUserId: holder._id,
                detail: { action, maskedAddress: maskEmail(pending?.address ?? '') },
            });
            res.json({ success: true, data: { email: pending?.address ?? null, action } });
        } catch (error) {
            // Same redaction: DB error texts can echo the full address
            // (unique-index conflict on the candidate or verified address).
            console.error('POST /api/auth/email/verify', describeDeliveryError(error));
            res.status(500).json({ success: false, message: error.message });
        }
    });

    // --- Passkeys (R27, S-01-08) -------------------------------------------
    // The nine passkey endpoints live in their own module and share this
    // router's ticket store, limiters, audit writer and signIn tail.
    router.use('/passkey', createPasskeyRouter({
        users,
        auditLogs,
        requireAuth: authenticated,
        tickets,
        challenges: passkeyChallenges,
        attemptLimiter: passkeyAttemptLimiter,
        totpAttemptLimiter,
        rateLimit: passkeyRateLimit,
        resolvePasskey,
        webAuthnFactory,
        signIn,
    }));

    return router;
}
