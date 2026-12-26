import { expect, test } from '@playwright/test';
import {
    REGISTER_EMAIL_TAKEN_409,
    EMAIL_FORMAT_400,
    NOTICE_VERSION,
    authStatus,
    meResponse,
    mockBaseApi,
    noticePayload,
    sessionUser,
    useLanguage,
} from './mocks';

/**
 * R24, the sign-up form's optional email (login PageSpec v1.3 §5.8, D118):
 *  - while the server delivers mail (`mailReady`), the register form shows an
 *    optional "Email (optional)" field between the password and the consent
 *    checkbox, with the consequences said before the fact;
 *  - a filled address travels trimmed in the request, and after the response
 *    a sentence says the verification email is on its way;
 *  - leaving it empty signs up exactly as before — no `email` in the body;
 *  - without mail the form is exactly what it has always been — no field;
 *  - the two dedicated refusals get their own sentences in place: a bad
 *    format (400 EMAIL_FORMAT) and an already-registered verified address
 *    (409 EMAIL_TAKEN), the latter naming both ways out.
 */

const ANONYMOUS_ME = { status: 401, json: { success: false, message: 'Authentication required' } };

/** Visitor on /login in register mode; `mailReady` decides the email field. */
async function registerVisitor(page, { mailReady = true } = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    await page.route('**/api/auth/status', (route) =>
        route.fulfill({ json: authStatus({ mailReady, registrationOpen: true, hasUsers: true }) }));
    await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
    await page.route('**/api/privacy/notices/current**', (route) =>
        route.fulfill({ json: noticePayload() }));
    await page.goto('/login');
    await page.getByRole('button', { name: /need an account/i }).click();
}

async function fillAndSubmit(page, { email = null } = {}) {
    await page.getByLabel('Username').fill('newcomer');
    await page.getByLabel(/^Password/).fill('long enough secret');
    if (email !== null) {
        await page.getByLabel('Email (optional)').fill(email);
    }
    await page.getByRole('checkbox', { name: /privacy notice/i }).check();
    await page.getByRole('button', { name: 'Create account' }).click();
}

test('with mail on, the register form offers the optional email and signs up with it', async ({ page }) => {
    const bodies = [];
    await registerVisitor(page);
    await page.route('**/api/auth/register', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: { success: true, data: sessionUser({ username: 'newcomer' }) } });
    });

    const emailField = page.getByLabel('Email (optional)');
    await expect(emailField).toBeVisible();
    await expect(emailField).toHaveAttribute('autocomplete', 'email');
    // The consequence is said before the fact, under the field.
    await expect(page.getByText(/we’ll send a verification email; your account works as usual/)).toBeVisible();

    await fillAndSubmit(page, { email: '  newcomer@example.com  ' });

    // Trimmed, optional-but-present in the body (S-01 API v1.3 REGISTER).
    await expect.poll(() => bodies).toEqual([{
        username: 'newcomer',
        password: 'long enough secret',
        agree: true,
        privacyVersion: NOTICE_VERSION,
        email: 'newcomer@example.com',
        lng: 'en',
    }]);
    // Signed up and in: the sentence about the sent verification email rides
    // the toast to the page the sign-up landed on (FX-52f).
    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText(
        'A verification email was sent to newcomer@example.com. Your account works as usual before verifying; after that you can recover your password by email.',
    )).toBeVisible();
});

test('an empty email field signs up exactly as before: no email key in the request', async ({ page }) => {
    const bodies = [];
    await registerVisitor(page);
    await page.route('**/api/auth/register', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: { success: true, data: sessionUser({ username: 'newcomer' }) } });
    });

    await expect(page.getByLabel('Email (optional)')).toBeVisible();
    await fillAndSubmit(page);

    await expect.poll(() => bodies).toEqual([{
        username: 'newcomer',
        password: 'long enough secret',
        agree: true,
        privacyVersion: NOTICE_VERSION,
    }]);
    // No verification sentence without an address (FX-52f).
    await expect(page.getByText(/A verification email was sent/)).toHaveCount(0);
});

test('without mail the register form is what it has always been', async ({ page }) => {
    const bodies = [];
    await registerVisitor(page, { mailReady: false });
    await page.route('**/api/auth/register', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill({ json: { success: true, data: sessionUser({ username: 'newcomer' }) } });
    });

    // No email field anywhere — the form keeps its old shape (D118).
    await expect(page.getByLabel('Email (optional)')).toHaveCount(0);
    await expect(page.getByText(/we’ll send a verification email/)).toHaveCount(0);

    await fillAndSubmit(page);
    await expect.poll(() => bodies).toEqual([{
        username: 'newcomer',
        password: 'long enough secret',
        agree: true,
        privacyVersion: NOTICE_VERSION,
    }]);
    await expect(page).toHaveURL(/\/$/);
});

test('an address the server refuses as taken is said in place, with both ways out', async ({ page }) => {
    const bodies = [];
    await registerVisitor(page);
    await page.route('**/api/auth/register', (route) => {
        bodies.push(route.request().postDataJSON());
        return route.fulfill(REGISTER_EMAIL_TAKEN_409);
    });

    await fillAndSubmit(page, { email: 'busy@example.com' });
    await expect.poll(() => bodies).toEqual([{
        username: 'newcomer',
        password: 'long enough secret',
        agree: true,
        privacyVersion: NOTICE_VERSION,
        email: 'busy@example.com',
        lng: 'en',
    }]);

    // The sentence names the situation and both ways out (FX-52e); the form
    // keeps everything the visitor typed.
    await expect(page.getByText(
        'This email is already in use. Use a different one, or leave it empty to continue.',
    )).toBeVisible();
    await expect(page.getByLabel('Email (optional)')).toHaveValue('busy@example.com');
    await expect(page.getByLabel('Username')).toHaveValue('newcomer');
});

test('a format the server refuses gets its own sentence; the smallest client check catches a stray address first', async ({ page }) => {
    const bodies = [];
    await registerVisitor(page);

    // No @ at all: the client's minimal check answers before any request.
    await fillAndSubmit(page, { email: 'not-an-address' });
    await expect(page.getByText('That email address doesn’t look right — check it and try again.')).toBeVisible();
    expect(bodies).toEqual([]);

    // Through the client check, the server's own 400 EMAIL_FORMAT answers.
    await page.route('**/api/auth/register', (route) => route.fulfill(EMAIL_FORMAT_400));
    await page.getByLabel('Email (optional)').fill('local@nodot');
    await page.getByRole('checkbox', { name: /privacy notice/i }).check();
    await page.getByRole('button', { name: 'Create account' }).click();
    await expect(page.getByText('That email address doesn’t look right — check it and try again.')).toBeVisible();
});
