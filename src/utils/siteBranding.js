// Pure helpers for the admin site-branding form (R26, admin-page v4.0 §5.5
// FX-085~FX-100, P-08 API v1.0 §4.4.3 / §3.4). No React and no DOM here: the
// three-state head line, the field pre-check (the same rules and order as the
// server, FX-092), the closed six-key payload (FX-087), the Logo PNG header
// checks (FX-088 — the client twin of the server's magic / IHDR / size rules)
// and the dirty check are unit-tested directly (siteBranding.test.js).

import { normalizeBrandColor } from './brandColor';
// The site-address rule is the same origin rule the mail form already
// carries (api-P-08 DA-21: 同一来源校验) — reuse it instead of a twin.
import { isValidMailLinkBase } from './mailSettings';

export const SITE_NAME_MAX = 100;
export const LOGO_MAX_BYTES = 512 * 1024;
export const LOGO_MAX_EDGE = 2048;
export const SITE_MODES = Object.freeze(['site', 'app']);
export const SITE_MODE_DEFAULT = 'site';

/** The eight preset swatches of FX-089 (设计方案 §1.6 ①) — the app's own
    color family plus common club colors, not a generic rainbow. */
export const SITE_BRANDING_SWATCHES = Object.freeze([
    '#1E3A5F', '#0F2744', '#90CAF9', '#4A6FA5', '#7B1FA2', '#2E7D32', '#C62828', '#B26A00',
]);

/** The form's four editable fields, in the server's validation order (DA-3);
    the Logo checks live outside this list — they run at file-pick time. */
export const SITE_BRANDING_FIELDS = Object.freeze([
    'siteName', 'primaryColor', 'publicBaseUrl', 'siteMode',
]);

/** True for a trimmed 1–100 character name without control characters or
    line breaks (the server's siteName rule, P-08 API §3.4). */
export function isValidSiteName(value) {
    if (typeof value !== 'string') {
        return false;
    }
    const trimmed = value.trim();
    if (trimmed.length < 1 || trimmed.length > SITE_NAME_MAX) {
        return false;
    }
    // eslint-disable-next-line no-control-regex
    return !/[\u0000-\u001F\u007F]/.test(trimmed);
}

// --- Logo PNG header checks (FX-088; the server does the same three) ---------

