import React, { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import MarkEmailReadOutlinedIcon from '@mui/icons-material/MarkEmailReadOutlined';
import LinkOffOutlinedIcon from '@mui/icons-material/LinkOffOutlined';
import AuthShell from './components/AuthShell';
import { useAuth } from './context/AuthContext';
import { authService } from './services/authService';
import { classifyEmailVerifyFailure, isRecoveryToken } from './utils/recovery';

/**
 * `/verify-email?token=…` (R24, password-recovery PageSpec §5.4) — where the
 * link in the verification email lands. Since the endpoint went single-factor
 * (the token in the URL is itself the proof of the inbox), the page never
 * asks for a sign-in: the verify call runs by itself whether the visitor is
 * signed out, or signed in as the same account or another one on this
 * browser (FX-31b/31c). Opening the link on another device is a normal path,
 * not a special case.
 *
 * Only what comes after the verification depends on the session: the card's
 * button is "go to settings" for a signed-in visitor and "go to sign-in" for
 * a signed-out one (FX-31e).
 */
export default function EmailVerifyPage() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token');
    const { user, loading, refresh } = useAuth();

    // state: idle → running → done | invalid | taken | failed
    const [state, setState] = useState('idle');
    const [verifiedAddress, setVerifiedAddress] = useState('');
    // StrictMode mounts effects twice: the first run wins, retries only
    // happen through the explicit "try again" button (FX-31b/31g).
    const ranRef = useRef(false);

    const tokenValid = isRecoveryToken(token);

    // FX-31b: the call is anonymous — it goes out with or without a session,
    // and it does not wait for the session probe either. The once-only marker
    // is written by the effect (StrictMode's double mount) or by the retry
    // button; the call itself never touches the marker.
    const runVerify = async () => {
        setState('running');
        const result = await authService.verifyEmail(token);
        const classified = result.success ? null : classifyEmailVerifyFailure(result);
        if (result.success) {
            setVerifiedAddress(String(result.data?.email ?? ''));
            setState('done');
            // A signed-in visitor's header is stale until /me is re-read; a
            // signed-out one refreshes nothing.
            refresh();
            return;
        }
        if (classified.kind === 'invalidLink') {
            setState('invalid');
            return;
        }
        if (classified.kind === 'taken') {
            setState('taken');
            return;
        }
        setState('failed');
    };

    useEffect(() => {
        if (ranRef.current || !tokenValid) {
            return;
        }
        ranRef.current = true;
        runVerify();
    }, [runVerify, tokenValid]);

    if (!tokenValid) {
        // No well-formed token: there is nothing to verify, whoever you are
        // (FX-31a) — the invalid card renders straight away.
        return (
            <InvalidLinkCard
                user={user}
                loading={loading}
                onGoSettings={() => navigate('/settings/account')}
                onGoLogin={() => navigate('/login')}
            />
        );
    }

    const goSettings = () => navigate('/settings/account');
    const goLogin = () => navigate('/login');

    if (state === 'running' || state === 'idle') {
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
                        <Typography variant="body2" color="text.secondary" sx={{ textAlign: 'center', lineHeight: 1.6 }}>
                            {t('account.email.verify.doneNote')}
                        </Typography>
                    </Stack>
                    <NextStepButton user={user} loading={loading} onGoSettings={goSettings} onGoLogin={goLogin} />
                </Stack>
            </AuthShell>
        );
    }

    if (state === 'invalid') {
        return (
            <InvalidLinkCard
                user={user}
                loading={loading}
                onGoSettings={goSettings}
                onGoLogin={goLogin}
            />
        );
    }

    if (state === 'taken') {
        // Another account completed the same address first (FX-31f): the
        // candidate stays on its account, and the account that just signed up
        // is unaffected.
        return (
            <AuthShell maxWidth={420}>
                <Stack spacing={2.5}>
                    <Alert severity="warning">{t('account.email.taken')}</Alert>
                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                        {t('account.email.verify.takenNote')}
                    </Typography>
                    <NextStepButton user={user} loading={loading} onGoSettings={goSettings} onGoLogin={goLogin} />
                </Stack>
            </AuthShell>
        );
    }

    // Network or server trouble (FX-31g): the token is not used up by a
    // failed try, so the page can ask the same thing again.
    return (
        <AuthShell maxWidth={420}>
            <Stack spacing={2.5}>
                <Alert severity="error">{t('common.loadFailed')}</Alert>
                <Button variant="contained" onClick={runVerify} sx={{ alignSelf: 'center' }}>
                    {t('common.retry')}
                </Button>
            </Stack>
        </AuthShell>
    );
}

/**
 * The card's one action, decided by the session (FX-31e): signed in — any
 * account — goes to the settings page to see its own email state; signed out
 * goes to sign-in. The branch waits for the boot's session probe so the
 * button does not flip in front of the visitor.
 */
function NextStepButton({ user, loading, onGoSettings, onGoLogin }) {
    const { t } = useTranslation();
    if (loading) {
        return null;
    }
    return user ? (
        <Button variant="contained" size="large" onClick={onGoSettings} sx={{ py: 1.25 }}>
            {t('account.email.verify.goSettings')}
        </Button>
    ) : (
        <Button variant="contained" size="large" onClick={onGoLogin} sx={{ py: 1.25 }}>
            {t('account.email.verify.goLogin')}
        </Button>
    );
}

/**
 * The card a link that cannot be used gets (FX-31d). Invalid, expired and
 * used links all say the one sentence; the small line underneath is always
 * there — the server's answer does not tell a registration-sourced candidate
 * from one started in the settings, and for a sign-up the one thing worth
 * knowing is that the account itself exists and works.
 */
function InvalidLinkCard({ user, loading, onGoSettings, onGoLogin }) {
    const { t } = useTranslation();
    return (
        <AuthShell maxWidth={420}>
            <Stack spacing={2.5}>
                <Stack spacing={1.5} sx={{ alignItems: 'center', py: 1 }}>
                    <LinkOffOutlinedIcon aria-hidden sx={{ fontSize: 44, color: 'text.secondary' }} />
                    <Typography variant="body1" sx={{ textAlign: 'center', lineHeight: 1.6 }}>
                        {t('account.email.verify.invalid')}
                    </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                    {t('account.email.verify.invalidRegisterNote')}
                </Typography>
                <NextStepButton user={user} loading={loading} onGoSettings={onGoSettings} onGoLogin={onGoLogin} />
            </Stack>
        </AuthShell>
    );
}
