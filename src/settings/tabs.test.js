import { describe, it, expect } from 'bun:test';
import { SETTINGS_TABS, carriesTemplateDeepLink, settingsTabIndex } from './tabs.js';

describe('settings tabs (S-01-account v1.2 §5.0 FX-15a)', () => {
    it('lists the three tabs in order with their URLs and wording keys', () => {
        expect(SETTINGS_TABS.map((tab) => tab.path))
            .toEqual(['/settings', '/settings/timer', '/settings/account']);
        expect(SETTINGS_TABS.map((tab) => tab.labelKey))
            .toEqual(['settings.tabTemplates', 'settings.tabTimer', 'settings.tabAccount']);
    });
});

describe('settingsTabIndex', () => {
    it('maps the three URLs to their tabs', () => {
        expect(settingsTabIndex('/settings')).toBe(0);
        expect(settingsTabIndex('/settings/timer')).toBe(1);
        expect(settingsTabIndex('/settings/account')).toBe(2);
    });

    it('falls back to the templates tab for anything else', () => {
        expect(settingsTabIndex('')).toBe(0);
        expect(settingsTabIndex('/settings/other')).toBe(0);
        expect(settingsTabIndex('/login')).toBe(0);
        expect(settingsTabIndex(null)).toBe(0);
    });

    it('keeps a sub-tab for deeper paths under it', () => {
        expect(settingsTabIndex('/settings/timer/')).toBe(1);
        expect(settingsTabIndex('/settings/account/deep')).toBe(2);
    });
});

describe('carriesTemplateDeepLink (FX-15d)', () => {
    it('is true with either parameter', () => {
        expect(carriesTemplateDeepLink(new URLSearchParams('ownerId=u2'))).toBe(true);
        expect(carriesTemplateDeepLink(new URLSearchParams('name=校内赛'))).toBe(true);
        expect(carriesTemplateDeepLink(new URLSearchParams('ownerId=u2&name=校内赛'))).toBe(true);
    });

    it('is false without them or with empty values', () => {
        expect(carriesTemplateDeepLink(new URLSearchParams(''))).toBe(false);
        expect(carriesTemplateDeepLink(new URLSearchParams('ownerId='))).toBe(false);
        expect(carriesTemplateDeepLink(null)).toBe(false);
    });
});
