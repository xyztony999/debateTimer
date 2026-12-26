import { expect, test } from '@playwright/test';
import {
    ANONYMOUS_ME,
    NOTICE_VERSION,
    PASSKEY_ASSERTION,
    PASSKEY_CHALLENGE,
    PASSKEY_CHALLENGE_400,
    PASSKEY_CREDENTIAL_IDS,
    PASSKEY_DISABLED_403,
    PASSKEY_EMPTY,
    PASSKEY_FULL,
    PASSKEY_LAST_METHOD_403,
    PASSKEY_LIMIT_REACHED_400,
    PASSKEY_LIST,
    PASSKEY_LOGIN_401,
    PASSKEY_LOGIN_OPTIONS,
    PASSKEY_NAME_INVALID_400,
    PASSKEY_NOT_FOUND_404,
    PASSKEY_PASSWORD_REQUIRED_400,
    PASSKEY_RATE_429,
    PASSKEY_REGISTRATION,
    PASSKEY_SETUP_OPTIONS,
    PASSKEY_TAKEN_400,
    PASSKEY_TICKET_INVALID_400,
    PASSKEY_UNAVAILABLE_503,
    PASSKEY_VERIFICATION_FAILED_400,
    PASSKEY_VERIFY_429,
    PASSKEY_VERIFY_OPTIONS,
    PASSKEY_WRONG_PASSWORD_400,
    PASSWORD_RESET_DONE,
    RESET_TOKEN,
    TOTP_CONFIRMED,
    TOTP_REQUIRED,
    TOTP_SETUP,
    auditPage,
    authStatus,
    galleryList,
    loginItem,
    meResponse,
    mockBaseApi,
    mockPasskeyCredentials,
    noticePayload,
    passkeyItem,
    passkeyList,
    passkeyVerify401,
    totpStatus,
    useLanguage,
} from './mocks';

/**
 * R27 passkey sign-in (login PageSpec v1.4 §5.10~5.12, §5.14, D317~D322, D329):
 *  - the sign-in entry appears only when server + browser allow it, and the
 *    three browser forms (conditional autofill / button only / unsupported);
 *  - waiting state, cancel (in the page or in the browser dialog), and every
 *    failure branch with its own wording;
 *  - the second-factor step's "Use a passkey" option;
 *  - the gate page's two ways to satisfy mandatory setup, including adding a
 *    passkey, its cancel/failure branches, and the privacy notice reappearing;
 *  - an existing account re-confirming the new notice version after a passkey
 *    sign-in;
 *  - the settings page's passkey card: unavailable / unsupported, empty state,
 *    add (success, cancel, failures, password proof, limit), rename, remove,
 *    the administrator's last-method safeguard, and the passkey rows in
 *    "My sign-in history".
 *
 * Every /api call is mocked; navigator.credentials is replaced by an injected
 * script (D329). The language is pinned to English for exact assertions.
 */

const SIGN_IN_PASSKEY = 'Sign in with a passkey';
const CANCEL = 'Cancel';
const WAITING = 'Finish on your device…';

async function anonymousVisitor(page, {
    passkeyReady = true,
    browser = { form: 'button' },
    installCredentials = true,
} = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    if (installCredentials) {
        await mockPasskeyCredentials(page, browser);
    }
    await page.route('**/api/auth/status', (route) =>
        route.fulfill({ json: authStatus({ passkeyReady }) }));
    await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
    await page.route('**/api/auth/passkey/request-login', (route) =>
        route.fulfill({ json: PASSKEY_LOGIN_OPTIONS }));
    await page.route('**/api/gallery/**', (route) => route.fulfill({ json: galleryList([]) }));
}

async function fillCredentials(page, username = 'alice', password = 'correct horse battery') {
    await page.getByLabel('Username').fill(username);
    await page.getByLabel(/^Password/).fill(password);
}

async function passkeyCalls(page) {
    return page.evaluate(() => window.__passkeyCalls ?? []);
}

async function secondFactorVisitor(page, {
    passkeyReady = true,
    passkeyCount = 2,
    browser = { form: 'button' },
    loginResponse,
} = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    await mockPasskeyCredentials(page, browser);
    await page.route('**/api/auth/status', (route) =>
        route.fulfill({ json: authStatus({ passkeyReady }) }));
    await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
    await page.route('**/api/gallery/**', (route) => route.fulfill({ json: galleryList([]) }));
    const loginBodies = [];
    await page.route('**/api/auth/login', (route) => {
        loginBodies.push(route.request().postDataJSON());
        return route.fulfill({
            json: loginResponse ?? {
                success: true,
                data: { ...TOTP_REQUIRED.data, passkeyCount },
            },
        });
    });
    await page.route('**/api/auth/passkey/request-verify', (route) =>
        route.fulfill({ json: PASSKEY_VERIFY_OPTIONS }));
    await page.goto('/login?next=%2Fgallery');
    await fillCredentials(page);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Two-step verification' })).toBeVisible();
    return loginBodies;
}

async function gateAdmin(page, {
    totpStatusOverrides = { enforced: true, available: true, passkeyReady: true, passkeyCount: 0 },
    browser = { form: 'button', createBehaviour: 'success' },
    meResponses = null,
    setupResult = { json: PASSKEY_SETUP_OPTIONS },
    confirmResult = { json: PASSKEY_LIST },
    installCredentials = true,
} = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    if (installCredentials) {
        await mockPasskeyCredentials(page, browser);
    }
    await page.route('**/api/gallery/**', (route) => route.fulfill({ json: galleryList([]) }));
    const responses = meResponses ?? [
        meResponse({ role: 'admin', username: 'boss', pending: ['totp_enroll'] }),
        meResponse({ role: 'admin', username: 'boss', pending: [] }),
    ];
    let meReads = 0;
    await page.route('**/api/auth/me', (route) => {
        const body = responses[Math.min(meReads, responses.length - 1)];
        meReads += 1;
        return route.fulfill({ json: body });
    });
    await page.route('**/api/auth/totp/status', (route) =>
        route.fulfill({ json: totpStatus(totpStatusOverrides) }));
    const setupBodies = [];
    await page.route('**/api/auth/passkey/setup', (route) => {
        setupBodies.push(route.request().postDataJSON());
        return route.fulfill(setupResult);
    });
    const confirmBodies = [];
    await page.route('**/api/auth/passkey/confirm', (route) => {
        confirmBodies.push(route.request().postDataJSON());
        return route.fulfill(confirmResult);
    });
    const totpSetupBodies = [];
    await page.route('**/api/auth/totp/setup', (route) => {
        totpSetupBodies.push(route.request().postDataJSON());
        return route.fulfill({ json: TOTP_SETUP });
    });
    await page.route('**/api/auth/totp/confirm', (route) => route.fulfill({ json: TOTP_CONFIRMED }));
    return {
        setupBodies,
        confirmBodies,
        totpSetupBodies,
        meReads: () => meReads,
    };
}

// ------------------------------------------------ sign-in page: entry display

test('server not ready: no passkey entry and the username field stays unchanged', async ({ page }) => {
    await anonymousVisitor(page, { passkeyReady: false, browser: { form: 'autofill' } });
    await page.goto('/login');
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Username')).toHaveAttribute('autocomplete', 'username');
    await expect(page.getByText('To protect accounts, we record the time and source IP of every sign-in attempt.')).toBeVisible();
    expect(await passkeyCalls(page)).toEqual([]);

    // A server that predates the field answers without passkeyReady: same page.
    await page.route('**/api/auth/status', (route) => route.fulfill({
        json: { success: true, data: { hasUsers: true, registrationOpen: false, mailReady: false } },
    }));
    await page.reload();
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Username')).toHaveAttribute('autocomplete', 'username');
    expect(await passkeyCalls(page)).toEqual([]);
});

