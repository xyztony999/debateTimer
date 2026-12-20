import { expect, test } from '@playwright/test';
import {
    ADMIN_SELF,
    MAIL_TEST_RATE_LIMITED,
    MAIL_TEST_SENT,
    authStatus,
    mailTestFailed,
    meResponse,
    mockBaseApi,
    overviewSummary,
    registrationSetting,
    useLanguage,
} from './mocks';

/**
 * R24, the partitioned admin console (admin-page v2.0 §4.0, D151):
 *  - seven areas, one URL each, reached from the left navigation — `/admin`
 *    is the read-only overview, in place of the old single long page;
 *  - each area pulls only its own data;
 *  - a non-admin is sent away from every admin URL;
 *  - below 900px the navigation folds into a drawer behind a hamburger;
 *  - the mail area's channel status with the test send, and the
 *    recovery note (the template list itself is the next increment).
 *
 * The interface language is pinned to English so assertions can be exact.
 */

const AREAS = [
    { path: '/admin', name: 'Overview' },
    { path: '/admin/users', name: 'Users' },
    { path: '/admin/templates', name: 'Templates' },
    { path: '/admin/announcements', name: 'Announcements' },
    { path: '/admin/mail', name: 'Email' },
    { path: '/admin/audit', name: 'Audit log' },
    { path: '/admin/settings', name: 'Site settings' },
];

const nav = (page) => page.getByRole('navigation', { name: 'Administration' });

async function openAdmin(page, { path = '/admin', mailReady = false } = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));
    if (mailReady) {
        // The mail area reads the same readiness the signed-in surfaces do.
        await page.route('**/api/auth/status', (route) =>
            route.fulfill({ json: authStatus({ mailReady: true }) }));
    }
    await page.goto(path);
}

