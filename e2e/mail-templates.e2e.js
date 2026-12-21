import { expect, test } from '@playwright/test';
import {
    ADMIN_SELF,
    mailTemplateReset,
    mailTemplateSaved,
    mailTemplatesCurrent,
    meResponse,
    mockBaseApi,
    useLanguage,
} from './mocks';

/**
 * R24, the admin mail area's template block (admin-page v2.0 §4.10/§4.11,
 * unchanged in v3.0):
 *  - the six-row list (type × language × modified mark) opens the editing
 *    view on the same route via ?edit=<type>:<language>;
 *  - the editor holds subject and HTML source, previews the edited text in a
 *    sandboxed iframe (no scripts, {{link}} as a fake-address strip), and
 *    never puts the edited HTML into the page's own document;
 *  - a body without {{link}} is refused in place; saving answers with the
 *    sanitized copy, which refills the editor (a removal is said aloud);
 *  - restoring the default refills the default text;
 *  - leaving with unsaved changes asks first.
 *
 * Editing works whether or not the mail service is enabled (FX-42j) — the
 * templates block reads MAIL-TPL-CURRENT only, not the service status.
 * English pinned for exact assertions.
 */

async function openMailArea(page, path = '/admin/mail') {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));
    await page.goto(path);
}

// A list row's accessible name reads "type language mark" (the › glyph is
// aria-hidden); type and language are matched with flexible spacing between
// them, the mark left free.
const rowButton = (page, type, language) => page.getByRole('button', {
    name: new RegExp(`^${type}\\s+${language}`),
});

// Since v3.0 the mail area has a settings form whose Save button shares the
// wording "Save" with the editor's (admin-page §5.4 FX-076): scope the
// editor's controls to the card that holds the Subject field.
const editorCard = (page) => page.getByLabel('Subject')
    .locator('xpath=ancestor::*[contains(@class,"MuiCard-root")][1]');
const editorSave = (page) => editorCard(page).getByRole('button', { name: 'Save', exact: true });

test('the list shows the six templates and opens the editor through ?edit=', async ({ page }) => {
    await openMailArea(page);

    for (const [type, language] of [
        ['Password reset email', '中文'],
        ['Password reset email', 'English'],
        ['Email verification message', 'English'],
    ]) {
        await expect(rowButton(page, type, language)).toBeVisible();
    }
    // All six default rows are unmodified.
    await expect(page.getByText('Unmodified', { exact: true })).toHaveCount(6);
    await expect(page.getByText('Modified', { exact: true })).toHaveCount(0);

    await rowButton(page, 'Password reset email', '中文').click();
    await expect(page).toHaveURL(/\/admin\/mail\?edit=password_reset%3Azh-Hans$/);
    // The editor carries the effective content (the default here) and the
    // focus starts in the subject field (FX-42a).
    await expect(page.getByLabel('Subject')).toBeVisible();
    await expect(page.getByLabel('Subject')).toBeFocused();
    await expect(page.getByLabel('Subject')).toHaveValue('重置你的 Debate Match Timer 密码');
    await expect(page.getByLabel('HTML body'))
        .toHaveValue('<p>有人请求重置与这个邮箱关联的…</p><a href="{{link}}">设置新密码</a>');
    await expect(page.getByRole('button', { name: 'Back to list' })).toBeVisible();
});

test('an edited template is marked in the list with who changed it and when', async ({ page }) => {
    await openMailArea(page);
    await page.route('**/api/admin/mail-templates/current', (route) => route.fulfill({
        json: mailTemplatesCurrent({
            overrides: {
                'email_verify:fr-CA': { edited: true, subject: 'Objet personnalisé', html: '<p>Corps</p><a href="{{link}}">x</a>' },
            },
        }),
    }));
    await page.reload();

    await expect(page.getByText('Modified', { exact: true })).toHaveCount(1);
    await expect(page.getByText('Unmodified', { exact: true })).toHaveCount(5);
    await expect(page.getByText(/Modified by boss at .+2026/)).toBeVisible();
});

