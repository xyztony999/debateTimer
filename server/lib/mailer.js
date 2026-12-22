/**
 * Mail delivery for password recovery and email verification (rounds R23/R24).
 *
 * S-01 decides when to send, what to say and in which language; this module
 * delivers over generic SMTP (P-06). "Configured" means BOTH SMTP_HOST and
 * SMTP_FROM are set AND PUBLIC_ORIGIN is a valid link origin — anything less
 * is treated as not configured, and the whole mail surface stays down rather
 * than half-working (R23 D96, same pattern as the missing TOTP master key).
 * The probe result is cached per process: the environment does not change
 * while the server runs.
 *
 * Since R24 the subject and body come from the editable mail templates
 * (mailTemplates.renderMailMessage): the message carries the sanitised HTML
 * plus a plain-text alternative derived from it. When no template record is
 * editable or rendering fails, the built-in default is used — whose derived
 * plain text IS the registered R23 §8.2/§8.3 wording kept verbatim in
 * resetMailMessage/verificationMailMessage below (they remain the copy
 * source for the default templates and the derivation test baseline).
 * Delivery never fails because a template did (P-06 B1).
 *
 * Since R25 the transport, sender and link base come from the effective mail
 * settings (mailSettings.resolveEffectiveMailSettings): the admin-saved
 * configuration wins as a whole, the environment variables are the fallback
 * (D168). Since R26 (D253) the server-default source's link base is the
 * effective site public address (SITE_PUBLIC_URL → PUBLIC_ORIGIN chain,
 * resolved inside the mail settings), and the brand word in the built-in
 * copies follows the effective site name (D238). "Configured"
 * (isMailConfigured) answers whether the server can send mail; "ready"
 * (isMailReady) answers whether the user-facing mail surface is
 * open — configured AND the privacy notice covers email — and stays false
 * this round (D167). Both are async because the decision reads the database;
 * callers must await them and pass the app_settings collection.
 *
 * Mail bodies, links and addresses are never logged: a delivery failure is
 * logged as the event name plus describeDeliveryError(error) — a fixed-shape
 * summary that redacts addresses, URLs and 64-hex tokens out of the message
 * text (provider bounce texts routinely echo the recipient address, and
 * database errors echo the duplicate key value, so the raw error object
 * never reaches the log).
 */
import nodemailer from 'nodemailer';
import {
    RESET_LINK_PATH,
    VERIFY_LINK_PATH,
    buildTokenLink,
} from './resetTokens.js';
import { BRAND_NAME, renderMailMessage } from './mailTemplates.js';
import {
    decryptMailPassword,
    getMailStatus,
    resolveEffectiveMailSettings,
} from './mailSettings.js';
import { resolveSiteBranding } from './siteBranding.js';

const SUPPORTED_LANGS = Object.freeze(['en', 'fr-CA', 'zh-Hans']);

