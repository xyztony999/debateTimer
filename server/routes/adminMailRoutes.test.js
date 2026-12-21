import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import express from 'express';
import { ObjectId } from 'mongodb';
import { createAdminRouter } from './admin.js';
import { createFakeCollection } from '../test/fakeCollection.js';
import { createMailTestRateLimiter } from '../lib/rateLimits.js';
import { defaultTemplate, renderMailMessage, invalidateTemplateCache } from '../lib/mailTemplates.js';
import { maskEmail } from '../lib/resetTokens.js';
import { invalidateMailSettingsCache } from '../lib/mailSettings.js';
import { TOTP_KEY_ENV } from '../lib/totpCrypto.js';

// The four P-06 admin endpoints (R24): MAIL-TPL-CURRENT / SAVE / RESET and
// the MAIL-TEST send. Real router on a real ephemeral server, fake collections,
// x-test-* headers standing in for real auth, and a mailer stub that records
// test-send attempts instead of touching SMTP. Every 400 path must leave the
// store and the audit log untouched (B2); every success path invalidates the
// renderer's cache (B6).

const LINK = 'https://debatetimer.tonyxyz.com/reset-password?token='.concat('a'.repeat(64));
const SAVE_BODY = {
    type: 'password_reset',
    language: 'en',
    subject: '  Custom reset subject  ',
    html: '<script>alert(1)</script><p>Custom intro</p><a href="{{link}}">Open</a>',
};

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

let savedEnv;
const ENV_KEYS = [
    'MAIL_TEST_RATE_WINDOW_MS', 'MAIL_TEST_RATE_MAX',
    'SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'PUBLIC_ORIGIN', TOTP_KEY_ENV,
];
const SMTP_ENV_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'PUBLIC_ORIGIN', TOTP_KEY_ENV];

beforeAll(() => {
    savedEnv = {};
    for (const key of ENV_KEYS) {
        savedEnv[key] = process.env[key];
        delete process.env[key];
    }
});

beforeEach(() => {
    // Every test starts with no SMTP environment and no mail-settings cache.
    for (const key of SMTP_ENV_KEYS) {
        delete process.env[key];
    }
    invalidateMailSettingsCache();
});

