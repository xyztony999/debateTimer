import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { randomBytes } from 'node:crypto';
import cookieParser from 'cookie-parser';
import express from 'express';
import { ObjectId } from 'mongodb';
import { createAuthMiddleware } from '../lib/authMiddleware.js';
import { createEnforceGates, GATE_REQUIRED_CODE } from '../lib/authGates.js';
import { createFakeCollection } from '../test/fakeCollection.js';
import { hashPassword } from '../lib/password.js';
import { hashSessionToken } from '../lib/session.js';
import { PRIVACY_NOTICE_VERSION } from '../lib/privacyNotices.js';
import { CHALLENGE_PURPOSE, createPasskeyChallenges } from '../lib/passkeyChallenges.js';
import { createAttemptLimiter } from '../lib/rateLimit.js';
import { createPasskeyRateLimiter } from '../lib/rateLimits.js';
import { hashRecoveryCode, hotp, currentStep } from '../lib/totp.js';
import { hashToken } from '../lib/resetTokens.js';
import { decryptSecret, encryptSecret, TOTP_KEY_ENV } from '../lib/totpCrypto.js';
import {
    createWebAuthn,
    PASSKEY_PLACEHOLDER_CREDENTIAL,
    WebAuthnVerificationError,
    WEBAUTHN_ERROR_CODES,
} from '../lib/webauthn.js';
import { userHandleFromAccountId } from '../lib/webauthn.js';
import { createAuthRouter } from './auth.js';
import { createPrivacyRouter } from './privacy.js';

// End-to-end HTTP behaviour of the nine R27 passkey endpoints, mounted like
// server/index.js mounts them on top of fake collections. The WebAuthn crypto
// itself is exercised for real in lib/webauthn.test.js; here the route factory
// receives a stub factory whose options builders are the real ones and whose
// verify methods follow the test's scenario. Availability is injected through
// resolvePasskey (the production constants still hold the release placeholder).

const PASSWORD = 'password123';
const RP_ID = 'dt.example.com';
const ORIGIN = 'https://dt.example.com';
const READY_RP = Object.freeze({
    ready: true, rpId: RP_ID, origin: ORIGIN, source: 'override', reason: null, siteName: '辩论大赛计时器',
});
const UNAVAILABLE_RP = Object.freeze({
    ready: false, rpId: null, origin: null, source: null, reason: 'no_site_address', siteName: null,
});

const ENV_KEYS = [TOTP_KEY_ENV, 'AUTH_PASSKEY_RATE_WINDOW_MS', 'AUTH_PASSKEY_RATE_MAX',
    'PASSKEY_ATTEMPT_RATE_WINDOW_MS', 'PASSKEY_ATTEMPT_RATE_MAX', 'ALLOW_REGISTRATION'];
const ORIGINAL_ENV = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
let passwordHash;
let counter = 0;

beforeAll(async () => {
    for (const key of ENV_KEYS) {
        delete process.env[key];
    }
    process.env[TOTP_KEY_ENV] = randomBytes(32).toString('base64');
    passwordHash = await hashPassword(PASSWORD);
});

afterAll(() => {
    for (const key of ENV_KEYS) {
        if (ORIGINAL_ENV[key] === undefined) {
            delete process.env[key];
        } else {
            process.env[key] = ORIGINAL_ENV[key];
        }
    }
});

const codeNow = (secret) => hotp(secret, currentStep());

function cred(id = 'cred-1', overrides = {}) {
    return {
        id,
        publicKey: `pk-${id}`,
        algorithm: 'ES256',
        counter: 0,
        name: `Name ${id}`,
        addedAt: 1000,
        lastUsedAt: null,
        ...overrides,
    };
}

function clientData(challenge, type) {
    return Buffer.from(JSON.stringify({ type, challenge, origin: ORIGIN })).toString('base64url');
}

function assertionFor(challenge, { id = 'cred-1', userHandle, signature = 'sig' } = {}) {
    return {
        id,
        rawId: id,
        type: 'public-key',
        response: {
            clientDataJSON: clientData(challenge, 'webauthn.get'),
            authenticatorData: 'YXV0aERhdGE',
            signature,
            ...(userHandle !== undefined ? { userHandle } : {}),
        },
    };
}

function registrationFor(challenge, { id = 'new-cred' } = {}) {
    return {
        id,
        rawId: id,
        type: 'public-key',
        response: {
            clientDataJSON: clientData(challenge, 'webauthn.create'),
            attestationObject: 'YXR0ZXN0',
            authenticatorData: 'YXV0aERhdGE',
            publicKey: `pk-${id}`,
            publicKeyAlgorithm: -7,
            transports: ['internal'],
        },
    };
}

async function startWorld(options = {}) {
    counter += 1;
    const world = {
        rp: options.rp ?? READY_RP,
        users: createFakeCollection(),
        sessions: createFakeCollection(),
        auditLogs: createFakeCollection(),
        appSettings: createFakeCollection([
            { _id: 'registration', registrationOpen: true, updatedAt: 1, updatedBy: 'boss' },
        ]),
        challenges: options.challenges ?? createPasskeyChallenges(),
        attempts: options.attempts ?? createAttemptLimiter({ windowMs: 900_000, max: 5 }),
        rateLimit: options.rateLimit ?? createPasskeyRateLimiter({
            AUTH_PASSKEY_RATE_WINDOW_MS: '60000', AUTH_PASSKEY_RATE_MAX: '1000',
        }),
        calls: {
            adapterCreated: 0,
            registrationOptions: [],
            authenticationOptions: [],
            verifyRegistration: [],
            verifyAuthentication: [],
        },
        regHandler: options.regHandler ?? null,
        authHandler: options.authHandler ?? null,
        defaultRegistrationResult: { id: 'new-cred', publicKey: 'pk-new-cred', algorithm: 'ES256', counter: 0 },
        defaultAuthResult: (credential, _assertion, opts) => ({
            counter: credential.counter,
            userHandle: opts?.expectedUserHandle ?? null,
        }),
    };
    world.resolvePasskey = async () => world.rp;
    world.passkeyReady = async () => world.rp?.ready === true;
    world.webAuthnFactory = ({ rpId, origin }) => {
        world.calls.adapterCreated += 1;
        const real = createWebAuthn({ rpId, origin });
        return {
            registrationOptions: (args) => {
                world.calls.registrationOptions.push({ rpId, origin, ...args });
                return real.registrationOptions(args);
            },
            authenticationOptions: (args) => {
                world.calls.authenticationOptions.push({ rpId, origin, ...args });
                return real.authenticationOptions(args);
            },
            verifyRegistration: async (registration, challenge) => {
                world.calls.verifyRegistration.push({ rpId, origin, registration, challenge });
                if (world.regHandler) {
                    return world.regHandler(registration, challenge);
                }
                return world.defaultRegistrationResult;
            },
            verifyAuthentication: async (assertion, credential, challenge, opts) => {
                world.calls.verifyAuthentication.push({ rpId, origin, assertion, credential, challenge, opts });
                if (world.authHandler) {
                    return world.authHandler(assertion, credential, challenge, opts);
                }
                return world.defaultAuthResult(credential, assertion, opts);
            },
        };
    };

    const app = express();
    app.set('trust proxy', 1);
    app.use(express.json());
    app.use(cookieParser());
    const { attachUser, requireAuth } = createAuthMiddleware({ users: world.users, sessions: world.sessions });
    app.use(attachUser);
    app.use('/api', createEnforceGates({ passkeyReady: world.passkeyReady }));
    app.use('/api/auth', createAuthRouter({
        users: world.users,
        sessions: world.sessions,
        configurations: null,
        appSettings: world.appSettings,
        auditLogs: world.auditLogs,
        requireAuth,
        resolvePasskey: world.resolvePasskey,
        passkeyReady: world.passkeyReady,
        passkeyChallenges: world.challenges,
        passkeyAttemptLimiter: world.attempts,
        passkeyRateLimit: world.rateLimit,
        webAuthnFactory: world.webAuthnFactory,
    }));
    app.use('/api/privacy', createPrivacyRouter({
        users: world.users,
        auditLogs: world.auditLogs,
        requireAuth,
        passkeyReady: world.passkeyReady,
    }));

    const server = await new Promise((resolve) => {
        const s = app.listen(0, '127.0.0.1', () => resolve(s));
    });
    const base = `http://127.0.0.1:${server.address().port}`;
    const ip = `203.0.113.${counter}`;

    const call = async (method, path, { body, cookie, ip: address = ip } = {}) => {
        const res = await fetch(`${base}${path}`, {
            method,
            headers: {
                ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
                'x-forwarded-for': address,
                ...(cookie ? { cookie } : {}),
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
        });
        const text = await res.text();
        let json = null;
        try {
            json = text ? JSON.parse(text) : null;
        } catch {
            json = null;
        }
        const setCookie = res.headers.get('set-cookie');
        return {
            res,
            status: res.status,
            headers: res.headers,
            body: json,
            text,
            cookie: setCookie ? setCookie.split(';')[0] : null,
        };
    };

    let tokenSeq = 0;
    async function seed({
        username,
        role = 'user',
        totp = false,
        passkeys = [],
        consented = true,
        privacyVersion = PRIVACY_NOTICE_VERSION,
        disabled = false,
        sessionsCount = 1,
        sessionAgeMs = 0,
    } = {}) {
        const id = new ObjectId();
        const doc = {
            _id: id,
            username,
            passwordHash,
            role,
            disabled,
            createdAt: Date.now(),
            ...(consented ? { privacy: { version: privacyVersion, consentedAt: new Date() } } : {}),
            ...(passkeys.length > 0 ? { passkeys } : {}),
        };
        const secret = randomBytes(20);
        if (totp) {
            doc.totp = {
                enabled: true,
                ...encryptSecret(id, secret),
                boundAt: new Date(),
                recoveryCodeHashes: [hashRecoveryCode('ABCDEFGHI0'), hashRecoveryCode('ABCDEFGHI1')],
            };
        }
        await world.users.insertOne(doc);
        let cookie = null;
        for (let index = 0; index < sessionsCount; index += 1) {
            tokenSeq += 1;
            const token = `token-${username}-${tokenSeq}`;
            const createdAt = new Date(Date.now() - sessionAgeMs);
            await world.sessions.insertOne({
                tokenHash: hashSessionToken(token),
                userId: id,
                createdAt,
                expiresAt: new Date(Date.now() + 86_400_000),
            });
            if (index === 0) {
                cookie = `dt_session=${token}`;
            }
        }
        return { id, username, doc, secret, cookie };
    }

    const trail = async () => (await world.auditLogs.find({}).sort({ at: 1, _id: 1 }).toArray());
    const stored = (id) => world.users.raw(id);

    async function requestLoginChallenge(opts = {}) {
        const res = await call('POST', '/api/auth/passkey/request-login', opts);
        expect(res.status).toBe(200);
        return res.body.data.publicKey.challenge;
    }

    async function requestVerifyChallenge(ticket, opts = {}) {
        const res = await call('POST', '/api/auth/passkey/request-verify', { body: { ticket }, ...opts });
        expect(res.status).toBe(200);
        return res.body.data.publicKey.challenge;
    }

    async function passwordLogin(username, opts = {}) {
        return call('POST', '/api/auth/login', { body: { username, password: opts.password ?? PASSWORD }, ip: opts.ip });
    }

    return {
        world, call, seed, trail, stored, ip, base,
        requestLoginChallenge, requestVerifyChallenge, passwordLogin,
        stop: () => server.close(),
    };
}

// ----------------------------------------------------------------------------
// Availability, status fields, feature disabled → 503 on all nine endpoints
// ----------------------------------------------------------------------------

describe('status endpoints and the disabled feature', () => {
    test('STATUS reports passkeyReady from the resolver and keeps mailReady false', async () => {
        const w = await startWorld();
        try {
            const ready = await w.call('GET', '/api/auth/status');
            expect(ready.status).toBe(200);
            expect(ready.body.data).toEqual({
                hasUsers: false, registrationOpen: true, mailReady: false, passkeyReady: true,
            });
            w.world.rp = UNAVAILABLE_RP;
            const off = await w.call('GET', '/api/auth/status');
            expect(off.body.data.passkeyReady).toBe(false);
            expect(off.body.data.mailReady).toBe(false);
        } finally {
            w.stop();
        }
    });

    test('TOTP-STATUS carries passkeyReady and passkeyCount; LOGIN totp_required carries passkeyCount', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'twofa', totp: true, passkeys: [cred('c1'), cred('c2', { addedAt: 2000 })],
            });
            const status = await w.call('GET', '/api/auth/totp/status', { cookie: account.cookie });
            expect(status.status).toBe(200);
            expect(status.body.data).toEqual({
                available: true,
                enabled: true,
                enforced: false,
                needsPassword: false,
                recoveryCodesRemaining: 2,
                passkeyReady: true,
                passkeyCount: 2,
            });

            const login = await w.passwordLogin('twofa');
            expect(login.status).toBe(200);
            expect(login.headers.get('set-cookie')).toBeNull();
            expect(login.body.data).toEqual({
                status: 'totp_required',
                ticket: expect.stringMatching(/^[0-9a-f]{64}$/),
                expiresIn: 300,
                passkeyCount: 2,
            });
        } finally {
            w.stop();
        }
    });

    test('when passkeys are unavailable all nine endpoints answer 503 PASSKEY_UNAVAILABLE without reading or writing', async () => {
        const w = await startWorld({ rp: UNAVAILABLE_RP });
        try {
            const account = await w.seed({ username: 'someone', passkeys: [cred('c1')] });
            const before = w.stored(account.id);
            const cookie = account.cookie;
            // A pre-login ticket exists for the ticket endpoints (issued while
            // the feature was still available would be unusual, but the route
            // must still check availability first).
            const calls = [
                ['POST', '/api/auth/passkey/request-login', {}],
                ['POST', '/api/auth/passkey/login', { assertion: assertionFor('x') }],
                ['POST', '/api/auth/passkey/request-verify', { ticket: 'whatever' }],
                ['POST', '/api/auth/passkey/verify', { ticket: 'whatever', assertion: assertionFor('x') }],
                ['GET', '/api/auth/passkey/list', undefined, cookie],
                ['POST', '/api/auth/passkey/setup', {}],
                ['POST', '/api/auth/passkey/confirm', { name: 'x', registration: registrationFor('x') }],
                ['POST', '/api/auth/passkey/rename', { id: 'c1', name: 'renamed' }],
                ['POST', '/api/auth/passkey/remove', { id: 'c1', password: PASSWORD }],
            ];
            for (const [method, path, body, useCookie] of calls) {
                const res = await w.call(method, path, { body, cookie: useCookie ?? cookie });
                expect(res.status).toBe(503);
                expect(res.body).toEqual({
                    success: false,
                    message: 'Passkey sign-in is not available on this server',
                    code: 'PASSKEY_UNAVAILABLE',
                });
            }
            // Nothing read a credential, issued a challenge, created a session
            // or wrote an audit event.
            expect(w.world.calls.adapterCreated).toBe(0);
            expect(w.world.challenges.size).toBe(0);
            expect(w.stored(account.id)).toEqual(before);
            expect(await w.trail()).toEqual([]);
            expect(await w.world.sessions.countDocuments()).toBe(1);
        } finally {
            w.stop();
        }
    });

    test('the anonymous endpoints still answer 503 before body validation (order rule)', async () => {
        const w = await startWorld({ rp: UNAVAILABLE_RP });
        try {
            const res = await w.call('POST', '/api/auth/passkey/login', { body: {} });
            expect(res.status).toBe(503);
            expect(res.body.code).toBe('PASSKEY_UNAVAILABLE');
        } finally {
            w.stop();
        }
    });
});

