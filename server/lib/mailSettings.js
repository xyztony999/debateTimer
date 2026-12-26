/**
 * Mail service configuration (R25, module P-06-03).
 *
 * One optional singleton document in `app_settings` (`_id='mail_smtp'`). When
 * it exists, the WHOLE effective configuration comes from it; when it does not,
 * the whole configuration falls back to the server environment variables
 * (SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS / SMTP_FROM / PUBLIC_ORIGIN).
 * The two sources are never merged field by field: otherwise the server's
 * fallback account and password could be sent to a host an administrator
 * typed in (P-06 DA-15 / PRD §5.9.3).
 *
 * The password is write-only: it is stored as an AES-256-GCM envelope
 * `{iv, passEnc, authTag}` (base64url) whose key is derived from the existing
 * TOTP_SECRET_KEY with HKDF-SHA-256 (info `MAIL_KEY_INFO`), the record id is
 * bound in as associated data, and no response, log or audit event ever
 * carries the plaintext, ciphertext or envelope. An envelope that cannot be
 * decrypted (master key changed or missing) makes the channel read as
 * "configured: false / missing: ['password']" — never a plaintext fallback.
 *
 * Two availability levels (P-06 PRD §5.9.5):
 *   configured  — can the server send mail: host, sender and link base present
 *                 and, when an envelope exists, decryptable;
 *   userVisible — is the user-facing mail surface open: configured AND the
 *                 privacy notice covers email. This round that condition is
 *                 the constant MAIL_USER_VISIBLE = false (D167), so S-01
 *                 STATUS `mailReady` stays false even after an administrator
 *                 configures the channel.
 *
 * The resolved effective configuration (including the decryptability probe,
 * whose plaintext is discarded immediately) is cached per process in one
 * entry tagged with the app_settings handle, the record's updatedAt and the
 * environment values; SAVE / CLEAR invalidate it after the write succeeds.
 * On the server-default source the link base is the effective site public
 * address since R26 (D253): the branding record's address, else the
 * SITE_PUBLIC_URL → PUBLIC_ORIGIN chain.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { MAIL_SECURITY_VALUES, isSmtpHost } from './auditLog.js';
import {
    isValidAddress,
    isValidPublicOrigin,
    normalizeAddress,
} from './resetTokens.js';
import { TOTP_KEY_ENV, totpKey } from './totpCrypto.js';
// R26 (D253): the server-default source's link base follows the effective
// site public address — the branding record wins, the env chain
// (SITE_PUBLIC_URL → PUBLIC_ORIGIN) second. Same validation functions.
import {
    SITE_BRANDING_DOC_ID,
    sitePublicBaseFromEnv,
    sitePublicBaseFromRecord,
} from './siteBranding.js';

export const MAIL_SETTINGS_DOC_ID = 'mail_smtp';
export const MAIL_ISSUE_VALUES = Object.freeze(['host', 'from', 'link_base', 'password']);
// Second-level condition: the current privacy notice covering email. The
// current notice (2026.12.1) still does not cover email, so the user-facing
// mail surface stays hidden (D167 / D180, R27 D272); the constant lives here
// rather than in privacyNotices.js.
export const MAIL_USER_VISIBLE = false;
export const MAIL_HOST_MAX = 253;
export const MAIL_USER_MAX = 254;
export const MAIL_PASSWORD_MAX = 1024;
export const MAIL_FROM_NAME_MAX = 200;
export const MAIL_FROM_NAME_FORBIDDEN = Object.freeze(['<', '>', ',', ';', '"', '\'', '\r', '\n']);
export const MAIL_KEY_INFO = 'debate-timer:mail-smtp-password:v1';

const MAIL_SECURITY_SET = new Set(MAIL_SECURITY_VALUES);
const MAIL_FROM_NAME_FORBIDDEN_RE = /[<>,;"'\r\n]/;
const MAIL_SETTINGS_INPUT_KEYS = new Set([
    'host', 'port', 'security', 'user', 'password', 'fromName', 'fromAddress', 'linkBase',
]);
const KEY_BYTES = 32;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const AAD = Buffer.from(MAIL_SETTINGS_DOC_ID, 'utf8');

/** Input outside the P-06 API §4.4.10 rules; always a 400 for the caller. */
export class MailSettingsInputError extends Error {
    constructor(message, field) {
        super(message);
        this.name = 'MailSettingsInputError';
        this.status = 400;
        if (field !== undefined) {
            this.field = field;
        }
    }
}

