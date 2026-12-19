import { expect, test } from '@playwright/test';
import {
    ADMIN_SELF,
    ANONYMOUS_ME,
    CONFIG_DOC,
    galleryList,
    meResponse,
    mockBaseApi,
    announcementCurrent,
    announcementDetail,
    NO_ANNOUNCEMENT,
    snapshotBody,
    useLanguage,
} from './mocks';

/**
 * R21, the site announcement (frontend-only, every /api call mocked):
 *  - the global banner on the signed-in pages — its colours and link, its
 *    dismissal remembered per device, and its absence from the excluded
 *    surfaces (sign-in page, public gallery);
 *  - the administrator's card: publish a notice, then withdraw it, while the
 *    banner up top waits for the next reload (no push is intended).
 *
 * The interface language is pinned to English so assertions can be exact.
 */

const MAINTENANCE = 'Server maintenance tonight from 8 to 10 PM.';
const banner = (page) => page.locator('.MuiAlert-root').filter({ hasText: MAINTENANCE });
const dismiss = (page) => page.getByRole('button', { name: 'Dismiss notice' });

function adminSession(page) {
    return page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse({ id: ADMIN_SELF.id, username: ADMIN_SELF.username, role: 'admin' }),
    }));
}

function emptyAdminLists(page) {
    return Promise.all([
        page.route('**/api/admin/users', (route) => route.fulfill({ json: { success: true, data: [] } })),
        page.route('**/api/admin/configurations', (route) => route.fulfill({ json: { success: true, data: [] } })),
        page.route('**/api/admin/settings/registration', (route) => route.fulfill({
            json: { success: true, data: { registrationOpen: false, source: 'env', envDefault: false, updatedAt: null, updatedBy: null } },
        })),
    ]);
}

// A `datetime-local` value a week out, in the local zone the form reads.
function weekFromNowInput() {
    const future = new Date(Date.now() + 7 * 86400_000);
    const pad = (part) => String(part).padStart(2, '0');
    return `${future.getFullYear()}-${pad(future.getMonth() + 1)}-${pad(future.getDate())}`
        + `T${pad(future.getHours())}:${pad(future.getMinutes())}`;
}

// ------------------------------------------------------- banner: the display

test('with nothing in force the signed-in pages stay clear, and the read happens once per load', async ({ page }) => {
    const reads = [];
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/announce/announcement/current', (route) => {
        reads.push(route.request().url());
        return route.fulfill({ json: NO_ANNOUNCEMENT });
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1, name: 'Debate timer' })).toBeVisible();
    await expect(dismiss(page)).toHaveCount(0);

    // A second page load asks again — but only once for it.
    await page.goto('/settings');
    await expect(page.getByRole('heading', { level: 2, name: 'Account and security' })).toBeVisible();
    await expect(dismiss(page)).toHaveCount(0);
    expect(reads).toHaveLength(2);
});

test('the banner shows the notice above the app with its link, in the regular colour', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/announce/announcement/current', (route) =>
        route.fulfill({
            json: announcementCurrent({ text: MAINTENANCE, link: 'https://example.com/status', level: 'normal' }),
        }));

    await page.goto('/');
    const notice = banner(page);
    // MUI's info colour: the regular blue-grey bar (D71).
    await expect(notice).toHaveClass(/MuiAlert-colorInfo/);
    await expect(notice.getByText('Notice', { exact: true })).toBeVisible();
    await expect(notice.getByText(MAINTENANCE)).toBeVisible();
    // The important-level tag has no business on a normal notice.
    await expect(notice.getByText('Important', { exact: true })).toHaveCount(0);

    const link = notice.getByRole('link', { name: 'View details' });
    await expect(link).toHaveAttribute('href', 'https://example.com/status');
    await expect(link).toHaveAttribute('target', '_blank');
    await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
});

test('an important notice takes the amber style and carries the Important tag', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/announce/announcement/current', (route) =>
        route.fulfill({ json: announcementCurrent({ text: MAINTENANCE, level: 'important' }) }));

    await page.goto('/');
    const notice = banner(page);
    // The amber bar: the important level's one distinction (D71).
    await expect(notice).toHaveClass(/MuiAlert-colorWarning/);
    await expect(notice.getByText('Important', { exact: true })).toBeVisible();
    // No link field, no link row.
    await expect(notice.getByRole('link')).toHaveCount(0);
});

// ------------------------------------------------------- banner: the dismissal

