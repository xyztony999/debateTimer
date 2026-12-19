import { Router } from 'express';
import {
    ANNOUNCE_LEVEL_VALUES,
    consentOf,
    createAuditRecorder,
} from '../lib/auditLog.js';

/**
 * In-site announcement (R21, module P-05).
 *
 * One sitewide notice, stored as a single document with the fixed _id
 * 'current'. Reads derive "in effect" at request time (status active and
 * offlineAt not passed yet) — there is no TTL and no scheduler. Writes are
 * admin-only; each successful publish / update / withdraw appends one audit
 * event that keeps a summary (level, has link, text length, has offline time)
 * but never the text or the link value itself.
 *
 * GET  /announcement/current   any signed-in account; the user view or null.
 * GET  /announcement/detail    admins; the full document + autoOfflinePassed.
 * POST /announcement/publish   admins; replaces the document, revision + 1.
 * POST /announcement/update    admins; in-place edit, revision unchanged.
 * POST /announcement/withdraw  admins; idempotent — a repeat changes nothing
 *                              and writes no event.
 *
 * None of these paths is exempt from the post-login gates: the banner only
 * ever shows on pages a gated session cannot reach (P-05 DA-4).
 */

export const ANNOUNCE_DOC_ID = 'current';
export const ANNOUNCE_TEXT_MAX_LENGTH = 500;
export const ANNOUNCE_LEVELS = ANNOUNCE_LEVEL_VALUES;
export const ANNOUNCE_STATUSES = Object.freeze(['active', 'withdrawn']);

const STATUS_ACTIVE = 'active';
const STATUS_WITHDRAWN = 'withdrawn';
const LEVEL_SET = new Set(ANNOUNCE_LEVELS);

/** Input outside the §4.4.2 field rules; always a 400 for the caller. */
export class AnnounceInputError extends Error {
    constructor(message) {
        super(message);
        this.name = 'AnnounceInputError';
        this.status = 400;
    }
}

function isHttpUrl(value) {
    if (typeof value !== 'string') {
        return false;
    }
    let parsed;
    try {
        parsed = new URL(value);
    } catch {
        return false;
    }
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
}

function fail(res, status, message) {
    return res.status(status).json({ success: false, message });
}

function sendError(res, error, route) {
    if (error instanceof AnnounceInputError) {
        fail(res, error.status, error.message);
        return;
    }
    console.error(route, error);
    res.status(500).json({ success: false, message: error.message });
}

/**
 * Field rules shared by publish and update (API §4.4.2). Publish requires
 * text and level; update only looks at the keys that are present — absent
 * means unchanged, an explicit null clears (link / offlineAt only). Returns
 * the normalised fields to write, or throws AnnounceInputError.
 */
export function validateAnnouncementInput(body, { partial = false } = {}) {
    const provided = body && typeof body === 'object' && !Array.isArray(body) ? body : {};
    const fields = {};

    if (provided.text !== undefined) {
        const trimmed = typeof provided.text === 'string' ? provided.text.trim() : '';
        if (trimmed.length < 1 || trimmed.length > ANNOUNCE_TEXT_MAX_LENGTH) {
            throw new AnnounceInputError('Invalid announcement text');
        }
        fields.text = trimmed;
    } else if (!partial) {
        throw new AnnounceInputError('Invalid announcement text');
    }

    if (provided.link !== undefined && provided.link !== null) {
        if (!isHttpUrl(provided.link)) {
            throw new AnnounceInputError('Invalid announcement link');
        }
        fields.link = provided.link;
    } else if (provided.link === null || !partial) {
        // Absent (publish) or explicit null: no link.
        fields.link = null;
    }

    if (provided.level !== undefined) {
        if (!LEVEL_SET.has(provided.level)) {
            throw new AnnounceInputError('Invalid announcement level');
        }
        fields.level = provided.level;
    } else if (!partial) {
        throw new AnnounceInputError('Invalid announcement level');
    }

    if (provided.offlineAt !== undefined && provided.offlineAt !== null) {
        if (!Number.isInteger(provided.offlineAt) || provided.offlineAt <= Date.now()) {
            throw new AnnounceInputError('offlineAt must be a future timestamp');
        }
        fields.offlineAt = provided.offlineAt;
    } else if (provided.offlineAt === null || !partial) {
        fields.offlineAt = null;
    }

    if (partial && Object.keys(fields).length === 0) {
        // Nothing recognisable in the request body — not even an explicit null.
        throw new AnnounceInputError('No fields to update');
    }
    return fields;
}

