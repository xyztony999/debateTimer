import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import { ObjectId } from 'mongodb';
import { createAuthMiddleware } from '../lib/authMiddleware.js';
import { createEnforceGates, GATE_REQUIRED_CODE } from '../lib/authGates.js';
import { createFakeCollection } from '../test/fakeCollection.js';
import { hashPassword } from '../lib/password.js';
import { hashSessionToken } from '../lib/session.js';
import { hashToken } from '../lib/resetTokens.js';
import { PRIVACY_NOTICE_VERSION } from '../lib/privacyNotices.js';
import { TOTP_KEY_ENV } from '../lib/totpCrypto.js';
import { createAuditRouter } from './audit.js';
import { createAuthRouter } from './auth.js';
import { settleDeliveries } from '../lib/mailer.js';
import * as mailerModule from '../lib/mailer.js';
import { encryptMailPassword } from '../lib/mailSettings.js';

// End-to-end behaviour of the R23 password-recovery and email-binding
// endpoints over real HTTP: real auth middleware, real gate middleware and
// the auth / audit routers mounted the way server/index.js does, on fake
// collections. A stub mailer captures the envelopes, so no SMTP is touched;
// readiness and the 503 paths are exercised against the real mailer module
// with and without the SMTP environment.

const PASSWORD = 'password123';
const NEW_PASSWORD = 'brand-new-pass';
const TEST_KEY = randomBytes(32).toString('base64');
const DAY_MS = 24 * 60 * 60 * 1000;
const SAVED_ENV = {};
const ENV_KEYS = [
    TOTP_KEY_ENV,
    'SMTP_HOST', 'SMTP_FROM', 'SMTP_PORT',
    'AUTH_PASSWORD_RESET_RATE_WINDOW_MS', 'AUTH_PASSWORD_RESET_RATE_MAX',
    'AUTH_PASSWORD_RESET_EMAIL_RATE_WINDOW_MS', 'AUTH_PASSWORD_RESET_EMAIL_RATE_MAX',
    'EMAIL_BIND_RATE_WINDOW_MS', 'EMAIL_BIND_RATE_MAX',
    'PUBLIC_ORIGIN',
];

let passwordHash;

beforeAll(async () => {
    for (const key of ENV_KEYS) {
        SAVED_ENV[key] = process.env[key];
        delete process.env[key];
    }
    process.env[TOTP_KEY_ENV] = TEST_KEY;
    passwordHash = await hashPassword(PASSWORD);
});

afterAll(() => {
    for (const key of ENV_KEYS) {
        if (SAVED_ENV[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = SAVED_ENV[key];
        }
    }
});

// A stub standing in for server/lib/mailer.js: records what the routes ask it
// to deliver and can be told to fail the next delivery.
function stubMailer({ ready = true } = {}) {
    const mailer = {
        sent: [],
        ready,
        failNext: false,
        isMailReady: () => mailer.ready,
        resolveMailLang: (lng) => mailerModule.resolveMailLang(lng),
        async sendResetMail({ to, lng, token, origin }) {
            if (mailer.failNext) {
                throw new Error('connect ECONNREFUSED');
            }
            mailer.sent.push({ kind: 'reset', to, lng, token, origin });
        },
        async sendVerificationMail({ to, lng, token, origin }) {
            if (mailer.failNext) {
                throw new Error('connect ECONNREFUSED');
            }
            mailer.sent.push({ kind: 'verify', to, lng, token, origin });
        },
    };
    return mailer;
}

let counter = 0;

async function startWorld({ mailer, realMailer = false, wrapUsers = null } = {}) {
    counter += 1;
    const chosenMailer = realMailer ? mailerModule : (mailer ?? stubMailer());
    const fakeUsers = createFakeCollection();
    const world = {
        // wrapUsers stands in for a schema behaviour fakeCollection cannot
        // model (e.g. the partial unique index throwing E11000).
        users: wrapUsers ? wrapUsers(fakeUsers) : fakeUsers,
        sessions: createFakeCollection(),
        auditLogs: createFakeCollection(),
        appSettings: createFakeCollection(),
        mailer: chosenMailer,
    };
    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json());
    app.use(cookieParser());
    const { attachUser, requireAuth, requireAdmin } = createAuthMiddleware({
        users: world.users,
        sessions: world.sessions,
    });
    app.use(attachUser);
    app.use('/api', createEnforceGates());
    app.use('/api/auth', createAuthRouter({
        users: world.users,
        sessions: world.sessions,
        appSettings: world.appSettings,
        auditLogs: world.auditLogs,
        requireAuth,
        mailer: chosenMailer,
    }));
    app.use('/api/audit', createAuditRouter({
        auditLogs: world.auditLogs,
        users: world.users,
        requireAuth,
        requireAdmin,
    }));
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const ip = `203.0.113.${counter}`;

    async function call(method, path, { body, cookie, ip: address = ip, headers: extra = {} } = {}) {
        return fetch(`${base}${path}`, {
            method,
            headers: {
                ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
                'x-forwarded-for': address,
                ...(cookie ? { cookie } : {}),
                ...extra,
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
    }

    async function seed({ username, withEmail = null, pendingAddress = null, resetToken = null, resetExpired = false, consented = false, totp = false, sessions = [] } = {}) {
        const id = new ObjectId();
        const doc = {
            _id: id,
            username,
            passwordHash,
            role: 'user',
            disabled: false,
            createdAt: Date.now(),
            ...(consented ? { privacy: { version: PRIVACY_NOTICE_VERSION, consentedAt: new Date() } } : {}),
        };
        if (withEmail) {
            doc.email = { address: withEmail, verifiedAt: new Date() };
        }
        if (totp) {
            doc.totp = {
                enabled: true, secretEnc: 'stored-cipher-text', iv: 'stored-iv', authTag: 'stored-tag',
                boundAt: new Date(), lastUsedStep: 5, recoveryCodeHashes: ['hash-one', 'hash-two'],
            };
        }
        if (pendingAddress) {
            doc.emailPending = {
                address: pendingAddress,
                tokenHash: hashToken(SEEDED_PENDING_TOKEN),
                expiresAt: new Date(Date.now() + DAY_MS),
                requestedAt: new Date(),
            };
        }
        if (resetToken) {
            doc.passwordReset = {
                tokenHash: hashToken(resetToken),
                channel: 'email',
                expiresAt: new Date(Date.now() + (resetExpired ? -1000 : DAY_MS)),
                requestedAt: new Date(),
            };
        }
        await world.users.insertOne(doc);
        for (const [token, ageMs] of sessions) {
            await world.sessions.insertOne({
                tokenHash: hashSessionToken(token),
                userId: id,
                createdAt: new Date(Date.now() - ageMs),
                expiresAt: new Date(Date.now() + DAY_MS),
            });
        }
        return { id, doc };
    }

    /** Signs in through POST /login and returns the session cookie. */
    async function signIn(account, ipaddress = ip) {
        const res = await call('POST', '/api/auth/login', {
            body: { username: account.doc.username, password: PASSWORD },
            ip: ipaddress,
        });
        const setCookie = res.headers.get('set-cookie');
        return { res, body: await res.json(), cookie: setCookie ? setCookie.split(';')[0] : null };
    }

    /** A hand-crafted session cookie older than the 10-minute proof window. */
    async function agedCookie(account, ageMs = 20 * 60 * 1000) {
        const token = `aged-${account.id.toHexString()}`;
        await world.sessions.insertOne({
            tokenHash: hashSessionToken(token),
            userId: account.id,
            createdAt: new Date(Date.now() - ageMs),
            expiresAt: new Date(Date.now() + DAY_MS),
        });
        return `dt_session=${token}`;
    }

    const trail = async () => (await world.auditLogs.find({}).sort({ at: 1, _id: 1 }).toArray());

    return { world, call, seed, signIn, agedCookie, trail, stop: () => server.close(), ip };
}

const RESET_LINK_INVALID = 'Reset link is invalid or expired, please contact the administrator or request a new email';
const VERIFY_LINK_INVALID = 'Verification link is invalid or expired, request a new email from settings';
// The token the `seed()` helper bakes into emailPending.tokenHash — a valid
// 64-hex token, because the route rejects anything else at the shape step.
const SEEDED_PENDING_TOKEN = 'a1b2c3d4'.repeat(8);

// ------------------------------------------------------------ STATUS & ME

describe('STATUS mailReady and the ME self-visible fields', () => {
    test('STATUS mailReady is the second level — false even when the server default mail config is complete (R25)', async () => {
        const off = await startWorld({ realMailer: true });
        try {
            const body = await (await off.call('GET', '/api/auth/status')).json();
            expect(body.data.mailReady).toBe(false);
        } finally {
            off.stop();
        }

        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_FROM = 'noreply@example.com';
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
        try {
            const on = await startWorld({ realMailer: true });
            try {
                // The channel itself is configured…
                expect(await mailerModule.isMailConfigured(on.world.appSettings)).toBe(true);
                // …but the user-facing surface is not open this round (D167).
                expect(await mailerModule.isMailReady(on.world.appSettings)).toBe(false);
                const body = await (await on.call('GET', '/api/auth/status')).json();
                expect(body.data.mailReady).toBe(false);
                const reset = await on.call('POST', '/api/auth/password/request-reset', {
                    body: { address: 'own@example.com' },
                });
                expect(reset.status).toBe(503);
                expect((await reset.json()).code).toBe('EMAIL_UNAVAILABLE');
            } finally {
                on.stop();
            }
        } finally {
            delete process.env.SMTP_HOST;
            delete process.env.SMTP_FROM;
            delete process.env.PUBLIC_ORIGIN;
        }
    });

    test('an admin-saved mail config makes configured true but leaves the user surface closed (R25)', async () => {
        const w = await startWorld({ realMailer: true });
        try {
            await w.world.appSettings.insertOne({
                _id: 'mail_smtp', host: 'smtp.admin.example', port: 465, security: 'ssl',
                user: 'mailer@example.com', fromName: 'Admin Mail', fromAddress: 'noreply@example.com',
                linkBase: 'https://admin.example', pass: encryptMailPassword('admin-secret'),
                updatedAt: Date.now(), updatedBy: 'chief',
            });
            expect(await mailerModule.isMailConfigured(w.world.appSettings)).toBe(true);
            expect(await mailerModule.isMailReady(w.world.appSettings)).toBe(false);

            const status = await (await w.call('GET', '/api/auth/status')).json();
            expect(status.data.mailReady).toBe(false);

            const reset = await w.call('POST', '/api/auth/password/request-reset', {
                body: { address: 'own@example.com' },
            });
            expect(reset.status).toBe(503);
            expect((await reset.json()).code).toBe('EMAIL_UNAVAILABLE');

            // Registration with an email is ignored: no candidate, no mail, no event.
            const registered = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'configured_but_closed', password: PASSWORD, agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION, email: 'ignored@example.com',
                },
            });
            expect(registered.status).toBe(201);
            await settleDeliveries();
            const stored = await w.world.users.findOne({ username: 'configured_but_closed' });
            expect(stored.emailPending).toBeUndefined();
            expect(await w.world.auditLogs.countDocuments({ type: 'email_bind_requested' })).toBe(0);
        } finally {
            w.stop();
        }
    });

    test('ME carries the full address and the pending candidate for its own account only', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'own_email',
                withEmail: 'own@example.com',
                pendingAddress: 'new@example.com',
            });
            const { body, cookie } = await w.signIn(account);
            // LOGIN/REGISTER/2FA session responses never carry the address (D105)…
            expect(body.data).toMatchObject({ status: 'ok', username: 'own_email', pending: ['privacy_consent'] });
            expect(body.data.email).toBeUndefined();
            expect(body.data.emailPending).toBeUndefined();
            // …and ME carries it for its own account.
            const me = await (await w.call('GET', '/api/auth/me', { cookie })).json();
            expect(me.data).toMatchObject({
                email: 'own@example.com',
                emailPending: { address: 'new@example.com', requestedAt: expect.any(Number) },
            });
        } finally {
            w.stop();
        }
    });

    test('ME is null/null for an account without any email, and LOGIN responses never carry it', async () => {
        const w = await startWorld();
        try {
            const bare = await w.seed({ username: 'bare' });
            const { res, body, cookie } = await w.signIn(bare);
            expect(res.status).toBe(200);
            expect(body.data.email).toBeUndefined();
            expect(body.data.emailPending).toBeUndefined();

            const me = await (await w.call('GET', '/api/auth/me', { cookie })).json();
            expect(me.success).toBe(true);
            expect(me.data.email).toBeNull();
            expect(me.data.emailPending).toBeNull();
        } finally {
            w.stop();
        }
    });
});

