import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import { docsToNdjson, reviveDeep } from '../scripts/backup.js';
import { createFakeCollection } from '../test/fakeCollection.js';
import { buildAuditEvent } from './auditLog.js';
import { resetMailMessage } from './mailer.js';
import { BRAND_NAME, derivePlainText, renderMailMessage, sanitizeTemplateHtml } from './mailTemplates.js';
import { invalidateMailSettingsCache, resolveEffectiveMailSettings } from './mailSettings.js';
import { AuditShapeError } from './auditLog.js';
import {
    envSiteBranding,
    invalidateSiteBrandingCache,
    isSiteModeAvailable,
    normalizePrimaryColor,
    normalizePublicBaseUrl,
    normalizeSiteName,
    parseLogoImage,
    resolveSiteBranding,
    sitePublicBaseFromEnv,
    sitePublicBaseFromRecord,
    SITE_BRANDING_DOC_ID,
    toAdminBrandingView,
    toPublicBrandingView,
    validateSiteBrandingInput,
} from './siteBranding.js';

// The P-08 site branding library (R26): the shared normalizers (save and env
// mapping call the SAME functions, DA-21), the zero-dependency PNG header
// check, the two-level whole-record resolution with its cache, the save
// validator's fixed order, and the audit whitelist entries the module owns.