// ----------------------------------------------------------------------------
// PASSKEY-LOGIN-OPTIONS and PASSKEY-LOGIN
// ----------------------------------------------------------------------------

describe('PASSKEY-LOGIN-OPTIONS', () => {
    test('returns assertion options without allowCredentials, no-store, no audit, no account lookup', async () => {
        const w = await startWorld();
        try {
            const res = await w.call('POST', '/api/auth/passkey/request-login');
            expect(res.status).toBe(200);
            expect(res.headers.get('cache-control')).toBe('no-store');
            const { publicKey, expiresIn } = res.body.data;
            expect(expiresIn).toBe(300);
            expect(publicKey.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
            expect(publicKey).toEqual({
                challenge: publicKey.challenge,
                rpId: RP_ID,
                timeout: 300000,
                userVerification: 'required',
            });
            expect(publicKey).not.toHaveProperty('allowCredentials');
            expect(w.world.calls.authenticationOptions).toHaveLength(1);
            expect(w.world.calls.authenticationOptions[0]).toMatchObject({ rpId: RP_ID, origin: ORIGIN, allowIds: [] });
            expect(await w.trail()).toEqual([]);
            expect(w.world.challenges.size).toBe(1);
            // A request body is ignored (no body needed).
            const withBody = await w.call('POST', '/api/auth/passkey/request-login', { body: { ignored: true } });
            expect(withBody.status).toBe(200);
        } finally {
            w.stop();
        }
    });
});

describe('PASSKEY-LOGIN (passwordless)', () => {
    test('a valid assertion establishes a session, audits both events, and updates counter + lastUsedAt', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'alice',
                passkeys: [cred('c1', { counter: 4, lastUsedAt: null })],
                consented: true,
            });
            w.world.authHandler = (assertion, credential, challenge, opts) => {
                expect(credential).toEqual({
                    id: 'c1', publicKey: 'pk-c1', algorithm: 'ES256', counter: 4,
                });
                expect(opts.expectedUserHandle).toBe(userHandleFromAccountId(account.id));
                return { counter: 7, userHandle: opts.expectedUserHandle };
            };

            const challenge = await w.requestLoginChallenge();
            const login = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(challenge, { id: 'c1', userHandle: userHandleFromAccountId(account.id) }) },
            });
            expect(login.status).toBe(200);
            expect(login.cookie).toMatch(/^dt_session=/);
            expect(login.body).toEqual({
                success: true,
                data: { status: 'ok', id: String(account.id), username: 'alice', role: 'user', pending: [] },
            });
            const storedPasskey = w.stored(account.id).passkeys[0];
            expect(storedPasskey.counter).toBe(7);
            expect(storedPasskey.lastUsedAt).toEqual(expect.any(Number));
            expect(await w.world.sessions.countDocuments({ userId: account.id })).toBe(2);

            const events = await w.trail();
            expect(events.map((event) => event.type)).toEqual(['passkey_login_succeeded', 'login_succeeded']);
            expect(events[0]).toMatchObject({
                type: 'passkey_login_succeeded', result: 'success', actorUserId: account.id, subjectUserId: account.id,
                ip: w.ip, detail: { path: 'passwordless' },
            });
            expect(events[1]).toMatchObject({
                type: 'login_succeeded', result: 'success', actorUserId: account.id, subjectUserId: account.id,
                ip: w.ip, detail: { method: 'passkey' },
            });

            // The session cookie works.
            const me = await w.call('GET', '/api/auth/me', { cookie: login.cookie });
            expect(me.status).toBe(200);
            expect(me.body.data.username).toBe('alice');
        } finally {
            w.stop();
        }
    });

    test('an account with an authenticator binding skips the second step entirely', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'twostep', totp: true, passkeys: [cred('c1')], consented: true,
            });
            const challenge = await w.requestLoginChallenge();
            const login = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(login.status).toBe(200);
            expect(login.cookie).toMatch(/^dt_session=/);
            expect(login.body.data.status).toBe('ok');
            expect(login.body.data.pending).toEqual([]);
        } finally {
            w.stop();
        }
    });

    test('a passkey login for an account that has not confirmed the current notice enters the privacy gate', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'olduser', passkeys: [cred('c1')], consented: true, privacyVersion: '2026.11.1',
            });
            const challenge = await w.requestLoginChallenge();
            const login = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(login.status).toBe(200);
            expect(login.body.data.pending).toEqual(['privacy_consent']);
            // Consent of the account decides the IP: not consented → null.
            const events = await w.trail();
            expect(events.map((event) => event.type)).toEqual(['passkey_login_succeeded', 'login_succeeded']);
            for (const event of events) {
                expect(event.ip).toBeNull();
            }
            // The session is gated: a settings endpoint is refused until consent.
            const list = await w.call('GET', '/api/auth/passkey/list', { cookie: login.cookie });
            expect(list.status).toBe(403);
            expect(list.body.code).toBe(GATE_REQUIRED_CODE);
        } finally {
            w.stop();
        }
    });

    test('wrong request shapes answer 400 CHALLENGE_INVALID without consuming anything', async () => {
        const w = await startWorld();
        try {
            const cases = [
                {},
                { assertion: null },
                { assertion: 'string' },
                { assertion: [] },
                { assertion: { response: {} } },
                { assertion: { id: '', response: {} } },
                { assertion: { id: 'c1' } },
                { assertion: { id: 'c1', response: 'nope' } },
                { assertion: { id: 'c1', response: { clientDataJSON: 'not-json-base64' } } },
                { assertion: { id: 'c1', response: { clientDataJSON: Buffer.from('{"type":"webauthn.get"}').toString('base64url') } } },
            ];
            for (const body of cases) {
                const res = await w.call('POST', '/api/auth/passkey/login', { body });
                expect(res.status).toBe(400);
                expect(res.body).toEqual({
                    success: false,
                    message: 'The passkey request has expired, please try again',
                    code: 'CHALLENGE_INVALID',
                });
            }
            expect(await w.trail()).toEqual([]);
        } finally {
            w.stop();
        }
    });

    test('unknown challenge, replayed challenge and expired challenge answer 400 CHALLENGE_INVALID', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'alice', passkeys: [cred('c1')] });
            // Unknown challenge (never issued).
            const unknown = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor('never-issued-challenge', { id: 'c1' }) },
            });
            expect(unknown.status).toBe(400);
            expect(unknown.body.code).toBe('CHALLENGE_INVALID');

            // Replay: the same assertion submitted twice. The first succeeds,
            // the second fails because the challenge was taken and deleted.
            const challenge = await w.requestLoginChallenge();
            const assertion = assertionFor(challenge, { id: 'c1' });
            const first = await w.call('POST', '/api/auth/passkey/login', { body: { assertion } });
            expect(first.status).toBe(200);
            const replay = await w.call('POST', '/api/auth/passkey/login', { body: { assertion } });
            expect(replay.status).toBe(400);
            expect(replay.body.code).toBe('CHALLENGE_INVALID');
            expect(w.world.calls.verifyAuthentication).toHaveLength(1);

            // A failed verification burns the challenge too.
            const second = await w.requestLoginChallenge();
            w.world.authHandler = () => { throw new WebAuthnVerificationError('invalid'); };
            const failed = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(second, { id: 'c1' }) },
            });
            expect(failed.status).toBe(401);
            w.world.authHandler = null;
            const retrySame = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(second, { id: 'c1' }) },
            });
            expect(retrySame.status).toBe(400);
            expect(retrySame.body.code).toBe('CHALLENGE_INVALID');
        } finally {
            w.stop();
        }
    });

    test('expired challenges are refused (store TTL)', async () => {
        let now = 1_000_000;
        const challenges = createPasskeyChallenges({ ttlMs: 1000, now: () => now });
        const w = await startWorld({ challenges });
        try {
            const { challenge } = challenges.issue(CHALLENGE_PURPOSE.LOGIN, null);
            now += 1001;
            const res = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(res.status).toBe(400);
            expect(res.body.code).toBe('CHALLENGE_INVALID');
        } finally {
            w.stop();
        }
    });

    test('unknown credential runs the placeholder verification and answers the same 401, with no audit and no failure count', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'alice', passkeys: [cred('c1')] });
            const challenge = await w.requestLoginChallenge();
            const res = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(challenge, { id: 'no-such-credential' }) },
            });
            expect(res.status).toBe(401);
            expect(res.body).toEqual({ success: false, message: 'Passkey verification failed' });
            expect(res.cookie).toBeNull();
            // Same verification computation, with the fixed placeholder key.
            expect(w.world.calls.verifyAuthentication).toHaveLength(1);
            expect(w.world.calls.verifyAuthentication[0].credential).toEqual({
                id: 'no-such-credential',
                publicKey: PASSKEY_PLACEHOLDER_CREDENTIAL.publicKey,
                algorithm: PASSKEY_PLACEHOLDER_CREDENTIAL.algorithm,
                counter: 0,
            });
            expect(await w.trail()).toEqual([]);
            expect(await w.world.sessions.countDocuments()).toBe(1); // only the seeded session
            // No failure was counted: a known credential can still fail four more times to reach the lockout.
        } finally {
            w.stop();
        }
    });

    test('verification failure, counter regression and user-handle mismatch all answer the byte-identical 401', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice', passkeys: [cred('c1')] });
            const bodies = [];
            for (const code of ['invalid', 'counter_regression', 'user_handle_mismatch', 'invalid']) {
                w.world.authHandler = () => { throw new WebAuthnVerificationError(code); };
                const challenge = await w.requestLoginChallenge();
                const res = await w.call('POST', '/api/auth/passkey/login', {
                    body: { assertion: assertionFor(challenge, { id: 'c1' }) },
                });
                expect(res.status).toBe(401);
                bodies.push(res.text);
                expect(res.body).toEqual({ success: false, message: 'Passkey verification failed' });
                expect(res.cookie).toBeNull();
            }
            expect(new Set(bodies).size).toBe(1);

            const events = await w.trail();
            expect(events.map((event) => event.detail.reason)).toEqual([
                'verification_failed', 'counter_regression', 'verification_failed', 'verification_failed',
            ]);
            for (const event of events) {
                expect(event).toMatchObject({
                    type: 'passkey_login_failed',
                    result: 'failure',
                    actorUserId: null,
                    subjectUserId: account.id,
                    ip: w.ip,
                });
            }
            expect(await w.world.sessions.countDocuments()).toBe(1); // only the seeded session
            // Counter and lastUsedAt untouched on failures.
            expect(w.stored(account.id).passkeys[0]).toEqual(cred('c1'));
        } finally {
            w.stop();
        }
    });

    test('account-level rate limit: a known credential gets the same 401 on the sixth attempt and verification is skipped', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice', passkeys: [cred('c1')] });
            w.world.authHandler = () => { throw new WebAuthnVerificationError('invalid'); };
            for (let attempt = 1; attempt <= 5; attempt += 1) {
                const challenge = await w.requestLoginChallenge();
                const res = await w.call('POST', '/api/auth/passkey/login', {
                    body: { assertion: assertionFor(challenge, { id: 'c1' }) },
                });
                expect(res.status).toBe(401);
                expect(res.body).toEqual({ success: false, message: 'Passkey verification failed' });
            }
            expect(w.world.calls.verifyAuthentication).toHaveLength(5);
            const eventsBefore = (await w.trail()).length;
            // Sixth: account-level limit hit before verification — no 429, no Retry-After, same 401.
            w.world.authHandler = null; // would succeed if it were called
            const challenge = await w.requestLoginChallenge();
            const sixth = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(sixth.status).toBe(401);
            expect(sixth.headers.get('retry-after')).toBeNull();
            expect(sixth.body).toEqual({ success: false, message: 'Passkey verification failed' });
            expect(w.world.calls.verifyAuthentication).toHaveLength(5); // not called
            expect((await w.trail()).length).toBe(eventsBefore); // no audit for the limited attempt
            expect(await w.world.sessions.countDocuments({ userId: account.id })).toBe(1);
        } finally {
            w.stop();
        }
    });

    test('unknown-credential attempts never count toward the account limit', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'alice', passkeys: [cred('c1')] });
            for (let attempt = 1; attempt <= 3; attempt += 1) {
                const challenge = await w.requestLoginChallenge();
                const res = await w.call('POST', '/api/auth/passkey/login', {
                    body: { assertion: assertionFor(challenge, { id: `ghost-${attempt}` }) },
                });
                expect(res.status).toBe(401);
            }
            // Then a known credential can still fail 5 times before the lockout.
            w.world.authHandler = () => { throw new WebAuthnVerificationError('invalid'); };
            for (let attempt = 1; attempt <= 5; attempt += 1) {
                const challenge = await w.requestLoginChallenge();
                const res = await w.call('POST', '/api/auth/passkey/login', {
                    body: { assertion: assertionFor(challenge, { id: 'c1' }) },
                });
                expect(res.status).toBe(401);
            }
            expect(w.world.calls.verifyAuthentication.filter((call) => call.credential.id === 'c1')).toHaveLength(5);
        } finally {
            w.stop();
        }
    });

    test('the TOTP attempt counter and the passkey attempt counter are independent', async () => {
        const w = await startWorld();
        try {
            await w.seed({
                username: 'alice', totp: true, passkeys: [cred('c1')],
            });
            // Burn four TOTP failures on this account.
            const first = await w.passwordLogin('alice');
            const ticket = first.body.data.ticket;
            for (let attempt = 0; attempt < 4; attempt += 1) {
                const res = await w.call('POST', '/api/auth/totp/verify', { body: { ticket, code: '000000' } });
                expect(res.status).toBe(401);
            }
            // The passkey path starts fresh: five passkey failures are still available.
            w.world.authHandler = () => { throw new WebAuthnVerificationError('invalid'); };
            for (let attempt = 1; attempt <= 5; attempt += 1) {
                const challenge = await w.requestLoginChallenge();
                const res = await w.call('POST', '/api/auth/passkey/login', {
                    body: { assertion: assertionFor(challenge, { id: 'c1' }) },
                });
                expect(res.status).toBe(401);
            }
            expect(w.world.calls.verifyAuthentication).toHaveLength(5);
            // And the TOTP counter was not wiped by passkey activity either:
            // the fifth TOTP failure on a fresh ticket locks the TOTP path.
            const second = await w.passwordLogin('alice');
            const fifth = await w.call('POST', '/api/auth/totp/verify', {
                body: { ticket: second.body.data.ticket, code: '000000' },
            });
            expect(fifth.status).toBe(429);
        } finally {
            w.stop();
        }
    });

    test('a disabled account answers 403 Account is disabled after a valid verification, without a session or counter update', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'banned', passkeys: [cred('c1', { counter: 3 })], disabled: true, consented: false,
                sessionsCount: 0,
            });
            const challenge = await w.requestLoginChallenge();
            const res = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(res.status).toBe(403);
            expect(res.body).toEqual({ success: false, message: 'Account is disabled' });
            expect(res.cookie).toBeNull();
            expect(await w.world.sessions.countDocuments()).toBe(0);
            expect(w.stored(account.id).passkeys[0].counter).toBe(3);
            expect(w.stored(account.id).passkeys[0].lastUsedAt).toBeNull();
            const [event] = await w.trail();
            expect(event).toMatchObject({
                type: 'passkey_login_failed', result: 'failure', actorUserId: account.id, subjectUserId: account.id,
                detail: { reason: 'account_disabled' },
            });
            // Account not consented to the current notice → IP not recorded.
            expect(event.ip).toBeNull();
        } finally {
            w.stop();
        }
    });

    test('concurrent use of the same credential: conditional update miss answers 401 without audit or failure count', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice', passkeys: [cred('c1', { counter: 0 })] });
            w.world.authHandler = async () => {
                // Simulate another request advancing the stored counter between
                // our read and our conditional write.
                await w.world.users.updateOne(
                    { _id: account.id, 'passkeys.id': 'c1' },
                    { $set: { 'passkeys.$.counter': 9 } },
                );
                return { counter: 1, userHandle: null };
            };
            const challenge = await w.requestLoginChallenge();
            const res = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(res.status).toBe(401);
            expect(res.body).toEqual({ success: false, message: 'Passkey verification failed' });
            expect(await w.trail()).toEqual([]);
            expect(await w.world.sessions.countDocuments({ userId: account.id })).toBe(1);
            // Counter was left at the concurrent writer's value.
            expect(w.stored(account.id).passkeys[0].counter).toBe(9);
        } finally {
            w.stop();
        }
    });

    test('success clears both attempt counters for the account', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice', totp: true, passkeys: [cred('c1')] });
            // One passkey failure, then success.
            w.world.authHandler = () => { throw new WebAuthnVerificationError('invalid'); };
            let challenge = await w.requestLoginChallenge();
            await w.call('POST', '/api/auth/passkey/login', { body: { assertion: assertionFor(challenge, { id: 'c1' }) } });
            // One TOTP failure on this account.
            const login = await w.passwordLogin('alice');
            await w.call('POST', '/api/auth/totp/verify', {
                body: { ticket: login.body.data.ticket, code: '000000' },
            });
            w.world.authHandler = null;
            challenge = await w.requestLoginChallenge();
            const ok = await w.call('POST', '/api/auth/passkey/login', {
                body: { assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(ok.status).toBe(200);
            expect(w.world.attempts.remaining(String(account.id))).toBe(5);
            expect(w.world.attempts.isBlocked(String(account.id)).blocked).toBe(false);
        } finally {
            w.stop();
        }
    });
});

