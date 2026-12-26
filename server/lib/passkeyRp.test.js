import { afterAll, beforeEach, describe, expect, test } from 'bun:test';
import { createFakeCollection } from '../test/fakeCollection.js';
import { PRIVACY_EFFECTIVE_DATE } from './privacyNotices.js';
import { invalidateSiteBrandingCache, SITE_BRANDING_DOC_ID } from './siteBranding.js';
import {
    isValidPasskeyRpId,
    parsePasskeyOrigin,
    PASSKEY_ORIGIN_ENV,
    PASSKEY_RP_ID_ENV,
    PASSKEY_UNAVAILABLE_MESSAGE,
    reportPasskeyStatus,
    resolvePasskeyRp,
} from './passkeyRp.js';

const FILLED_NOTICE = { version: '2026.12.1', effectiveDate: '2026-12-26' };
const PLACEHOLDER_NOTICE = { version: '2026.12.1', effectiveDate: '{{PRIVACY_EFFECTIVE_DATE}}' };

function brandingCollection(record = null) {
    return createFakeCollection(record ? [{ _id: SITE_BRANDING_DOC_ID, ...record }] : []);
}

const ENV_KEYS = [PASSKEY_RP_ID_ENV, PASSKEY_ORIGIN_ENV, 'SITE_PUBLIC_URL', 'PUBLIC_ORIGIN', 'SITE_NAME', 'STATIC_DIR'];
const ORIGINAL_ENV = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));

beforeEach(() => {
    for (const key of ENV_KEYS) {
        delete process.env[key];
    }
    invalidateSiteBrandingCache();
});

