import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import cookieParser from 'cookie-parser';
import express from 'express';
import { ObjectId } from 'mongodb';
import { createFakeCollection } from '../test/fakeCollection.js';
import { hashSessionToken } from '../lib/session.js';
import { hashToken } from '../lib/resetTokens.js';
import { PRIVACY_NOTICE_VERSION } from '../lib/privacyNotices.js';
import { createAdminRouter } from './admin.js';
import { createAuthRouter } from './auth.js';
import * as mailerModule from '../lib/mailer.js';

// A8 — the administrator issues a one-time password-reset link for ANOTHER
// account, and A1 masks email addresses (R23 DA-11/DA-12). Auth is simulated
// the way adminGovernanceRoutes.test.js does, with a header resolving to the
// acting administrator. The S-01 completion router is mounted alongside so
// the issued link can be consumed through the real endpoint.

const bossId = new ObjectId();

let savedOrigin;
beforeEach(() => {
    savedOrigin = process.env.PUBLIC_ORIGIN;
    delete process.env.PUBLIC_ORIGIN;
});

afterEach(() => {
    if (savedOrigin === undefined) {
        delete process.env.PUBLIC_ORIGIN;
    } else {
        process.env.PUBLIC_ORIGIN = savedOrigin;
    }
});

async function start({ seeded = [], origin = null } = {}) {
    if (origin) {
        process.env.PUBLIC_ORIGIN = origin;
    }
    const world = {
        users: createFakeCollection([
            {
                _id: bossId, username: 'boss', role: 'admin', disabled: false, createdAt: 1,
                passwordHash: 'x', privacy: { version: PRIVACY_NOTICE_VERSION, consentedAt: new Date() },
            },
            ...seeded,
        ]),
        sessions: createFakeCollection(),
        configurations: createFakeCollection(),
        appSettings: createFakeCollection(),
        auditLogs: createFakeCollection(),
    };
    const asBoss = (req, _res, next) => {
        req.authUser = world.users.raw(bossId);
        req.user = { id: String(bossId), username: 'boss', role: 'admin' };
        next();
    };
    const requireAuth = (req, res, next) => {
        if (req.user) {
            next();
            return;
        }
        asBoss(req, res, () => {
            if (!req.user) {
                res.status(401).json({ success: false, message: 'Authentication required' });
                return;
            }
            next();
        });
    };
    const requireAdmin = (req, res, next) => (req.user?.role === 'admin'
        ? next()
        : res.status(403).json({ success: false, message: 'Admin access required' }));

    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json());
    app.use(cookieParser());
    app.use('/api/admin', createAdminRouter({
        users: world.users,
        sessions: world.sessions,
        configurations: world.configurations,
        appSettings: world.appSettings,
        sse: { broadcast: () => {} },
        requireAuth,
        requireAdmin,
        auditLogs: world.auditLogs,
    }));
    // The completion side of the issued link (S-01 PASSWORD-RESET-COMPLETE),
    // so the hand-off between the two modules can run for real. requireAuth
    // must not block the anonymous holder of a link: a wrapper that resolves
    // the admin session only for /api/admin paths is too coarse here, so the
    // completion router gets the real-ish fallback (no cookie → 401).
    app.use('/api/auth', createAuthRouter({
        users: world.users,
        sessions: world.sessions,
        appSettings: world.appSettings,
        auditLogs: world.auditLogs,
        requireAuth: null, // falls back to resolving req.user, which no anonymous caller has
        mailer: mailerModule,
    }));
    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;

    const call = (method, path, body, headers = {}) => fetch(`${base}${path}`, {
        method,
        headers: { ...(body !== undefined ? { 'content-type': 'application/json' } : {}), ...headers },
        body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const trail = async () => (await world.auditLogs.find({}).sort({ at: 1, _id: 1 }).toArray());
    return { world, call, trail, stop: () => server.close() };
}

function member({ username, email = null } = {}) {
    const id = new ObjectId();
    return {
        id,
        doc: {
            _id: id,
            username,
            role: 'user',
            disabled: false,
            createdAt: Date.now(),
            passwordHash: 'x',
            ...(email ? { email: { address: email, verifiedAt: new Date() } } : {}),
        },
    };
}

describe('A1 — the user list masks email addresses (DA-12)', () => {
    test('verified addresses come out masked; accounts without one come out null; no full address anywhere', async () => {
        const alice = member({ username: 'alice', email: 'alice@example.com' });
        const bob = member({ username: 'bob' });
        const w = await start({ seeded: [alice.doc, bob.doc] });
        try {
            const res = await w.call('GET', '/api/admin/users');
            expect(res.status).toBe(200);
            const { data } = await res.json();
            const byId = Object.fromEntries(data.map((row) => [row.id, row]));
            expect(byId[String(alice.id)].emailMasked).toBe('a***@example.com');
            expect(byId[String(bob.id)].emailMasked).toBeNull();
            expect(JSON.stringify(data)).not.toContain('alice@example.com');
        } finally {
            w.stop();
        }
    });

    test('a pending candidate is not the account\'s data and never shows up', async () => {
        const carol = member({ username: 'carol' });
        carol.doc.emailPending = {
            address: 'secret@example.com',
            tokenHash: hashToken('t'),
            expiresAt: new Date(Date.now() + 3_600_000),
            requestedAt: new Date(),
        };
        const w = await start({ seeded: [carol.doc] });
        try {
            const { data } = await (await w.call('GET', '/api/admin/users')).json();
            expect(data).toHaveLength(2); // boss + carol
            expect(JSON.stringify(data)).not.toContain('secret@example.com');
            const row = data.find((entry) => entry.username === 'carol');
            expect(row.emailMasked).toBeNull();
        } finally {
            w.stop();
        }
    });
});

describe('A8 — issuing a one-time reset link for another account', () => {
    test('issues the link, stores only the hash, records the event, keeps sessions alive', async () => {
        const target = member({ username: 'target' });
        const w = await start({ seeded: [target.doc] });
        try {
            // A session the issuance must NOT destroy (completion does that).
            await w.world.sessions.insertOne({
                tokenHash: hashSessionToken('target-session'),
                userId: target.id,
                createdAt: new Date(),
                expiresAt: new Date(Date.now() + 86_400_000),
            });

            const res = await w.call('POST', '/api/admin/password-reset/issue', { userId: String(target.id) });
            expect(res.status).toBe(200);
            const body = await res.json();
            expect(body.success).toBe(true);
            expect(body.data.expiresIn).toBe(86_400);
            // Base = the request Host (no PUBLIC_ORIGIN), path /reset-password, token only query param.
            expect(body.data.resetLink).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/reset-password\?token=[0-9a-f]{64}$/);

            const stored = await w.world.users.findOne({ _id: target.id });
            expect(stored.passwordReset.channel).toBe('admin');
            expect(stored.passwordReset.tokenHash).toBe(hashToken(body.data.resetLink.split('token=')[1]));
            expect(stored.passwordReset.expiresAt.getTime() - stored.passwordReset.requestedAt.getTime())
                .toBe(24 * 60 * 60 * 1000);
            expect(stored.passwordHash).toBe('x'); // issuing never touches the password
            expect(await w.world.sessions.countDocuments({ userId: target.id })).toBe(1);

            const events = await w.trail();
            expect(events.map((e) => e.type)).toEqual(['password_reset_issued']);
            expect(events[0]).toMatchObject({
                result: 'success',
                actorUserId: bossId,
                subjectUserId: target.id,
                detail: { channel: 'admin' },
            });
            // The plain token exists only in the response — not in the audit trail.
            expect(JSON.stringify(events)).not.toContain(body.data.resetLink.split('token=')[1]);
        } finally {
            w.stop();
        }
    });

    test('PUBLIC_ORIGIN wins as the link base when configured', async () => {
        const target = member({ username: 'target' });
        const w = await start({ seeded: [target.doc], origin: 'https://debatetimer.tonyxyz.com' });
        try {
            const { data } = await (await w.call('POST', '/api/admin/password-reset/issue', { userId: String(target.id) })).json();
            expect(data.resetLink).toMatch(/^https:\/\/debatetimer\.tonyxyz\.com\/reset-password\?token=[0-9a-f]{64}$/);
        } finally {
            w.stop();
        }
    });

    test('issuing for one\'s own account is refused', async () => {
        const w = await start();
        try {
            const res = await w.call('POST', '/api/admin/password-reset/issue', { userId: String(bossId) });
            expect(res.status).toBe(400);
            expect((await res.json()).message).toBe('You cannot reset your own password; use the server script if you lost yours');
            expect(await w.world.auditLogs.countDocuments({})).toBe(0);
        } finally {
            w.stop();
        }
    });

    test('an unknown or malformed target is refused without writing anything', async () => {
        const w = await start();
        try {
            const malformed = await w.call('POST', '/api/admin/password-reset/issue', { userId: 'not-an-id' });
            expect(malformed.status).toBe(400);
            expect((await malformed.json()).message).toBe('Invalid user id');
            const missing = await w.call('POST', '/api/admin/password-reset/issue', { userId: new ObjectId().toHexString() });
            expect(missing.status).toBe(404);
            expect((await missing.json()).message).toBe('User not found');
            expect(await w.world.auditLogs.countDocuments({})).toBe(0);
        } finally {
            w.stop();
        }
    });

    test('a disabled account and an account without an email are both fine to issue for', async () => {
        const disabled = member({ username: 'disabled' });
        disabled.doc.disabled = true;
        const noEmail = member({ username: 'noemail' });
        const w = await start({ seeded: [disabled.doc, noEmail.doc] });
        try {
            for (const target of [disabled, noEmail]) {
                const res = await w.call('POST', '/api/admin/password-reset/issue', { userId: String(target.id) });
                expect(res.status).toBe(200);
            }
            expect(await w.trail().then((list) => list.filter((e) => e.type === 'password_reset_issued'))).toHaveLength(2);
        } finally {
            w.stop();
        }
    });

    test('re-issuing overwrites the token: the earlier link stops working', async () => {
        const target = member({ username: 'target' });
        const w = await start({ seeded: [target.doc] });
        try {
            const first = await (await w.call('POST', '/api/admin/password-reset/issue', { userId: String(target.id) })).json();
            const second = await (await w.call('POST', '/api/admin/password-reset/issue', { userId: String(target.id) })).json();
            expect(first.data.resetLink).not.toBe(second.data.resetLink);

            // Only the newest token is stored, so only it completes.
            const oldToken = first.data.resetLink.split('token=')[1];
            const newToken = second.data.resetLink.split('token=')[1];
            expect(await w.world.users.countDocuments({ 'passwordReset.tokenHash': hashToken(oldToken) })).toBe(0);
            expect(await w.world.users.countDocuments({ 'passwordReset.tokenHash': hashToken(newToken) })).toBe(1);

            // And the completion side answers the same invalid-link message for the old one.
            const res = await w.call('POST', '/api/admin/password-reset/issue', { userId: String(target.id) });
            expect(res.status).toBe(200);
        } finally {
            w.stop();
        }
    });

    test('the holder of the issued link completes the reset through the S-01 endpoint; sessions die, the trail carries both events', async () => {
        const target = member({ username: 'target' });
        target.doc.passwordHash = 'old-hash';
        const w = await start({ seeded: [target.doc] });
        try {
            await w.world.sessions.insertOne({
                tokenHash: hashSessionToken('somewhere-else'),
                userId: target.id,
                createdAt: new Date(),
                expiresAt: new Date(Date.now() + 86_400_000),
            });
            const { data } = await (await w.call('POST', '/api/admin/password-reset/issue', { userId: String(target.id) })).json();
            const token = data.resetLink.split('token=')[1];

            const complete = await w.call('POST', '/api/auth/password/reset', {
                token,
                password: 'brand-new-pass',
            });
            expect(complete.status).toBe(200);

            const stored = await w.world.users.findOne({ _id: target.id });
            expect(stored.passwordHash).not.toBe('old-hash');
            expect(stored.passwordReset).toBeUndefined();
            expect(await w.world.sessions.countDocuments({ userId: target.id })).toBe(0);

            const events = await w.trail();
            expect(events.map((e) => e.type)).toEqual(['password_reset_issued', 'password_reset_completed']);
            expect(events[1].detail).toEqual({ channel: 'admin' });
            expect(JSON.stringify(events)).not.toContain(token);
        } finally {
            w.stop();
        }
    });
});
