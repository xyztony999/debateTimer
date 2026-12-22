import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import express from 'express';
import { createAdminRouter } from './admin.js';
import { createFakeCollection } from '../test/fakeCollection.js';
import { createEnforceGates, GATE_REQUIRED_CODE } from '../lib/authGates.js';
import { invalidateMailSettingsCache } from '../lib/mailSettings.js';
import { PRIVACY_NOTICE_VERSION } from '../lib/privacyNotices.js';
import {
    invalidateSiteBrandingCache,
    resolveSiteBranding,
    SITE_BRANDING_DOC_ID,
} from '../lib/siteBranding.js';

// The three BRANDING admin endpoints (CURRENT / SAVE / CLEAR): the real admin
// router on a real ephemeral server with fake collections, x-test-* headers
// standing in for auth. Covers every save rule and message, the logo life
// cycle (keep / replace / remove), the siteMode capability constraint, the
// two-level source views, cache invalidation, both audit events, idempotent
// replay, auth (401/403) and the login-after gates (403 GATE_REQUIRED).

const ADMIN = {};
const SAVE_BODY = {
    siteName: '辩论社杯计时器',
    primaryColor: '#1E3A5F',
    publicBaseUrl: 'https://debate.example.org',
    siteMode: 'site',
};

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

async function startWorld({ auditLogs = null } = {}) {
    const world = {
        users: createFakeCollection(),
        sessions: createFakeCollection(),
        configurations: createFakeCollection(),
        appSettings: createFakeCollection(),
        auditLogs: auditLogs ?? createFakeCollection(),
    };
    const app = express();
    // Same body limit as server/index.js: a logo's base64 (≈683 KB) rides
    // inside it; anything larger is the framework's own 413 (DA-5).
    app.use(express.json({ limit: '1mb' }));
    app.use('/api/admin', createAdminRouter({
        users: world.users,
        sessions: world.sessions,
        configurations: world.configurations,
        appSettings: world.appSettings,
        sse: { broadcast: () => {} },
        requireAuth: (req, res, next) => {
            if (req.headers['x-test-anon']) {
                res.status(401).json({ success: false, message: 'Authentication required' });
                return;
            }
            req.user = {
                id: req.headers['x-test-user'] || '660f00000000000000000001',
                username: req.headers['x-test-username'] || 'chief',
                role: req.headers['x-test-role'] || 'admin',
            };
            next();
        },
        requireAdmin: (req, res, next) => {
            if (req.user.role !== 'admin') {
                res.status(403).json({ success: false, message: 'Admin access required' });
                return;
            }
            next();
        },
        auditLogs: world.auditLogs,
    }));
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const call = (method, path, body, headers = {}) => fetch(`${base}${path}`, {
        method,
        headers: {
            ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
            ...headers,
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const trail = async () => (await world.auditLogs.find({}).sort({ at: 1, _id: 1 }).toArray());
    return { world, call, trail, stop: () => server.close() };
}

// --------------------------------------------------------- BRANDING-CURRENT

test('CURRENT reads the site default when nothing is configured anywhere', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('GET', '/api/admin/site-branding/current', undefined, ADMIN);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({
            success: true,
            data: {
                source: 'default',
                settings: { siteName: null, primaryColor: null, publicBaseUrl: null },
                hasLogo: false,
                logo: null,
                logoUrl: null,
                siteMode: 'site',
                siteModeAvailable: false,
                updatedAt: null,
                updatedBy: null,
            },
        });
    } finally {
        w.stop();
    }
});

test('CURRENT reads the env fallback with the same normalization as a save', async () => {
    process.env.SITE_NAME = '  环境名字  ';
    process.env.SITE_PRIMARY_COLOR = '#90CAF9';
    process.env.SITE_PUBLIC_URL = 'https://Env.Example.org/';
    const w = await startWorld();
    try {
        const { data } = await (await w.call('GET', '/api/admin/site-branding/current', undefined, ADMIN)).json();
        expect(data).toMatchObject({
            source: 'env',
            settings: {
                siteName: '环境名字',
                primaryColor: '#90caf9',
                publicBaseUrl: 'https://env.example.org',
            },
            hasLogo: false,
            logo: null,
            logoUrl: null,
            siteMode: 'site',
            updatedAt: null,
            updatedBy: null,
        });
        // An invalid env value reads as unset, without blocking the others.
        process.env.SITE_PRIMARY_COLOR = 'not-a-color';
        invalidateSiteBrandingCache();
        const partial = await (await w.call('GET', '/api/admin/site-branding/current', undefined, ADMIN)).json();
        expect(partial.data.source).toBe('env');
        expect(partial.data.settings.primaryColor).toBeNull();
    } finally {
        w.stop();
    }
});

test('CURRENT after a save: admin source with logo metadata only — never the base64 data', async () => {
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/site-branding/save', {
            ...SAVE_BODY,
            logo: pngBase64({ width: 96, height: 64 }),
        }, ADMIN)).status).toBe(200);
        const { data } = await (await w.call('GET', '/api/admin/site-branding/current', undefined, ADMIN)).json();
        expect(data.source).toBe('admin');
        expect(data.settings).toEqual({
            siteName: '辩论社杯计时器',
            primaryColor: '#1e3a5f',
            publicBaseUrl: 'https://debate.example.org',
        });
        expect(data.hasLogo).toBe(true);
        expect(data.logo).toEqual({ width: 96, height: 64, size: 8 + 25 + 32, updatedAt: expect.any(Number) });
        expect(data.logoUrl).toBe('/api/site/branding/logo');
        expect(data.updatedBy).toBe('chief');
        expect(data.updatedAt).toEqual(expect.any(Number));
        expect(JSON.stringify(data)).not.toContain(pngBase64({ width: 96, height: 64 }));
        expect(JSON.stringify(data)).not.toContain('data');
    } finally {
        w.stop();
    }
});