// ----------------------------------------------------------------------------
// Rate limiting — per-IP anonymous bucket
// ----------------------------------------------------------------------------

describe('anonymous passkey rate limiting (L7)', () => {
    test('the four anonymous endpoints share one per-IP bucket; 503 and 400 responses count too', async () => {
        const w = await startWorld({
            rateLimit: createPasskeyRateLimiter({
                AUTH_PASSKEY_RATE_WINDOW_MS: '60000', AUTH_PASSKEY_RATE_MAX: '3',
            }),
        });
        try {
            // 1: answered 503 (disabled) — still counts.
            w.world.rp = UNAVAILABLE_RP;
            expect((await w.call('POST', '/api/auth/passkey/request-login')).status).toBe(503);
            // 2: 400 (bad body) on a different endpoint of the same bucket.
            w.world.rp = READY_RP;
            expect((await w.call('POST', '/api/auth/passkey/login', { body: {} })).status).toBe(400);
            // 3: request-verify with an invalid ticket (400) — same bucket.
            expect((await w.call('POST', '/api/auth/passkey/request-verify', { body: { ticket: 'bad' } })).status).toBe(400);
            // 4: refused with 429 + Retry-After, even on request-login which would succeed.
            const limited = await w.call('POST', '/api/auth/passkey/request-login');
            expect(limited.status).toBe(429);
            expect(limited.headers.get('retry-after')).toMatch(/^\d+$/);
            expect(Number(limited.headers.get('retry-after'))).toBeGreaterThanOrEqual(1);
            expect(limited.body).toEqual({ success: false, message: 'Too many requests, please retry later' });
            // A different IP has its own bucket.
            expect((await w.call('POST', '/api/auth/passkey/request-login', { ip: '198.51.100.99' })).status).toBe(200);
        } finally {
            w.stop();
        }
    });

    test('default threshold: the 61st anonymous passkey request in the window is 429 (shared across endpoints)', async () => {
        const w = await startWorld({ rateLimit: createPasskeyRateLimiter({}) });
        try {
            // The limiter reads the env keys; ensure defaults (60 / 15 min).
            for (let request = 1; request <= 60; request += 1) {
                const path = ['request-login', 'login', 'request-verify', 'verify'][(request - 1) % 4];
                const res = await w.call('POST', `/api/auth/passkey/${path}`, {
                    body: path === 'request-login' ? undefined : { ticket: 'x', assertion: assertionFor('x') },
                });
                expect(res.status).not.toBe(429);
            }
            const limited = await w.call('POST', '/api/auth/passkey/request-login');
            expect(limited.status).toBe(429);
            expect(limited.headers.get('retry-after')).toMatch(/^\d+$/);
        } finally {
            w.stop();
        }
    });
});

