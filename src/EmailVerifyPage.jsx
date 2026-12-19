import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import MarkEmailReadOutlinedIcon from '@mui/icons-material/MarkEmailReadOutlined';
import LinkOffOutlinedIcon from '@mui/icons-material/LinkOffOutlined';
import AuthShell from './components/AuthShell';
import { useFeedback } from './context/FeedbackContext';
import { useAuth } from './context/AuthContext';
import { authService } from './services/authService';
import { classifyEmailVerifyFailure, isRecoveryToken } from './utils/recovery';

/**
 * `/verify-email?token=…` (R23, S-01-account PageSpec §5.5) — where the link
 * in the verification email lands. The verify call runs by itself once: the
 * token in the URL proves the inbox, the session proves the account (both
 * are required by the endpoint).
 *
 * The page decides its own session questions: without a session it says so
 * and hands over to the sign-in form with this page as the return address,
 * instead of the axios interceptor doing it (FX-186a). On success the account
 * is re-read so the settings page shows the verified address.
 */
export default function EmailVerifyPage() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token');
    const { user, loading, refresh } = useAuth();
    const { notify } = useFeedback();

    // state: idle → running → done | invalid | taken | failed
    const [state, setState] = useState('idle');
    const [verifiedAddress, setVerifiedAddress] = useState('');
    const [failure, setFailure] = useState(null);
    // StrictMode mounts effects twice: the verify call must run once (FX-20c).
    const ranRef = useRef(false);

    const tokenValid = isRecoveryToken(token);
    const goSettings = () => navigate('/settings');

    useEffect(() => {
        if (ranRef.current || !tokenValid || loading || !user) {
            return;
        }
        ranRef.current = true;
        setState('running');
        (async () => {
            const result = await authService.verifyEmail(token);
            if (result.success) {
                setVerifiedAddress(String(result.data?.email ?? ''));
                setState('done');
                notify(t('account.email.bindDone'), { severity: 'success' });
                refresh();
                return;
            }
            const classified = classifyEmailVerifyFailure(result);
            if (classified.kind === 'invalidLink') {
                setState('invalid');
                return;
            }
            if (classified.kind === 'taken') {
                setState('taken');
                return;
            }
            setFailure(classified.message);
            setState('failed');
        })();
    }, [tokenValid, loading, user, token, notify, refresh, t]);

    if (!tokenValid) {
        // No well-formed token: there is nothing to verify, whoever you are
        // (FX-20b) — the invalid card renders straight away.
        return <InvalidLinkCard t={t} onGoSettings={goSettings} />;
    }

    if (!loading && !user) {
        // The return address carries the token: after signing in the visitor
        // comes back here and the verify call runs by itself (FX-20a).
        const next = `/verify-email?token=${encodeURIComponent(token)}`;
        return (
            <React.Fragment>
                <AuthShell maxWidth={420}>
                    <Alert severity="info">{t('account.email.verify.loginFirst')}</Alert>
                </AuthShell>
                <Navigate to={`/login?next=${encodeURIComponent(next)}`} replace />
            </React.Fragment>
        );
    }

    if (loading || state === 'idle' || state === 'running') {
        return (
            <AuthShell maxWidth={420}>
                <LinearProgress aria-label={t('account.email.verify.title')} />
            </AuthShell>
        );
    }

    if (state === 'done') {
        return (
            <AuthShell maxWidth={420}>
                <Stack spacing={2.5}>
                    <Stack spacing={1.5} sx={{ alignItems: 'center', py: 1 }}>
                        <MarkEmailReadOutlinedIcon
                            aria-hidden
                            sx={{ fontSize: 44, color: 'success.main' }}
                        />
                        <Typography variant="body1" sx={{ textAlign: 'center', lineHeight: 1.6 }}>
                            {t('account.email.verify.done', { address: verifiedAddress })}
                        </Typography>
                    </Stack>
                    <Button variant="contained" size="large" onClick={goSettings} sx={{ py: 1.25 }}>
                        {t('account.email.verify.goSettings')}
                    </Button>
                </Stack>
            </AuthShell>
        );
    }

    if (state === 'invalid') {
        return <InvalidLinkCard t={t} onGoSettings={goSettings} />;
    }

    if (state === 'taken') {
        return (
            <AuthShell maxWidth={420}>
                <Stack spacing={2.5}>
                    <Alert severity="warning">{t('account.email.taken')}</Alert>
                    <Button variant="contained" onClick={goSettings} sx={{ alignSelf: 'center' }}>
                        {t('account.email.verify.goSettings')}
                    </Button>
                </Stack>
            </AuthShell>
        );
    }

    // Anything else: the server's own wording, plus the way out.
    return (
        <AuthShell maxWidth={420}>
            <Stack spacing={2.5}>
                <Alert severity="error">{failure || t('common.actionFailed')}</Alert>
                <Button variant="contained" onClick={goSettings} sx={{ alignSelf: 'center' }}>
                    {t('account.email.verify.goSettings')}
                </Button>
            </Stack>
        </AuthShell>
    );
}

/** The card a link that cannot be used at all gets (FX-20b, FX-20d). */
function InvalidLinkCard({ t, onGoSettings }) {
    return (
        <AuthShell maxWidth={420}>
            <Stack spacing={2.5}>
                <Stack spacing={1.5} sx={{ alignItems: 'center', py: 1 }}>
                    <LinkOffOutlinedIcon aria-hidden sx={{ fontSize: 44, color: 'text.secondary' }} />
                    <Typography variant="body1" sx={{ textAlign: 'center', lineHeight: 1.6 }}>
                        {t('account.email.verify.invalid')}
                    </Typography>
                </Stack>
                <Button variant="contained" onClick={onGoSettings} sx={{ alignSelf: 'center' }}>
                    {t('account.email.verify.goSettings')}
                </Button>
            </Stack>
        </AuthShell>
    );
}