function inputError(message, field) {
    return new MailSettingsInputError(message, field);
}

// --- Password envelope (DA-17) ----------------------------------------------

function deriveMailKey() {
    const master = totpKey();
    if (!master) {
        return null;
    }
    return Buffer.from(hkdfSync(
        'sha256',
        master,
        Buffer.alloc(0),
        Buffer.from(MAIL_KEY_INFO, 'utf8'),
        KEY_BYTES,
    ));
}

/** Encrypts a mail password → { iv, passEnc, authTag } (base64url). Throws without a master key. */
export function encryptMailPassword(plaintext) {
    const key = deriveMailKey();
    if (!key) {
        throw new Error(`${TOTP_KEY_ENV} is not configured`);
    }
    if (typeof plaintext !== 'string') {
        throw new TypeError('Mail password must be a string');
    }
    const iv = randomBytes(IV_BYTES);
    const cipher = createCipheriv('aes-256-gcm', key, iv);
    cipher.setAAD(AAD);
    const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
    return {
        iv: iv.toString('base64url'),
        passEnc: encrypted.toString('base64url'),
        authTag: cipher.getAuthTag().toString('base64url'),
    };
}

/** Decrypts an envelope. Throws on a missing key, malformed shape or any mismatch. */
export function decryptMailPassword(envelope) {
    const key = deriveMailKey();
    if (!key) {
        throw new Error(`${TOTP_KEY_ENV} is not configured`);
    }
    if (envelope === null || typeof envelope !== 'object' || Array.isArray(envelope)) {
        throw new Error('Malformed mail password envelope');
    }
    const { iv: rawIv, passEnc, authTag: rawAuthTag } = envelope;
    if (typeof rawIv !== 'string' || typeof passEnc !== 'string' || typeof rawAuthTag !== 'string') {
        throw new Error('Malformed mail password envelope');
    }
    const iv = Buffer.from(rawIv, 'base64url');
    const encrypted = Buffer.from(passEnc, 'base64url');
    const authTag = Buffer.from(rawAuthTag, 'base64url');
    if (iv.length !== IV_BYTES || authTag.length !== TAG_BYTES) {
        throw new Error('Malformed mail password envelope');
    }
    const decipher = createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAAD(AAD);
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

// Decryptability probe (D199): decrypt once and drop the plaintext at once;
// only the yes/no result is kept. The plaintext never leaves this function.
function canDecryptEnvelope(envelope) {
    try {
        decryptMailPassword(envelope);
        return true;
    } catch {
        return false;
    }
}

// --- Effective configuration and cache (DA-15, DA-16, DA-21) ----------------

function parseEnvFrom(raw) {
    const trimmed = String(raw ?? '').trim();
    if (!trimmed) {
        return { fromName: '', fromAddress: '' };
    }
    const match = /^([^<>]*)<([^<>]*)>\s*$/.exec(trimmed);
    if (match) {
        const fromName = match[1].trim();
        const address = normalizeAddress(match[2]);
        return { fromName, fromAddress: isValidAddress(address) ? address : '' };
    }
    const address = normalizeAddress(trimmed);
    return { fromName: '', fromAddress: isValidAddress(address) ? address : '' };
}

function buildEnvEffective(env = process.env, sitePublicBase = '') {
    // Same normalization as the save validator (P-06 API §4.4.10 steps 2/5):
    // host trim + lowercase, account trim. Without this an env host in capitals
    // or an account with outer spaces would look "changed" on an untouched save.
    const host = String(env.SMTP_HOST ?? '').trim().toLowerCase();
    const port = Number(env.SMTP_PORT) || 587;
    // Derived from the port, not a separate setting: 465 was implicit TLS in
    // the pre-R25 environment mapping; everything else speaks STARTTLS.
    const security = port === 465 ? 'ssl' : 'starttls';
    const user = String(env.SMTP_USER ?? '').trim();
    const hasPassword = Boolean(user && env.SMTP_PASS);
    const { fromName, fromAddress } = parseEnvFrom(env.SMTP_FROM);
    // R26 (D253): the link base is the effective site public address the
    // caller resolved (branding record, or SITE_PUBLIC_URL → PUBLIC_ORIGIN —
    // '' when the chain is empty, which keeps `missing: ['link_base']`).
    const linkBase = sitePublicBase;
    const configured = Boolean(host) && Boolean(fromAddress) && Boolean(linkBase);
    const missing = configured ? [] : [
        !host && 'host',
        !fromAddress && 'from',
        !linkBase && 'link_base',
    ].filter(Boolean);
    return {
        source: 'env',
        host,
        port,
        security,
        user,
        fromName,
        fromAddress,
        linkBase,
        hasPassword,
        configured,
        missing,
        userVisible: configured && MAIL_USER_VISIBLE,
        envelope: null,
        updatedAt: null,
        updatedBy: null,
    };
}

function buildAdminEffective(record) {
    const host = typeof record.host === 'string' ? record.host : '';
    const fromAddress = typeof record.fromAddress === 'string' ? record.fromAddress : '';
    const linkBase = typeof record.linkBase === 'string' ? record.linkBase : '';
    const hasEnvelope = Boolean(record.pass);
    const decryptable = hasEnvelope ? canDecryptEnvelope(record.pass) : true;
    const hasPassword = hasEnvelope ? decryptable : false;
    const configured = Boolean(host) && Boolean(fromAddress) && Boolean(linkBase)
        && (!hasEnvelope || decryptable);
    const missing = configured ? [] : [
        !host && 'host',
        !fromAddress && 'from',
        !linkBase && 'link_base',
        hasEnvelope && !decryptable && 'password',
    ].filter(Boolean);
    return {
        source: 'admin',
        host,
        port: record.port,
        security: record.security,
        user: record.user ?? '',
        fromName: record.fromName ?? '',
        fromAddress,
        linkBase,
        hasPassword,
        configured,
        missing,
        userVisible: configured && MAIL_USER_VISIBLE,
        // Internal only: kept for the send path to decrypt at delivery time;
        // never copied into a response view.
        envelope: hasEnvelope ? record.pass : null,
        updatedAt: record.updatedAt ?? null,
        updatedBy: record.updatedBy ?? null,
    };
}

function envFingerprint(env = process.env) {
    return JSON.stringify([
        env.SMTP_HOST ?? '',
        env.SMTP_PORT ?? '',
        env.SMTP_USER ?? '',
        env.SMTP_PASS ?? '',
        env.SMTP_FROM ?? '',
        env.PUBLIC_ORIGIN ?? '',
        // R26 (D253): the server-default link base follows the site address
        // chain, so the new first-position key must flip the cache too.
        env.SITE_PUBLIC_URL ?? '',
        // A master-key change flips whether a stored envelope is decryptable;
        // include it so the cached probe result cannot go stale.
        env[TOTP_KEY_ENV] ?? '',
    ]);
}

let settingsCache = null;

/**
 * Internal resolution: the effective configuration with the source, statuses,
 * missing list, metadata and (admin source only) the envelope reference.
 * Callers outside P-06 must use getMailSettingsView/getMailStatus.
 *
 * On the env source the link base reads the effective site public address
 * (R26 D253): the branding record's address when one is saved, otherwise the
 * SITE_PUBLIC_URL → PUBLIC_ORIGIN chain. Its identity joins the cache key so
 * a branding save/clear is picked up on the next read without a restart.
 */
export async function resolveEffectiveMailSettings(appSettings = null) {
    const envKey = envFingerprint();
    const record = appSettings ? await appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID }) : null;
    // The admin branch never reads branding (its own linkBase wins wholesale);
    // on the env branch the branding record decides the link base. A failing
    // branding read falls back to the env chain — the mail path must not die
    // because the brand record could not be read.
    let brandingRecord = null;
    if (!record && appSettings) {
        try {
            brandingRecord = await appSettings.findOne({ _id: SITE_BRANDING_DOC_ID });
        } catch {
            brandingRecord = null;
        }
    }
    const recordKey = record
        ? `admin:${String(record.updatedAt ?? '')}`
        : brandingRecord ? `site:${String(brandingRecord.updatedAt ?? '')}` : 'env';
    if (settingsCache
        && settingsCache.appSettings === appSettings
        && settingsCache.recordKey === recordKey
        && settingsCache.envKey === envKey) {
        return settingsCache.view;
    }
    const view = record
        ? buildAdminEffective(record)
        : buildEnvEffective(
            process.env,
            brandingRecord ? sitePublicBaseFromRecord(brandingRecord) : sitePublicBaseFromEnv(process.env),
        );
    settingsCache = {
        appSettings,
        updatedAt: record ? (record.updatedAt ?? null) : null,
        recordKey,
        envKey,
        view,
    };
    return view;
}