// ------------------------------------------------------------ BRANDING-SAVE

test('SAVE normalizes and stores the whole record, invalidates the cache and audits a summary', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('POST', '/api/admin/site-branding/save', {
            siteName: '  社团杯计时器  ',
            primaryColor: '#7B1FA2',
            publicBaseUrl: '  https://Debate.Example.org/  ',
            siteMode: 'site',
        }, ADMIN);
        expect(res.status).toBe(200);
        const { data } = await res.json();
        expect(data).toMatchObject({
            source: 'admin',
            settings: {
                siteName: '社团杯计时器',
                primaryColor: '#7b1fa2',
                publicBaseUrl: 'https://debate.example.org',
            },
            hasLogo: false,
            siteMode: 'site',
            updatedBy: 'chief',
        });
        const stored = await w.world.appSettings.findOne({ _id: SITE_BRANDING_DOC_ID });
        expect(stored).toMatchObject({
            _id: 'site_branding',
            siteName: '社团杯计时器',
            primaryColor: '#7b1fa2',
            publicBaseUrl: 'https://debate.example.org',
            siteMode: 'site',
            updatedBy: 'chief',
            updatedAt: data.updatedAt,
        });
        expect(stored.logo).toBeUndefined();

        // The in-process resolver sees the new record right away (no restart).
        const resolved = await resolveSiteBranding(w.world.appSettings);
        expect(resolved.source).toBe('admin');
        expect(resolved.settings.siteName).toBe('社团杯计时器');

        const [event] = await w.trail();
        expect(event.type).toBe('site_branding_updated');
        expect(event.result).toBe('success');
        expect(event.subjectUserId).toBeNull();
        expect(String(event.actorUserId)).toBe('660f00000000000000000001');
        expect(event.detail).toEqual({
            nameLength: 6,
            hasLogo: false,
            color: '#7b1fa2',
            publicBase: 'https://debate.example.org',
            mode: 'site',
        });
        expect(JSON.stringify(await w.trail())).not.toContain('社团杯计时器');
    } finally {
        w.stop();
    }
});

