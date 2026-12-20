import { apiClient, readRetryAfter, toServiceError } from './apiClient';

/**
 * The admin mail area's service (module P-06): the six templates'
 * read/save/reset (MAIL-TPL-*, R24) and the test send (MAIL-TEST, R24追加
 * D160~D163).
 */

/**
 * Sends a real test email to `address` with the server's current mail
 * configuration. This one waits for the SMTP answer before responding —
 * seeing the result is the point — so delivery failure comes back as a
 * success envelope with `sent: false` and a readable, sanitized `reason`
 * (D161), never as a thrown error. Rate-limited per account (429 carries
 * Retry-After). `lng` is the admin's interface language for the test mail
 * copy (the server falls back to en when it is missing or unknown).
 */
export async function sendTest(address, lng) {
    try {
        const { data, status, headers } = await apiClient.post('/api/admin/mail/test', {
            address,
            ...(lng ? { lng } : {}),
        });
        if (!data.success) {
            return {
                success: false,
                status,
                message: data.message || `Request failed (${status})`,
                retryAfterSec: readRetryAfter(headers),
            };
        }
        return { ...data, status };
    } catch (error) {
        return toServiceError(error, 'Send test email');
    }
}

/**
 * MAIL-TPL-CURRENT — the six templates in one read: each with the content in
 * force (a saved edit, or the built-in default when `edited` is false), its
 * default full text for the "restore" refill, and `mailReady`. The list and
 * the editing view both live on this one answer (P-06 API §4.4.3).
 */
export async function getCurrentTemplates() {
    try {
        const { data, status } = await apiClient.get('/api/admin/mail-templates/current');
        if (!data.success) {
            return { success: false, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Read mail templates');
    }
}

/**
 * MAIL-TPL-SAVE — stores one template. The server sanitizes the HTML and
 * validates subject, length and the {{link}} placeholder; its answer carries
 * the sanitized content that is now in force, which the edit box refills
 * with. A 400 (bad placeholder, over-long, refused content) changes nothing.
 */
export async function saveMailTemplate({ type, language, subject, html }) {
    try {
        const { data, status } = await apiClient.post('/api/admin/mail-templates/save', {
            type,
            language,
            subject,
            html,
        });
        if (!data.success) {
            return { success: false, status, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Save mail template');
    }
}

/**
 * MAIL-TPL-RESET — discards one template's customization and answers with the
 * default full text. Idempotent: resetting an untouched template succeeds
 * with the default and writes no audit event (P-06 DA-11).
 */
export async function resetMailTemplate({ type, language }) {
    try {
        const { data, status } = await apiClient.post('/api/admin/mail-templates/reset', {
            type,
            language,
        });
        if (!data.success) {
            return { success: false, status, message: data.message || `Request failed (${status})` };
        }
        return data;
    } catch (error) {
        return toServiceError(error, 'Reset mail template');
    }
}
