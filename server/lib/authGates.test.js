import { describe, expect, test } from 'bun:test';
import { AUTH_GATE, createEnforceGates, GATE_REQUIRED_CODE, pendingGates } from './authGates.js';
import { PRIVACY_NOTICE_VERSION } from './privacyNotices.js';

const consented = { privacy: { version: PRIVACY_NOTICE_VERSION } };
const user = { role: 'user' };
const admin = { role: 'admin' };
const enrolled = { totp: { enabled: true } };
const passkey = { id: 'credential-id-1', publicKey: 'pk', algorithm: 'ES256', counter: 0 };

test('a regular account that agreed to the current notice owes nothing', async () => {
    expect(await pendingGates({ ...user, ...consented }, { totpReady: true })).toEqual([]);
    expect(await pendingGates({ ...user, ...consented }, { totpReady: false })).toEqual([]);
});

test('an account without a consent record — including pre-R20 documents — owes the consent step', async () => {
    expect(await pendingGates(user, { totpReady: true })).toEqual([AUTH_GATE.PRIVACY_CONSENT]);
    // Legacy documents have no `privacy` field at all.
    expect(await pendingGates({ role: 'user', createdAt: 1 }, { totpReady: true })).toEqual([AUTH_GATE.PRIVACY_CONSENT]);
});

test('an account that agreed to an OLDER notice version owes the consent step again', async () => {
    expect(await pendingGates({ ...user, privacy: { version: '2000.01.1' } }, { totpReady: true }))
        .toEqual([AUTH_GATE.PRIVACY_CONSENT]);
});

test('only administrators owe two-factor enrolment, and only without a configured key exception', async () => {
    expect(await pendingGates({ ...admin, ...consented }, { totpReady: true })).toEqual([AUTH_GATE.TOTP_ENROLL]);
    expect(await pendingGates({ ...admin, ...consented, ...enrolled }, { totpReady: true })).toEqual([]);
    expect(await pendingGates({ ...admin, ...consented }, { totpReady: false })).toEqual([]);
    // A regular account is never forced to enroll.
    expect(await pendingGates({ ...user, ...consented }, { totpReady: true })).toEqual([]);
});

test('R27: an administrator satisfies the requirement with an authenticator OR a passkey', async () => {
    // Only an authenticator binding — satisfied.
    expect(await pendingGates({ ...admin, ...consented, ...enrolled }, { totpReady: true })).toEqual([]);
    // Only a passkey (no authenticator binding) — satisfied too, even when
    // the TOTP key is missing.
    const passkeyOnly = { ...admin, ...consented, passkeys: [passkey] };
    expect(await pendingGates(passkeyOnly, { totpReady: true })).toEqual([]);
    expect(await pendingGates(passkeyOnly, { totpReady: false, passkeyReady: async () => true })).toEqual([]);
    // Both present — satisfied.
    expect(await pendingGates({ ...admin, ...consented, ...enrolled, passkeys: [passkey] }, { totpReady: true }))
        .toEqual([]);
});

test('R27: neither method — owes totp_enroll only while at least one method is available', async () => {
    const bareAdmin = { ...admin, ...consented };
    // TOTP key available → owes, and passkeyReady is never consulted (short-circuit).
    let calls = 0;
    expect(await pendingGates(bareAdmin, {
        totpReady: true,
        passkeyReady: async () => { calls += 1; return false; },
    })).toEqual([AUTH_GATE.TOTP_ENROLL]);
    expect(calls).toBe(0);
    // No TOTP key, passkeys available → owes.
    calls = 0;
    expect(await pendingGates(bareAdmin, {
        totpReady: false,
        passkeyReady: async () => { calls += 1; return true; },
    })).toEqual([AUTH_GATE.TOTP_ENROLL]);
    expect(calls).toBe(1);
    // Neither method available → not owed (the admin is not locked out).
    expect(await pendingGates(bareAdmin, {
        totpReady: false,
        passkeyReady: async () => false,
    })).toEqual([]);
    // No injected resolver → passkeys count as unavailable (pre-R27 behaviour).
    expect(await pendingGates(bareAdmin, { totpReady: false })).toEqual([]);
});

test('R27: passkeyReady is consulted only for a bare administrator', async () => {
    let calls = 0;
    const passkeyReady = async () => { calls += 1; return true; };
    await pendingGates({ ...admin, ...consented, passkeys: [passkey] }, { totpReady: false, passkeyReady });
    await pendingGates({ ...admin, ...consented, ...enrolled }, { totpReady: false, passkeyReady });
    await pendingGates({ ...user, ...consented }, { totpReady: false, passkeyReady });
    expect(calls).toBe(0);
    // An empty passkeys array means "no passkeys".
    expect(await pendingGates({ ...admin, ...consented, passkeys: [] }, { totpReady: false, passkeyReady }))
        .toEqual([AUTH_GATE.TOTP_ENROLL]);
    expect(calls).toBe(1);
});

