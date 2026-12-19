import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import {
    buildMailLink,
    describeDeliveryError,
    isMailReady,
    resetMailMessage,
    resolveMailLang,
    sendResetMail,
    sendVerificationMail,
    verificationMailMessage,
} from './mailer.js';

const SAVED_ENV = {};
const ENV_KEYS = ['SMTP_HOST', 'SMTP_PORT', 'SMTP_USER', 'SMTP_PASS', 'SMTP_FROM', 'PUBLIC_ORIGIN'];

beforeEach(() => {
    for (const key of ENV_KEYS) {
        SAVED_ENV[key] = process.env[key];
        delete process.env[key];
    }
});

afterEach(() => {
    for (const key of ENV_KEYS) {
        if (SAVED_ENV[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = SAVED_ENV[key];
        }
    }
});

describe('SMTP readiness — SMTP_HOST and SMTP_FROM together with a valid PUBLIC_ORIGIN, or nothing (M-4)', () => {
    test('not configured: neither key, or only one of the two', () => {
        expect(isMailReady({})).toBe(false);
        expect(isMailReady({ SMTP_HOST: 'smtp.example.com' })).toBe(false);
        expect(isMailReady({ SMTP_FROM: 'noreply@example.com' })).toBe(false);
        expect(isMailReady({ SMTP_HOST: '', SMTP_FROM: 'noreply@example.com' })).toBe(false);
    });

    test('configured once both keys and a valid PUBLIC_ORIGIN are present — port/credentials are optional', () => {
        expect(isMailReady({ SMTP_HOST: 'x', SMTP_FROM: 'y' })).toBe(false); // M-4: no link base, no mail
        expect(isMailReady({
            SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'noreply@example.com', PUBLIC_ORIGIN: 'https://x.example',
        })).toBe(true);
        expect(isMailReady({
            SMTP_HOST: 'x', SMTP_FROM: 'y', SMTP_PORT: '465', SMTP_USER: 'u', SMTP_PASS: 'p',
            PUBLIC_ORIGIN: 'http://192.168.1.10:3001',
        })).toBe(true);
    });

    test('a missing or malformed PUBLIC_ORIGIN counts as not configured (M-4)', () => {
        for (const badOrigin of [undefined, '', 'x.example', 'ftp://x.example', 'https://x.example/app', 'https://x.example/?a=b']) {
            expect(isMailReady({ SMTP_HOST: 'smtp.example.com', SMTP_FROM: 'noreply@example.com', PUBLIC_ORIGIN: badOrigin }))
                .toBe(false);
        }
    });

    test('the probe is cached per environment: flipping any of the three keys re-evaluates', () => {
        process.env.SMTP_HOST = 'smtp.example.com';
        process.env.SMTP_FROM = 'noreply@example.com';
        process.env.PUBLIC_ORIGIN = 'https://x.example';
        expect(isMailReady()).toBe(true);
        delete process.env.SMTP_FROM;
        expect(isMailReady()).toBe(false); // cache invalidated by the env change
        process.env.SMTP_FROM = 'noreply@example.com';
        process.env.PUBLIC_ORIGIN = 'broken-origin'; // malformed → not configured
        expect(isMailReady()).toBe(false);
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
    });

    test('sendResetMail hands the transport the full plain-text envelope', async () => {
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
        expect(message.text).toContain(`https://debatetimer.tonyxyz.com/reset-password?token=${'a'.repeat(64)}`);
    });

    test('sendVerificationMail points at /verify-email and honours the language fallback', async () => {
        const transport = capturingTransport();
        await sendVerificationMail(
            { to: 'bob@example.com', lng: 'de', token: 'b'.repeat(64), origin: 'http://192.168.1.10:3001/' },
            { transport },
        );
        const message = transport.sent[0];
        expect(message.subject).toBe('Confirm your Debate Match Timer email');
        expect(message.text).toContain(`http://192.168.1.10:3001/verify-email?token=${'b'.repeat(64)}`);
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