test('SAVE stores the logo as a document field only and never echoes the bytes', async () => {
    const w = await startWorld();
    try {
        const raw = pngBase64({ width: 16, height: 16 });
        const res = await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, logo: raw }, ADMIN);
        expect(res.status).toBe(200);
        const stored = await w.world.appSettings.findOne({ _id: SITE_BRANDING_DOC_ID });
        expect(stored.logo).toEqual({
            data: raw, width: 16, height: 16, size: 8 + 25 + 32, updatedAt: stored.logo.updatedAt,
        });
        expect((await res.json()).data.hasLogo).toBe(true);
        const [event] = await w.trail();
        expect(event.detail.hasLogo).toBe(true);
        const trailText = JSON.stringify(await w.trail());
        expect(trailText).not.toContain(raw);
        // The logo never reaches the server log either.
    } finally {
        w.stop();
    }
});

test('SAVE is idempotent: restating the stored record writes no second event', async () => {
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, logo: pngBase64() }, ADMIN)).status).toBe(200);
        expect(await w.trail()).toHaveLength(1);

        // Same content, logo omitted → keep: no event.
        const second = await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY }, ADMIN);
        expect(second.status).toBe(200);
        expect((await second.json()).data.hasLogo).toBe(true);
        expect(await w.trail()).toHaveLength(1);

        // A first save always writes, even when the values match the env view.
        const fresh = await startWorld();
        try {
            process.env.SITE_NAME = SAVE_BODY.siteName;
            process.env.SITE_PRIMARY_COLOR = SAVE_BODY.primaryColor;
            process.env.SITE_PUBLIC_URL = SAVE_BODY.publicBaseUrl;
            invalidateSiteBrandingCache();
            expect((await fresh.call('POST', '/api/admin/site-branding/save', SAVE_BODY, ADMIN)).status).toBe(200);
            expect(await fresh.trail()).toHaveLength(1);
        } finally {
            fresh.stop();
        }
    } finally {
        w.stop();
    }
});

test('SAVE keeps, replaces and removes the logo; remove without a logo is a silent no-op', async () => {
    const w = await startWorld();
    try {
        const first = pngBase64({ width: 8, height: 8 });
        await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, logo: first }, ADMIN);
        const storedFirst = await w.world.appSettings.findOne({ _id: SITE_BRANDING_DOC_ID });

        // Keep: the stored logo sub-document is untouched.
        await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY }, ADMIN);
        expect((await w.world.appSettings.findOne({ _id: SITE_BRANDING_DOC_ID })).logo).toEqual(storedFirst.logo);

        // Replace.
        const second = pngBase64({ width: 12, height: 12 });
        await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, logo: second }, ADMIN);
        const storedSecond = await w.world.appSettings.findOne({ _id: SITE_BRANDING_DOC_ID });
        expect(storedSecond.logo.data).toBe(second);

        // Remove.
        await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, logoRemove: true }, ADMIN);
        const storedThird = await w.world.appSettings.findOne({ _id: SITE_BRANDING_DOC_ID });
        expect(storedThird.logo).toBeUndefined();
        const events = await w.trail();
        expect(events).toHaveLength(3); // new, replace, remove — every one changed the logo
        expect(events[2].detail.hasLogo).toBe(false);

        // Remove again (nothing stored): 200, no event.
        await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, logoRemove: true }, ADMIN);
        expect(await w.trail()).toHaveLength(3);
    } finally {
        w.stop();
    }
});