const ENV_KEYS = ['SITE_NAME', 'SITE_PRIMARY_COLOR', 'SITE_PUBLIC_URL', 'PUBLIC_ORIGIN', 'STATIC_DIR'];
const savedEnv = {};
beforeEach(() => {
    for (const key of ENV_KEYS) {
        savedEnv[key] = process.env[key];
        delete process.env[key];
    }
    invalidateSiteBrandingCache();
    invalidateMailSettingsCache();
});
afterEach(() => {
    invalidateSiteBrandingCache();
    invalidateMailSettingsCache();
    for (const key of ENV_KEYS) {
        if (savedEnv[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = savedEnv[key];
        }
    }
});

// A minimal valid PNG: signature + IHDR (dimensions included) + filler.
function pngBase64({ width = 4, height = 4, fillBytes = 32 } = {}) {
    const header = Buffer.alloc(8);
    header.write('\x89PNG\r\n\x1a\n', 'latin1');
    const ihdr = Buffer.alloc(25);
    ihdr.writeUInt32BE(13, 0);
    ihdr.write('IHDR', 4, 'latin1');
    ihdr.writeUInt32BE(width, 8);
    ihdr.writeUInt32BE(height, 12);
    return Buffer.concat([header, ihdr, Buffer.alloc(fillBytes)]).toString('base64');
}

const SAVE_BODY = {
    siteName: '辩论社杯计时器',
    primaryColor: '#1E3A5F',
    publicBaseUrl: 'https://debate.example.org',
    siteMode: 'site',
};

function recordWith(overrides = {}) {
    return {
        _id: SITE_BRANDING_DOC_ID,
        siteName: '辩论社杯计时器',
        primaryColor: '#1e3a5f',
        publicBaseUrl: 'https://debate.example.org',
        siteMode: 'site',
        updatedAt: 1766131200000,
        updatedBy: 'chief',
        ...overrides,
    };
}

// ------------------------------------------------------- shared normalizers

describe('normalizeSiteName / normalizePrimaryColor / normalizePublicBaseUrl — one rulebook for save and env (DA-21)', () => {
    test('site name: trimmed 1–100, no control characters or line breaks', () => {
        expect(normalizeSiteName('  社团杯  ')).toBe('社团杯');
        expect(normalizeSiteName('x'.repeat(100))).toBe('x'.repeat(100));
        for (const bad of [undefined, null, 42, '', '   ', 'x'.repeat(101), 'a\nb', 'a\rb', 'a\u0007b', 'a\u007Fb']) {
            expect(normalizeSiteName(bad)).toBeNull();
        }
    });

    test('brand color: strict #RRGGBB, lowercased', () => {
        expect(normalizePrimaryColor('  #1E3A5F  ')).toBe('#1e3a5f');
        expect(normalizePrimaryColor('#90CAF9')).toBe('#90caf9');
        for (const bad of [undefined, null, 42, '', '#12345', '#1234567', '1e3a5f', '#GGHHII', 'rgb(1,2,3)', '#1e3a5']) {
            expect(normalizePrimaryColor(bad)).toBeNull();
        }
    });

    test('site address: origin only, no path/query/fragment/credentials, trailing slash stripped', () => {
        expect(normalizePublicBaseUrl('https://debate.example.org')).toBe('https://debate.example.org');
        expect(normalizePublicBaseUrl('https://debate.example.org/')).toBe('https://debate.example.org');
        expect(normalizePublicBaseUrl('  http://192.168.1.10:3001/  ')).toBe('http://192.168.1.10:3001');
        for (const bad of [
            undefined, null, 42, '', '   ', 'debate.example.org', 'ftp://x.example',
            'https://x.example/path', 'https://x.example/?a=b', 'https://x.example/#frag',
            'https://user:pass@x.example', 'https://user@x.example',
        ]) {
            expect(normalizePublicBaseUrl(bad)).toBeNull();
        }
    });
});

describe('env mapping — same normalizers, invalid reads as unset (D231)', () => {
    test('values are normalized like a save; an invalid value is null, not an error', () => {
        process.env.SITE_NAME = '  社团杯  ';
        process.env.SITE_PRIMARY_COLOR = '#1E3A5F';
        process.env.SITE_PUBLIC_URL = 'https://Debate.Example.org/';
        const mapped = envSiteBranding();
        expect(mapped).toEqual({
            siteName: '社团杯',
            primaryColor: '#1e3a5f',
            publicBaseUrl: 'https://debate.example.org',
        });
        expect(sitePublicBaseFromEnv()).toBe('https://debate.example.org');
    });

    test('an illegal env value reads null without blocking the others', () => {
        process.env.SITE_NAME = 'x'.repeat(101);
        process.env.SITE_PRIMARY_COLOR = 'not-a-color';
        process.env.SITE_PUBLIC_URL = 'https://x.example/path';
        expect(envSiteBranding()).toEqual({ siteName: null, primaryColor: null, publicBaseUrl: null });
        expect(sitePublicBaseFromEnv()).toBe('');
    });

    test('the site address chain: SITE_PUBLIC_URL first, PUBLIC_ORIGIN second, none → null', () => {
        delete process.env.SITE_PUBLIC_URL;
        process.env.PUBLIC_ORIGIN = 'https://old.example/';
        expect(sitePublicBaseFromEnv()).toBe('https://old.example');

        process.env.SITE_PUBLIC_URL = 'https://new.example';
        expect(sitePublicBaseFromEnv()).toBe('https://new.example');

        process.env.PUBLIC_ORIGIN = 'broken-origin';
        expect(sitePublicBaseFromEnv()).toBe('https://new.example');

        process.env.SITE_PUBLIC_URL = 'https://user:pass@new.example';
        expect(sitePublicBaseFromEnv()).toBe('');
    });

    test('a branding record read back decides with the same rule; garbage reads empty', () => {
        expect(sitePublicBaseFromRecord(recordWith({ publicBaseUrl: 'https://rec.example/' }))).toBe('https://rec.example');
        expect(sitePublicBaseFromRecord(recordWith({ publicBaseUrl: 'nope' }))).toBe('');
        expect(sitePublicBaseFromRecord(null)).toBe('');
    });
});

// ------------------------------------------------------------- logo parsing

describe('parseLogoImage — PNG magic + IHDR, zero dependencies (D233/A1/A2)', () => {
    test('a valid PNG returns the storable value object', () => {
        const raw = pngBase64({ width: 96, height: 64 });
        const parsed = parseLogoImage(raw);
        expect(parsed).toEqual({ data: raw, width: 96, height: 64, size: Buffer.from(raw, 'base64').length });
    });

    test('non-PNG bytes are refused whole: JPEG magic, SVG text, garbage, bad base64', () => {
        const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(40)]).toString('base64');
        const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>').toString('base64');
        const noIhdr = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(40)]).toString('base64');
        for (const [raw, message] of [
            [jpeg, 'Logo must be a PNG image'],
            [svg, 'Logo must be a PNG image'],
            ['not base64!!', 'Logo must be a PNG image'],
            ['', 'Logo must be a PNG image'],
            ['AAA', 'Logo must be a PNG image'], // length not a multiple of 4
            [Buffer.from('plain text').toString('base64'), 'Logo must be a PNG image'],
            [noIhdr, 'Logo must be a PNG image'],
            [pngBase64({ width: 0, height: 10 }), 'Logo must be a PNG image'],
            [pngBase64({ width: 10, height: 0 }), 'Logo must be a PNG image'],
        ]) {
            expect(() => parseLogoImage(raw)).toThrow(message);
        }
        try {
            parseLogoImage('junk');
            throw new Error('should have thrown');
        } catch (error) {
            expect(error.name).toBe('SiteBrandingInputError');
            expect(error.status).toBe(400);
            expect(error.field).toBe('logo');
        }
    });

    test('the caps: edges over 2048 and raw bytes over 512 KB, each its own message', () => {
        expect(() => parseLogoImage(pngBase64({ width: 2048, height: 2048 }))).not.toThrow();
        expect(() => parseLogoImage(pngBase64({ width: 2049, height: 4 }))).toThrow('Logo is larger than 2048 pixels');
        expect(() => parseLogoImage(pngBase64({ width: 4, height: 2050 }))).toThrow('Logo is larger than 2048 pixels');
        expect(() => parseLogoImage(pngBase64({ fillBytes: 512 * 1024 - 33 }))).not.toThrow();
        expect(() => parseLogoImage(pngBase64({ fillBytes: 512 * 1024 - 32 }))).toThrow('Logo is larger than 512 KB');
    });
});