// ----------------------------------------------------------------------------
// PASSKEY-VERIFY-OPTIONS and PASSKEY-VERIFY (second factor)
// ----------------------------------------------------------------------------

describe('PASSKEY-VERIFY-OPTIONS / PASSKEY-VERIFY', () => {
    async function seedTwoFactor(w, passkeys = [cred('c1')]) {
        const account = await w.seed({
            username: 'twofa', totp: true, passkeys, consented: true,
        });
        const login = await w.passwordLogin('twofa');
        expect(login.body.data.status).toBe('totp_required');
        return { account, ticket: login.body.data.ticket, secret: account.secret };
    }

    test('request-verify lists only the ticket account credentials and does not consume the ticket', async () => {
        const w = await startWorld();
        try {
            const { account, ticket, secret } = await seedTwoFactor(w, [
                cred('c1'), cred('c2', { addedAt: 2000 }),
            ]);
            const res = await w.call('POST', '/api/auth/passkey/request-verify', { body: { ticket } });
            expect(res.status).toBe(200);
            expect(res.headers.get('cache-control')).toBe('no-store');
            const { publicKey, expiresIn } = res.body.data;
            expect(expiresIn).toBe(300);
            expect(publicKey.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
            expect(publicKey).toEqual({
                challenge: publicKey.challenge,
                rpId: RP_ID,
                timeout: 300000,
                userVerification: 'required',
                allowCredentials: [
                    { type: 'public-key', id: 'c1' },
                    { type: 'public-key', id: 'c2' },
                ],
            });
            expect(await w.trail()).toEqual([]);
            // Ticket not consumed: the TOTP path on the same ticket still works.
            const code = codeNow(secret);
            const totp = await w.call('POST', '/api/auth/totp/verify', { body: { ticket, code } });
            expect(totp.status).toBe(200);
            expect(totp.cookie).toMatch(/^dt_session=/);
            // The success event records method password for the TOTP path.
            const events = await w.trail();
            expect(events.map((event) => event.type)).toEqual(['totp_succeeded', 'login_succeeded']);
            expect(events[1].detail).toEqual({ method: 'password' });
        } finally {
            w.stop();
        }
    });

    test('invalid, missing or expired tickets answer 400 TICKET_INVALID', async () => {
        const w = await startWorld();
        try {
            const { ticket } = await seedTwoFactor(w);
            for (const body of [{}, { ticket: 'unknown' }, { ticket: 42 }]) {
                const res = await w.call('POST', '/api/auth/passkey/request-verify', { body });
                expect(res.status).toBe(400);
                expect(res.body).toEqual({
                    success: false, message: 'Verification session expired or invalid', code: 'TICKET_INVALID',
                });
                const verify = await w.call('POST', '/api/auth/passkey/verify', {
                    body: { ...body, assertion: assertionFor('x') },
                });
                expect(verify.status).toBe(400);
                expect(verify.body.code).toBe('TICKET_INVALID');
            }
            // A ticket whose account no longer has an authenticator binding is revoked.
            await w.seed({ username: 'other2fa', totp: true });
            const ticket2 = (await w.passwordLogin('other2fa')).body.data.ticket;
            const otherAccount = await w.world.users.findOne({ username: 'other2fa' });
            await w.world.users.updateOne({ _id: otherAccount._id }, { $unset: { totp: '' } });
            const gone = await w.call('POST', '/api/auth/passkey/request-verify', { body: { ticket: ticket2 } });
            expect(gone.status).toBe(400);
            expect(gone.body.code).toBe('TICKET_INVALID');
            // The valid ticket from before still works.
            const ok = await w.call('POST', '/api/auth/passkey/request-verify', { body: { ticket } });
            expect(ok.status).toBe(200);
        } finally {
            w.stop();
        }
    });

    test('a valid verify establishes the session, revokes the ticket, audits path second_factor + method password, updates the credential', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'twofa', totp: true, passkeys: [cred('c1', { counter: 2 })], consented: true,
            });
            const login = await w.passwordLogin('twofa');
            const ticket = login.body.data.ticket;
            const challenge = await w.requestVerifyChallenge(ticket);
            w.world.authHandler = (assertion, credential, challengeSeen, opts) => {
                expect(credential.counter).toBe(2);
                expect(challengeSeen).toBe(challenge);
                expect(opts.expectedUserHandle).toBe(userHandleFromAccountId(account.id));
                return { counter: 5, userHandle: opts.expectedUserHandle };
            };
            const res = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket, assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(res.status).toBe(200);
            expect(res.cookie).toMatch(/^dt_session=/);
            expect(res.body.data).toEqual({
                status: 'ok', id: String(account.id), username: 'twofa', role: 'user', pending: [],
            });
            expect(w.stored(account.id).passkeys[0].counter).toBe(5);
            expect(w.stored(account.id).passkeys[0].lastUsedAt).toEqual(expect.any(Number));

            const events = await w.trail();
            expect(events.map((event) => event.type)).toEqual(['passkey_login_succeeded', 'login_succeeded']);
            expect(events[0]).toMatchObject({
                actorUserId: account.id, subjectUserId: account.id, ip: w.ip,
                detail: { path: 'second_factor' },
            });
            expect(events[1]).toMatchObject({
                actorUserId: account.id, subjectUserId: account.id, ip: w.ip,
                detail: { method: 'password' },
            });

            // Ticket revoked on success: further attempts with it are TICKET_INVALID.
            const reused = await w.call('POST', '/api/auth/passkey/request-verify', { body: { ticket } });
            expect(reused.status).toBe(400);
            expect(reused.body.code).toBe('TICKET_INVALID');

            // Both attempt counters cleared.
            expect(w.world.attempts.remaining(String(account.id))).toBe(5);
        } finally {
            w.stop();
        }
    });

    test('verify: bad body, wrong/replayed challenge and wrong purpose answer 400 CHALLENGE_INVALID and leave the ticket usable', async () => {
        const w = await startWorld();
        try {
            const { ticket, secret } = await seedTwoFactor(w);
            // Bad shape.
            for (const assertion of [undefined, null, {}, { id: 'c1' }, { id: 'c1', response: 'x' }]) {
                const res = await w.call('POST', '/api/auth/passkey/verify', {
                    body: { ticket, assertion },
                });
                expect(res.status).toBe(400);
                expect(res.body.code).toBe('CHALLENGE_INVALID');
            }
            // Unknown challenge.
            const unknown = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket, assertion: assertionFor('unknown-challenge', { id: 'c1' }) },
            });
            expect(unknown.status).toBe(400);
            expect(unknown.body.code).toBe('CHALLENGE_INVALID');

            // A challenge issued for a register purpose cannot be used here.
            const registerChallenge = w.world.challenges.issue('register', (await w.world.users.findOne({ username: 'twofa' }))._id);
            const wrongPurpose = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket, assertion: assertionFor(registerChallenge.challenge, { id: 'c1' }) },
            });
            expect(wrongPurpose.status).toBe(400);
            expect(wrongPurpose.body.code).toBe('CHALLENGE_INVALID');

            // The ticket is untouched: TOTP still completes the login.
            const totp = await w.call('POST', '/api/auth/totp/verify', {
                body: { ticket, code: codeNow(secret) },
            });
            expect(totp.status).toBe(200);

            // Replay of a consumed challenge (after a failed verification, which also burns it).
            const { ticket: ticket2 } = await seedTwoFactor(w, [cred('c1')]);
            const challenge = await w.requestVerifyChallenge(ticket2);
            w.world.authHandler = () => { throw new WebAuthnVerificationError('invalid'); };
            const failed = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket: ticket2, assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(failed.status).toBe(401);
            const replay = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket: ticket2, assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(replay.status).toBe(400);
            expect(replay.body.code).toBe('CHALLENGE_INVALID');
        } finally {
            w.stop();
        }
    });

    test('a credential that is not the ticket account\'s (or unknown) fails with 401 + attemptsRemaining and audits verification_failed', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'twofa', totp: true, passkeys: [cred('c1')] });
            const other = await w.seed({ username: 'other', passkeys: [cred('other-cred')] });
            const login = await w.passwordLogin('twofa');
            const ticket = login.body.data.ticket;
            const challenge = await w.requestVerifyChallenge(ticket);
            const res = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket, assertion: assertionFor(challenge, { id: 'other-cred' }) },
            });
            expect(res.status).toBe(401);
            expect(res.body).toEqual({
                success: false, message: 'Passkey verification failed', data: { attemptsRemaining: 4 },
            });
            // The adapter was never asked to verify another account's credential.
            expect(w.world.calls.verifyAuthentication).toHaveLength(0);
            expect(w.stored(other.id).passkeys[0].counter).toBe(0);
            const [event] = await w.trail();
            expect(event).toMatchObject({
                type: 'passkey_login_failed', result: 'failure', actorUserId: null, subjectUserId: account.id,
                ip: w.ip, detail: { reason: 'verification_failed' },
            });
        } finally {
            w.stop();
        }
    });

    test('five failures lock the passkey path with 429 + Retry-After and revoke the ticket; attemptsRemaining counts down', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'twofa', totp: true, passkeys: [cred('c1')] });
            w.world.authHandler = () => { throw new WebAuthnVerificationError('invalid'); };
            const ticket = (await w.passwordLogin('twofa')).body.data.ticket;
            // Failures 1..4 count down attemptsRemaining 4..1.
            for (let remaining = 4; remaining >= 1; remaining -= 1) {
                const challenge = await w.requestVerifyChallenge(ticket);
                const res = await w.call('POST', '/api/auth/passkey/verify', {
                    body: { ticket, assertion: assertionFor(challenge, { id: 'c1' }) },
                });
                expect(res.status).toBe(401);
                expect(res.body.data).toEqual({ attemptsRemaining: remaining });
            }
            // Fifth failure: 429 + Retry-After, ticket revoked.
            const challenge = await w.requestVerifyChallenge(ticket);
            const fifth = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket, assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(fifth.status).toBe(429);
            expect(fifth.headers.get('retry-after')).toMatch(/^\d+$/);
            expect(fifth.body).toEqual({
                success: false, message: 'Too many verification attempts, please try again later',
            });
            const after = await w.call('POST', '/api/auth/passkey/request-verify', { body: { ticket } });
            expect(after.status).toBe(400);
            expect(after.body.code).toBe('TICKET_INVALID');

            // A fresh ticket while the account-level limit is hit: 429 before
            // verification (after a valid challenge is taken), regardless of
            // what the assertion would verify — and the ticket is revoked.
            const freshTicket = (await w.passwordLogin('twofa')).body.data.ticket;
            const freshChallenge = await w.requestVerifyChallenge(freshTicket);
            w.world.authHandler = null; // would succeed if called
            const callsBefore = w.world.calls.verifyAuthentication.length;
            const locked = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket: freshTicket, assertion: assertionFor(freshChallenge, { id: 'c1' }) },
            });
            expect(locked.status).toBe(429);
            expect(locked.headers.get('retry-after')).toMatch(/^\d+$/);
            expect(w.world.calls.verifyAuthentication).toHaveLength(callsBefore);
            expect((await w.call('POST', '/api/auth/passkey/request-verify', { body: { ticket: freshTicket } })).status)
                .toBe(400);
        } finally {
            w.stop();
        }
    });

    test('counter regression on the second-factor path audits counter_regression and counts as a failure', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'twofa', totp: true, passkeys: [cred('c1')] });
            const ticket = (await w.passwordLogin('twofa')).body.data.ticket;
            const challenge = await w.requestVerifyChallenge(ticket);
            w.world.authHandler = () => { throw new WebAuthnVerificationError(WEBAUTHN_ERROR_CODES.COUNTER_REGRESSION); };
            const res = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket, assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(res.status).toBe(401);
            expect(res.body.data).toEqual({ attemptsRemaining: 4 });
            const [event] = await w.trail();
            expect(event).toMatchObject({
                type: 'passkey_login_failed', result: 'failure', detail: { reason: 'counter_regression' },
            });
        } finally {
            w.stop();
        }
    });

    test('disabled after the ticket was issued → 403 after verification, no session, no counter update', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'twofa', totp: true, passkeys: [cred('c1', { counter: 1 })], sessionsCount: 0,
            });
            const ticket = (await w.passwordLogin('twofa')).body.data.ticket;
            const challenge = await w.requestVerifyChallenge(ticket);
            // Disabled between the password step and the passkey verification.
            await w.world.users.updateOne({ _id: account.id }, { $set: { disabled: true } });
            const res = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket, assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(res.status).toBe(403);
            expect(res.body).toEqual({ success: false, message: 'Account is disabled' });
            expect(res.cookie).toBeNull();
            expect(await w.world.sessions.countDocuments({ userId: account.id })).toBe(0);
            expect(w.stored(account.id).passkeys[0].counter).toBe(1);
            const events = await w.trail();
            const failure = events.find((event) => event.type === 'passkey_login_failed');
            expect(failure).toMatchObject({
                result: 'failure', actorUserId: account.id, subjectUserId: account.id,
                detail: { reason: 'account_disabled' },
            });
        } finally {
            w.stop();
        }
    });

    test('concurrent use on the second-factor path answers 401 with attemptsRemaining and counts nothing', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'twofa', totp: true, passkeys: [cred('c1')], sessionsCount: 0,
            });
            const ticket = (await w.passwordLogin('twofa')).body.data.ticket;
            const challenge = await w.requestVerifyChallenge(ticket);
            w.world.authHandler = async () => {
                await w.world.users.updateOne(
                    { _id: account.id, 'passkeys.id': 'c1' },
                    { $set: { 'passkeys.$.counter': 9 } },
                );
                return { counter: 1, userHandle: null };
            };
            const res = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket, assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(res.status).toBe(401);
            expect(res.body).toEqual({
                success: false, message: 'Passkey verification failed', data: { attemptsRemaining: 5 },
            });
            expect(await w.trail()).toEqual([]);
            expect(await w.world.sessions.countDocuments({ userId: account.id })).toBe(0);
            // The ticket was not revoked by the concurrency miss? (it stays
            // until it expires; resetting the account counter is what matters)
            expect(w.world.attempts.remaining(String(account.id))).toBe(5);
        } finally {
            w.stop();
        }
    });

    test('a successful passkey verify resets the TOTP failure counter as well', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'twofa', totp: true, passkeys: [cred('c1')] });
            const ticket = (await w.passwordLogin('twofa')).body.data.ticket;
            for (let attempt = 0; attempt < 3; attempt += 1) {
                await w.call('POST', '/api/auth/totp/verify', { body: { ticket, code: '000000' } });
            }
            const challenge = await w.requestVerifyChallenge(ticket);
            const ok = await w.call('POST', '/api/auth/passkey/verify', {
                body: { ticket, assertion: assertionFor(challenge, { id: 'c1' }) },
            });
            expect(ok.status).toBe(200);
            // The TOTP counter was reset: a fresh ticket starts with five TOTP attempts again.
            const fresh = (await w.passwordLogin('twofa')).body.data.ticket;
            for (let attempt = 1; attempt <= 4; attempt += 1) {
                const res = await w.call('POST', '/api/auth/totp/verify', { body: { ticket: fresh, code: '000000' } });
                expect(res.status).toBe(401); // would be 429 on the first if the counter had stayed at 3
            }
        } finally {
            w.stop();
        }
    });
});

