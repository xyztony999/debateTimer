import { afterAll, beforeAll, beforeEach, describe, expect, test } from 'bun:test';
import { createCipheriv, hkdfSync, randomBytes } from 'node:crypto';
import { createFakeCollection } from '../test/fakeCollection.js';
import { MAIL_SECURITY_VALUES, isSmtpHost } from './auditLog.js';
import {
    decryptMailPassword,
    encryptMailPassword,
    getMailSettingsView,
    getMailStatus,
    invalidateMailSettingsCache,
    MAIL_KEY_INFO,
    MAIL_SETTINGS_DOC_ID,
    MAIL_USER_VISIBLE,
    resolveEffectiveMailSettings,
    validateMailSettingsInput,
    MailSettingsInputError,
} from './mailSettings.js';
import { TOTP_KEY_ENV } from './totpCrypto.js';

const SMTP_ENV_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'PUBLIC_ORIGIN', TOTP_KEY_ENV];
const savedEnv = {};
beforeAll(() => {
    for (const key of SMTP_ENV_KEYS) {
        savedEnv[key] = process.env[key];
        delete process.env[key];
    }
});
beforeEach(() => {
    for (const key of SMTP_ENV_KEYS) {
        delete process.env[key];
    }
    invalidateMailSettingsCache();
});
afterAll(() => {
    invalidateMailSettingsCache();
    for (const key of SMTP_ENV_KEYS) {
        if (savedEnv[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = savedEnv[key];
        }
    }
});

function setMasterKey(value = randomBytes(32).toString('base64')) {
    process.env[TOTP_KEY_ENV] = value;
    return value;
}

const VALID_BODY = {
    host: 'smtp.example.com',
    port: 587,
    security: 'starttls',
    user: 'mailer@example.com',
    password: '',
    fromName: 'Debate Match Timer',
    fromAddress: 'noreply@example.com',
    linkBase: 'https://example.com',
};

function previousView(overrides = {}) {
    return {
        configured: true,
        source: 'env',
        userVisible: false,
        missing: [],
        hasPassword: false,
        settings: {
            host: 'smtp.example.com', port: 587, security: 'starttls', user: 'mailer@example.com',
            fromName: 'Debate Match Timer', fromAddress: 'noreply@example.com', linkBase: 'https://example.com',
        },
        updatedAt: null,
        updatedBy: null,
        ...overrides,
    };
}

describe('password envelope — HKDF-SHA-256 derived key + AES-256-GCM, write-only', () => {
    test('MAIL_KEY_INFO is the fixed domain-separation info string and the second level is off this round', () => {
        expect(MAIL_KEY_INFO).toBe('debate-timer:mail-smtp-password:v1');
        expect(MAIL_USER_VISIBLE).toBe(false);
    });

    test('round-trips the exact password text (whitespace and unicode preserved) and never stores plaintext', () => {
        setMasterKey();
        const plaintext = '  p@ss w0rd — 密码  ';
        const envelope = encryptMailPassword(plaintext);
        expect(Object.keys(envelope).sort()).toEqual(['authTag', 'iv', 'passEnc']);
        expect(envelope.iv).toMatch(/^[A-Za-z0-9_-]{16}$/);
        expect(envelope.authTag).toMatch(/^[A-Za-z0-9_-]{22}$/);
        expect(JSON.stringify(envelope)).not.toContain(plaintext);
        expect(decryptMailPassword(envelope)).toBe(plaintext);
    });

    test('a fresh random IV is used for every encryption of the same plaintext', () => {
        setMasterKey();
        const first = encryptMailPassword('same-password');
        const second = encryptMailPassword('same-password');
        expect(first.iv).not.toBe(second.iv);
        expect(first.passEnc).not.toBe(second.passEnc);
        expect(first.authTag).not.toBe(second.authTag);
    });

    test('tampering, a malformed envelope, another key or the wrong associated data fails to decrypt', () => {
        const keyA = setMasterKey();
        const envelope = encryptMailPassword('secret-value');
        const tamper = (field, value) => ({ ...envelope, [field]: value });
        // Change the first base64url character: this always changes the
        // decoded bytes (flipping the final character can hit unused padding).
        const flip = (text) => `${text[0] === 'A' ? 'B' : 'A'}${text.slice(1)}`;
        for (const bad of [
            tamper('authTag', flip(envelope.authTag)),
            tamper('passEnc', flip(envelope.passEnc)),
            tamper('iv', flip(envelope.iv)),
            tamper('iv', 'too-short'),
            { iv: envelope.iv, passEnc: envelope.passEnc },
            null,
            'not-an-envelope',
        ]) {
            expect(() => decryptMailPassword(bad)).toThrow();
        }

        // Encrypted under a different derived key.
        process.env[TOTP_KEY_ENV] = randomBytes(32).toString('base64');
        expect(() => decryptMailPassword(envelope)).toThrow();

        // Same derived key but a different AAD (moved to another record).
        process.env[TOTP_KEY_ENV] = keyA;
        const derived = Buffer.from(hkdfSync('sha256', Buffer.from(keyA, 'base64'), Buffer.alloc(0), Buffer.from(MAIL_KEY_INFO), 32));
        const iv = randomBytes(12);
        const cipher = createCipheriv('aes-256-gcm', derived, iv);
        cipher.setAAD(Buffer.from('other_record'));
        const encrypted = Buffer.concat([cipher.update('secret-value', 'utf8'), cipher.final()]);
        const wrongAadEnvelope = {
            iv: iv.toString('base64url'),
            passEnc: encrypted.toString('base64url'),
            authTag: cipher.getAuthTag().toString('base64url'),
        };
        expect(() => decryptMailPassword(wrongAadEnvelope)).toThrow();
    });

    test('without a configured or valid master key encryption and decryption both throw', () => {
        delete process.env[TOTP_KEY_ENV];
        expect(() => encryptMailPassword('secret')).toThrow(TOTP_KEY_ENV);
        expect(() => decryptMailPassword({ iv: 'a'.repeat(16), passEnc: 'x', authTag: 'b'.repeat(22) })).toThrow(TOTP_KEY_ENV);

        process.env[TOTP_KEY_ENV] = 'too-short';
        expect(() => encryptMailPassword('secret')).toThrow(TOTP_KEY_ENV);
    });
});

describe('isSmtpHost / MAIL_SECURITY_VALUES — the same facts as the audit whitelist', () => {
    test('accepts dotted hostnames, IPv4 and bracketed IPv6; rejects everything else', () => {
        expect(MAIL_SECURITY_VALUES).toEqual(['starttls', 'ssl']);
        for (const good of ['smtp.example.com', '192.168.1.10', '[2001:db8::1]', 'localhost']) {
            expect(isSmtpHost(good)).toBe(true);
        }
        for (const bad of [
            '', 'smtp://smtp.example.com', 'smtp.example.com:587', 'smtp.example.com/a', 'u@h.example',
            '-h.example', 'h-.example', 'h..example', 'a'.repeat(254), `${'a'.repeat(64)}.x`, '[not-ip]',
        ]) {
            expect(isSmtpHost(bad)).toBe(false);
        }
    });
});

describe('effective configuration — env fallback mapping and admin precedence', () => {
    test('with no record and no env: source env, configured false, missing in fixed order', async () => {
        const view = await getMailSettingsView();
        expect(view).toEqual({
            configured: false,
            source: 'env',
            userVisible: false,
            missing: ['host', 'from', 'link_base'],
            hasPassword: false,
            settings: {
                host: '', port: 587, security: 'starttls', user: '',
                fromName: '', fromAddress: '', linkBase: '',
            },
            updatedAt: null,
            updatedBy: null,
        });
    });

    test('maps the environment variables exactly like pre-R25 delivery', async () => {
        process.env.SMTP_HOST = '  smtp.example.com  ';
        process.env.SMTP_PORT = '465';
        process.env.SMTP_USER = 'mailer@example.com';
        process.env.SMTP_PASS = 'env-pass';
        process.env.SMTP_FROM = 'Debate Match Timer <Noreply@Example.com>';
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.example/';
        const view = await getMailSettingsView();
        expect(view).toEqual({
            configured: true,
            source: 'env',
            userVisible: false,
            missing: [],
            hasPassword: true,
            settings: {
                host: 'smtp.example.com', port: 465, security: 'ssl',
                user: 'mailer@example.com', fromName: 'Debate Match Timer',
                fromAddress: 'noreply@example.com', linkBase: 'https://debatetimer.example',
            },
            updatedAt: null,
            updatedBy: null,
        });
        expect(await getMailStatus()).toEqual({
            configured: true, source: 'env', userVisible: false, missing: [],
        });
    });

    test('normalizes env host case and account outer spaces so an untouched save keeps the env password', async () => {
        setMasterKey();
        process.env.SMTP_HOST = '  SMTP.Example.COM  ';
        process.env.SMTP_PORT = '587';
        process.env.SMTP_USER = '  Env-User@Example.COM  ';
        process.env.SMTP_PASS = 'env-pass';
        process.env.SMTP_FROM = 'Debate Match Timer <noreply@example.com>';
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.example';
        const view = await getMailSettingsView();
        expect(view.settings.host).toBe('smtp.example.com');
        expect(view.settings.user).toBe('Env-User@Example.COM');

        const body = { ...view.settings, password: '' };
        const result = validateMailSettingsInput(body, view);
        expect(result).toMatchObject({
            host: 'smtp.example.com',
            user: 'Env-User@Example.COM',
            passMode: 'reuse-env',
            password: 'env-pass',
        });
        for (const changed of [{ host: 'smtp2.example.com' }, { user: 'other@example.com' }]) {
            expect(() => validateMailSettingsInput({ ...body, ...changed }, view))
                .toThrow(expect.objectContaining({
                    name: 'MailSettingsInputError',
                    status: 400,
                    field: 'password',
                    message: 'Password is required because the server or the account changed',
                }));
        }
    });

    test('parses SMTP_FROM variants, derives security from the port, and auth requires both user and pass', async () => {
        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_FROM = 'plain@example.com';
        process.env.PUBLIC_ORIGIN = 'https://example.com';
        let view = await getMailSettingsView();
        expect(view.settings.fromName).toBe('');
        expect(view.settings.fromAddress).toBe('plain@example.com');
        expect(view.settings.port).toBe(587);
        expect(view.settings.security).toBe('starttls');
        expect(view.hasPassword).toBe(false);

        process.env.SMTP_PORT = '2525';
        process.env.SMTP_USER = 'user-only';
        view = await getMailSettingsView();
        expect(view.settings.security).toBe('starttls');
        expect(view.hasPassword).toBe(false);

        process.env.SMTP_PASS = 'pass-only';
        process.env.SMTP_FROM = 'Display Name <bad-address>';
        view = await getMailSettingsView();
        expect(view.hasPassword).toBe(true);
        expect(view.settings.fromName).toBe('Display Name');
        expect(view.settings.fromAddress).toBe('');
        expect(view.configured).toBe(false);
        expect(view.missing).toEqual(['from']);
    });

    test('an admin record wins wholesale — env values are not merged in', async () => {
        setMasterKey();
        process.env.SMTP_HOST = 'env.example';
        process.env.SMTP_PORT = '2525';
        process.env.SMTP_USER = 'env-user@example.com';
        process.env.SMTP_PASS = 'env-pass';
        process.env.SMTP_FROM = 'Env <env@example.com>';
        process.env.PUBLIC_ORIGIN = 'https://env.example';
        const appSettings = createFakeCollection();
        await appSettings.insertOne({
            _id: MAIL_SETTINGS_DOC_ID,
            host: 'admin.example', port: 465, security: 'ssl',
            user: 'admin-user@example.com', fromName: 'Admin Sender',
            fromAddress: 'admin@example.com', linkBase: 'https://admin.example',
            pass: encryptMailPassword('admin-secret'), updatedAt: 1766131200000, updatedBy: 'chief',
        });
        const view = await getMailSettingsView(appSettings);
        expect(view).toEqual({
            configured: true,
            source: 'admin',
            userVisible: false,
            missing: [],
            hasPassword: true,
            settings: {
                host: 'admin.example', port: 465, security: 'ssl',
                user: 'admin-user@example.com', fromName: 'Admin Sender',
                fromAddress: 'admin@example.com', linkBase: 'https://admin.example',
            },
            updatedAt: 1766131200000,
            updatedBy: 'chief',
        });
        // No password, ciphertext or envelope in the view.
        const text = JSON.stringify(view);
        for (const secret of ['admin-secret', 'passEnc', 'authTag', '"iv"', '"pass"']) {
            expect(text).not.toContain(secret);
        }
        // The internal effective object carries the envelope for sending only.
        const effective = await resolveEffectiveMailSettings(appSettings);
        expect(effective.envelope).toBeTruthy();
    });

    test('a broken envelope reads as not configured with missing password; other missing fields keep their order', async () => {
        setMasterKey();
        const appSettings = createFakeCollection();
        await appSettings.insertOne({
            _id: MAIL_SETTINGS_DOC_ID,
            host: 'admin.example', port: 587, security: 'starttls',
            user: '', fromName: '', fromAddress: 'admin@example.com', linkBase: 'https://admin.example',
            pass: encryptMailPassword('secret'), updatedAt: 1, updatedBy: 'chief',
        });
        // Swap the master key: the stored envelope can no longer be decrypted.
        setMasterKey();
        let view = await getMailSettingsView(appSettings);
        expect(view).toMatchObject({
            configured: false, source: 'admin', hasPassword: false, missing: ['password'],
        });

        // A hand-damaged record missing other fields lists them in order before password.
        invalidateMailSettingsCache();
        const broken = createFakeCollection([{
            _id: MAIL_SETTINGS_DOC_ID, host: '', port: 587, security: 'starttls',
            user: '', fromName: '', fromAddress: '', linkBase: '', pass: { iv: 'bad' },
        }]);
        view = await getMailSettingsView(broken);
        expect(view.configured).toBe(false);
        expect(view.hasPassword).toBe(false);
        expect(view.missing).toEqual(['host', 'from', 'link_base', 'password']);
    });
});

describe('process-local cache — admin record updatedAt or env changes rebuild; invalidation forces a rebuild', () => {
    test('caches the resolved view until the record updatedAt changes, the environment changes or it is invalidated', async () => {
        setMasterKey();
        const appSettings = createFakeCollection();
        const record = (host, updatedAt) => ({
            _id: MAIL_SETTINGS_DOC_ID, host, port: 587, security: 'starttls',
            user: '', fromName: '', fromAddress: 'admin@example.com', linkBase: 'https://admin.example',
            updatedAt, updatedBy: 'chief',
        });
        await appSettings.insertOne(record('first.example', 1));
        expect((await getMailSettingsView(appSettings)).settings.host).toBe('first.example');

        // Same updatedAt: the cached resolution is returned even if the row
        // behind it were changed without bumping updatedAt.
        await appSettings.replaceOne({ _id: MAIL_SETTINGS_DOC_ID }, record('hidden.example', 1));
        expect((await getMailSettingsView(appSettings)).settings.host).toBe('first.example');

        // A new updatedAt rebuilds.
        await appSettings.replaceOne({ _id: MAIL_SETTINGS_DOC_ID }, record('second.example', 2));
        expect((await getMailSettingsView(appSettings)).settings.host).toBe('second.example');

        // Invalidation forces the next read to rebuild.
        await appSettings.replaceOne({ _id: MAIL_SETTINGS_DOC_ID }, record('third.example', 2));
        expect((await getMailSettingsView(appSettings)).settings.host).toBe('second.example');
        invalidateMailSettingsCache();
        expect((await getMailSettingsView(appSettings)).settings.host).toBe('third.example');

        // Environment source follows environment changes without invalidation.
        invalidateMailSettingsCache();
        process.env.SMTP_HOST = 'env-one.example';
        process.env.SMTP_FROM = 'env@example.com';
        process.env.PUBLIC_ORIGIN = 'https://env.example';
        expect((await getMailSettingsView()).settings.host).toBe('env-one.example');
        process.env.SMTP_HOST = 'env-two.example';
        expect((await getMailSettingsView()).settings.host).toBe('env-two.example');
    });
});

describe('validateMailSettingsInput — defensive unit checks for the pure validator', () => {
    test('normalizes the fields and returns the pending password mode', () => {
        setMasterKey();
        const result = validateMailSettingsInput({
            ...VALID_BODY,
            host: '  SMTP.Example.COM ',
            user: '  User@Example.com ',
            password: '  Secret  ',
            fromName: '  Name ',
            fromAddress: '  Noreply@Example.com ',
            linkBase: ' https://Example.com/// ',
        }, previousView());
        expect(result).toMatchObject({
            host: 'smtp.example.com', port: 587, security: 'starttls',
            user: 'User@Example.com', fromName: 'Name',
            fromAddress: 'noreply@example.com', linkBase: 'https://example.com',
            passMode: 'new', password: '  Secret  ', passwordProvided: true, hasPassword: true,
        });
    });

    test('reuse modes: admin envelope needs no key; env password needs encryption and the key', () => {
        delete process.env[TOTP_KEY_ENV];
        const adminPrev = previousView({
            source: 'admin', hasPassword: true,
            settings: { ...previousView().settings },
        });
        const reuseAdmin = validateMailSettingsInput(VALID_BODY, adminPrev);
        expect(reuseAdmin.passMode).toBe('reuse-admin');
        expect(reuseAdmin.password).toBeNull();
        expect(reuseAdmin.hasPassword).toBe(true);

        process.env.SMTP_PASS = 'env-pass';
        const envPrev = previousView({ source: 'env', hasPassword: true });
        expect(() => validateMailSettingsInput(VALID_BODY, envPrev))
            .toThrow(expect.objectContaining({
                name: 'MailSettingsInputError', status: 400,
                message: 'Passwords cannot be saved on this server yet',
            }));
        setMasterKey();
        const reuseEnv = validateMailSettingsInput(VALID_BODY, envPrev);
        expect(reuseEnv.passMode).toBe('reuse-env');
        expect(reuseEnv.password).toBe('env-pass');
    });

    test('the closed key set comes first and field errors carry the input key', () => {
        expect(() => validateMailSettingsInput({ ...VALID_BODY, pass: {} }, previousView()))
            .toThrow(MailSettingsInputError);
        try {
            validateMailSettingsInput({ ...VALID_BODY, host: 'smtp://bad' }, previousView());
            throw new Error('expected to throw');
        } catch (error) {
            expect(error).toBeInstanceOf(MailSettingsInputError);
            expect(error.status).toBe(400);
            expect(error.field).toBe('host');
            expect(error.message).toBe('Invalid SMTP host');
        }
    });
});
