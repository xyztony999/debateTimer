import { describe, it, expect } from 'bun:test';
import {
    OVERVIEW_ANNOUNCEMENT_MAX,
    overviewParticipants,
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

describe('overviewParticipants (admin-page §4.9 FX-40c)', () => {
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
