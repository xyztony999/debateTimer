import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import IconButton from '@mui/material/IconButton';
import LinearProgress from '@mui/material/LinearProgress';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import CloseIcon from '@mui/icons-material/Close';
import { useFeedback } from '../../context/FeedbackContext';
import { accountService } from '../../services/accountService';
import { formatDateTime } from '../../utils/dateTime';
import {
    classifyPasskeyRemoveFailure,
    classifyPasskeyRenameFailure,
    hasReachedPasskeyLimit,
    isLastPasskeyLocked,
    isValidPasskeyName,
    normalizePasskeyLimit,
} from '../../utils/passkeyView';
import { hasPasskeyCreationSupport } from '../../utils/webauthn';
import PasskeyAddPanel from './PasskeyAddPanel';

/** True while a dialog's own request is on its way; never closed then. */
function keepOpenWhileBusy(busy, close) {
    return (_event, _reason) => {
        if (!busy) {
            close();
        }
    };
}

const DIALOG_FORM_SX = { display: 'flex', flexDirection: 'column', gap: 2.5 };
const DIALOG_ACTIONS_SX = {
    display: 'flex',
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 1.5,
};

/**
 * The account's passkeys (S-01-account PageSpec §5.1a, FX-211~229;
 * D323~D326). Always shown: when the server has passkeys off it says why,
 * when the browser cannot create one a sentence replaces the Add button while
 * the list, rename and remove keep working.
 *
 * The status (TOTP-STATUS) is read once by the section and shared with the
 * two-step card; this card reads PASSKEY-LIST itself once passkeys are on.
 * Add runs the shared PasskeyAddPanel inside a dialog (form → waiting →
 * result); rename is one small dialog; remove asks for confirmation and then
 * the password, however recent the sign-in was.
 */
