/**
 * Database side of passkeys (R27, module S-01-08, D287/D288/D294/D295/D316).
 *
 * Credentials live embedded in the account document as `users.passkeys[]` —
 * at most five per account, each with exactly seven fields:
 *   id          credential id, base64url, stored verbatim (not a secret), unique
 *               across ALL accounts through the multikey partial unique index
 *               `{ 'passkeys.id': 1 }` (partialFilterExpression on existence,
 *               created in server/index.js);
 *   publicKey   base64url SPKI public key — never leaves the server;
 *   algorithm   'ES256' | 'RS256';
 *   counter     signature counter, updated on every successful verification;
 *   name        user-given name, trimmed 1–64 chars, no control characters;
 *   addedAt     epoch-ms number;
 *   lastUsedAt  epoch-ms number or null (never used since adding).
 *
 * Both timestamps are plain numbers, so backup/restore needs no date revival
 * and the field names avoid the `*Id` suffix the backup reviver converts.
 * Every write is one conditional update scoped by the account `_id`; the
 * return value is the modified count so callers can turn a concurrent miss
 * into the documented failure (never a silent success).
 */

export const MAX_PASSKEYS_PER_USER = 5;
export const PASSKEY_NAME_MIN = 1;
export const PASSKEY_NAME_MAX = 64;
// eslint-disable-next-line no-control-regex
const CONTROL_CHARS_RE = /[\u0000-\u001F\u007F]/;

/** Trimmed 1–64 character name without control characters, or null. */
export function normalizePasskeyName(value) {
    if (typeof value !== 'string') {
        return null;
    }
    const name = value.trim();
    if (name.length < PASSKEY_NAME_MIN || name.length > PASSKEY_NAME_MAX || CONTROL_CHARS_RE.test(name)) {
        return null;
    }
    return name;
}

export function passkeyCount(userDoc) {
    return Array.isArray(userDoc?.passkeys) ? userDoc.passkeys.length : 0;
}

/**
 * The account's passkeys as the API returns them: ordered by addedAt
 * ascending, each item projected to exactly `{ id, name, addedAt, lastUsedAt }`
 * (public key, algorithm and counter never appear in a response).
 */
export function listPasskeys(userDoc) {
    const items = Array.isArray(userDoc?.passkeys) ? [...userDoc.passkeys] : [];
    items.sort((left, right) => (left?.addedAt ?? 0) - (right?.addedAt ?? 0));
    return {
        limit: MAX_PASSKEYS_PER_USER,
        passkeys: items.map((passkey) => ({
            id: passkey.id,
            name: passkey.name,
            addedAt: passkey.addedAt,
            lastUsedAt: passkey.lastUsedAt ?? null,
        })),
    };
}

/**
 * Locates the account owning a credential id (index seek on passkeys.id).
 * Returns the account document with the matching entry under `passkey`, or
 * null. Used by passwordless login (the only lookup that does not know the
 * account) and by registration's occupancy pre-check.
 */
export async function findByCredentialId(users, id) {
    if (typeof id !== 'string' || id.length === 0) {
        return null;
    }
    const user = await users.findOne({ 'passkeys.id': id });
    if (!user) {
        return null;
    }
    const passkey = Array.isArray(user.passkeys) ? user.passkeys.find((entry) => entry.id === id) : null;
    if (!passkey) {
        return null;
    }
    return { ...user, passkey };
}

/**
 * Appends one credential if the account still holds fewer than five
 * (conditional `$push` on the array size). Returns the modified count: 0
 * means the limit was reached concurrently.
 */
export async function addPasskey(users, userId, entry) {
    const result = await users.updateOne(
        {
            _id: userId,
            $expr: { $lt: [{ $size: { $ifNull: ['$passkeys', []] } }, MAX_PASSKEYS_PER_USER] },
        },
        { $push: { passkeys: entry } },
    );
    return result.modifiedCount;
}

/** Renames one credential of the account. Returns the modified count. */
export async function renamePasskey(users, userId, id, name) {
    const result = await users.updateOne(
        { _id: userId, 'passkeys.id': id },
        { $set: { 'passkeys.$.name': name } },
    );
    return result.modifiedCount;
}

/**
 * Removes one credential of the account with `$pull` (the array may become
 * empty here; admin reset and password reset `$unset` the whole field).
 */
export async function removePasskey(users, userId, id) {
    const result = await users.updateOne(
        { _id: userId, 'passkeys.id': id },
        { $pull: { passkeys: { id } } },
    );
    return result.modifiedCount;
}

/**
 * Records a successful verification: counter and lastUsedAt of the SAME
 * credential entry, conditional on the counter value that was read before
 * verification (`$elemMatch` keeps both predicates on one array element).
 * Returns the modified count: 0 means a concurrent request won the race.
 */
export async function touchPasskey(users, userId, id, expectedCounter, nextCounter, at) {
    const result = await users.updateOne(
        { _id: userId, passkeys: { $elemMatch: { id, counter: expectedCounter } } },
        { $set: { 'passkeys.$.counter': nextCounter, 'passkeys.$.lastUsedAt': at } },
    );
    return result.modifiedCount;
}
