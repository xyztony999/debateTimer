import { describe, it, expect } from 'bun:test';
import {
    MAIL_PASSWORD_MAX,
    MAIL_SECURITY_VALUES,
    MAIL_SETTINGS_FIELDS,
    buildMailSettingsPayload,
    isSmtpHost,
    isValidMailLinkBase,
    mailSecurityLabelKey,
    mailSettingsFormValues,
    mailSettingsHeadState,
    mailSettingsIsDirty,
    mailSettingsSaveAvailable,
    mailSettingsServerErrorKey,
    validateMailSettingsForm,
} from './mailSettings.js';

const EMPTY_VIEW = {
    configured: false,
    source: 'env',
    userVisible: false,
    missing: ['host', 'from', 'link_base'],
    hasPassword: false,
    settings: {
        host: '',
        port: 587,
        security: 'starttls',
        user: '',
        fromName: '',
        fromAddress: '',
        linkBase: '',
    },
    updatedAt: null,
    updatedBy: null,
};

const VALID_VALUES = {
    host: 'smtp.example.com',
    port: '587',
    security: 'starttls',
    user: 'noreply@example.com',
    password: '',
    fromName: 'Debate Match Timer',
    fromAddress: 'noreply@example.com',
    linkBase: 'https://debatetimer.example',
};

const SAVED_VIEW = {
    configured: true,
    source: 'admin',
    userVisible: false,
    missing: [],
    hasPassword: true,
    settings: {
        host: 'smtp.example.com',
        port: 587,
        security: 'starttls',
        user: 'noreply@example.com',
        fromName: 'Debate Match Timer',
        fromAddress: 'noreply@example.com',
        linkBase: 'https://debatetimer.example',
    },
    updatedAt: 1766145720000,
    updatedBy: 'boss',
};

describe('mail security values and their SP-14 wording keys', () => {
    it('has exactly the two encrypted options, STARTTLS and SSL', () => {
        expect(MAIL_SECURITY_VALUES).toEqual(['starttls', 'ssl']);
    });

    it('maps each value to its label key and nothing else to a key', () => {
        expect(mailSecurityLabelKey('starttls')).toBe('admin.mail.settings.securityStarttls');
        expect(mailSecurityLabelKey('ssl')).toBe('admin.mail.settings.securitySsl');
        expect(mailSecurityLabelKey('none')).toBeNull();
        expect(mailSecurityLabelKey(undefined)).toBeNull();
    });
});

describe('mailSettingsFormValues (FX-072 prefill)', () => {
    it('fills the seven non-secret fields as strings and leaves the password empty', () => {
        expect(mailSettingsFormValues(SAVED_VIEW)).toEqual({
            host: 'smtp.example.com',
            port: '587',
            security: 'starttls',
            user: 'noreply@example.com',
            password: '',
            fromName: 'Debate Match Timer',
            fromAddress: 'noreply@example.com',
            linkBase: 'https://debatetimer.example',
        });
    });

    it('never carries a password even if a view object somehow had one', () => {
        const values = mailSettingsFormValues({
            ...SAVED_VIEW,
            settings: { ...SAVED_VIEW.settings, password: 'secret' },
        });
        expect(values.password).toBe('');
    });

    it('falls back to port 587 and STARTTLS for missing or unknown settings', () => {
        const values = mailSettingsFormValues({ settings: { port: null, security: 'none' } });
        expect(values.port).toBe('587');
        expect(values.security).toBe('starttls');
        expect(values.host).toBe('');
    });
});

describe('mailSettingsHeadState (FX-073 three states)', () => {
    it('is the empty unconfigured state for a blank server default', () => {
        expect(mailSettingsHeadState(EMPTY_VIEW)).toEqual({
            kind: 'empty',
            headKey: 'admin.mail.settings.sourceEmpty',
            showClear: false,
        });
    });

    it('is the partial unconfigured state when any required default is prefilled', () => {
        for (const key of ['host', 'fromAddress', 'linkBase']) {
            const state = mailSettingsHeadState({
                ...EMPTY_VIEW,
                settings: { ...EMPTY_VIEW.settings, [key]: 'something' },
            });
            expect(state.kind).toBe('partial');
            expect(state.headKey).toBe('admin.mail.settings.sourceEnvPartial');
            expect(state.showClear).toBe(false);
        }
        // Only a non-required prefilled field (user, display name) stays empty-state.
        const onlyUser = mailSettingsHeadState({
            ...EMPTY_VIEW,
            settings: { ...EMPTY_VIEW.settings, user: 'someone', fromName: 'Name' },
        });
        expect(onlyUser.kind).toBe('empty');
    });

    it('is the server-default state when env config is complete, with no clear button', () => {
        expect(mailSettingsHeadState({ ...EMPTY_VIEW, configured: true, missing: [] })).toEqual({
            kind: 'env',
            headKey: 'admin.mail.settings.sourceEnv',
            showClear: false,
        });
    });

    it('is the admin state for a saved record even when its password is unusable', () => {
        expect(mailSettingsHeadState(SAVED_VIEW)).toEqual({
            kind: 'admin',
            headKey: 'admin.mail.settings.sourceAdmin',
            showClear: true,
        });
        expect(mailSettingsHeadState({ ...SAVED_VIEW, configured: false, missing: ['password'] }))
            .toEqual({
                kind: 'admin',
                headKey: 'admin.mail.settings.sourceAdmin',
                showClear: true,
            });
    });
});

