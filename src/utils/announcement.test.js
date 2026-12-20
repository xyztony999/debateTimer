import { describe, it, expect, beforeEach } from 'bun:test';
import i18n from '../i18n';
import {
    ANNOUNCE_DISMISSED_KEY,
    ANNOUNCE_TEXT_MAX_LENGTH,
    announceActionErrorKey,
    announcementSeverity,
    announcementTextLength,
    announcementTimeSegments,
    announceOfflineAtFromInput,
    announcementOnDisplay,
    cleanAnnouncementLink,
    editFormFromAnnouncement,
    epochMsToLocalInput,
    isAnnouncementTextValid,
    isBannerPath,
    isValidAnnouncementLink,
    readDismissedRevision,
    shouldShowAnnouncement,
    storeDismissedRevision,
} from './announcement.js';

// R21 (module P-05): the banner's visibility and device-side dismissal, and
// the checks the administrator's card repeats before asking the server. The
// helpers are pure, so every branch runs here without a DOM.

const NOTICE = Object.freeze({
    revision: 3,
    text: 'Maintenance tonight.',
    link: null,
    level: 'normal',
    publishedAt: Date.UTC(2026, 11, 24, 9, 0, 0),
});

/** Swaps the global window (and its localStorage) for the duration of `run`. */
function withWindow(localStorageValue, run) {
    const previous = globalThis.window;
    globalThis.window = localStorageValue === undefined ? undefined : { localStorage: localStorageValue };
    try {
        run();
    } finally {
        globalThis.window = previous;
    }
}

function fakeStorage({ refuseWrites = false } = {}) {
    const map = new Map();
    return {
        getItem: (key) => (map.has(key) ? map.get(key) : null),
        setItem: (key, value) => {
            if (refuseWrites) {
                throw new Error('quota');
            }
            map.set(key, String(value));
        },
    };
}

describe('isBannerPath (P-05 PRD §5.4, D66; R24 banner册 v1.1 §1.2)', () => {
    it('admits the four whitelisted page families', () => {
        for (const path of ['/', '/settings', '/records', '/records/r1', '/admin']) {
            expect(`${path} -> ${isBannerPath(path)}`).toBe(`${path} -> true`);
        }
    });

    // R24 partitioning (D151/D153): the settings tabs and the seven admin
    // areas are sub-URLs of the same page families — the display surface
    // neither grows nor shrinks, so each family regex covers all of them.
    // (The banner matches location.pathname, so queries never reach here.)
    it('admits the three settings tabs and the seven admin areas', () => {
        for (const path of [
            '/settings/timer', '/settings/account',
            '/admin', '/admin/users', '/admin/templates', '/admin/announcements',
            '/admin/mail', '/admin/audit', '/admin/settings',
        ]) {
            expect(`${path} -> ${isBannerPath(path)}`).toBe(`${path} -> true`);
        }
    });

    it('excludes login, gate, display, gallery and everything else', () => {
        for (const path of [
            '/login', '/gate', '/display/e2etoken', '/gallery', '/gallery/g1',
            '/records/r1/sub', '/settingsX', '/admin/sub', '/settings/other',
            '/admin/users/extra', '/not-found', '', null,
        ]) {
            expect(`${path} -> ${isBannerPath(path)}`).toBe(`${path} -> false`);
        }
    });
});

describe('dismissed revision on this device', () => {
    it('keeps the dismissal in the session when storage is unavailable', () => {
        withWindow(undefined, () => {
            expect(storeDismissedRevision(3)).toBe(false);
            expect(readDismissedRevision()).toBe(3);
        });
    });

    it('writes the device key and reads it back, then overwrites it', () => {
        withWindow(fakeStorage(), () => {
            expect(storeDismissedRevision(3)).toBe(true);
            expect(globalThis.window.localStorage.getItem(ANNOUNCE_DISMISSED_KEY)).toBe('3');
            expect(readDismissedRevision()).toBe(3);

            // The next dismissal replaces the value; there is never more
            // than one.
            expect(storeDismissedRevision(5)).toBe(true);
            expect(readDismissedRevision()).toBe(5);
        });
    });

    it('falls back to the session value when the write is refused (P-05 PRD §9)', () => {
        withWindow(fakeStorage({ refuseWrites: true }), () => {
            expect(storeDismissedRevision(7)).toBe(false);
            expect(readDismissedRevision()).toBe(7);
        });
    });

    it('treats a stored value that is not a positive integer as absent', () => {
        withWindow(fakeStorage(), () => {
            // Pin the session value first: the fallback survives across
            // calls, and a corrupted device entry must not override it.
            expect(storeDismissedRevision(9)).toBe(true);
            for (const raw of ['abc', '0', '-1', '2.5', '']) {
                globalThis.window.localStorage.setItem(ANNOUNCE_DISMISSED_KEY, raw);
                expect(`${raw} -> ${readDismissedRevision()}`).toBe(`${raw} -> 9`);
            }
        });
    });

    it('refuses to store a revision that is not a positive integer', () => {
        withWindow(fakeStorage(), () => {
            expect(storeDismissedRevision(9)).toBe(true);
            expect(storeDismissedRevision(0)).toBe(false);
            expect(storeDismissedRevision(1.5)).toBe(false);
            // The refused call changed nothing, on the device or off it.
            expect(readDismissedRevision()).toBe(9);
            expect(globalThis.window.localStorage.getItem(ANNOUNCE_DISMISSED_KEY)).toBe('9');
        });
    });
});

