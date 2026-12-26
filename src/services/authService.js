import { apiClient, unwrap } from './apiClient';
import { normalizeTotpCode } from '../utils/authFlow';
import { normalizeEmailAddress } from '../utils/recovery';

// Calls made while there is no usable session must not trip the 401 → /login
// redirect: the sign-in and gate pages own that decision themselves.
const skipRedirect = { skipAuthRedirect: true };

/**
 * Sign-in, sign-up and the second-factor step.
 *
 * LOGIN has two successful outcomes (S-01 API §3.5):
 *   data.status === 'ok'             a session user: { id, username, role, pending }
 *   data.status === 'totp_required'  no session yet; data.ticket proves the
 *                                    password step and is exchanged by
 *                                    verifyTotp / recoverWithCode.
 */
export const authService = {
    status() {
        return unwrap(apiClient.get('/api/auth/status', skipRedirect), 'Auth status');
    },

    me() {
        return unwrap(apiClient.get('/api/auth/me', skipRedirect), 'Current user');
    },

    login(username, password) {
        return unwrap(
            apiClient.post('/api/auth/login', { username, password }, skipRedirect),
            'Login',
        );
    },

    /**
     * @param {{ agree: boolean, privacyVersion: string }} consent
     *   Agreement to the privacy notice travels with the sign-up request and
     *   names the version that was shown (R20 D50, D63).
     * @param {{ email?: string, lng?: string }} [options]
     *   An optional email address (R24 D118, S-01 API v1.3 REGISTER): when
     *   given, the server writes the pending candidate and delivers the
     *   verification email after the response. Left out — the field stays
     *   empty, or the server has no mail — the request body is byte-for-byte
     *   what it always was.
     */
    register(username, password, consent, { email, lng } = {}) {
        const address = normalizeEmailAddress(email);
        return unwrap(
            apiClient.post('/api/auth/register', {
                username,
                password,
                agree: consent?.agree === true,
                privacyVersion: consent?.privacyVersion ?? '',
                ...(address ? { email: address } : {}),
                // The verification mail's language follows the interface; it
                // rides along only with an address so an empty sign-up stays
                // byte-for-byte what it always was (S-01 API REGISTER).
                ...(address && lng ? { lng } : {}),
            }, skipRedirect),
            'Register',
        );
    },

    logout() {
        return unwrap(apiClient.post('/api/auth/logout', {}, skipRedirect), 'Logout');
    },

    /** Second factor with the 6-digit code. Success answers with a session user. */
    verifyTotp(ticket, code) {
        return unwrap(
            apiClient.post('/api/auth/totp/verify', { ticket, code: normalizeTotpCode(code) }, skipRedirect),
            'Two-step verification',
        );
    },

    /** Second factor with a one-time recovery code (hyphen optional). Success answers with a session user. */
    recoverWithCode(ticket, recoveryCode) {
        return unwrap(
            apiClient.post('/api/auth/totp/recover', { ticket, recoveryCode }, skipRedirect),
            'Recovery code',
        );
    },

    /**
     * POST /api/auth/passkey/request-login (R27 PASSKEY-LOGIN-OPTIONS) — the
     * browser call parameters for a passwordless sign-in: no account named,
     * user verification required. Anonymous, so a failure must not redirect.
     */
    passkeyRequestLogin() {
        return unwrap(
            apiClient.post('/api/auth/passkey/request-login', undefined, skipRedirect),
            'Passkey sign-in',
        );
    },

    /**
     * POST /api/auth/passkey/login (R27 PASSKEY-LOGIN) — sends the browser's
     * assertion back. Success answers with a session user; a 401 means the
     * passkey did not verify, not that a session expired.
     */
    passkeyLogin(assertion) {
        return unwrap(
            apiClient.post('/api/auth/passkey/login', { assertion }, skipRedirect),
            'Passkey sign-in',
        );
    },

    /** POST /api/auth/passkey/request-verify (R27 PASSKEY-VERIFY-OPTIONS) — second-factor options for `ticket`. */
    passkeyRequestVerify(ticket) {
        return unwrap(
            apiClient.post('/api/auth/passkey/request-verify', { ticket }, skipRedirect),
            'Passkey verification',
        );
    },

    /**
     * POST /api/auth/passkey/verify (R27 PASSKEY-VERIFY) — second factor with
     * the passkey. Success answers with a session user; a 401 carries the
     * remaining attempts, and a 429 ends this ticket.
     */
    passkeyVerify(ticket, assertion) {
        return unwrap(
            apiClient.post('/api/auth/passkey/verify', { ticket, assertion }, skipRedirect),
            'Passkey verification',
        );
    },

    /**
     * POST /api/auth/password/request-reset (R23) — asks for a reset email to
     * a verified address. The answer is the same whether or not the address
     * belongs to an account (D94), and errors carry no account information
     * either; the page decides what to show. `lng` picks the email language
     * (en / fr-CA / zh-Hans; the server falls back to en).
     */
    requestResetEmail(address, lng) {
        return unwrap(
            apiClient.post('/api/auth/password/request-reset', {
                address: normalizeEmailAddress(address),
                ...(lng ? { lng } : {}),
            }, skipRedirect),
            'Password reset email',
        );
    },

    /**
     * POST /api/auth/password/reset (R23) — completes a reset through the
     * one-time link token. The token exists only here and in the URL it came
     * from; the answer carries nothing but the confirmation sentence.
     */
    completePasswordReset(token, password) {
        return unwrap(
            apiClient.post('/api/auth/password/reset', { token, password }, skipRedirect),
            'Password reset',
        );
    },

    /**
     * POST /api/auth/email/request-verification (R23) — starts binding or
     * changing the account's email. Sent with the session on purpose: a
     * session that has died (401) or still owes a step (403 GATE_REQUIRED)
     * is the interceptor's business, exactly like every other settings call.
     * `password` completes the proof when the sign-in is not recent (D111).
     */
    requestEmailVerification(address, { password, lng } = {}) {
        return unwrap(
            apiClient.post('/api/auth/email/request-verification', {
                address: normalizeEmailAddress(address),
                ...(password ? { password } : {}),
                ...(lng ? { lng } : {}),
            }),
            'Email verification',
        );
    },

    /**
     * POST /api/auth/email/verify (R23) — turns the pending candidate into the
     * account's verified email. Called from the public /verify-email landing
     * page, which shows its own sign-in hint on a 401, so the automatic
     * redirect must stay out of the way (S-01 PageSpec FX-186a).
     */
    verifyEmail(token) {
        return unwrap(
            apiClient.post('/api/auth/email/verify', { token }, skipRedirect),
            'Email verify',
        );
    },
};