/** Invalidates the process-local effective-configuration cache (after SAVE / CLEAR). */
export function invalidateMailSettingsCache() {
    settingsCache = null;
}

/** The admin read view (P-06 API §4.4.9) — never carries the password or envelope. */
export async function getMailSettingsView(appSettings = null) {
    const effective = await resolveEffectiveMailSettings(appSettings);
    return {
        configured: effective.configured,
        source: effective.source,
        userVisible: effective.userVisible,
        missing: [...effective.missing],
        hasPassword: effective.hasPassword,
        settings: {
            host: effective.host,
            port: effective.port,
            security: effective.security,
            user: effective.user,
            fromName: effective.fromName,
            fromAddress: effective.fromAddress,
            linkBase: effective.linkBase,
        },
        updatedAt: effective.updatedAt,
        updatedBy: effective.updatedBy,
    };
}

/** The four-field status object shared by MAIL-TPL-CURRENT and D-01 A10. */
export async function getMailStatus(appSettings = null) {
    const effective = await resolveEffectiveMailSettings(appSettings);
    return {
        configured: effective.configured,
        source: effective.source,
        userVisible: effective.userVisible,
        missing: [...effective.missing],
    };
}

// --- Save validation (P-06 API §4.4.10 steps 1~12) --------------------------

/**
 * Validates a MAIL-SET-SAVE body against the P-06 API §4.4.10 order. Any
 * failure throws MailSettingsInputError (status 400, message, optional field);
 * nothing is written or audited. On success returns the pending record fields
 * plus how the password is to be produced:
 *   passMode 'none'        — no envelope in the new record;
 *   passMode 'new'         — `password` is the plaintext to encrypt;
 *   passMode 'reuse-admin' — copy the stored admin envelope verbatim (no key needed);
 *   passMode 'reuse-env'   — `password` is SMTP_PASS to encrypt (needs the key).
 * The returned plaintext exists only for this request's encryption step.
 */