/** The PNG file signature — anything else is refused before parsing. */
export const PNG_MAGIC = Object.freeze([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * IHDR width/height from the first bytes of a PNG (bytes 16..24, big-endian),
 * or null when the signature or the IHDR chunk is truncated or malformed.
 */
export function parsePngSize(bytes) {
    if (!(bytes instanceof Uint8Array) || bytes.length < 24) {
        return null;
    }
    for (let i = 0; i < PNG_MAGIC.length; i += 1) {
        if (bytes[i] !== PNG_MAGIC[i]) {
            return null;
        }
    }
    // The IHDR chunk must announce at least 13 data bytes.
    if (String.fromCharCode(...bytes.slice(12, 16)) !== 'IHDR' || bytes[11] < 13) {
        return null;
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16);
    const height = view.getUint32(20);
    return width > 0 && height > 0 ? { width, height } : null;
}

/**
 * The three client checks in FX-088's order — PNG magic → raw size → edge
 * length — with the same wording keys the form shows. `ok: false` carries the
 * key; the file is discarded and nothing is sent.
 */
export function checkLogoBytes(bytes) {
    const size = parsePngSize(bytes);
    if (!size) {
        return { ok: false, errorKey: 'admin.siteBranding.logoNotPng' };
    }
    if (bytes.length > LOGO_MAX_BYTES) {
        return { ok: false, errorKey: 'admin.siteBranding.logoTooLarge' };
    }
    if (size.width > LOGO_MAX_EDGE || size.height > LOGO_MAX_EDGE) {
        return { ok: false, errorKey: 'admin.siteBranding.logoTooBig' };
    }
    return { ok: true, width: size.width, height: size.height };
}

/** Bytes → base64 without a deps addition, in chunks so a large image does
    not blow the argument limit of String.fromCharCode. */
export function bytesToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
        binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
}

// --- form state helpers (沿 §5.4 的 mailSettings.js 先例) --------------------

/**
 * The form's control values from the read view (FX-086 / field table): the
 * three settings as strings, empty when the source is `default`, and the
 * site mode always at its effective value (`site` when absent). The Logo is
 * carried by the view's hasLogo / logoUrl / logo metadata, handled by the
 * component's own pending state (FX-088).
 */
export function siteBrandingFormValues(view) {
    const settings = view?.settings ?? {};
    return {
        siteName: String(settings.siteName ?? ''),
        primaryColor: String(settings.primaryColor ?? ''),
        publicBaseUrl: String(settings.publicBaseUrl ?? ''),
        siteMode: SITE_MODES.includes(view?.siteMode) ? view.siteMode : SITE_MODE_DEFAULT,
    };
}

/**
 * The three-state head line of the brand form (FX-086, EP-BRAND-01): the
 * admin record / the server's env defaults / nothing set yet. Only the admin
 * state offers "Restore defaults" (FX-096).
 */
export function siteBrandingHeadState(view) {
    if (view?.source === 'admin') {
        return { kind: 'admin', headKey: 'admin.siteBranding.sourceAdmin', showClear: true };
    }
    if (view?.source === 'env') {
        return { kind: 'env', headKey: 'admin.siteBranding.sourceEnv', showClear: false };
    }
    return { kind: 'default', headKey: 'admin.siteBranding.sourceDefault', showClear: false };
}

/**
 * Pre-check of the form values in the server's validation order (FX-092, P-08
 * API DA-3): name → color → address → mode (closed value, then the
 * static-hosting constraint). Returns the wording key for each failing field
 * (shown under that field in red) and the first failing field in display
 * order for focus. The Logo is checked at file-pick time, not here — a
 * pending Logo has already passed checkLogoBytes.
 */
export function validateSiteBrandingForm(values, view) {
    const raw = values ?? {};
    const errors = {};

    if (!isValidSiteName(String(raw.siteName ?? ''))) {
        errors.siteName = 'admin.siteBranding.errName';
    }

    if (!normalizeBrandColor(String(raw.primaryColor ?? ''))) {
        errors.primaryColor = 'admin.siteBranding.errColor';
    }

    if (!isValidMailLinkBase(String(raw.publicBaseUrl ?? ''))) {
        errors.publicBaseUrl = 'admin.siteBranding.errUrl';
    }

    const siteMode = String(raw.siteMode ?? '');
    if (!SITE_MODES.includes(siteMode)) {
        errors.siteMode = 'admin.siteBranding.errMode';
    } else if (view?.siteModeAvailable === false) {
        const effective = SITE_MODES.includes(view?.siteMode) ? view.siteMode : SITE_MODE_DEFAULT;
        if (siteMode !== effective) {
            errors.siteMode = 'admin.siteBranding.errModeDisabled';
        }
    }

    const firstErrorField = SITE_BRANDING_FIELDS.find((field) => errors[field]) ?? null;
    return { ok: firstErrorField === null, errors, firstErrorField };
}

/**
 * The closed six-key save body (FX-087): the four settings always, `logo`
 * only when a new image is pending, `logoRemove: true` only when a removal
 * is pending — the two are mutually exclusive by construction, omitted
 * otherwise ("leave the Logo alone"). The name is trimmed, the color is
 * normalized lowercase, the address trimmed; trailing slashes are the
 * server's to strip.
 */
export function buildSiteBrandingPayload(values, pendingLogo) {
    const raw = values ?? {};
    const payload = {
        siteName: String(raw.siteName ?? '').trim(),
        primaryColor: normalizeBrandColor(String(raw.primaryColor ?? ''))
            ?? String(raw.primaryColor ?? '').trim().toLowerCase(),
        publicBaseUrl: String(raw.publicBaseUrl ?? '').trim(),
        siteMode: String(raw.siteMode ?? ''),
    };
    if (pendingLogo?.kind === 'new' && typeof pendingLogo.data === 'string' && pendingLogo.data) {
        payload.logo = pendingLogo.data;
    }
    if (pendingLogo?.kind === 'remove') {
        payload.logoRemove = true;
    }
    return payload;
}

/**
 * Whether the four settings hold unsaved changes (FX-098): any field differs
 * from the snapshot loaded (or last saved / restored). The Logo's pending
 * new / remove state is OR-ed in by the caller.
 */
export function siteBrandingIsDirty(values, baseline) {
    if (!values || !baseline) {
        return false;
    }
    return SITE_BRANDING_FIELDS.some(
        (field) => String(values[field] ?? '') !== String(baseline[field] ?? ''),
    );
}

/**
 * Whether the Save button is available (FX-093): the read succeeded, no
 * request is in flight, and either there are unsaved changes or the source is
 * not the admin record — saving an unchanged default once is the meaningful
 * action that makes the built-in look explicit (沿 FX-076 同构).
 */
export function siteBrandingSaveAvailable({ state, source, dirty, busy }) {
    return state === 'ready' && !busy && (Boolean(dirty) || source !== 'admin');
}

/**
 * The wording key for a field-level 400 from BRANDING-SAVE (FX-095): the
 * server's `field` (and `message` for the two mode / Logo refusals) selects
 * the same key the pre-check uses, so both speak with one voice. A 400
 * without a `field` is handled by the caller as the whole-form refusal.
 */
export function siteBrandingServerErrorKey(field, message) {
    switch (field) {
        case 'siteName':
            return 'admin.siteBranding.errName';
        case 'primaryColor':
            return 'admin.siteBranding.errColor';
        case 'publicBaseUrl':
            return 'admin.siteBranding.errUrl';
        case 'siteMode':
            return message === 'Site mode cannot be changed on this deployment'
                ? 'admin.siteBranding.errModeDisabled'
                : 'admin.siteBranding.errMode';
        case 'logo':
            if (message === 'Logo is larger than 512 KB') {
                return 'admin.siteBranding.logoTooLarge';
            }
            if (message === 'Logo is larger than 2048 pixels') {
                return 'admin.siteBranding.logoTooBig';
            }
            return 'admin.siteBranding.logoNotPng';
        default:
            return null;
    }
}
