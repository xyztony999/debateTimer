import { describe, it, expect } from 'bun:test';
import {
    LOGO_MAX_BYTES,
    LOGO_MAX_EDGE,
    SITE_BRANDING_FIELDS,
    SITE_BRANDING_SWATCHES,
    SITE_MODE_DEFAULT,
    bytesToBase64,
    buildSiteBrandingPayload,
    checkLogoBytes,
    isValidSiteName,
    parsePngSize,
    siteBrandingFormValues,
    siteBrandingHeadState,
    siteBrandingIsDirty,
    siteBrandingSaveAvailable,
    siteBrandingServerErrorKey,
    validateSiteBrandingForm,
} from './siteBranding.js';

describe('isValidSiteName — 名称规则 (P-08 §3.4)', () => {
    it('accepts a trimmed 1–100 character name without control characters', () => {
        expect(isValidSiteName('辩论社杯计时器')).toBe(true);
        expect(isValidSiteName('  My Cup  ')).toBe(true);
        expect(isValidSiteName('a'.repeat(100))).toBe(true);
        expect(isValidSiteName('')).toBe(false);
        expect(isValidSiteName('   ')).toBe(false);
        expect(isValidSiteName('a'.repeat(101))).toBe(false);
        expect(isValidSiteName('line\nbreak')).toBe(false);
        expect(isValidSiteName('tab\there')).toBe(false);
        expect(isValidSiteName(null)).toBe(false);
    });
});

describe('parsePngSize / checkLogoBytes — Logo 三检 (FX-088, D233)', () => {
    // A real 1×1 transparent PNG: the same bytes the e2e suite uploads.
    const tinyPng = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
        'base64',
    );

    it('reads IHDR width/height from a real PNG', () => {
        expect(parsePngSize(new Uint8Array(tinyPng))).toEqual({ width: 1, height: 1 });
        expect(checkLogoBytes(new Uint8Array(tinyPng))).toEqual({ ok: true, width: 1, height: 1 });
    });

    it('refuses non-PNG bytes on the magic number', () => {
        expect(parsePngSize(new Uint8Array([1, 2, 3, 4]))).toBeNull();
        expect(checkLogoBytes(new Uint8Array(Buffer.from('<svg onload="alert(1)"/>'))).ok).toBe(false);
        expect(checkLogoBytes(new Uint8Array(Buffer.from('<svg onload="alert(1)"/>'))).errorKey)
            .toBe('admin.siteBranding.logoNotPng');
        expect(checkLogoBytes(new Uint8Array(Buffer.from('GIF89a'))).errorKey)
            .toBe('admin.siteBranding.logoNotPng');
    });

    it('refuses truncated or malformed IHDR chunks as not-a-PNG', () => {
        const header = Buffer.from(tinyPng.subarray(0, 20)); // cut inside IHDR
        expect(parsePngSize(new Uint8Array(header))).toBeNull();
        const badLength = Buffer.from(tinyPng);
        badLength[11] = 5; // IHDR data length below 13
        expect(parsePngSize(new Uint8Array(badLength))).toBeNull();
    });

    it('refuses raw bytes over 512 KB before the edge check', () => {
        // Real magic + IHDR saying 1×1, but padded just past the size cap.
        const big = Buffer.concat([tinyPng, Buffer.alloc(LOGO_MAX_BYTES, 0)]);
        expect(big.length).toBeGreaterThan(LOGO_MAX_BYTES);
        expect(checkLogoBytes(new Uint8Array(big)).errorKey).toBe('admin.siteBranding.logoTooLarge');
    });

    it('refuses an edge over 2048 px read from IHDR', () => {
        const wide = Buffer.from(tinyPng);
        const view = new DataView(wide.buffer);
        view.setUint32(16, LOGO_MAX_EDGE + 1); // IHDR width
        const result = checkLogoBytes(new Uint8Array(wide));
        expect(result.ok).toBe(false);
        expect(result.errorKey).toBe('admin.siteBranding.logoTooBig');

        const tall = Buffer.from(tinyPng);
        new DataView(tall.buffer).setUint32(20, LOGO_MAX_EDGE + 1); // IHDR height
        expect(checkLogoBytes(new Uint8Array(tall)).errorKey).toBe('admin.siteBranding.logoTooBig');
    });

    it('keeps the constants in step with the server (512 KB / 2048 px)', () => {
        expect(LOGO_MAX_BYTES).toBe(512 * 1024);
        expect(LOGO_MAX_EDGE).toBe(2048);
    });
});

describe('bytesToBase64', () => {
    it('round-trips through atob for small and chunked inputs', () => {
        const bytes = new Uint8Array([0, 1, 2, 250, 251, 255]);
        expect(atob(bytesToBase64(bytes)).length).toBe(bytes.length);
        const big = new Uint8Array(0x8000 * 2 + 7).map((_, i) => i % 251);
        expect(atob(bytesToBase64(big)).length).toBe(big.length);
    });
});

