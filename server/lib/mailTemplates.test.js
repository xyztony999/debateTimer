import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import {
    BRAND_NAME,
    defaultTemplate,
    derivePlainText,
    getTemplateSet,
    invalidateTemplateCache,
    MAIL_TPL_HTML_MAX,
    MAIL_TPL_KEYS,
    MAIL_TPL_SUBJECT_MAX,
    MAIL_TPL_TYPES,
    renderMailMessage,
    sanitizeTemplateHtml,
    SENTINEL_LINK,
    validateTemplateInput,
} from './mailTemplates.js';
import { invalidateSiteBrandingCache } from './siteBranding.js';
import { resetMailMessage, verificationMailMessage } from './mailer.js';
import { createFakeCollection } from '../test/fakeCollection.js';

// The template store and renderer (R24, P-06). The sanitiser samples are the
// agreed list of R24 design doc §6.4 — each bypass construction gets one
// named test — and the default-template derivation is pinned against the
// registered R23 §8.2/§8.3 plain text, word for word.

const LINK = 'https://debatetimer.tonyxyz.com/reset-password?token='.concat('a'.repeat(64));

// Removes the placeholder so derived text and mail bodies can be compared.
const withLink = (html) => html.split('{{link}}').join(LINK);

describe('the six built-in defaults (R24 §4)', () => {
    test('six keys in the fixed order, each with a subject and a body carrying {{link}}', () => {
        expect(MAIL_TPL_TYPES).toEqual(['password_reset', 'email_verify']);
        expect(MAIL_TPL_KEYS).toEqual([
            'password_reset:zh-Hans', 'password_reset:en', 'password_reset:fr-CA',
            'email_verify:zh-Hans', 'email_verify:en', 'email_verify:fr-CA',
        ]);
        for (const key of MAIL_TPL_KEYS) {
            const [type, language] = key.split(':');
            const def = defaultTemplate(type, language);
            expect(def.subject.length).toBeGreaterThan(0);
            expect(def.subject.length).toBeLessThanOrEqual(MAIL_TPL_SUBJECT_MAX);
            expect(def.html).toContain('{{link}}');
            expect(def.html).not.toContain('{{RESET_LINK}}');
            expect(def.html).not.toContain('{{VERIFY_LINK}}');
            expect(def.html.length).toBeLessThan(MAIL_TPL_HTML_MAX);
            // No external resources: only the placeholder and fragments in hrefs.
            for (const match of def.html.match(/href="[^"]*"/g) ?? []) {
                expect(match === 'href="{{link}}"' || match.startsWith('href="#"')).toBe(true);
            }
            expect(def.html.match(/<img\b/g)?.length ?? 0).toBe(0);
        }
    });

    test('the registered subjects, verbatim', () => {
        expect(defaultTemplate('password_reset', 'zh-Hans').subject).toBe('重置你的 Debate Match Timer 密码');
        expect(defaultTemplate('password_reset', 'en').subject).toBe('Reset your Debate Match Timer password');
        expect(defaultTemplate('password_reset', 'fr-CA').subject).toBe('Réinitialiser votre mot de passe Debate Match Timer');
        expect(defaultTemplate('email_verify', 'zh-Hans').subject).toBe('确认你的 Debate Match Timer 邮箱');
        expect(defaultTemplate('email_verify', 'en').subject).toBe('Confirm your Debate Match Timer email');
        expect(defaultTemplate('email_verify', 'fr-CA').subject).toBe('Confirmer votre adresse courriel Debate Match Timer');
    });

    test('an unknown type throws, an unknown language falls back to en', () => {
        expect(() => defaultTemplate('newsletter', 'en')).toThrow('Unknown mail template');
        expect(defaultTemplate('email_verify', 'de').subject).toBe(defaultTemplate('email_verify', 'en').subject);
    });

    test('the derived plain text of every default equals the registered R23 wording (A3 baseline)', () => {
        for (const key of MAIL_TPL_KEYS) {
            const [type, language] = key.split(':');
            const def = defaultTemplate(type, language);
            const sanitised = sanitizeTemplateHtml(def.html);
            expect(sanitised).toContain('{{link}}'); // the placeholder survives
            const derived = derivePlainText(withLink(sanitised));
            const registered = (type === 'password_reset' ? resetMailMessage : verificationMailMessage)(language, LINK).text;
            expect(derived).toBe(registered);
        }
    });
});

