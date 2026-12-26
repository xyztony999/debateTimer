/**
 * Security and account audit log (module P-04, round R20).
 *
 * One append-only record per security-relevant fact. The log deliberately
 * holds very little: which event, when, who acted, which account it concerned,
 * the source IP when there is a basis to record it, and a small set of
 * event-specific fields. Never request bodies, passwords, one-time codes,
 * recovery codes, session tokens or user content — the whitelist below makes
 * that a property of the code rather than of each caller's discipline.
 *
 * Whether an IP is recorded follows "inform first, then collect" (R20 D50):
 *   anonymous_attempt — failed sign-in / second-factor attempts by someone
 *                       who is not signed in; the sign-in page shows the
 *                       notice before the form.
 *   consented          — the acting account agreed to the CURRENT notice.
 *   not_consented      — no agreement yet: the event is kept, the IP is not.
 *   system             — no request behind it (scripts, retention).
 *
 * Retention is 184 days (user decision 2026-11-24), enforced through a TTL
 * index on `expireAt`. It is a single constant on purpose.
 */
import { isIPv6 } from 'node:net';
import { PRIVACY_NOTICE_VERSION } from './privacyNotices.js';
import { parseObjectId } from './ids.js';
import { isValidPublicOrigin } from './resetTokens.js';

export const AUDIT_RETENTION_DAYS = 184;
const DAY_MS = 24 * 60 * 60 * 1000;

const ROLE_VALUES = new Set(['admin', 'user']);
const LIFECYCLE_VALUES = new Set(['enabled', 'disabled']);
// login_failed reasons (EP-AUDIT-03) — narrowed per event type below: the
// passkey failure event has its own vocabulary (EP-AUDIT-04, R27).
const LOGIN_FAILURE_REASON_VALUES = new Set(['invalid_credentials', 'account_disabled']);
const PASSKEY_FAILURE_REASON_VALUES = new Set(['verification_failed', 'counter_regression', 'account_disabled']);
// totp_failed method (EP-IDENT-05)…
const TOTP_METHOD_VALUES = new Set(['code', 'recovery_code']);
// …versus how a session was established (EP-IDENT-13, R27): login_succeeded.
const LOGIN_METHOD_VALUES = new Set(['password', 'passkey']);
// Which passkey sign-in path ran (EP-IDENT-14, R27): passkey_login_succeeded.
const PASSKEY_LOGIN_PATH_VALUES = new Set(['passwordless', 'second_factor']);
// How a two-factor change was made…
const TOTP_CHANNEL_VALUES = new Set(['self', 'forced_enrollment', 'admin', 'cli']);
// …where a password-reset link came from (EP-IDENT-10, R23): the password
// reset events narrow `channel` to this vocabulary, the totp_* events to the
// one above.
const PASSWORD_RESET_CHANNEL_VALUES = new Set(['admin', 'email', 'script']);
// First binding vs. change of an email address, and (R24) a candidate created
// together with a sign-up (EP-IDENT-11 third value `register`).
const EMAIL_ACTION_VALUES = new Set(['bind', 'change', 'register']);
// The only email form audit details may hold: first local-part character +
// "***@" + a dotted domain. A full address must never reach the log (R23 D98).
const MASKED_ADDRESS_RE = /^.\*\*\*@[^\s@]+\.[^\s@]+$/;
// Mail template identity (R24, module P-06): the closed six-key set — detail
// records the key, never the content (DA-12).
const MAIL_TEMPLATE_TYPE_VALUES = new Set(['password_reset', 'email_verify']);
const MAIL_TEMPLATE_LANGUAGE_VALUES = new Set(['zh-Hans', 'en', 'fr-CA']);
// …versus where an agreement to the privacy notice was given.
const CONSENT_CHANNEL_VALUES = new Set(['register', 'login_gate']);
const UNPUBLISH_BY_VALUES = new Set(['owner', 'admin']);
// Announcement levels (EP-ANN-01, module P-05, round R21): the only values the
// announce_* events may record. One source for the whitelist validator here
// and for the announcements route.
export const ANNOUNCE_LEVEL_VALUES = Object.freeze(['normal', 'important']);
const ANNOUNCE_LEVEL_SET = new Set(ANNOUNCE_LEVEL_VALUES);
// Mail service encryption methods (EP-MAIL-02, module P-06, round R25): one
// source shared by the audit validator and the mail-settings save validation
// (P-06 API §4.4.7). Two encrypted options only — no plaintext option.
export const MAIL_SECURITY_VALUES = Object.freeze(['starttls', 'ssl']);
const MAIL_SECURITY_SET = new Set(MAIL_SECURITY_VALUES);
// Official-site switch values (EP-BRAND-02, module P-08, round R26): the
// `mode` summary of the site_branding_updated event and the same closed set
// the branding save validation accepts. Defined here so the audit whitelist
// and the save validation share one vocabulary.
export const SITE_MODE_VALUES = Object.freeze(['site', 'app']);
const SITE_MODE_SET = new Set(SITE_MODE_VALUES);
const SITE_BRANDING_COLOR_RE = /^#[0-9a-f]{6}$/;
const SMTP_HOST_MAX_LENGTH = 253;
const SMTP_HOST_LABEL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