test('the preview is a sandboxed iframe fed by the edited text, never the page document', async ({ page }) => {
    await openMailArea(page);
    await rowButton(page, 'Password reset email', '中文').click();
    await expect(page.getByLabel('Subject')).toBeFocused();

    const iframe = page.locator('iframe');
    await expect(iframe).toHaveCount(1);
    // sandbox with no allow-scripts: the preview renders but runs nothing.
    expect(await iframe.getAttribute('sandbox')).toBe('');

    const marker = '<p>preview-marker-1188</p>';
    await page.getByLabel('HTML body')
        .fill(`<p>有人请求重置… {{link}}</p>${marker}<a href="{{link}}">设置新密码</a>`);
    // The preview refreshes after the 500 ms pause, in the iframe's srcdoc.
    await expect.poll(async () => iframe.getAttribute('srcdoc'), { timeout: 5000 })
        .toContain(marker);
    // The edited text exists only inside the sandbox, not in the page itself.
    expect(await page.locator('body').innerText()).not.toContain('preview-marker-1188');
    // The aimed link became the fake address; the bare token became the
    // non-clickable strip that says what will stand there (§7 rule 7).
    const srcdoc = await iframe.getAttribute('srcdoc');
    expect(srcdoc).toContain('href="https://link-placeholder.invalid/x"');
    expect(srcdoc).toContain('the email link appears here');
});

test('a body without {{link}} is refused in place; an over-long subject cannot be saved', async ({ page }) => {
    await openMailArea(page);
    await rowButton(page, 'Password reset email', '中文').click();

    await page.getByLabel('HTML body').fill('<p>no placeholder anywhere</p>');
    await editorSave(page).click();
    await expect(page.getByText(/The body has no \{\{link\}\} placeholder/)).toBeVisible();

    // Typing the token back clears the refusal and enables saving again.
    await page.getByLabel('HTML body').fill('<p>ok</p><a href="{{link}}">go</a>');
    await expect(page.getByText(/The body has no \{\{link\}\} placeholder/)).toHaveCount(0);
    await expect(editorSave(page)).toBeEnabled();

    // A subject past 200 trimmed characters disables the save with a red count.
    await page.getByLabel('Subject').fill('x'.repeat(201));
    await expect(editorSave(page)).toBeDisabled();
    await expect(page.getByText('201/200', { exact: true })).toBeVisible();
    await page.getByLabel('Subject').fill('x'.repeat(200));
    await expect(editorSave(page)).toBeEnabled();
});

test('saving asks MAIL-TPL-SAVE and refills with the sanitized answer, saying so when it changed', async ({ page }) => {
    const bodies = [];
    await openMailArea(page);
    await rowButton(page, 'Password reset email', '中文').click();

    const edited = '<p>改好的正文</p><a href="{{link}}">设置新密码</a>';
    await page.getByLabel('Subject').fill('定制主题');
    await page.getByLabel('HTML body').fill(edited);
    await page.route('**/api/admin/mail-templates/save', (route) => {
        bodies.push(route.request().postDataJSON());
        // The server sanitizes: here it strips a script the front sent.
        return route.fulfill({ json: mailTemplateSaved({
            type: 'password_reset',
            language: 'zh-Hans',
            subject: '定制主题',
            html: edited.replace('<p>改好的正文</p>', '<p>净化后正文</p>'),
        }) });
    });
    await editorSave(page).click();

    await expect.poll(() => bodies).toEqual([{
        type: 'password_reset',
        language: 'zh-Hans',
        subject: '定制主题',
        html: edited,
    }]);
    await expect(page.getByText('Saved. Applies to the next email sent.')).toBeVisible();
    // The stored copy differs from what was sent: the editor refills with the
    // sanitized text and the removal is said aloud (FX-42g).
    await expect(page.getByLabel('HTML body')).toHaveValue('<p>净化后正文</p><a href="{{link}}">设置新密码</a>');
    await expect(page.getByText(/Some unsafe content was removed/)).toBeVisible();

    // Back to the list, the row is marked modified with the actor and time.
    await page.getByRole('button', { name: 'Back to list' }).click();
    await expect(page).toHaveURL(/\/admin\/mail$/);
    await expect(page.getByText('Modified', { exact: true })).toHaveCount(1);
    await expect(rowButton(page, 'Password reset email', '中文').locator('..')).toContainText('Modified by boss');
});

