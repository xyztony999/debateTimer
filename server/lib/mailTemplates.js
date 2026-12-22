/**
 * Mail template management and rendering (R24, module P-06).
 *
 * The six mails (two kinds × three languages) are editable HTML templates.
 * Defaults live in CODE (below) — never copied into the database — so an
 * upgrade ships new copy without overwriting what an administrator customised
 * (B3): a custom value is stored under its own `type:language` key in the
 * `app_settings` singleton `_id='mail_templates'`; untouched keys have no
 * record and simply use the built-in default.
 *
 * Saving validates first (closed key set → subject length → body length →
 * at least one {{link}} → sanitisation); any failure refuses the write, so
 * non-conforming content never reaches the database (B2). Sanitising parses
 * the HTML with a real parser (sanitize-html/htmlparser2) and rebuilds it
 * from a whitelist — never regex on the raw string (A2) — and the {{link}}
 * placeholder survives the trip via a sentinel https URL that only this
 * server knows (DA-4). Rendering re-sanitises (defence in depth, DA-5),
 * swaps the sentinel for the real one-time link (server-side only, A3) and
 * derives the plain-text alternative from the result. Any failure along the
 * way abandons the custom copy and re-renders from the built-in default, so
 * delivery never dies because of a template (B1).
 *
 * Template bodies, subjects and links are never logged; audit events carry
 * key identity and lengths only (P-06 DA-12).
 */
import sanitizeHtml from 'sanitize-html';
import { resolveSiteBranding } from './siteBranding.js';

export const MAIL_TEMPLATES_DOC_ID = 'mail_templates';
export const MAIL_TPL_TYPES = Object.freeze(['password_reset', 'email_verify']);
export const MAIL_TPL_LANGUAGES = Object.freeze(['zh-Hans', 'en', 'fr-CA']);
export const MAIL_TPL_SUBJECT_MAX = 200;
export const MAIL_TPL_HTML_MAX = 65_536;
// The built-in brand word the defaults and the fixed test copy carry. Since
// R26 (D238) a configured site name replaces it — in the built-in copies
// only; a saved custom template renders as stored.
export const BRAND_NAME = 'Debate Match Timer';
// Sentinel for the sanitisation round trip (DA-4): a legal https URL, held by
// this server, never sent anywhere — the stored template carries the literal
// `{{link}}` and the outgoing mail carries the real link.
export const SENTINEL_LINK = 'https://link-placeholder.invalid/x';

const MAIL_TPL_TYPE_SET = new Set(MAIL_TPL_TYPES);
const MAIL_TPL_LANGUAGE_SET = new Set(MAIL_TPL_LANGUAGES);

/** Input outside the P-06 API §4.4.2 field rules; always a 400 for the caller. */
export class MailTemplateInputError extends Error {
    constructor(message) {
        super(message);
        this.name = 'MailTemplateInputError';
        this.status = 400;
    }
}

export function templateKey(type, language) {
    return `${type}:${language}`;
}

/**
 * Whether `${type}:${language}` names one of the six built-in copies — the
 * key-set check the admin endpoints share (SAVE via validateTemplateInput,
 * RESET before its lookup; DA-3). defaultTemplate's en-fallback is the mail
 * RENDER path's business and deliberately looser: an admin key that is not
 * in the closed set must answer 400, never fall back.
 */
export function isKnownTemplateKey(type, language) {
    return MAIL_TPL_TYPE_SET.has(type) && MAIL_TPL_LANGUAGE_SET.has(language);
}

// --- The six built-in defaults (single skeleton + verbatim slot table) ------
//
// R24 design doc §4.1: one skeleton, six substitutions. The texts are the
// registered wording of R23 §8.2/§8.3 (same strings mailer.js sends as plain
// text), with the {{RESET_LINK}}/{{VERIFY_LINK}} line carried by the button
// `<a href="{{link}}">`. No external images (D114).

