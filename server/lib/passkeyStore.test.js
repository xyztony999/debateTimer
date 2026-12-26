import { describe, expect, test } from 'bun:test';
import { ObjectId } from 'mongodb';
import { createFakeCollection } from '../test/fakeCollection.js';
import {
    addPasskey,
    findByCredentialId,
    listPasskeys,
    MAX_PASSKEYS_PER_USER,
    normalizePasskeyName,
    passkeyCount,
    PASSKEY_NAME_MAX,
    PASSKEY_NAME_MIN,
    removePasskey,
    renamePasskey,
    touchPasskey,
} from './passkeyStore.js';

const userId = new ObjectId();
const otherId = new ObjectId();

function passkey(id, overrides = {}) {
    return {
        id,
        publicKey: `pk-${id}`,
        algorithm: 'ES256',
        counter: 0,
        name: `name-${id}`,
        addedAt: 1000,
        lastUsedAt: null,
        ...overrides,
    };
}

function usersWith(passkeys = [], extra = {}) {
    return createFakeCollection([{ _id: userId, username: 'alice', passkeys, ...extra }]);
}

describe('constants and name rule', () => {
    test('limits match the API contract', () => {
        expect(MAX_PASSKEYS_PER_USER).toBe(5);
        expect(PASSKEY_NAME_MIN).toBe(1);
        expect(PASSKEY_NAME_MAX).toBe(64);
    });

    test('names are trimmed, 1–64 characters, without control characters', () => {
        expect(normalizePasskeyName('  我的手机  ')).toBe('我的手机');
        expect(normalizePasskeyName('a')).toBe('a');
        expect(normalizePasskeyName('x'.repeat(64))).toBe('x'.repeat(64));
        expect(normalizePasskeyName(`  ${'x'.repeat(64)}  `)).toBe('x'.repeat(64));
        for (const bad of [
            '', '   ', '\t\n', 'x'.repeat(65), 'line\nbreak', 'tab\tname', 'nul\u0000byte', 'del\u007f',
            null, undefined, 42, {}, [],
        ]) {
            expect(normalizePasskeyName(bad)).toBeNull();
        }
    });
});

describe('read helpers', () => {
    test('passkeyCount handles missing / empty arrays', () => {
        expect(passkeyCount({})).toBe(0);
        expect(passkeyCount({ passkeys: [] })).toBe(0);
        expect(passkeyCount({ passkeys: [passkey('a')] })).toBe(1);
        expect(passkeyCount(null)).toBe(0);
    });

    test('listPasskeys sorts by addedAt ascending and projects exactly four keys', () => {
        const user = {
            passkeys: [
                passkey('late', { addedAt: 3000, lastUsedAt: 4000 }),
                passkey('early', { addedAt: 1000 }),
                passkey('mid', { addedAt: 2000, lastUsedAt: 2500 }),
            ],
        };
        const list = listPasskeys(user);
        expect(list.limit).toBe(5);
        expect(list.passkeys.map((p) => p.id)).toEqual(['early', 'mid', 'late']);
        for (const item of list.passkeys) {
            expect(Object.keys(item).sort()).toEqual(['addedAt', 'id', 'lastUsedAt', 'name']);
        }
        expect(list.passkeys[0].lastUsedAt).toBeNull();
        expect(list.passkeys[2].lastUsedAt).toBe(4000);
        // Public key, algorithm and counter never appear.
        expect(JSON.stringify(list)).not.toContain('pk-');
        expect(JSON.stringify(list)).not.toContain('algorithm');
        expect(JSON.stringify(list)).not.toContain('counter');
        expect(listPasskeys({}).passkeys).toEqual([]);
        expect(listPasskeys(null)).toEqual({ limit: 5, passkeys: [] });
    });

    test('findByCredentialId returns the account document plus the matching passkey', async () => {
        const users = createFakeCollection([
            { _id: otherId, username: 'bob', passkeys: [passkey('other-cred')] },
            { _id: userId, username: 'alice', privacy: { version: 'x' }, passkeys: [passkey('a'), passkey('b')] },
        ]);
        const found = await findByCredentialId(users, 'b');
        expect(String(found._id)).toBe(String(userId));
        expect(found.username).toBe('alice');
        expect(found.passkey).toEqual(passkey('b'));
        expect(found.passkeys).toHaveLength(2);
        expect(await findByCredentialId(users, 'missing')).toBeNull();
        expect(await findByCredentialId(users, '')).toBeNull();
        expect(await findByCredentialId(users, null)).toBeNull();
        expect(await findByCredentialId(users, 42)).toBeNull();
    });
});

