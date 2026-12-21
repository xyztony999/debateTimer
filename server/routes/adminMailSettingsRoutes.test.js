import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import express from 'express';
import { createAdminRouter } from './admin.js';
import { createFakeCollection } from '../test/fakeCollection.js';
import { maskEmail } from '../lib/resetTokens.js';
import { createEnforceGates, GATE_REQUIRED_CODE } from '../lib/authGates.js';
import { PRIVACY_NOTICE_VERSION } from '../lib/privacyNotices.js';
import {
    decryptMailPassword,
    invalidateMailSettingsCache,
    MAIL_SETTINGS_DOC_ID,
} from '../lib/mailSettings.js';
import { TOTP_KEY_ENV } from '../lib/totpCrypto.js';
import * as mailerModule from '../lib/mailer.js';

// The three R25 mail-settings endpoints (MAIL-SET-CURRENT / SAVE / CLEAR):
// real admin router on a real ephemeral server, fake collections, x-test-*
// headers standing in for auth, SMTP environment isolated per test. Covers
// every save validation rule, the password envelope's write-only contract,
// env fallback precedence, cache invalidation, idempotent clear, audit
// whitelist details, auth gates and the first-level MAIL-TEST precondition.

const ADMIN = {};
const SETTINGS_BODY = {
    host: 'smtp.example.com',
    port: 587,
    security: 'starttls',
    user: 'noreply@example.com',
    password: '',
    fromName: 'Debate Match Timer',
    fromAddress: 'noreply@example.com',
    linkBase: 'https://example.com',
};
const SMTP_ENV_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'PUBLIC_ORIGIN', TOTP_KEY_ENV];

