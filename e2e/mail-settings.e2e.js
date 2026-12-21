import { expect, test } from '@playwright/test';
import {
    ADMIN_SELF,
    MAIL_SETTINGS_FIELD_ERROR,
    MAIL_SETTINGS_NO_KEY,
    MAIL_TEST_SENT,
    mailSettingsCleared,
    mailSettingsCurrent,
    mailSettingsSaved,
    meResponse,
    mockBaseApi,
    useLanguage,
} from './mocks';

/**
 * R25, the mail area's service settings form (admin-page v3.0 §5.4,
 * FX-070~FX-084; 设计方案 R25 §1.4 ⑦~⑬): the first block of /admin/mail.
 *  - three head-line states (unconfigured, saved here, server default) with
 *    the non-secret fields prefilled and the password box always empty;
 *  - the password is write-only: never echoed, "set / not set" note only;
 *  - pre-check per field in the server's order, all red messages at once,
 *    focus on the first failing field, no request sent;
 *  - the closed eight-key body: port a number, non-password fields trimmed,
 *    the password exactly as typed;
 *  - field-level 400 lands under its field; a 400 without a field is the
 *    whole-form "cannot store passwords yet" alert; inputs survive;
 *  - a save replaces the shared read view: the status block turns to
 *    "Enabled" with its source, the test-send form appears, the password box
 *    empties and says "Set.", and focus stays on Save;
 *  - "Clear settings" asks first (unsaved edits ask once more before it),
 *    then falls back to the server default or to unconfigured;
 *  - leaving with unsaved edits asks (the area's merged guard asks for the
 *    form and the template editor one after the other);
 *  - a failed read keeps the status block away and leaves the templates
 *    block and the recovery note working.
 *
 * English pinned for exact assertions.
 */

const SAVED_SETTINGS = {
    host: 'smtp.example.com',
    port: 587,
    security: 'starttls',
    user: 'noreply@example.com',
    fromName: 'Debate Match Timer',
    fromAddress: 'noreply@example.com',
    linkBase: 'https://debatetimer.example',
};

async function openMailSettings(page, { view, save, clear } = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));
    if (view) {
        await page.route('**/api/admin/mail-settings/current', (route) =>
            route.fulfill({ json: mailSettingsCurrent(view) }));
    }
    if (save) {
        await page.route('**/api/admin/mail-settings/save', save);
    }
    if (clear) {
        await page.route('**/api/admin/mail-settings/clear', clear);
    }
    await page.goto('/admin/mail');
    await expect(page.getByRole('heading', { level: 1, name: 'Email' })).toBeVisible();
}

const field = {
    host: (page) => page.getByLabel('SMTP server'),
    port: (page) => page.getByLabel('Port'),
    security: (page) => page.getByRole('combobox', { name: 'Encryption' }),
    user: (page) => page.getByLabel('Account'),
    password: (page) => page.getByLabel('Password'),
    fromName: (page) => page.getByLabel('Sender name'),
    fromAddress: (page) => page.getByLabel('Sender address'),
    linkBase: (page) => page.getByLabel('Site address'),
};

const saveButton = (page) => page.getByRole('button', { name: 'Save', exact: true });
const clearButton = (page) => page.getByRole('button', { name: 'Clear settings', exact: true });

async function fillRequired(page, { host = 'smtp.example.com', fromAddress = 'noreply@example.com', linkBase = 'https://debatetimer.example' } = {}) {
    await field.host(page).fill(host);
    await field.fromAddress(page).fill(fromAddress);
    await field.linkBase(page).fill(linkBase);
}

