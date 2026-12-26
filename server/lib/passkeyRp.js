/**
 * Relying-party (rpId) and origin for passkeys (R27, module S-01-08).
 *
 * A passkey is bound to the site's public address: the rpId is that address's
 * hostname, the origin is the address itself. Two optional environment keys
 * (PASSKEY_RP_ID / PASSKEY_ORIGIN) act as a PAIR and win only when both are
 * present and valid; otherwise the effective site public address resolved by
 * P-08 (branding record → SITE_PUBLIC_URL → PUBLIC_ORIGIN, see
 * server/lib/siteBranding.js) is derived. This module never reads the branding
 * record or the env chain itself — it only consumes resolveSiteBranding()'s
 * result (mirrors the R26 mail link-base precedent).
 *
 * An invalid/partial override pair is treated as unset (silent fallback, no
 * warning) — the same stance P-08 takes for invalid env values.
 *
 * The feature is OFF as a whole when:
 *   1. no site public address is available;
 *   2. the derived rpId/origin breaks the passkey rules (hostname must be a
 *      lowercase domain or exactly `localhost`, never an IP address; origin
 *      must be https://host[:port] or http://localhost[:port], nothing else);
 *   3. the privacy notice version or effective date is still a placeholder —
 *      passkeys ship together with the new notice, never before it.
 *
 * When off: startup prints one warning (reportPasskeyStatus, never fatal),
 * STATUS reports passkeyReady:false, the nine passkey endpoints answer 503 and
 * the login page shows no entry; credentials already stored are kept untouched.
 */
import { isIP } from 'node:net';
import {
    PRIVACY_EFFECTIVE_DATE,
    PRIVACY_NOTICE_VERSION,
    PRIVACY_PLACEHOLDER_PATTERN,
} from './privacyNotices.js';
import { resolveSiteBranding } from './siteBranding.js';

export const PASSKEY_RP_ID_ENV = 'PASSKEY_RP_ID';
export const PASSKEY_ORIGIN_ENV = 'PASSKEY_ORIGIN';
export const PASSKEY_UNAVAILABLE_MESSAGE = 'Passkey sign-in is not available on this server';

const LOCALHOST = 'localhost';
const MAX_DOMAIN_LENGTH = 253;
// One DNS label: 1–63 chars, alphanumeric at both ends, hyphens inside.
const DOMAIN_LABEL_RE = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/**
 * A passkey rpId: exactly `localhost` or a lowercase dotted domain (at least
 * two labels). Never an IP address (IPv4 or bracketed IPv6), never a port,
 * never mixed case.
 */
export function isValidPasskeyRpId(value) {
    if (typeof value !== 'string' || value.length === 0 || value.length > MAX_DOMAIN_LENGTH) {
        return false;
    }
    if (value !== value.toLowerCase()) {
        return false;
    }
    if (value === LOCALHOST) {
        return true;
    }
    if (value.includes(':') || value.includes('[') || value.includes(']') || value.includes('/')) {
        return false;
    }
    // Dotted IPv4 (and anything URL-canonicalised into it) is not a domain.
    if (isIP(value)) {
        return false;
    }
    const labels = value.split('.');
    if (labels.length < 2) {
        return false;
    }
    return labels.every((label) => DOMAIN_LABEL_RE.test(label));
}

/**
 * Parses an origin for passkeys: `https://host[:port]`, or
 * `http://localhost[:port]` — no path (not even a trailing slash), no query,
 * no fragment, no user:password@, hostname must pass the rpId rules. Returns
 * `{ rpId, origin }` (the canonical origin) or null.
 */