describe('shouldShowAnnouncement (announcement-banner.md §3.1)', () => {
    const visible = (overrides = {}) => shouldShowAnnouncement({
        announcement: NOTICE,
        dismissedRevision: null,
        signedIn: true,
        pathname: '/',
        ...overrides,
    });

    it('shows a notice not yet dismissed on a whitelisted page', () => {
        expect(visible()).toBe(true);
        expect(visible({ dismissedRevision: 2 })).toBe(true);
    });

    it('hides the notice this device dismissed at its current revision', () => {
        expect(visible({ dismissedRevision: 3 })).toBe(false);
    });

    it('needs a signed-in account, a whitelisted path and a notice in force', () => {
        expect(visible({ signedIn: false })).toBe(false);
        expect(visible({ pathname: '/login' })).toBe(false);
        expect(visible({ pathname: '/display/tok' })).toBe(false);
        expect(visible({ announcement: null })).toBe(false);
        expect(visible({ announcement: { ...NOTICE, revision: undefined } })).toBe(false);
    });
});

describe('announcementSeverity (D71: only the colour differs)', () => {
    it('maps important to the amber warning and normal to info', () => {
        expect(announcementSeverity('important')).toBe('warning');
        expect(announcementSeverity('normal')).toBe('info');
        expect(announcementSeverity(undefined)).toBe('info');
    });
});

describe('announceActionErrorKey (admin-page.md §4.7 失败提示规则, gate2 W1 用户裁定)', () => {
    // The two race failures the server can send while the card stays open
    // (P-05 API §3.4 / announcements.js fail() calls), matched exactly.
    it('maps the two known race failures by status and message', () => {
        expect(announceActionErrorKey({ status: 404, message: 'No announcement' }))
            .toBe('admin.announceErrorNone');
        expect(announceActionErrorKey({ status: 409, message: 'Announcement withdrawn' }))
            .toBe('admin.announceErrorWithdrawn');
        // Surrounding blanks never change the verdict.
        expect(announceActionErrorKey({ status: 404, message: ' No announcement ' }))
            .toBe('admin.announceErrorNone');
    });

    it('returns null for any other failure, leaving the raw server message on show', () => {
        // Right message, wrong status (and the reverse) stay untranslated.
        expect(announceActionErrorKey({ status: 400, message: 'No announcement' })).toBeNull();
        expect(announceActionErrorKey({ status: 500, message: 'No announcement' })).toBeNull();
        expect(announceActionErrorKey({ status: 409, message: 'No announcement' })).toBeNull();
        expect(announceActionErrorKey({ status: 404, message: 'Announcement withdrawn' })).toBeNull();
        // The plain validation errors keep the standing raw-message rule.
        expect(announceActionErrorKey({ status: 400, message: 'Invalid announcement link' })).toBeNull();
        // Near-misses: case, punctuation and other messages never match.
        expect(announceActionErrorKey({ status: 409, message: 'announcement withdrawn' })).toBeNull();
        expect(announceActionErrorKey({ status: 409, message: 'Announcement withdrawn.' })).toBeNull();
        expect(announceActionErrorKey({ status: 409, message: '' })).toBeNull();
        expect(announceActionErrorKey({ status: 409 })).toBeNull();
        expect(announceActionErrorKey(undefined)).toBeNull();
    });
});