// ------------------------------------------------------------ resolution

describe('resolveSiteBranding — two levels, whole-record semantics, cache (DA-12/DA-22)', () => {
    test('no record and no env: source default, every field null, surfaces keep built-ins (INV-6)', async () => {
        const view = await resolveSiteBranding(null);
        expect(view).toEqual({
            source: 'default',
            settings: { siteName: null, primaryColor: null, publicBaseUrl: null },
            logo: null,
            siteMode: 'site',
            siteModeAvailable: false,
            updatedAt: null,
            updatedBy: null,
        });
        expect(toPublicBrandingView(view)).toEqual({
            name: null, color: null, hasLogo: false, logoUrl: null, logoUpdatedAt: null,
        });
        expect(toAdminBrandingView(view)).toEqual({
            source: 'default',
            settings: { siteName: null, primaryColor: null, publicBaseUrl: null },
            hasLogo: false,
            logo: null,
            logoUrl: null,
            siteMode: 'site',
            siteModeAvailable: false,
            updatedAt: null,
            updatedBy: null,
        });
    });

    test('env source: any single field makes the WHOLE source env; the others stay null', async () => {
        process.env.SITE_NAME = '只有名字';
        const appSettings = createFakeCollection();
        const view = await resolveSiteBranding(appSettings);
        expect(view.source).toBe('env');
        expect(view.settings).toEqual({ siteName: '只有名字', primaryColor: null, publicBaseUrl: null });
        expect(view.logo).toBeNull(); // no env fallback for the logo (D231)
        expect(view.siteMode).toBe('site'); // none for the mode either (D237)
    });

    test('admin record wins whole; the logo metadata comes out, the bytes never do', async () => {
        process.env.SITE_NAME = 'env 名字';
        process.env.SITE_PRIMARY_COLOR = '#90caf9';
        const appSettings = createFakeCollection([recordWith({
            logo: { data: pngBase64(), width: 4, height: 4, size: 65, updatedAt: 1766131200001 },
            siteMode: 'app',
        })]);
        const view = await resolveSiteBranding(appSettings);
        expect(view.source).toBe('admin');
        expect(view.settings).toEqual({
            siteName: '辩论社杯计时器',
            primaryColor: '#1e3a5f',
            publicBaseUrl: 'https://debate.example.org',
        });
        expect(view.logo).toEqual({ width: 4, height: 4, size: 65, updatedAt: 1766131200001 });
        expect(view.siteMode).toBe('app');
        expect(JSON.stringify(view)).not.toContain('data');
        expect(toPublicBrandingView(view)).toEqual({
            name: '辩论社杯计时器',
            color: '#1e3a5f',
            hasLogo: true,
            logoUrl: '/api/site/branding/logo',
            logoUpdatedAt: 1766131200001,
        });
    });

    test('siteModeAvailable follows STATIC_DIR (a deployment constant, read per resolve)', async () => {
        const appSettings = createFakeCollection();
        expect((await resolveSiteBranding(appSettings)).siteModeAvailable).toBe(false);
        expect(isSiteModeAvailable()).toBe(false);
        process.env.STATIC_DIR = '../build';
        invalidateSiteBrandingCache();
        expect((await resolveSiteBranding(appSettings)).siteModeAvailable).toBe(true);
        expect(isSiteModeAvailable()).toBe(true);
    });

    test('the cache: same handle and keys → the same object; record, env or invalidation rebuild it', async () => {
        const appSettings = createFakeCollection();
        const first = await resolveSiteBranding(appSettings);
        expect(await resolveSiteBranding(appSettings)).toBe(first); // one findOne was enough

        await appSettings.insertOne(recordWith({ siteName: '新的名字' }));
        const second = await resolveSiteBranding(appSettings);
        expect(second).not.toBe(first);
        expect(second.settings.siteName).toBe('新的名字');
        expect(await resolveSiteBranding(appSettings)).toBe(second);

        process.env.SITE_PRIMARY_COLOR = '#90caf9';
        const third = await resolveSiteBranding(appSettings);
        expect(third).not.toBe(second);

        invalidateSiteBrandingCache();
        expect(await resolveSiteBranding(appSettings)).not.toBe(third);

        const other = createFakeCollection();
        expect(await resolveSiteBranding(other)).not.toBe(await resolveSiteBranding(appSettings));
    });
});

