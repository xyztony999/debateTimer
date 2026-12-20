import React, { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useFeedback } from '../../context/FeedbackContext';
import { useAuth } from '../../context/AuthContext';
import { authService } from '../../services/authService';
import { formatDateTime } from '../../utils/dateTime';
import { noticeLanguage } from '../../utils/authFlow';
import {
    classifyEmailRequestFailure,
    dismissEmailPrompt,
    emailPromptDismissed,
    normalizeEmailAddress,
} from '../../utils/recovery';

const MONO = { fontFamily: 'Monaco, Consolas, "Courier New", monospace' };

/**
 * The account's email (R23, S-01-account PageSpec §5.4): bind it, watch the
 * verification through, change it. Everything here exists only while the
 * server delivers mail (`mailReady` from STATUS) — without SMTP the whole
 * card is absent, the prompt included, because recovery then goes through an
 * administrator anyway (D110).
 *
 * The card is a three-state machine read off /me: nothing bound, a pending
 * verification, or a verified address. Starting a binding or a change first
 * submits without the password; if the server asks for the proof
 * (PASSWORD_REQUIRED), the password box opens and every later submit carries
 * it (D111) — one request is saved compared with asking up front, and a
 * refused proof never burns the per-account send quota (S-01 API W-3 note).
 */
export default function EmailCard({ inputRef }) {
    const { t, i18n } = useTranslation();
    const { user, status, refresh } = useAuth();
    const { notify } = useFeedback();

    const [address, setAddress] = useState('');
    const [changing, setChanging] = useState(false); // verified → input open
    const [needsPassword, setNeedsPassword] = useState(false);
    const [password, setPassword] = useState('');
    const [failure, setFailure] = useState(null); // { severity, text }
    const [submitting, setSubmitting] = useState(false);
    // What this card just sent, until /me catches up — the response carries
    // no address, so the "pending" view would otherwise flicker back.
    const [sentAddress, setSentAddress] = useState(null);
    const [sentAt, setSentAt] = useState(null);

    const email = typeof user?.email === 'string' && user.email ? user.email : null;
    const pendingAddress = user?.emailPending?.address || sentAddress;
    const pendingAt = user?.emailPending?.requestedAt ?? sentAt;
    // The input is for a fresh bind or a change. While a verification is
    // pending, re-sending targets that pending address, so the box is closed
    // regardless of whether an older address is already verified (spec §5.4:
    // only a verified account gets a "change" entry while pending).
    const showInput = changing || (email === null && !pendingAddress);

    if (status?.mailReady !== true) {
        return null;
    }

    const submit = async (event) => {
        event.preventDefault();
        if (submitting) {
            return;
        }
        // An open input always wins: it is a fresh bind or a change, which
        // overwrites the pending candidate server-side. Without an input
        // (the pending view) this form re-sends to the pending address.
        const target = showInput ? normalizeEmailAddress(address) : pendingAddress;
        if (!target) {
            return;
        }
        setFailure(null);
        setSubmitting(true);
        try {
            const result = await authService.requestEmailVerification(target, {
                ...(needsPassword && password ? { password } : {}),
                lng: noticeLanguage(i18n.language),
            });
            if (result.success) {
                setNeedsPassword(false);
                setPassword('');
                setChanging(false);
                setSentAddress(target);
                setSentAt(Date.now());
                notify(t('account.email.requested'), { severity: 'success' });
                await refresh();
                return;
            }
            const classified = classifyEmailRequestFailure(result);
            if (classified.kind === 'passwordRequired') {
                // The proof was not given yet: the box opens. Whether the
                // password is right is answered by the next submit.
                setNeedsPassword(true);
                return;
            }
            if (classified.kind === 'tooMany') {
                setFailure({
                    severity: 'warning',
                    text: t('account.email.tooMany', { minutes: classified.minutes }),
                });
                return;
            }
            if (classified.kind === 'emailInvalid') {
                setFailure({ severity: 'error', text: t('account.email.invalid') });
                return;
            }
            if (classified.kind === 'taken') {
                // The input keeps its value: another address can be tried at
                // once (the pending candidate on the server stays too).
                setFailure({ severity: 'error', text: t('account.email.taken') });
                return;
            }
            if (classified.kind === 'wrongPassword') {
                setFailure({ severity: 'error', text: t('account.email.wrongPassword') });
                return;
            }
            setFailure({ severity: 'error', text: classified.message });
        } finally {
            setSubmitting(false);
        }
    };

    const openChange = () => {
        setChanging(true);
        setFailure(null);
    };
    const cancelChange = () => {
        setChanging(false);
        setNeedsPassword(false);
        setFailure(null);
    };

    const submitLabel = changing
        ? t('account.email.change')
        : pendingAddress
            ? t('account.email.resend')
            : t('account.email.bind');
    const showActions = showInput || Boolean(pendingAddress);

    return (
        <Card>
            <CardHeader title={t('account.email.cardTitle')} subheader={t('account.email.cardDesc')} />
            <CardContent>
                <Stack spacing={2}>
                    {failure ? <Alert severity={failure.severity}>{failure.text}</Alert> : null}

                    {pendingAddress && !changing ? (
                        <Stack spacing={1}>
                            <Typography variant="body2" sx={{ lineHeight: 1.6 }}>
                                {t('account.email.pendingSince', {
                                    address: pendingAddress,
                                    time: formatDateTime(pendingAt, i18n.language),
                                })}
                            </Typography>
                            {email ? (
                                <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                                    {t('account.email.changeHint')}
                                </Typography>
                            ) : null}
                        </Stack>
                    ) : null}

                    {email && !changing ? (
                        <Typography variant="body2" sx={{ lineHeight: 1.6, wordBreak: 'break-all' }}>
                            <Box component="span" sx={MONO}>{email}</Box>
                            {' · '}
                            {t('account.email.verified')}
                        </Typography>
                    ) : null}

                    {showActions ? (
                        // noValidate: the format rule is the server's — its
                        // 400 EMAIL_FORMAT answer has its own inline wording.
                        <Stack spacing={2} component="form" onSubmit={submit} noValidate>
                            {showInput ? (
                                <TextField
                                    required
                                    type="email"
                                    name="email"
                                    autoComplete="email"
                                    label={t('account.email.addressLabel')}
                                    value={address}
                                    onChange={(e) => setAddress(e.target.value)}
                                    disabled={submitting}
                                    fullWidth
                                    inputRef={inputRef}
                                />
                            ) : null}
                            {needsPassword ? (
                                <Stack spacing={0.5}>
                                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                                        {t('account.email.passwordPrompt')}
                                    </Typography>
                                    <TextField
                                        required
                                        type="password"
                                        autoComplete="current-password"
                                        label={t('auth.password')}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        disabled={submitting}
                                        autoFocus
                                    />
                                </Stack>
                            ) : null}
                            <Stack direction="row" useFlexGap spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                                <Button type="submit" variant="contained" disabled={submitting}>
                                    {submitLabel}
                                </Button>
                                {changing && email ? (
                                    <Button type="button" color="inherit" disabled={submitting} onClick={cancelChange}>
                                        {t('common.cancel')}
                                    </Button>
                                ) : null}
                            </Stack>
                        </Stack>
                    ) : (
                        <Button variant="outlined" onClick={openChange}>
                            {t('account.email.change')}
                        </Button>
                    )}

                    {/* A verified account waiting on a change can start another
                        change straight away; it overwrites the pending one. */}
                    {email && pendingAddress && !changing ? (
                        <Button variant="outlined" onClick={openChange}>
                            {t('account.email.change')}
                        </Button>
                    ) : null}
                </Stack>
            </CardContent>
        </Card>
    );
}