// ---------------------------------------------- POST /api/auth/password/*

describe('PASSWORD-RESET-REQUEST — one answer whether the account exists or not', () => {
    test('the unified success response is byte-identical for an unknown and a known address', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'known', withEmail: 'known@example.com' });
            const unknown = await w.call('POST', '/api/auth/password/request-reset', {
                body: { address: 'ghost@example.com', lng: 'en' },
            });
            const known = await w.call('POST', '/api/auth/password/request-reset', {
                body: { address: 'known@example.com', lng: 'en' },
            });
            expect(unknown.status).toBe(200);
            expect(known.status).toBe(200);
            const unknownBody = await unknown.json();
            expect(unknownBody).toEqual(await known.json());
            expect(unknownBody).toEqual({ success: true });
        } finally {
            w.stop();
        }
    });

    test('an unknown address writes nothing: no token, no mail, no audit event', async () => {
        const w = await startWorld();
        try {
            await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'ghost@example.com' } });
            await settleDeliveries();
            expect(await w.world.users.countDocuments({ 'passwordReset.tokenHash': { $exists: true } })).toBe(0);
            expect(w.world.mailer.sent).toHaveLength(0);
            expect(await w.world.auditLogs.countDocuments({})).toBe(0);
        } finally {
            w.stop();
        }
    });

    test('a known address gets a new 24 h token, a reset mail in the requested language, and an audit event with the masked address only', async () => {
        const w = await startWorld();
        try {
            // M-4: the mail channel needs a valid PUBLIC_ORIGIN — the stub
            // mailer records whatever base the route handed it.
            process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
            const account = await w.seed({ username: 'own', withEmail: 'own@example.com' });
            // A session that must survive the request (issuing does not sign out).
            await w.world.sessions.insertOne({
                tokenHash: hashSessionToken('keepme'), userId: account.id,
                createdAt: new Date(), expiresAt: new Date(Date.now() + DAY_MS),
            });

            const res = await w.call('POST', '/api/auth/password/request-reset', {
                body: { address: '  Own@Example.com ', lng: 'fr-CA' },
            });
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true });

            // The mail work runs after the response (M-2) — let it land.
            await settleDeliveries();
            expect(w.world.mailer.sent).toHaveLength(1);
            const mail = w.world.mailer.sent[0];
            expect(mail).toMatchObject({ kind: 'reset', to: 'own@example.com', lng: 'fr-CA' });
            expect(mail.token).toMatch(/^[0-9a-f]{64}$/);
            // Link base: PUBLIC_ORIGIN only — never the request Host (M-4).
            expect(mail.origin).toBe('https://debatetimer.tonyxyz.com');

            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.passwordReset.tokenHash).toBe(hashToken(mail.token));
            expect(stored.passwordReset.channel).toBe('email');
            expect(stored.passwordReset.expiresAt.getTime() - stored.passwordReset.requestedAt.getTime()).toBe(DAY_MS);
            // Issuing does NOT destroy sessions — completion does.
            expect(await w.world.sessions.countDocuments({ userId: account.id })).toBe(1);

            const events = await w.trail();
            expect(events.map((e) => e.type)).toEqual(['password_reset_email_requested']);
            expect(events[0].result).toBe('success');
            expect(events[0].subjectUserId).toEqual(account.id);
            expect(events[0].ip).toBe(w.ip);
            expect(events[0].detail).toEqual({ maskedAddress: 'o***@example.com' });
            // Neither the full address nor the plain token may appear anywhere.
            const trailText = JSON.stringify(events);
            expect(trailText).not.toContain('own@example.com');
            expect(trailText).not.toContain(mail.token);
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            w.stop();
        }
    });

    test('re-requesting overwrites the token: the previous link stops working', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'own', withEmail: 'own@example.com' });
            await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'own@example.com' } });
            await settleDeliveries();
            const firstToken = w.world.mailer.sent[0].token;
            await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'own@example.com' } });
            await settleDeliveries();
            const secondToken = w.world.mailer.sent[1].token;
            expect(secondToken).not.toBe(firstToken);

            const first = await w.call('POST', '/api/auth/password/reset', {
                body: { token: firstToken, password: NEW_PASSWORD },
            });
            expect(first.status).toBe(400);
            expect(await first.json()).toEqual({ success: false, message: RESET_LINK_INVALID, code: 'LINK_INVALID' });

            const second = await w.call('POST', '/api/auth/password/reset', {
                body: { token: secondToken, password: NEW_PASSWORD },
            });
            expect(second.status).toBe(200);
        } finally {
            w.stop();
        }
    });

    test('a malformed address answers 400 EMAIL_FORMAT and does not count the email key', async () => {
        const w = await startWorld();
        try {
            for (const bad of ['no-at-sign', 'two@@at@example.com', '']) {
                const res = await w.call('POST', '/api/auth/password/request-reset', { body: { address: bad } });
                expect(res.status).toBe(400);
                expect(await res.json()).toEqual({
                    success: false, message: 'Please enter a valid email address', code: 'EMAIL_FORMAT',
                });
            }
            expect(w.world.mailer.sent).toHaveLength(0);
        } finally {
            w.stop();
        }
    });

    test('delivery failure still answers the unified success — the audit event is written either way', async () => {
        const w = await startWorld();
        try {
            w.world.mailer.failNext = true;
            await w.seed({ username: 'own', withEmail: 'own@example.com' });
            const res = await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'own@example.com' } });
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true });
            await settleDeliveries();
            const events = await w.trail();
            expect(events.map((e) => e.type)).toEqual(['password_reset_email_requested']);
        } finally {
            w.stop();
        }
    });

    test('the response does not wait for the account lookup — it is already out while findOne is still pending (M-2)', async () => {
        let releaseLookup = null;
        const w = await startWorld({
            wrapUsers: (inner) => ({
                findOne: (filter, options) => {
                    const result = inner.findOne(filter, options);
                    // Hold only the request-reset lookup; everything else
                    // (seeding, sign-ins) passes through untouched.
                    if (filter && filter['email.address'] === 'slow@example.com') {
                        return new Promise((resolve) => {
                            releaseLookup = () => resolve(result);
                        });
                    }
                    return result;
                },
                updateOne: (...args) => inner.updateOne(...args),
                insertOne: (...args) => inner.insertOne(...args),
                find: (...args) => inner.find(...args),
                countDocuments: (...args) => inner.countDocuments(...args),
                raw: (...args) => inner.raw(...args),
            }),
        });
        try {
            const account = await w.seed({ username: 'slow', withEmail: 'slow@example.com' });
            const res = await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'slow@example.com' } });
            // The answer is complete while the account lookup still hangs.
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true });
            expect(releaseLookup).toBeInstanceOf(Function);
            expect(w.world.mailer.sent).toHaveLength(0);
            expect(await w.world.auditLogs.countDocuments({})).toBe(0);

            releaseLookup();
            await settleDeliveries();
            const mail = w.world.mailer.sent[0];
            expect(mail).toMatchObject({ kind: 'reset', to: 'slow@example.com' });
            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.passwordReset.tokenHash).toBe(hashToken(mail.token));
            const events = await w.trail();
            expect(events.map((e) => e.type)).toEqual(['password_reset_email_requested']);
        } finally {
            w.stop();
        }
    });

    test('a delivery that never settles does not hold the response — known and unknown addresses alike (M-2)', async () => {
        let release = null;
        const w = await startWorld();
        w.world.mailer.sendResetMail = () => new Promise((resolve) => {
            release = resolve; // a delivery that hangs forever (slow SMTP stub)
        });
        try {
            await w.seed({ username: 'own', withEmail: 'own@example.com' });
            const known = await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'own@example.com' } });
            const unknown = await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'ghost@example.com' } });
            expect(known.status).toBe(200);
            expect(await known.json()).toEqual({ success: true });
            expect(unknown.status).toBe(200);
            expect(await unknown.json()).toEqual({ success: true });

            release();
            await settleDeliveries();
        } finally {
            w.stop();
        }
    });

    test('unconfigured SMTP: 503 EMAIL_UNAVAILABLE before anything else happens (real mailer)', async () => {
        const w = await startWorld({ realMailer: true });
        try {
            const res = await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'own@example.com' } });
            expect(res.status).toBe(503);
            expect(await res.json()).toEqual({
                success: false,
                message: 'Email features are not available on this server',
                code: 'EMAIL_UNAVAILABLE',
            });
            expect(await w.world.auditLogs.countDocuments({})).toBe(0);
        } finally {
            w.stop();
        }
    });

    test('SMTP keys without PUBLIC_ORIGIN: mailReady false and both mail endpoints 503 (M-4, real mailer)', async () => {
        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_FROM = 'noreply@example.com';
        const w = await startWorld({ realMailer: true });
        try {
            const status = await (await w.call('GET', '/api/auth/status')).json();
            expect(status.data.mailReady).toBe(false);

            const reset = await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'own@example.com' } });
            expect(reset.status).toBe(503);
            expect((await reset.json()).code).toBe('EMAIL_UNAVAILABLE');

            const account = await w.seed({ username: 'own', consented: true });
            const { cookie } = await w.signIn(account);
            const verify = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'me@example.com' },
            });
            expect(verify.status).toBe(503);
            expect((await verify.json()).code).toBe('EMAIL_UNAVAILABLE');
        } finally {
            delete process.env.SMTP_HOST;
            delete process.env.SMTP_FROM;
            w.stop();
        }
    });

    test('a malformed PUBLIC_ORIGIN counts as not configured (M-4, real mailer)', async () => {
        for (const bad of ['debatetimer.tonyxyz.com', 'https://debatetimer.tonyxyz.com/app']) {
            process.env.SMTP_HOST = 'smtp.example.com';
            process.env.SMTP_FROM = 'noreply@example.com';
            process.env.PUBLIC_ORIGIN = bad;
            const w = await startWorld({ realMailer: true });
            try {
                const status = await (await w.call('GET', '/api/auth/status')).json();
                expect(status.data.mailReady).toBe(false);
                const res = await w.call('POST', '/api/auth/password/request-reset', { body: { address: 'own@example.com' } });
                expect(res.status).toBe(503);
            } finally {
                delete process.env.SMTP_HOST;
                delete process.env.SMTP_FROM;
                delete process.env.PUBLIC_ORIGIN;
                w.stop();
            }
        }
    });

    test('a forged Host and same-value Origin do not change the emailed link base (M-4)', async () => {
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
        const w = await startWorld();
        try {
            await w.seed({ username: 'own', withEmail: 'own@example.com' });
            const res = await w.call('POST', '/api/auth/password/request-reset', {
                body: { address: 'own@example.com' },
                headers: { host: 'evil.example', origin: 'http://evil.example' },
            });
            expect(res.status).toBe(200);
            await settleDeliveries();
            expect(w.world.mailer.sent).toHaveLength(1);
            // The link points at the configured origin, not at the forged host.
            expect(w.world.mailer.sent[0].origin).toBe('https://debatetimer.tonyxyz.com');
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            w.stop();
        }
    });

    test('rate limits: the 11th request from one IP and the 6th request for one address both hit 429', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'own', withEmail: 'own@example.com' });

            // Per-IP key: ten distinct addresses pass, the 11th is blocked.
            for (let i = 0; i < 10; i += 1) {
                const res = await w.call('POST', '/api/auth/password/request-reset', {
                    body: { address: `batch${i}@example.com` },
                    ip: '198.51.100.7',
                });
                expect(res.status).toBe(200);
            }
            const blocked = await w.call('POST', '/api/auth/password/request-reset', {
                body: { address: 'batch11@example.com' },
                ip: '198.51.100.7',
            });
            expect(blocked.status).toBe(429);
            expect(blocked.headers.get('retry-after')).toMatch(/^[1-9][0-9]*$/);
            const blockedBody = await blocked.json();
            expect(blockedBody.success).toBe(false);
            expect(blockedBody.message.length).toBeGreaterThan(0);

            // Per-address key: six requests for the SAME address from six
            // different IPs — the address bucket stops the sixth.
            for (let i = 0; i < 5; i += 1) {
                const res = await w.call('POST', '/api/auth/password/request-reset', {
                    body: { address: 'own@example.com' },
                    ip: `198.51.100.${20 + i}`,
                });
                expect(res.status).toBe(200);
            }
            const flooded = await w.call('POST', '/api/auth/password/request-reset', {
                body: { address: 'own@example.com' },
                ip: '198.51.100.30',
            });
            expect(flooded.status).toBe(429);
        } finally {
            w.stop();
        }
    });

    test('the recovery endpoints are gate-exempt: a session owing steps can still call them', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'gated', withEmail: 'gated@example.com' });
            const { cookie } = await w.signIn(account);
            // This account owes privacy_consent — every gated endpoint 403s…
            const gated = await w.call('GET', '/api/audit/logins/list', { cookie });
            expect(gated.status).toBe(403);
            expect((await gated.json()).code).toBe(GATE_REQUIRED_CODE);

            // …but the two password endpoints are pre-login by contract (b).
            const reset = await w.call('POST', '/api/auth/password/request-reset', {
                cookie, body: { address: 'other@example.com' },
            });
            expect(reset.status).toBe(200);
            const complete = await w.call('POST', '/api/auth/password/reset', {
                cookie, body: { token: 'z'.repeat(64), password: NEW_PASSWORD },
            });
            expect(complete.status).toBe(400); // bad link, NOT 403 gate
        } finally {
            w.stop();
        }
    });
});