export default function PasskeyCard({ status, statusState, onRetryStatus }) {
    const { t, i18n } = useTranslation();
    const { notify, confirm } = useFeedback();

    const [list, setList] = useState(null); // { limit, passkeys }
    const [listState, setListState] = useState('idle'); // idle | loading | ready | error
    // Set when the server answers 503: passkeys are off here until the
    // status is read again (FX-213 / FX-224).
    const [unavailableLocal, setUnavailableLocal] = useState(false);
    const listSeqRef = useRef(0);
    const supported = hasPasskeyCreationSupport();

    const storeList = useCallback((data) => {
        setList({
            limit: normalizePasskeyLimit(data?.limit),
            passkeys: Array.isArray(data?.passkeys) ? data.passkeys : [],
        });
        setListState('ready');
    }, []);

    const loadList = useCallback(async () => {
        const seq = ++listSeqRef.current;
        setListState('loading');
        const result = await accountService.fetchPasskeyList();
        if (seq !== listSeqRef.current) {
            return;
        }
        if (result.success) {
            setUnavailableLocal(false);
            storeList(result.data);
            return;
        }
        if (result.status === 503) {
            setUnavailableLocal(true);
            setListState('idle');
            return;
        }
        setListState('error');
    }, [storeList]);

    // FX-211: only when the shared status says passkeys are ready.
    useEffect(() => {
        if (statusState !== 'ready' || status?.passkeyReady !== true) {
            return;
        }
        loadList();
    }, [statusState, status?.passkeyReady, loadList]);

    // --- add ----------------------------------------------------------------

    const [addOpening, setAddOpening] = useState(0);
    const [panelBusy, setPanelBusy] = useState(false);
    const openAdd = () => {
        setPanelBusy(false);
        setAddOpening((opening) => opening + 1);
    };
    const closeAdd = useCallback(() => {
        if (!panelBusy) {
            setAddOpening(0);
        }
    }, [panelBusy]);
    const handleAdded = (data) => {
        setPanelBusy(false);
        setAddOpening(0);
        notify(t('account.passkey.added'), { severity: 'success' });
        storeList(data);
    };
    const handleAddUnavailable = () => {
        setPanelBusy(false);
        setAddOpening(0);
        setUnavailableLocal(true);
        setListState('idle');
    };
    const handleAddLimitReached = () => {
        setPanelBusy(false);
        setAddOpening(0);
        loadList();
    };

    // --- rename -------------------------------------------------------------

    const [renaming, setRenaming] = useState(null);
    const [renameName, setRenameName] = useState('');
    const [renameBusy, setRenameBusy] = useState(false);
    const [renameError, setRenameError] = useState(null); // { kind: 'nameInvalid' | 'other', message? }

    const openRename = (passkey) => {
        setRenameError(null);
        setRenameName(passkey?.name ?? '');
        setRenaming(passkey);
    };
    const closeRename = useCallback(() => {
        if (!renameBusy) {
            setRenaming(null);
            setRenameError(null);
        }
    }, [renameBusy]);
    const renameValid = isValidPasskeyName(renameName);

    const submitRename = async (event) => {
        event.preventDefault();
        if (renameBusy || !renaming || !renameValid) {
            return;
        }
        setRenameBusy(true);
        setRenameError(null);
        const result = await accountService.renamePasskey(renaming.id, renameName.trim());
        setRenameBusy(false);
        if (result.success) {
            setRenaming(null);
            notify(t('account.passkey.renamed'), { severity: 'success' });
            storeList(result.data);
            return;
        }
        const failure = classifyPasskeyRenameFailure(result);
        if (failure.kind === 'nameInvalid') {
            setRenameError({ kind: 'nameInvalid' });
            return;
        }
        if (failure.kind === 'notFound') {
            setRenaming(null);
            notify(t('account.passkey.notFound'));
            loadList();
            return;
        }
        setRenameError({ kind: 'other', message: failure.message || t('common.actionFailed') });
    };

    // --- remove -------------------------------------------------------------

    const [removing, setRemoving] = useState(null);
    const [removePassword, setRemovePassword] = useState('');
    const [removeBusy, setRemoveBusy] = useState(false);
    const [removeFailure, setRemoveFailure] = useState(null); // { kind, message? }

    const askRemove = async (passkey) => {
        const accepted = await confirm({
            title: t('settings.confirmTitle'),
            message: t('account.passkey.removeConfirm', { name: passkey?.name ?? '' }),
            confirmColor: 'warning',
        });
        if (!accepted) {
            return;
        }
        setRemovePassword('');
        setRemoveFailure(null);
        setRemoving(passkey);
    };
    const closeRemove = useCallback(() => {
        if (!removeBusy) {
            setRemoving(null);
            setRemoveFailure(null);
            setRemovePassword('');
        }
    }, [removeBusy]);

    const submitRemove = async (event) => {
        event.preventDefault();
        if (removeBusy || !removing || !removePassword) {
            return;
        }
        setRemoveBusy(true);
        setRemoveFailure(null);
        const result = await accountService.removePasskey(removing.id, removePassword);
        setRemoveBusy(false);
        if (result.success) {
            setRemoving(null);
            setRemovePassword('');
            notify(t('account.passkey.removed'), { severity: 'success' });
            storeList(result.data);
            return;
        }
        const failure = classifyPasskeyRemoveFailure(result);
        if (failure.kind === 'wrongPassword') {
            setRemovePassword('');
            setRemoveFailure({ kind: 'wrongPassword' });
            return;
        }
        if (failure.kind === 'lastMethod') {
            setRemoveFailure({ kind: 'lastMethod' });
            return;
        }
        if (failure.kind === 'notFound') {
            setRemoving(null);
            setRemovePassword('');
            notify(t('account.passkey.notFound'));
            loadList();
            return;
        }
        setRemoveFailure({ kind: 'other', message: failure.message || t('common.actionFailed') });
    };

    // --- body ---------------------------------------------------------------

    const limit = normalizePasskeyLimit(list?.limit);
    const passkeys = Array.isArray(list?.passkeys) ? list.passkeys : [];
    const passkeyReady = status?.passkeyReady === true && !unavailableLocal;
    const desc = (
        <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
            {t('account.passkey.cardDesc', { limit })}
        </Typography>
    );

    let body;
    if (statusState === 'loading') {
        body = <LinearProgress aria-label={t('account.passkey.cardTitle')} />;
    } else if (statusState === 'error') {
        body = (
            <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 1 }}>
                <Alert severity="error">{t('common.loadFailed')}</Alert>
                <Button variant="outlined" size="small" onClick={onRetryStatus}>
                    {t('common.retry')}
                </Button>
            </Box>
        );
    } else if (!passkeyReady) {
        // FX-213: always a sentence, never a hidden card; no buttons, no list call.
        body = (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {desc}
                <Alert severity="info">{t('account.passkey.unavailable')}</Alert>
            </Box>
        );
    } else if (listState === 'loading' || listState === 'idle') {
        body = <LinearProgress aria-label={t('account.passkey.cardTitle')} />;
    } else if (listState === 'error') {
        body = (
            <Box sx={{ display: 'flex', flexDirection: 'row', alignItems: 'center', gap: 1 }}>
                <Alert severity="error">{t('common.loadFailed')}</Alert>
                <Button variant="outlined" size="small" onClick={loadList}>
                    {t('common.retry')}
                </Button>
            </Box>
        );
    } else {
        const reachedLimit = hasReachedPasskeyLimit(passkeys, limit);
        const removeLocked = isLastPasskeyLocked(status, passkeys.length);
        let addArea;
        if (reachedLimit) {
            addArea = (
                <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                    {t('account.passkey.full', { limit })}
                </Typography>
            );
        } else if (!supported) {
            addArea = <Alert severity="info">{t('account.passkey.unsupported')}</Alert>;
        } else {
            addArea = (
                <Button
                    variant="contained"
                    onClick={openAdd}
                    sx={{ alignSelf: 'flex-start' }}
                >
                    {t('account.passkey.add')}
                </Button>
            );
        }

        body = (
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
                {desc}
                {passkeys.length === 0 ? (
                    <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                        {t('account.passkey.empty')}
                    </Typography>
                ) : (
                    <>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                            {t('account.passkey.count', { count: passkeys.length, limit })}
                        </Typography>
                        <Box component="ul" sx={{ listStyle: 'none', m: 0, p: 0 }}>
                            {passkeys.map((passkey, index) => {
                                const addedDate = formatDateTime(passkey.addedAt, i18n.language, 'date') ?? '—';
                                const lastUsedText = passkey.lastUsedAt
                                    ? t('account.passkey.lastUsed', {
                                        date: formatDateTime(passkey.lastUsedAt, i18n.language, 'date') ?? '—',
                                    })
                                    : t('account.passkey.neverUsed');
                                return (
                                    <Box
                                        component="li"
                                        key={passkey.id ?? index}
                                        sx={{
                                            display: 'flex',
                                            flexDirection: 'row',
                                            flexWrap: 'wrap',
                                            alignItems: 'center',
                                            columnGap: 1,
                                            rowGap: 0.5,
                                            py: 1.25,
                                            borderBottom: index < passkeys.length - 1 ? 1 : 0,
                                            borderColor: 'divider',
                                        }}
                                    >
                                        <Box sx={{ flex: '1 1 180px', minWidth: 0 }}>
                                            <Typography variant="body1" sx={{ overflowWrap: 'anywhere' }}>
                                                {passkey.name}
                                            </Typography>
                                            <Typography variant="caption" component="div" sx={{ color: 'text.secondary' }}>
                                                <Box
                                                    component="span"
                                                    title={formatDateTime(passkey.addedAt, i18n.language, 'full') ?? undefined}
                                                >
                                                    {t('account.passkey.addedAt', { date: addedDate })}
                                                </Box>
                                                {' · '}
                                                <Box
                                                    component="span"
                                                    title={passkey.lastUsedAt
                                                        ? (formatDateTime(passkey.lastUsedAt, i18n.language, 'full') ?? undefined)
                                                        : undefined}
                                                >
                                                    {lastUsedText}
                                                </Box>
                                            </Typography>
                                        </Box>
                                        <Box
                                            sx={{
                                                display: 'flex',
                                                flexDirection: 'row',
                                                alignItems: 'center',
                                                gap: 0.5,
                                                ml: 'auto',
                                            }}
                                        >
                                            <Button size="small" onClick={() => openRename(passkey)}>
                                                {t('account.passkey.rename')}
                                            </Button>
                                            {removeLocked ? (
                                                <Typography
                                                    variant="caption"
                                                    sx={{ color: 'text.secondary', maxWidth: 280, lineHeight: 1.5 }}
                                                >
                                                    {t('account.passkey.lastMethod')}
                                                </Typography>
                                            ) : (
                                                <Button size="small" onClick={() => askRemove(passkey)}>
                                                    {t('account.passkey.remove')}
                                                </Button>
                                            )}
                                        </Box>
                                    </Box>
                                );
                            })}
                        </Box>
                    </>
                )}
                {addArea}
                <Typography variant="caption" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                    {t('account.passkey.domainNote')}
                </Typography>
            </Box>
        );
    }

    const removeFailureAlert = (() => {
        if (!removeFailure) {
            return null;
        }
        if (removeFailure.kind === 'wrongPassword') {
            return <Alert severity="error">{t('account.totp.wrongPassword')}</Alert>;
        }
        if (removeFailure.kind === 'lastMethod') {
            return <Alert severity="error">{t('account.passkey.lastMethod')}</Alert>;
        }
        return <Alert severity="error">{removeFailure.message || t('common.actionFailed')}</Alert>;
    })();

    return (
        <>
            <Card>
                <CardHeader title={t('account.passkey.cardTitle')} />
                <CardContent>{body}</CardContent>
            </Card>

            {/* Add (FX-221~224): the shared panel in a dialog; a request in
                flight keeps the dialog open (close icon hidden then). */}
            <Dialog
                open={addOpening > 0}
                onClose={keepOpenWhileBusy(panelBusy, closeAdd)}
                disableEscapeKeyDown={panelBusy}
                fullWidth
                maxWidth="xs"
                aria-labelledby="passkey-add-title"
            >
                <DialogTitle id="passkey-add-title" sx={{ pr: 7 }}>
                    {t('account.passkey.add')}
                    {!panelBusy ? (
                        <IconButton
                            aria-label={t('common.cancel')}
                            onClick={closeAdd}
                            sx={{ position: 'absolute', right: 8, top: 8 }}
                        >
                            <CloseIcon />
                        </IconButton>
                    ) : null}
                </DialogTitle>
                <DialogContent>
                    <Box sx={{ pt: 1.5 }}>
                        {addOpening > 0 ? (
                            <PasskeyAddPanel
                                key={addOpening}
                                status={status}
                                defaultNameNumber={passkeys.length + 1}
                                onDone={handleAdded}
                                onCancel={closeAdd}
                                onUnavailable={handleAddUnavailable}
                                onLimitReached={handleAddLimitReached}
                                onGateRequired={() => setAddOpening(0)}
                                onBusyChange={setPanelBusy}
                            />
                        ) : null}
                    </Box>
                </DialogContent>
            </Dialog>

            {/* Rename (FX-225~226). */}
            <Dialog
                open={Boolean(renaming)}
                onClose={keepOpenWhileBusy(renameBusy, closeRename)}
                disableEscapeKeyDown={renameBusy}
                fullWidth
                maxWidth="xs"
                aria-labelledby="passkey-rename-title"
            >
                <DialogTitle id="passkey-rename-title">
                    {t('account.passkey.renameTitle')}
                </DialogTitle>
                <DialogContent>
                    <Box component="form" onSubmit={submitRename} sx={{ ...DIALOG_FORM_SX, pt: 1.5 }}>
                        {renameError?.kind === 'nameInvalid' ? (
                            <Alert severity="error">{t('account.passkey.nameInvalid')}</Alert>
                        ) : null}
                        {renameError?.kind === 'other' ? (
                            <Alert severity="error">{renameError.message || t('common.actionFailed')}</Alert>
                        ) : null}
                        <TextField
                            autoFocus
                            fullWidth
                            label={t('account.passkey.nameLabel')}
                            value={renameName}
                            inputProps={{ maxLength: 64 }}
                            error={renameError?.kind === 'nameInvalid'}
                            onChange={(event) => setRenameName(event.target.value)}
                        />
                        <Box sx={DIALOG_ACTIONS_SX}>
                            <Button color="inherit" disabled={renameBusy} onClick={closeRename}>
                                {t('common.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                variant="contained"
                                disabled={renameBusy || !renameValid}
                            >
                                {t('account.passkey.save')}
                            </Button>
                        </Box>
                    </Box>
                </DialogContent>
            </Dialog>

            {/* Remove (FX-227~228): confirmation first, then the password,
                always — removing is a downgrade. */}
            <Dialog
                open={Boolean(removing)}
                onClose={keepOpenWhileBusy(removeBusy, closeRemove)}
                disableEscapeKeyDown={removeBusy}
                fullWidth
                maxWidth="xs"
                aria-labelledby="passkey-remove-title"
            >
                <DialogTitle id="passkey-remove-title">
                    {t('account.passkey.removeTitle')}
                </DialogTitle>
                <DialogContent>
                    <Box component="form" onSubmit={submitRemove} sx={DIALOG_FORM_SX}>
                        {removeFailureAlert}
                        <Typography variant="body2" sx={{ color: 'text.secondary', lineHeight: 1.6 }}>
                            {t('account.totp.passwordPrompt')}
                        </Typography>
                        <TextField
                            autoFocus
                            fullWidth
                            required
                            type="password"
                            autoComplete="current-password"
                            label={t('auth.password')}
                            value={removePassword}
                            error={removeFailure?.kind === 'wrongPassword'}
                            onChange={(event) => setRemovePassword(event.target.value)}
                        />
                        <Box sx={DIALOG_ACTIONS_SX}>
                            <Button color="inherit" disabled={removeBusy} onClick={closeRemove}>
                                {t('common.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                variant="contained"
                                color="error"
                                disabled={removeBusy || !removePassword}
                                sx={(theme) => (theme.palette.mode === 'dark'
                                    ? { bgcolor: 'error.dark', '&:hover': { bgcolor: 'error.dark' } }
                                    : undefined)}
                            >
                                {t('account.passkey.remove')}
                            </Button>
                        </Box>
                    </Box>
                </DialogContent>
            </Dialog>
        </>
    );
}
