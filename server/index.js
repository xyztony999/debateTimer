import 'dotenv/config';
import cookieParser from 'cookie-parser';
import express from 'express';
import { MongoClient } from 'mongodb';
import { createAuthMiddleware } from './lib/authMiddleware.js';
import { migrateLegacyConfigurations } from './lib/migrateConfigurations.js';
import { buildMongoUri } from './lib/mongoUri.js';
import { createCorsMiddleware, createUnsafeOriginGuard, parseAllowedOrigins } from './lib/originPolicy.js';
import { createStaticSite } from './lib/staticSite.js';
import { createSseHub } from './lib/sseHub.js';
import { createTimerSessionRegistry } from './lib/timerSessions.js';
import { createDisplayRateLimiter, createGalleryRateLimiter, createPrivacyRateLimiter, createSiteBrandingRateLimiter } from './lib/rateLimits.js';
import { createAdminRouter } from './routes/admin.js';
import { createAnnouncementsRouter } from './routes/announcements.js';
import { createAuditRouter } from './routes/audit.js';
import { createAuthRouter } from './routes/auth.js';
import { createConfigurationsRouter } from './routes/configurations.js';
import { createIntentRouter } from './routes/intent.js';
import { createPairingRouter } from './routes/pairing.js';
import { createPrivacyRouter } from './routes/privacy.js';
import { createSiteBrandingRouter } from './routes/siteBranding.js';
import { createDisplayRouter } from './routes/display.js';
import { createMatchLogsRouter } from './routes/matchLogs.js';
import { createGalleryRouter } from './routes/gallery.js';
import { createEnforceGates } from './lib/authGates.js';
import { findUnresolvedPlaceholders } from './lib/privacyNotices.js';
import { reportTotpKeyStatus } from './lib/totpCrypto.js';
import { reportPasskeyStatus, resolvePasskeyRp } from './lib/passkeyRp.js';

const PORT = Number(process.env.PORT) || 3001;
// 127.0.0.1 keeps the API behind a reverse proxy (Baota nginx). All-stack
// self-hosted / direct LAN deployments set HOST=0.0.0.0.
const HOST = process.env.HOST || '127.0.0.1';
const MONGODB_URI = buildMongoUri();
const ALLOWED_ORIGINS = parseAllowedOrigins(process.env.ALLOWED_ORIGINS || 'http://localhost:3000');
// Set to the frontend build output to serve the SPA from this process
// (all-stack self-hosted mode; see deploy/selfhost/README.md). Empty = API-only.
const STATIC_DIR = process.env.STATIC_DIR || '';

function logMongoAuthHelp() {
    console.error('MongoDB authentication failed. Update server/.env with credentials.');
    console.error('Option A — full URI:');
    console.error('  MONGODB_URI=mongodb://USER:PASS@127.0.0.1:27017/debatetimer?authSource=admin');
    console.error('Option B — separate fields:');
    console.error('  MONGODB_USER=your_user');
    console.error('  MONGODB_PASSWORD=your_password');
    console.error('  MONGODB_AUTH_SOURCE=admin');
    console.error('Baota: MongoDB manager → create user for database "debatetimer", then use that user here.');
}

const app = express();
// Baota nginx fronts the API; without this every request shares the proxy IP
// (which would also collapse the per-IP rate-limit buckets).
app.set('trust proxy', 1);
const sse = createSseHub();
const timerSessions = createTimerSessionRegistry({ sse });

app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
// Same-origin requests (STATIC_DIR self-hosted, direct LAN access) bypass the
// allowlist; cross-origin traffic keeps the strict list — see lib/originPolicy.js.
app.use(createCorsMiddleware({ allowedOrigins: ALLOWED_ORIGINS }));
app.use(createUnsafeOriginGuard({ allowedOrigins: ALLOWED_ORIGINS }));

app.get('/health', (_req, res) => {
    res.json({ ok: true });
});