describe('sanitizeTemplateHtml — the §6.4 sample list', () => {
    test('1: a whitelisted paragraph is kept as-is', () => {
        expect(sanitizeTemplateHtml('<p>ok</p>')).toBe('<p>ok</p>');
    });

    test('2: script goes away with its content', () => {
        expect(sanitizeTemplateHtml('<script>alert(1)</script><p>ok</p>')).toBe('<p>ok</p>');
    });

    test('3: on* event attributes are stripped', () => {
        expect(sanitizeTemplateHtml('<p onclick="alert(1)">ok</p>')).toBe('<p>ok</p>');
    });

    test('4: a javascript: href is stripped, the text stays', () => {
        const out = sanitizeTemplateHtml('<a href="javascript:alert(1)">x</a>');
        expect(out).not.toContain('javascript:');
        expect(out).not.toContain('href');
        expect(out).toContain('x');
    });

    test('5: an https href is kept and always gains target/rel', () => {
        expect(sanitizeTemplateHtml('<a href="https://x">y</a>')).toBe(
            '<a href="https://x" target="_blank" rel="noopener noreferrer">y</a>',
        );
    });

    test('6: the {{link}} placeholder survives in an href (sentinel round trip)', () => {
        expect(sanitizeTemplateHtml('<a href="{{link}}">x</a>')).toBe(
            '<a href="{{link}}" target="_blank" rel="noopener noreferrer">x</a>',
        );
        expect(sanitizeTemplateHtml('<p>open {{link}} now</p>')).toBe('<p>open {{link}} now</p>');
    });

    test('7: an http img src is stripped (https only)', () => {
        expect(sanitizeTemplateHtml('<img src="http://x/a.png">')).not.toContain('src');
    });

    test('8: an https img src and its alt are kept', () => {
        const out = sanitizeTemplateHtml('<img src="https://x/a.png" alt="logo">');
        expect(out).toContain('src="https://x/a.png"');
        expect(out).toContain('alt="logo"');
    });

    test('9: a data: img src is stripped', () => {
        expect(sanitizeTemplateHtml('<img src="data:image/png;base64,AAAA">')).not.toContain('src');
    });

    test('10: style keeps whitelisted properties only', () => {
        const out = sanitizeTemplateHtml('<p style="color:red;position:fixed">x</p>');
        expect(out).toContain('color:red');
        expect(out).not.toContain('position');
    });

    test('11: a style tag goes away with its content', () => {
        expect(sanitizeTemplateHtml('<style>body{}</style><p>ok</p>')).toBe('<p>ok</p>');
    });

    test('12: form/input disappear; a <p> inside survives', () => {
        expect(sanitizeTemplateHtml('<form action="x"><input><p>ok</p></form>')).toBe('<p>ok</p>');
    });

    test('13: id and class are stripped, the text stays', () => {
        expect(sanitizeTemplateHtml('<div id="x" class="y">ok</div>')).toBe('<div>ok</div>');
    });

    test('14: comments disappear', () => {
        expect(sanitizeTemplateHtml('<p>ok</p><!-- comment -->')).toBe('<p>ok</p>');
    });

    test('15: an iframe disappears', () => {
        expect(sanitizeTemplateHtml('<iframe src="x"></iframe><p>ok</p>')).toBe('<p>ok</p>');
    });

    test('16: colspan/rowspan on td/th are kept', () => {
        expect(sanitizeTemplateHtml('<td colspan="2">x</td>')).toBe('<td colspan="2">x</td>');
    });

    test('18: the placeholder round-trips losslessly — save then render yields the real link', async () => {
        const stored = validateTemplateInput({
            type: 'password_reset', language: 'en', subject: 'Reset', html: '<a href="{{link}}">x</a>',
        });
        expect(stored.html).toContain('{{link}}');
        expect(stored.html).not.toContain(SENTINEL_LINK);
        const rendered = await renderMailMessage('password_reset', 'en', LINK, {
            findOne: async () => ({ _id: 'mail_templates', templates: { 'password_reset:en': stored } }),
        });
        expect(rendered.html).toContain(`href="${LINK}"`);
        expect(rendered.html).not.toContain(SENTINEL_LINK);
    });

    test('case and spacing variants cannot smuggle script through', () => {
        for (const attempt of [
            '<SCRIPT>alert(1)</SCRIPT><p>ok</p>',
            '<ScRiPt>alert(1)</sCrIpT><p>ok</p>',
            '<p onclick=alert(1)>ok</p>',
            "<p oNcLiCk='alert(1)'>ok</p>",
            '<a href="JaVaScRiPt:alert(1)">x</a>',
            '<a href=" javascript:alert(1)">x</a>',
            '<a href="jav&#x0A;ascript:alert(1)">x</a>',
            '<img src=x onerror=alert(1)>',
            '<<script>alert(1)</script><p>ok</p>',
            '<scr<script></script>ipt>alert(1)</scr<script></script>ipt><p>ok</p>',
        ]) {
            const out = sanitizeTemplateHtml(attempt);
            expect(out.toLowerCase()).not.toContain('<script');
            expect(out.toLowerCase()).not.toContain('onerror');
            expect(out.toLowerCase()).not.toContain('onclick');
            expect(out.toLowerCase()).not.toContain('javascript:');
        }
    });

    test('unclosed and truncated tags are parsed and rebuilt safely', () => {
        for (const attempt of [
            '<p onclick="alert(1)" <p>ok', // truncated attribute run
            '<img src="https://x/a.png" alt="unterminated', // unterminated tag
            '<b><i>bold and italic', // unclosed inline tags keep the text
            '<p>paragraph left open',
            '<a href="{{link"', // placeholder href cut mid-attribute
        ]) {
            const out = sanitizeTemplateHtml(attempt);
            expect(out.toLowerCase()).not.toContain('onerror');
            expect(out.toLowerCase()).not.toContain('onclick');
            expect(out.toLowerCase()).not.toContain('<script');
        }
        // Text survives unwrapping.
        expect(sanitizeTemplateHtml('<b><i>bold and italic')).toContain('bold and italic');
    });
});