describe('siteBrandingFormValues — 预填 (字段表)', () => {
    it('fills the three settings from the view, empty on the default source', () => {
        expect(siteBrandingFormValues({
            source: 'admin',
            settings: { siteName: 'Cup', primaryColor: '#2e7d32', publicBaseUrl: 'https://x.example' },
            siteMode: 'app',
        })).toEqual({ siteName: 'Cup', primaryColor: '#2e7d32', publicBaseUrl: 'https://x.example', siteMode: 'app' });

        expect(siteBrandingFormValues({ source: 'default', settings: {}, siteMode: 'site' }))
            .toEqual({ siteName: '', primaryColor: '', publicBaseUrl: '', siteMode: SITE_MODE_DEFAULT });
    });

    it('falls an unknown site mode back to the default value', () => {
        expect(siteBrandingFormValues({ siteMode: 'bogus' }).siteMode).toBe('site');
        expect(siteBrandingFormValues(null).siteMode).toBe('site');
    });
});

describe('siteBrandingHeadState — 来源三态 (FX-086, EP-BRAND-01)', () => {
    it('maps the three sources to their head lines and clear-button visibility', () => {
        expect(siteBrandingHeadState({ source: 'admin' }))
            .toEqual({ kind: 'admin', headKey: 'admin.siteBranding.sourceAdmin', showClear: true });
        expect(siteBrandingHeadState({ source: 'env' }))
            .toEqual({ kind: 'env', headKey: 'admin.siteBranding.sourceEnv', showClear: false });
        expect(siteBrandingHeadState({ source: 'default' }))
            .toEqual({ kind: 'default', headKey: 'admin.siteBranding.sourceDefault', showClear: false });
        expect(siteBrandingHeadState(null).kind).toBe('default');
    });
});

describe('validateSiteBrandingForm — 预校验次序 (FX-092, DA-3)', () => {
    const ok = {
        siteName: ' Cup Timer ',
        primaryColor: '#2E7D32',
        publicBaseUrl: 'https://cup.example',
        siteMode: 'site',
    };
    const availableView = { siteModeAvailable: true, siteMode: 'site' };

    it('passes a valid form and reports no errors', () => {
        const check = validateSiteBrandingForm(ok, availableView);
        expect(check).toEqual({ ok: true, errors: {}, firstErrorField: null });
    });

    it('refuses each field with its own key, all at once, in server order', () => {
        const check = validateSiteBrandingForm({
            siteName: 'a\nb',
            primaryColor: 'green',
            publicBaseUrl: 'https://cup.example/path?q=1',
            siteMode: 'kingdom',
        }, availableView);
        expect(check.ok).toBe(false);
        expect(check.errors).toEqual({
            siteName: 'admin.siteBranding.errName',
            primaryColor: 'admin.siteBranding.errColor',
            publicBaseUrl: 'admin.siteBranding.errUrl',
            siteMode: 'admin.siteBranding.errMode',
        });
        expect(check.firstErrorField).toBe('siteName');
    });

    it('rejects addresses with credentials or a path, like the server does (DA-21)', () => {
        expect(validateSiteBrandingForm(
            { ...ok, publicBaseUrl: 'https://user:pass@cup.example' }, availableView,
        ).errors.publicBaseUrl).toBe('admin.siteBranding.errUrl');
        expect(validateSiteBrandingForm(
            { ...ok, publicBaseUrl: 'cup.example' }, availableView,
        ).errors.publicBaseUrl).toBe('admin.siteBranding.errUrl');
    });

    it('blocks a site-mode change when the deployment cannot serve the root (FX-091)', () => {
        const staticView = { siteModeAvailable: false, siteMode: 'site' };
        const check = validateSiteBrandingForm({ ...ok, siteMode: 'app' }, staticView);
        expect(check.errors.siteMode).toBe('admin.siteBranding.errModeDisabled');
        expect(check.firstErrorField).toBe('siteMode');

        // Restating the effective value stays allowed (DA-15).
        expect(validateSiteBrandingForm({ ...ok, siteMode: 'site' }, staticView).ok).toBe(true);
    });

    it('checks the fields in display order for focus', () => {
        expect(SITE_BRANDING_FIELDS).toEqual(['siteName', 'primaryColor', 'publicBaseUrl', 'siteMode']);
    });
});