const savedEnv = {};
beforeAll(() => {
    for (const key of SMTP_ENV_KEYS) {
        savedEnv[key] = process.env[key];
        delete process.env[key];
    }
});
beforeEach(() => {
    for (const key of SMTP_ENV_KEYS) {
        delete process.env[key];
    }
    invalidateMailSettingsCache();
});
afterAll(() => {
    invalidateMailSettingsCache();
    for (const key of SMTP_ENV_KEYS) {
        if (savedEnv[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = savedEnv[key];
        }
    }
});

function setMasterKey() {
    process.env[TOTP_KEY_ENV] = randomBytes(32).toString('base64');
}

function stubMailer({ configured = true } = {}) {
    const mailer = {
        configured,
        attempts: [],
        isMailConfigured: async () => mailer.configured,
        isMailReady: async () => false,
        async sendTestMail(to, lng) {
            mailer.attempts.push({ to, lng });
        },
    };
    return mailer;
}

async function startWorld({ mailer = stubMailer(), auditLogs = null } = {}) {
    const world = {
        users: createFakeCollection(),
        sessions: createFakeCollection(),
        configurations: createFakeCollection(),
        appSettings: createFakeCollection(),
        auditLogs: auditLogs ?? createFakeCollection(),
        mailer,
    };
    const app = express();
    app.use(express.json());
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
        mailer: world.mailer,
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

// ----------------------------------------------------------- MAIL-SET-CURRENT

test('MAIL-SET-CURRENT reads the env fallback (empty and complete) and never exposes secrets', async () => {
    const w = await startWorld();
    try {
        const empty = await w.call('GET', '/api/admin/mail-settings/current', undefined, ADMIN);
        expect(empty.status).toBe(200);
        expect(await empty.json()).toEqual({
            success: true,
            data: {
                configured: false,
                source: 'env',
                userVisible: false,
                missing: ['host', 'from', 'link_base'],
                hasPassword: false,
                settings: {
                    host: '', port: 587, security: 'starttls', user: '',
                    fromName: '', fromAddress: '', linkBase: '',
                },
                updatedAt: null,
                updatedBy: null,
            },
        });

        process.env.SMTP_HOST = '  SMTP.Example.COM  ';
        process.env.SMTP_PORT = '465';
        process.env.SMTP_USER = '  Mailer@Example.com  ';
        process.env.SMTP_PASS = 'env-secret-pass';
        process.env.SMTP_FROM = 'Debate Match Timer <Noreply@Example.COM>';
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.example/';
        const full = await w.call('GET', '/api/admin/mail-settings/current', undefined, ADMIN);
        const body = await full.json();
        expect(body.data).toEqual({
            configured: true,
            source: 'env',
            userVisible: false,
            missing: [],
            hasPassword: true,
            settings: {
                // Same normalization as save validation: host trim +
                // lowercase, account trim (its case is preserved).
                host: 'smtp.example.com', port: 465, security: 'ssl',
                user: 'Mailer@Example.com', fromName: 'Debate Match Timer',
                fromAddress: 'noreply@example.com', linkBase: 'https://debatetimer.example',
            },
            updatedAt: null,
            updatedBy: null,
        });
        expect(JSON.stringify(body)).not.toContain('env-secret-pass');
    } finally {
        w.stop();
    }
});

test('MAIL-SET-CURRENT lists missing reasons in the fixed order and tolerates partial env', async () => {
    const w = await startWorld();
    try {
        process.env.SMTP_HOST = 'smtp.example.com';
        const hostOnly = await (await w.call('GET', '/api/admin/mail-settings/current', undefined, ADMIN)).json();
        expect(hostOnly.data.missing).toEqual(['from', 'link_base']);
        expect(hostOnly.data.configured).toBe(false);

        process.env.SMTP_FROM = 'not-an-address';
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.example';
        const badFrom = await (await w.call('GET', '/api/admin/mail-settings/current', undefined, ADMIN)).json();
        expect(badFrom.data.missing).toEqual(['from']);
        expect(badFrom.data.settings.fromName).toBe('');
        expect(badFrom.data.settings.fromAddress).toBe('');
    } finally {
        w.stop();
    }
});

// -------------------------------------------------------------- MAIL-SET-SAVE

test('MAIL-SET-SAVE stores the record with a sealed password, never echoes it, and audits a summary only', async () => {
    setMasterKey();
    const w = await startWorld();
    try {
        const res = await w.call('POST', '/api/admin/mail-settings/save', {
            host: '  SMTP.Example.COM  ',
            port: 465,
            security: 'ssl',
            user: '  Mailer@Example.com  ',
            password: '  Secret Pass  ',
            fromName: '  Debate Match Timer  ',
            fromAddress: '  NOreply@Example.COM  ',
            linkBase: '  https://DebateTimer.Example/  ',
        }, ADMIN);
        expect(res.status).toBe(200);
        const { data } = await res.json();
        expect(data).toMatchObject({
            configured: true,
            source: 'admin',
            userVisible: false,
            missing: [],
            hasPassword: true,
            settings: {
                host: 'smtp.example.com', port: 465, security: 'ssl',
                user: 'Mailer@Example.com', fromName: 'Debate Match Timer',
                fromAddress: 'noreply@example.com', linkBase: 'https://debatetimer.example',
            },
            updatedBy: 'chief',
        });
        expect(data.updatedAt).toEqual(expect.any(Number));
        const responseText = JSON.stringify(data);
        for (const secret of ['Secret Pass', 'passEnc', 'authTag', '"iv"', '"pass"']) {
            expect(responseText).not.toContain(secret);
        }

        const stored = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(stored).toMatchObject({
            _id: 'mail_smtp', host: 'smtp.example.com', port: 465, security: 'ssl',
            user: 'Mailer@Example.com', fromName: 'Debate Match Timer',
            fromAddress: 'noreply@example.com', linkBase: 'https://debatetimer.example',
            updatedAt: data.updatedAt, updatedBy: 'chief',
        });
        expect(Object.keys(stored.pass).sort()).toEqual(['authTag', 'iv', 'passEnc']);
        expect(stored.pass.iv).toMatch(/^[A-Za-z0-9_-]{16}$/);
        expect(stored.pass.authTag).toMatch(/^[A-Za-z0-9_-]{22}$/);
        expect(JSON.stringify(stored)).not.toContain('Secret Pass');
        expect(decryptMailPassword(stored.pass)).toBe('  Secret Pass  ');

        const [event] = await w.trail();
        expect(event.type).toBe('mail_settings_updated');
        expect(event.result).toBe('success');
        expect(event.subjectUserId).toBeNull();
        expect(String(event.actorUserId)).toBe('660f00000000000000000001');
        expect(event.detail).toEqual({
            host: 'smtp.example.com', port: 465, security: 'ssl',
            fromMasked: maskEmail('noreply@example.com'), hasPassword: true,
        });
        const trailText = JSON.stringify(await w.trail());
        for (const secret of [
            'Secret Pass', stored.pass.iv, stored.pass.passEnc, stored.pass.authTag,
            'Mailer@Example.com', 'Debate Match Timer', 'https://debatetimer.example',
        ]) {
            expect(trailText).not.toContain(secret);
        }
    } finally {
        w.stop();
    }
});

test('MAIL-SET-SAVE with a blank password keeps the stored envelope while host and account are unchanged', async () => {
    setMasterKey();
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: 'first-pass',
        }, ADMIN)).status).toBe(200);
        const storedFirst = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(await w.trail()).toHaveLength(1);

        // Same content, password blank: envelope copied verbatim, no event.
        const second = await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: '',
        }, ADMIN);
        expect(second.status).toBe(200);
        const data = (await second.json()).data;
        expect(data.hasPassword).toBe(true);
        expect(data.configured).toBe(true);
        expect(await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID })).toMatchObject({
            pass: storedFirst.pass,
        });
        expect(await w.trail()).toHaveLength(1);

        // A changed non-secret field with a blank password: envelope stays,
        // one event records the change.
        const third = await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: '', fromName: 'New Sender Name',
        }, ADMIN);
        expect(third.status).toBe(200);
        const storedThird = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(storedThird.pass).toEqual(storedFirst.pass);
        expect(storedThird.fromName).toBe('New Sender Name');
        const events = await w.trail();
        expect(events).toHaveLength(2);
        expect(events[1].detail.hasPassword).toBe(true);
    } finally {
        w.stop();
    }
});

