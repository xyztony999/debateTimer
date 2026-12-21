import { apiClient, toServiceError } from './apiClient';

/**
 * The admin mail area's launch service settings (module P-06, R25):
 * MAIL-SET-CURRENT / SAVE / CLEAR (api-P-06-mail.md v1.2 §4.4.9~§4.4.11).
 * The read view feeds both the settings form and the status block; the save
 * and clear answers are the same read view and replace that one shared
 * result (D211). The password is write-only: it travels out in the save body
 * and never comes back in any answer.
 */

/**
 * GET /api/admin/mail-settings/current — read view: `configured`, `source`,
 * `userVisible`, `missing`, `hasPassword`, the seven non-secret `settings`
 * and `updatedAt` / `updatedBy`. The password and its envelope never come
 * back. Read-only; writes no audit.
 */
export async function getCurrent() {
    try {
        const { data, status } = await apiClient.get('/api/admin/mail-settings/current');
        if (!data.success) {
            return { success: false, status, message: data.message || `Request failed (${status})` };
        }
        return { ...data, status };
    } catch (error) {
        return toServiceError(error, 'Read mail service settings');
    }
}

/**
 * POST /api/admin/mail-settings/save — saves the whole record (the closed
 * eight-key body, `port` a number). A 400 carries an optional `field` at the
 * envelope top (P-06 API §3.1): the form puts the matching wording under
 * that field; without `field` the refusal is the server's "passwords cannot
 * be stored yet" state. On success the answer is the fresh read view.
 */
export async function save(body) {
    try {
        const { data, status } = await apiClient.post('/api/admin/mail-settings/save', body);
        if (!data.success) {
            return {
                success: false,
                status,
                message: data.message || `Request failed (${status})`,
                field: typeof data.field === 'string' ? data.field : null,
            };
        }
        return { ...data, status };
    } catch (error) {
        return toServiceError(error, 'Save mail service settings');
    }
}

/**
 * POST /api/admin/mail-settings/clear — deletes the saved record and answers
 * with the read view resolved again (env source, or unconfigured). Idempotent:
 * a clear with no saved record is still 200 and writes no audit event; the
 * audit itself is written by the server.
 */
export async function clear() {
    try {
        const { data, status } = await apiClient.post('/api/admin/mail-settings/clear');
        if (!data.success) {
            return { success: false, status, message: data.message || `Request failed (${status})` };
        }
        return { ...data, status };
    } catch (error) {
        return toServiceError(error, 'Clear mail service settings');
    }
}
