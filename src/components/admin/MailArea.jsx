import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import LinearProgress from '@mui/material/LinearProgress';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import SendOutlinedIcon from '@mui/icons-material/SendOutlined';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { useAuth } from '../../context/AuthContext';
import { useFeedback } from '../../context/FeedbackContext';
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
import { formatDateTime } from '../../utils/dateTime';
import { noticeLanguage } from '../../utils/authFlow';
import { useUnsavedGuard } from './unsavedGuard';
import { useMailTemplateEditor } from './useMailTemplateEditor';
import AreaHead from './AreaHead';

const MONO = { fontFamily: 'Monaco, Consolas, "Courier New", monospace' };

/**
 * The "Email" area (admin-page v2.0 §4.10/§4.11): the channel status block,
 * the mail-template block in its two views — the six-row list, and the
 * editing view the `?edit=<type>:<language>` query opens on the same route —
 * and the password-recovery note. While the mail channel is off, a warning
 * banner sits on top and nothing here is blocked: editing first, enabling
 * later is a supported path (D114-5).
 */
export default function MailArea() {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const { status } = useAuth();
    // The same readiness the signed-in surfaces use (STATUS `mailReady`,
    // decision D110); a missing field counts as off.
    const mailReady = Boolean(status?.mailReady);

    // The editing view is the list's route with ?edit=<type>:<language> on it
    // (D156): anything that is not one of the six templates reads as the list.
    const [searchParams] = useSearchParams();
    const target = useMemo(() => parseMailTemplateEditParam(searchParams.get('edit')), [searchParams]);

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
            {!mailReady ? (
                <Alert severity="warning" variant="outlined" sx={{ mb: 3 }}>
                    {t('admin.mail.channelOffBanner')}
                </Alert>
            ) : null}

            <ChannelStatusCard mailReady={mailReady} />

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
 * Block one, the channel status (FX-41a): one label–value row plus, while
 * the channel is enabled, the test-send form — a real email to a real inbox,
 * answered synchronously so the configuration verdict lands on screen.
 */
function ChannelStatusCard({ mailReady }) {
    const { t, i18n } = useTranslation();
    const { notify } = useFeedback();

    const [address, setAddress] = useState('');
    const [busy, setBusy] = useState(false);
    // The last attempt's outcome, shown in the block until the next one:
    // { kind: 'success'|'failed'|'invalid'|'tooMany'|'error', ... }
    const [outcome, setOutcome] = useState(null);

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
        <Card>
            <CardContent>
                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap' }}>
                    <Typography variant="body2" color="text.secondary">
                        {t('admin.mail.channel')}
                    </Typography>
                    <Chip
                        size="small"
                        color={mailReady ? 'success' : 'default'}
                        label={mailReady ? t('admin.mail.channelOn') : t('admin.mail.channelOff')}
                    />
                </Stack>
                {!mailReady ? (
                    <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                        {t('admin.mail.channelOffHint')}
                    </Typography>
                ) : (
                    <Box component="form" onSubmit={submit} sx={{ mt: 2 }}>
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
            </CardContent>
        </Card>
    );
}

/**
 * Block two, the list view (FX-41b): six rows, one per type × language, in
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
                                    spacing={1.5}
                                    sx={{ alignItems: 'center', width: '100%', flexWrap: 'wrap' }}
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
                                    <Box sx={{ flexGrow: 1 }} />
                                    <Typography component="span" aria-hidden sx={{ color: 'text.secondary', px: 0.5 }}>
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
 * Block two's editing view (FX-42a~42k, D156). Deliberately plain controls:
 * two text fields and a sandboxed iframe — no highlighting, no line numbers
 * (§1.6-3). Wide layouts show source and preview side by side (source left,
 * preview right, §1.4 ⑥); below that, the preview stacks on top and a
 * Preview/Source toggle switches panes.
 */
function MailTemplateEditor({ row, onUpdated, onBack }) {
    const { t } = useTranslation();
    const theme = useTheme();
    const isWide = useMediaQuery(theme.breakpoints.up('md'));
    const guard = useUnsavedGuard();

    const editor = useMailTemplateEditor({ row, onUpdated });

    // Every exit the console owns asks first (FX-42i); the layout's nav,
    // back-to-timer and sign-out run the same guard through the context.
    useEffect(() => {
        guard?.setGuard(editor.confirmDiscard);
        return () => guard?.setGuard(null);
    }, [guard, editor.confirmDiscard]);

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
                    <Button color="warning" disabled={editor.busy} onClick={editor.resetToDefault}>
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