afterAll(() => {
    invalidateMailSettingsCache();
    for (const key of ENV_KEYS) {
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
        failNext: null,
        isMailConfigured: async () => mailer.configured,
        isMailReady: async () => false,
        async sendTestMail(to, lng) {
            if (mailer.failNext) {
                const error = new Error(`550 5.1.1 <${to}>: Recipient address rejected`);
                error.code = 'EENVELOPE';
                error.command = 'RCPT TO';
                error.responseCode = 550;
                throw error;
            }
            mailer.attempts.push({ to, lng });
        },
    };
    return mailer;
}

async function startWorld({ mailer = stubMailer(), auditLogs = null, mailTestMax = null } = {}) {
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
        mailTestLimiter: mailTestMax ? createMailTestRateLimiter({ MAIL_TEST_RATE_MAX: String(mailTestMax) }) : undefined,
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

const ADMIN = {};

// ------------------------------------------------------------------ guards

test('all seven endpoints sit behind requireAuth + requireAdmin', async () => {
    const w = await startWorld();
    try {
        const checks = [
            ['GET', '/api/admin/mail-templates/current', undefined],
            ['POST', '/api/admin/mail-templates/save', SAVE_BODY],
            ['POST', '/api/admin/mail-templates/reset', { type: 'password_reset', language: 'en' }],
            ['POST', '/api/admin/mail/test', { address: 'chief@example.com' }],
            ['GET', '/api/admin/mail-settings/current', undefined],
            ['POST', '/api/admin/mail-settings/save', SETTINGS_BODY],
            ['POST', '/api/admin/mail-settings/clear', undefined],
        ];
        for (const [method, path, body] of checks) {
            const anon = await w.call(method, path, body, { 'x-test-anon': '1' });
            expect(anon.status).toBe(401);
            const user = await w.call(method, path, body, { 'x-test-role': 'user' });
            expect(user.status).toBe(403);
            const gated = await w.call(method, path, body);
            expect(gated.status).not.toBe(401);
            expect(gated.status).not.toBe(403);
        }
    } finally {
        w.stop();
    }
});

// ------------------------------------------------------- MAIL-TPL-CURRENT

test('CURRENT returns the six fixed keys with defaults, null meta and the mail status object', async () => {
    const w = await startWorld({ mailer: stubMailer({ configured: false }) });
    try {
        const res = await w.call('GET', '/api/admin/mail-templates/current', undefined, ADMIN);
        expect(res.status).toBe(200);
        const { data } = await res.json();
        expect(data.mail).toEqual({
            configured: false, source: 'env', userVisible: false, missing: ['host', 'from', 'link_base'],
        });
        expect(data).not.toHaveProperty('mailReady');
        expect(data.templates).toHaveLength(6);
        expect(data.templates.map((t) => `${t.type}:${t.language}`)).toEqual([
            'password_reset:zh-Hans', 'password_reset:en', 'password_reset:fr-CA',
            'email_verify:zh-Hans', 'email_verify:en', 'email_verify:fr-CA',
        ]);
        for (const entry of data.templates) {
            const def = defaultTemplate(entry.type, entry.language);
            expect(entry.edited).toBe(false);
            expect(entry.subject).toBe(def.subject);
            expect(entry.html).toBe(def.html);
            expect(entry.defaultSubject).toBe(def.subject);
            expect(entry.defaultHtml).toBe(def.html);
            expect(entry.updatedAt).toBeNull();
            expect(entry.updatedBy).toBeNull();
        }
    } finally {
        w.stop();
    }
});

test('CURRENT reports stored copies as edited with their metadata', async () => {
    invalidateTemplateCache();
    const w = await startWorld();
    try {
        await w.world.appSettings.insertOne({
            _id: 'mail_templates',
            updatedAt: 1766131300000,
            templates: {
                'email_verify:fr-CA': {
                    subject: 'Subjecte personnalisée',
                    html: '<p>Texto</p><a href="{{link}}">x</a>',
                    updatedAt: 1766131200000,
                    updatedBy: 'chief',
                },
            },
        });
        const { data } = await (await w.call('GET', '/api/admin/mail-templates/current', undefined, ADMIN)).json();
        const edited = data.templates.find((t) => t.type === 'email_verify' && t.language === 'fr-CA');
        expect(edited.edited).toBe(true);
        expect(edited.subject).toBe('Subjecte personnalisée');
        expect(edited.updatedAt).toBe(1766131200000);
        expect(edited.updatedBy).toBe('chief');
        expect(edited.defaultSubject).toBe(defaultTemplate('email_verify', 'fr-CA').subject);
        // Untouched keys stay default.
        expect(data.templates.find((t) => t.type === 'email_verify' && t.language === 'en').edited).toBe(false);
    } finally {
        w.stop();
    }
});

// ---------------------------------------------------------- MAIL-TPL-SAVE

test('SAVE sanitises, stores, invalidates the cache, and audits lengths only', async () => {
    invalidateTemplateCache();
    const w = await startWorld();
    try {
        const res = await w.call('POST', '/api/admin/mail-templates/save', SAVE_BODY, ADMIN);
        expect(res.status).toBe(200);
        const { data } = await res.json();
        expect(data).toMatchObject({
            type: 'password_reset', language: 'en', edited: true,
            subject: 'Custom reset subject', updatedBy: 'chief',
        });
        expect(data.updatedAt).toEqual(expect.any(Number));
        // Stored content is the sanitised result: script gone, link kept.
        expect(data.html).not.toContain('<script');
        expect(data.html).toContain('{{link}}');

        const doc = await w.world.appSettings.findOne({ _id: 'mail_templates' });
        const stored = doc.templates['password_reset:en'];
        expect(stored.subject).toBe('Custom reset subject');
        expect(stored.html).toBe(data.html);
        expect(doc.updatedAt).toBe(data.updatedAt);

        // The next render reads the new value (B6 — cache invalidated by SAVE).
        const rendered = await renderMailMessage('password_reset', 'en', LINK, w.world.appSettings);
        expect(rendered.subject).toBe('Custom reset subject');
        expect(rendered.text).toBe(`Custom intro\n\n${LINK}`);

        const [event] = await w.trail();
        expect(event.type).toBe('mail_template_updated');
        expect(event.result).toBe('success');
        expect(event.detail).toEqual({
            type: 'password_reset',
            language: 'en',
            subjectLength: 'Custom reset subject'.length,
            bodyLength: data.html.length,
        });
        // The content itself never enters the audit log (DA-12).
        const trailText = JSON.stringify(await w.trail());
        expect(trailText).not.toContain('Custom intro');
        expect(trailText).not.toContain('Custom reset subject');
        expect(trailText).not.toContain(LINK);
    } finally {
        w.stop();
    }
});

test('SAVE rejects every out-of-shape input with 400 and writes neither store nor audit (B2)', async () => {
    const w = await startWorld();
    try {
        const bad = [
            [{ ...SAVE_BODY, type: 'newsletter' }, 400, 'Unknown mail template'],
            [{ ...SAVE_BODY, language: 'de' }, 400, 'Unknown mail template'],
            [{ ...SAVE_BODY, subject: '' }, 400, 'Invalid template subject'],
            [{ ...SAVE_BODY, subject: 'x'.repeat(201) }, 400, 'Invalid template subject'],
            [{ ...SAVE_BODY, subject: undefined }, 400, 'Invalid template subject'],
            [{ ...SAVE_BODY, html: '' }, 400, 'Invalid template body'],
            [{ ...SAVE_BODY, html: `<p>${'x'.repeat(70000)}</p><a href="{{link}}">l</a>` }, 400, 'Invalid template body'],
            [{ ...SAVE_BODY, html: '<p>no placeholder</p>' }, 400, 'Template must contain the {{link}} placeholder'],
            [{ ...SAVE_BODY, html: '<script>const x = "{{link}}"</script><p>gone</p>' }, 400, 'Invalid template body'],
        ];
        for (const [body, status, message] of bad) {
            const res = await w.call('POST', '/api/admin/mail-templates/save', body, ADMIN);
            expect(res.status).toBe(status);
            expect(await res.json()).toEqual({ success: false, message }); // no `code` field (DA-9)
        }
        expect(await w.world.appSettings.countDocuments({})).toBe(0);
        expect(await w.trail()).toHaveLength(0);
    } finally {
        w.stop();
    }
});

test('SAVE works while the mail channel is off (edit first, enable later)', async () => {
    invalidateTemplateCache();
    const w = await startWorld({ mailer: stubMailer({ configured: false }) });
    try {
        const res = await w.call('POST', '/api/admin/mail-templates/save', SAVE_BODY, ADMIN);
        expect(res.status).toBe(200);
        expect((await res.json()).data.edited).toBe(true);
    } finally {
        w.stop();
    }
});

// --------------------------------------------------------- MAIL-TPL-RESET

test('RESET deletes a stored copy, audits it, and answers with the default text', async () => {
    invalidateTemplateCache();
    const w = await startWorld();
    try {
        await w.call('POST', '/api/admin/mail-templates/save', SAVE_BODY, ADMIN);
        expect(await w.trail()).toHaveLength(1);

        const res = await w.call('POST', '/api/admin/mail-templates/reset', { type: 'password_reset', language: 'en' }, ADMIN);
        expect(res.status).toBe(200);
        const { data } = await res.json();
        expect(data.edited).toBe(false);
        expect(data.subject).toBe(defaultTemplate('password_reset', 'en').subject);
        expect(data.html).toBe(defaultTemplate('password_reset', 'en').html);

        const doc = await w.world.appSettings.findOne({ _id: 'mail_templates' });
        expect(doc.templates?.['password_reset:en']).toBeUndefined();

        const events = await w.trail();
        expect(events).toHaveLength(2);
        expect(events[1].type).toBe('mail_template_reset');
        expect(events[1].detail).toEqual({ type: 'password_reset', language: 'en' });

        // And the next render uses the default again (cache invalidated).
        const rendered = await renderMailMessage('password_reset', 'en', LINK, w.world.appSettings);
        expect(rendered.subject).toBe(defaultTemplate('password_reset', 'en').subject);
    } finally {
        w.stop();
    }
});

test('RESET of an untouched key is an idempotent replay: default text, no audit event (DA-11)', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('POST', '/api/admin/mail-templates/reset', { type: 'email_verify', language: 'zh-Hans' }, ADMIN);
        expect(res.status).toBe(200);
        const { data } = await res.json();
        expect(data.edited).toBe(false);
        expect(data.subject).toBe(defaultTemplate('email_verify', 'zh-Hans').subject);
        expect(await w.trail()).toHaveLength(0);
    } finally {
        w.stop();
    }
});

