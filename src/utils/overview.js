// Pure helpers for the admin card home page (admin-page v2.0 §4.9 →
// v3.0 FX-40a~40e, A10 v1.4). No React and no MUI here, so the branches are
// unit-tested directly.

// The announcement card shows the notice text as it is, cut off at 80
// characters with an ellipsis (FX-40b).
export const OVERVIEW_ANNOUNCEMENT_MAX = 80;

/**
 * The announcement text for the announcement card: plain text as sent,
 * trimmed, and when longer than 80 characters cut at exactly 80 with an
 * ellipsis.
 */
export function truncateOverviewAnnouncement(text) {
    const raw = String(text ?? '').trim();
    if (raw.length <= OVERVIEW_ANNOUNCEMENT_MAX) {
        return raw;
    }
    return `${raw.slice(0, OVERVIEW_ANNOUNCEMENT_MAX)}…`;
}

/**
 * The actor → subject line of one recent-activity row: the usernames as the
 * server sent them, a dash for a subject that a deleted account left empty.
 * An event without an actor (scrubbed or system-side) shows only who it was
 * about (FX-40e: "操作者为空时只显示所涉").
 */
export function overviewParticipants({ actor, subject } = {}) {
    const actorName = actor?.username;
    const subjectName = subject?.username;
    if (!actorName) {
        return subjectName || '—';
    }
    return `${actorName} → ${subjectName || '—'}`;
}

/**
 * The wording key for a counted phrase: `count` of 1 takes the `_one` key
 * (the project's plural convention, see i18n.security.test.js), anything
 * else the base key (FX-40b; the template totals and the audit total).
 */
export function pluralCountKey(baseKey, count) {
    return Number(count) === 1 ? `${baseKey}_one` : baseKey;
}

/**
 * How many new accounts the users card mentions: only a positive integer
 * earns the supplementary line; 0, a missing value or a negative one hides
 * it (FX-40b).
 */
export function newUsers7dCount(summary) {
    const count = summary?.newUsers7d;
    return Number.isInteger(count) && count > 0 ? count : 0;
}

/**
 * The time of the latest audit entry for the audit card's supplementary
 * line, or null when there are no entries (FX-40b: items empty → no line).
 */
export function auditLatestAt(summary) {
    const items = summary?.recentAudit?.items;
    if (!Array.isArray(items) || items.length === 0) {
        return null;
    }
    const at = items[0]?.at;
    return at === undefined ? null : at;
}

/**
 * The four-way status wording of the mail card (FX-40c, EP-IDENT-04 +
 * EP-MAIL-03). Every wording is a key in the `admin.home.*` group:
 *   configured + source admin → mailOnAdmin
 *   configured + source env   → mailOnEnv
 *   off + missing password    → mailOffPassword
 *   otherwise off             → mailOff (missing list appended separately)
 */
export function mailCardStatusKey(mail) {
    if (mail?.configured && mail.source === 'admin') {
        return 'admin.home.mailOnAdmin';
    }
    if (mail?.configured && mail.source === 'env') {
        return 'admin.home.mailOnEnv';
    }
    const missing = Array.isArray(mail?.missing) ? mail.missing : [];
    if (missing.includes('password')) {
        return 'admin.home.mailOffPassword';
    }
    return 'admin.home.mailOff';
}

/**
 * The `missing` categories of EP-MAIL-03 mapped to the wording keys shared
 * by the home mail card and the mail area's status block (FX-40c): host →
 * server address, from → sender, link_base → site address. `password` is
 * never part of the list — it has its own sentence (mailOffPassword /
 * offPassword). Unknown categories are ignored.
 */
export function mailMissingKeys(missing) {
    const KEYS = {
        host: 'admin.mail.settings.missingHost',
        from: 'admin.mail.settings.missingFrom',
        link_base: 'admin.mail.settings.missingLinkBase',
    };
    if (!Array.isArray(missing)) {
        return [];
    }
    return missing.map((category) => KEYS[category]).filter(Boolean);
}

/**
 * The connector between the missing-category names (FX-40c): a Chinese
 * enumeration comma, or ", " in English and French.
 */
export function mailMissingSeparator(language) {
    return String(language ?? '').toLowerCase().startsWith('zh') ? '、' : ', ';
}

/**
 * Which supplementary line the site-settings card carries (FX-40b):
 *   'changed' — an administrator set it and the time is known
 *   'default' — the server default is in force
 *   'none'    — an admin-set value without a time (nothing to say)
 */
export function registrationNoteKind(registration) {
    if (registration?.source === 'admin' && registration.updatedAt) {
        return 'changed';
    }
    if (registration?.source === 'env') {
        return 'default';
    }
    return 'none';
}