const SKELETON = `<!DOCTYPE html>
<html lang="{lang}">
<body style="margin:0;padding:0;background-color:#f0f2f5;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:#f0f2f5;">
  <tr><td align="center" style="padding:24px 12px;">
    <table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px;max-width:600px;background-color:#ffffff;border-radius:10px;">
      <tr><td style="padding:24px 32px 0;font-family:Roboto,'Helvetica Neue',Arial,'PingFang SC','Microsoft YaHei',sans-serif;">
        <p style="margin:0;font-size:18px;font-weight:500;color:#1e3a5f;">Debate Match Timer</p>
      </td></tr>
      <tr><td style="padding:16px 32px 0;font-family:Roboto,'Helvetica Neue',Arial,'PingFang SC','Microsoft YaHei',sans-serif;">
        <p style="margin:0 0 16px;font-size:14px;line-height:1.6;color:#1a2332;">{intro}</p>
        <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#1a2332;">{action}</p>
      </td></tr>
      <tr><td align="center" style="padding:0 32px 24px;">
        <a href="{{link}}" style="display:inline-block;padding:12px 28px;font-family:Roboto,'Helvetica Neue',Arial,'PingFang SC','Microsoft YaHei',sans-serif;font-size:14px;font-weight:500;background-color:#1e3a5f;color:#ffffff;text-decoration:none;border-radius:10px;">{button}</a>
      </td></tr>
      <tr><td style="padding:0 32px;font-family:Roboto,'Helvetica Neue',Arial,'PingFang SC','Microsoft YaHei',sans-serif;">
        <p style="margin:0 0 12px;font-size:13px;line-height:1.6;color:#5a6577;">{validity}</p>
        <p style="margin:0 0 24px;font-size:13px;line-height:1.6;color:#5a6577;">{not-you}</p>
      </td></tr>
      <tr><td style="padding:0 32px 24px;font-family:Roboto,'Helvetica Neue',Arial,'PingFang SC','Microsoft YaHei',sans-serif;">
        <p style="margin:0;padding-top:12px;border-top:1px solid #e3e7ee;font-size:12px;color:#5a6577;">—— Debate Match Timer</p>
      </td></tr>
    </table>
  </td></tr>
</table>
</body>
</html>
`;

// Slot texts verbatim from R24 §4.1.1–4.1.6 (identical to mailer.js copy).
const SLOTS = {
    password_reset: {
        'zh-Hans': {
            subject: '重置你的 Debate Match Timer 密码',
            intro: '有人请求重置与这个邮箱关联的 Debate Match Timer 账号的密码。',
            action: '如果是你本人操作，请打开下面的链接设置新密码：',
            button: '设置新密码',
            validity: '这个链接 24 小时内有效，只能使用一次；再次请求重置会使它作废。<br>链接过期或无法使用时，请回到登录页的「忘记密码？」重新请求，或联系管理员。',
            notYou: '如果不是你本人操作，请忽略这封邮件，你的账号不会受影响，密码不会被更改。',
        },
        en: {
            subject: 'Reset your Debate Match Timer password',
            intro: 'Someone asked to reset the password of the Debate Match Timer account linked to this email address.',
            action: 'If this was you, open the link below to choose a new password:',
            button: 'Choose a new password',
            validity: 'The link works for 24 hours and can be used once; requesting another reset invalidates it.<br>If the link has expired or doesn\'t work, go to "Forgot password?" on the sign-in page and request a new email, or contact the administrator.',
            notYou: 'If this wasn\'t you, ignore this email. Your account is safe and your password hasn\'t been changed.',
        },
        'fr-CA': {
            subject: 'Réinitialiser votre mot de passe Debate Match Timer',
            intro: 'Quelqu’un a demandé la réinitialisation du mot de passe du compte Debate Match Timer associé à cette adresse courriel.',
            action: 'S’il s’agit de vous, ouvrez le lien ci-dessous pour choisir un nouveau mot de passe :',
            button: 'Choisir un nouveau mot de passe',
            validity: 'Ce lien est valable 24 heures et à usage unique ; une nouvelle demande l’invalide.<br>Si le lien a expiré ou ne fonctionne pas, revenez à « Mot de passe oublié ? » sur la page de connexion pour redemander un courriel, ou contactez l’administrateur.',
            notYou: 'Si ce n’est pas vous, ignorez ce courriel. Votre compte est intact et votre mot de passe n’a pas été modifié.',
        },
    },
    email_verify: {
        'zh-Hans': {
            subject: '确认你的 Debate Match Timer 邮箱',
            intro: '有人为这个邮箱关联的 Debate Match Timer 账号发起了邮箱验证。',
            action: '如果是你本人操作，请打开下面的链接完成验证：',
            button: '完成验证',
            validity: '这个链接 24 小时内有效，只能使用一次；重新发起验证会使它作废。<br>链接过期或无法使用时，请登录后在设置页的「账号与安全」里重新发送验证邮件。',
            notYou: '如果不是你本人操作，请忽略这封邮件。在验证完成之前，该账号不会与这个邮箱关联，你可以不做任何处理。',
        },
        en: {
            subject: 'Confirm your Debate Match Timer email',
            intro: 'Someone started email verification for the Debate Match Timer account linked to this email address.',
            action: 'If this was you, open the link below to finish the verification:',
            button: 'Finish the verification',
            validity: 'The link works for 24 hours and can be used once; starting the verification again invalidates it.<br>If the link has expired or doesn\'t work, sign in and request a new verification email under "Account and security" on the settings page.',
            notYou: 'If this wasn\'t you, ignore this email. Until the verification is completed, the account is not linked to this address, and you don\'t need to do anything.',
        },
        'fr-CA': {
            subject: 'Confirmer votre adresse courriel Debate Match Timer',
            intro: 'Quelqu’un a lancé la vérification du courriel du compte Debate Match Timer associé à cette adresse.',
            action: 'S’il s’agit de vous, ouvrez le lien ci-dessous pour terminer la vérification :',
            button: 'Terminer la vérification',
            validity: 'Ce lien est valable 24 heures et à usage unique ; un nouvel envoi l’invalide.<br>Si le lien a expiré ou ne fonctionne pas, connectez-vous et redemandez un courriel de vérification dans « Compte et sécurité » à la page des paramètres.',
            notYou: 'Si ce n’est pas vous, ignorez ce courriel. Tant que la vérification n’est pas terminée, le compte n’est pas associé à cette adresse ; vous n’avez rien à faire.',
        },
    },
};