// -------------------------------------------------------- save validation

describe('validateSiteBrandingInput — the fixed order, any failure throws 400 (DA-3/D245)', () => {
    test('closed six-key set: anything else is Unknown field without a field name', () => {
        for (const body of [
            null, [], 42,
            { ...SAVE_BODY, logoUrl: '/x' },
            { ...SAVE_BODY, updatedAt: 1 },
            { ...SAVE_BODY, updatedBy: 'chief' },
            { ...SAVE_BODY, _id: 'site_branding' },
            { ...SAVE_BODY, source: 'env' },
        ]) {
            try {
                validateSiteBrandingInput(body, null);
                throw new Error('should have thrown');
            } catch (error) {
                expect(error.message).toBe('Unknown field');
                expect(error.field).toBeUndefined();
            }
        }
    });

    test('field errors in order, each with its field', () => {
        const cases = [
            [{ ...SAVE_BODY, siteName: undefined }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: '   ' }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: 'x'.repeat(101) }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: 'a\nb' }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, siteName: 42 }, 'Invalid site name', 'siteName'],
            [{ ...SAVE_BODY, primaryColor: undefined }, 'Invalid brand color', 'primaryColor'],
            [{ ...SAVE_BODY, primaryColor: '#12345' }, 'Invalid brand color', 'primaryColor'],
            [{ ...SAVE_BODY, primaryColor: 'red' }, 'Invalid brand color', 'primaryColor'],
            [{ ...SAVE_BODY, publicBaseUrl: undefined }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'x.example' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'https://x.example/path' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, publicBaseUrl: 'https://user:pass@x.example' }, 'Invalid site address', 'publicBaseUrl'],
            [{ ...SAVE_BODY, siteMode: 'root' }, 'Unknown site mode', 'siteMode'],
            [{ ...SAVE_BODY, siteMode: undefined }, 'Unknown site mode', 'siteMode'],
        ];
        for (const [body, message, field] of cases) {
            try {
                validateSiteBrandingInput(body, null);
                throw new Error(`should have thrown for ${JSON.stringify(body)}`);
            } catch (error) {
                expect(error.message).toBe(message);
                expect(error.field).toBe(field);
            }
        }
    });

    test('static-hosting constraint: changing siteMode is refused whole, restating it passes (DA-15)', () => {
        try {
            validateSiteBrandingInput({ ...SAVE_BODY, siteMode: 'app' }, recordWith());
            throw new Error('should have thrown');
        } catch (error) {
            expect(error.message).toBe('Site mode cannot be changed on this deployment');
            expect(error.field).toBe('siteMode');
        }
        expect(validateSiteBrandingInput({ ...SAVE_BODY, siteMode: 'site' }, recordWith()).siteMode).toBe('site');
        // No stored record: the current value is the default 'site'.
        expect(() => validateSiteBrandingInput({ ...SAVE_BODY, siteMode: 'app' }, null)).toThrow('Site mode cannot be changed');
        // With the pages served by this process the change is allowed.
        process.env.STATIC_DIR = '../build';
        invalidateSiteBrandingCache();
        expect(validateSiteBrandingInput({ ...SAVE_BODY, siteMode: 'app' }, recordWith()).siteMode).toBe('app');
    });

    test('logo flags and data: types first, then decode → magic → IHDR → caps → cross rule', () => {
        const cases = [
            [{ ...SAVE_BODY, logoRemove: 'yes' }, 'Invalid logo remove flag', 'logoRemove'],
            [{ ...SAVE_BODY, logoRemove: 1 }, 'Invalid logo remove flag', 'logoRemove'],
            [{ ...SAVE_BODY, logo: 42 }, 'Logo must be a PNG image', 'logo'],
            [{ ...SAVE_BODY, logo: '' }, 'Logo must be a PNG image', 'logo'],
            [{ ...SAVE_BODY, logo: 'junk*' }, 'Logo must be a PNG image', 'logo'],
            [{ ...SAVE_BODY, logo: Buffer.from('<svg/>').toString('base64') }, 'Logo must be a PNG image', 'logo'],
            [{ ...SAVE_BODY, logo: pngBase64({ width: 3000 }) }, 'Logo is larger than 2048 pixels', 'logo'],
            [{ ...SAVE_BODY, logo: pngBase64({ fillBytes: 512 * 1024 }) }, 'Logo is larger than 512 KB', 'logo'],
            [{ ...SAVE_BODY, logo: pngBase64(), logoRemove: true }, 'Remove and replace cannot be combined', 'logo'],
        ];
        for (const [body, message, field] of cases) {
            try {
                validateSiteBrandingInput(body, recordWith());
                throw new Error(`should have thrown for ${message}`);
            } catch (error) {
                expect(error.message).toBe(message);
                expect(error.field).toBe(field);
            }
        }
    });

    test('logoMode matrix and the keep semantics', () => {
        const withLogo = recordWith({ logo: { data: pngBase64(), width: 4, height: 4, size: 65, updatedAt: 1 } });
        expect(validateSiteBrandingInput({ ...SAVE_BODY }, withLogo).logoMode).toBe('keep');
        expect(validateSiteBrandingInput({ ...SAVE_BODY }, null).logoMode).toBe('keep'); // first save, no logo
        expect(validateSiteBrandingInput({ ...SAVE_BODY, logo: pngBase64() }, null).logoMode).toBe('new');
        expect(validateSiteBrandingInput({ ...SAVE_BODY, logoRemove: true }, withLogo).logoMode).toBe('remove');
        expect(validateSiteBrandingInput({ ...SAVE_BODY, logoRemove: true }, null).logoMode).toBe('none');
        expect(validateSiteBrandingInput({ ...SAVE_BODY, logoRemove: false }, withLogo).logoMode).toBe('keep');
    });

    test('the change baseline is the previous admin record (DA-9): first save always counts', () => {
        const withLogo = recordWith({ logo: { data: pngBase64(), width: 4, height: 4, size: 65, updatedAt: 1 } });
        // Identical restatement of the stored record: not a change.
        expect(validateSiteBrandingInput({ ...SAVE_BODY }, withLogo).changed).toBe(false);
        expect(validateSiteBrandingInput({ ...SAVE_BODY }, withLogo).nextHasLogo).toBe(true);
        // Each single-field difference counts.
        for (const overrides of [
            { siteName: '另一个名字' },
            { primaryColor: '#90caf9' },
            { publicBaseUrl: 'https://other.example' },
        ]) {
            expect(validateSiteBrandingInput({ ...SAVE_BODY, ...overrides }, withLogo).changed).toBe(true);
        }
        // Logo handling is part of the comparison.
        expect(validateSiteBrandingInput({ ...SAVE_BODY, logoRemove: true }, withLogo).changed).toBe(true);
        expect(validateSiteBrandingInput({ ...SAVE_BODY, logoRemove: true }, recordWith()).changed).toBe(false);
        expect(validateSiteBrandingInput({ ...SAVE_BODY, logo: pngBase64({ width: 8 }) }, withLogo).changed).toBe(true);
        // A replacement with byte-identical data leaves the content unchanged.
        expect(validateSiteBrandingInput({ ...SAVE_BODY, logo: withLogo.logo.data }, withLogo).changed).toBe(false);
        // No stored record before: the first save writes the event even when
        // the values match the env fallback (DA-9).
        expect(validateSiteBrandingInput({ ...SAVE_BODY }, null).changed).toBe(true);
    });
});

