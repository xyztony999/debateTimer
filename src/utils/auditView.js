// Pure helpers for the two audit views — the account's own sign-in history
// and the administrator's audit log. No React and no DOM here, so the
// branches are unit-tested directly (see auditView.test.js).

/**
 * The audit event types in the nine groups of select-pool SP-12, in display
 * order. The ids are the wire values of EP-AUDIT-01; the labels come from
 * i18n (`audit.eventGroup.<group>`, `audit.event.<type>`). R21 added the
 * `announce` group with the three notice events of module P-05; R23 added the
 * `recovery` group with the five password-recovery and email events; R24
 * added the `mail` group with the two template events of module P-06 and the
 * test send; R25 appended the two mail service settings events; R26 added
 * the `brand` group with the two site-branding events of module P-08;
 * R27 appended the five passkey events to the `auth` group (EP-AUDIT-01 at
 * 40 values).
 */
export const AUDIT_EVENT_GROUPS = Object.freeze([
    {
        id: 'auth',
        types: [
            'registered', 'login_succeeded', 'login_failed', 'totp_succeeded', 'totp_failed',
            'recovery_code_used', 'totp_bound', 'totp_unbound', 'totp_reset',
            'passkey_login_succeeded', 'passkey_login_failed', 'passkey_added',
            'passkey_removed', 'passkey_renamed',
        ],
    },
    { id: 'privacy', types: ['privacy_consented'] },
    { id: 'account', types: ['user_created', 'role_changed', 'status_changed', 'password_reset', 'user_deleted'] },
    {
        id: 'content',
        types: ['registration_setting_changed', 'gallery_published', 'gallery_unpublished', 'template_deleted_by_admin'],
    },
    { id: 'announce', types: ['announce_published', 'announce_updated', 'announce_withdrawn'] },
    {
        id: 'recovery',
        types: [
            'password_reset_issued', 'password_reset_email_requested', 'password_reset_completed',
            'email_bind_requested', 'email_bind_completed',
        ],
    },
    {
        id: 'mail',
        types: [
            'mail_template_updated', 'mail_template_reset', 'mail_test_sent',
            'mail_settings_updated', 'mail_settings_cleared',
        ],
    },
    { id: 'brand', types: ['site_branding_updated', 'site_branding_cleared'] },
    { id: 'audit', types: ['audit_scrubbed'] },
]);

export const AUDIT_EVENT_TYPES = Object.freeze(
    AUDIT_EVENT_GROUPS.flatMap((group) => group.types),
);

export const AUDIT_PAGE_SIZE = 20;

/** Pages needed for `total` entries; never less than one. */
export function pageCount(total, pageSize = AUDIT_PAGE_SIZE) {
    const size = Number.isInteger(pageSize) && pageSize > 0 ? pageSize : 1;
    const count = Number(total);
    return Math.max(1, Math.ceil((Number.isFinite(count) && count > 0 ? count : 0) / size));
}

/**
 * The value of a `datetime-local` input as epoch milliseconds. The browser
 * hands over "2026-11-24T14:30" without a zone, which `Date` reads as local
 * time — what the administrator typed. Empty or unparseable → null.
 */
export function localInputToEpochMs(raw) {
    const text = String(raw ?? '').trim();
    if (!text) {
        return null;
    }
    const ms = new Date(text).getTime();
    return Number.isFinite(ms) ? ms : null;
}

/** True when both ends of the time range are set and the start is not before the end. */
export function hasInvalidRange(filters) {
    const from = localInputToEpochMs(filters?.from);
    const to = localInputToEpochMs(filters?.to);
    return from !== null && to !== null && from >= to;
}

/**
 * The query sent for AUDIT-LIST with the filters that are actually set.
 * Returns null for an invalid time range, so nothing is asked of the server
 * (the server would refuse it with 400 anyway).
 *
 * @param {{ type?: string, username?: string, from?: string, to?: string, result?: string }} filters
 */
