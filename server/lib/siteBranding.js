/**
 * Site branding configuration (R26, module P-08).
 *
 * One optional singleton document in `app_settings` (`_id='site_branding'`).
 * When it exists, the WHOLE effective configuration comes from it; when it
 * does not, the whole configuration falls back to the server environment
 * variables (SITE_NAME / SITE_PRIMARY_COLOR / SITE_PUBLIC_URL, with the
 * pre-existing PUBLIC_ORIGIN as the second link-base fallback); when neither
 * source has a value every field reads null and the surfaces keep their
 * built-in defaults. The sources are never merged field by field — the
 * source (`admin` / `env` / `default`) is a property of the whole
 * configuration, like the mail settings before it (P-08 DA-22 / PRD §5.3).
 *
 * Env values run through the SAME normalization and validation functions as a
 * save (DA-21): an illegal env value simply reads as unset — no warning, no
 * startup failure. The resolved configuration is cached per process in one
 * entry keyed by the record's updatedAt and the env fingerprint; SAVE / CLEAR
 * invalidate it after the write succeeds.
 *
 * The logo is a base64 PNG stored as a document field — never written to any
 * path, never logged, never audited and never returned in any response: the
 * responses carry only derived facts (`hasLogo`, `{width, height, size,
 * updatedAt}` and the fixed logo URL). Only the file header is inspected
 * (magic bytes + IHDR dimensions, the first 33 bytes) — no image library.
 *
 * The official-site switch (`siteMode`) is stored here but its semantics
 * belong to P-07: `siteModeAvailable` reports whether THIS process serves the
 * pages (STATIC_DIR non-empty, a deployment-time constant). When it does not,
 * a save that tries to change the stored value is rejected whole.
 */
import { isValidPublicOrigin } from './resetTokens.js';
import { SITE_MODE_VALUES } from './auditLog.js';

export const SITE_BRANDING_DOC_ID = 'site_branding';
export const SITE_NAME_MIN = 1;
export const SITE_NAME_MAX = 100;
export const LOGO_MAX_BYTES = 512 * 1024;
export const LOGO_MAX_EDGE = 2048;
// PNG file signature (89 50 4E 47 0D 0A 1A 0A) + the IHDR chunk header, which
// carries the pixel dimensions at offsets 16/20 — the first 33 bytes decide.
export const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
export const PRIMARY_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;
// Single source shared with the audit validator (EP-BRAND-02), like
// MAIL_SECURITY_VALUES before it.
const SITE_MODE_SET = new Set(SITE_MODE_VALUES);
export const SITE_MODE_DEFAULT = 'site';
// Fixed relative path of the anonymous logo endpoint (P-08 API D248); the
// frontend prepends its API base and appends `?v=<logoUpdatedAt>`.
export const SITE_BRANDING_LOGO_URL = '/api/site/branding/logo';
export const SITE_NAME_ENV = 'SITE_NAME';
export const SITE_COLOR_ENV = 'SITE_PRIMARY_COLOR';
export const SITE_URL_ENV = 'SITE_PUBLIC_URL';

const SITE_BRANDING_INPUT_KEYS = new Set(['siteName', 'logo', 'logoRemove', 'primaryColor', 'publicBaseUrl', 'siteMode']);
const BASE64_RE = /^[A-Za-z0-9+/]+={0,2}$/;
// Same rule as the save validators for the mail host account names: a control
// character or a line break can neither be rendered nor safely embedded.
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;

/** Input outside the P-08 API §4.4.3 rules; always a 400 for the caller. */
export class SiteBrandingInputError extends Error {
    constructor(message, field) {
        super(message);
        this.name = 'SiteBrandingInputError';
        this.status = 400;
        if (field !== undefined) {
            this.field = field;
        }
    }
}

function inputError(message, field) {
    return new SiteBrandingInputError(message, field);
}

// --- Shared normalization / validation (DA-21: env mapping and save
// --- validation call the SAME functions) ------------------------------------

/** Trimmed 1–100 character name without control characters, or null. */
export function normalizeSiteName(value) {
    if (typeof value !== 'string') {
        return null;
    }
    const name = value.trim();
    if (name.length < SITE_NAME_MIN || name.length > SITE_NAME_MAX || CONTROL_CHARS_RE.test(name)) {
        return null;
    }
    return name;
}

/** Trimmed `#RRGGBB` normalized to lowercase, or null. */
export function normalizePrimaryColor(value) {
    if (typeof value !== 'string') {
        return null;
    }
    const color = value.trim();
    return PRIMARY_COLOR_RE.test(color) ? color.toLowerCase() : null;
}

