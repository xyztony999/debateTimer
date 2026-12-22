import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import {
    buildMailLink,
    describeDeliveryError,
    isMailConfigured,
    isMailReady,
    resetMailMessage,
    resolveMailLang,
    sendResetMail,
    sendTestMail,
    sendVerificationMail,
    senderForEffective,
    testMailMessage,
    transportOptionsForEffective,
    verificationMailMessage,
} from './mailer.js';
import { createFakeCollection } from '../test/fakeCollection.js';
import {
    encryptMailPassword,
    invalidateMailSettingsCache,
    resolveEffectiveMailSettings,
} from './mailSettings.js';
import { TOTP_KEY_ENV } from './totpCrypto.js';

const SAVED_ENV = {};
// SITE_PUBLIC_URL joined in R26 (D253): it is the first position of the
// server-default link-base chain, so the suite must isolate it like the rest.
const ENV_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'PUBLIC_ORIGIN', 'SITE_PUBLIC_URL', TOTP_KEY_ENV];

beforeEach(() => {
    for (const key of ENV_KEYS) {
        SAVED_ENV[key] = process.env[key];
        delete process.env[key];
    }
});

afterEach(() => {
    invalidateMailSettingsCache();
    for (const key of ENV_KEYS) {
        if (SAVED_ENV[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = SAVED_ENV[key];
        }
    }
});

describe('two-level availability — configured (first level) and user-visible (second level, always false this round)', () => {
    test('env fallback: configured needs host, sender and a valid PUBLIC_ORIGIN (M-4)', async () => {
        expect(await isMailConfigured()).toBe(false);
        process.env.SMTP_HOST = 'smtp.example.com';
        expect(await isMailConfigured()).toBe(false);
        process.env.SMTP_FROM = 'noreply@example.com';
        expect(await isMailConfigured()).toBe(false);
        process.env.PUBLIC_ORIGIN = 'https://x.example';
        expect(await isMailConfigured()).toBe(true);
    });

    test('the env fallback accepts port/credentials as optional and the http form of the origin', async () => {
        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_FROM = 'noreply@example.com';
        process.env.SMTP_PORT = '465';
        process.env.SMTP_USER = 'u';
        process.env.SMTP_PASS = 'p';
        process.env.PUBLIC_ORIGIN = 'http://192.168.1.10:3001';
        expect(await isMailConfigured()).toBe(true);
    });

    test('a missing or malformed PUBLIC_ORIGIN counts as not configured (M-4)', async () => {
        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_FROM = 'noreply@example.com';
        for (const badOrigin of [undefined, '', 'x.example', 'ftp://x.example', 'https://x.example/app', 'https://x.example/?a=b']) {
            if (badOrigin === undefined) {
                delete process.env.PUBLIC_ORIGIN;
            } else {
                process.env.PUBLIC_ORIGIN = badOrigin;
            }
            expect(await isMailConfigured()).toBe(false);
        }
    });

    test('the cache follows the environment: flipping any of the keys re-evaluates', async () => {
        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_FROM = 'noreply@example.com';
        process.env.PUBLIC_ORIGIN = 'https://x.example';
        expect(await isMailConfigured()).toBe(true);
        delete process.env.SMTP_FROM;
        expect(await isMailConfigured()).toBe(false);
        process.env.SMTP_FROM = 'noreply@example.com';
        process.env.PUBLIC_ORIGIN = 'broken-origin'; // malformed → not configured
        expect(await isMailConfigured()).toBe(false);
    });

    test('isMailReady is the second level and stays false even with a complete configuration (D167)', async () => {
        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_FROM = 'noreply@example.com';
        process.env.PUBLIC_ORIGIN = 'https://x.example';
        expect(await isMailConfigured()).toBe(true);
        expect(await isMailReady()).toBe(false);

        // An admin-saved configuration with a password is configured too —
        // and still not visible to users this round.
        process.env[TOTP_KEY_ENV] = randomBytes(32).toString('base64');
        const appSettings = createFakeCollection();
        await appSettings.insertOne({
            _id: 'mail_smtp', host: 'smtp.admin.example', port: 587, security: 'starttls',
            user: 'mailer@example.com', fromName: 'Admin', fromAddress: 'noreply@example.com',
            linkBase: 'https://admin.example', pass: encryptMailPassword('secret'), updatedAt: 1, updatedBy: 'chief',
        });
        expect(await isMailConfigured(appSettings)).toBe(true);
        expect(await isMailReady(appSettings)).toBe(false);
    });
});

describe('effective configuration → transport and sender (R25)', () => {
    test('the environment source keeps the pre-R25 transport shape verbatim', () => {
        const env = {
            SMTP_HOST: 'smtp.example.com', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'p', SMTP_FROM: 'Env <e@example.com>',
        };
        expect(transportOptionsForEffective({ source: 'env' }, env)).toEqual({
            host: 'smtp.example.com', port: 465, secure: true, auth: { user: 'u', pass: 'p' },
        });
        expect(transportOptionsForEffective({ source: 'env' }, { SMTP_HOST: 'h' })).toEqual({
            host: 'h', port: 587, secure: false, auth: undefined,
        });
        // Auth only when both keys are non-empty (existing behaviour).
        expect(transportOptionsForEffective({ source: 'env' }, {
            SMTP_HOST: 'h', SMTP_USER: 'u',
        }).auth).toBeUndefined();
        expect(senderForEffective({ source: 'env' }, { SMTP_FROM: 'Env <e@example.com>' })).toBe('Env <e@example.com>');
    });

    test('the admin source maps security to secure/requireTLS, decrypts the password only here, and formats the sender', async () => {
        process.env[TOTP_KEY_ENV] = randomBytes(32).toString('base64');
        const secret = '  pass with spaces  ';
        const appSettings = createFakeCollection();
        await appSettings.insertOne({
            _id: 'mail_smtp', host: 'smtp.admin.example', port: 587, security: 'starttls',
            user: 'mailer@example.com', fromName: 'Admin Mailer', fromAddress: 'noreply@example.com',
            linkBase: 'https://admin.example', pass: encryptMailPassword(secret), updatedAt: 1, updatedBy: 'chief',
        });
        const effective = await resolveEffectiveMailSettings(appSettings);
        expect(transportOptionsForEffective(effective, {})).toEqual({
            host: 'smtp.admin.example', port: 587, secure: false, requireTLS: true,
            auth: { user: 'mailer@example.com', pass: secret },
        });
        expect(senderForEffective(effective, { SMTP_FROM: 'env@example.com' })).toBe('Admin Mailer <noreply@example.com>');

        await appSettings.replaceOne({ _id: 'mail_smtp' }, {
            _id: 'mail_smtp', host: 'smtp.admin.example', port: 465, security: 'ssl',
            user: '', fromName: '', fromAddress: 'noreply@example.com',
            linkBase: 'https://admin.example', pass: encryptMailPassword(secret), updatedAt: 2, updatedBy: 'chief',
        });
        invalidateMailSettingsCache();
        const ssl = await resolveEffectiveMailSettings(appSettings);
        expect(transportOptionsForEffective(ssl, {})).toEqual({
            host: 'smtp.admin.example', port: 465, secure: true, requireTLS: false, auth: undefined,
        });
        // Empty user: the password is stored but never used for auth; sender
        // falls back to the bare address.
        expect(senderForEffective(ssl, {})).toBe('noreply@example.com');

        await appSettings.replaceOne({ _id: 'mail_smtp' }, {
            _id: 'mail_smtp', host: 'smtp.admin.example', port: 587, security: 'starttls',
            user: 'mailer@example.com', fromName: '', fromAddress: 'noreply@example.com',
            linkBase: 'https://admin.example', updatedAt: 3, updatedBy: 'chief',
        });
        invalidateMailSettingsCache();
        const noPass = await resolveEffectiveMailSettings(appSettings);
        expect(transportOptionsForEffective(noPass, {}).auth).toBeUndefined();
    });
});

describe('language — the requested one, or English (EP-I18N-01)', () => {
    test('supported languages pass through, anything else falls back to en', () => {
        for (const lng of ['en', 'fr-CA', 'zh-Hans']) {
            expect(resolveMailLang(lng)).toBe(lng);
        }
        for (const bad of [undefined, null, '', 'zh-CN', 'de', 'FR-ca', 'en-US']) {
            expect(resolveMailLang(bad)).toBe('en');
        }
    });
});

describe('message texts — R23 §8.2/§8.3 verbatim, three languages each', () => {
    const link = 'https://debatetimer.tonyxyz.com/reset-password?token=abc123';

    test('reset mail subjects', () => {
        expect(resetMailMessage('zh-Hans', link).subject).toBe('重置你的 Debate Match Timer 密码');
        expect(resetMailMessage('en', link).subject).toBe('Reset your Debate Match Timer password');
        expect(resetMailMessage('fr-CA', link).subject).toBe('Réinitialiser votre mot de passe Debate Match Timer');
    });

    test('reset mail bodies carry the purpose, the link, the 24 h rule and the ignore line', () => {
        const zh = resetMailMessage('zh-Hans', link);
        expect(zh.text).toContain('有人请求重置与这个邮箱关联的 Debate Match Timer 账号的密码。');
        expect(zh.text).toContain(link);
        expect(zh.text).toContain('这个链接 24 小时内有效，只能使用一次；再次请求重置会使它作废。');
        expect(zh.text).toContain('如果不是你本人操作，请忽略这封邮件，你的账号不会受影响，密码不会被更改。');
        expect(zh.text.endsWith('—— Debate Match Timer')).toBe(true);

        const en = resetMailMessage('en', link);
        expect(en.text).toContain('Someone asked to reset the password of the Debate Match Timer account linked to this email address.');
        expect(en.text).toContain('The link works for 24 hours and can be used once; requesting another reset invalidates it.');
        expect(en.text).toContain('If this wasn\'t you, ignore this email. Your account is safe and your password hasn\'t been changed.');

        const fr = resetMailMessage('fr-CA', link);
        expect(fr.text).toContain('Quelqu’un a demandé la réinitialisation du mot de passe du compte Debate Match Timer associé à cette adresse courriel.');
        expect(fr.text).toContain('Ce lien est valable 24 heures et à usage unique ; une nouvelle demande l’invalide.');
        expect(fr.text).toContain('Si ce n’est pas vous, ignorez ce courriel. Votre compte est intact et votre mot de passe n’a pas été modifié.');
    });

    test('verification mail subjects and bodies', () => {
        expect(verificationMailMessage('zh-Hans', link).subject).toBe('确认你的 Debate Match Timer 邮箱');
        expect(verificationMailMessage('en', link).subject).toBe('Confirm your Debate Match Timer email');
        expect(verificationMailMessage('fr-CA', link).subject).toBe('Confirmer votre adresse courriel Debate Match Timer');

        const zh = verificationMailMessage('zh-Hans', link);
        expect(zh.text).toContain('有人为这个邮箱关联的 Debate Match Timer 账号发起了邮箱验证。');
        expect(zh.text).toContain(link);
        expect(zh.text).toContain('在验证完成之前，该账号不会与这个邮箱关联，你可以不做任何处理。');

        const en = verificationMailMessage('en', link);
        expect(en.text).toContain('Someone started email verification for the Debate Match Timer account linked to this email address.');
        expect(en.text).toContain('Until the verification is completed, the account is not linked to this address, and you don\'t need to do anything.');

        const fr = verificationMailMessage('fr-CA', link);
        expect(fr.text).toContain('Quelqu’un a lancé la vérification du courriel du compte Debate Match Timer associé à cette adresse.');
        expect(fr.text).toContain('Tant que la vérification n’est pas terminée, le compte n’est pas associé à cette adresse ; vous n’avez rien à faire.');
    });

    test('an unknown language falls back to the English message, link included', () => {
        const message = resetMailMessage('de', link);
        expect(message.subject).toBe('Reset your Debate Match Timer password');
        expect(message.text).toContain(link);
    });

    test('plain text only — no HTML anywhere in the bodies', () => {
        for (const message of [resetMailMessage('en', link), resetMailMessage('zh-Hans', link), resetMailMessage('fr-CA', link),
            verificationMailMessage('en', link), verificationMailMessage('zh-Hans', link), verificationMailMessage('fr-CA', link)]) {
            expect(message.text).not.toMatch(/<[^>]+>/);
        }
    });
});

describe('sending — the envelope only; bodies and links never logged', () => {
    function capturingTransport() {
        const sent = [];
        return { sent, async sendMail(message) { sent.push(message); } };
    }

    beforeEach(() => {
        process.env.SMTP_FROM = 'Debate Match Timer <noreply@debatetimer.tonyxyz.com>';
        // R26 (D253): on the server-default source the link base is the
        // effective site public address — the env chain, not the caller's
        // `origin` argument (the routes pass it, the mailer ignores it).
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com';
    });

    test('sendResetMail hands the transport the HTML-plus-text envelope of the default template', async () => {
        const transport = capturingTransport();
        await sendResetMail(
            { to: 'alice@example.com', lng: 'zh-Hans', token: 'a'.repeat(64), origin: 'https://debatetimer.tonyxyz.com' },
            { transport },
        );
        expect(transport.sent).toHaveLength(1);
        const message = transport.sent[0];
        expect(message.from).toBe('Debate Match Timer <noreply@debatetimer.tonyxyz.com>');
        expect(message.to).toBe('alice@example.com');
        expect(message.subject).toBe('重置你的 Debate Match Timer 密码');
        const link = `https://debatetimer.tonyxyz.com/reset-password?token=${'a'.repeat(64)}`;
        // R24: the plain-text alternative is derived from the sanitised HTML
        // and equals the registered R23 wording word for word.
        expect(message.text).toContain(link);
        expect(message.text).toBe(resetMailMessage('zh-Hans', link).text);
        // The HTML part carries the real link inside the sanitised template.
        expect(typeof message.html).toBe('string');
        expect(message.html).toContain(`href="${link}"`);
        expect(message.html).not.toContain('{{link}}');
        expect(message.html).not.toContain('<script');
    });

    test('sendVerificationMail points at /verify-email and honours the language fallback', async () => {
        const transport = capturingTransport();
        process.env.PUBLIC_ORIGIN = 'http://192.168.1.10:3001';
        await sendVerificationMail(
            { to: 'bob@example.com', lng: 'de', token: 'b'.repeat(64), origin: 'http://192.168.1.10:3001/' },
            { transport },
        );
        const message = transport.sent[0];
        expect(message.subject).toBe('Confirm your Debate Match Timer email');
        const link = `http://192.168.1.10:3001/verify-email?token=${'b'.repeat(64)}`;
        expect(message.text).toBe(verificationMailMessage('en', link).text);
        expect(message.html).toContain(`href="${link}"`);
    });

    test('the link base follows the site address chain: SITE_PUBLIC_URL wins, the origin argument is ignored (R26 D253)', async () => {
        process.env.SITE_PUBLIC_URL = 'https://site.example';
        const transport = capturingTransport();
        const token = 'e'.repeat(64);
        await sendResetMail(
            { to: 'alice@example.com', lng: 'en', token, origin: 'https://attacker.example' },
            { transport },
        );
        expect(transport.sent[0].text).toContain(`https://site.example/reset-password?token=${token}`);
        expect(transport.sent[0].text).not.toContain('debatetimer.tonyxyz.com');
        expect(transport.sent[0].text).not.toContain('attacker.example');
    });

    test('a failing transport propagates — the caller decides what the response says', async () => {
        const transport = { async sendMail() { throw new Error('connect ECONNREFUSED'); } };
        await expect(sendResetMail(
            { to: 'alice@example.com', lng: 'en', token: 'c'.repeat(64), origin: 'https://x.example' },
            { transport },
        )).rejects.toThrow('connect ECONNREFUSED');
    });

    test('buildMailLink strips a trailing slash from the origin', () => {
        expect(buildMailLink('https://x.example///', '/reset-password', 't')).toBe('https://x.example/reset-password?token=t');
    });

    test('an admin-saved configuration wins wholesale: link base and sender come from the record (R25)', async () => {
        process.env[TOTP_KEY_ENV] = randomBytes(32).toString('base64');
        const appSettings = createFakeCollection();
        await appSettings.insertOne({
            _id: 'mail_smtp', host: 'smtp.admin.example', port: 587, security: 'starttls',
            user: 'mailer@example.com', fromName: 'Admin Mailer', fromAddress: 'noreply@example.com',
            linkBase: 'https://admin.example', pass: encryptMailPassword('app-password'), updatedAt: 1, updatedBy: 'chief',
        });
        const transport = capturingTransport();
        const token = 'd'.repeat(64);
        await sendResetMail(
            { to: 'alice@example.com', lng: 'en', token, origin: 'https://ignored.example' },
            { transport, templates: appSettings },
        );
        const reset = transport.sent[0];
        expect(reset.from).toBe('Admin Mailer <noreply@example.com>');
        expect(reset.text).toContain(`https://admin.example/reset-password?token=${token}`);
        expect(reset.text).not.toContain('ignored.example');

        await sendVerificationMail(
            { to: 'bob@example.com', lng: 'en', token, origin: 'https://ignored.example' },
            { transport, templates: appSettings },
        );
        expect(transport.sent[1].from).toBe('Admin Mailer <noreply@example.com>');
        expect(transport.sent[1].text).toContain(`https://admin.example/verify-email?token=${token}`);

        await sendTestMail('chief@example.com', 'en', { transport, templates: appSettings });
        expect(transport.sent[2].from).toBe('Admin Mailer <noreply@example.com>');
    });
});

describe('testMailMessage / sendTestMail — the fixed admin test send (R24 D160)', () => {
    function capturingTransport() {
        const sent = [];
        return { sent, async sendMail(message) { sent.push(message); } };
    }

    test('the three languages carry their fixed subjects and bodies with the send time', () => {
        const zh = testMailMessage('zh-Hans');
        expect(zh.subject).toBe('Debate Match Timer 测试邮件');
        expect(zh.text).toContain('这是一封测试邮件，由管理员在后台「邮件」区域发出。');
        expect(zh.text).toContain('发信时间：');

        const en = testMailMessage('en');
        expect(en.subject).toBe('Debate Match Timer test email');
        expect(en.text).toContain('This is a test email sent by an administrator from the admin area.');
        expect(en.text).toContain('Sent at: ');

        const fr = testMailMessage('fr-CA');
        expect(fr.subject).toBe('Courriel de test Debate Match Timer');
        expect(fr.text).toContain('Ceci est un courriel de test envoyé par un administrateur depuis la zone d’administration.');
        expect(fr.text).toContain('Envoyé le : ');

        // Language fallback like every mail path (EP-I18N-01 → en).
        expect(testMailMessage('de').subject).toBe(en.subject);
    });

    test('the copy holds no keys, no configuration values, no tokens — ever', () => {
        for (const lng of ['zh-Hans', 'en', 'fr-CA', 'de']) {
            const { subject, text } = testMailMessage(lng);
            const whole = `${subject}\n${text}`;
            expect(whole).not.toMatch(/[0-9a-f]{64}/); // no token-shaped value
            expect(whole.toLowerCase()).not.toContain('smtp');
            expect(whole.toLowerCase()).not.toContain('password');
            expect(whole.toLowerCase()).not.toContain('secret');
            expect(whole.toLowerCase()).not.toContain('{{'); // no placeholder escapes
        }
    });

    test('the envelope is plain text only and waits for the transport result', async () => {
        const transport = capturingTransport();
        const at = new Date('2026-12-20T06:02:00Z');
        await sendTestMail('chief@example.com', 'en', { transport, now: at });
        const message = transport.sent[0];
        expect(message.to).toBe('chief@example.com');
        expect(message.subject).toBe('Debate Match Timer test email');
        expect(message.text).toContain('Sent at: ');
        expect(message.html).toBeUndefined(); // no HTML version — layout is the preview's job
        // A failing transport propagates: the route turns it into sent:false.
        const failing = { async sendMail() { throw new Error('connect ECONNREFUSED'); } };
        await expect(sendTestMail('chief@example.com', 'en', { transport: failing }))
            .rejects.toThrow('connect ECONNREFUSED');
    });

    test('the brand word follows the effective site name (R26 D238), plain text in headers and body', async () => {
        const at = new Date('2026-12-20T06:02:00Z');
        // Unset → built-in brand, byte for byte.
        expect(testMailMessage('zh-Hans', at).subject).toBe('Debate Match Timer 测试邮件');
        // Direct unit parameter.
        const named = testMailMessage('en', at, '社团杯计时器');
        expect(named.subject).toBe('社团杯计时器 test email');
        expect(named.text).toContain('Sent at: ');
        expect(named.text.endsWith('—— 社团杯计时器')).toBe(true);
        expect(named.text).not.toContain('Debate Match Timer');
        // A stored branding record flows through sendTestMail; a broken read
        // keeps the built-in brand.
        const transport = capturingTransport();
        const appSettings = createFakeCollection([{
            _id: 'site_branding', siteName: '社团杯计时器', primaryColor: '#1e3a5f',
            publicBaseUrl: 'https://x.example', siteMode: 'site', updatedAt: 1, updatedBy: 'chief',
        }]);
        await sendTestMail('chief@example.com', 'zh-Hans', { transport, now: at, templates: appSettings });
        expect(transport.sent[0].subject).toBe('社团杯计时器 测试邮件');
        expect(transport.sent[0].text).toContain('—— 社团杯计时器');
        // A broken BRANDING read keeps the built-in brand (the mail-settings
        // read beside it answers normally).
        const brandingBroken = {
            findOne(query) {
                if (query._id === 'site_branding') {
                    throw new Error('db down');
                }
                return null;
            },
        };
        await sendTestMail('chief@example.com', 'zh-Hans', { transport, now: at, templates: brandingBroken });
        expect(transport.sent[1].subject).toBe('Debate Match Timer 测试邮件');
    });
});

describe('describeDeliveryError — a log-safe summary; no full address, link or token in the text', () => {
    test('an SMTP rejection text keeps code/command/responseCode and redacts the recipient address', () => {
        const error = new Error('550 5.1.1 <alice@example.com>: Recipient address rejected');
        error.code = 'EENVELOPE';
        error.command = 'RCPT TO';
        error.responseCode = 550;
        // The raw `response` field echoes the address too — it must never be read.
        error.response = '550 5.1.1 <alice@example.com>: Recipient address rejected';
        const summary = describeDeliveryError(error);
        expect(summary).toContain('code=EENVELOPE');
        expect(summary).toContain('command=RCPT TO');
        expect(summary).toContain('responseCode=550');
        expect(summary).toContain('Recipient address rejected');
        expect(summary).toContain('<[address]>');
        expect(summary).not.toContain('alice@example.com');
    });

    test('a text carrying the reset link and its one-time token redacts the whole URL', () => {
        const token = 'a'.repeat(64);
        const error = new Error(`Delivery failed: https://debatetimer.tonyxyz.com/reset-password?token=${token} refused`);
        const summary = describeDeliveryError(error);
        expect(summary).toContain('[link]');
        expect(summary).not.toContain('debatetimer.tonyxyz.com');
        expect(summary).not.toContain(token);
        expect(summary).not.toContain('[token]'); // the token travelled inside the URL, redacted whole
    });

    test('a bare 64-hex token outside a URL is replaced by [token]', () => {
        const token = 'b'.repeat(64);
        const summary = describeDeliveryError(new Error(`token ${token} rejected`));
        expect(summary).toBe('token [token] rejected');
        expect(summary).not.toContain(token);
    });

    test('a database duplicate-key error redacts the address echoed in its message', () => {
        const error = new Error('E11000 duplicate key error collection: debate.users index: email.address dup key: { email.address: "alice@example.com" }');
        error.code = 11000;
        const summary = describeDeliveryError(error);
        expect(summary).toContain('code=11000');
        expect(summary).toContain('dup key: { email.address: "[address]" }');
        expect(summary).not.toContain('alice@example.com');
    });

    test('an error without a message names its type instead', () => {
        expect(describeDeliveryError(new TypeError())).toBe('TypeError');
        expect(describeDeliveryError(new Error(''))).toBe('Error');
        expect(describeDeliveryError({})).toBe('object');
        // The code fields still come along when present.
        expect(describeDeliveryError({ code: 11000 })).toBe('code=11000 — object');
        expect(describeDeliveryError(null)).toBe('null');
        expect(describeDeliveryError(undefined)).toBe('undefined');
    });
});
