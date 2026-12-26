import { describe, expect, test } from 'bun:test';
import { ObjectId } from 'mongodb';
import { createFakeCollection } from '../../test/fakeCollection.js';
import { verifyPassword } from '../../lib/password.js';
import { assignPipedAnswers, resetPasswordByUsername, splitPipedLines } from './resetPasswordAccount.js';

// The break-glass password reset (R23 A9 / D-01 FR-9): sets the new password,
// consumes any active reset link, drops an in-flight email verification,
// signs the account out everywhere and records the script reset in the audit
// log with channel "script" and no IP (no request source).

function world({ user } = {}) {
    const w = {
        users: createFakeCollection(user ? [user] : []),
        sessions: createFakeCollection(),
        auditLogs: createFakeCollection(),
    };
    return w;
}

const ACCOUNT = {
    _id: new ObjectId('444444444444444444444444'),
    username: 'solo_admin',
    passwordHash: 'old-hash',
    role: 'admin',
    disabled: false,
    // A reset link issued earlier (channel email) and a pending email change
    // are both in flight when the script runs.
    passwordReset: {
        tokenHash: 'a'.repeat(64),
        channel: 'email',
        expiresAt: new Date(Date.now() + 3_600_000),
        requestedAt: new Date(),
    },
    emailPending: {
        address: 'new@example.com',
        tokenHash: 'b'.repeat(64),
        expiresAt: new Date(Date.now() + 3_600_000),
        requestedAt: new Date(),
    },
    // R27 D330: every passkey is cleared by a password reset; the
    // authenticator binding (`totp`) stays untouched.
    totp: {
        enabled: true,
        secretEnc: 'cipher',
        iv: 'iv',
        authTag: 'tag',
        boundAt: new Date('2026-11-01T00:00:00.000Z'),
        recoveryCodeHashes: ['c'.repeat(64)],
    },
    passkeys: [
        {
            id: 'cred-1', publicKey: 'pk-1', algorithm: 'ES256', counter: 0,
            name: 'phone', addedAt: 1000, lastUsedAt: null,
        },
        {
            id: 'cred-2', publicKey: 'pk-2', algorithm: 'EC256', counter: 3,
            name: 'laptop', addedAt: 2000, lastUsedAt: 3000,
        },
    ],
};

describe('resetPasswordByUsername', () => {
    test('sets the new password, clears the in-flight link and candidate, signs out everywhere, audits the reset', async () => {
        const w = world({ user: ACCOUNT });
        await w.sessions.insertOne({ tokenHash: 'session-1', userId: ACCOUNT._id, createdAt: new Date(), expiresAt: new Date() });
        await w.sessions.insertOne({ tokenHash: 'session-2', userId: ACCOUNT._id, createdAt: new Date(), expiresAt: new Date() });

        const result = await resetPasswordByUsername(w, 'Solo_Admin', 'brand-new-password');
        expect(result.ok).toBe(true);
        expect(result.username).toBe('solo_admin');
        expect(result.sessionsDestroyed).toBe(2);
        expect(await w.sessions.countDocuments({ userId: ACCOUNT._id })).toBe(0);

        const stored = await w.users.findOne({ _id: ACCOUNT._id });
        expect(await verifyPassword('brand-new-password', stored.passwordHash)).toBe(true);
        expect(await verifyPassword('previous-password', stored.passwordHash)).toBe(false);
        // The one-active-token rule and the combined protection (S-01 I16/I17).
        expect(stored.passwordReset).toBeUndefined();
        expect(stored.emailPending).toBeUndefined();
        // R27 D330: passkeys cleared in the same write; authenticator binding untouched.
        expect(stored.passkeys).toBeUndefined();
        expect(stored.totp).toEqual(ACCOUNT.totp);

        const events = await w.auditLogs.find({}).toArray();
        expect(events).toHaveLength(1);
        expect(events[0]).toMatchObject({
            type: 'password_reset_completed',
            result: 'success',
            actorUserId: null,
            subjectUserId: ACCOUNT._id,
            ip: null,
            detail: { channel: 'script' },
        });
        expect(Object.keys(events[0].detail)).toEqual(['channel']);
        // No password value, credential id or public key may leak into the audit trail.
        const trail = JSON.stringify(events);
        expect(trail).not.toContain('brand-new-password');
        expect(trail).not.toContain('old-hash');
        expect(trail).not.toContain('pk-1');
        expect(trail).not.toContain('cred-1');
    });

    test('the same password rules as sign-up apply', async () => {
        const w = world({ user: ACCOUNT });
        const short = await resetPasswordByUsername(w, 'solo_admin', 'short');
        expect(short).toMatchObject({ ok: false, reason: 'invalid_password' });
        expect(short.message).toBe('Password must be 8–200 characters');
        const tooLong = await resetPasswordByUsername(w, 'solo_admin', 'x'.repeat(201));
        expect(tooLong.ok).toBe(false);
        expect(await w.users.findOne({ _id: ACCOUNT._id })).toMatchObject({ passwordHash: 'old-hash' });
        expect(await w.auditLogs.countDocuments({})).toBe(0);
    });

    test('an unknown account answers not found and writes nothing', async () => {
        const w = world({ user: ACCOUNT });
        const result = await resetPasswordByUsername(w, 'nobody', 'brand-new-password');
        expect(result).toMatchObject({ ok: false, reason: 'not_found', username: 'nobody' });
        expect(await w.auditLogs.countDocuments({})).toBe(0);
        expect(await w.users.countDocuments({})).toBe(1);
    });
});