describe('isSmtpHost (P-06 API §4.4.10 step 2)', () => {
    it('accepts dotted hostnames, IPv4 and bracketed IPv6', () => {
        expect(isSmtpHost('smtp.example.com')).toBe(true);
        expect(isSmtpHost('mail')).toBe(true);
        expect(isSmtpHost('a-b.c1.example')).toBe(true);
        expect(isSmtpHost('192.168.0.10')).toBe(true);
        expect(isSmtpHost('[::1]')).toBe(true);
        expect(isSmtpHost('[2001:db8::25]')).toBe(true);
    });

    it('rejects protocols, paths, ports, whitespace and padded hyphens', () => {
        expect(isSmtpHost('')).toBe(false);
        expect(isSmtpHost('https://smtp.example.com')).toBe(false);
        expect(isSmtpHost('smtp.example.com/path')).toBe(false);
        expect(isSmtpHost('smtp.example.com:587')).toBe(false);
        expect(isSmtpHost('smtp example.com')).toBe(false);
        expect(isSmtpHost('user@smtp.example.com')).toBe(false);
        expect(isSmtpHost('-smtp.example.com')).toBe(false);
        expect(isSmtpHost('smtp-.example.com')).toBe(false);
        expect(isSmtpHost('smtp..example.com')).toBe(false);
        expect(isSmtpHost('smtp_example.com')).toBe(false);
    });

    it('rejects over-long hosts and broken IPv6 brackets', () => {
        expect(isSmtpHost('a'.repeat(254))).toBe(false);
        expect(isSmtpHost(`a.${'b'.repeat(63)}`)).toBe(true);
        expect(isSmtpHost(`a.${'b'.repeat(64)}`)).toBe(false);
        expect(isSmtpHost('[::1')).toBe(false);
        expect(isSmtpHost('::1]')).toBe(false);
        expect(isSmtpHost('[not-ipv6]')).toBe(false);
        expect(isSmtpHost('[zz::1]')).toBe(false);
        expect(isSmtpHost(undefined)).toBe(false);
    });
});

describe('isValidMailLinkBase (P-06 API §4.4.10 step 9)', () => {
    it('accepts a bare http(s) origin, trailing slash included', () => {
        expect(isValidMailLinkBase('https://example.com')).toBe(true);
        expect(isValidMailLinkBase('https://example.com/')).toBe(true);
        expect(isValidMailLinkBase('http://localhost:3000')).toBe(true);
        expect(isValidMailLinkBase('  https://debatetimer.example/  ')).toBe(true);
    });

    it('rejects paths, queries, fragments, credentials and other schemes', () => {
        expect(isValidMailLinkBase('https://example.com/path')).toBe(false);
        expect(isValidMailLinkBase('https://example.com?x=1')).toBe(false);
        expect(isValidMailLinkBase('https://example.com#top')).toBe(false);
        expect(isValidMailLinkBase('https://user:pass@example.com')).toBe(false);
        expect(isValidMailLinkBase('https://user@example.com')).toBe(false);
        expect(isValidMailLinkBase('ftp://example.com')).toBe(false);
        expect(isValidMailLinkBase('example.com')).toBe(false);
        expect(isValidMailLinkBase('')).toBe(false);
    });
});

