import { expect, test } from '@playwright/test';
import {
    ADMIN_SELF,
    meResponse,
    mockBaseApi,
    overviewSummary,
    registrationSetting,
    useLanguage,
} from './mocks';

/**
 * R25, the admin card home page `/admin` "All settings" (admin-page v3.0
 * §4.9, FX-40a~40f, D207/D208):
 *  - six cards, one per area, each showing its two-line summary from the
 *    single A10 aggregate (counts, announcement, mail four ways, audit,
 *    site settings);
 *  - the account row beside the title links to the account tab, the recent
 *    activity sits below the grid, and the old quick links are gone;
 *  - loading shows one bar, a failed aggregate shows the whole-page retry;
 *  - keyboard: AppBar → account row → six cards → View all; Enter and Space
 *    both open a card.
 *
 * The interface language is pinned to English so assertions can be exact.
 */

const card = (page, path) => page.locator(`[data-card-path="${path}"]`);

async function openHome(page, { summary } = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));
    if (summary) {
        await page.route('**/api/admin/overview/summary', (route) =>
            route.fulfill({ json: overviewSummary(summary) }));
    }
    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1, name: 'All settings' })).toBeVisible();
}

test('the six cards read their summaries, with the account row beside the title and recent activity below', async ({ page }) => {
    await openHome(page);
    await page.route('**/api/admin/overview/summary', (route) => route.fulfill({
        json: overviewSummary({
            registration: registrationSetting({
                source: 'admin',
                registrationOpen: true,
                updatedAt: Date.UTC(2026, 11, 19, 6, 2, 0),
                updatedBy: 'boss',
            }),
            announcement: {
                revision: 3,
                text: 'Server maintenance Dec 25, 8–10 PM.',
                link: null,
                level: 'important',
                publishedAt: Date.UTC(2026, 11, 18, 9, 0, 0),
            },
        }),
    }));
    await page.reload();
    await expect(page.getByRole('heading', { level: 1, name: 'All settings' })).toBeVisible();

    // Users: the count, with the 7-day note beside it.
    await expect(card(page, '/admin/users').getByText('12 in total', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/users').getByText('2 new in the last 7 days', { exact: true })).toBeVisible();

    // Templates: the total and how many are public in the gallery.
    await expect(card(page, '/admin/templates').getByText('24 templates', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/templates').getByText('6 of them public in the gallery', { exact: true })).toBeVisible();

    // Announcement: the text, when it was published and its level.
    await expect(card(page, '/admin/announcements').getByText('Server maintenance Dec 25, 8–10 PM.', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/announcements').getByText(/^Published .+2026/)).toBeVisible();
    await expect(card(page, '/admin/announcements').getByText('Important', { exact: true })).toBeVisible();

    // Mail: the default unconfigured state, and the second fact said separately.
    await expect(card(page, '/admin/mail').getByText(
        'Mail service off, still missing server address, sender, site address',
        { exact: true },
    )).toBeVisible();
    await expect(card(page, '/admin/mail').getByText(/^Email features aren’t available to users yet/)).toBeVisible();

    // Audit: the total and the latest entry's time.
    await expect(card(page, '/admin/audit').getByText('128 entries', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/audit').getByText(/^Latest: .+2026/)).toBeVisible();

    // Site settings: the admin-set source line.
    await expect(card(page, '/admin/settings').getByText('Registration open', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/settings').getByText(/^Set by boss at .+2026/)).toBeVisible();

    // Account row: the signed-in account and its own two-step state.
    const account = page.getByRole('link', { name: 'Account and security for boss' });
    await expect(account).toBeVisible();
    await expect(account.getByText('boss', { exact: true })).toBeVisible();
    await expect(account.getByText('Two-step verification on', { exact: true })).toBeVisible();

    // Recent activity: wording, actor → subject, and the way to the full ledger.
    await expect(page.getByText('Recent activity', { exact: true })).toBeVisible();
    await expect(page.getByText('Signed in', { exact: true })).toBeVisible();
    await expect(page.getByText('boss → —', { exact: true })).toBeVisible();
    await expect(page.getByText('carol → carol', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: 'View all' }).click();
    await expect(page).toHaveURL(/\/admin\/audit$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Audit log' })).toBeVisible();
});

test('the quick links are gone: the cards are the only way in', async ({ page }) => {
    await openHome(page);

    await expect(page.getByText('Quick links', { exact: true })).toHaveCount(0);
    // Each area name opens exactly one link: its card (no duplicate quick link).
    await expect(page.getByRole('link', { name: /^Users/ })).toHaveCount(1);
    await expect(page.getByRole('link', { name: /^Templates/ })).toHaveCount(1);
    await expect(page.getByRole('link', { name: /^Email/ })).toHaveCount(1);
});

test('the singular template wording, no announcement and an empty audit list read as they are', async ({ page }) => {
    await openHome(page, {
        summary: {
            templateCount: 1,
            publicTemplateCount: 1,
            announcement: null,
            recentAudit: { items: [], total: 0 },
        },
    });

    await expect(card(page, '/admin/templates').getByText('1 template', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/templates').getByText('1 of them public in the gallery', { exact: true })).toBeVisible();

    // No notice: only the sentence — no published line, no level chip.
    await expect(card(page, '/admin/announcements').getByText('No announcement at the moment', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/announcements').getByText(/Published/)).toHaveCount(0);
    await expect(card(page, '/admin/announcements').getByText('Important', { exact: true })).toHaveCount(0);

    // Audit: zero entries still reads as a number, with no "Latest" line.
    await expect(card(page, '/admin/audit').getByText('0 entries', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/audit').getByText(/^Latest:/)).toHaveCount(0);

    // Recent activity: the one empty sentence under the heading.
    await expect(page.getByText('Recent activity', { exact: true })).toBeVisible();
    await expect(page.getByText('No entries yet.', { exact: true })).toBeVisible();
    await expect(page.getByText('Signed in', { exact: true })).toHaveCount(0);
});

test('the mail card says on or off with its source four ways, and always that email is not open to users yet', async ({ page }) => {
    await openHome(page);

    const cases = [
        [
            { configured: true, source: 'admin', userVisible: false, missing: [] },
            'Mail service on, using the settings saved here',
        ],
        [
            { configured: true, source: 'env', userVisible: false, missing: [] },
            'Mail service on, using the server’s default settings',
        ],
        [
            { configured: false, source: 'env', userVisible: false, missing: ['host', 'from', 'link_base'] },
            'Mail service off, still missing server address, sender, site address',
        ],
        [
            { configured: false, source: 'admin', userVisible: false, missing: ['password'] },
            'Mail service off: the saved password can no longer be used',
        ],
    ];

    for (const [mail, status] of cases) {
        await page.route('**/api/admin/overview/summary', (route) =>
            route.fulfill({ json: overviewSummary({ mail }) }));
        await page.reload();
        const mailCard = card(page, '/admin/mail');
        await expect(mailCard.getByText(status, { exact: true })).toBeVisible();
        await expect(mailCard.getByText(/^Email features aren’t available to users yet/)).toBeVisible();
    }
});

test('the site settings card states the server default, open or closed, when nothing was set here', async ({ page }) => {
    // The mocks default: env source, registration closed.
    await openHome(page);
    await expect(card(page, '/admin/settings').getByText('Registration closed', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/settings').getByText('Not set here yet. Server default: Closed', { exact: true })).toBeVisible();

    // The server default open.
    await page.route('**/api/admin/overview/summary', (route) => route.fulfill({
        json: overviewSummary({ registration: registrationSetting({ source: 'env', registrationOpen: true }) }),
    }));
    await page.reload();
    await expect(card(page, '/admin/settings').getByText('Registration open', { exact: true })).toBeVisible();
    await expect(card(page, '/admin/settings').getByText('Not set here yet. Server default: Open', { exact: true })).toBeVisible();
});

test('the account row says when two-step is off and opens the account settings tab', async ({ page }) => {
    await openHome(page, { summary: { selfTotp: { enabled: false } } });

    const account = page.getByRole('link', { name: 'Account and security for boss' });
    await expect(account.getByText('Two-step verification off', { exact: true })).toBeVisible();

    await account.click();
    await expect(page).toHaveURL(/\/settings\/account$/);
});

test('the account row says passkeys only with their count when the authenticator is off (R27)', async ({ page }) => {
    await openHome(page, { summary: { selfTotp: { enabled: false, passkeyCount: 2 } } });

    const account = page.getByRole('link', { name: 'Account and security for boss' });
    await expect(account.getByText('Passkeys only (2); authenticator off', { exact: true })).toBeVisible();
    await expect(account.getByText('Two-step verification off', { exact: true })).toHaveCount(0);
});

test('the home page asks only the overview aggregate', async ({ page }) => {
    const asked = [];
    page.on('request', (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith('/api/admin/')) {
            asked.push(pathname);
        }
    });

    await openHome(page);
    await expect(page.locator('[data-card-path]')).toHaveCount(6);
    await expect.poll(() => asked).toEqual(['/api/admin/overview/summary']);
});

test('a bar shows while loading and a failed aggregate offers a whole-page retry', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));

    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    await page.route('**/api/admin/overview/summary', async (route) => {
        await gate;
        return route.fulfill({ json: overviewSummary() });
    });
    await page.goto('/admin');
    await expect(page.getByRole('heading', { level: 1, name: 'All settings' })).toBeVisible();
    await expect(page.getByRole('progressbar')).toBeVisible();
    release();
    await expect(page.locator('[data-card-path]')).toHaveCount(6);

    // The aggregate answers 500: the whole page says so, not half the cards.
    await page.route('**/api/admin/overview/summary', (route) =>
        route.fulfill({ status: 500, json: { success: false, message: 'boom' } }));
    await page.reload();
    await expect(page.getByText(/Couldn’t load/)).toBeVisible();
    await expect(page.locator('[data-card-path]')).toHaveCount(0);

    // It answers again; retry brings the six cards back.
    await page.route('**/api/admin/overview/summary', (route) =>
        route.fulfill({ json: overviewSummary() }));
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.locator('[data-card-path]')).toHaveCount(6);
});

test('the keyboard walks AppBar, account row, six cards and View all; Enter and Space both open a card', async ({ page }) => {
    await openHome(page);
    await expect(page.locator('[data-card-path]')).toHaveCount(6);

    // The AppBar comes first; its last control hands over to the account row.
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Back to timer' })).toBeFocused();
    await page.getByRole('button', { name: 'Sign out', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Account and security for boss' })).toBeFocused();

    // Then the six cards in display order, then "View all".
    const order = [
        '/admin/users', '/admin/templates', '/admin/announcements',
        '/admin/mail', '/admin/audit', '/admin/settings',
    ];
    for (const path of order) {
        await page.keyboard.press('Tab');
        await expect(card(page, path)).toBeFocused();
    }
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'View all' })).toBeFocused();

    // Enter opens the focused card and lands focus on the area title.
    await card(page, '/admin/users').focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/admin\/users$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Users' })).toBeFocused();

    // Space opens a card too (CardActionArea's button semantics).
    await page.getByRole('link', { name: 'Back to all settings' }).click();
    await expect(page).toHaveURL(/\/admin$/);
    await expect(card(page, '/admin/users')).toBeFocused();
    await card(page, '/admin/templates').focus();
    await page.keyboard.press(' ');
    await expect(page).toHaveURL(/\/admin\/templates$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Templates' })).toBeFocused();
});

test('a keyboard-focused card shows the 2px primary focus ring outside the card', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await openHome(page);
    await expect(page.locator('[data-card-path]')).toHaveCount(6);

    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: 'Back to timer' })).toBeFocused();
    await page.getByRole('button', { name: 'Sign out', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: 'Account and security for boss' })).toBeFocused();
    await page.keyboard.press('Tab');

    const first = card(page, '/admin/users');
    await expect(first).toBeFocused();
    const ring = await first.evaluate((el) => {
        const cardRoot = el.closest('.MuiCard-root');
        const action = getComputedStyle(el);
        const cardStyle = getComputedStyle(cardRoot);
        return {
            focusVisible: el.matches(':focus-visible'),
            outlineStyle: action.outlineStyle,
            outlineWidth: action.outlineWidth,
            outlineColor: action.outlineColor,
            outlineOffset: action.outlineOffset,
            cardOverflow: `${cardStyle.overflowX} ${cardStyle.overflowY}`,
        };
    });
    expect(ring).toEqual({
        focusVisible: true,
        outlineStyle: 'solid',
        outlineWidth: '2px',
        outlineColor: 'rgb(30, 58, 95)',
        outlineOffset: '2px',
        cardOverflow: 'visible visible',
    });
});