/**
 * The one-time "add an email" prompt (D86, FX-19a~19c). It shows for every
 * account without a bound email — new users see it once — and the dismissal
 * lives only in this browser's localStorage. "Add email" just puts the cursor
 * in the address box below; the prompt itself holds no form.
 */
export function EmailPrompt({ onFocusAddress }) {
    const { t } = useTranslation();
    const [dismissed, setDismissed] = useState(() => emailPromptDismissed());

    if (dismissed) {
        return null;
    }

    const dismiss = () => {
        dismissEmailPrompt();
        setDismissed(true);
    };

    return (
        // 走查 W：窄屏（375）右侧常驻的两个按钮把正文挤成约 10 字宽的窄列——
        // 按钮组改为窄屏排到文字下方（纵向堆叠），sm 起仍在文字右侧。
        <Alert severity="info">
            <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={{ xs: 1.5, sm: 2 }}
                sx={{ alignItems: { sm: 'center' }, justifyContent: { sm: 'space-between' } }}
            >
                <Box>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>
                        {t('account.email.promptTitle')}
                    </Typography>
                    <Typography variant="body2" sx={{ lineHeight: 1.6 }}>
                        {t('account.email.promptBody')}
                    </Typography>
                </Box>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                    <Button color="inherit" size="small" onClick={onFocusAddress}>
                        {t('account.email.bind')}
                    </Button>
                    <Button color="inherit" size="small" onClick={dismiss}>
                        {t('account.email.promptDismiss')}
                    </Button>
                </Stack>
            </Stack>
        </Alert>
    );
}

/**
 * The block the "Account and security" section renders: the prompt above the
 * card, the card itself, wired so the prompt's button focuses the address
 * box. Both disappear together when the server has no mail configured.
 */
export function EmailSection() {
    const { user, status } = useAuth();
    const inputRef = useRef(null);

    if (status?.mailReady !== true) {
        return null;
    }

    const hasEmail = Boolean(user?.email);
    const focusAddress = () => {
        inputRef.current?.focus();
    };

    return (
        <Stack spacing={2}>
            {!hasEmail ? <EmailPrompt onFocusAddress={focusAddress} /> : null}
            <EmailCard inputRef={inputRef} />
        </Stack>
    );
}