// ------------------------------------------------------- audit whitelist

describe('the two site_branding audit events (D251)', () => {
    const detail = {
        nameLength: 7,
        hasLogo: true,
        color: '#1e3a5f',
        publicBase: 'https://debate.example.org',
        mode: 'site',
    };

    test('site_branding_updated accepts exactly the summary detail and is success-only', () => {
        const doc = buildAuditEvent({ type: 'site_branding_updated', result: 'success', consent: 'consented', detail });
        expect(doc.detail).toEqual(detail);
        expect(() => buildAuditEvent({ type: 'site_branding_updated', result: 'failure', consent: 'consented', detail }))
            .toThrow(AuditShapeError);
        for (const broken of [
            { ...detail, siteName: '社团杯' }, // the full name never enters
            { ...detail, logo: 'base64' }, // never the image data
            { ...detail, color: '#1E3A5F' }, // the color is stored lowercase
            { ...detail, mode: 'root' },
            { ...detail, publicBase: 'https://x.example/path' },
            { ...detail, nameLength: -1 },
            { ...detail, hasLogo: 'yes' },
        ]) {
            expect(() => buildAuditEvent({ type: 'site_branding_updated', result: 'success', consent: 'consented', detail: broken }))
                .toThrow(AuditShapeError);
        }
    });

    test('site_branding_cleared carries no detail and both types are on the whitelist', () => {
        const doc = buildAuditEvent({ type: 'site_branding_cleared', result: 'success', consent: 'consented', detail: {} });
        expect(doc.detail).toEqual({});
        expect(() => buildAuditEvent({ type: 'site_branding_cleared', result: 'success', consent: 'consented', detail: { nameLength: 1 } }))
            .toThrow(AuditShapeError);
    });
});

