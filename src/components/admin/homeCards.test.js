import { describe, it, expect } from 'bun:test';
import { ADMIN_HOME_CARDS } from './homeCards.js';

describe('admin home cards (admin-page v3.0 §4.0 FX-18i / FX-18j, D207)', () => {
    it('lists the six areas in the fixed display order with their URLs and wording keys', () => {
        expect(ADMIN_HOME_CARDS.map((card) => card.path)).toEqual([
            '/admin/users',
            '/admin/templates',
            '/admin/announcements',
            '/admin/mail',
            '/admin/audit',
            '/admin/settings',
        ]);
        expect(ADMIN_HOME_CARDS.map((card) => card.labelKey)).toEqual([
            'admin.nav.users',
            'admin.nav.templates',
            'admin.nav.announcements',
            'admin.nav.mail',
            'admin.nav.audit',
            'admin.nav.settings',
        ]);
    });

    it('gives each card its own icon', () => {
        expect(ADMIN_HOME_CARDS.map((card) => card.icon)).toEqual([
            'PeopleOutlined',
            'FormatListNumberedOutlined',
            'CampaignOutlined',
            'MailOutlined',
            'ReceiptLongOutlined',
            'TuneOutlined',
        ]);
        expect(new Set(ADMIN_HOME_CARDS.map((card) => card.icon)).size).toBe(6);
    });

    it('has one unique URL per card and no separate overview entry', () => {
        const paths = ADMIN_HOME_CARDS.map((card) => card.path);
        expect(new Set(paths).size).toBe(6);
        expect(paths).not.toContain('/admin');
    });
});
