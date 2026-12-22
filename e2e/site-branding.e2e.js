import { expect, test } from '@playwright/test';
import {
    ANONYMOUS_ME,
    AT_1,
    CUSTOM_BRANDING,
    customBrandingCurrent,
    fulfillLogo,
    mockBaseApi,
    snapshotBody,
    CONFIG_DOC,
    siteBrandingCurrent,
    useLanguage,
} from './mocks.js';

/**
 * R26 site branding — the anonymous application layer (global/site-branding
 * PageSpec v1.0), one anonymous read at the app root feeding every brand
 * surface. This spec guards the global layer only: the name following the
 * tab title / login shell / timer app bar, the brand color entering the
 * theme (both modes share one main), the Logo replacing favicon and brand
 * rows, and the silent fall-back on a failed read. The admin form lives in
 * admin-site-branding.e2e.js (next part).
 *
 * The suite default (mockBaseApi) already answers the branding read with the
 * uncustomized site, so every other spec keeps its pre-R26 look.
 */

const BUILD_IN_TITLE = '辩论赛计时器';

/** The display-page routes of display.e2e.js, reduced to what the brand corner needs. */
async function mockDisplayStreams(page) {
    const config = {
        success: true,
        data: {
            name: CONFIG_DOC.name,
            schemaVersion: 2,
            debateStages: CONFIG_DOC.debateStages,
            timerSettings: CONFIG_DOC.timerSettings,
            stageOrder: CONFIG_DOC.stageOrder,
            stageLabels: CONFIG_DOC.stageLabels,
            stageGrace: CONFIG_DOC.stageGrace,
            stageAutoAdvance: CONFIG_DOC.stageAutoAdvance,
            teamNames: CONFIG_DOC.teamNames,
            stagePid: CONFIG_DOC.stagePid,
            pidOptions: CONFIG_DOC.pidOptions,
        },
    };
    await page.route('**/api/display/e2etoken', (route) => route.fulfill({ json: config }));
    await page.route('**/api/display/e2etoken/state', (route) =>
        route.fulfill({ json: { success: true, data: { active: true, startedAt: Date.now() - 60_000, snapshot: snapshotBody() } } }));
    const frame = `event: state\ndata: ${JSON.stringify(snapshotBody())}\n\n`;
    await page.route('**/api/display/e2etoken/stream', (route) =>
        route.fulfill({ status: 200, contentType: 'text/event-stream', body: `: connected\n\n${frame}` }));
}

async function openLogin(page, branding) {
    await useLanguage(page);
    await mockBaseApi(page);
    // A signed-in me bounces /login to the timer page — stay anonymous.
    await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
    if (branding) {
        await page.route('**/api/site/branding/current', (route) =>
            route.fulfill({ json: branding }));
        if (branding.data?.hasLogo) {
            await page.route('**/api/site/branding/logo**', (route) => fulfillLogo(route));
        }
    }
    await page.goto('/login');
    await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
}

async function openTimerPage(page, branding) {
    await useLanguage(page);
    await mockBaseApi(page);
    if (branding) {
        await page.route('**/api/site/branding/current', (route) =>
            route.fulfill({ json: branding }));
        if (branding.data?.hasLogo) {
            await page.route('**/api/site/branding/logo**', (route) => fulfillLogo(route));
        }
    }
    await page.goto('/');
    await expect(page.getByRole('banner').first()).toBeVisible();
}

test.describe('default site — the pre-branding behavior, byte-identical (DA-18)', () => {
    test('the tab keeps its build-time title, favicon links and theme-color', async ({ page }) => {
        await openLogin(page);
        await expect(page).toHaveTitle(BUILD_IN_TITLE);
        await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href', /favicon\.ico$/);
        await expect(page.locator('link[rel="icon"]').nth(1)).toHaveAttribute('href', /favicon\.svg$/);
        await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1a237e');
        // The brand row keeps the built-in mark and title — no logo image.
        await expect(page.locator('img[src*="/api/site/branding/logo"]')).toHaveCount(0);
    });

    test('a failed branding read stays silent and changes nothing', async ({ page }) => {
        await useLanguage(page);
        await mockBaseApi(page);
        await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
        await page.route('**/api/site/branding/current', (route) =>
            route.fulfill({ status: 500, json: { success: false, message: 'boom' } }));
        await page.goto('/login');
        await expect(page).toHaveTitle(BUILD_IN_TITLE);
        await expect(page.getByRole('button', { name: /sign in/i })).toBeVisible();
        await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#1a237e');
    });
});

