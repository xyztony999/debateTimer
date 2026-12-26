import { describe, it, expect } from 'bun:test';
import {
    AUDIT_EVENT_GROUPS,
    AUDIT_EVENT_TYPES,
    buildAuditQuery,
    detailEntries,
    detailLabelKey,
    detailValueKind,
    hasInvalidRange,
    localInputToEpochMs,
    pageCount,
} from './auditView.js';

describe('audit event types', () => {
    it('lists the forty server event types exactly once each', () => {
        expect(AUDIT_EVENT_TYPES).toHaveLength(40);
        expect(new Set(AUDIT_EVENT_TYPES).size).toBe(40);
        for (const group of AUDIT_EVENT_GROUPS) {
            for (const type of group.types) {
                expect(AUDIT_EVENT_TYPES).toContain(type);
            }
        }
    });

    it('appends the five passkey events to the auth group (R27)', () => {
        const auth = AUDIT_EVENT_GROUPS.find((group) => group.id === 'auth');
        expect(auth.types.slice(-5)).toEqual([
            'passkey_login_succeeded', 'passkey_login_failed', 'passkey_added',
            'passkey_removed', 'passkey_renamed',
        ]);
    });

    it('keeps the nine groups in display order', () => {
        expect(AUDIT_EVENT_GROUPS.map((group) => group.id))
            .toEqual(['auth', 'privacy', 'account', 'content', 'announce', 'recovery', 'mail', 'brand', 'audit']);
    });

    it('puts the two site-branding events in the brand group between mail and audit (R26)', () => {
        const brand = AUDIT_EVENT_GROUPS.find((group) => group.id === 'brand');
        expect(brand.types).toEqual(['site_branding_updated', 'site_branding_cleared']);
    });

    it('puts the two mail service settings events in the mail group after the template events', () => {
        const mail = AUDIT_EVENT_GROUPS.find((group) => group.id === 'mail');
        expect(mail.types).toEqual([
            'mail_template_updated', 'mail_template_reset', 'mail_test_sent',
            'mail_settings_updated', 'mail_settings_cleared',
        ]);
    });
});

describe('pageCount', () => {
    it('is at least one page, also for an empty or missing total', () => {
        expect(pageCount(0, 20)).toBe(1);
        expect(pageCount(undefined, 20)).toBe(1);
        expect(pageCount(-3, 20)).toBe(1);
    });

    it('rounds up to whole pages', () => {
        expect(pageCount(20, 20)).toBe(1);
        expect(pageCount(21, 20)).toBe(2);
        expect(pageCount(40, 20)).toBe(2);
    });
});

describe('localInputToEpochMs', () => {
    it('reads a datetime-local value as local time and returns epoch milliseconds', () => {
        const local = new Date(2026, 10, 24, 14, 30).getTime();
        expect(localInputToEpochMs('2026-11-24T14:30')).toBe(local);
    });

    it('returns null for an empty or unparseable value', () => {
        expect(localInputToEpochMs('')).toBeNull();
        expect(localInputToEpochMs(undefined)).toBeNull();
        expect(localInputToEpochMs('not a date')).toBeNull();
    });
});

describe('hasInvalidRange', () => {
    it('is false while at most one end is set', () => {
        expect(hasInvalidRange({})).toBe(false);
        expect(hasInvalidRange({ from: '2026-11-01T00:00' })).toBe(false);
        expect(hasInvalidRange({ to: '2026-11-30T00:00' })).toBe(false);
    });

    it('is true when the start is not before the end', () => {
        expect(hasInvalidRange({ from: '2026-11-30T00:00', to: '2026-11-01T00:00' })).toBe(true);
        expect(hasInvalidRange({ from: '2026-11-01T00:00', to: '2026-11-01T00:00' })).toBe(true);
        expect(hasInvalidRange({ from: '2026-11-01T00:00', to: '2026-11-02T00:00' })).toBe(false);
    });
});

describe('buildAuditQuery', () => {
    it('sends only paging when nothing is filtered', () => {
        expect(buildAuditQuery({})).toEqual({ page: 1, pageSize: 20 });
    });

    it('drops empty and blank filters and trims the rest', () => {
        expect(buildAuditQuery({ type: '  ', username: '  alice ', result: '', from: '', to: undefined }, 2))
            .toEqual({ page: 2, pageSize: 20, username: 'alice' });
    });

    it('converts the time inputs to epoch milliseconds', () => {
        const from = new Date(2026, 10, 1, 9, 0).getTime();
        const to = new Date(2026, 10, 30, 18, 30).getTime();
        expect(buildAuditQuery({ from: '2026-11-01T09:00', to: '2026-11-30T18:30' }))
            .toEqual({ page: 1, pageSize: 20, from, to });
    });

    it('refuses to build a query for an invalid range', () => {
        expect(buildAuditQuery({ from: '2026-11-30T00:00', to: '2026-11-01T00:00' })).toBeNull();
    });
});