test('closing the banner keeps it closed on this device until the revision moves', async ({ page }) => {
    let served = announcementCurrent({ revision: 2, text: MAINTENANCE });
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/announce/announcement/current', (route) => route.fulfill({ json: served }));

    await page.goto('/');
    await dismiss(page).click();
    await expect(banner(page)).toHaveCount(0);
    // The dismissal is local: the revision of the closed notice.
    await expect.poll(() =>
        page.evaluate(() => window.localStorage.getItem('announce.dismissedRevision'))).toBe('2');

    // Reloading brings nothing back — same revision, dismissed here.
    await page.reload();
    await expect(banner(page)).toHaveCount(0);

    // A new publish raises the revision and the banner returns for everyone.
    served = announcementCurrent({ revision: 3, text: 'Second maintenance window.' });
    await page.reload();
    await expect(page.getByText('Second maintenance window.')).toBeVisible();
    // The old record stays until the next dismissal overwrites it.
    await expect.poll(() =>
        page.evaluate(() => window.localStorage.getItem('announce.dismissedRevision'))).toBe('2');
});

// ------------------------------------------------------- banner: the exclusions

test('the banner stays off the excluded surfaces and never asks there', async ({ page }) => {
    const reads = [];
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/announce/announcement/current', (route) => {
        reads.push(route.request().url());
        return route.fulfill({ json: announcementCurrent() });
    });

    // The sign-in page (D66): an anonymous visitor gets the form, no banner.
    await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
    await page.goto('/login');
    await expect(page.getByLabel('Username')).toBeVisible();
    await expect(dismiss(page)).toHaveCount(0);

    // A signed-in account on the public gallery: excluded by the path.
    await page.route('**/api/auth/me', (route) => route.fulfill({
        json: meResponse(),
    }));
    await page.route('**/api/gallery**', (route) => route.fulfill({ json: galleryList(['Public template']) }));
    await page.goto('/gallery');
    await expect(page.getByRole('heading', { name: /Template gallery/i })).toBeVisible();
    await expect(dismiss(page)).toHaveCount(0);

    // The projection screen (D66): signed in or not, nothing shows there.
    await page.route('**/api/display/e2etoken', (route) => route.fulfill({
        json: { success: true, data: { ...CONFIG_DOC, shareToken: 'e2etoken' } },
    }));
    await page.route('**/api/display/e2etoken/state', (route) => route.fulfill({
        json: { success: true, data: { active: true, startedAt: Date.now() - 60_000, snapshot: snapshotBody() } },
    }));
    await page.route('**/api/display/e2etoken/stream', (route) =>
        route.fulfill({
            status: 200,
            contentType: 'text/event-stream',
            body: `event: state\ndata: ${JSON.stringify(snapshotBody())}\n\n`,
        }));
    await page.goto('/display/e2etoken');
    await expect(page.getByText(/Live from controller|Diffusion/i).first()).toBeVisible();
    await expect(dismiss(page)).toHaveCount(0);

    // No excluded surface asked the server for the notice at all.
    expect(reads).toEqual([]);
});

// ------------------------------------------------------------ admin: the card

