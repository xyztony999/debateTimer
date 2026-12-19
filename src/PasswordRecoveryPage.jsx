import React, { lazy, Suspense, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AuthShell from './components/AuthShell';
import { authService } from './services/authService';
import { NOTICE_STATUS, usePrivacyNotice } from './components/account/usePrivacyNotice';
import { classifyResetRequestFailure, normalizeEmailAddress } from './utils/recovery';
import { noticeLanguage } from './utils/authFlow';

// The notice dialog is the same one the sign-in page opens; it downloads only
// when a visitor asks for it (FX-15 reuses the sign-in page's wording keys).
const PrivacyNoticeDialog = lazy(() => import('./components/account/PrivacyNoticeDialog'));

/**
 * `/forgot-password` (R23, password-recovery PageSpec §5.1) — the public page
 * a visitor lands on from the sign-in form's "Forgot password?" link.
 *
 * Two ways back are described here; only the email one is a form. It renders
 * only when the server says email delivery is configured (STATUS `mailReady`);
 * until that is known — or when it is known to be off — the page keeps the
 * conservative shape: the administrator channel note alone. That note is the
 * path that works everywhere, so the page never blocks on a request (FX-18,
 * FX-19).
 */
export default function PasswordRecoveryPage() {
    const { t, i18n } = useTranslation();
    const navigate = useNavigate();

    // null = not read yet: the form stays hidden until the server says true.
    const [mailReady, setMailReady] = useState(null);
    const [address, setAddress] = useState('');
    const [error, setError] = useState(null); // { severity, text, kind? }
    const [submitting, setSubmitting] = useState(false);
    const [sent, setSent] = useState(false);
    const [locked, setLocked] = useState(false); // rate-limited until "retry"
    const [unavailable, setUnavailable] = useState(false); // 503: form folds away

    const [noticeOpen, setNoticeOpen] = useState(false);
    const [noticeDialogNeeded, setNoticeDialogNeeded] = useState(false);
    const {
        status: noticeStatus,
        notice,
        load: loadNotice,
        open: openNotice,
    } = usePrivacyNotice();

    // One read; a failure is silent because this page's core path — the
    // administrator channel — does not depend on any request (FX-19).
    useEffect(() => {
        let cancelled = false;
        authService.status().then((result) => {
            if (!cancelled && result.success) {
                setMailReady(result.data?.mailReady === true);
            }
        });
        return () => {
            cancelled = true;
        };
    }, []);

    const showForm = mailReady === true && !sent && !unavailable;
    const showSuccess = mailReady === true && sent;

    const showNotice = () => {
        setNoticeDialogNeeded(true);
        setNoticeOpen(true);
        openNotice();
    };

    const submit = async (event) => {
        event.preventDefault();
        if (submitting) {
            return;
        }
        setError(null);
        setSubmitting(true);
        try {
            const result = await authService.requestResetEmail(address, noticeLanguage(i18n.language));
            if (result.success) {
                // The same sentence for a hit, a miss and a delivery failure:
                // no difference ever reaches this page (D94).
                setSent(true);
                return;
            }
            const failure = classifyResetRequestFailure(result);
            if (failure.kind === 'tooMany') {
                setError({ severity: 'warning', text: t('recovery.tooMany', { minutes: failure.minutes }) });
                setLocked(true);
                return;
            }
            if (failure.kind === 'emailInvalid') {
                setError({ severity: 'error', text: t('recovery.emailInvalid'), kind: 'emailInvalid' });
                return;
            }
            if (failure.kind === 'unavailable') {
                // The form folds away: without a mail service there is nothing
                // to submit to; the administrator note above remains (FX-20).
                setUnavailable(true);
                return;
            }
            setError({ severity: 'error', text: failure.message });
        } finally {
            setSubmitting(false);
        }
    };

    // Clears the rate-limit wait; whether the server lets a request through
    // now is its decision (FX-17).
    const retry = () => {
        setError(null);
        setLocked(false);
    };

    return (
        <AuthShell maxWidth={420}>
            <Stack spacing={2.5}>
                <Stack spacing={0.75}>
                    <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
                        {t('recovery.title')}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                        {t('recovery.subtitle')}
                    </Typography>
                </Stack>

                {/* The path that works on every deployment, stated plainly (FX-12). */}
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                    {t('recovery.adminChannel')}
                </Typography>

                {mailReady === true && !sent && unavailable ? (
                    <Alert severity="warning">{t('recovery.emailUnavailable')}</Alert>
                ) : null}

                {showForm ? (
                    // noValidate: the format rule is the server's (FX-14) — a
                    // native bubble would keep 400 EMAIL_FORMAT from ever
                    // reaching the inline wording.
                    <Stack spacing={2} component="form" onSubmit={submit} noValidate>
                        <Typography variant="subtitle2" component="h2">
                            {t('recovery.emailTitle')}
                        </Typography>
                        {error ? <Alert severity={error.severity}>{error.text}</Alert> : null}
                        <TextField
                            required
                            type="email"
                            autoComplete="email"
                            name="email"
                            label={t('recovery.emailLabel')}
                            value={address}
                            onChange={(e) => setAddress(e.target.value)}
                            disabled={locked}
                        />
                        <Button
                            type="submit"
                            variant="contained"
                            size="large"
                            disabled={submitting || locked || !normalizeEmailAddress(address)}
                            sx={{ py: 1.25 }}
                        >
                            {t('recovery.emailSubmit')}
                        </Button>
                        {/* Told before the fact: submitting records the source IP (FX-15). */}
                        <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                            {t('recovery.ipNotice')}{' '}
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
                        {locked ? (
                            <Button variant="outlined" onClick={retry}>
                                {t('common.retry')}
                            </Button>
                        ) : null}
                    </Stack>
                ) : null}

                {showSuccess ? <Alert severity="success">{t('recovery.emailSent')}</Alert> : null}

                <Button
                    type="button"
                    variant="text"
                    color="inherit"
                    onClick={() => navigate('/login')}
                    sx={{ alignSelf: 'center', py: 0.5 }}
                >
                    {t('recovery.backToLogin')}
                </Button>
            </Stack>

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