afterAll(() => {
    for (const key of ENV_KEYS) {
        if (ORIGINAL_ENV[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = ORIGINAL_ENV[key];
        }
    }
    invalidateSiteBrandingCache();
});

describe('rpId rule (D296/S-01 API §3.4)', () => {
    test('accepts lowercase domains and exactly localhost', () => {
        for (const ok of ['debatetimer.tonyxyz.com', 'dt.example.com', 'a.b.c.example.org', 'localhost', 'sub-domain.example.co.uk']) {
            expect(isValidPasskeyRpId(ok)).toBe(true);
        }
    });

    test('rejects IP addresses, uppercase, ports, single labels and malformed labels', () => {
        for (const bad of [
            '127.0.0.1', '192.168.1.5', '[::1]', '::1', '2001:db8::1',
            'Example.com', 'EXAMPLE.COM', 'localhost:3000', 'example.com:443',
            'localhost.', 'example.com.', 'com', 'under_score.example.com',
            '-bad.example.com', 'bad-.example.com', 'exa mple.com', '', null, undefined, 42,
            `${'a'.repeat(64)}.example.com`, `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(62)}`,
        ]) {
            expect(isValidPasskeyRpId(bad)).toBe(false);
        }
    });
});

describe('origin rule (D296)', () => {
    test('accepts https on a domain and http only on localhost, with optional port', () => {
        expect(parsePasskeyOrigin('https://debatetimer.tonyxyz.com')).toEqual({
            rpId: 'debatetimer.tonyxyz.com', origin: 'https://debatetimer.tonyxyz.com',
        });
        expect(parsePasskeyOrigin('https://dt.example.com:8443')).toEqual({
            rpId: 'dt.example.com', origin: 'https://dt.example.com:8443',
        });
        expect(parsePasskeyOrigin('http://localhost:3000')).toEqual({
            rpId: 'localhost', origin: 'http://localhost:3000',
        });
        expect(parsePasskeyOrigin('https://localhost')).toEqual({
            rpId: 'localhost', origin: 'https://localhost',
        });
        expect(parsePasskeyOrigin('http://localhost')).toEqual({
            rpId: 'localhost', origin: 'http://localhost',
        });
    });

    test('rejects plain http on a domain, IPs, paths, queries, fragments and credentials', () => {
        for (const bad of [
            'http://debatetimer.tonyxyz.com',
            'http://192.168.1.5:3001',
            'https://127.0.0.1',
            'https://127.0.0.1:3001',
            'https://[::1]',
            'https://debatetimer.tonyxyz.com/',
            'https://debatetimer.tonyxyz.com/app/',
            'https://debatetimer.tonyxyz.com/app',
            'https://debatetimer.tonyxyz.com?x=1',
            'https://debatetimer.tonyxyz.com#frag',
            'https://user:pass@debatetimer.tonyxyz.com',
            'https://user@debatetimer.tonyxyz.com',
            'ftp://debatetimer.tonyxyz.com',
            'https://Example.com',
            'javascript:alert(1)',
            '',
            null,
            undefined,
        ]) {
            expect(parsePasskeyOrigin(bad)).toBeNull();
        }
    });
});

describe('resolvePasskeyRp — precedence and ready rules (D307/D308)', () => {
    test('a valid PASSKEY_* override pair wins over the site public address', async () => {
        const appSettings = brandingCollection({ publicBaseUrl: 'https://site.example.com', updatedAt: 1 });
        const env = {
            [PASSKEY_RP_ID_ENV]: 'login.example.org',
            [PASSKEY_ORIGIN_ENV]: 'https://login.example.org:4443',
        };
        const result = await resolvePasskeyRp(appSettings, { env, notice: FILLED_NOTICE });
        expect(result).toEqual({
            ready: true,
            rpId: 'login.example.org',
            origin: 'https://login.example.org:4443',
            source: 'override',
            reason: null,
            siteName: null,
        });
        // The effective site name still comes through for `rp.name` when set.
        const named = await resolvePasskeyRp(
            brandingCollection({ siteName: '辩论赛计时器', publicBaseUrl: 'https://site.example.com', updatedAt: 8 }),
            { env, notice: FILLED_NOTICE },
        );
        expect(named).toMatchObject({
            ready: true, rpId: 'login.example.org', origin: 'https://login.example.org:4443',
            source: 'override', siteName: '辩论赛计时器',
        });
    });

    test('partial, invalid or mismatched override pairs read as unset and fall back to the site address', async () => {
        const appSettings = brandingCollection({ publicBaseUrl: 'https://dt.example.com', updatedAt: 2 });
        const cases = [
            { [PASSKEY_RP_ID_ENV]: 'login.example.org' }, // only one key
            { [PASSKEY_ORIGIN_ENV]: 'https://dt.example.com' }, // only one key
            { [PASSKEY_RP_ID_ENV]: 'login.example.org', [PASSKEY_ORIGIN_ENV]: 'https://other.example.org' }, // hosts differ
            { [PASSKEY_RP_ID_ENV]: 'LOGIN.example.org', [PASSKEY_ORIGIN_ENV]: 'https://login.example.org' }, // invalid rpId
            { [PASSKEY_RP_ID_ENV]: '127.0.0.1', [PASSKEY_ORIGIN_ENV]: 'https://127.0.0.1' }, // IP
            { [PASSKEY_RP_ID_ENV]: 'login.example.org', [PASSKEY_ORIGIN_ENV]: 'http://login.example.org' }, // http on a domain
            { [PASSKEY_RP_ID_ENV]: 'login.example.org', [PASSKEY_ORIGIN_ENV]: 'https://login.example.org/path' },
        ];
        for (const env of cases) {
            const result = await resolvePasskeyRp(appSettings, { env, notice: FILLED_NOTICE });
            expect(result.ready).toBe(true);
            expect(result.rpId).toBe('dt.example.com');
            expect(result.origin).toBe('https://dt.example.com');
            expect(result.source).toBe('site');
            expect(result.siteName).toBeNull();
        }
    });

    test('without an override the rpId and origin are derived from the P-08 site public address', async () => {
        const appSettings = brandingCollection({
            publicBaseUrl: 'https://dt.example.com',
            siteName: '辩论赛计时器',
            updatedAt: 3,
        });
        const result = await resolvePasskeyRp(appSettings, { env: {}, notice: FILLED_NOTICE });
        expect(result).toEqual({
            ready: true,
            rpId: 'dt.example.com',
            origin: 'https://dt.example.com',
            source: 'site',
            reason: null,
            siteName: '辩论赛计时器',
        });
    });

    test('the P-08 env fallback chain works (SITE_PUBLIC_URL first, PUBLIC_ORIGIN second)', async () => {
        const savedSite = process.env.SITE_PUBLIC_URL;
        const savedOrigin = process.env.PUBLIC_ORIGIN;
        try {
            process.env.SITE_PUBLIC_URL = 'https://env.example.com';
            process.env.PUBLIC_ORIGIN = 'https://orig.example.com';
            const viaSite = await resolvePasskeyRp(brandingCollection(null), { env: {}, notice: FILLED_NOTICE });
            expect(viaSite).toMatchObject({
                ready: true, rpId: 'env.example.com', origin: 'https://env.example.com', source: 'site',
            });

            delete process.env.SITE_PUBLIC_URL;
            invalidateSiteBrandingCache();
            const viaOrigin = await resolvePasskeyRp(brandingCollection(null), { env: {}, notice: FILLED_NOTICE });
            expect(viaOrigin).toMatchObject({
                ready: true, rpId: 'orig.example.com', origin: 'https://orig.example.com', source: 'site',
            });
        } finally {
            if (savedSite === undefined) delete process.env.SITE_PUBLIC_URL;
            else process.env.SITE_PUBLIC_URL = savedSite;
            if (savedOrigin === undefined) delete process.env.PUBLIC_ORIGIN;
            else process.env.PUBLIC_ORIGIN = savedOrigin;
            invalidateSiteBrandingCache();
        }
    });

    test('http://localhost is accepted for local development', async () => {
        const appSettings = brandingCollection(null);
        const override = await resolvePasskeyRp(appSettings, {
            env: { [PASSKEY_RP_ID_ENV]: 'localhost', [PASSKEY_ORIGIN_ENV]: 'http://localhost:3000' },
            notice: FILLED_NOTICE,
        });
        expect(override).toMatchObject({
            ready: true, rpId: 'localhost', origin: 'http://localhost:3000', source: 'override',
        });
        const derived = await resolvePasskeyRp(
            brandingCollection({ publicBaseUrl: 'http://localhost:3001', updatedAt: 4 }),
            { env: {}, notice: FILLED_NOTICE },
        );
        expect(derived).toMatchObject({ ready: true, rpId: 'localhost', origin: 'http://localhost:3001', source: 'site' });
    });

    test('no address at all → not ready with reason no_site_address', async () => {
        const result = await resolvePasskeyRp(brandingCollection(null), { env: {}, notice: FILLED_NOTICE });
        expect(result).toEqual({
            ready: false, rpId: null, origin: null, source: null, reason: 'no_site_address', siteName: null,
        });
    });

    test('an IP or plain-http domain as the site address → not ready with reason invalid_site_address', async () => {
        for (const publicBaseUrl of ['http://192.168.1.10:3001', 'https://127.0.0.1', 'http://dt.example.com', 'https://[::1]']) {
            const result = await resolvePasskeyRp(
                brandingCollection({ publicBaseUrl, updatedAt: 5 }),
                { env: {}, notice: FILLED_NOTICE },
            );
            expect(result.ready).toBe(false);
            expect(result.reason).toBe('invalid_site_address');
            expect(result.rpId).toBeNull();
            expect(result.origin).toBeNull();
        }
    });

    test('privacy notice placeholders keep the feature off even with a valid address', async () => {
        const appSettings = brandingCollection({ publicBaseUrl: 'https://dt.example.com', updatedAt: 6 });
        for (const notice of [
            PLACEHOLDER_NOTICE,
            { version: '{{PRIVACY_NOTICE_VERSION}}', effectiveDate: '2026-12-26' },
            { version: '{{VERSION}}', effectiveDate: '{{PRIVACY_EFFECTIVE_DATE}}' },
        ]) {
            const result = await resolvePasskeyRp(appSettings, { env: {}, notice });
            expect(result.ready).toBe(false);
            expect(result.reason).toBe('privacy_placeholder');
            expect(result.rpId).toBe('dt.example.com'); // derived facts still reported
            expect(result.origin).toBe('https://dt.example.com');
        }
    });

    test('the shipped constants decide: a release placeholder keeps the feature off, a filled date readies it', async () => {
        const appSettings = brandingCollection({ publicBaseUrl: 'https://dt.example.com', updatedAt: 7 });
        const result = await resolvePasskeyRp(appSettings, { env: {} });
        if (PRIVACY_EFFECTIVE_DATE === '{{PRIVACY_EFFECTIVE_DATE}}') {
            expect(result.ready).toBe(false);
            expect(result.reason).toBe('privacy_placeholder');
        } else {
            expect(PRIVACY_EFFECTIVE_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            expect(result).toMatchObject({
                ready: true,
                reason: null,
                rpId: 'dt.example.com',
                origin: 'https://dt.example.com',
                source: 'site',
            });
        }
    });

    test('a failed branding read counts as no address rather than crashing', async () => {
        const broken = { async findOne() { throw new Error('db down'); } };
        const result = await resolvePasskeyRp(broken, { env: {}, notice: FILLED_NOTICE });
        expect(result.ready).toBe(false);
        expect(result.reason).toBe('no_site_address');
    });

    test('a changed record after cache invalidation is picked up per request', async () => {
        const appSettings = createFakeCollection([{
            _id: SITE_BRANDING_DOC_ID, publicBaseUrl: 'https://first.example.com', updatedAt: 10,
        }]);
        const before = await resolvePasskeyRp(appSettings, { env: {}, notice: FILLED_NOTICE });
        expect(before.rpId).toBe('first.example.com');
        await appSettings.updateOne(
            { _id: SITE_BRANDING_DOC_ID },
            { $set: { publicBaseUrl: 'https://second.example.com', updatedAt: 11 } },
        );
        invalidateSiteBrandingCache();
        const after = await resolvePasskeyRp(appSettings, { env: {}, notice: FILLED_NOTICE });
        expect(after.rpId).toBe('second.example.com');
        expect(after.origin).toBe('https://second.example.com');
    });
});

describe('reportPasskeyStatus (D308)', () => {
    test('ready → true, silent', () => {
        const lines = [];
        const logger = { error: (...args) => lines.push(args.join(' ')) };
        expect(reportPasskeyStatus({ ready: true, reason: null }, logger)).toBe(true);
        expect(lines).toEqual([]);
    });

    test('not ready → false and exactly one console.error naming the reason; never throws', () => {
        for (const [reason, hint] of [
            ['no_site_address', 'site public address'],
            ['invalid_site_address', 'https'],
            ['privacy_placeholder', 'placeholder'],
            [undefined, 'incomplete'],
        ]) {
            const lines = [];
            const logger = { error: (...args) => lines.push(args.join(' ')) };
            expect(reportPasskeyStatus({ ready: false, reason }, logger)).toBe(false);
            expect(lines).toHaveLength(1);
            expect(lines[0]).toContain(hint);
            expect(lines[0]).toContain('Passkey sign-in is DISABLED');
        }
        expect(reportPasskeyStatus(null, { error() {} })).toBe(false);
    });

    test('the unavailable message matches the API contract', () => {
        expect(PASSKEY_UNAVAILABLE_MESSAGE).toBe('Passkey sign-in is not available on this server');
    });
});