/**
 * A usable public origin for the site address: same source rule as the mail
 * link base (M-4) plus the credentials refusal — parses as a URL, http/https,
 * non-empty host, no path beyond a trailing slash, no query or fragment, and
 * no `user:password@` prefix. Returns the normalized origin (lowercase host,
 * no trailing slash) or null.
 */
export function normalizePublicBaseUrl(value) {
    const raw = String(value ?? '').trim().replace(/\/+$/, '');
    if (!isValidPublicOrigin(raw)) {
        return null;
    }
    let url;
    try {
        url = new URL(raw);
    } catch {
        return null;
    }
    if (url.username || url.password) {
        return null;
    }
    return url.origin;
}

/** The env fallback mapping — one field each, invalid reads as unset. */
export function envSiteBranding(env = process.env) {
    return {
        siteName: normalizeSiteName(env[SITE_NAME_ENV]),
        primaryColor: normalizePrimaryColor(env[SITE_COLOR_ENV]),
        // SITE_PUBLIC_URL first, the pre-existing PUBLIC_ORIGIN second (both
        // behind the same validation, so an existing deployment that only sets
        // PUBLIC_ORIGIN behaves exactly as before — D231/D253).
        publicBaseUrl: normalizePublicBaseUrl(env[SITE_URL_ENV]) ?? normalizePublicBaseUrl(env.PUBLIC_ORIGIN),
    };
}

/**
 * The site address the mail channel's server-default path builds its links on
 * (P-06 API D253): an admin branding record's address when one exists,
 * otherwise the env chain, otherwise '' (treated as missing there).
 */
export function sitePublicBaseFromRecord(record) {
    return normalizePublicBaseUrl(typeof record?.publicBaseUrl === 'string' ? record.publicBaseUrl : '') ?? '';
}

export function sitePublicBaseFromEnv(env = process.env) {
    return envSiteBranding(env).publicBaseUrl ?? '';
}

// --- Deployment fact (D237/D250) --------------------------------------------

/** Whether THIS process serves the pages: STATIC_DIR non-empty. */
export function isSiteModeAvailable() {
    return Boolean(process.env.STATIC_DIR);
}

// --- Logo (P-08 PRD §5.2, D233) ----------------------------------------------

/**
 * Parses and validates one base64 PNG: strict base64, the 8 signature bytes,
 * an IHDR chunk with non-zero dimensions ≤ 2048 px, raw size ≤ 512 KB (in
 * that order, P-08 API DA-3). Returns the storable `{data, width, height,
 * size}`; any failure throws with the API's message and `field:'logo'`.
 */
export function parseLogoImage(raw) {
    if (typeof raw !== 'string' || !BASE64_RE.test(raw) || raw.length % 4 !== 0) {
        throw inputError('Logo must be a PNG image', 'logo');
    }
    const bytes = Buffer.from(raw, 'base64');
    if (bytes.length < PNG_MAGIC.length || !bytes.subarray(0, PNG_MAGIC.length).equals(PNG_MAGIC)) {
        throw inputError('Logo must be a PNG image', 'logo');
    }
    if (bytes.length < 33 || bytes.subarray(12, 16).toString('latin1') !== 'IHDR') {
        throw inputError('Logo must be a PNG image', 'logo');
    }
    const width = bytes.readUInt32BE(16);
    const height = bytes.readUInt32BE(20);
    if (width === 0 || height === 0) {
        throw inputError('Logo must be a PNG image', 'logo');
    }
    if (width > LOGO_MAX_EDGE || height > LOGO_MAX_EDGE) {
        throw inputError('Logo is larger than 2048 pixels', 'logo');
    }
    if (bytes.length > LOGO_MAX_BYTES) {
        throw inputError('Logo is larger than 512 KB', 'logo');
    }
    return { data: raw, width, height, size: bytes.length };
}

/** Defensive logo-shape check for records read back from the collection. */
function isLogoShape(logo) {
    return Boolean(logo)
        && typeof logo === 'object'
        && typeof logo.data === 'string'
        && logo.data.length > 0
        && Number.isFinite(logo.width)
        && Number.isFinite(logo.height)
        && Number.isFinite(logo.size);
}

function epochMs(value) {
    return Number.isFinite(value) ? value : null;
}

// --- Effective resolution and cache (DA-12, DA-22) ---------------------------

