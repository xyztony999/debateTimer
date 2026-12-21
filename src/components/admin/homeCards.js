// The six settings cards on the admin home page (admin-page v3.0 §4.0
// FX-18i / FX-18j, decision D207): one card per area, one URL per area, in
// the fixed display order — the reading order is the Tab order. Pure data
// here, so the order, URLs, wording keys and icons are unit-tested directly.
//
// The `admin.nav.*` wording keys keep their R24 prefix on purpose (D218):
// the six area names are the card titles, and renaming the keys buys nothing.

export const ADMIN_HOME_CARDS = Object.freeze([
    { path: '/admin/users', labelKey: 'admin.nav.users', icon: 'PeopleOutlined' },
    { path: '/admin/templates', labelKey: 'admin.nav.templates', icon: 'FormatListNumberedOutlined' },
    { path: '/admin/announcements', labelKey: 'admin.nav.announcements', icon: 'CampaignOutlined' },
    { path: '/admin/mail', labelKey: 'admin.nav.mail', icon: 'MailOutlined' },
    { path: '/admin/audit', labelKey: 'admin.nav.audit', icon: 'ReceiptLongOutlined' },
    { path: '/admin/settings', labelKey: 'admin.nav.settings', icon: 'TuneOutlined' },
]);