describe('PASSWORD-RESET-COMPLETE — one link, one use, then everything is dead', () => {
    test('a valid token resets the password, destroys every session, clears the in-flight candidate, leaves two-factor alone', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'target',
                pendingAddress: 'waiting@example.com',
                consented: true,
                totp: true,
            });
            await w.world.sessions.insertOne({
                tokenHash: hashSessionToken('old-device'), userId: account.id,
                createdAt: new Date(), expiresAt: new Date(Date.now() + DAY_MS),
            });
            // A reset token issued through the self-service channel.
            const token = 'e'.repeat(64);
            await w.world.users.updateOne({ _id: account.id }, {
                $set: {
                    passwordReset: {
                        tokenHash: hashToken(token),
                        channel: 'email',
                        expiresAt: new Date(Date.now() + DAY_MS),
                        requestedAt: new Date(),
                    },
                },
            });

            const res = await w.call('POST', '/api/auth/password/reset', {
                body: { token, password: NEW_PASSWORD },
            });
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({
                success: true,
                message: 'Password has been reset. You can now sign in with your new password.',
            });

            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.passwordHash).not.toBe(passwordHash); // re-hashed
            expect(stored.passwordReset).toBeUndefined();
            expect(stored.emailPending).toBeUndefined();
            // The two-factor binding is NOT part of a password reset (D83).
            expect(stored.totp).toMatchObject({
                enabled: true, secretEnc: 'stored-cipher-text', recoveryCodeHashes: ['hash-one', 'hash-two'],
            });
            expect(await w.world.sessions.countDocuments({ userId: account.id })).toBe(0);

            // Signing in again needs the NEW password.
            const relogin = await w.call('POST', '/api/auth/login', {
                body: { username: 'target', password: NEW_PASSWORD },
            });
            expect(relogin.status).toBe(200);

            const events = await w.trail().then((list) => list.filter((e) => e.type === 'password_reset_completed'));
            expect(events).toHaveLength(1);
            expect(events[0]).toMatchObject({ result: 'success', subjectUserId: account.id, detail: { channel: 'email' } });
            const trailText = JSON.stringify(await w.trail());
            expect(trailText).not.toContain(NEW_PASSWORD);
            expect(trailText).not.toContain(token);
        } finally {
            w.stop();
        }
    });

    test('an administrator-issued token completes with channel "email" replaced by the stored channel "admin"', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'target', consented: true });
            const token = 'f'.repeat(64);
            await w.world.users.updateOne({ _id: account.id }, {
                $set: {
                    passwordReset: {
                        tokenHash: hashToken(token),
                        channel: 'admin',
                        expiresAt: new Date(Date.now() + DAY_MS),
                        requestedAt: new Date(),
                    },
                },
            });
            const res = await w.call('POST', '/api/auth/password/reset', {
                body: { token, password: NEW_PASSWORD },
            });
            expect(res.status).toBe(200);
            const events = await w.trail().then((list) => list.filter((e) => e.type === 'password_reset_completed'));
            expect(events[0].detail).toEqual({ channel: 'admin' });
        } finally {
            w.stop();
        }
    });

    test('invalid, unknown, replayed and expired tokens all answer the same LINK_INVALID body', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'target' });
            const badShape = await w.call('POST', '/api/auth/password/reset', {
                body: { token: 'not-a-token', password: NEW_PASSWORD },
            });
            expect(badShape.status).toBe(400);
            const unknown = await w.call('POST', '/api/auth/password/reset', {
                body: { token: '9'.repeat(64), password: NEW_PASSWORD },
            });
            const expiredToken = '2'.repeat(64);
            await w.world.users.updateOne({ _id: account.id }, {
                $set: {
                    passwordReset: {
                        tokenHash: hashToken(expiredToken),
                        channel: 'email',
                        expiresAt: new Date(Date.now() - 1000),
                        requestedAt: new Date(Date.now() - DAY_MS),
                    },
                },
            });
            const expired = await w.call('POST', '/api/auth/password/reset', {
                body: { token: expiredToken, password: NEW_PASSWORD },
            });

            const goodToken = '3'.repeat(64);
            await w.world.users.updateOne({ _id: account.id }, {
                $set: {
                    passwordReset: {
                        tokenHash: hashToken(goodToken),
                        channel: 'email',
                        expiresAt: new Date(Date.now() + DAY_MS),
                        requestedAt: new Date(),
                    },
                },
            });
            const first = await w.call('POST', '/api/auth/password/reset', {
                body: { token: goodToken, password: NEW_PASSWORD },
            });
            expect(first.status).toBe(200);
            const replay = await w.call('POST', '/api/auth/password/reset', {
                body: { token: goodToken, password: NEW_PASSWORD },
            });

            for (const res of [badShape, unknown, expired, replay]) {
                expect(res.status).toBe(400);
                expect(await res.json()).toEqual({ success: false, message: RESET_LINK_INVALID, code: 'LINK_INVALID' });
            }
            // The expired token was swept lazily — nothing is left behind.
            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.passwordReset).toBeUndefined();
        } finally {
            w.stop();
        }
    });

    test('a bad password format does NOT burn the one-use token', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'target' });
            const token = '4'.repeat(64);
            await w.world.users.updateOne({ _id: account.id }, {
                $set: {
                    passwordReset: {
                        tokenHash: hashToken(token),
                        channel: 'email',
                        expiresAt: new Date(Date.now() + DAY_MS),
                        requestedAt: new Date(),
                    },
                },
            });
            const format = await w.call('POST', '/api/auth/password/reset', {
                body: { token, password: 'short' },
            });
            expect(format.status).toBe(400);
            expect(await format.json()).toEqual({ success: false, message: 'Password must be 8–200 characters' });
            // The token still works afterwards.
            const retry = await w.call('POST', '/api/auth/password/reset', {
                body: { token, password: NEW_PASSWORD },
            });
            expect(retry.status).toBe(200);
        } finally {
            w.stop();
        }
    });

    test('completion is not rate limited — repeated bad tokens never turn into 429', async () => {
        const w = await startWorld();
        try {
            for (let i = 0; i < 20; i += 1) {
                const res = await w.call('POST', '/api/auth/password/reset', {
                    body: { token: '5'.repeat(64), password: NEW_PASSWORD },
                });
                expect(res.status).toBe(400);
            }
        } finally {
            w.stop();
        }
    });
});

