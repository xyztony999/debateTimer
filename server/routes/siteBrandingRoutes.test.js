import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import express from 'express';
import { createFakeCollection } from '../test/fakeCollection.js';
import { createEnforceGates } from '../lib/authGates.js';
import { createSiteBrandingRateLimiter } from '../lib/rateLimits.js';
import { createSiteBrandingRouter } from './siteBranding.js';
import { invalidateMailSettingsCache } from '../lib/mailSettings.js';
import { PRIVACY_NOTICE_VERSION } from '../lib/privacyNotices.js';
import {
    invalidateSiteBrandingCache,
    SITE_BRANDING_DOC_ID,
} from '../lib/siteBranding.js';

// The two anonymous brand endpoints (BRANDING-PUBLIC-CURRENT / LOGO): the
// real router mounted the way server/index.js mounts it — one shared per-IP
// limiter ahead of the router. Covers the five-field contract (and what it
// must NOT contain), the logo bytes with their headers, the 404 fallback,
// the shared rate-limit bucket, and the gate exemption for the public reads.

const BRAND_ENV_KEYS = ['SITE_NAME', 'SITE_PRIMARY_COLOR', 'SITE_PUBLIC_URL', 'PUBLIC_ORIGIN', 'STATIC_DIR'];
const savedEnv = {};
beforeAll(() => {
    for (const key of BRAND_ENV_KEYS) {
        savedEnv[key] = process.env[key];
        delete process.env[key];
    }
});
beforeEach(() => {
    for (const key of BRAND_ENV_KEYS) {
        delete process.env[key];
    }
    invalidateSiteBrandingCache();
    invalidateMailSettingsCache();
});
afterAll(() => {
    invalidateSiteBrandingCache();
    invalidateMailSettingsCache();
    for (const key of BRAND_ENV_KEYS) {
        if (savedEnv[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = savedEnv[key];
        }
    }
});

function pngBase64({ width = 4, height = 4, fillBytes = 32 } = {}) {
    const header = Buffer.alloc(8);
    header.write('\x89PNG\r\n\x1a\n', 'latin1');
    const ihdr = Buffer.alloc(25);
    ihdr.writeUInt32BE(13, 0);
    ihdr.write('IHDR', 4, 'latin1');
    ihdr.writeUInt32BE(width, 8);
    ihdr.writeUInt32BE(height, 12);
    return Buffer.concat([header, ihdr, Buffer.alloc(fillBytes)]).toString('base64');
}

async function startWorld({ appSettings = createFakeCollection(), limiterEnv = null } = {}) {
    const app = express();
    app.use('/api/site', createSiteBrandingRateLimiter(limiterEnv ?? process.env), createSiteBrandingRouter({ appSettings }));
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const call = (path, headers = {}) => fetch(`${base}${path}`, { headers });
    return { appSettings, call, stop: () => server.close() };
}

// ------------------------------------------------------- BRANDING-PUBLIC-CURRENT

test('the default read answers exactly the five non-sensitive fields, all unset', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('/api/site/branding/current');
        expect(res.status).toBe(200);
        expect(res.headers.get('cache-control')).toBe('no-cache');
        const body = await res.json();
        expect(body.success).toBe(true);
        expect(Object.keys(body.data).sort()).toEqual(['color', 'hasLogo', 'logoUpdatedAt', 'logoUrl', 'name']);
        expect(body.data).toEqual({
            name: null,
            color: null,
            hasLogo: false,
            logoUrl: null,
            logoUpdatedAt: null,
        });
    } finally {
        w.stop();
    }
});

test('the env fallback shows through, an invalid env value reads as unset', async () => {
    process.env.SITE_NAME = '社团杯计时器';
    process.env.SITE_PRIMARY_COLOR = '#7B1FA2';
    const w = await startWorld();
    try {
        const { data } = await (await w.call('/api/site/branding/current')).json();
        expect(data).toEqual({
            name: '社团杯计时器',
            color: '#7b1fa2',
            hasLogo: false,
            logoUrl: null,
            logoUpdatedAt: null,
        });
        process.env.SITE_PRIMARY_COLOR = 'broken';
        invalidateSiteBrandingCache();
        const body = await (await w.call('/api/site/branding/current')).json();
        expect(body.data.color).toBeNull();
        expect(body.data.name).toBe('社团杯计时器');
    } finally {
        w.stop();
    }
});

