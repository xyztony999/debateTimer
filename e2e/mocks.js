/**
 * Shared /api mocks for the frontend-only E2E suite. Specs intercept network
 * via page.route and serve these — shapes mirror the real API contracts.
 */
export const AUTH_ME = {
    success: true,
    data: { id: 'e2euser', username: 'e2e', role: 'user' },
};
// `mailReady` (R23 D110): no SMTP unless a spec says otherwise, so the email
// card and the forgot-password email form stay folded everywhere by default.
// `passkeyReady` (R27 D36): passkeys are off on this server unless a spec
// switches them on.
export const AUTH_STATUS = {
    success: true,
    data: { hasUsers: true, registrationOpen: false, mailReady: false, passkeyReady: false },
};

/** STATUS with the mail side switched on (the deploy has SMTP configured). */
export function authStatus({ mailReady = true, passkeyReady = false, ...rest } = {}) {
    return {
        success: true,
        data: { hasUsers: true, registrationOpen: false, mailReady, passkeyReady, ...rest },
    };
}

export const CONFIG_DOC = {
    name: 'E2E 赛制',
    schemaVersion: 2,
    debateStages: { sound_check: 30, aff_c1: 120, crossfire_2v2: 90, free_debate: 60 },
    timerSettings: { sound_check: 'single', aff_c1: 'single', crossfire_2v2: 'double', free_debate: 'free' },
    stageOrder: ['sound_check', 'aff_c1', 'crossfire_2v2', 'free_debate'],
    stageLabels: {},
    stageGrace: { aff_c1: 15 },
    stageAutoAdvance: {},
    teamNames: { aff: '红队', neg: '蓝队' },
    stagePid: {},
    pidOptions: { marker: 'mic', lineColor: '#2e7d32' },
};

export const CONFIG_RESPONSE = {
    success: true,
    data: {
        ...CONFIG_DOC,
        shareEnabled: true,
        shareToken: 'e2etoken',
        ownerId: 'e2euser',
        createdAt: Date.now(),
        updatedAt: Date.now(),
    },
};

export const CONFIG_LIST = {
    success: true,
    data: [{ name: CONFIG_DOC.name, createdAt: Date.now(), updatedAt: Date.now(), shareEnabled: true }],
};

export function galleryList(names) {
    return {
        success: true,
        data: {
            items: names.map((name, i) => ({
                id: `g${i}`,
                name,
                stageCount: 9,
                totalSeconds: 1500,
                modeSummary: 'single×8 · free×1',
                updatedAt: Date.now() - i * 1000,
                copies: names.length - i,
            })),
            nextBefore: null,
        },
    };
}

export function snapshotBody(overrides = {}) {
    return {
        seq: 5,
        stageId: 'free_debate',
        stageMode: 'free',
        remainingAffMs: 30_000,
        remainingNegMs: 15_000,
        runningAff: false,
        runningNeg: true,
        activeSide: 'neg',
        phaseAff: 'running',
        phaseNeg: 'running',
        graceAffMs: 0,
        graceNegMs: 0,
        serverTime: Date.now(),
        sessionId: 'e2esession',
        ...overrides,
    };
}

// --- R21: site announcement --------------------------------------------------

/**
 * GET /api/announce/announcement/current with a notice in force — the user
 * view the banner consumes (no status, no offlineAt, no _id).
 */
export function announcementCurrent(overrides = {}) {
    return {
        success: true,
        data: {
            announcement: {
                revision: 2,
                text: 'Server maintenance Dec 25, 8–10 PM.',
                link: null,
                level: 'normal',
                publishedAt: AT_1,
                ...overrides,
            },
        },
    };
}

/** The read with nothing in force: never published, withdrawn or auto-offlined. */
export const NO_ANNOUNCEMENT = { success: true, data: { announcement: null } };

/**
 * GET /api/announce/announcement/detail — the administrator's view with
 * status, the derived hint and `lastAction`, the most recent announcement
 * audit event with its operator's account name (W3); the line is hidden
 * when a mock leaves `lastAction` out (no event left).
 */
export function announcementDetail(overrides = {}) {
    return {
        success: true,
        data: {
            announcement: {
                revision: 2,
                text: announcementCurrent().data.announcement.text,
                link: null,
                level: 'normal',
                publishedAt: AT_1,
                updatedAt: AT_1,
                offlineAt: null,
                status: 'active',
                withdrawnAt: null,
                autoOfflinePassed: false,
                ...overrides,
            },
            lastAction: {
                action: 'announce_published',
                actor: ADMIN_SELF.username,
                at: AT_1,
            },
        },
    };
}

// --- R20: privacy notice, two-step verification, audit log ------------------

/** Pins the interface language before the app boots (the detector reads localStorage first). */
export async function useLanguage(page, lng = 'en') {
    await page.addInitScript((value) => {
        window.localStorage.setItem('debateTimerLang', value);
    }, lng);
}

export const NOTICE_VERSION = '2026.12.1';

/** GET /api/privacy/notices/current — same shape as server/lib/privacyNotices.js. */
export function noticePayload(overrides = {}) {
    return {
        success: true,
        data: {
            version: NOTICE_VERSION,
            effectiveDate: '{{PRIVACY_EFFECTIVE_DATE}}',
            lng: 'en',
            operator: { name: 'E2E Operator', contactEmail: 'ops@example.com' },
            title: 'Privacy Notice',
            intro: 'What this service collects and why.',
            sections: [
                { heading: '1. Information we collect', items: ['Account information.', 'Sign-in records.'] },
                { heading: '7. Contact', items: ['Operator: E2E Operator'] },
            ],
            ...overrides,
        },
    };
}

/** The "session user" every signed-in response shares: { status, id, username, role, pending }. */
export function sessionUser(overrides = {}) {
    return {
        status: 'ok',
        id: 'e2euser',
        username: 'e2e',
        role: 'user',
        pending: [],
        ...overrides,
    };
}