function recordBrandingView(record) {
    const logo = isLogoShape(record.logo)
        ? { width: record.logo.width, height: record.logo.height, size: record.logo.size, updatedAt: epochMs(record.logo.updatedAt) }
        : null;
    return {
        source: 'admin',
        settings: {
            siteName: typeof record.siteName === 'string' && record.siteName !== '' ? record.siteName : null,
            primaryColor: typeof record.primaryColor === 'string' && record.primaryColor !== '' ? record.primaryColor : null,
            publicBaseUrl: typeof record.publicBaseUrl === 'string' && record.publicBaseUrl !== '' ? record.publicBaseUrl : null,
        },
        logo,
        siteMode: SITE_MODE_SET.has(record.siteMode) ? record.siteMode : SITE_MODE_DEFAULT,
        siteModeAvailable: isSiteModeAvailable(),
        updatedAt: epochMs(record.updatedAt),
        updatedBy: typeof record.updatedBy === 'string' ? record.updatedBy : null,
    };
}

function envBrandingView(env = process.env) {
    const settings = envSiteBranding(env);
    const hasAny = settings.siteName !== null || settings.primaryColor !== null || settings.publicBaseUrl !== null;
    return {
        // The source is a property of the whole configuration: any env field
        // with a value makes it `env` (P-08 API §4.1.4), all empty = `default`
        // and the surfaces keep their built-ins (INV-6).
        source: hasAny ? 'env' : 'default',
        settings: {
            siteName: settings.siteName,
            primaryColor: settings.primaryColor,
            publicBaseUrl: settings.publicBaseUrl,
        },
        // No env fallback for the logo or the site mode (D231/D237).
        logo: null,
        siteMode: SITE_MODE_DEFAULT,
        siteModeAvailable: isSiteModeAvailable(),
        updatedAt: null,
        updatedBy: null,
    };
}

function brandingEnvFingerprint(env = process.env) {
    return JSON.stringify([
        env[SITE_NAME_ENV] ?? '',
        env[SITE_COLOR_ENV] ?? '',
        env[SITE_URL_ENV] ?? '',
        env.PUBLIC_ORIGIN ?? '',
    ]);
}

let brandingCache = null;

/**
 * The effective configuration with source, logo metadata (never the image
 * data), site mode and the deployment capability flag (P-08 API DA-22).
 * Consumed by the admin endpoints, the anonymous surface, the mail render
 * path (site name / public address) and the P-07 mode decision.
 */
export async function resolveSiteBranding(appSettings = null) {
    const envKey = brandingEnvFingerprint();
    const record = appSettings ? await appSettings.findOne({ _id: SITE_BRANDING_DOC_ID }) : null;
    const recordKey = record ? `admin:${String(record.updatedAt ?? '')}` : 'env';
    if (brandingCache
        && brandingCache.appSettings === appSettings
        && brandingCache.recordKey === recordKey
        && brandingCache.envKey === envKey) {
        return brandingCache.view;
    }
    const view = record ? recordBrandingView(record) : envBrandingView(process.env);
    brandingCache = { appSettings, recordKey, envKey, view };
    return view;
}

/** Invalidates the process-local effective-configuration cache (after SAVE / CLEAR). */
export function invalidateSiteBrandingCache() {
    brandingCache = null;
}

/** The anonymous five-field view (DA-17/D248) — nothing else ever leaves. */
export function toPublicBrandingView(view) {
    const hasLogo = Boolean(view.logo);
    return {
        name: view.settings.siteName,
        color: view.settings.primaryColor,
        hasLogo,
        logoUrl: hasLogo ? SITE_BRANDING_LOGO_URL : null,
        logoUpdatedAt: hasLogo ? (view.logo.updatedAt ?? null) : null,
    };
}

/** The admin read view (P-08 API §4.4.2) — logo metadata, never the data. */
export function toAdminBrandingView(view) {
    return {
        source: view.source,
        settings: {
            siteName: view.settings.siteName,
            primaryColor: view.settings.primaryColor,
            publicBaseUrl: view.settings.publicBaseUrl,
        },
        hasLogo: Boolean(view.logo),
        logo: view.logo ? { ...view.logo } : null,
        logoUrl: view.logo ? SITE_BRANDING_LOGO_URL : null,
        siteMode: view.siteMode,
        siteModeAvailable: view.siteModeAvailable,
        updatedAt: view.updatedAt,
        updatedBy: view.updatedBy,
    };
}

/** The admin read view, resolved (the shape the three admin endpoints answer). */
export async function getSiteBrandingView(appSettings = null) {
    return toAdminBrandingView(await resolveSiteBranding(appSettings));
}

