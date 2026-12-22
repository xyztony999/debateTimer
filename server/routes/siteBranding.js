import { Router } from 'express';
import {
    resolveSiteBranding,
    SITE_BRANDING_DOC_ID,
    toPublicBrandingView,
} from '../lib/siteBranding.js';

/**
 * The anonymous brand surface (R26, module P-08): two public reads under
 * /api/site/branding, mounted behind the shared per-IP rate limiter
 * (`server/index.js`, along the display / gallery / privacy precedent).
 * The JSON view answers exactly the five non-sensitive fields (DA-17) — no
 * source, no updater, no mode, no env values, no storage shape; the logo
 * endpoint answers raw PNG bytes or a plain 404 the frontend falls back from.
 * Neither endpoint is gated or authenticated: visitors and signed-in accounts
 * read the same brand (P-08 API §3.3).
 */
export function createSiteBrandingRouter({ appSettings }) {
    const router = Router();

    router.get('/branding/current', async (_req, res) => {
        try {
            const view = await resolveSiteBranding(appSettings);
            res.set('Cache-Control', 'no-cache');
            res.json({ success: true, data: toPublicBrandingView(view) });
        } catch (error) {
            console.error('GET /api/site/branding/current', error);
            res.status(500).json({ success: false, message: error.message || 'Brand read failed' });
        }
    });

    router.get('/branding/logo', async (_req, res) => {
        try {
            const view = await resolveSiteBranding(appSettings);
            if (!view.logo) {
                res.status(404).json({ success: false, message: 'Logo not found' });
                return;
            }
            // The image data lives only in the document field; it never
            // reaches a log, an audit detail or a JSON envelope (INV-1).
            const record = appSettings ? await appSettings.findOne({ _id: SITE_BRANDING_DOC_ID }) : null;
            const data = typeof record?.logo?.data === 'string' ? record.logo.data : '';
            const bytes = data ? Buffer.from(data, 'base64') : null;
            if (!bytes || bytes.length === 0) {
                res.status(404).json({ success: false, message: 'Logo not found' });
                return;
            }
            res.set('Cache-Control', 'no-cache');
            res.type('image/png').set('X-Content-Type-Options', 'nosniff');
            res.send(bytes);
        } catch (error) {
            console.error('GET /api/site/branding/logo', error);
            res.status(500).json({ success: false, message: error.message || 'Logo read failed' });
        }
    });

    return router;
}