export function meResponse(overrides = {}) {
    return { success: true, data: sessionUser(overrides) };
}

export const ANONYMOUS_ME = { status: 401, json: { success: false, message: 'Authentication required' } };

/** LOGIN for an account with two-step verification on: a ticket, and no session yet. */
export const TOTP_REQUIRED = {
    success: true,
    data: { status: 'totp_required', ticket: 'e2eticket01', expiresIn: 300, passkeyCount: 0 },
};

const E2E_SECRET = 'JBSWY3DPEHPK3PXPK3PXPK3PXPK3PXPK3P';

/** POST /api/auth/totp/setup — the otpauth link and the Base32 key. */
export const TOTP_SETUP = {
    success: true,
    data: {
        otpauthUri: `otpauth://totp/Debate%20Timer:e2e?secret=${E2E_SECRET}&issuer=Debate%20Timer`
            + '&algorithm=SHA1&digits=6&period=30',
        secret: E2E_SECRET,
        expiresIn: 600,
    },
};

/** GET /api/auth/totp/status */
export function totpStatus(overrides = {}) {
    return {
        success: true,
        data: {
            available: true,
            enabled: false,
            enforced: false,
            needsPassword: false,
            recoveryCodesRemaining: null,
            passkeyReady: false,
            passkeyCount: 0,
            ...overrides,
        },
    };
}

export const RECOVERY_CODES = [
    'ABCDE-FGH23', 'JKLMN-PQRST4', 'UVWXY-ZABCD5', 'EFGHI-JKLMN6', 'OPQRS-TUVWX7',
    'YZABC-DEFGH8', 'JKLMN-PQRST9', 'UVWXY-ZABCD2', 'EFGHI-JKLMN3', 'OPQRS-TUVWX4',
];

/** POST /api/auth/totp/confirm — the only time the codes exist in plain text. */
export const TOTP_CONFIRMED = { success: true, data: { recoveryCodes: [...RECOVERY_CODES] } };

export const GATE_REQUIRED_403 = {
    status: 403,
    json: { success: false, code: 'GATE_REQUIRED', message: 'Additional steps are required before continuing', gates: ['privacy_consent'] },
};

/** GET /api/audit/logs/list and /logins/list — `{ items, total, page, pageSize }`. */
export function auditPage(items, { total = items.length, page = 1, pageSize = 20 } = {}) {
    return { success: true, data: { items, total, page, pageSize } };
}

// Fixed instants, so assertions on them do not depend on when the suite runs.
export const AT_1 = Date.UTC(2026, 10, 24, 9, 5, 0);

// --- R26: the anonymous site-branding exit ------------------------------------

/**
 * GET /api/site/branding/current — the five-field public exit. The suite
 * default is the uncustomized site (P-08 API DA-18): every brand surface
 * keeps its built-in value, byte-identical to the pre-R26 app.
 */
export function siteBrandingCurrent(overrides = {}) {
    return {
        success: true,
        data: {
            name: null,
            color: null,
            hasLogo: false,
            logoUrl: null,
            logoUpdatedAt: null,
            ...overrides,
        },
    };
}

/** A customized site, as the R26 brand-follow specs use it. */
export const CUSTOM_BRANDING = Object.freeze({
    name: '辩论社杯计时器',
    color: '#7b1fa2',
    hasLogo: true,
    logoUrl: '/api/site/branding/logo',
    logoUpdatedAt: AT_1,
});

/** GET /api/site/branding/current with the customized site in force. */
export function customBrandingCurrent(overrides = {}) {
    return siteBrandingCurrent({ ...CUSTOM_BRANDING, ...overrides });
}

/** One 1×1 transparent PNG — the Logo bytes the logo endpoint serves. */
export const LOGO_PNG = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
);

/** Route handler body for the Logo endpoint: PNG bytes, nosniff header. */
export function fulfillLogo(route) {
    return route.fulfill({ contentType: 'image/png', body: LOGO_PNG });
}

// --- R26: the site-branding admin record (P-08 BRANDING-CURRENT/SAVE/CLEAR) ---

/**
 * GET /api/admin/site-branding/current — the admin read view (P-08 API
 * §4.4.2). The default is the `default` source: no settings, no Logo, the
 * landing-page switch available (this process serves its own root).
 */
export function siteBrandingAdminCurrent(overrides = {}) {
    const { settings: settingsOverrides, ...rest } = overrides;
    return {
        success: true,
        data: {
            source: 'default',
            settings: {
                siteName: null,
                primaryColor: null,
                publicBaseUrl: null,
                ...(settingsOverrides ?? {}),
            },
            hasLogo: false,
            logo: null,
            logoUrl: null,
            siteMode: 'site',
            siteModeAvailable: true,
            updatedAt: null,
            updatedBy: null,
            ...rest,
        },
    };
}

/** The read view after saving here (source admin): settings filled, Logo set. */
export function siteBrandingAdminSaved(overrides = {}) {
    const { settings: settingsOverrides, ...rest } = overrides;
    return siteBrandingAdminCurrent({
        source: 'admin',
        settings: {
            siteName: 'Debate Cup Timer',
            primaryColor: '#2e7d32',
            publicBaseUrl: 'https://debate.example.org',
            ...(settingsOverrides ?? {}),
        },
        hasLogo: true,
        logo: { width: 512, height: 512, size: 4096, updatedAt: AT_1 },
        logoUrl: '/api/site/branding/logo',
        siteMode: 'site',
        siteModeAvailable: true,
        updatedAt: Date.UTC(2026, 11, 21, 15, 40, 0),
        updatedBy: 'boss',
        ...rest,
    });
}