test('unconfigured state: blank prefill, port 587, STARTTLS, empty password, no Clear settings', async ({ page }) => {
    await openMailSettings(page);

    await expect(page.getByText(
        'The mail service isn’t set up yet, so no email can go out. Fill this in and save to turn it on.',
        { exact: true },
    )).toBeVisible();

    await expect(field.host(page)).toHaveValue('');
    await expect(field.host(page)).toHaveAttribute('placeholder', 'smtp.example.com');
    await expect(field.port(page)).toHaveValue('587');
    await expect(field.security(page)).toHaveText('STARTTLS (encrypts after connecting, usually port 587)');
    await expect(field.user(page)).toHaveValue('');
    await expect(field.password(page)).toHaveValue('');
    await expect(field.fromName(page)).toHaveValue('');
    await expect(field.fromAddress(page)).toHaveValue('');
    await expect(field.linkBase(page)).toHaveValue('');
    await expect(field.linkBase(page)).toHaveAttribute('placeholder', 'https://example.com');

    // The password box is write-only: masked, autofill off, empty, and the
    // note underneath says it is not set yet.
    await expect(field.password(page)).toHaveAttribute('type', 'password');
    await expect(field.password(page)).toHaveAttribute('autocomplete', 'new-password');
    await expect(page.getByText(
        'Not set. Leave it blank if the mail service needs no sign-in.',
        { exact: true },
    )).toBeVisible();

    // No record to clear, and the status block says not enabled with no test form.
    await expect(clearButton(page)).toHaveCount(0);
    await expect(saveButton(page)).toBeEnabled();
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
    await expect(page.getByText(
        'No email can go out. Save the mail service settings above to turn it on.',
        { exact: true },
    )).toBeVisible();
    await expect(page.getByLabel('Recipient address')).toHaveCount(0);
});

test('a partial server default reads as incomplete and prefills what it has', async ({ page }) => {
    await openMailSettings(page, {
        view: {
            configured: false,
            source: 'env',
            missing: ['from', 'link_base'],
            hasPassword: false,
            settings: { ...SAVED_SETTINGS, fromName: '', fromAddress: '', linkBase: '' },
        },
    });

    await expect(page.getByText(
        'The server’s default settings are incomplete, so no email can go out. Complete this form and save to turn it on.',
        { exact: true },
    )).toBeVisible();
    await expect(field.host(page)).toHaveValue('smtp.example.com');
    await expect(field.port(page)).toHaveValue('587');
    await expect(field.user(page)).toHaveValue('noreply@example.com');
    await expect(field.fromAddress(page)).toHaveValue('');
    await expect(field.linkBase(page)).toHaveValue('');
    await expect(clearButton(page)).toHaveCount(0);
});

