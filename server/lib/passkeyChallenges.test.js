import { describe, expect, test } from 'bun:test';
import {
    CHALLENGE_PURPOSE,
    createPasskeyChallenges,
    MAX_PASSKEY_CHALLENGES,
    PASSKEY_CHALLENGE_BYTES,
    PASSKEY_CHALLENGE_TTL_MS,
} from './passkeyChallenges.js';

const account = '6650f1a2b3c4d5e6f708192a';
const otherAccount = '6650f1a2b3c4d5e6f708192b';

describe('passkey challenge store (R27 D291/D310)', () => {
    test('defaults mirror the pre-login ticket constants: 32 bytes, 5 minutes, table cap 10 000', () => {
        expect(PASSKEY_CHALLENGE_BYTES).toBe(32);
        expect(PASSKEY_CHALLENGE_TTL_MS).toBe(300_000);
        expect(MAX_PASSKEY_CHALLENGES).toBe(10_000);
    });

    test('issues a 43-character base64url challenge (32 random bytes) and a 300 s lifetime', () => {
        const store = createPasskeyChallenges();
        const first = store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        const second = store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        expect(first.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
        expect(Buffer.from(first.challenge, 'base64url')).toHaveLength(32);
        expect(first.challenge).not.toBe(second.challenge);
        expect(first.expiresIn).toBe(300);
        expect(store.size).toBe(2);
    });

    test('takes and deletes on the first consume — replay is refused', () => {
        const store = createPasskeyChallenges();
        const { challenge } = store.issue(CHALLENGE_PURPOSE.REGISTER, account);
        expect(store.consume(challenge, CHALLENGE_PURPOSE.REGISTER, account)).toBe(true);
        expect(store.consume(challenge, CHALLENGE_PURPOSE.REGISTER, account)).toBe(false);
        expect(store.size).toBe(0);
    });

    test('a mismatched purpose is refused and still burns the challenge', () => {
        const store = createPasskeyChallenges();
        const { challenge } = store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        expect(store.consume(challenge, CHALLENGE_PURPOSE.REGISTER, account)).toBe(false);
        // Even the legitimate purpose can no longer use it.
        expect(store.consume(challenge, CHALLENGE_PURPOSE.LOGIN, null)).toBe(false);
    });

    test('a mismatched account is refused and still burns the challenge (register / second)', () => {
        const store = createPasskeyChallenges();
        const { challenge } = store.issue(CHALLENGE_PURPOSE.REGISTER, account);
        expect(store.consume(challenge, CHALLENGE_PURPOSE.REGISTER, otherAccount)).toBe(false);
        expect(store.consume(challenge, CHALLENGE_PURPOSE.REGISTER, account)).toBe(false);

        const second = store.issue(CHALLENGE_PURPOSE.SECOND, account);
        // A second-factor challenge never opens passwordless login (no account).
        expect(store.consume(second.challenge, CHALLENGE_PURPOSE.SECOND, null)).toBe(false);
        expect(store.consume(second.challenge, CHALLENGE_PURPOSE.SECOND, account)).toBe(false);
    });

    test('passwordless challenges are not bound to any account', () => {
        const store = createPasskeyChallenges();
        const { challenge } = store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        expect(store.consume(challenge, CHALLENGE_PURPOSE.LOGIN, account)).toBe(false); // an account was supplied
        const fresh = store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        expect(store.consume(fresh.challenge, CHALLENGE_PURPOSE.LOGIN, null)).toBe(true);
    });

    test('expired challenges are refused and removed lazily', () => {
        let now = 1_000_000;
        const store = createPasskeyChallenges({ ttlMs: 1000, now: () => now });
        const { challenge, expiresIn } = store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        expect(expiresIn).toBe(1);
        now += 1000; // exactly at expiry → expired
        expect(store.consume(challenge, CHALLENGE_PURPOSE.LOGIN, null)).toBe(false);
        expect(store.size).toBe(0);

        const second = store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        now += 999;
        expect(store.consume(second.challenge, CHALLENGE_PURPOSE.LOGIN, null)).toBe(true);
    });

    test('expired entries are swept when issuing or taking', () => {
        let now = 0;
        const store = createPasskeyChallenges({ ttlMs: 10, now: () => now });
        store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        now = 15;
        expect(store.size).toBe(0);
        store.issue(CHALLENGE_PURPOSE.LOGIN, null);
        expect(store.size).toBe(1);
    });

    test('when the table is full the soonest-to-expire entry is shed', () => {
        let now = 0;
        const store = createPasskeyChallenges({
            ttlMs: 1000,
            max: 3,
            now: () => now,
        });
        // Same ttl for all: issue them at different times so expiry differs.
        const first = store.issue(CHALLENGE_PURPOSE.LOGIN, null); // expires at 1000
        now = 100;
        const second = store.issue(CHALLENGE_PURPOSE.LOGIN, null); // expires at 1100
        now = 200;
        const third = store.issue(CHALLENGE_PURPOSE.LOGIN, null); // expires at 1200
        expect(store.size).toBe(3);
        // Fourth issue: the table is full → the earliest expiry (first) is shed.
        now = 300;
        const fourth = store.issue(CHALLENGE_PURPOSE.LOGIN, null); // expires at 1300
        expect(store.size).toBe(3);
        expect(store.consume(first.challenge, CHALLENGE_PURPOSE.LOGIN, null)).toBe(false);
        expect(store.consume(second.challenge, CHALLENGE_PURPOSE.LOGIN, null)).toBe(true);
        expect(store.consume(third.challenge, CHALLENGE_PURPOSE.LOGIN, null)).toBe(true);
        expect(store.consume(fourth.challenge, CHALLENGE_PURPOSE.LOGIN, null)).toBe(true);
    });

    test('rejects malformed challenge values and unknown purposes', () => {
        const store = createPasskeyChallenges();
        expect(store.consume(null, CHALLENGE_PURPOSE.LOGIN, null)).toBe(false);
        expect(store.consume('', CHALLENGE_PURPOSE.LOGIN, null)).toBe(false);
        expect(store.consume(42, CHALLENGE_PURPOSE.LOGIN, null)).toBe(false);
        expect(store.consume('not-a-challenge', CHALLENGE_PURPOSE.LOGIN, null)).toBe(false);
        expect(() => store.issue('nope', null)).toThrow(TypeError);
    });
});
