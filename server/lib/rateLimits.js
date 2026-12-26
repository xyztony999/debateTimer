/**
 * Env-configured rate limiters for the API surface (thresholds and windows
 * overridable via environment variables, with the historical defaults).
 *
 * Each factory call creates an INDEPENDENT limiter with its own per-IP
 * buckets — router factories call these once per mounted instance, and tests
 * get isolated state. The underlying sliding-window limiter (and its
 * single-process caveat) lives in rateLimit.js.
 */
import { createAttemptLimiter, createKeyedRequestLimiter, createRateLimiter } from './rateLimit.js';

function positiveNumber(value, fallback) {
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

/** POST /api/auth/login — anonymous password check, the brute-force target. */
export function createLoginRateLimiter(env = process.env) {
    return createRateLimiter({
        windowMs: positiveNumber(env.AUTH_LOGIN_RATE_WINDOW_MS, 900_000),
        max: positiveNumber(env.AUTH_LOGIN_RATE_MAX, 20),
    });
}

/** POST /api/auth/register — abuse surface while registration is open. */
export function createRegisterRateLimiter(env = process.env) {
    return createRateLimiter({
        windowMs: positiveNumber(env.AUTH_REGISTER_RATE_WINDOW_MS, 3_600_000),
        max: positiveNumber(env.AUTH_REGISTER_RATE_MAX, 10),
    });
}

/** /api/display — anonymous share-token surface (SSE counts once at connect). */
export function createDisplayRateLimiter(env = process.env) {
    return createRateLimiter({
        windowMs: positiveNumber(env.DISPLAY_RATE_WINDOW_MS, 60_000),
        max: positiveNumber(env.DISPLAY_RATE_MAX, 60),
    });
}

/** /api/gallery — anonymous browse + logged-in copy share one bucket per IP. */
export function createGalleryRateLimiter(env = process.env) {
    return createRateLimiter({
        windowMs: positiveNumber(env.GALLERY_RATE_WINDOW_MS, 60_000),
        max: positiveNumber(env.GALLERY_RATE_MAX, 120),
    });
}

/** /api/privacy — anonymous privacy-notice reads (R20). */
export function createPrivacyRateLimiter(env = process.env) {
    return createRateLimiter({
        windowMs: positiveNumber(env.PRIVACY_RATE_WINDOW_MS, 60_000),
        max: positiveNumber(env.PRIVACY_RATE_MAX, 60),
    });
}

/**
 * /api/site/branding — anonymous brand reads (R26, P-08): every unsigned page
 * load takes the brand JSON (and often the logo bytes with it), so both
 * endpoints share one per-IP bucket at the gallery order of magnitude (DA-8).
 */
export function createSiteBrandingRateLimiter(env = process.env) {
    return createRateLimiter({
        windowMs: positiveNumber(env.BRANDING_RATE_WINDOW_MS, 60_000),
        max: positiveNumber(env.BRANDING_RATE_MAX, 120),
    });
}

/**
 * Second-factor attempts, keyed per ACCOUNT (not per IP): 5 failures per
 * 15 minutes. TOTP codes and recovery codes share one counter so neither is
 * a parallel guessing channel (R20 D56).
 */
export function createTotpAttemptLimiter(env = process.env) {
    return createAttemptLimiter({
        windowMs: positiveNumber(env.TOTP_ATTEMPT_RATE_WINDOW_MS, 900_000),
        max: positiveNumber(env.TOTP_ATTEMPT_RATE_MAX, 5),
    });
}

// --- Recovery & email flows (R23, EP-PROTECT-01/05) -------------------------

/**
 * POST /api/auth/password/request-reset — per-IP brake on the anonymous
 * reset-request form (10 per hour by default). Mounted ahead of the handler,
 * so it counts even requests the handler then answers 503/400 — like the
 * register limiter, which also counts while registration is closed.
 */
export function createPasswordResetRequestRateLimiter(env = process.env) {
    return createRateLimiter({
        windowMs: positiveNumber(env.AUTH_PASSWORD_RESET_RATE_WINDOW_MS, 3_600_000),
        max: positiveNumber(env.AUTH_PASSWORD_RESET_RATE_MAX, 10),
    });
}

/**
 * POST /api/auth/password/request-reset — second key, the NORMALISED email
 * address (5 per hour by default): one address must not be flooded with reset
 * mail from many IPs. Reached only after the 503 availability check and the
 * format check inside the handler, so requests answered 400/503 never enter
 * this key (the per-IP key does; see above). Counted whether or not the
 * address matches an account, so response timing/counting cannot probe
 * account existence (R23 D104).
 */
export function createPasswordResetEmailRateLimiter(env = process.env) {
    return createKeyedRequestLimiter({
        windowMs: positiveNumber(env.AUTH_PASSWORD_RESET_EMAIL_RATE_WINDOW_MS, 3_600_000),
        max: positiveNumber(env.AUTH_PASSWORD_RESET_EMAIL_RATE_MAX, 5),
    });
}

/**
 * POST /api/auth/email/request-verification — per-ACCOUNT brake on
 * verification mails (5 per hour by default): a signed-in session must not
 * turn the mail channel into a harassment tool.
 */
export function createEmailBindRateLimiter(env = process.env) {
    return createKeyedRequestLimiter({
        windowMs: positiveNumber(env.EMAIL_BIND_RATE_WINDOW_MS, 3_600_000),
        max: positiveNumber(env.EMAIL_BIND_RATE_MAX, 5),
    });
}

/**
 * POST /api/auth/register — second key for sign-ups that carry an email
 * address (R24 D28): keyed by the NORMALISED ADDRESS (5 per hour by default),
 * counted whether or not the address is taken, so one address cannot be
 * flooded with verification mails through the registration form. Rides on
 * top of the per-IP register limiter — either key hitting means 429.
 */
export function createRegisterEmailRateLimiter(env = process.env) {
    return createKeyedRequestLimiter({
        windowMs: positiveNumber(env.AUTH_REGISTER_EMAIL_RATE_WINDOW_MS, 3_600_000),
        max: positiveNumber(env.AUTH_REGISTER_EMAIL_RATE_MAX, 5),
    });
}

/**
 * Passkey anonymous endpoints (R27, EP-PROTECT-05 `passkeyAnonymous`): the
 * four pre-login passkey endpoints (request-login / login / request-verify /
 * verify) share ONE per-IP bucket, 60 requests per 15 minutes by default.
 * Mounted ahead of the handlers, so requests answered 503 (feature disabled)
 * or 400 (bad challenge) count too.
 */
export function createPasskeyRateLimiter(env = process.env) {
    return createRateLimiter({
        windowMs: positiveNumber(env.AUTH_PASSKEY_RATE_WINDOW_MS, 900_000),
        max: positiveNumber(env.AUTH_PASSKEY_RATE_MAX, 60),
    });
}

/**
 * Passkey verification failures, keyed per ACCOUNT (EP-PROTECT-05
 * `passkeyAttempt`): 5 failures per 15 minutes by default. A second,
 * independent instance of the attempt limiter — separate from the TOTP
 * counter (TOTP_ATTEMPT_RATE_*), so one path being limited never blocks the
 * other. Counted only once a credential resolves to an account; reset on
 * success.
 */
export function createPasskeyAttemptLimiter(env = process.env) {
    return createAttemptLimiter({
        windowMs: positiveNumber(env.PASSKEY_ATTEMPT_RATE_WINDOW_MS, 900_000),
        max: positiveNumber(env.PASSKEY_ATTEMPT_RATE_MAX, 5),
    });
}

/**
 * POST /api/admin/mail/test — per-ACCOUNT brake on test sends (R24 add-on
 * D161, 5 per hour by default): every call is a real SMTP delivery. The key
 * is the account, not the IP — the admin surface is signed in, and an
 * account key survives network changes.
 */
export function createMailTestRateLimiter(env = process.env) {
    return createKeyedRequestLimiter({
        windowMs: positiveNumber(env.MAIL_TEST_RATE_WINDOW_MS, 3_600_000),
        max: positiveNumber(env.MAIL_TEST_RATE_MAX, 5),
    });
}