test('a first save from the env fallback writes an event and encrypts SMTP_PASS when the password is blank', async () => {
    setMasterKey();
    process.env.SMTP_HOST = 'smtp.env.example';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = 'env-user@example.com';
    process.env.SMTP_PASS = 'env-pass';
    process.env.SMTP_FROM = 'Env Sender <env@example.com>';
    process.env.PUBLIC_ORIGIN = 'https://env.example';
    const w = await startWorld();
    try {
        const current = (await (await w.call('GET', '/api/admin/mail-settings/current', undefined, ADMIN)).json()).data;
        expect(current.source).toBe('env');
        expect(current.hasPassword).toBe(true);
        const body = { ...current.settings, password: '' };
        const res = await w.call('POST', '/api/admin/mail-settings/save', body, ADMIN);
        expect(res.status).toBe(200);
        const data = (await res.json()).data;
        expect(data.source).toBe('admin');
        expect(data.configured).toBe(true);
        expect(data.hasPassword).toBe(true);
        expect(data.userVisible).toBe(false);
        const stored = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(decryptMailPassword(stored.pass)).toBe('env-pass');
        const events = await w.trail();
        expect(events).toHaveLength(1);
        expect(events[0].type).toBe('mail_settings_updated');
    } finally {
        w.stop();
    }
});

