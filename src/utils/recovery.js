// Pure helpers for password recovery and the account's email card. No React
// and no DOM here, so the branches are unit-tested directly (R23, S-01 API
// v1.2 PASSWORD-RESET-* / EMAIL-*).

/** A reset or verification token as the server issues it: 64 hex characters. */
const TOKEN_RE = /^[0-9a-fA-F]{64}$/;

/** The password rule the server enforces (S-01 API §3.4). */
export const PASSWORD_MIN = 8;
export const PASSWORD_MAX = 200;

/** Local-storage key of the "add an email" prompt dismissal (R23 D97). */
export const EMAIL_PROMPT_DISMISSED_KEY = 'email.promptDismissed';

/** True for a token of the shape the reset and verify links carry. */
export function isRecoveryToken(raw) {
    return typeof raw === 'string' && TOKEN_RE.test(raw);
}

/**
 * Client-side check of the reset form (FX-24): the two passwords must match
 * and satisfy the server's length rule. Only a form that passes this reaches
 * the server, so a submit there means a real token check.
 *
 * @returns {{ lengthOk: boolean, mismatch: boolean, ready: boolean }}
 */
export function resetPasswordReadiness(password, confirm) {
    const value = String(password ?? '');
    const lengthOk = value.length >= PASSWORD_MIN && value.length <= PASSWORD_MAX;
    const mismatch = String(confirm ?? '') !== value;
    return { lengthOk, mismatch, ready: lengthOk && !mismatch };
}

/** The email address as it travels: trimmed. The server lower-cases it. */
export function normalizeEmailAddress(raw) {
    return String(raw ?? '').trim();
}

/** An address with one @ and a dotted domain — the shape worth sending. */
export function isPlausibleEmail(raw) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizeEmailAddress(raw));
}

/**
 * Failure of PASSWORD-RESET-REQUEST, the anonymous form on /forgot-password.
 * The unified success response means a hit, a miss and a delivery failure
 * all look the same (R23 D94); only these four shapes can fail it.
 *
 *   emailInvalid  400 EMAIL_FORMAT — the address shape was refused
 *   tooMany       429 (per-IP or per-address), wait `minutes`
 *   unavailable   503 EMAIL_UNAVAILABLE — no SMTP on the server
 *   other         anything else (message shown as is)
 */
export function classifyResetRequestFailure(result) {
    const message = result?.message || '';
    if (result?.status === 400 && result?.code === 'EMAIL_FORMAT') {
        return { kind: 'emailInvalid', message };
    }
    if (result?.status === 429) {
        return { kind: 'tooMany', message, minutes: retryMinutes(result) };
    }
    if (result?.status === 503 && result?.code === 'EMAIL_UNAVAILABLE') {
        return { kind: 'unavailable', message };
    }
    return { kind: 'other', message };
}

/**
 * Failure of PASSWORD-RESET-COMPLETE. Invalid, expired, used-up and re-issued
 * links all answer the same 400 LINK_INVALID (R23 D106); a password the
 * server refused on format is shown as it is (the form pre-checks it).
 */
export function classifyResetCompleteFailure(result) {
    const message = result?.message || '';
    if (result?.status === 400 && result?.code === 'LINK_INVALID') {
        return { kind: 'invalidLink', message };
    }
    return { kind: 'other', message };
}

/**
 * Failure of EMAIL-REQUEST-VERIFICATION, the email card on the settings page
 * (R23 D111 protocol). Distinguishes the two password-proof answers: the
 * first submit carries no password and can be asked for one; a wrong one is
 * refused.
 *
 *   passwordRequired  400 PASSWORD_REQUIRED — expand the password box, resend
 *                     with it (a refused password never burns the send quota)
 *   wrongPassword     400 "Password is incorrect"
 *   emailInvalid      400 EMAIL_FORMAT
 *   taken             409 EMAIL_TAKEN — another account already uses it
 *   tooMany           429 (per account), wait `minutes`
 *   unavailable       503 EMAIL_UNAVAILABLE
 *   other             anything else
 */
export function classifyEmailRequestFailure(result) {
    const message = result?.message || '';
    if (result?.status === 400 && result?.code === 'PASSWORD_REQUIRED') {
        return { kind: 'passwordRequired', message };
    }
    if (result?.status === 400 && /password/i.test(message)) {
        return { kind: 'wrongPassword', message };
    }
    if (result?.status === 400 && result?.code === 'EMAIL_FORMAT') {
        return { kind: 'emailInvalid', message };
    }
    if (result?.status === 409 && result?.code === 'EMAIL_TAKEN') {
        return { kind: 'taken', message };
    }
    if (result?.status === 429) {
        return { kind: 'tooMany', message, minutes: retryMinutes(result) };
    }
    if (result?.status === 503 && result?.code === 'EMAIL_UNAVAILABLE') {
        return { kind: 'unavailable', message };
    }
    return { kind: 'other', message };
}

/**
 * Failure of EMAIL-VERIFY, the /verify-email landing page. A bad link is one
 * sentence for all of invalid, expired and used (D106); a 409 means another
 * account completed the same address first and the pending candidate is kept.
 */
export function classifyEmailVerifyFailure(result) {
    const message = result?.message || '';
    if (result?.status === 400 && result?.code === 'LINK_INVALID') {
        return { kind: 'invalidLink', message };
    }
    if (result?.status === 409 && result?.code === 'EMAIL_TAKEN') {
        return { kind: 'taken', message };
    }
    return { kind: 'other', message };
}

/**
 * Whole minutes from a 429's Retry-After; under a minute counts as one.
 * The header is exposed over CORS and normally arrives; if it does not, the
 * server's documented rate window (one hour) is the honest guess — promising
 * "one minute" and being refused again would be worse.
 */
const DEFAULT_RATE_WINDOW_MINUTES = 60;

function retryMinutes(result) {
    const seconds = result?.retryAfterSec;
    if (!Number.isFinite(seconds) || seconds <= 0) {
        return DEFAULT_RATE_WINDOW_MINUTES;
    }
    return Math.max(1, Math.ceil(seconds / 60));
}

/**
 * Whether the "add an email" prompt is dismissed on this device. Reading
 * localStorage can throw (privacy mode): that reads as not dismissed, so the
 * prompt comes back — the worst case is one extra hint.
 */
export function emailPromptDismissed(storage) {
    try {
        const source = storage ?? globalThis.localStorage;
        return Boolean(source?.getItem?.(EMAIL_PROMPT_DISMISSED_KEY));
    } catch {
        return false;
    }
}

/**
 * Records the dismissal on this device only (R23 D97). A failure is silent:
 * the prompt will simply be shown again next time, which is safe.
 */
export function dismissEmailPrompt(storage) {
    try {
        const source = storage ?? globalThis.localStorage;
        source?.setItem?.(EMAIL_PROMPT_DISMISSED_KEY, '1');
    } catch {
        // Local-only flag; nothing to report.
    }
}
