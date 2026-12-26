/**
 * WebAuthn adapter (R27, module S-01-08, D39/D309).
 *
 * This is the ONLY file in the repository that imports
 * `@passwordless-id/webauthn` (2.5.0). Routes talk to the four methods
 * returned here and tests inject a stand-in factory instead, so no test and
 * no route needs a real authenticator.
 *
 * What the library does NOT do, and this adapter adds (S-01 API v1.5 §4.1):
 *   - options assembly: the library has no options builder (and its own
 *     randomChallenge is 18 bytes, shorter than the 32 bytes required here);
 *     challenges come from server/lib/passkeyChallenges.js;
 *   - algorithm whitelist on registration: the library only rejects EdDSA
 *     later, at signature time; here the algorithm must be ES256 or RS256;
 *   - signature-counter rule (D294): stored and current values not both 0 →
 *     current must be strictly greater, else `counter_regression`. The rule
 *     lives here, not in the library's error text (the library's own check is
 *     left off by not passing `counter` in `expected` — its throws are mapped
 *     to `invalid`);
 *   - result shaping: only `{ id, publicKey, algorithm, counter }` leaves
 *     registration verification, and only `{ counter, userHandle }` leaves
 *     authentication — AAGUID, icon URLs, authenticator name, sync flag and
 *     transports are dropped and never stored (PRD §5.15 "不收集设备标识");
 *   - error classification: every library failure, including malformed input,
 *     becomes one of `invalid` / `counter_regression` / `user_handle_mismatch`.
 *     The library's error text echoes authenticator data (rpIdHash, origin,
 *     challenge, signature fragments), so it is deliberately NOT attached to
 *     our error and must never be logged (I27).
 *
 * `expected` is always passed explicitly to the library: `origin`, `domain`
 * (the rpId — never let the library infer it from the browser's claimed
 * origin), `userVerified: true`, and the challenge.
 */
import { server as libraryServer } from '@passwordless-id/webauthn';

export const PASSKEY_CREDENTIAL_TIMEOUT_MS = 300_000;
// COSE algorithm identifiers offered to the authenticator: ES256 (-7), RS256 (-257).
export const PASSKEY_PUBLIC_KEY_ALGORITHMS = Object.freeze([-7, -257]);
// The library's names for the two accepted algorithms (it maps -7→ES256,
// -257→RS256; -8 (EdDSA) is rejected here even though the library parses it).
export const PASSKEY_SUPPORTED_ALGORITHMS = Object.freeze(['ES256', 'RS256']);
const SUPPORTED_ALGORITHM_SET = new Set(PASSKEY_SUPPORTED_ALGORITHMS);

export const WEBAUTHN_ERROR_CODES = Object.freeze({
    INVALID: 'invalid',
    COUNTER_REGRESSION: 'counter_regression',
    USER_HANDLE_MISMATCH: 'user_handle_mismatch',
});
const CODES = new Set(Object.values(WEBAUTHN_ERROR_CODES));

/** Verification failure classified into the three result codes routes switch on. */
export class WebAuthnVerificationError extends Error {
    constructor(code) {
        // Fixed message on purpose: library error text can echo authenticator data.
        super(`Passkey verification failed (${code})`);
        this.name = 'WebAuthnVerificationError';
        this.code = CODES.has(code) ? code : WEBAUTHN_ERROR_CODES.INVALID;
    }
}

/**
 * Fixed placeholder credential used by PASSKEY-LOGIN when the credential id
 * matches no account (D41): the same verification computation runs against
 * this public key and then fails anyway, so unknown and known-but-failing
 * credentials answer identically.
 *
 * The public key is the P-256 test vector from RFC 7515 Appendix A.3.1
 * (JWK x = f83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEU,
 * y = x_FEzRu9m36HLN_tue659LNpXW6pCyStikYjKIWI5a0), imported as a JWK and
 * exported as SPKI DER (91 bytes, base64url). It is a public test key from
 * the RFC, not a credential of any account and its private key is not used.
 */
export const PASSKEY_PLACEHOLDER_CREDENTIAL = Object.freeze({
    id: 'rfc7515-a3-placeholder',
    publicKey:
        'MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAEf83OJ3D2xF1Bg8vub9tLe1gHMzV76e8Tus9uPHvRVEXH8UTNG72bfocs3-257rn0s2ldbqkLJK2KRiMohYjlrQ',
    algorithm: 'ES256',
});

/**
 * The WebAuthn user handle for an account: the bytes of the account's
 * ObjectId (or its 24-hex string), base64url — never the username.
 */
export function userHandleFromAccountId(userId) {
    if (userId === null || userId === undefined) {
        return null;
    }
    if (typeof userId.toHexString === 'function') {
        return Buffer.from(userId.toHexString(), 'hex').toString('base64url');
    }
    if (Buffer.isBuffer(userId) || userId instanceof Uint8Array) {
        return Buffer.from(userId).toString('base64url');
    }
    const raw = String(userId);
    if (/^[0-9a-f]{24}$/.test(raw)) {
        return Buffer.from(raw, 'hex').toString('base64url');
    }
    return Buffer.from(raw, 'utf8').toString('base64url');
}

/**
 * Builds the adapter bound to one relying party. The route creates it per
 * request from the currently resolved rpId/origin (an administrator saving a
 * new site public address takes effect without a restart).
 */