/** The read view with env fallback values in force (no admin record). */
export function siteBrandingAdminEnv(overrides = {}) {
    return siteBrandingAdminCurrent({
        source: 'env',
        settings: {
            siteName: 'Env Site Name',
            primaryColor: '#4a6fa5',
            publicBaseUrl: 'https://env.example.org',
        },
        ...overrides,
    });
}

/** BRANDING-SAVE 400 — one field refused; `field` sits at the envelope top. */
export function BRANDING_FIELD_ERROR(field, message) {
    return { status: 400, json: { success: false, message, field } };
}

/** BRANDING-PUBLIC-LOGO 404 — no Logo is set (the client keeps its built-in). */
export const LOGO_NOT_FOUND = {
    status: 404,
    json: { success: false, message: 'Logo not found' },
};

/** One administrator audit entry, shaped like server/lib/auditLog.js `toAuditItem`. */
export function auditItem({ n = 1, ...overrides } = {}) {
    return {
        id: `evt-${n}`,
        type: 'login_succeeded',
        result: 'success',
        at: AT_1 + n * 60_000,
        actor: { id: 'u1', username: 'alice' },
        subject: { id: 'u1', username: 'alice' },
        ip: '203.0.113.7',
        detail: {},
        anonymized: false,
        ...overrides,
    };
}

/** One entry of "my sign-in history", shaped like `toLoginItem`. */
export function loginItem({ n = 1, ...overrides } = {}) {
    return {
        id: `login-${n}`,
        type: 'login_succeeded',
        result: 'success',
        at: AT_1 + n * 60_000,
        ip: '203.0.113.7',
        detail: {},
        ...overrides,
    };
}

/** The administrator the suite signs in as, as GET /api/admin/users lists it. */
export const ADMIN_SELF = {
    id: 'admin1',
    username: 'boss',
    role: 'admin',
    disabled: false,
    totpEnabled: true,
    createdAt: Date.UTC(2026, 9, 31, 14, 17, 45),
    emailMasked: null,
    emailStatus: 'unbound',
    emailPendingMasked: null,
};

/** One more account, as GET /api/admin/users lists it. */
export function adminUser(overrides = {}) {
    return {
        id: 'u2',
        username: 'bob',
        role: 'user',
        disabled: false,
        totpEnabled: false,
        passkeyCount: 0,
        createdAt: Date.UTC(2026, 10, 1, 6, 13, 18),
        emailMasked: null,
        emailStatus: 'unbound',
        emailPendingMasked: null,
        ...overrides,
    };
}

// --- R24: the partitioned admin areas ----------------------------------------

/**
 * One registration-setting read (D-02 S1): the server default in force
 * unless a spec overrides the fields.
 */
export function registrationSetting(overrides = {}) {
    return {
        registrationOpen: false,
        source: 'env',
        envDefault: false,
        updatedAt: null,
        updatedBy: null,
        ...overrides,
    };
}

/**
 * GET /api/admin/overview/summary (D-01 A10 v1.4): the live aggregates the
 * card home page reads in one go. `mail` is the P-06 mail status object
 * (configured / source / userVisible / missing); `templateCount` and
 * `publicTemplateCount` feed the templates card.
 */
export function overviewSummary(overrides = {}) {
    return {
        success: true,
        data: {
            userCount: 12,
            newUsers7d: 2,
            templateCount: 24,
            publicTemplateCount: 6,
            registration: registrationSetting({ source: 'env' }),
            announcement: null,
            mail: {
                configured: false,
                source: 'env',
                userVisible: false,
                missing: ['host', 'from', 'link_base'],
            },
            selfTotp: { enabled: true, passkeyCount: 0 },
            recentAudit: {
                items: [
                    auditItem({ n: 2, type: 'login_succeeded', actor: { id: 'u1', username: ADMIN_SELF.username }, subject: null }),
                    auditItem({ n: 1, type: 'registered', actor: { id: 'u3', username: 'carol' }, subject: { id: 'u3', username: 'carol' } }),
                ],
                total: 128,
            },
            ...overrides,
        },
    };
}

/** POST /api/admin/mail/test — the SMTP call went through (D161). */
export const MAIL_TEST_SENT = { success: true, data: { sent: true } };

/**
 * POST /api/admin/mail/test — the SMTP call answered, and it refused: a
 * readable, sanitized reason, no secrets (the mailer's describeDeliveryError
 * shape).
 */
export function mailTestFailed(reason = '535 5.7.8 [address] the credentials were refused') {
    return { success: true, data: { sent: false, reason } };
}

/** POST /api/admin/mail/test — the per-account rate limit answered 429. */
export const MAIL_TEST_RATE_LIMITED = {
    status: 429,
    json: { success: false, message: 'Too many test emails' },
    headers: { 'Retry-After': '300' },
};

/** POST /api/admin/mail/test — the service is not configured (R25: 503). */
export const MAIL_TEST_NOT_CONFIGURED = {
    status: 503,
    json: { success: false, message: 'Email features are not available on this server' },
};

// --- R25: the mail service settings (P-06 MAIL-SET-*) -------------------------

const EMPTY_MAIL_SETTINGS = Object.freeze({
    host: '',
    port: 587,
    security: 'starttls',
    user: '',
    fromName: '',
    fromAddress: '',
    linkBase: '',
});

const SAVED_MAIL_SETTINGS = Object.freeze({
    host: 'smtp.example.com',
    port: 587,
    security: 'starttls',
    user: 'noreply@example.com',
    fromName: 'Debate Match Timer',
    fromAddress: 'noreply@example.com',
    linkBase: 'https://debatetimer.example',
});

/**
 * GET /api/admin/mail-settings/current — the read view (P-06 API §4.4.9):
 * non-secret settings plus the two-level status. The default is the
 * unconfigured server default: no settings filled in, host / sender / site
 * address missing.
 */