describe('validateMailSettingsForm (FX-075 pre-check)', () => {
    it('passes a valid complete form with no errors', () => {
        const result = validateMailSettingsForm(VALID_VALUES, EMPTY_VIEW);
        expect(result).toEqual({ ok: true, errors: {}, firstErrorField: null });
    });

    it('flags the three required fields on an empty form in focus order, host first', () => {
        const result = validateMailSettingsForm(mailSettingsFormValues(EMPTY_VIEW), EMPTY_VIEW);
        expect(result.ok).toBe(false);
        expect(result.errors).toEqual({
            host: 'admin.mail.settings.errHostRequired',
            fromAddress: 'admin.mail.settings.errFromAddress',
            linkBase: 'admin.mail.settings.errLinkBase',
        });
        expect(result.firstErrorField).toBe('host');
    });

    it('distinguishes an empty host from a malformed one', () => {
        expect(validateMailSettingsForm({ ...VALID_VALUES, host: '   ' }, EMPTY_VIEW).errors.host)
            .toBe('admin.mail.settings.errHostRequired');
        for (const host of ['smtp://smtp.example.com', 'smtp.example.com:587', 'smtp example.com', '-bad.example']) {
            expect(validateMailSettingsForm({ ...VALID_VALUES, host }, EMPTY_VIEW).errors.host)
                .toBe('admin.mail.settings.errHost');
        }
        // Case and outer spaces are normalized before the shape check.
        expect(validateMailSettingsForm({ ...VALID_VALUES, host: '  SMTP.Example.COM ' }, EMPTY_VIEW).ok)
            .toBe(true);
    });

    it('accepts only whole numbers 1–65535 for the port', () => {
        for (const port of ['0', '65536', '70000', '-1', '587.5', 'abc', '', '1e3']) {
            expect(validateMailSettingsForm({ ...VALID_VALUES, port }, EMPTY_VIEW).errors.port)
                .toBe('admin.mail.settings.errPort');
        }
        expect(validateMailSettingsForm({ ...VALID_VALUES, port: ' 1 ' }, EMPTY_VIEW).ok).toBe(true);
        expect(validateMailSettingsForm({ ...VALID_VALUES, port: '65535' }, EMPTY_VIEW).ok).toBe(true);
    });

    it('accepts only the two encryption values', () => {
        expect(validateMailSettingsForm({ ...VALID_VALUES, security: 'none' }, EMPTY_VIEW).errors.security)
            .toBe('admin.mail.settings.errSecurity');
        expect(validateMailSettingsForm({ ...VALID_VALUES, security: '' }, EMPTY_VIEW).errors.security)
            .toBe('admin.mail.settings.errSecurity');
        expect(validateMailSettingsForm({ ...VALID_VALUES, security: 'ssl' }, EMPTY_VIEW).ok).toBe(true);
    });

    it('caps the account at 254 characters and refuses control characters', () => {
        expect(validateMailSettingsForm({ ...VALID_VALUES, user: 'a'.repeat(254) }, EMPTY_VIEW).ok)
            .toBe(true);
        expect(validateMailSettingsForm({ ...VALID_VALUES, user: 'a'.repeat(255) }, EMPTY_VIEW).errors.user)
            .toBe('admin.mail.settings.errUser');
        expect(validateMailSettingsForm({ ...VALID_VALUES, user: 'line\nbreak' }, EMPTY_VIEW).errors.user)
            .toBe('admin.mail.settings.errUser');
        // Outer spaces are trimmed before the length check.
        expect(validateMailSettingsForm({ ...VALID_VALUES, user: `  ${'a'.repeat(254)}  ` }, EMPTY_VIEW).ok)
            .toBe(true);
    });

    it('caps the password at 1024 characters without trimming it', () => {
        expect(validateMailSettingsForm({ ...VALID_VALUES, password: 'a'.repeat(MAIL_PASSWORD_MAX) }, EMPTY_VIEW).ok)
            .toBe(true);
        expect(validateMailSettingsForm({ ...VALID_VALUES, password: 'a'.repeat(MAIL_PASSWORD_MAX + 1) }, EMPTY_VIEW).errors.password)
            .toBe('admin.mail.settings.errPasswordLength');
        // A password of spaces is a password: not trimmed, counted as given.
        expect(validateMailSettingsForm({ ...VALID_VALUES, password: '   ' }, EMPTY_VIEW).ok)
            .toBe(true);
    });

    it('refuses a blank password when the server or account changed while a password is set', () => {
        const changedHost = validateMailSettingsForm({ ...VALID_VALUES, host: 'smtp2.example.com' }, SAVED_VIEW);
        expect(changedHost.errors.password).toBe('admin.mail.settings.errPasswordRequired');
        const changedUser = validateMailSettingsForm({ ...VALID_VALUES, user: 'other@example.com' }, SAVED_VIEW);
        expect(changedUser.errors.password).toBe('admin.mail.settings.errPasswordRequired');

        // Same host and account (after normalization) keep the carried password.
        expect(validateMailSettingsForm({ ...VALID_VALUES, host: ' SMTP.EXAMPLE.COM ', user: ' noreply@example.com ' }, SAVED_VIEW).ok)
            .toBe(true);
        // Typing a new password lifts the cross rule.
        expect(validateMailSettingsForm({ ...VALID_VALUES, host: 'smtp2.example.com', password: 'new' }, SAVED_VIEW).ok)
            .toBe(true);
        // With no password in force there is nothing to carry.
        expect(validateMailSettingsForm({ ...VALID_VALUES, host: 'smtp2.example.com' }, { ...SAVED_VIEW, hasPassword: false }).ok)
            .toBe(true);
        // Changing only the display name does not touch the carried password.
        expect(validateMailSettingsForm({ ...VALID_VALUES, fromName: 'Another Name' }, SAVED_VIEW).ok)
            .toBe(true);
    });

    it('normalizes the saved host and account in the read view before comparing', () => {
        const unnormalizedView = {
            ...SAVED_VIEW,
            settings: {
                ...SAVED_VIEW.settings,
                host: '  SMTP.Example.COM ',
                user: '  noreply@example.com  ',
            },
        };
        expect(validateMailSettingsForm(VALID_VALUES, unnormalizedView).ok).toBe(true);
        expect(validateMailSettingsForm({ ...VALID_VALUES, host: 'smtp2.example.com' }, unnormalizedView).errors.password)
            .toBe('admin.mail.settings.errPasswordRequired');
        expect(validateMailSettingsForm({ ...VALID_VALUES, user: 'other@example.com' }, unnormalizedView).errors.password)
            .toBe('admin.mail.settings.errPasswordRequired');
    });

    it('refuses header-breaking characters and over-long sender names', () => {
        for (const fromName of ['a,b', 'a;b', 'a<b', 'a>b', 'a"b', "a'b", 'a\nb', 'a\rb']) {
            expect(validateMailSettingsForm({ ...VALID_VALUES, fromName }, EMPTY_VIEW).errors.fromName)
                .toBe('admin.mail.settings.errFromName');
        }
        expect(validateMailSettingsForm({ ...VALID_VALUES, fromName: 'a'.repeat(200) }, EMPTY_VIEW).ok)
            .toBe(true);
        expect(validateMailSettingsForm({ ...VALID_VALUES, fromName: 'a'.repeat(201) }, EMPTY_VIEW).errors.fromName)
            .toBe('admin.mail.settings.errFromName');
        expect(validateMailSettingsForm({ ...VALID_VALUES, fromName: '   ' }, EMPTY_VIEW).ok).toBe(true);
    });

    it('checks the sender address shape after normalization', () => {
        for (const fromAddress of ['', 'a@b', 'a@@b.com', 'a b@example.com', 'not-an-address', `${'a'.repeat(250)}@x.com`]) {
            expect(validateMailSettingsForm({ ...VALID_VALUES, fromAddress }, EMPTY_VIEW).errors.fromAddress)
                .toBe('admin.mail.settings.errFromAddress');
        }
        expect(validateMailSettingsForm({ ...VALID_VALUES, fromAddress: '  SomeOne@Example.COM  ' }, EMPTY_VIEW).ok)
            .toBe(true);
    });

    it('checks the site address as a public http(s) origin', () => {
        for (const linkBase of ['', 'example.com', 'https://example.com/path', 'https://example.com?x=1', 'https://u:p@example.com']) {
            expect(validateMailSettingsForm({ ...VALID_VALUES, linkBase }, EMPTY_VIEW).errors.linkBase)
                .toBe('admin.mail.settings.errLinkBase');
        }
        expect(validateMailSettingsForm({ ...VALID_VALUES, linkBase: ' https://debatetimer.example/ ' }, EMPTY_VIEW).ok)
            .toBe(true);
    });

    it('reports every failing field at once and focuses the first in field order', () => {
        const result = validateMailSettingsForm({
            ...VALID_VALUES,
            fromName: 'a,b',
            port: '0',
            linkBase: 'example.com',
        }, SAVED_VIEW);
        expect(Object.keys(result.errors)).toEqual(['port', 'fromName', 'linkBase']);
        expect(result.firstErrorField).toBe('port');
        expect(MAIL_SETTINGS_FIELDS).toEqual([
            'host', 'port', 'security', 'user', 'password', 'fromName', 'fromAddress', 'linkBase',
        ]);
    });
});