// ----------------------------------------------------------------------------
// Gate exemptions at the HTTP layer
// ----------------------------------------------------------------------------

describe('gates at the HTTP layer', () => {
    test('anonymous passkey endpoints stay reachable from a browser holding a gated session; management stays gated', async () => {
        const w = await startWorld();
        try {
            const gated = await w.seed({
                username: 'olduser', passkeys: [cred('c1')], consented: true, privacyVersion: '2026.11.1',
            });
            const cookie = gated.cookie;
            // Pre-login group: not gated even with the cookie attached.
            expect((await w.call('POST', '/api/auth/passkey/request-login', { cookie })).status).toBe(200);
            for (const [method, path, body] of [
                ['GET', '/api/auth/passkey/list', undefined],
                ['POST', '/api/auth/passkey/setup', {}],
                ['POST', '/api/auth/passkey/confirm', { name: 'x', registration: registrationFor('x') }],
                ['POST', '/api/auth/passkey/rename', { id: 'c1', name: 'x' }],
                ['POST', '/api/auth/passkey/remove', { id: 'c1', password: PASSWORD }],
            ]) {
                const res = await w.call(method, path, { body, cookie });
                expect(res.status).toBe(403);
                expect(res.body.code).toBe(GATE_REQUIRED_CODE);
                expect(res.body.gates).toContain('privacy_consent');
            }
        } finally {
            w.stop();
        }
    });

    test('setup / confirm are open to an administrator past consent who still owes totp_enroll (forced enrolment)', async () => {
        const w = await startWorld();
        try {
            const admin = await w.seed({ username: 'chief', role: 'admin', consented: true });
            const setup = await w.call('POST', '/api/auth/passkey/setup', { body: {}, cookie: admin.cookie });
            expect(setup.status).toBe(200);
            const challenge = setup.body.data.publicKey.challenge;
            const confirm = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: '我的手机', registration: registrationFor(challenge) },
                cookie: admin.cookie,
            });
            expect(confirm.status).toBe(200);
            const me = await w.call('GET', '/api/auth/me', { cookie: admin.cookie });
            expect(me.body.data.pending).toEqual([]);
        } finally {
            w.stop();
        }
    });
});

