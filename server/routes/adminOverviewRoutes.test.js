import { afterAll, beforeAll, beforeEach, expect, test } from 'bun:test';
import express from 'express';
import { ObjectId } from 'mongodb';
import { createAdminRouter } from './admin.js';
import { createFakeCollection } from '../test/fakeCollection.js';
import { buildAnnouncementDoc } from './announcements.js';
import { invalidateMailSettingsCache } from '../lib/mailSettings.js';

const MAIL_ENV_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'PUBLIC_ORIGIN'];
const savedMailEnv = {};
beforeAll(() => {
    for (const key of MAIL_ENV_KEYS) {
        savedMailEnv[key] = process.env[key];
        delete process.env[key];
    }
});
beforeEach(() => {
    for (const key of MAIL_ENV_KEYS) {
        delete process.env[key];
    }
    invalidateMailSettingsCache();
});
afterAll(() => {
    invalidateMailSettingsCache();
    for (const key of MAIL_ENV_KEYS) {
        if (savedMailEnv[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = savedMailEnv[key];
        }
    }
});

// The R24 read-only additions to the admin surface: A1's email status fields
// (DA-14 — the pending candidate enters the admin view masked, never whole)
// and the A10 overview aggregation (DA-15 — one endpoint, seven items, no
// snapshot, no audit event, any source failing fails the whole request).

const DAY_MS = 24 * 60 * 60 * 1000;

function adminId() {
    return new ObjectId('660f0000000000000000000a');
}

async function startWorld({ admin = { totp: true, consented: true } } = {}) {
    const bossId = adminId();
    const world = {
        users: createFakeCollection([{
            _id: bossId,
            username: 'chief',
            role: 'admin',
            disabled: false,
            createdAt: Date.now(),
            passwordHash: 'x',
            ...(admin.consented ? { privacy: { version: 'x', consentedAt: new Date() } } : {}),
            ...(admin.totp
                ? { totp: { enabled: true, secretEnc: 'x', iv: 'x', authTag: 'x', boundAt: new Date() } }
                : {}),
            ...(admin.passkeys ? { passkeys: admin.passkeys } : {}),
        }]),
        sessions: createFakeCollection(),
        configurations: createFakeCollection(),
        appSettings: createFakeCollection(),
        announcements: createFakeCollection(),
        auditLogs: createFakeCollection(),
    };
    const app = express();
    app.use(express.json());
    app.use('/api/admin', createAdminRouter({
        users: world.users,
        sessions: world.sessions,
        configurations: world.configurations,
        appSettings: world.appSettings,
        announcements: world.announcements,
        sse: { broadcast: () => {} },
        requireAuth: (req, res, next) => {
            if (req.headers['x-test-anon']) {
                res.status(401).json({ success: false, message: 'Authentication required' });
                return;
            }
            req.authUser = world.users.raw(bossId);
            req.user = { id: String(bossId), username: 'chief', role: req.headers['x-test-role'] || 'admin' };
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
    return { world, call, stop: () => server.close(), bossId };
}

test('A1 reports the email status in three states with the masked candidate only', async () => {
    const w = await startWorld();
    try {
        const verified = new ObjectId();
        const pending = new ObjectId();
        const changing = new ObjectId();
        const unbound = new ObjectId();
        await w.world.users.insertOne({
            _id: verified, username: 'verified', role: 'user', disabled: false,
            createdAt: Date.now(), email: { address: 'verified@example.com', verifiedAt: new Date() },
        });
        await w.world.users.insertOne({
            _id: pending, username: 'pending', role: 'user', disabled: false, createdAt: Date.now(),
            emailPending: { address: 'candidate@example.com', tokenHash: 'h', expiresAt: new Date(Date.now() + DAY_MS), requestedAt: new Date() },
        });
        await w.world.users.insertOne({
            _id: changing, username: 'changing', role: 'user', disabled: false, createdAt: Date.now(),
            email: { address: 'old@example.com', verifiedAt: new Date() },
            emailPending: { address: 'newer@example.com', tokenHash: 'h2', expiresAt: new Date(Date.now() + DAY_MS), requestedAt: new Date() },
        });
        await w.world.users.insertOne({
            _id: unbound, username: 'unbound', role: 'user', disabled: false, createdAt: Date.now(),
        });

        const res = await w.call('GET', '/api/admin/users');
        expect(res.status).toBe(200);
        const byName = Object.fromEntries((await res.json()).data.map((row) => [row.username, row]));
        expect(byName.verified).toMatchObject({
            emailMasked: 'v***@example.com', emailStatus: 'verified', emailPendingMasked: null,
        });
        expect(byName.pending).toMatchObject({
            emailMasked: null, emailStatus: 'pending', emailPendingMasked: 'c***@example.com',
        });
        // A change keeps the verified status; the candidate is not shown next
        // to an already verified address (the status column reads email first).
        expect(byName.changing).toMatchObject({
            emailMasked: 'o***@example.com', emailStatus: 'verified', emailPendingMasked: null,
        });
        expect(byName.unbound).toMatchObject({
            emailMasked: null, emailStatus: 'unbound', emailPendingMasked: null,
        });
        // No full address, no token, no timestamps of the candidate.
        const payload = JSON.stringify(byName);
        for (const secret of ['verified@example.com', 'candidate@example.com', 'newer@example.com', 'tokenHash']) {
            expect(payload).not.toContain(secret);
        }
    } finally {
        w.stop();
    }
});

test('A10 aggregates the seven overview items from live reads and writes no audit event', async () => {
    const w = await startWorld();
    try {
        const now = Date.now();
        await w.world.users.insertOne({
            _id: new ObjectId(), username: 'fresh', role: 'user', disabled: false, createdAt: now,
        });
        await w.world.users.insertOne({
            _id: new ObjectId(), username: 'older', role: 'user', disabled: false, createdAt: now - 8 * DAY_MS,
        });
        await w.world.appSettings.insertOne({
            _id: 'registration', registrationOpen: true, updatedAt: now - 1000, updatedBy: 'chief',
        });
        await w.world.announcements.insertOne(buildAnnouncementDoc(null, {
            text: 'Server maintenance on the 25th', link: null, level: 'important', offlineAt: null,
        }, now));
        for (let index = 0; index < 7; index += 1) {
            await w.world.auditLogs.insertOne({
                type: 'login_succeeded', at: new Date(now - index * 1000), expireAt: new Date(now + DAY_MS),
                result: 'success', actorUserId: index === 6 ? new ObjectId() : w.bossId, subjectUserId: w.bossId,
                ip: '203.0.113.7', detail: {},
            });
        }

        const res = await w.call('GET', '/api/admin/overview/summary');
        expect(res.status).toBe(200);
        const { data } = await res.json();
        expect(data.userCount).toBe(3); // chief + fresh + older
        expect(data.newUsers7d).toBe(2); // chief + fresh (older is 8 days back)
        expect(data.registration).toEqual({
            registrationOpen: true, source: 'admin', envDefault: false, updatedAt: now - 1000, updatedBy: 'chief',
        });
        expect(data.announcement).toEqual({
            revision: 1, text: 'Server maintenance on the 25th', link: null,
            level: 'important', publishedAt: now,
        });
        expect(data.mail).toEqual({
            configured: false, source: 'env', userVisible: false, missing: ['host', 'from', 'link_base'],
        });
        expect(data).not.toHaveProperty('mailReady');
        expect(data.templateCount).toBe(0);
        expect(data.publicTemplateCount).toBe(0);
        expect(data.selfTotp).toEqual({ enabled: true, passkeyCount: 0 });
        expect(data.recentAudit.total).toBe(7);
        expect(data.recentAudit.items).toHaveLength(5); // pageSize=5 semantics
        expect(data.recentAudit.items[0]).toMatchObject({
            type: 'login_succeeded', result: 'success', ip: '203.0.113.7',
            actor: { id: String(w.bossId), username: 'chief' }, anonymized: false,
        });
        // Nothing was written: the aggregation is read-only (DA-15).
        expect(await w.world.auditLogs.countDocuments({ type: { $ne: 'login_succeeded' } })).toBe(0);
    } finally {
        w.stop();
    }
});

test('A10 reads a withdrawn announcement as no announcement, and reflects the admin without two-factor', async () => {
    const w = await startWorld({ admin: { totp: false, consented: true } });
    try {
        const now = Date.now();
        await w.world.announcements.insertOne({
            ...buildAnnouncementDoc(null, { text: 'gone', link: null, level: 'normal', offlineAt: null }, now),
            status: 'withdrawn',
        });
        const { data } = await (await w.call('GET', '/api/admin/overview/summary')).json();
        expect(data.announcement).toBeNull();
        expect(data.selfTotp).toEqual({ enabled: false, passkeyCount: 0 });
        expect(data.registration.source).toBe('env'); // no admin write yet
    } finally {
        w.stop();
    }
});

test('R27: A10 selfTotp reports the admin\'s own passkey count alongside enabled', async () => {
    const keys = [
        { id: 'cred-1', publicKey: 'pk-1', algorithm: 'ES256', counter: 0, name: 'phone', addedAt: 1, lastUsedAt: null },
        { id: 'cred-2', publicKey: 'pk-2', algorithm: 'ES256', counter: 0, name: 'laptop', addedAt: 2, lastUsedAt: null },
    ];
    const passkeyOnly = await startWorld({ admin: { totp: false, consented: true, passkeys: keys } });
    try {
        const { data } = await (await passkeyOnly.call('GET', '/api/admin/overview/summary')).json();
        expect(data.selfTotp).toEqual({ enabled: false, passkeyCount: 2 });
        // Count only — no passkey details in the summary.
        const body = JSON.stringify(data);
        expect(body).not.toContain('pk-1');
        expect(body).not.toContain('cred-1');
    } finally {
        passkeyOnly.stop();
    }
    const both = await startWorld({ admin: { totp: true, consented: true, passkeys: [keys[0]] } });
    try {
        const { data } = await (await both.call('GET', '/api/admin/overview/summary')).json();
        expect(data.selfTotp).toEqual({ enabled: true, passkeyCount: 1 });
    } finally {
        both.stop();
    }
});

test('A10 sits behind the admin guards like every governance endpoint', async () => {
    const w = await startWorld();
    try {
        const anon = await w.call('GET', '/api/admin/overview/summary', undefined, { 'x-test-anon': '1' });
        expect(anon.status).toBe(401);
        const user = await w.call('GET', '/api/admin/overview/summary', undefined, { 'x-test-role': 'user' });
        expect(user.status).toBe(403);
    } finally {
        w.stop();
    }
});

test('A10 counts all templates and the public ones live (R25)', async () => {
    const w = await startWorld();
    try {
        await w.world.configurations.insertOne({ name: 'public', ownerId: w.bossId, isPublic: true, updatedAt: 1 });
        await w.world.configurations.insertOne({ name: 'private', ownerId: w.bossId, isPublic: false, updatedAt: 2 });
        await w.world.configurations.insertOne({ name: 'unset', ownerId: w.bossId, updatedAt: 3 });
        const { data } = await (await w.call('GET', '/api/admin/overview/summary')).json();
        expect(data.templateCount).toBe(3);
        expect(data.publicTemplateCount).toBe(1);
    } finally {
        w.stop();
    }
});

test('A10 reports the mail status from the env fallback and from an admin record (R25)', async () => {
    const w = await startWorld();
    try {
        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_FROM = 'noreply@example.com';
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.example';
        const envStatus = (await (await w.call('GET', '/api/admin/overview/summary')).json()).data.mail;
        expect(envStatus).toEqual({ configured: true, source: 'env', userVisible: false, missing: [] });

        await w.world.appSettings.insertOne({
            _id: 'mail_smtp', host: 'smtp.admin.example', port: 587, security: 'starttls',
            user: '', fromName: '', fromAddress: 'admin@example.com', linkBase: 'https://admin.example',
            updatedAt: 1, updatedBy: 'chief',
        });
        invalidateMailSettingsCache();
        const adminStatus = (await (await w.call('GET', '/api/admin/overview/summary')).json()).data.mail;
        expect(adminStatus).toEqual({ configured: true, source: 'admin', userVisible: false, missing: [] });
        // Still read-only: no audit event was written by either aggregation.
        expect(await w.world.auditLogs.countDocuments({})).toBe(0);
    } finally {
        w.stop();
    }
});
