import { beforeEach, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import { ObjectId } from 'mongodb';
import { createFakeCollection } from '../../test/fakeCollection.js';
import { hashRecoveryCode } from '../../lib/totp.js';
import { encryptSecret } from '../../lib/totpCrypto.js';
import { hashSessionToken } from '../../lib/session.js';
import { resetTotpByUsername } from './resetTotpAccount.js';

// The break-glass path for an account that lost its authenticator and used
// up its recovery codes: run on the server, signs the account out
// everywhere, and leaves the same trace as an administrator reset — except
// for the channel and the absence of any IP.

beforeEach(() => {
    process.env.TOTP_SECRET_KEY = randomBytes(32).toString('base64');
});

test('resets an enrolled account, signs it out everywhere, records a CLI reset', async () => {
    const id = new ObjectId();
    const users = createFakeCollection([{
        _id: id, username: 'stranded_admin', role: 'admin', disabled: false, createdAt: 1, // stored normalised, as sign-up does
        totp: {
            enabled: true, ...encryptSecret(id, randomBytes(20)), boundAt: new Date(),
            recoveryCodeHashes: [],
        },
    }]);
    const sessions = createFakeCollection([1, 2].map((n) => ({
        tokenHash: hashSessionToken(`token-${n}`), userId: id, createdAt: new Date(), expiresAt: new Date(),
    })));
    const auditLogs = createFakeCollection();

    // What the operator types is normalised the same way sign-in does.
    const result = await resetTotpByUsername({ users, sessions, auditLogs }, '  STRANDED_ADMIN ');
    expect(result).toMatchObject({ ok: true, username: 'stranded_admin', sessionsDestroyed: 2 });

    expect(users.raw(id).totp).toBeUndefined();
    expect(await sessions.countDocuments({ userId: id })).toBe(0);

    const events = await auditLogs.find({}).toArray();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
        type: 'totp_reset', result: 'success', actorUserId: null, subjectUserId: id,
        ip: null, detail: { channel: 'cli' },
    });
});

test('R27: a passkey-only account resets too — passkeys cleared, sessions ended, same CLI audit event', async () => {
    const id = new ObjectId();
    const users = createFakeCollection([{
        _id: id, username: 'passkey_admin', role: 'admin', disabled: false, createdAt: 1,
        passkeys: [
            { id: 'cred-1', publicKey: 'pk-1', algorithm: 'ES256', counter: 0, name: 'phone', addedAt: 1, lastUsedAt: null },
            { id: 'cred-2', publicKey: 'pk-2', algorithm: 'ES256', counter: 4, name: 'laptop', addedAt: 2, lastUsedAt: 5 },
        ],
    }]);
    const sessions = createFakeCollection([{
        tokenHash: hashSessionToken('token-1'), userId: id, createdAt: new Date(), expiresAt: new Date(),
    }]);
    const auditLogs = createFakeCollection();

    const result = await resetTotpByUsername({ users, sessions, auditLogs }, 'passkey_admin');
    expect(result).toMatchObject({ ok: true, username: 'passkey_admin', sessionsDestroyed: 1 });
    expect(users.raw(id).passkeys).toBeUndefined();
    expect(users.raw(id).totp).toBeUndefined();
    expect(await sessions.countDocuments({ userId: id })).toBe(0);
    const events = await auditLogs.find({}).toArray();
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
        type: 'totp_reset', result: 'success', actorUserId: null, subjectUserId: id,
        ip: null, detail: { channel: 'cli' },
    });
    expect(Object.keys(events[0].detail)).toEqual(['channel']);
    expect(JSON.stringify(events[0])).not.toContain('cred-');
    expect(JSON.stringify(events[0])).not.toContain('pk-');
});

test('R27: an account with both an authenticator binding and passkeys loses both in one reset', async () => {
    const id = new ObjectId();
    const users = createFakeCollection([{
        _id: id, username: 'both', role: 'user', disabled: false, createdAt: 1,
        totp: {
            enabled: true, ...encryptSecret(id, randomBytes(20)), boundAt: new Date(),
            recoveryCodeHashes: [],
        },
        passkeys: [
            { id: 'cred-1', publicKey: 'pk-1', algorithm: 'ES256', counter: 0, name: 'phone', addedAt: 1, lastUsedAt: null },
        ],
    }]);
    const auditLogs = createFakeCollection();
    const result = await resetTotpByUsername({ users, sessions: createFakeCollection(), auditLogs }, 'both');
    expect(result.ok).toBe(true);
    expect(users.raw(id).totp).toBeUndefined();
    expect(users.raw(id).passkeys).toBeUndefined();
    const [event] = await auditLogs.find({}).toArray();
    expect(event).toMatchObject({ type: 'totp_reset', detail: { channel: 'cli' } });
});

test('nothing to reset or nobody by that name: no change, no trace', async () => {
    const plain = new ObjectId();
    const users = createFakeCollection([{ _id: plain, username: 'plain', role: 'user', createdAt: 1 }]);
    const sessions = createFakeCollection();
    const auditLogs = createFakeCollection();

    expect(await resetTotpByUsername({ users, sessions, auditLogs }, 'plain'))
        .toEqual({ ok: false, reason: 'not_enabled', username: 'plain', userId: plain });
    expect(await resetTotpByUsername({ users, sessions, auditLogs }, 'nobody'))
        .toEqual({ ok: false, reason: 'not_found', username: 'nobody' });
    expect(await auditLogs.countDocuments()).toBe(0);
});

test('an administrator reset and a CLI reset produce the same audit shape except the channel', async () => {
    const id = new ObjectId();
    const users = createFakeCollection([{
        _id: id, username: 'whoever', role: 'user', disabled: false, createdAt: 1,
        totp: { enabled: true, ...encryptSecret(id, randomBytes(20)), boundAt: new Date(), recoveryCodeHashes: [hashRecoveryCode('ABCDEFGHI0')] },
    }]);
    const auditLogs = createFakeCollection();
    await resetTotpByUsername({ users, sessions: createFakeCollection(), auditLogs }, 'whoever');
    const [event] = await auditLogs.find({}).toArray();
    expect(Object.keys(event).sort()).toEqual(
        ['_id', 'actorUserId', 'at', 'detail', 'expireAt', 'ip', 'result', 'subjectUserId', 'type'].sort(),
    );
    expect(event.expireAt.getTime() - event.at.getTime()).toBe(184 * 24 * 3600_000);
});