test('admin: the card publishes a notice and withdraws it, while the banner waits for a reload', async ({ page }) => {
    const publishBodies = [];
    let stored = null;
    await useLanguage(page);
    await mockBaseApi(page);
    await adminSession(page);
    await emptyAdminLists(page);
    await page.route('**/api/announce/announcement/detail', (route) =>
        route.fulfill({ json: stored
            ? { success: true, data: { announcement: { ...stored, autoOfflinePassed: false } } }
            : NO_ANNOUNCEMENT }));
    await page.route('**/api/announce/announcement/publish', (route) => {
        const body = route.request().postDataJSON();
        publishBodies.push(body);
        stored = {
            revision: (stored?.revision ?? 0) + 1,
            text: body.text,
            link: body.link,
            level: body.level,
            publishedAt: Date.UTC(2026, 11, 18, 9, 0, 0),
            updatedAt: Date.UTC(2026, 11, 18, 9, 0, 0),
            offlineAt: body.offlineAt ?? null,
            status: 'active',
            withdrawnAt: null,
        };
        return route.fulfill({
            json: { success: true, data: { announcement: { ...stored, autoOfflinePassed: false } } },
        });
    });
    await page.route('**/api/announce/announcement/withdraw', (route) => {
        stored = { ...stored, status: 'withdrawn', withdrawnAt: Date.UTC(2026, 11, 19, 12, 0, 0) };
        return route.fulfill({
            json: { success: true, data: { withdrawn: true, announcement: { ...stored, autoOfflinePassed: false } } },
        });
    });

    await page.goto('/admin');
    await expect(page.getByText('Administration', { exact: true })).toBeVisible();
    const card = page.locator('.MuiCard-root').filter({ has: page.getByText('Announcements', { exact: true }) });
    await expect(card.getByText('No announcement right now.')).toBeVisible();
    // A withdrawn notice would be the only reason these vanish; with none
    // stored there is nothing to save or withdraw either.
    await expect(card.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Withdraw', exact: true })).toHaveCount(0);

    const offlineInput = weekFromNowInput();
    await card.getByLabel('Text', { exact: true }).fill(MAINTENANCE);
    await card.getByLabel('Link (optional)').fill('https://example.com/status');
    await card.getByLabel('Level', { exact: true }).click();
    await page.getByRole('option', { name: 'Important', exact: true }).click();
    await card.getByLabel('Auto-offline time (optional)').fill(offlineInput);
    await card.getByRole('button', { name: 'Publish', exact: true }).click();

    await expect(page.getByText('Notice published', { exact: true })).toBeVisible();
    await expect(card.getByText('Live', { exact: true })).toBeVisible();
    // The display area renders the text; the form below carries a copy too,
    // so scope this to the shown paragraph.
    await expect(card.getByRole('paragraph').filter({ hasText: MAINTENANCE })).toBeVisible();
    await expect(card.getByText('Important', { exact: true }).first()).toBeVisible();
    await expect(card.getByRole('link', { name: 'View link' })).toHaveAttribute('href', 'https://example.com/status');
    await expect(card.getByText(/Published /)).toBeVisible();
    await expect(card.getByText(/edited /)).toHaveCount(0);
    await expect(card.getByText(/auto-offline /)).toBeVisible();
    expect(publishBodies).toEqual([{
        text: MAINTENANCE,
        link: 'https://example.com/status',
        level: 'important',
        offlineAt: new Date(offlineInput).getTime(),
    }]);

    // No push and no re-read: the banner up top only exists after a reload.
    await expect(dismiss(page)).toHaveCount(0);

    await card.getByRole('button', { name: 'Withdraw', exact: true }).click();
    const confirmation = page.getByRole('dialog', { name: 'Please confirm' });
    await expect(confirmation.getByText(
        'After withdrawal users will no longer see this notice. Withdraw it?',
    )).toBeVisible();
    await confirmation.getByRole('button', { name: 'Confirm', exact: true }).click();

    await expect(page.getByText('Notice withdrawn', { exact: true })).toBeVisible();
    await expect(card.getByText('Withdrawn', { exact: true })).toBeVisible();
    await expect(card.getByText('Live', { exact: true })).toHaveCount(0);
    // Publish stays available (it replaces); saving and withdrawing do not.
    await expect(card.getByRole('button', { name: 'Publish', exact: true })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Save changes', exact: true })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Withdraw', exact: true })).toHaveCount(0);
    // The detail mock in this test carries no lastAction (no event left) —
    // the operator line stays hidden (W3: empty means no row).
    await expect(card.getByText(/Last action: /)).toHaveCount(0);
});

test('admin: the card says a failed publish instead of losing the typed notice', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    await adminSession(page);
    await emptyAdminLists(page);
    await page.route('**/api/announce/announcement/publish', (route) =>
        route.fulfill({ status: 400, json: { success: false, message: 'Invalid announcement link' } }));

    await page.goto('/admin');
    const card = page.locator('.MuiCard-root').filter({ has: page.getByText('Announcements', { exact: true }) });
    await expect(card.getByText('No announcement right now.')).toBeVisible();
    await card.getByLabel('Text', { exact: true }).fill(MAINTENANCE);
    await card.getByRole('button', { name: 'Publish', exact: true }).click();

    await expect(card.getByText('Invalid announcement link')).toBeVisible();
    // What was typed is still there, and the card can send it again.
    await expect(card.getByLabel('Text', { exact: true })).toHaveValue(MAINTENANCE);
});

// Gate 2 W1 ruling (2026-12-19): the two race failures get interface wording
// instead of the raw server line. This spec is pinned to English, so the
// 409 branch must show exactly the English entry — never the server's
// 'Announcement withdrawn' sentence.
test('admin: a save that lost the race says so in the interface language', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    await adminSession(page);
    await emptyAdminLists(page);
    await page.route('**/api/announce/announcement/detail', (route) =>
        route.fulfill({ json: announcementDetail() }));
    await page.route('**/api/announce/announcement/update', (route) =>
        route.fulfill({ status: 409, json: { success: false, message: 'Announcement withdrawn' } }));

    await page.goto('/admin');
    const card = page.locator('.MuiCard-root').filter({ has: page.getByText('Announcements', { exact: true }) });
    await expect(card.getByText('Live', { exact: true })).toBeVisible();
    // The detail mock carries the last audit event (W3); the operator line
    // fills in the account name, the audit wording for the action and the
    // formatted time.
    await expect(card.getByText(/Last action: boss · Notice published · /)).toBeVisible();
    await card.getByLabel('Text', { exact: true }).fill(MAINTENANCE);
    await card.getByRole('button', { name: 'Save changes', exact: true }).click();

    await expect(card.getByText(
        'This announcement has been withdrawn. Refresh the page and publish again.',
    )).toBeVisible();
    // The raw server line stays out of the card.
    await expect(card.getByText('Announcement withdrawn', { exact: true })).toHaveCount(0);
    // The card stays open with the typed notice, ready for a re-publish.
    await expect(card.getByLabel('Text', { exact: true })).toHaveValue(MAINTENANCE);
});
