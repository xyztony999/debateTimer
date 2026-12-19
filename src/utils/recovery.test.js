import { describe, it, expect } from 'bun:test';
import {
    dismissEmailPrompt,
    emailPromptDismissed,
    classifyEmailRequestFailure,
    classifyEmailVerifyFailure,
    classifyResetCompleteFailure,
    classifyResetRequestFailure,
    isPlausibleEmail,
    isRecoveryToken,
    normalizeEmailAddress,
    resetPasswordReadiness,
} from './recovery.js';

// Pure helpers of the R23 password-recovery and email flows. The failure
// classifiers mirror the error-code table of S-01 API v1.2 §3.4 — they must
// branch on `code`/status, never on anything the user could type.

const TOKEN = 'a'.repeat(64);

function storage(seed = {}) {
    const map = new Map(Object.entries(seed));
    return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => map.set(key, String(value)),
        removeItem: (key) => map.delete(key),
    };
}

describe('isRecoveryToken', () => {
    it('accepts exactly 64 hex characters', () => {
        expect(isRecoveryToken(TOKEN)).toBe(true);
        expect(isRecoveryToken('0123456789ABCDEF'.repeat(4))).toBe(true);
    });

    it('refuses anything else, so a mangled link cannot reach the server', () => {
        expect(isRecoveryToken(null)).toBe(false);
        expect(isRecoveryToken('')).toBe(false);
        expect(isRecoveryToken(TOKEN.slice(1))).toBe(false);
        expect(isRecoveryToken(`${TOKEN}extra`)).toBe(false);
        expect(isRecoveryToken(`g${'a'.repeat(63)}`)).toBe(false);
        expect(isRecoveryToken(`${'a'.repeat(31)}&malicious=1`)).toBe(false);
    });
});

describe('resetPasswordReadiness', () => {
    it('is ready only when both passwords obey the length rule and match', () => {
        const ready = resetPasswordReadiness('longenough', 'longenough');
        expect(ready).toEqual({ lengthOk: true, mismatch: false, ready: true });
        expect(resetPasswordReadiness('short', 'short').ready).toBe(false);
        expect(resetPasswordReadiness('longenough', 'different').ready).toBe(false);
        expect(resetPasswordReadiness('longenough', '').ready).toBe(false);
        expect(resetPasswordReadiness('a'.repeat(200), 'a'.repeat(200)).ready).toBe(true);
        expect(resetPasswordReadiness('a'.repeat(201), 'a'.repeat(201)).lengthOk).toBe(false);
    });
});

describe('normalizeEmailAddress / isPlausibleEmail', () => {
    it('trims only; lower-casing is the server’s job', () => {
        expect(normalizeEmailAddress('  Alice@Example.COM ')).toBe('Alice@Example.COM');
        expect(normalizeEmailAddress(undefined)).toBe('');
    });

    it('recognises the shape worth sending', () => {
        expect(isPlausibleEmail('alice@example.com')).toBe(true);
        expect(isPlausibleEmail('  bob@test.example.co.uk ')).toBe(true);
        expect(isPlausibleEmail('no-at-sign')).toBe(false);
        expect(isPlausibleEmail('a@b')).toBe(false);
        expect(isPlausibleEmail('a b@example.com')).toBe(false);
    });
});

describe('classifyResetRequestFailure', () => {
    it('has nothing to say about the unified success — the page checks success first', () => {
        // A hit, a miss and a delivery failure all answer { success: true };
        // that envelope never reaches this classifier (the page branches on
        // `success`), and anything it does not recognise stays `other`.
        expect(classifyResetRequestFailure({ success: true }).kind).toBe('other');
    });

    it('sorts the three failure shapes the endpoint can answer', () => {
        expect(classifyResetRequestFailure({
            success: false, status: 400, code: 'EMAIL_FORMAT', message: 'Please enter a valid email address',
        }).kind).toBe('emailInvalid');
        expect(classifyResetRequestFailure({
            success: false, status: 429, message: 'Too many requests, please retry later', retryAfterSec: 90,
        })).toMatchObject({ kind: 'tooMany', minutes: 2 });
        expect(classifyResetRequestFailure({
            success: false, status: 503, code: 'EMAIL_UNAVAILABLE', message: 'Email features are not available on this server',
        }).kind).toBe('unavailable');
        expect(classifyResetRequestFailure({ success: false, status: 500, message: 'boom' }).kind).toBe('other');
    });
});

