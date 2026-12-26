import { expect, test } from '@playwright/test';
import {
    ADMIN_SELF,
    AT_1,
    BRANDING_FIELD_ERROR,
    LOGO_PNG,
    meResponse,
    mockBaseApi,
    siteBrandingAdminCurrent,
    siteBrandingAdminEnv,
    siteBrandingAdminSaved,
    siteBrandingCurrent,
    useLanguage,
} from './mocks';

/**
 * R26, the site settings area's branding card (admin-page v4.0 §5.5,
 * FX-085~FX-100): three head-line states with their prefill, the field
 * pre-check in the server's order with focus on the first refusal and no
 * request, the brand color's lowercase normalization, swatches and the
 * two-strip live preview with its contrast warnings, the Logo's inline
 * upload (three client refusals, preview, remove), the landing-page switch
 * with its disabled state, the whole-record save and its field-level 400,
 * "Restore defaults" behind its confirmations, the area's unsaved-changes
 * guard, a failed read, and the public exit's five-field contract.
 *
 * English pinned for exact assertions (wording: admin-page v4.0 §5.5, en
 * column). The registration switch card above the branding card must keep
 * working in every state.
 */

async function openBrandSettings(page, { view, save, clear } = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));
    if (view) {
        // A read view object is answered as JSON; a function is used as the
        // raw route handler (a 500, a delayed answer, a counter).
        await page.route('**/api/admin/site-branding/current', (route) => (
            typeof view === 'function' ? view(route) : route.fulfill({ json: view })
        ));
    }
    if (save) {
        await page.route('**/api/admin/site-branding/save', save);
    }
    if (clear) {
        await page.route('**/api/admin/site-branding/clear', clear);
    }
    await page.goto('/admin/settings');
    await expect(page.getByRole('heading', { level: 1, name: 'Site settings' })).toBeVisible();
    await expect(page.getByRole('heading', { level: 2, name: 'Site branding' })).toBeVisible();
}

const field = {
    name: (page) => page.getByLabel('Site name'),
    color: (page) => page.getByLabel('Brand colour'),
    url: (page) => page.getByLabel('Public site address'),
};

const saveButton = (page) => page.getByRole('button', { name: 'Save', exact: true });
const clearButton = (page) => page.getByRole('button', { name: 'Restore defaults', exact: true });
const uploadButton = (page) => page.getByRole('button', { name: 'Upload image…' });
const removeButton = (page) => page.getByRole('button', { name: 'Remove image' });

async function fillValid(page, { name = 'Cup Timer', color = '#2E7D32', url = 'https://cup.example.org' } = {}) {
    await field.name(page).fill(name);
    await field.color(page).fill(color);
    await field.url(page).fill(url);
}