/**
 * SMTP host rule (P-06 API §4.4.10 step 2 / P-04 audit `host` validator):
 * 1–253 characters; dotted hostname / IPv4 labels (each 1–63 characters,
 * starting and ending alphanumeric), or a bracketed IPv6 literal. Defined
 * here so the audit whitelist and the save validation share the same rule.
 */
export function isSmtpHost(value) {
    if (typeof value !== 'string') {
        return false;
    }
    if (value.length === 0 || value.length > SMTP_HOST_MAX_LENGTH) {
        return false;
    }
    if (value.startsWith('[') || value.endsWith(']')) {
        if (!(value.startsWith('[') && value.endsWith(']'))) {
            return false;
        }
        return isIPv6(value.slice(1, -1));
    }
    return value.split('.').every((label) => SMTP_HOST_LABEL_RE.test(label));
}
// Same shape the sign-up form enforces; anything else is not stored.
const ATTEMPTED_USERNAME_RE = /^[a-z0-9_]{3,32}$/;

function isCount(value) {
    return Number.isInteger(value) && value >= 0;
}

const FIELD_VALIDATORS = {
    role: (v) => ROLE_VALUES.has(v),
    // R27: reason is narrowed by event type — login_failed speaks EP-AUDIT-03
    // (invalid_credentials / account_disabled), passkey_login_failed speaks
    // EP-AUDIT-04 (verification_failed / counter_regression / account_disabled).
    reason: (v, type) => (
        type === 'passkey_login_failed'
            ? PASSKEY_FAILURE_REASON_VALUES.has(v)
            : LOGIN_FAILURE_REASON_VALUES.has(v)
    ),
    // R27: method is narrowed by event type — totp_failed uses EP-IDENT-05,
    // login_succeeded uses EP-IDENT-13 (EP-AUDIT-01/P-04 API v1.7 PA-10/PA-11).
    method: (v, type) => (
        type === 'login_succeeded'
            ? LOGIN_METHOD_VALUES.has(v)
            : TOTP_METHOD_VALUES.has(v)
    ),
    path: (v) => PASSKEY_LOGIN_PATH_VALUES.has(v),
    channel: (v, type) => (
        type === 'privacy_consented'
            ? CONSENT_CHANNEL_VALUES.has(v)
            : type.startsWith('password_reset_')
                ? PASSWORD_RESET_CHANNEL_VALUES.has(v)
                : TOTP_CHANNEL_VALUES.has(v)
    ),
    // Recovery & email events (R23): only the masked address may be stored —
    // the validator makes a full address un-storable in the first place.
    maskedAddress: (v) => typeof v === 'string' && MASKED_ADDRESS_RE.test(v),
    // Mail service configuration (R25, P-06): same host rule and security
    // vocabulary as the save validation; the sender address is recorded masked
    // only; hasPassword is a boolean. Never a password, envelope or account.
    host: isSmtpHost,
    port: (v) => Number.isInteger(v) && v >= 1 && v <= 65535,
    security: (v) => MAIL_SECURITY_SET.has(v),
    fromMasked: (v) => typeof v === 'string' && MASKED_ADDRESS_RE.test(v),
    hasPassword: (v) => typeof v === 'boolean',
    action: (v) => EMAIL_ACTION_VALUES.has(v),
    // Mail template events (R24, P-06): the key parts and the trimmed lengths
    // of the saved copy — the subject/body text itself is never stored (DA-12).
    type: (v) => MAIL_TEMPLATE_TYPE_VALUES.has(v),
    language: (v) => MAIL_TEMPLATE_LANGUAGE_VALUES.has(v),
    subjectLength: isCount,
    bodyLength: isCount,
    version: (v) => typeof v === 'string' && /^[0-9A-Za-z.-]{1,32}$/.test(v),
    attemptedUsername: (v) => typeof v === 'string' && ATTEMPTED_USERNAME_RE.test(v),
    rebind: (v) => typeof v === 'boolean',
    recoveryCodeCount: isCount,
    // remaining reuses the count validator; the passkey events narrow it to
    // 0–5 (the per-account cap) by event type (P-04 API v1.7 PA-10).
    remaining: (v, type) => (
        isCount(v) && ((type === 'passkey_added' || type === 'passkey_removed') ? v <= 5 : true)
    ),
    deleted: isCount,
    anonymized: isCount,
    by: (v) => UNPUBLISH_BY_VALUES.has(v),
    // Announcement summaries (R21): the level, a few booleans and the trimmed
    // text length — never the text or the link value itself (P-05 DA-6).
    level: (v) => ANNOUNCE_LEVEL_SET.has(v),
    hasLink: (v) => typeof v === 'boolean',
    hasOfflineAt: (v) => typeof v === 'boolean',
    textLength: isCount,
    templateId: (v) => v instanceof Object && /^[0-9a-f]{24}$/.test(String(v)),
    from: (v, type) => (
        type === 'registration_setting_changed'
            ? v === null || typeof v === 'boolean'
            : ROLE_VALUES.has(v) || LIFECYCLE_VALUES.has(v)
    ),
    to: (v, type) => (
        type === 'registration_setting_changed'
            ? typeof v === 'boolean'
            : ROLE_VALUES.has(v) || LIFECYCLE_VALUES.has(v)
    ),
    // Site branding summaries (R26, P-08, DA-11): the trimmed length of the
    // site name, whether a logo is set, the public color, the public site
    // address and the mode. The name itself and the logo bytes never enter —
    // P-04 PRD §3.4 negative list.
    nameLength: isCount,
    hasLogo: (v) => typeof v === 'boolean',
    color: (v) => typeof v === 'string' && SITE_BRANDING_COLOR_RE.test(v),
    publicBase: (v) => isValidPublicOrigin(v),
    mode: (v) => SITE_MODE_SET.has(v),
};

