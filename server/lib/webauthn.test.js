import { beforeAll, describe, expect, test } from 'bun:test';
import {
    createHash,
    generateKeyPairSync,
    randomBytes,
    sign,
} from 'node:crypto';
import { ObjectId } from 'mongodb';
import {
    createWebAuthn,
    PASSKEY_CREDENTIAL_TIMEOUT_MS,
    PASSKEY_PLACEHOLDER_CREDENTIAL,
    PASSKEY_PUBLIC_KEY_ALGORITHMS,
    userHandleFromAccountId,
    WebAuthnVerificationError,
    WEBAUTHN_ERROR_CODES,
} from './webauthn.js';

// These tests run the REAL @passwordless-id/webauthn under Bun with
// genuinely signed fixtures (P-256 and RSA key pairs generated per run), so
// the library's import, global crypto.subtle usage and signature verification
// are exercised at bun test time — not only behind a stub.

const RP_ID = 'debatetimer.tonyxyz.com';
const ORIGIN = 'https://debatetimer.tonyxyz.com';

let esKey;
let rsaKey;

function spkiBase64url(publicKey) {
    return publicKey.export({ format: 'der', type: 'spki' }).toString('base64url');
}

function rpIdHashFor(domain) {
    return createHash('sha256').update(domain).digest();
}

function authenticatorData({ rpId = RP_ID, flags = 0x45, counter = 0 } = {}) {
    const header = Buffer.alloc(37);
    rpIdHashFor(rpId).copy(header, 0);
    header[32] = flags;
    header.writeUInt32BE(counter, 33);
    return header;
}

function clientDataJSON({ type, challenge, origin = ORIGIN, crossOrigin = false }) {
    return Buffer.from(JSON.stringify({
        type, challenge, origin, ...(crossOrigin ? { crossOrigin: true } : {}),
    }), 'utf8');
}

function credentialId() {
    return randomBytes(16).toString('base64url');
}

function registrationFor({
    id = credentialId(),
    challenge,
    origin = ORIGIN,
    rpId = RP_ID,
    flags = 0x45,
    counter = 0,
    algorithm = 'ES256',
    type = 'webauthn.create',
    publicKey,
    publicKeyAlgorithm,
    crossOrigin = false,
} = {}) {
    const keyMaterial = algorithm === 'RS256' ? rsaKey : esKey;
    const algId = publicKeyAlgorithm ?? (algorithm === 'RS256' ? -257 : algorithm === 'EdDSA' ? -8 : -7);
    return {
        id,
        rawId: id,
        type: 'public-key',
        response: {
            attestationObject: 'not-needed-by-the-library',
            authenticatorData: authenticatorData({ rpId, flags, counter }).toString('base64url'),
            clientDataJSON: clientDataJSON({ type, challenge, origin, crossOrigin }).toString('base64url'),
            publicKey: publicKey ?? spkiBase64url(keyMaterial.publicKey),
            publicKeyAlgorithm: algId,
            transports: ['internal', 'hybrid'],
        },
        user: { id: 'ignored' },
    };
}

function assertionFor({
    id,
    challenge,
    privateKey,
    origin = ORIGIN,
    rpId = RP_ID,
    flags = 0x05,
    counter = 0,
    type = 'webauthn.get',
    userHandle,
    signature,
    crossOrigin = false,
} = {}) {
    const authData = authenticatorData({ rpId, flags, counter });
    const clientBytes = clientDataJSON({ type, challenge, origin, crossOrigin });
    const clientHash = createHash('sha256').update(clientBytes).digest();
    const signed = signature ?? sign('sha256', Buffer.concat([authData, clientHash]), privateKey);
    return {
        id,
        rawId: id,
        type: 'public-key',
        response: {
            authenticatorData: authData.toString('base64url'),
            clientDataJSON: clientBytes.toString('base64url'),
            signature: Buffer.from(signed).toString('base64url'),
            ...(userHandle !== undefined ? { userHandle } : {}),
        },
    };
}

async function expectCode(promise, code) {
    try {
        await promise;
    } catch (error) {
        expect(error).toBeInstanceOf(WebAuthnVerificationError);
        expect(error.code).toBe(code);
        // The fixed message never carries the library's echoed authenticator data.
        expect(error.message).toBe(`Passkey verification failed (${code})`);
        return;
    }
    throw new Error(`expected rejection with code ${code}`);
}