test.describe('name following (标签 title、登录页、AppBar、大屏角落)', () => {
    test('the tab title and the login brand row follow the site name', async ({ page }) => {
        await openLogin(page, customBrandingCurrent());
        await expect(page).toHaveTitle(CUSTOM_BRANDING.name);
        await expect(page.getByText(CUSTOM_BRANDING.name, { exact: true })).toBeVisible();
    });

    test('the timer app bar shows the site name with the logo', async ({ page }) => {
        await openTimerPage(page, customBrandingCurrent());
        // Scope to the app bar — the clock faces carry their own h1s.
        const heading = page.getByRole('banner').first().getByRole('heading', { level: 1 });
        await expect(heading).toContainText(CUSTOM_BRANDING.name);
        await expect(heading.locator('img')).toHaveAttribute('src', new RegExp(`branding/logo\\?v=${AT_1}$`));
    });

    test('the projector shows the brand corner only on a customized site, without touching the clock palette', async ({ page }) => {
        await useLanguage(page);
        await mockBaseApi(page);
        await mockDisplayStreams(page);
        await page.route('**/api/site/branding/current', (route) =>
            route.fulfill({ json: customBrandingCurrent() }));
        await page.route('**/api/site/branding/logo**', (route) => fulfillLogo(route));
        await page.goto('/display/e2etoken');
        await expect(page.locator('.dt-stage-name')).toContainText(/自由辩论|Free debate|Débat libre/i);

        const corner = page.locator('.dt-brand');
        await expect(corner).toBeVisible();
        await expect(corner).toContainText(CUSTOM_BRANDING.name);
        await expect(corner.locator('img')).toHaveAttribute('src', new RegExp(`\\?v=${AT_1}$`));
        // Atmosphere, not a control — read screens skip it.
        await expect(corner).toHaveAttribute('aria-hidden', 'true');

        // Same page, uncustomized site: no corner at all.
        await page.route('**/api/site/branding/current', (route) =>
            route.fulfill({ json: siteBrandingCurrent() }));
        await page.reload();
        await expect(page.locator('.dt-stage-name')).toContainText(/自由辩论|Free debate|Débat libre/i);
        await expect(page.locator('.dt-brand')).toHaveCount(0);
    });

    test('a logo without a name swaps the mark alone and keeps the built-in values out', async ({ page }) => {
        await openLogin(page, siteBrandingCurrent({
            hasLogo: true, logoUrl: CUSTOM_BRANDING.logoUrl, logoUpdatedAt: AT_1,
        }));
        await expect(page).toHaveTitle(BUILD_IN_TITLE);
        await expect(page.locator('img[src*="/api/site/branding/logo"]').first()).toBeVisible();
        // The built-in title must not appear beside a custom logo.
        await expect(page.getByText('Debate timer', { exact: true })).toHaveCount(0);
    });
});

test.describe('brand color injection (主色注入)', () => {
    test('the timer app bar paints itself with the brand color, both modes sharing one main', async ({ page }) => {
        await page.emulateMedia({ colorScheme: 'light' });
        await openTimerPage(page, customBrandingCurrent());
        const bar = page.getByRole('banner').first();
        await expect.poll(() => bar.evaluate((el) => getComputedStyle(el).backgroundColor))
            .toBe('rgb(123, 31, 162)');

        // Back to the uncustomized site: the built-in deep blue returns.
        await page.route('**/api/site/branding/current', (route) =>
            route.fulfill({ json: siteBrandingCurrent() }));
        await page.reload();
        const defaultBar = page.getByRole('banner').first();
        await expect.poll(() => defaultBar.evaluate((el) => getComputedStyle(el).backgroundColor))
            .toBe('rgb(30, 58, 95)');
    });

    test('the theme-color meta and the login glow follow the brand color', async ({ page }) => {
        await openLogin(page, customBrandingCurrent());
        await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', '#7b1fa2');
        const shell = page.locator('.MuiCard-root').locator('xpath=ancestor::div[1]');
        const glow = await shell.evaluate((el) => getComputedStyle(el).backgroundImage);
        // The brand main / light variant replaced the base blues at the same alpha stops.
        expect(glow).toContain('rgba(123, 31, 162, 0.12)');
        expect(glow).toContain('rgba(162, 41, 213, 0.16)');
    });
});

test.describe('logo replacement (Logo 替换)', () => {
    test('both favicon links point at the logo endpoint with the cache stamp', async ({ page }) => {
        await openLogin(page, customBrandingCurrent());
        await page.route('**/api/site/branding/logo**', (route) => fulfillLogo(route));
        const stamp = new RegExp(`branding/logo\\?v=${AT_1}$`);
        await expect(page.locator('link[rel="icon"]').first()).toHaveAttribute('href', stamp);
        await expect(page.locator('link[rel="icon"]').nth(1)).toHaveAttribute('href', stamp);
    });

    test('the iOS install surface stays on its build-time defaults (D242 降级, 不声称跟随)', async ({ page }) => {
        await openLogin(page, customBrandingCurrent());
        await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute('href', /apple-touch-icon\.png$/);
        await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Debate Timer');
    });
});