// ----------------------------------------------------------------------------
// Management: LIST / SETUP / CONFIRM / RENAME / REMOVE
// ----------------------------------------------------------------------------

describe('PASSKEY-LIST', () => {
    test('returns the projected, addedAt-sorted list with no-store; unauthenticated is 401', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'alice',
                passkeys: [
                    cred('late', { addedAt: 3000, lastUsedAt: 5000 }),
                    cred('early', { addedAt: 1000, lastUsedAt: null }),
                    cred('mid', { addedAt: 2000, lastUsedAt: 4000 }),
                ],
            });
            const res = await w.call('GET', '/api/auth/passkey/list', { cookie: account.cookie });
            expect(res.status).toBe(200);
            expect(res.headers.get('cache-control')).toBe('no-store');
            expect(res.body).toEqual({
                success: true,
                data: {
                    limit: 5,
                    passkeys: [
                        { id: 'early', name: 'Name early', addedAt: 1000, lastUsedAt: null },
                        { id: 'mid', name: 'Name mid', addedAt: 2000, lastUsedAt: 4000 },
                        { id: 'late', name: 'Name late', addedAt: 3000, lastUsedAt: 5000 },
                    ],
                },
            });
            // No public key, algorithm or counter in the payload.
            expect(res.text).not.toContain('pk-');
            expect(res.text).not.toContain('algorithm');
            expect(res.text).not.toContain('counter');
            expect(res.text).not.toContain('publicKey');

            const anon = await w.call('GET', '/api/auth/passkey/list');
            expect(anon.status).toBe(401);
            expect(anon.body).toEqual({ success: false, message: 'Authentication required' });
        } finally {
            w.stop();
        }
    });
});

describe('PASSKEY-SETUP', () => {
    test('returns registration options with rp/user/challenge/algorithms/exclusions and writes nothing', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'alice',
                passkeys: [cred('c1'), cred('c2', { addedAt: 2000 })],
            });
            const before = w.stored(account.id);
            const res = await w.call('POST', '/api/auth/passkey/setup', { body: {}, cookie: account.cookie });
            expect(res.status).toBe(200);
            expect(res.headers.get('cache-control')).toBe('no-store');
            const { publicKey, expiresIn } = res.body.data;
            expect(expiresIn).toBe(300);
            expect(publicKey).toEqual({
                rp: { id: RP_ID, name: '辩论大赛计时器' },
                user: {
                    id: userHandleFromAccountId(account.id),
                    name: 'alice',
                    displayName: 'alice',
                },
                challenge: publicKey.challenge,
                pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
                timeout: 300000,
                excludeCredentials: [
                    { type: 'public-key', id: 'c1' },
                    { type: 'public-key', id: 'c2' },
                ],
                attestation: 'none',
                authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
            });
            expect(publicKey.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
            // The user handle is the account id bytes, not the username.
            expect(Buffer.from(publicKey.user.id, 'base64url').toString('hex')).toBe(String(account.id));
            expect(publicKey.user.id).not.toContain('alice');
            // No pending data on the account and no audit event.
            expect(w.stored(account.id)).toEqual(before);
            expect(await w.trail()).toEqual([]);
            expect(w.world.calls.registrationOptions).toHaveLength(1);
            expect(w.world.calls.registrationOptions[0]).toMatchObject({
                rpId: RP_ID, origin: ORIGIN, username: 'alice', rpName: '辩论大赛计时器',
            });
            // The challenge is bound to the register purpose and this account.
            const challenge = publicKey.challenge;
            expect(w.world.challenges.consume(challenge, 'register', account.id)).toBe(true);
        } finally {
            w.stop();
        }
    });

    test('the rp name falls back to the built-in brand when no site name is configured', async () => {
        const w = await startWorld({
            rp: { ready: true, rpId: RP_ID, origin: ORIGIN, source: 'site', reason: null, siteName: null },
        });
        try {
            const account = await w.seed({ username: 'alice' });
            const res = await w.call('POST', '/api/auth/passkey/setup', { body: {}, cookie: account.cookie });
            expect(res.body.data.publicKey.rp.name).toBe('Debate Match Timer');
        } finally {
            w.stop();
        }
    });

    test('password proof: fresh session skips it; stale session requires the correct password', async () => {
        const w = await startWorld();
        try {
            const fresh = await w.seed({ username: 'fresh' });
            expect((await w.call('POST', '/api/auth/passkey/setup', { body: {}, cookie: fresh.cookie })).status).toBe(200);

            const stale = await w.seed({ username: 'stale', sessionAgeMs: 11 * 60 * 1000 });
            // Missing password.
            const missing = await w.call('POST', '/api/auth/passkey/setup', { body: {}, cookie: stale.cookie });
            expect(missing.status).toBe(400);
            expect(missing.body).toEqual({
                success: false,
                message: 'Password is required to add a passkey',
                code: 'PASSWORD_REQUIRED',
            });
            // Empty / non-string password is "missing".
            for (const password of ['', null, 123]) {
                const res = await w.call('POST', '/api/auth/passkey/setup', {
                    body: { password }, cookie: stale.cookie,
                });
                expect(res.status).toBe(400);
                expect(res.body.code).toBe('PASSWORD_REQUIRED');
            }
            // Wrong password.
            const wrong = await w.call('POST', '/api/auth/passkey/setup', {
                body: { password: 'not-the-password' }, cookie: stale.cookie,
            });
            expect(wrong.status).toBe(400);
            expect(wrong.body).toEqual({ success: false, message: 'Password is incorrect' });
            // Correct password opens the options.
            const ok = await w.call('POST', '/api/auth/passkey/setup', {
                body: { password: PASSWORD }, cookie: stale.cookie,
            });
            expect(ok.status).toBe(200);
            expect(ok.body.data.publicKey.challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
            expect(await w.trail()).toEqual([]);
        } finally {
            w.stop();
        }
    });

    test('rejects at five passkeys and pre-checks an optional name', async () => {
        const w = await startWorld();
        try {
            const full = await w.seed({
                username: 'full',
                passkeys: ['1', '2', '3', '4', '5'].map((id) => cred(id, { addedAt: Number(id) })),
            });
            const limit = await w.call('POST', '/api/auth/passkey/setup', { body: {}, cookie: full.cookie });
            expect(limit.status).toBe(400);
            expect(limit.body).toEqual({
                success: false,
                message: 'You can add at most 5 passkeys. Remove one to add another.',
                code: 'PASSKEY_LIMIT_REACHED',
            });
            expect(w.world.challenges.size).toBe(0);

            const account = await w.seed({ username: 'namer' });
            for (const name of ['', '   ', 'x'.repeat(65), 'bad\nname', 'nul\u0000', null, 42, {}]) {
                const res = await w.call('POST', '/api/auth/passkey/setup', {
                    body: { name }, cookie: account.cookie,
                });
                expect(res.status).toBe(400);
                expect(res.body).toEqual({
                    success: false,
                    message: 'Passkey name must be 1–64 characters',
                    code: 'PASSKEY_NAME_INVALID',
                });
            }
            // No name key at all is fine; a valid name too.
            expect((await w.call('POST', '/api/auth/passkey/setup', { body: {}, cookie: account.cookie })).status).toBe(200);
            expect((await w.call('POST', '/api/auth/passkey/setup', {
                body: { name: '  我的手机  ' }, cookie: account.cookie,
            })).status).toBe(200);
        } finally {
            w.stop();
        }
    });
});