/** event type -> the only `detail` keys it may carry. */
export const AUDIT_DETAIL_KEYS = Object.freeze({
    registered: ['role'],
    // R27: how the session was established (EP-IDENT-13 password / passkey);
    // pre-R27 events have no detail and read as password sign-ins.
    login_succeeded: ['method'],
    login_failed: ['reason', 'attemptedUsername'],
    totp_succeeded: [],
    totp_failed: ['method'],
    recovery_code_used: ['remaining'],
    totp_bound: ['channel', 'rebind', 'recoveryCodeCount'],
    totp_unbound: ['channel'],
    totp_reset: ['channel'],
    privacy_consented: ['version', 'channel'],
    user_created: ['role'],
    role_changed: ['from', 'to'],
    status_changed: ['from', 'to'],
    password_reset: [],
    user_deleted: [],
    registration_setting_changed: ['from', 'to'],
    gallery_published: ['templateId'],
    gallery_unpublished: ['templateId', 'by'],
    template_deleted_by_admin: ['templateId'],
    announce_published: ['level', 'hasLink', 'textLength', 'hasOfflineAt'],
    announce_updated: ['level', 'hasLink', 'textLength', 'hasOfflineAt'],
    announce_withdrawn: [],
    audit_scrubbed: ['deleted', 'anonymized'],
    // Recovery & email (R23, EP-AUDIT-01 #21~#25). All success-class: a
    // high-entropy token has no brute-force surface, so no failure events
    // exist (D98). Only masked addresses — never a token or a full address.
    password_reset_issued: ['channel'],
    password_reset_email_requested: ['maskedAddress'],
    password_reset_completed: ['channel'],
    email_bind_requested: ['action', 'maskedAddress'],
    email_bind_completed: ['action', 'maskedAddress'],
    // Mail template management (R24, module P-06). Both are success-class: a
    // save that fails validation writes neither storage nor an event, and a
    // reset of an untouched key is an idempotent replay (DA-11). Only the key
    // and the lengths are recorded — never the subject or the body (DA-12).
    mail_template_updated: ['type', 'language', 'subjectLength', 'bodyLength'],
    mail_template_reset: ['type', 'language'],
    // The admin test send (R24 add-on D160~D163): a real outbound mail, so the
    // outcome is a fact worth keeping whether it succeeded or not. Detail is
    // the masked recipient only — no reason, no body (the redacted failure
    // summary goes to the server log).
    mail_test_sent: ['maskedAddress'],
    // Mail service configuration (R25, module P-06, DA-19/DA-20). Both are
    // always success-class: a rejected save writes no storage or event and a
    // clear without a stored record is an idempotent replay. Detail is a
    // summary only — host, port, encryption method, masked sender address and
    // whether a password is set; never the password, envelope or account.
    mail_settings_updated: ['host', 'port', 'security', 'fromMasked', 'hasPassword'],
    mail_settings_cleared: [],
    // Site branding management (R26, module P-08, DA-11). Both are always
    // success-class: a rejected save writes no storage or event and a clear
    // without a stored record is an idempotent replay. Detail is a summary
    // only — name length, logo presence, the public color and site address,
    // the mode; never the logo bytes or the site name itself.
    site_branding_updated: ['nameLength', 'hasLogo', 'color', 'publicBase', 'mode'],
    site_branding_cleared: [],
    // Passkey events (R27, module S-01-08, EP-AUDIT-01 #33~#37). Details are
    // summaries only: which path, why it failed, how many remain, how long
    // the new name is — never a credential id, public key or full name.
    passkey_login_succeeded: ['path'],
    passkey_login_failed: ['reason'],
    passkey_added: ['remaining'],
    passkey_removed: ['remaining'],
    passkey_renamed: ['nameLength'],
});