/** Assembles the next document for a publish: replaces whatever exists. */
export function buildAnnouncementDoc(existing, fields, now) {
    return {
        _id: ANNOUNCE_DOC_ID,
        revision: (existing?.revision ?? 0) + 1,
        text: fields.text,
        link: fields.link,
        level: fields.level,
        publishedAt: now,
        updatedAt: now,
        offlineAt: fields.offlineAt,
        status: STATUS_ACTIVE,
        withdrawnAt: null,
    };
}

/** The one effect test, shared by reads and the client banner (§4.1.4). */
export function isActiveNow(doc, now = Date.now()) {
    return Boolean(doc)
        && doc.status === STATUS_ACTIVE
        && (doc.offlineAt == null || now < doc.offlineAt);
}

/** Admin-card hint: active but past its offline time (never stored). */
export function autoOfflinePassed(doc, now = Date.now()) {
    return Boolean(doc)
        && doc.status === STATUS_ACTIVE
        && doc.offlineAt != null
        && now >= doc.offlineAt;
}

/** Banner view: no updatedAt / status / withdrawnAt / offlineAt / _id. */
export function userView(doc) {
    return {
        revision: doc.revision,
        text: doc.text,
        link: doc.link,
        level: doc.level,
        publishedAt: doc.publishedAt,
    };
}

/** Admin-card view: every stored field plus the derived offline hint. */
export function adminView(doc, now = Date.now()) {
    return {
        revision: doc.revision,
        text: doc.text,
        link: doc.link,
        level: doc.level,
        publishedAt: doc.publishedAt,
        updatedAt: doc.updatedAt,
        offlineAt: doc.offlineAt,
        status: doc.status,
        withdrawnAt: doc.withdrawnAt,
        autoOfflinePassed: autoOfflinePassed(doc, now),
    };
}

/** The event types the admin card's "last action" line may show (W3). */
export const ANNOUNCE_EVENT_TYPES = Object.freeze([
    'announce_published',
    'announce_updated',
    'announce_withdrawn',
]);

/**
 * The most recent announcement audit event, shaped for the admin card's
 * "last action" line (W3 用户裁定，2026-12-19). Read from the audit
 * collection only — the announcement document stores no operator (PRD §11).
 * `actor` is the account's current name, or null when the acting account was
 * deleted (its events were anonymised by scrubUserAuditLogs) or no longer
 * exists. Null when there is no such event left (e.g. the 184-day audit
 * retention has cleaned them) — the card then hides the line.
 */
export async function lastAnnounceAction(auditLogs, users) {
    const [event] = await auditLogs
        .find({ type: { $in: ANNOUNCE_EVENT_TYPES } })
        .sort({ at: -1, _id: -1 })
        .limit(1)
        .toArray();
    if (!event) {
        return null;
    }
    const account = event.actorUserId
        ? await users.findOne({ _id: event.actorUserId }, { projection: { username: 1 } })
        : null;
    const at = new Date(event.at).getTime();
    return {
        action: event.type,
        actor: account?.username ?? null,
        at: Number.isFinite(at) ? at : null,
    };
}

/** Audit summary of a publish / update — no text, no link value (DA-6). */
function announceDetail(doc) {
    return {
        level: doc.level,
        hasLink: doc.link != null,
        textLength: doc.text.length,
        hasOfflineAt: doc.offlineAt != null,
    };
}