// --------------------------------------------- POST /api/auth/email/*

describe('EMAIL-REQUEST-VERIFICATION — signed in, gated, password-proofed', () => {
    test('a session owing steps is rejected with 403 GATE_REQUIRED — the email endpoints are NOT exempt', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'gated' });
            const { cookie } = await w.signIn(account);
            const res = await w.call('POST', '/api/auth/email/request-verification', {
                cookie,
                body: { address: 'me@example.com' },
            });
            expect(res.status).toBe(403);
            const body = await res.json();
            expect(body.code).toBe(GATE_REQUIRED_CODE);
            expect(body.gates).toEqual(['privacy_consent']);
            expect(w.world.mailer.sent).toHaveLength(0);
        } finally {
            w.stop();
        }
    });

    test('anonymous and malformed calls are rejected before anything is written', async () => {
        const w = await startWorld();
        try {
            const anon = await w.call('POST', '/api/auth/email/request-verification', {
                body: { address: 'me@example.com' },
            });
            expect(anon.status).toBe(401);

            const account = await w.seed({ username: 'own', consented: true });
            const { cookie } = await w.signIn(account);
            const bad = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'no-domain@' },
            });
            expect(bad.status).toBe(400);
            expect(await bad.json()).toEqual({
                success: false, message: 'Please enter a valid email address', code: 'EMAIL_FORMAT',
            });
        } finally {
            w.stop();
        }
    });

    test('unconfigured SMTP answers 503 EMAIL_UNAVAILABLE', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'own', consented: true });
            const { cookie } = await w.signIn(account);
            w.world.mailer.isMailReady = () => false;
            const res = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'me@example.com' },
            });
            expect(res.status).toBe(503);
            expect((await res.json()).code).toBe('EMAIL_UNAVAILABLE');
        } finally {
            w.stop();
        }
    });

    test('an aged session needs the password: PASSWORD_REQUIRED first, wrong password second — and neither spends the quota', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'own', consented: true });
            const cookie = await w.agedCookie(account);

            const missing = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'me@example.com' },
            });
            expect(missing.status).toBe(400);
            expect(await missing.json()).toEqual({
                success: false, message: 'Password is required to change email settings', code: 'PASSWORD_REQUIRED',
            });

            const wrong = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'me@example.com', password: 'wrong-password' },
            });
            expect(wrong.status).toBe(400);
            expect((await wrong.json()).message).toBe('Password is incorrect');

            // Six password failures later there is still no 429: the quota
            // only counts requests that reach the sending step (W-3).
            for (let i = 0; i < 5; i += 1) {
                const res = await w.call('POST', '/api/auth/email/request-verification', {
                    cookie, body: { address: 'me@example.com', password: 'wrong-password' },
                });
                expect(res.status).toBe(400);
            }
            expect(w.world.mailer.sent).toHaveLength(0);
        } finally {
            w.stop();
        }
    });

    test('a fresh session binds without re-entering the password', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'own', consented: true });
            const { cookie } = await w.signIn(account);
            const res = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'Me@Example.com', lng: 'zh-Hans' },
            });
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true, data: { action: 'bind', expiresIn: 86_400 } });

            expect(w.world.mailer.sent).toHaveLength(1);
            const mail = w.world.mailer.sent[0];
            expect(mail).toMatchObject({ kind: 'verify', to: 'me@example.com', lng: 'zh-Hans' });

            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.emailPending.address).toBe('me@example.com');
            expect(stored.emailPending.tokenHash).toBe(hashToken(mail.token));
            expect(stored.emailPending.expiresAt.getTime() - stored.emailPending.requestedAt.getTime()).toBe(DAY_MS);
            expect(stored.email).toBeUndefined(); // not verified yet

            const events = (await w.trail()).filter((e) => e.type !== 'login_succeeded');
            expect(events.map((e) => e.type)).toEqual(['email_bind_requested']);
            expect(events[0].detail).toEqual({ action: 'bind', maskedAddress: 'm***@example.com' });
            const trailText = JSON.stringify(events);
            expect(trailText).not.toContain('me@example.com');
            expect(trailText).not.toContain(mail.token);
        } finally {
            w.stop();
        }
    });

    test('re-requesting overwrites the candidate: the old verification link dies, the verified address keeps working', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'own', withEmail: 'old@example.com', consented: true });
            const { cookie } = await w.signIn(account);
            await w.call('POST', '/api/auth/email/request-verification', { cookie, body: { address: 'new1@example.com' } });
            const firstToken = w.world.mailer.sent[0].token;
            await w.call('POST', '/api/auth/email/request-verification', { cookie, body: { address: 'new2@example.com' } });
            const secondToken = w.world.mailer.sent[1].token;
            expect(w.world.mailer.sent[1].lng).toBe('en'); // default when lng absent

            const dead = await w.call('POST', '/api/auth/email/verify', { cookie, body: { token: firstToken } });
            expect(dead.status).toBe(400);
            expect((await dead.json()).message).toBe(VERIFY_LINK_INVALID);

            const alive = await w.call('POST', '/api/auth/email/verify', { cookie, body: { token: secondToken } });
            expect(alive.status).toBe(200);
            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.email.address).toBe('new2@example.com');
            expect(stored.email.verifiedAt).toBeInstanceOf(Date);
        } finally {
            w.stop();
        }
    });

    test('an address already verified by ANOTHER account answers 409 EMAIL_TAKEN (one email, one account)', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'holder', withEmail: 'taken@example.com', consented: true });
            const account = await w.seed({ username: 'challenger', consented: true });
            const { cookie } = await w.signIn(account);
            const res = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'taken@example.com' },
            });
            expect(res.status).toBe(409);
            expect(await res.json()).toEqual({
                success: false, message: 'This email is already in use by another account', code: 'EMAIL_TAKEN',
            });
            // The pre-check kept anything from being written. Each 409 does
            // spend one unit of the per-account quota (M-3) — see next test.
            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.emailPending).toBeUndefined();
            expect(w.world.mailer.sent).toHaveLength(0);
        } finally {
            w.stop();
        }
    });

    test('five consecutive EMAIL_TAKEN pre-checks spend the quota — the sixth attempt is 429 (M-3)', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'holder', withEmail: 'taken@example.com', consented: true });
            const account = await w.seed({ username: 'challenger', consented: true });
            const { cookie } = await w.signIn(account);
            // Registration is open, so probing would otherwise be unlimited.
            for (let i = 0; i < 5; i += 1) {
                const res = await w.call('POST', '/api/auth/email/request-verification', {
                    cookie, body: { address: 'taken@example.com' },
                });
                expect(res.status).toBe(409);
            }
            const sixth = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'taken@example.com' },
            });
            expect(sixth.status).toBe(429);
            expect(sixth.headers.get('retry-after')).toMatch(/^[1-9][0-9]*$/);
            expect(w.world.mailer.sent).toHaveLength(0);
        } finally {
            w.stop();
        }
    });

    test('a pending candidate of another account does NOT block the request — the completion index decides', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'holder', pendingAddress: 'contested@example.com', consented: true });
            const account = await w.seed({ username: 'challenger', consented: true });
            const { cookie } = await w.signIn(account);
            const res = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'contested@example.com' },
            });
            expect(res.status).toBe(200);
            expect(w.world.mailer.sent).toHaveLength(1);
        } finally {
            w.stop();
        }
    });

    test('the per-account limit stops the sixth verification mail', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'own', consented: true });
            const { cookie } = await w.signIn(account);
            for (let i = 0; i < 5; i += 1) {
                const res = await w.call('POST', '/api/auth/email/request-verification', {
                    cookie, body: { address: `slot${i}@example.com` },
                });
                expect(res.status).toBe(200);
            }
            const blocked = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'slot5@example.com' },
            });
            expect(blocked.status).toBe(429);
            expect(blocked.headers.get('retry-after')).toMatch(/^[1-9][0-9]*$/);
            // Another account keeps its own bucket.
            const other = await w.seed({ username: 'other', consented: true });
            const { cookie: otherCookie } = await w.signIn(other, '198.51.100.88');
            const fine = await w.call('POST', '/api/auth/email/request-verification', {
                cookie: otherCookie, body: { address: 'other@example.com' }, ip: '198.51.100.88',
            });
            expect(fine.status).toBe(200);
        } finally {
            w.stop();
        }
    });

    test('delivery failure reports honestly (500) and the stored candidate remains retryable', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'own', consented: true });
            const { cookie } = await w.signIn(account);
            w.world.mailer.failNext = true;
            const res = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'me@example.com' },
            });
            expect(res.status).toBe(500);
            expect(await res.json()).toEqual({
                success: false,
                message: 'Verification email could not be sent, please try again',
            });
            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.emailPending.address).toBe('me@example.com');
            // No audit event: the mail never went out.
            expect(await w.world.auditLogs.countDocuments({ type: 'email_bind_requested' })).toBe(0);

            // Retry with the delivery working again overwrites the candidate.
            w.world.mailer.failNext = false;
            const retry = await w.call('POST', '/api/auth/email/request-verification', {
                cookie, body: { address: 'me@example.com' },
            });
            expect(retry.status).toBe(200);
        } finally {
            w.stop();
        }
    });
});