async function start() {
    const client = new MongoClient(MONGODB_URI);
    await client.connect();
    const db = client.db();
    const configurations = db.collection('configurations');
    const users = db.collection('users');
    const sessions = db.collection('sessions');
    const matchLogs = db.collection('match_logs');
    // Admin-managed app settings (registration toggle). Singleton docs with a
    // fixed string _id — unique by construction, no index needed. Included in
    // scripts/backup.js COLLECTIONS so restores keep the toggle.
    const appSettings = db.collection('app_settings');
    // Security and account audit trail (R20, module P-04): append-only, each
    // event expires 184 days after it was written. New collection — starts
    // empty; nothing in the existing collections is migrated or rewritten.
    const auditLogs = db.collection('audit_logs');
    // Sitewide announcement (R21, module P-05): at most one document with the
    // fixed _id 'current', so the default index is enough. Timestamps are
    // epoch-ms numbers, so restores need no date revival and the document
    // holds no account ids (included in scripts/backup.js COLLECTIONS).
    const announcements = db.collection('announcements');

    await db.command({ ping: 1 });

    const migrated = await migrateLegacyConfigurations(configurations, users);
    if (migrated.migrated) {
        console.log(`Migrated ${migrated.migrated} legacy configuration(s) to first admin`);
    }

    const unnamed = await configurations.find({
        $or: [{ name: { $exists: false } }, { name: null }, { name: '' }],
    }).toArray();
    for (const doc of unnamed) {
        const name = String(doc.name || doc._id);
        await configurations.updateOne({ _id: doc._id }, { $set: { name } });
    }

    await users.createIndex({ username: 1 }, { unique: true });
    // One verified email address maps to at most one account (R23, I14).
    // Partial: only documents that actually carry an email sub-document are
    // constrained; a concurrent verification racing another account's claim
    // is rejected here and mapped to 409 by the route.
    await users.createIndex(
        { 'email.address': 1 },
        { unique: true, partialFilterExpression: { 'email.address': { $exists: true } } },
    );
    // The reset-completion lookup scans by token hash (R23): the endpoint is
    // anonymous and unthrottled, so every attempt — hostile ones included —
    // must be an index seek, not a collection scan. Partial for the same
    // reason as above: only accounts with an in-flight reset carry the field.
    await users.createIndex(
        { 'passwordReset.tokenHash': 1 },
        { partialFilterExpression: { 'passwordReset.tokenHash': { $exists: true } } },
    );
    // Same pattern for the email-verification token (R24 D146): EMAIL-VERIFY
    // is anonymous and unthrottled and (since R24) locates the account by the
    // candidate's token hash alone — no _id precondition, so this must be a
    // seek too. Only accounts with an in-flight candidate carry the field.
    await users.createIndex(
        { 'emailPending.tokenHash': 1 },
        { partialFilterExpression: { 'emailPending.tokenHash': { $exists: true } } },
    );
    // R27: passkey credential ids are globally unique (I20). Multikey unique
    // index over users.passkeys[].id: one credential can belong to at most one
    // account and appear at most once per account; passwordless login and the
    // registration occupancy pre-check both seek this index (never a scan on
    // the anonymous endpoint). Accounts without a `passkeys` field would be
    // indexed as null, so the partial filter keeps them out — without it the
    // unique constraint rejects the second account without passkeys (E11000)
    // and the build over existing accounts fails (same pattern as email.address).
    await users.createIndex(
        { 'passkeys.id': 1 },
        { unique: true, partialFilterExpression: { 'passkeys.id': { $exists: true } } },
    );
    await sessions.createIndex({ tokenHash: 1 }, { unique: true });
    await sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
    await configurations.createIndex({ ownerId: 1, name: 1 }, { unique: true });
    await configurations.createIndex(
        { shareToken: 1 },
        { unique: true, partialFilterExpression: { shareToken: { $type: 'string' } } },
    );
    await configurations.createIndex({ updatedAt: -1 });
    await configurations.createIndex(
        { isPublic: 1, updatedAt: -1 },
        { partialFilterExpression: { isPublic: true } },
    );
    await matchLogs.createIndex({ ownerId: 1, savedAt: -1 });
    // TTL index drives retention: MongoDB's TTL monitor (≈60 s cadence)
    // removes documents whose expireAt has passed. Requirements: expireAt is
    // a BSON Date, the collection is not capped and ttlMonitorEnabled is left
    // at its default.
    await auditLogs.createIndex({ expireAt: 1 }, { expireAfterSeconds: 0 });
    await auditLogs.createIndex({ at: -1 });
    await auditLogs.createIndex({ type: 1, at: -1 });
    await auditLogs.createIndex({ subjectUserId: 1, at: -1 });
    await auditLogs.createIndex({ actorUserId: 1, at: -1 });

    const { attachUser, requireAuth, requireAdmin } = createAuthMiddleware({ users, sessions });
    app.use(attachUser);
    // R27: passkey availability is resolved per request from the effective
    // site public address (or the PASSKEY_* override pair) plus the privacy
    // notice constants; the administrator enrolment gate only consults it for
    // an admin with neither authenticator binding nor passkey.
    const resolvePasskey = () => resolvePasskeyRp(appSettings);
    const passkeyReady = async () => (await resolvePasskey()).ready;
    // Post-login gates (privacy-notice confirmation, administrator two-factor
    // enrolment) apply to the API only — static assets and the SPA shell stay
    // reachable so the client can load the page that completes the steps.
    app.use('/api', createEnforceGates({ passkeyReady }));

    app.use('/api/auth', createAuthRouter({
        users,
        sessions,
        configurations,
        appSettings,
        auditLogs,
        requireAuth,
        resolvePasskey,
        passkeyReady,
    }));
    // (R23: the recovery endpoints' own limiters are wired inside the auth
    // router — the per-IP reset brake rides the route, the per-email and
    // per-account keys are checked in their handlers.)
    // Privacy notice read is anonymous and rate-limited per IP; consent
    // acceptance needs a session.
    app.use('/api/privacy', createPrivacyRateLimiter(), createPrivacyRouter({
        users,
        auditLogs,
        requireAuth,
        passkeyReady,
    }));
    // Anonymous public surfaces get in-memory per-IP limits (SSE streams on
    // /display are long-lived and count once at connect). Thresholds are
    // env-tunable with unchanged defaults — see server/.env.example.
    app.use('/api/display', createDisplayRateLimiter(), createDisplayRouter({ configurations, sse, timerSessions }));
    app.use('/api/gallery', createGalleryRateLimiter(), createGalleryRouter({
        configurations,
        requireAuth,
        requireAdmin,
        auditLogs,
    }));
    app.use('/api/configurations', createConfigurationsRouter({
        configurations,
        sse,
        requireAuth,
        timerSessions,
        auditLogs,
    }));
    app.use('/api/session', createPairingRouter({ timerSessions, requireAuth }));
    // D40 (v1.1): host operation intent (three-segment path, owner-only) —
    // rides the same /api/session prefix as pairing.
    app.use('/api/session', createIntentRouter({ configurations, timerSessions, requireAuth }));
    app.use('/api/match-logs', createMatchLogsRouter({ matchLogs, requireAuth }));
    app.use('/api/admin', createAdminRouter({
        users,
        sessions,
        configurations,
        appSettings,
        announcements,
        sse,
        requireAuth,
        requireAdmin,
        auditLogs,
    }));
    app.use('/api/audit', createAuditRouter({ auditLogs, users, requireAuth, requireAdmin }));
    // Announcement reads and the three admin actions; mounted behind the same
    // gate middleware as /api/audit — none of these paths is gate-exempt.
    app.use('/api/announce', createAnnouncementsRouter({
        announcements,
        requireAuth,
        requireAdmin,
        auditLogs,
        users,
    }));

    // Site brand public surface (R26, module P-08): two anonymous reads under
    // one per-IP limiter, mounted like the other public surfaces; the three
    // admin endpoints live on /api/admin above (requireAuth + requireAdmin).
    app.use('/api/site', createSiteBrandingRateLimiter(), createSiteBrandingRouter({ appSettings }));

    // All-stack self-hosted mode: after every API route, serve the frontend
    // build with an SPA fallback. Unknown /api paths stay JSON 404s.
    if (STATIC_DIR) {
        app.use(createStaticSite({ dir: STATIC_DIR }));
    }

    app.listen(PORT, HOST, () => {
        console.log(`DebateTimer API listening on http://${HOST}:${PORT}`);
        if (STATIC_DIR) {
            console.log(`Static site: ${STATIC_DIR} (all-stack mode)`);
        }
        console.log(`CORS origins: ${ALLOWED_ORIGINS.join(', ')}`);
        console.log(`MongoDB database: ${db.databaseName}`);
        if (!reportTotpKeyStatus()) {
            console.error('Administrators will NOT be required to enroll until the key is configured.');
        }
        // R27: one startup warning when passkeys are off (no usable site
        // public address or unfilled privacy-notice placeholders) — never
        // fatal; later changes are reflected per request without a restart.
        resolvePasskeyRp(appSettings)
            .then((result) => reportPasskeyStatus(result))
            .catch((error) => console.error('Passkey status check failed:', error.message));
        const placeholders = findUnresolvedPlaceholders()
            .filter((token) => token !== '{{PRIVACY_EFFECTIVE_DATE}}');
        if (placeholders.length > 0) {
            console.error(`Privacy notice still contains unfilled placeholders: ${placeholders.join(', ')}`);
        }
    });
}

start().catch((error) => {
    if (error.code === 13 || error.codeName === 'Unauthorized') {
        logMongoAuthHelp();
    }
    console.error('Failed to start API server:', error.message || error);
    process.exit(1);
});