export const AUDIT_EVENT_TYPES = Object.freeze(Object.keys(AUDIT_DETAIL_KEYS));

// Event types that may carry result:"failure" (P-04 AUDIT_FAILURE_TYPES).
// mail_test_sent joined in R24 (D162): the test send is the first admin-
// triggered governance action whose FAILURE is an expected, recorded outcome —
// the whole point of the test is to expose a broken channel configuration.
// passkey_login_failed joined in R27: a signature-counter regression is a
// possible cloned-authenticator signal the account owner must be able to see.
const FAILURE_TYPES = new Set(['login_failed', 'totp_failed', 'mail_test_sent', 'passkey_login_failed']);
export const AUDIT_FAILURE_TYPES = Object.freeze([...FAILURE_TYPES]);

/** Event types a regular account may see in "my sign-in history". */
export const AUDIT_SELF_TYPES = Object.freeze([
    'login_succeeded',
    'login_failed',
    'totp_succeeded',
    'totp_failed',
    'recovery_code_used',
    // R23 (D98): facts about the account's own safety are visible to its
    // owner — a link was issued FOR me, my password was reset, my email
    // changed. The two request-type events stay out as noise.
    'password_reset_issued',
    'password_reset_completed',
    'email_bind_completed',
    // R27 (D298): passkey sign-ins and passkey additions/removals are account
    // safety facts; renaming a passkey is noise and stays admin-only.
    'passkey_login_succeeded',
    'passkey_login_failed',
    'passkey_added',
    'passkey_removed',
]);

export const AUDIT_ADMIN_MAX_PAGE_SIZE = 100;
export const AUDIT_SELF_MAX_PAGE_SIZE = 50;

export const CONSENT = Object.freeze({
    ANONYMOUS_ATTEMPT: 'anonymous_attempt',
    CONSENTED: 'consented',
    NOT_CONSENTED: 'not_consented',
    SYSTEM: 'system',
});

/** Thrown when a caller tries to record something outside the whitelist. */
export class AuditShapeError extends Error {
    constructor(message) {
        super(message);
        this.name = 'AuditShapeError';
    }
}

/** 'consented' only when the account agreed to the CURRENT notice version. */
export function consentOf(userDoc) {
    return userDoc?.privacy?.version === PRIVACY_NOTICE_VERSION
        ? CONSENT.CONSENTED
        : CONSENT.NOT_CONSENTED;
}