// --- Save validation (P-08 API §4.4.3, DA-3 fixed order) ---------------------

/**
 * Validates a BRANDING-SAVE body against the fixed order: closed six-key set
 * → siteName → primaryColor → publicBaseUrl → siteMode (closed values, then
 * the static-hosting constraint) → logoRemove type → logo (decode → magic →
 * IHDR → caps) → remove/replace cross rule. Any failure throws
 * SiteBrandingInputError (status 400, message, optional field) and the caller
 * writes neither storage nor an audit event. `previous` is the PREVIOUS admin
 * record (or null): it decides the current siteMode under the constraint and
 * the change baseline — with no record every save counts as a change (DA-9).
 *
 * logoMode: 'new' (replacement data), 'remove' (drop a stored logo), 'none'
 * (remove requested with nothing stored) or 'keep' (no logo key — keep the
 * stored one, or none on a first save).
 */
export function validateSiteBrandingInput(body, previousRecord = null) {
    if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        throw inputError('Unknown field');
    }
    for (const key of Object.keys(body)) {
        if (!SITE_BRANDING_INPUT_KEYS.has(key)) {
            throw inputError('Unknown field');
        }
    }

    const siteName = normalizeSiteName(body.siteName);
    if (siteName === null) {
        throw inputError('Invalid site name', 'siteName');
    }
    const primaryColor = normalizePrimaryColor(body.primaryColor);
    if (primaryColor === null) {
        throw inputError('Invalid brand color', 'primaryColor');
    }
    const publicBaseUrl = normalizePublicBaseUrl(body.publicBaseUrl);
    if (publicBaseUrl === null) {
        throw inputError('Invalid site address', 'publicBaseUrl');
    }
    if (!SITE_MODE_SET.has(body.siteMode)) {
        throw inputError('Unknown site mode', 'siteMode');
    }
    const siteMode = body.siteMode;
    const storedMode = previousRecord && SITE_MODE_SET.has(previousRecord.siteMode)
        ? previousRecord.siteMode
        : SITE_MODE_DEFAULT;
    // On a deployment that does not serve the pages the root path belongs to
    // another server: restating the current value is fine, changing it is not.
    if (!isSiteModeAvailable() && siteMode !== storedMode) {
        throw inputError('Site mode cannot be changed on this deployment', 'siteMode');
    }

    let logoRemove = false;
    if (body.logoRemove !== undefined) {
        if (typeof body.logoRemove !== 'boolean') {
            throw inputError('Invalid logo remove flag', 'logoRemove');
        }
        logoRemove = body.logoRemove;
    }

    const logoProvided = body.logo !== undefined && body.logo !== null;
    if (logoProvided && typeof body.logo !== 'string') {
        throw inputError('Logo must be a PNG image', 'logo');
    }
    const logoParsed = logoProvided ? parseLogoImage(body.logo) : null;
    if (logoRemove && logoProvided) {
        throw inputError('Remove and replace cannot be combined', 'logo');
    }

    const previousHasLogo = isLogoShape(previousRecord?.logo);
    const logoMode = logoProvided ? 'new' : logoRemove ? (previousHasLogo ? 'remove' : 'none') : 'keep';
    const nextHasLogo = logoProvided ? true : logoRemove ? false : previousHasLogo;
    // The change baseline is the whole stored record (DA-9): the four
    // configured fields plus the logo the save will leave in place — so a
    // byte-identical replacement or a keep is not a change, while a different
    // image is, even though the has-facts stay the same.
    const previousLogo = previousHasLogo ? previousRecord.logo : null;
    const nextLogo = logoProvided ? logoParsed : logoRemove ? null : previousLogo;
    const logoChanged = Boolean(nextLogo) !== Boolean(previousLogo)
        || (nextLogo !== null && previousLogo !== null
            && (nextLogo.data !== previousLogo.data
                || nextLogo.width !== previousLogo.width
                || nextLogo.height !== previousLogo.height
                || nextLogo.size !== previousLogo.size));
    const changed = !previousRecord
        || previousRecord.siteName !== siteName
        || previousRecord.primaryColor !== primaryColor
        || previousRecord.publicBaseUrl !== publicBaseUrl
        || siteMode !== storedMode
        || logoChanged;

    return {
        siteName,
        primaryColor,
        publicBaseUrl,
        siteMode,
        logoMode,
        logoParsed,
        nextHasLogo,
        changed,
    };
}
