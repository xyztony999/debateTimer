import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import Typography from '@mui/material/Typography';
import { authService } from '../../services/authService';
import { useAuth } from '../../context/AuthContext';
import {
    classifyPasskeyError,
    classifyPasskeyFailure,
} from '../../utils/authFlow';
import {
    prepareAssertionRequest,
    serializeCredential,
} from '../../utils/webauthn';

/**
 * Passkey sign-in entry on the login page (login PageSpec §5.10, D317~D320).
 *
 * Loaded on demand by LoginPage only when the server says passkeys are ready
 * and the browser can do a WebAuthn get. Renders the divider, the outlined
 * button and the hint sentence; while a browser dialog is open it replaces
 * the block below the divider with the waiting face and a Cancel button.
 *
 * With `autofill` the browser's conditional mediation is started once on
 * mount so the username field lists saved passkeys; picking one continues on
 * the same path as pressing the button (FX-094). The conditional request is
 * aborted whenever the visitor moves on to another action (FX-096).
 *
 * Challenge, options and assertion exist only in this component's memory;
 * nothing is written to storage, the URL or the console (FX-098).
 */
export default function PasskeyEntry({ autofill = false, abortToken = 0, onUnavailable }) {
    const { t } = useTranslation();
    const { passkeySignIn } = useAuth();
    const [phase, setPhase] = useState('idle'); // idle | waiting | signingIn
    const [failure, setFailure] = useState(null);

    const mountedRef = useRef(true);
    const attemptRef = useRef(0);
    const controllerRef = useRef(null);
    const conditionalControllerRef = useRef(null);
    const passkeyButtonRef = useRef(null);
    const cancelButtonRef = useRef(null);
    const wasWaitingRef = useRef(false);
    const lastAbortTokenRef = useRef(abortToken);

    // Latest callbacks for effects that must not restart on every render.
    const passkeySignInRef = useRef(passkeySignIn);
    const onUnavailableRef = useRef(onUnavailable);
    useEffect(() => {
        passkeySignInRef.current = passkeySignIn;
        onUnavailableRef.current = onUnavailable;
    }, [passkeySignIn, onUnavailable]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            // Leaving the page aborts whatever browser call is pending.
            controllerRef.current?.abort();
            conditionalControllerRef.current?.abort();
        };
    }, []);

    // Focus moves to Cancel when the waiting face appears, and back to the
    // passkey button once the waiting face is gone (FX-132).
    useEffect(() => {
        if (phase === 'waiting') {
            wasWaitingRef.current = true;
            cancelButtonRef.current?.focus();
        } else if (wasWaitingRef.current) {
            wasWaitingRef.current = false;
            if (phase === 'idle') {
                passkeyButtonRef.current?.focus();
            }
        }
    }, [phase]);

    const showFailure = (next) => {
        if (!mountedRef.current) {
            return;
        }
        if (next.kind === 'unavailable') {
            // The server says passkeys are off here: the page folds the entry
            // away and keeps this sentence in place (FX-095); a generic
            // fallback alert inside the block covers a caller without it.
            setPhase('idle');
            setFailure(next);
            onUnavailableRef.current?.();
            return;
        }
        setPhase('idle');
        setFailure(next);
    };

    const completeLogin = async (credential, attempt) => {
        if (!mountedRef.current || attempt !== attemptRef.current) {
            return;
        }
        setPhase('signingIn');
        let assertion;
        try {
            assertion = serializeCredential(credential);
        } catch {
            showFailure({ kind: 'failed' });
            return;
        }
        if (!assertion) {
            showFailure({ kind: 'failed' });
            return;
        }
        const result = await passkeySignInRef.current(assertion);
        if (!mountedRef.current || attempt !== attemptRef.current) {
            return;
        }
        if (result.success) {
            return;
        }
        showFailure(classifyPasskeyFailure(result));
    };

    const abortConditional = () => {
        const controller = conditionalControllerRef.current;
        conditionalControllerRef.current = null;
        controller?.abort();
    };

    // FX-096: submitting the password form (or any other action signalled by
    // the page) aborts a pending conditional request.
    useEffect(() => {
        if (abortToken !== lastAbortTokenRef.current) {
            lastAbortTokenRef.current = abortToken;
            abortConditional();
        }
    }, [abortToken]);

    const cancelWaiting = () => {
        attemptRef.current += 1;
        controllerRef.current?.abort();
        controllerRef.current = null;
        setFailure(null);
        setPhase('idle');
    };

    const startButtonFlow = async () => {
        if (phase !== 'idle') {
            return;
        }
        abortConditional();
        setFailure(null);
        const attempt = ++attemptRef.current;
        const controller = new AbortController();
        controllerRef.current = controller;
        setPhase('waiting');
        try {
            const optionsResult = await authService.passkeyRequestLogin();
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            if (!optionsResult.success) {
                controllerRef.current = null;
                showFailure(classifyPasskeyFailure(optionsResult));
                return;
            }
            let publicKey;
            try {
                publicKey = prepareAssertionRequest(optionsResult.data?.publicKey);
            } catch {
                controllerRef.current = null;
                showFailure({ kind: 'failed' });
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
                const next = classifyPasskeyError(error);
                if (next.kind === 'cancelled') {
                    // FX-092/FX-095: cancelling in the browser dialog is not
                    // a failure; back to the static entry, no alert.
                    setFailure(null);
                    setPhase('idle');
                    return;
                }
                showFailure(next.kind === 'wrongAddress' ? next : { kind: 'failed' });
                return;
            }
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            controllerRef.current = null;
            await completeLogin(credential, attempt);
        } catch {
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            controllerRef.current = null;
            showFailure({ kind: 'failed' });
        }
    };

    // FX-090 A / FX-094: when the browser supports conditional mediation,
    // start one request after the page is ready. Errors here are silent —
    // the button is the fallback and shows its own wording when pressed.
    useEffect(() => {
        if (!autofill) {
            return undefined;
        }
        let active = true;
        const controller = new AbortController();
        conditionalControllerRef.current = controller;
        (async () => {
            try {
                const optionsResult = await authService.passkeyRequestLogin();
                if (!active || controller.signal.aborted || !optionsResult.success) {
                    return;
                }
                let publicKey;
                try {
                    publicKey = prepareAssertionRequest(optionsResult.data?.publicKey);
                } catch {
                    return;
                }
                const credential = await navigator.credentials.get({
                    mediation: 'conditional',
                    publicKey,
                    signal: controller.signal,
                });
                if (!active || controller.signal.aborted || !credential) {
                    return;
                }
                const attempt = ++attemptRef.current;
                await completeLogin(credential, attempt);
            } catch {
                // Cancelled, dismissed, or not available at this address: the
                // static button stays and handles any real attempt.
            }
        })();
        return () => {
            active = false;
            controller.abort();
            if (conditionalControllerRef.current === controller) {
                conditionalControllerRef.current = null;
            }
        };
        // Only the capability flag decides whether one conditional request
        // starts; callbacks are read through refs.
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [autofill]);

    const failureText = (() => {
        if (!failure) {
            return '';
        }
        switch (failure.kind) {
            case 'rejected':
                return t('auth.passkey.rejected');
            case 'expired':
                return t('auth.passkey.expired');
            case 'disabled':
                return t('auth.passkey.disabled');
            case 'tooMany':
                return t('auth.totp.tooMany', { minutes: failure.minutes, count: failure.minutes });
            case 'unavailable':
                return t('auth.passkey.unavailable');
            case 'wrongAddress':
                return t('auth.passkey.wrongAddress');
            default:
                return t('auth.passkey.failed');
        }
    })();

    const busy = phase !== 'idle';

    return (
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
            <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 1.5 }}>
                <Box sx={{ flex: 1, height: '1px', bgcolor: 'divider' }} />
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                    {t('auth.passkey.or')}
                </Typography>
                <Box sx={{ flex: 1, height: '1px', bgcolor: 'divider' }} />
            </Box>
            {!busy && failure ? <Alert severity="error">{failureText}</Alert> : null}
            {phase === 'waiting' || phase === 'signingIn' ? (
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
                        {t(phase === 'signingIn' ? 'auth.passkey.signingIn' : 'auth.passkey.waiting')}
                    </Typography>
                    <LinearProgress
                        sx={{ width: '100%' }}
                        aria-label={t(phase === 'signingIn' ? 'auth.passkey.signingIn' : 'auth.passkey.waiting')}
                    />
                    {phase === 'waiting' ? (
                        <Button
                            ref={cancelButtonRef}
                            type="button"
                            variant="text"
                            onClick={cancelWaiting}
                            sx={{ alignSelf: 'center' }}
                        >
                            {t('common.cancel')}
                        </Button>
                    ) : null}
                </Box>
            ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                    <Button
                        ref={passkeyButtonRef}
                        type="button"
                        variant="outlined"
                        size="large"
                        onClick={startButtonFlow}
                        sx={{ py: 1.25, width: '100%' }}
                    >
                        {t('auth.passkey.signIn')}
                    </Button>
                    <Typography
                        variant="caption"
                        sx={{ color: 'text.secondary', textAlign: 'center', lineHeight: 1.6 }}
                    >
                        {t('auth.passkey.hint')}
                    </Typography>
                </Box>
            )}
        </Box>
    );
}