test('RESET with an unknown key answers 400', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('POST', '/api/admin/mail-templates/reset', { type: 'newsletter', language: 'en' }, ADMIN);
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ success: false, message: 'Unknown mail template' });
        expect(await w.trail()).toHaveLength(0);
    } finally {
        w.stop();
    }
});

test('RESET with a known type but a language outside the set answers 400 and writes nothing', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('POST', '/api/admin/mail-templates/reset', { type: 'password_reset', language: 'fr' }, ADMIN);
        expect(res.status).toBe(400);
        expect(await res.json()).toEqual({ success: false, message: 'Unknown mail template' });
        // No storage side effect: the singleton document is never created.
        expect(await w.world.appSettings.findOne({ _id: 'mail_templates' })).toBeNull();
        // And no audit event either (DA-3).
        expect(await w.trail()).toHaveLength(0);
    } finally {
        w.stop();
    }
});

// -------------------------------------------------------------- MAIL-TEST

test('MAIL-TEST sends synchronously, answers sent:true, and audits the masked address', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('POST', '/api/admin/mail/test', { address: '  Chief@Example.com ' }, ADMIN);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: { sent: true } });
        expect(w.world.mailer.attempts).toEqual([{ to: 'chief@example.com', lng: undefined }]);

        const [event] = await w.trail();
        expect(event.type).toBe('mail_test_sent');
        expect(event.result).toBe('success');
        expect(event.detail).toEqual({ maskedAddress: maskEmail('chief@example.com') });
        expect(JSON.stringify(await w.trail())).not.toContain('chief@example.com');
    } finally {
        w.stop();
    }
});