export function createWebAuthn({ rpId, origin, client = libraryServer } = {}) {
    if (typeof rpId !== 'string' || rpId.length === 0) {
        throw new TypeError('createWebAuthn requires an rpId');
    }
    if (typeof origin !== 'string' || origin.length === 0) {
        throw new TypeError('createWebAuthn requires an origin');
    }

    return {
        /**
         * Pure: registration options (JSON ready) for navigator.credentials.create.
         * Account handle bytes are the account id; excludeIds are the account's
         * existing credential ids (plain base64url) so the same authenticator
         * does not create a duplicate.
         */
        registrationOptions({ challenge, userHandle, username, rpName, excludeIds = [] }) {
            return {
                rp: { id: rpId, name: rpName },
                user: { id: userHandle, name: username, displayName: username },
                challenge,
                pubKeyCredParams: PASSKEY_PUBLIC_KEY_ALGORITHMS.map((alg) => ({ type: 'public-key', alg })),
                timeout: PASSKEY_CREDENTIAL_TIMEOUT_MS,
                excludeCredentials: (Array.isArray(excludeIds) ? excludeIds : [])
                    .map((id) => ({ type: 'public-key', id })),
                attestation: 'none',
                authenticatorSelection: {
                    residentKey: 'required',
                    userVerification: 'required',
                },
            };
        },

        /**
         * Pure: assertion options (JSON ready) for navigator.credentials.get.
         * `allowIds` empty/omitted → no allowCredentials at all (discoverable
         * credential chosen by the authenticator, passwordless login).
         */
        authenticationOptions({ challenge, allowIds = [] }) {
            const options = {
                challenge,
                rpId,
                timeout: PASSKEY_CREDENTIAL_TIMEOUT_MS,
                userVerification: 'required',
            };
            const ids = Array.isArray(allowIds) ? allowIds : [];
            if (ids.length > 0) {
                options.allowCredentials = ids.map((id) => ({ type: 'public-key', id }));
            }
            return options;
        },

        /**
         * Verifies a registration response. Resolves to
         * `{ id, publicKey, algorithm, counter }` (four keys only) or throws
         * WebAuthnVerificationError('invalid') for anything the library or the
         * algorithm whitelist rejects.
         */
        async verifyRegistration(registrationJson, challenge) {
            let info;
            try {
                info = await client.verifyRegistration(registrationJson, {
                    challenge,
                    origin,
                    domain: rpId,
                    userVerified: true,
                });
            } catch {
                // Never propagate or attach the library's message (it echoes
                // rpIdHash / origin / challenge fragments).
                throw new WebAuthnVerificationError(WEBAUTHN_ERROR_CODES.INVALID);
            }
            const credential = info?.credential;
            const authenticator = info?.authenticator;
            const id = credential?.id;
            const publicKey = credential?.publicKey;
            const algorithm = credential?.algorithm;
            const counter = authenticator?.counter;
            if (typeof id !== 'string' || id.length === 0
                || typeof publicKey !== 'string' || publicKey.length === 0
                || !SUPPORTED_ALGORITHM_SET.has(algorithm)
                || !Number.isInteger(counter) || counter < 0) {
                throw new WebAuthnVerificationError(WEBAUTHN_ERROR_CODES.INVALID);
            }
            return { id, publicKey, algorithm, counter };
        },

        /**
         * Verifies an assertion against one stored credential
         * (`{ id, publicKey, algorithm, counter }`). Resolves to
         * `{ counter, userHandle }` or throws WebAuthnVerificationError.
         *
         * Counter rule (D294): stored and current values not both 0 → current
         * must be strictly greater, else `counter_regression`; both 0 is
         * accepted (most platform passkeys). When `expectedUserHandle` is
         * provided and the assertion carries a userHandle, a different one is
         * `user_handle_mismatch`; an assertion without userHandle passes (the
         * credential id already identified the account).
         */
        async verifyAuthentication(assertionJson, credential, challenge, { expectedUserHandle } = {}) {
            const storedCounter = Number.isInteger(credential?.counter) && credential.counter >= 0
                ? credential.counter
                : 0;
            let info;
            try {
                info = await client.verifyAuthentication(
                    assertionJson,
                    {
                        id: credential?.id,
                        publicKey: credential?.publicKey,
                        algorithm: credential?.algorithm,
                    },
                    {
                        challenge,
                        origin,
                        domain: rpId,
                        userVerified: true,
                        // No `counter`: the adapter owns the counter verdict
                        // (D294), the library's signing check still runs.
                    },
                );
            } catch {
                throw new WebAuthnVerificationError(WEBAUTHN_ERROR_CODES.INVALID);
            }
            const currentCounter = info?.counter;
            if (!Number.isInteger(currentCounter) || currentCounter < 0) {
                throw new WebAuthnVerificationError(WEBAUTHN_ERROR_CODES.INVALID);
            }
            const rawHandle = assertionJson?.response?.userHandle;
            if (rawHandle !== undefined && rawHandle !== null && typeof rawHandle !== 'string') {
                throw new WebAuthnVerificationError(WEBAUTHN_ERROR_CODES.INVALID);
            }
            const userHandle = typeof rawHandle === 'string' && rawHandle.length > 0 ? rawHandle : null;
            if (expectedUserHandle !== undefined && expectedUserHandle !== null
                && userHandle !== null && userHandle !== expectedUserHandle) {
                throw new WebAuthnVerificationError(WEBAUTHN_ERROR_CODES.USER_HANDLE_MISMATCH);
            }
            if ((storedCounter !== 0 || currentCounter !== 0) && !(currentCounter > storedCounter)) {
                throw new WebAuthnVerificationError(WEBAUTHN_ERROR_CODES.COUNTER_REGRESSION);
            }
            return { counter: currentCounter, userHandle };
        },
    };
}