test('an untouched save from env with a capitalized host and padded account keeps the env password', async () => {
    setMasterKey();
    process.env.SMTP_HOST = '  SMTP.Env.Example  ';
    process.env.SMTP_PORT = '587';
    process.env.SMTP_USER = '  Env-User@Example.com  ';
    process.env.SMTP_PASS = 'env-pass';
    process.env.SMTP_FROM = 'Env Sender <env@example.com>';
    process.env.PUBLIC_ORIGIN = 'https://env.example';
    const w = await startWorld();
    try {
        const current = (await (await w.call('GET', '/api/admin/mail-settings/current', undefined, ADMIN)).json()).data;
        expect(current.settings.host).toBe('smtp.env.example');
        expect(current.settings.user).toBe('Env-User@Example.com');
        const body = { ...current.settings, password: '' };

        for (const overrides of [{ host: 'smtp2.env.example' }, { user: 'other@example.com' }]) {
            const refused = await w.call('POST', '/api/admin/mail-settings/save', { ...body, ...overrides }, ADMIN);
            expect(refused.status).toBe(400);
            expect(await refused.json()).toEqual({
                success: false,
                message: 'Password is required because the server or the account changed',
                field: 'password',
            });
        }
        expect(await w.trail()).toHaveLength(0);
        expect(await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID })).toBeNull();

        const res = await w.call('POST', '/api/admin/mail-settings/save', body, ADMIN);
        expect(res.status).toBe(200);
        const data = (await res.json()).data;
        expect(data.source).toBe('admin');
        expect(data.configured).toBe(true);
        expect(data.hasPassword).toBe(true);
        expect(data.settings.host).toBe('smtp.env.example');
        expect(data.settings.user).toBe('Env-User@Example.com');
        const stored = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(stored.host).toBe('smtp.env.example');
        expect(stored.user).toBe('Env-User@Example.com');
        expect(decryptMailPassword(stored.pass)).toBe('env-pass');
        expect(await w.trail()).toHaveLength(1);
    } finally {
        w.stop();
    }
});

test('MAIL-SET-SAVE rejects a blank password when the host or account changed', async () => {
    setMasterKey();
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: 'keep-me',
        }, ADMIN)).status).toBe(200);
        const expected = {
            success: false,
            message: 'Password is required because the server or the account changed',
            field: 'password',
        };
        for (const overrides of [
            { host: 'smtp2.example.com', password: '' },
            { user: 'other@example.com', password: '' },
        ]) {
            const res = await w.call('POST', '/api/admin/mail-settings/save', { ...SETTINGS_BODY, ...overrides }, ADMIN);
            expect(res.status).toBe(400);
            expect(await res.json()).toEqual(expected);
        }
        const stored = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(stored.host).toBe('smtp.example.com');
        expect(stored.user).toBe('noreply@example.com');
        expect(await w.trail()).toHaveLength(1);

        const moved = await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, host: 'smtp2.example.com', password: 'new-pass',
        }, ADMIN);
        expect(moved.status).toBe(200);
    } finally {
        w.stop();
    }
});

test('with no previous password a blank password is allowed even when the host changes', async () => {
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/mail-settings/save', SETTINGS_BODY, ADMIN)).status).toBe(200);
        const res = await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, host: 'smtp2.example.com', password: '',
        }, ADMIN);
        expect(res.status).toBe(200);
        const stored = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(stored.host).toBe('smtp2.example.com');
        expect(stored.pass).toBeUndefined();
    } finally {
        w.stop();
    }
});