// -------------------------------------------------- mail-side consumption

describe('what the mail side reads from this module (D232/D253/D238)', () => {
    test('the env mail source takes its link base from a saved branding record', async () => {
        const appSettings = createFakeCollection([
            recordWith({ publicBaseUrl: 'https://brand.example', updatedAt: 1766131200000 }),
        ]);
        const effective = await resolveEffectiveMailSettings(appSettings);
        expect(effective.source).toBe('env');
        expect(effective.linkBase).toBe('https://brand.example');
    });

    test('an admin mail record keeps its own linkBase wholesale, whatever branding says', async () => {
        const appSettings = createFakeCollection([
            {
                _id: 'mail_smtp', host: 'smtp.example.com', port: 587, security: 'starttls',
                user: '', fromName: '', fromAddress: 'noreply@example.com',
                linkBase: 'https://mail.example', updatedAt: 1, updatedBy: 'chief',
            },
            recordWith({ publicBaseUrl: 'https://brand.example', updatedAt: 1766131200000 }),
        ]);
        const effective = await resolveEffectiveMailSettings(appSettings);
        expect(effective.source).toBe('admin');
        expect(effective.linkBase).toBe('https://mail.example');
    });

    test('a branding save is visible to the next mail resolution without a restart', async () => {
        const appSettings = createFakeCollection();
        expect((await resolveEffectiveMailSettings(appSettings)).linkBase).toBe('');
        await appSettings.insertOne(recordWith({ publicBaseUrl: 'https://late.example', updatedAt: 5 }));
        invalidateSiteBrandingCache();
        const effective = await resolveEffectiveMailSettings(appSettings);
        expect(effective.linkBase).toBe('https://late.example');
    });

    test('the default templates carry the configured site name, custom copies do not', async () => {
        process.env.SITE_NAME = '<b>社团</b>杯';
        const name = '<b>社团</b>杯';
        const branded = await renderMailMessage('password_reset', 'en', 'https://x.example/reset-password?token=t', null);
        // The subject is a plain-text header: replaced directly.
        expect(branded.subject).toBe(`Reset your ${name} password`);
        // The body got the ESCAPED name after sanitisation — literal text,
        // never markup (A6).
        expect(branded.html).toContain('&lt;b&gt;社团&lt;/b&gt;杯');
        expect(branded.html).not.toContain('<b>社团');
        expect(branded.html).not.toContain(BRAND_NAME);
        // The derived text matches the registered wording with the same
        // replacement, masthead skipped.
        expect(branded.text).toBe(resetMailMessage('en', 'https://x.example/reset-password?token=t').text.split(BRAND_NAME).join(name));

        // A saved custom template renders exactly as stored — no replacement.
        const appSettings = createFakeCollection([{
            _id: 'mail_templates',
            templates: {
                'password_reset:en': { subject: 'Custom reset', html: '<p>Custom intro</p><a href="{{link}}">Open</a>' },
            },
        }]);
        const custom = await renderMailMessage('password_reset', 'en', 'https://x.example/l', appSettings);
        expect(custom.subject).toBe('Custom reset');
        expect(custom.text).toBe('Custom intro\n\nhttps://x.example/l');

        // A branding read failure renders with the built-in brand.
        const broken = { async findOne() { throw new Error('db down'); } };
        const fallback = await renderMailMessage('password_reset', 'en', 'https://x.example/l', broken);
        expect(fallback.subject).toBe(`Reset your ${BRAND_NAME} password`);
    });

    test('the plain-text masthead skip compares the effective site name (D238)', () => {
        expect(derivePlainText(`<p>${BRAND_NAME}</p><p>x</p>`)).toBe('x');
        expect(derivePlainText('<p>社团杯</p><p>x</p>', '社团杯')).toBe('x');
        expect(derivePlainText('<p>Debate Match Timer</p><p>x</p>', '社团杯')).toBe('Debate Match Timer\n\nx');
        expect(derivePlainText('<p>other</p><p>x</p>')).toBe('other\n\nx');
    });
});

// -------------------------------------------------------- backup round trip

describe('the singleton survives the backup round trip unchanged (P-08 PRD §7.2)', () => {
    test('string _id and logo base64 go through docsToNdjson → reviveDeep verbatim', () => {
        const raw = pngBase64();
        const doc = recordWith({ logo: { data: raw, width: 4, height: 4, size: 65, updatedAt: 1766131200001 } });
        const restored = reviveDeep(JSON.parse(docsToNdjson([doc])));
        expect(restored).toEqual(doc);
        expect(restored._id).toBe('site_branding'); // still the string, not an ObjectId
        expect(restored.logo.data).toBe(raw);
        expect(typeof restored.updatedAt).toBe('number'); // epoch-ms, no date revival needed
    });
});