describe('validateTemplateInput — the §4.4.2 order, any failure stores nothing', () => {
    const ok = { type: 'email_verify', language: 'en', subject: ' Confirm ', html: '<p>go</p><a href="{{link}}">x</a>' };

    test('returns the trimmed subject and the sanitised body', () => {
        const saved = validateTemplateInput(ok);
        expect(saved.subject).toBe('Confirm');
        expect(saved.key).toBe('email_verify:en');
        expect(saved.html).toContain('{{link}}');
        expect(saved.html).not.toContain('<script');
    });

    test('unknown type or language', () => {
        for (const body of [{ ...ok, type: 'newsletter' }, { ...ok, language: 'de' }, { ...ok, type: undefined }]) {
            expect(() => validateTemplateInput(body)).toThrow('Unknown mail template');
        }
    });

    test('subject: missing, blank, or over 200 characters (trimmed)', () => {
        for (const subject of [undefined, '', '   ', 'x'.repeat(MAIL_TPL_SUBJECT_MAX + 1)]) {
            expect(() => validateTemplateInput({ ...ok, subject })).toThrow('Invalid template subject');
        }
        expect(validateTemplateInput({ ...ok, subject: 'x'.repeat(MAIL_TPL_SUBJECT_MAX) }).subject)
            .toBe('x'.repeat(MAIL_TPL_SUBJECT_MAX));
    });

    test('body: missing, blank, or over the size cap', () => {
        for (const html of [undefined, '', '   ']) {
            expect(() => validateTemplateInput({ ...ok, html })).toThrow('Invalid template body');
        }
        const huge = `<p>${'x'.repeat(MAIL_TPL_HTML_MAX)}</p><a href="{{link}}">l</a>`;
        expect(() => validateTemplateInput({ ...ok, html: huge })).toThrow('Invalid template body');
    });

    test('body without {{link}}', () => {
        expect(() => validateTemplateInput({ ...ok, html: '<p>no placeholder here</p>' }))
            .toThrow('Template must contain the {{link}} placeholder');
    });

    test('a placeholder that only exists inside dropped content refuses the save (INV-3)', () => {
        expect(() => validateTemplateInput({
            ...ok, html: '<script>const x = "{{link}}"</script><p>gone</p>',
        })).toThrow('Invalid template body');
    });

    test('an html value that is not a string is a body error', () => {
        for (const html of [42, {}, [], true]) {
            expect(() => validateTemplateInput({ ...ok, html })).toThrow('Invalid template body');
        }
    });
});

describe('getTemplateSet — the in-process cache (DA-13)', () => {
    beforeEach(() => {
        invalidateTemplateCache();
    });

    test('the singleton is read once per collection until invalidated', async () => {
        let reads = 0;
        const appSettings = {
            async findOne(query) {
                reads += 1;
                return { _id: 'mail_templates', templates: { 'email_verify:en': { subject: 'S', html: '<p>{{link}}</p>' } } };
            },
        };
        const first = await getTemplateSet(appSettings);
        expect(first.templates['email_verify:en'].subject).toBe('S');
        const second = await getTemplateSet(appSettings);
        expect(second).toBe(first); // whole-document cache hit
        expect(reads).toBe(1);

        invalidateTemplateCache();
        await getTemplateSet(appSettings);
        expect(reads).toBe(2);
    });

    test('a missing document reads as an empty set', async () => {
        const set = await getTemplateSet(createFakeCollection());
        expect(set.templates).toBeUndefined();
        expect(await getTemplateSet(null)).toEqual({});
    });
});