test('restoring the default confirms, refills the default text and clears the modified mark', async ({ page }) => {
    const bodies = [];
    await openMailArea(page);
    await page.route('**/api/admin/mail-templates/current', (route) => route.fulfill({
        json: mailTemplatesCurrent({
            overrides: {
                'password_reset:zh-Hans': { edited: true, subject: '定制主题', html: '<p>定制正文</p><a href="{{link}}">x</a>' },
            },
        }),
    }));
    await page.reload();
    await rowButton(page, 'Password reset email', '中文').click();

    await page.route('**/api/admin/mail-templates/reset', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: mailTemplateReset({ type: 'password_reset', language: 'zh-Hans' }) });
    });
    await page.getByRole('button', { name: 'Restore default' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog.getByText(/discards the custom content for this template and restores the default/)).toBeVisible();
    await dialog.getByRole('button', { name: 'Confirm', exact: true }).click();

    await expect.poll(() => bodies).toEqual([{ type: 'password_reset', language: 'zh-Hans' }]);
    await expect(page.getByText('Restored to default.')).toBeVisible();
    await expect(page.getByLabel('Subject')).toHaveValue('重置你的 Debate Match Timer 密码');
    await expect(page.getByLabel('HTML body'))
        .toHaveValue('<p>有人请求重置与这个邮箱关联的…</p><a href="{{link}}">设置新密码</a>');

    await page.getByRole('button', { name: 'Back to list' }).click();
    await expect(page.getByText('Unmodified', { exact: true })).toHaveCount(6);
});

test('leaving the editor with unsaved changes asks first; staying keeps, leaving discards', async ({ page }) => {
    await openMailArea(page);
    await rowButton(page, 'Password reset email', '中文').click();
    await page.getByLabel('Subject').fill('未保存的主题');

    // The console's own way back to the home page asks (FX-42i; the area-level
    // merged guard of FX-081).
    await page.getByRole('link', { name: 'Back to all settings' }).click();
    const dialog = page.getByRole('dialog', { name: 'Unsaved changes' });
    await expect(dialog.getByText('This template has unsaved changes; leaving will discard them.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Stay on this page' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page).toHaveURL(/\/admin\/mail\?edit=password_reset%3Azh-Hans$/);
    await expect(page.getByLabel('Subject')).toHaveValue('未保存的主题');

    // The editor's own way back asks the same way, then lands on the list.
    await page.getByRole('button', { name: 'Back to list' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Leave and discard' }).click();
    await expect(page).toHaveURL(/\/admin\/mail$/);
    // The discarded edit never reached the list: still six unmodified rows.
    await expect(page.getByText('Unmodified', { exact: true })).toHaveCount(6);

    // After a save there is nothing unsaved, so leaving asks nothing.
    await rowButton(page, 'Password reset email', '中文').click();
    await page.getByLabel('Subject').fill('已保存的主题');
    await page.route('**/api/admin/mail-templates/save', (route) => route.fulfill({
        json: mailTemplateSaved({ type: 'password_reset', language: 'zh-Hans', subject: '已保存的主题', html: '<p>有人请求重置与这个邮箱关联的…</p><a href="{{link}}">设置新密码</a>' }),
    }));
    await editorSave(page).click();
    await expect(page.getByText('Saved. Applies to the next email sent.')).toBeVisible();
    await page.getByRole('button', { name: 'Back to list' }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page).toHaveURL(/\/admin\/mail$/);
});

test('a stale ?edit= value falls back to the list; a failed read offers a retry', async ({ page }) => {
    await openMailArea(page, '/admin/mail?edit=unknown%3Aen');
    // Anything that is not one of the six reads as the list — the editor
    // never opens on an unknown key (D156).
    await expect(page.getByText('Unmodified', { exact: true })).toHaveCount(6);
    await expect(page.getByRole('button', { name: 'Back to list' })).toHaveCount(0);

    // The list's own read failing is a card-level retry, not a blank area.
    await page.route('**/api/admin/mail-templates/current', (route) =>
        route.fulfill({ status: 500, json: { success: false, message: 'boom' } }));
    await page.reload();
    await expect(page.getByText(/Couldn’t load/)).toBeVisible();
    // The read answers again, and the retry brings the six rows back.
    await page.route('**/api/admin/mail-templates/current', (route) =>
        route.fulfill({ json: mailTemplatesCurrent() }));
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByText('Unmodified', { exact: true })).toHaveCount(6);
});