describe('buildSiteBrandingPayload — 提交体封闭六键 (FX-087)', () => {
    it('always sends the four settings, trimmed name, lowercased color', () => {
        expect(buildSiteBrandingPayload({
            siteName: '  Cup  ',
            primaryColor: '#2E7D32',
            publicBaseUrl: 'https://cup.example',
            siteMode: 'app',
        }, null)).toEqual({
            siteName: 'Cup',
            primaryColor: '#2e7d32',
            publicBaseUrl: 'https://cup.example',
            siteMode: 'app',
        });
    });

    it('carries the Logo in exactly one of the four states (logoMode 互斥)', () => {
        // none: no Logo keys at all (omitted = leave the Logo alone).
        const none = buildSiteBrandingPayload({ siteName: 'A', primaryColor: '#1e3a5f', publicBaseUrl: 'https://a.example', siteMode: 'site' }, null);
        expect(Object.keys(none)).toEqual(['siteName', 'primaryColor', 'publicBaseUrl', 'siteMode']);

        // new: base64 under `logo`, no logoRemove.
        const fresh = { kind: 'new', data: 'aGVsbG8=' };
        const newBody = buildSiteBrandingPayload({ siteName: 'A', primaryColor: '#1e3a5f', publicBaseUrl: 'https://a.example', siteMode: 'site' }, fresh);
        expect(newBody.logo).toBe('aGVsbG8=');
        expect(newBody.logoRemove).toBeUndefined();

        // remove: `logoRemove: true`, no logo data.
        const removed = buildSiteBrandingPayload({ siteName: 'A', primaryColor: '#1e3a5f', publicBaseUrl: 'https://a.example', siteMode: 'site' }, { kind: 'remove' });
        expect(removed.logoRemove).toBe(true);
        expect(removed.logo).toBeUndefined();

        // keep on first save: same as none.
        expect(buildSiteBrandingPayload({ siteName: 'A', primaryColor: '#1e3a5f', publicBaseUrl: 'https://a.example', siteMode: 'site' }, { kind: 'keep' }).logo).toBeUndefined();
    });
});

describe('siteBrandingIsDirty / siteBrandingSaveAvailable (FX-093 / FX-098)', () => {
    const base = { siteName: 'Cup', primaryColor: '#2e7d32', publicBaseUrl: 'https://x.example', siteMode: 'site' };

    it('compares the four fields against the baseline snapshot', () => {
        expect(siteBrandingIsDirty(base, base)).toBe(false);
        expect(siteBrandingIsDirty({ ...base, siteMode: 'app' }, base)).toBe(true);
        expect(siteBrandingIsDirty({ ...base, siteName: ' Cup ' }, base)).toBe(true);
        expect(siteBrandingIsDirty(null, base)).toBe(false);
    });

    it('opens Save when dirty or when the source is not the admin record', () => {
        expect(siteBrandingSaveAvailable({ state: 'ready', source: 'admin', dirty: false, busy: false })).toBe(false);
        expect(siteBrandingSaveAvailable({ state: 'ready', source: 'admin', dirty: true, busy: false })).toBe(true);
        expect(siteBrandingSaveAvailable({ state: 'ready', source: 'default', dirty: false, busy: false })).toBe(true);
        expect(siteBrandingSaveAvailable({ state: 'ready', source: 'env', dirty: false, busy: false })).toBe(true);
        expect(siteBrandingSaveAvailable({ state: 'ready', source: 'admin', dirty: true, busy: true })).toBe(false);
        expect(siteBrandingSaveAvailable({ state: 'error', source: 'default', dirty: false, busy: false })).toBe(false);
    });
});

describe('siteBrandingServerErrorKey — 字段级 400 的措辞映射 (FX-095)', () => {
    it('maps every field to the same key its pre-check uses', () => {
        expect(siteBrandingServerErrorKey('siteName', 'Invalid site name')).toBe('admin.siteBranding.errName');
        expect(siteBrandingServerErrorKey('primaryColor', 'Invalid brand color')).toBe('admin.siteBranding.errColor');
        expect(siteBrandingServerErrorKey('publicBaseUrl', 'Invalid site address')).toBe('admin.siteBranding.errUrl');
        expect(siteBrandingServerErrorKey('siteMode', 'Unknown site mode')).toBe('admin.siteBranding.errMode');
        expect(siteBrandingServerErrorKey('siteMode', 'Site mode cannot be changed on this deployment'))
            .toBe('admin.siteBranding.errModeDisabled');
    });

    it('maps the three Logo refusals by the server message', () => {
        expect(siteBrandingServerErrorKey('logo', 'Logo must be a PNG image')).toBe('admin.siteBranding.logoNotPng');
        expect(siteBrandingServerErrorKey('logo', 'Logo is larger than 512 KB')).toBe('admin.siteBranding.logoTooLarge');
        expect(siteBrandingServerErrorKey('logo', 'Logo is larger than 2048 pixels')).toBe('admin.siteBranding.logoTooBig');
    });

    it('returns null for a field the form does not know', () => {
        expect(siteBrandingServerErrorKey('updatedAt', 'Unknown field')).toBeNull();
    });
});

describe('SITE_BRANDING_SWATCHES — 八枚预置色票 (FX-089)', () => {
    it('is the eight preset colors of 设计方案 §1.6 ①, strict #RRGGBB', () => {
        expect(SITE_BRANDING_SWATCHES).toEqual([
            '#1E3A5F', '#0F2744', '#90CAF9', '#4A6FA5', '#7B1FA2', '#2E7D32', '#C62828', '#B26A00',
        ]);
    });
});