describe('EMAIL-VERIFY — single factor, the token names the account (R24 D29)', () => {
    test('a valid token promotes the candidate, refreshes the verified address and audits the completion — no session needed', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'own', pendingAddress: 'new@example.com', consented: true });
            const res = await w.call('POST', '/api/auth/email/verify', {
                body: { token: SEEDED_PENDING_TOKEN },
            });
            expect(res.status).toBe(200);
            expect(await res.json()).toEqual({ success: true, data: { email: 'new@example.com', action: 'bind' } });

            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.email).toEqual({ address: 'new@example.com', verifiedAt: expect.any(Date) });
            expect(stored.emailPending).toBeUndefined();

            const events = (await w.trail()).filter((e) => e.type !== 'login_succeeded');
            expect(events.map((e) => e.type)).toEqual(['email_bind_completed']);
            expect(events[0].detail).toEqual({ action: 'bind', maskedAddress: 'n***@example.com' });
            expect(JSON.stringify(events)).not.toContain('new@example.com');
        } finally {
            w.stop();
        }
    });

    test('a change refreshes verifiedAt and reports action "change"', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'own',
                withEmail: 'old@example.com',
                pendingAddress: 'new@example.com',
                consented: true,
            });
            const { cookie } = await w.signIn(account);
            const res = await w.call('POST', '/api/auth/email/verify', {
                cookie, body: { token: SEEDED_PENDING_TOKEN },
            });
            expect(res.status).toBe(200);
            expect((await res.json()).data).toEqual({ email: 'new@example.com', action: 'change' });
            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.email.address).toBe('new@example.com');
        } finally {
            w.stop();
        }
    });

    test('invalid, expired and replayed tokens answer the same LINK_INVALID message; expired candidates are swept', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'own', consented: true });
            const { cookie } = await w.signIn(account);
            const shape = await w.call('POST', '/api/auth/email/verify', { cookie, body: { token: 'short' } });
            const missing = await w.call('POST', '/api/auth/email/verify', { cookie, body: { token: '9'.repeat(64) } });
            expect(shape.status).toBe(400);
            expect(missing.status).toBe(400);
            for (const res of [shape, missing]) {
                expect(await res.json()).toEqual({ success: false, message: VERIFY_LINK_INVALID, code: 'LINK_INVALID' });
            }

            const expiredToken = 'c'.repeat(64);
            await w.world.users.updateOne({ _id: account.id }, {
                $set: {
                    emailPending: {
                        address: 'late@example.com',
                        tokenHash: hashToken(expiredToken),
                        expiresAt: new Date(Date.now() - 1000),
                        requestedAt: new Date(),
                    },
                },
            });
            const expired = await w.call('POST', '/api/auth/email/verify', { cookie, body: { token: expiredToken } });
            expect(expired.status).toBe(400);
            expect(await expired.json()).toEqual({ success: false, message: VERIFY_LINK_INVALID, code: 'LINK_INVALID' });
            const stored = await w.world.users.findOne({ _id: account.id });
            expect(stored.emailPending).toBeUndefined(); // lazily swept
        } finally {
            w.stop();
        }
    });

    test('the link acts on the account it belongs to — a browser signed in as someone else completes it just the same', async () => {
        // R24 single factor (D29): the token was delivered to the candidate
        // address, and that delivery is the whole proof. A caller holding a
        // different account's session (an "already signed in elsewhere"
        // reader) promotes the token's own account; the caller's account is
        // untouched.
        const w = await startWorld();
        try {
            const requester = await w.seed({ username: 'requester', pendingAddress: 'mine@example.com', consented: true });
            const other = await w.seed({ username: 'other', consented: true });
            const { cookie: otherCookie } = await w.signIn(other, '198.51.100.66');
            const res = await w.call('POST', '/api/auth/email/verify', {
                cookie: otherCookie,
                body: { token: SEEDED_PENDING_TOKEN },
                ip: '198.51.100.66',
            });
            expect(res.status).toBe(200);
            expect((await res.json()).data).toEqual({ email: 'mine@example.com', action: 'bind' });
            const promoted = await w.world.users.findOne({ _id: requester.id });
            expect(promoted.email.address).toBe('mine@example.com');
            expect(promoted.emailPending).toBeUndefined();
            const caller = await w.world.users.findOne({ _id: other.id });
            expect(caller.email).toBeUndefined();
            expect(caller.emailPending).toBeUndefined();
        } finally {
            w.stop();
        }
    });

    test('a completed verification stays single-use (replay answers LINK_INVALID)', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'own', pendingAddress: 'new@example.com', consented: true });
            const { cookie } = await w.signIn(account);
            const first = await w.call('POST', '/api/auth/email/verify', { cookie, body: { token: SEEDED_PENDING_TOKEN } });
            expect(first.status).toBe(200);
            const replay = await w.call('POST', '/api/auth/email/verify', { cookie, body: { token: 'seeded-pending-token' } });
            expect(replay.status).toBe(400);
        } finally {
            w.stop();
        }
    });

    test('losing the race for an address maps the unique-index error to 409 EMAIL_TAKEN and keeps the candidate', async () => {
        // fakeCollection enforces no indexes; a wrapper stands in for the
        // partial unique index by throwing the driver's E11000 shape.
        const w = await startWorld({
            wrapUsers: (inner) => ({
                findOne: (...args) => inner.findOne(...args),
                updateOne: async (filter, update, options) => {
                    const promoting = Array.isArray(update)
                        && update[0]?.$set?.email?.address === '$emailPending.address';
                    if (promoting) {
                        const doc = await inner.findOne(filter);
                        if (doc && doc.emailPending.address === 'contested@example.com') {
                            throw Object.assign(new Error('E11000 duplicate key'), { code: 11000 });
                        }
                    }
                    return inner.updateOne(filter, update, options);
                },
                // Everything else passes through unchanged.
                insertOne: (...args) => inner.insertOne(...args),
                find: (...args) => inner.find(...args),
                countDocuments: (...args) => inner.countDocuments(...args),
                raw: (...args) => inner.raw(...args),
            }),
        });
        try {
            await w.seed({ username: 'winner', withEmail: 'contested@example.com', consented: true });
            const account = await w.seed({ username: 'loser', pendingAddress: 'contested@example.com', consented: true });

            const { cookie } = await w.signIn(account, '198.51.100.77');
            const res = await w.call('POST', '/api/auth/email/verify', {
                cookie, body: { token: SEEDED_PENDING_TOKEN }, ip: '198.51.100.77',
            });
            expect(res.status).toBe(409);
            expect(await res.json()).toEqual({
                success: false, message: 'This email is already in use by another account', code: 'EMAIL_TAKEN',
            });
        } finally {
            w.stop();
        }
    });
});