test('saved-here state: head line names who and when, password is never echoed, Save waits for a change', async ({ page }) => {
    const saved = mailSettingsSaved().data;
    await openMailSettings(page, {
        view: {
            ...saved,
            settings: { ...saved.settings, password: 'sentinel-secret-1788' },
        },
    });

    await expect(page.getByText(/^Now using the settings saved here by boss at .+2026.*\.$/)).toBeVisible();
    await expect(field.host(page)).toHaveValue('smtp.example.com');
    await expect(field.port(page)).toHaveValue('587');
    await expect(field.security(page)).toHaveText('STARTTLS (encrypts after connecting, usually port 587)');
    await expect(field.user(page)).toHaveValue('noreply@example.com');
    await expect(field.fromName(page)).toHaveValue('Debate Match Timer');
    await expect(field.fromAddress(page)).toHaveValue('noreply@example.com');
    await expect(field.linkBase(page)).toHaveValue('https://debatetimer.example');

    // Password never echoed anywhere; the note says one is set.
    await expect(field.password(page)).toHaveValue('');
    await expect(page.getByText(
        'Set. Leave it blank to keep it; type a new one to replace it.',
        { exact: true },
    )).toBeVisible();
    expect(await page.locator('body').innerText()).not.toContain('sentinel-secret-1788');

    // Clear appears for the admin record; Save is unavailable until something changes.
    await expect(clearButton(page)).toBeVisible();
    await expect(saveButton(page)).toBeDisabled();
    await field.fromName(page).fill('Debate Match Timer 2');
    await expect(saveButton(page)).toBeEnabled();

    // The status block agrees with the read view and offers the test send.
    await expect(page.getByText('Enabled', { exact: true })).toBeVisible();
    await expect(page.getByText('Using the settings saved here', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Recipient address')).toBeVisible();
});

test('server default state: prefills the non-secret settings and can be saved as it stands', async ({ page }) => {
    await openMailSettings(page, {
        view: {
            configured: true,
            source: 'env',
            missing: [],
            hasPassword: true,
            settings: SAVED_SETTINGS,
        },
    });

    await expect(page.getByText(
        'Now using the server’s default settings. Saving here replaces them.',
        { exact: true },
    )).toBeVisible();
    await expect(field.host(page)).toHaveValue('smtp.example.com');
    await expect(field.user(page)).toHaveValue('noreply@example.com');
    await expect(field.fromName(page)).toHaveValue('Debate Match Timer');
    await expect(field.fromAddress(page)).toHaveValue('noreply@example.com');
    await expect(field.linkBase(page)).toHaveValue('https://debatetimer.example');
    await expect(field.password(page)).toHaveValue('');
    await expect(page.getByText(
        'Set. Leave it blank to keep it; type a new one to replace it.',
        { exact: true },
    )).toBeVisible();
    await expect(clearButton(page)).toHaveCount(0);
    // Saving an unchanged server default is the meaningful move into the admin record.
    await expect(saveButton(page)).toBeEnabled();
    await expect(page.getByText('Enabled', { exact: true })).toBeVisible();
    await expect(page.getByText('Using the server’s default settings', { exact: true })).toBeVisible();
});

test('pre-check: an empty save flags the three required fields, focuses host and sends nothing', async ({ page }) => {
    const bodies = [];
    await openMailSettings(page, {
        save: (route) => {
            bodies.push(route.request().postDataJSON());
            return route.fulfill({ json: mailSettingsSaved() });
        },
    });

    await saveButton(page).click();
    await expect(page.getByText('Enter the SMTP server address.', { exact: true })).toBeVisible();
    await expect(page.getByText('Enter a valid sender address.', { exact: true })).toBeVisible();
    await expect(page.getByText(
        'Enter the full site address, e.g. https://example.com: starting with http:// or https://, the domain only, no path after it.',
        { exact: true },
    )).toBeVisible();
    await expect(field.host(page)).toBeFocused();
    expect(bodies).toEqual([]);
});

test('pre-check: every field shows its own message before any request goes out', async ({ page }) => {
    const bodies = [];
    await openMailSettings(page, {
        save: (route) => {
            bodies.push(route.request().postDataJSON());
            return route.fulfill({ json: mailSettingsSaved() });
        },
    });
    await fillRequired(page);

    await field.host(page).fill('https://smtp.example.com');
    await saveButton(page).click();
    await expect(page.getByText(
        'The SMTP server is an address like smtp.example.com: no https://, path or port, no part starting or ending with a hyphen, 253 characters at most.',
        { exact: true },
    )).toBeVisible();
    await expect(field.host(page)).toBeFocused();
    await field.host(page).fill('smtp.example.com');

    await field.port(page).fill('70000');
    await saveButton(page).click();
    await expect(page.getByText('The port is a whole number from 1 to 65535.', { exact: true })).toBeVisible();
    await expect(field.port(page)).toBeFocused();
    await field.port(page).fill('587');

    await field.user(page).fill('a'.repeat(255));
    await saveButton(page).click();
    await expect(page.getByText(
        'The account can be 254 characters at most and can’t contain control characters such as line breaks.',
        { exact: true },
    )).toBeVisible();
    await expect(field.user(page)).toBeFocused();
    await field.user(page).fill('');

    await field.fromName(page).fill('a,b');
    await saveButton(page).click();
    await expect(page.getByText(/^The sender name can be 200 characters at most/)).toBeVisible();
    await expect(field.fromName(page)).toBeFocused();
    await field.fromName(page).fill('');

    await field.password(page).fill('x'.repeat(1025));
    await saveButton(page).click();
    await expect(page.getByText('The password is too long: 1024 characters at most.', { exact: true })).toBeVisible();
    await expect(field.password(page)).toBeFocused();
    await field.password(page).fill('');

    await field.fromAddress(page).fill('a@b');
    await saveButton(page).click();
    await expect(page.getByText('Enter a valid sender address.', { exact: true })).toBeVisible();
    await expect(field.fromAddress(page)).toBeFocused();
    await field.fromAddress(page).fill('noreply@example.com');

    await field.linkBase(page).fill('example.com');
    await saveButton(page).click();
    await expect(page.getByText(
        'Enter the full site address, e.g. https://example.com: starting with http:// or https://, the domain only, no path after it.',
        { exact: true },
    )).toBeVisible();
    await expect(field.linkBase(page)).toBeFocused();
    await field.linkBase(page).fill('https://debatetimer.example');

    // None of the refused attempts reached the server.
    expect(bodies).toEqual([]);

    await saveButton(page).click();
    await expect.poll(() => bodies.length).toBe(1);
});

test('the body is the closed eight keys: port a number, fields trimmed, password as typed, host case kept', async ({ page }) => {
    const bodies = [];
    await openMailSettings(page, {
        save: (route) => {
            bodies.push(route.request().postDataJSON());
            return route.fulfill({
                json: mailSettingsSaved({
                    settings: {
                        host: 'SMTP.Example.com',
                        port: 465,
                        security: 'ssl',
                        user: 'account@example.com',
                        fromName: 'Name',
                        fromAddress: 'Sender@Example.com',
                        linkBase: 'https://debatetimer.example',
                    },
                }),
            });
        },
    });

    await field.host(page).fill('  SMTP.Example.com  ');
    await field.port(page).fill(' 465 ');
    await field.security(page).click();
    await page.getByRole('option', { name: /^SSL\/TLS/ }).click();
    await field.user(page).fill('  account@example.com  ');
    await field.password(page).fill(' pw ');
    await field.fromName(page).fill('  Name  ');
    await field.fromAddress(page).fill('  Sender@Example.com  ');
    await field.linkBase(page).fill('  https://debatetimer.example  ');
    await saveButton(page).click();

    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0]).toEqual({
        host: 'SMTP.Example.com',
        port: 465,
        security: 'ssl',
        user: 'account@example.com',
        password: ' pw ',
        fromName: 'Name',
        fromAddress: 'Sender@Example.com',
        linkBase: 'https://debatetimer.example',
    });
    expect(Object.keys(bodies[0])).toEqual([
        'host', 'port', 'security', 'user', 'password', 'fromName', 'fromAddress', 'linkBase',
    ]);
});

