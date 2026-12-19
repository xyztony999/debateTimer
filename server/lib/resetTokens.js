/**
 * One-time tokens and email helpers for password recovery and email
 * verification (round R23, module S-01).
 *
 * A token is 32 random bytes as hex — the same shape as the session token
 * (S-01 API D4). Only its SHA-256 is stored, in the account's `passwordReset`
 * or `emailPending` sub-document; the plain value exists once, in the issued
 * response (administrator channel) or in the emailed link (self-service).
 * Tokens are 24 h, single use, and re-issuing overwrites the sub-document so
 * the old link stops working.
 *
 * Email addresses are normalised (trim + lowercase) and compared lowercase
 * everywhere; the full address never leaves the account's own view, so
 * anything shown to administrators or written to the audit log goes through
 * maskEmail(). Token and address values must not be logged anywhere.
 */
import { createHash, randomBytes } from 'node:crypto';

export const RESET_TOKEN_BYTES = 32;
/** Same 24 h lifetime for both the reset and the verification link (D93). */
export const PASSWORD_RESET_TTL_MS = 24 * 60 * 60 * 1000;
export const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;

// The SPA routes the links open. No application path prefix — the frontend
// serves these at the root of its host (see password-recovery PageSpec §7).
export const RESET_LINK_PATH = '/reset-password';
export const VERIFY_LINK_PATH = '/verify-email';

export function issueToken() {
    return randomBytes(RESET_TOKEN_BYTES).toString('hex');
}

export function hashToken(token) {
    return createHash('sha256').update(String(token)).digest('hex');
}

/** 64 hex characters — the only shape a link token may have. */
export function isTokenShape(token) {
    return typeof token === 'string' && /^[0-9a-f]{64}$/.test(token);
}

export function normalizeAddress(raw) {
    return String(raw ?? '').trim().toLowerCase();
}

// Minimal check (S-01 PRD §5.10): exactly one @, a dotted domain, a sane
// total length. No deliverability probing.
const ADDRESS_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ADDRESS_MAX_LENGTH = 254;

export function isValidAddress(address) {
    return typeof address === 'string'
        && address.length <= ADDRESS_MAX_LENGTH
        && ADDRESS_RE.test(address);
}

/**
 * `alice@example.com` → `a***@example.com` — first character of the local
 * part, three asterisks, the domain. The ONLY email form that may appear in
 * an admin response or an audit detail (R23 D99, D107).
 */
export function maskEmail(address) {
    const normalized = normalizeAddress(address);
    const at = normalized.indexOf('@');
    if (at <= 0) {
        return '';
    }
    return `${normalized[0]}***@${normalized.slice(at + 1)}`;
}

/**
 * Whether a value is a usable link origin: parses as a URL, http or https,
 * non-empty host, no path beyond a trailing slash, no query or fragment.
 * Anything else is treated as not configured (M-4) — a malformed base would
 * corrupt every emailed link.
 */
export function isValidPublicOrigin(value) {
    const raw = String(value ?? '').trim().replace(/\/+$/, '');
    if (!raw) {
        return false;
    }
    let url;
    try {
        url = new URL(raw);
    } catch {
        return false;
    }
    if (url.protocol !== 'http:' && url.protocol !== 'https:') {
        return false;
    }
    if (!url.hostname) {
        return false;
    }
    if (url.pathname !== '/' && url.pathname !== '') {
        return false;
    }
    if (url.search || url.hash) {
        return false;
    }
    return true;
}

/**
 * The base the two email channels build their links on: the configured
 * PUBLIC_ORIGIN, normalized (no trailing slash), or null when it is absent
 * or malformed (M-4). Deliberately ignores the request: the Host header is
 * caller-controlled, and a reset link that points at an attacker's host
 * hands the one-time token to whoever runs that host. The administrator
 * issue channel (A8) may keep its request-based fallback — the administrator
 * is looking at the address of the very request they made.
 */
export function publicLinkBase(env = process.env) {
    const raw = String(env.PUBLIC_ORIGIN ?? '').trim().replace(/\/+$/, '');
    return isValidPublicOrigin(raw) ? raw : null;
}

/**
 * Base for links handed out or emailed: PUBLIC_ORIGIN when configured,
 * otherwise the scheme + Host of the current request. Strips a trailing
 * slash so `${base}${RESET_LINK_PATH}` is always well-formed.
 */
export function buildLinkBase(req) {
    const configured = (process.env.PUBLIC_ORIGIN || '').trim().replace(/\/+$/, '');
    if (configured) {
        return configured;
    }
    const host = req?.headers?.host;
    if (!host) {
        return null;
    }
    const proto = req?.protocol === 'http' ? 'http' : 'https';
    return `${proto}://${host}`;
}

export function buildTokenLink(base, path, token) {
    if (!base) {
        return null;
    }
    return `${base}${path}?token=${token}`;
}
