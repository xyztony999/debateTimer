// Browser-side WebAuthn helpers (R27 D329): pure functions with no React and
// no dependency on a live browser, so every conversion and capability probe
// can be unit-tested directly. The pages and components that talk to
// navigator.credentials build their arguments through this module.

const B64_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

const B64_VALUES = Object.freeze(
    Object.fromEntries([...B64_ALPHABET].map((char, index) => [char, index])),
);

/** Bytes backing a BufferSource-ish value, or null when the value is not bytes. */
export function bytesOf(value) {
    if (value == null) {
        return null;
    }
    if (ArrayBuffer.isView(value)) {
        return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
    }
    if (typeof ArrayBuffer !== 'undefined' && value instanceof ArrayBuffer) {
        return new Uint8Array(value);
    }
    if (Array.isArray(value)) {
        return Uint8Array.from(value);
    }
    return null;
}

/**
 * base64url (RFC 4648 §5, padding optional) → bytes. Used for the challenge,
 * user handle, and credential identifiers the server sends as base64url.
 */
export function base64UrlToBytes(value) {
    if (typeof value !== 'string') {
        throw new TypeError('base64url value must be a string');
    }
    const clean = value.trim().replace(/-/g, '+').replace(/_/g, '/').replace(/=+$/, '');
    const bytes = [];
    let buffer = 0;
    let bits = 0;
    for (const char of clean) {
        const digit = B64_VALUES[char];
        if (digit === undefined) {
            throw new TypeError(`Invalid base64url character: ${char}`);
        }
        buffer = (buffer << 6) | digit;
        bits += 6;
        if (bits >= 8) {
            bits -= 8;
            bytes.push((buffer >> bits) & 0xff);
            buffer &= (1 << bits) - 1;
        }
    }
    return Uint8Array.from(bytes);
}

