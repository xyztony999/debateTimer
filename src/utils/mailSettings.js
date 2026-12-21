// Pure helpers for the admin mail-service settings form (R25, admin-page
// v3.0 §5.4 FX-070~FX-084, P-06 API v1.2 §4.4.9~§4.4.11). No React and no
// DOM here: the three-state head line, the field pre-check (the same rules
// and order as the server), the closed eight-key payload and the dirty check
// are unit-tested directly (mailSettings.test.js).

export const MAIL_SECURITY_VALUES = Object.freeze(['starttls', 'ssl']);
export const MAIL_DEFAULT_PORT = 587;
export const MAIL_DEFAULT_SECURITY = 'starttls';

export const MAIL_HOST_MAX = 253;
export const MAIL_USER_MAX = 254;
export const MAIL_PASSWORD_MAX = 1024;
export const MAIL_FROM_NAME_MAX = 200;
export const MAIL_ADDRESS_MAX = 254;

// The closed eight keys, in the order the server validates them (P-06 API
// §4.4.10); the form fields keep this display order too (FX-070).
export const MAIL_SETTINGS_FIELDS = Object.freeze([
    'host', 'port', 'security', 'user', 'password', 'fromName', 'fromAddress', 'linkBase',
]);

/** The SP-14 wording key for one EP-MAIL-02 value (null for anything else). */
export function mailSecurityLabelKey(value) {
    if (value === 'starttls') {
        return 'admin.mail.settings.securityStarttls';
    }
    if (value === 'ssl') {
        return 'admin.mail.settings.securitySsl';
    }
    return null;
}

/**
 * The form's control values from the read view (FX-073 / FX-072): the seven
 * non-secret settings as strings, with the API's defaults standing in when a
 * field is absent, and the password box always empty. The view's `settings`
 * is used as-is; normalization belongs to the server.
 */
export function mailSettingsFormValues(view) {
    const settings = view?.settings ?? {};
    return {
        host: String(settings.host ?? ''),
        port: String(settings.port ?? MAIL_DEFAULT_PORT),
        security: MAIL_SECURITY_VALUES.includes(settings.security)
            ? settings.security
            : MAIL_DEFAULT_SECURITY,
        user: String(settings.user ?? ''),
        password: '',
        fromName: String(settings.fromName ?? ''),
        fromAddress: String(settings.fromAddress ?? ''),
        linkBase: String(settings.linkBase ?? ''),
    };
}

/**
 * The three-state head line of the settings form (FX-073, §6.2):
 *   source = admin                         → 'admin'   (sourceAdmin)
 *   source = env, configured               → 'env'     (sourceEnv)
 *   source = env, not configured, partial  → 'partial' (sourceEnvPartial)
 *   source = env, not configured, empty    → 'empty'   (sourceEmpty)
 * "Partial" means at least one of the three required fields (host, sender
 * address, site address) is prefilled from the server's default settings.
 * Only the admin state offers "Clear settings" (FX-079).
 */
export function mailSettingsHeadState(view) {
    if (view?.source === 'admin') {
        return {
            kind: 'admin',
            headKey: 'admin.mail.settings.sourceAdmin',
            showClear: true,
        };
    }
    if (view?.configured) {
        return {
            kind: 'env',
            headKey: 'admin.mail.settings.sourceEnv',
            showClear: false,
        };
    }
    const settings = view?.settings ?? {};
    const partial = [settings.host, settings.fromAddress, settings.linkBase]
        .some((value) => String(value ?? '').trim() !== '');
    return {
        kind: partial ? 'partial' : 'empty',
        headKey: partial
            ? 'admin.mail.settings.sourceEnvPartial'
            : 'admin.mail.settings.sourceEmpty',
        showClear: false,
    };
}

const SMTP_HOST_LABEL_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/;

function isIpv6Literal(inner) {
    if (!inner || !/^[0-9A-Fa-f:.]+$/.test(inner)) {
        return false;
    }
    try {
        // The URL parser validates IPv6 literals; anything malformed throws.
        const url = new URL(`http://[${inner}]/`);
        return url.hostname.startsWith('[');
    } catch {
        return false;
    }
}