test('MAIL-SET-SAVE rejects every out-of-shape input with 400 + field and writes neither storage nor audit', async () => {
    const w = await startWorld();
    try {
        const withoutField = (key) => {
            const body = { ...SETTINGS_BODY };
            delete body[key];
            return body;
        };
        const cases = [
            [[], 'Unknown field'],
            [{ ...SETTINGS_BODY, pass: { iv: 'x' } }, 'Unknown field'],
            [{ ...SETTINGS_BODY, updatedAt: 1 }, 'Unknown field'],
            [{ ...SETTINGS_BODY, updatedBy: 'chief' }, 'Unknown field'],
            [withoutField('host'), 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: null }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: 123 }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: '   ' }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: 'smtp://smtp.example.com' }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: 'smtp.example.com:587' }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: 'smtp.example.com/path' }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: 'user@smtp.example.com' }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: '-smtp.example.com' }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: 'smtp-.example.com' }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: 'bad..example.com' }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: `${'a'.repeat(64)}.example.com` }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: 'a'.repeat(254) }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: '[not-ip]' }, 'Invalid SMTP host', 'host'],
            [{ ...SETTINGS_BODY, host: 'smtp example.com' }, 'Invalid SMTP host', 'host'],
            [withoutField('port'), 'Port must be an integer between 1 and 65535', 'port'],
            [{ ...SETTINGS_BODY, port: '587' }, 'Port must be an integer between 1 and 65535', 'port'],
            [{ ...SETTINGS_BODY, port: 0 }, 'Port must be an integer between 1 and 65535', 'port'],
            [{ ...SETTINGS_BODY, port: 65536 }, 'Port must be an integer between 1 and 65535', 'port'],
            [{ ...SETTINGS_BODY, port: 1.5 }, 'Port must be an integer between 1 and 65535', 'port'],
            [{ ...SETTINGS_BODY, port: null }, 'Port must be an integer between 1 and 65535', 'port'],
            [withoutField('security'), 'Unknown encryption method', 'security'],
            [{ ...SETTINGS_BODY, security: 'none' }, 'Unknown encryption method', 'security'],
            [{ ...SETTINGS_BODY, security: 'tls' }, 'Unknown encryption method', 'security'],
            [{ ...SETTINGS_BODY, security: null }, 'Unknown encryption method', 'security'],
            [{ ...SETTINGS_BODY, user: 'u'.repeat(255) }, 'Invalid account name', 'user'],
            [{ ...SETTINGS_BODY, user: 'bad\u0007name' }, 'Invalid account name', 'user'],
            [{ ...SETTINGS_BODY, user: 123 }, 'Invalid account name', 'user'],
            [{ ...SETTINGS_BODY, user: null }, 'Invalid account name', 'user'],
            [{ ...SETTINGS_BODY, password: 'x'.repeat(1025) }, 'Password is too long', 'password'],
            [{ ...SETTINGS_BODY, password: 123 }, 'Password is too long', 'password'],
            [{ ...SETTINGS_BODY, password: null }, 'Password is too long', 'password'],
            [{ ...SETTINGS_BODY, fromName: 'n'.repeat(201) }, 'Invalid sender name', 'fromName'],
            [{ ...SETTINGS_BODY, fromName: 'bad<name' }, 'Invalid sender name', 'fromName'],
            [{ ...SETTINGS_BODY, fromName: 'bad>name' }, 'Invalid sender name', 'fromName'],
            [{ ...SETTINGS_BODY, fromName: 'bad,name' }, 'Invalid sender name', 'fromName'],
            [{ ...SETTINGS_BODY, fromName: 'bad;name' }, 'Invalid sender name', 'fromName'],
            [{ ...SETTINGS_BODY, fromName: 'bad"name' }, 'Invalid sender name', 'fromName'],
            [{ ...SETTINGS_BODY, fromName: "bad'name" }, 'Invalid sender name', 'fromName'],
            [{ ...SETTINGS_BODY, fromName: 'bad\nname' }, 'Invalid sender name', 'fromName'],
            [{ ...SETTINGS_BODY, fromName: 'bad\rname' }, 'Invalid sender name', 'fromName'],
            [{ ...SETTINGS_BODY, fromName: 123 }, 'Invalid sender name', 'fromName'],
            [withoutField('fromAddress'), 'Invalid sender address', 'fromAddress'],
            [{ ...SETTINGS_BODY, fromAddress: '' }, 'Invalid sender address', 'fromAddress'],
            [{ ...SETTINGS_BODY, fromAddress: 'not-an-email' }, 'Invalid sender address', 'fromAddress'],
            [{ ...SETTINGS_BODY, fromAddress: 'a@b' }, 'Invalid sender address', 'fromAddress'],
            [{ ...SETTINGS_BODY, fromAddress: 'two@@example.com' }, 'Invalid sender address', 'fromAddress'],
            [{ ...SETTINGS_BODY, fromAddress: `${'a'.repeat(250)}@example.com` }, 'Invalid sender address', 'fromAddress'],
            [{ ...SETTINGS_BODY, fromAddress: null }, 'Invalid sender address', 'fromAddress'],
            [withoutField('linkBase'), 'Invalid site address', 'linkBase'],
            [{ ...SETTINGS_BODY, linkBase: '' }, 'Invalid site address', 'linkBase'],
            [{ ...SETTINGS_BODY, linkBase: 'x.example' }, 'Invalid site address', 'linkBase'],
            [{ ...SETTINGS_BODY, linkBase: 'ftp://x.example' }, 'Invalid site address', 'linkBase'],
            [{ ...SETTINGS_BODY, linkBase: 'https://x.example/path' }, 'Invalid site address', 'linkBase'],
            [{ ...SETTINGS_BODY, linkBase: 'https://x.example/?a=b' }, 'Invalid site address', 'linkBase'],
            [{ ...SETTINGS_BODY, linkBase: 'https://x.example/#frag' }, 'Invalid site address', 'linkBase'],
            [{ ...SETTINGS_BODY, linkBase: 'https://user:pass@x.example' }, 'Invalid site address', 'linkBase'],
            [{ ...SETTINGS_BODY, linkBase: 'https://user@x.example' }, 'Invalid site address', 'linkBase'],
            [{ ...SETTINGS_BODY, linkBase: null }, 'Invalid site address', 'linkBase'],
        ];
        for (const [body, message, field] of cases) {
            const res = await w.call('POST', '/api/admin/mail-settings/save', body, ADMIN);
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

test('without a master key a save with a password is refused whole; a password-free save still works', async () => {
    const w = await startWorld();
    try {
        const refused = await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: 'secret',
        }, ADMIN);
        expect(refused.status).toBe(400);
        expect(await refused.json()).toEqual({
            success: false, message: 'Passwords cannot be saved on this server yet',
        });
        expect(await w.world.appSettings.countDocuments({})).toBe(0);
        expect(await w.trail()).toHaveLength(0);

        const ok = await w.call('POST', '/api/admin/mail-settings/save', SETTINGS_BODY, ADMIN);
        expect(ok.status).toBe(200);
        const data = (await ok.json()).data;
        expect(data.configured).toBe(true);
        expect(data.hasPassword).toBe(false);
        const stored = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(stored.pass).toBeUndefined();
        expect(await w.trail()).toHaveLength(1);
    } finally {
        w.stop();
    }
});

