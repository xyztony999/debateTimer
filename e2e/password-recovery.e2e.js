import { expect, test } from '@playwright/test';
import {
    ADMIN_SELF,
    ANONYMOUS_ME,
    EMAIL_FORMAT_400,
    EMAIL_TAKEN_409,
    EMAIL_UNAVAILABLE_503,
    LINK_INVALID_400,
    PASSWORD_REQUIRED_400,
    PASSWORD_RESET_DONE,
    RESET_EMAIL_SENT,
    RESET_TOKEN,
    WRONG_PASSWORD_400,
    adminUser,
    authStatus,
    emailRequested,
    emailVerified,
    meResponse,
    mockBaseApi,
    noticePayload,
    resetLinkIssued,
    useLanguage,
} from './mocks';

/**
 * R23 password recovery and the account's email (frontend-only, /api mocked):
 *  - /forgot-password in both shapes (mailReady false → administrator note
 *    only; mailReady true → the email form with the IP notice);
 *  - /reset-password: the one-time link flow from valid token to done card,
 *    plus the invalid-link card;
 *  - the sign-in page's "Forgot password?" entry;
 *  - the settings page's email card: bind with the password-proof protocol,
 *    the one-time prompt, the verified and taken states;
 *  - /verify-email landing on success and on a dead link;
 *  - the admin page: masked email column and issuing a reset link once.
 */

const MAIL_READY_STATUS = authStatus();
const NO_MAIL_STATUS = authStatus({ mailReady: false });
const SENT_PHRASE = 'If this email belongs to an account, we’ve just sent a reset email.';
const INVALID_LINK_PHRASE = 'This link is invalid or expired. Contact an administrator or request a new email.';
const ADMIN_CHANNEL_PHRASE = 'No email on file? Contact an administrator — they can give you a one-time reset link.';

/** Anonymous visitor on the recovery page; `status` decides the shape. */
async function recoveryVisitor(page, status = MAIL_READY_STATUS) {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/status', (route) => route.fulfill({ json: status }));
    await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
}

test('forgot-password without mail: only the administrator path is described, nothing else renders', async ({ page }) => {
    await recoveryVisitor(page, NO_MAIL_STATUS);

    await page.goto('/forgot-password');
    await expect(page.getByRole('heading', { level: 1, name: 'Reset your password' })).toBeVisible();
    await expect(page.getByText(ADMIN_CHANNEL_PHRASE)).toBeVisible();
    // The email form, its IP notice and the unavailable hint all stay away.
    await expect(page.getByRole('textbox', { name: 'Email address' })).toHaveCount(0);
    await expect(page.getByText(/Submitting records the source IP/)).toHaveCount(0);
    await expect(page.getByText(/Email recovery isn’t available/)).toHaveCount(0);
    // No request is sent anywhere.
    await expect(page.getByText(SENT_PHRASE)).toHaveCount(0);

    await page.getByRole('button', { name: 'Back to sign-in' }).click();
    await expect(page).toHaveURL(/\/login$/);
});

test('forgot-password with mail: the form asks for the address and answers the same whatever the account', async ({ page }) => {
    await recoveryVisitor(page);
    const bodies = [];
    await page.route('**/api/auth/password/request-reset', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: RESET_EMAIL_SENT });
    });

    await page.goto('/forgot-password');

    await expect(page.getByText(ADMIN_CHANNEL_PHRASE)).toBeVisible();
    await expect(page.getByText(/Submitting records the source IP/)).toBeVisible();
    const submit = page.getByRole('button', { name: 'Send reset email' });
    await expect(submit).toBeDisabled();

    await page.getByRole('textbox', { name: 'Email address' }).fill('  e2e@example.com  ');
    await submit.click();

    // Trimmed, in the interface language; one unified success (D94).
    await expect.poll(() => bodies).toEqual([{ address: 'e2e@example.com', lng: 'en' }]);
    await expect(page.getByText(SENT_PHRASE)).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Email address' })).toHaveCount(0);
});