export function parsePasskeyOrigin(raw) {
    if (typeof raw !== 'string' || raw.length === 0) {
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
    if (url.pathname !== '/' || url.search || url.hash) {
        return null;
    }
    // Exact textual match: rejects a trailing slash, an explicit default port
    // and non-canonical host spellings (the stored/configuration value must
    // already be the canonical origin).
    if (raw !== url.origin) {
        return null;
    }
    const rpId = url.hostname;
    if (!isValidPasskeyRpId(rpId)) {
        return null;
    }
    if (url.protocol === 'https:') {
        return { rpId, origin: url.origin };
    }
    if (url.protocol === 'http:' && rpId === LOCALHOST) {
        return { rpId, origin: url.origin };
    }
    return null;
}

function resolveOverride(env) {
    const rpId = env?.[PASSKEY_RP_ID_ENV];
    const rawOrigin = env?.[PASSKEY_ORIGIN_ENV];
    // Pair rule: both present (non-empty strings) and both valid, otherwise
    // the whole pair reads as unset.
    if (typeof rpId !== 'string' || rpId.length === 0) {
        return null;
    }
    if (typeof rawOrigin !== 'string' || rawOrigin.length === 0) {
        return null;
    }
    if (!isValidPasskeyRpId(rpId)) {
        return null;
    }
    const parsed = parsePasskeyOrigin(rawOrigin);
    if (!parsed || parsed.rpId !== rpId) {
        return null;
    }
    return parsed;
}

function isPlaceholder(value) {
    return typeof value === 'string' && PRIVACY_PLACEHOLDER_PATTERN.test(value.trim());
}

function privacyNoticeUnfinished(notice) {
    return isPlaceholder(notice?.version) || isPlaceholder(notice?.effectiveDate);
}

/**
 * Resolves the passkey rpId and origin for one request (cheap: P-08's
 * effective-site cache is reused). Returns
 * `{ ready, rpId, origin, source, reason, siteName }` where `source` is
 * `'override'` (the PASSKEY_* pair) or `'site'` (derived from P-08),
 * `reason` is null when ready or one of `'no_site_address'`,
 * `'invalid_site_address'`, `'privacy_placeholder'`.
 */
export async function resolvePasskeyRp(appSettings = null, {
    env = process.env,
    // Injectable for unit tests only; production always reads the constants.
    notice = { version: PRIVACY_NOTICE_VERSION, effectiveDate: PRIVACY_EFFECTIVE_DATE },
} = {}) {
    const override = resolveOverride(env);
    let rpId = null;
    let origin = null;
    let source = null;
    let reason = null;
    let siteName = null;

    // The effective site name is always reported for the registration options
    // (`rp.name`), even when the override pair supplies the rpId and origin.
    let view = null;
    try {
        view = await resolveSiteBranding(appSettings);
    } catch {
        // A failed read leaves siteName unavailable and drops the address
        // fallback; a valid override pair still makes passkeys ready.
        view = null;
    }
    siteName = typeof view?.settings?.siteName === 'string' ? view.settings.siteName : null;

    if (override) {
        rpId = override.rpId;
        origin = override.origin;
        source = 'override';
    } else {
        const publicBaseUrl = view?.settings?.publicBaseUrl;
        if (typeof publicBaseUrl !== 'string' || publicBaseUrl === '') {
            reason = 'no_site_address';
        } else {
            const derived = parsePasskeyOrigin(publicBaseUrl);
            if (!derived) {
                reason = 'invalid_site_address';
            } else {
                rpId = derived.rpId;
                origin = derived.origin;
                source = 'site';
            }
        }
    }

    if (reason === null && privacyNoticeUnfinished(notice)) {
        reason = 'privacy_placeholder';
    }

    return {
        ready: reason === null,
        rpId,
        origin,
        source,
        reason,
        siteName,
    };
}

const REASON_EXPLANATIONS = Object.freeze({
    no_site_address:
        'no effective site public address is configured '
        + '(admin site branding, SITE_PUBLIC_URL / PUBLIC_ORIGIN, or the PASSKEY_RP_ID / PASSKEY_ORIGIN pair)',
    invalid_site_address:
        'the effective site public address cannot be used for passkeys '
        + '(it needs https with a domain or localhost — not an IP address, not plain http on a domain)',
    privacy_placeholder:
        'the privacy notice version or effective date is still a placeholder',
});

/**
 * Startup diagnostic, shaped like reportTotpKeyStatus: one console.error line
 * when passkeys are unavailable, silent when they are ready, never throws and
 * never blocks startup. Run once at boot; later availability changes are
 * reflected by resolvePasskeyRp on every request (P-08 cache invalidation).
 */
export function reportPasskeyStatus(result, logger = console) {
    if (result?.ready) {
        return true;
    }
    const reason = REASON_EXPLANATIONS[result?.reason] ?? 'the site configuration is incomplete';
    logger.error(
        `Passkey sign-in is DISABLED on this server: ${reason}. `
        + 'Password sign-in and two-factor verification are unaffected.',
    );
    return false;
}
