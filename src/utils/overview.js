// Pure helpers for the admin overview area (admin-page v2.0 §4.9, A10).
// No React and no MUI here, so the branches are unit-tested directly.

// The current-announcement row shows the notice text as it is, cut off at
// 80 characters with an ellipsis (FX-40b).
export const OVERVIEW_ANNOUNCEMENT_MAX = 80;

/**
 * The announcement text for the overview row: plain text as sent, trimmed,
 * and when longer than 80 characters cut at exactly 80 with an ellipsis.
 */
export function truncateOverviewAnnouncement(text) {
    const raw = String(text ?? '').trim();
    if (raw.length <= OVERVIEW_ANNOUNCEMENT_MAX) {
        return raw;
    }
    return `${raw.slice(0, OVERVIEW_ANNOUNCEMENT_MAX)}…`;
}

/**
 * The actor → subject line of one recent-activity row: the usernames as the
 * server sent them, a dash for a subject that a deleted account left empty.
 * An event without an actor (scrubbed or system-side) shows only who it was
 * about (FX-40c: "操作者为空时只显示所涉").
 */
export function overviewParticipants({ actor, subject } = {}) {
    const actorName = actor?.username;
    const subjectName = subject?.username;
    if (!actorName) {
        return subjectName || '—';
    }
    return `${actorName} → ${subjectName || '—'}`;
}