test('reusing the env password without a master key is refused whole', async () => {
    process.env.SMTP_HOST = 'smtp.env.example';
    process.env.SMTP_USER = 'u@example.com';
    process.env.SMTP_PASS = 'env-pass';
    process.env.SMTP_FROM = 'env@example.com';
    process.env.PUBLIC_ORIGIN = 'https://env.example';
    const w = await startWorld();
    try {
        const body = {
            host: 'smtp.env.example', port: 587, security: 'starttls',
            user: 'u@example.com', password: '', fromName: '',
            fromAddress: 'env@example.com', linkBase: 'https://env.example',
        };
        const res = await w.call('POST', '/api/admin/mail-settings/save', body, ADMIN);
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({
            success: false, message: 'Passwords cannot be saved on this server yet',
        });
        expect(await w.world.appSettings.countDocuments({})).toBe(0);
        expect(await w.trail()).toHaveLength(0);
    } finally {
        w.stop();
    }
});

test('without the master key a blank-password save drops the unusable envelope and still works', async () => {
    setMasterKey();
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: 'stored-pass',
        }, ADMIN)).status).toBe(200);
        delete process.env[TOTP_KEY_ENV];
        invalidateMailSettingsCache();
        // With the key gone the stored envelope reads as unusable, so the
        // previous view has hasPassword=false: a blank password writes a
        // password-free record (no encryption needed) and the channel works.
        const res = await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: '', fromName: 'Renamed',
        }, ADMIN);
        expect(res.status).toBe(200);
        const data = (await res.json()).data;
        expect(data.source).toBe('admin');
        expect(data.settings.fromName).toBe('Renamed');
        expect(data.hasPassword).toBe(false);
        expect(data.configured).toBe(true);
        expect(data.missing).toEqual([]);
        const afterDoc = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(afterDoc.pass).toBeUndefined();
    } finally {
        w.stop();
    }
});

