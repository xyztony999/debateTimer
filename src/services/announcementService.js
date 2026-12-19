import { apiClient, unwrap } from './apiClient';

/**
 * Announcement side (R21, module P-05). At most one notice exists, so the
 * surface is one read for the banner, one read for the administrator's card
 * and the three admin actions. There is no dismiss endpoint — closing the
 * banner stays on the device (`announce.dismissedRevision`), so none exists
 * here either.
 */
export const announcementService = {
    /**
     * GET /api/announce/announcement/current — the notice as the banner shows
     * it: `{ announcement }`, null when none is in force. The user view never
     * carries `status` or `offlineAt`; the server decides what "in force" is.
     */
    getCurrent() {
        return unwrap(apiClient.get('/api/announce/announcement/current'), 'Announcement');
    },

    /**
     * GET /api/announce/announcement/detail — administrators only: every
     * field plus the derived `autoOfflinePassed` hint the user view omits,
     * and `lastAction`, the most recent announcement audit event with its
     * operator's account name (W3; null when there is no such event left).
     */
    getDetail() {
        return unwrap(apiClient.get('/api/announce/announcement/detail'), 'Announcement');
    },

    /** POST /api/announce/announcement/publish — first publish or replace; `revision` +1. */
    publish(body) {
        return unwrap(apiClient.post('/api/announce/announcement/publish', body), 'Announcement');
    },

    /** POST /api/announce/announcement/update — edits in place; `revision` unchanged. */
    update(body) {
        return unwrap(apiClient.post('/api/announce/announcement/update', body), 'Announcement');
    },

    /** POST /api/announce/announcement/withdraw — idempotent; `withdrawn:false` when it already was. */
    withdraw() {
        return unwrap(apiClient.post('/api/announce/announcement/withdraw'), 'Announcement');
    },
};