test('SAVE rejects every out-of-shape input with 400 + field and writes neither storage nor audit', async () => {
    const w = await startWorld();
    try {
        const withoutField = (key) => {
            const body = { ...SAVE_BODY };
            delete body[key];
            return body;
        };
        const cases = [
            [[], 'Unknown field'],
            [{ ...SAVE_BODY, logoUrl: '/api/site/branding/logo' }, 'Unknown field'],
            [{ ...SAVE_BODY, updatedAt: 1 }, 'Unknown field'],
            [{ ...SAVE_BODY, updatedBy: 'chief' }, 'Unknown field'],
            [{ ...SAVE_BODY, _id: 'site_branding' }, 'Unknown field'],
            [withoutField('siteName'), 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: null }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: '   ' }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: 'x'.repeat(101) }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: 'bad\nname' }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: 'bad\rname' }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: 'bad\u0007name' }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: 123 }, 'Invalid site name', 'siteName'],
            [withoutField('primaryColor'), 'Invalid brand color', 'primaryColor'],
            [{ ...SAVE_BODY, primaryColor: '' }, 'Invalid brand color', 'primaryColor'],
            [{ ...SAVE_BODY, primaryColor: '#12345' }, 'Invalid brand color', 'primaryColor'],
            [{ ...SAVE_BODY, primaryColor: '#1234567' }, 'Invalid brand color', 'primaryColor'],
            [{ ...SAVE_BODY, primaryColor: '1e3a5f' }, 'Invalid brand color', 'primaryColor'],
            [{ ...SAVE_BODY, primaryColor: '#GGHHII' }, 'Invalid brand color', 'primaryColor'],
            [withoutField('publicBaseUrl'), 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: '' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'debate.example.org' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'ftp://debate.example.org' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'https://debate.example.org/path' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'https://debate.example.org/?a=b' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'https://debate.example.org/#frag' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'https://user:pass@debate.example.org' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'https://user@debate.example.org' }, 'Invalid site address', 'publicBaseUrl'],
            [withoutField('siteMode'), 'Unknown site mode', 'siteMode'],
            [{ ...SAVE_BODY, siteMode: 'root' }, 'Unknown site mode', 'siteMode'],
            [{ ...SAVE_BODY, siteMode: 'APP' }, 'Unknown site mode', 'siteMode'],
            [{ ...SAVE_BODY, logoRemove: 'yes' }, 'Invalid logo remove flag', 'logoRemove'],
            [{ ...SAVE_BODY, logo: 42 }, 'Logo must be a PNG image', 'logo'],
            [{ ...SAVE_BODY, logo: '' }, 'Logo must be a PNG image', 'logo'],
            [{ ...SAVE_BODY, logo: 'junk*' }, 'Logo must be a PNG image', 'logo'],
            [{ ...SAVE_BODY, logo: Buffer.from('<svg onload="alert(1)"/>').toString('base64') }, 'Logo must be a PNG image', 'logo'],
            [{ ...SAVE_BODY, logo: pngBase64({ width: 0 }) }, 'Logo must be a PNG image', 'logo'],
            [{ ...SAVE_BODY, logo: pngBase64({ width: 2049 }) }, 'Logo is larger than 2048 pixels', 'logo'],
            [{ ...SAVE_BODY, logo: pngBase64({ fillBytes: 512 * 1024 }) }, 'Logo is larger than 512 KB', 'logo'],
            [{ ...SAVE_BODY, logo: pngBase64(), logoRemove: true }, 'Remove and replace cannot be combined', 'logo'],
        ];
        for (const [body, message, field] of cases) {
            const res = await w.call('POST', '/api/admin/site-branding/save', body, ADMIN);
            expect(res.status).toBe(400);
            expect(await res.json()).toEqual({
                success: false,
                message,
                ...(field ? { field } : {}),
            });
        }
        expect(await w.world.appSettings.countDocuments({})).toBe(0);
        expect(await w.trail()).toHaveLength(0);
    } finally {
        w.stop();
    }
});