describe('buildMailSettingsPayload (FX-072 closed eight-key body)', () => {
    it('sends exactly the eight keys with port as a number, trimming non-password fields', () => {
        const payload = buildMailSettingsPayload({
            ...VALID_VALUES,
            host: '  SMTP.Example.com ',
            port: ' 465 ',
            security: 'ssl',
            user: '  account ',
            password: ' pw ',
            fromName: '  Name  ',
            fromAddress: '  Sender@Example.com ',
            linkBase: '  https://debatetimer.example  ',
            extra: 'must not leak',
        });
        expect(payload).toEqual({
            host: 'SMTP.Example.com',
            port: 465,
            security: 'ssl',
            user: 'account',
            password: ' pw ',
            fromName: 'Name',
            fromAddress: 'Sender@Example.com',
            linkBase: 'https://debatetimer.example',
        });
        expect(Object.keys(payload)).toEqual([...MAIL_SETTINGS_FIELDS]);
        expect(typeof payload.port).toBe('number');
    });

    it('keeps the password exactly as typed, including surrounding spaces', () => {
        expect(buildMailSettingsPayload({ ...VALID_VALUES, password: '  secret  ' }).password)
            .toBe('  secret  ');
    });
});

describe('mailSettingsServerErrorKey (FX-078 field-level 400)', () => {
    it('maps every field to the same key the pre-check uses', () => {
        expect(mailSettingsServerErrorKey('host', 'Invalid SMTP host')).toBe('admin.mail.settings.errHost');
        expect(mailSettingsServerErrorKey('port', 'Port must be an integer between 1 and 65535'))
            .toBe('admin.mail.settings.errPort');
        expect(mailSettingsServerErrorKey('security', 'Unknown encryption method'))
            .toBe('admin.mail.settings.errSecurity');
        expect(mailSettingsServerErrorKey('user', 'Invalid account name')).toBe('admin.mail.settings.errUser');
        expect(mailSettingsServerErrorKey('fromName', 'Invalid sender name'))
            .toBe('admin.mail.settings.errFromName');
        expect(mailSettingsServerErrorKey('fromAddress', 'Invalid sender address'))
            .toBe('admin.mail.settings.errFromAddress');
        expect(mailSettingsServerErrorKey('linkBase', 'Invalid site address'))
            .toBe('admin.mail.settings.errLinkBase');
    });

    it('separates the two password refusals by their server message', () => {
        expect(mailSettingsServerErrorKey('password', 'Password is too long'))
            .toBe('admin.mail.settings.errPasswordLength');
        expect(mailSettingsServerErrorKey(
            'password',
            'Password is required because the server or the account changed',
        )).toBe('admin.mail.settings.errPasswordRequired');
    });

    it('returns null for fields it does not know', () => {
        expect(mailSettingsServerErrorKey('unknown', 'x')).toBeNull();
        expect(mailSettingsServerErrorKey(undefined, undefined)).toBeNull();
    });
});

