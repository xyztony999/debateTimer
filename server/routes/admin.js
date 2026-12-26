import { Router } from 'express';
import { parseObjectId } from '../lib/ids.js';
import { toAdminListItem } from '../lib/configDocs.js';
import {
    hashPassword,
    normalizeUsername,
    validatePassword,
    validateUsername,
} from '../lib/password.js';
import { destroyUserSessions } from '../lib/session.js';
import { parseAllowRegistration, publicUser, REGISTRATION_SETTING_ID } from '../lib/authPolicy.js';
import { consentOf, createAuditRecorder, scrubUserAuditLogs, toAuditItem } from '../lib/auditLog.js';
import { describeDeliveryError } from '../lib/mailer.js';
import * as mailerModule from '../lib/mailer.js';
import { createMailTestRateLimiter } from '../lib/rateLimits.js';
import {
    defaultTemplate,
    getTemplateSet,
    invalidateTemplateCache,
    isKnownTemplateKey,
    MAIL_TEMPLATES_DOC_ID,
    MAIL_TPL_KEYS,
    validateTemplateInput,
} from '../lib/mailTemplates.js';
import { isActiveNow, userView } from './announcements.js';
import { isValidAddress, normalizeAddress } from '../lib/resetTokens.js';
import {
    encryptMailPassword,
    getMailSettingsView,
    getMailStatus,
    invalidateMailSettingsCache,
    MAIL_SETTINGS_DOC_ID,
    validateMailSettingsInput,
} from '../lib/mailSettings.js';
import {
    getSiteBrandingView,
    invalidateSiteBrandingCache,
    SITE_BRANDING_DOC_ID,
    validateSiteBrandingInput,
} from '../lib/siteBranding.js';
import { resetTwoFactor } from '../lib/totpStore.js';
import { passkeyCount } from '../lib/passkeyStore.js';
import {
    buildLinkBase,
    buildTokenLink,
    hashToken,
    issueToken,
    maskEmail,
    PASSWORD_RESET_TTL_MS,
    RESET_LINK_PATH,
} from '../lib/resetTokens.js';

function sendError(res, error, fallback, { redact = false } = {}) {
    const status = error.status || 500;
    if (status >= 500) {
        console.error(fallback, redact ? describeDeliveryError(error) : error);
    }
    res.status(status).json({ success: false, message: error.message || fallback });
}

function toAdminUser(user) {
    return {
        ...publicUser(user),
        disabled: Boolean(user.disabled),
        createdAt: user.createdAt,
        // Boolean only: nothing else about the second factor leaves the server.
        totpEnabled: Boolean(user.totp?.enabled),
        // R27 (DA-17): how many passkeys the account holds (0–5) — a count
        // only; names, credential ids and public keys never leave S-01.
        passkeyCount: passkeyCount(user),
        // Masked at read time, never stored (R23 DA-12, R24 DA-14). The
        // verified address shows as emailMasked with status "verified"; an
        // in-flight candidate shows (masked) as "pending"; no address at all
        // is "unbound". No admin endpoint ever returns the full address or
        // the token.
        emailMasked: user.email?.address ? maskEmail(user.email.address) : null,
        emailStatus: user.email?.address
            ? 'verified'
            : user.emailPending?.address ? 'pending' : 'unbound',
        emailPendingMasked: !user.email?.address && user.emailPending?.address
            ? maskEmail(user.emailPending.address)
            : null,
    };
}