test.describe('three source states and their prefill (FX-086)', () => {
    test('default source: the empty form waiting, the switch available, Save clickable', async ({ page }) => {
        await openBrandSettings(page);

        await expect(page.getByText(
            'Nothing set yet — the site’s default look and name are in use.',
            { exact: true },
        )).toBeVisible();
        await expect(field.name(page)).toHaveValue('');
        await expect(field.color(page)).toHaveValue('');
        await expect(field.url(page)).toHaveValue('');
        await expect(field.url(page)).toHaveAttribute('placeholder', 'https://debate.example.org');
        // R27 FX-43g: the address field also says what a domain change does to passkeys.
        await expect(page.getByText(
            'If the site address changes, passkeys people have added stop working and must be added again.',
            { exact: true },
        )).toBeVisible();
        await expect(page.getByText('Not set', { exact: true })).toBeVisible();
        await expect(removeButton(page)).toHaveCount(0);

        const siteRadio = page.getByRole('radio', { name: 'Landing page' });
        const appRadio = page.getByRole('radio', { name: 'App', exact: true });
        await expect(siteRadio).toBeChecked();
        await expect(siteRadio).toBeEnabled();
        await expect(appRadio).toBeEnabled();

        // No record to restore, and the uncustomized site may be saved once
        // to make the built-in look explicit (FX-093).
        await expect(clearButton(page)).toHaveCount(0);
        await expect(saveButton(page)).toBeEnabled();
    });

    test('env source: the server defaults prefilled, no Restore button', async ({ page }) => {
        await openBrandSettings(page, { view: siteBrandingAdminEnv() });

        await expect(page.getByText(
            'Now using the server’s default settings. Saving here replaces them.',
            { exact: true },
        )).toBeVisible();
        await expect(field.name(page)).toHaveValue('Env Site Name');
        await expect(field.color(page)).toHaveValue('#4a6fa5');
        await expect(field.url(page)).toHaveValue('https://env.example.org');
        await expect(clearButton(page)).toHaveCount(0);
    });

    test('admin source: the saved values, the Logo set, Restore defaults offered', async ({ page }) => {
        await openBrandSettings(page, { view: siteBrandingAdminSaved() });

        await expect(page.getByText(/^Now using the settings saved here, changed by boss at .+/))
            .toBeVisible();
        await expect(field.name(page)).toHaveValue('Debate Cup Timer');
        await expect(field.color(page)).toHaveValue('#2e7d32');
        await expect(field.url(page)).toHaveValue('https://debate.example.org');
        await expect(page.getByText('Set', { exact: true })).toBeVisible();
        await expect(removeButton(page)).toBeVisible();
        const preview = page.getByTestId('branding-logo-preview');
        await expect(preview).toHaveAttribute('src', new RegExp(`branding/logo\\?v=${AT_1}$`));
        await expect(clearButton(page)).toBeVisible();
    });
});

test.describe('field pre-check (FX-092) — refusals stay local', () => {
    test('the site name is required and caps at 100 characters; focus lands on it', async ({ page }) => {
        const bodies = [];
        await openBrandSettings(page, {
            save: (route) => {
                bodies.push(route.request().postDataJSON());
                return route.fulfill({ json: siteBrandingAdminSaved() });
            },
        });

        await saveButton(page).click();
        await expect(page.getByText(
            'Site name is required, up to 100 characters.',
            { exact: true },
        )).toBeVisible();
        await expect(field.name(page)).toBeFocused();
        expect(bodies).toEqual([]);

        await field.name(page).fill('a'.repeat(101));
        await saveButton(page).click();
        await expect(page.getByText(
            'Site name is required, up to 100 characters.',
            { exact: true },
        )).toBeVisible();
        await expect(field.name(page)).toBeFocused();
        expect(bodies).toEqual([]);
    });

    test('the color lowercases a full value live, refuses a malformed one, swatches backfill', async ({ page }) => {
        const bodies = [];
        await openBrandSettings(page, {
            save: (route) => {
                bodies.push(route.request().postDataJSON());
                return route.fulfill({ json: siteBrandingAdminSaved() });
            },
        });

        // A complete #RRGGBB value normalizes to lowercase as it lands (FX-089).
        await field.color(page).fill('#2E7D32');
        await expect(field.color(page)).toHaveValue('#2e7d32');

        await fillValid(page, { color: 'green' });
        await saveButton(page).click();
        await expect(page.getByText(
            'Colour format is #RRGGBB, e.g. #1e3a5f.',
            { exact: true },
        )).toBeVisible();
        await expect(field.color(page)).toBeFocused();
        expect(bodies).toEqual([]);

        // A preset swatch backfills its value (FX-089).
        await page.getByRole('button', { name: '#7B1FA2' }).click();
        await expect(field.color(page)).toHaveValue('#7b1fa2');
    });
});