test('siteMode can only change when this process serves the pages (DA-15)', async () => {
    const w = await startWorld();
    try {
        // Pages live elsewhere: changing the stored (default) 'site' is refused whole.
        const refused = await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, siteMode: 'app' }, ADMIN);
        expect(refused.status).toBe(400);
        expect(await refused.json()).toEqual({
            success: false,
            message: 'Site mode cannot be changed on this deployment',
            field: 'siteMode',
        });
        expect(await w.world.appSettings.countDocuments({})).toBe(0);
        expect(await w.trail()).toHaveLength(0);

        // Restating the current value saves fine.
        expect((await w.call('POST', '/api/admin/site-branding/save', SAVE_BODY, ADMIN)).status).toBe(200);
        expect(await w.trail()).toHaveLength(1);

        // This process serves the pages: the change goes through, and the
        // read view reports the capability.
        process.env.STATIC_DIR = '../build';
        invalidateSiteBrandingCache();
        const allowed = await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, siteMode: 'app' }, ADMIN);
        expect(allowed.status).toBe(200);
        const data = (await allowed.json()).data;
        expect(data.siteMode).toBe('app');
        expect(data.siteModeAvailable).toBe(true);
        expect((await w.trail())[1].detail.mode).toBe('app');

        // Pages elsewhere again: restating 'app' passes, switching back is refused.
        delete process.env.STATIC_DIR;
        invalidateSiteBrandingCache();
        expect((await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, siteMode: 'app' }, ADMIN)).status).toBe(200);
        expect(await w.trail()).toHaveLength(2); // restating is not a change
        const back = await w.call('POST', '/api/admin/site-branding/save', { ...SAVE_BODY, siteMode: 'site' }, ADMIN);
        expect(back.status).toBe(400);
        expect(await w.world.appSettings.findOne({ _id: SITE_BRANDING_DOC_ID })).toMatchObject({ siteMode: 'app' });
    } finally {
        w.stop();
    }
});

test('an audit-write failure answers 500 on save', async () => {
    const brokenAudit = createFakeCollection();
    brokenAudit.insertOne = async () => {
        throw new Error('audit write failed');
    };
    const w = await startWorld({ auditLogs: brokenAudit });
    const logged = [];
    const originalError = console.error;
    console.error = (...args) => {
        logged.push(args);
    };
    try {
        const res = await w.call('POST', '/api/admin/site-branding/save', SAVE_BODY, ADMIN);
        expect(res.status).toBe(500);
        expect(await w.world.appSettings.findOne({ _id: SITE_BRANDING_DOC_ID })).not.toBeNull();
        expect(JSON.stringify(logged)).not.toContain(SAVE_BODY.siteName);
    } finally {
        console.error = originalError;
        w.stop();
    }
});

// ------------------------------------------------------------ BRANDING-CLEAR

test('CLEAR deletes the record, falls back to env, audits once and is idempotent', async () => {
    process.env.SITE_NAME = '环境名字';
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/site-branding/save', SAVE_BODY, ADMIN)).status).toBe(200);
        expect(await w.trail()).toHaveLength(1);

        const cleared = await w.call('POST', '/api/admin/site-branding/clear', undefined, ADMIN);
        expect(cleared.status).toBe(200);
        const { data } = await cleared.json();
        expect(data.source).toBe('env');
        expect(data.settings.siteName).toBe('环境名字');
        expect(data.updatedAt).toBeNull();
        expect(data.updatedBy).toBeNull();
        expect(await w.world.appSettings.findOne({ _id: SITE_BRANDING_DOC_ID })).toBeNull();

        const events = await w.trail();
        expect(events).toHaveLength(2);
        expect(events[1].type).toBe('site_branding_cleared');
        expect(events[1].result).toBe('success');
        expect(events[1].detail).toEqual({});
        expect(events[1].subjectUserId).toBeNull();

        const again = await w.call('POST', '/api/admin/site-branding/clear', undefined, ADMIN);
        expect(again.status).toBe(200);
        expect((await again.json()).data.source).toBe('env');
        expect(await w.trail()).toHaveLength(2);
    } finally {
        w.stop();
    }
});

test('CLEAR with nothing stored answers the default view without an event', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('POST', '/api/admin/site-branding/clear', undefined, ADMIN);
        expect(res.status).toBe(200);
        expect((await res.json()).data.source).toBe('default');
        expect(await w.trail()).toHaveLength(0);
        expect(await w.world.appSettings.countDocuments({})).toBe(0);
    } finally {
        w.stop();
    }
});