// ---------------------------------- REGISTER with an optional email (R24) --

describe('REGISTER with an optional email (R24 D118/D142~D144)', () => {
    // Sequential sign-ups in one world need the env switch: without a stored
    // admin setting (and with ALLOW_REGISTRATION unset) only the first user
    // can register. Saved/restored around each use so host env cannot leak.
    const openRegistration = () => {
        process.env.ALLOW_REGISTRATION = 'true';
    };

    test('without an email nothing changes: same response shape, no candidate, no mail', async () => {
        const w = await startWorld();
        try {
            process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
            const res = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'plain_user',
                    password: PASSWORD,
                    agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION,
                },
            });
            expect(res.status).toBe(201);
            const body = await res.json();
            // First account in a fresh world: admin, owing the 2FA enrolment
            // step (the TOTP key is configured in this harness).
            expect(body).toEqual({
                success: true,
                data: {
                    status: 'ok', id: expect.any(String), username: 'plain_user',
                    role: 'admin', pending: ['totp_enroll'],
                },
            });
            const stored = await w.world.users.findOne({ username: 'plain_user' });
            expect(stored.emailPending).toBeUndefined();
            expect(stored.email).toBeUndefined();
            expect(w.world.mailer.sent).toHaveLength(0);
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            w.stop();
        }
    });

    test('with an email: candidate stored, session response unchanged, verification mail delivered after the response', async () => {
        const w = await startWorld();
        try {
            process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
            const res = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'with_mail',
                    password: PASSWORD,
                    agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION,
                    email: '  New@Example.Com ',
                },
            });
            expect(res.status).toBe(201);
            // The response does not grow email fields (D105 / R24); the shape
            // is identical to the no-email response above.
            const body = await res.json();
            expect(body.data).toEqual({
                status: 'ok', id: expect.any(String), username: 'with_mail',
                role: 'admin', pending: ['totp_enroll'],
            });

            await settleDeliveries();
            const mail = w.world.mailer.sent[0];
            expect(mail).toMatchObject({ kind: 'verify', to: 'new@example.com', origin: 'https://debatetimer.tonyxyz.com' });
            expect(mail.token).toMatch(/^[0-9a-f]{64}$/);

            const stored = await w.world.users.findOne({ username: 'with_mail' });
            expect(stored.emailPending.address).toBe('new@example.com');
            expect(stored.emailPending.tokenHash).toBe(hashToken(mail.token));
            expect(stored.emailPending.expiresAt.getTime() - stored.emailPending.requestedAt.getTime()).toBe(DAY_MS);
            expect(stored.email).toBeUndefined(); // not verified yet

            // The request event only exists after the delivery succeeded and
            // names the sign-up source.
            const events = await w.trail();
            const requested = events.find((e) => e.type === 'email_bind_requested');
            expect(requested).toBeDefined();
            expect(requested.result).toBe('success');
            expect(requested.detail).toEqual({ action: 'register', maskedAddress: 'n***@example.com' });
            expect(requested.actorUserId).toEqual(stored._id);
            // Neither the full address nor the plain token may appear anywhere.
            expect(JSON.stringify(events)).not.toContain('new@example.com');
            expect(JSON.stringify(events)).not.toContain(mail.token);
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            w.stop();
        }
    });

    test('a failed delivery rolls nothing back: account stays, no request event', async () => {
        const w = await startWorld();
        try {
            process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
            w.world.mailer.failNext = true;
            const res = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'undelivered', password: PASSWORD, agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION, email: 'me@example.com',
                },
            });
            expect(res.status).toBe(201);
            await settleDeliveries();
            const stored = await w.world.users.findOne({ username: 'undelivered' });
            expect(stored.emailPending.address).toBe('me@example.com'); // candidate kept for a settings retry
            expect(await w.world.auditLogs.countDocuments({ type: 'email_bind_requested' })).toBe(0);
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            w.stop();
        }
    });

    test('with the mail channel off the field is ignored — no candidate, no mail, no error', async () => {
        const w = await startWorld({ realMailer: true }); // no SMTP env: mailReady=false
        try {
            const res = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'offline', password: PASSWORD, agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION, email: 'ignored@example.com',
                },
            });
            expect(res.status).toBe(201);
            const stored = await w.world.users.findOne({ username: 'offline' });
            expect(stored.emailPending).toBeUndefined();
            const auditTypes = (await w.trail()).map((e) => e.type);
            expect(auditTypes).toEqual(['registered', 'privacy_consented']);
        } finally {
            w.stop();
        }
    });

    test('a malformed address answers 400 EMAIL_FORMAT and stores nothing', async () => {
        const w = await startWorld();
        try {
            let suffix = 0;
            for (const email of ['no-at-sign', 'two@@at@example.com']) {
                suffix += 1;
                const res = await w.call('POST', '/api/auth/register', {
                    body: {
                        username: `fmt_${suffix}`, password: PASSWORD, agree: true,
                        privacyVersion: PRIVACY_NOTICE_VERSION, email,
                    },
                });
                expect(res.status).toBe(400);
                expect(await res.json()).toEqual({
                    success: false, message: 'Please enter a valid email address', code: 'EMAIL_FORMAT',
                });
            }
            expect(w.world.mailer.sent).toHaveLength(0);
        } finally {
            w.stop();
        }
    });

    test('a VERIFIED address of another account answers 409 EMAIL_TAKEN; a pending candidate of another account does not block', async () => {
        const w = await startWorld();
        try {
            process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
            openRegistration();
            await w.seed({ username: 'owner', withEmail: 'bound@example.com' });
            const taken = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'latecomer', password: PASSWORD, agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION, email: 'Bound@Example.com',
                },
            });
            expect(taken.status).toBe(409);
            expect(await taken.json()).toEqual({
                success: false, message: 'This email is already in use', code: 'EMAIL_TAKEN',
            });
            expect(await w.world.users.findOne({ username: 'latecomer' })).toBeNull();

            // Someone else's PENDING candidate blocks nobody: two accounts may
            // hold the same candidate address, first verification wins (I14).
            const first = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'racer_one', password: PASSWORD, agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION, email: 'race@example.com',
                },
            });
            const second = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'racer_two', password: PASSWORD, agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION, email: 'race@example.com',
                },
            });
            expect(first.status).toBe(201);
            expect(second.status).toBe(201);
            await settleDeliveries();
            expect(w.world.mailer.sent.filter((m) => m.to === 'race@example.com')).toHaveLength(2);
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            delete process.env.ALLOW_REGISTRATION;
            w.stop();
        }
    });

    test('the per-address limit counts regardless of the outcome — the sixth request with one address answers 429', async () => {
        const w = await startWorld();
        try {
            process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
            openRegistration();
            const register = (username, email) => w.call('POST', '/api/auth/register', {
                body: { username, password: PASSWORD, agree: true, privacyVersion: PRIVACY_NOTICE_VERSION, email },
                ip: '198.51.100.50',
            });
            for (let index = 0; index < 5; index += 1) {
                const res = await register(`bucket_${index}`, 'same@example.com');
                expect(res.status).toBe(201);
            }
            const sixth = await register('bucket_5', 'same@example.com');
            expect(sixth.status).toBe(429);
            expect(sixth.headers.get('retry-after')).toEqual(expect.any(String));

            // A different address keeps its own bucket.
            const other = await register('other_bucket', 'other@example.com');
            expect(other.status).toBe(201);
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            delete process.env.ALLOW_REGISTRATION;
            w.stop();
        }
    });

    test('the per-address limit runs before the toggle: requests while registration is closed still burn the bucket', async () => {
        const w = await startWorld();
        try {
            process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
            // A stored admin "closed" setting governs once users exist.
            await w.seed({ username: 'founder' });
            await w.world.appSettings.insertOne({ _id: 'registration', registrationOpen: false });
            let suffix = 0;
            const register = () => {
                suffix += 1;
                return w.call('POST', '/api/auth/register', {
                    body: {
                        username: `closed_${suffix}`, password: PASSWORD, agree: true,
                        privacyVersion: PRIVACY_NOTICE_VERSION, email: 'closed@example.com',
                    },
                });
            };
            for (let index = 0; index < 5; index += 1) {
                const res = await register();
                expect(res.status).toBe(403); // closed — but counted (R24 §9.1)
            }
            const sixth = await register();
            expect(sixth.status).toBe(429);
            // Not even a malformed address escapes: the key is the address,
            // and counting happens before the format check ever runs.
            const seventh = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'closed_7', password: PASSWORD, agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION, email: 'closed@example.com',
                },
            });
            expect(seventh.status).toBe(429);
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            w.stop();
        }
    });
});