export function mailSettingsCurrent(overrides = {}) {
    const { settings: settingsOverrides, ...rest } = overrides;
    const data = {
        configured: false,
        source: 'env',
        userVisible: false,
        missing: ['host', 'from', 'link_base'],
        hasPassword: false,
        settings: { ...EMPTY_MAIL_SETTINGS, ...(settingsOverrides ?? {}) },
        updatedAt: null,
        updatedBy: null,
        ...rest,
    };
    // A configured service has no missing categories unless a spec says so.
    if (overrides.missing === undefined && data.configured) {
        data.missing = [];
    }
    return { success: true, data };
}

/** MAIL-SET-SAVE 200 — the read view after saving here (source admin). */
export function mailSettingsSaved(overrides = {}) {
    const { settings: settingsOverrides, ...rest } = overrides;
    return {
        success: true,
        data: {
            configured: true,
            source: 'admin',
            userVisible: false,
            missing: [],
            hasPassword: true,
            settings: { ...SAVED_MAIL_SETTINGS, ...(settingsOverrides ?? {}) },
            updatedAt: Date.UTC(2026, 11, 19, 14, 2, 0),
            updatedBy: 'boss',
            ...rest,
        },
    };
}

/** MAIL-SET-CLEAR 200 — back to the server's default settings (source env). */
export function mailSettingsCleared(overrides = {}) {
    return mailSettingsCurrent(overrides);
}

/** MAIL-SET-SAVE 400 — one field refused; `field` sits at the envelope top. */
export function MAIL_SETTINGS_FIELD_ERROR(field, message) {
    return { status: 400, json: { success: false, message, field } };
}

/** MAIL-SET-SAVE 400 — passwords cannot be stored on this server (no field). */
export const MAIL_SETTINGS_NO_KEY = {
    status: 400,
    json: { success: false, message: 'Passwords cannot be saved on this server yet' },
};

// --- R24: the admin mail templates -------------------------------------------

/** One template as MAIL-TPL-CURRENT lists it (P-06 API §4.4.3). */
export function mailTemplate({ type = 'password_reset', language = 'zh-Hans', edited = false, subject, html, ...rest } = {}) {
    const defaults = {
        'password_reset': {
            'zh-Hans': { subject: '重置你的 Debate Match Timer 密码', html: '<p>有人请求重置与这个邮箱关联的…</p><a href="{{link}}">设置新密码</a>' },
            'en': { subject: 'Reset your Debate Match Timer password', html: '<p>Someone asked to reset…</p><a href="{{link}}">Choose a new password</a>' },
            'fr-CA': { subject: 'Réinitialiser votre mot de passe Debate Match Timer', html: '<p>Quelqu’un a demandé…</p><a href="{{link}}">Choisir un nouveau mot de passe</a>' },
        },
        'email_verify': {
            'zh-Hans': { subject: '确认你的 Debate Match Timer 邮箱', html: '<p>有人为这个邮箱关联的…</p><a href="{{link}}">完成验证</a>' },
            'en': { subject: 'Confirm your Debate Match Timer email', html: '<p>Someone started email verification…</p><a href="{{link}}">Finish the verification</a>' },
            'fr-CA': { subject: 'Confirmer votre adresse courriel Debate Match Timer', html: '<p>Quelqu’un a lancé la vérification…</p><a href="{{link}}">Terminer la vérification</a>' },
        },
    }[type][language];
    const hasCustom = typeof subject === 'string' || typeof html === 'string';
    const effective = hasCustom || edited
        ? { subject: subject ?? defaults.subject, html: html ?? `<p>Custom body</p><a href="{{link}}">go</a>` }
        : defaults;
    return {
        type,
        language,
        edited: edited || hasCustom,
        subject: effective.subject,
        html: effective.html,
        updatedAt: (edited || hasCustom) ? Date.UTC(2026, 11, 19, 10, 30, 0) : null,
        updatedBy: (edited || hasCustom) ? 'boss' : null,
        defaultSubject: defaults.subject,
        defaultHtml: defaults.html,
        ...rest,
    };
}

/**
 * GET /api/admin/mail-templates/current — the six templates, fixed order,
 * with the `mail` status object alongside (MAIL-TPL-CURRENT v1.2: replaces
 * the old `mailReady`; the mail area itself no longer reads it).
 */
export function mailTemplatesCurrent({ mail, overrides = {} } = {}) {
    const templates = [];
    for (const type of ['password_reset', 'email_verify']) {
        for (const language of ['zh-Hans', 'en', 'fr-CA']) {
            templates.push(mailTemplate({ type, language, ...(overrides[`${type}:${language}`] ?? {}) }));
        }
    }
    return {
        success: true,
        data: {
            mail: mail ?? { configured: false, source: 'env', userVisible: false, missing: ['host', 'from', 'link_base'] },
            templates,
        },
    };
}

/** POST /api/admin/mail-templates/save — echoes the stored, sanitized copy. */
export function mailTemplateSaved({ type, language, subject, html }) {
    return {
        success: true,
        data: mailTemplate({
            type, language, edited: true, subject, html,
            updatedAt: Date.UTC(2026, 11, 19, 11, 0, 0), updatedBy: 'boss',
        }),
    };
}

/** POST /api/admin/mail-templates/reset — the template is the default again. */
export function mailTemplateReset({ type, language }) {
    return { success: true, data: mailTemplate({ type, language, edited: false }) };
}

// --- R23: password recovery and the account's email --------------------------

/** A one-time link token, shaped like the server's (64 hex). */
export const RESET_TOKEN = 'e2e'.concat('a'.repeat(61));

/** POST /api/auth/password/request-reset — the unified answer (D94). */
export const RESET_EMAIL_SENT = { success: true };

