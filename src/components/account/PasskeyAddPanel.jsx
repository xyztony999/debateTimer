import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import LinearProgress from '@mui/material/LinearProgress';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { accountService } from '../../services/accountService';
import {
    classifyPasskeyAddError,
    classifyPasskeyAddFailure,
} from '../../utils/authFlow';
import {
    prepareCreationOptions,
    serializeCredential,
} from '../../utils/webauthn';

const PHASE = Object.freeze({
    FORM: 'form',
    WAITING: 'waiting',
    CONFIRMING: 'confirming',
    FAILURE: 'failure',
});

/**
 * Adds a passkey to the signed-in account (account PageSpec §5.1a FX-221~224).
 * One implementation for both places it is used: the gate page's mandatory
 * setup (embedded in the card) and the settings page (inside a dialog). They
 * differ only in the container and where the default name's number comes from.
 *
 *   form (password only when the session is not recent, name prefilled)
 *     → PASSKEY-SETUP → navigator.credentials.create
 *     → PASSKEY-CONFIRM { name, registration } → onDone(newList)
 *
 * The options and registration live in this component's state only. Cancelling
 * the browser dialog (or the Cancel button) returns to the form with the name
 * kept and the password cleared, without an error (FX-223).
 *
 * @param {object} props
 * @param {{ needsPassword?: boolean, passkeyCount?: number }} props.status from TOTP-STATUS
 * @param {number} [props.defaultNameNumber] number in the prefilled name
 * @param {(data: { limit: number, passkeys: object[] }) => void} props.onDone
 * @param {() => void} [props.onCancel] form Cancel / the Close button on "already added"
 * @param {() => void} [props.onUnavailable] 503: passkeys are off on this server
 * @param {() => void} [props.onLimitReached] PASSKEY_LIMIT_REACHED (caller closes and re-reads)
 * @param {() => void} [props.onGateRequired] 403 GATE_REQUIRED (a step appeared meanwhile)
 * @param {(busy: boolean) => void} [props.onBusyChange] lets a dialog stay open while busy
 */
