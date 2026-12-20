import { describe, it, expect } from 'bun:test';
import {
    MAIL_HTML_MAX,
    MAIL_LINK_FAKE_HREF,
    MAIL_LINK_TOKEN,
    MAIL_SUBJECT_MAX,
    MAIL_TEMPLATE_LANGUAGES,
    MAIL_TEMPLATE_TYPES,
    buildMailPreviewDocument,
    mailLanguageName,
    mailLinkPlaceholderHtml,
    mailLinkTokenCount,
    mailSubjectLength,
    mailTemplateEditParam,
    mailTemplateKey,
    mailTemplateSaveReadiness,
    parseMailTemplateEditParam,
    savedHtmlDiffers,
} from './mailTemplates.js';

describe('template keys and the ?edit= parameter', () => {
    it('covers exactly the six closed-set templates', () => {
        expect(MAIL_TEMPLATE_TYPES).toEqual(['password_reset', 'email_verify']);
        expect(MAIL_TEMPLATE_LANGUAGES).toEqual(['zh-Hans', 'en', 'fr-CA']);
        for (const type of MAIL_TEMPLATE_TYPES) {
            for (const language of MAIL_TEMPLATE_LANGUAGES) {
                expect(parseMailTemplateEditParam(mailTemplateEditParam(type, language)))
                    .toEqual({ type, language });
            }
        }
    });

    it('round-trips the encoded parameter, colon included', () => {
        expect(mailTemplateEditParam('password_reset', 'zh-Hans')).toBe('password_reset%3Azh-Hans');
        expect(parseMailTemplateEditParam('email_verify%3Afr-CA')).toEqual({ type: 'email_verify', language: 'fr-CA' });
        expect(mailTemplateKey('email_verify', 'fr-CA')).toBe('email_verify:fr-CA');
    });

    it('reads anything that is not one of the six as no edit at all', () => {
        expect(parseMailTemplateEditParam(undefined)).toBeNull();
        expect(parseMailTemplateEditParam('')).toBeNull();
        expect(parseMailTemplateEditParam('nonsense')).toBeNull();
        expect(parseMailTemplateEditParam('unknown_type:en')).toBeNull();
        expect(parseMailTemplateEditParam('password_reset:xx-YY')).toBeNull();
        expect(parseMailTemplateEditParam('%3Aen')).toBeNull(); // colon first
        expect(parseMailTemplateEditParam('password_reset%3A')).toBeNull(); // empty language
        expect(parseMailTemplateEditParam('%E4%B8%AD%3Aen')).toBeNull(); // garbage type
    });
});

describe('language names and field accounting', () => {
    it('names each language in itself, like the language switcher does', () => {
        expect(mailLanguageName('zh-Hans')).toBe('中文');
        expect(mailLanguageName('en')).toBe('English');
        expect(mailLanguageName('fr-CA')).toBe('Français');
        expect(mailLanguageName('xx')).toBe('xx');
        expect(mailLanguageName(undefined)).toBe('');
    });

    it('measures the subject the way the server does: trimmed', () => {
        expect(mailSubjectLength('  重置密码  ')).toBe(4);
        expect(mailSubjectLength('')).toBe(0);
        expect(mailSubjectLength(undefined)).toBe(0);
    });

    it('counts every occurrence of the {{link}} token', () => {
        expect(mailLinkTokenCount('<a href="{{link}}">x</a><p>{{link}}</p>')).toBe(2);
        expect(mailLinkTokenCount('<p>none</p>')).toBe(0);
        expect(mailLinkTokenCount(undefined)).toBe(0);
    });
});

describe('mailTemplateSaveReadiness', () => {
    it('is ready for the default-shaped template', () => {
        const check = mailTemplateSaveReadiness(' Subject ', `<a href="${MAIL_LINK_TOKEN}">go</a>`);
        expect(check).toEqual({ subjectOk: true, htmlOk: true, hasLink: true, ready: true });
    });

    it('refuses an empty or over-long subject without touching the body verdicts', () => {
        expect(mailTemplateSaveReadiness('   ', `<p>${MAIL_LINK_TOKEN}</p>`).ready).toBe(false);
        expect(mailTemplateSaveReadiness('   ', `<p>${MAIL_LINK_TOKEN}</p>`).subjectOk).toBe(false);
        expect(mailTemplateSaveReadiness('x'.repeat(MAIL_SUBJECT_MAX + 1), `<p>${MAIL_LINK_TOKEN}</p>`).subjectOk).toBe(false);
        expect(mailTemplateSaveReadiness('x'.repeat(MAIL_SUBJECT_MAX), `<p>${MAIL_LINK_TOKEN}</p>`).subjectOk).toBe(true);
    });

    it('refuses a body that is empty, over the cap, or missing the link', () => {
        expect(mailTemplateSaveReadiness('s', 'no token here').hasLink).toBe(false);
        expect(mailTemplateSaveReadiness('s', 'no token here').ready).toBe(false);
        expect(mailTemplateSaveReadiness('s', ' '.repeat(MAIL_HTML_MAX + 1)).htmlOk).toBe(false);
        expect(mailTemplateSaveReadiness('s', `<p>${MAIL_LINK_TOKEN}</p>`)).toEqual(
            { subjectOk: true, htmlOk: true, hasLink: true, ready: true },
        );
    });
});