test('MAIL-TEST passes the caller language through to the test mail (W-8)', async () => {
    const w = await startWorld();
    try {
        const res = await w.call('POST', '/api/admin/mail/test', { address: 'chief@example.com', lng: 'fr-CA' }, ADMIN);
        expect(res.status).toBe(200);
        expect(await res.json()).toEqual({ success: true, data: { sent: true } });
        expect(w.world.mailer.attempts).toEqual([{ to: 'chief@example.com', lng: 'fr-CA' }]);
    } finally {
        w.stop();
    }
});

test('a failed delivery is an expected outcome: 200 sent:false with a redacted reason, and a failure audit row', async () => {
    const w = await startWorld();
    try {
        w.world.mailer.failNext = true;
        const res = await w.call('POST', '/api/admin/mail/test', { address: 'chief@example.com' }, ADMIN);
        expect(res.status).toBe(200);
        const body = await res.json();
        expect(body.success).toBe(true);
        expect(body.data.sent).toBe(false);
        // The bounce text echoed the recipient; the summary must not.
        expect(body.data.reason).toContain('[address]');
        expect(body.data.reason).toContain('EENVELOPE');
        expect(body.data.reason).not.toContain('chief@example.com');

        const [event] = await w.trail();
        expect(event.type).toBe('mail_test_sent');
        expect(event.result).toBe('failure');
        expect(event.detail).toEqual({ maskedAddress: maskEmail('chief@example.com') });
        // No reason, no body in the audit detail.
        expect(JSON.stringify(event)).not.toContain('EENVELOPE');
    } finally {
        w.stop();
    }
});

