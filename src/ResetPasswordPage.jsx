import React, { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Button from '@mui/material/Button';
import InputAdornment from '@mui/material/InputAdornment';
import IconButton from '@mui/material/IconButton';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import LockResetOutlinedIcon from '@mui/icons-material/LockResetOutlined';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import AuthShell from './components/AuthShell';
import { authService } from './services/authService';
import { classifyResetCompleteFailure, isRecoveryToken, resetPasswordReadiness } from './utils/recovery';

/**
 * `/reset-password?token=…` (R23, password-recovery PageSpec §5.2) — the page
 * a one-time reset link opens: the holder of the link chooses a new password.
 * No account data is shown and no session is started; the token comes from
 * the URL and only ever travels in the request body (FX-29).
 *
 * The token is checked for its shape before anything renders: a link without
 * one — or with a mangled one — goes straight to the "invalid" card, which is
 * also what a refused token turns into (FX-22, FX-25). Invalid, expired and
 * used-up links all look the same on purpose (R23 D106).
 */
export default function ResetPasswordPage() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const token = searchParams.get('token');

    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState(null); // { severity, text }
    const [submitting, setSubmitting] = useState(false);
    const [done, setDone] = useState(false);

    const readiness = resetPasswordReadiness(password, confirm);

    const submit = async (event) => {
        event.preventDefault();
        if (submitting || !readiness.ready) {
            return;
        }
        setError(null);
        setSubmitting(true);
        try {
            const result = await authService.completePasswordReset(token, password);
            if (result.success) {
                setDone(true);
                setPassword('');
                setConfirm('');
                return;
            }
            const failure = classifyResetCompleteFailure(result);
            if (failure.kind === 'invalidLink') {
                // The card is replaced; the form values are gone with it —
                // the link is spent either way (FX-25).
                setError({ severity: 'error', text: t('recovery.reset.invalidLink'), kind: 'invalidLink' });
                return;
            }
            // The server's password rule is the only thing left that can
            // refuse here; show its wording (FX-28).
            setError({ severity: 'error', text: failure.message });
        } finally {
            setSubmitting(false);
        }
    };

    if (done) {
        return (
            <AuthShell maxWidth={420}>
                <Stack spacing={2.5}>
                    <Alert severity="success">{t('recovery.reset.done')}</Alert>
                    <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                        {t('recovery.reset.totpNote')}
                    </Typography>
                    <Button
                        variant="contained"
                        size="large"
                        onClick={() => navigate('/login')}
                        sx={{ py: 1.25 }}
                    >
                        {t('recovery.reset.goLogin')}
                    </Button>
                </Stack>
            </AuthShell>
        );
    }

    if (error?.kind === 'invalidLink' || !isRecoveryToken(token)) {
        return (
            <AuthShell maxWidth={420}>
                <Stack spacing={2.5}>
                    <Stack spacing={1.5} sx={{ alignItems: 'center', py: 1 }}>
                        <LockResetOutlinedIcon
                            aria-hidden
                            sx={{ fontSize: 44, color: 'text.secondary' }}
                        />
                        <Typography variant="body1" sx={{ textAlign: 'center', lineHeight: 1.6 }}>
                            {t('recovery.reset.invalidLink')}
                        </Typography>
                    </Stack>
                    <Button
                        variant="text"
                        color="inherit"
                        onClick={() => navigate('/login')}
                        sx={{ alignSelf: 'center', py: 0.5 }}
                    >
                        {t('recovery.backToLogin')}
                    </Button>
                </Stack>
            </AuthShell>
        );
    }

    const toggle = {
        'aria-label': t('recovery.reset.toggleVisibility'),
        'aria-pressed': showPassword,
        onClick: () => setShowPassword((visible) => !visible),
        edge: 'end',
    };
    const visibility = (
        <InputAdornment position="end">
            <IconButton {...toggle}>
                {showPassword ? <VisibilityOff /> : <Visibility />}
            </IconButton>
        </InputAdornment>
    );

    return (
        <AuthShell maxWidth={420}>
            <Stack spacing={2.5} component="form" onSubmit={submit}>
                <Stack spacing={0.75}>
                    <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
                        {t('recovery.reset.title')}
                    </Typography>
                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                        {t('recovery.reset.subtitle')}
                    </Typography>
                </Stack>
                {error ? <Alert severity={error.severity}>{error.text}</Alert> : null}
                <TextField
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    label={t('recovery.reset.newPassword')}
                    helperText={t('recovery.reset.passwordHint')}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    error={password.length > 0 && !readiness.lengthOk}
                    disabled={submitting}
                    slotProps={{
                        input: {
                            endAdornment: visibility,
                        },
                    }}
                />
                <TextField
                    required
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    label={t('recovery.reset.confirmPassword')}
                    value={confirm}
                    onChange={(e) => setConfirm(e.target.value)}
                    error={confirm.length > 0 && readiness.mismatch}
                    disabled={submitting}
                />
                {readiness.mismatch && confirm.length > 0 ? (
                    <Typography variant="caption" color="error" sx={{ mt: -1.5 }}>
                        {t('recovery.reset.mismatch')}
                    </Typography>
                ) : null}
                <Button
                    type="submit"
                    variant="contained"
                    size="large"
                    disabled={submitting || !readiness.ready}
                    sx={{ py: 1.25 }}
                >
                    {t('recovery.reset.submit')}
                </Button>
            </Stack>
        </AuthShell>
    );
}