/** POST /api/auth/password/reset — the success sentence carries no data. */
export const PASSWORD_RESET_DONE = {
    success: true,
    message: 'Password has been reset. You can now sign in with your new password.',
};

/** POST /api/auth/email/request-verification — a binding just started. */
export function emailRequested(action = 'bind') {
    return { success: true, data: { action, expiresIn: 86400 } };
}

/** POST /api/auth/email/verify — the candidate became the verified address. */
export function emailVerified(address = 'e2e@example.com') {
    return { success: true, data: { email: address, action: 'bind' } };
}

/** POST /api/admin/password-reset/issue — the link, shown once (D-01 A8). */
export function resetLinkIssued(token = RESET_TOKEN) {
    return {
        success: true,
        data: {
            resetLink: `https://debatetimer.tonyxyz.com/reset-password?token=${token}`,
            expiresIn: 86400,
        },
    };
}

/** 400 EMAIL_FORMAT — the address shape was refused. */
export const EMAIL_FORMAT_400 = {
    status: 400,
    json: { success: false, code: 'EMAIL_FORMAT', message: 'Please enter a valid email address' },
};

/** 400 PASSWORD_REQUIRED — the D111 protocol: the proof was not given yet. */
export const PASSWORD_REQUIRED_400 = {
    status: 400,
    json: {
        success: false,
        code: 'PASSWORD_REQUIRED',
        message: 'Password is required to change email settings',
    },
};

/** 400 Password is incorrect — the proof was given and refused. */
export const WRONG_PASSWORD_400 = {
    status: 400,
    json: { success: false, message: 'Password is incorrect' },
};

/** 400 LINK_INVALID — invalid, expired and used links all answer this. */
export const LINK_INVALID_400 = {
    status: 400,
    json: {
        success: false,
        code: 'LINK_INVALID',
        message: 'Reset link is invalid or expired, please contact the administrator or request a new email',
    },
};

/** 409 EMAIL_TAKEN — another account already uses the address. */
export const EMAIL_TAKEN_409 = {
    status: 409,
    json: { success: false, code: 'EMAIL_TAKEN', message: 'This email is already in use by another account' },
};

/**
 * 409 EMAIL_TAKEN from REGISTER (R24 D27): the sign-up's own sentence — a
 * verified address elsewhere — with both ways out named in the UI wording.
 */
export const REGISTER_EMAIL_TAKEN_409 = {
    status: 409,
    json: { success: false, code: 'EMAIL_TAKEN', message: 'This email is already in use' },
};

/** 503 EMAIL_UNAVAILABLE — the server has no SMTP. */
export const EMAIL_UNAVAILABLE_503 = {
    status: 503,
    json: { success: false, code: 'EMAIL_UNAVAILABLE', message: 'Email features are not available on this server' },
};

// --- R27: passkeys ------------------------------------------------------------

/** A 32-byte challenge, base64url (43 characters, no padding). */
export const PASSKEY_CHALLENGE = Buffer.alloc(32, 7).toString('base64url');

/** The credential identifiers the verify options and the list fixture share. */
export const PASSKEY_CREDENTIAL_IDS = ['Y3JlZC0x', 'Y3JlZC0y'];

/** What the fake authenticator returns for navigator.credentials.get() (toJSON shape). */
export const PASSKEY_ASSERTION = {
    id: PASSKEY_CREDENTIAL_IDS[0],
    rawId: PASSKEY_CREDENTIAL_IDS[0],
    type: 'public-key',
    response: {
        clientDataJSON: 'Y2xpZW50RGF0YQ',
        authenticatorData: 'YXV0aGVudGljYXRvckRhdGE',
        signature: 'c2lnbmF0dXJl',
        userHandle: null,
    },
};

/** What the fake authenticator returns for navigator.credentials.create() (toJSON shape). */
export const PASSKEY_REGISTRATION = {
    id: 'Y3JlZC1uZXc',
    rawId: 'Y3JlZC1uZXc',
    type: 'public-key',
    response: {
        clientDataJSON: 'Y2xpZW50RGF0YQ',
        attestationObject: 'YXR0ZXN0YXRpb24',
        publicKey: 'cHVibGljS2V5',
        publicKeyAlgorithm: -7,
        transports: ['internal'],
    },
};

/** POST /api/auth/passkey/request-login — the passwordless assertion options. */
export const PASSKEY_LOGIN_OPTIONS = {
    success: true,
    data: {
        publicKey: {
            challenge: PASSKEY_CHALLENGE,
            rpId: 'debatetimer.tonyxyz.com',
            timeout: 300000,
            userVerification: 'required',
        },
        expiresIn: 300,
    },
};

/** POST /api/auth/passkey/request-verify — the second-factor options for this account. */
export const PASSKEY_VERIFY_OPTIONS = {
    success: true,
    data: {
        publicKey: {
            challenge: PASSKEY_CHALLENGE,
            rpId: 'debatetimer.tonyxyz.com',
            timeout: 300000,
            userVerification: 'required',
            allowCredentials: PASSKEY_CREDENTIAL_IDS.map((id) => ({ type: 'public-key', id })),
        },
        expiresIn: 300,
    },
};

/** POST /api/auth/passkey/setup — the registration options. */
export const PASSKEY_SETUP_OPTIONS = {
    success: true,
    data: {
        publicKey: {
            rp: { id: 'debatetimer.tonyxyz.com', name: 'Debate Match Timer' },
            user: { id: 'dXNlcmlk', name: 'boss', displayName: 'boss' },
            challenge: PASSKEY_CHALLENGE,
            pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
            timeout: 300000,
            excludeCredentials: [],
            attestation: 'none',
            authenticatorSelection: { residentKey: 'required', userVerification: 'required' },
        },
        expiresIn: 300,
    },
};