/**
 * The SMTP host rule (P-06 API §4.4.10 step 2, shared with the server's
 * isSmtpHost): 1–253 characters, dotted hostname / IPv4 labels (each 1–63
 * characters, starting and ending alphanumeric), or a bracketed IPv6
 * literal. Callers normalize (trim + lowercase) first.
 */
export function isSmtpHost(value) {
    if (typeof value !== 'string' || value.length === 0 || value.length > MAIL_HOST_MAX) {
        return false;
    }
    if (value.startsWith('[') || value.endsWith(']')) {
        if (!(value.startsWith('[') && value.endsWith(']'))) {
            return false;
        }
        return isIpv6Literal(value.slice(1, -1));
    }
    return value.split('.').every((label) => SMTP_HOST_LABEL_RE.test(label));
}

const ADDRESS_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function isValidAddress(normalized) {
    return typeof normalized === 'string'
        && normalized.length <= MAIL_ADDRESS_MAX
        && ADDRESS_RE.test(normalized);
}

function isValidPublicOrigin(raw) {
    const trimmed = String(raw ?? '').trim().replace(/\/+$/, '');
    if (!trimmed) {
        return false;
    }
    let url;
    try {
        url = new URL(trimmed);
    } catch {
        return false;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return false;
    }
    if (!url.hostname) {
        return false;
    }
    if (url.pathname !== '/' && url.pathname !== '') {
        return false;
    }
    if (url.search || url.hash) {
        return false;
    }
    return true;
}

/**
 * The site-address rule (P-06 API §4.4.10 step 9): a parseable http(s)
 * origin with a host, no path beyond a trailing slash, no query or fragment,
 * and no credentials ("user:pass@").
 */
export function isValidMailLinkBase(value) {
    const trimmed = String(value ?? '').trim();
    if (!isValidPublicOrigin(trimmed)) {
        return false;
    }
    let url;
    try {
        url = new URL(trimmed);
    } catch {
        return false;
    }
    return !url.username && !url.password;
}

/**
 * Pre-check of the form values in the server's validation order (FX-075,
 * P-06 API §4.4.10 steps 2~12) — a pure function so every rule is locked in
 * tests. Returns the wording key for each failing field (shown under that
 * field in red) and the first failing field in display order for focus.
 *
 * Cross rule (step 11): with the password blank and a saved password in
 * force, changing the server or the account refuses the save — the carried
 * password only follows its original server and account. The comparison
 * mirrors the server: both the submitted values and the read view's values
 * are normalized (host trim + lowercase, account trim).
 */