describe('renderMailMessage — custom copy, then the built-in default (B1)', () => {
    beforeEach(() => {
        invalidateTemplateCache();
    });

    test('a stored record wins; the subject and the derived text follow it', async () => {
        const appSettings = createFakeCollection([{
            _id: 'mail_templates',
            templates: {
                'password_reset:en': { subject: 'Custom reset', html: '<p>Custom intro</p><a href="{{link}}">Open</a>' },
            },
        }]);
        const rendered = await renderMailMessage('password_reset', 'en', LINK, appSettings);
        expect(rendered.subject).toBe('Custom reset');
        expect(rendered.html).toContain(`href="${LINK}"`);
        expect(rendered.text).toBe(`Custom intro\n\n${LINK}`);
    });

    test('no record renders the default and its text equals the registered wording', async () => {
        const rendered = await renderMailMessage('password_reset', 'en', LINK, createFakeCollection());
        expect(rendered.subject).toBe(defaultTemplate('password_reset', 'en').subject);
        expect(rendered.text).toBe(resetMailMessage('en', LINK).text);
        expect(rendered.html).toContain(`href="${LINK}"`);
    });

    test('every {{link}} is replaced, wherever it appears', async () => {
        const appSettings = createFakeCollection([{
            _id: 'mail_templates',
            templates: {
                'email_verify:en': { subject: 'x', html: '<a href="{{link}}">a</a><p>or paste {{link}}</p>' },
            },
        }]);
        const rendered = await renderMailMessage('email_verify', 'en', LINK, appSettings);
        expect(rendered.html.split(LINK)).toHaveLength(3); // two occurrences
        expect(rendered.text).toBe(`${LINK}\n\nor paste ${LINK}`);
    });

    test('an unknown language renders the en default without error', async () => {
        const rendered = await renderMailMessage('email_verify', 'de', LINK, createFakeCollection());
        expect(rendered.subject).toBe(defaultTemplate('email_verify', 'en').subject);
        expect(rendered.text).toBe(verificationMailMessage('en', LINK).text);
    });

    test('a broken store abandons the custom copy and renders the default (B1)', async () => {
        const appSettings = {
            async findOne() {
                throw new Error('db down');
            },
        };
        const rendered = await renderMailMessage('password_reset', 'en', LINK, appSettings);
        expect(rendered.subject).toBe(defaultTemplate('password_reset', 'en').subject);
        expect(rendered.text).toBe(resetMailMessage('en', LINK).text);
    });

    test('a record without a usable body falls back to the default body', async () => {
        const appSettings = createFakeCollection([{
            _id: 'mail_templates',
            templates: {
                'email_verify:fr-CA': { subject: 'Only a subject', html: '   ' },
            },
        }]);
        const rendered = await renderMailMessage('email_verify', 'fr-CA', LINK, appSettings);
        expect(rendered.subject).toBe('Only a subject'); // a usable subject stays
        expect(rendered.text).toBe(verificationMailMessage('fr-CA', LINK).text); // default body
    });

    test('a record whose body has no {{link}} placeholder is abandoned for the default (B1)', async () => {
        const appSettings = createFakeCollection([{
            _id: 'mail_templates',
            templates: {
                'password_reset:en': { subject: 'HAND EDITED', html: '<p>no placeholder here</p>' },
            },
        }]);
        const rendered = await renderMailMessage('password_reset', 'en', LINK, appSettings);
        expect(rendered.subject).toBe(defaultTemplate('password_reset', 'en').subject);
        expect(rendered.text).toBe(resetMailMessage('en', LINK).text);
    });

    test('an unknown type throws — an internal caller bug, not a template failure', async () => {
        expect(renderMailMessage('newsletter', 'en', LINK, null)).rejects.toThrow('Unknown mail template');
    });
});

describe('derivePlainText — the derivation rules on sanitised output', () => {
    test('block boundaries open paragraphs; table structure is transparent; <br> is a line break', () => {
        const html = sanitizeTemplateHtml('<table><tr><td><p>one</p><p>two</p></td><td><a href="{{link}}">go</a></td></tr></table>');
        expect(derivePlainText(withLink(html))).toBe(`one\n\ntwo\n\n${LINK}`);
        expect(derivePlainText(sanitizeTemplateHtml('<p>a<br>b</p>'))).toBe('a\nb');
    });

    test('empty paragraphs are dropped and whitespace folds', () => {
        expect(derivePlainText('<p></p><p>  spaced   out  </p>')).toBe('spaced out');
    });

    test('an anchor without a usable href keeps its text', () => {
        expect(derivePlainText('<p>see</p><a>here</a>')).toBe('see\n\nhere');
    });

    test('entities decode in text and attributes', () => {
        expect(derivePlainText('<p>a &amp; b &lt;c&gt;</p><a href="https://x?a=1&amp;b=2">l</a>'))
            .toBe('a & b <c>\n\nhttps://x?a=1&b=2');
    });

    test('img alt text stands in for the image', () => {
        expect(derivePlainText('<p>logo:</p><img src="https://x/a.png" alt="logo">')).toBe('logo:\n\nlogo');
    });
});