// Log redaction for delivery/database errors (R23 §8.1 "no full addresses in
// server logs"). Only these four fields are read; the rest of the error
// (envelope, body, stack, config) is dropped. SMTP rejection texts echo the
// recipient ("550 5.1.1 <user@example.com>: Recipient address rejected"), and
// links carry the one-time token, so both are redacted too.
const LOG_EMAIL_RE = /[A-Za-z0-9._%+'-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
const LOG_URL_RE = /https?:\/\/[^\s<>"']+/gi;
const LOG_TOKEN_RE = /\b[0-9a-fA-F]{64}\b/g;

/**
 * Pure summary of a delivery (or database) error that is safe to log: takes
 * only `code`, `command`, `responseCode` and the message text, with email
 * addresses replaced by [address], URLs by [link] and 64-hex tokens by
 * [token]. Without a message it names the error's type instead.
 */
export function describeDeliveryError(error) {
    const parts = [];
    if (error?.code !== undefined && error?.code !== null) {
        parts.push(`code=${String(error.code)}`);
    }
    if (typeof error?.command === 'string' && error.command !== '') {
        parts.push(`command=${error.command}`);
    }
    if (error?.responseCode !== undefined && error?.responseCode !== null) {
        parts.push(`responseCode=${String(error.responseCode)}`);
    }
    const summary = typeof error?.message === 'string' && error.message !== ''
        ? error.message.replace(LOG_URL_RE, '[link]').replace(LOG_EMAIL_RE, '[address]').replace(LOG_TOKEN_RE, '[token]')
        : error === null || error === undefined
            ? String(error)
            : error?.name ?? typeof error;
    return parts.length > 0 ? `${parts.join(' ')} — ${summary}` : summary;
}

/** Language of a mail: the requested one, or English when absent/unknown. */
export function resolveMailLang(lng) {
    return SUPPORTED_LANGS.includes(lng) ? lng : 'en';
}

// --- Background deliveries (M-2) -------------------------------------------
// The password-request route answers before it touches any account data, so
// its mail work runs after the response. In-flight tasks are tracked so a
// failure is always handed to the route's onFailure (never an unhandled
// rejection) and tests can wait for everything to settle.

const inFlightDeliveries = new Set();

/**
 * Runs `task()` in the background: the route has already answered. A failure
 * is handed to `onFailure` — nothing here rejects, so no unhandled rejection
 * can ever reach the process-level handler.
 */
export function deliverInBackground(task, onFailure) {
    const running = (async () => {
        try {
            await task();
        } catch (error) {
            onFailure(error);
        }
    })();
    inFlightDeliveries.add(running);
    running.then(() => {
        inFlightDeliveries.delete(running);
    }, () => {
        inFlightDeliveries.delete(running);
    });
    return running;
}

/** Resolves once every background delivery handed to deliverInBackground so far has settled. Test hook. */
export async function settleDeliveries() {
    while (inFlightDeliveries.size > 0) {
        await Promise.all([...inFlightDeliveries]);
    }
}

/**
 * First level (R25, D198): is the mail service configured? Host, sender and a
 * valid link base are present and, when the admin record carries a password
 * envelope, the envelope decrypts. Reads the effective configuration through
 * the mailSettings cache; async because the admin record lives in the
 * database. Callers must await it.
 */
export async function isMailConfigured(appSettings = null) {
    return (await getMailStatus(appSettings)).configured;
}

/**
 * Second level (R25, D198/D205): is the user-facing mail surface open? True
 * only when the mail service is configured AND the current privacy notice
 * covers email — this round the latter is the constant MAIL_USER_VISIBLE =
 * false, so this always resolves to false (D167). STATUS mailReady and the
 * three user-side entry points key off this; async, so callers must await.
 */
export async function isMailReady(appSettings = null) {
    return (await getMailStatus(appSettings)).userVisible;
}

/**
 * Nodemailer transport options for an effective configuration (pure except
 * for decrypting the admin password envelope at delivery time). The
 * environment source keeps the pre-R25 shape verbatim: port defaults to 587,
 * 465 is implicit TLS, auth only when both user and password are set. The
 * admin source maps `security`: ssl → implicit TLS, starttls → required TLS
 * upgrade (no plaintext downgrade), and authenticates only when both the
 * account and the decrypted password are non-empty.
 */
export function transportOptionsForEffective(effective, env = process.env) {
    if (effective.source !== 'admin') {
        const port = Number(env.SMTP_PORT) || 587;
        return {
            host: env.SMTP_HOST,
            port,
            // 465 is implicit TLS; 587 (default) speaks STARTTLS on connect.
            secure: port === 465,
            // Authentication is optional — an unauthenticated internal relay works.
            auth: env.SMTP_USER && env.SMTP_PASS ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
        };
    }
    let password = null;
    if (effective.envelope) {
        password = decryptMailPassword(effective.envelope);
    }
    return {
        host: effective.host,
        port: effective.port,
        secure: effective.security === 'ssl',
        requireTLS: effective.security === 'starttls',
        auth: effective.user && password ? { user: effective.user, pass: password } : undefined,
    };
}

/** Envelope `from` value for an effective configuration. */
export function senderForEffective(effective, env = process.env) {
    if (effective.source !== 'admin') {
        return env.SMTP_FROM;
    }
    return effective.fromName
        ? `${effective.fromName} <${effective.fromAddress}>`
        : effective.fromAddress;
}

function createTransportForEffective(effective, env = process.env) {
    return nodemailer.createTransport(transportOptionsForEffective(effective, env));
}

function stripTrailingSlash(origin) {
    return String(origin ?? '').replace(/\/+$/, '');
}

export function buildMailLink(origin, path, token) {
    return buildTokenLink(stripTrailingSlash(origin), path, token);
}

/** Message for the reset mail (R23 §8.2) in `lng`, with the link in place. Keep
 * in sync with the default password_reset templates in mailTemplates.js — the
 * derived plain text of those templates must equal this output word for word
 * (with the same brand word; a configured site name replaces it in both). */
export function resetMailMessage(lng, link) {
    const lang = resolveMailLang(lng);
    if (lang === 'zh-Hans') {
        return {
            subject: '重置你的 Debate Match Timer 密码',
            text: [
                '有人请求重置与这个邮箱关联的 Debate Match Timer 账号的密码。',
                '',
                '如果是你本人操作，请打开下面的链接设置新密码：',
                '',
                link,
                '',
                '这个链接 24 小时内有效，只能使用一次；再次请求重置会使它作废。',
                '链接过期或无法使用时，请回到登录页的「忘记密码？」重新请求，或联系管理员。',
                '',
                '如果不是你本人操作，请忽略这封邮件，你的账号不会受影响，密码不会被更改。',
                '',
                '—— Debate Match Timer',
            ].join('\n'),
        };
    }
    if (lang === 'fr-CA') {
        return {
            subject: 'Réinitialiser votre mot de passe Debate Match Timer',
            text: [
                'Quelqu’un a demandé la réinitialisation du mot de passe du compte Debate Match Timer associé à cette adresse courriel.',
                '',
                'S’il s’agit de vous, ouvrez le lien ci-dessous pour choisir un nouveau mot de passe :',
                '',
                link,
                '',
                'Ce lien est valable 24 heures et à usage unique ; une nouvelle demande l’invalide.',
                'Si le lien a expiré ou ne fonctionne pas, revenez à « Mot de passe oublié ? » sur la page de connexion pour redemander un courriel, ou contactez l’administrateur.',
                '',
                'Si ce n’est pas vous, ignorez ce courriel. Votre compte est intact et votre mot de passe n’a pas été modifié.',
                '',
                '—— Debate Match Timer',
            ].join('\n'),
        };
    }
    return {
        subject: 'Reset your Debate Match Timer password',
        text: [
            'Someone asked to reset the password of the Debate Match Timer account linked to this email address.',
            '',
            'If this was you, open the link below to choose a new password:',
            '',
            link,
            '',
            'The link works for 24 hours and can be used once; requesting another reset invalidates it.',
            'If the link has expired or doesn\'t work, go to "Forgot password?" on the sign-in page and request a new email, or contact the administrator.',
            '',
            'If this wasn\'t you, ignore this email. Your account is safe and your password hasn\'t been changed.',
            '',
            '—— Debate Match Timer',
        ].join('\n'),
    };
}

/** Message for the verification mail (R23 §8.3) in `lng`, with the link in place. */
export function verificationMailMessage(lng, link) {
    const lang = resolveMailLang(lng);
    if (lang === 'zh-Hans') {
        return {
            subject: '确认你的 Debate Match Timer 邮箱',
            text: [
                '有人为这个邮箱关联的 Debate Match Timer 账号发起了邮箱验证。',
                '',
                '如果是你本人操作，请打开下面的链接完成验证：',
                '',
                link,
                '',
                '这个链接 24 小时内有效，只能使用一次；重新发起验证会使它作废。',
                '链接过期或无法使用时，请登录后在设置页的「账号与安全」里重新发送验证邮件。',
                '',
                '如果不是你本人操作，请忽略这封邮件。在验证完成之前，该账号不会与这个邮箱关联，你可以不做任何处理。',
                '',
                '—— Debate Match Timer',
            ].join('\n'),
        };
    }
    if (lang === 'fr-CA') {
        return {
            subject: 'Confirmer votre adresse courriel Debate Match Timer',
            text: [
                'Quelqu’un a lancé la vérification du courriel du compte Debate Match Timer associé à cette adresse.',
                '',
                'S’il s’agit de vous, ouvrez le lien ci-dessous pour terminer la vérification :',
                '',
                link,
                '',
                'Ce lien est valable 24 heures et à usage unique ; un nouvel envoi l’invalide.',
                'Si le lien a expiré ou ne fonctionne pas, connectez-vous et redemandez un courriel de vérification dans « Compte et sécurité » à la page des paramètres.',
                '',
                'Si ce n’est pas vous, ignorez ce courriel. Tant que la vérification n’est pas terminée, le compte n’est pas associé à cette adresse ; vous n’avez rien à faire.',
                '',
                '—— Debate Match Timer',
            ].join('\n'),
        };
    }
    return {
        subject: 'Confirm your Debate Match Timer email',
        text: [
            'Someone started email verification for the Debate Match Timer account linked to this email address.',
            '',
            'If this was you, open the link below to finish the verification:',
            '',
            link,
            '',
            'The link works for 24 hours and can be used once; starting the verification again invalidates it.',
            'If the link has expired or doesn\'t work, sign in and request a new verification email under "Account and security" on the settings page.',
            '',
            'If this wasn\'t you, ignore this email. Until the verification is completed, the account is not linked to this address, and you don\'t need to do anything.',
            '',
            '—— Debate Match Timer',
        ].join('\n'),
    };
}

/**
 * Sends the reset mail through the editable template (P-06 D140). The token
 * exists in plain text only inside the link argument handed to the renderer;
 * nothing is logged here. The optional `transport` lets tests capture the
 * envelope without touching SMTP; `templates` is the app_settings collection
 * (omit it to render straight from the built-in defaults).
 *
 * Since R26 (D253) the link base is `effective.linkBase` for both sources:
 * the admin-saved record wins wholesale (R25 D202/D174 unchanged), and the
 * server-default source follows the effective site public address
 * (SITE_PUBLIC_URL → PUBLIC_ORIGIN chain, resolved inside the mail settings).
 * The `origin` argument stays in the signature for the callers but no longer
 * decides — an unvalidated Host must never steer an emailed link (M-4).
 */
export async function sendResetMail({ to, lng, token, origin }, { transport = null, env = process.env, templates = null } = {}) {
    const effective = await resolveEffectiveMailSettings(templates);
    const link = buildMailLink(effective.linkBase, RESET_LINK_PATH, token);
    const { subject, html, text } = await renderMailMessage('password_reset', lng, link, templates);
    const activeTransport = transport ?? createTransportForEffective(effective, env);
    await activeTransport.sendMail({ from: senderForEffective(effective, env), to, subject, html, text });
}

/** Sends the verification mail through the editable template (see sendResetMail). */
export async function sendVerificationMail({ to, lng, token, origin }, { transport = null, env = process.env, templates = null } = {}) {
    const effective = await resolveEffectiveMailSettings(templates);
    const link = buildMailLink(effective.linkBase, VERIFY_LINK_PATH, token);
    const { subject, html, text } = await renderMailMessage('email_verify', lng, link, templates);
    const activeTransport = transport ?? createTransportForEffective(effective, env);
    await activeTransport.sendMail({ from: senderForEffective(effective, env), to, subject, html, text });
}

// --- Test mail (R24 add-on D160~D163) ----------------------------------------
//
// POST /api/admin/mail/test verifies the CHANNEL, not the templates: a broken
// template must not mask a broken SMTP configuration, so this copy is fixed,
// code-built, three-language and never stored or editable (D160). Plain text
// only — layout is what the admin preview is for. The body carries the send
// time and nothing else: no keys, no configuration values, no tokens.

export function testMailMessage(lng, now = new Date(), siteName = null) {
    const copy = testMailCopy(lng, now);
    // R26 (D238): the fixed copy's brand word follows the effective site
    // name (plain text — a mail header and body text, no escaping needed).
    // Unset keeps the built-in brand verbatim.
    const name = typeof siteName === 'string' && siteName !== '' ? siteName : BRAND_NAME;
    if (name === BRAND_NAME) {
        return copy;
    }
    return {
        subject: copy.subject.split(BRAND_NAME).join(name),
        text: copy.text.split(BRAND_NAME).join(name),
    };
}

function testMailCopy(lng, now = new Date()) {
    const lang = resolveMailLang(lng);
    const time = new Intl.DateTimeFormat(lang === 'zh-Hans' ? 'zh-Hans' : lang === 'fr-CA' ? 'fr-CA' : 'en', {
        dateStyle: 'medium',
        timeStyle: 'short',
    }).format(now);
    if (lang === 'zh-Hans') {
        return {
            subject: 'Debate Match Timer 测试邮件',
            text: [
                '这是一封测试邮件，由管理员在后台「邮件」区域发出。',
                '',
                `发信时间：${time}`,
                '',
                '如果你收到了它，说明邮件通道配置正确；模板邮件也会经同一通道投递。模板的排版请在后台预览中查看。',
                '',
                '—— Debate Match Timer',
            ].join('\n'),
        };
    }
    if (lang === 'fr-CA') {
        return {
            subject: 'Courriel de test Debate Match Timer',
            text: [
                'Ceci est un courriel de test envoyé par un administrateur depuis la zone d’administration.',
                '',
                `Envoyé le : ${time}`,
                '',
                'Si vous le recevez, le service de courriel est correctement configuré ; les courriels générés par les modèles passent par le même service. Consultez l’aperçu des modèles dans l’interface d’administration.',
                '',
                '—— Debate Match Timer',
            ].join('\n'),
        };
    }
    return {
        subject: 'Debate Match Timer test email',
        text: [
            'This is a test email sent by an administrator from the admin area.',
            '',
            `Sent at: ${time}`,
            '',
            'If you received it, the mail channel is configured correctly; template emails go through the same channel. Check the template layout in the admin preview.',
            '',
            '—— Debate Match Timer',
        ].join('\n'),
    };
}

/**
 * Sends the fixed test mail and WAITS for the SMTP result (the admin test
 * endpoint exists to show it). Throws on delivery failure — the route turns
 * that into `sent:false` plus a describeDeliveryError summary.
 */
export async function sendTestMail(to, lng, { transport = null, env = process.env, now = new Date(), templates = null } = {}) {
    // `templates` is the app_settings collection (same option name the two
    // other senders already receive) so the effective mail settings can be
    // resolved: admin configuration first, environment fallback.
    const effective = await resolveEffectiveMailSettings(templates);
    const { subject, text } = testMailMessage(lng, now, await siteBrandName(templates));
    const activeTransport = transport ?? createTransportForEffective(effective, env);
    await activeTransport.sendMail({ from: senderForEffective(effective, env), to, subject, text });
}

/**
 * The effective site name for the mail copy (R26 D238): resolved once from
 * the P-08 layer (its own process cache), built-in brand when none is
 * configured or the read fails — a mail must never fail because branding
 * could not be resolved.
 */
async function siteBrandName(appSettings) {
    try {
        return (await resolveSiteBranding(appSettings)).settings.siteName ?? BRAND_NAME;
    } catch {
        return BRAND_NAME;
    }
}