export const PASSKEY_ITEM = {
    id: PASSKEY_CREDENTIAL_IDS[0],
    name: '我的手机',
    addedAt: Date.UTC(2026, 11, 25, 9, 0, 0),
    lastUsedAt: Date.UTC(2026, 11, 26, 9, 0, 0),
};

/** One passkey row as PASSKEY-LIST returns it; override whatever a spec needs. */
export function passkeyItem(overrides = {}) {
    return {
        id: PASSKEY_CREDENTIAL_IDS[0],
        name: '我的手机',
        addedAt: Date.UTC(2026, 11, 25, 9, 0, 0),
        lastUsedAt: Date.UTC(2026, 11, 26, 9, 0, 0),
        ...overrides,
    };
}

/** GET /api/auth/passkey/list — two entries, one never used (account spec §5.1a). */
export const PASSKEY_LIST = {
    success: true,
    data: {
        limit: 5,
        passkeys: [
            PASSKEY_ITEM,
            {
                id: PASSKEY_CREDENTIAL_IDS[1],
                name: '笔记本',
                addedAt: Date.UTC(2026, 11, 25, 9, 10, 0),
                lastUsedAt: null,
            },
        ],
    },
};

/** GET /api/auth/passkey/list with nothing added. */
export const PASSKEY_EMPTY = { success: true, data: { limit: 5, passkeys: [] } };

/** GET /api/auth/passkey/list at the limit (five rows). */
export const PASSKEY_FULL = {
    success: true,
    data: {
        limit: 5,
        passkeys: Array.from({ length: 5 }, (_, index) => passkeyItem({
            id: `Y3JlZC0${index + 1}`,
            name: `Key ${index + 1}`,
            addedAt: Date.UTC(2026, 11, 25, 9, index, 0),
            lastUsedAt: index === 0 ? Date.UTC(2026, 11, 26, 9, 0, 0) : null,
        })),
    },
};

/** POST /api/auth/passkey/setup/confirm-style success: the new list. */
export function passkeyList(passkeys = PASSKEY_LIST.data.passkeys, limit = 5) {
    return { success: true, data: { limit, passkeys } };
}

/** 401 PASSKEY-LOGIN: one uniform answer (no code, no attempts). */
export const PASSKEY_LOGIN_401 = {
    status: 401,
    json: { success: false, message: 'Passkey verification failed' },
};

/** 400 CHALLENGE_INVALID: the challenge is spent or expired. */
export const PASSKEY_CHALLENGE_400 = {
    status: 400,
    json: { success: false, code: 'CHALLENGE_INVALID', message: 'The passkey request has expired, please try again' },
};

/** 403 Account is disabled. */
export const PASSKEY_DISABLED_403 = {
    status: 403,
    json: { success: false, message: 'Account is disabled' },
};

/** 429 per-IP limit with a Retry-After header (rateLimit.js body). */
export const PASSKEY_RATE_429 = {
    status: 429,
    headers: { 'Retry-After': '119' },
    json: { success: false, message: 'Too many requests, please retry later' },
};

/** 503 PASSKEY_UNAVAILABLE. */
export const PASSKEY_UNAVAILABLE_503 = {
    status: 503,
    json: { success: false, code: 'PASSKEY_UNAVAILABLE', message: 'Passkey sign-in is not available on this server' },
};

/** 400 TICKET_INVALID on the second-factor passkey endpoints. */
export const PASSKEY_TICKET_INVALID_400 = {
    status: 400,
    json: { success: false, code: 'TICKET_INVALID', message: 'Verification session expired or invalid' },
};

/** 401 PASSKEY-VERIFY with the remaining attempts. */
export function passkeyVerify401(attemptsRemaining = 4) {
    return {
        status: 401,
        json: {
            success: false,
            message: 'Passkey verification failed',
            data: { attemptsRemaining },
        },
    };
}

/** 429 PASSKEY-VERIFY: the account's passkey attempt limit; the ticket is voided. */
export const PASSKEY_VERIFY_429 = {
    status: 429,
    headers: { 'Retry-After': '119' },
    json: { success: false, message: 'Too many verification attempts, please try again later' },
};

/** 400 PASSKEY_TAKEN. */
export const PASSKEY_TAKEN_400 = {
    status: 400,
    json: { success: false, code: 'PASSKEY_TAKEN', message: 'This passkey is already added' },
};

/** 400 PASSKEY_VERIFICATION_FAILED. */
export const PASSKEY_VERIFICATION_FAILED_400 = {
    status: 400,
    json: { success: false, code: 'PASSKEY_VERIFICATION_FAILED', message: 'Passkey verification failed, please try again or use another device' },
};

/** 400 PASSKEY_LIMIT_REACHED. */
export const PASSKEY_LIMIT_REACHED_400 = {
    status: 400,
    json: { success: false, code: 'PASSKEY_LIMIT_REACHED', message: 'You can add at most 5 passkeys. Remove one to add another.' },
};

/** 400 PASSWORD_REQUIRED from PASSKEY-SETUP. */
export const PASSKEY_PASSWORD_REQUIRED_400 = {
    status: 400,
    json: { success: false, code: 'PASSWORD_REQUIRED', message: 'Password is required to add a passkey' },
};

/** 400 wrong password from PASSKEY-SETUP / PASSKEY-REMOVE. */
export const PASSKEY_WRONG_PASSWORD_400 = {
    status: 400,
    json: { success: false, message: 'Password is incorrect' },
};

/** 400 PASSWORD_REQUIRED from PASSKEY-REMOVE (always needs the password). */
export const PASSKEY_REMOVE_PASSWORD_REQUIRED_400 = {
    status: 400,
    json: { success: false, code: 'PASSWORD_REQUIRED', message: 'Password is required to remove a passkey' },
};