test('forgot-password: a bad address is answered in place; rate limiting waits with its Retry-After', async ({ page }) => {
    await recoveryVisitor(page);
    let attempts = 0;
    await page.route('**/api/auth/password/request-reset', (route) => {
        attempts += 1;
        return attempts === 1
            ? route.fulfill(EMAIL_FORMAT_400)
            : route.fulfill({
                status: 429,
                headers: { 'retry-after': '7200' },
                json: { success: false, message: 'Too many requests, please retry later' },
            });
    });

    await page.goto('/forgot-password');
    await page.getByRole('textbox', { name: 'Email address' }).fill('not-an-address');
    await page.getByRole('button', { name: 'Send reset email' }).click();
    await expect(page.getByText('Please enter a valid email address.')).toBeVisible();

    await page.getByRole('textbox', { name: 'Email address' }).fill('e2e@example.com');
    await page.getByRole('button', { name: 'Send reset email' }).click();
    await expect(page.getByText('Too many requests. Try again in 120 minutes.')).toBeVisible();
    // The form is folded until "retry" is pressed; the server still decides.
    await expect(page.getByRole('button', { name: 'Send reset email' })).toBeDisabled();
    await page.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Send reset email' })).toBeEnabled();
});

test('forgot-password: the IP notice opens the same privacy notice as the sign-in page', async ({ page }) => {
    await recoveryVisitor(page);
    const noticeRequests = [];
    await page.route('**/api/privacy/notices/current**', (route) => {
        noticeRequests.push(route.request().url());
        return route.fulfill({ json: noticePayload() });
    });

    await page.goto('/forgot-password');
    await page.getByRole('button', { name: 'Privacy notice', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Privacy Notice' })).toBeVisible();
    expect(noticeRequests).toHaveLength(1);
    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(dialog).toHaveCount(0);
});

test('forgot-password: a 503 folds the form away and keeps the administrator path', async ({ page }) => {
    await recoveryVisitor(page);
    await page.route('**/api/auth/password/request-reset', (route) => route.fulfill(EMAIL_UNAVAILABLE_503));

    await page.goto('/forgot-password');
    await page.getByRole('textbox', { name: 'Email address' }).fill('e2e@example.com');
    await page.getByRole('button', { name: 'Send reset email' }).click();

    await expect(page.getByText('Email recovery isn’t available on this server. Contact an administrator.')).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Email address' })).toHaveCount(0);
    await expect(page.getByText(ADMIN_CHANNEL_PHRASE)).toBeVisible();
});

test('the sign-in form offers "Forgot password?" only when signing in, and it leads to the recovery page', async ({ page }) => {
    await recoveryVisitor(page, { success: true, data: { hasUsers: true, registrationOpen: true, mailReady: false } });

    await page.goto('/login');
    const forgot = page.getByRole('button', { name: 'Forgot password?' });
    await expect(forgot).toBeVisible();
    await forgot.click();
    await expect(page).toHaveURL(/\/forgot-password$/);

    // Registering an account that does not exist yet cannot be recovered.
    await page.goBack();
    await page.getByRole('button', { name: /need an account/i }).click();
    await expect(page.getByRole('button', { name: 'Forgot password?' })).toHaveCount(0);
});

test('reset-password: a link without a usable token gets the invalid card, never a form', async ({ page }) => {
    await recoveryVisitor(page, NO_MAIL_STATUS);

    await page.goto('/reset-password');
    await expect(page.getByText(INVALID_LINK_PHRASE)).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'New password' })).toHaveCount(0);

    await page.goto('/reset-password?token=short');
    await expect(page.getByText(INVALID_LINK_PHRASE)).toBeVisible();

    await page.getByRole('button', { name: 'Back to sign-in' }).click();
    await expect(page).toHaveURL(/\/login$/);
});

