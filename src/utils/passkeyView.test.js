import { describe, expect, it } from 'bun:test';
import {
    DEFAULT_PASSKEY_LIMIT,
    adminTotpState,
    canResetTotp,
    classifyPasskeyRemoveFailure,
    classifyPasskeyRenameFailure,
    hasReachedPasskeyLimit,
    isLastPasskeyLocked,
    isValidPasskeyName,
    loginEventNote,
    normalizePasskeyLimit,
    selfTotpSummary,
} from './passkeyView.js';

describe('isValidPasskeyName', () => {
    it('accepts a trimmed 1–64 character name on one line', () => {
        expect(isValidPasskeyName('My phone')).toBe(true);
        expect(isValidPasskeyName('  我的手机  ')).toBe(true);
        expect(isValidPasskeyName('a')).toBe(true);
        expect(isValidPasskeyName('a'.repeat(64))).toBe(true);
    });

    it('rejects empty, blank, too long or multi-line names', () => {
        expect(isValidPasskeyName('')).toBe(false);
        expect(isValidPasskeyName('   ')).toBe(false);
        expect(isValidPasskeyName('a'.repeat(65))).toBe(false);
        expect(isValidPasskeyName('line\nbreak')).toBe(false);
        expect(isValidPasskeyName('tab\there')).toBe(false);
        expect(isValidPasskeyName(null)).toBe(false);
        expect(isValidPasskeyName(undefined)).toBe(false);
        expect(isValidPasskeyName(42)).toBe(false);
    });
});

describe('normalizePasskeyLimit / hasReachedPasskeyLimit', () => {
    it('falls back to five for a missing or odd limit', () => {
        expect(normalizePasskeyLimit(5)).toBe(5);
        expect(normalizePasskeyLimit(3)).toBe(3);
        expect(normalizePasskeyLimit(undefined)).toBe(DEFAULT_PASSKEY_LIMIT);
        expect(normalizePasskeyLimit(0)).toBe(5);
        expect(normalizePasskeyLimit(-1)).toBe(5);
        expect(normalizePasskeyLimit(2.5)).toBe(5);
        expect(normalizePasskeyLimit('5')).toBe(5);
    });

    it('says when the list has reached its limit', () => {
        expect(hasReachedPasskeyLimit([1, 2, 3, 4], 5)).toBe(false);
        expect(hasReachedPasskeyLimit([1, 2, 3, 4, 5], 5)).toBe(true);
        expect(hasReachedPasskeyLimit([1, 2, 3], 3)).toBe(true);
        expect(hasReachedPasskeyLimit(undefined, 5)).toBe(false);
        expect(hasReachedPasskeyLimit([1, 2, 3, 4, 5], undefined)).toBe(true);
    });
});

describe('isLastPasskeyLocked (FX-219)', () => {
    it('locks only an enforced admin without an authenticator app and one passkey left', () => {
        const enforced = { enforced: true, enabled: false };
        expect(isLastPasskeyLocked(enforced, 1)).toBe(true);
        expect(isLastPasskeyLocked(enforced, 2)).toBe(false);
        expect(isLastPasskeyLocked({ enforced: true, enabled: true }, 1)).toBe(false);
        expect(isLastPasskeyLocked({ enforced: false, enabled: false }, 1)).toBe(false);
        expect(isLastPasskeyLocked(undefined, 1)).toBe(false);
    });
});

describe('classifyPasskeyRenameFailure (FX-226)', () => {
    it('nameInvalid: 400 PASSKEY_NAME_INVALID', () => {
        expect(classifyPasskeyRenameFailure({
            success: false, status: 400, code: 'PASSKEY_NAME_INVALID', message: 'Passkey name must be 1–64 characters',
        })).toEqual({ kind: 'nameInvalid', message: 'Passkey name must be 1–64 characters' });
    });

    it('notFound: 404 PASSKEY_NOT_FOUND (or any 404)', () => {
        expect(classifyPasskeyRenameFailure({
            success: false, status: 404, code: 'PASSKEY_NOT_FOUND', message: 'Passkey not found',
        })).toEqual({ kind: 'notFound', message: 'Passkey not found' });
        expect(classifyPasskeyRenameFailure({ success: false, status: 404, message: 'gone' }).kind).toBe('notFound');
    });

    it('other: 503, 500, network failures and a 400 without that code', () => {
        expect(classifyPasskeyRenameFailure({ success: false, status: 503, message: 'off' }))
            .toEqual({ kind: 'other', message: 'off' });
        expect(classifyPasskeyRenameFailure({ success: false, status: 400, message: 'bad' }))
            .toEqual({ kind: 'other', message: 'bad' });
        expect(classifyPasskeyRenameFailure(undefined)).toEqual({ kind: 'other', message: '' });
    });
});

describe('classifyPasskeyRemoveFailure (FX-228)', () => {
    it('wrongPassword: 400 PASSWORD_REQUIRED or a refused password (no code)', () => {
        expect(classifyPasskeyRemoveFailure({
            success: false, status: 400, code: 'PASSWORD_REQUIRED', message: 'Password is required to remove a passkey',
        })).toEqual({ kind: 'wrongPassword', message: 'Password is required to remove a passkey' });
        expect(classifyPasskeyRemoveFailure({ success: false, status: 400, message: 'Password is incorrect' }))
            .toEqual({ kind: 'wrongPassword', message: 'Password is incorrect' });
    });

    it('lastMethod: 403 PASSKEY_LAST_METHOD', () => {
        expect(classifyPasskeyRemoveFailure({
            success: false, status: 403, code: 'PASSKEY_LAST_METHOD', message: 'Keep one method',
        })).toEqual({ kind: 'lastMethod', message: 'Keep one method' });
        expect(classifyPasskeyRemoveFailure({ success: false, status: 403, code: 'GATE_REQUIRED', message: 'gate' }).kind)
            .toBe('other');
    });

    it('notFound: 404 wins over anything else', () => {
        expect(classifyPasskeyRemoveFailure({
            success: false, status: 404, code: 'PASSKEY_NOT_FOUND', message: 'Passkey not found',
        })).toEqual({ kind: 'notFound', message: 'Passkey not found' });
    });

    it('other: 503, 500 and network failures', () => {
        expect(classifyPasskeyRemoveFailure({ success: false, status: 503, message: 'off' }))
            .toEqual({ kind: 'other', message: 'off' });
        expect(classifyPasskeyRemoveFailure(undefined)).toEqual({ kind: 'other', message: '' });
    });
});

