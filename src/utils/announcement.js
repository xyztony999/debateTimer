// Pure helpers for the announcement feature (R21, module P-05): the global
// banner's visibility and its device-side dismissal, plus the small checks
// the administrator's card repeats before it asks the server. No React and
// no MUI here, so the branches are unit-tested directly (announcement.test.js).

// The device key of the revision last dismissed. Storing the revision (not
// the notice) is what makes a new publish re-show the banner and an edit not
// (P-05 PRD §5.3): publish raises the revision, editing keeps it.
export const ANNOUNCE_DISMISSED_KEY = 'announce.dismissedRevision';

export const ANNOUNCE_TEXT_MAX_LENGTH = 500;

// Where the banner may appear (P-05 PRD §5.4, D66; R24 banner册 v1.1 §1.2):
// the timer console, the settings page with its two extra tabs, the records
// with their detail, and the admin console with its seven areas. One regex
// per page family covers the whole family. Login, the gate, the display
// screen, the gallery and 404 are excluded by simply not matching.
const BANNER_PATHS = Object.freeze([
    /^\/$/,
    /^\/settings(\/timer|\/account)?$/,
    /^\/records(\/[^/]+)?$/,
    /^\/admin(\/(users|templates|announcements|mail|audit|settings))?$/,
]);

export function isBannerPath(pathname) {
    return BANNER_PATHS.some((pattern) => pattern.test(String(pathname ?? '')));
}

// Private modes refuse storage reads and writes; the dismissal then only
// lasts the session (P-05 PRD §9). The fallback lives here so read and write
// see the same value.
let sessionDismissedRevision = null;

function localStore() {
    try {
        return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null;
    } catch {
        return null;
    }
}

/** The revision this device last dismissed, or null; the session fallback included. */
export function readDismissedRevision() {
    const store = localStore();
    if (!store) {
        return sessionDismissedRevision;
    }
    try {
        const raw = store.getItem(ANNOUNCE_DISMISSED_KEY);
        if (raw === null) {
            return sessionDismissedRevision;
        }
        const revision = Number(raw);
        return Number.isInteger(revision) && revision > 0 ? revision : sessionDismissedRevision;
    } catch {
        return sessionDismissedRevision;
    }
}

/**
 * Remembers the dismissal. Writes the device key when storage allows, and
 * always keeps the session value, so a refused write still hides the banner
 * for this visit. Returns whether the device kept it.
 */
export function storeDismissedRevision(revision) {
    if (!Number.isInteger(revision) || revision <= 0) {
        return false;
    }
    sessionDismissedRevision = revision;
    const store = localStore();
    if (!store) {
        return false;
    }
    try {
        store.setItem(ANNOUNCE_DISMISSED_KEY, String(revision));
        return true;
    } catch {
        return false;
    }
}

/**
 * The banner's whole display condition (announcement-banner.md §3.1): signed
 * in, on a whitelisted page, with a notice in force that this device has not
 * dismissed at its current revision.
 */
export function shouldShowAnnouncement({ announcement, dismissedRevision, signedIn, pathname }) {
    return Boolean(signedIn)
        && isBannerPath(pathname)
        && announcement != null
        && Number.isInteger(announcement.revision)
        && announcement.revision !== dismissedRevision;
}

/** `important` stands out (amber), `normal` uses the regular colour (D71). */
export function announcementSeverity(level) {
    return level === 'important' ? 'warning' : 'info';
}

// ----- action failures worth wording: status + message → locale key ---------

/**
 * The two race failures an action can hit while the card stays open (P-05
 * API §3.4): the stored notice vanished (`404 No announcement`) or was
 * withdrawn underneath the form (`409 Announcement withdrawn`). The match is
 * exact on both the status and the message — anything else returns null and
 * the caller falls back to the raw server text, the standing rule for
 * failures that have no translation (apiClient unwrap).
 */
export function announceActionErrorKey({ status, message } = {}) {
    const text = String(message ?? '').trim();
    if (status === 404 && text === 'No announcement') {
        return 'admin.announceErrorNone';
    }
    if (status === 409 && text === 'Announcement withdrawn') {
        return 'admin.announceErrorWithdrawn';
    }
    return null;
}

// ------- the administrator's card: checks the server repeats anyway --------

/** Length in the JS `.length` sense, after trimming — the same count the server applies. */
export function announcementTextLength(text) {
    return String(text ?? '').trim().length;
}

/** Publishable text: not blank and at most 500 characters. */
export function isAnnouncementTextValid(text) {
    const length = announcementTextLength(text);
    return length >= 1 && length <= ANNOUNCE_TEXT_MAX_LENGTH;
}

/** A filled-in link must be an absolute http(s) URL; leaving it out is allowed. */
export function isValidAnnouncementLink(value) {
    const raw = String(value ?? '').trim();
    if (!raw) {
        return true;
    }
    try {
        const { protocol } = new URL(raw);
        return protocol === 'http:' || protocol === 'https:';
    } catch {
        return false;
    }
}

/** The link as it is sent: trimmed, or null when empty. */
export function cleanAnnouncementLink(value) {
    const raw = String(value ?? '').trim();
    return raw || null;
}

/**
 * A `datetime-local` value ("2026-12-25T20:00") as epoch ms, read in the
 * administrator's local time — the same semantics the audit filters use
 * (`localInputToEpochMs` there). Empty or unparseable → null.
 */
export function announceOfflineAtFromInput(raw) {
    const text = String(raw ?? '').trim();
    if (!text) {
        return null;
    }
    const ms = new Date(text).getTime();
    return Number.isFinite(ms) ? ms : null;
}

/** Epoch ms back as a `datetime-local` value in the local zone; '' when missing. */
export function epochMsToLocalInput(ms) {
    if (ms === null || ms === undefined || ms === '') {
        return '';
    }
    const date = new Date(ms);
    if (!Number.isFinite(date.getTime())) {
        return '';
    }
    const pad = (part) => String(part).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
        + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Rule 2 of admin-page.md §4.7: "Save changes" and "Withdraw" exist only for
 * a notice that is on display right now. Withdrawn ones, and active ones
 * past their auto-offline time, offer nothing but the next publish.
 */
export function announcementOnDisplay(doc) {
    return doc != null && doc.status === 'active' && doc.autoOfflinePassed !== true;
}

/**
 * The values the edit form opens with. Only a notice on display prefills the
 * form — the one case "Save changes" serves; withdrawn and auto-offlined
 * notices start the publish form empty.
 */
export function editFormFromAnnouncement(doc) {
    if (!announcementOnDisplay(doc)) {
        return { text: '', link: '', level: 'normal', offlineAt: '' };
    }
    return {
        text: typeof doc.text === 'string' ? doc.text : '',
        link: typeof doc.link === 'string' ? doc.link : '',
        level: doc.level === 'important' ? 'important' : 'normal',
        offlineAt: epochMsToLocalInput(doc.offlineAt),
    };
}

/**
 * The time line under the status, as the segments the card labels separately
 * (admin-page W-4): the publish time always, the edit time when there was
 * one, the auto-offline time when set. The card joins them with " · ".
 */
export function announcementTimeSegments(doc) {
    if (!doc) {
        return [];
    }
    const segments = [];
    if (Number.isFinite(doc.publishedAt)) {
        segments.push({ key: 'published', at: doc.publishedAt });
    }
    if (Number.isFinite(doc.updatedAt) && doc.updatedAt !== doc.publishedAt) {
        segments.push({ key: 'updated', at: doc.updatedAt });
    }
    if (Number.isFinite(doc.offlineAt)) {
        segments.push({ key: 'offline', at: doc.offlineAt });
    }
    return segments;
}
