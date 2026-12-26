import { describe, expect, it } from 'bun:test';
import {
    base64UrlToBytes,
    bytesToBase64Url,
    hasPasskeyCreationSupport,
    hasPasskeySupport,
    isConditionalMediationAvailable,
    isPlatformAuthenticatorAvailable,
    prepareAssertionRequest,
    prepareCreationOptions,
    serializeCredential,
} from './webauthn.js';

const bytesOfBase64 = (text) => Array.from(Buffer.from(text, 'base64'));

describe('base64url ↔ bytes', () => {
    it('decodes unpadded and padded base64url using the URL-safe alphabet', () => {
        expect(Array.from(base64UrlToBytes('AQID'))).toEqual([1, 2, 3]);
        expect(Array.from(base64UrlToBytes('-w'))).toEqual([0xfb]);
        expect(Array.from(base64UrlToBytes('_w=='))).toEqual([0xff]);
        expect(bytesOfBase64('+/8=')).toEqual([0xfb, 0xff]);
        expect(Array.from(base64UrlToBytes('-_8'))).toEqual([0xfb, 0xff]);
        expect(Array.from(base64UrlToBytes(''))).toEqual([]);
    });

    it('encodes bytes without padding and round-trips arbitrary data', () => {
        expect(bytesToBase64Url([0xfb, 0xff])).toBe('-_8');
        expect(bytesToBase64Url(new Uint8Array([1, 2, 3]))).toBe('AQID');
        expect(bytesToBase64Url(new Uint8Array())) .toBe('');
        const original = Uint8Array.from({ length: 32 }, (_, i) => (i * 37 + 11) & 0xff);
        const encoded = bytesToBase64Url(original);
        expect(encoded).not.toContain('=');
        expect(encoded).toMatch(/^[A-Za-z0-9_-]+$/);
        expect(Array.from(base64UrlToBytes(encoded))).toEqual(Array.from(original));
    });

    it('accepts ArrayBuffer and typed-array views', () => {
        const backing = Uint8Array.from([9, 8, 7, 6]).buffer;
        expect(bytesToBase64Url(backing)).toBe(bytesToBase64Url(new Uint8Array([9, 8, 7, 6])));
        const view = new Uint8Array(backing, 1, 2);
        expect(bytesToBase64Url(view)).toBe(bytesToBase64Url(new Uint8Array([8, 7])));
    });

    it('rejects values that are not base64url strings', () => {
        expect(() => base64UrlToBytes(undefined)).toThrow(TypeError);
        expect(() => base64UrlToBytes('not*base64')).toThrow(TypeError);
    });
});

function fakeWindow({ credential = true, get = true, create = true, secure = true } = {}) {
    return {
        isSecureContext: secure,
        navigator: {
            credentials: {
                ...(get ? { get: () => {} } : {}),
                ...(create ? { create: () => {} } : {}),
            },
        },
        ...(credential ? { PublicKeyCredential: function FakePublicKeyCredential() {} } : {}),
    };
}

describe('capability detection', () => {
    it('login support needs PublicKeyCredential, credentials.get and a secure context', () => {
        expect(hasPasskeySupport(fakeWindow())).toBe(true);
        expect(hasPasskeySupport(fakeWindow({ credential: false }))).toBe(false);
        expect(hasPasskeySupport(fakeWindow({ get: false }))).toBe(false);
        expect(hasPasskeySupport(fakeWindow({ secure: false }))).toBe(false);
        expect(hasPasskeySupport({})).toBe(false);
        expect(hasPasskeySupport(null)).toBe(false);
    });

    it('passkey creation needs credentials.create instead of get', () => {
        expect(hasPasskeyCreationSupport(fakeWindow())).toBe(true);
        expect(hasPasskeyCreationSupport(fakeWindow({ create: false }))).toBe(false);
        expect(hasPasskeyCreationSupport(fakeWindow({ credential: false }))).toBe(false);
        expect(hasPasskeyCreationSupport(fakeWindow({ secure: false }))).toBe(false);
    });

    it('reads the conditional mediation probe when present, false when missing or throwing', async () => {
        const make = (probe) => {
            const win = fakeWindow();
            if (probe !== undefined) {
                win.PublicKeyCredential.isConditionalMediationAvailable = probe;
            }
            return win;
        };
        expect(await isConditionalMediationAvailable(make(async () => true))).toBe(true);
        expect(await isConditionalMediationAvailable(make(async () => false))).toBe(false);
        expect(await isConditionalMediationAvailable(make(() => true))).toBe(true);
        expect(await isConditionalMediationAvailable(make(async () => { throw new Error('nope'); }))).toBe(false);
        expect(await isConditionalMediationAvailable(make())).toBe(false);
        expect(await isConditionalMediationAvailable(fakeWindow({ get: false }))).toBe(false);
    });

    it('reads the platform authenticator probe for information only', async () => {
        const win = fakeWindow();
        win.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => true;
        expect(await isPlatformAuthenticatorAvailable(win)).toBe(true);
        win.PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = async () => false;
        expect(await isPlatformAuthenticatorAvailable(win)).toBe(false);
        expect(await isPlatformAuthenticatorAvailable(fakeWindow())).toBe(false);
    });
});