export default function PasskeyAddPanel({
    status,
    defaultNameNumber,
    onDone,
    onCancel,
    onUnavailable,
    onLimitReached,
    onGateRequired,
    onBusyChange,
}) {
    const { t } = useTranslation();
    const index = Number.isInteger(defaultNameNumber)
        ? defaultNameNumber
        : (Number.isInteger(status?.passkeyCount) && status.passkeyCount >= 0 ? status.passkeyCount + 1 : 1);
    const defaultName = t('account.passkey.defaultName', { n: index });

    const [phase, setPhase] = useState(PHASE.FORM);
    const [password, setPassword] = useState('');
    const [name, setName] = useState(defaultName);
    const [forcePassword, setForcePassword] = useState(false);
    const [formError, setFormError] = useState(null); // { kind: 'wrongPassword' | 'nameInvalid' }
    const [notice, setNotice] = useState(''); // i18n key shown above the form
    const [failure, setFailure] = useState(null); // { kind: 'taken' | 'verificationFailed' | 'wrongAddress' | 'other' }
    const busyRef = useRef(false);
    const mountedRef = useRef(true);
    const attemptRef = useRef(0);
    const controllerRef = useRef(null);
    const cancelButtonRef = useRef(null);

    const callbacksRef = useRef({ onDone, onUnavailable, onLimitReached, onGateRequired, onBusyChange });
    useEffect(() => {
        callbacksRef.current = { onDone, onUnavailable, onLimitReached, onGateRequired, onBusyChange };
    }, [onDone, onUnavailable, onLimitReached, onGateRequired, onBusyChange]);

    useEffect(() => {
        mountedRef.current = true;
        return () => {
            mountedRef.current = false;
            controllerRef.current?.abort();
        };
    }, []);

    useEffect(() => {
        if (phase === PHASE.WAITING) {
            cancelButtonRef.current?.focus();
        }
    }, [phase]);

    const working = phase === PHASE.WAITING || phase === PHASE.CONFIRMING;
    useEffect(() => {
        if (busyRef.current === working) {
            return;
        }
        busyRef.current = working;
        callbacksRef.current.onBusyChange?.(working);
    }, [working]);

    const showPassword = Boolean(status?.needsPassword) || forcePassword;

    const goForm = (error = null) => {
        setFormError(error);
        setPhase(PHASE.FORM);
    };

    const applyFailure = (next) => {
        if (!mountedRef.current) {
            return;
        }
        switch (next.kind) {
            case 'passwordRequired':
                // The session left the recent-sign-in window meanwhile: the
                // form opens the password field with its prompt (FX-224).
                setPassword('');
                setForcePassword(true);
                goForm(null);
                return;
            case 'wrongPassword':
                setPassword('');
                goForm({ kind: 'wrongPassword' });
                return;
            case 'nameInvalid':
                goForm({ kind: 'nameInvalid' });
                return;
            case 'expired':
                // Challenge gone: start over from a fresh setup.
                setPassword('');
                setNotice('account.passkey.addExpired');
                goForm(null);
                return;
            case 'taken':
                setPhase(PHASE.FAILURE);
                setFailure({ kind: 'taken' });
                return;
            case 'verificationFailed':
                setPhase(PHASE.FAILURE);
                setFailure({ kind: 'verificationFailed' });
                return;
            case 'gateRequired':
                if (callbacksRef.current.onGateRequired) {
                    callbacksRef.current.onGateRequired();
                    return;
                }
                setPhase(PHASE.FAILURE);
                setFailure({ kind: 'other' });
                return;
            case 'unavailable':
                if (callbacksRef.current.onUnavailable) {
                    callbacksRef.current.onUnavailable();
                    return;
                }
                setPhase(PHASE.FAILURE);
                setFailure({ kind: 'other' });
                return;
            case 'limitReached':
                if (callbacksRef.current.onLimitReached) {
                    callbacksRef.current.onLimitReached();
                    return;
                }
                if (onCancel) {
                    onCancel();
                    return;
                }
                setPhase(PHASE.FAILURE);
                setFailure({ kind: 'other' });
                return;
            default:
                setPhase(PHASE.FAILURE);
                setFailure({ kind: 'other' });
        }
    };

    const handleError = (error) => {
        const next = classifyPasskeyAddError(error);
        if (next.kind === 'cancelled') {
            // FX-223: cancel in the browser dialog returns to the form, name
            // kept, password cleared, no error.
            setPassword('');
            setFormError(null);
            setPhase(PHASE.FORM);
            return;
        }
        if (next.kind === 'taken') {
            setPhase(PHASE.FAILURE);
            setFailure({ kind: 'taken' });
            return;
        }
        if (next.kind === 'wrongAddress') {
            setPhase(PHASE.FAILURE);
            setFailure({ kind: 'wrongAddress' });
            return;
        }
        setPhase(PHASE.FAILURE);
        setFailure({ kind: 'other' });
    };

    const cancelWaiting = () => {
        attemptRef.current += 1;
        controllerRef.current?.abort();
        controllerRef.current = null;
        setPassword('');
        setFormError(null);
        setPhase(PHASE.FORM);
    };

    const submit = async (event) => {
        event.preventDefault();
        if (phase !== PHASE.FORM) {
            return;
        }
        if (showPassword && !password) {
            return;
        }
        const finalName = name.trim() || defaultName;
        setFormError(null);
        setNotice('');
        const attempt = ++attemptRef.current;
        const controller = new AbortController();
        controllerRef.current = controller;
        setPhase(PHASE.WAITING);
        try {
            const setupResult = await accountService.setupPasskey({
                name: finalName,
                ...(showPassword ? { password } : {}),
            });
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            if (!setupResult.success) {
                controllerRef.current = null;
                applyFailure(classifyPasskeyAddFailure(setupResult));
                return;
            }
            let publicKey;
            try {
                publicKey = prepareCreationOptions(setupResult.data?.publicKey);
            } catch {
                controllerRef.current = null;
                setPhase(PHASE.FAILURE);
                setFailure({ kind: 'other' });
                return;
            }
            let registration;
            try {
                registration = await navigator.credentials.create({
                    publicKey,
                    signal: controller.signal,
                });
            } catch (error) {
                if (!mountedRef.current || attempt !== attemptRef.current) {
                    return;
                }
                controllerRef.current = null;
                handleError(error);
                return;
            }
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            controllerRef.current = null;
            setPhase(PHASE.CONFIRMING);
            let serialized;
            try {
                serialized = serializeCredential(registration);
            } catch {
                setPhase(PHASE.FAILURE);
                setFailure({ kind: 'other' });
                return;
            }
            if (!serialized) {
                setPhase(PHASE.FAILURE);
                setFailure({ kind: 'other' });
                return;
            }
            const confirmResult = await accountService.confirmPasskey(finalName, serialized);
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            if (confirmResult.success) {
                callbacksRef.current.onDone?.(confirmResult.data);
                return;
            }
            applyFailure(classifyPasskeyAddFailure(confirmResult));
        } catch {
            if (!mountedRef.current || attempt !== attemptRef.current) {
                return;
            }
            controllerRef.current = null;
            setPhase(PHASE.FAILURE);
            setFailure({ kind: 'other' });
        }
    };

    const retryFromFailure = () => {
        setFailure(null);
        setFormError(null);
        setPhase(PHASE.FORM);
    };

    if (phase === PHASE.WAITING || phase === PHASE.CONFIRMING) {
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
                    {t('account.passkey.waiting')}
                </Typography>
                <LinearProgress sx={{ width: '100%' }} aria-label={t('account.passkey.add')} />
                {phase === PHASE.WAITING ? (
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
        );
    }

    if (phase === PHASE.FAILURE) {
        let message = t('common.actionFailed');
        if (failure?.kind === 'taken') {
            message = t('account.passkey.alreadyAdded');
        } else if (failure?.kind === 'verificationFailed') {
            message = t('account.passkey.addFailed');
        } else if (failure?.kind === 'wrongAddress') {
            message = `${t('account.passkey.addFailed')} ${t('auth.passkey.wrongAddress')}`;
        }
        const taken = failure?.kind === 'taken';
        return (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                <Alert severity="error">{message}</Alert>
                {taken ? (
                    <Button
                        type="button"
                        variant="outlined"
                        onClick={() => onCancel?.()}
                        sx={{ alignSelf: 'flex-end' }}
                    >
                        {t('auth.privacyClose')}
                    </Button>
                ) : (
                    <Button
                        type="button"
                        variant="outlined"
                        onClick={retryFromFailure}
                        sx={{ alignSelf: 'flex-end' }}
                    >
                        {t('common.retry')}
                    </Button>
                )}
            </Box>
        );
    }

    return (
        <Box
            component="form"
            onSubmit={submit}
            sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}
        >
            {notice ? <Alert severity="warning">{t(notice)}</Alert> : null}
            {formError?.kind === 'wrongPassword' ? (
                <Alert severity="error">{t('account.totp.wrongPassword')}</Alert>
            ) : null}
            {formError?.kind === 'nameInvalid' ? (
                <Alert severity="error">{t('account.passkey.nameInvalid')}</Alert>
            ) : null}
            {showPassword ? (
                <>
                    <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                        {t('account.totp.passwordPrompt')}
                    </Typography>
                    <TextField
                        autoFocus
                        required
                        type="password"
                        autoComplete="current-password"
                        label={t('auth.password')}
                        value={password}
                        error={formError?.kind === 'wrongPassword'}
                        onChange={(e) => setPassword(e.target.value)}
                    />
                </>
            ) : null}
            <TextField
                autoFocus={!showPassword}
                label={t('account.passkey.nameLabel')}
                helperText={t('account.passkey.nameHint')}
                value={name}
                inputProps={{ maxLength: 64 }}
                onChange={(e) => setName(e.target.value)}
            />
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: 'row',
                    justifyContent: 'flex-end',
                    gap: 1.5,
                }}
            >
                {onCancel ? (
                    <Button type="button" variant="text" color="inherit" onClick={onCancel}>
                        {t('common.cancel')}
                    </Button>
                ) : null}
                <Button
                    type="submit"
                    variant="contained"
                    disabled={showPassword && !password}
                    sx={{ py: 1.25 }}
                >
                    {t('account.totp.continue')}
                </Button>
            </Box>
        </Box>
    );
}