beforeAll(() => {
    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const rsa = generateKeyPairSync('rsa', { modulusLength: 2048 });
    const compact = (pair) => ({
        publicKey: pair.publicKey,
        privateKey: pair.privateKey,
        publicKeyB64: spkiBase64url(pair.publicKey),
    });
    esKey = compact(ec);
    rsaKey = compact(rsa);
});

describe('adapter wiring and options assembly', () => {
    test('requires rpId and origin', () => {
        expect(() => createWebAuthn({})).toThrow(TypeError);
        expect(() => createWebAuthn({ rpId: RP_ID })).toThrow(TypeError);
    });

    test('registrationOptions is a pure builder with the documented parameters', () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const options = adapter.registrationOptions({
            challenge: 'challenge-value',
            userHandle: 'dXNlckhhbmRsZQ',
            username: 'alice',
            rpName: '辩论赛计时器',
            excludeIds: ['cred-1', 'cred-2'],
        });
        expect(options).toEqual({
            rp: { id: RP_ID, name: '辩论赛计时器' },
            user: { id: 'dXNlckhhbmRsZQ', name: 'alice', displayName: 'alice' },
            challenge: 'challenge-value',
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            timeout: PASSKEY_CREDENTIAL_TIMEOUT_MS,
            excludeCredentials: [
                { type: 'public-key', id: 'cred-1' },
                { type: 'public-key', id: 'cred-2' },
            ],
            attestation: 'none',
            authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        });
        expect(PASSKEY_CREDENTIAL_TIMEOUT_MS).toBe(300_000);
        expect(PASSKEY_PUBLIC_KEY_ALGORITHMS).toEqual([-7, -257]);
        // Pure: calling twice yields equal objects, no shared mutable arrays.
        const second = adapter.registrationOptions({
            challenge: 'other', userHandle: 'u', username: 'bob', rpName: 'x', excludeIds: [],
        });
        expect(second.excludeCredentials).toEqual([]);
        expect(second).not.toBe(options);
    });

    test('authenticationOptions omits allowCredentials when empty (discoverable) and lists them otherwise', () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const discoverable = adapter.authenticationOptions({ challenge: 'c1', allowIds: [] });
        expect(discoverable).toEqual({
            challenge: 'c1',
            rpId: RP_ID,
            timeout: PASSKEY_CREDENTIAL_TIMEOUT_MS,
            userVerification: 'required',
        });
        expect(discoverable).not.toHaveProperty('allowCredentials');

        const listed = adapter.authenticationOptions({ challenge: 'c2', allowIds: ['a', 'b'] });
        expect(listed.allowCredentials).toEqual([
            { type: 'public-key', id: 'a' },
            { type: 'public-key', id: 'b' },
        ]);
        expect(listed.userVerification).toBe('required');
        expect(listed.rpId).toBe(RP_ID);
    });
});

