import { describe, it, expect } from 'bun:test';
import {
    DEFAULT_SITE_BRANDING,
    normalizeSiteBrandingView,
    resolveLogoSrc,
} from './brandingService.js';

describe('normalizeSiteBrandingView — 默认值回落', () => {
    it('starts every consumer from the built-in look when the exit is empty (DA-18)', () => {
        expect(normalizeSiteBrandingView(null)).toEqual(DEFAULT_SITE_BRANDING);
        expect(normalizeSiteBrandingView(undefined)).toEqual(DEFAULT_SITE_BRANDING);
        expect(normalizeSiteBrandingView({})).toEqual(DEFAULT_SITE_BRANDING);
        expect(normalizeSiteBrandingView({ name: null, color: null, hasLogo: false, logoUrl: null, logoUpdatedAt: null }))
            .toEqual(DEFAULT_SITE_BRANDING);
    });

    it('carries the five fields through unchanged when all are usable', () => {
        const view = normalizeSiteBrandingView({
            name: '辩论社杯计时器',
            color: '#7B1FA2',
            hasLogo: true,
            logoUrl: '/api/site/branding/logo',
            logoUpdatedAt: 1764000000000,
        });
        expect(view).toEqual({
            name: '辩论社杯计时器',
            color: '#7b1fa2',
            hasLogo: true,
            logoUrl: '/api/site/branding/logo',
            logoUpdatedAt: 1764000000000,
        });
    });

    it('falls a single malformed field back to not-set without losing the others', () => {
        expect(normalizeSiteBrandingView({ name: '  ', color: 'purple', hasLogo: true, logoUrl: '/x', logoUpdatedAt: 5 }))
            .toEqual({ name: null, color: null, hasLogo: true, logoUrl: '/x', logoUpdatedAt: 5 });
        expect(normalizeSiteBrandingView({ name: 'Timer', color: '#7b1fa', hasLogo: 'yes', logoUrl: '', logoUpdatedAt: 'yesterday' }))
            .toEqual({ name: 'Timer', color: null, hasLogo: false, logoUrl: null, logoUpdatedAt: null });
    });

    it('ignores any field outside the five-field minimum set (DA-17)', () => {
        const view = normalizeSiteBrandingView({
            name: 'Timer', color: '#7b1fa2', hasLogo: false, logoUrl: null, logoUpdatedAt: null,
            source: 'admin', updatedBy: 'boss', siteMode: 'app', logo: { data: 'base64' },
        });
        expect(view).toEqual({
            name: 'Timer', color: '#7b1fa2', hasLogo: false, logoUrl: null, logoUpdatedAt: null,
        });
    });
});

describe('resolveLogoSrc — 缓存戳拼接 (D248)', () => {
    it('joins the relative logo path with the cache stamp', () => {
        expect(resolveLogoSrc({
            hasLogo: true, logoUrl: '/api/site/branding/logo', logoUpdatedAt: 1764000000000,
        })).toBe('/api/site/branding/logo?v=1764000000000');
    });

    it('is null unless the exit really carries a Logo', () => {
        expect(resolveLogoSrc(null)).toBeNull();
        expect(resolveLogoSrc(DEFAULT_SITE_BRANDING)).toBeNull();
        expect(resolveLogoSrc({ hasLogo: false, logoUrl: '/api/site/branding/logo', logoUpdatedAt: 5 })).toBeNull();
        expect(resolveLogoSrc({ hasLogo: true, logoUrl: null, logoUpdatedAt: 5 })).toBeNull();
        expect(resolveLogoSrc({ hasLogo: true, logoUrl: '/api/site/branding/logo', logoUpdatedAt: null })).toBeNull();
    });

    it('keeps the stamp on the front of the query so re-uploads bust the cache', () => {
        const before = resolveLogoSrc({ hasLogo: true, logoUrl: '/api/site/branding/logo', logoUpdatedAt: 1 });
        const after = resolveLogoSrc({ hasLogo: true, logoUrl: '/api/site/branding/logo', logoUpdatedAt: 2 });
        expect(after).not.toBe(before);
        expect(after.endsWith('?v=2')).toBe(true);
    });
});
