import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../../context/FeedbackContext';
import {
    createUser,
    deleteUser,
    issuePasswordResetLink,
    listUsers,
    resetTotp,
    updateUser,
} from '../../services/adminService';
import { formatDateTime } from '../../utils/dateTime';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import AreaHead from './AreaHead';

const MONO = { fontFamily: 'Monaco, Consolas, "Courier New", monospace' };

/**
 * The "Users" area (admin-page v2.0 §4.1/§4.8/§5.1, moved as it was): the
 * inline create form, the ledger with its row actions, and the one-time
 * reset-link flow. It loads only A1 — the other areas fetch their own data.
 */
export default function UsersArea() {
    const { t, i18n } = useTranslation();
    const theme = useTheme();
    // Only the layout for the actual viewport is rendered (MailArea's
    // isWide pattern) — no hidden duplicate in the DOM for locators to trip
    // on. md (≈900px) is the admin skeleton's own compact breakpoint: the
    // seven columns measured 864px of content, wider than any card below it.
    const isWide = useMediaQuery(theme.breakpoints.up('md'));
    const { user } = useAuth();
    const { confirm, notify } = useFeedback();

    const [users, setUsers] = useState([]);
    const [error, setError] = useState('');
    const [newUsername, setNewUsername] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [newRole, setNewRole] = useState('user');

    // One-time reset link (R23 §4.8): { name, link } while the dialog shows
    // it, null otherwise. The link exists only here and in the clipboard.
    const [resetLink, setResetLink] = useState(null);
    // The row whose link is being issued, from the accepted confirmation
    // until the dialog closes — its actions stay disabled meanwhile.
    const [issuingFor, setIssuingFor] = useState(null);
    const linkInputRef = useRef(null);

    const refresh = useCallback(async () => {
        const result = await listUsers();
        if (!result.success) {
            setError(result.message);
            return;
        }
        setError('');
        setUsers(result.data);
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    const handleCreate = async (event) => {
        event.preventDefault();
        const result = await createUser({
            username: newUsername.trim(),
            password: newPassword,
            role: newRole,
        });
        if (!result.success) {
            setError(result.message);
            return;
        }
        setNewUsername('');
        setNewPassword('');
        setNewRole('user');
        await refresh();
    };

    // One-time reset link (R23 admin-page §4.8): confirmation first, then the
    // issuing request, then the dialog that shows the link exactly once. The
    // ledger does not change — A1 does not carry links — so no refresh().
    const askResetPassword = async (row) => {
        const accepted = await confirm({
            title: t('settings.confirmTitle'),
            message: t('admin.confirmResetPassword', { name: row.username }),
            confirmLabel: t('admin.resetPassword'),
            confirmColor: 'warning',
        });
        if (!accepted) {
            return;
        }
        setIssuingFor(row.id);
        const result = await issuePasswordResetLink(row.id);
        if (!result.success) {
            setIssuingFor(null);
            setError(result.message);
            return;
        }
        setResetLink({ name: row.username, link: result.data?.resetLink ?? '' });
    };

    const closeResetLink = () => {
        const issued = resetLink;
        setResetLink(null);
        setIssuingFor(null);
        if (issued?.name) {
            notify(t('admin.resetPasswordDone', { name: issued.name }), { severity: 'success' });
        }
    };

    // The row action buttons, rendered by both the ledger's action column
    // (sm+) and the stacked per-account view (<600px): one source of truth
    // for the confirm flows and their disabled states (FX-024 列序不变).
    const renderActions = (row) => (
        <>
            {/* Only for someone else's account that has it on: the
                administrator rebinds their own on the settings page. */}
            {row.totpEnabled === true && row.id !== user?.id
                ? (
                    <Button
                        size="small"
                        color="warning"
                        disabled={issuingFor === row.id}
                        onClick={async () => {
                            const accepted = await confirm({
                                title: t('settings.confirmTitle'),
                                message: t('admin.confirmResetTotp', { name: row.username }),
                                confirmColor: 'warning',
                            });
                            if (!accepted) {
                                return;
                            }
                            const result = await resetTotp(row.id);
                            if (!result.success) setError(result.message);
                            else {
                                notify(t('admin.totpResetDone'), { severity: 'success' });
                                await refresh();
                            }
                        }}
                    >
                        {t('admin.resetTotp')}
                    </Button>
                )
                : null}
            {/* One-time reset link (R23 §4.8): shown on every other row — a
                link is handed over by the administrator, so it exists
                regardless of the account's email or disabled state. The
                administrator's own row has none: that way out is the server
                script. */}
            {row.id !== user?.id ? (
                <Button
                    size="small"
                    color="warning"
                    disabled={issuingFor === row.id}
                    onClick={() => askResetPassword(row)}
                >
                    {t('admin.resetPassword')}
                </Button>
            ) : null}
            <Button
                size="small"
                disabled={row.id === user?.id || issuingFor === row.id}
                onClick={async () => {
                    const result = await updateUser(row.id, { disabled: !row.disabled });
                    if (!result.success) setError(result.message);
                    else await refresh();
                }}
            >
                {row.disabled ? t('admin.enable') : t('admin.disable')}
            </Button>
            <Button
                size="small"
                disabled={(row.id === user?.id && row.role === 'admin') || issuingFor === row.id}
                onClick={async () => {
                    const result = await updateUser(row.id, {
                        role: row.role === 'admin' ? 'user' : 'admin',
                    });
                    if (!result.success) setError(result.message);
                    else await refresh();
                }}
            >
                {row.role === 'admin' ? t('admin.makeUser') : t('admin.makeAdmin')}
            </Button>
            <Button
                size="small"
                color="error"
                disabled={row.id === user?.id || issuingFor === row.id}
                onClick={async () => {
                    const accepted = await confirm({
                        title: t('settings.confirmTitle'),
                        message: t('admin.confirmDeleteUser', { name: row.username }),
                        confirmLabel: t('common.delete'),
                        confirmColor: 'error',
                    });
                    if (!accepted) {
                        return;
                    }
                    const result = await deleteUser(row.id);
                    if (!result.success) setError(result.message);
                    else await refresh();
                }}
            >
                {t('admin.delete')}
            </Button>
        </>
    );

    // The two-line email cell content (FX-025a): the masked address — a
    // pending candidate when there is no verified one — over its status
    // word. All three values arrive masked or absent from the server
    // (DA-12/DA-14); the full address never reaches this page. Pending is a
    // neutral chip: waiting is neither done nor wrong. The address never
    // wraps in the table (nowrap via the table root; 走查 W: 1280 中文也要
    // 单行) — the column takes the width it needs. Only the stacked <900px
    // view folds a long masked address (overflow-wrap, never break-all).
    const renderEmailCell = (row) => (
        <Stack spacing={0.25}>
            <Typography variant="body2">
                {row.emailStatus === 'verified'
                    ? (row.emailMasked || '—')
                    : (row.emailPendingMasked || '—')}
            </Typography>
            <EmailStatusLabel status={row.emailStatus} />
        </Stack>
    );

    // Sticky-right action column: the ledger keeps its column order
    // (FX-024) but the actions stop living outside the viewport — they stay
    // pinned while the data columns scroll in the narrow md band where the
    // full table is a few dozen pixels over.
    const actionCellSx = {
        position: 'sticky',
        right: 0,
        bgcolor: 'background.paper',
    };

    return (
        <Box>
            <AreaHead titleKey="admin.nav.users" descKey="admin.usersDesc" />
            {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
            <Card>
                <CardContent>
                    <Stack
                        component="form"
                        onSubmit={handleCreate}
                        direction={{ xs: 'column', md: 'row' }}
                        spacing={2}
                        sx={{ mb: 3 }}
                    >
                        <TextField
                            size="small"
                            required
                            label={t('auth.username')}
                            value={newUsername}
                            onChange={(e) => setNewUsername(e.target.value)}
                        />
                        <TextField
                            size="small"
                            required
                            type="password"
                            label={t('auth.password')}
                            value={newPassword}
                            onChange={(e) => setNewPassword(e.target.value)}
                        />
                        <FormControl size="small" sx={{ minWidth: 140 }}>
                            <InputLabel id="new-role-label">{t('admin.role')}</InputLabel>
                            <Select
                                labelId="new-role-label"
                                label={t('admin.role')}
                                value={newRole}
                                onChange={(e) => setNewRole(e.target.value)}
                            >
                                <MenuItem value="user">{t('admin.roleUser')}</MenuItem>
                                <MenuItem value="admin">{t('admin.roleAdmin')}</MenuItem>
                            </Select>
                        </FormControl>
                        <Button type="submit" variant="contained">{t('admin.createUser')}</Button>
                    </Stack>

                    {/* Ledger table from md (≈900px, the admin skeleton's own
                        compact breakpoint) up: the seven columns measured
                        864px of content, so anything narrower pushed the
                        Registered column behind the actions — below md the
                        same data folds into a stacked per-account view
                        instead of hiding behind an inner scroll. The table
                        keeps its headers even when the ledger is empty; the
                        empty sentence sits in a spanning row (admin-page
                        §4.5/G4, template ledger pattern). */}
                    {isWide ? (
                    <Box sx={{ overflowX: 'auto' }}>
                        <Table size="small" sx={{ whiteSpace: 'nowrap' }}>
                            <TableHead>
                                <TableRow>
                                    <TableCell>{t('auth.username')}</TableCell>
                                    <TableCell>{t('admin.role')}</TableCell>
                                    <TableCell>{t('admin.status')}</TableCell>
                                    <TableCell>{t('admin.email')}</TableCell>
                                    <TableCell>{t('admin.totpStatus')}</TableCell>
                                    <TableCell>{t('admin.createdAt')}</TableCell>
                                    <TableCell align="right" sx={actionCellSx}>{t('admin.actions')}</TableCell>
                                </TableRow>
                            </TableHead>
                            <TableBody>
                                {users.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={7}>{t('admin.usersEmpty')}</TableCell>
                                    </TableRow>
                                ) : users.map((row) => (
                                    <TableRow key={row.id}>
                                        <TableCell>{row.username}</TableCell>
                                        <TableCell>
                                            <Chip size="small" label={row.role === 'admin' ? t('admin.roleAdmin') : t('admin.roleUser')} />
                                        </TableCell>
                                        <TableCell>
                                            {row.disabled ? t('admin.disabled') : t('admin.active')}
                                        </TableCell>
                                        <TableCell>{renderEmailCell(row)}</TableCell>
                                        <TableCell>
                                            <Chip
                                                size="small"
                                                color={row.totpEnabled === true ? 'success' : 'default'}
                                                label={row.totpEnabled === true ? t('admin.totpOn') : t('admin.totpOff')}
                                            />
                                        </TableCell>
                                        <TableCell title={formatDateTime(row.createdAt, i18n.language, 'full') ?? undefined}>
                                            {formatDateTime(row.createdAt, i18n.language) ?? '—'}
                                        </TableCell>
                                        <TableCell align="right" sx={actionCellSx}>
                                            <Stack
                                                direction="row"
                                                spacing={1}
                                                sx={{ justifyContent: 'flex-end', flexWrap: 'wrap', rowGap: 1 }}
                                            >
                                                {renderActions(row)}
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>
                    ) : (
                    /* <900px: each account reads as one block. The field
                        labels are the ledger's own column headers (D117: 同一
                        东西同名), so nothing is renamed for the narrow form. */
                    <Box>
                        {users.length === 0 ? (
                            <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                                {t('admin.usersEmpty')}
                            </Typography>
                        ) : users.map((row) => (
                            <Box key={row.id} sx={{ py: 2, borderBottom: 1, borderColor: 'divider' }}>
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}
                                >
                                    <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 500 }}>
                                        {row.username}
                                    </Typography>
                                    <Chip size="small" label={row.role === 'admin' ? t('admin.roleAdmin') : t('admin.roleUser')} />
                                    <Chip
                                        size="small"
                                        color={row.totpEnabled === true ? 'success' : 'default'}
                                        label={row.totpEnabled === true ? t('admin.totpOn') : t('admin.totpOff')}
                                    />
                                </Stack>
                                <Stack spacing={0.75} sx={{ mt: 1.5 }}>
                                    <Typography variant="body2">
                                        <Box component="span" sx={{ color: 'text.secondary' }}>{t('admin.status')} </Box>
                                        {row.disabled ? t('admin.disabled') : t('admin.active')}
                                    </Typography>
                                    <Box>
                                        <Typography variant="body2">
                                            <Box component="span" sx={{ color: 'text.secondary' }}>{t('admin.email')} </Box>
                                            <Box component="span" sx={{ overflowWrap: 'anywhere' }}>
                                                {row.emailStatus === 'verified'
                                                    ? (row.emailMasked || '—')
                                                    : (row.emailPendingMasked || '—')}
                                            </Box>
                                        </Typography>
                                        <EmailStatusLabel status={row.emailStatus} />
                                    </Box>
                                    <Typography variant="body2">
                                        <Box component="span" sx={{ color: 'text.secondary' }}>{t('admin.createdAt')} </Box>
                                        {formatDateTime(row.createdAt, i18n.language) ?? '—'}
                                    </Typography>
                                </Stack>
                                <Stack direction="row" spacing={1} sx={{ mt: 1.5, flexWrap: 'wrap', rowGap: 1 }}>
                                    {renderActions(row)}
                                </Stack>
                            </Box>
                        ))}
                    </Box>
                    )}
                </CardContent>
            </Card>

            <ResetLinkDialog info={resetLink} inputRef={linkInputRef} onClose={closeResetLink} />
        </Box>
    );
}

/**
 * The status word under the masked address (FX-025a, EP-IDENT-12): verified
 * as a success chip, pending as a neutral one, unbound as plain small text
 * with no chip at all. A row from a server predating the field reads as
 * unbound — the honest rendering of "nothing known".
 */
function EmailStatusLabel({ status }) {
    const { t } = useTranslation();
    if (status === 'verified') {
        return <Chip size="small" color="success" label={t('admin.emailStatusVerified')} sx={{ alignSelf: 'flex-start' }} />;
    }
    if (status === 'pending') {
        return <Chip size="small" label={t('admin.emailStatusPending')} sx={{ alignSelf: 'flex-start' }} />;
    }
    return (
        <Typography variant="caption" color="text.secondary">
            {t('admin.emailStatusUnbound')}
        </Typography>
    );
}

/**
 * The dialog that shows a freshly issued reset link (R23 admin-page §4.8).
 * The link is shown once: the backdrop and Escape do nothing — the only way
 * out is "Done", and after that the link exists solely in the recipient's
 * hands (the server keeps its hash). Copying falls back to selecting the
 * input's text, never to an error.
 */
function ResetLinkDialog({ info, inputRef, onClose }) {
    const { t } = useTranslation();
    const [copied, setCopied] = useState(false);
    const revertTimerRef = useRef(null);

    useEffect(() => () => clearTimeout(revertTimerRef.current), []);

    if (!info) {
        return null;
    }

    const copy = async () => {
        let copiedToClipboard = false;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(info.link);
                copiedToClipboard = true;
            }
        } catch {
            // Fall through to selecting the text.
        }
        if (!copiedToClipboard && inputRef.current?.select) {
            // No clipboard (insecure context, permission denied): the link is
            // selected on screen so it can be copied by hand; not an error.
            inputRef.current.select();
            return;
        }
        setCopied(true);
        clearTimeout(revertTimerRef.current);
        revertTimerRef.current = setTimeout(() => setCopied(false), 2000);
    };

    return (
        <Dialog
            open
            fullWidth
            maxWidth="sm"
            aria-labelledby="reset-link-title"
        >
            <DialogTitle id="reset-link-title">{t('admin.resetLinkTitle')}</DialogTitle>
            <DialogContent>
                <Stack spacing={2} sx={{ pt: 0.5 }}>
                    <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.6 }}>
                        {t('admin.resetLinkDesc', { name: info.name })}
                    </Typography>
                    <TextField
                        fullWidth
                        value={info.link}
                        inputRef={inputRef}
                        onFocus={(event) => event.target.select()}
                        slotProps={{
                            input: {
                                readOnly: true,
                                sx: MONO,
                            },
                        }}
                    />
                    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                        <Button variant="contained" onClick={copy}>
                            {copied ? t('admin.resetLinkCopied') : t('admin.resetLinkCopy')}
                        </Button>
                        <Button variant="text" color="inherit" onClick={onClose}>
                            {t('admin.resetLinkDone')}
                        </Button>
                    </Stack>
                </Stack>
            </DialogContent>
        </Dialog>
    );
}