test('form B: conditional autofill unavailable shows only the button', async ({ page }) => {
    await anonymousVisitor(page, { browser: { form: 'button' } });
    await page.goto('/login');

    const button = page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true });
    await expect(button).toBeVisible();
    await expect(button).toHaveClass(/MuiButton-outlined/);
    await expect(page.getByText('Your browser will ask you to sign in with a fingerprint, your face or a device PIN.')).toBeVisible();
    await expect(page.getByText('or', { exact: true })).toBeVisible();
    await expect(page.getByLabel('Username')).toHaveAttribute('autocomplete', 'username');
    expect(await passkeyCalls(page)).toEqual([]);
});

test('form A: conditional autofill is requested once and marks the username field', async ({ page }) => {
    const optionsRequests = [];
    await useLanguage(page);
    await mockBaseApi(page);
    await mockPasskeyCredentials(page, { form: 'autofill' });
    await page.route('**/api/auth/status', (route) => route.fulfill({ json: authStatus({ passkeyReady: true }) }));
    await page.route('**/api/auth/me', (route) => route.fulfill(ANONYMOUS_ME));
    await page.route('**/api/auth/passkey/request-login', (route) => {
        optionsRequests.push(route.request().postData() ?? '');
        return route.fulfill({ json: PASSKEY_LOGIN_OPTIONS });
    });

    await page.goto('/login');

    await expect(page.getByLabel('Username')).toHaveAttribute('autocomplete', 'username webauthn');
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toBeVisible();
    await expect.poll(() => passkeyCalls(page)).toHaveLength(1);
    const [call] = await passkeyCalls(page);
    expect(call).toMatchObject({
        method: 'get',
        mediation: 'conditional',
        challenge: PASSKEY_CHALLENGE,
        rpId: 'debatetimer.tonyxyz.com',
        timeout: 300000,
        userVerification: 'required',
        allowCredentials: null,
        hasSignal: true,
        aborted: false,
    });
    expect(optionsRequests).toHaveLength(1);
    // The conditional request is still pending (no alert, entry untouched).
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('form A: choosing a listed passkey signs in through the same flow', async ({ page }) => {
    const loginBodies = [];
    await anonymousVisitor(page, { browser: { form: 'autofill', behaviour: 'autofillSuccess' } });
    await page.route('**/api/auth/passkey/login', (route) => {
        loginBodies.push(route.request().postDataJSON());
        return route.fulfill({ json: meResponse({ pending: [] }) });
    });

    await page.goto('/login?next=%2Fgallery');

    await expect.poll(() => loginBodies).toEqual([{ assertion: PASSKEY_ASSERTION }]);
    await expect(page).toHaveURL(/\/gallery$/);
});

test('form C: an unsupported browser shows no entry', async ({ page }) => {
    await anonymousVisitor(page, { browser: { form: 'unsupported' } });
    await page.goto('/login');

    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Username')).toHaveAttribute('autocomplete', 'username');
    await expect(page.getByLabel('Username')).toBeVisible();
    await expect(page.getByLabel(/^Password/)).toBeVisible();
    expect(await passkeyCalls(page)).toEqual([]);
});

// ------------------------------------------------ sign-in page: success, cancel, failures

test('passwordless sign-in succeeds and carries nothing into the URL', async ({ page }) => {
    const loginBodies = [];
    await anonymousVisitor(page, { browser: { form: 'button' } });
    await page.route('**/api/auth/passkey/login', (route) => {
        loginBodies.push(route.request().postDataJSON());
        return route.fulfill({ json: meResponse({ pending: [] }) });
    });

    await page.goto('/login?next=%2Fgallery');
    await page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true }).click();

    await expect.poll(() => loginBodies).toEqual([{ assertion: PASSKEY_ASSERTION }]);
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toHaveCount(0);
    await expect(page).toHaveURL(/\/gallery$/);
    expect(page.url()).not.toContain(PASSKEY_CHALLENGE);
    expect(page.url()).not.toContain('e2eticket');
    expect(await passkeyCalls(page)).toHaveLength(1);
    const [call] = await passkeyCalls(page);
    expect(call).toMatchObject({
        method: 'get',
        mediation: 'optional',
        challenge: PASSKEY_CHALLENGE,
        rpId: 'debatetimer.tonyxyz.com',
        userVerification: 'required',
        allowCredentials: null,
    });
    // Challenge and assertion stay in memory only.
    expect(await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage })))
        .not.toMatch(new RegExp(`${PASSKEY_CHALLENGE}|c2lnbmF0dXJl`));
});

test('waiting face shows Cancel; cancelling aborts the browser call and returns to the entry', async ({ page }) => {
    await anonymousVisitor(page, { browser: { form: 'button', behaviour: 'hang' } });
    await page.goto('/login');
    await page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true }).click();

    const status = page.getByRole('status');
    await expect(status).toBeVisible();
    await expect(status.getByText(WAITING)).toBeVisible();
    const cancel = page.getByRole('button', { name: CANCEL, exact: true });
    await expect(cancel).toBeVisible();
    await expect(cancel).toBeFocused();

    await cancel.click();

    const button = page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true });
    await expect(button).toBeVisible();
    await expect(button).toBeFocused();
    await expect(page.getByRole('status')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect.poll(async () => (await passkeyCalls(page))[0]?.aborted).toBe(true);
});

test('cancelling in the browser dialog is not an error', async ({ page }) => {
    await anonymousVisitor(page, { browser: { form: 'button', behaviour: 'cancel' } });
    await page.goto('/login');
    await page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true }).click();

    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toBeVisible();
    await expect(page.getByRole('status')).toHaveCount(0);
    await expect(page.getByRole('alert')).toHaveCount(0);
    const calls = await passkeyCalls(page);
    expect(calls).toHaveLength(1);
    expect(calls[0].aborted).toBe(false);
});

async function signInFailure(page, respond) {
    await anonymousVisitor(page, { browser: { form: 'button' } });
    await page.route('**/api/auth/passkey/login', respond);
    await page.goto('/login');
    await page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true }).click();
}

test('failure 401: the passkey did not verify, retry or password remain', async ({ page }) => {
    await signInFailure(page, (route) => route.fulfill(PASSKEY_LOGIN_401));
    await expect(page.getByText('The passkey didn’t verify. Try again, or sign in with your password.')).toBeVisible();
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toBeEnabled();
});

test('failure 400 CHALLENGE_INVALID: verification timed out', async ({ page }) => {
    await signInFailure(page, (route) => route.fulfill(PASSKEY_CHALLENGE_400));
    await expect(page.getByText('Verification timed out. Try again.')).toBeVisible();
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toBeEnabled();
});

test('failure 403: the account is disabled', async ({ page }) => {
    await signInFailure(page, (route) => route.fulfill(PASSKEY_DISABLED_403));
    await expect(page.getByText('This account is disabled. Contact an administrator.')).toBeVisible();
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toBeEnabled();
});

test('failure 429: the wait comes from Retry-After', async ({ page }) => {
    await signInFailure(page, (route) => route.fulfill(PASSKEY_RATE_429));
    await expect(page.getByText('Too many attempts. Sign in again in 2 minutes.')).toBeVisible();
});

