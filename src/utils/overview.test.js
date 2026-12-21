import { describe, it, expect } from 'bun:test';
import {
    OVERVIEW_ANNOUNCEMENT_MAX,
    auditLatestAt,
    mailCardStatusKey,
    mailMissingKeys,
    mailMissingSeparator,
    newUsers7dCount,
    overviewParticipants,
    pluralCountKey,
    registrationNoteKind,
    truncateOverviewAnnouncement,
} from './overview.js';

describe('truncateOverviewAnnouncement (admin-page §4.9 FX-40b)', () => {
    it('keeps short text as it is, trimmed', () => {
        expect(truncateOverviewAnnouncement('Server maintenance Dec 25.')).toBe('Server maintenance Dec 25.');
        expect(truncateOverviewAnnouncement('  padded  ')).toBe('padded');
        expect(truncateOverviewAnnouncement('')).toBe('');
        expect(truncateOverviewAnnouncement(null)).toBe('');
    });

    it('cuts text past 80 characters at exactly 80 with an ellipsis', () => {
        const long = 'x'.repeat(OVERVIEW_ANNOUNCEMENT_MAX + 40);
        const cut = truncateOverviewAnnouncement(long);
        expect(cut).toHaveLength(OVERVIEW_ANNOUNCEMENT_MAX + 1);
        expect(cut.endsWith('…')).toBe(true);

        // Exactly at the limit there is nothing to cut.
        const exact = 'y'.repeat(OVERVIEW_ANNOUNCEMENT_MAX);
        expect(truncateOverviewAnnouncement(exact)).toBe(exact);
    });
});

describe('overviewParticipants (admin-page §4.9 FX-40e)', () => {
    it('joins actor and subject with an arrow when both exist', () => {
        expect(overviewParticipants({
            actor: { id: 'a', username: 'chief' },
            subject: { id: 'b', username: 'bob' },
        })).toBe('chief → bob');
    });

    it('shows a dash for the subject a deleted account left empty', () => {
        expect(overviewParticipants({ actor: { id: 'a', username: 'chief' }, subject: null }))
            .toBe('chief → —');
    });

    it('shows only the subject when there is no actor at all, and dashes for nothing', () => {
        expect(overviewParticipants({ actor: null, subject: { id: 'b', username: 'bob' } }))
            .toBe('bob');
        expect(overviewParticipants({ actor: null, subject: null })).toBe('—');
        expect(overviewParticipants()).toBe('—');
    });
});

describe('pluralCountKey (admin-page §4.9 FX-40b, _one wording keys)', () => {
    it('takes the _one key exactly when the count is 1', () => {
        expect(pluralCountKey('admin.home.templateCount', 1)).toBe('admin.home.templateCount_one');
        expect(pluralCountKey('admin.home.templateCount', 0)).toBe('admin.home.templateCount');
        expect(pluralCountKey('admin.home.templateCount', 2)).toBe('admin.home.templateCount');
        expect(pluralCountKey('admin.home.auditTotal', 1)).toBe('admin.home.auditTotal_one');
        expect(pluralCountKey('admin.home.auditTotal', 128)).toBe('admin.home.auditTotal');
    });
});

describe('newUsers7dCount (admin-page §4.9 FX-40b)', () => {
    it('keeps a positive count and hides the note for 0, missing or odd values', () => {
        expect(newUsers7dCount({ newUsers7d: 2 })).toBe(2);
        expect(newUsers7dCount({ newUsers7d: 0 })).toBe(0);
        expect(newUsers7dCount({})).toBe(0);
        expect(newUsers7dCount({ newUsers7d: -1 })).toBe(0);
        expect(newUsers7dCount({ newUsers7d: '2' })).toBe(0);
        expect(newUsers7dCount(null)).toBe(0);
    });
});

