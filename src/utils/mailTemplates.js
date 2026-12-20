// Pure helpers for the admin mail-template area (R24, admin-page v2.0
// §4.10/§4.11, module P-06). No React and no DOM here, so the URL grammar,
// the {{link}} accounting and the sandbox-preview document are unit-tested
// directly (see mailTemplates.test.js).

/** The six templates: two types × three languages, EP-MAIL-01 + EP-I18N-01. */
export const MAIL_TEMPLATE_TYPES = Object.freeze(['password_reset', 'email_verify']);
export const MAIL_TEMPLATE_LANGUAGES = Object.freeze(['zh-Hans', 'en', 'fr-CA']);

/** Each language named in itself, exactly as the LanguageSwitcher says it. */
const LANGUAGE_NAMES = Object.freeze({
    'zh-Hans': '中文',
    'en': 'English',
    'fr-CA': 'Français',
});

/** Field limits the SAVE endpoint enforces (P-06 API §4.4.2); pre-checked here. */
export const MAIL_SUBJECT_MAX = 200;
export const MAIL_HTML_MAX = 65536;

/** The one placeholder: the sent email's link goes where this stands (§7). */
export const MAIL_LINK_TOKEN = '{{link}}';

/**
 * The fake address a previewed link points at: real enough for a browser to
 * treat as a URL, owned by nobody, never requested from the app (the server
 * uses the same shape for its sanitize round-trip, P-06 DA-4).
 */
export const MAIL_LINK_FAKE_HREF = 'https://link-placeholder.invalid/x';

/** `${type}:${language}` — the composite key one template is addressed by. */
export function mailTemplateKey(type, language) {
    return `${type}:${language}`;
}

/**
 * The `?edit=` query value for one template, URL-encoded as a whole
 * (`password_reset%3Azh-Hans`), and its inverse: the decoded value split on
 * the first colon, accepted only when both halves are in the closed sets —
 * anything else is a stale or hand-typed URL and reads as "no edit".
 */
export function mailTemplateEditParam(type, language) {
    return encodeURIComponent(mailTemplateKey(type, language));
}

export function parseMailTemplateEditParam(raw) {
    let decoded;
    try {
        decoded = decodeURIComponent(String(raw ?? ''));
    } catch {
        return null;
    }
    const colon = decoded.indexOf(':');
    if (colon <= 0) {
        return null;
    }
    const type = decoded.slice(0, colon);
    const language = decoded.slice(colon + 1);
    if (!MAIL_TEMPLATE_TYPES.includes(type) || !MAIL_TEMPLATE_LANGUAGES.includes(language)) {
        return null;
    }
    return { type, language };
}

/** The row's language word: the language's own name, unknown values as they are. */
export function mailLanguageName(language) {
    return LANGUAGE_NAMES[language] ?? String(language ?? '');
}

/** The rule the server applies to the subject: trimmed length (§4.4.2). */
export function mailSubjectLength(subject) {
    return String(subject ?? '').trim().length;
}

/** How many times the {{link}} placeholder occurs, on the raw input (§4.4.2). */
export function mailLinkTokenCount(html) {
    return String(html ?? '').split(MAIL_LINK_TOKEN).length - 1;
}

/**
 * What must hold before SAVE may be asked: the subject in 1–200 trimmed
 * characters, the body in 1–65,536 and carrying {{link}} at least once.
 * Over-limit disables saving; a missing link shows its own sentence.
 *
 * @returns {{ subjectOk: boolean, htmlOk: boolean, hasLink: boolean, ready: boolean }}
 */
export function mailTemplateSaveReadiness(subject, html) {
    const subjectLength = mailSubjectLength(subject);
    const htmlLength = String(html ?? '').length;
    const subjectOk = subjectLength >= 1 && subjectLength <= MAIL_SUBJECT_MAX;
    const htmlOk = htmlLength >= 1 && htmlLength <= MAIL_HTML_MAX;
    const hasLink = mailLinkTokenCount(html) >= 1;
    return { subjectOk, htmlOk, hasLink, ready: subjectOk && htmlOk && hasLink };
}

const escapeHtmlText = (text) => String(text)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');

/**
 * The block a preview shows in place of {{link}}: a dashed strip that cannot
 * be clicked and says what will stand there in the sent email (§7 rule 7,
 * FX-42d). The strip's own text carries the literal token, so the preview
 * builder must not replace inside it — it is inserted last, after token
 * replacement has finished.
 */
export function mailLinkPlaceholderHtml(hintText) {
    return `<span style="display:inline-block;padding:4px 10px;border:1px dashed #4a6fa5;border-radius:6px;`
        + `background-color:#f0f2f5;color:#5a6577;font-family:Monaco,Consolas,'Courier New',monospace;font-size:12px;`
        + `text-decoration:none;">`
        + `${escapeHtmlText(hintText)}</span>`;
}

const PREVIEW_STYLE = '<style>a{pointer-events:none}</style>';

/** The anchor whose href was sent to the fake address (see below). */
const FAKE_HREF_ANCHOR_RE = new RegExp(
    `<a\\b[^>]*href=["']${MAIL_LINK_FAKE_HREF.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["'][^>]*>[\\s\\S]*?</a>`,
    'gi',
);

/**
 * The document a preview iframe shows for the edited HTML (FX-42d): links
 * aimed at {{link}} point at the fake address instead, every remaining
 * {{link}} becomes the placeholder block, and anchors stop taking clicks so
 * a preview can never navigate anywhere. A link aimed at the fake address
 * shows the placeholder block as its whole content — the default templates
 * only ever put the token in the href, so without this the preview would
 * render a plain blue link instead of the strip-with-hint the design asks
 * for (§7 rule 7). The strip is inserted last so its own literal token is
 * never re-replaced. The input is administrator-typed HTML rendered inside
 * a sandboxed iframe (no allow-scripts) — this function only shapes it, it
 * does not sanitize; sanitizing is the server's job on save (FX-42g).
 */
export function buildMailPreviewDocument({ html, placeholderHtml }) {
    // 1) href-aimed links go to the fake address, content untouched yet.
    let preview = String(html ?? '')
        .replace(/href\s*=\s*(["'])\{\{link\}\}\1/gi, `href="${MAIL_LINK_FAKE_HREF}"`);
    if (placeholderHtml) {
        // 2) every remaining bare {{link}} becomes the strip.
        preview = preview.replaceAll(MAIL_LINK_TOKEN, placeholderHtml);
        // 3) last: a link aimed at the fake address shows the strip as its
        // content — its href keeps the fake address, so the "never a live
        // link" shape stays checkable in the output.
        preview = preview.replace(
            FAKE_HREF_ANCHOR_RE,
            () => `<a href="${MAIL_LINK_FAKE_HREF}">${placeholderHtml}</a>`,
        );
    }
    const headOpen = preview.match(/<head[^>]*>/i);
    if (headOpen) {
        const at = preview.indexOf(headOpen[0]) + headOpen[0].length;
        return preview.slice(0, at) + PREVIEW_STYLE + preview.slice(at);
    }
    return PREVIEW_STYLE + preview;
}

/**
 * Whether sanitizing changed what was saved (FX-42g): the server answers with
 * the stored HTML; when it differs from what was submitted, unsafe content
 * was removed and the edit box is refilled and told so. Pure string compare.
 */
export function savedHtmlDiffers(submitted, returned) {
    return String(submitted ?? '') !== String(returned ?? '');
}