describe('verifyRegistration with the real library (Bun runtime)', () => {
    test('verifies a genuine ES256 attestation and returns only { id, publicKey, algorithm, counter }', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = randomBytes(32).toString('base64url');
        const id = credentialId();
        const registration = registrationFor({ id, challenge, counter: 0 });
        const result = await adapter.verifyRegistration(registration, challenge);
        expect(result).toEqual({
            id,
            publicKey: esKey.publicKeyB64,
            algorithm: 'ES256',
            counter: 0,
        });
        // Only the four fields survive — AAGUID, icon URLs, authenticator
        // name, sync flag and transports are dropped.
        expect(Object.keys(result).sort()).toEqual(['algorithm', 'counter', 'id', 'publicKey']);
        expect(JSON.stringify(result)).not.toContain('internal');
        expect(JSON.stringify(result)).not.toContain('aaguid');
        expect(JSON.stringify(result)).not.toContain('passwordless.id');
    });

    test('verifies a genuine RS256 attestation, preserving the counter', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = randomBytes(32).toString('base64url');
        const id = credentialId();
        const registration = registrationFor({ id, challenge, algorithm: 'RS256', counter: 7 });
        const result = await adapter.verifyRegistration(registration, challenge);
        expect(result).toEqual({
            id,
            publicKey: rsaKey.publicKeyB64,
            algorithm: 'RS256',
            counter: 7,
        });
    });

    test('rejects EdDSA at registration (library only fails later; adapter enforces ES256 / RS256)', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = 'challenge-ed';
        const registration = registrationFor({ challenge, algorithm: 'EdDSA' });
        await expectCode(adapter.verifyRegistration(registration, challenge), WEBAUTHN_ERROR_CODES.INVALID);
    });

    test('rejects mismatched origin', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = 'challenge-origin';
        const registration = registrationFor({ challenge, origin: 'https://evil.example' });
        await expectCode(adapter.verifyRegistration(registration, challenge), WEBAUTHN_ERROR_CODES.INVALID);
    });

    test('rejects mismatched rpId hash (domain binding)', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = 'challenge-rp';
        const registration = registrationFor({ challenge, rpId: 'other.example.com' });
        await expectCode(adapter.verifyRegistration(registration, challenge), WEBAUTHN_ERROR_CODES.INVALID);
    });

    test('rejects mismatched challenge', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const registration = registrationFor({ challenge: 'another-challenge' });
        await expectCode(adapter.verifyRegistration(registration, 'expected-challenge'), WEBAUTHN_ERROR_CODES.INVALID);
    });

    test('rejects a registration without user verification', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = 'challenge-uv';
        const registration = registrationFor({ challenge, flags: 0x41 }); // UP | AT, no UV
        await expectCode(adapter.verifyRegistration(registration, challenge), WEBAUTHN_ERROR_CODES.INVALID);
    });

    test('rejects a wrong clientData type (webauthn.get in a registration)', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = 'challenge-type';
        const registration = registrationFor({ challenge, type: 'webauthn.get' });
        await expectCode(adapter.verifyRegistration(registration, challenge), WEBAUTHN_ERROR_CODES.INVALID);
    });

    test('rejects cross-origin responses unless a topOrigin is configured (none is)', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = 'challenge-cross';
        const registration = registrationFor({ challenge, crossOrigin: true });
        await expectCode(adapter.verifyRegistration(registration, challenge), WEBAUTHN_ERROR_CODES.INVALID);
    });

    test('malformed payloads are invalid and never leak library error details', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = 'expected';
        const malformed = [
            null,
            undefined,
            {},
            { id: 'x', response: {} },
            { id: 'x', response: { clientDataJSON: 'not-base64-json' } },
            { ...registrationFor({ challenge }), id: '' },
            { ...registrationFor({ challenge }), response: { ...registrationFor({ challenge }).response, publicKey: '' } },
        ];
        for (const payload of malformed) {
            await expectCode(adapter.verifyRegistration(payload, challenge), WEBAUTHN_ERROR_CODES.INVALID);
        }
        try {
            await adapter.verifyRegistration(registrationFor({ challenge, origin: 'https://evil.example' }), challenge);
            throw new Error('should have failed');
        } catch (error) {
            expect(error.message).not.toMatch(/Unexpected|RpIdHash|origin|challenge/i);
            expect(Object.keys(error)).not.toContain('cause');
        }
    });
});