test('the navigation reaches all seven areas, each on its own URL with its own head', async ({ page }) => {
    await openAdmin(page);

    // The overview greets first: /admin is the overview itself, in place.
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Overview' })).toBeVisible();
    await expect(nav(page).getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');

    for (const area of AREAS.slice(1)) {
        await nav(page).getByRole('link', { name: area.name, exact: true }).click();
        await expect(page).toHaveURL(new RegExp(`${area.path.replace('/', '\\/')}$`));
        await expect(page.getByRole('heading', { level: 1, name: area.name })).toBeVisible();
        await expect(nav(page).getByRole('link', { name: area.name, exact: true })).toHaveAttribute('aria-current', 'page');
    }

    // The way back to the timer console sits at the navigation's foot.
    await page.getByRole('button', { name: 'Back to timer' }).click();
    await expect(page).toHaveURL(/\/$/);
});

test('the overview reads line by line: counts, states, recent activity, quick links', async ({ page }) => {
    await openAdmin(page);
    await page.route('**/api/admin/overview/summary', (route) => route.fulfill({ json: overviewSummary({
        registration: registrationSetting({
            source: 'admin', registrationOpen: true, updatedAt: Date.UTC(2026, 11, 19, 6, 2, 0), updatedBy: 'boss',
        }),
        announcement: {
            revision: 3,
            text: 'Server maintenance Dec 25, 8–10 PM.',
            link: null,
            level: 'important',
            publishedAt: Date.UTC(2026, 11, 18, 9, 0, 0),
        },
    }) }));
    await page.reload();

    // The user count is the page's one number, with the 7-day note beside it.
    await expect(page.getByText('12 in total', { exact: true })).toBeVisible();
    await expect(page.getByText('2 new in the last 7 days', { exact: true })).toBeVisible();

    // The registration row states who set it and when; the announcement row
    // carries the text and its level.
    await expect(page.getByText('Registration open', { exact: true })).toBeVisible();
    await expect(page.getByText(/Set by boss at .+2026/)).toBeVisible();
    await expect(page.getByText('Server maintenance Dec 25, 8–10 PM.', { exact: true })).toBeVisible();
    await expect(page.getByText('Important', { exact: true })).toBeVisible();

    // The mail channel row uses the very words the mail area uses.
    await expect(page.getByText('Email channel', { exact: true })).toBeVisible();
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();

    // The two-step row is about the signed-in account itself.
    await expect(page.getByText('On', { exact: true })).toBeVisible();
    await expect(page.getByText('Current account', { exact: true })).toBeVisible();

    // Recent activity: event wording, actor → subject, and the way to the
    // full ledger.
    await expect(page.getByText('Recent activity', { exact: true })).toBeVisible();
    await expect(page.getByText('Signed in', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('boss → —', { exact: true })).toBeVisible();
    await expect(page.getByText('carol → carol', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'View all' })).toBeVisible();

    // Quick links: the three most-visited areas, one extra link beside the
    // navigation's own.
    await expect(page.getByText('Quick links', { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Users', exact: true })).toHaveCount(2);
    await expect(page.getByRole('link', { name: 'Templates', exact: true })).toHaveCount(2);
    await expect(page.getByRole('link', { name: 'Email', exact: true })).toHaveCount(2);

    // An empty announcement reads as exactly that (D116: 没有就说明没有).
    await page.route('**/api/admin/overview/summary', (route) =>
        route.fulfill({ json: overviewSummary({ announcement: null }) }));
    await page.reload();
    await expect(page.getByText('No announcement at the moment', { exact: true })).toBeVisible();
});

test('each area pulls only its own data', async ({ page }) => {
    await openAdmin(page);
    const asked = [];
    await page.route('**/api/admin/users', (route) => {
        asked.push('users');
        return route.fulfill({ json: { success: true, data: [] } });
    });
    await page.route('**/api/admin/configurations', (route) => {
        asked.push('configs');
        return route.fulfill({ json: { success: true, data: [] } });
    });
    await page.route('**/api/admin/settings/registration', (route) => {
        asked.push('registration');
        return route.fulfill({ json: { success: true, data: registrationSetting() } });
    });
    await page.route('**/api/admin/overview/summary', (route) => {
        asked.push('overview');
        return route.fulfill({ json: overviewSummary() });
    });

    // The overview's own read was what the first page load asked for.
    await expect.poll(() => asked).toEqual(['overview']);

    await nav(page).getByRole('link', { name: 'Site settings' }).click();
    await expect(page.getByRole('switch')).toBeVisible();
    await expect.poll(() => asked).toEqual(['overview', 'registration']);

    await nav(page).getByRole('link', { name: 'Users', exact: true }).click();
    await expect(page.getByRole('columnheader', { name: 'Username' })).toBeVisible();
    await expect.poll(() => asked).toEqual(['overview', 'registration', 'users']);
});

test('a plain user is sent away from every admin URL', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    for (const area of AREAS) {
        await page.goto(area.path);
        await expect(page).toHaveURL(/\/$/);
        await expect(nav(page)).toHaveCount(0);
    }
});

test.describe('on a phone', () => {
    test.use({ viewport: { width: 375, height: 720 } });

    test('the navigation folds into a drawer behind the hamburger', async ({ page }) => {
        await openAdmin(page);

        // Closed by default: no nav links on screen, the hamburger instead.
        await expect(page.getByRole('link', { name: 'Overview' })).toHaveCount(0);
        const hamburger = page.getByRole('button', { name: 'Open navigation menu' });
        await expect(hamburger).toBeVisible();

        // The drawer opens with the seven items; picking one navigates and closes.
        await hamburger.click();
        await expect(page.getByRole('link', { name: 'Overview' })).toBeVisible();
        await page.getByRole('link', { name: 'Audit log' }).click();
        await expect(page).toHaveURL(/\/admin\/audit$/);
        await expect(page.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible();
        await expect(page.getByRole('link', { name: 'Audit log' })).toHaveCount(0);
        // Focus lands back on the hamburger (FX-18d).
        await expect(hamburger).toBeFocused();
    });
});

test('the mail area with the channel off shows the banner, the status and the recovery note', async ({ page }) => {
    await openAdmin(page, { path: '/admin/mail' });

    await expect(page.getByText(
        'Email is not enabled yet: once the mail service is configured on the server, templates edited here take effect automatically.',
    )).toBeVisible();
    await expect(page.getByText('Email channel', { exact: true })).toBeVisible();
    await expect(page.getByText('Not enabled', { exact: true })).toBeVisible();
    await expect(page.getByText('To enable it, follow the deployment guide to set up the mail service.')).toBeVisible();
    // The test send needs the channel; without it the form does not render.
    await expect(page.getByRole('button', { name: 'Send test email' })).toHaveCount(0);

    // The recovery note answers the question this area most often raises.
    await expect(page.getByText('About password recovery')).toBeVisible();
    await expect(page.getByText(/two paths: an administrator can issue a one-time reset link/)).toBeVisible();
});

test('the mail area with the channel on sends a test email and reports the result in place', async ({ page }) => {
    const bodies = [];
    await openAdmin(page, { path: '/admin/mail', mailReady: true });
    await page.route('**/api/admin/mail/test', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: MAIL_TEST_SENT });
    });

    await expect(page.getByText('Email is not enabled yet', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Enabled', { exact: true })).toBeVisible();

    await page.getByLabel('Recipient address').fill('chief@example.com');
    await page.getByRole('button', { name: 'Send test email' }).click();

    await expect.poll(() => bodies).toEqual([{ address: 'chief@example.com', lng: 'en' }]);
    // The verdict lands in the block (and once more in the toast — same words
    // by design, D163), so scope to the form's own confirmation line.
    await expect(page.locator('form').getByText('Test email sent to chief@example.com — check the inbox.')).toBeVisible();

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
});