test('a changed master key makes the saved password unusable until a new password is saved', async () => {
    setMasterKey();
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: 'old-pass',
        }, ADMIN)).status).toBe(200);
        setMasterKey(); // replace with another random key
        const broken = await (await w.call('GET', '/api/admin/mail-settings/current', undefined, ADMIN)).json();
        expect(broken.data).toMatchObject({
            configured: false,
            source: 'admin',
            userVisible: false,
            missing: ['password'],
            hasPassword: false,
            updatedAt: expect.any(Number),
            updatedBy: 'chief',
        });
        expect(broken.data.settings.host).toBe('smtp.example.com');
        const templates = await (await w.call('GET', '/api/admin/mail-templates/current', undefined, ADMIN)).json();
        expect(templates.data.mail).toEqual({
            configured: false, source: 'admin', userVisible: false, missing: ['password'],
        });

        const fixed = await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: 'new-pass',
        }, ADMIN);
        expect(fixed.status).toBe(200);
        const data = (await fixed.json()).data;
        expect(data).toMatchObject({
            configured: true, source: 'admin', hasPassword: true, missing: [], userVisible: false,
        });
        const stored = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(decryptMailPassword(stored.pass)).toBe('new-pass');
    } finally {
        w.stop();
    }
});

test('an audit-write failure answers 500 on save, and the log never carries the password', async () => {
    setMasterKey();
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
        const res = await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: 'super-secret-pass',
        }, ADMIN);
        expect(res.status).toBe(500);
        const stored = await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID });
        expect(decryptMailPassword(stored.pass)).toBe('super-secret-pass');
        expect(JSON.stringify(logged)).not.toContain('super-secret-pass');
        expect(JSON.stringify(logged)).not.toContain(stored.pass.passEnc);
    } finally {
        console.error = originalError;
        w.stop();
    }
});

// ------------------------------------------------------------- MAIL-SET-CLEAR

test('MAIL-SET-CLEAR removes the record, falls back to env, audits once and is idempotent', async () => {
    setMasterKey();
    process.env.SMTP_HOST = 'smtp.env.example';
    process.env.SMTP_USER = 'env-user@example.com';
    process.env.SMTP_PASS = 'env-pass';
    process.env.SMTP_FROM = 'env@example.com';
    process.env.PUBLIC_ORIGIN = 'https://env.example';
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: 'admin-pass',
        }, ADMIN)).status).toBe(200);
        expect(await w.trail()).toHaveLength(1);

        const cleared = await w.call('POST', '/api/admin/mail-settings/clear', undefined, ADMIN);
        expect(cleared.status).toBe(200);
        const { data } = await cleared.json();
        expect(data).toMatchObject({
            configured: true,
            source: 'env',
            userVisible: false,
            missing: [],
            hasPassword: true,
            updatedAt: null,
            updatedBy: null,
        });
        expect(data.settings.host).toBe('smtp.env.example');
        expect(await w.world.appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID })).toBeNull();
        const events = await w.trail();
        expect(events).toHaveLength(2);
        expect(events[1].type).toBe('mail_settings_cleared');
        expect(events[1].result).toBe('success');
        expect(events[1].detail).toEqual({});
        expect(events[1].subjectUserId).toBeNull();

        const again = await w.call('POST', '/api/admin/mail-settings/clear', undefined, ADMIN);
        expect(again.status).toBe(200);
        expect(await w.trail()).toHaveLength(2);
    } finally {
        w.stop();
    }
});