describe('auditLatestAt (admin-page §4.9 FX-40b)', () => {
    it('returns the first entry time, or null when there are no entries', () => {
        expect(auditLatestAt({ recentAudit: { items: [{ at: 1766131200000 }], total: 1 } }))
            .toBe(1766131200000);
        expect(auditLatestAt({ recentAudit: { items: [], total: 0 } })).toBeNull();
        expect(auditLatestAt({ recentAudit: { total: 0 } })).toBeNull();
        expect(auditLatestAt({})).toBeNull();
        expect(auditLatestAt(null)).toBeNull();
    });
});

describe('mailCardStatusKey (admin-page §4.9 FX-40c)', () => {
    it('picks mailOnAdmin only when configured from the settings saved here', () => {
        expect(mailCardStatusKey({ configured: true, source: 'admin', missing: [] }))
            .toBe('admin.home.mailOnAdmin');
        expect(mailCardStatusKey({ configured: true, source: 'admin', missing: ['password'] }))
            .toBe('admin.home.mailOnAdmin');
    });

    it('picks mailOnEnv when configured from the server default settings', () => {
        expect(mailCardStatusKey({ configured: true, source: 'env', missing: [] }))
            .toBe('admin.home.mailOnEnv');
    });

    it('says the saved password can no longer be used when that is what is missing', () => {
        expect(mailCardStatusKey({ configured: false, source: 'admin', missing: ['password'] }))
            .toBe('admin.home.mailOffPassword');
        // A damaged envelope never outranks an unconfigured env source with other gaps.
        expect(mailCardStatusKey({ configured: false, source: 'admin', missing: ['password', 'host'] }))
            .toBe('admin.home.mailOffPassword');
    });

    it('is the plain off wording in every other unconfigured case', () => {
        expect(mailCardStatusKey({ configured: false, source: 'env', missing: ['host', 'from', 'link_base'] }))
            .toBe('admin.home.mailOff');
        expect(mailCardStatusKey({ configured: false, source: 'env', missing: [] }))
            .toBe('admin.home.mailOff');
        expect(mailCardStatusKey(undefined)).toBe('admin.home.mailOff');
    });
});

describe('mailMissingKeys / mailMissingSeparator (admin-page §4.9 FX-40c)', () => {
    it('maps the three categories to their shared wording keys in order', () => {
        expect(mailMissingKeys(['host', 'from', 'link_base'])).toEqual([
            'admin.mail.settings.missingHost',
            'admin.mail.settings.missingFrom',
            'admin.mail.settings.missingLinkBase',
        ]);
        expect(mailMissingKeys(['from'])).toEqual(['admin.mail.settings.missingFrom']);
    });

    it('leaves password and unknown categories out of the list', () => {
        expect(mailMissingKeys(['password'])).toEqual([]);
        expect(mailMissingKeys(['host', 'password', 'something_else', 'from']))
            .toEqual(['admin.mail.settings.missingHost', 'admin.mail.settings.missingFrom']);
        expect(mailMissingKeys(undefined)).toEqual([]);
    });

    it('joins the names with a Chinese comma in Chinese and ", " otherwise', () => {
        expect(mailMissingSeparator('zh-Hans')).toBe('、');
        expect(mailMissingSeparator('zh')).toBe('、');
        expect(mailMissingSeparator('en')).toBe(', ');
        expect(mailMissingSeparator('fr-CA')).toBe(', ');
        expect(mailMissingSeparator(undefined)).toBe(', ');
    });
});

describe('registrationNoteKind (admin-page §4.9 FX-40b)', () => {
    it('distinguishes an admin-set value with a time, the server default, and nothing to say', () => {
        expect(registrationNoteKind({ source: 'admin', updatedAt: 1 })).toBe('changed');
        expect(registrationNoteKind({ source: 'admin', updatedAt: null })).toBe('none');
        expect(registrationNoteKind({ source: 'env' })).toBe('default');
        expect(registrationNoteKind({})).toBe('none');
        expect(registrationNoteKind(null)).toBe('none');
    });
});