describe('detailEntries', () => {
    it('returns nothing for a missing or empty detail', () => {
        expect(detailEntries('login_succeeded', undefined)).toEqual([]);
        expect(detailEntries('login_succeeded', {})).toEqual([]);
        expect(detailEntries('login_succeeded', [])).toEqual([]);
    });

    it('keeps the keys in order and drops the ones that carry nothing', () => {
        expect(detailEntries('totp_bound', { channel: 'self', rebind: false, recoveryCodeCount: 10, version: null }))
            .toEqual([
                { key: 'channel', raw: 'self', kind: 'raw' },
                { key: 'rebind', raw: false, kind: 'boolean' },
                { key: 'recoveryCodeCount', raw: 10, kind: 'raw' },
            ]);
    });

    it('recognises roles and lifecycle states only where they mean that', () => {
        expect(detailEntries('role_changed', { from: 'user', to: 'admin' }).map((entry) => entry.kind)).toEqual(['role', 'role']);
        expect(detailEntries('registered', { role: 'admin' })[0].kind).toBe('role');
        expect(detailEntries('status_changed', { from: 'enabled', to: 'disabled' }).map((entry) => entry.kind))
            .toEqual(['lifecycle', 'lifecycle']);
        // The same words under another event stay raw text.
        expect(detailEntries('something_else', { from: 'user', to: 'admin' })[0].kind).toBe('raw');
    });
});

describe('detailValueKind', () => {
    it('maps the registration switch to open or closed', () => {
        expect(detailValueKind('registration_setting_changed', 'from', null)).toBe('empty');
        expect(detailValueKind('registration_setting_changed', 'from', false)).toBe('switch');
        expect(detailValueKind('registration_setting_changed', 'to', true)).toBe('switch');
    });

    it('keeps an unknown value raw instead of guessing a meaning', () => {
        expect(detailValueKind('role_changed', 'from', 'owner')).toBe('raw');
        expect(detailValueKind('status_changed', 'to', 'paused')).toBe('raw');
    });

    it('shows the mail encryption method with its SP-14 wording, never the wire value', () => {
        expect(detailValueKind('mail_settings_updated', 'security', 'starttls')).toBe('security');
        expect(detailValueKind('mail_settings_updated', 'security', 'ssl')).toBe('security');
        expect(detailValueKind('mail_settings_updated', 'security', 'none')).toBe('raw');
    });

    it('shows the saved-password flag as yes or no through the boolean kind', () => {
        expect(detailValueKind('mail_settings_updated', 'hasPassword', true)).toBe('boolean');
        expect(detailValueKind('mail_settings_updated', 'hasPassword', false)).toBe('boolean');
        expect(detailEntries('mail_settings_updated', {
            host: 'smtp.example.com',
            port: 587,
            security: 'starttls',
            fromMasked: 'n***@example.com',
            hasPassword: true,
        }).map((entry) => entry.kind)).toEqual(['raw', 'raw', 'security', 'raw', 'boolean']);
    });

    it('maps the passkey sign-in method and path to their wording kinds (R27, FX-43f)', () => {
        expect(detailValueKind('login_succeeded', 'method', 'password')).toBe('method');
        expect(detailValueKind('login_succeeded', 'method', 'passkey')).toBe('method');
        expect(detailValueKind('login_succeeded', 'method', 'something')).toBe('raw');
        // The kinds belong to their event: another event's `method` stays raw.
        expect(detailValueKind('registered', 'method', 'passkey')).toBe('raw');

        expect(detailValueKind('passkey_login_succeeded', 'path', 'passwordless')).toBe('path');
        expect(detailValueKind('passkey_login_succeeded', 'path', 'second_factor')).toBe('path');
        expect(detailValueKind('passkey_login_succeeded', 'path', 'other')).toBe('raw');
        expect(detailValueKind('something_else', 'path', 'passwordless')).toBe('raw');

        expect(detailEntries('login_succeeded', { method: 'passkey' }))
            .toEqual([{ key: 'method', raw: 'passkey', kind: 'method' }]);
        expect(detailEntries('passkey_login_succeeded', { path: 'passwordless' }))
            .toEqual([{ key: 'path', raw: 'passwordless', kind: 'path' }]);
    });

    it('shows a passkey failure reason with the sign-in history wording (FX-43f)', () => {
        expect(detailValueKind('passkey_login_failed', 'reason', 'verification_failed')).toBe('passkeyReason');
        expect(detailValueKind('passkey_login_failed', 'reason', 'counter_regression')).toBe('passkeyReason');
        expect(detailValueKind('passkey_login_failed', 'reason', 'account_disabled')).toBe('passkeyReason');
        expect(detailValueKind('passkey_login_failed', 'reason', 'something_else')).toBe('raw');
        // Password failures keep showing the wire value as before.
        expect(detailValueKind('login_failed', 'reason', 'invalid_credentials')).toBe('raw');
    });
});

describe('detailLabelKey (FX-43f)', () => {
    it('labels remaining as passkeys left only on the passkey add / remove events', () => {
        expect(detailLabelKey('passkey_added', 'remaining')).toBe('audit.detail.remainingPasskeys');
        expect(detailLabelKey('passkey_removed', 'remaining')).toBe('audit.detail.remainingPasskeys');
        // Recovery-code events keep the existing "codes left" wording.
        expect(detailLabelKey('totp_bound', 'remaining')).toBe('audit.detail.remaining');
        expect(detailLabelKey('passkey_renamed', 'nameLength')).toBe('audit.detail.nameLength');
        expect(detailLabelKey('passkey_login_succeeded', 'path')).toBe('audit.detail.path');
        expect(detailLabelKey('login_succeeded', 'method')).toBe('audit.detail.method');
    });
});
