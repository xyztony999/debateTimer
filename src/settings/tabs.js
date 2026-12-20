// The three tabs of the settings page (S-01-account v1.2 §5.0, D153): each
// tab is its own URL, `/settings` being the "Debate templates" tab itself.
// Pure data and matching here, so the URL rules are unit-tested directly.

export const SETTINGS_TABS = Object.freeze([
    { path: '/settings', labelKey: 'settings.tabTemplates' },
    { path: '/settings/timer', labelKey: 'settings.tabTimer' },
    { path: '/settings/account', labelKey: 'settings.tabAccount' },
]);

/**
 * Which tab a pathname belongs to, by exact prefix match against the tab
 * paths in order. `/settings` and anything under it that is not one of the
 * two sub-tabs falls back to the first tab (the templates one is the
 * default), so an unknown sub-path never blanks the page.
 */
export function settingsTabIndex(pathname) {
    const path = String(pathname ?? '');
    const exact = SETTINGS_TABS.findIndex((tab) => tab.path === path);
    if (exact >= 0) {
        return exact;
    }
    if (SETTINGS_TABS.slice(1).some((tab) => path.startsWith(`${tab.path}/`))) {
        // A deeper path under a sub-tab: keep that sub-tab rather than jump.
        const sub = SETTINGS_TABS.findIndex((tab, index) => index > 0 && path.startsWith(`${tab.path}/`));
        return sub;
    }
    return 0;
}

/**
 * The admin deep-link parameters (`?ownerId=`, `?name=`) are only meaningful
 * on the templates tab (FX-15d): arriving with either one switches to it.
 */
export function carriesTemplateDeepLink(searchParams) {
    return Boolean(searchParams?.get?.('ownerId') || searchParams?.get?.('name'));
}