test.describe('the two-strip live preview (FX-090)', () => {
    test('the samples repaint as the color is typed; #90CAF9 warns on the light strip only', async ({ page }) => {
        await openBrandSettings(page);

        // No color yet: the built-in light primary is what is in force.
        const lightSample = page.getByTestId('branding-preview-light').getByText('Save', { exact: true });
        await expect.poll(() => lightSample.evaluate((el) => getComputedStyle(el).backgroundColor))
            .toBe('rgb(30, 58, 95)');

        await field.color(page).fill('#2E7D32');
        await expect.poll(() => lightSample.evaluate((el) => getComputedStyle(el).backgroundColor))
            .toBe('rgb(46, 125, 50)');

        // A color that fails the light checks warns under the light strip —
        // and the dark strip stays quiet (#90CAF9 clears the dark paper).
        await field.color(page).fill('#90CAF9');
        await expect(page.getByText(
            'Low contrast as text against the background — readability suffers.',
            { exact: true },
        )).toBeVisible();
        await expect(page.getByText(
            'Low contrast against the dark theme background — readability suffers.',
        )).toHaveCount(0);

        // The warning informs, it does not block (D235): saving still goes.
        const bodies = [];
        await page.route('**/api/admin/site-branding/save', (route) => {
            bodies.push(route.request().postDataJSON());
            return route.fulfill({ json: siteBrandingAdminSaved({ settings: { primaryColor: '#90caf9' } }) });
        });
        await fillValid(page, { color: '#90CAF9' });
        await saveButton(page).click();
        await expect.poll(() => bodies.length).toBe(1);
        expect(bodies[0].primaryColor).toBe('#90caf9');
    });
});

test.describe('Logo upload (FX-088)', () => {
    test('a real PNG previews at once and rides the save body as base64', async ({ page }) => {
        const bodies = [];
        await openBrandSettings(page, {
            save: (route) => {
                bodies.push(route.request().postDataJSON());
                return route.fulfill({ json: siteBrandingAdminSaved() });
            },
        });

        await page.setInputFiles('input[type="file"]', {
            name: 'logo.png', mimeType: 'image/png', buffer: LOGO_PNG,
        });
        const preview = page.getByTestId('branding-logo-preview');
        await expect(preview).toBeVisible();
        await expect(preview).toHaveAttribute('src', new RegExp(`^data:image/png;base64,${LOGO_PNG.toString('base64')}$`));
        await expect(page.getByText('Set', { exact: true })).toBeVisible();
        await expect(removeButton(page)).toBeVisible();

        await fillValid(page);
        await saveButton(page).click();
        await expect.poll(() => bodies.length).toBe(1);
        expect(bodies[0].logo).toBe(LOGO_PNG.toString('base64'));
        expect(bodies[0].logoRemove).toBeUndefined();

        // The answer replaces the pending data URL with the served Logo.
        await expect(preview).toHaveAttribute('src', new RegExp(`branding/logo\\?v=${AT_1}$`));
    });

    test('non-PNG bytes, an oversized file and an oversized edge are refused locally', async ({ page }) => {
        const bodies = [];
        await openBrandSettings(page, {
            save: (route) => {
                bodies.push(route.request().postDataJSON());
                return route.fulfill({ json: siteBrandingAdminSaved() });
            },
        });

        // Not a PNG (an SVG in disguise) — refused on the magic number.
        await page.setInputFiles('input[type="file"]', {
            name: 'logo.png', mimeType: 'image/png', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),
        });
        await expect(page.getByText('Only PNG images are supported.', { exact: true })).toBeVisible();

        // Over 512 KB raw — refused before reading further.
        await page.setInputFiles('input[type="file"]', {
            name: 'logo.png', mimeType: 'image/png', buffer: Buffer.alloc(513 * 1024, 0xff),
        });
        await expect(page.getByText(
            'The image exceeds 512 KB — compress it and try again.',
            { exact: true },
        )).toBeVisible();

        // Real magic, but the IHDR announces an edge past 2048 px.
        const wide = Buffer.concat([
            LOGO_PNG.subarray(0, 16),
            Buffer.from([0x00, 0x00, 0x0c, 0x01]), // width 3073
            LOGO_PNG.subarray(20),
        ]);
        await page.setInputFiles('input[type="file"]', {
            name: 'logo.png', mimeType: 'image/png', buffer: wide,
        });
        await expect(page.getByText(
            'An edge exceeds 2048 px — shrink it and try again.',
            { exact: true },
        )).toBeVisible();

        // None of the refused files became the pending Logo.
        await expect(page.getByText('Not set', { exact: true })).toBeVisible();
        await fillValid(page);
        await saveButton(page).click();
        await expect.poll(() => bodies.length).toBe(1);
        expect(bodies[0].logo).toBeUndefined();
        expect(bodies[0].logoRemove).toBeUndefined();
    });

    test('removing the Logo clears the preview, and the save body says logoRemove', async ({ page }) => {
        const bodies = [];
        await openBrandSettings(page, {
            view: siteBrandingAdminSaved(),
            save: (route) => {
                bodies.push(route.request().postDataJSON());
                return route.fulfill({ json: siteBrandingAdminCurrent() });
            },
        });

        await removeButton(page).click();
        await expect(page.getByTestId('branding-logo-preview')).toHaveCount(0);
        await expect(page.getByText('Not set', { exact: true })).toBeVisible();
        await expect(removeButton(page)).toHaveCount(0);

        await saveButton(page).click();
        await expect.poll(() => bodies.length).toBe(1);
        expect(bodies[0].logoRemove).toBe(true);
        expect(bodies[0].logo).toBeUndefined();

        // The answer has no Logo: back to the built-in mark, default source.
        await expect(page.getByText(
            'Nothing set yet — the site’s default look and name are in use.',
            { exact: true },
        )).toBeVisible();
        await expect(page.getByText('Not set', { exact: true })).toBeVisible();
    });
});