describe('prepareAssertionRequest', () => {
    it('decodes the challenge and credential identifiers to bytes', () => {
        const input = {
            challenge: 'AQID',
            rpId: 'debate.example',
            timeout: 300000,
            userVerification: 'required',
            allowCredentials: [
                { type: 'public-key', id: '-w' },
                { type: 'public-key', id: 'BAU' },
            ],
        };
        const prepared = prepareAssertionRequest(input);
        expect(Array.from(prepared.challenge)).toEqual([1, 2, 3]);
        expect(prepared.rpId).toBe('debate.example');
        expect(prepared.timeout).toBe(300000);
        expect(prepared.userVerification).toBe('required');
        expect(prepared.allowCredentials.map((item) => ({ ...item, id: Array.from(item.id) }))).toEqual([
            { type: 'public-key', id: [0xfb] },
            { type: 'public-key', id: [4, 5] },
        ]);
        // The server's options are not mutated.
        expect(input.challenge).toBe('AQID');
        expect(input.allowCredentials[0].id).toBe('-w');
    });

    it('leaves allowCredentials out when the options do not name any credential', () => {
        const prepared = prepareAssertionRequest({ challenge: '_w', rpId: 'x', timeout: 1, userVerification: 'required' });
        expect('allowCredentials' in prepared).toBe(false);
        expect(Array.from(prepared.challenge)).toEqual([0xff]);
    });

    it('rejects missing options', () => {
        expect(() => prepareAssertionRequest(null)).toThrow(TypeError);
    });
});

describe('prepareCreationOptions', () => {
    it('decodes challenge, user handle and excluded credentials, keeping the rest', () => {
        const input = {
            rp: { id: 'debate.example', name: 'Timer' },
            user: { id: 'AQID', name: 'alice', displayName: 'alice' },
            challenge: 'BAU',
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
            timeout: 300000,
            excludeCredentials: [{ type: 'public-key', id: 'Bgc' }],
            attestation: 'none',
            authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        };
        const prepared = prepareCreationOptions(input);
        expect(Array.from(prepared.challenge)).toEqual([4, 5]);
        expect(Array.from(prepared.user.id)).toEqual([1, 2, 3]);
        expect(prepared.user.name).toBe('alice');
        expect(Array.from(prepared.excludeCredentials[0].id)).toEqual([6, 7]);
        expect(prepared.rp).toEqual(input.rp);
        expect(prepared.pubKeyCredParams).toEqual(input.pubKeyCredParams);
        expect(prepared.attestation).toBe('none');
        expect(prepared.authenticatorSelection).toEqual(input.authenticatorSelection);
        // Input untouched.
        expect(input.challenge).toBe('BAU');
        expect(input.user.id).toBe('AQID');
    });

    it('defaults a missing exclusion list to an empty array', () => {
        const prepared = prepareCreationOptions({ challenge: 'AQ', user: { id: 'AQ' } });
        expect(prepared.excludeCredentials).toEqual([]);
    });
});

describe('serializeCredential', () => {
    it('uses the credential’s own toJSON() when present', () => {
        const json = { id: 'cred-1', rawId: 'cred-1', type: 'public-key', response: { clientDataJSON: 'x' } };
        const credential = { id: 'cred-1', toJSON: () => json };
        expect(serializeCredential(credential)).toBe(json);
    });

    it('serializes an assertion without toJSON(): byte fields become base64url', () => {
        const credential = {
            id: '-w',
            rawId: Uint8Array.from([0xfb]),
            type: 'public-key',
            response: {
                clientDataJSON: Uint8Array.from([1, 2, 3]),
                authenticatorData: Uint8Array.from([4, 5]),
                signature: Uint8Array.from([6]),
                userHandle: null,
            },
            getClientExtensionResults: () => ({ appid: true }),
        };
        expect(serializeCredential(credential)).toEqual({
            id: '-w',
            rawId: '-w',
            type: 'public-key',
            response: {
                clientDataJSON: 'AQID',
                authenticatorData: 'BAU',
                signature: 'Bg',
                userHandle: null,
            },
            clientExtensionResults: { appid: true },
        });
    });

    it('serializes a registration response, reading the attestation accessors when present', () => {
        const credential = {
            id: 'cred-2',
            rawId: Uint8Array.from([0x01]),
            type: 'public-key',
            response: {
                clientDataJSON: new Uint8Array([0xaa]).buffer,
                attestationObject: new Uint8Array([0xbb, 0xcc]),
                getPublicKey: () => Uint8Array.from([0x10, 0x20]),
                getPublicKeyAlgorithm: () => -7,
                getTransports: () => ['internal', 'hybrid'],
            },
        };
        expect(serializeCredential(credential)).toEqual({
            id: 'cred-2',
            rawId: 'AQ',
            type: 'public-key',
            response: {
                clientDataJSON: 'qg',
                attestationObject: 'u8w',
                publicKey: 'ECA',
                publicKeyAlgorithm: -7,
                transports: ['internal', 'hybrid'],
            },
        });
    });

    it('reads getAuthenticatorData() for registrations when toJSON() is absent (older browsers)', () => {
        const credential = {
            id: 'cred-3',
            rawId: Uint8Array.from([0x01]),
            type: 'public-key',
            response: {
                clientDataJSON: new Uint8Array([0xaa]),
                attestationObject: new Uint8Array([0xbb]),
                getAuthenticatorData: () => Uint8Array.from([0xde, 0xad]),
                getPublicKey: () => Uint8Array.from([0x10]),
                getPublicKeyAlgorithm: () => -7,
                getTransports: () => ['internal'],
            },
        };
        const serialized = serializeCredential(credential);
        expect(serialized.response.authenticatorData).toBe('3q0');
        expect(serialized.response.publicKey).toBe('EA');
        expect(serialized.response.publicKeyAlgorithm).toBe(-7);
    });

    it('returns nullish input unchanged', () => {
        expect(serializeCredential(undefined)).toBeUndefined();
        expect(serializeCredential(null)).toBeNull();
    });
});
