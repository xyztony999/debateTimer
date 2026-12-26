import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import {
    classifyPasskeyError,
    classifyPasskeyFailure,
    classifyPasskeySecondFactorFailure,
    classifySecondFactorFailure,
    isRecoveryCode,
    isSixDigitCode,
} from '../../utils/authFlow';
import {
    hasPasskeySupport,
    prepareAssertionRequest,
    serializeCredential,
} from '../../utils/webauthn';

const METHOD = Object.freeze({ CODE: 'code', RECOVERY: 'recovery' });

/**
 * Second-factor step of the sign-in page (S-01 PageSpec §5.6, §5.11).
 *
 * Shown after the password was accepted for an account that has two-step
 * verification on. No session exists yet: `ticket` only proves the password
 * step. It is kept in this component's state and sent with every attempt —
 * never stored, never put in the URL, never logged.
 *
 * R27 adds a third way alongside the code and recovery code: when the LOGIN
 * answer carried `passkeyCount > 0`, the server has passkeys ready and the
 * browser supports WebAuthn, a text button under the main button asks the
 * browser for this account's passkey (PASSKEY-VERIFY-OPTIONS / PASSKEY-VERIFY).
 * Cancelling returns to the passkey-less form with the same ticket intact.
 *
 * On success the response is a session user, handed to AuthContext; the sign-in
 * page then redirects exactly as it does after a password-only sign-in.
 * Loaded on demand by LoginPage, so it is not in the page's first chunk.
 */