test.describe('the landing-page switch (FX-091)', () => {
    test('available: switching to App rides the save body', async ({ page }) => {
        const bodies = [];
        await openBrandSettings(page, {
            save: (route) => {
                bodies.push(route.request().postDataJSON());
                return route.fulfill({ json: siteBrandingAdminSaved() });
            },
        });

        await page.getByRole('radio', { name: 'App', exact: true }).click();
        await fillValid(page);
        await saveButton(page).click();
        await expect.poll(() => bodies.length).toBe(1);
        expect(bodies[0].siteMode).toBe('app');
    });

    test('unavailable: both options disabled with the standing reason, the rest still saves', async ({ page }) => {
        const bodies = [];
        await openBrandSettings(page, {
            view: siteBrandingAdminCurrent({ siteModeAvailable: false }),
            save: (route) => {
                bodies.push(route.request().postDataJSON());
                return route.fulfill({ json: siteBrandingAdminSaved({ siteModeAvailable: false }) });
            },
        });

        const reason = 'On this deployment the site root isn’t controlled by this service, so this switch is unavailable.';
        await expect(page.getByText(reason, { exact: true })).toBeVisible();
        await expect(page.getByRole('radio', { name: 'Landing page' })).toBeDisabled();
        await expect(page.getByRole('radio', { name: 'App', exact: true })).toBeDisabled();

        // Restating the effective value is still a save (DA-15).
        await fillValid(page);
        await saveButton(page).click();
        await expect.poll(() => bodies.length).toBe(1);
        expect(bodies[0].siteMode).toBe('site');
    });
});