/** 400 PASSKEY_NAME_INVALID from PASSKEY-SETUP / PASSKEY-CONFIRM / PASSKEY-RENAME. */
export const PASSKEY_NAME_INVALID_400 = {
    status: 400,
    json: { success: false, code: 'PASSKEY_NAME_INVALID', message: 'Passkey name must be 1–64 characters' },
};

/** 404 PASSKEY_NOT_FOUND from PASSKEY-RENAME / PASSKEY-REMOVE. */
export const PASSKEY_NOT_FOUND_404 = {
    status: 404,
    json: { success: false, code: 'PASSKEY_NOT_FOUND', message: 'Passkey not found' },
};

/** 403 PASSKEY_LAST_METHOD: an administrator's last passkey cannot be removed. */
export const PASSKEY_LAST_METHOD_403 = {
    status: 403,
    json: {
        success: false,
        code: 'PASSKEY_LAST_METHOD',
        message: 'Administrators need two-factor verification or a passkey. Add another passkey or turn on two-factor verification before removing this one.',
    },
};

/**
 * Replaces navigator.credentials and PublicKeyCredential in the page before
 * the app boots (R27 D329, login PageSpec §5.14):
 *
 *   form 'autofill'     both probes answer true (conditional mediation on)
 *   form 'button'       conditional mediation false, WebAuthn otherwise there
 *   form 'unsupported'  no PublicKeyCredential and no navigator.credentials
 *
 * `behaviour` drives navigator.credentials.get: 'success' (a conditional
 * call stays pending until aborted, as a browser waiting on autofill does),
 * 'autofillSuccess' (a conditional call resolves at once — picking a listed
 * passkey), 'cancel' (NotAllowedError), 'security' (SecurityError) or 'hang'.
 * `createBehaviour` drives navigator.credentials.create: 'success', 'cancel',
 * 'security', 'invalidState' or 'hang'.
 *
 * Every call is recorded in window.__passkeyCalls with its mediation, challenge
 * (base64url), rpId, decoded allow/exclude credential ids, and an `aborted`
 * flag that flips when the call's signal fires.
 */
export async function mockPasskeyCredentials(page, options = {}) {
    const {
        form = 'autofill',
        behaviour = 'success',
        createBehaviour = 'success',
    } = options;
    await page.addInitScript((config) => {
        window.__passkeyCalls = [];
        const toBytes = (value) => {
            if (!value) {
                return null;
            }
            if (typeof ArrayBuffer !== 'undefined' && value instanceof ArrayBuffer) {
                return new Uint8Array(value);
            }
            if (ArrayBuffer.isView(value)) {
                return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
            }
            return null;
        };
        const b64url = (value) => {
            const bytes = toBytes(value);
            if (!bytes) {
                return null;
            }
            let binary = '';
            for (const byte of bytes) {
                binary += String.fromCharCode(byte);
            }
            return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        };
        const describe = (method, callOptions = {}) => {
            const publicKey = callOptions.publicKey ?? {};
            const ids = (list) => (Array.isArray(list) ? list.map((item) => (
                typeof item?.id === 'string' ? item.id : b64url(item?.id)
            )) : null);
            const record = {
                method,
                mediation: callOptions.mediation ?? 'optional',
                hasSignal: Boolean(callOptions.signal),
                aborted: false,
                challenge: b64url(publicKey.challenge),
                rpId: publicKey.rpId ?? publicKey.rp?.id ?? null,
                timeout: publicKey.timeout ?? null,
                userVerification: publicKey.userVerification
                    ?? publicKey.authenticatorSelection?.userVerification ?? null,
                allowCredentials: ids(publicKey.allowCredentials),
                excludeCredentials: ids(publicKey.excludeCredentials),
                userName: publicKey.user?.name ?? null,
                residentKey: publicKey.authenticatorSelection?.residentKey ?? null,
            };
            window.__passkeyCalls.push(record);
            if (callOptions.signal) {
                const mark = () => {
                    record.aborted = true;
                };
                if (callOptions.signal.aborted) {
                    mark();
                } else {
                    callOptions.signal.addEventListener('abort', mark, { once: true });
                }
            }
            return record;
        };
        const makeError = (name, message) => {
            try {
                return new DOMException(message, name);
            } catch {
                const error = new Error(message);
                error.name = name;
                return error;
            }
        };
        const hang = (signal) => new Promise((resolve, reject) => {
            const abort = () => reject(makeError('AbortError', 'The request was aborted.'));
            if (signal?.aborted) {
                abort();
                return;
            }
            signal?.addEventListener('abort', abort, { once: true });
        });
        const wrap = (payload) => ({ ...payload, toJSON: () => payload });
        if (config.form === 'unsupported') {
            try {
                Object.defineProperty(navigator, 'credentials', { value: undefined, configurable: true });
            } catch {
                // Navigator locked down in this engine; the probe below still fails.
            }
            try {
                delete window.PublicKeyCredential;
            } catch {
                // Fall through to the assignment below.
            }
            try {
                Object.defineProperty(window, 'PublicKeyCredential', { value: undefined, configurable: true });
            } catch {
                // Already gone.
            }
            return;
        }
        function FakePublicKeyCredential() {}
        FakePublicKeyCredential.isConditionalMediationAvailable = () => Promise.resolve(config.form === 'autofill');
        FakePublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable = () => Promise.resolve(true);
        window.PublicKeyCredential = FakePublicKeyCredential;
        const credentials = {
            async get(callOptions = {}) {
                const conditional = callOptions.mediation === 'conditional';
                describe('get', callOptions);
                let mode = config.behaviour;
                if (conditional && mode === 'success') {
                    // A conditional request waits for the visitor to pick a
                    // saved passkey, or to move on (then it is aborted).
                    mode = 'hang';
                }
                if (mode === 'hang') {
                    return hang(callOptions.signal);
                }
                if (mode === 'cancel') {
                    throw makeError('NotAllowedError', 'The operation either timed out or was not allowed.');
                }
                if (mode === 'security') {
                    throw makeError('SecurityError', 'This is an invalid domain.');
                }
                return wrap(config.assertion);
            },
            async create(callOptions = {}) {
                describe('create', callOptions);
                if (config.createBehaviour === 'hang') {
                    return hang(callOptions.signal);
                }
                if (config.createBehaviour === 'cancel') {
                    throw makeError('NotAllowedError', 'The operation either timed out or was not allowed.');
                }
                if (config.createBehaviour === 'security') {
                    throw makeError('SecurityError', 'This is an invalid domain.');
                }
                if (config.createBehaviour === 'invalidState') {
                    throw makeError('InvalidStateError', 'The authenticator is already registered.');
                }
                return wrap(config.registration);
            },
        };
        try {
            Object.defineProperty(navigator, 'credentials', { value: credentials, configurable: true });
        } catch {
            navigator.credentials = credentials;
        }
    }, {
        form,
        behaviour,
        createBehaviour,
        assertion: options.assertion ?? PASSKEY_ASSERTION,
        registration: options.registration ?? PASSKEY_REGISTRATION,
    });
}