describe('classifyResetCompleteFailure', () => {
    it('treats every spent link the same (one sentence for invalid, expired and used)', () => {
        expect(classifyResetCompleteFailure({
            success: false, status: 400, code: 'LINK_INVALID', message: 'Reset link is invalid or expired',
        }).kind).toBe('invalidLink');
    });

    it('leaves the password rule to the server’s own wording', () => {
        expect(classifyResetCompleteFailure({
            success: false, status: 400, message: 'Password must be 8–200 characters',
        })).toMatchObject({ kind: 'other', message: 'Password must be 8–200 characters' });
    });
});

describe('classifyEmailRequestFailure', () => {
    it('opens the password box on PASSWORD_REQUIRED before anything else', () => {
        expect(classifyEmailRequestFailure({
            success: false, status: 400, code: 'PASSWORD_REQUIRED', message: 'Password is required to change email settings',
        }).kind).toBe('passwordRequired');
    });

    it('distinguishes a refused proof from the other refusals', () => {
        expect(classifyEmailRequestFailure({
            success: false, status: 400, message: 'Password is incorrect',
        }).kind).toBe('wrongPassword');
        expect(classifyEmailRequestFailure({
            success: false, status: 400, code: 'EMAIL_FORMAT', message: 'Please enter a valid email address',
        }).kind).toBe('emailInvalid');
        expect(classifyEmailRequestFailure({
            success: false, status: 409, code: 'EMAIL_TAKEN', message: 'This email is already in use by another account',
        }).kind).toBe('taken');
        expect(classifyEmailRequestFailure({
            success: false, status: 429, message: 'Too many requests, please retry later', retryAfterSec: 3600,
        })).toMatchObject({ kind: 'tooMany', minutes: 60 });
        expect(classifyEmailRequestFailure({
            success: false, status: 503, code: 'EMAIL_UNAVAILABLE', message: 'Email features are not available on this server',
        }).kind).toBe('unavailable');
    });
});

describe('classifyEmailVerifyFailure', () => {
    it('one sentence for a link that cannot be used, and the conflict as its own case', () => {
        expect(classifyEmailVerifyFailure({
            success: false, status: 400, code: 'LINK_INVALID', message: 'Verification link is invalid or expired',
        }).kind).toBe('invalidLink');
        expect(classifyEmailVerifyFailure({
            success: false, status: 409, code: 'EMAIL_TAKEN', message: 'This email is already in use by another account',
        }).kind).toBe('taken');
        expect(classifyEmailVerifyFailure({ success: false, status: 401, message: 'Authentication required' }).kind)
            .toBe('other');
    });
});

describe('email prompt dismissal (localStorage only, R23 D97)', () => {
    it('starts undismissed and remembers the dismissal on this device', () => {
        const store = storage();
        expect(emailPromptDismissed(store)).toBe(false);
        dismissEmailPrompt(store);
        expect(emailPromptDismissed(store)).toBe(true);
        expect(store.getItem('email.promptDismissed')).toBe('1');
    });

    it('reads a missing storage as not dismissed, never as an error', () => {
        expect(emailPromptDismissed(undefined)).toBe(false);
        const throwing = { getItem: () => { throw new Error('denied'); } };
        expect(emailPromptDismissed(throwing)).toBe(false);
        expect(() => dismissEmailPrompt({ setItem: () => { throw new Error('denied'); } })).not.toThrow();
    });
});