describe('text and link checks (P-05 API §4.4.2, same rules as the server)', () => {
    it('counts the trimmed text in the JS .length sense', () => {
        expect(announcementTextLength('  ab  ')).toBe(2);
        expect(announcementTextLength('维护今晚八点开始')).toBe(8);
        expect(announcementTextLength(undefined)).toBe(0);
    });

    it('accepts text from 1 to 500 characters after trimming', () => {
        expect(isAnnouncementTextValid('x')).toBe(true);
        expect(isAnnouncementTextValid('   ')).toBe(false);
        expect(isAnnouncementTextValid('x'.repeat(ANNOUNCE_TEXT_MAX_LENGTH))).toBe(true);
        expect(isAnnouncementTextValid('x'.repeat(ANNOUNCE_TEXT_MAX_LENGTH + 1))).toBe(false);
    });

    it('allows http(s) links and nothing else', () => {
        expect(isValidAnnouncementLink('https://example.com/status')).toBe(true);
        expect(isValidAnnouncementLink(' http://example.com ')).toBe(true);
        expect(isValidAnnouncementLink('')).toBe(true);
        expect(isValidAnnouncementLink('javascript:alert(1)')).toBe(false);
        expect(isValidAnnouncementLink('ftp://example.com/a')).toBe(false);
        expect(isValidAnnouncementLink('example.com/status')).toBe(false);
        expect(isValidAnnouncementLink('//example.com')).toBe(false);
    });

    it('sends the link trimmed, or null when left out', () => {
        expect(cleanAnnouncementLink(' https://example.com ')).toBe('https://example.com');
        expect(cleanAnnouncementLink('   ')).toBeNull();
        expect(cleanAnnouncementLink(undefined)).toBeNull();
    });
});

describe('auto-offline time input', () => {
    it('reads a datetime-local value in the local zone', () => {
        expect(announceOfflineAtFromInput('2026-12-25T20:00')).toBe(new Date(2026, 11, 25, 20, 0).getTime());
    });

    it('returns null for an empty or unparseable field', () => {
        expect(announceOfflineAtFromInput('')).toBeNull();
        expect(announceOfflineAtFromInput('  ')).toBeNull();
        expect(announceOfflineAtFromInput('not a date')).toBeNull();
        expect(announceOfflineAtFromInput(undefined)).toBeNull();
    });

    it('round-trips an epoch value through the local input format', () => {
        const ms = new Date(2026, 11, 24, 9, 5).getTime();
        expect(epochMsToLocalInput(ms)).toBe('2026-12-24T09:05');
        expect(announceOfflineAtFromInput(epochMsToLocalInput(ms))).toBe(ms);
        expect(epochMsToLocalInput(NaN)).toBe('');
        expect(epochMsToLocalInput(null)).toBe('');
    });
});

describe('the administrator’s card rules (admin-page.md §4.7)', () => {
    it('offers save and withdraw only while a notice is on display (rule 2)', () => {
        expect(announcementOnDisplay({ status: 'active', autoOfflinePassed: false })).toBe(true);
        expect(announcementOnDisplay({ status: 'active', autoOfflinePassed: undefined })).toBe(true);
        expect(announcementOnDisplay({ status: 'withdrawn', autoOfflinePassed: false })).toBe(false);
        expect(announcementOnDisplay({ status: 'active', autoOfflinePassed: true })).toBe(false);
        expect(announcementOnDisplay(null)).toBe(false);
    });

    it('prefills the form only from a notice on display', () => {
        const doc = {
            status: 'active',
            autoOfflinePassed: false,
            text: 'Maintenance tonight.',
            link: 'https://example.com/status',
            level: 'important',
            offlineAt: new Date(2026, 11, 25, 20, 0).getTime(),
        };
        expect(editFormFromAnnouncement(doc)).toEqual({
            text: 'Maintenance tonight.',
            link: 'https://example.com/status',
            level: 'important',
            offlineAt: '2026-12-25T20:00',
        });
    });

    it('starts the publish form empty for a withdrawn or auto-offlined notice', () => {
        expect(editFormFromAnnouncement({ status: 'withdrawn', text: 'old', level: 'important' }))
            .toEqual({ text: '', link: '', level: 'normal', offlineAt: '' });
        expect(editFormFromAnnouncement({ status: 'active', autoOfflinePassed: true, text: 'old' }))
            .toEqual({ text: '', link: '', level: 'normal', offlineAt: '' });
        expect(editFormFromAnnouncement(null))
            .toEqual({ text: '', link: '', level: 'normal', offlineAt: '' });
    });

    it('joins the time segments: publish always, edit and auto-offline when they exist (W-4)', () => {
        expect(announcementTimeSegments(null)).toEqual([]);
        expect(announcementTimeSegments({ publishedAt: 100, updatedAt: 100, offlineAt: null }))
            .toEqual([{ key: 'published', at: 100 }]);
        expect(announcementTimeSegments({ publishedAt: 100, updatedAt: 200, offlineAt: null }))
            .toEqual([{ key: 'published', at: 100 }, { key: 'updated', at: 200 }]);
        expect(announcementTimeSegments({ publishedAt: 100, updatedAt: 200, offlineAt: 300 }))
            .toEqual([{ key: 'published', at: 100 }, { key: 'updated', at: 200 }, { key: 'offline', at: 300 }]);
    });
});

