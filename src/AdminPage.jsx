import React, { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Chip from '@mui/material/Chip';
import Container from '@mui/material/Container';
import Dialog from '@mui/material/Dialog';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import IconButton from '@mui/material/IconButton';
import InputLabel from '@mui/material/InputLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import Switch from '@mui/material/Switch';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import LanguageSwitcher from './components/LanguageSwitcher';
import { useAuth } from './context/AuthContext';
import { useColorMode } from './context/ColorModeContext';
import { useFeedback } from './context/FeedbackContext';
import {
    createUser,
    deleteConfigurationById,
    deleteUser,
    getRegistrationSetting,
    issuePasswordResetLink,
    listAllConfigurations,
    listUsers,
    resetTotp,
    updateRegistrationSetting,
    updateUser,
} from './services/adminService';
import GalleryService from './services/GalleryService';
import { accountService } from './services/accountService';
import { copyText } from './utils/clipboard';
import { formatDateTime } from './utils/dateTime';

const MONO = { fontFamily: 'Monaco, Consolas, "Courier New", monospace' };

// Only the admin page shows the audit log: it is downloaded when the page is
// opened, not with the timer or the sign-in page.
const AuditLogCard = lazy(() => import('./components/admin/AuditLogCard'));
// Same for the announcement card (R21): a notice is written rarely, but the
// card still loads only when an administrator opens this page.
const AnnouncementCard = lazy(() => import('./components/admin/AnnouncementCard'));

export default function AdminPage() {
    const navigate = useNavigate();
    const { t, i18n } = useTranslation();
    const { user, logout } = useAuth();
    const { darkMode, toggleDarkMode } = useColorMode();
    const { confirm, notify } = useFeedback();

    const [users, setUsers] = useState([]);
    const [configs, setConfigs] = useState([]);
    const [registration, setRegistration] = useState(null);
    const [regBusy, setRegBusy] = useState(false);
    const [error, setError] = useState('');
    const [totpUnavailable, setTotpUnavailable] = useState(false);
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
        const [usersResult, configsResult, registrationResult] = await Promise.all([
            listUsers(),
            listAllConfigurations(),
            getRegistrationSetting(),
        ]);
        if (!usersResult.success) {
            setError(usersResult.message);
            return;
        }
        if (!configsResult.success) {
            setError(configsResult.message);
            return;
        }
        if (!registrationResult.success) {
            setError(registrationResult.message);
            return;
        }
        setError('');
        setUsers(usersResult.data);
        setConfigs(configsResult.data);
        setRegistration(registrationResult.data);
    }, []);

    useEffect(() => {
        document.body.classList.add('settings-body');
        refresh();
        return () => {
            document.body.classList.remove('settings-body');
        };
    }, [refresh]);

    // Administrators must bind an authenticator — but only once the server has
    // the key for it. Without that key the requirement is quietly inactive, so
    // the page says so. A failed read shows nothing: this is a hint, not a gate.
    useEffect(() => {
        let cancelled = false;
        accountService.getTotpStatus().then((result) => {
            if (!cancelled && result.success && result.data?.available === false) {
                setTotpUnavailable(true);
            }
        });
        return () => {
            cancelled = true;
        };
    }, []);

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

    // Controlled switch: the checked value only moves after the PUT succeeds,
    // so a failed request springs the toggle back to the stored state.
    const handleRegistrationToggle = async (nextOpen) => {
        setRegBusy(true);
        const result = await updateRegistrationSetting(nextOpen);
        setRegBusy(false);
        if (!result.success) {
            setError(result.message);
            return;
        }
        setRegistration(result.data);
    };

    // Who last moved the registration switch, or that nobody has (the server
    // default is in force). Says nothing when an admin-set value has no time.
    const registrationNote = registration?.source === 'admin' && registration.updatedAt
        ? t('admin.regLastChanged', {
            name: registration.updatedBy || '—',
            time: formatDateTime(registration.updatedAt, i18n.language),
        })
        : registration?.source === 'env'
            ? t('admin.regNeverSet', {
                state: registration.registrationOpen ? t('admin.stateOpen') : t('admin.stateClosed'),
            })
            : '';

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

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', pb: 6 }}>
            <AppBar
                position="sticky"
                elevation={0}
                color={darkMode ? 'default' : 'primary'}
                sx={{
                    borderBottom: 1,
                    borderColor: 'divider',
                    ...(darkMode
                        ? { bgcolor: 'background.paper', color: 'text.primary', backgroundImage: 'none' }
                        : {}),
                }}
            >
                <Toolbar sx={{ gap: 1, flexWrap: 'wrap' }}>
                    <Tooltip title={t('settings.backToTimer')}>
                        <IconButton color="inherit" onClick={() => navigate('/')} aria-label={t('settings.backToTimer')}>
                            <ArrowBackIcon />
                        </IconButton>
                    </Tooltip>
                    <Typography variant="h6" sx={{ flexGrow: 1, fontWeight: 500 }}>
                        {t('admin.title')}
                    </Typography>
                    <LanguageSwitcher variant="mui" size="small" />
                    <Tooltip title={darkMode ? t('timer.darkLight') : t('timer.darkDark')}>
                        <IconButton color="inherit" onClick={toggleDarkMode}>
                            {darkMode ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
                        </IconButton>
                    </Tooltip>
                    <Button color="inherit" onClick={async () => { await logout(); navigate('/login'); }}>
                        {t('auth.logout')}
                    </Button>
                </Toolbar>
            </AppBar>

            <Container maxWidth="lg" sx={{ pt: 3 }}>
                <Typography variant="body1" color="text.secondary" sx={{ mb: 3 }}>
                    {t('admin.subtitle')}
                </Typography>
                {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
                {totpUnavailable
                    ? <Alert severity="warning" sx={{ mb: 2 }}>{t('admin.totpUnavailableBanner')}</Alert>
                    : null}

                <Stack spacing={3}>
                    <Card>
                        <CardHeader title={t('admin.usersTitle')} subheader={t('admin.usersDesc')} />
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
                                            <TableCell align="right">{t('admin.actions')}</TableCell>
                                        </TableRow>
                                    </TableHead>
                                    <TableBody>
                                        {users.map((row) => (
                                            <TableRow key={row.id}>
                                                <TableCell>{row.username}</TableCell>
                                                <TableCell>
                                                    <Chip size="small" label={row.role === 'admin' ? t('admin.roleAdmin') : t('admin.roleUser')} />
                                                </TableCell>
                                                <TableCell>
                                                    {row.disabled ? t('admin.disabled') : t('admin.active')}
                                                </TableCell>
                                                {/* Already masked by the server (a***@example.com); the
                                                    full address never reaches this page (DA-12). */}
                                                <TableCell>{row.emailMasked || '—'}</TableCell>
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
                                                <TableCell align="right">
                                                    <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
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
                                                        {/* One-time reset link (R23 §4.8): shown on every
                                                            other row — a link is handed over by the
                                                            administrator, so it exists regardless of the
                                                            account's email or disabled state. The
                                                            administrator's own row has none: that way
                                                            out is the server script. */}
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
                                                    </Stack>
                                                </TableCell>
                                            </TableRow>
                                        ))}
                                    </TableBody>
                                </Table>
                            </Box>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader title={t('admin.templatesTitle')} subheader={t('admin.templatesDesc')} />
                        <CardContent>
                            <Table size="small">
                                <TableHead>
                                    <TableRow>
                                        <TableCell>{t('settings.templateCurrent')}</TableCell>
                                        <TableCell>{t('admin.owner')}</TableCell>
                                        <TableCell>{t('share.status')}</TableCell>
                                        <TableCell align="right">{t('admin.actions')}</TableCell>
                                    </TableRow>
                                </TableHead>
                                <TableBody>
                                    {configs.map((row) => (
                                        <TableRow key={row.id}>
                                            <TableCell>{row.name}</TableCell>
                                            <TableCell>{row.ownerUsername || row.ownerId}</TableCell>
                                            <TableCell>
                                                {row.shareEnabled ? t('share.enabled') : t('share.disabled')}
                                                {row.isPublic ? (
                                                    <Chip size="small" color="primary" label={t('gallery.publicChip')} sx={{ ml: 1 }} />
                                                ) : null}
                                            </TableCell>
                                            <TableCell align="right">
                                                <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                                                    <Button
                                                        size="small"
                                                        onClick={() => navigate(
                                                            `/settings?ownerId=${encodeURIComponent(row.ownerId)}`
                                                            + `&name=${encodeURIComponent(row.name)}`,
                                                        )}
                                                    >
                                                        {t('admin.editTemplate')}
                                                    </Button>
                                                    {row.shareToken ? (
                                                        <Button
                                                            size="small"
                                                            onClick={() => {
                                                                const opened = window.open(
                                                                    `/display/${row.shareToken}`,
                                                                    '_blank',
                                                                    'noopener,noreferrer',
                                                                );
                                                                if (opened) {
                                                                    opened.opener = null;
                                                                }
                                                            }}
                                                        >
                                                            {t('share.openDisplay')}
                                                        </Button>
                                                    ) : null}
                                                    {row.isPublic ? (
                                                        <Button
                                                            size="small"
                                                            color="warning"
                                                            onClick={async () => {
                                                                const accepted = await confirm({
                                                                    title: t('settings.confirmTitle'),
                                                                    message: t('gallery.unpublishConfirm', { name: row.name }),
                                                                    confirmColor: 'warning',
                                                                });
                                                                if (!accepted) {
                                                                    return;
                                                                }
                                                                const result = await GalleryService.unpublish(row.id);
                                                                if (!result.success) setError(result.message);
                                                                else await refresh();
                                                            }}
                                                        >
                                                            {t('gallery.unpublish')}
                                                        </Button>
                                                    ) : null}
                                                    <Button
                                                        size="small"
                                                        color="error"
                                                        onClick={async () => {
                                                            const accepted = await confirm({
                                                                title: t('settings.confirmTitle'),
                                                                message: t('admin.confirmDeleteTemplate', { name: row.name }),
                                                                confirmLabel: t('common.delete'),
                                                                confirmColor: 'error',
                                                            });
                                                            if (!accepted) {
                                                                return;
                                                            }
                                                            const result = await deleteConfigurationById(row.id);
                                                            if (!result.success) setError(result.message);
                                                            else await refresh();
                                                        }}
                                                    >
                                                        {t('admin.delete')}
                                                    </Button>
                                                </Stack>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader title={t('admin.registrationTitle')} subheader={t('admin.registrationDesc')} />
                        <CardContent>
                            <FormControlLabel
                                control={(
                                    <Switch
                                        checked={Boolean(registration?.registrationOpen)}
                                        disabled={regBusy || !registration}
                                        onChange={(e) => handleRegistrationToggle(e.target.checked)}
                                    />
                                )}
                                label={registration?.registrationOpen
                                    ? t('admin.registrationOn')
                                    : t('admin.registrationOff')}
                            />
                            {registrationNote
                                ? (
                                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                                        {registrationNote}
                                    </Typography>
                                )
                                : null}
                        </CardContent>
                    </Card>

                    <Suspense fallback={null}>
                        <AuditLogCard />
                    </Suspense>
                    <Suspense fallback={null}>
                        <AnnouncementCard />
                    </Suspense>
                </Stack>
            </Container>

            <ResetLinkDialog info={resetLink} inputRef={linkInputRef} onClose={closeResetLink} />
        </Box>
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