export function validateMailSettingsInput(body, previous) {
    // Step 1: plain object, closed eight-key set.
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        throw inputError('Unknown field');
    }
    for (const key of Object.keys(body)) {
        if (!MAIL_SETTINGS_INPUT_KEYS.has(key)) {
            throw inputError('Unknown field');
        }
    }

    // Step 2: host — string, trim, lowercase, 1–253 chars, hostname/IP shape.
    if (typeof body.host !== 'string') {
        throw inputError('Invalid SMTP host', 'host');
    }
    const host = body.host.trim().toLowerCase();
    if (!isSmtpHost(host)) {
        throw inputError('Invalid SMTP host', 'host');
    }

    // Step 3: port — integer 1–65535 (numeric strings rejected).
    if (!Number.isInteger(body.port) || body.port < 1 || body.port > 65535) {
        throw inputError('Port must be an integer between 1 and 65535', 'port');
    }
    const port = body.port;

    // Step 4: security — closed EP-MAIL-02 set.
    if (!MAIL_SECURITY_SET.has(body.security)) {
        throw inputError('Unknown encryption method', 'security');
    }
    const security = body.security;

    // Step 5: user — optional, trim, ≤254 chars, no control characters.
    const rawUser = body.user === undefined ? '' : body.user;
    if (typeof rawUser !== 'string') {
        throw inputError('Invalid account name', 'user');
    }
    const user = rawUser.trim();
    // The pattern is meant to reject control characters, not match text with them.
    // eslint-disable-next-line no-control-regex
    if (user.length > MAIL_USER_MAX || /[\u0000-\u001F\u007F]/.test(user)) {
        throw inputError('Invalid account name', 'user');
    }

    // Step 6: password — optional, NEVER trimmed (passwords may start/end
    // with whitespace), ≤1024 chars.
    const rawPassword = body.password === undefined ? '' : body.password;
    if (typeof rawPassword !== 'string' || rawPassword.length > MAIL_PASSWORD_MAX) {
        throw inputError('Password is too long', 'password');
    }
    const password = rawPassword;

    // Step 7: fromName — optional, trim, ≤200 chars, no header-breaking chars.
    const rawFromName = body.fromName === undefined ? '' : body.fromName;
    if (typeof rawFromName !== 'string') {
        throw inputError('Invalid sender name', 'fromName');
    }
    const fromName = rawFromName.trim();
    if (fromName.length > MAIL_FROM_NAME_MAX || MAIL_FROM_NAME_FORBIDDEN_RE.test(fromName)) {
        throw inputError('Invalid sender name', 'fromName');
    }

    // Step 8: fromAddress — required, normalized (trim + lowercase), valid.
    if (typeof body.fromAddress !== 'string') {
        throw inputError('Invalid sender address', 'fromAddress');
    }
    const fromAddress = normalizeAddress(body.fromAddress);
    if (!isValidAddress(fromAddress)) {
        throw inputError('Invalid sender address', 'fromAddress');
    }

    // Step 9: linkBase — required; valid public origin without credentials;
    // stored normalized to its origin (no trailing slash).
    if (typeof body.linkBase !== 'string') {
        throw inputError('Invalid site address', 'linkBase');
    }
    const trimmedLink = body.linkBase.trim();
    if (!isValidPublicOrigin(trimmedLink)) {
        throw inputError('Invalid site address', 'linkBase');
    }
    let url;
    try {
        url = new URL(trimmedLink);
    } catch {
        throw inputError('Invalid site address', 'linkBase');
    }
    if (url.username || url.password) {
        throw inputError('Invalid site address', 'linkBase');
    }
    const linkBase = url.origin;

    // Step 10: the previous effective view is supplied by the caller.
    const previousHasPassword = Boolean(previous?.hasPassword);
    const previousSource = previous?.source === 'admin' ? 'admin' : 'env';
    const previousSettings = previous?.settings ?? {};

    // Step 11: cross rule when the password is left empty.
    let passMode = 'none';
    let passwordToEncrypt = null;
    if (password !== '') {
        passMode = 'new';
        passwordToEncrypt = password;
    } else if (previousHasPassword) {
        const previousHost = String(previousSettings.host ?? '').trim().toLowerCase();
        const previousUser = String(previousSettings.user ?? '').trim();
        if (host !== previousHost || user !== previousUser) {
            throw inputError('Password is required because the server or the account changed', 'password');
        }
        if (previousSource === 'admin') {
            // Carry the stored envelope verbatim — no decryption needed.
            passMode = 'reuse-admin';
        } else {
            // Carry the server-default password: it is encrypted into the
            // record now (so it moves with backups as a sealed envelope only).
            passMode = 'reuse-env';
            passwordToEncrypt = String(process.env.SMTP_PASS ?? '');
        }
    }

    // Step 12: a password that must be encrypted requires the master key.
    if (passwordToEncrypt !== null && totpKey() === null) {
        throw inputError('Passwords cannot be saved on this server yet');
    }

    return {
        host,
        port,
        security,
        user,
        fromName,
        fromAddress,
        linkBase,
        passMode,
        password: passwordToEncrypt,
        passwordProvided: password !== '',
        hasPassword: passMode !== 'none',
    };
}