export function createAdminRouter({
    users,
    sessions,
    configurations,
    appSettings,
    announcements = null,
    sse,
    requireAuth,
    requireAdmin,
    auditLogs,
    mailer = mailerModule,
    mailTestLimiter = createMailTestRateLimiter(),
}) {
    const router = Router();
    router.use(requireAuth, requireAdmin);
    const audit = createAuditRecorder(auditLogs);

    // Every governance write is recorded (R20). Whether the IP is kept depends
    // on the ADMIN's own privacy-notice consent — the IP belongs to the actor.
    function auditContext(req) {
        return { req, actorUserId: parseObjectId(req.user?.id), consent: consentOf(req.authUser) };
    }

    // Registration toggle: the singleton app_settings doc wins over the env
    // fallback once an admin has written it; until then env (default closed)
    // governs. The first-user short circuit is runtime semantics — it lives in
    // /api/auth/status, not in the values surfaced here.
    function toRegistrationPayload(setting) {
        const envDefault = parseAllowRegistration(process.env.ALLOW_REGISTRATION);
        if (!setting) {
            return {
                registrationOpen: envDefault,
                source: 'env',
                envDefault,
                updatedAt: null,
                updatedBy: null,
            };
        }
        return {
            registrationOpen: Boolean(setting.registrationOpen),
            source: 'admin',
            envDefault,
            updatedAt: setting.updatedAt ?? null,
            updatedBy: setting.updatedBy ?? null,
        };
    }

    router.get('/settings/registration', async (_req, res) => {
        try {
            const setting = appSettings
                ? await appSettings.findOne({ _id: REGISTRATION_SETTING_ID })
                : null;
            res.json({ success: true, data: toRegistrationPayload(setting) });
        } catch (error) {
            sendError(res, error, 'GET /api/admin/settings/registration');
        }
    });

    router.put('/settings/registration', async (req, res) => {
        try {
            if (typeof req.body?.registrationOpen !== 'boolean') {
                res.status(400).json({ success: false, message: 'registrationOpen must be a boolean' });
                return;
            }
            const updatedAt = Date.now();
            const updatedBy = req.user?.username ?? null;
            // Read first so a no-op rewrite (same value) writes no audit event.
            const previous = await appSettings.findOne({ _id: REGISTRATION_SETTING_ID });
            await appSettings.updateOne(
                { _id: REGISTRATION_SETTING_ID },
                { $set: { registrationOpen: req.body.registrationOpen, updatedAt, updatedBy } },
                { upsert: true },
            );
            if (previous?.registrationOpen !== req.body.registrationOpen) {
                await audit.record({
                    type: 'registration_setting_changed',
                    result: 'success',
                    ...auditContext(req),
                    subjectUserId: null,
                    detail: {
                        from: previous ? Boolean(previous.registrationOpen) : null,
                        to: req.body.registrationOpen,
                    },
                });
            }
            res.json({
                success: true,
                data: {
                    registrationOpen: req.body.registrationOpen,
                    source: 'admin',
                    envDefault: parseAllowRegistration(process.env.ALLOW_REGISTRATION),
                    updatedAt,
                    updatedBy,
                },
            });
        } catch (error) {
            sendError(res, error, 'PUT /api/admin/settings/registration');
        }
    });

    // Background overview for the admin "overview" area (R24 A10, D122/D149):
    // a read-only single-endpoint aggregation over the domains' existing read
    // semantics. No snapshot collection, no audit event — any source failing
    // fails the whole request rather than showing half a picture (DA-15).
    router.get('/overview/summary', async (req, res) => {
        try {
            const weekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
            const [
                userCount, newUsers7d, templateCount, publicTemplateCount,
                setting, announcementDoc, recentDocs, auditTotal, mail,
            ] = await Promise.all([
                users.countDocuments({}),
                users.countDocuments({ createdAt: { $gte: weekAgo } }),
                // R25 (D185/DA-16): two live template counts for the home
                // cards — total and publicly listed in the gallery.
                configurations.countDocuments({}),
                configurations.countDocuments({ isPublic: true }),
                appSettings
                    ? appSettings.findOne({ _id: REGISTRATION_SETTING_ID })
                    : Promise.resolve(null),
                announcements
                    ? announcements.findOne({})
                    : Promise.resolve(null),
                auditLogs
                    ? auditLogs.find({}, { projection: { expireAt: 0 } }).sort({ at: -1, _id: -1 }).limit(5).toArray()
                    : Promise.resolve([]),
                auditLogs
                    ? auditLogs.countDocuments({})
                    : Promise.resolve(0),
                // R25 (D185/DA-16): the mail status object (first level,
                // source, second level, missing reasons) replaces mailReady.
                getMailStatus(appSettings),
            ]);
            // Actor/subject ids resolve to current usernames at read time; a
            // deleted account stays null (same projection as the audit list).
            const ids = recentDocs.flatMap((doc) => [doc.actorUserId, doc.subjectUserId].filter(Boolean));
            const accountDocs = ids.length
                ? await users.find({ _id: { $in: ids } }, { projection: { username: 1 } }).toArray()
                : [];
            const usernames = Object.fromEntries(accountDocs.map((doc) => [String(doc._id), doc.username]));
            res.json({
                success: true,
                data: {
                    userCount,
                    newUsers7d,
                    templateCount,
                    publicTemplateCount,
                    registration: toRegistrationPayload(setting),
                    // Withdrawn or auto-offline notices read as "no
                    // announcement" (P-05 ANN read semantics).
                    announcement: isActiveNow(announcementDoc) ? userView(announcementDoc) : null,
                    mail,
                    // The signed-in admin's own two-factor state only (R27:
                    // passkeyCount joined enabled, DA-19).
                    selfTotp: {
                        enabled: Boolean(req.authUser?.totp?.enabled),
                        passkeyCount: passkeyCount(req.authUser),
                    },
                    recentAudit: {
                        items: recentDocs.map((doc) => toAuditItem(doc, usernames)),
                        total: auditTotal,
                    },
                },
            });
        } catch (error) {
            sendError(res, error, 'GET /api/admin/overview/summary');
        }
    });

    async function countAdmins(excludeId = null) {
        const filter = { role: 'admin', disabled: { $ne: true } };
        if (excludeId) {
            filter._id = { $ne: excludeId };
        }
        return users.countDocuments(filter);
    }

    router.get('/users', async (_req, res) => {
        try {
            const docs = await users.find({}).sort({ createdAt: 1 }).toArray();
            res.json({ success: true, data: docs.map(toAdminUser) });
        } catch (error) {
            sendError(res, error, 'GET /api/admin/users');
        }
    });

    router.post('/users', async (req, res) => {
        try {
            const username = normalizeUsername(req.body?.username);
            const password = req.body?.password;
            const role = req.body?.role === 'admin' ? 'admin' : 'user';
            const usernameError = validateUsername(username);
            const passwordError = validatePassword(password);
            if (usernameError || passwordError) {
                res.status(400).json({ success: false, message: usernameError || passwordError });
                return;
            }

            const existing = await users.findOne({ username });
            if (existing) {
                res.status(409).json({ success: false, message: 'Username already taken' });
                return;
            }

            const result = await users.insertOne({
                username,
                passwordHash: await hashPassword(password),
                role,
                disabled: false,
                createdAt: Date.now(),
            });
            const user = await users.findOne({ _id: result.insertedId });
            await audit.record({
                type: 'user_created',
                result: 'success',
                ...auditContext(req),
                subjectUserId: result.insertedId,
                detail: { role },
            });
            res.status(201).json({ success: true, data: toAdminUser(user) });
        } catch (error) {
            sendError(res, error, 'POST /api/admin/users');
        }
    });

    router.patch('/users/:id', async (req, res) => {
        try {
            const userId = parseObjectId(req.params.id);
            if (!userId) {
                res.status(400).json({ success: false, message: 'Invalid user id' });
                return;
            }
            const user = await users.findOne({ _id: userId });
            if (!user) {
                res.status(404).json({ success: false, message: 'User not found' });
                return;
            }

            const updates = {};
            if (typeof req.body?.disabled === 'boolean') {
                if (req.body.disabled && String(user._id) === String(req.user.id)) {
                    res.status(400).json({ success: false, message: 'You cannot disable your own account' });
                    return;
                }
                if (req.body.disabled && user.role === 'admin' && await countAdmins(userId) === 0) {
                    res.status(400).json({ success: false, message: 'Cannot disable the last admin' });
                    return;
                }
                updates.disabled = req.body.disabled;
            }

            if (req.body?.role === 'admin' || req.body?.role === 'user') {
                if (req.body.role === 'user' && user.role === 'admin' && await countAdmins(userId) === 0) {
                    res.status(400).json({ success: false, message: 'Cannot demote the last admin' });
                    return;
                }
                updates.role = req.body.role;
            }

            if (req.body?.password) {
                const passwordError = validatePassword(req.body.password);
                if (passwordError) {
                    res.status(400).json({ success: false, message: passwordError });
                    return;
                }
                updates.passwordHash = await hashPassword(req.body.password);
            }

            if (Object.keys(updates).length === 0) {
                res.json({ success: true, data: toAdminUser(user) });
                return;
            }

            // R27 D330: a direct password reset clears every passkey of the
            // account in the same write (the authenticator binding stays).
            const update = { $set: updates };
            if (Object.hasOwn(updates, 'passwordHash')) {
                update.$unset = { passkeys: '' };
            }
            await users.updateOne({ _id: userId }, update);
            if (updates.disabled || updates.passwordHash) {
                await destroyUserSessions(sessions, userId);
            }
            // One event per fact that actually changed; an idempotent PATCH records nothing.
            const context = auditContext(req);
            if (Object.hasOwn(updates, 'role') && updates.role !== user.role) {
                await audit.record({
                    type: 'role_changed', result: 'success', ...context, subjectUserId: userId,
                    detail: { from: user.role, to: updates.role },
                });
            }
            if (Object.hasOwn(updates, 'disabled') && Boolean(updates.disabled) !== Boolean(user.disabled)) {
                await audit.record({
                    type: 'status_changed', result: 'success', ...context, subjectUserId: userId,
                    detail: {
                        from: user.disabled ? 'disabled' : 'enabled',
                        to: updates.disabled ? 'disabled' : 'enabled',
                    },
                });
            }
            if (Object.hasOwn(updates, 'passwordHash')) {
                await audit.record({
                    type: 'password_reset', result: 'success', ...context, subjectUserId: userId,
                });
            }
            const next = await users.findOne({ _id: userId });
            res.json({ success: true, data: toAdminUser(next) });
        } catch (error) {
            sendError(res, error, 'PATCH /api/admin/users/:id');
        }
    });

    router.delete('/users/:id', async (req, res) => {
        try {
            const userId = parseObjectId(req.params.id);
            if (!userId) {
                res.status(400).json({ success: false, message: 'Invalid user id' });
                return;
            }
            if (String(userId) === String(req.user.id)) {
                res.status(400).json({ success: false, message: 'You cannot delete your own account' });
                return;
            }
            const user = await users.findOne({ _id: userId });
            if (!user) {
                res.status(404).json({ success: false, message: 'User not found' });
                return;
            }
            if (user.role === 'admin' && await countAdmins(userId) === 0) {
                res.status(400).json({ success: false, message: 'Cannot delete the last admin' });
                return;
            }

            // Order matters (R20 D59): scrub the audit log BEFORE the account
            // is removed. If the scrub succeeds and a later step fails, the
            // admin simply retries (the scrub is idempotent); the reverse
            // order could leave an undeletable identifier behind forever.
            await audit.record({
                type: 'user_deleted', result: 'success', ...auditContext(req), subjectUserId: userId,
            });
            let scrubbed = { deleted: 0, anonymized: 0 };
            if (audit.enabled) {
                scrubbed = await scrubUserAuditLogs(auditLogs, userId);
            }
            await audit.record({
                type: 'audit_scrubbed', result: 'success', ...auditContext(req), subjectUserId: null,
                detail: scrubbed,
            });

            await destroyUserSessions(sessions, userId);
            await configurations.deleteMany({ ownerId: userId });
            await users.deleteOne({ _id: userId });
            sse.broadcast({ ownerId: String(userId) });
            res.json({ success: true, message: `User "${user.username}" deleted` });
        } catch (error) {
            sendError(res, error, 'DELETE /api/admin/users/:id');
        }
    });

    router.get('/configurations', async (_req, res) => {
        try {
            const docs = await configurations.find({}).sort({ updatedAt: -1 }).toArray();
            const ownerIds = [...new Set(docs.map((doc) => String(doc.ownerId)).filter(Boolean))]
                .map(parseObjectId)
                .filter(Boolean);
            const owners = ownerIds.length
                ? await users.find({ _id: { $in: ownerIds } }).toArray()
                : [];
            const usernames = Object.fromEntries(owners.map((owner) => [String(owner._id), owner.username]));
            res.json({
                success: true,
                data: docs.map((doc) => toAdminListItem(doc, usernames[String(doc.ownerId)])),
            });
        } catch (error) {
            sendError(res, error, 'GET /api/admin/configurations');
        }
    });

    router.delete('/configurations/:id', async (req, res) => {
        try {
            const configId = parseObjectId(req.params.id);
            if (!configId) {
                res.status(400).json({ success: false, message: 'Invalid configuration id' });
                return;
            }
            const existing = await configurations.findOne({ _id: configId });
            if (!existing) {
                res.status(404).json({ success: false, message: 'Configuration not found' });
                return;
            }
            await configurations.deleteOne({ _id: configId });
            sse.broadcast({
                ownerId: String(existing.ownerId),
                name: existing.name,
                shareToken: existing.shareEnabled ? existing.shareToken : undefined,
            });
            // The event names the template by id only — never its title.
            await audit.record({
                type: 'template_deleted_by_admin',
                result: 'success',
                ...auditContext(req),
                subjectUserId: parseObjectId(existing.ownerId),
                detail: { templateId: configId },
            });
            res.json({
                success: true,
                message: `Configuration "${existing.name}" deleted`,
            });
        } catch (error) {
            sendError(res, error, 'DELETE /api/admin/configurations/:id');
        }
    });

    // Administrator recovery path for an account that lost its authenticator
    // and used up its recovery codes (R20 D57). Not for one's own account:
    // re-binding in settings covers that. Signs the account out everywhere.
    router.post('/totp/reset', async (req, res) => {
        try {
            const userId = parseObjectId(req.body?.userId);
            if (!userId) {
                res.status(400).json({ success: false, message: 'Invalid user id' });
                return;
            }
            if (String(userId) === String(req.user.id)) {
                res.status(400).json({
                    success: false,
                    message: 'You cannot reset your own account; rebind instead',
                });
                return;
            }
            const user = await users.findOne({ _id: userId });
            if (!user) {
                res.status(404).json({ success: false, message: 'User not found' });
                return;
            }
            // R27 (DA-18): the precondition is an authenticator binding OR at
            // least one passkey; only when neither exists is two-factor
            // verification "not enabled" (message unchanged).
            if (user.totp?.enabled !== true && passkeyCount(user) === 0) {
                res.status(400).json({
                    success: false,
                    message: 'Two-factor authentication is not enabled for this user',
                });
                return;
            }

            // Removes the authenticator binding AND all passkeys, signs the
            // account out everywhere; the audit event stays `totp_reset`.
            await resetTwoFactor(users, sessions, userId);
            await audit.record({
                type: 'totp_reset',
                result: 'success',
                ...auditContext(req),
                subjectUserId: userId,
                detail: { channel: 'admin' },
            });
            res.json({
                success: true,
                message: `Two-factor verification reset for "${user.username}"`,
            });
        } catch (error) {
            sendError(res, error, 'POST /api/admin/totp/reset');
        }
    });

    // One-time password-reset link for ANOTHER account (R23 A8). The link is
    // handed to the account holder by the administrator; the holder completes
    // the reset themselves through POST /api/auth/password/reset, which is
    // where the password changes and the sessions die. Issuing changes no
    // password and ends no session, and works for disabled accounts and
    // accounts without an email alike — the link travels by hand, not by mail.
    router.post('/password-reset/issue', async (req, res) => {
        try {
            const userId = parseObjectId(req.body?.userId);
            if (!userId) {
                res.status(400).json({ success: false, message: 'Invalid user id' });
                return;
            }
            // Same guard as the two-factor reset: the administrator's own
            // password has no self-service lane here — the server script
            // (scripts/reset-password.js) is the break-glass path.
            if (String(userId) === String(req.user.id)) {
                res.status(400).json({
                    success: false,
                    message: 'You cannot reset your own password; use the server script if you lost yours',
                });
                return;
            }
            const user = await users.findOne({ _id: userId });
            if (!user) {
                res.status(404).json({ success: false, message: 'User not found' });
                return;
            }

            const token = issueToken();
            // One active token per account: this $set overwrites any earlier
            // link from either channel, which invalidates the old one (I16).
            await users.updateOne({ _id: userId }, {
                $set: {
                    passwordReset: {
                        tokenHash: hashToken(token),
                        channel: 'admin',
                        expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MS),
                        requestedAt: new Date(),
                    },
                },
            });
            await audit.record({
                type: 'password_reset_issued',
                result: 'success',
                ...auditContext(req),
                subjectUserId: userId,
                detail: { channel: 'admin' },
            });
            // The plain token exists exactly once, in this response. The base
            // is PUBLIC_ORIGIN when set, otherwise this request's Host; no
            // application path prefix. Never logged. Unlike the two email
            // channels (which must not trust a caller-controlled Host header,
            // M-4), the fallback is fine here: the administrator issuing the
            // link is looking at the address of this very request in their
            // own browser, so the base they see is the base they hand over.
            res.json({
                success: true,
                data: {
                    resetLink: buildTokenLink(buildLinkBase(req), RESET_LINK_PATH, token),
                    expiresIn: PASSWORD_RESET_TTL_MS / 1000,
                },
            });
        } catch (error) {
            // Redacted summary only: unique-index conflicts echo the
            // duplicate key value — a full address (the endpoint reads email
            // sub-documents and writes passwordReset in one turn).
            sendError(res, error, 'POST /api/admin/password-reset/issue', { redact: true });
        }
    });

    // --- Mail templates & test send (R24, module P-06) ----------------------

    // The stored singleton's `updatedAt` values are epoch-ms numbers (DA-14);
    // a missing or corrupt value reads as null rather than leaking garbage.
    function epochMs(value) {
        return Number.isFinite(value) ? value : null;
    }

    // The six keys in fixed order (password_reset × zh-Hans/en/fr-CA, then
    // email_verify), each with its effective content and its built-in default
    // full text (DA-10) — the editor's backfill and the "restore default"
    // preview both read from these.
    router.get('/mail-templates/current', async (_req, res) => {
        try {
            const set = await getTemplateSet(appSettings);
            const stored = set?.templates ?? {};
            const templates = MAIL_TPL_KEYS.map((key) => {
                const [type, language] = key.split(':');
                const record = stored[key];
                const fallback = defaultTemplate(type, language);
                return {
                    type,
                    language,
                    edited: Boolean(record),
                    subject: record?.subject ?? fallback.subject,
                    html: record?.html ?? fallback.html,
                    updatedAt: record ? epochMs(record.updatedAt) : null,
                    updatedBy: record?.updatedBy ?? null,
                    defaultSubject: fallback.subject,
                    defaultHtml: fallback.html,
                };
            });
            // R25 (D197): the channel status is the P-06 mail status object
            // (configured / source / userVisible / missing); mailReady now
            // means "open to users" and lives only on S-01 STATUS.
            res.json({ success: true, data: { mail: await getMailStatus(appSettings), templates } });
        } catch (error) {
            sendError(res, error, 'GET /api/admin/mail-templates/current');
        }
    });

    // Saves ONE template copy. The validator's order is fixed (key set →
    // subject → body length → {{link}} → sanitisation); any failure answers
    // 400 and writes neither storage nor an audit event (B2, DA-3). Saving
    // works while the mail channel is off — edit first, enable later.
    router.post('/mail-templates/save', async (req, res) => {
        try {
            const saved = validateTemplateInput(req.body);
            const updatedAt = Date.now();
            const updatedBy = req.user?.username ?? null;
            await appSettings.updateOne(
                { _id: MAIL_TEMPLATES_DOC_ID },
                {
                    $set: {
                        [`templates.${saved.key}`]: {
                            subject: saved.subject,
                            html: saved.html,
                            updatedAt,
                            updatedBy,
                        },
                        updatedAt,
                    },
                },
                { upsert: true },
            );
            invalidateTemplateCache();
            await audit.record({
                type: 'mail_template_updated',
                result: 'success',
                ...auditContext(req),
                subjectUserId: null,
                detail: {
                    type: saved.type,
                    language: saved.language,
                    subjectLength: saved.subject.length,
                    bodyLength: saved.html.length,
                },
            });
            res.json({
                success: true,
                data: {
                    type: saved.type,
                    language: saved.language,
                    edited: true,
                    subject: saved.subject,
                    html: saved.html,
                    updatedAt,
                    updatedBy,
                },
            });
        } catch (error) {
            if (error?.name === 'MailTemplateInputError') {
                res.status(error.status).json({ success: false, message: error.message });
                return;
            }
            sendError(res, error, 'POST /api/admin/mail-templates/save');
        }
    });

    // Restores ONE copy to the built-in default ($unset of the key). Idempotent
    // (DA-11): restoring an untouched key answers the default text but writes
    // no audit event — only an actual deletion is a fact worth recording.
    router.post('/mail-templates/reset', async (req, res) => {
        try {
            const type = req.body?.type;
            const language = req.body?.language;
            // Same closed key set as SAVE (DA-3): a key outside the set — an
            // unknown language included — is a 400 that writes neither
            // storage nor audit. defaultTemplate's en-fallback serves the
            // mail RENDER path, not the admin key set.
            if (!isKnownTemplateKey(type, language)) {
                res.status(400).json({ success: false, message: 'Unknown mail template' });
                return;
            }
            const fallback = defaultTemplate(type, language); // throws for unknown keys
            const set = await getTemplateSet(appSettings);
            const existed = Boolean(set?.templates?.[`${type}:${language}`]);
            await appSettings.updateOne(
                { _id: MAIL_TEMPLATES_DOC_ID },
                { $unset: { [`templates.${type}:${language}`]: '' }, $set: { updatedAt: Date.now() } },
                { upsert: true },
            );
            invalidateTemplateCache();
            if (existed) {
                await audit.record({
                    type: 'mail_template_reset',
                    result: 'success',
                    ...auditContext(req),
                    subjectUserId: null,
                    detail: { type, language },
                });
            }
            res.json({
                success: true,
                data: {
                    type,
                    language,
                    edited: false,
                    subject: fallback.subject,
                    html: fallback.html,
                },
            });
        } catch (error) {
            if (error?.name === 'MailTemplateInputError') {
                res.status(error.status).json({ success: false, message: error.message });
                return;
            }
            sendError(res, error, 'POST /api/admin/mail-templates/reset');
        }
    });

    // --- Mail service configuration (R25, module P-06-03) --------------------
    //
    // Three admin endpoints: read the non-secret view, save the whole record
    // (password write-only, sealed in an envelope), clear back to the server
    // default. None is rate limited (D196) and none is gate-exempt; they sit
    // behind the same requireAuth + requireAdmin as the rest of this router.

    router.get('/mail-settings/current', async (_req, res) => {
        try {
            res.json({ success: true, data: await getMailSettingsView(appSettings) });
        } catch (error) {
            sendError(res, error, 'GET /api/admin/mail-settings/current', { redact: true });
        }
    });

    // Order is fixed (P-06 API §4.4.10): closed key set → each field in turn
    // → cross rule (blank password only when host and account are unchanged)
    // → master key → encrypt → whole-document replace → cache invalidation →
    // audit (only when the admin record actually changed, DA-19) → fresh view.
    // Any validation failure answers 400 with an optional `field` and writes
    // neither storage nor audit.
    router.post('/mail-settings/save', async (req, res) => {
        try {
            const existingRecord = appSettings
                ? await appSettings.findOne({ _id: MAIL_SETTINGS_DOC_ID })
                : null;
            const previous = await getMailSettingsView(appSettings);
            const validated = validateMailSettingsInput(req.body, previous);

            let pass;
            if (validated.passMode === 'reuse-admin') {
                // Carry the stored envelope verbatim — no decryption.
                pass = existingRecord?.pass;
            } else if (validated.password !== null) {
                pass = encryptMailPassword(validated.password);
            }
            const hasPassword = Boolean(pass);
            const updatedAt = Date.now();
            const updatedBy = req.user?.username ?? null;
            const doc = {
                _id: MAIL_SETTINGS_DOC_ID,
                host: validated.host,
                port: validated.port,
                security: validated.security,
                user: validated.user,
                fromName: validated.fromName,
                fromAddress: validated.fromAddress,
                linkBase: validated.linkBase,
                updatedAt,
                updatedBy,
            };
            if (pass) {
                doc.pass = pass;
            }

            await appSettings.replaceOne({ _id: MAIL_SETTINGS_DOC_ID }, doc, { upsert: true });
            invalidateMailSettingsCache();

            const previousSettings = previous.settings ?? {};
            const contentChanged = validated.passwordProvided
                || hasPassword !== previous.hasPassword
                || ['host', 'port', 'security', 'user', 'fromName', 'fromAddress', 'linkBase']
                    .some((key) => validated[key] !== previousSettings[key]);
            // Comparison baseline is the PREVIOUS ADMIN RECORD (DA-19): with
            // no admin record before, the first save always writes an event.
            if (previous.source !== 'admin' || contentChanged) {
                await audit.record({
                    type: 'mail_settings_updated',
                    result: 'success',
                    ...auditContext(req),
                    subjectUserId: null,
                    detail: {
                        host: validated.host,
                        port: validated.port,
                        security: validated.security,
                        fromMasked: maskEmail(validated.fromAddress),
                        hasPassword,
                    },
                });
            }

            res.json({ success: true, data: await getMailSettingsView(appSettings) });
        } catch (error) {
            if (error?.name === 'MailSettingsInputError') {
                const payload = { success: false, message: error.message };
                if (error.field) {
                    payload.field = error.field;
                }
                res.status(error.status || 400).json(payload);
                return;
            }
            // No request body in the log: it may carry a password.
            sendError(res, error, 'POST /api/admin/mail-settings/save', { redact: true });
        }
    });

    // Clear is idempotent: no admin record still answers 200 with the env
    // view and writes no audit event (DA-20). Only `_id='mail_smtp'` is
    // touched — templates live in a separate document (INV-11).
    router.post('/mail-settings/clear', async (req, res) => {
        try {
            const previous = await getMailSettingsView(appSettings);
            const hadAdminRecord = previous.source === 'admin';
            if (appSettings) {
                await appSettings.deleteOne({ _id: MAIL_SETTINGS_DOC_ID });
            }
            invalidateMailSettingsCache();
            if (hadAdminRecord) {
                await audit.record({
                    type: 'mail_settings_cleared',
                    result: 'success',
                    ...auditContext(req),
                    subjectUserId: null,
                    detail: {},
                });
            }
            res.json({ success: true, data: await getMailSettingsView(appSettings) });
        } catch (error) {
            sendError(res, error, 'POST /api/admin/mail-settings/clear', { redact: true });
        }
    });

    // --- Site branding configuration (R26, module P-08) ----------------------
    //
    // Three admin endpoints shaped like the mail-settings trio: read the
    // effective view, save the whole record (logo as a base64 PNG document
    // field, never written to any path), clear back to env / built-in. None
    // is rate limited (DA-7) and none is gate-exempt; they sit behind the
    // same requireAuth + requireAdmin as the rest of this router.

    router.get('/site-branding/current', async (_req, res) => {
        try {
            res.json({ success: true, data: await getSiteBrandingView(appSettings) });
        } catch (error) {
            sendError(res, error, 'GET /api/admin/site-branding/current');
        }
    });

    // Order is fixed (P-08 API §4.4.3 / DA-3): closed six-key set → name →
    // color → address → siteMode (closed values, then the static-hosting
    // constraint) → logoRemove type → logo (decode → PNG magic → IHDR →
    // caps) → remove/replace cross rule → whole-record write → cache
    // invalidation → audit (only when the admin record actually changed,
    // DA-9) → fresh view. Any validation failure answers 400 with an optional
    // `field` and writes neither storage nor an audit event.
    router.post('/site-branding/save', async (req, res) => {
        try {
            const previousRecord = appSettings
                ? await appSettings.findOne({ _id: SITE_BRANDING_DOC_ID })
                : null;
            const validated = validateSiteBrandingInput(req.body, previousRecord);
            const updatedAt = Date.now();
            const updatedBy = req.user?.username ?? null;
            const set = {
                siteName: validated.siteName,
                primaryColor: validated.primaryColor,
                publicBaseUrl: validated.publicBaseUrl,
                siteMode: validated.siteMode,
                updatedAt,
                updatedBy,
            };
            const update = { $set: set };
            if (validated.logoMode === 'new') {
                set.logo = {
                    data: validated.logoParsed.data,
                    width: validated.logoParsed.width,
                    height: validated.logoParsed.height,
                    size: validated.logoParsed.size,
                    updatedAt,
                };
            } else if (validated.logoMode === 'remove' || validated.logoMode === 'none') {
                update.$unset = { logo: '' };
            } // 'keep': the stored logo sub-document is left untouched

            await appSettings.updateOne({ _id: SITE_BRANDING_DOC_ID }, update, { upsert: true });
            invalidateSiteBrandingCache();

            if (validated.changed) {
                // Summary only — the length of the name, logo presence, the
                // public color and address, the mode; never the logo bytes or
                // the name itself (DA-11).
                await audit.record({
                    type: 'site_branding_updated',
                    result: 'success',
                    ...auditContext(req),
                    subjectUserId: null,
                    detail: {
                        nameLength: validated.siteName.length,
                        hasLogo: validated.nextHasLogo,
                        color: validated.primaryColor,
                        publicBase: validated.publicBaseUrl,
                        mode: validated.siteMode,
                    },
                });
            }

            res.json({ success: true, data: await getSiteBrandingView(appSettings) });
        } catch (error) {
            if (error?.name === 'SiteBrandingInputError') {
                const payload = { success: false, message: error.message };
                if (error.field) {
                    payload.field = error.field;
                }
                res.status(error.status || 400).json(payload);
                return;
            }
            sendError(res, error, 'POST /api/admin/site-branding/save');
        }
    });

    // Clear is idempotent (DA-10): no admin record still answers 200 with the
    // env / default view and writes no audit event. Only `_id='site_branding'`
    // is touched — the mail singletons live in separate documents (INV-5).
    router.post('/site-branding/clear', async (req, res) => {
        try {
            const previousRecord = appSettings
                ? await appSettings.findOne({ _id: SITE_BRANDING_DOC_ID })
                : null;
            const hadAdminRecord = Boolean(previousRecord);
            if (appSettings) {
                await appSettings.deleteOne({ _id: SITE_BRANDING_DOC_ID });
            }
            invalidateSiteBrandingCache();
            if (hadAdminRecord) {
                await audit.record({
                    type: 'site_branding_cleared',
                    result: 'success',
                    ...auditContext(req),
                    subjectUserId: null,
                    detail: {},
                });
            }
            res.json({ success: true, data: await getSiteBrandingView(appSettings) });
        } catch (error) {
            sendError(res, error, 'POST /api/admin/site-branding/clear');
        }
    });

    // Sends the fixed test mail and answers with the DELIVERY result (R24
    // add-on D160~D163). Order is fixed: availability (503) → address (400) →
    // per-account rate limit (429) → synchronous SMTP call → audit (success or
    // failure) → response. A failed delivery is an expected outcome of a test,
    // not an interface error: it answers 200 sent:false with the redacted
    // describeDeliveryError summary — never the raw error, never a key, a
    // password, the full address or the body (§1.5 red lines).
    // R25 (D197): the 503 precondition is the FIRST level (isMailConfigured);
    // delivery uses the effective configuration (admin record or env fallback).
    router.post('/mail/test', async (req, res) => {
        try {
            if (!(await mailer.isMailConfigured(appSettings))) {
                res.status(503).json({ success: false, message: 'Email features are not available on this server' });
                return;
            }
            const address = normalizeAddress(req.body?.address);
            if (!isValidAddress(address)) {
                res.status(400).json({ success: false, message: 'Invalid test recipient address' });
                return;
            }
            const limit = mailTestLimiter.hit(String(req.user?.id));
            if (!limit.allowed) {
                res.setHeader('Retry-After', String(limit.retryAfterSec));
                res.status(429).json({ success: false, message: 'Too many requests, please retry later' });
                return;
            }

            let sent = true;
            let reason = null;
            try {
                await mailer.sendTestMail(address, req.body?.lng, { templates: appSettings ?? null });
            } catch (deliveryError) {
                sent = false;
                reason = describeDeliveryError(deliveryError);
            }
            // The event records THAT a test went to (a masked) address and how
            // it ended; the failure reason lives only in the server log.
            await audit.record({
                type: 'mail_test_sent',
                result: sent ? 'success' : 'failure',
                ...auditContext(req),
                subjectUserId: null,
                detail: { maskedAddress: maskEmail(address) },
            });
            res.json({ success: true, data: sent ? { sent: true } : { sent: false, reason } });
        } catch (error) {
            // An audit-write failure answers 500 even though the SMTP result is
            // already known (PA-6) — the admin retries.
            sendError(res, error, 'POST /api/admin/mail/test', { redact: true });
        }
    });

    return router;
}
