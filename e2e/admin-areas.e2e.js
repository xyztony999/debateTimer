import { expect, test } from '@playwright/test';
import {
    ADMIN_SELF,
    MAIL_TEST_NOT_CONFIGURED,
    MAIL_TEST_RATE_LIMITED,
    MAIL_TEST_SENT,
    mailSettingsCurrent,
    mailTestFailed,
    meResponse,
    mockBaseApi,
    overviewSummary,
    registrationSetting,
    siteBrandingAdminCurrent,
    useLanguage,
} from './mocks';

/**
 * R25, the admin console shell (admin-page v3.0 §4.0, D206):
 *  - `/admin` is the card home page "All settings"; the six areas are its
 *    six cards, each on its own URL with its own h1 and a "Back to all
 *    settings" link as the first focusable element of the content;
 *  - each area pulls only its own data, an area page never reads A10;
 *  - a non-admin is sent away from every admin URL;
 *  - below 900px the AppBar stays one row and the cards stack in one column;
 *  - the mail area's service status with the test send (driven by
 *    MAIL-SET-CURRENT) and the recovery note.
 *
 * The interface language is pinned to English so assertions can be exact.
 */

const AREAS = [
    { path: '/admin/users', name: 'Users' },
    { path: '/admin/templates', name: 'Templates' },
    { path: '/admin/announcements', name: 'Announcements' },
    { path: '/admin/mail', name: 'Email' },
    { path: '/admin/audit', name: 'Audit log' },
    { path: '/admin/settings', name: 'Site settings' },
];

const cardLink = (page, name) => page.getByRole('link', { name: new RegExp(`^${name}`) });

async function openAdmin(page, { path = '/admin', mailSettings } = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));
    if (mailSettings) {
        await page.route('**/api/admin/mail-settings/current', (route) =>
            route.fulfill({ json: mailSettingsCurrent(mailSettings) }));
    }
    await page.goto(path);
}

test('the card home page and six areas each have their own URL, head and way back', async ({ page }) => {
    await openAdmin(page);

    // /admin is the card home page itself, in place (D206).
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { level: 1, name: 'All settings' })).toBeVisible();
    // The AppBar title is fixed on every admin URL and is no longer the h1.
    await expect(page.getByText('Administration', { exact: true })).toBeVisible();

    for (const area of AREAS) {
        const card = cardLink(page, area.name);
        await expect(card).toBeVisible();
        await card.click();
        await expect(page).toHaveURL(new RegExp(`${area.path.replace('/', '\\/')}$`));

        // The area title is the page's one h1, and the card click lands focus on it.
        const heading = page.getByRole('heading', { level: 1, name: area.name });
        await expect(heading).toBeVisible();
        await expect(heading).toBeFocused();

        // The "‹ All settings" link is the content area's first focusable element.
        const back = page.getByRole('link', { name: 'Back to all settings' });
        await expect(back).toBeVisible();
        const firstFocusable = await page.locator('main').evaluate((main) => {
            const focusables = main.querySelectorAll(
                'a[href], button, input, select, textarea, [tabindex]:not([tabindex="-1"])',
            );
            return focusables.length > 0 ? focusables[0].getAttribute('aria-label') : null;
        });
        expect(firstFocusable).toBe('Back to all settings');

        // Going back lands on the home page with focus on the card just left.
        await back.click();
        await expect(page).toHaveURL(/\/admin$/);
        const returnedCard = cardLink(page, area.name);
        await expect(returnedCard).toBeVisible();
        await expect(returnedCard).toBeFocused();
    }

    // The way back to the timer console is the AppBar's first icon button.
    const backToTimer = page.getByRole('button', { name: 'Back to timer' });
    await expect(backToTimer).toBeVisible();
    await backToTimer.click();
    await expect(page).toHaveURL(/\/$/);
});

test('each area pulls only its own data and never the home aggregate', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));
    const asked = [];
    await page.route('**/api/admin/users', (route) => {
        asked.push('users');
        return route.fulfill({ json: { success: true, data: [] } });
    });
    await page.route('**/api/admin/settings/registration', (route) => {
        asked.push('registration');
        return route.fulfill({ json: { success: true, data: registrationSetting() } });
    });
    // The site settings area also reads the branding record (R26 §5.5). The
    // app root's public branding pull stays outside this list: mockBaseApi
    // answers it and it is not an admin-area endpoint.
    await page.route('**/api/admin/site-branding/current', (route) => {
        asked.push('admin/site-branding');
        return route.fulfill({ json: siteBrandingAdminCurrent() });
    });
    await page.route('**/api/admin/overview/summary', (route) => {
        asked.push('overview');
        return route.fulfill({ json: overviewSummary() });
    });

    await page.goto('/admin/settings');
    await expect(page.getByRole('switch')).toBeVisible();
    // The two area reads fire on mount in either order; compare as a set.
    await expect.poll(() => [...asked].sort())
        .toEqual(['admin/site-branding', 'registration']);

    await page.goto('/admin/users');
    await expect(page.getByRole('columnheader', { name: 'Username' })).toBeVisible();
    await expect.poll(() => [...asked].sort())
        .toEqual(['admin/site-branding', 'registration', 'users']);
});

test('a plain user is sent away from every admin URL', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    for (const path of ['/admin', ...AREAS.map((area) => area.path)]) {
        await page.goto(path);
        await expect(page).toHaveURL(/\/$/);
        // None of the admin shell renders: no home title, no area title, no back link.
        await expect(page.getByRole('heading', {
            level: 1,
            name: /^(All settings|Users|Templates|Announcements|Email|Audit log|Site settings)$/,
        })).toHaveCount(0);
        await expect(page.getByRole('link', { name: 'Back to all settings' })).toHaveCount(0);
    }
});