test.describe('save and clear (FX-093~FX-096)', () => {
    test('saving sends the closed keys, refills the card, refreshes the brand and keeps focus', async ({ page }) => {
        const bodies = [];
        await openBrandSettings(page, {
            save: (route) => {
                bodies.push(route.request().postDataJSON());
                return route.fulfill({ json: siteBrandingAdminSaved() });
            },
        });
        // Count the app-root public reads after the load: the save makes the
        // global brand surfaces follow in place with one fresh read
        // (FX-094, site-branding SB03).
        let publicReads = 0;
        await page.route('**/api/site/branding/current', (route) => {
            publicReads += 1;
            return route.fulfill({ json: siteBrandingCurrent() });
        });

        await fillValid(page, { name: '  Cup Timer  ', color: '#2E7D32', url: '  https://cup.example.org  ' });
        await saveButton(page).click();

        await expect.poll(() => bodies.length).toBe(1);
        expect(bodies[0]).toEqual({
            siteName: 'Cup Timer',
            primaryColor: '#2e7d32',
            publicBaseUrl: 'https://cup.example.org',
            siteMode: 'site',
        });
        expect(Object.keys(bodies[0])).toEqual(['siteName', 'primaryColor', 'publicBaseUrl', 'siteMode']);

        // Success sentence, admin source line, Logo now set, Restore offered.
        await expect(page.getByText('Saved. It takes effect immediately.', { exact: true })).toBeVisible();
        await expect(page.getByText(/^Now using the settings saved here, changed by boss at .+/)).toBeVisible();
        await expect(removeButton(page)).toBeVisible();
        await expect(clearButton(page)).toBeVisible();
        await expect(saveButton(page)).toBeFocused();
        await expect(saveButton(page)).toBeDisabled();
        await expect.poll(() => publicReads).toBe(1);

        // The next edit folds the sentence away and re-opens Save.
        await field.name(page).fill('Cup Timer 2');
        await expect(page.getByText('Saved. It takes effect immediately.', { exact: true })).toHaveCount(0);
        await expect(saveButton(page)).toBeEnabled();
    });

    test('a field-level 400 lands under its field with focus and intact inputs', async ({ page }) => {
        await openBrandSettings(page, {
            save: (route) => route.fulfill(BRANDING_FIELD_ERROR('publicBaseUrl', 'Invalid site address')),
        });

        await fillValid(page);
        await saveButton(page).click();
        await expect(page.getByText(
            'Enter the full site address, e.g. https://example.org — no trailing path.',
            { exact: true },
        )).toBeVisible();
        await expect(field.url(page)).toBeFocused();
        await expect(field.url(page)).toHaveValue('https://cup.example.org');
        await expect(field.name(page)).toHaveValue('Cup Timer');
        // The refusal changed nothing about the record.
        await expect(page.getByText(
            'Nothing set yet — the site’s default look and name are in use.',
            { exact: true },
        )).toBeVisible();
        await expect(page.getByText('Saved. It takes effect immediately.', { exact: true })).toHaveCount(0);
    });

    test('a refusal without a usable field is the whole-form error above the buttons', async ({ page }) => {
        await openBrandSettings(page, {
            save: (route) => route.fulfill({ status: 500, json: { success: false, message: 'boom' } }),
        });
        await fillValid(page);
        await saveButton(page).click();
        await expect(page.getByRole('alert').filter({ hasText: 'That didn’t work. Please try again.' }))
            .toBeVisible();
        await expect(field.name(page)).toHaveValue('Cup Timer');
    });

    test('Restore defaults asks, then refills from the answer and confirms', async ({ page }) => {
        let clears = 0;
        await openBrandSettings(page, {
            view: siteBrandingAdminSaved(),
            clear: (route) => {
                clears += 1;
                return route.fulfill({ json: siteBrandingAdminCurrent() });
            },
        });

        await clearButton(page).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('heading', { name: 'Please confirm' })).toBeVisible();
        await expect(dialog.getByText(
            'Restoring defaults deletes the branding saved here — back to server defaults or the site default.',
            { exact: true },
        )).toBeVisible();
        await dialog.getByRole('button', { name: 'Restore defaults' }).click();

        await expect.poll(() => clears).toBe(1);
        await expect(page.getByText('Site defaults restored.', { exact: true })).toBeVisible();
        await expect(field.name(page)).toHaveValue('');
        await expect(page.getByText(
            'Nothing set yet — the site’s default look and name are in use.',
            { exact: true },
        )).toBeVisible();
        await expect(clearButton(page)).toHaveCount(0);
        await expect(removeButton(page)).toHaveCount(0);
    });

    test('unsaved edits ask before the clear confirmation, each about its own object', async ({ page }) => {
        let clears = 0;
        await openBrandSettings(page, {
            view: siteBrandingAdminSaved(),
            clear: (route) => {
                clears += 1;
                return route.fulfill({ json: siteBrandingAdminCurrent() });
            },
        });

        await field.name(page).fill('Unsaved Name');
        await clearButton(page).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('heading', { name: 'Unsaved changes' })).toBeVisible();
        await dialog.getByRole('button', { name: 'Leave and discard' }).click();
        await expect.poll(() => clears).toBe(0);
        // The clear confirmation follows.
        await expect(dialog.getByRole('heading', { name: 'Please confirm' })).toBeVisible();
        await dialog.getByRole('button', { name: 'Restore defaults' }).click();
        await expect.poll(() => clears).toBe(1);
        await expect(field.name(page)).toHaveValue('');
    });
});