/** Bytes (ArrayBuffer, typed array or array) → unpadded base64url. */
export function bytesToBase64Url(value) {
    const bytes = bytesOf(value) ?? new Uint8Array(0);
    let out = '';
    for (let i = 0; i < bytes.length; i += 3) {
        const b0 = bytes[i];
        const b1 = i + 1 < bytes.length ? bytes[i + 1] : undefined;
        const b2 = i + 2 < bytes.length ? bytes[i + 2] : undefined;
        out += B64_ALPHABET[b0 >> 2];
        out += B64_ALPHABET[((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4)];
        if (b1 === undefined) {
            break;
        }
        out += B64_ALPHABET[((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6)];
        if (b2 === undefined) {
            break;
        }
        out += B64_ALPHABET[b2 & 0x3f];
    }
    return out.replace(/\+/g, '-').replace(/\//g, '_');
}

function browserWindow(win) {
    if (win !== undefined) {
        return win;
    }
    return typeof window !== 'undefined' ? window : undefined;
}

/**
 * Whether this browser can run a passkey sign-in (login PageSpec FX-088 ②):
 * PublicKeyCredential exists, navigator.credentials.get is a function, and
 * the page is a secure context. Platform authenticator availability is not a
 * requirement — a security key or phone with user verification works too.
 */
export function hasPasskeySupport(win) {
    const target = browserWindow(win);
    if (!target) {
        return false;
    }
    return Boolean(target.PublicKeyCredential)
        && target.isSecureContext === true
        && typeof target.navigator?.credentials?.get === 'function';
}

/** Whether this browser can create a passkey (sign-in PageSpec/add FX-153): same, with create. */
export function hasPasskeyCreationSupport(win) {
    const target = browserWindow(win);
    if (!target) {
        return false;
    }
    return Boolean(target.PublicKeyCredential)
        && target.isSecureContext === true
        && typeof target.navigator?.credentials?.create === 'function';
}

/** True when the browser can list saved passkeys in the username field (FX-090 A). */
export async function isConditionalMediationAvailable(win) {
    const target = browserWindow(win);
    if (!hasPasskeySupport(target)) {
        return false;
    }
    const probe = target.PublicKeyCredential?.isConditionalMediationAvailable;
    if (typeof probe !== 'function') {
        return false;
    }
    try {
        return (await probe.call(target.PublicKeyCredential)) === true;
    } catch {
        return false;
    }
}

/**
 * Platform authenticator probe. Informational only: the sign-in entry never
 * uses it as a gate (D317), and a probe failure simply reads as false.
 */
export async function isPlatformAuthenticatorAvailable(win) {
    const target = browserWindow(win);
    if (!hasPasskeySupport(target)) {
        return false;
    }
    const probe = target.PublicKeyCredential?.isUserVerifyingPlatformAuthenticatorAvailable;
    if (typeof probe !== 'function') {
        return false;
    }
    try {
        return (await probe.call(target.PublicKeyCredential)) === true;
    } catch {
        return false;
    }
}

function prepareDescriptors(list) {
    if (!Array.isArray(list)) {
        return [];
    }
    return list.map((descriptor) => ({
        ...descriptor,
        id: typeof descriptor?.id === 'string' ? base64UrlToBytes(descriptor.id) : descriptor?.id,
    }));
}

/**
 * Turns PASSKEY-LOGIN-OPTIONS / PASSKEY-VERIFY-OPTIONS `publicKey` into the
 * argument navigator.credentials.get expects: challenge and any credential
 * identifiers decoded from base64url to bytes. The input is left untouched.
 */
export function prepareAssertionRequest(publicKey) {
    if (!publicKey || typeof publicKey !== 'object') {
        throw new TypeError('Missing publicKey options');
    }
    const prepared = { challenge: base64UrlToBytes(publicKey.challenge) };
    if (publicKey.rpId !== undefined) {
        prepared.rpId = publicKey.rpId;
    }
    if (publicKey.timeout !== undefined) {
        prepared.timeout = publicKey.timeout;
    }
    if (publicKey.userVerification !== undefined) {
        prepared.userVerification = publicKey.userVerification;
    }
    if (Array.isArray(publicKey.allowCredentials)) {
        prepared.allowCredentials = prepareDescriptors(publicKey.allowCredentials);
    }
    return prepared;
}

/**
 * Turns PASSKEY-SETUP `publicKey` into the argument navigator.credentials.create
 * expects: challenge, user handle and excluded credential identifiers are
 * decoded from base64url to bytes; everything else is carried over unchanged.
 */
export function prepareCreationOptions(publicKey) {
    if (!publicKey || typeof publicKey !== 'object') {
        throw new TypeError('Missing publicKey options');
    }
    const { user, excludeCredentials, ...rest } = publicKey;
    return {
        ...rest,
        challenge: base64UrlToBytes(publicKey.challenge),
        ...(user && typeof user === 'object'
            ? {
                user: {
                    ...user,
                    id: typeof user.id === 'string' ? base64UrlToBytes(user.id) : user.id,
                },
            }
            : { user }),
        excludeCredentials: prepareDescriptors(excludeCredentials),
    };
}

function responseToJson(response) {
    if (!response || typeof response !== 'object') {
        return response;
    }
    const out = {};
    // Own enumerable fields first (script objects and plain test doubles).
    for (const key of Object.keys(response)) {
        if (typeof response[key] === 'function') {
            continue;
        }
        out[key] = jsonSafe(response[key]);
    }
    // Browser AuthenticatorResponse properties live on the prototype.
    for (const key of ['clientDataJSON', 'authenticatorData', 'signature', 'userHandle', 'attestationObject']) {
        if (response[key] !== undefined && out[key] === undefined) {
            out[key] = jsonSafe(response[key]);
        }
    }
    if (typeof response.getAuthenticatorData === 'function' && out.authenticatorData === undefined) {
        // Browsers without PublicKeyCredential.toJSON() (pre-2025) expose the
        // registration authenticator data only through this method; the
        // server-side library reads response.authenticatorData, so send it.
        const authenticatorData = response.getAuthenticatorData();
        if (authenticatorData) {
            out.authenticatorData = bytesToBase64Url(authenticatorData);
        }
    }
    if (typeof response.getPublicKey === 'function') {
        const publicKey = response.getPublicKey();
        if (publicKey) {
            out.publicKey = bytesToBase64Url(publicKey);
        }
    } else if (response.publicKey !== undefined) {
        out.publicKey = jsonSafe(response.publicKey);
    }
    if (typeof response.getPublicKeyAlgorithm === 'function') {
        out.publicKeyAlgorithm = response.getPublicKeyAlgorithm();
    } else if (response.publicKeyAlgorithm !== undefined) {
        out.publicKeyAlgorithm = response.publicKeyAlgorithm;
    }
    if (typeof response.getTransports === 'function') {
        out.transports = response.getTransports();
    } else if (response.transports !== undefined) {
        out.transports = jsonSafe(response.transports);
    }
    return out;
}

function jsonSafe(value) {
    const bytes = bytesOf(value);
    if (bytes) {
        return bytesToBase64Url(bytes);
    }
    if (Array.isArray(value)) {
        return value.map(jsonSafe);
    }
    if (value && typeof value === 'object' && value.constructor === Object) {
        return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, jsonSafe(entry)]));
    }
    return value;
}

/**
 * The JSON the passkey endpoints accept (PASSKEY-LOGIN / PASSKEY-VERIFY /
 * PASSKEY-CONFIRM): browsers' toJSON() when present, otherwise the same shape
 * built here from the credential's raw fields (all byte fields base64url).
 */
export function serializeCredential(credential) {
    if (!credential || typeof credential !== 'object') {
        return credential;
    }
    if (typeof credential.toJSON === 'function') {
        return credential.toJSON();
    }
    const rawIdBytes = bytesOf(credential.rawId);
    const id = typeof credential.id === 'string'
        ? credential.id
        : bytesToBase64Url(rawIdBytes ?? new Uint8Array(0));
    const serialized = {
        id,
        rawId: rawIdBytes ? bytesToBase64Url(rawIdBytes) : (typeof credential.rawId === 'string' ? credential.rawId : id),
        type: credential.type ?? 'public-key',
        response: responseToJson(credential.response),
    };
    const extensions = typeof credential.getClientExtensionResults === 'function'
        ? credential.getClientExtensionResults()
        : credential.clientExtensionResults;
    if (extensions && typeof extensions === 'object') {
        serialized.clientExtensionResults = extensions;
    }
    return serialized;
}

/** DOMException / Error name, or '' for anything else. */
export function errorName(error) {
    return typeof error?.name === 'string' ? error.name : '';
}