function buildDefaultHtml(type, language) {
    const slot = SLOTS[type][language];
    return SKELETON
        .replace('{lang}', language)
        .replace('{intro}', slot.intro)
        .replace('{action}', slot.action)
        .replace('{button}', slot.button)
        .replace('{validity}', slot.validity)
        .replace('{not-you}', slot.notYou);
}

/**
 * The built-in default for one key. Unknown `type` throws (an internal
 * caller bug, not a template failure); an unknown language falls back to
 * `en` (the EP-I18N-01 fallback every mail path uses).
 */
export function defaultTemplate(type, language) {
    if (!MAIL_TPL_TYPE_SET.has(type)) {
        throw new MailTemplateInputError('Unknown mail template');
    }
    const lang = MAIL_TPL_LANGUAGE_SET.has(language) ? language : 'en';
    return { subject: SLOTS[type][lang].subject, html: buildDefaultHtml(type, lang) };
}

// --- Sanitisation (whitelist rebuild through a real parser) ------------------

const SANITIZE_OPTIONS = {
    // The 35 whitelisted tags (R24 §6.1). script/style/noscript/textarea/
    // option are dropped WITH their content (nonTextTags); every other
    // unknown tag is unwrapped, keeping its text.
    allowedTags: ['a', 'p', 'div', 'span', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
        'strong', 'em', 'b', 'i', 'u', 's', 'small', 'sub', 'sup', 'ul', 'ol', 'li',
        'blockquote', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption',
        'img', 'center'],
    allowedAttributes: {
        '*': ['style', 'align', 'valign', 'width', 'height', 'border', 'cellpadding',
            'cellspacing', 'bgcolor', 'dir', 'lang', 'title', 'role'],
        a: ['href', 'target', 'rel'],
        img: ['src', 'alt'],
        td: ['colspan', 'rowspan'],
        th: ['colspan', 'rowspan'],
    },
    // href: http/https/mailto; img src: https only; data: never. Protocol-
    // relative URLs ("//host") are refused too — they are not on the scheme
    // list and would silently inherit the scheme of whatever opened the mail.
    allowedSchemes: ['http', 'https', 'mailto'],
    allowedSchemesByTag: { a: ['http', 'https', 'mailto'], img: ['https'] },
    allowProtocolRelative: false,
    // The 22 style properties of R24 §6.1 (as implemented — the design's
    // original 20 plus `border-top` on the signature line and `padding-top`
    // on its block; without them every default mail loses the signature
    // rule at render-time re-sanitisation), expressed through sanitize-html's
    // `allowedStyles` (the library's name for the same per-property filter).
    allowedStyles: {
        '*': Object.fromEntries([
            'background', 'background-color', 'border', 'border-radius', 'border-top',
            'color', 'font-family', 'font-size', 'font-weight', 'font-style',
            'text-align', 'text-decoration', 'line-height', 'padding', 'padding-top',
            'margin', 'width', 'height', 'max-width', 'vertical-align', 'letter-spacing',
            'display',
        ].map((property) => [property, [/^.*$/i]])),
    },
    transformTags: {
        a: sanitizeHtml.simpleTransform('a', { target: '_blank', rel: 'noopener noreferrer' }),
    },
    nonTextTags: ['script', 'style', 'noscript', 'textarea', 'option'],
};