describe('piped stdin — one read, lines assigned to the prompts in order (M-1)', () => {
    test('splits on LF and drops the trailing newline', () => {
        expect(splitPipedLines('pw1\npw2\n')).toEqual(['pw1', 'pw2']);
        expect(splitPipedLines('pw1\npw2')).toEqual(['pw1', 'pw2']);
        expect(splitPipedLines('pw1\npw2\n\n')).toEqual(['pw1', 'pw2', '']);
    });

    test('splits on CRLF', () => {
        expect(splitPipedLines('pw1\r\npw2\r\n')).toEqual(['pw1', 'pw2']);
        expect(splitPipedLines('solo_admin\r\npw1\r\npw2\r\n')).toEqual(['solo_admin', 'pw1', 'pw2']);
    });

    test('three lines without --yes: confirmation, password, repeat', () => {
        const { answers, missing } = assignPipedAnswers(splitPipedLines('Solo_Admin\npw1\npw2\n'));
        expect(missing).toBeNull();
        expect(answers).toEqual({ confirm: 'Solo_Admin', password: 'pw1', repeat: 'pw2' });
        // Verbatim: the caller trims/lowercases only the confirmation.
        expect(answers.password).toBe('pw1');
    });

    test('two lines with --yes: password, repeat', () => {
        const { answers, missing } = assignPipedAnswers(splitPipedLines('pw1\npw2\n'), { skipConfirm: true });
        expect(missing).toBeNull();
        expect(answers).toEqual({ password: 'pw1', repeat: 'pw2' });
    });

    test('too few lines name the first missing prompt', () => {
        expect(assignPipedAnswers(splitPipedLines('pw1\n'), { skipConfirm: true })).toMatchObject({ missing: 'repeat' });
        expect(assignPipedAnswers(splitPipedLines('pw1\npw2\n'), {})).toMatchObject({ missing: 'repeat' });
        expect(assignPipedAnswers(splitPipedLines('solo_admin\n'), {})).toMatchObject({ missing: 'password' });
        expect(assignPipedAnswers(splitPipedLines(''), { skipConfirm: true })).toMatchObject({ missing: 'password' });
    });

    test('a whitespace-only password is taken verbatim — never trimmed or emptied', () => {
        const { answers, missing } = assignPipedAnswers(splitPipedLines('        \n        \n'), { skipConfirm: true });
        expect(missing).toBeNull();
        expect(answers.password).toBe('        ');
        expect(answers.repeat).toBe('        ');
        // Eight spaces satisfy the length rule, so this would be applied as-is —
        // the caller's empty check only rejects a truly empty line.
    });
});