test('failure 503: the entry folds away and the sentence stays until the next action', async ({ page }) => {
    await signInFailure(page, (route) => route.fulfill(PASSKEY_UNAVAILABLE_503));
    await expect(page.getByText('Passkey sign-in isn’t available on this site right now. Sign in with your password.')).toBeVisible();
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Username')).toHaveAttribute('autocomplete', 'username');

    // The next visitor action clears the sentence; the entry stays hidden.
    await page.getByLabel('Username').fill('alice');
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toHaveCount(0);
});

test('browser SecurityError: this address cannot use passkeys', async ({ page }) => {
    await anonymousVisitor(page, { browser: { form: 'button', behaviour: 'security' } });
    await page.goto('/login');
    await page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true }).click();
    await expect(page.getByText('Passkeys don’t work at this address. Use the site’s main address, or sign in with your password.')).toBeVisible();
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toBeEnabled();
});

test('unexpected 500 shows the generic sentence', async ({ page }) => {
    await signInFailure(page, (route) => route.fulfill({
        status: 500,
        json: { success: false, message: 'boom' },
    }));
    await expect(page.getByText('Passkey sign-in didn’t complete. Sign in with your password, or try again later.')).toBeVisible();
});

test('submitting the password form aborts a pending conditional request', async ({ page }) => {
    await anonymousVisitor(page, { browser: { form: 'autofill' } });
    await page.route('**/api/auth/login', (route) => route.fulfill({
        status: 401,
        json: { success: false, message: 'Invalid username or password' },
    }));
    await page.goto('/login');
    await expect.poll(async () => (await passkeyCalls(page)).length).toBe(1);

    await fillCredentials(page);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();

    await expect.poll(async () => (await passkeyCalls(page))[0]?.aborted).toBe(true);
    await expect(page.getByText('Invalid username or password')).toBeVisible();
});

test('switching to register aborts the conditional request and hides the entry', async ({ page }) => {
    await anonymousVisitor(page, { browser: { form: 'autofill' } });
    await page.route('**/api/auth/status', (route) => route.fulfill({
        json: authStatus({ passkeyReady: true, registrationOpen: true }),
    }));
    await page.route('**/api/privacy/notices/current**', (route) => route.fulfill({ json: noticePayload() }));
    await page.goto('/login');
    await expect.poll(async () => (await passkeyCalls(page)).length).toBe(1);

    await page.getByRole('button', { name: /need an account/i }).click();

    await expect.poll(async () => (await passkeyCalls(page))[0]?.aborted).toBe(true);
    await expect(page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Username')).toHaveAttribute('autocomplete', 'username');
});

// ------------------------------------------------ second-factor step

test('second factor: no passkey option when the account has none (count missing or zero)', async ({ page }) => {
    await secondFactorVisitor(page, {
        loginResponse: { success: true, data: { status: 'totp_required', ticket: 'e2eticket01', expiresIn: 300 } },
    });
    await expect(page.getByRole('button', { name: 'Use a passkey', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: /use a recovery code/i })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Verify and sign in' })).toBeVisible();
});

test('second factor: a passkey signs in with the ticket and the account credentials', async ({ page }) => {
    const verifyBodies = [];
    await secondFactorVisitor(page, { passkeyCount: 2 });
    await page.route('**/api/auth/passkey/verify', (route) => {
        verifyBodies.push(route.request().postDataJSON());
        return route.fulfill({ json: meResponse({ pending: [] }) });
    });

    const usePasskey = page.getByRole('button', { name: 'Use a passkey', exact: true });
    await expect(usePasskey).toBeVisible();
    await usePasskey.click();

    await expect.poll(() => verifyBodies).toEqual([{
        ticket: 'e2eticket01',
        assertion: PASSKEY_ASSERTION,
    }]);
    const calls = await passkeyCalls(page);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
        method: 'get',
        mediation: 'optional',
        challenge: PASSKEY_CHALLENGE,
        allowCredentials: PASSKEY_CREDENTIAL_IDS,
    });
    await expect(page).toHaveURL(/\/gallery$/);
    expect(page.url()).not.toContain('e2eticket01');
    expect(page.url()).not.toContain(PASSKEY_CHALLENGE);
});

test('second factor: cancelling returns to the code form with the same ticket', async ({ page }) => {
    const verifyBodies = [];
    await secondFactorVisitor(page, { passkeyCount: 2, browser: { form: 'button', behaviour: 'hang' } });
    await page.route('**/api/auth/totp/verify', (route) => {
        verifyBodies.push(route.request().postDataJSON());
        return route.fulfill({ json: meResponse({ pending: [] }) });
    });

    await page.getByRole('button', { name: 'Use a passkey', exact: true }).click();
    await expect(page.getByRole('status').getByText(WAITING)).toBeVisible();
    await page.getByRole('button', { name: CANCEL, exact: true }).click();

    const code = page.getByLabel('Code', { exact: true });
    await expect(code).toBeVisible();
    await expect(code).toBeFocused();
    await expect(page.getByRole('alert')).toHaveCount(0);
    await expect.poll(async () => (await passkeyCalls(page))[0]?.aborted).toBe(true);

    // The ticket survived: the code path still works with it.
    await code.fill('123456');
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
    await expect.poll(() => verifyBodies).toEqual([{ ticket: 'e2eticket01', code: '123456' }]);
    await expect(page).toHaveURL(/\/gallery$/);
});