test('MAIL-SET-CLEAR without env config leaves the channel unconfigured, and a fresh clear is a no-op', async () => {
    const w = await startWorld();
    try {
        expect((await w.call('POST', '/api/admin/mail-settings/save', SETTINGS_BODY, ADMIN)).status).toBe(200);
        const cleared = await (await w.call('POST', '/api/admin/mail-settings/clear', undefined, ADMIN)).json();
        expect(cleared.data).toMatchObject({
            configured: false, source: 'env', userVisible: false,
            missing: ['host', 'from', 'link_base'], hasPassword: false,
        });
        expect(cleared.data.settings).toEqual({
            host: '', port: 587, security: 'starttls', user: '',
            fromName: '', fromAddress: '', linkBase: '',
        });
        const fresh = await startWorld();
        try {
            const res = await fresh.call('POST', '/api/admin/mail-settings/clear', undefined, ADMIN);
            expect(res.status).toBe(200);
            expect((await res.json()).data.source).toBe('env');
            expect(await fresh.trail()).toHaveLength(0);
        } finally {
            fresh.stop();
        }
    } finally {
        w.stop();
    }
});

test('saving and clearing mail settings never touches the mail templates document (INV-11)', async () => {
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
        await w.world.appSettings.insertOne(templatesDoc);
        expect((await w.call('POST', '/api/admin/mail-settings/save', SETTINGS_BODY, ADMIN)).status).toBe(200);
        expect(await w.world.appSettings.findOne({ _id: 'mail_templates' })).toEqual(templatesDoc);
        expect((await w.call('POST', '/api/admin/mail-settings/save', SETTINGS_BODY, ADMIN)).status).toBe(200);
        expect(await w.world.appSettings.findOne({ _id: 'mail_templates' })).toEqual(templatesDoc);
        expect((await w.call('POST', '/api/admin/mail-settings/clear', undefined, ADMIN)).status).toBe(200);
        expect(await w.world.appSettings.findOne({ _id: 'mail_templates' })).toEqual(templatesDoc);
        const current = await (await w.call('GET', '/api/admin/mail-templates/current', undefined, ADMIN)).json();
        expect(current.data.templates.find((t) => t.type === 'email_verify' && t.language === 'en')).toMatchObject({
            edited: true, subject: 'Kept subject',
        });
    } finally {
        w.stop();
    }
});

// --------------------------------------------------------- MAIL-TEST / gates

test('MAIL-TEST availability follows the first-level effective config (real isMailConfigured)', async () => {
    const hybrid = {
        attempts: [],
        isMailConfigured: (appSettings) => mailerModule.isMailConfigured(appSettings),
        async sendTestMail(to, lng, options) {
            hybrid.attempts.push({ to, lng, options });
        },
    };
    const w = await startWorld({ mailer: hybrid });
    try {
        let res = await w.call('POST', '/api/admin/mail/test', { address: 'chief@example.com' }, ADMIN);
        expect(res.status).toBe(503);
        expect(hybrid.attempts).toHaveLength(0);

        setMasterKey();
        expect((await w.call('POST', '/api/admin/mail-settings/save', {
            ...SETTINGS_BODY, password: 'pass',
        }, ADMIN)).status).toBe(200);
        res = await w.call('POST', '/api/admin/mail/test', { address: 'chief@example.com' }, ADMIN);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: { sent: true } });
        expect(hybrid.attempts).toHaveLength(1);
        expect(hybrid.attempts[0].options.templates).toBe(w.world.appSettings);

        setMasterKey();
        res = await w.call('POST', '/api/admin/mail/test', { address: 'chief@example.com' }, ADMIN);
        expect(res.status).toBe(503);
        expect(hybrid.attempts).toHaveLength(1);
    } finally {
        w.stop();
    }
});

test('mail-settings endpoints are not gate-exempt: a gated admin gets 403 GATE_REQUIRED', async () => {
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
        mailer: stubMailer(),
    }));
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    try {
        const checks = [
            ['GET', '/api/admin/mail-settings/current', undefined],
            ['POST', '/api/admin/mail-settings/save', SETTINGS_BODY],
            ['POST', '/api/admin/mail-settings/clear', undefined],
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
        const ok = await fetch(`${base}/api/admin/mail-settings/current`, {
            headers: { 'x-gate-ok': '1' },
        });
        expect(ok.status).toBe(200);
    } finally {
        server.close();
    }
});