test('saving and clearing branding never touches the mail singletons (INV-5)', async () => {
    const w = await startWorld();
    try {
        const templatesDoc = {
            _id: 'mail_templates',
            updatedAt: 1766131200000,
            templates: {
                'email_verify:en': {
                    subject: 'Kept subject', html: '<p>Kept</p><a href="{{link}}">x</a>',
                    updatedAt: 1766131200000, updatedBy: 'chief',
                },
            },
        };
        const smtpDoc = {
            _id: 'mail_smtp', host: 'smtp.example.com', port: 587, security: 'starttls',
            user: '', fromName: '', fromAddress: 'noreply@example.com',
            linkBase: 'https://mail.example', updatedAt: 1766131200000, updatedBy: 'chief',
        };
        await w.world.appSettings.insertOne(templatesDoc);
        await w.world.appSettings.insertOne(smtpDoc);
        expect((await w.call('POST', '/api/admin/site-branding/save', SAVE_BODY, ADMIN)).status).toBe(200);
        expect(await w.world.appSettings.findOne({ _id: 'mail_templates' })).toEqual(templatesDoc);
        expect(await w.world.appSettings.findOne({ _id: 'mail_smtp' })).toEqual(smtpDoc);
        expect((await w.call('POST', '/api/admin/site-branding/clear', undefined, ADMIN)).status).toBe(200);
        expect(await w.world.appSettings.findOne({ _id: 'mail_templates' })).toEqual(templatesDoc);
        expect(await w.world.appSettings.findOne({ _id: 'mail_smtp' })).toEqual(smtpDoc);
    } finally {
        w.stop();
    }
});

// ------------------------------------------------------------- auth / gates

test('branding endpoints answer 401 anonymous and 403 for a non-admin', async () => {
    const w = await startWorld();
    try {
        for (const [method, path, body] of [
            ['GET', '/api/admin/site-branding/current', undefined],
            ['POST', '/api/admin/site-branding/save', SAVE_BODY],
            ['POST', '/api/admin/site-branding/clear', undefined],
        ]) {
            const anon = await w.call(method, path, body, { 'x-test-anon': '1' });
            expect(anon.status).toBe(401);
            expect(await anon.json()).toEqual({ success: false, message: 'Authentication required' });

            const user = await w.call(method, path, body, { 'x-test-role': 'user' });
            expect(user.status).toBe(403);
            expect(await user.json()).toEqual({ success: false, message: 'Admin access required' });
        }
        expect(await w.trail()).toHaveLength(0);
    } finally {
        w.stop();
    }
});

test('branding endpoints are not gate-exempt: a gated admin gets 403 GATE_REQUIRED', async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
        req.authUser = req.headers['x-gate-ok']
            ? { role: 'admin', privacy: { version: PRIVACY_NOTICE_VERSION } }
            : { role: 'admin', privacy: { version: '2000.01.1' } };
        next();
    });
    app.use('/api', createEnforceGates({ totpReady: () => false }));
    app.use('/api/admin', createAdminRouter({
        users: createFakeCollection(),
        sessions: createFakeCollection(),
        configurations: createFakeCollection(),
        appSettings: createFakeCollection(),
        sse: { broadcast: () => {} },
        requireAuth: (req, _res, next) => {
            req.user = { id: '660f00000000000000000001', username: 'chief', role: 'admin' };
            next();
        },
        requireAdmin: (_req, _res, next) => next(),
        auditLogs: createFakeCollection(),
    }));
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        const checks = [
            ['GET', '/api/admin/site-branding/current', undefined],
            ['POST', '/api/admin/site-branding/save', SAVE_BODY],
            ['POST', '/api/admin/site-branding/clear', undefined],
        ];
        for (const [method, path, body] of checks) {
            const res = await fetch(`${base}${path}`, {
                method,
                headers: body !== undefined ? { 'content-type': 'application/json' } : {},
                body: body !== undefined ? JSON.stringify(body) : undefined,
            });
            expect(res.status).toBe(403);
            expect(await res.json()).toEqual({
                success: false,
                code: GATE_REQUIRED_CODE,
                message: 'Additional steps are required before continuing',
                gates: ['privacy_consent'],
            });
        }
        const ok = await fetch(`${base}/api/admin/site-branding/current`, {
            headers: { 'x-gate-ok': '1' },
        });
        expect(ok.status).toBe(200);
    } finally {
        server.close();
    }
});