/** req.ip with the IPv4-mapped prefix removed ("::ffff:203.0.113.7" → "203.0.113.7"). */
export function clientIp(req) {
    const raw = req?.ip;
    if (typeof raw !== 'string' || raw.length === 0) {
        return null;
    }
    const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(raw);
    return mapped ? mapped[1] : raw;
}

/** The single place that decides whether an event carries an IP. */
export function ipFor(consent, req) {
    if (consent === CONSENT.ANONYMOUS_ATTEMPT || consent === CONSENT.CONSENTED) {
        return clientIp(req);
    }
    return null;
}

/** Hides the identifying tail of an IP for the viewer's own failed attempts. */
export function maskIp(ip) {
    if (typeof ip !== 'string' || ip.length === 0) {
        return ip ?? null;
    }
    if (ip.includes('.')) {
        const parts = ip.split('.');
        return parts.length === 4 ? `${parts[0]}.${parts[1]}.${parts[2]}.*` : ip;
    }
    if (ip.includes(':')) {
        const groups = ip.split(':').filter((group) => group.length > 0);
        return groups.length > 4 ? `${groups.slice(0, 4).join(':')}::/64` : ip;
    }
    return ip;
}

export function expireAtFor(at, days = AUDIT_RETENTION_DAYS) {
    return new Date(at.getTime() + days * DAY_MS);
}

function isValidId(value) {
    if (value === null || value === undefined) {
        return true;
    }
    return value instanceof Object && /^[0-9a-f]{24}$/.test(String(value));
}

/**
 * Builds and validates the document for one audit event. Throws AuditShapeError
 * for anything outside the whitelist so a misuse fails in development.
 */
export function buildAuditEvent({
    type,
    result,
    consent,
    req,
    actorUserId = null,
    subjectUserId = null,
    detail = {},
    now = new Date(),
}) {
    if (!AUDIT_EVENT_TYPES.includes(type)) {
        throw new AuditShapeError(`Unknown audit event type: ${String(type)}`);
    }
    // mail_test_sent (R24 D162) records whichever way the delivery ended —
    // the test exists to expose a broken channel, so both outcomes are facts.
    const resultOk = type === 'mail_test_sent'
        ? result === 'success' || result === 'failure'
        : result === (FAILURE_TYPES.has(type) ? 'failure' : 'success');
    if (!resultOk) {
        const expected = FAILURE_TYPES.has(type) ? 'failure' : 'success';
        throw new AuditShapeError(`Audit event ${type} must have result "${expected}"`);
    }
    if (detail === null || typeof detail !== 'object' || Array.isArray(detail)) {
        throw new AuditShapeError(`Audit event ${type}: detail must be a plain object`);
    }
    const allowed = AUDIT_DETAIL_KEYS[type];
    const cleanDetail = {};
    for (const [key, value] of Object.entries(detail)) {
        if (!allowed.includes(key)) {
            throw new AuditShapeError(`Audit event ${type}: detail key "${key}" is not allowed`);
        }
        if (value === undefined) {
            continue;
        }
        if (!FIELD_VALIDATORS[key](value, type)) {
            throw new AuditShapeError(`Audit event ${type}: invalid value for detail key "${key}"`);
        }
        cleanDetail[key] = value;
    }
    if (!isValidId(actorUserId) || !isValidId(subjectUserId)) {
        throw new AuditShapeError(`Audit event ${type}: actor/subject must be ObjectIds or null`);
    }
    return {
        type,
        at: now,
        expireAt: expireAtFor(now),
        result,
        actorUserId: actorUserId ?? null,
        subjectUserId: subjectUserId ?? null,
        ip: ipFor(consent, req),
        detail: cleanDetail,
    };
}

/**
 * Appends one audit event. Callers await this before responding; a failure
 * propagates so the request fails rather than passing unrecorded (D64).
 * Returns the stored document.
 */
export async function recordAudit(auditLogs, event) {
    const doc = buildAuditEvent(event);
    const { insertedId } = await auditLogs.insertOne(doc);
    return { ...doc, _id: insertedId };
}

/**
 * Recorder bound to a router. When no audit collection is wired in (isolated
 * test harnesses) it records nothing; production always passes one.
 */
export function createAuditRecorder(auditLogs) {
    if (!auditLogs) {
        return { record: async () => null, enabled: false };
    }
    return {
        enabled: true,
        record: (event) => recordAudit(auditLogs, event),
    };
}