describe('admin two-step wording (FX-43a~d)', () => {
    it('maps the users row to four states; a missing passkeyCount counts as zero', () => {
        expect(adminTotpState({ totpEnabled: true, passkeyCount: 1 }))
            .toEqual({ labelKey: 'admin.totpBoth', color: 'success' });
        expect(adminTotpState({ totpEnabled: true, passkeyCount: 0 }))
            .toEqual({ labelKey: 'admin.totpOn', color: 'success' });
        expect(adminTotpState({ totpEnabled: true }))
            .toEqual({ labelKey: 'admin.totpOn', color: 'success' });
        expect(adminTotpState({ totpEnabled: false, passkeyCount: 2 }))
            .toEqual({ labelKey: 'admin.passkeyOnly', color: 'default' });
        expect(adminTotpState({ totpEnabled: false, passkeyCount: 0 }))
            .toEqual({ labelKey: 'admin.totpOff', color: 'default' });
        expect(adminTotpState({})).toEqual({ labelKey: 'admin.totpOff', color: 'default' });
    });

    it('shows Reset two-step for another account with an authenticator or a passkey only', () => {
        expect(canResetTotp({ id: 'u2', totpEnabled: true, passkeyCount: 0 }, 'admin1')).toBe(true);
        expect(canResetTotp({ id: 'u2', totpEnabled: false, passkeyCount: 1 }, 'admin1')).toBe(true);
        expect(canResetTotp({ id: 'u2', totpEnabled: false, passkeyCount: 0 }, 'admin1')).toBe(false);
        expect(canResetTotp({ id: 'u2', totpEnabled: true, passkeyCount: 1 }, 'admin1')).toBe(true);
        // Never one's own row, whatever it has.
        expect(canResetTotp({ id: 'admin1', totpEnabled: true, passkeyCount: 2 }, 'admin1')).toBe(false);
    });

    it('picks the admin home account-row sentence for the three states', () => {
        expect(selfTotpSummary({ enabled: true, passkeyCount: 2 }))
            .toEqual({ key: 'admin.home.selfTotpOn', count: 0 });
        expect(selfTotpSummary({ enabled: false, passkeyCount: 2 }))
            .toEqual({ key: 'admin.home.selfTotpPasskey', count: 2 });
        expect(selfTotpSummary({ enabled: false }))
            .toEqual({ key: 'admin.home.selfTotpOff', count: 0 });
        expect(selfTotpSummary({ enabled: false, passkeyCount: 0 }))
            .toEqual({ key: 'admin.home.selfTotpOff', count: 0 });
    });
});

describe('loginEventNote (FX-179a)', () => {
    it('gives a failure row its reason key', () => {
        expect(loginEventNote({ type: 'login_failed', result: 'failure', detail: { reason: 'invalid_credentials' } }))
            .toEqual({ key: 'audit.loginReason.invalid_credentials', fallback: 'invalid_credentials' });
        expect(loginEventNote({ type: 'passkey_login_failed', result: 'failure', detail: { reason: 'counter_regression' } }))
            .toEqual({ key: 'audit.loginReason.counter_regression', fallback: 'counter_regression' });
    });

    it('marks a passkey sign-in with its path', () => {
        expect(loginEventNote({ type: 'passkey_login_succeeded', result: 'success', detail: { path: 'passwordless' } }))
            .toEqual({ key: 'audit.loginPath.passwordless', fallback: 'passwordless' });
        expect(loginEventNote({ type: 'passkey_login_succeeded', result: 'success', detail: { path: 'second_factor' } }))
            .toEqual({ key: 'audit.loginPath.second_factor', fallback: 'second_factor' });
        expect(loginEventNote({ type: 'passkey_login_succeeded', result: 'success', detail: { path: 'other' } })).toBeNull();
    });

    it('adds "With a passkey" only when login_succeeded carries method passkey', () => {
        expect(loginEventNote({ type: 'login_succeeded', result: 'success', detail: { method: 'passkey' } }))
            .toEqual({ key: 'audit.loginMethod.passkey', fallback: 'passkey' });
        expect(loginEventNote({ type: 'login_succeeded', result: 'success', detail: { method: 'password' } })).toBeNull();
        // Stored events from before R27 have no method at all.
        expect(loginEventNote({ type: 'login_succeeded', result: 'success', detail: {} })).toBeNull();
        expect(loginEventNote({ type: 'login_succeeded', result: 'success' })).toBeNull();
    });

    it('has no line for passkey add / remove or a plain success', () => {
        expect(loginEventNote({ type: 'passkey_added', result: 'success', detail: { remaining: 2 } })).toBeNull();
        expect(loginEventNote({ type: 'passkey_removed', result: 'success', detail: { remaining: 1 } })).toBeNull();
        expect(loginEventNote({ type: 'totp_succeeded', result: 'success' })).toBeNull();
    });
});