/**
 * Sanitises one template body: replaces every `{{link}}` with the sentinel,
 * lets sanitize-html parse and rebuild from the whitelist, then restores the
 * literal. The round trip is exact — the sentinel is a fixed string with no
 * characters the parser would rewrite.
 */
export function sanitizeTemplateHtml(html) {
    const withSentinel = String(html ?? '').split('{{link}}').join(SENTINEL_LINK);
    const cleaned = sanitizeHtml(withSentinel, SANITIZE_OPTIONS);
    return cleaned.split(SENTINEL_LINK).join('{{link}}');
}

// --- Plain-text derivation (P-06 DA-7) --------------------------------------
//
// Runs on SANITISED output only, so the tag vocabulary below is the whitelist
// itself. Rules: block boundaries open paragraphs (table structure is
// transparent), <br> is a line break, an `<a href>` becomes its raw URL (the
// surrounding copy is the guide line — exactly how the built-in skeleton
// derives the registered R23 plain text), an <img> contributes its alt text,
// paragraphs are trimmed, empty ones dropped, and the brand masthead (a
// paragraph that is nothing but the product name) is skipped because the
// signature footer already carries the name.

const PARAGRAPH_TAGS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr',
    'blockquote', 'li', 'td', 'th', 'caption', 'center']);
const TRANSPARENT_TAGS = new Set(['table', 'thead', 'tbody', 'tfoot', 'tr', 'ul', 'ol']);

// HTML escaping for the brand value (D238/A6): the site name enters the
// already-sanitised body ONLY in escaped form, so a name like `<b>x</b>`
// shows up as literal text and never as markup. The entity set matches what
// decodeTextEntities unfolds when the plain text is derived.
function escapeBrandValue(name) {
    return String(name)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

/** Replaces the built-in brand word with `name` (already escaped or plain). */
function withBrand(text, name) {
    return name && name !== BRAND_NAME ? text.split(BRAND_NAME).join(name) : text;
}

function decodeTextEntities(text) {
    return text
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;|&apos;/g, '\'');
}

function attributeValue(attrs, name) {
    const match = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i')
        .exec(attrs ?? '');
    if (!match) {
        return null;
    }
    return decodeTextEntities(match[1] ?? match[2] ?? match[3] ?? '');
}