test('MAIL-TEST answers 503 with the channel off — no SMTP touch, no audit row', async () => {
    const w = await startWorld({ mailer: stubMailer({ configured: false }) });
    try {
        const res = await w.call('POST', '/api/admin/mail/test', { address: 'chief@example.com' }, ADMIN);
        expect(res.status).toBe(503);
        expect(await res.json()).toEqual({
            success: false, message: 'Email features are not available on this server',
        });
        expect(w.world.mailer.attempts).toHaveLength(0);
        expect(await w.trail()).toHaveLength(0);
    } finally {
        w.stop();
    }
});

test('a missing, malformed or oversized address answers 400 and never reaches SMTP', async () => {
    const w = await startWorld();
    try {
        for (const address of [undefined, '', 'no-at-sign', 'two@@at@example.com', `${'a'.repeat(250)}@example.com`]) {
            const res = await w.call('POST', '/api/admin/mail/test', { address }, ADMIN);
            expect(res.status).toBe(400);
            expect(await res.json()).toEqual({ success: false, message: 'Invalid test recipient address' });
        }
        expect(w.world.mailer.attempts).toHaveLength(0);
        expect(await w.trail()).toHaveLength(0);
    } finally {
        w.stop();
    }
});

test('the per-account limit answers 429 from the 6th send on; another account keeps its own bucket', async () => {
    const w = await startWorld({ mailTestMax: 5 });
    try {
        for (let index = 0; index < 5; index += 1) {
            const res = await w.call('POST', '/api/admin/mail/test', { address: `run${index}@example.com` }, ADMIN);
            expect(res.status).toBe(200);
        }
        const sixth = await w.call('POST', '/api/admin/mail/test', { address: 'run5@example.com' }, ADMIN);
        expect(sixth.status).toBe(429);
        expect(sixth.headers.get('retry-after')).toEqual(expect.any(String));
        expect((await sixth.json()).message).toBe('Too many requests, please retry later');
        // Only the five delivered sends were audited — the 429 never reached SMTP.
        expect(await w.world.auditLogs.countDocuments({ type: 'mail_test_sent' })).toBe(5);

        // A different administrator has a separate bucket.
        const other = await w.call('POST', '/api/admin/mail/test', { address: 'other@example.com' }, {
            'x-test-user': '660f00000000000000000002',
            'x-test-username': 'deputy',
        });
        expect(other.status).toBe(200);
        expect(await other.json()).toEqual({ success: true, data: { sent: true } });
    } finally {
        w.stop();
    }
});

test('the 429 lands after the 503/400 checks: an unavailable channel or bad address never burns quota', async () => {
    const w = await startWorld({ mailer: stubMailer({ configured: false }), mailTestMax: 1 });
    try {
        // Two 503s — neither consumed the single-slot bucket…
        for (let index = 0; index < 2; index += 1) {
            const res = await w.call('POST', '/api/admin/mail/test', { address: 'chief@example.com' }, ADMIN);
            expect(res.status).toBe(503);
        }
    } finally {
        w.stop();
    }

    const w2 = await startWorld({ mailTestMax: 1 });
    try {
        const bad = await w2.call('POST', '/api/admin/mail/test', { address: 'bad' }, ADMIN);
        expect(bad.status).toBe(400);
        const good = await w2.call('POST', '/api/admin/mail/test', { address: 'chief@example.com' }, ADMIN);
        expect(good.status).toBe(200);
        const next = await w2.call('POST', '/api/admin/mail/test', { address: 'chief@example.com' }, ADMIN);
        expect(next.status).toBe(429);
    } finally {
        w2.stop();
    }
});

test('an audit-write failure answers 500 even though the SMTP result is known (PA-6)', async () => {
    const brokenAudit = createFakeCollection();
    brokenAudit.insertOne = async () => {
        throw new Error('audit write failed');
    };
    const w = await startWorld({ auditLogs: brokenAudit });
    try {
        const res = await w.call('POST', '/api/admin/mail/test', { address: 'chief@example.com' }, ADMIN);
        expect(res.status).toBe(500);
        // The mail went out; the response still refuses to pass unrecorded.
        expect(w.world.mailer.attempts).toHaveLength(1);
    } finally {
        w.stop();
    }
});
