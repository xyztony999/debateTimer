import { afterEach, beforeEach, describe, expect, test } from 'bun:test';
import {
    buildLinkBase,
    buildTokenLink,
    EMAIL_VERIFY_TTL_MS,
    hashToken,
    isTokenShape,
    isValidAddress,
    isValidPublicOrigin,
    issueToken,
    maskEmail,
    normalizeAddress,
    PASSWORD_RESET_TTL_MS,
    publicLinkBase,
    RESET_LINK_PATH,
    RESET_TOKEN_BYTES,
    VERIFY_LINK_PATH,
} from './resetTokens.js';

describe('tokens — high entropy, hashed at rest, 24 hours', () => {
    test('a token is 32 random bytes as 64 hex characters, unique on every issue', () => {
        const token = issueToken();
        expect(token).toMatch(/^[0-9a-f]{64}$/);
        expect(token.length).toBe(RESET_TOKEN_BYTES * 2);
        expect(isTokenShape(token)).toBe(true);
        expect(isTokenShape(issueToken())).toBe(true);
        // Two issued tokens never collide (random source).
        const seen = new Set(Array.from({ length: 100 }, () => issueToken()));
        expect(seen.size).toBe(100);
    });

    test('shapes that are not a bare 64-hex token are rejected', () => {
        for (const bad of [undefined, null, '', 'short', 'A'.repeat(64),
            `${'a'.repeat(63)}g`, `${'a'.repeat(64)}extra`]) {
            expect(isTokenShape(bad)).toBe(false);
        }
    });

    test('hashToken is the SHA-256 hex of the token — the only stored form', () => {
        const token = issueToken();
        expect(hashToken(token)).toMatch(/^[0-9a-f]{64}$/);
        expect(hashToken(token)).toBe(hashToken(token));
        expect(hashToken(token)).not.toBe(token);
        expect(hashToken('other')).not.toBe(hashToken(token));
    });

    test('both link lifetimes are 24 hours (user decision for the reset, same for verification)', () => {
        expect(PASSWORD_RESET_TTL_MS).toBe(24 * 60 * 60 * 1000);
        expect(EMAIL_VERIFY_TTL_MS).toBe(24 * 60 * 60 * 1000);
    });
});

describe('addresses — normalised, minimal check, masked for display', () => {
    test('normalisation trims and lowercases', () => {
        expect(normalizeAddress('  Alice@Example.COM ')).toBe('alice@example.com');
        expect(normalizeAddress(undefined)).toBe('');
    });

    test('the format check accepts plain addresses and rejects the rest', () => {
        expect(isValidAddress('alice@example.com')).toBe(true);
        expect(isValidAddress('a.b+tag@sub.example.co')).toBe(true);
        for (const bad of ['', 'no-at-sign', 'no-domain@', '@example.com', 'two@at@example.com',
            'spaces in@example.com', 'no-dot@example', `${'a'.repeat(250)}@example.com`]) {
            expect(isValidAddress(normalizeAddress(bad))).toBe(false);
        }
    });

    test('maskEmail shows the first local character, three asterisks and the domain', () => {
        expect(maskEmail('alice@example.com')).toBe('a***@example.com');
        expect(maskEmail('  Bob@Example.COM ')).toBe('b***@example.com');
        expect(maskEmail('zhang.san@mail.example.co.uk')).toBe('z***@mail.example.co.uk');
    });

    test('masking never returns a usable address', () => {
        const masked = maskEmail('alice@example.com');
        expect(masked).not.toContain('alice');
        expect(masked).not.toContain('Alice');
        // Single-character local parts still hide everything after the first char.
        expect(maskEmail('a@example.com')).toBe('a***@example.com');
        expect(maskEmail('not-an-address')).toBe('');
        expect(maskEmail('')).toBe('');
    });
});

describe('link base — PUBLIC_ORIGIN wins, otherwise the request Host', () => {
    const savedOrigin = process.env.PUBLIC_ORIGIN;

    beforeEach(() => {
        delete process.env.PUBLIC_ORIGIN;
    });

    afterEach(() => {
        if (savedOrigin === undefined) {
            delete process.env.PUBLIC_ORIGIN;
        } else {
            process.env.PUBLIC_ORIGIN = savedOrigin;
        }
    });

    const req = (host, protocol) => ({
        headers: host ? { host } : {},
        protocol: protocol ?? 'https',
    });

    test('PUBLIC_ORIGIN is used verbatim (trailing slash trimmed)', () => {
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com/';
        expect(buildLinkBase(req('api.example.com'))).toBe('https://debatetimer.tonyxyz.com');
    });

    test('without PUBLIC_ORIGIN the request Host is used, no application path prefix', () => {
        expect(buildLinkBase(req('api.example.com'))).toBe('https://api.example.com');
        expect(buildLinkBase(req('192.168.1.10:3001', 'http'))).toBe('http://192.168.1.10:3001');
    });

    test('no Host header and no PUBLIC_ORIGIN yields no link', () => {
        expect(buildLinkBase(req(null))).toBe(null);
    });

    test('reset and verify links carry the token as the only query parameter', () => {
        const base = 'https://debatetimer.tonyxyz.com';
        expect(buildTokenLink(base, RESET_LINK_PATH, 'a'.repeat(64)))
            .toBe(`https://debatetimer.tonyxyz.com/reset-password?token=${'a'.repeat(64)}`);
        expect(buildTokenLink(base, VERIFY_LINK_PATH, 'b'.repeat(64)))
            .toBe(`https://debatetimer.tonyxyz.com/verify-email?token=${'b'.repeat(64)}`);
        expect(buildTokenLink(null, RESET_LINK_PATH, 'c'.repeat(64))).toBe(null);
    });
});

describe('publicLinkBase — the email channels never trust the request Host (M-4)', () => {
    const savedOrigin = process.env.PUBLIC_ORIGIN;

    beforeEach(() => {
        delete process.env.PUBLIC_ORIGIN;
    });

    afterEach(() => {
        if (savedOrigin === undefined) {
            delete process.env.PUBLIC_ORIGIN;
        } else {
            process.env.PUBLIC_ORIGIN = savedOrigin;
        }
    });

    test('a valid origin passes through, trailing slash trimmed', () => {
        process.env.PUBLIC_ORIGIN = 'https://debatetimer.tonyxyz.com/';
        expect(publicLinkBase()).toBe('https://debatetimer.tonyxyz.com');
        process.env.PUBLIC_ORIGIN = 'http://192.168.1.10:3001';
        expect(publicLinkBase()).toBe('http://192.168.1.10:3001');
    });

    test('absent PUBLIC_ORIGIN yields null — there is no Host fallback here', () => {
        expect(publicLinkBase()).toBe(null);
    });

    test('a malformed origin yields null: no protocol, a path, a query', () => {
        for (const bad of [
            'debatetimer.tonyxyz.com',          // no protocol
            'ftp://debatetimer.tonyxyz.com',    // not http(s)
            'https://debatetimer.tonyxyz.com/app', // path beyond the slash
            'https://debatetimer.tonyxyz.com/?utm=x', // query string
            'https://debatetimer.tonyxyz.com/#frag',  // fragment
        ]) {
            process.env.PUBLIC_ORIGIN = bad;
            expect(publicLinkBase()).toBe(null);
            expect(isValidPublicOrigin(bad)).toBe(false);
        }
    });
});
