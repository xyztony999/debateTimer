import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Checkbox from '@mui/material/Checkbox';
import FormControlLabel from '@mui/material/FormControlLabel';
import LinearProgress from '@mui/material/LinearProgress';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AuthShell from './components/AuthShell';
import { useAuth } from './context/AuthContext';
import { useFeedback } from './context/FeedbackContext';
import { registerCopyKeys } from './utils/authCopy';
import { hasPendingGates, isTotpRequired, noticeLanguage, splitConsentLabel } from './utils/authFlow';
import { safeNextPath } from './utils/safeNextPath';
import {
    hasPasskeySupport,
    isConditionalMediationAvailable,
} from './utils/webauthn';
import { NOTICE_STATUS, usePrivacyNotice } from './components/account/usePrivacyNotice';

// Only downloaded when needed (R20 §9.6): the notice dialog when it is first
// opened, the second-factor step when the password step asks for it, the
// passkey entry only when the server and browser both support it (R27).
const PrivacyNoticeDialog = lazy(() => import('./components/account/PrivacyNoticeDialog'));
const TotpStep = lazy(() => import('./components/account/TotpStep'));
const PasskeyEntry = lazy(() => import('./components/account/PasskeyEntry'));

const STEP = Object.freeze({ CREDENTIALS: 'credentials', TOTP: 'totp' });
const BASE = import.meta.env.BASE_URL || '/';

