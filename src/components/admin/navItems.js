// The seven admin areas (admin-page v2.0 §4.0 FX-18a, decision D151): one
// navigation item per area, one URL per area, in the fixed display order.
// Pure data and matching here, so the URL rules are unit-tested directly.

export const ADMIN_NAV_ITEMS = Object.freeze([
    { path: '/admin', labelKey: 'admin.nav.overview' },
    { path: '/admin/users', labelKey: 'admin.nav.users' },
    { path: '/admin/templates', labelKey: 'admin.nav.templates' },
    { path: '/admin/announcements', labelKey: 'admin.nav.announcements' },
    { path: '/admin/mail', labelKey: 'admin.nav.mail' },
    { path: '/admin/audit', labelKey: 'admin.nav.audit' },
    { path: '/admin/settings', labelKey: 'admin.nav.settings' },
]);

/**
 * The nav item a pathname belongs to — exact match only, because the areas
 * are flat URLs and nothing may highlight for an unknown sub-path. Defaults
 * to the overview (0), which is also what `/admin` itself is.
 */
export function activeAdminNavIndex(pathname) {
    const path = String(pathname ?? '');
    const index = ADMIN_NAV_ITEMS.findIndex((item) => item.path === path);
    return index >= 0 ? index : 0;
}
