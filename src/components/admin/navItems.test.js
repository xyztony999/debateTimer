import { describe, it, expect } from 'bun:test';
import { ADMIN_NAV_ITEMS, activeAdminNavIndex } from './navItems.js';

describe('admin nav items (admin-page v2.0 §4.0 FX-18a, D151)', () => {
    it('lists the seven areas in order with their URLs and wording keys', () => {
        expect(ADMIN_NAV_ITEMS.map((item) => item.path))
            .toEqual([
                '/admin', '/admin/users', '/admin/templates', '/admin/announcements',
                '/admin/mail', '/admin/audit', '/admin/settings',
            ]);
        expect(ADMIN_NAV_ITEMS.map((item) => item.labelKey))
            .toEqual([
                'admin.nav.overview', 'admin.nav.users', 'admin.nav.templates',
                'admin.nav.announcements', 'admin.nav.mail', 'admin.nav.audit',
                'admin.nav.settings',
            ]);
    });
});

describe('activeAdminNavIndex', () => {
    it('matches each area URL exactly', () => {
        ADMIN_NAV_ITEMS.forEach((item, index) => {
            expect(activeAdminNavIndex(item.path)).toBe(index);
        });
    });

    it('lands on the overview for /admin and for anything unmatched', () => {
        expect(activeAdminNavIndex('/admin')).toBe(0);
        expect(activeAdminNavIndex('/admin/nowhere')).toBe(0);
        expect(activeAdminNavIndex('/admin/users/extra')).toBe(0);
        expect(activeAdminNavIndex('')).toBe(0);
        expect(activeAdminNavIndex(null)).toBe(0);
    });
});