export default function LoginPage() {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();
    const { user, loading, status, login, register, markPasskeyUnavailable } = useAuth();
    const { notify } = useFeedback();
    const [searchParams] = useSearchParams();
    const nextParam = searchParams.get('next');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    // The optional sign-up email (R24 FX-52a): only on the register form and
    // only while the server can deliver mail; leaving it out keeps the
    // request exactly as it has always been.
    const [email, setEmail] = useState('');
    const [error, setError] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [mode, setMode] = useState('login');

    // Second-factor step: `ticket` proves the password step (server memory
    // only); it lives here, never in storage or the URL. `passkeyCount` comes
    // from the same LOGIN answer and decides whether that step offers a
    // passkey instead of the code (FX-100).
    const [step, setStep] = useState(STEP.CREDENTIALS);
    const [ticket, setTicket] = useState(null);
    const [totpPasskeyCount, setTotpPasskeyCount] = useState(0);

    // Passkey sign-in entry (R27 FX-088~096): rendered only when the server
    // reports passkeys ready, the browser can do WebAuthn, and the login form
    // is on screen. Otherwise nothing is rendered and the form is unchanged.
    const [autofillSupported, setAutofillSupported] = useState(false);
    const [passkeyUnavailableNotice, setPasskeyUnavailableNotice] = useState(false);
    const [conditionalAbortToken, setConditionalAbortToken] = useState(0);
    const passkeyEligible = mode === 'login'
        && step === STEP.CREDENTIALS
        && status.passkeyReady === true
        && hasPasskeySupport();

    useEffect(() => {
        let alive = true;
        if (!passkeyEligible) {
            setAutofillSupported(false);
            return undefined;
        }
        isConditionalMediationAvailable().then((available) => {
            if (alive) {
                setAutofillSupported(available);
            }
        });
        return () => {
            alive = false;
        };
    }, [passkeyEligible]);

    const handlePasskeyUnavailable = useCallback(() => {
        markPasskeyUnavailable();
        setPasskeyUnavailableNotice(true);
    }, [markPasskeyUnavailable]);

    const clearPasskeyUnavailableNotice = () => {
        if (passkeyUnavailableNotice) {
            setPasskeyUnavailableNotice(false);
        }
    };

    // Privacy notice (R20 D50): shown before the form, consented to on sign-up.
    const [noticeOpen, setNoticeOpen] = useState(false);
    const [noticeDialogNeeded, setNoticeDialogNeeded] = useState(false);
    const [agreed, setAgreed] = useState(false);
    const [noticeUpdated, setNoticeUpdated] = useState(false);
    const {
        status: noticeStatus,
        notice,
        load: loadNotice,
        open: openNotice,
    } = usePrivacyNotice();

    useEffect(() => {
        if (status.registrationOpen && !status.hasUsers) {
            setMode('register');
        }
    }, [status.registrationOpen, status.hasUsers]);

    // Sign-up cannot accept consent before the notice is on screen, so the
    // text is fetched as soon as the register form appears.
    useEffect(() => {
        if (mode === 'register' && noticeStatus === NOTICE_STATUS.IDLE) {
            loadNotice();
        }
    }, [mode, noticeStatus, loadNotice]);

    // Consent is given to one wording on one form: leaving register mode, or
    // moving between the first-admin and the public sign-up wording, clears it.
    // The optional email belongs to the register form alone, so it leaves too.
    useEffect(() => {
        setAgreed(false);
        setEmail('');
        if (mode !== 'register') {
            setNoticeOpen(false);
        }
    }, [mode, status.hasUsers]);

    if (!loading && user) {
        // Still owing a step (privacy notice, mandatory two-step setup): the
        // gate page takes over, with the same destination for afterwards.
        if (hasPendingGates(user)) {
            return <Navigate to={`/gate?next=${encodeURIComponent(nextParam ?? '')}`} replace />;
        }
        return <Navigate to={safeNextPath(nextParam, BASE)} replace />;
    }

    const submittingDisabled = submitting
        || (mode === 'register' && (!agreed || noticeStatus !== NOTICE_STATUS.READY));

    const showNotice = () => {
        setNoticeDialogNeeded(true);
        setNoticeOpen(true);
        openNotice();
    };

    const submit = async (event) => {
        event.preventDefault();
        if (submittingDisabled) {
            return;
        }
        clearPasskeyUnavailableNotice();
        if (mode === 'login') {
            // FX-096: submitting the password form aborts a pending
            // conditional passkey request.
            setConditionalAbortToken((count) => count + 1);
        }
        setError('');
        setNoticeUpdated(false);
        setSubmitting(true);
        try {
            if (mode === 'register') {
                const trimmedEmail = email.trim();
                // The smallest shape check; the format rules are the server's
                // and its 400 EMAIL_FORMAT answer has its own wording (FX-52c).
                if (trimmedEmail && !trimmedEmail.includes('@')) {
                    setError(t('auth.emailFormatError'));
                    return;
                }
                const result = await register(username.trim(), password, {
                    agree: true,
                    privacyVersion: notice?.version ?? '',
                }, { email: trimmedEmail, ...(trimmedEmail ? { lng: noticeLanguage(i18n.language) } : {}) });
                if (result.success) {
                    if (trimmedEmail) {
                        // The mail goes out after the response; the sentence
                        // rides the toast to wherever the sign-up lands (FX-52f).
                        notify(t('auth.emailSentHint', { email: trimmedEmail }), { severity: 'success' });
                    }
                    return;
                }
                if (result.status === 400 && result.code === 'EMAIL_FORMAT') {
                    setError(t('auth.emailFormatError'));
                    return;
                }
                if (result.status === 409 && result.code === 'EMAIL_TAKEN') {
                    // Both ways out are in the sentence: another address, or
                    // leave the field empty and sign up without one (FX-52e).
                    setError(t('auth.emailTakenError'));
                    return;
                }
                if (result.status === 409 && result.code === 'PRIVACY_NOTICE_UPDATED') {
                    // The wording changed under the visitor: show the new one
                    // and ask again, consent unchecked.
                    setAgreed(false);
                    setNoticeUpdated(true);
                    setError(t('auth.privacyUpdated'));
                    loadNotice();
                    return;
                }
                setError(result.message || t('auth.failed'));
                return;
            }

            const result = await login(username, password);
            if (result.success) {
                if (isTotpRequired(result.data)) {
                    setTicket(result.data.ticket);
                    setTotpPasskeyCount(
                        Number.isInteger(result.data.passkeyCount) && result.data.passkeyCount > 0
                            ? result.data.passkeyCount
                            : 0,
                    );
                    setPassword('');
                    setStep(STEP.TOTP);
                }
                return;
            }
            setError(result.message || t('auth.failed'));
        } finally {
            setSubmitting(false);
        }
    };

    const backToCredentials = () => {
        setStep(STEP.CREDENTIALS);
        setTicket(null);
        setTotpPasskeyCount(0);
    };

    // The password step's proof ran out (or the server restarted): sign in
    // again from the start; the username is kept, the password was cleared.
    const handleTicketExpired = () => {
        backToCredentials();
        setError(t('auth.totp.expired'));
    };

    // The account hit the passkey attempt limit on the second-factor step;
    // the server voided the ticket, so the visitor starts again from the
    // password step with the same wait sentence as the code step (FX-103).
    const handleTicketTooMany = (minutes) => {
        backToCredentials();
        setError(t('auth.totp.tooMany', { minutes, count: minutes }));
    };

    const registerCopy = registerCopyKeys(status.hasUsers);
    // The words inside the consent sentence that open the notice. They are
    // not the same as the link above the form in every language ("隐私说明"
    // inside the sentence, "查看隐私说明" above it).
    const consent = splitConsentLabel(t('auth.privacyConsent'), t('auth.privacyConsentLink'));

    return (
        <AuthShell maxWidth={420}>
            {step === STEP.TOTP ? (
                <Suspense fallback={<LinearProgress />}>
                    <TotpStep
                        ticket={ticket}
                        passkeyCount={totpPasskeyCount}
                        onBack={backToCredentials}
                        onExpired={handleTicketExpired}
                        onTooMany={handleTicketTooMany}
                    />
                </Suspense>
            ) : (
                <Stack spacing={2.5} component="form" onSubmit={submit}>
                    <Stack spacing={0.75}>
                        <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
                            {mode === 'register' ? t(registerCopy.titleKey) : t('auth.loginTitle')}
                        </Typography>
                        <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                            {mode === 'register' ? t(registerCopy.subtitleKey) : t('auth.loginSubtitle')}
                        </Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                        {t('auth.privacyNoticeLine')}{' '}
                        <Link
                            component="button"
                            type="button"
                            underline="hover"
                            onClick={showNotice}
                            sx={{ fontSize: 'inherit', verticalAlign: 'baseline' }}
                        >
                            {t('auth.privacyNoticeLink')}
                        </Link>
                    </Typography>
                    {error ? (
                        <Alert severity={noticeUpdated ? 'warning' : 'error'}>{error}</Alert>
                    ) : null}
                    <TextField
                        required
                        autoComplete={passkeyEligible && autofillSupported ? 'username webauthn' : 'username'}
                        label={t('auth.username')}
                        value={username}
                        onChange={(e) => {
                            clearPasskeyUnavailableNotice();
                            setUsername(e.target.value);
                        }}
                        helperText={t('auth.usernameHint')}
                    />
                    <TextField
                        required
                        type="password"
                        autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                        label={t('auth.password')}
                        value={password}
                        onChange={(e) => {
                            clearPasskeyUnavailableNotice();
                            setPassword(e.target.value);
                        }}
                        helperText={t('auth.passwordHint')}
                    />
                    {/* The optional sign-up email (R24 FX-52a~52b): register mode
                        only, and only while the server delivers mail — without
                        SMTP the form is exactly what it has always been (D118).
                        Between the password and the consent checkbox, as sited.
                        inputMode rather than type="email": the shared form keeps
                        its native required checks, and the format rules are the
                        server's (the @ pre-check and the inline EMAIL_FORMAT
                        wording have to see the submit — the email card made the
                        same call with noValidate, which this form cannot). */}
                    {mode === 'register' && status.mailReady === true ? (
                        <TextField
                            inputMode="email"
                            autoComplete="email"
                            label={t('auth.emailOptional')}
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            helperText={t('auth.emailHint')}
                        />
                    ) : null}
                    {/* Forgot-password entry (R23 FX-084): sign-in mode only —
                        an account being created cannot be recovered yet. It
                        stays visible without regard to mailReady: a link from
                        an administrator works even without email (FX-086). */}
                    {mode === 'login' ? (
                        <Button
                            type="button"
                            variant="text"
                            size="small"
                            sx={{ alignSelf: 'center' }}
                            onClick={() => navigate('/forgot-password')}
                        >
                            {t('auth.forgotPassword')}
                        </Button>
                    ) : null}
                    {mode === 'register' ? (
                        <Stack spacing={0.5}>
                            <FormControlLabel
                                control={(
                                    <Checkbox
                                        checked={agreed}
                                        disabled={noticeStatus !== NOTICE_STATUS.READY}
                                        onChange={(e) => setAgreed(e.target.checked)}
                                        inputProps={{ 'aria-label': t('auth.privacyConsent') }}
                                    />
                                )}
                                label={(
                                    <Typography variant="body2" component="span">
                                        {consent.before}
                                        {/* 常显下划线 + 主题色（W-7 负责人裁定）：链接在
                                            正文同色的勾选行里要一眼看出可点。 */}
                                        <Link
                                            component="button"
                                            type="button"
                                            underline="always"
                                            color="primary"
                                            onClick={(e) => {
                                                // Inside a <label>: stop the click from also
                                                // toggling the checkbox it labels.
                                                e.preventDefault();
                                                showNotice();
                                            }}
                                        >
                                            {t('auth.privacyConsentLink')}
                                        </Link>
                                        {consent.after}
                                    </Typography>
                                )}
                            />
                            {noticeStatus === NOTICE_STATUS.LOADING ? (
                                <Typography variant="caption" color="text.secondary">
                                    {t('auth.privacyLoading')}
                                </Typography>
                            ) : null}
                            {noticeStatus === NOTICE_STATUS.ERROR ? (
                                <Alert
                                    severity="warning"
                                    action={(
                                        <Button color="inherit" size="small" onClick={loadNotice}>
                                            {t('auth.privacyRetry')}
                                        </Button>
                                    )}
                                >
                                    {t('auth.privacyLoadFailed')}
                                </Alert>
                            ) : null}
                        </Stack>
                    ) : null}
                    <Button
                        type="submit"
                        variant="contained"
                        size="large"
                        disabled={submittingDisabled}
                        sx={{ py: 1.25 }}
                    >
                        {mode === 'register' ? t('auth.register') : t('auth.login')}
                    </Button>
                    {passkeyEligible ? (
                        <Suspense fallback={null}>
                            <PasskeyEntry
                                autofill={autofillSupported}
                                abortToken={conditionalAbortToken}
                                onUnavailable={handlePasskeyUnavailable}
                            />
                        </Suspense>
                    ) : passkeyUnavailableNotice ? (
                        <Alert severity="error">{t('auth.passkey.unavailable')}</Alert>
                    ) : null}
                    {status.registrationOpen && status.hasUsers ? (
                        <Button
                            type="button"
                            variant="text"
                            onClick={() => {
                                clearPasskeyUnavailableNotice();
                                setConditionalAbortToken((count) => count + 1);
                                setError('');
                                setNoticeUpdated(false);
                                setMode((prev) => (prev === 'register' ? 'login' : 'register'));
                            }}
                        >
                            {mode === 'register' ? t('auth.haveAccount') : t('auth.needAccount')}
                        </Button>
                    ) : status.hasUsers && !status.registrationOpen ? (
                        <Typography variant="caption" color="text.secondary" sx={{ textAlign: 'center' }}>
                            {t('auth.registrationClosed')}
                        </Typography>
                    ) : null}
                </Stack>
            )}
            {noticeDialogNeeded ? (
                <Suspense fallback={null}>
                    <PrivacyNoticeDialog
                        open={noticeOpen}
                        onClose={() => setNoticeOpen(false)}
                        status={noticeStatus}
                        notice={notice}
                        onRetry={loadNotice}
                    />
                </Suspense>
            ) : null}
        </AuthShell>
    );
}