/**
 * Installs the standard anonymous/auth API surface used by app bootstrap.
 *
 * Third-party font requests are cut off here so a run never depends on
 * Google Fonts being reachable: the page must render from the local bundle.
 */
export async function mockBaseApi(page) {
    await page.route('https://fonts.googleapis.com/**', (route) => route.abort());
    await page.route('https://fonts.gstatic.com/**', (route) => route.abort());
    await page.route('**/api/auth/status', (route) => route.fulfill({ json: AUTH_STATUS }));
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: AUTH_ME }));
    await page.route('**/api/auth/logout', (route) => route.fulfill({ json: { success: true } }));
    await page.route('**/api/configurations/stream**', (route) =>
        route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': connected\n\n' }));
    await page.route('**/api/configurations', (route) => route.fulfill({ json: CONFIG_LIST }));
    // Any named configuration: GET returns the doc (bootstrap probes the
    // default name before falling back to the list), PUT accepts saves.
    await page.route('**/api/configurations/**', (route) => {
        if (route.request().method() === 'GET') {
            return route.fulfill({ json: CONFIG_RESPONSE });
        }
        return route.fulfill({ json: { success: true, data: {} } });
    });
    // "Account and security" and the audit log: nothing switched on and
    // nothing recorded unless a spec says otherwise (a spec registers its own
    // handler afterwards, which then takes precedence).
    await page.route('**/api/auth/totp/status', (route) => route.fulfill({ json: totpStatus() }));
    await page.route('**/api/audit/logs/list**', (route) => route.fulfill({ json: auditPage([]) }));
    await page.route('**/api/audit/logins/list**', (route) => route.fulfill({ json: auditPage([]) }));
    // The admin areas (R24): every area reads only its own endpoint, and the
    // defaults here keep a stray area visit from failing a spec — an
    // overriding route registered later takes precedence.
    await page.route('**/api/admin/users', (route) => route.fulfill({ json: { success: true, data: [] } }));
    await page.route('**/api/admin/configurations', (route) => route.fulfill({ json: { success: true, data: [] } }));
    await page.route('**/api/admin/settings/registration', (route) =>
        route.fulfill({ json: { success: true, data: registrationSetting() } }));
    await page.route('**/api/admin/overview/summary', (route) =>
        route.fulfill({ json: overviewSummary() }));
    await page.route('**/api/admin/mail/test', (route) => route.fulfill({ json: MAIL_TEST_SENT }));
    // The mail area's six templates (R24): all defaults unless a spec says
    // otherwise — an overriding route registered later takes precedence.
    await page.route('**/api/admin/mail-templates/current', (route) =>
        route.fulfill({ json: mailTemplatesCurrent() }));
    // The mail service read view (R25): unconfigured server default unless a
    // spec overrides it.
    await page.route('**/api/admin/mail-settings/current', (route) =>
        route.fulfill({ json: mailSettingsCurrent() }));
    // The site-branding admin read view (R26): the uncustomized site unless a
    // spec overrides it — an overriding route registered later takes
    // precedence.
    await page.route('**/api/admin/site-branding/current', (route) =>
        route.fulfill({ json: siteBrandingAdminCurrent() }));
    // The site announcement (R21): nothing in force unless a spec says
    // otherwise, so the banner stays hidden on every page.
    await page.route('**/api/announce/announcement/current', (route) =>
        route.fulfill({ json: NO_ANNOUNCEMENT }));
    await page.route('**/api/announce/announcement/detail', (route) =>
        route.fulfill({ json: NO_ANNOUNCEMENT }));
    // The anonymous branding exit (R26): the uncustomized site unless a spec
    // says otherwise, so the app root's one brand read keeps every page on
    // its built-in look — an overriding route registered later takes
    // precedence. The logo endpoint answers 404 like the server does when
    // no Logo is set.
    await page.route('**/api/site/branding/current', (route) =>
        route.fulfill({ json: siteBrandingCurrent() }));
    await page.route('**/api/site/branding/logo**', (route) =>
        route.fulfill(LOGO_NOT_FOUND));
    // The nine passkey endpoints (R27): the server with passkeys switched off
    // answers 503 everywhere and an empty list. A spec registering its own
    // route afterwards takes precedence.
    await page.route('**/api/auth/passkey/list', (route) => route.fulfill({ json: PASSKEY_EMPTY }));
    for (const action of ['request-login', 'login', 'request-verify', 'verify', 'setup', 'confirm', 'rename', 'remove']) {
        await page.route(`**/api/auth/passkey/${action}`, (route) => route.fulfill(PASSKEY_UNAVAILABLE_503));
    }
}