export function buildAuditQuery(filters, page = 1) {
    if (hasInvalidRange(filters)) {
        return null;
    }
    const type = String(filters?.type ?? '').trim();
    const username = String(filters?.username ?? '').trim();
    const result = String(filters?.result ?? '').trim();
    const from = localInputToEpochMs(filters?.from);
    const to = localInputToEpochMs(filters?.to);
    return {
        page,
        pageSize: AUDIT_PAGE_SIZE,
        ...(type ? { type } : {}),
        ...(username ? { username } : {}),
        ...(result ? { result } : {}),
        ...(from !== null ? { from } : {}),
        ...(to !== null ? { to } : {}),
    };
}

const ROLES = new Set(['admin', 'user']);
const LIFECYCLE = new Set(['enabled', 'disabled']);
const MAIL_SECURITY = new Set(['starttls', 'ssl']);
const LOGIN_METHODS = new Set(['password', 'passkey']);
const PASSKEY_LOGIN_PATHS = new Set(['passwordless', 'second_factor']);
const PASSKEY_FAILURE_REASONS = new Set(['verification_failed', 'counter_regression', 'account_disabled']);

/**
 * How one `detail` value is shown:
 *   role       'admin' / 'user'            → the role wording of the users table
 *   lifecycle  'enabled' / 'disabled'      → the status wording of the users table
 *   switch     true / false (registration) → "Open" / "Closed"
 *   security   'starttls' / 'ssl'          → the encryption option labels (SP-14)
 *   method     'password' / 'passkey'      → audit.detailValue.method.* (FX-43f)
 *   path       'passwordless' / 'second_factor' → audit.detailValue.path.*
 *   passkeyReason  passkey_login_failed.reason → audit.loginReason.* (FX-43f)
 *   boolean    any other true / false      → "Yes" / "No"
 *   empty      null                        → a dash
 *   raw        anything else, as it is
 */
export function detailValueKind(type, key, raw) {
    if (raw === null || raw === undefined) {
        return 'empty';
    }
    const isChange = key === 'from' || key === 'to';
    if (key === 'role' || (type === 'role_changed' && isChange)) {
        return ROLES.has(raw) ? 'role' : 'raw';
    }
    if (type === 'status_changed' && isChange) {
        return LIFECYCLE.has(raw) ? 'lifecycle' : 'raw';
    }
    if (type === 'registration_setting_changed' && isChange) {
        return typeof raw === 'boolean' ? 'switch' : 'raw';
    }
    if (key === 'security') {
        return MAIL_SECURITY.has(raw) ? 'security' : 'raw';
    }
    // R27 (FX-43f): login_succeeded.method and passkey_login_succeeded.path
    // are shown with their wording, never as the wire value.
    if (type === 'login_succeeded' && key === 'method') {
        return LOGIN_METHODS.has(raw) ? 'method' : 'raw';
    }
    if (type === 'passkey_login_succeeded' && key === 'path') {
        return PASSKEY_LOGIN_PATHS.has(raw) ? 'path' : 'raw';
    }
    if (type === 'passkey_login_failed' && key === 'reason') {
        return PASSKEY_FAILURE_REASONS.has(raw) ? 'passkeyReason' : 'raw';
    }
    return typeof raw === 'boolean' ? 'boolean' : 'raw';
}

/**
 * The wording key of one `detail` key (FX-43f): the same `remaining` key
 * means "codes left" on recovery events but "passkeys left" on the two
 * passkey add / remove events — the event type decides before the key.
 */
export function detailLabelKey(type, key) {
    if ((type === 'passkey_added' || type === 'passkey_removed') && key === 'remaining') {
        return 'audit.detail.remainingPasskeys';
    }
    return `audit.detail.${key}`;
}

/**
 * The `detail` of one event as the list the administrator sees: keys in the
 * order the server sent them, without the ones that carry nothing. A key
 * this build has no wording for still appears (labelled by its own name), so
 * a field added later is never silently hidden.
 */
export function detailEntries(type, detail) {
    if (!detail || typeof detail !== 'object' || Array.isArray(detail)) {
        return [];
    }
    return Object.entries(detail)
        .filter(([, raw]) => raw !== undefined && raw !== null && raw !== '')
        .map(([key, raw]) => ({ key, raw, kind: detailValueKind(type, key, raw) }));
}
