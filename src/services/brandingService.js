import { apiClient, unwrap, toServiceError, getApiBaseUrl } from './apiClient';
import { normalizeBrandColor } from '../utils/brandColor';

/**
 * The anonymous site-branding exit (R26, P-08 API v1.0 BRANDING-PUBLIC-*).
 * Five non-sensitive fields and nothing else — no source, no editor, no
 * storage structure (DA-17). Every page load reads it once (site-branding
 * PageSpec SB01); a failure stays silent, the built-in look stands in and
 * the next load tries again. The administrator's save/clear re-reads via
 * `refresh()` (SB03).
 */
export const siteBrandingService = {
    /** GET /api/site/branding/current — `{ name, color, hasLogo, logoUrl, logoUpdatedAt }`. */
    getCurrent() {
        return unwrap(apiClient.get('/api/site/branding/current'), 'SiteBranding');
    },

    /**
     * GET /api/admin/site-branding/current — the admin read view (P-08 API
     * §4.4.2 BRANDING-CURRENT): source, the three settings, Logo metadata
     * (never the data, DA-6), site mode with its availability flag, and who
     * last saved. Read-only; writes no audit.
     */
    async getAdminCurrent() {
        try {
            const { data, status } = await apiClient.get('/api/admin/site-branding/current');
            if (!data.success) {
                return { success: false, status, message: data.message || `Request failed (${status})` };
            }
            return { ...data, status };
        } catch (error) {
            return toServiceError(error, 'Read site branding');
        }
    },

    /**
     * POST /api/admin/site-branding/save — the whole record, closed six keys
     * (BRANDING-SAVE §4.4.3). A 400 carries an optional `field` at the
     * envelope top: the form puts the matching wording under that field
     * (FX-095). On success the answer is the fresh read view (source admin).
     */
    async saveAdmin(body) {
        try {
            const { data, status } = await apiClient.post('/api/admin/site-branding/save', body);
            if (!data.success) {
                return {
                    success: false,
                    status,
                    message: data.message || `Request failed (${status})`,
                    field: typeof data.field === 'string' ? data.field : null,
                };
            }
            return { ...data, status };
        } catch (error) {
            return toServiceError(error, 'Save site branding');
        }
    },

    /**
     * POST /api/admin/site-branding/clear — deletes the saved record and
     * answers with the read view resolved again (env source, or the site
     * default). Idempotent: a clear with no saved record is still 200 and
     * writes no audit event (DA-10); the audit itself is the server's.
     */
    async clearAdmin() {
        try {
            const { data, status } = await apiClient.post('/api/admin/site-branding/clear');
            if (!data.success) {
                return { success: false, status, message: data.message || `Request failed (${status})` };
            }
            return { ...data, status };
        } catch (error) {
            return toServiceError(error, 'Clear site branding');
        }
    },
};

/** The view every consumer starts from: the built-in look, byte-identical
    to the pre-branding behavior (DA-18). */
export const DEFAULT_SITE_BRANDING = Object.freeze({
    name: null,
    color: null,
    hasLogo: false,
    logoUrl: null,
    logoUpdatedAt: null,
});

/**
 * The public exit's payload narrowed to the five known fields, with every
 * unusable value fallen back to "not set" (null / false) so one malformed
 * field never degrades the others. Pure, so the fallback chain is
 * unit-tested directly (brandingService.test.js).
 */
export function normalizeSiteBrandingView(data) {
    const view = data && typeof data === 'object' ? data : {};
    return {
        name: typeof view.name === 'string' && view.name.trim().length > 0 ? view.name : null,
        color: normalizeBrandColor(view.color),
        hasLogo: view.hasLogo === true,
        logoUrl: typeof view.logoUrl === 'string' && view.logoUrl.length > 0 ? view.logoUrl : null,
        logoUpdatedAt: Number.isFinite(view.logoUpdatedAt) ? view.logoUpdatedAt : null,
    };
}

/**
 * The browser-ready Logo address: the API base joined with the server's
 * relative `logoUrl` plus the `?v=<logoUpdatedAt>` cache stamp (D248 — the
 * stamp is what makes a replaced Logo visible without a hard reload).
 * Null unless the exit actually carries a Logo.
 */
export function resolveLogoSrc(branding) {
    if (!branding?.hasLogo || !branding.logoUrl || !Number.isFinite(branding.logoUpdatedAt)) {
        return null;
    }
    const base = getApiBaseUrl();
    const path = branding.logoUrl.startsWith('/') ? `${base}${branding.logoUrl}` : branding.logoUrl;
    return `${path}?v=${branding.logoUpdatedAt}`;
}