export function validateMailSettingsForm(values, view) {
    const raw = values ?? {};
    const errors = {};

    const host = String(raw.host ?? '').trim().toLowerCase();
    if (!host) {
        errors.host = 'admin.mail.settings.errHostRequired';
    } else if (!isSmtpHost(host)) {
        errors.host = 'admin.mail.settings.errHost';
    }

    const portText = String(raw.port ?? '').trim();
    if (!/^\d+$/.test(portText)) {
        errors.port = 'admin.mail.settings.errPort';
    } else {
        const port = Number(portText);
        if (!Number.isInteger(port) || port < 1 || port > 65535) {
            errors.port = 'admin.mail.settings.errPort';
        }
    }

    const security = String(raw.security ?? '');
    if (!MAIL_SECURITY_VALUES.includes(security)) {
        errors.security = 'admin.mail.settings.errSecurity';
    }

    const user = String(raw.user ?? '').trim();
    // eslint-disable-next-line no-control-regex
    if (user.length > MAIL_USER_MAX || /[\u0000-\u001F\u007F]/.test(user)) {
        errors.user = 'admin.mail.settings.errUser';
    }

    const password = String(raw.password ?? '');
    if (password.length > MAIL_PASSWORD_MAX) {
        errors.password = 'admin.mail.settings.errPasswordLength';
    } else if (password === '' && view?.hasPassword) {
        const previous = view?.settings ?? {};
        const previousHost = String(previous.host ?? '').trim().toLowerCase();
        const previousUser = String(previous.user ?? '').trim();
        if (host !== previousHost || user !== previousUser) {
            errors.password = 'admin.mail.settings.errPasswordRequired';
        }
    }

    const fromName = String(raw.fromName ?? '').trim();
    if (fromName.length > MAIL_FROM_NAME_MAX || /[<>,;"'\r\n]/.test(fromName)) {
        errors.fromName = 'admin.mail.settings.errFromName';
    }

    const fromAddress = String(raw.fromAddress ?? '').trim().toLowerCase();
    if (!isValidAddress(fromAddress)) {
        errors.fromAddress = 'admin.mail.settings.errFromAddress';
    }

    const linkBase = String(raw.linkBase ?? '').trim();
    if (!isValidMailLinkBase(linkBase)) {
        errors.linkBase = 'admin.mail.settings.errLinkBase';
    }

    const firstErrorField = MAIL_SETTINGS_FIELDS.find((field) => errors[field]) ?? null;
    return { ok: firstErrorField === null, errors, firstErrorField };
}

/**
 * The closed eight-key save body (FX-072): exactly the keys of P-06 API
 * §4.4.10, `port` as a number, every field trimmed except the password —
 * typed as it is, spaces included, because a password may start or end with
 * one (FX-074). The host is not lowercased here; normalization is the
 * server's (e2e mail-settings: submission body).
 */
export function buildMailSettingsPayload(values) {
    const raw = values ?? {};
    return {
        host: String(raw.host ?? '').trim(),
        port: Number(String(raw.port ?? '').trim()),
        security: String(raw.security ?? ''),
        user: String(raw.user ?? '').trim(),
        password: String(raw.password ?? ''),
        fromName: String(raw.fromName ?? '').trim(),
        fromAddress: String(raw.fromAddress ?? '').trim(),
        linkBase: String(raw.linkBase ?? '').trim(),
    };
}

/**
 * The wording key for a field-level 400 from MAIL-SET-SAVE (FX-078 ①): the
 * server's `field` (and `message` for the two password refusals) selects the
 * same key the pre-check uses, so both speak with one voice. A 400 without a
 * `field` is handled by the caller as the whole-form refusal (FX-078 ②).
 */
export function mailSettingsServerErrorKey(field, message) {
    switch (field) {
        case 'host':
            return 'admin.mail.settings.errHost';
        case 'port':
            return 'admin.mail.settings.errPort';
        case 'security':
            return 'admin.mail.settings.errSecurity';
        case 'user':
            return 'admin.mail.settings.errUser';
        case 'password':
            return message === 'Password is required because the server or the account changed'
                ? 'admin.mail.settings.errPasswordRequired'
                : 'admin.mail.settings.errPasswordLength';
        case 'fromName':
            return 'admin.mail.settings.errFromName';
        case 'fromAddress':
            return 'admin.mail.settings.errFromAddress';
        case 'linkBase':
            return 'admin.mail.settings.errLinkBase';
        default:
            return null;
    }
}

/**
 * Whether the form holds unsaved changes (FX-081): any field differs from
 * the snapshot loaded (or last saved / cleared), or the password box has
 * anything in it. The baseline is built by mailSettingsFormValues, whose
 * password is always empty.
 */
export function mailSettingsIsDirty(values, baseline) {
    if (!values || !baseline) {
        return false;
    }
    return MAIL_SETTINGS_FIELDS.some(
        (field) => String(values[field] ?? '') !== String(baseline[field] ?? ''),
    );
}

/**
 * Whether the Save button is available (FX-076): the read succeeded, no
 * request is in flight, and either there are unsaved changes or the source
 * is not the admin record — saving an unchanged server default once is the
 * meaningful action that moves it into the admin record.
 */
export function mailSettingsSaveAvailable({ state, source, dirty, busy }) {
    return state === 'ready' && !busy && (Boolean(dirty) || source !== 'admin');
}