test('reset-password: the two fields must agree before the request is sent, then the done card takes over', async ({ page }) => {
    await recoveryVisitor(page);
    const bodies = [];
    await page.route('**/api/auth/password/reset', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: PASSWORD_RESET_DONE });
    });

    await page.goto(`/reset-password?token=${RESET_TOKEN}`);

    await expect(page.getByRole('heading', { level: 1, name: 'Set a new password' })).toBeVisible();
    const newPassword = page.getByRole('textbox', { name: 'New password', exact: true });
    const confirm = page.getByRole('textbox', { name: 'Confirm new password', exact: true });
    const submit = page.getByRole('button', { name: 'Reset password', exact: true });

    await newPassword.fill('short');
    await expect(submit).toBeDisabled(); // length pre-check, red helper text
    await newPassword.fill('long enough secret');
    await confirm.fill('long enough DIFFERENT');
    await expect(page.getByText('The two passwords don’t match.')).toBeVisible();
    await expect(submit).toBeDisabled();
    expect(bodies).toEqual([]);

    await confirm.fill('long enough secret');
    await submit.click();
    await expect.poll(() => bodies).toEqual([{ token: RESET_TOKEN, password: 'long enough secret' }]);
    await expect(page.getByText('Your password has been reset. You can now sign in with your new password.')).toBeVisible();
    await expect(page.getByText(/If your account uses two-step verification/)).toBeVisible();

    await page.getByRole('button', { name: 'Go to sign-in' }).click();
    await expect(page).toHaveURL(/\/login$/);
});