test.describe('the area guard and the registration switch (FX-098)', () => {
    test('leaving with unsaved edits asks; staying keeps the edits', async ({ page }) => {
        await openBrandSettings(page);

        await field.name(page).fill('Guarded Name');
        await page.getByRole('link', { name: 'Back to all settings' }).click();
        const dialog = page.getByRole('dialog');
        await expect(dialog.getByRole('heading', { name: 'Unsaved changes' })).toBeVisible();
        await expect(dialog.getByText(
            'Site branding has unsaved changes; leaving will discard them.',
            { exact: true },
        )).toBeVisible();
        await dialog.getByRole('button', { name: 'Stay on this page' }).click();
        await expect(page).toHaveURL(/\/admin\/settings$/);
        await expect(field.name(page)).toHaveValue('Guarded Name');

        await page.getByRole('link', { name: 'Back to all settings' }).click();
        await dialog.getByRole('button', { name: 'Leave and discard' }).click();
        await expect(page).toHaveURL(/\/admin$/);
    });

    test('the registration switch saves at once and never triggers the guard', async ({ page }) => {
        let registrations = 0;
        await openBrandSettings(page);
        await page.route('**/api/admin/settings/registration', (route) => {
            if (route.request().method() !== 'GET') {
                registrations += 1;
            }
            return route.fulfill({
                json: { success: true, data: { registrationOpen: true, source: 'admin', updatedAt: AT_1, updatedBy: 'boss' } },
            });
        });

        await page.getByRole('switch').click();
        await expect.poll(() => registrations).toBe(1);

        // The switch is not part of the unsaved-changes guard: leaving is free.
        await page.getByRole('link', { name: 'Back to all settings' }).click();
        await expect(page).toHaveURL(/\/admin$/);
        await expect(page.getByRole('dialog')).toHaveCount(0);
    });
});

test.describe('a failed read (FX-097)', () => {
    test('the card says so with a retry; the registration card keeps working', async ({ page }) => {
        let failing = true;
        await openBrandSettings(page, {
            view: (route) => (failing
                ? route.fulfill({ status: 500, json: { success: false, message: 'boom' } })
                : route.fulfill({ json: siteBrandingAdminCurrent() })),
        });

        await expect(page.getByText('Couldn’t load', { exact: true })).toBeVisible();
        await expect(saveButton(page)).toHaveCount(0);
        await expect(page.getByRole('switch')).toBeVisible();

        // Retry with the read working again brings the form back.
        failing = false;
        await page.getByRole('button', { name: 'Try again' }).click();
        await expect(field.name(page)).toBeVisible();
        await expect(saveButton(page)).toBeVisible();
    });
});

test.describe('the public exit contract (api-P-08 DA-17/DA-18)', () => {
    test('the app-root read answers exactly five fields; the Logo endpoint 404s when unset', async ({ page }) => {
        const payloads = [];
        await useLanguage(page);
        await mockBaseApi(page);
        await page.route('**/api/auth/me', (route) => route.fulfill({
            json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
        }));
        await page.route('**/api/site/branding/current', (route) => {
            const json = siteBrandingCurrent();
            payloads.push(json.data);
            return route.fulfill({ json });
        });

        await page.goto('/admin/settings');
        await expect(page.getByRole('heading', { level: 2, name: 'Site branding' })).toBeVisible();
        await expect.poll(() => payloads.length).toBeGreaterThanOrEqual(1);

        const data = payloads[0];
        expect(Object.keys(data).sort()).toEqual([
            'color', 'hasLogo', 'logoUpdatedAt', 'logoUrl', 'name',
        ]);
        expect(data.name).toBeNull();
        expect(data.color).toBeNull();
        expect(data.hasLogo).toBe(false);

        // No Logo set: the bytes endpoint answers 404 (the built-ins stand in).
        const status = await page.evaluate(() =>
            fetch('/api/site/branding/logo').then((response) => response.status));
        expect(status).toBe(404);
    });
});