/**
 * Scrubs a deleted account's trace (called BEFORE the user doc is removed,
 * so a failure can be retried by repeating the deletion).
 *
 *  1. delete every event whose subject is the account, except user_deleted
 *     (its own sign-in / 2FA / consent history has no owner any more);
 *  2. anonymise what still references it: events it performed on others, and
 *     the user_deleted event itself. Only the id pointing AT the deleted
 *     account is cleared (never the other account involved), and the IP only
 *     when the deleted account was the actor.
 *
 * Idempotent: a second run for the same id matches nothing.
 */
export async function scrubUserAuditLogs(auditLogs, userId, { now = () => new Date() } = {}) {
    const deleted = (await auditLogs.deleteMany({
        subjectUserId: userId,
        type: { $ne: 'user_deleted' },
    })).deletedCount;

    // Two explicit conditional updates rather than one expression-based one:
    // what reads clearer here also leaves no room for assumptions about
    // evaluation order inside a single update.
    const anonymizedAt = now();
    // (a) Events the deleted account performed on others: its id and its IP
    //     go. The account the event is ABOUT stays referenced — that is
    //     someone else's record (e.g. the role change it granted them).
    const asActor = (await auditLogs.updateMany(
        { actorUserId: userId },
        { $set: { actorUserId: null, ip: null, anonymizedAt } },
    )).modifiedCount;
    // (b) What still points at it — by now only the deletion record(s), where
    //     someone else was the actor and keeps their own identity and IP.
    const asSubject = (await auditLogs.updateMany(
        { subjectUserId: userId },
        { $set: { subjectUserId: null, anonymizedAt } },
    )).modifiedCount;

    return { deleted, anonymized: asActor + asSubject };
}

/**
 * Runs after a backup restore: accounts deleted before the backup was taken
 * would otherwise reappear in the restored audit log.
 */
export async function scrubOrphanAuditLogs({ auditLogs, users }) {
    const referenced = new Set();
    const docs = await findProjected(auditLogs, { actorUserId: 1, subjectUserId: 1 });
    for (const doc of docs) {
        if (doc.actorUserId) {
            referenced.add(String(doc.actorUserId));
        }
        if (doc.subjectUserId) {
            referenced.add(String(doc.subjectUserId));
        }
    }
    let scrubbed = 0;
    for (const raw of referenced) {
        const id = parseObjectId(raw);
        const existing = id ? await users.findOne({ _id: id }) : null;
        if (!existing) {
            await scrubUserAuditLogs(auditLogs, id ?? raw);
            scrubbed += 1;
        }
    }
    return { scrubbed };
}

// Projection helper that works with both a cursor (`find().project()`) and the
// plain option object the driver also accepts.
async function findProjected(collection, projection) {
    const cursor = collection.find({}, { projection });
    return cursor.toArray();
}

/** Admin list item: ids resolved to usernames at read time, full IP. */
export function toAuditItem(doc, usernames = {}) {
    const actorId = doc.actorUserId ? String(doc.actorUserId) : null;
    const subjectId = doc.subjectUserId ? String(doc.subjectUserId) : null;
    return {
        id: String(doc._id),
        type: doc.type,
        result: doc.result,
        at: doc.at instanceof Date ? doc.at.getTime() : doc.at,
        actor: actorId ? { id: actorId, username: usernames[actorId] ?? null } : null,
        subject: subjectId ? { id: subjectId, username: usernames[subjectId] ?? null } : null,
        ip: doc.ip ?? null,
        detail: doc.detail ?? {},
        anonymized: Boolean(doc.anonymizedAt),
    };
}

/** Own sign-in history item: full IP on success, masked on failure. */
export function toLoginItem(doc) {
    const ip = doc.ip ?? null;
    // R23 D107 exception: `password_reset_issued` is a success event, but the
    // IP belongs to the ISSUER (the administrator), not to the account that
    // reads its own history — so it is masked like a failure.
    const masked = doc.result === 'failure' || doc.type === 'password_reset_issued';
    return {
        id: String(doc._id),
        type: doc.type,
        result: doc.result,
        at: doc.at instanceof Date ? doc.at.getTime() : doc.at,
        ip: masked ? maskIp(ip) : ip,
        detail: doc.detail ?? {},
    };
}
