import { beforeAll, expect, test } from 'bun:test';
import express from 'express';
import { ObjectId } from 'mongodb';
import { createFakeCollection } from '../test/fakeCollection.js';
import { createEnforceGates } from '../lib/authGates.js';
import { PRIVACY_NOTICE_VERSION } from '../lib/privacyNotices.js';
import {
    ANNOUNCE_DOC_ID,
    ANNOUNCE_TEXT_MAX_LENGTH,
    createAnnouncementsRouter,
} from './announcements.js';

// The announcement surface (R21, module P-05): who may read or write, the
// field rules, the single-document replace semantics, the withdrawn
// idempotency and the three audit events. Auth is simulated with an x-user
// header; the REAL post-login gate middleware is mounted so the test also
// proves the announcement paths are not exempt (DA-4).

const T0 = Date.UTC(2026, 11, 1); // 2026-12-01T00:00:00Z

const consented = { version: PRIVACY_NOTICE_VERSION, consentedAt: new Date(T0) };
const adminId = new ObjectId();
const gatedAdminId = new ObjectId(); // owes privacy_consent → 403 GATE_REQUIRED
const memberId = new ObjectId();

let world;
let server;
let base;

function noticeDoc(overrides = {}) {
    return {
        _id: ANNOUNCE_DOC_ID,
        revision: 1,
        text: 'Server maintenance Dec 25, 8-10 PM. / 12 月 25 日 20:00-22:00 维护。',
        link: null,
        level: 'normal',
        publishedAt: T0,
        updatedAt: T0,
        offlineAt: null,
        status: 'active',
        withdrawnAt: null,
        ...overrides,
    };
}

// Fresh collection state per test: announcements start from the given seed
// (or empty), the audit log starts empty.
function reset(seedDoc = null) {
    world.announcements.docs.clear();
    if (seedDoc) {
        world.announcements.insert(seedDoc);
    }
    world.auditLogs.docs.clear();
}

function stored() {
    return world.announcements.raw(ANNOUNCE_DOC_ID);
}

async function events(type) {
    return world.auditLogs.find(type ? { type } : {}).toArray();
}

// A raw audit event as buildAuditEvent would store it (Date `at`, whitelisted
// detail); used to seed lastAction scenarios.
function announceEvent({ type, at, actor = adminId, detail = {} }) {
    return {
        type,
        at: new Date(at),
        expireAt: new Date(at + 184 * 86400_000),
        result: 'success',
        actorUserId: actor,
        subjectUserId: null,
        ip: null,
        detail,
    };
}

beforeAll(async () => {
    world = {
        users: createFakeCollection([
            { _id: adminId, username: 'chief', role: 'admin', privacy: consented, totp: { enabled: true } },
            { _id: gatedAdminId, username: 'newcomer', role: 'admin' },
            { _id: memberId, username: 'timer', role: 'user', privacy: consented },
        ]),
        announcements: createFakeCollection(),
        auditLogs: createFakeCollection(),
    };
    const load = (req) => {
        const id = req.headers['x-user'];
        const doc = id ? world.users.raw(id) : null;
        if (!doc) {
            return false;
        }
        req.authUser = doc;
        req.user = { id: String(doc._id), username: doc.username, role: doc.role };
        return true;
    };
    const requireAuth = (req, res, next) => (load(req) ? next() : res.status(401).json({ success: false, message: 'Authentication required' }));
    const requireAdmin = (req, res, next) => (req.user.role === 'admin' ? next() : res.status(403).json({ success: false, message: 'Admin access required' }));

    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
        load(req);
        next();
    });
    // Same mounting order as server/index.js: gates run BEFORE the router,
    // and none of the announcement paths is on the exemption list.
    app.use('/api', createEnforceGates({ totpReady: () => true }));
    app.use('/api/announce', createAnnouncementsRouter({
        announcements: world.announcements,
        requireAuth,
        requireAdmin,
        auditLogs: world.auditLogs,
        users: world.users,
    }));
    server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    base = `http://127.0.0.1:${server.address().port}`;
});

async function get(path, user) {
    const res = await fetch(`${base}/api/announce${path}`, { headers: user ? { 'x-user': user } : {} });
    return { status: res.status, body: await res.json() };
}

