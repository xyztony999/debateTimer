/**
 * One-time passkey challenges (R27, module S-01-08, D291/D310).
 *
 * A challenge is a random value handed to the browser, signed by the
 * authenticator and returned inside clientDataJSON. It is 32 random bytes
 * (base64url, 43 characters — longer than the library's own 18-byte helper),
 * lives only in process memory for five minutes, and is stored ONLY as its
 * SHA-256 together with its purpose, owning account (none for passwordless
 * login) and expiry. The first take deletes it — success or failure alike — so
 * a captured assertion can never be replayed. A restart drops every challenge
 * and the user simply requests a new one.
 *
 * Mirrors server/lib/preloginTickets.js: lazy sweeping on issue/take, and once
 * the table is full the soonest-to-expire entry is shed.
 */
import { createHash, randomBytes } from 'node:crypto';

export const PASSKEY_CHALLENGE_BYTES = 32;
export const PASSKEY_CHALLENGE_TTL_MS = 300_000;
export const MAX_PASSKEY_CHALLENGES = 10_000;

// Internal purposes — never on the wire, never stored in the database.
export const CHALLENGE_PURPOSE = Object.freeze({
    REGISTER: 'register',
    LOGIN: 'login',
    SECOND: 'second',
});
const PURPOSES = new Set(Object.values(CHALLENGE_PURPOSE));

function hashChallenge(challenge) {
    return createHash('sha256').update(String(challenge)).digest('hex');
}

function sameAccount(stored, given) {
    const left = stored === null || stored === undefined ? null : String(stored);
    const right = given === null || given === undefined ? null : String(given);
    return left === right;
}

export function createPasskeyChallenges({
    ttlMs = PASSKEY_CHALLENGE_TTL_MS,
    max = MAX_PASSKEY_CHALLENGES,
    now = () => Date.now(),
} = {}) {
    /** @type {Map<string, { purpose: string, accountId: string|null, expiresAt: number }>} */
    const challenges = new Map();

    function sweep() {
        const time = now();
        for (const [hash, entry] of challenges) {
            if (entry.expiresAt <= time) {
                challenges.delete(hash);
            }
        }
    }

    return {
        /**
         * Issues one challenge for `purpose` (register / login / second),
         * bound to `accountId` when the flow knows the account (second factor)
         * or the caller (registration); passwordless login passes null.
         * Returns the plain challenge (the only time it exists) and its
         * lifetime in seconds.
         */
        issue(purpose, accountId = null) {
            if (!PURPOSES.has(purpose)) {
                throw new TypeError(`Unknown passkey challenge purpose: ${String(purpose)}`);
            }
            sweep();
            if (challenges.size >= max) {
                const soonest = [...challenges.entries()]
                    .sort((a, b) => a[1].expiresAt - b[1].expiresAt)[0];
                if (soonest) {
                    challenges.delete(soonest[0]);
                }
            }
            const challenge = randomBytes(PASSKEY_CHALLENGE_BYTES).toString('base64url');
            challenges.set(hashChallenge(challenge), {
                purpose,
                accountId: accountId === null || accountId === undefined ? null : String(accountId),
                expiresAt: now() + ttlMs,
            });
            return { challenge, expiresIn: Math.floor(ttlMs / 1000) };
        },

        /**
         * Takes and deletes the challenge (single use, whatever happens next).
         * Returns true only when it existed, had not expired, and its purpose
         * and owning account match.
         */
        consume(challenge, purpose, accountId = null) {
            if (typeof challenge !== 'string' || challenge.length === 0) {
                return false;
            }
            sweep();
            const hash = hashChallenge(challenge);
            const entry = challenges.get(hash);
            if (!entry) {
                return false;
            }
            challenges.delete(hash);
            if (entry.purpose !== purpose) {
                return false;
            }
            if (!sameAccount(entry.accountId, accountId)) {
                return false;
            }
            return true;
        },

        get size() {
            sweep();
            return challenges.size;
        },
    };
}