describe('announcement wording exists in all three languages', () => {
    beforeEach(async () => {
        await i18n.changeLanguage('en');
    });

    it('resolves every announce and admin.announce key, never to the key itself', async () => {
        const keys = [
            'announce.label', 'announce.importantTag', 'announce.linkLabel', 'announce.close',
            'admin.announceTitle', 'admin.announceDesc', 'admin.announceEmpty', 'admin.announceText',
            'admin.announceCount', 'admin.announceTextTooLong', 'admin.announceLink',
            'admin.announceLinkInvalid', 'admin.announceLinkValue', 'admin.announceLevel',
            'admin.announceLevelNormal', 'admin.announceLevelImportant', 'admin.announceOfflineAt',
            'admin.announceOfflinePast', 'admin.announceOfflineClear', 'admin.announcePublish',
            'admin.announceSave', 'admin.announceWithdraw', 'admin.announceWithdrawConfirm',
            'admin.announcePublished', 'admin.announceUpdated', 'admin.announceWithdrawn',
            'admin.announceErrorNone', 'admin.announceErrorWithdrawn',
            'admin.announceLastAction',
            'admin.announceStatusLive', 'admin.announceStatusWithdrawn', 'admin.announceAutoOfflinePassed',
            'admin.announceTimePublished', 'admin.announceTimeUpdated', 'admin.announceTimeOffline',
            'audit.detail.level', 'audit.detail.hasLink', 'audit.detail.textLength',
            'audit.detail.hasOfflineAt',
        ];
        for (const lang of ['en', 'zh-Hans', 'fr-CA']) {
            await i18n.changeLanguage(lang);
            for (const key of keys) {
                const text = i18n.t(key);
                expect(`${lang}:${key} -> ${text}`).not.toBe(`${lang}:${key} -> ${key}`);
                expect(text.trim()).not.toBe('');
            }
        }
    });

    it('fills the count and the three time segments in every language', async () => {
        for (const lang of ['en', 'zh-Hans', 'fr-CA']) {
            await i18n.changeLanguage(lang);
            expect(i18n.t('admin.announceCount', { n: 12 })).toMatch(/12/);
            for (const key of ['Published', 'Updated', 'Offline']) {
                const text = i18n.t(`admin.announceTime${key}`, { time: 'T' });
                expect(text).toMatch(/T/);
                expect(text).not.toMatch(/\{\{|\}\}/);
            }
        }
    });

    it('uses the pinned banner and card wordings', async () => {
        expect(i18n.t('announce.label')).toBe('Notice');
        expect(i18n.t('announce.close')).toBe('Dismiss notice');
        expect(i18n.t('admin.announceTitle')).toBe('Announcements');
        expect(i18n.t('admin.announcePublish')).toBe('Publish');
        // The two race-failure wordings (gate2 W1 ruling) are pinned too.
        expect(i18n.t('admin.announceErrorNone'))
            .toBe('There is no announcement right now. Refresh the page and try again.');
        expect(i18n.t('admin.announceErrorWithdrawn'))
            .toBe('This announcement has been withdrawn. Refresh the page and publish again.');
        // The operator line (W3) fills all three slots.
        expect(i18n.t('admin.announceLastAction', { actor: 'chief', action: 'Notice published', time: 'T' }))
            .toBe('Last action: chief · Notice published · T');
        await i18n.changeLanguage('zh-Hans');
        expect(i18n.t('announce.label')).toBe('公告');
        expect(i18n.t('announce.importantTag')).toBe('重要');
        // 与导航项同名（D117 同一东西同名）：区域页头、AppBar、加载指示都用「公告」。
        expect(i18n.t('admin.announceTitle')).toBe('公告');
        expect(i18n.t('admin.announceWithdrawConfirm')).toBe('撤下后用户将不再看到这条公告。确定撤下吗？');
        expect(i18n.t('admin.announceErrorNone')).toBe('当前没有公告，请刷新页面后重试。');
        expect(i18n.t('admin.announceErrorWithdrawn')).toBe('这条公告已经被撤下，请刷新页面后重新发布。');
        expect(i18n.t('admin.announceLastAction', { actor: '站长', action: '发布公告', time: 'T' }))
            .toBe('最后操作：站长 · 发布公告 · T');
        await i18n.changeLanguage('fr-CA');
        expect(i18n.t('announce.linkLabel')).toBe('Voir le détail');
        expect(i18n.t('admin.announceWithdrawConfirm')).toBe('Une fois retirée, cette annonce ne sera plus visible. La retirer ?');
        expect(i18n.t('admin.announceErrorNone'))
            .toBe('Aucune annonce pour le moment. Actualisez la page et réessayez.');
        expect(i18n.t('admin.announceErrorWithdrawn'))
            .toBe('Cette annonce a été retirée. Actualisez la page et publiez de nouveau.');
        expect(i18n.t('admin.announceLastAction', { actor: 'chef', action: 'Annonce publiée', time: 'T' }))
            .toBe('Dernière action : chef · Annonce publiée · T');
    });
});