describe('brand replacement in the built-in copies (R26, D238/DA-24)', () => {
    const SAVED = { SITE_NAME: process.env.SITE_NAME, SITE_PRIMARY_COLOR: process.env.SITE_PRIMARY_COLOR };
    beforeEach(() => {
        delete process.env.SITE_NAME;
        delete process.env.SITE_PRIMARY_COLOR;
        invalidateSiteBrandingCache();
        invalidateTemplateCache();
    });
    afterEach(() => {
        if (SAVED.SITE_NAME === undefined) {
            delete process.env.SITE_NAME;
        } else {
            process.env.SITE_NAME = SAVED.SITE_NAME;
        }
        if (SAVED.SITE_PRIMARY_COLOR === undefined) {
            delete process.env.SITE_PRIMARY_COLOR;
        } else {
            process.env.SITE_PRIMARY_COLOR = SAVED.SITE_PRIMARY_COLOR;
        }
        invalidateSiteBrandingCache();
        invalidateTemplateCache();
    });

    test('unset site name: byte-for-byte today behavior (every language, subject and text)', async () => {
        for (const language of ['zh-Hans', 'en', 'fr-CA']) {
            const rendered = await renderMailMessage('password_reset', language, LINK, createFakeCollection());
            expect(rendered.subject).toBe(resetMailMessage(language, LINK).subject);
            expect(rendered.text).toBe(resetMailMessage(language, LINK).text);
            expect(rendered.html).toContain(`${BRAND_NAME}</p>`);
            expect(rendered.html).toContain(`—— ${BRAND_NAME}</p>`);
        }
    });

    test('a configured site name replaces the brand word in the subject and the whole body, all six copies', async () => {
        process.env.SITE_NAME = '社团杯计时器';
        for (const key of MAIL_TPL_KEYS) {
            const [type, language] = key.split(':');
            const rendered = await renderMailMessage(type, language, LINK, createFakeCollection());
            const registered = (type === 'password_reset' ? resetMailMessage : verificationMailMessage)(language, LINK);
            expect(rendered.subject).toBe(registered.subject.split(BRAND_NAME).join('社团杯计时器'));
            expect(rendered.text).toBe(registered.text.split(BRAND_NAME).join('社团杯计时器'));
            expect(rendered.html).not.toContain(BRAND_NAME);
            expect(rendered.html).toContain('>社团杯计时器</p>'); // masthead (skipped in the text)
            expect(rendered.html).toContain(`—— 社团杯计时器</p>`); // signature stays
        }
    });

    test('the replacement value is escaped after sanitisation — a markup-looking name stays literal text', async () => {
        process.env.SITE_NAME = '<b>社团</b>';
        const rendered = await renderMailMessage('email_verify', 'en', LINK, createFakeCollection());
        expect(rendered.subject).toBe('Confirm your <b>社团</b> email'); // plain header: direct
        expect(rendered.html).toContain('&lt;b&gt;社团&lt;/b&gt;');
        expect(rendered.html).not.toContain('<b>社团</b>');
        // The derived plain text folds the entities back into the literal.
        expect(rendered.text).toBe(verificationMailMessage('en', LINK).text.split(BRAND_NAME).join('<b>社团</b>'));
    });

    test('a custom template renders as stored — the site name does not rewrite saved copies', async () => {
        process.env.SITE_NAME = '社团杯计时器';
        const appSettings = createFakeCollection([{
            _id: 'mail_templates',
            templates: {
                'email_verify:zh-Hans': {
                    subject: 'Debate Match Timer 自定义主题',
                    html: '<p>Debate Match Timer 自定义正文</p><a href="{{link}}">打开</a>',
                },
            },
        }]);
        const rendered = await renderMailMessage('email_verify', 'zh-Hans', LINK, appSettings);
        expect(rendered.subject).toBe('Debate Match Timer 自定义主题');
        expect(rendered.text).toContain('Debate Match Timer 自定义正文');
        expect(rendered.html).toContain('Debate Match Timer 自定义正文');
    });
});