export function createAnnouncementsRouter({ announcements, requireAuth, requireAdmin, auditLogs, users }) {
    const router = Router();
    const audit = createAuditRecorder(auditLogs);
    const adminOnly = [requireAuth, requireAdmin];

    router.get('/announcement/current', requireAuth, async (req, res) => {
        try {
            const doc = await announcements.findOne({});
            const visible = isActiveNow(doc) ? doc : null;
            res.json({ success: true, data: { announcement: visible ? userView(visible) : null } });
        } catch (error) {
            sendError(res, error, 'GET /api/announce/announcement/current');
        }
    });

    router.get('/announcement/detail', ...adminOnly, async (req, res) => {
        try {
            const doc = await announcements.findOne({});
            // The "last action" line is read-side only (W3): derived from the
            // audit events at request time, never stored on the document.
            const lastAction = await lastAnnounceAction(auditLogs, users);
            res.json({
                success: true,
                data: { announcement: doc ? adminView(doc) : null, lastAction },
            });
        } catch (error) {
            sendError(res, error, 'GET /api/announce/announcement/detail');
        }
    });

    router.post('/announcement/publish', ...adminOnly, async (req, res) => {
        try {
            const fields = validateAnnouncementInput(req.body);
            const now = Date.now();
            const existing = await announcements.findOne({});
            // Publish is a replace: an active OR withdrawn notice is overwritten
            // by one atomic write on the fixed document (INV-1 / INV-2).
            const doc = buildAnnouncementDoc(existing, fields, now);
            await announcements.replaceOne({}, doc, { upsert: true });
            await audit.record({
                type: 'announce_published',
                result: 'success',
                consent: consentOf(req.authUser),
                req,
                actorUserId: req.authUser?._id ?? null,
                subjectUserId: null,
                detail: announceDetail(doc),
            });
            res.json({ success: true, data: { announcement: adminView(doc, now) } });
        } catch (error) {
            sendError(res, error, 'POST /api/announce/announcement/publish');
        }
    });

    router.post('/announcement/update', ...adminOnly, async (req, res) => {
        try {
            const existing = await announcements.findOne({});
            if (!existing) {
                fail(res, 404, 'No announcement');
                return;
            }
            if (existing.status === STATUS_WITHDRAWN) {
                // A withdrawn notice is only ever replaced by a new publish.
                fail(res, 409, 'Announcement withdrawn');
                return;
            }
            const fields = validateAnnouncementInput(req.body, { partial: true });
            const now = Date.now();
            await announcements.updateOne({}, { $set: { ...fields, updatedAt: now } });
            const fresh = await announcements.findOne({});
            await audit.record({
                type: 'announce_updated',
                result: 'success',
                consent: consentOf(req.authUser),
                req,
                actorUserId: req.authUser?._id ?? null,
                subjectUserId: null,
                detail: announceDetail(fresh ?? existing),
            });
            res.json({ success: true, data: { announcement: adminView(fresh ?? existing, now) } });
        } catch (error) {
            sendError(res, error, 'POST /api/announce/announcement/update');
        }
    });

    router.post('/announcement/withdraw', ...adminOnly, async (req, res) => {
        try {
            const existing = await announcements.findOne({});
            if (!existing) {
                fail(res, 404, 'No announcement');
                return;
            }
            if (existing.status === STATUS_WITHDRAWN) {
                // Idempotent replay: nothing changed, no event (DA-7).
                res.json({ success: true, data: { withdrawn: false, announcement: adminView(existing) } });
                return;
            }
            const now = Date.now();
            await announcements.updateOne({}, { $set: { status: STATUS_WITHDRAWN, withdrawnAt: now } });
            await audit.record({
                type: 'announce_withdrawn',
                result: 'success',
                consent: consentOf(req.authUser),
                req,
                actorUserId: req.authUser?._id ?? null,
                subjectUserId: null,
                detail: {},
            });
            const fresh = await announcements.findOne({});
            res.json({ success: true, data: { withdrawn: true, announcement: adminView(fresh ?? existing, now) } });
        } catch (error) {
            sendError(res, error, 'POST /api/announce/announcement/withdraw');
        }
    });

    return router;
}