const TAG_RE = /<\/?([a-zA-Z][a-zA-Z0-9]*)((?:"[^"]*"|'[^']*'|[^"'>])*)>/g;

// Hard line breaks keep their own marker through whitespace normalisation —
// a `<br>` must survive as "\n" while folded source indentation collapses.
const BREAK_MARK = '\x00';

export function derivePlainText(html, brandName = BRAND_NAME) {
    const source = String(html ?? '');
    const paragraphs = [];
    let current = '';
    let anchorHref = null; // when set, the anchor's inner text is suppressed
    let lastIndex = 0;

    const endParagraph = () => {
        // Fold the source's own whitespace first (the marker is not
        // whitespace and survives it), then turn the marker into the hard
        // line break, absorbing whatever whitespace surrounds it.
        const text = current
            .replace(/[ \t\r\n\f]+/g, ' ')
            .replace(/[ \t\r\n\f]*\x00[ \t\r\n\f]*/g, '\n')
            .trim();
        current = '';
        // The masthead is a paragraph that is nothing but the brand name —
        // the signature footer already carries it. Since R26 the name to
        // compare against is the effective site name (or the built-in brand
        // when none is configured — D238).
        if (text === '' || text === brandName) {
            return;
        }
        paragraphs.push(text);
    };

    let match;
    TAG_RE.lastIndex = 0;
    while ((match = TAG_RE.exec(source)) !== null) {
        if (anchorHref === null) {
            current += decodeTextEntities(source.slice(lastIndex, match.index));
        }
        lastIndex = match.index + match[0].length;
        const raw = match[0];
        const name = match[1].toLowerCase();
        const attrs = match[2] ?? '';
        const closing = raw.startsWith('</');

        if (name === 'br') {
            if (anchorHref === null) {
                current += BREAK_MARK;
            }
            continue;
        }
        if (name === 'a') {
            if (closing) {
                if (anchorHref !== null) {
                    current += anchorHref; // the link line itself
                    anchorHref = null;
                }
            } else if (anchorHref === null) {
                const href = attributeValue(attrs, 'href');
                // An anchor without a usable href keeps its text instead.
                anchorHref = href && href.trim() !== '' ? href.trim() : null;
                if (anchorHref !== null) {
                    endParagraph();
                }
            }
            continue;
        }
        if (name === 'img' && !closing && anchorHref === null) {
            const alt = attributeValue(attrs, 'alt');
            if (alt) {
                current += alt;
            }
            continue;
        }
        if (PARAGRAPH_TAGS.has(name)) {
            endParagraph();
            continue;
        }
        // table/tr/ul/… and anything leftover: transparent.
    }
    if (anchorHref === null) {
        current += decodeTextEntities(source.slice(lastIndex));
    }
    endParagraph();
    return paragraphs.join('\n\n');
}

// --- Validation (P-06 API §4.4.2; DA-3 order) -------------------------------

/**
 * Validates one SAVE payload and returns the storable record. Order is
 * fixed: key set → subject → body length → {{link}} on the raw input →
 * sanitisation (refused when it throws) → the restored output must still
 * carry the placeholder (INV-3 pre-store assertion). Any failure throws
 * MailTemplateInputError and the caller writes neither storage nor audit.
 */
export function validateTemplateInput(body) {
    const type = body?.type;
    const language = body?.language;
    if (!MAIL_TPL_TYPE_SET.has(type) || !MAIL_TPL_LANGUAGE_SET.has(language)) {
        throw new MailTemplateInputError('Unknown mail template');
    }
    const subject = typeof body.subject === 'string' ? body.subject.trim() : '';
    if (subject.length < 1 || subject.length > MAIL_TPL_SUBJECT_MAX) {
        throw new MailTemplateInputError('Invalid template subject');
    }
    const html = typeof body.html === 'string' ? body.html : '';
    const trimmedLength = html.trim().length;
    if (trimmedLength < 1 || trimmedLength > MAIL_TPL_HTML_MAX) {
        throw new MailTemplateInputError('Invalid template body');
    }
    if (!html.includes('{{link}}')) {
        throw new MailTemplateInputError('Template must contain the {{link}} placeholder');
    }
    let sanitized;
    try {
        sanitized = sanitizeTemplateHtml(html);
    } catch {
        throw new MailTemplateInputError('Invalid template body');
    }
    if (!sanitized.includes('{{link}}')) {
        throw new MailTemplateInputError('Invalid template body');
    }
    return { key: templateKey(type, language), type, language, subject, html: sanitized };
}

// --- In-process cache of the singleton document (DA-13) ----------------------
//
// The whole document is cached per collection instance; SAVE/RESET call
// invalidateTemplateCache(). Single-process deployment, so there is no
// multi-instance consistency surface; a restore from backup may leave the
// cache one read behind — accepted for configuration data (R24 §8).

let cachedSet = null;

export async function getTemplateSet(appSettings) {
    if (!appSettings) {
        return {};
    }
    if (cachedSet && cachedSet.appSettings === appSettings) {
        return cachedSet.doc;
    }
    const doc = await appSettings.findOne({ _id: MAIL_TEMPLATES_DOC_ID });
    const normalised = doc && typeof doc === 'object' ? doc : {};
    cachedSet = { appSettings, doc: normalised };
    return normalised;
}

export function invalidateTemplateCache() {
    cachedSet = null;
}

// --- Rendering with fallback (P-06 API §4.1.4; R24 §8) -----------------------

async function renderRecord(record, defaultMail, link, siteName) {
    // An absent, empty or garbage record IS the "no custom template" case:
    // the built-in default carries both the subject and the body.
    const brand = typeof siteName === 'string' && siteName !== '' ? siteName : null;
    // The masthead skip compares against the brand the mail now carries —
    // the effective site name, or the built-in brand when none is set (D238).
    const skipName = brand ?? BRAND_NAME;
    const customSubject = typeof record?.subject === 'string' ? record.subject.trim() : '';
    const customHtml = typeof record?.html === 'string' && record.html.trim() !== ''
        ? record.html
        : null;
    // INV-3 says a stored record always carries the placeholder (SAVE enforces
    // it). A record that does not — a hand-edited or restored document — is a
    // template problem, and the promise is that the mail still goes out with
    // its link: throwing abandons this record for the built-in default below.
    if (customHtml !== null && !customHtml.includes('{{link}}')) {
        throw new Error('Mail template record has no {{link}} placeholder');
    }
    const sourceHtml = customHtml ?? defaultMail.html;
    // 2. sentinel for every {{link}} → 3. re-sanitise
    // 4½ (R26 DA-24): the BUILT-IN copy's brand word follows the effective
    //     site name — the body only in escaped form, AFTER sanitisation (so
    //     it can never become markup); a custom record renders as stored.
    // 4. real link → 5. derive text
    const withSentinel = sourceHtml.split('{{link}}').join(SENTINEL_LINK);
    const cleaned = sanitizeHtml(withSentinel, SANITIZE_OPTIONS);
    const branded = customHtml ? cleaned : withBrand(cleaned, brand && escapeBrandValue(brand));
    const html = branded.split(SENTINEL_LINK).join(link);
    return {
        // The subject is a plain-text mail header: the brand is replaced
        // directly, without escaping.
        subject: customSubject !== '' ? customSubject : withBrand(defaultMail.subject, brand),
        html,
        text: derivePlainText(html, skipName),
    };
}

/**
 * Renders one mail: {subject, html, text}. `link` is assembled by the caller
 * from the effective link base (the token exists only inside this call —
 * never in the template store, never in a log). Any failure while rendering
 * the CUSTOM copy — DB error, garbage record, sanitiser throw, derivation
 * throw — abandons it and re-renders from the built-in default; the default
 * render failing is theoretical (code-built and test-verified) and propagates
 * to the caller's delivery semantics. A branding read failure renders with
 * the built-in brand for the same reason (R26 DA-24). Fallback writes no
 * audit event (R24 §8).
 */
export async function renderMailMessage(type, language, link, appSettings = null) {
    const defaultMail = defaultTemplate(type, language); // throws for an unknown type
    const lang = MAIL_TPL_LANGUAGE_SET.has(language) ? language : 'en';
    // One P-08 resolution per mail (cached in-process); the mail path never
    // fails because the brand read did.
    let siteName = null;
    try {
        siteName = (await resolveSiteBranding(appSettings)).settings.siteName;
    } catch {
        siteName = null;
    }
    try {
        const set = await getTemplateSet(appSettings);
        const record = set?.templates?.[templateKey(type, lang)];
        if (record) {
            return await renderRecord(record, defaultMail, link, siteName);
        }
    } catch {
        // B1: fall through to the default template.
    }
    return renderRecord(null, defaultMail, link, siteName);
}

/** The fixed six keys in the order MAIL-TPL-CURRENT returns them. */
export const MAIL_TPL_KEYS = Object.freeze(
    MAIL_TPL_TYPES.flatMap((type) => MAIL_TPL_LANGUAGES.map((language) => templateKey(type, language))),
);
