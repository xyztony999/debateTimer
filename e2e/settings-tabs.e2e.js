import { expect, test } from '@playwright/test';
import { AUTH_ME, mockBaseApi, meResponse, useLanguage } from './mocks';

/**
 * R24, the settings page's three tabs (S-01-account v1.2 §5.0, D153):
 *  - each tab is its own URL, `/settings` being the Debate templates tab;
 *  - unsaved template edits survive a tab switch in memory, and leaving the
 *    settings page with them asks first, in the interface language;
 *  - the timer and account tabs have no save button (their changes act at
 *    once) — the save button belongs to the templates tab alone.
 *
 * The interface language is pinned to English so assertions can be exact.
 */

const TEMPLATES_TAB = 'Debate templates';
const TIMER_TAB = 'Timer settings';
const ACCOUNT_TAB = 'Account & security';

async function openSettings(page, path = '/settings', { role = 'admin' } = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    if (role !== 'user') {
        await page.route('**/api/auth/me', (route) =>
            route.fulfill({ json: meResponse({ ...AUTH_ME.data, role }) }));
    }
    await page.goto(path);
    await expect(page.getByRole('tab', { name: TEMPLATES_TAB })).toBeVisible();
}

async function selectedTabName(page) {
    const tab = page.getByRole('tab', { selected: true });
    await expect(tab).toBeVisible();
    return tab;
}

async function editSoundCheckDuration(page, value) {
    const field = page.getByRole('spinbutton', { name: 'Sound check', exact: true });
    await expect(field).toBeVisible();
    await field.fill(value);
}

test('the three tabs live on three URLs and /settings opens the templates tab', async ({ page }) => {
    await openSettings(page);

    // The default: templates first, selected, at /settings itself.
    await expect(page).toHaveURL(/\/settings$/);
    await expect(await selectedTabName(page)).toHaveAccessibleName(TEMPLATES_TAB);
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();

    // Direct deep links land on the right tab, on the right URL.
    await page.goto('/settings/timer');
    await expect(page).toHaveURL(/\/settings\/timer$/);
    await expect(await selectedTabName(page)).toHaveAccessibleName(TIMER_TAB);
    await expect(page.getByText('Alert sounds', { exact: true })).toBeVisible();

    await page.goto('/settings/account');
    await expect(page).toHaveURL(/\/settings\/account$/);
    await expect(await selectedTabName(page)).toHaveAccessibleName(ACCOUNT_TAB);
    await expect(page.getByRole('heading', { level: 2, name: 'Account and security' })).toBeVisible();
});

test('clicking the tabs switches both the URL and the content, and back again', async ({ page }) => {
    await openSettings(page);
    await expect(page.getByRole('heading', { name: 'Alert sounds' })).toHaveCount(0);

    await page.getByRole('tab', { name: TIMER_TAB }).click();
    await expect(page).toHaveURL(/\/settings\/timer$/);
    await expect(page.getByText('Alert sounds', { exact: true })).toBeVisible();
    // No save button here: the device preferences act immediately (FX-15b).
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);

    await page.getByRole('tab', { name: ACCOUNT_TAB }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
    await expect(page.getByRole('heading', { level: 2, name: 'Account and security' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toHaveCount(0);

    await page.getByRole('tab', { name: TEMPLATES_TAB }).click();
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
});

test('unsaved template edits survive a round trip to another tab', async ({ page }) => {
    await openSettings(page);
    await editSoundCheckDuration(page, '99');

    // Switch away and back: the edit is still in the field, unsaved (FX-15c).
    await page.getByRole('tab', { name: TIMER_TAB }).click();
    await expect(page).toHaveURL(/\/settings\/timer$/);
    await page.getByRole('tab', { name: TEMPLATES_TAB }).click();
    await expect(page.getByRole('spinbutton', { name: 'Sound check', exact: true })).toHaveValue('99');

    // Switching tabs never asks — only leaving the page does.
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('leaving with unsaved edits asks first; staying keeps them, leaving discards', async ({ page }) => {
    await openSettings(page);
    await editSoundCheckDuration(page, '99');

    // The AppBar's way back asks, in the interface language, which tab holds
    // the changes and what leaving means.
    await page.getByRole('button', { name: 'Back to timer' }).click();
    const dialog = page.getByRole('dialog', { name: 'Unsaved changes' });
    await expect(dialog.getByText('The Debate templates tab has unsaved changes; leaving will discard them.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Stay on this page' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Leave and discard' })).toBeVisible();

    // Staying: still on the templates tab, edits intact.
    await dialog.getByRole('button', { name: 'Stay on this page' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/settings$/);
    await expect(page.getByRole('spinbutton', { name: 'Sound check', exact: true })).toHaveValue('99');

    // The way to the admin console asks the same way.
    await page.getByRole('button', { name: 'Admin', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Unsaved changes' })).toBeVisible();
    await page.getByRole('button', { name: 'Stay on this page' }).click();
    await expect(page).toHaveURL(/\/settings$/);

    // Leaving this time: the edits go, and the timer console opens.
    await page.getByRole('button', { name: 'Back to timer' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Leave and discard' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('after a save there is nothing unsaved, so leaving asks nothing', async ({ page }) => {
    await openSettings(page);
    await editSoundCheckDuration(page, '99');
    await page.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(page.getByText(/saved\./)).toBeVisible();

    await page.getByRole('button', { name: 'Back to timer' }).click();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByRole('dialog')).toHaveCount(0);
});