describe('PASSKEY-CONFIRM', () => {
    const NEW = { id: 'new-cred', publicKey: 'pk-new-cred', algorithm: 'ES256', counter: 0 };

    async function setupFor(w, cookie, body = {}) {
        const res = await w.call('POST', '/api/auth/passkey/setup', { body, cookie });
        expect(res.status).toBe(200);
        return res.body.data.publicKey.challenge;
    }

    test('a verified registration stores the seven fields, trims the name, audits passkey_added with remaining only', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice', passkeys: [cred('old', { addedAt: 500 })] });
            w.world.regHandler = (registration, challenge) => {
                expect(registration.id).toBe('new-cred');
                expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
                return NEW;
            };
            const challenge = await setupFor(w, account.cookie);
            const before = Date.now();
            const res = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: '  我的手机  ', registration: registrationFor(challenge, { id: 'new-cred' }) },
                cookie: account.cookie,
            });
            expect(res.status).toBe(200);
            expect(res.headers.get('cache-control')).toBe('no-store');
            expect(res.body).toEqual({
                success: true,
                data: {
                    limit: 5,
                    passkeys: [
                        { id: 'old', name: 'Name old', addedAt: 500, lastUsedAt: null },
                        { id: 'new-cred', name: '我的手机', addedAt: expect.any(Number), lastUsedAt: null },
                    ],
                },
            });
            const storedPasskeys = w.stored(account.id).passkeys;
            expect(storedPasskeys).toHaveLength(2);
            const entry = storedPasskeys.find((p) => p.id === 'new-cred');
            expect(Object.keys(entry).sort()).toEqual(
                ['addedAt', 'algorithm', 'counter', 'id', 'lastUsedAt', 'name', 'publicKey'],
            );
            expect(entry).toEqual({
                id: 'new-cred',
                publicKey: 'pk-new-cred',
                algorithm: 'ES256',
                counter: 0,
                name: '我的手机',
                addedAt: expect.any(Number),
                lastUsedAt: null,
            });
            expect(entry.addedAt).toBeGreaterThanOrEqual(before);
            expect(entry.addedAt).toBeLessThanOrEqual(Date.now());

            const [event] = await w.trail();
            expect(event).toMatchObject({
                type: 'passkey_added', result: 'success', actorUserId: account.id, subjectUserId: account.id,
                ip: w.ip, detail: { remaining: 2 },
            });
            // The detail holds the count only — never the credential id, public key or name.
            expect(Object.keys(event.detail)).toEqual(['remaining']);
            expect(JSON.stringify(event)).not.toContain('new-cred');
            expect(JSON.stringify(event)).not.toContain('pk-new-cred');
            expect(JSON.stringify(event)).not.toContain('我的手机');
        } finally {
            w.stop();
        }
    });

    test('invalid name or registration shape answers 400 before touching the challenge', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice' });
            const challenge = await setupFor(w, account.cookie);
            const badNames = [undefined, '', '   ', 'x'.repeat(65), 'line\nbreak', null, 42];
            for (const name of badNames) {
                const res = await w.call('POST', '/api/auth/passkey/confirm', {
                    body: { name, registration: registrationFor(challenge) }, cookie: account.cookie,
                });
                expect(res.status).toBe(400);
                expect(res.body).toEqual({
                    success: false, message: 'Passkey name must be 1–64 characters', code: 'PASSKEY_NAME_INVALID',
                });
            }
            for (const registration of [undefined, null, 'x', [], {}, { response: {} }]) {
                const res = await w.call('POST', '/api/auth/passkey/confirm', {
                    body: { name: 'ok', registration }, cookie: account.cookie,
                });
                expect(res.status).toBe(400);
                expect(res.body).toEqual({
                    success: false,
                    message: 'The passkey request has expired, please try again',
                    code: 'CHALLENGE_INVALID',
                });
            }
            // Shape errors do not burn the challenge: the valid confirm still works.
            const ok = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor(challenge) }, cookie: account.cookie,
            });
            expect(ok.status).toBe(200);
        } finally {
            w.stop();
        }
    });

    test('missing / unknown / replayed / wrong-purpose / other-account challenges answer 400 CHALLENGE_INVALID', async () => {
        const w = await startWorld();
        try {
            const alice = await w.seed({ username: 'alice' });
            const bob = await w.seed({ username: 'bob' });
            // No challenge issued at all.
            const noSetup = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor('guessed-challenge') }, cookie: alice.cookie,
            });
            expect(noSetup.status).toBe(400);
            expect(noSetup.body.code).toBe('CHALLENGE_INVALID');

            // Replay: the first confirm succeeds, the same registration second time fails.
            const challenge = await setupFor(w, alice.cookie);
            const first = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor(challenge) }, cookie: alice.cookie,
            });
            expect(first.status).toBe(200);
            const replay = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'again', registration: registrationFor(challenge) }, cookie: alice.cookie,
            });
            expect(replay.status).toBe(400);
            expect(replay.body.code).toBe('CHALLENGE_INVALID');

            // A login-purpose challenge cannot be redeemed as a registration.
            const loginChallenge = w.world.challenges.issue('login', null);
            const wrongPurpose = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor(loginChallenge.challenge) }, cookie: alice.cookie,
            });
            expect(wrongPurpose.status).toBe(400);
            expect(wrongPurpose.body.code).toBe('CHALLENGE_INVALID');

            // Alice's registration challenge cannot be confirmed by Bob.
            const aliceChallenge = await setupFor(w, alice.cookie);
            const crossAccount = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor(aliceChallenge) }, cookie: bob.cookie,
            });
            expect(crossAccount.status).toBe(400);
            expect(crossAccount.body.code).toBe('CHALLENGE_INVALID');
        } finally {
            w.stop();
        }
    });

    test('verification failure answers 400 PASSKEY_VERIFICATION_FAILED, leaves no data and no audit', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice', passkeys: [cred('old', { addedAt: 1 })] });
            w.world.regHandler = () => { throw new WebAuthnVerificationError('invalid'); };
            const before = w.stored(account.id);
            const challenge = await setupFor(w, account.cookie);
            const res = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor(challenge) }, cookie: account.cookie,
            });
            expect(res.status).toBe(400);
            expect(res.body).toEqual({
                success: false,
                message: 'Passkey verification failed, please try again or use another device',
                code: 'PASSKEY_VERIFICATION_FAILED',
            });
            expect(w.stored(account.id)).toEqual(before);
            expect(await w.trail()).toEqual([]);
            // The failed attempt burned the challenge.
            w.world.regHandler = null;
            const retry = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor(challenge) }, cookie: account.cookie,
            });
            expect(retry.status).toBe(400);
            expect(retry.body.code).toBe('CHALLENGE_INVALID');
        } finally {
            w.stop();
        }
    });

    test('duplicate credential id (other account or same account) answers 400 PASSKEY_TAKEN; precheck stores nothing', async () => {
        const w = await startWorld();
        try {
            const alice = await w.seed({ username: 'alice' });
            const bob = await w.seed({ username: 'bob', passkeys: [cred('shared-id')] });
            w.world.regHandler = () => ({ id: 'shared-id', publicKey: 'pk', algorithm: 'ES256', counter: 0 });
            const beforeBob = w.stored(bob.id);
            const challenge = await setupFor(w, alice.cookie);
            const res = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor(challenge, { id: 'shared-id' }) },
                cookie: alice.cookie,
            });
            expect(res.status).toBe(400);
            expect(res.body).toEqual({
                success: false, message: 'This passkey is already added', code: 'PASSKEY_TAKEN',
            });
            expect(w.stored(alice.id).passkeys).toBeUndefined();
            expect(w.stored(bob.id)).toEqual(beforeBob);
            expect(await w.trail()).toEqual([]);

            // Same account trying to register the same id it already has.
            const owner = await w.seed({ username: 'owner', passkeys: [cred('own-id')] });
            w.world.regHandler = () => ({ id: 'own-id', publicKey: 'pk', algorithm: 'ES256', counter: 0 });
            const challenge2 = await setupFor(w, owner.cookie);
            const same = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor(challenge2, { id: 'own-id' }) },
                cookie: owner.cookie,
            });
            expect(same.status).toBe(400);
            expect(same.body.code).toBe('PASSKEY_TAKEN');
        } finally {
            w.stop();
        }
    });

    test('unique-index conflict from a concurrent registration maps to PASSKEY_TAKEN', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice' });
            const originalUpdateOne = w.world.users.updateOne.bind(w.world.users);
            w.world.users.updateOne = async (filter, update, options) => {
                if (update && Object.hasOwn(update, '$push')) {
                    const error = new Error('E11000 duplicate key');
                    error.code = 11000;
                    throw error;
                }
                return originalUpdateOne(filter, update, options);
            };
            const challenge = await setupFor(w, account.cookie);
            const res = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'ok', registration: registrationFor(challenge) }, cookie: account.cookie,
            });
            expect(res.status).toBe(400);
            expect(res.body.code).toBe('PASSKEY_TAKEN');
            expect(w.stored(account.id).passkeys).toBeUndefined();
            expect(await w.trail()).toEqual([]);
        } finally {
            w.stop();
        }
    });

    test('concurrent limit reached on the conditional push answers 400 PASSKEY_LIMIT_REACHED without audit', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'alice',
                passkeys: ['1', '2', '3', '4'].map((id) => cred(id, { addedAt: Number(id) })),
            });
            const challenge = await setupFor(w, account.cookie);
            // Another request fills the fifth slot between setup and confirm.
            await w.world.users.updateOne(
                { _id: account.id },
                { $push: { passkeys: cred('5', { addedAt: 5 }) } },
            );
            const res = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: 'sixth', registration: registrationFor(challenge, { id: 'new-cred' }) },
                cookie: account.cookie,
            });
            expect(res.status).toBe(400);
            expect(res.body).toEqual({
                success: false,
                message: 'You can add at most 5 passkeys. Remove one to add another.',
                code: 'PASSKEY_LIMIT_REACHED',
            });
            expect(w.stored(account.id).passkeys).toHaveLength(5);
            expect(await w.trail()).toEqual([]);
        } finally {
            w.stop();
        }
    });

    test('the added passkey satisfies the administrator enrolment gate (pending drops totp_enroll)', async () => {
        const w = await startWorld();
        try {
            const admin = await w.seed({ username: 'chief', role: 'admin', consented: true });
            const before = await w.call('GET', '/api/auth/me', { cookie: admin.cookie });
            expect(before.body.data.pending).toEqual(['totp_enroll']);
            const challenge = await setupFor(w, admin.cookie);
            const res = await w.call('POST', '/api/auth/passkey/confirm', {
                body: { name: '我的手机', registration: registrationFor(challenge) },
                cookie: admin.cookie,
            });
            expect(res.status).toBe(200);
            const after = await w.call('GET', '/api/auth/me', { cookie: admin.cookie });
            expect(after.body.data.pending).toEqual([]);
        } finally {
            w.stop();
        }
    });
});

describe('PASSKEY-RENAME', () => {
    test('renames (trimmed), returns the list, audits only nameLength and needs no password even on a stale session', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'alice',
                passkeys: [cred('c1', { name: '旧名', addedAt: 1000 }), cred('c2', { addedAt: 2000 })],
                sessionAgeMs: 60 * 60 * 1000,
            });
            const res = await w.call('POST', '/api/auth/passkey/rename', {
                body: { id: 'c1', name: '  新名字  ' }, cookie: account.cookie,
            });
            expect(res.status).toBe(200);
            expect(res.headers.get('cache-control')).toBe('no-store');
            expect(res.body).toEqual({
                success: true,
                data: {
                    limit: 5,
                    passkeys: [
                        { id: 'c1', name: '新名字', addedAt: 1000, lastUsedAt: null },
                        { id: 'c2', name: 'Name c2', addedAt: 2000, lastUsedAt: null },
                    ],
                },
            });
            const stored = w.stored(account.id).passkeys;
            expect(stored[0].name).toBe('新名字');
            // Only the name changed.
            expect(stored[0]).toEqual(cred('c1', { name: '新名字' }));
            expect(stored[1]).toEqual(cred('c2', { addedAt: 2000 }));
            const [event] = await w.trail();
            expect(event).toMatchObject({
                type: 'passkey_renamed', result: 'success', actorUserId: account.id, subjectUserId: account.id,
                ip: w.ip, detail: { nameLength: 3 },
            });
            expect(Object.keys(event.detail)).toEqual(['nameLength']);
            expect(JSON.stringify(event)).not.toContain('新名字');
        } finally {
            w.stop();
        }
    });

    test('rename to the same (trimmed) name is an idempotent replay with no audit event', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice', passkeys: [cred('c1', { name: '手机' })] });
            const res = await w.call('POST', '/api/auth/passkey/rename', {
                body: { id: 'c1', name: ' 手机 ' }, cookie: account.cookie,
            });
            expect(res.status).toBe(200);
            expect(res.body.data.passkeys[0].name).toBe('手机');
            expect(await w.trail()).toEqual([]);
            expect(w.stored(account.id).passkeys[0]).toEqual(cred('c1', { name: '手机' }));
        } finally {
            w.stop();
        }
    });

    test('invalid names answer 400 PASSKEY_NAME_INVALID; unknown / foreign ids answer 404 PASSKEY_NOT_FOUND', async () => {
        const w = await startWorld();
        try {
            const alice = await w.seed({ username: 'alice', passkeys: [cred('c1'), cred('c2')] });
            const bob = await w.seed({ username: 'bob', passkeys: [cred('bob-cred')] });
            for (const name of [undefined, '', '   ', 'x'.repeat(65), 'bad\nname', null, 42, {}]) {
                const res = await w.call('POST', '/api/auth/passkey/rename', {
                    body: { id: 'c1', name }, cookie: alice.cookie,
                });
                expect(res.status).toBe(400);
                expect(res.body).toEqual({
                    success: false, message: 'Passkey name must be 1–64 characters', code: 'PASSKEY_NAME_INVALID',
                });
            }
            for (const id of ['unknown', 'bob-cred', undefined, '', null, 42]) {
                const res = await w.call('POST', '/api/auth/passkey/rename', {
                    body: { id, name: '新名' }, cookie: alice.cookie,
                });
                expect(res.status).toBe(404);
                expect(res.body).toEqual({
                    success: false, message: 'Passkey not found', code: 'PASSKEY_NOT_FOUND',
                });
            }
            expect(w.stored(bob.id).passkeys[0].name).toBe('Name bob-cred');
            expect(w.stored(alice.id).passkeys[0].name).toBe('Name c1');
            expect(await w.trail()).toEqual([]);
        } finally {
            w.stop();
        }
    });

    test('unauthenticated rename is 401', async () => {
        const w = await startWorld();
        try {
            const res = await w.call('POST', '/api/auth/passkey/rename', { body: { id: 'c1', name: 'x' } });
            expect(res.status).toBe(401);
        } finally {
            w.stop();
        }
    });
});