async function post(path, body, user) {
    const res = await fetch(`${base}/api/announce${path}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(user ? { 'x-user': user } : {}) },
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, body: await res.json() };
}

const ADMIN = String(adminId);
const GATED_ADMIN = String(gatedAdminId);
const MEMBER = String(memberId);

// ---------------------------------------------------------------- ANN-CURRENT

test('current refuses anonymous callers', async () => {
    reset();
    const { status, body } = await get('/announcement/current');
    expect(status).toBe(401);
    expect(body.message).toBe('Authentication required');
});

test('the announcement paths are NOT gate-exempt: a session that owes a step gets 403 GATE_REQUIRED', async () => {
    reset();
    const read = await get('/announcement/current', GATED_ADMIN);
    expect(read.status).toBe(403);
    expect(read.body.code).toBe('GATE_REQUIRED');
    expect(read.body.gates).toContain('privacy_consent');
    expect(read.body.message).toBe('Additional steps are required before continuing');
    const write = await post('/announcement/publish', { text: 'x', level: 'normal' }, GATED_ADMIN);
    expect(write.status).toBe(403);
    expect(write.body.code).toBe('GATE_REQUIRED');
    expect((await events()).length).toBe(0);
});

test('current returns null when nothing was ever published', async () => {
    reset();
    const { status, body } = await get('/announcement/current', MEMBER);
    expect(status).toBe(200);
    expect(body).toEqual({ success: true, data: { announcement: null } });
});

test('current hides withdrawn notices and treats an expired offlineAt as none', async () => {
    reset(noticeDoc({ status: 'withdrawn', withdrawnAt: T0 }));
    expect((await get('/announcement/current', MEMBER)).body.data.announcement).toBeNull();

    reset(noticeDoc({ offlineAt: T0 - 1000 })); // active but its window has passed
    expect((await get('/announcement/current', MEMBER)).body.data.announcement).toBeNull();
});

test('current gives every signed-in account the banner view only — no admin fields, no _id', async () => {
    reset(noticeDoc({ revision: 3, link: 'https://example.com/status', level: 'important' }));
    const { status, body } = await get('/announcement/current', MEMBER);
    expect(status).toBe(200);
    expect(body.data.announcement).toEqual({
        revision: 3,
        text: noticeDoc().text,
        link: 'https://example.com/status',
        level: 'important',
        publishedAt: T0,
    });
    expect(Object.keys(body.data.announcement).sort()).toEqual([
        'level', 'link', 'publishedAt', 'revision', 'text',
    ]);
});

// ----------------------------------------------------------------- ANN-DETAIL

test('detail is for signed-in administrators only', async () => {
    reset();
    expect((await get('/announcement/detail')).status).toBe(401);
    expect((await get('/announcement/detail', MEMBER)).status).toBe(403);
    expect((await get('/announcement/detail', MEMBER)).body.message).toBe('Admin access required');
});

test('detail returns the full document plus the derived auto-offline hint', async () => {
    reset();
    expect((await get('/announcement/detail', ADMIN)).body).toEqual({
        success: true,
        data: { announcement: null, lastAction: null },
    });

    reset(noticeDoc({ revision: 5, offlineAt: Date.now() + 60_000 }));
    const upcoming = await get('/announcement/detail', ADMIN);
    expect(upcoming.status).toBe(200);
    expect(upcoming.body.data.announcement).toMatchObject({
        revision: 5,
        status: 'active',
        withdrawnAt: null,
        autoOfflinePassed: false,
    });
    expect(Object.keys(upcoming.body.data.announcement).sort()).toEqual([
        'autoOfflinePassed', 'level', 'link', 'offlineAt', 'publishedAt', 'revision',
        'status', 'text', 'updatedAt', 'withdrawnAt',
    ]);

    reset(noticeDoc({ offlineAt: T0 - 1000 }));
    expect((await get('/announcement/detail', ADMIN)).body.data.announcement.autoOfflinePassed).toBe(true);

    reset(noticeDoc({ status: 'withdrawn', withdrawnAt: T0, offlineAt: T0 - 1000 }));
    const withdrawn = await get('/announcement/detail', ADMIN);
    expect(withdrawn.body.data.announcement).toMatchObject({ status: 'withdrawn', autoOfflinePassed: false });
});

// ------------------------------------------------- ANN-DETAIL: lastAction (W3)

test('detail reports the most recent announcement event as lastAction', async () => {
    reset(noticeDoc());
    world.auditLogs.insert(announceEvent({ type: 'announce_published', at: T0 }));
    const { status, body } = await get('/announcement/detail', ADMIN);
    expect(status).toBe(200);
    expect(body.data.lastAction).toEqual({
        action: 'announce_published',
        actor: 'chief', // resolved from the users collection at read time
        at: T0,
    });
});

test('lastAction picks the newest of the three event types', async () => {
    reset(noticeDoc());
    world.auditLogs.insert(announceEvent({ type: 'announce_published', at: T0, detail: { level: 'normal', hasLink: false, textLength: 5, hasOfflineAt: false } }));
    world.auditLogs.insert(announceEvent({ type: 'announce_withdrawn', at: T0 + 1000 }));
    world.auditLogs.insert(announceEvent({ type: 'announce_updated', at: T0 + 2000, detail: { level: 'important', hasLink: true, textLength: 7, hasOfflineAt: false } }));
    const { body } = await get('/announcement/detail', ADMIN);
    expect(body.data.lastAction).toEqual({ action: 'announce_updated', actor: 'chief', at: T0 + 2000 });

    // The document itself never stores an operator — the doc is untouched
    // (no extra fields on `current`), the line is read-side only.
    expect(Object.keys(stored()).sort()).toEqual([
        '_id', 'level', 'link', 'offlineAt', 'publishedAt', 'revision',
        'status', 'text', 'updatedAt', 'withdrawnAt',
    ]);
});

test('lastAction is null when no announcement event exists, even with a document', async () => {
    reset(noticeDoc());
    // An unrelated audit event does not count (the 184-day retention may have
    // cleaned every announcement event away — same observable result).
    world.auditLogs.insert(announceEvent({ type: 'user_created', at: T0 + 5000 }));
    const { body } = await get('/announcement/detail', ADMIN);
    expect(body.data.announcement).not.toBeNull();
    expect(body.data.lastAction).toBeNull();
});

test('a deleted acting account reads back as lastAction.actor null (scrubbed)', async () => {
    reset(noticeDoc());
    // scrubUserAuditLogs nulls actorUserId on the events a deleted account
    // performed; the same applies to an id that is no longer in `users`.
    world.auditLogs.insert(announceEvent({ type: 'announce_updated', at: T0 + 1000, actor: null }));
    world.auditLogs.insert(announceEvent({ type: 'announce_published', at: T0, actor: new ObjectId() }));
    const { body } = await get('/announcement/detail', ADMIN);
    // The newest event (the updated one) wins, and its scrubbed actor is null.
    expect(body.data.lastAction).toEqual({ action: 'announce_updated', actor: null, at: T0 + 1000 });
});

// ---------------------------------------------------------------- ANN-PUBLISH

test('publish is for signed-in administrators only', async () => {
    reset();
    expect((await post('/announcement/publish', { text: 'x', level: 'normal' })).status).toBe(401);
    const memberTry = await post('/announcement/publish', { text: 'x', level: 'normal' }, MEMBER);
    expect(memberTry.status).toBe(403);
    expect(memberTry.body.message).toBe('Admin access required');
    expect(world.announcements.docs.size).toBe(0);
});

test('publish enforces the field rules and writes nothing on a rejected body', async () => {
    reset();
    const cases = [
        [{}, 'Invalid announcement text'],
        [{ text: '   ', level: 'normal' }, 'Invalid announcement text'],
        [{ text: 'a'.repeat(ANNOUNCE_TEXT_MAX_LENGTH + 1), level: 'normal' }, 'Invalid announcement text'],
        [{ text: 42, level: 'normal' }, 'Invalid announcement text'],
        [{ text: 'hi' }, 'Invalid announcement level'],
        [{ text: 'hi', level: 'critical' }, 'Invalid announcement level'],
        [{ text: 'hi', level: 'normal', link: 'example.com/page' }, 'Invalid announcement link'],
        [{ text: 'hi', level: 'normal', link: 'ftp://example.com/page' }, 'Invalid announcement link'],
        [{ text: 'hi', level: 'normal', link: 'javascript:alert(1)' }, 'Invalid announcement link'],
        [{ text: 'hi', level: 'normal', offlineAt: T0 }, 'offlineAt must be a future timestamp'],
        [{ text: 'hi', level: 'normal', offlineAt: Date.now() + 1.5 }, 'offlineAt must be a future timestamp'],
        [{ text: 'hi', level: 'normal', offlineAt: 'soon' }, 'offlineAt must be a future timestamp'],
    ];
    for (const [body, message] of cases) {
        const attempt = await post('/announcement/publish', body, ADMIN);
        expect(attempt.status).toBe(400);
        expect(attempt.body.message).toBe(message);
    }
    expect(world.announcements.docs.size).toBe(0);
    expect((await events()).length).toBe(0);
});

test('the first publish stores document "current" with revision 1 and returns the admin view', async () => {
    reset();
    const offlineAt = Date.now() + 60_000;
    const { status, body } = await post('/announcement/publish', {
        text: '  Fresh notice with a typo fix.  ',
        level: 'important',
        link: 'https://example.com/status',
        offlineAt,
    }, ADMIN);
    expect(status).toBe(200);
    expect(body.data.announcement).toEqual({
        revision: 1,
        text: 'Fresh notice with a typo fix.',
        link: 'https://example.com/status',
        level: 'important',
        publishedAt: expect.any(Number),
        updatedAt: expect.any(Number),
        offlineAt,
        status: 'active',
        withdrawnAt: null,
        autoOfflinePassed: false,
    });
    expect(body.data.announcement.updatedAt).toBe(body.data.announcement.publishedAt);

    const doc = stored();
    expect(doc._id).toBe('current');
    expect(doc.revision).toBe(1);
    expect(doc.text).toBe('Fresh notice with a typo fix.'); // stored trimmed
    expect(doc.status).toBe('active');
    expect(doc.withdrawnAt).toBeNull();
    expect(world.announcements.docs.size).toBe(1);
});

test('publish replaces whatever exists — withdrawn included — and increments the revision', async () => {
    reset(noticeDoc({ revision: 7, status: 'withdrawn', withdrawnAt: T0, link: 'https://old.example.com', offlineAt: T0 + 60_000 }));
    const { status, body } = await post('/announcement/publish', { text: 'Fresh start', level: 'normal' }, ADMIN);
    expect(status).toBe(200);
    expect(body.data.announcement.revision).toBe(8);
    expect(body.data.announcement.status).toBe('active');
    expect(body.data.announcement.withdrawnAt).toBeNull();
    expect(body.data.announcement.link).toBeNull();
    expect(body.data.announcement.offlineAt).toBeNull();

    const doc = stored();
    expect(doc.revision).toBe(8);
    expect(doc.status).toBe('active');
    expect(doc.withdrawnAt).toBeNull();
    expect(doc.publishedAt).toBe(doc.updatedAt);
    expect(doc.publishedAt).toBeGreaterThan(T0);
    expect(world.announcements.docs.size).toBe(1); // still exactly one document
});

test('publish writes one announce_published event: summary only, admin as actor, IP with consent', async () => {
    reset();
    await post('/announcement/publish', {
        text: 'Hello there',
        level: 'important',
        link: 'https://example.com/a',
        offlineAt: Date.now() + 60_000,
    }, ADMIN);
    const published = await events('announce_published');
    expect(published).toHaveLength(1);
    const event = published[0];
    expect(event.type).toBe('announce_published');
    expect(event.result).toBe('success');
    expect(String(event.actorUserId)).toBe(ADMIN);
    expect(event.subjectUserId).toBeNull();
    expect(event.ip).not.toBeNull(); // the acting admin confirmed the current notice
    expect(event.detail).toEqual({ level: 'important', hasLink: true, textLength: 11, hasOfflineAt: true });

    // A publish without link / offlineAt records the false flags.
    await post('/announcement/publish', { text: 'Bare', level: 'normal' }, ADMIN);
    const second = (await events('announce_published'))[1];
    expect(second.detail).toEqual({ level: 'normal', hasLink: false, textLength: 4, hasOfflineAt: false });
});

test('a failed audit write fails the publish request (audit failure = request failure)', async () => {
    reset();
    const original = world.auditLogs.insertOne;
    world.auditLogs.insertOne = async () => {
        throw new Error('audit down');
    };
    try {
        const attempt = await post('/announcement/publish', { text: 'x', level: 'normal' }, ADMIN);
        expect(attempt.status).toBe(500);
        expect(attempt.body.message).toBe('audit down');
        expect((await events()).length).toBe(0);
    } finally {
        world.auditLogs.insertOne = original;
    }
    // Retrying after the recorder is back produces the event (a repeated
    // publish intentionally creates a new revision — no deduplication).
    const retry = await post('/announcement/publish', { text: 'x', level: 'normal' }, ADMIN);
    expect(retry.status).toBe(200);
    expect((await events('announce_published')).length).toBe(1);
});

// ----------------------------------------------------------------- ANN-UPDATE

test('update is for signed-in administrators only', async () => {
    reset(noticeDoc());
    expect((await post('/announcement/update', { text: 'x' })).status).toBe(401);
    expect((await post('/announcement/update', { text: 'x' }, MEMBER)).status).toBe(403);
});

test('update needs a document and refuses withdrawn ones', async () => {
    reset();
    const missing = await post('/announcement/update', { text: 'x' }, ADMIN);
    expect(missing.status).toBe(404);
    expect(missing.body.message).toBe('No announcement');

    reset(noticeDoc({ status: 'withdrawn', withdrawnAt: T0 }));
    const withdrawn = await post('/announcement/update', { text: 'x' }, ADMIN);
    expect(withdrawn.status).toBe(409);
    expect(withdrawn.body.message).toBe('Announcement withdrawn');
    expect((await events()).length).toBe(0);
});

test('update refuses a body without any recognisable field — explicit nulls count', async () => {
    const seed = noticeDoc({ revision: 2 });
    reset(seed);
    for (const body of [{}, { revision: 99, status: 'active', owner: 'me' }]) {
        const attempt = await post('/announcement/update', body, ADMIN);
        expect(attempt.status).toBe(400);
        expect(attempt.body.message).toBe('No fields to update');
    }
    expect(stored()).toEqual(seed); // untouched
    expect((await events()).length).toBe(0);

    reset(noticeDoc());
    const clearing = await post('/announcement/update', { link: null }, ADMIN);
    expect(clearing.status).toBe(200); // an explicit null IS a change request
});

test('update validates the fields it is given', async () => {
    reset(noticeDoc());
    const cases = [
        [{ text: '   ' }, 'Invalid announcement text'],
        [{ text: 7 }, 'Invalid announcement text'],
        [{ level: 'urgent' }, 'Invalid announcement level'],
        [{ link: 'example.com' }, 'Invalid announcement link'],
        [{ offlineAt: T0 }, 'offlineAt must be a future timestamp'],
    ];
    for (const [body, message] of cases) {
        const attempt = await post('/announcement/update', body, ADMIN);
        expect(attempt.status).toBe(400);
        expect(attempt.body.message).toBe(message);
    }
    expect((await events()).length).toBe(0);
});

test('update changes only what was provided; revision and publishedAt stay put', async () => {
    reset(noticeDoc({ revision: 2 }));
    const { status, body } = await post('/announcement/update', { text: 'New text', level: 'important' }, ADMIN);
    expect(status).toBe(200);
    expect(body.data.announcement).toMatchObject({
        revision: 2,
        text: 'New text',
        level: 'important',
        link: null,
        offlineAt: null,
        status: 'active',
        publishedAt: T0,
        autoOfflinePassed: false,
    });
    expect(body.data.announcement.updatedAt).toBeGreaterThan(T0);

    const doc = stored();
    expect(doc.revision).toBe(2);
    expect(doc.publishedAt).toBe(T0);
    expect(doc.updatedAt).toBeGreaterThan(T0);

    const updated = (await events('announce_updated'))[0];
    expect(updated.type).toBe('announce_updated');
    expect(String(updated.actorUserId)).toBe(ADMIN);
    expect(updated.subjectUserId).toBeNull();
    expect(updated.detail).toEqual({ level: 'important', hasLink: false, textLength: 8, hasOfflineAt: false });
});

test('update: explicit null clears link and offlineAt, a value sets them', async () => {
    reset(noticeDoc({ revision: 2, link: 'https://example.com/old', offlineAt: Date.now() + 60_000 }));
    const cleared = await post('/announcement/update', { link: null, offlineAt: null }, ADMIN);
    expect(cleared.status).toBe(200);
    expect(stored().link).toBeNull();
    expect(stored().offlineAt).toBeNull();
    expect(stored().revision).toBe(2);

    const set = await post('/announcement/update', { link: 'https://example.com/new' }, ADMIN);
    expect(set.status).toBe(200);
    expect(stored().link).toBe('https://example.com/new');
    expect(stored().offlineAt).toBeNull();
    expect(stored().revision).toBe(2);
});

test('update can revive an auto-offlined notice by moving offlineAt to the future, without a re-notify', async () => {
    reset(noticeDoc({ revision: 5, offlineAt: T0 - 1000 }));
    expect((await get('/announcement/current', MEMBER)).body.data.announcement).toBeNull();

    const offlineAt = Date.now() + 60_000;
    const { status, body } = await post('/announcement/update', { offlineAt }, ADMIN);
    expect(status).toBe(200);
    expect(body.data.announcement.revision).toBe(5); // revision untouched → no re-notify
    expect(body.data.announcement.offlineAt).toBe(offlineAt);
    expect(body.data.announcement.autoOfflinePassed).toBe(false);
    expect((await get('/announcement/current', MEMBER)).body.data.announcement.revision).toBe(5);

    const updated = (await events('announce_updated'))[0];
    expect(updated.detail).toEqual({
        level: 'normal',
        hasLink: false,
        textLength: noticeDoc().text.length,
        hasOfflineAt: true,
    });
});

// --------------------------------------------------------------- ANN-WITHDRAW

test('withdraw is for signed-in administrators only', async () => {
    reset(noticeDoc());
    expect((await post('/announcement/withdraw', undefined)).status).toBe(401);
    expect((await post('/announcement/withdraw', undefined, MEMBER)).status).toBe(403);
});

test('withdraw needs a document', async () => {
    reset();
    const attempt = await post('/announcement/withdraw', undefined, ADMIN);
    expect(attempt.status).toBe(404);
    expect(attempt.body.message).toBe('No announcement');
    expect((await events()).length).toBe(0);
});

test('withdraw marks the notice withdrawn and writes exactly one event', async () => {
    reset(noticeDoc({ revision: 4 }));
    const { status, body } = await post('/announcement/withdraw', undefined, ADMIN);
    expect(status).toBe(200);
    expect(body.data.withdrawn).toBe(true);
    expect(body.data.announcement.status).toBe('withdrawn');
    expect(body.data.announcement.withdrawnAt).toBeGreaterThan(T0);

    const doc = stored();
    expect(doc.status).toBe('withdrawn');
    expect(doc.withdrawnAt).toBeGreaterThan(T0);
    expect(doc.revision).toBe(4);
    // The banner view immediately reports no announcement.
    expect((await get('/announcement/current', MEMBER)).body.data.announcement).toBeNull();

    const withdrawn = await events('announce_withdrawn');
    expect(withdrawn).toHaveLength(1);
    expect(withdrawn[0].type).toBe('announce_withdrawn');
    expect(withdrawn[0].result).toBe('success');
    expect(String(withdrawn[0].actorUserId)).toBe(ADMIN);
    expect(withdrawn[0].subjectUserId).toBeNull();
    expect(withdrawn[0].detail).toEqual({});
});

test('a repeated withdraw succeeds with withdrawn:false and writes no further event', async () => {
    reset(noticeDoc());
    const first = await post('/announcement/withdraw', undefined, ADMIN);
    expect(first.body.data.withdrawn).toBe(true);
    const withdrawnAt = stored().withdrawnAt;
    const totalAfterFirst = (await events()).length;

    const second = await post('/announcement/withdraw', undefined, ADMIN);
    expect(second.status).toBe(200);
    expect(second.body.data.withdrawn).toBe(false);
    expect(second.body.data.announcement.status).toBe('withdrawn');
    expect(second.body.data.announcement.withdrawnAt).toBe(withdrawnAt); // untouched
    expect(stored().withdrawnAt).toBe(withdrawnAt);
    expect((await events()).length).toBe(totalAfterFirst); // idempotent replay: no event
    expect((await events('announce_withdrawn')).length).toBe(1);
});