test('saving updates the form and the status block together, clears the password and keeps focus on Save', async ({ page }) => {
    const bodies = [];
    await openMailSettings(page, {
        save: (route) => {
            bodies.push(route.request().postDataJSON());
            return route.fulfill({ json: mailSettingsSaved() });
        },
    });

    await fillRequired(page);
    await field.password(page).fill('secret-value');
    await saveButton(page).click();

    await expect.poll(() => bodies.length).toBe(1);
    // Success sentence above the buttons (FX-077), no toast for it.
    await expect(page.getByText(
        'Saved. It takes effect immediately. Send a test email to confirm the connection works.',
        { exact: true },
    )).toBeVisible();
    // Block two flips in the same update: enabled, saved-here source, test form shown.
    await expect(page.getByText('Enabled', { exact: true })).toBeVisible();
    await expect(page.getByText('Using the settings saved here', { exact: true })).toBeVisible();
    await expect(page.getByText('Not enabled', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Recipient address')).toBeVisible();
    await expect(page.getByText(/^Now using the settings saved here by boss at .+2026.*\.$/)).toBeVisible();
    // The password box empties and says one is now set; Clear settings appears.
    await expect(field.password(page)).toHaveValue('');
    await expect(page.getByText(
        'Set. Leave it blank to keep it; type a new one to replace it.',
        { exact: true },
    )).toBeVisible();
    await expect(clearButton(page)).toBeVisible();
    // Focus stays on Save, which is now unavailable until the next change.
    await expect(saveButton(page)).toBeFocused();
    await expect(saveButton(page)).toBeDisabled();

    // The next edit folds the success sentence away.
    await field.fromName(page).fill('Debate Match Timer 2');
    await expect(page.getByText(
        'Saved. It takes effect immediately. Send a test email to confirm the connection works.',
        { exact: true },
    )).toHaveCount(0);
});

test('a field-level 400 lands under its field, focuses it and keeps every input and the status', async ({ page }) => {
    await openMailSettings(page, {
        save: (route) => route.fulfill(MAIL_SETTINGS_FIELD_ERROR('linkBase', 'Invalid site address')),
    });
    await fillRequired(page);
    await field.password(page).fill('keep-me');
    await field.user(page).fill('account@example.com');
    await saveButton(page).click();

    await expect(page.getByText(
        'Enter the full site address, e.g. https://example.com: starting with http:// or https://, the domain only, no path after it.',
        { exact: true },
    )).toBeVisible();
    await expect(field.linkBase(page)).toBeFocused();
    await expect(field.host(page)).toHaveValue('smtp.example.com');
    await expect(field.password(page)).toHaveValue('keep-me');
    await expect(field.user(page)).toHaveValue('account@example.com');
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
});

test('a 400 without a field is the whole-form refusal: alert above the buttons, focused, inputs kept', async ({ page }) => {
    await openMailSettings(page, {
        save: (route) => route.fulfill(MAIL_SETTINGS_NO_KEY),
    });
    await fillRequired(page);
    await field.password(page).fill('secret-value');
    await saveButton(page).click();

    const message = 'This server isn’t ready to store passwords yet, so settings with a password can’t be saved. Save with the password blank for now, or finish the server setup and try again.';
    const alert = page.getByRole('alert').filter({ hasText: message });
    await expect(alert).toBeVisible();
    await expect(alert).toBeFocused();
    await expect(field.host(page)).toHaveValue('smtp.example.com');
    await expect(field.password(page)).toHaveValue('secret-value');
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
});

test('cross rule: changing server or account with a blank password refuses locally; other edits send a blank password', async ({ page }) => {
    const bodies = [];
    const saved = mailSettingsSaved().data;
    await openMailSettings(page, {
        view: saved,
        save: (route) => {
            bodies.push(route.request().postDataJSON());
            return route.fulfill({
                json: mailSettingsSaved({
                    settings: { ...saved.settings, fromName: 'Another Name' },
                }),
            });
        },
    });

    await field.host(page).fill('smtp2.example.com');
    await saveButton(page).click();
    await expect(page.getByText(
        'The server or the account changed. Enter the password again.',
        { exact: true },
    )).toBeVisible();
    await expect(field.password(page)).toBeFocused();
    expect(bodies).toEqual([]);

    await field.host(page).fill('smtp.example.com');
    await field.user(page).fill('other@example.com');
    await saveButton(page).click();
    await expect(page.getByText(
        'The server or the account changed. Enter the password again.',
        { exact: true },
    )).toBeVisible();
    expect(bodies).toEqual([]);

    // Only the display name changes: server and account are as loaded, so the
    // blank password is accepted and sent as ''.
    await field.user(page).fill('noreply@example.com');
    await field.fromName(page).fill('Another Name');
    await saveButton(page).click();
    await expect.poll(() => bodies.length).toBe(1);
    expect(bodies[0]).toEqual({
        host: 'smtp.example.com',
        port: 587,
        security: 'starttls',
        user: 'noreply@example.com',
        password: '',
        fromName: 'Another Name',
        fromAddress: 'noreply@example.com',
        linkBase: 'https://debatetimer.example',
    });
    await expect(page.getByText(
        'Saved. It takes effect immediately. Send a test email to confirm the connection works.',
        { exact: true },
    )).toBeVisible();
});

test('clearing asks with the full copy, returns to unconfigured and folds the test form away', async ({ page }) => {
    let clears = 0;
    const saved = mailSettingsSaved().data;
    await openMailSettings(page, {
        view: saved,
        clear: (route) => {
            clears += 1;
            return route.fulfill({ json: mailSettingsCleared() });
        },
    });

    await clearButton(page).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText('Please confirm', { exact: true })).toBeVisible();
    await expect(dialog.getByText(
        'This deletes the mail service settings saved here, including the saved password, and goes back to the server’s default settings. If the server has none, no email can go out until you save again. Email templates are not affected. Clear?',
        { exact: true },
    )).toBeVisible();
    await dialog.getByRole('button', { name: 'Clear settings', exact: true }).click();

    await expect.poll(() => clears).toBe(1);
    await expect(clearButton(page)).toHaveCount(0);
    await expect(field.host(page)).toHaveValue('');
    await expect(field.port(page)).toHaveValue('587');
    await expect(field.password(page)).toHaveValue('');
    await expect(page.getByText(
        'The mail service isn’t set up yet, so no email can go out. Fill this in and save to turn it on.',
        { exact: true },
    )).toBeVisible();
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Recipient address')).toHaveCount(0);
    await expect(page.getByText('Mail service settings cleared.', { exact: true })).toBeVisible();
});

test('clearing falls back to the server default when one is configured', async ({ page }) => {
    const saved = mailSettingsSaved().data;
    await openMailSettings(page, {
        view: saved,
        clear: (route) => route.fulfill({
            json: mailSettingsCleared({
                configured: true,
                source: 'env',
                missing: [],
                hasPassword: false,
                settings: SAVED_SETTINGS,
            }),
        }),
    });

    await clearButton(page).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Clear settings', exact: true }).click();

    await expect(clearButton(page)).toHaveCount(0);
    await expect(page.getByText(
        'Now using the server’s default settings. Saving here replaces them.',
        { exact: true },
    )).toBeVisible();
    await expect(field.host(page)).toHaveValue('smtp.example.com');
    await expect(page.getByText(
        'Not set. Leave it blank if the mail service needs no sign-in.',
        { exact: true },
    )).toBeVisible();
    await expect(page.getByText('Enabled', { exact: true })).toBeVisible();
    await expect(page.getByText('Using the server’s default settings', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Recipient address')).toBeVisible();
});

test('clearing with unsaved edits asks to discard first, then the clear confirmation', async ({ page }) => {
    let clears = 0;
    const saved = mailSettingsSaved().data;
    await openMailSettings(page, {
        view: saved,
        clear: (route) => {
            clears += 1;
            return route.fulfill({ json: mailSettingsCleared() });
        },
    });
    await field.fromName(page).fill('Unsaved Name');

    await clearButton(page).click();
    let dialog = page.getByRole('dialog', { name: 'Unsaved changes' });
    await expect(dialog.getByText(
        'The mail service settings have unsaved changes; leaving will discard them.',
        { exact: true },
    )).toBeVisible();
    await dialog.getByRole('button', { name: 'Stay on this page' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(field.fromName(page)).toHaveValue('Unsaved Name');
    expect(clears).toBe(0);

    await clearButton(page).click();
    dialog = page.getByRole('dialog', { name: 'Unsaved changes' });
    await dialog.getByRole('button', { name: 'Leave and discard' }).click();
    const confirmDialog = page.getByRole('dialog', { name: 'Please confirm' });
    await expect(confirmDialog).toBeVisible();
    // Cancelling the clear leaves everything as it was.
    await confirmDialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(clears).toBe(0);

    await clearButton(page).click();
    await page.getByRole('dialog', { name: 'Unsaved changes' })
        .getByRole('button', { name: 'Leave and discard' }).click();
    await page.getByRole('dialog', { name: 'Please confirm' })
        .getByRole('button', { name: 'Clear settings', exact: true }).click();
    await expect.poll(() => clears).toBe(1);
    await expect(clearButton(page)).toHaveCount(0);
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
});

test('unsaved edits guard the ways out: staying keeps, leaving discards; the template editor asks after the form', async ({ page }) => {
    await openMailSettings(page);

    await field.host(page).fill('smtp.example.com');
    await page.getByRole('link', { name: 'Back to all settings' }).click();
    let dialog = page.getByRole('dialog', { name: 'Unsaved changes' });
    await expect(dialog.getByText(
        'The mail service settings have unsaved changes; leaving will discard them.',
        { exact: true },
    )).toBeVisible();
    await dialog.getByRole('button', { name: 'Stay on this page' }).click();
    await expect(page).toHaveURL(/\/admin\/mail$/);
    await expect(field.host(page)).toHaveValue('smtp.example.com');

    // The AppBar's way back to the timer runs the same guard.
    await page.getByRole('button', { name: 'Back to timer' }).click();
    dialog = page.getByRole('dialog', { name: 'Unsaved changes' });
    await expect(dialog.getByText(
        'The mail service settings have unsaved changes; leaving will discard them.',
        { exact: true },
    )).toBeVisible();
    await dialog.getByRole('button', { name: 'Leave and discard' }).click();
    await expect(page).toHaveURL(/\/$/);

    // Both dirty (settings form and template editor): one confirmation each,
    // the settings form first, then the template editor (FX-081).
    await page.goto('/admin/mail');
    await expect(field.host(page)).toHaveValue('');
    await field.host(page).fill('smtp.example.com');
    await page.getByRole('button', { name: /^Password reset email\s+中文/ }).click();
    await expect(page.getByLabel('Subject')).toBeVisible();
    await page.getByLabel('Subject').fill('未保存的主题');

    await page.getByRole('link', { name: 'Back to all settings' }).click();
    dialog = page.getByRole('dialog', { name: 'Unsaved changes' });
    await expect(dialog.getByText(
        'The mail service settings have unsaved changes; leaving will discard them.',
        { exact: true },
    )).toBeVisible();
    await dialog.getByRole('button', { name: 'Leave and discard' }).click();
    // The template editor's own question follows.
    const templateDialog = page.getByRole('dialog', { name: 'Unsaved changes' });
    await expect(templateDialog.getByText(
        'This template has unsaved changes; leaving will discard them.',
        { exact: true },
    )).toBeVisible();
    await templateDialog.getByRole('button', { name: 'Stay on this page' }).click();
    await expect(page).toHaveURL(/\/admin\/mail\?edit=password_reset%3Azh-Hans$/);
});

test('an invalid recipient shows the inline format error and sends nothing', async ({ page }) => {
    const saved = mailSettingsSaved().data;
    await openMailSettings(page, { view: saved });

    const bodies = [];
    await page.route('**/api/admin/mail/test', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: MAIL_TEST_SENT });
    });
    const input = page.getByLabel('Recipient address');
    const form = input.locator('xpath=ancestor::form');
    await expect(form).toHaveAttribute('novalidate', '');
    await input.fill('not-an-email');
    await page.getByRole('button', { name: 'Send test email' }).click();

    await expect(form.getByRole('alert')).toHaveText(
        'That email address doesn’t look right — check it and try again.',
    );
    await page.waitForTimeout(100);
    expect(bodies).toEqual([]);
});

test('sending a test email after saving works; a 503 re-reads the status back to off and folds the form', async ({ page }) => {
    const saved = mailSettingsSaved().data;
    await openMailSettings(page, { view: saved });

    const testBodies = [];
    await page.route('**/api/admin/mail/test', (route) => {
        testBodies.push(route.request().postDataJSON());
        return route.fulfill({ json: MAIL_TEST_SENT });
    });
    await page.getByLabel('Recipient address').fill('chief@example.com');
    await page.getByRole('button', { name: 'Send test email' }).click();
    await expect.poll(() => testBodies).toEqual([{ address: 'chief@example.com', lng: 'en' }]);
    const testForm = page.getByLabel('Recipient address').locator('xpath=ancestor::form');
    await expect(testForm.getByText('Test email sent to chief@example.com — check the inbox.')).toBeVisible();

    // The channel was cleared elsewhere: 503 says so, the read view is
    // re-read and both blocks turn back to unconfigured and not enabled.
    let reads = 0;
    await page.route('**/api/admin/mail-settings/current', (route) => {
        reads += 1;
        return route.fulfill({ json: mailSettingsCurrent() });
    });
    await page.route('**/api/admin/mail/test', (route) => route.fulfill({
        status: 503,
        json: { success: false, message: 'Email features are not available on this server' },
    }));
    await page.getByRole('button', { name: 'Send test email' }).click();
    await expect(page.getByText(
        'The mail service isn’t set up yet. Save the settings above first.',
        { exact: true },
    )).toBeVisible();
    await expect.poll(() => reads).toBeGreaterThanOrEqual(1);
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Recipient address')).toHaveCount(0);
    await expect(page.getByText(
        'The mail service isn’t set up yet, so no email can go out. Fill this in and save to turn it on.',
        { exact: true },
    )).toBeVisible();
    await expect(clearButton(page)).toHaveCount(0);
});

test('a 500 on save shows the generic failure alert and keeps the inputs', async ({ page }) => {
    await openMailSettings(page, {
        save: (route) => route.fulfill({ status: 500, json: { success: false, message: 'boom' } }),
    });
    await fillRequired(page);
    await saveButton(page).click();

    const alert = page.getByRole('alert').filter({ hasText: 'That didn’t work. Please try again.' });
    await expect(alert).toBeVisible();
    await expect(alert).toBeFocused();
    await expect(field.host(page)).toHaveValue('smtp.example.com');
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
});

test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 720 } });

    test('the settings form stacks in one column with Clear settings above Save', async ({ page }) => {
        const saved = mailSettingsSaved().data;
        await openMailSettings(page, { view: saved });

        const hostBox = await field.host(page).boundingBox();
        const portBox = await field.port(page).boundingBox();
        expect(Math.abs(portBox.x - hostBox.x)).toBeLessThan(2);
        expect(portBox.y).toBeGreaterThan(hostBox.y + hostBox.height - 1);

        const clearBox = await clearButton(page).boundingBox();
        const saveBox = await saveButton(page).boundingBox();
        expect(clearBox.y + clearBox.height).toBeLessThanOrEqual(saveBox.y + 1);
        expect(clearBox.width).toBeLessThan(saveBox.width);
        expect(Math.abs(saveBox.x - hostBox.x)).toBeLessThan(2);
    });
});

test('a failed settings read shows the retry in block one, hides block two and leaves templates and the note working', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));
    await page.route('**/api/admin/mail-settings/current', (route) =>
        route.fulfill({ status: 500, json: { success: false, message: 'boom' } }));
    await page.goto('/admin/mail');

    await expect(page.getByRole('heading', { level: 1, name: 'Email' })).toBeVisible();
    await expect(page.getByText(/Couldn’t load/)).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again', exact: true })).toBeVisible();
    // No form and no status block while the read failed.
    await expect(saveButton(page)).toHaveCount(0);
    await expect(page.getByText('Not enabled', { exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Recipient address')).toHaveCount(0);
    // Blocks three and four are unaffected.
    await expect(page.getByText('Unmodified', { exact: true })).toHaveCount(6);
    await expect(page.getByText('About password recovery')).toBeVisible();

    await page.route('**/api/admin/mail-settings/current', (route) =>
        route.fulfill({ json: mailSettingsCurrent() }));
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByText(
        'The mail service isn’t set up yet, so no email can go out. Fill this in and save to turn it on.',
        { exact: true },
    )).toBeVisible();
    await expect(field.host(page)).toHaveValue('');
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
    await expect(saveButton(page)).toBeEnabled();
});