test('reset-password never leaks the token through Referer: the policy is declared up front (M-5)', async ({ page }) => {
    await recoveryVisitor(page);
    await page.goto(`/reset-password?token=${RESET_TOKEN}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Set a new password' })).toBeVisible();
    // index.html declares the policy before the first third-party font
    // request, so even browsers without the modern default send no URL.
    // Asserted on the meta element itself: this Chromium build does not
    // expose the document.referrerPolicy IDL attribute at all (typeof is
    // "undefined" — checked this round), while the meta governs regardless.
    const policy = await page.evaluate(() => document.querySelector('meta[name="referrer"]')?.content ?? null);
    expect(policy).toBe('no-referrer');
});

test('reset-password: a link the server refuses turns into the same invalid card', async ({ page }) => {
    await recoveryVisitor(page);
    await page.route('**/api/auth/password/reset', (route) => route.fulfill(LINK_INVALID_400));

    await page.goto(`/reset-password?token=${RESET_TOKEN}`);
    await page.getByRole('textbox', { name: 'New password', exact: true }).fill('long enough secret');
    await page.getByRole('textbox', { name: 'Confirm new password', exact: true }).fill('long enough secret');
    await page.getByRole('button', { name: 'Reset password', exact: true }).click();

    await expect(page.getByText(INVALID_LINK_PHRASE)).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'New password', exact: true })).toHaveCount(0);
});

// ------------------------------------------------------- the account's email

/** Signed-in user; `email`/`emailPending` shape the card, mailReady the block. */
async function settingsVisitor(page, { mail = true, email = null, emailPending = null } = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/status', (route) =>
        route.fulfill({ json: mail ? MAIL_READY_STATUS : NO_MAIL_STATUS }));
    await page.route('**/api/auth/me', (route) =>
        route.fulfill({ json: meResponse({ email, emailPending }) }));
}

test('settings: without mail on the server the email block is entirely absent', async ({ page }) => {
    await settingsVisitor(page, { mail: false });
    await page.goto('/settings/account');
    await expect(page.getByRole('heading', { name: 'Account and security' })).toBeVisible();
    await expect(page.getByText('Email', { exact: true })).toHaveCount(0);
    await expect(page.getByText('Add an email for easier password recovery')).toHaveCount(0);
});

test('settings: an account without an email sees the prompt and binds it after the password proof', async ({ page }) => {
    await settingsVisitor(page);
    const requestBodies = [];
    await page.route('**/api/auth/email/request-verification', (route) => {
        requestBodies.push(route.request().postDataJSON());
        // First submit: the proof is missing (D111). The second gives a wrong
        // one; only the third is accepted.
        if (requestBodies.length === 1) {
            return route.fulfill(PASSWORD_REQUIRED_400);
        }
        if (requestBodies.length === 2) {
            return route.fulfill(WRONG_PASSWORD_400);
        }
        return route.fulfill({ json: emailRequested('bind') });
    });

    await page.goto('/settings/account');
    const emailInput = page.getByRole('textbox', { name: 'Email address', exact: true });
    const bind = page.getByRole('button', { name: 'Add email', exact: true });
    await expect(emailInput).toBeVisible();

    // The one-time prompt sits above the card and hands over to it.
    await expect(page.getByText('Add an email for easier password recovery')).toBeVisible();
    await page.getByRole('button', { name: 'Add email', exact: true }).first().click();
    await expect(emailInput).toBeFocused();

    // First submit carries no password; the server asks for the proof and
    // the box opens under the address field.
    await emailInput.fill('e2e@example.com');
    await page.getByRole('button', { name: 'Add email', exact: true }).last().click();
    await expect.poll(() => requestBodies).toEqual([{ address: 'e2e@example.com', lng: 'en' }]);
    await expect(page.getByText('To confirm it’s you, enter your sign-in password.')).toBeVisible();

    // A refused proof is answered in place and can be corrected.
    await page.getByLabel(/^Password/).fill('wrong-pw');
    await page.getByRole('button', { name: 'Add email', exact: true }).last().click();
    await expect(page.getByText('Wrong password.')).toBeVisible();
    await expect(page.getByLabel(/^Password/)).toHaveValue('wrong-pw');

    await page.getByLabel(/^Password/).fill('s3cret-pw');
    await page.getByRole('button', { name: 'Add email', exact: true }).last().click();
    await expect.poll(() => requestBodies).toEqual([
        { address: 'e2e@example.com', lng: 'en' },
        { address: 'e2e@example.com', password: 'wrong-pw', lng: 'en' },
        { address: 'e2e@example.com', password: 's3cret-pw', lng: 'en' },
    ]);
    await expect(page.getByText('Verification email sent. Check your inbox and click the link to finish.')).toBeVisible();
    await expect(page.getByText(/A verification email was sent to e2e@example\.com at .*; it works for 24 hours\./)).toBeVisible();
    await expect(page.getByRole('textbox', { name: 'Email address', exact: true })).toHaveCount(0);
});

test('settings: the prompt can be dismissed for this browser and never comes back in the session', async ({ page }) => {
    await settingsVisitor(page);
    await page.goto('/settings/account');
    await expect(page.getByText('Add an email for easier password recovery')).toBeVisible();
    await page.getByRole('button', { name: 'Don’t show again' }).click();
    await expect(page.getByText('Add an email for easier password recovery')).toHaveCount(0);
    expect(await page.evaluate(() => localStorage.getItem('email.promptDismissed'))).toBe('1');

    await page.reload();
    await expect(page.getByText('Add an email for easier password recovery')).toHaveCount(0);
});

test('settings: a verified account shows its address and can start a change; a taken address is reported and kept', async ({ page }) => {
    await settingsVisitor(page, { email: 'old@example.com' });
    let attempts = 0;
    await page.route('**/api/auth/email/request-verification', (route) => {
        attempts += 1;
        return attempts === 1 ? route.fulfill(EMAIL_TAKEN_409) : route.fulfill({ json: emailRequested('change') });
    });

    await page.goto('/settings/account');
    await expect(page.getByText('old@example.com')).toBeVisible();
    await expect(page.getByText(/· Verified/)).toBeVisible();
    // The prompt belongs to accounts without an email.
    await expect(page.getByText('Add an email for easier password recovery')).toHaveCount(0);

    await page.getByRole('button', { name: 'Change email', exact: true }).click();
    const input = page.getByRole('textbox', { name: 'Email address', exact: true });
    await input.fill('busy@example.com');
    await page.getByRole('button', { name: 'Change email', exact: true }).last().click();

    await expect(page.getByText('This email is already in use by another account.')).toBeVisible();
    await expect(input).toHaveValue('busy@example.com');

    await input.fill('fresh@example.com');
    await page.getByRole('button', { name: 'Change email', exact: true }).last().click();
    await expect(page.getByText('Verification email sent. Check your inbox and click the link to finish.')).toBeVisible();
    await expect(page.getByText(/A verification email was sent to fresh@example\.com/)).toBeVisible();
    // The old address keeps working until the new one is verified (I15).
    await expect(page.getByText('Your current email keeps working for recovery until the new one is verified.')).toBeVisible();
});

// ------------------------------------------------------------ /verify-email

const VERIFY_LINK_INVALID_PHRASE = 'This link is invalid or expired. Request a new verification email from settings.';
const REGISTER_NOTE_PHRASE = /Signing up itself already succeeded and the account works as usual/;

test('verify-email: a signed-in account verifies by itself and lands on the account tab', async ({ page }) => {
    await settingsVisitor(page);
    const bodies = [];
    await page.route('**/api/auth/email/verify', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: emailVerified('e2e@example.com') });
    });

    await page.goto(`/verify-email?token=${RESET_TOKEN}`);

    await expect.poll(() => bodies).toEqual([{ token: RESET_TOKEN }]);
    await expect(page.getByText('Email verified: e2e@example.com')).toBeVisible();
    await expect(page.getByText('You can now recover your password with this email.')).toBeVisible();
    // The way back goes straight to the account & security tab (FX-31e).
    await page.getByRole('button', { name: 'Go to settings' }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
});

test('verify-email: a dead link shows the invalid card, with the sign-up note always beneath it', async ({ page }) => {
    await settingsVisitor(page);
    const bodies = [];
    await page.route('**/api/auth/email/verify', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({
            status: 400,
            json: {
                success: false,
                code: 'LINK_INVALID',
                message: 'Verification link is invalid or expired, request a new email from settings',
            },
        });
    });

    await page.goto(`/verify-email?token=${RESET_TOKEN}`);
    await expect.poll(() => bodies).toEqual([{ token: RESET_TOKEN }]);
    await expect(page.getByText(VERIFY_LINK_INVALID_PHRASE)).toBeVisible();
    // The register-sourced note is constant: the answer does not say where a
    // candidate came from, and for a sign-up the account itself is fine.
    await expect(page.getByText(REGISTER_NOTE_PHRASE)).toBeVisible();
    await page.getByRole('button', { name: 'Go to settings' }).click();
    await expect(page).toHaveURL(/\/settings\/account$/);
});

test('verify-email: a link opened signed-out still verifies — no detour through sign-in', async ({ page }) => {
    // The single-factor endpoint needs no session (D145): the same call an
    // opened-on-another-device visitor makes, with nothing owed first.
    const recoveryVisitorPage = async () => {
        await useLanguage(page);
        await mockBaseApi(page);
        await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
    };
    await recoveryVisitorPage();
    const bodies = [];
    await page.route('**/api/auth/email/verify', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: emailVerified('e2e@example.com') });
    });

    await page.goto(`/verify-email?token=${RESET_TOKEN}`);
    await expect.poll(() => bodies).toEqual([{ token: RESET_TOKEN }]);
    await expect(page.getByText('Email verified: e2e@example.com')).toBeVisible();
    // Signed out: the card's one button leads to sign-in (FX-31e branch 1).
    await page.getByRole('button', { name: 'Go to sign-in' }).click();
    await expect(page).toHaveURL(/\/login$/);
});

test('verify-email: a dead link opened signed-out gets the same invalid card and the way to sign-in', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
    await page.route('**/api/auth/email/verify', (route) => route.fulfill({
        status: 400,
        json: {
            success: false,
            code: 'LINK_INVALID',
            message: 'Verification link is invalid or expired, request a new email from settings',
        },
    }));

    await page.goto(`/verify-email?token=${RESET_TOKEN}`);
    await expect(page.getByText(VERIFY_LINK_INVALID_PHRASE)).toBeVisible();
    await expect(page.getByText(REGISTER_NOTE_PHRASE)).toBeVisible();
    await page.getByRole('button', { name: 'Go to sign-in' }).click();
    await expect(page).toHaveURL(/\/login$/);
});

test('verify-email: a link whose address was claimed first says the account itself is fine', async ({ page }) => {
    await settingsVisitor(page);
    await page.route('**/api/auth/email/verify', (route) => route.fulfill({
        status: 409,
        json: { success: false, code: 'EMAIL_TAKEN', message: 'This email is already in use by another account' },
    }));

    await page.goto(`/verify-email?token=${RESET_TOKEN}`);
    await expect(page.getByText('This email is already in use by another account.')).toBeVisible();
    await expect(page.getByText(
        'The verification didn’t finish. If you just signed up, the account itself is unaffected.',
    )).toBeVisible();
    await expect(page.getByRole('button', { name: 'Go to settings' })).toBeVisible();
});

// ------------------------------------------------------ the admin page (A8)

const BOB = adminUser({ emailStatus: 'pending', emailMasked: null, emailPendingMasked: 'b***@example.com' });

async function adminVisitor(page, { mail = false } = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/status', (route) =>
        route.fulfill({ json: mail ? MAIL_READY_STATUS : NO_MAIL_STATUS }));
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: meResponse(ADMIN_SELF) }));
    await page.route('**/api/admin/users', (route) =>
        route.fulfill({ json: { success: true, data: [ADMIN_SELF, BOB] } }));
    await page.route('**/api/admin/configurations', (route) => route.fulfill({ json: { success: true, data: [] } }));
    await page.route('**/api/admin/settings/registration', (route) =>
        route.fulfill({ json: { success: true, data: { registrationOpen: false, source: 'env', envDefault: false, updatedAt: null, updatedBy: null } } }));
}

test('admin: the user table shows the email state over a masked address, never a full one', async ({ page }) => {
    await adminVisitor(page);
    await page.goto('/admin/users');

    // The column is the two-line email status (FX-025a): the masked address
    // (a pending candidate when there is no verified one) over its word.
    await expect(page.getByRole('columnheader', { name: 'Email status' })).toBeVisible();
    const bob = page.getByRole('row', { name: /bob/ }).locator('td').nth(3);
    await expect(bob).toHaveText('b***@example.comPending verification');
    // The administrator's own row (and any account without one) is unbound:
    // a dash and the word, nothing else.
    await expect(page.getByRole('row', { name: /boss/ }).locator('td').nth(3)).toHaveText('—Not set');
});

test('admin: issuing a reset link confirms, shows the link once, copies it, and refreshes nothing', async ({ page }) => {
    await adminVisitor(page);
    const issueBodies = [];
    await page.route('**/api/admin/password-reset/issue', (route) => {
        issueBodies.push(route.request().postDataJSON());
        return route.fulfill({ json: resetLinkIssued() });
    });
    await page.context().grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.goto('/admin/users');
    const row = page.getByRole('row', { name: /bob/ });
    // The administrator's own row has no such button; bob's has one.
    await expect(page.getByRole('row', { name: /boss/ }).getByRole('button', { name: 'Reset password' })).toHaveCount(0);
    await row.getByRole('button', { name: 'Reset password' }).click();

    // The confirmation names the account and the old-link semantics.
    const confirmDialog = page.getByRole('dialog');
    await expect(confirmDialog.getByText(/This creates a one-time reset link for bob, valid for 24 hours/)).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Reset password' }).click();

    await expect.poll(() => issueBodies).toEqual([{ userId: BOB.id }]);
    const dialog = page.getByRole('dialog');
    const link = `https://debatetimer.tonyxyz.com/reset-password?token=${RESET_TOKEN}`;
    await expect(dialog.getByText('Reset link created')).toBeVisible();
    const input = dialog.getByRole('textbox');
    await expect(input).toHaveValue(link);
    // Nothing of the ledger changed, so no users re-read happens here.

    await dialog.getByRole('button', { name: 'Copy link' }).click();
    await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);

    await dialog.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Reset link issued for bob')).toBeVisible();
    // The link is gone from the page once it has been acknowledged.
    await expect(page.getByRole('dialog')).toHaveCount(0);
});