test('an admin record surfaces the logo facts and never the source, updater, mode or storage shape', async () => {
    const appSettings = createFakeCollection([{
        _id: SITE_BRANDING_DOC_ID,
        siteName: '社团杯计时器',
        primaryColor: '#1e3a5f',
        publicBaseUrl: 'https://debate.example.org',
        siteMode: 'app',
        logo: { data: pngBase64(), width: 4, height: 4, size: 65, updatedAt: 1766131200001 },
        updatedAt: 1766131200000,
        updatedBy: 'chief',
    }]);
    const w = await startWorld({ appSettings });
    try {
        const res = await w.call('/api/site/branding/current');
        const text = await res.text();
        expect(res.status).toBe(200);
        const { data } = JSON.parse(text);
        expect(data).toEqual({
            name: '社团杯计时器',
            color: '#1e3a5f',
            hasLogo: true,
            logoUrl: '/api/site/branding/logo',
            logoUpdatedAt: 1766131200001,
        });
        for (const secret of ['admin', 'updatedBy', 'chief', 'siteMode', '"mode"', 'siteModeAvailable', 'https://debate.example.org', pngBase64()]) {
            expect(text).not.toContain(secret);
        }
    } finally {
        w.stop();
    }
});

// --------------------------------------------------------- BRANDING-PUBLIC-LOGO

test('the logo endpoint answers the PNG bytes with the no-cache/nosniff headers and ignores ?v=', async () => {
    const raw = pngBase64({ width: 16, height: 16 });
    const appSettings = createFakeCollection([{
        _id: SITE_BRANDING_DOC_ID,
        siteName: 's', primaryColor: '#1e3a5f', publicBaseUrl: 'https://x.example', siteMode: 'site',
        logo: { data: raw, width: 16, height: 16, size: 8 + 25 + 32, updatedAt: 1766131200001 },
        updatedAt: 1766131200000, updatedBy: 'chief',
    }]);
    const w = await startWorld({ appSettings });
    try {
        for (const path of ['/api/site/branding/logo', '/api/site/branding/logo?v=1766131200001']) {
            const res = await w.call(path);
            expect(res.status).toBe(200);
            expect(res.headers.get('content-type')).toBe('image/png');
            expect(res.headers.get('cache-control')).toBe('no-cache');
            expect(res.headers.get('x-content-type-options')).toBe('nosniff');
            expect(Buffer.from(await res.arrayBuffer()).toString('base64')).toBe(raw);
        }
    } finally {
        w.stop();
    }
});

test('without a stored logo the logo endpoint answers 404 and the frontend falls back', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('/api/site/branding/logo');
        expect(res.status).toBe(404);
        expect(await res.json()).toEqual({ success: false, message: 'Logo not found' });
    } finally {
        w.stop();
    }
});

test('after the admin clears the record the logo endpoint answers 404 again', async () => {
    const appSettings = createFakeCollection([{
        _id: SITE_BRANDING_DOC_ID,
        siteName: 's', primaryColor: '#1e3a5f', publicBaseUrl: 'https://x.example', siteMode: 'site',
        logo: { data: pngBase64(), width: 4, height: 4, size: 65, updatedAt: 1 },
        updatedAt: 1, updatedBy: 'chief',
    }]);
    const w = await startWorld({ appSettings });
    try {
        expect((await w.call('/api/site/branding/logo')).status).toBe(200);
        await appSettings.deleteOne({ _id: SITE_BRANDING_DOC_ID });
        invalidateSiteBrandingCache();
        expect((await w.call('/api/site/branding/logo')).status).toBe(404);
    } finally {
        w.stop();
    }
});

// -------------------------------------------------------------- rate limiting

test('both endpoints share one per-IP bucket; over the cap answers 429 + Retry-After', async () => {
    const w = await startWorld({ limiterEnv: { BRANDING_RATE_WINDOW_MS: '60000', BRANDING_RATE_MAX: '3' } });
    try {
        for (let i = 0; i < 3; i += 1) {
            expect((await w.call('/api/site/branding/current')).status).toBe(200);
        }
        const fourth = await w.call('/api/site/branding/logo');
        expect(fourth.status).toBe(429);
        expect(fourth.headers.get('retry-after')).toEqual(expect.any(String));
        const body = await fourth.json();
        expect(body.success).toBe(false);
        expect(typeof body.message).toBe('string');
        // The limiter sits ahead of the router, so even a later-known path counts.
        const fifth = await w.call('/api/site/branding/current');
        expect(fifth.status).toBe(429);
    } finally {
        w.stop();
    }
});

// ------------------------------------------------------------------- gates

test('the public reads stay reachable for a session that still owes a gate step', async () => {
    const app = express();
    app.use((req, _res, next) => {
        // A signed-in admin that has not confirmed the current privacy notice.
        req.authUser = { role: 'admin', privacy: { version: '2000.01.1' } };
        next();
    });
    app.use('/api', createEnforceGates({ totpReady: () => false }));
    app.use('/api/site', createSiteBrandingRateLimiter(), createSiteBrandingRouter({ appSettings: createFakeCollection() }));
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        const current = await fetch(`${base}/api/site/branding/current`);
        expect(current.status).toBe(200);
        const logo = await fetch(`${base}/api/site/branding/logo`);
        expect(logo.status).toBe(404); // no logo stored — but reachable, not gated
        // …while a gated admin endpoint behind the same middleware stays shut.
    } finally {
        server.close();
    }
});