describe('PASSKEY-REMOVE', () => {
    test('removes with the correct password on a fresh session, returns the list, audits remaining, leaves sessions alone', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'alice',
                passkeys: [cred('c1'), cred('c2', { addedAt: 2000 })],
                sessionsCount: 2,
            });
            const res = await w.call('POST', '/api/auth/passkey/remove', {
                body: { id: 'c1', password: PASSWORD }, cookie: account.cookie,
            });
            expect(res.status).toBe(200);
            expect(res.headers.get('cache-control')).toBe('no-store');
            expect(res.body).toEqual({
                success: true,
                data: { limit: 5, passkeys: [{ id: 'c2', name: 'Name c2', addedAt: 2000, lastUsedAt: null }] },
            });
            expect(w.stored(account.id).passkeys).toEqual([cred('c2', { addedAt: 2000 })]);
            // Sessions untouched (D301).
            expect(await w.world.sessions.countDocuments({ userId: account.id })).toBe(2);
            const [event] = await w.trail();
            expect(event).toMatchObject({
                type: 'passkey_removed', result: 'success', actorUserId: account.id, subjectUserId: account.id,
                ip: w.ip, detail: { remaining: 1 },
            });
            expect(Object.keys(event.detail)).toEqual(['remaining']);
            expect(JSON.stringify(event)).not.toContain('publicKey');
            expect(JSON.stringify(event)).not.toContain('Name c1');
            // The remaining session cookie still works (not kicked out).
            expect((await w.call('GET', '/api/auth/me', { cookie: account.cookie })).status).toBe(200);
        } finally {
            w.stop();
        }
    });

    test('missing or wrong password answers 400; password proof is required regardless of session age', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'alice', passkeys: [cred('c1'), cred('c2')] });
            for (const password of [undefined, '', null, 42]) {
                const res = await w.call('POST', '/api/auth/passkey/remove', {
                    body: { id: 'c1', password }, cookie: account.cookie,
                });
                expect(res.status).toBe(400);
                expect(res.body).toEqual({
                    success: false,
                    message: 'Password is required to remove a passkey',
                    code: 'PASSWORD_REQUIRED',
                });
            }
            const wrong = await w.call('POST', '/api/auth/passkey/remove', {
                body: { id: 'c1', password: 'wrong-password' }, cookie: account.cookie,
            });
            expect(wrong.status).toBe(400);
            expect(wrong.body).toEqual({ success: false, message: 'Password is incorrect' });
            expect(w.stored(account.id).passkeys).toHaveLength(2);
            expect(await w.trail()).toEqual([]);
        } finally {
            w.stop();
        }
    });

    test('unknown or foreign id answers 404 before the password check; another account\'s passkey is never touched', async () => {
        const w = await startWorld();
        try {
            const alice = await w.seed({ username: 'alice', passkeys: [cred('c1')] });
            const bob = await w.seed({ username: 'bob', passkeys: [cred('bob-cred')] });
            for (const id of ['unknown', 'bob-cred', undefined, '', 42]) {
                const res = await w.call('POST', '/api/auth/passkey/remove', {
                    body: { id }, cookie: alice.cookie, // no password: 404 must win
                });
                expect(res.status).toBe(404);
                expect(res.body).toEqual({
                    success: false, message: 'Passkey not found', code: 'PASSKEY_NOT_FOUND',
                });
            }
            expect(w.stored(alice.id).passkeys).toHaveLength(1);
            expect(w.stored(bob.id).passkeys).toHaveLength(1);
            expect(await w.trail()).toEqual([]);
        } finally {
            w.stop();
        }
    });

    test('an administrator without an authenticator binding cannot remove the last passkey (403 PASSKEY_LAST_METHOD)', async () => {
        const w = await startWorld();
        try {
            const admin = await w.seed({
                username: 'chief', role: 'admin', passkeys: [cred('only')], consented: true,
            });
            const refused = await w.call('POST', '/api/auth/passkey/remove', {
                body: { id: 'only', password: PASSWORD }, cookie: admin.cookie,
            });
            expect(refused.status).toBe(403);
            expect(refused.body).toEqual({
                success: false,
                message: 'Administrators need two-factor verification or a passkey. '
                    + 'Add another passkey or turn on two-factor verification before removing this one.',
                code: 'PASSKEY_LAST_METHOD',
            });
            expect(w.stored(admin.id).passkeys).toHaveLength(1);
            expect(await w.trail()).toEqual([]);

            // Wrong password is still a 400 before the safeguard.
            const wrong = await w.call('POST', '/api/auth/passkey/remove', {
                body: { id: 'only', password: 'nope' }, cookie: admin.cookie,
            });
            expect(wrong.status).toBe(400);
            expect(wrong.body.message).toBe('Password is incorrect');

            // With a second passkey the first can be removed (one remains).
            await w.world.users.updateOne(
                { _id: admin.id },
                { $push: { passkeys: cred('second', { addedAt: 9000 }) } },
            );
            const allowed = await w.call('POST', '/api/auth/passkey/remove', {
                body: { id: 'second', password: PASSWORD }, cookie: admin.cookie,
            });
            expect(allowed.status).toBe(200);
            expect(allowed.body.data.passkeys.map((p) => p.id)).toEqual(['only']);
            // Now the last one is refused again.
            const again = await w.call('POST', '/api/auth/passkey/remove', {
                body: { id: 'only', password: PASSWORD }, cookie: admin.cookie,
            });
            expect(again.status).toBe(403);
            expect(again.body.code).toBe('PASSKEY_LAST_METHOD');
        } finally {
            w.stop();
        }
    });

    test('an administrator WITH an authenticator binding or an ordinary user may remove the last passkey', async () => {
        const w = await startWorld();
        try {
            const adminTotp = await w.seed({
                username: 'chief', role: 'admin', totp: true, passkeys: [cred('only')], consented: true,
            });
            const adminRes = await w.call('POST', '/api/auth/passkey/remove', {
                body: { id: 'only', password: PASSWORD }, cookie: adminTotp.cookie,
            });
            expect(adminRes.status).toBe(200);
            expect(adminRes.body.data.passkeys).toEqual([]);
            expect(w.stored(adminTotp.id).passkeys).toEqual([]);

            const user = await w.seed({ username: 'plain', passkeys: [cred('only')] });
            const userRes = await w.call('POST', '/api/auth/passkey/remove', {
                body: { id: 'only', password: PASSWORD }, cookie: user.cookie,
            });
            expect(userRes.status).toBe(200);
            expect(userRes.body.data.passkeys).toEqual([]);
            const events = await w.trail();
            expect(events.map((e) => [e.type, e.detail.remaining])).toEqual([
                ['passkey_removed', 0], ['passkey_removed', 0],
            ]);
        } finally {
            w.stop();
        }
    });

    test('unauthenticated remove is 401', async () => {
        const w = await startWorld();
        try {
            const res = await w.call('POST', '/api/auth/passkey/remove', { body: { id: 'c1', password: PASSWORD } });
            expect(res.status).toBe(401);
        } finally {
            w.stop();
        }
    });
});

// ----------------------------------------------------------------------------
// Regression of existing chains touched by R27
// ----------------------------------------------------------------------------

describe('existing chains', () => {
    test('password login still works, writes login_succeeded with method password, and has no passkey fields unless 2FA is required', async () => {
        const w = await startWorld();
        try {
            await w.seed({ username: 'plain', consented: true });
            const res = await w.passwordLogin('plain');
            expect(res.status).toBe(200);
            expect(res.cookie).toMatch(/^dt_session=/);
            expect(res.body.data).toEqual({
                status: 'ok', id: expect.any(String), username: 'plain', role: 'user', pending: [],
            });
            const [event] = await w.trail();
            expect(event).toMatchObject({ type: 'login_succeeded', detail: { method: 'password' } });
        } finally {
            w.stop();
        }
    });

    test('recovery code login still works and records method password', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({ username: 'recover', totp: true, consented: true });
            const login = await w.passwordLogin('recover');
            expect(login.body.data.passkeyCount).toBe(0);
            const ticket = login.body.data.ticket;
            const res = await w.call('POST', '/api/auth/totp/recover', {
                body: { ticket, recoveryCode: 'ABCDEFGHI0' },
            });
            expect(res.status).toBe(200);
            expect(res.cookie).toMatch(/^dt_session=/);
            const events = await w.trail();
            expect(events.map((event) => event.type)).toEqual(['recovery_code_used', 'login_succeeded']);
            expect(events[1].detail).toEqual({ method: 'password' });
        } finally {
            w.stop();
        }
    });

    test('completing a password reset clears every passkey and keeps the authenticator binding (D330)', async () => {
        const w = await startWorld();
        try {
            const account = await w.seed({
                username: 'resetme', totp: true, passkeys: [cred('c1'), cred('c2', { addedAt: 2000 })],
                sessionsCount: 2,
            });
            const token = 'a'.repeat(64);
            await w.world.users.updateOne(
                { _id: account.id },
                {
                    $set: {
                        passwordReset: {
                            tokenHash: hashToken(token),
                            channel: 'email',
                            expiresAt: new Date(Date.now() + 86_400_000),
                            requestedAt: new Date(),
                        },
                    },
                },
            );
            const res = await w.call('POST', '/api/auth/password/reset', {
                body: { token, password: 'new-password-123' },
            });
            expect(res.status).toBe(200);
            const stored = w.stored(account.id);
            expect(stored.passkeys).toBeUndefined();
            expect(stored.totp).toBeDefined();
            expect(stored.totp.enabled).toBe(true);
            expect(await w.world.sessions.countDocuments({ userId: account.id })).toBe(0);
            const events = await w.trail();
            expect(events.map((event) => event.type)).toEqual(['password_reset_completed']);
            expect(events[0].detail).toEqual({ channel: 'email' });
            expect(JSON.stringify(events[0])).not.toContain('publicKey');
        } finally {
            w.stop();
        }
    });
});