describe('writes are conditional and return modified counts', () => {
    test('addPasskey pushes the seven-field entry while below five', async () => {
        const users = usersWith([passkey('a')]);
        const entry = {
            id: 'new', publicKey: 'pk-new', algorithm: 'ES256', counter: 0,
            name: 'phone', addedAt: 5000, lastUsedAt: null,
        };
        expect(await addPasskey(users, userId, entry)).toBe(1);
        const stored = users.raw(userId).passkeys;
        expect(stored).toHaveLength(2);
        expect(stored[1]).toEqual(entry);
        expect(Object.keys(stored[1]).sort()).toEqual(
            ['addedAt', 'algorithm', 'counter', 'id', 'lastUsedAt', 'name', 'publicKey'],
        );
    });

    test('addPasskey creates the array when the account has no passkeys field', async () => {
        const users = createFakeCollection([{ _id: userId, username: 'new' }]);
        expect(await addPasskey(users, userId, passkey('first'))).toBe(1);
        expect(users.raw(userId).passkeys).toHaveLength(1);
    });

    test('addPasskey refuses at five (conditional on the array size)', async () => {
        const full = ['1', '2', '3', '4', '5'].map((id) => passkey(id));
        const users = usersWith(full);
        expect(await addPasskey(users, userId, passkey('sixth'))).toBe(0);
        expect(users.raw(userId).passkeys).toHaveLength(5);
        expect(users.raw(userId).passkeys.map((p) => p.id)).toEqual(['1', '2', '3', '4', '5']);
        // Unknown account: nothing written.
        expect(await addPasskey(users, new ObjectId(), passkey('x'))).toBe(0);
    });

    test('renamePasskey changes only the name of the matching credential', async () => {
        const users = usersWith([passkey('a'), passkey('b')]);
        expect(await renamePasskey(users, userId, 'b', '新名字')).toBe(1);
        expect(users.raw(userId).passkeys[1]).toEqual(passkey('b', { name: '新名字' }));
        expect(users.raw(userId).passkeys[0]).toEqual(passkey('a'));
        expect(await renamePasskey(users, userId, 'missing', 'x')).toBe(0);
        // Another account's credential id is never touched.
        expect(await renamePasskey(users, otherId, 'a', 'x')).toBe(0);
        expect(users.raw(userId).passkeys[0].name).toBe('name-a');
    });

    test('removePasskey pulls only the named credential; the last removal leaves an empty array', async () => {
        const users = usersWith([passkey('a'), passkey('b')]);
        expect(await removePasskey(users, userId, 'a')).toBe(1);
        expect(users.raw(userId).passkeys).toEqual([passkey('b')]);
        expect(await removePasskey(users, userId, 'a')).toBe(0);
        expect(await removePasskey(users, otherId, 'b')).toBe(0);
        expect(await removePasskey(users, userId, 'b')).toBe(1);
        expect(users.raw(userId).passkeys).toEqual([]);
    });

    test('touchPasskey updates counter and lastUsedAt only with the preread counter', async () => {
        const users = usersWith([
            passkey('a', { counter: 0 }),
            passkey('b', { counter: 5 }),
        ]);
        expect(await touchPasskey(users, userId, 'b', 5, 6, 9000)).toBe(1);
        expect(users.raw(userId).passkeys[1].counter).toBe(6);
        expect(users.raw(userId).passkeys[1].lastUsedAt).toBe(9000);
        expect(users.raw(userId).passkeys[0]).toEqual(passkey('a', { counter: 0 }));

        // Stale expected counter (a concurrent request already advanced it): no write.
        expect(await touchPasskey(users, userId, 'b', 5, 6, 9100)).toBe(0);
        expect(users.raw(userId).passkeys[1].lastUsedAt).toBe(9000);
        // Unknown id / wrong account: no write.
        expect(await touchPasskey(users, userId, 'zzz', 0, 1, 9000)).toBe(0);
        expect(await touchPasskey(users, otherId, 'b', 6, 7, 9000)).toBe(0);
        // Both-zero platform passkey: counter 0 → 0 still records lastUsedAt.
        expect(await touchPasskey(users, userId, 'a', 0, 0, 9200)).toBe(1);
        expect(users.raw(userId).passkeys[0].lastUsedAt).toBe(9200);
        expect(users.raw(userId).passkeys[0].counter).toBe(0);
    });

    test('the $elemMatch filter keeps id and counter predicates on the same element', async () => {
        // Two credentials where one has the requested id and the OTHER has the
        // requested counter: the update must not happen at all.
        const users = usersWith([
            passkey('a', { counter: 0 }),
            passkey('b', { counter: 7 }),
        ]);
        expect(await touchPasskey(users, userId, 'a', 7, 8, 1234)).toBe(0);
        expect(users.raw(userId).passkeys).toEqual([
            passkey('a', { counter: 0 }),
            passkey('b', { counter: 7 }),
        ]);
    });
});