test('consent comes before enrolment, in that fixed order', async () => {
    expect(await pendingGates(admin, { totpReady: true }))
        .toEqual([AUTH_GATE.PRIVACY_CONSENT, AUTH_GATE.TOTP_ENROLL]);
});

test('no account document means no gates', async () => {
    expect(await pendingGates(null, { totpReady: true })).toEqual([]);
    expect(await pendingGates(undefined, { totpReady: true })).toEqual([]);
});

// Tiny Express stand-ins for the middleware tests (the middleware is async).
async function run(enforceGates, { method, path, authUser }) {
    const req = { method, path, authUser };
    let nextCalled = false;
    let nextError = null;
    const res = {
        statusCode: 0,
        body: null,
        status(code) { this.statusCode = code; return this; },
        json(payload) { this.body = payload; return this; },
    };
    await enforceGates(req, res, (error) => {
        if (error) nextError = error;
        nextCalled = true;
    });
    return { nextCalled, res, nextError };
}

describe('enforceGates', () => {
    const gatedUser = { role: 'user' }; // owes privacy_consent
    const enforceGates = createEnforceGates({ totpReady: () => true });

    test('lets requests without a session through untouched', async () => {
        for (const path of ['/auth/login', '/configurations/x', '/anything']) {
            expect((await run(enforceGates, { method: 'POST', path, authUser: null })).nextCalled).toBe(true);
            expect((await run(enforceGates, { method: 'POST', path, authUser: undefined })).nextCalled).toBe(true);
        }
    });

    test('lets an account with nothing owed through', async () => {
        const free = { role: 'user', privacy: { version: PRIVACY_NOTICE_VERSION } };
        expect((await run(enforceGates, { method: 'GET', path: '/audit/logins/list', authUser: free })).nextCalled)
            .toBe(true);
    });

    test('blocks the rest of the API for an account that still owes a step', async () => {
        const { nextCalled, res } = await run(enforceGates, {
            method: 'GET', path: '/audit/logins/list', authUser: gatedUser,
        });
        expect(nextCalled).toBe(false);
        expect(res.statusCode).toBe(403);
        expect(res.body).toEqual({
            success: false,
            code: GATE_REQUIRED_CODE,
            message: 'Additional steps are required before continuing',
            gates: ['privacy_consent'],
        });
    });

    test('allows exactly the endpoints needed to finish the step that is owed first', async () => {
        const allowed = [
            ['POST', '/auth/logout'],
            ['GET', '/auth/me'],
            ['GET', '/auth/totp/status'],
            ['GET', '/privacy/notices/current'],
            ['POST', '/privacy/consent/accept'],
        ];
        for (const [method, path] of allowed) {
            expect((await run(enforceGates, { method, path, authUser: gatedUser })).nextCalled).toBe(true);
        }
    });

    test('the steps run in order: enrolment opens only once the consent step is done', async () => {
        const enrolment = [['POST', '/auth/totp/setup'], ['POST', '/auth/totp/confirm']];
        // Both steps owed: the consent step comes first.
        const both = { role: 'admin' };
        for (const [method, path] of enrolment) {
            const { nextCalled, res } = await run(enforceGates, { method, path, authUser: both });
            expect(nextCalled).toBe(false);
            expect(res.statusCode).toBe(403);
            expect(res.body.gates).toEqual(['privacy_consent', 'totp_enroll']);
        }
        // Only the consent step owed (a regular account): still closed.
        for (const [method, path] of enrolment) {
            expect((await run(enforceGates, { method, path, authUser: gatedUser })).nextCalled).toBe(false);
        }
        // Only enrolment owed: open.
        const adminConsented = { role: 'admin', privacy: { version: PRIVACY_NOTICE_VERSION } };
        for (const [method, path] of enrolment) {
            expect((await run(enforceGates, { method, path, authUser: adminConsented })).nextCalled).toBe(true);
        }
    });

    test('pre-login endpoints are never gated: they do not act on the caller\'s session', async () => {
        const preLogin = [
            ['GET', '/auth/status'],
            ['POST', '/auth/login'],
            ['POST', '/auth/register'],
            ['POST', '/auth/totp/verify'],
            ['POST', '/auth/totp/recover'],
            // R23: the two password-recovery endpoints join this group.
            ['POST', '/auth/password/request-reset'],
            ['POST', '/auth/password/reset'],
            // R24 D29: EMAIL-VERIFY is single-factor — it acts on the account
            // the token belongs to, never on the caller's session.
            ['POST', '/auth/email/verify'],
            // R27 D35: the four anonymous passkey endpoints act on a
            // credential or a ticket, never on the caller's session.
            ['POST', '/auth/passkey/request-login'],
            ['POST', '/auth/passkey/login'],
            ['POST', '/auth/passkey/request-verify'],
            ['POST', '/auth/passkey/verify'],
        ];
        for (const [method, path] of preLogin) {
            // With a gated session in the same browser…
            expect((await run(enforceGates, { method, path, authUser: gatedUser })).nextCalled).toBe(true);
            // …and without any session.
            expect((await run(enforceGates, { method, path, authUser: null })).nextCalled).toBe(true);
        }
        // The email-binding REQUEST endpoint is a signed-in feature and stays
        // gated — no exemption at all (R23 D103), password proof included.
        const gatedBinding = [['POST', '/auth/email/request-verification']];
        for (const [method, path] of gatedBinding) {
            expect((await run(enforceGates, { method, path, authUser: gatedUser })).nextCalled).toBe(false);
        }
    });

    test('R27: passkey setup / confirm open only after the consent step; list / rename / remove never open early', async () => {
        const afterConsent = [['POST', '/auth/passkey/setup'], ['POST', '/auth/passkey/confirm']];
        const adminConsented = { role: 'admin', privacy: { version: PRIVACY_NOTICE_VERSION } };
        // Both steps owed: consent first → setup / confirm stay closed.
        const both = { role: 'admin' };
        for (const [method, path] of afterConsent) {
            const blocked = await run(enforceGates, { method, path, authUser: both });
            expect(blocked.nextCalled).toBe(false);
            expect(blocked.res.statusCode).toBe(403);
            // Regular account owing only consent: also closed.
            expect((await run(enforceGates, { method, path, authUser: gatedUser })).nextCalled).toBe(false);
            // Administrator past consent (still owing enrolment): open.
            expect((await run(enforceGates, { method, path, authUser: adminConsented })).nextCalled).toBe(true);
        }
        // The settings-page operations are not exempt at all.
        const settingsPage = [
            ['GET', '/auth/passkey/list'],
            ['POST', '/auth/passkey/rename'],
            ['POST', '/auth/passkey/remove'],
        ];
        for (const [method, path] of settingsPage) {
            const blocked = await run(enforceGates, { method, path, authUser: adminConsented });
            expect(blocked.nextCalled).toBe(false);
            expect(blocked.res.statusCode).toBe(403);
            expect(blocked.res.body.gates).toEqual(['totp_enroll']);
            expect((await run(enforceGates, { method, path, authUser: gatedUser })).nextCalled).toBe(false);
        }
        // With nothing owed they are reachable.
        const free = { role: 'user', privacy: { version: PRIVACY_NOTICE_VERSION } };
        for (const [method, path] of [...afterConsent, ...settingsPage]) {
            expect((await run(enforceGates, { method, path, authUser: free })).nextCalled).toBe(true);
        }
    });

    test('R27: the middleware follows the passkey readiness for a bare administrator', async () => {
        const adminConsented = { role: 'admin', privacy: { version: PRIVACY_NOTICE_VERSION } };
        const withoutKey = createEnforceGates({ totpReady: () => false, passkeyReady: async () => true });
        const blocked = await run(withoutKey, { method: 'GET', path: '/audit/logs/list', authUser: adminConsented });
        expect(blocked.nextCalled).toBe(false);
        expect(blocked.res.body.gates).toEqual(['totp_enroll']);
        const neither = createEnforceGates({ totpReady: () => false, passkeyReady: async () => false });
        expect((await run(neither, { method: 'GET', path: '/audit/logs/list', authUser: adminConsented })).nextCalled)
            .toBe(true);
    });

    test('the exemption is by method AND path', async () => {
        expect((await run(enforceGates, { method: 'GET', path: '/auth/logout', authUser: gatedUser })).nextCalled).toBe(false);
        expect((await run(enforceGates, { method: 'POST', path: '/auth/me', authUser: gatedUser })).nextCalled).toBe(false);
        expect((await run(enforceGates, { method: 'POST', path: '/auth/totp/disable', authUser: gatedUser })).nextCalled).toBe(false);
        // A path that merely starts like an exempt one is not exempt.
        expect((await run(enforceGates, { method: 'GET', path: '/auth/me/anything', authUser: gatedUser })).nextCalled).toBe(false);
        expect((await run(enforceGates, { method: 'GET', path: '/auth/metrics', authUser: gatedUser })).nextCalled).toBe(false);
        expect((await run(enforceGates, { method: 'GET', path: '/auth/passkey/login', authUser: gatedUser })).nextCalled).toBe(false);
    });

    test('reports the steps the account still owes, in order', async () => {
        const { res } = await run(enforceGates, { method: 'GET', path: '/configurations', authUser: { role: 'admin' } });
        expect(res.body.gates).toEqual(['privacy_consent', 'totp_enroll']);
    });

    test('follows the key status for the enrolment step', async () => {
        const withoutKey = createEnforceGates({ totpReady: () => false });
        const admin = { role: 'admin', privacy: { version: PRIVACY_NOTICE_VERSION } };
        expect((await run(withoutKey, { method: 'GET', path: '/audit/logs/list', authUser: admin })).nextCalled).toBe(true);
    });
});
