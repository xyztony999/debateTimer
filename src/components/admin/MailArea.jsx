import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import FormHelperText from '@mui/material/FormHelperText';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { useFeedback } from '../../context/FeedbackContext';
import {
    clear as clearMailSettings,
    getCurrent as getCurrentMailSettings,
    save as saveMailSettings,
} from '../../services/mailSettingsService';
import { getCurrentTemplates, sendTest } from '../../services/mailTemplateService';
import {
    MAIL_HTML_MAX,
    MAIL_LINK_TOKEN,
    MAIL_SUBJECT_MAX,
    mailLanguageName,
    mailSubjectLength,
    mailTemplateEditParam,
    mailTemplateKey,
    parseMailTemplateEditParam,
} from '../../utils/mailTemplates';
import {
    MAIL_SECURITY_VALUES,
    buildMailSettingsPayload,
    mailSecurityLabelKey,
    mailSettingsFormValues,
    mailSettingsHeadState,
    mailSettingsIsDirty,
    mailSettingsSaveAvailable,
    mailSettingsServerErrorKey,
    validateMailSettingsForm,
} from '../../utils/mailSettings';
import { formatDateTime } from '../../utils/dateTime';
import { noticeLanguage } from '../../utils/authFlow';
import { mailMissingKeys, mailMissingSeparator } from '../../utils/overview';
import { useUnsavedGuard } from './unsavedGuard';
import { useMailTemplateEditor } from './useMailTemplateEditor';
import AreaHead from './AreaHead';

const MONO = { fontFamily: 'Monaco, Consolas, "Courier New", monospace' };

/**
 * The "Email" area (admin-page v2.0 §4.10/§4.11 → v3.0 §4.10/§5.4): four
 * blocks in order — the mail service settings form, the mail service
 * status and test send, the mail-template block in its two views (the
 * six-row list and the `?edit=<type>:<language>` editing view on the same
 * route), and the password-recovery note.
 *
 * The first two blocks share one MAIL-SET-CURRENT read (D211): the settings
 * form pre-fills from it and the status block reads its `configured` /
 * `source` / `userVisible` / `missing`; a save or clear answer is the same
 * read view and replaces that one result, so both update together.
 */