test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 720 } });

    test('the AppBar stays one row and the six cards stack in one column', async ({ page }) => {
        await openAdmin(page);

        // One row: the back button and the sign-out button share the same line.
        const backToTimer = page.getByRole('button', { name: 'Back to timer' });
        const signOut = page.getByRole('button', { name: 'Sign out', exact: true });
        await expect(backToTimer).toBeVisible();
        await expect(signOut).toBeVisible();
        const backBox = await backToTimer.boundingBox();
        const signOutBox = await signOut.boundingBox();
        expect(Math.abs((backBox.y + backBox.height / 2) - (signOutBox.y + signOutBox.height / 2)))
            .toBeLessThan(4);

        // Six cards in one column: same left edge and width, each below the last.
        const cards = page.locator('[data-card-path]');
        await expect(cards).toHaveCount(6);
        const boxes = [];
        for (let i = 0; i < 6; i += 1) {
            boxes.push(await cards.nth(i).boundingBox());
        }
        for (let i = 1; i < boxes.length; i += 1) {
            expect(Math.abs(boxes[i].x - boxes[0].x)).toBeLessThan(2);
            expect(Math.abs(boxes[i].width - boxes[0].width)).toBeLessThan(2);
            expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y + boxes[i - 1].height - 1);
        }

        // Entering an area shows the way back at the top of the content.
        await cards.first().click();
        await expect(page).toHaveURL(/\/admin\/users$/);
        await expect(page.getByRole('link', { name: 'Back to all settings' })).toBeVisible();
    });
});

test('the mail area with the service off shows the status and the recovery note', async ({ page }) => {
    await openAdmin(page, { path: '/admin/mail' });

    // Block one's heading and block two's status label share "Mail service"
    // (admin-page §5.4 / §4.10): scope the status line to its card.
    const statusCard = page.getByText('Not enabled', { exact: true })
        .locator('xpath=ancestor::*[contains(@class,"MuiCard-root")][1]');
    await expect(statusCard.getByText('Mail service', { exact: true })).toBeVisible();
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
    await expect(page.getByText('Using the server’s default settings', { exact: true })).toBeVisible();
    await expect(page.getByText(/^Email features aren’t available to users yet/)).toBeVisible();
    await expect(page.getByText('No email can go out. Save the mail service settings above to turn it on.')).toBeVisible();
    await expect(page.getByText('Still missing: server address, sender, site address')).toBeVisible();
    // The test send needs the service configured; without it the form does not render.
    await expect(page.getByRole('button', { name: 'Send test email' })).toHaveCount(0);

    // The recovery note answers the question this area most often raises.
    await expect(page.getByText('About password recovery')).toBeVisible();
    await expect(page.getByText(/two paths: an administrator can issue a one-time reset link/)).toBeVisible();
});

test('the mail area with the service on sends a test email and reports the result in place', async ({ page }) => {
    const bodies = [];
    await openAdmin(page, {
        path: '/admin/mail',
        mailSettings: { configured: true, source: 'admin' },
    });
    await page.route('**/api/admin/mail/test', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: MAIL_TEST_SENT });
    });

    await expect(page.getByText('Enabled', { exact: true })).toBeVisible();
    await expect(page.getByText('Using the settings saved here', { exact: true })).toBeVisible();

    await page.getByLabel('Recipient address').fill('chief@example.com');
    await page.getByRole('button', { name: 'Send test email' }).click();

    await expect.poll(() => bodies).toEqual([{ address: 'chief@example.com', lng: 'en' }]);
    // The verdict lands in the block (and once more in the toast — same words
    // by design, D163); the mail area has two forms, so find the test form
    // through its recipient field rather than a bare `form`.
    const testForm = page.getByLabel('Recipient address').locator('xpath=ancestor::form');
    await expect(testForm.getByText('Test email sent to chief@example.com — check the inbox.')).toBeVisible();

    // A refused delivery is the test working as intended: the reason is
    // shown, the address stays, and another try can go out.
    await page.route('**/api/admin/mail/test', (route) =>
        route.fulfill({ json: mailTestFailed('535 5.7.8 the credentials were refused') }));
    await page.getByRole('button', { name: 'Send test email' }).click();
    await expect(page.getByText('Test email failed: 535 5.7.8 the credentials were refused')).toBeVisible();
    await expect(page.getByLabel('Recipient address')).toHaveValue('chief@example.com');

    // The per-account limit answers with the wait in minutes.
    await page.route('**/api/admin/mail/test', (route) =>
        route.fulfill(MAIL_TEST_RATE_LIMITED));
    await page.getByRole('button', { name: 'Send test email' }).click();
    await expect(page.getByText('Too many attempts — try again in 5 minutes.')).toBeVisible();

    // Cleared elsewhere: the send answers 503, the block says the service is
    // not set up, and the status is re-read back to "Not enabled".
    let statusReads = 0;
    await page.route('**/api/admin/mail-settings/current', (route) => {
        statusReads += 1;
        return route.fulfill({ json: mailSettingsCurrent() });
    });
    await page.route('**/api/admin/mail/test', (route) =>
        route.fulfill(MAIL_TEST_NOT_CONFIGURED));
    await page.getByRole('button', { name: 'Send test email' }).click();
    await expect(page.getByText(
        'The mail service isn’t set up yet. Save the settings above first.',
        { exact: true },
    )).toBeVisible();
    await expect.poll(() => statusReads).toBeGreaterThanOrEqual(1);
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Send test email' })).toHaveCount(0);
});