test('second factor: 401 returns to the code form with the passkey sentence', async ({ page }) => {
    await secondFactorVisitor(page, { passkeyCount: 2 });
    await page.route('**/api/auth/passkey/verify', (route) => route.fulfill(passkeyVerify401(4)));

    await page.getByRole('button', { name: 'Use a passkey', exact: true }).click();
    await expect(page.getByText('The passkey didn’t verify. Try again, or enter a code instead.')).toBeVisible();
    await expect(page.getByLabel('Code', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use a passkey', exact: true })).toBeEnabled();
});

test('second factor: 429 returns to the password step with the wait sentence', async ({ page }) => {
    await secondFactorVisitor(page, { passkeyCount: 2 });
    await page.route('**/api/auth/passkey/verify', (route) => route.fulfill(PASSKEY_VERIFY_429));

    await page.getByRole('button', { name: 'Use a passkey', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
    await expect(page.getByText('Too many attempts. Sign in again in 2 minutes.')).toBeVisible();
    await expect(page.getByLabel('Username')).toHaveValue('alice');
});

test('second factor: 400 TICKET_INVALID returns to the password step as expired', async ({ page }) => {
    await secondFactorVisitor(page, { passkeyCount: 2 });
    await page.route('**/api/auth/passkey/request-verify', (route) => route.fulfill(PASSKEY_TICKET_INVALID_400));

    await page.getByRole('button', { name: 'Use a passkey', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
    await expect(page.getByText('Verification timed out. Sign in again.')).toBeVisible();
});

test('second factor: 503 shows the unavailable sentence and keeps the code form', async ({ page }) => {
    await secondFactorVisitor(page, { passkeyCount: 2 });
    await page.route('**/api/auth/passkey/verify', (route) => route.fulfill(PASSKEY_UNAVAILABLE_503));

    await page.getByRole('button', { name: 'Use a passkey', exact: true }).click();
    await expect(page.getByText('Passkeys aren’t available on this site right now. Enter a code instead.')).toBeVisible();
    await expect(page.getByLabel('Code', { exact: true })).toBeVisible();
});

// ------------------------------------------------ gate page: two ways

test('gate: with both ways available, adding a passkey satisfies the step', async ({ page }) => {
    const { setupBodies, confirmBodies, meReads } = await gateAdmin(page);
    await page.goto('/gate?next=%2Fgallery');

    await expect(page.getByRole('heading', { level: 1, name: 'Set up two-step verification' })).toBeVisible();
    await expect(page.getByText('Administrator accounts must use two-step verification. Add a passkey or set up an authenticator app, whichever you prefer. You can change it later in settings.')).toBeVisible();
    const addButton = page.getByRole('button', { name: 'Add passkey', exact: true });
    const authenticatorButton = page.getByRole('button', { name: 'Use an authenticator app', exact: true });
    await expect(addButton).toBeVisible();
    await expect(authenticatorButton).toBeVisible();
    // No panel until one way is chosen.
    await expect(page.getByLabel('Name')).toHaveCount(0);
    await expect(page.getByLabel(/^Password/)).toHaveCount(0);

    await addButton.click();
    const nameField = page.getByLabel('Name');
    await expect(nameField).toHaveValue('Passkey 1');
    await expect(page.getByLabel(/^Password/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect.poll(() => setupBodies).toEqual([{ name: 'Passkey 1' }]);
    await expect.poll(() => confirmBodies).toEqual([{
        name: 'Passkey 1',
        registration: PASSKEY_REGISTRATION,
    }]);
    const calls = await passkeyCalls(page);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
        method: 'create',
        challenge: PASSKEY_CHALLENGE,
        rpId: 'debatetimer.tonyxyz.com',
        userVerification: 'required',
        residentKey: 'required',
        excludeCredentials: [],
        userName: 'boss',
    });
    await expect(page.getByText('Passkey added', { exact: true })).toBeVisible();
    await expect.poll(() => meReads()).toBeGreaterThanOrEqual(2);
    await expect(page).toHaveURL(/\/gallery$/);
});

test('gate: with both ways available, the authenticator panel still works', async ({ page }) => {
    const { totpSetupBodies } = await gateAdmin(page);
    await page.goto('/gate?next=%2Fgallery');

    const authenticatorButton = page.getByRole('button', { name: 'Use an authenticator app', exact: true });
    await expect(authenticatorButton).toBeVisible();
    await page.getByRole('button', { name: 'Add passkey', exact: true }).waitFor();
    await expect(page.getByLabel('Name')).toHaveCount(0);

    await authenticatorButton.click();
    await expect.poll(() => totpSetupBodies).toEqual([{}]);
    await expect(page.getByRole('img', { name: 'Set up two-step verification' })).toBeVisible();
    await page.getByLabel('Code', { exact: true }).fill('123456');
    await page.getByRole('button', { name: 'Confirm', exact: true }).click();
    await expect(page.locator('pre')).toContainText(TOTP_CONFIRMED.data.recoveryCodes[0]);
    await page.getByRole('checkbox', { name: 'I’ve saved my recovery codes' }).check();
    await page.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(page).toHaveURL(/\/gallery$/);
});

test('gate: only the authenticator available keeps the pre-R27 page', async ({ page }) => {
    await gateAdmin(page, {
        totpStatusOverrides: { enforced: true, available: true, passkeyReady: false, passkeyCount: 0 },
        installCredentials: false,
    });
    await page.goto('/gate');

    await expect(page.getByText('Administrator accounts must use two-step verification. Finish setting it up to continue.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add passkey', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Use an authenticator app', exact: true })).toHaveCount(0);
    // The shared authenticator panel starts directly, as before.
    await expect(page.getByRole('img', { name: 'Set up two-step verification' })).toBeVisible();
});

test('gate: only the passkey available shows the add panel directly', async ({ page }) => {
    await gateAdmin(page, {
        totpStatusOverrides: { enforced: true, available: false, passkeyReady: true, passkeyCount: 0 },
    });
    await page.goto('/gate');

    await expect(page.getByText('Administrator accounts must use two-step verification. Add a passkey to continue.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Add passkey', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Use an authenticator app', exact: true })).toHaveCount(0);
    await expect(page.getByLabel('Name')).toHaveValue('Passkey 1');
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
    await expect(page.getByText(/Two-step verification isn’t configured/)).toHaveCount(0);
});

test('gate: a privacy notice published during binding appears after the passkey is added', async ({ page }) => {
    const consentBodies = [];
    await gateAdmin(page, {
        meResponses: [
            meResponse({ role: 'admin', username: 'boss', pending: ['totp_enroll'] }),
            meResponse({ role: 'admin', username: 'boss', pending: ['privacy_consent'] }),
        ],
    });
    await page.route('**/api/privacy/notices/current**', (route) => route.fulfill({ json: noticePayload() }));
    await page.route('**/api/privacy/consent/accept', (route) => {
        consentBodies.push(route.request().postDataJSON());
        return route.fulfill({
            json: { success: true, data: { version: NOTICE_VERSION, consentedAt: 1, pending: [] } },
        });
    });

    await page.goto('/gate?next=%2Fgallery');
    await page.getByRole('button', { name: 'Add passkey', exact: true }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    // The new notice takes the whole card, same as any other path.
    await expect(page.getByRole('heading', { level: 1, name: 'Please read and confirm the Privacy Notice' })).toBeVisible();
    await expect(page.getByText('What this service collects and why.')).toBeVisible();
    const accept = page.getByRole('button', { name: 'I have read and agree' });
    await expect(accept).toBeEnabled();
    await accept.click();
    expect(consentBodies).toEqual([{ version: NOTICE_VERSION }]);
    await expect(page).toHaveURL(/\/gallery$/);
});

test('gate add: cancelling in the browser dialog returns to the form without an error', async ({ page }) => {
    const { setupBodies } = await gateAdmin(page, {
        browser: { form: 'button', createBehaviour: 'cancel' },
    });
    await page.goto('/gate');
    await page.getByRole('button', { name: 'Add passkey', exact: true }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect.poll(() => setupBodies).toEqual([{ name: 'Passkey 1' }]);
    await expect(page.getByLabel('Name')).toHaveValue('Passkey 1');
    await expect(page.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
    await expect(page.getByRole('alert')).toHaveCount(0);
});

test('gate add: an already-added passkey says so and offers only Close', async ({ page }) => {
    await gateAdmin(page, { confirmResult: PASSKEY_TAKEN_400 });
    await page.goto('/gate');
    await page.getByRole('button', { name: 'Add passkey', exact: true }).click();
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(page.getByText('This passkey has already been added. You can sign in with it directly.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Try again', exact: true })).toHaveCount(0);
    const close = page.getByRole('button', { name: 'Close', exact: true });
    await expect(close).toBeVisible();
    await close.click();
    // Back to the choice area.
    await expect(page.getByLabel('Name')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add passkey', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Use an authenticator app', exact: true })).toBeVisible();
});

test('gate add: PASSWORD_REQUIRED opens the password field; a wrong password clears and marks it', async ({ page }) => {
    let setupAttempts = 0;
    await gateAdmin(page, {
        totpStatusOverrides: { enforced: true, available: true, passkeyReady: true, passkeyCount: 0, needsPassword: false },
    });
    await page.route('**/api/auth/passkey/setup', (route) => {
        setupAttempts += 1;
        return route.fulfill({
            json: setupAttempts === 1 ? PASSKEY_PASSWORD_REQUIRED_400.json : PASSKEY_WRONG_PASSWORD_400.json,
            status: 400,
        });
    });
    await page.goto('/gate');
    await page.getByRole('button', { name: 'Add passkey', exact: true }).click();

    await expect(page.getByLabel(/^Password/)).toHaveCount(0);
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    // The server asked for a password proof: the field opens with its prompt.
    const password = page.getByLabel(/^Password/);
    await expect(password).toBeVisible();
    await expect(page.getByText('To confirm it’s you, enter your sign-in password.')).toBeVisible();
    await password.fill('wrong-pw');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect.poll(() => setupAttempts).toBe(2);
    await expect(page.getByText('Wrong password.')).toBeVisible();
    await expect(password).toHaveValue('');
    await expect(page.getByLabel('Name')).toHaveValue('Passkey 1');
});

test('gate add: wrong password from the start is reported in place', async ({ page }) => {
    await gateAdmin(page, {
        totpStatusOverrides: { enforced: true, available: true, passkeyReady: true, passkeyCount: 0, needsPassword: true },
    });
    // A 400 with the error envelope is what the server sends for a refused proof.
    await page.route('**/api/auth/passkey/setup', (route) => route.fulfill(PASSKEY_WRONG_PASSWORD_400));
    await page.goto('/gate');
    await page.getByRole('button', { name: 'Add passkey', exact: true }).click();

    const password = page.getByLabel(/^Password/);
    await expect(password).toBeVisible();
    await expect(page.getByText('To confirm it’s you, enter your sign-in password.')).toBeVisible();
    await password.fill('wrong-pw');
    await page.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(page.getByText('Wrong password.')).toBeVisible();
    await expect(password).toHaveValue('');
});

// ------------------------------------------------ existing account re-consent

test('an existing account signs in with a passkey and confirms the new notice before continuing', async ({ page }) => {
    const consentBodies = [];
    await anonymousVisitor(page, { browser: { form: 'button' } });
    await page.route('**/api/auth/passkey/login', (route) =>
        route.fulfill({ json: meResponse({ pending: ['privacy_consent'] }) }));
    await page.route('**/api/privacy/notices/current**', (route) => route.fulfill({ json: noticePayload() }));
    await page.route('**/api/privacy/consent/accept', (route) => {
        consentBodies.push(route.request().postDataJSON());
        return route.fulfill({
            json: { success: true, data: { version: NOTICE_VERSION, consentedAt: 1, pending: [] } },
        });
    });

    await page.goto('/login?next=%2Fgallery');
    await page.getByRole('button', { name: SIGN_IN_PASSKEY, exact: true }).click();

    await expect(page).toHaveURL(/\/gate\?next=%2Fgallery$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Please read and confirm the Privacy Notice' })).toBeVisible();
    await expect(page.getByText(`Version ${NOTICE_VERSION}`, { exact: true })).toBeVisible();
    await expect(page.getByText('What this service collects and why.')).toBeVisible();
    const accept = page.getByRole('button', { name: 'I have read and agree' });
    await expect(accept).toBeEnabled();
    await accept.click();
    expect(consentBodies).toEqual([{ version: NOTICE_VERSION }]);
    await expect(page).toHaveURL(/\/gallery$/);
});

// ------------------------------------------------ settings: the passkey card

async function openPasskeySettings(page, {
    browser = { form: 'button', createBehaviour: 'success' },
    installCredentials = true,
    role = 'user',
    status = {},
    list = PASSKEY_LIST,
} = {}) {
    await useLanguage(page);
    await mockBaseApi(page);
    if (installCredentials) {
        await mockPasskeyCredentials(page, browser);
    }
    await page.route('**/api/auth/me', (route) => route.fulfill({ json: meResponse({ role }) }));
    const initialPasskeyCount = Array.isArray(list?.data?.passkeys) ? list.data.passkeys.length : 0;
    await page.route('**/api/auth/totp/status', (route) => route.fulfill({
        json: totpStatus({ passkeyReady: true, passkeyCount: initialPasskeyCount, ...status }),
    }));
    let listResponse = list;
    let listRequests = 0;
    await page.route('**/api/auth/passkey/list', (route) => {
        listRequests += 1;
        return route.fulfill({ json: listResponse });
    });
    let setupResponse = { json: PASSKEY_SETUP_OPTIONS };
    const setupBodies = [];
    await page.route('**/api/auth/passkey/setup', (route) => {
        setupBodies.push(route.request().postDataJSON());
        return route.fulfill(setupResponse);
    });
    let confirmResponse = { json: PASSKEY_LIST };
    const confirmBodies = [];
    await page.route('**/api/auth/passkey/confirm', (route) => {
        confirmBodies.push(route.request().postDataJSON());
        return route.fulfill(confirmResponse);
    });
    let renameResponse = { json: PASSKEY_LIST };
    const renameBodies = [];
    await page.route('**/api/auth/passkey/rename', (route) => {
        renameBodies.push(route.request().postDataJSON());
        return route.fulfill(renameResponse);
    });
    let removeResponse = { json: PASSKEY_LIST };
    const removeBodies = [];
    await page.route('**/api/auth/passkey/remove', (route) => {
        removeBodies.push(route.request().postDataJSON());
        return route.fulfill(removeResponse);
    });
    await page.goto('/settings/account');
    await expect(page.getByRole('heading', { level: 2, name: 'Account and security' })).toBeVisible();
    return {
        setupBodies,
        confirmBodies,
        renameBodies,
        removeBodies,
        listRequests: () => listRequests,
        setList: (next) => { listResponse = next; },
        setSetupResult: (next) => { setupResponse = next; },
        setConfirmResult: (next) => { confirmResponse = next; },
        setRenameResult: (next) => { renameResponse = next; },
        setRemoveResult: (next) => { removeResponse = next; },
    };
}

const passkeyCard = (page) => page.locator('.MuiCard-root')
    .filter({ has: page.getByText('Passkeys', { exact: true }) });
const passkeyRow = (page, name) => passkeyCard(page).locator('li').filter({ hasText: name });

test('settings passkey card: when the server has passkeys off it explains why, offers no button and reads no list', async ({ page }) => {
    const ctx = await openPasskeySettings(page, {
        status: { passkeyReady: false, passkeyCount: 0 },
        list: PASSKEY_EMPTY,
    });
    const card = passkeyCard(page);
    await expect(card.getByText('Sign in with a fingerprint, your face or a device PIN instead of a password. Up to 5 per account.')).toBeVisible();
    await expect(card.getByText('Passkeys aren’t available on this site yet: the site has to be reached by a domain name over HTTPS first. Passkeys already added are kept.')).toBeVisible();
    await expect(card.getByRole('button')).toHaveCount(0);
    expect(ctx.listRequests()).toBe(0);
});

test('settings passkey card: an unsupported browser replaces the Add button but keeps rename and remove', async ({ page }) => {
    await openPasskeySettings(page, { browser: { form: 'unsupported' } });
    const card = passkeyCard(page);
    await expect(card.getByText('This browser doesn’t support passkeys. To add one, use a browser that does.')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Add passkey', exact: true })).toHaveCount(0);
    await expect(card.getByRole('button', { name: 'Rename', exact: true })).toHaveCount(2);
    await expect(card.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(2);
});

test('settings passkey card: empty state, then adding a passkey closes the dialog, says so and shows the new row', async ({ page }) => {
    const ctx = await openPasskeySettings(page, { list: PASSKEY_EMPTY });
    const newItem = passkeyItem({
        id: 'Y3JlZC1uZXc',
        name: 'My phone',
        addedAt: Date.UTC(2026, 11, 26, 10, 0, 0),
        lastUsedAt: null,
    });
    ctx.setConfirmResult({ json: passkeyList([newItem]) });

    const card = passkeyCard(page);
    await expect(card.getByText('No passkeys yet.')).toBeVisible();
    await expect(card.getByText('Passkeys work only on the site address they were added on. If the site changes its address, they must be added again.')).toBeVisible();

    await card.getByRole('button', { name: 'Add passkey', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Name')).toHaveValue('Passkey 1');
    await expect(dialog.getByLabel(/^Password/)).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect.poll(() => ctx.setupBodies).toEqual([{ name: 'Passkey 1' }]);
    await expect.poll(() => ctx.confirmBodies).toEqual([{
        name: 'Passkey 1',
        registration: PASSKEY_REGISTRATION,
    }]);
    const calls = await passkeyCalls(page);
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
        method: 'create',
        challenge: PASSKEY_CHALLENGE,
        rpId: 'debatetimer.tonyxyz.com',
        userVerification: 'required',
        residentKey: 'required',
        excludeCredentials: [],
    });

    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Passkey added', { exact: true })).toBeVisible();
    await expect(card.getByText('1 of 5 added')).toBeVisible();
    await expect(passkeyRow(page, 'My phone')).toBeVisible();
    await expect(passkeyRow(page, 'My phone').getByText(/^Added /)).toBeVisible();
    await expect(passkeyRow(page, 'My phone').getByText('Not used yet')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Add passkey', exact: true })).toBeVisible();
});

test('settings passkey card: the waiting face shows Cancel (focused) and cancelling aborts the browser call, keeping the form', async ({ page }) => {
    const ctx = await openPasskeySettings(page, {
        list: PASSKEY_EMPTY,
        browser: { form: 'button', createBehaviour: 'hang' },
    });
    const card = passkeyCard(page);
    await card.getByRole('button', { name: 'Add passkey', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await dialog.getByLabel('Name').fill('Office key');
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();

    const status = dialog.getByRole('status');
    await expect(status).toBeVisible();
    await expect(status.getByText('Your browser will ask you to create a passkey with a fingerprint, your face or a device PIN.')).toBeVisible();
    const cancel = status.getByRole('button', { name: 'Cancel', exact: true });
    await expect(cancel).toBeFocused();
    await cancel.click();

    await expect(dialog.getByRole('status')).toHaveCount(0);
    await expect(dialog.getByLabel('Name')).toHaveValue('Office key');
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    await expect.poll(async () => (await passkeyCalls(page))[0]?.aborted).toBe(true);
    expect(ctx.confirmBodies).toEqual([]);

    await dialog.getByRole('button', { name: 'Cancel', exact: true }).last().click();
    await expect(dialog).toHaveCount(0);
});

test('settings passkey card: cancelling in the browser dialog returns to the form without an error', async ({ page }) => {
    const ctx = await openPasskeySettings(page, {
        list: PASSKEY_EMPTY,
        browser: { form: 'button', createBehaviour: 'cancel' },
    });
    const card = passkeyCard(page);
    await card.getByRole('button', { name: 'Add passkey', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(dialog.getByLabel('Name')).toHaveValue('Passkey 1');
    await expect(dialog.getByRole('button', { name: 'Continue', exact: true })).toBeVisible();
    await expect(dialog.getByRole('alert')).toHaveCount(0);
    expect(ctx.confirmBodies).toEqual([]);
});

test('settings passkey card: an already-added passkey says so and offers only Close', async ({ page }) => {
    const ctx = await openPasskeySettings(page, { list: PASSKEY_EMPTY });
    ctx.setConfirmResult(PASSKEY_TAKEN_400);
    const card = passkeyCard(page);
    await card.getByRole('button', { name: 'Add passkey', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(dialog.getByText('This passkey has already been added. You can sign in with it directly.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Try again', exact: true })).toHaveCount(0);
    const close = dialog.getByRole('button', { name: 'Close', exact: true });
    await expect(close).toBeVisible();
    await close.click();
    await expect(dialog).toHaveCount(0);
    await expect(card.getByText('No passkeys yet.')).toBeVisible();
});

test('settings passkey card: verification failure and an expired challenge each say what to do next', async ({ page }) => {
    const ctx = await openPasskeySettings(page, { list: PASSKEY_EMPTY });
    const card = passkeyCard(page);
    const add = card.getByRole('button', { name: 'Add passkey', exact: true });

    ctx.setConfirmResult(PASSKEY_VERIFICATION_FAILED_400);
    await add.click();
    let dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(dialog.getByText('Adding didn’t complete. Try again, or use another device.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(dialog.getByLabel('Name')).toHaveValue('Passkey 1');

    ctx.setConfirmResult(PASSKEY_CHALLENGE_400);
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(dialog.getByText('Adding timed out. Start again.')).toBeVisible();
    await expect(dialog.getByLabel('Name')).toHaveValue('Passkey 1');
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).last().click();
    await expect(dialog).toHaveCount(0);
});

test('settings passkey card: a wrong page address is named beside the failure; a 503 turns the card unavailable', async ({ page }) => {
    const ctx = await openPasskeySettings(page, {
        list: PASSKEY_EMPTY,
        browser: { form: 'button', createBehaviour: 'security' },
    });
    const card = passkeyCard(page);
    await card.getByRole('button', { name: 'Add passkey', exact: true }).click();
    let dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(dialog.getByText('Adding didn’t complete. Try again, or use another device. Passkeys don’t work at this address. Use the site’s main address, or sign in with your password.')).toBeVisible();
    await dialog.getByRole('button', { name: 'Cancel', exact: true }).last().click();
    await expect(dialog).toHaveCount(0);

    ctx.setSetupResult(PASSKEY_UNAVAILABLE_503);
    await card.getByRole('button', { name: 'Add passkey', exact: true }).click();
    dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(card.getByText('Passkeys aren’t available on this site yet: the site has to be reached by a domain name over HTTPS first. Passkeys already added are kept.')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Add passkey', exact: true })).toHaveCount(0);
});

test('settings passkey card: InvalidStateError from the browser is reported as already added', async ({ page }) => {
    await openPasskeySettings(page, {
        list: PASSKEY_EMPTY,
        browser: { form: 'button', createBehaviour: 'invalidState' },
    });
    const card = passkeyCard(page);
    await card.getByRole('button', { name: 'Add passkey', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect(dialog.getByText('This passkey has already been added. You can sign in with it directly.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Close', exact: true })).toBeVisible();
});

test('settings passkey card: an old sign-in asks for the password before adding; a wrong one is said in the form', async ({ page }) => {
    const ctx = await openPasskeySettings(page, {
        list: PASSKEY_EMPTY,
        status: { needsPassword: true },
    });
    ctx.setSetupResult(PASSKEY_WRONG_PASSWORD_400);
    const card = passkeyCard(page);
    await card.getByRole('button', { name: 'Add passkey', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add passkey' });

    await expect(dialog.getByText('To confirm it’s you, enter your sign-in password.')).toBeVisible();
    const password = dialog.getByLabel(/^Password/);
    await expect(password).toBeVisible();
    const submit = dialog.getByRole('button', { name: 'Continue', exact: true });
    await expect(submit).toBeDisabled();
    await password.fill('wrong-pw');
    await expect(dialog.getByLabel('Name')).toHaveValue('Passkey 1');
    await submit.click();

    await expect.poll(() => ctx.setupBodies).toEqual([{ name: 'Passkey 1', password: 'wrong-pw' }]);
    await expect(dialog.getByText('Wrong password.')).toBeVisible();
    await expect(password).toHaveValue('');
    await expect(dialog.getByLabel('Name')).toHaveValue('Passkey 1');

    ctx.setSetupResult({ json: PASSKEY_SETUP_OPTIONS });
    await password.fill('right-pw');
    await submit.click();
    await expect.poll(() => ctx.setupBodies).toEqual([
        { name: 'Passkey 1', password: 'wrong-pw' },
        { name: 'Passkey 1', password: 'right-pw' },
    ]);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Passkey added', { exact: true })).toBeVisible();
});

test('settings passkey card: a PASSWORD_REQUIRED answer opens the password field instead of failing', async ({ page }) => {
    const ctx = await openPasskeySettings(page, { list: PASSKEY_EMPTY });
    ctx.setSetupResult(PASSKEY_PASSWORD_REQUIRED_400);
    const card = passkeyCard(page);
    await card.getByRole('button', { name: 'Add passkey', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await expect(dialog.getByLabel(/^Password/)).toHaveCount(0);
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();

    const password = dialog.getByLabel(/^Password/);
    await expect(password).toBeVisible();
    await expect(dialog.getByText('To confirm it’s you, enter your sign-in password.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Continue', exact: true })).toBeDisabled();

    ctx.setSetupResult({ json: PASSKEY_SETUP_OPTIONS });
    await password.fill('s3cret-pw');
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();
    await expect.poll(() => ctx.setupBodies).toEqual([
        { name: 'Passkey 1' },
        { name: 'Passkey 1', password: 's3cret-pw' },
    ]);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Passkey added', { exact: true })).toBeVisible();
});

test('settings passkey card: at the limit there is no Add button, only the limit sentence', async ({ page }) => {
    await openPasskeySettings(page, {
        list: PASSKEY_FULL,
        status: { passkeyCount: 5 },
    });
    const card = passkeyCard(page);
    await expect(card.getByText('5 of 5 added')).toBeVisible();
    await expect(card.getByText('Limit reached (5). Remove one before adding another.')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Add passkey', exact: true })).toHaveCount(0);
});

test('settings passkey card: reaching the limit while adding closes the dialog and re-reads the list', async ({ page }) => {
    const ctx = await openPasskeySettings(page, { list: PASSKEY_LIST });
    const card = passkeyCard(page);
    const add = card.getByRole('button', { name: 'Add passkey', exact: true });
    await expect(add).toBeVisible();
    await add.click();
    const dialog = page.getByRole('dialog', { name: 'Add passkey' });
    await expect(dialog).toBeVisible();
    ctx.setConfirmResult(PASSKEY_LIMIT_REACHED_400);
    ctx.setList(PASSKEY_FULL);
    await dialog.getByRole('button', { name: 'Continue', exact: true }).click();

    await expect(dialog).toHaveCount(0);
    await expect(card.getByText('Limit reached (5). Remove one before adding another.')).toBeVisible();
    await expect(card.getByText('5 of 5 added')).toBeVisible();
    await expect.poll(() => ctx.listRequests()).toBe(2);
});

test('settings passkey card: renaming a passkey saves the new name and says so', async ({ page }) => {
    const ctx = await openPasskeySettings(page, { list: PASSKEY_LIST });
    ctx.setRenameResult({
        json: passkeyList([
            passkeyItem({ name: 'Work laptop' }),
            PASSKEY_LIST.data.passkeys[1],
        ]),
    });
    const card = passkeyCard(page);
    const row = passkeyRow(page, '我的手机');
    await row.getByRole('button', { name: 'Rename', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename passkey' });
    const field = dialog.getByLabel('Name');
    await expect(field).toHaveValue('我的手机');

    await field.fill('   ');
    await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await field.fill('Work laptop');
    await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeEnabled();
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();

    await expect.poll(() => ctx.renameBodies).toEqual([{ id: PASSKEY_CREDENTIAL_IDS[0], name: 'Work laptop' }]);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Name updated', { exact: true })).toBeVisible();
    await expect(card.getByText('Work laptop')).toBeVisible();
    await expect(card.getByText('我的手机')).toHaveCount(0);
});

test('settings passkey card: rename refusals stay in the dialog; a missing passkey closes it and refreshes the list', async ({ page }) => {
    const ctx = await openPasskeySettings(page, { list: PASSKEY_LIST });
    ctx.setRenameResult(PASSKEY_NAME_INVALID_400);
    const card = passkeyCard(page);
    await passkeyRow(page, '我的手机').getByRole('button', { name: 'Rename', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Rename passkey' });
    await dialog.getByLabel('Name').fill('Valid name');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByText('The name must be 1–64 characters on one line.')).toBeVisible();
    await expect(dialog).toBeVisible();

    ctx.setRenameResult(PASSKEY_NOT_FOUND_404);
    ctx.setList(passkeyList([PASSKEY_LIST.data.passkeys[1]]));
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('That passkey is no longer there. The list has been refreshed.')).toBeVisible();
    await expect(card.getByText('我的手机')).toHaveCount(0);
    await expect(card.getByText('笔记本')).toBeVisible();
});

test('settings passkey card: removing asks to confirm, then always asks for the password, and refreshes the list', async ({ page }) => {
    const ctx = await openPasskeySettings(page, { list: PASSKEY_LIST });
    ctx.setRemoveResult({ json: passkeyList([PASSKEY_LIST.data.passkeys[1]]) });
    const card = passkeyCard(page);
    const row = passkeyRow(page, '我的手机');
    const remove = row.getByRole('button', { name: 'Remove', exact: true });

    await remove.click();
    const confirmation = page.getByRole('dialog', { name: 'Please confirm' });
    await expect(confirmation.getByText('After you remove “我的手机”, it can no longer sign in to this site. Your password and other passkeys are not affected.')).toBeVisible();
    await confirmation.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(confirmation).toHaveCount(0);
    expect(ctx.removeBodies).toEqual([]);

    await remove.click();
    await page.getByRole('dialog', { name: 'Please confirm' }).getByRole('button', { name: 'Confirm', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Remove passkey' });
    await expect(dialog.getByText('To confirm it’s you, enter your sign-in password.')).toBeVisible();
    const submit = dialog.getByRole('button', { name: 'Remove', exact: true });
    await expect(submit).toBeDisabled();
    await dialog.getByLabel(/^Password/).fill('right-pw');
    await submit.click();

    await expect.poll(() => ctx.removeBodies).toEqual([{ id: PASSKEY_CREDENTIAL_IDS[0], password: 'right-pw' }]);
    await expect(dialog).toHaveCount(0);
    await expect(page.getByText('Passkey removed', { exact: true })).toBeVisible();
    await expect(card.getByText('1 of 5 added')).toBeVisible();
    await expect(card.getByText('我的手机')).toHaveCount(0);
});

test('settings passkey card: a wrong remove password is marked in place; PASSKEY_LAST_METHOD explains itself', async ({ page }) => {
    const ctx = await openPasskeySettings(page, { list: PASSKEY_LIST });
    ctx.setRemoveResult(PASSKEY_WRONG_PASSWORD_400);
    const row = passkeyRow(page, '我的手机');
    await row.getByRole('button', { name: 'Remove', exact: true }).click();
    await page.getByRole('dialog', { name: 'Please confirm' }).getByRole('button', { name: 'Confirm', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Remove passkey' });
    const password = dialog.getByLabel(/^Password/);
    await password.fill('wrong-pw');
    await dialog.getByRole('button', { name: 'Remove', exact: true }).click();

    await expect(dialog.getByText('Wrong password.')).toBeVisible();
    await expect(password).toHaveValue('');
    expect(ctx.removeBodies).toEqual([{ id: PASSKEY_CREDENTIAL_IDS[0], password: 'wrong-pw' }]);

    ctx.setRemoveResult(PASSKEY_LAST_METHOD_403);
    await password.fill('right-pw');
    await dialog.getByRole('button', { name: 'Remove', exact: true }).click();
    await expect(dialog.getByText('An administrator account must keep at least one verification method. Turn on an authenticator app, or add another passkey, before removing this one.')).toBeVisible();
    await expect(dialog).toBeVisible();
    expect(ctx.removeBodies).toHaveLength(2);
});

test('settings passkey card: an administrator without an authenticator app keeps the last passkey', async ({ page }) => {
    await openPasskeySettings(page, {
        role: 'admin',
        status: { enforced: true, enabled: false, passkeyCount: 1 },
        list: passkeyList([passkeyItem({ name: 'Only key', lastUsedAt: null })]),
    });
    const card = passkeyCard(page);
    await expect(card.getByText('Only key')).toBeVisible();
    await expect(card.getByRole('button', { name: 'Rename', exact: true })).toBeVisible();
    await expect(card.getByRole('button', { name: 'Remove', exact: true })).toHaveCount(0);
    await expect(card.getByText('An administrator account must keep at least one verification method. Turn on an authenticator app, or add another passkey, before removing this one.')).toBeVisible();
});

test('settings: my sign-in history shows the passkey events, paths and the "With a passkey" line', async ({ page }) => {
    await openPasskeySettings(page, { list: PASSKEY_LIST });
    await page.route('**/api/audit/logins/list**', (route) => route.fulfill({
        json: auditPage([
            loginItem({ n: 6, type: 'passkey_login_succeeded', detail: { path: 'passwordless' } }),
            loginItem({ n: 5, type: 'passkey_login_succeeded', detail: { path: 'second_factor' } }),
            loginItem({ n: 4, type: 'login_succeeded', detail: { method: 'passkey' } }),
            loginItem({
                n: 3, type: 'passkey_login_failed', result: 'failure', ip: '198.51.100.*',
                detail: { reason: 'counter_regression' },
            }),
            loginItem({ n: 2, type: 'passkey_added', detail: { remaining: 2 } }),
            loginItem({ n: 1, type: 'passkey_removed', detail: { remaining: 1 } }),
        ]),
    }));
    await page.reload();
    await expect(page.getByRole('heading', { level: 2, name: 'Account and security' })).toBeVisible();

    const history = page.locator('.MuiCard-root')
        .filter({ has: page.getByText('My sign-in history', { exact: true }) });
    const rows = history.getByRole('row');
    await expect(rows.nth(1)).toContainText('Signed in with a passkey');
    await expect(rows.nth(1)).toContainText('Without a password');
    await expect(rows.nth(2)).toContainText('The step after the password');
    await expect(rows.nth(3)).toContainText('Signed in');
    await expect(rows.nth(3)).toContainText('With a passkey');
    await expect(rows.nth(4)).toContainText('Passkey sign-in failed');
    await expect(rows.nth(4)).toContainText('Passkey may be cloned; sign-in refused');
    await expect(rows.nth(5)).toContainText('Passkey added');
    await expect(rows.nth(6)).toContainText('Passkey removed');
});

test('password reset (D330): the new password signs in and every passkey is gone; the authenticator stays bound', async ({ page }) => {
    await useLanguage(page);
    await mockBaseApi(page);
    await mockPasskeyCredentials(page, { form: 'button' });

    // The mocks mirror the server after D330: completing the reset clears that
    // account's passkeys, while the authenticator binding stays as it was.
    let resetDone = false;
    let signedIn = false;
    const resetBodies = [];
    const loginBodies = [];
    const verifyBodies = [];
    let listRequests = 0;

    await page.route('**/api/auth/status', (route) =>
        route.fulfill({ json: authStatus({ passkeyReady: true }) }));
    await page.route('**/api/auth/me', (route) =>
        route.fulfill({ json: signedIn ? meResponse({ pending: [] }) : ANONYMOUS_ME }));
    await page.route('**/api/auth/password/reset', (route) => {
        resetBodies.push(route.request().postDataJSON());
        resetDone = true;
        return route.fulfill({ json: PASSWORD_RESET_DONE });
    });
    await page.route('**/api/auth/login', (route) => {
        loginBodies.push(route.request().postDataJSON());
        return route.fulfill({
            json: {
                success: true,
                data: { ...TOTP_REQUIRED.data, passkeyCount: 0 },
            },
        });
    });
    await page.route('**/api/auth/totp/verify', (route) => {
        verifyBodies.push(route.request().postDataJSON());
        signedIn = true;
        return route.fulfill({ json: meResponse({ pending: [] }) });
    });
    await page.route('**/api/auth/totp/status', (route) => route.fulfill({
        json: totpStatus({ enabled: true, passkeyReady: true, passkeyCount: 0, recoveryCodesRemaining: 9 }),
    }));
    await page.route('**/api/auth/passkey/list', (route) => {
        listRequests += 1;
        return route.fulfill({ json: resetDone ? PASSKEY_EMPTY : PASSKEY_LIST });
    });

    // Finish the reset through the one-time link.
    await page.goto(`/reset-password?token=${RESET_TOKEN}`);
    await expect(page.getByRole('heading', { level: 1, name: 'Set a new password' })).toBeVisible();
    await page.getByRole('textbox', { name: 'New password', exact: true }).fill('brand new secret');
    await page.getByRole('textbox', { name: 'Confirm new password', exact: true }).fill('brand new secret');
    await page.getByRole('button', { name: 'Reset password', exact: true }).click();
    await expect.poll(() => resetBodies).toEqual([{ token: RESET_TOKEN, password: 'brand new secret' }]);
    await expect(page.getByText('Your password has been reset. You can now sign in with your new password.')).toBeVisible();
    await expect(page.getByText(/If your account uses two-step verification/)).toBeVisible();
    await page.getByRole('button', { name: 'Go to sign-in' }).click();
    await expect(page).toHaveURL(/\/login$/);

    // The new password works; the untouched authenticator still asks for a
    // code, and no passkey option is offered because none remain.
    await fillCredentials(page, 'alice', 'brand new secret');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Two-step verification' })).toBeVisible();
    expect(loginBodies).toEqual([{ username: 'alice', password: 'brand new secret' }]);
    await expect(page.getByRole('button', { name: 'Use a passkey', exact: true })).toHaveCount(0);
    await page.getByLabel('Code', { exact: true }).fill('123456');
    await page.getByRole('button', { name: 'Verify and sign in' }).click();
    await expect.poll(() => verifyBodies).toEqual([{ ticket: 'e2eticket01', code: '123456' }]);

    // Settings: the passkey card is empty and the old passkeys are gone; the
    // two-step card still shows the authenticator binding as on.
    await page.goto('/settings/account');
    const passkeys = passkeyCard(page);
    await expect(passkeys.getByText('No passkeys yet.')).toBeVisible();
    await expect(passkeys.getByText('我的手机')).toHaveCount(0);
    await expect(passkeys.getByText('笔记本')).toHaveCount(0);
    await expect(passkeys.getByRole('button', { name: 'Add passkey', exact: true })).toBeVisible();
    expect(listRequests).toBe(1);

    const totp = page.locator('.MuiCard-root')
        .filter({ has: page.getByText('Two-step verification', { exact: true }) });
    await expect(totp.getByText('On', { exact: true })).toBeVisible();
    await expect(totp.getByText('9 recovery codes left')).toBeVisible();
    await expect(totp.getByRole('button', { name: 'Rebind authenticator' })).toBeVisible();
});
