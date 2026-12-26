// Pure helpers for the passkey card (S-01-account PageSpec §5.1a) and the
// passkey-coupled facts elsewhere: rename / remove failure branches, the
// administrator's two-step state wording, and the extra line shown under a
// passkey sign-in event. No React, no DOM — the branches are unit-tested.

export const PASSKEY_NAME_MIN = 1;
export const PASSKEY_NAME_MAX = 64;
export const DEFAULT_PASSKEY_LIMIT = 5;

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;

/**
 * Rename / confirm pre-check (FX-226): trimmed 1–64 characters without
 * control characters (no line breaks). Mirrors the server's own rule.
 */
export function isValidPasskeyName(raw) {
    if (typeof raw !== 'string') {
        return false;
    }
    const name = raw.trim();
    return name.length >= PASSKEY_NAME_MIN
        && name.length <= PASSKEY_NAME_MAX
        && !CONTROL_CHARS_RE.test(name);
}

/** Positive integer limits from the server; anything else reads as 5 (FX-215). */
export function normalizePasskeyLimit(limit) {
    return Number.isInteger(limit) && limit > 0 ? limit : DEFAULT_PASSKEY_LIMIT;
}

/** True when the list has reached the account's limit (FX-217). */
export function hasReachedPasskeyLimit(passkeys, limit) {
    const count = Array.isArray(passkeys) ? passkeys.length : 0;
    return count >= normalizePasskeyLimit(limit);
}

/**
 * FX-219 safeguard: an administrator without an authenticator app keeps
 * their last passkey. The Remove button is not rendered for that one row.
 */
export function isLastPasskeyLocked(status, count) {
    return status?.enforced === true && status?.enabled !== true && count === 1;
}

/**
 * PASSKEY-RENAME failure (FX-226):
 *   nameInvalid  400 PASSKEY_NAME_INVALID → said inside the form
 *   notFound     404 PASSKEY_NOT_FOUND    → close, reload, notify
 *   other        anything else, message shown as is
 */
export function classifyPasskeyRenameFailure(result) {
    const message = result?.message || '';
    if (result?.status === 400 && result?.code === 'PASSKEY_NAME_INVALID') {
        return { kind: 'nameInvalid', message };
    }
    if (result?.status === 404) {
        return { kind: 'notFound', message };
    }
    return { kind: 'other', message };
}

/**
 * PASSKEY-REMOVE failure (FX-228):
 *   wrongPassword  400 PASSWORD_REQUIRED or a refused password → field marked, wrongPassword
 *   lastMethod     403 PASSKEY_LAST_METHOD → dialog alert
 *   notFound       404 PASSKEY_NOT_FOUND   → close, reload, notify
 *   other          anything else, message shown as is
 */
export function classifyPasskeyRemoveFailure(result) {
    const message = result?.message || '';
    if (result?.status === 404) {
        return { kind: 'notFound', message };
    }
    if (result?.status === 403 && result?.code === 'PASSKEY_LAST_METHOD') {
        return { kind: 'lastMethod', message };
    }
    if (result?.status === 400 && (result?.code === 'PASSWORD_REQUIRED' || /password/i.test(message))) {
        return { kind: 'wrongPassword', message };
    }
    return { kind: 'other', message };
}

/**
 * The users table's "Two-step" column, four states (FX-43a): a missing
 * `passkeyCount` (an older server) counts as 0.
 */
export function adminTotpState(row) {
    const totp = row?.totpEnabled === true;
    const passkey = Number.isFinite(row?.passkeyCount) && row.passkeyCount > 0;
    if (totp && passkey) {
        return { labelKey: 'admin.totpBoth', color: 'success' };
    }
    if (totp) {
        return { labelKey: 'admin.totpOn', color: 'success' };
    }
    if (passkey) {
        return { labelKey: 'admin.passkeyOnly', color: 'default' };
    }
    return { labelKey: 'admin.totpOff', color: 'default' };
}

/** FX-43b: "Reset two-step" shows for someone else's row with an authenticator or a passkey. */
export function canResetTotp(row, selfId) {
    if (!row || row.id === selfId) {
        return false;
    }
    return row.totpEnabled === true || (Number.isFinite(row.passkeyCount) && row.passkeyCount > 0);
}

/** FX-43d: the admin home account row, three states. */
export function selfTotpSummary(selfTotp) {
    if (selfTotp?.enabled === true) {
        return { key: 'admin.home.selfTotpOn', count: 0 };
    }
    const count = Number.isFinite(selfTotp?.passkeyCount) && selfTotp.passkeyCount > 0
        ? selfTotp.passkeyCount
        : 0;
    if (count > 0) {
        return { key: 'admin.home.selfTotpPasskey', count };
    }
    return { key: 'admin.home.selfTotpOff', count: 0 };
}

/**
 * The extra caption line under a sign-in history event (FX-179a):
 *   - a failure with a reason → audit.loginReason.<reason>
 *   - login_succeeded with detail.method === 'passkey' → "With a passkey"
 *   - passkey_login_succeeded with a known path → audit.loginPath.<path>
 * Everything else (including a stored event without detail) has no line.
 */
export function loginEventNote(item) {
    const detail = item?.detail && typeof item.detail === 'object' ? item.detail : {};
    if (item?.result === 'failure' && typeof detail.reason === 'string' && detail.reason) {
        return { key: `audit.loginReason.${detail.reason}`, fallback: detail.reason };
    }
    if (item?.type === 'login_succeeded' && detail.method === 'passkey') {
        return { key: 'audit.loginMethod.passkey', fallback: 'passkey' };
    }
    if (item?.type === 'passkey_login_succeeded') {
        if (detail.path === 'passwordless' || detail.path === 'second_factor') {
            return { key: `audit.loginPath.${detail.path}`, fallback: detail.path };
        }
    }
    return null;
}