describe('mailSettingsIsDirty (FX-081 unsaved changes)', () => {
    const baseline = mailSettingsFormValues(SAVED_VIEW);

    it('is false for the untouched prefill', () => {
        expect(mailSettingsIsDirty(baseline, baseline)).toBe(false);
        expect(mailSettingsIsDirty(null, baseline)).toBe(false);
        expect(mailSettingsIsDirty(baseline, null)).toBe(false);
    });

    it('turns true on any changed field or any text in the password box', () => {
        expect(mailSettingsIsDirty({ ...baseline, host: 'smtp2.example.com' }, baseline)).toBe(true);
        expect(mailSettingsIsDirty({ ...baseline, password: 'x' }, baseline)).toBe(true);
        expect(mailSettingsIsDirty({ ...baseline, password: ' ' }, baseline)).toBe(true);
        expect(mailSettingsIsDirty({ ...baseline, user: 'x' }, baseline)).toBe(true);
    });
});

describe('mailSettingsSaveAvailable (FX-076)', () => {
    it('needs a ready read and no request in flight', () => {
        expect(mailSettingsSaveAvailable({ state: 'loading', source: 'env', dirty: false, busy: false }))
            .toBe(false);
        expect(mailSettingsSaveAvailable({ state: 'error', source: 'env', dirty: true, busy: false }))
            .toBe(false);
        expect(mailSettingsSaveAvailable({ state: 'ready', source: 'admin', dirty: true, busy: true }))
            .toBe(false);
    });

    it('is available when there are unsaved changes, or whenever the source is not the admin record', () => {
        expect(mailSettingsSaveAvailable({ state: 'ready', source: 'admin', dirty: true, busy: false }))
            .toBe(true);
        expect(mailSettingsSaveAvailable({ state: 'ready', source: 'admin', dirty: false, busy: false }))
            .toBe(false);
        expect(mailSettingsSaveAvailable({ state: 'ready', source: 'env', dirty: false, busy: false }))
            .toBe(true);
        expect(mailSettingsSaveAvailable({ state: 'ready', source: 'env', dirty: true, busy: false }))
            .toBe(true);
    });
});