export default function TotpStep({ ticket, passkeyCount = 0, onBack, onExpired, onTooMany }) {
    const { t } = useTranslation();
    const { adoptSession, passkeyVerify, status, markPasskeyUnavailable } = useAuth();
    const [method, setMethod] = useState(METHOD.CODE);
    const [code, setCode] = useState('');
    const [recoveryCode, setRecoveryCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState(null);
    const [passkeyFailure, setPasskeyFailure] = useState(null);
    const [passkeyPhase, setPasskeyPhase] = useState('idle'); // idle | waiting | signingIn
    const codeInputRef = useRef(null);
    const cancelButtonRef = useRef(null);
    const mountedRef = useRef(true);
    const attemptRef = useRef(0);
    const controllerRef = useRef(null);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            controllerRef.current?.abort();
        };
    }, []);

    useEffect(() => {
        if (passkeyPhase === 'waiting') {
            cancelButtonRef.current?.focus();
        }
        // Back on the form the freshly mounted code/recovery field focuses
        // itself (autoFocus), as FX-102 asks.
    }, [passkeyPhase]);

    // Locked out, or the server cannot verify: nothing to submit until the
    // visitor comes back from the password step.
    const locked = failure?.kind === 'tooMany' || failure?.kind === 'unavailable';
    const canSubmit = !busy
        && !locked
        && (method === METHOD.CODE ? isSixDigitCode(code) : isRecoveryCode(recoveryCode));
    const showPasskey = passkeyCount > 0
        && status?.passkeyReady === true
        && hasPasskeySupport()
        && !locked;

    const switchMethod = () => {
        setMethod((prev) => (prev === METHOD.CODE ? METHOD.RECOVERY : METHOD.CODE));
        setCode('');
        setRecoveryCode('');
        setFailure(null);
        setPasskeyFailure(null);
    };

    const submit = async (event) => {
        event.preventDefault();
        if (!canSubmit) {
            return;
        }
        setPasskeyFailure(null);
        setBusy(true);
        const result = method === METHOD.CODE
            ? await authService.verifyTotp(ticket, code)
            : await authService.recoverWithCode(ticket, recoveryCode);
        setBusy(false);

        if (result.success) {
            await adoptSession(result.data);
            return;
        }

        const next = classifySecondFactorFailure(result);
        if (next.kind === 'expired') {
            onExpired();
            return;
        }
        if (next.kind === 'invalid' && method === METHOD.CODE) {
            // A rejected one-time code is spent: start the field over.
            setCode('');
            codeInputRef.current?.focus();
        }
        setFailure(next);
    };

    const applyPasskeyFailure = (next) => {
        if (!mountedRef.current) {
            return;
        }
        if (next.kind === 'expired') {
            onExpired();
            return;
        }
        if (next.kind === 'tooMany') {
            // The server voided the ticket with the account-level lock-out:
            // back to the password step with the wait sentence (FX-103).
            onTooMany?.(next.minutes);
            return;
        }
        if (next.kind === 'unavailable') {
            markPasskeyUnavailable();
        }
        setPasskeyPhase('idle');
        setPasskeyFailure(next.kind === 'cancelled' ? null : next);
    };

    const cancelPasskey = () => {
        attemptRef.current += 1;
        controllerRef.current?.abort();
        controllerRef.current = null;
        setPasskeyFailure(null);
        setPasskeyPhase('idle');
    };

    const startPasskey = async () => {
        if (busy || passkeyPhase !== 'idle') {
            return;
        }
        setFailure(null);
        setPasskeyFailure(null);
        const attempt = ++attemptRef.current;
        const controller = new AbortController();
        controllerRef.current = controller;
        setPasskeyPhase('waiting');
        try {
            const optionsResult = await authService.passkeyRequestVerify(ticket);
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            if (!optionsResult.success) {
                controllerRef.current = null;
                applyPasskeyFailure(classifyPasskeySecondFactorFailure(optionsResult));
                return;
            }
            let publicKey;
            try {
                publicKey = prepareAssertionRequest(optionsResult.data?.publicKey);
            } catch {
                controllerRef.current = null;
                applyPasskeyFailure({ kind: 'failed' });
                return;
            }
            let credential;
            try {
                credential = await navigator.credentials.get({
                    publicKey,
                    signal: controller.signal,
                });
            } catch (error) {
                if (!mountedRef.current || attempt !== attemptRef.current) {
                    return;
                }
                controllerRef.current = null;
                applyPasskeyFailure(classifyPasskeyError(error));
                return;
            }
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            controllerRef.current = null;
            setPasskeyPhase('signingIn');
            let assertion;
            try {
                assertion = serializeCredential(credential);
            } catch {
                applyPasskeyFailure({ kind: 'failed' });
                return;
            }
            if (!assertion) {
                applyPasskeyFailure({ kind: 'failed' });
                return;
            }
            const result = await passkeyVerify(ticket, assertion);
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            if (result.success) {
                return;
            }
            applyPasskeyFailure(classifyPasskeySecondFactorFailure(result));
        } catch {
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            controllerRef.current = null;
            applyPasskeyFailure(classifyPasskeyFailure({ status: 500 }));
        }
    };

    const alert = (() => {
        if (!failure) {
            return null;
        }
        if (failure.kind === 'invalid' && failure.count !== null) {
            return (
                <Alert severity="error">
                    {t(method === METHOD.CODE ? 'auth.totp.invalid' : 'auth.totp.invalidRecovery', {
                        count: failure.count,
                    })}
                </Alert>
            );
        }
        if (failure.kind === 'tooMany') {
            // `count` lets i18next pick the singular form for "1 minute".
            return (
                <Alert severity="error">
                    {t('auth.totp.tooMany', { minutes: failure.minutes, count: failure.minutes })}
                </Alert>
            );
        }
        return <Alert severity="error">{failure.message || t('auth.failed')}</Alert>;
    })();

    const passkeyAlert = (() => {
        if (!passkeyFailure) {
            return null;
        }
        switch (passkeyFailure.kind) {
            case 'rejected':
                return t('auth.passkey.rejectedTotp');
            case 'disabled':
                return t('auth.passkey.disabled');
            case 'unavailable':
                return t('auth.passkey.unavailableTotp');
            case 'wrongAddress':
                return t('auth.passkey.wrongAddress');
            default:
                return t('auth.passkey.failedTotp');
        }
    })();

    // While the browser dialog is open the whole card content is the waiting
    // face (FX-102); cancelling brings the code form back with the ticket.
    if (passkeyPhase !== 'idle') {
        return (
            <Box
                role="status"
                sx={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 1.5,
                }}
            >
                <Typography
                    variant="body2"
                    sx={{ color: 'text.secondary', lineHeight: 1.6, textAlign: 'center' }}
                >
                    {t(passkeyPhase === 'signingIn' ? 'auth.passkey.signingIn' : 'auth.passkey.waiting')}
                </Typography>
                <LinearProgress
                    sx={{ width: '100%' }}
                    aria-label={t(passkeyPhase === 'signingIn' ? 'auth.passkey.signingIn' : 'auth.passkey.waiting')}
                />
                {passkeyPhase === 'waiting' ? (
                    <Button
                        ref={cancelButtonRef}
                        type="button"
                        variant="text"
                        onClick={cancelPasskey}
                        sx={{ alignSelf: 'center' }}
                    >
                        {t('common.cancel')}
                    </Button>
                ) : null}
            </Box>
        );
    }

    return (
        <Stack spacing={2.5} component="form" onSubmit={submit}>
            <Stack spacing={0.75}>
                <Typography variant="h4" component="h1" sx={{ fontWeight: 600 }}>
                    {t('auth.totp.title')}
                </Typography>
                {method === METHOD.CODE ? (
                    <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                        {t('auth.totp.subtitle')}
                    </Typography>
                ) : null}
            </Stack>
            {alert}
            {passkeyAlert ? <Alert severity="error">{passkeyAlert}</Alert> : null}
            {method === METHOD.CODE ? (
                <TextField
                    inputRef={codeInputRef}
                    autoFocus
                    fullWidth
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    label={t('auth.totp.codeLabel')}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    inputProps={{ maxLength: 6, pattern: '[0-9]*' }}
                />
            ) : (
                <TextField
                    autoFocus
                    fullWidth
                    autoComplete="off"
                    spellCheck={false}
                    label={t('auth.totp.recoveryLabel')}
                    value={recoveryCode}
                    onChange={(e) => setRecoveryCode(e.target.value)}
                />
            )}
            <Button
                type="submit"
                variant="contained"
                size="large"
                disabled={!canSubmit}
                sx={{ py: 1.25 }}
            >
                {t('auth.totp.submit')}
            </Button>
            {!locked && showPasskey ? (
                <Button
                    type="button"
                    variant="text"
                    disabled={busy}
                    onClick={startPasskey}
                >
                    {t('auth.passkey.use')}
                </Button>
            ) : null}
            {!locked ? (
                <Button type="button" variant="text" onClick={switchMethod}>
                    {method === METHOD.CODE ? t('auth.totp.useRecovery') : t('auth.totp.useCode')}
                </Button>
            ) : null}
            <Button type="button" variant="text" onClick={onBack}>
                {t('auth.totp.back')}
            </Button>
        </Stack>
    );
}