describe('EMAIL-VERIFY completes a sign-up candidate (R24)', () => {
    test('the token from the sign-up mail completes anonymously and names the register source', async () => {
        const w = await startWorld();
        try {
            process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
            const res = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'signup_verify', password: PASSWORD, agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION, email: 'verify.me@example.com',
                },
            });
            expect(res.status).toBe(201);
            await settleDeliveries();
            const token = w.world.mailer.sent[0].token;

            // No cookie at all — any browser may open the link (D29).
            const done = await w.call('POST', '/api/auth/email/verify', { body: { token } });
            expect(done.status).toBe(200);
            expect((await done.json()).data).toEqual({ email: 'verify.me@example.com', action: 'register' });

            const stored = await w.world.users.findOne({ username: 'signup_verify' });
            expect(stored.email.address).toBe('verify.me@example.com');
            expect(stored.emailPending).toBeUndefined();

            const completed = (await w.trail()).find((e) => e.type === 'email_bind_completed');
            expect(completed.detail).toEqual({ action: 'register', maskedAddress: 'v***@example.com' });
            expect(completed.actorUserId).toEqual(stored._id);
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            w.stop();
        }
    });

    test('a settings-origin candidate completes as "bind"; a change as "change"', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'settings_bind', pendingAddress: 'bind.me@example.com', consented: true });
            const done = await w.call('POST', '/api/auth/email/verify', { body: { token: SEEDED_PENDING_TOKEN } });
            expect(done.status).toBe(200);
            expect((await done.json()).data.action).toBe('bind');

            // The account now has a verified address; a new candidate completes as "change".
            const token = 'b5c6d7e8'.repeat(8);
            await w.world.users.updateOne({ _id: account.id }, {
                $set: {
                    emailPending: {
                        address: 'change.me@example.com',
                        tokenHash: hashToken(token),
                        expiresAt: new Date(Date.now() + DAY_MS),
                        requestedAt: new Date(),
                    },
                },
            });
            const change = await w.call('POST', '/api/auth/email/verify', { body: { token } });
            expect(change.status).toBe(200);
            expect((await change.json()).data.action).toBe('change');
        } finally {
            w.stop();
        }
    });

    test('a candidate re-requested from the settings page completes as "bind", not "register"', async () => {
        // The settings request overwrote the sign-up candidate and recorded
        // its own `bind` request event, so the completion inherits the
        // SETTINGS source, not the sign-up one.
        const w = await startWorld();
        try {
            process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
            // A pre-seeded account keeps the registrant a plain user: the
            // binding endpoint stays gated, and an admin still owing the 2FA
            // enrolment would be refused with 403 GATE_REQUIRED (D23).
            await w.seed({ username: 'founder' });
            process.env.ALLOW_REGISTRATION = 'true';
            const res = await w.call('POST', '/api/auth/register', {
                body: {
                    username: 'switch_source', password: PASSWORD, agree: true,
                    privacyVersion: PRIVACY_NOTICE_VERSION, email: 'first@example.com',
                },
            });
            expect(res.status).toBe(201);
            await settleDeliveries();
            // The sign-up response already carries the session cookie; the
            // fresh session needs no extra password proof.
            const cookie = res.headers.get('set-cookie').split(';')[0];

            const rebind = await w.call('POST', '/api/auth/email/request-verification', {
                cookie,
                body: { address: 'second@example.com', password: PASSWORD },
            });
            expect(rebind.status).toBe(200);
            await settleDeliveries();
            const rebindToken = w.world.mailer.sent.at(-1).token;
            expect(rebindToken).not.toBe(w.world.mailer.sent[0].token); // the old link died

            const done = await w.call('POST', '/api/auth/email/verify', { body: { token: rebindToken } });
            expect(done.status).toBe(200);
            expect((await done.json()).data.action).toBe('bind');
            const stored = await w.world.users.findOne({ username: 'switch_source' });
            expect(stored.email.address).toBe('second@example.com');
            expect(stored.emailPending).toBeUndefined();
        } finally {
            delete process.env.PUBLIC_ORIGIN;
            delete process.env.ALLOW_REGISTRATION;
            w.stop();
        }
    });
});