describe('mailLinkPlaceholderHtml', () => {
    it('wraps the hint in a non-clickable strip and escapes its text', () => {
        const block = mailLinkPlaceholderHtml('<b>{{link}}</b> — the link goes here');
        expect(block.startsWith('<span')).toBe(true);
        expect(block).toContain('&lt;b&gt;');
        expect(block).toContain(MAIL_LINK_TOKEN); // the literal stays visible
        expect(block).not.toContain('<b>');
        expect(block).toContain('inline-block'); // a strip, not a live link
    });
});

describe('buildMailPreviewDocument', () => {
    it('sends href-aimed links to the fake address and keeps other links as they are', () => {
        const doc = buildMailPreviewDocument({
            html: '<a href="{{link}}">go</a><a href="https://real.example">real</a>',
            placeholderHtml: null,
        });
        expect(doc).toContain(`href="${MAIL_LINK_FAKE_HREF}"`);
        expect(doc).toContain('href="https://real.example"');
        expect(doc).not.toContain(MAIL_LINK_TOKEN);
        // Single-quoted and space-tolerant attribute forms are covered too.
        const loose = buildMailPreviewDocument({ html: "<a href = '{{link}}'>x</a>", placeholderHtml: null });
        expect(loose).toContain(`href="${MAIL_LINK_FAKE_HREF}"`);
    });

    it('renders bare tokens as the placeholder block and never rewrites inside it', () => {
        const hint = mailLinkPlaceholderHtml('{{link}} — the email link appears here');
        const doc = buildMailPreviewDocument({ html: '<p>{{link}}</p>', placeholderHtml: hint });
        expect(doc).toContain(hint);
        expect(doc.match(/\{\{link\}\}/g)).toHaveLength(1); // the one inside the strip
    });

    it('shows an href-aimed link as the placeholder block inside its anchor (§7 rule 7)', () => {
        // The default templates only ever carry {{link}} in the href — the
        // strip must still be what the preview shows, with the fake address
        // kept so the output stays visibly non-live.
        const hint = mailLinkPlaceholderHtml('{{link}} — the email link appears here');
        const doc = buildMailPreviewDocument({
            html: '<p>body</p><a href="{{link}}">设置新密码</a>',
            placeholderHtml: hint,
        });
        expect(doc).toContain(`<a href="${MAIL_LINK_FAKE_HREF}">${hint}</a>`);
        expect(doc).not.toContain('设置新密码'); // the strip replaces the link's label
        expect(doc.match(/\{\{link\}\}/g)).toHaveLength(1); // the one inside the strip
        // Other links keep their content.
        const mixed = buildMailPreviewDocument({
            html: '<a href="https://real.example">real</a>',
            placeholderHtml: hint,
        });
        expect(mixed).toContain('>real</a>');
    });

    it('disables link clicks, with or without a head element', () => {
        const withHead = buildMailPreviewDocument({
            html: '<html lang="en"><head><title>t</title></head><body><p>x</p></body></html>',
            placeholderHtml: null,
        });
        expect(withHead.indexOf('<style>a{pointer-events:none}</style>')).toBeGreaterThan(0);
        expect(withHead.indexOf('<style>')).toBeLessThan(withHead.indexOf('</head>'));

        const bare = buildMailPreviewDocument({ html: '<p>x</p>', placeholderHtml: null });
        expect(bare.startsWith('<style>a{pointer-events:none}</style>')).toBe(true);
    });
});

describe('savedHtmlDiffers', () => {
    it('is true exactly when the stored HTML is not what was submitted', () => {
        expect(savedHtmlDiffers('<p>ok</p>', '<p>ok</p>')).toBe(false);
        expect(savedHtmlDiffers('<script>x</script><p>ok</p>', '<p>ok</p>')).toBe(true);
        expect(savedHtmlDiffers(undefined, '')).toBe(false);
        expect(savedHtmlDiffers(null, '<p>ok</p>')).toBe(true);
    });
});