describe('verifyAuthentication with the real library (Bun runtime)', () => {
    const storedCredential = () => ({
        id: credentialId(),
        publicKey: esKey.publicKeyB64,
        algorithm: 'ES256',
        counter: 0,
    });

    test('verifies a genuine ES256 assertion (counter 0 / stored 0 accepted; both-zero platform passkeys)', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const credential = storedCredential();
        const challenge = randomBytes(32).toString('base64url');
        const handle = userHandleFromAccountId(new ObjectId());
        const assertion = assertionFor({
            id: credential.id, challenge, privateKey: esKey.privateKey, counter: 0, userHandle: handle,
        });
        const result = await adapter.verifyAuthentication(assertion, credential, challenge);
        expect(result).toEqual({ counter: 0, userHandle: handle });
        expect(Object.keys(result).sort()).toEqual(['counter', 'userHandle']);

        // No userHandle in the assertion → null, and still accepted.
        const noHandle = assertionFor({ id: credential.id, challenge, privateKey: esKey.privateKey });
        expect(await adapter.verifyAuthentication(noHandle, credential, challenge))
            .toEqual({ counter: 0, userHandle: null });
    });

    test('verifies a genuine RS256 assertion', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const credential = {
            id: credentialId(), publicKey: rsaKey.publicKeyB64, algorithm: 'RS256', counter: 2,
        };
        const assertion = assertionFor({
            id: credential.id, challenge: 'c-rsa', privateKey: rsaKey.privateKey, counter: 3,
        });
        expect(await adapter.verifyAuthentication(assertion, credential, 'c-rsa'))
            .toEqual({ counter: 3, userHandle: null });
    });

    test('counter progression: stored 0 → any positive; stored positive → strictly greater', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const id = credentialId();
        for (const [stored, current] of [[0, 1], [0, 5], [5, 6], [12, 13]]) {
            const assertion = assertionFor({ id, challenge: 'c', privateKey: esKey.privateKey, counter: current });
            const credential = { id, publicKey: esKey.publicKeyB64, algorithm: 'ES256', counter: stored };
            expect((await adapter.verifyAuthentication(assertion, credential, 'c')).counter).toBe(current);
        }
    });

    test('counter regression is rejected and classified counter_regression', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const id = credentialId();
        for (const [stored, current] of [[5, 5], [5, 4], [5, 0], [1, 0], [2, 1]]) {
            const assertion = assertionFor({ id, challenge: 'c', privateKey: esKey.privateKey, counter: current });
            const credential = { id, publicKey: esKey.publicKeyB64, algorithm: 'ES256', counter: stored };
            await expectCode(
                adapter.verifyAuthentication(assertion, credential, 'c'),
                WEBAUTHN_ERROR_CODES.COUNTER_REGRESSION,
            );
        }
    });

    test('signature verification failures are rejected as invalid', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const credential = storedCredential();
        const challenge = 'c-sig';
        // Signed by a different key.
        const other = generateKeyPairSync('ec', { namedCurve: 'P-256' });
        const wrongKey = assertionFor({ id: credential.id, challenge, privateKey: other.privateKey });
        await expectCode(adapter.verifyAuthentication(wrongKey, credential, challenge), WEBAUTHN_ERROR_CODES.INVALID);

        // Tampered signature bytes.
        const good = assertionFor({ id: credential.id, challenge, privateKey: esKey.privateKey });
        const raw = Buffer.from(good.response.signature, 'base64url');
        raw[raw.length - 1] ^= 0xff;
        const tampered = { ...good, response: { ...good.response, signature: raw.toString('base64url') } };
        await expectCode(adapter.verifyAuthentication(tampered, credential, challenge), WEBAUTHN_ERROR_CODES.INVALID);

        // Credential id mismatch.
        const mismatchId = assertionFor({ id: 'some-other-id', challenge, privateKey: esKey.privateKey });
        await expectCode(adapter.verifyAuthentication(mismatchId, credential, challenge), WEBAUTHN_ERROR_CODES.INVALID);
    });

    test('origin, rpId, challenge and type mismatches are rejected as invalid', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const credential = storedCredential();
        const challenge = 'c-checks';
        const cases = [
            assertionFor({ id: credential.id, challenge, privateKey: esKey.privateKey, origin: 'https://evil.example' }),
            assertionFor({ id: credential.id, challenge, privateKey: esKey.privateKey, rpId: 'other.example.com' }),
            assertionFor({ id: credential.id, challenge: 'different', privateKey: esKey.privateKey }),
            assertionFor({ id: credential.id, challenge, privateKey: esKey.privateKey, type: 'webauthn.create' }),
        ];
        for (const assertion of cases) {
            await expectCode(adapter.verifyAuthentication(assertion, credential, challenge), WEBAUTHN_ERROR_CODES.INVALID);
        }
    });

    test('missing user verification or user presence flags are rejected', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const credential = storedCredential();
        const challenge = 'c-flags';
        // UP only, no UV (0x01)
        const noUv = assertionFor({ id: credential.id, challenge, privateKey: esKey.privateKey, flags: 0x01 });
        await expectCode(adapter.verifyAuthentication(noUv, credential, challenge), WEBAUTHN_ERROR_CODES.INVALID);
        // UV only, no UP (0x04)
        const noUp = assertionFor({ id: credential.id, challenge, privateKey: esKey.privateKey, flags: 0x04 });
        await expectCode(adapter.verifyAuthentication(noUp, credential, challenge), WEBAUTHN_ERROR_CODES.INVALID);
        // No flags at all
        const none = assertionFor({ id: credential.id, challenge, privateKey: esKey.privateKey, flags: 0x00 });
        await expectCode(adapter.verifyAuthentication(none, credential, challenge), WEBAUTHN_ERROR_CODES.INVALID);
    });

    test('user handle: must match the account handle when both are present; absent handle passes', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const credential = storedCredential();
        const challenge = 'c-handle';
        const accountId = new ObjectId();
        const expected = userHandleFromAccountId(accountId);

        const matching = assertionFor({
            id: credential.id, challenge, privateKey: esKey.privateKey, userHandle: expected,
        });
        expect((await adapter.verifyAuthentication(matching, credential, challenge, { expectedUserHandle: expected }))
            .userHandle).toBe(expected);

        const missing = assertionFor({ id: credential.id, challenge, privateKey: esKey.privateKey });
        expect((await adapter.verifyAuthentication(missing, credential, challenge, { expectedUserHandle: expected }))
            .userHandle).toBeNull();

        const wrongHandle = assertionFor({
            id: credential.id, challenge, privateKey: esKey.privateKey,
            userHandle: userHandleFromAccountId(new ObjectId()),
        });
        await expectCode(
            adapter.verifyAuthentication(wrongHandle, credential, challenge, { expectedUserHandle: expected }),
            WEBAUTHN_ERROR_CODES.USER_HANDLE_MISMATCH,
        );

        const malformedHandle = assertionFor({
            id: credential.id, challenge, privateKey: esKey.privateKey,
        });
        malformedHandle.response.userHandle = 123;
        await expectCode(
            adapter.verifyAuthentication(malformedHandle, credential, challenge, { expectedUserHandle: expected }),
            WEBAUTHN_ERROR_CODES.INVALID,
        );
    });

    test('the placeholder credential is a fixed public P-256 vector that never verifies anything', async () => {
        expect(Object.keys(PASSKEY_PLACEHOLDER_CREDENTIAL).sort()).toEqual(['algorithm', 'id', 'publicKey']);
        expect(PASSKEY_PLACEHOLDER_CREDENTIAL.algorithm).toBe('ES256');
        expect(PASSKEY_PLACEHOLDER_CREDENTIAL.publicKey).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(Buffer.from(PASSKEY_PLACEHOLDER_CREDENTIAL.publicKey, 'base64url')).toHaveLength(91);
        expect(PASSKEY_PLACEHOLDER_CREDENTIAL.publicKey).not.toBe(esKey.publicKeyB64);

        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const challenge = 'c-placeholder';
        // The assertion was genuinely signed by the test key, with its own id;
        // verified against the placeholder key (same id fed in) it must fail.
        const id = 'unknown-credential-id';
        const assertion = assertionFor({ id, challenge, privateKey: esKey.privateKey });
        await expectCode(
            adapter.verifyAuthentication(
                assertion,
                {
                    id,
                    publicKey: PASSKEY_PLACEHOLDER_CREDENTIAL.publicKey,
                    algorithm: PASSKEY_PLACEHOLDER_CREDENTIAL.algorithm,
                    counter: 0,
                },
                challenge,
            ),
            WEBAUTHN_ERROR_CODES.INVALID,
        );
    });

    test('malformed assertions are invalid without attaching library text', async () => {
        const adapter = createWebAuthn({ rpId: RP_ID, origin: ORIGIN });
        const credential = storedCredential();
        for (const assertion of [null, undefined, {}, { id: credential.id, response: {} }, { id: credential.id, response: { clientDataJSON: '!!' } }]) {
            await expectCode(adapter.verifyAuthentication(assertion, credential, 'c'), WEBAUTHN_ERROR_CODES.INVALID);
        }
    });
});

describe('user handle derivation', () => {
    test('account id bytes base64url — ObjectId, 24-hex string and Buffer agree', () => {
        const id = new ObjectId('6650f1a2b3c4d5e6f708192a');
        const expected = Buffer.from('6650f1a2b3c4d5e6f708192a', 'hex').toString('base64url');
        expect(expected).toHaveLength(16);
        expect(userHandleFromAccountId(id)).toBe(expected);
        expect(userHandleFromAccountId('6650f1a2b3c4d5e6f708192a')).toBe(expected);
        expect(userHandleFromAccountId(Buffer.from('6650f1a2b3c4d5e6f708192a', 'hex'))).toBe(expected);
        expect(userHandleFromAccountId(null)).toBeNull();
    });
});