export default function MailArea() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const guard = useUnsavedGuard();

    // The area-level merged guard (FX-081): the settings form first, then the
    // template editor; both dirty asks once each, each about its own object.
    const settingsGuardRef = useRef(null);
    const templateGuardRef = useRef(null);
    useEffect(() => {
        if (!guard) {
            return undefined;
        }
        guard.setGuard(async () => {
            for (const check of [settingsGuardRef.current, templateGuardRef.current]) {
                if (typeof check === 'function' && !(await check())) {
                    return false;
                }
            }
            return true;
        });
        return () => guard.setGuard(null);
    }, [guard]);

    // The editing view is the list's route with ?edit=<type>:<language> on it
    // (D156): anything that is not one of the six templates reads as the list.
    const [searchParams] = useSearchParams();
    const target = useMemo(() => parseMailTemplateEditParam(searchParams.get('edit')), [searchParams]);

    // Blocks one and two, one shared read: loading | ready | error. A silent
    // reload (after a 503 test send) keeps the current view on screen until
    // the answer arrives, so the status block's own message stays put.
    const [mailSettings, setMailSettings] = useState(null);
    const [mailState, setMailState] = useState('loading');
    const mailRequestSeqRef = useRef(0);

    const loadMailSettings = useCallback(async ({ silent = false } = {}) => {
        const seq = ++mailRequestSeqRef.current;
        if (!silent) {
            setMailState('loading');
        }
        const result = await getCurrentMailSettings();
        if (seq !== mailRequestSeqRef.current) {
            return;
        }
        if (!result.success) {
            if (!silent) {
                setMailState('error');
            }
            return;
        }
        setMailSettings(result.data);
        setMailState('ready');
    }, []);

    useEffect(() => {
        loadMailSettings();
    }, [loadMailSettings]);

    const [templates, setTemplates] = useState(null);
    const [loadState, setLoadState] = useState('loading'); // loading | ready | error
    const requestSeqRef = useRef(0);
    // The row the editor was entered from; the list focuses it again on return.
    // State rather than a ref: it is read while rendering the list.
    const [returnFocusKey, setReturnFocusKey] = useState(null);

    const load = useCallback(async () => {
        const seq = ++requestSeqRef.current;
        setLoadState('loading');
        const result = await getCurrentTemplates();
        if (seq !== requestSeqRef.current) {
            return;
        }
        if (!result.success) {
            setLoadState('error');
            return;
        }
        setTemplates(Array.isArray(result.data?.templates) ? result.data.templates : []);
        setLoadState('ready');
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const updateTemplate = useCallback((next) => {
        setTemplates((prev) => (Array.isArray(prev)
            ? prev.map((item) => (
                item.type === next?.type && item.language === next?.language ? { ...item, ...next } : item
            ))
            : prev));
    }, []);

    const enterEdit = useCallback((row) => {
        setReturnFocusKey(mailTemplateKey(row.type, row.language));
        navigate(`/admin/mail?edit=${mailTemplateEditParam(row.type, row.language)}`);
    }, [navigate]);

    const closeEdit = useCallback(() => {
        navigate('/admin/mail');
    }, [navigate]);

    const editedRow = target && loadState === 'ready'
        ? templates?.find((item) => item.type === target.type && item.language === target.language)
        : null;
    const editing = Boolean(target);

    // A stale or hand-typed ?edit= value that names no template goes back to
    // the list instead of showing an empty editor.
    useEffect(() => {
        if (editing && loadState === 'ready' && !editedRow) {
            closeEdit();
        }
    }, [editing, loadState, editedRow, closeEdit]);

    return (
        <Box>
            <AreaHead titleKey="admin.nav.mail" />

            {/* Block one: the mail service settings form. It shares the read
                with block two (D211); loading and failure stay inside this
                card, and the status block is not rendered when the read
                failed (FX-080). On loading both blocks show one bar each. */}
            <Card>
                <CardContent>
                    {mailState === 'loading' ? (
                        <LinearProgress aria-label={t('admin.nav.mail')} />
                    ) : null}
                    {mailState === 'error' ? (
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <Alert severity="error">{t('common.loadFailed')}</Alert>
                            <Button
                                variant="outlined"
                                size="small"
                                onClick={() => loadMailSettings()}
                            >
                                {t('common.retry')}
                            </Button>
                        </Stack>
                    ) : null}
                    {mailState === 'ready' && mailSettings ? (
                        <MailSettingsForm
                            settings={mailSettings}
                            onReplace={setMailSettings}
                            guardRef={settingsGuardRef}
                        />
                    ) : null}
                </CardContent>
            </Card>

            {mailState === 'loading' ? (
                <Card sx={{ mt: 3 }}>
                    <CardContent>
                        <LinearProgress aria-label={t('admin.nav.mail')} />
                    </CardContent>
                </Card>
            ) : null}
            {mailState === 'ready' && mailSettings ? (
                <ChannelStatusCard
                    settings={mailSettings}
                    onReload={() => loadMailSettings({ silent: true })}
                />
            ) : null}

            {editing && loadState !== 'ready' ? (
                <Card sx={{ mt: 3 }}>
                    <CardContent>
                        <LinearProgress aria-label={t('admin.nav.mail')} />
                    </CardContent>
                </Card>
            ) : null}
            {editing && loadState === 'ready' && editedRow ? (
                <MailTemplateEditor
                    key={mailTemplateKey(editedRow.type, editedRow.language)}
                    row={editedRow}
                    onUpdated={updateTemplate}
                    onBack={closeEdit}
                    guardRef={templateGuardRef}
                />
            ) : null}
            {!editing ? (
                <MailTemplateList
                    templates={templates}
                    state={loadState}
                    onRetry={load}
                    onOpen={enterEdit}
                    focusKey={returnFocusKey}
                />
            ) : null}

            <Card sx={{ mt: 3 }}>
                <CardContent>
                    <Typography variant="subtitle2" gutterBottom>
                        {t('admin.mail.recoveryTitle')}
                    </Typography>
                    <Typography variant="body2" sx={{ lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>
                        {t('admin.mail.recoveryBody')}
                    </Typography>
                </CardContent>
            </Card>
        </Box>
    );
}

/**
 * Block one, the mail service settings form (admin-page v3.0 §5.4,
 * FX-070~FX-084; 设计方案 R25 §1.4 ⑦~⑬): eight fields in the server's
 * validation order, three head-line states (unconfigured / saved here /
 * server default), the password write-only with its "set / not set" note, a
 * save that takes effect at once (the answer refills this card and the
 * status block together), and "Clear settings" only when the record is the
 * admin's own. Field refusals land under the field with the same wording
 * as the server's field-level 400; a whole refusal sits above the buttons.
 */
function MailSettingsForm({ settings, onReplace, guardRef }) {
    const { t, i18n } = useTranslation();
    const { notify, confirm } = useFeedback();

    const loadedValues = useMemo(() => mailSettingsFormValues(settings), [settings]);
    const [values, setValues] = useState(loadedValues);
    const [baseline, setBaseline] = useState(loadedValues);
    const [errors, setErrors] = useState({});
    // { kind: 'noKey' | 'failed' } — a whole-form refusal above the buttons.
    const [formError, setFormError] = useState(null);
    const [notice, setNotice] = useState(null); // 'saved'
    const [saving, setSaving] = useState(false);
    const [clearing, setClearing] = useState(false);
    const busy = saving || clearing;

    const saveRef = useRef(null);
    const alertRef = useRef(null);

    // Any new read view (load, save answer, clear answer, the silent re-read
    // after a 503 test send) refills the fields from it; the password box
    // stays empty and errors clear. The "saved" sentence is not touched here
    // — it lingers until the next edit or leaving the field (FX-077).
    useEffect(() => {
        setValues(loadedValues);
        setBaseline(loadedValues);
        setErrors({});
        setFormError(null);
    }, [loadedValues]);

    const dirty = mailSettingsIsDirty(values, baseline);
    const head = mailSettingsHeadState(settings);
    const available = mailSettingsSaveAvailable({
        state: 'ready',
        source: settings?.source,
        dirty,
        busy,
    });

    const headText = head.kind === 'admin'
        ? t('admin.mail.settings.sourceAdmin', {
            name: settings.updatedBy || '—',
            time: formatDateTime(settings.updatedAt, i18n.language) ?? '—',
        })
        : t(head.headKey);

    const confirmDiscard = useCallback(async () => {
        if (!dirty) {
            return true;
        }
        return confirm({
            title: t('admin.mail.unsavedTitle'),
            message: t('admin.mail.settings.unsavedBody'),
            confirmLabel: t('admin.mail.unsavedLeave'),
            cancelLabel: t('admin.mail.unsavedStay'),
            confirmColor: 'error',
        });
    }, [confirm, dirty, t]);

    useEffect(() => {
        if (!guardRef) {
            return undefined;
        }
        guardRef.current = confirmDiscard;
        return () => {
            guardRef.current = null;
        };
    }, [confirmDiscard, guardRef]);

    // A refresh or tab close falls to the browser's own dialog (FX-081).
    const dirtyRef = useRef(dirty);
    useEffect(() => {
        dirtyRef.current = dirty;
    });
    useEffect(() => {
        const handler = (event) => {
            if (dirtyRef.current) {
                event.preventDefault();
                event.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, []);

    // A whole-form refusal moves focus onto its alert (FX-082). A fresh
    // object each time lets the same kind of refusal focus again.
    useEffect(() => {
        if (formError) {
            alertRef.current?.focus();
        }
    }, [formError]);

    // After a successful save focus stays on the Save button (FX-082); it is
    // aria-disabled rather than disabled so it can still hold focus.
    useEffect(() => {
        if (notice === 'saved') {
            saveRef.current?.focus();
        }
    }, [notice]);

    const handleChange = (field) => (event) => {
        const next = event.target.value;
        setValues((prev) => ({ ...prev, [field]: next }));
        setNotice(null);
        setErrors((prev) => {
            if (!prev[field]) {
                return prev;
            }
            const copy = { ...prev };
            delete copy[field];
            return copy;
        });
    };

    // Fields are found by their ids so the first refusal can take focus
    // (FX-082); the Select's display button carries its own id.
    const focusField = (field) => {
        if (field) {
            document.getElementById(`mail-settings-${field}`)?.focus();
        }
    };

    const handleSave = async (event) => {
        event.preventDefault();
        if (!available) {
            return;
        }
        const check = validateMailSettingsForm(values, settings);
        if (!check.ok) {
            setErrors(check.errors);
            setFormError(null);
            setNotice(null);
            focusField(check.firstErrorField);
            return;
        }
        setErrors({});
        setFormError(null);
        setNotice(null);
        setSaving(true);
        const result = await saveMailSettings(buildMailSettingsPayload(values));
        setSaving(false);
        if (!result.success) {
            if (result.status === 400) {
                if (result.field) {
                    const key = mailSettingsServerErrorKey(result.field, result.message);
                    if (key) {
                        setErrors({ [result.field]: key });
                        focusField(result.field);
                        return;
                    }
                    setFormError({ kind: 'failed' });
                    return;
                }
                // 400 without a field: this server cannot store passwords yet
                // (FX-078 ②) — inputs stay, the alert names both ways out.
                setFormError({ kind: 'noKey' });
                return;
            }
            setFormError({ kind: 'failed' });
            return;
        }
        const nextValues = mailSettingsFormValues(result.data);
        setValues(nextValues);
        setBaseline(nextValues);
        onReplace(result.data);
        setNotice('saved');
    };

    const handleClear = async () => {
        if (busy) {
            return;
        }
        // With unsaved edits, first confirm discarding them — then the clear
        // confirmation, each about its own object (FX-079, §1.4 ⑪).
        if (dirty && !(await confirmDiscard())) {
            return;
        }
        const accepted = await confirm({
            title: t('settings.confirmTitle'),
            message: t('admin.mail.settings.clearConfirm'),
            confirmLabel: t('admin.mail.settings.clearLabel'),
            confirmColor: 'error',
        });
        if (!accepted) {
            return;
        }
        setErrors({});
        setFormError(null);
        setNotice(null);
        setClearing(true);
        const result = await clearMailSettings();
        setClearing(false);
        if (!result.success) {
            setFormError({ kind: 'failed' });
            return;
        }
        const nextValues = mailSettingsFormValues(result.data);
        setValues(nextValues);
        setBaseline(nextValues);
        onReplace(result.data);
        notify(t('admin.mail.settings.cleared'), { severity: 'success' });
    };

    return (
        <Box>
            <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 500, lineHeight: 1.5 }}>
                {t('admin.mail.settings.title')}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {t('admin.mail.settings.desc')}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {headText}
            </Typography>

            <Box component="form" noValidate onSubmit={handleSave} sx={{ mt: 2 }}>
                <Box
                    sx={{
                        display: 'grid',
                        gap: 2,
                        gridTemplateColumns: { xs: '1fr', sm: '2fr 1fr' },
                    }}
                >
                    <TextField
                        fullWidth
                        label={t('admin.mail.settings.hostLabel')}
                        placeholder={t('admin.mail.settings.hostPlaceholder')}
                        value={values.host}
                        onChange={handleChange('host')}
                        error={Boolean(errors.host)}
                        helperText={errors.host
                            ? t(errors.host)
                            : t('admin.mail.settings.hostHelper')}
                        id="mail-settings-host"
                        slotProps={{ input: { sx: { ...MONO, fontSize: '0.85rem' } } }}
                    />
                    <TextField
                        fullWidth
                        label={t('admin.mail.settings.portLabel')}
                        value={values.port}
                        onChange={handleChange('port')}
                        error={Boolean(errors.port)}
                        helperText={errors.port ? t(errors.port) : undefined}
                        id="mail-settings-port"
                        slotProps={{
                            input: { sx: { ...MONO, fontSize: '0.85rem' } },
                            htmlInput: { inputMode: 'numeric' },
                        }}
                    />
                </Box>

                <Box
                    sx={{
                        display: 'grid',
                        columnGap: 2,
                        rowGap: { xs: 2, sm: 0 },
                        mt: 2,
                        gridTemplateColumns: { xs: '1fr', sm: 'minmax(0, 1fr) minmax(0, 1fr)' },
                        gridTemplateRows: { sm: 'auto auto' },
                    }}
                >
                    <FormControl
                        fullWidth
                        error={Boolean(errors.security)}
                        sx={{
                            display: { sm: 'grid' },
                            gridTemplateRows: { sm: 'subgrid' },
                            gridColumn: { sm: 1 },
                            gridRow: { sm: '1 / span 2' },
                            '& > .MuiOutlinedInput-root': { gridRow: 1 },
                            '& > .MuiFormHelperText-root': { gridRow: 2 },
                        }}
                    >
                        <InputLabel id="mail-security-label">
                            {t('admin.mail.settings.securityLabel')}
                        </InputLabel>
                        <Select
                            labelId="mail-security-label"
                            label={t('admin.mail.settings.securityLabel')}
                            value={values.security}
                            onChange={handleChange('security')}
                            SelectDisplayProps={{ id: 'mail-settings-security' }}
                            sx={{
                                '& .MuiSelect-select.MuiSelect-select': {
                                    whiteSpace: 'normal',
                                    overflow: 'visible',
                                    textOverflow: 'clip',
                                    lineHeight: 1.4,
                                },
                            }}
                        >
                            {MAIL_SECURITY_VALUES.map((value) => (
                                <MenuItem
                                    key={value}
                                    value={value}
                                    sx={{ whiteSpace: 'normal', height: 'auto', alignItems: 'flex-start' }}
                                >
                                    {t(mailSecurityLabelKey(value))}
                                </MenuItem>
                            ))}
                        </Select>
                        <FormHelperText>
                            {errors.security
                                ? t(errors.security)
                                : t('admin.mail.settings.securityHelper')}
                        </FormHelperText>
                    </FormControl>
                    <TextField
                        fullWidth
                        label={t('admin.mail.settings.userLabel')}
                        value={values.user}
                        onChange={handleChange('user')}
                        error={Boolean(errors.user)}
                        helperText={errors.user
                            ? t(errors.user)
                            : t('admin.mail.settings.userHelper')}
                        id="mail-settings-user"
                        slotProps={{ input: { sx: { ...MONO, fontSize: '0.85rem' } } }}
                        sx={{
                            display: { sm: 'grid' },
                            gridTemplateRows: { sm: 'subgrid' },
                            gridColumn: { sm: 2 },
                            gridRow: { sm: '1 / span 2' },
                            '& > .MuiOutlinedInput-root': { gridRow: 1 },
                            '& > .MuiFormHelperText-root': { gridRow: 2 },
                        }}
                    />
                </Box>

                <Box sx={{ mt: 2 }}>
                    <TextField
                        fullWidth
                        type="password"
                        autoComplete="new-password"
                        label={t('admin.mail.settings.passwordLabel')}
                        value={values.password}
                        onChange={handleChange('password')}
                        error={Boolean(errors.password)}
                        helperText={errors.password
                            ? t(errors.password)
                            : t(settings.hasPassword
                                ? 'admin.mail.settings.passwordSet'
                                : 'admin.mail.settings.passwordUnset')}
                        id="mail-settings-password"
                    />
                </Box>

                <Box
                    sx={{
                        display: 'grid',
                        gap: 2,
                        mt: 2,
                        gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
                    }}
                >
                    <TextField
                        fullWidth
                        label={t('admin.mail.settings.fromNameLabel')}
                        value={values.fromName}
                        onChange={handleChange('fromName')}
                        error={Boolean(errors.fromName)}
                        helperText={errors.fromName
                            ? t(errors.fromName)
                            : t('admin.mail.settings.fromNameHelper')}
                        id="mail-settings-fromName"
                    />
                    <TextField
                        fullWidth
                        label={t('admin.mail.settings.fromAddressLabel')}
                        value={values.fromAddress}
                        onChange={handleChange('fromAddress')}
                        error={Boolean(errors.fromAddress)}
                        helperText={errors.fromAddress
                            ? t(errors.fromAddress)
                            : t('admin.mail.settings.fromAddressHelper')}
                        id="mail-settings-fromAddress"
                        slotProps={{ input: { sx: { ...MONO, fontSize: '0.85rem' } } }}
                    />
                </Box>

                <Box sx={{ mt: 2 }}>
                    <TextField
                        fullWidth
                        label={t('admin.mail.settings.linkBaseLabel')}
                        placeholder={t('admin.mail.settings.linkBasePlaceholder')}
                        value={values.linkBase}
                        onChange={handleChange('linkBase')}
                        error={Boolean(errors.linkBase)}
                        helperText={errors.linkBase
                            ? t(errors.linkBase)
                            : t('admin.mail.settings.linkBaseHelper')}
                        id="mail-settings-linkBase"
                        slotProps={{ input: { sx: { ...MONO, fontSize: '0.85rem' } } }}
                    />
                </Box>

                {formError ? (
                    <Alert
                        ref={alertRef}
                        tabIndex={-1}
                        severity="error"
                        sx={{ mt: 2, outline: 'none' }}
                    >
                        {formError.kind === 'noKey'
                            ? t('admin.mail.settings.errorNoKey')
                            : t('common.actionFailed')}
                    </Alert>
                ) : null}
                {notice === 'saved' ? (
                    <Alert severity="success" sx={{ mt: 2 }}>
                        {t('admin.mail.settings.saved')}
                    </Alert>
                ) : null}

                <Stack
                    direction={{ xs: 'column', sm: 'row' }}
                    spacing={1}
                    sx={{
                        mt: 2,
                        alignItems: { xs: 'stretch', sm: 'center' },
                        justifyContent: { sm: 'flex-end' },
                    }}
                >
                    {head.showClear ? (
                        <Button
                            color="error"
                            onClick={handleClear}
                            disabled={busy}
                            sx={{ alignSelf: { xs: 'flex-start', sm: 'auto' } }}
                        >
                            {t('admin.mail.settings.clearLabel')}
                        </Button>
                    ) : null}
                    {/* aria-disabled instead of disabled keeps the button
                        focusable, so focus can stay on it after a save
                        (FX-082); the submit handler refuses when unavailable. */}
                    <Button
                        ref={saveRef}
                        type="submit"
                        variant="contained"
                        aria-disabled={available ? undefined : 'true'}
                        sx={{
                            width: { xs: '100%', sm: 'auto' },
                            '&[aria-disabled="true"]': { opacity: 0.38 },
                        }}
                    >
                        {t('admin.mail.save')}
                    </Button>
                </Stack>
            </Box>
        </Box>
    );
}

/**
 * Block two, the mail service status (FX-41a as revised in v3.0): the state
 * and source phrases come from the shared MAIL-SET-CURRENT read view, the
 * "not open to users yet" fact is said on its own line (two separate
 * facts, D173/D167), and while the service is configured the test-send form
 * — a real email to a real inbox, answered synchronously — sits underneath.
 */
function ChannelStatusCard({ settings, onReload }) {
    const { t, i18n } = useTranslation();
    const { notify } = useFeedback();

    const [address, setAddress] = useState('');
    const [busy, setBusy] = useState(false);
    // The last attempt's outcome, shown in the block until the next one:
    // { kind: 'success'|'failed'|'invalid'|'tooMany'|'notConfigured'|'error', ... }
    const [outcome, setOutcome] = useState(null);

    const configured = Boolean(settings?.configured);
    const source = settings?.source;
    const missing = Array.isArray(settings?.missing) ? settings.missing : [];
    const missingText = mailMissingKeys(missing)
        .map((key) => t(key))
        .join(mailMissingSeparator(i18n.language));

    const submit = async (event) => {
        event.preventDefault();
        const trimmed = address.trim();
        // The smallest shape check; the server decides the rest.
        if (!trimmed.includes('@')) {
            setOutcome({ kind: 'invalid' });
            return;
        }
        setBusy(true);
        const result = await sendTest(trimmed, noticeLanguage(i18n.language));
        setBusy(false);
        if (!result.success) {
            if (result.status === 429) {
                const seconds = result.retryAfterSec ?? 900;
                setOutcome({ kind: 'tooMany', minutes: Math.max(1, Math.ceil(seconds / 60)) });
            } else if (result.status === 400) {
                setOutcome({ kind: 'invalid' });
            } else if (result.status === 503) {
                // The service was cleared elsewhere: say so and re-read the
                // status block, which then turns to "Not enabled" and folds
                // the test form away.
                setOutcome({ kind: 'notConfigured' });
                await onReload?.();
            } else {
                setOutcome({ kind: 'error', message: result.message });
            }
            return;
        }
        if (result.data?.sent === false) {
            // Delivery failure is an expected answer here, not an error: the
            // reason is the server's sanitized, readable summary (D161).
            setOutcome({ kind: 'failed', reason: result.data.reason ?? '' });
            return;
        }
        setOutcome({ kind: 'success', address: trimmed });
        notify(t('admin.mail.test.success', { address: trimmed }), { severity: 'success' });
    };

    return (
        <Card sx={{ mt: 3 }}>
            <CardContent>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                    <Typography variant="body2" color="text.secondary">
                        {t('admin.mail.settings.title')}
                    </Typography>
                    <Chip
                        size="small"
                        color={configured ? 'success' : 'default'}
                        label={configured ? t('admin.mail.channelOn') : t('admin.mail.channelOff')}
                    />
                    <Typography variant="body2" color="text.secondary">
                        {source === 'admin'
                            ? t('admin.mail.sourceAdminShort')
                            : t('admin.mail.sourceEnvShort')}
                    </Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    {settings?.userVisible
                        ? t('admin.mail.userVisible')
                        : t('admin.mail.userNotVisible')}
                </Typography>
                {!configured ? (
                    missing.includes('password') ? (
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                            {t('admin.mail.offPassword')}
                        </Typography>
                    ) : (
                        <Box sx={{ mt: 1 }}>
                            <Typography variant="body2" color="text.secondary">
                                {t('admin.mail.offNext')}
                            </Typography>
                            {missingText ? (
                                <Typography variant="body2" color="text.secondary">
                                    {t('admin.mail.offMissing', { missing: missingText })}
                                </Typography>
                            ) : null}
                        </Box>
                    )
                ) : (
                    <Box component="form" noValidate onSubmit={submit} sx={{ mt: 2 }}>
                        <Stack
                            direction={{ xs: 'column', sm: 'row' }}
                            spacing={1}
                            sx={{ alignItems: { sm: 'center' } }}
                        >
                            <TextField
                                size="small"
                                type="email"
                                autoComplete="email"
                                label={t('admin.mail.test.addressLabel')}
                                value={address}
                                onChange={(e) => setAddress(e.target.value)}
                                sx={{ maxWidth: 360 }}
                            />
                            <Button
                                type="submit"
                                variant="contained"
                                startIcon={<SendOutlinedIcon />}
                                disabled={busy}
                            >
                                {busy ? t('admin.mail.test.sending') : t('admin.mail.test.send')}
                            </Button>
                        </Stack>
                        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                            {t('admin.mail.test.hint')}
                        </Typography>
                        {outcome?.kind === 'success' ? (
                            <Alert severity="success" sx={{ mt: 2 }}>
                                {t('admin.mail.test.success', { address: outcome.address })}
                            </Alert>
                        ) : null}
                        {outcome?.kind === 'failed' ? (
                            <Alert severity="error" sx={{ mt: 2 }}>
                                {t('admin.mail.test.failed', { reason: outcome.reason })}
                            </Alert>
                        ) : null}
                        {outcome?.kind === 'invalid' ? (
                            <Alert severity="error" sx={{ mt: 2 }}>
                                {t('auth.emailFormatError')}
                            </Alert>
                        ) : null}
                        {outcome?.kind === 'tooMany' ? (
                            <Alert severity="warning" sx={{ mt: 2 }}>
                                {t('admin.mail.test.tooMany', { minutes: outcome.minutes })}
                            </Alert>
                        ) : null}
                        {outcome?.kind === 'error' ? (
                            <Alert severity="error" sx={{ mt: 2 }}>
                                {outcome.message}
                            </Alert>
                        ) : null}
                    </Box>
                )}
                {/* The 503 sentence sits at the block level so it stays visible
                    after the status re-read turns the service off and the
                    test form folds away. */}
                {outcome?.kind === 'notConfigured' ? (
                    <Alert severity="error" sx={{ mt: 2 }}>
                        {t('admin.mail.test.notConfigured')}
                    </Alert>
                ) : null}
            </CardContent>
        </Card>
    );
}

/**
 * Block three, the list view (FX-41b): six rows, one per type × language, in
 * the server's fixed order. A row opens the editing view on the same route;
 * rows are plain focusable buttons so Tab and Enter reach them (FX-41b 键盘).
 */
function MailTemplateList({ templates, state, onRetry, onOpen, focusKey }) {
    const { t, i18n } = useTranslation();
    const listRef = useRef(null);

    // Coming back from the editor, the cursor lands on the row that was left.
    useEffect(() => {
        if (state !== 'ready' || !focusKey) {
            return;
        }
        const row = listRef.current?.querySelector(`[data-row-key="${CSS.escape(focusKey)}"]`);
        row?.focus();
    }, [state, focusKey]);

    let body;
    if (state === 'loading') {
        body = <LinearProgress aria-label={t('admin.nav.mail')} />;
    } else if (state === 'error') {
        body = (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Alert severity="error">{t('common.loadFailed')}</Alert>
                <Button variant="outlined" size="small" onClick={onRetry}>{t('common.retry')}</Button>
            </Stack>
        );
    } else {
        body = (
            <Stack spacing={0.5} ref={listRef}>
                {(templates ?? []).map((row) => {
                    const key = mailTemplateKey(row.type, row.language);
                    return (
                        <Box key={key}>
                            <Button
                                fullWidth
                                color="inherit"
                                data-row-key={key}
                                onClick={() => onOpen(row)}
                                sx={{
                                    justifyContent: 'flex-start',
                                    px: 1.5,
                                    py: 1,
                                    textAlign: 'left',
                                    borderRadius: 1.5,
                                    '&:hover': { bgcolor: 'action.hover' },
                                }}
                            >
                                <Stack
                                    direction="row"
                                    spacing={1}
                                    sx={{ alignItems: 'center', width: '100%' }}
                                >
                                    <Stack
                                        direction="row"
                                        spacing={1.5}
                                        sx={{
                                            alignItems: 'center',
                                            flexWrap: 'wrap',
                                            rowGap: 0.5,
                                            flexGrow: 1,
                                            minWidth: 0,
                                        }}
                                    >
                                        <Typography variant="subtitle2" sx={{ fontWeight: 500 }}>
                                            {row.type === 'email_verify'
                                                ? t('admin.mail.typeVerify')
                                                : t('admin.mail.typeReset')}
                                        </Typography>
                                        <Typography variant="body2" color="text.secondary">
                                            {mailLanguageName(row.language)}
                                        </Typography>
                                        <Chip
                                            size="small"
                                            variant="outlined"
                                            color={row.edited ? 'primary' : 'default'}
                                            label={row.edited ? t('admin.mail.edited') : t('admin.mail.unchanged')}
                                        />
                                    </Stack>
                                    <Typography
                                        component="span"
                                        aria-hidden
                                        sx={{ color: 'text.secondary', px: 0.5, flexShrink: 0 }}
                                    >
                                        ›
                                    </Typography>
                                </Stack>
                            </Button>
                            {row.edited ? (
                                <Typography variant="caption" color="text.secondary" sx={{ pl: 2 }}>
                                    {t('admin.mail.editedBy', {
                                        name: row.updatedBy ?? '—',
                                        time: formatDateTime(row.updatedAt, i18n.language) ?? '—',
                                    })}
                                </Typography>
                            ) : null}
                        </Box>
                    );
                })}
            </Stack>
        );
    }

    return (
        <Card sx={{ mt: 3 }}>
            <CardContent>{body}</CardContent>
        </Card>
    );
}

/**
 * Block three's editing view (FX-42a~42k, D156). Deliberately plain controls:
 * two text fields and a sandboxed iframe — no highlighting, no line numbers
 * (§1.6-3). Wide layouts show source and preview side by side (source left,
 * preview right, §1.4 ⑥); below that, the preview stacks on top and a
 * Preview/Source toggle switches panes.
 */
function MailTemplateEditor({ row, onUpdated, onBack, guardRef }) {
    const { t } = useTranslation();
    const theme = useTheme();
    const isWide = useMediaQuery(theme.breakpoints.up('md'));

    const editor = useMailTemplateEditor({ row, onUpdated });

    // Every exit the console owns asks first (FX-42i): the area registers a
    // merged guard over this editor and the settings form (FX-081), so the
    // editor places its own check in the slot instead of replacing the guard.
    useEffect(() => {
        if (!guardRef) {
            return undefined;
        }
        guardRef.current = editor.confirmDiscard;
        return () => {
            guardRef.current = null;
        };
    }, [guardRef, editor.confirmDiscard]);

    // A refresh or tab close falls to the browser's own dialog; its text is
    // not translatable — the in-app confirm covers the spoken exits. The
    // newest dirty check rides a ref, as on the settings page.
    const isDirtyRef = useRef(editor.isDirty);
    useEffect(() => {
        isDirtyRef.current = editor.isDirty;
    });
    useEffect(() => {
        const handler = (event) => {
            if (isDirtyRef.current()) {
                event.preventDefault();
                event.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, []);

    const [pane, setPane] = useState('preview'); // below md: which pane shows
    const showPreview = isWide || pane === 'preview';
    const showSource = isWide || pane === 'source';

    const typeLabel = row.type === 'email_verify'
        ? t('admin.mail.typeVerify')
        : t('admin.mail.typeReset');
    const title = t('admin.mail.editTitle', { type: typeLabel, language: mailLanguageName(row.language) });

    const subjectOver = !editor.readiness.subjectOk;
    const htmlOver = !editor.readiness.htmlOk;

    return (
        <Card sx={{ mt: 3 }}>
            <CardContent>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'flex-start', justifyContent: 'space-between' }}>
                    <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 500 }}>
                        {title}
                    </Typography>
                    <Button
                        size="small"
                        onClick={async () => {
                            if (await editor.confirmDiscard()) onBack();
                        }}
                    >
                        {t('admin.mail.backToList')}
                    </Button>
                </Stack>

                {editor.sanitized ? (
                    <Alert severity="warning" sx={{ mt: 1.5 }}>
                        {t('admin.mail.sanitized')}
                    </Alert>
                ) : null}
                {editor.serverError ? (
                    <Alert severity="error" sx={{ mt: 1.5 }}>
                        {editor.serverError}
                    </Alert>
                ) : null}
                {editor.askedWithoutLink && !editor.readiness.hasLink ? (
                    <Alert severity="error" sx={{ mt: 1.5 }}>
                        {t('admin.mail.missingLink', { link: MAIL_LINK_TOKEN })}
                    </Alert>
                ) : null}

                <Box sx={{ mt: 2 }}>
                    <TextField
                        fullWidth
                        autoFocus
                        label={t('admin.mail.subjectLabel')}
                        value={editor.subject}
                        onChange={(e) => editor.setSubject(e.target.value)}
                        error={subjectOver}
                        helperText={`${mailSubjectLength(editor.subject)}/${MAIL_SUBJECT_MAX}`}
                    />
                </Box>

                {!isWide ? (
                    <Stack direction="row" spacing={1} sx={{ mt: 2, mb: 1 }}>
                        <ToggleButtonGroup
                            exclusive
                            size="small"
                            value={pane}
                            onChange={(_event, next) => { if (next) setPane(next); }}
                        >
                            <ToggleButton value="preview">{t('admin.mail.previewTab')}</ToggleButton>
                            <ToggleButton value="source">{t('admin.mail.sourceTab')}</ToggleButton>
                        </ToggleButtonGroup>
                    </Stack>
                ) : null}

                <Box
                    sx={{
                        display: 'grid',
                        gap: 2,
                        mt: 1,
                        gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                        alignItems: 'start',
                    }}
                >
                    {showPreview ? (
                        <Box sx={{ order: { xs: -1, md: 1 } }}>
                            <Box
                                component="iframe"
                                // sandbox with no allow-scripts: the edited HTML
                                // renders, runs nothing, and cannot navigate the
                                // page (FX-42d). Edited text lives only here —
                                // never inside the page's own document.
                                sandbox=""
                                title={title}
                                srcDoc={editor.previewDocument}
                                sx={{
                                    width: '100%',
                                    height: { xs: 360, md: 460 },
                                    border: 1,
                                    borderColor: 'divider',
                                    borderRadius: 1.5,
                                    bgcolor: 'background.paper',
                                }}
                            />
                        </Box>
                    ) : null}
                    {showSource ? (
                        <Box>
                            <TextField
                                fullWidth
                                multiline
                                minRows={10}
                                maxRows={30}
                                label={t('admin.mail.htmlLabel')}
                                value={editor.html}
                                onChange={(e) => editor.setHtml(e.target.value)}
                                error={htmlOver}
                                helperText={`${editor.html.length}/${MAIL_HTML_MAX}`}
                                slotProps={{ input: { sx: { ...MONO, fontSize: '0.85rem' } } }}
                            />
                        </Box>
                    ) : null}
                </Box>

                {/* The placeholder line under the editor (FX-42e, 设计方案 §1.4 ⑥):
                    the token itself is a chip so it can be spotted and copied. */}
                <PlaceholderHint />

                <Stack direction="row" spacing={1} sx={{ mt: 2, justifyContent: 'flex-end', alignItems: 'center' }}>
                    <Button color="error" disabled={editor.busy} onClick={editor.resetToDefault}>
                        {t('admin.mail.reset')}
                    </Button>
                    {/* Over-length disables saving outright (FX-42f); a missing
                        {{link}} leaves the button clickable so its own sentence
                        can answer the attempt in place. */}
                    <Button
                        variant="contained"
                        disabled={editor.busy || !editor.readiness.subjectOk || !editor.readiness.htmlOk}
                        onClick={editor.save}
                    >
                        {t('admin.mail.save')}
                    </Button>
                </Stack>
            </CardContent>
        </Card>
    );
}

/** The hint line: "可用占位符：{{link}} — …" with the token as a chip. */
function PlaceholderHint() {
    const { t } = useTranslation();
    const sentence = t('admin.mail.placeholderHint', { link: MAIL_LINK_TOKEN });
    const at = sentence.indexOf(MAIL_LINK_TOKEN);
    return (
        <Stack direction="row" spacing={1} sx={{ mt: 1.5, alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
            {at >= 0 ? (
                <React.Fragment>
                    <Typography variant="body2" color="text.secondary">{sentence.slice(0, at)}</Typography>
                    <Chip size="small" label={MAIL_LINK_TOKEN} sx={MONO} />
                    <Typography variant="body2" color="text.secondary">
                        {sentence.slice(at + MAIL_LINK_TOKEN.length)}
                    </Typography>
                </React.Fragment>
            ) : (
                <Typography variant="body2" color="text.secondary">{sentence}</Typography>
            )}
        </Stack>
    );
}
