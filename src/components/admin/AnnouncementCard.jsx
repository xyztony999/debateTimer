import React, { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import CardHeader from '@mui/material/CardHeader';
import Chip from '@mui/material/Chip';
import FormControl from '@mui/material/FormControl';
import InputLabel from '@mui/material/InputLabel';
import LinearProgress from '@mui/material/LinearProgress';
import Link from '@mui/material/Link';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useFeedback } from '../../context/FeedbackContext';
import { announcementService } from '../../services/announcementService';
import {
    ANNOUNCE_TEXT_MAX_LENGTH,
    announceActionErrorKey,
    announcementOnDisplay,
    announcementTextLength,
    announcementTimeSegments,
    announceOfflineAtFromInput,
    cleanAnnouncementLink,
    editFormFromAnnouncement,
    isAnnouncementTextValid,
    isValidAnnouncementLink,
} from '../../utils/announcement';
import { formatDateTime } from '../../utils/dateTime';

const EMPTY_FORM = Object.freeze({ text: '', link: '', level: 'normal', offlineAt: '' });
const SEGMENT_LABELS = { published: 'Published', updated: 'Updated', offline: 'Offline' };
// The missing-name mark, the same one the audit card uses for a deleted account.
const DASH = '—';

/**
 * The administrator's announcement card (R21, admin-page PageSpec §4.7).
 * Loaded on its own, so none of it is in the bundle of pages that never show
 * it. The state area and the edit form live in one card: publishing replaces
 * whatever is stored, saving changes and withdrawing exist only while a
 * notice is on display. Errors from an action are said inside the card (like
 * the audit card, this one does not touch the page-level error bar), and
 * every success reloads the detail — nothing else on the page is involved.
 */
export default function AnnouncementCard() {
    const { t, i18n } = useTranslation();
    const { confirm, notify } = useFeedback();
    const [doc, setDoc] = useState(null);
    const [lastAction, setLastAction] = useState(null);
    const [state, setState] = useState('loading'); // loading | ready | error
    const [form, setForm] = useState(EMPTY_FORM);
    const [validated, setValidated] = useState(false);
    const [offlinePastError, setOfflinePastError] = useState(false);
    const [busy, setBusy] = useState(false);
    const [actionError, setActionError] = useState('');

    const load = useCallback(async () => {
        const result = await announcementService.getDetail();
        if (result.success) {
            const next = result.data?.announcement ?? null;
            setDoc(next);
            // The "last action" line rides on the same read (W3): derived
            // from the audit events server-side, empty means hide the line.
            setLastAction(result.data?.lastAction ?? null);
            // Only a notice on display prefills the form; the publish form
            // starts empty otherwise (see editFormFromAnnouncement).
            setForm(next ? editFormFromAnnouncement(next) : EMPTY_FORM);
            setValidated(false);
            setOfflinePastError(false);
            setActionError('');
            setState('ready');
        } else {
            setState('error');
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    const setField = (field) => (event) => {
        setForm((prev) => ({ ...prev, [field]: event.target.value }));
        if (field === 'offlineAt') {
            setOfflinePastError(false);
        }
    };

    const textLength = announcementTextLength(form.text);
    const textTooLong = textLength > ANNOUNCE_TEXT_MAX_LENGTH;
    const linkInvalid = validated && !isValidAnnouncementLink(form.link);
    const offlineMs = announceOfflineAtFromInput(form.offlineAt);

    // Publishing is the one always-available action (rule 1 of §4.7): an
    // empty or over-long text is the only thing the button refuses up front.
    const textOk = isAnnouncementTextValid(form.text);
    const onDisplay = announcementOnDisplay(doc);

    const buildPayload = () => ({
        text: form.text.trim(),
        // An empty link and a cleared auto-offline time are sent as explicit
        // nulls — the server reads null as "clear" (P-05 API D81).
        link: cleanAnnouncementLink(form.link),
        level: form.level,
        offlineAt: offlineMs,
    });

    const runAction = async (action, successKey) => {
        setValidated(true);
        setActionError('');
        // "In the past" is a question about the moment of submitting, so the
        // check runs here in the handler, not during render.
        const offlinePast = form.offlineAt.trim() !== ''
            && offlineMs !== null && offlineMs <= Date.now();
        setOfflinePastError(offlinePast);
        if (!textOk || !isValidAnnouncementLink(form.link) || offlinePast) {
            return;
        }
        setBusy(true);
        const result = await action();
        setBusy(false);
        if (!result.success) {
            // The two known race failures (404 none / 409 withdrawn) get
            // their own wording; anything else shows the server message as
            // it arrived. The card stays open either way, so the typed
            // notice survives.
            const key = announceActionErrorKey(result);
            setActionError(key ? t(key) : result.message);
            return;
        }
        notify(t(successKey), { severity: 'success' });
        await load();
    };

    const publish = () => runAction(() => announcementService.publish(buildPayload()), 'admin.announcePublished');
    const save = () => runAction(() => announcementService.update(buildPayload()), 'admin.announceUpdated');

    const withdraw = async () => {
        setActionError('');
        const accepted = await confirm({
            title: t('settings.confirmTitle'),
            message: t('admin.announceWithdrawConfirm'),
            confirmColor: 'warning',
        });
        if (!accepted) {
            return;
        }
        setBusy(true);
        const result = await announcementService.withdraw();
        setBusy(false);
        if (!result.success) {
            // Same wording rule as the other actions (the 404 branch can
            // fire here too if the notice vanished mid-confirmation).
            const key = announceActionErrorKey(result);
            setActionError(key ? t(key) : result.message);
            return;
        }
        notify(t('admin.announceWithdrawn'), { severity: 'success' });
        await load();
    };

    let listing;
    if (state === 'loading') {
        listing = <LinearProgress aria-label={t('admin.announceTitle')} />;
    } else if (state === 'error') {
        listing = (
            <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                <Alert severity="error">{t('common.loadFailed')}</Alert>
                <Button variant="outlined" size="small" onClick={load}>
                    {t('common.retry')}
                </Button>
            </Stack>
        );
    } else {
        const segments = announcementTimeSegments(doc);
        listing = (
            <React.Fragment>
                {doc
                    ? (
                        <Stack spacing={1} sx={{ mb: 2.5 }}>
                            <Stack
                                direction="row"
                                useFlexGap
                                spacing={1}
                                sx={{ flexWrap: 'wrap', rowGap: 1, alignItems: 'center' }}
                            >
                                <Chip
                                    size="small"
                                    color={doc.status === 'active' ? 'success' : 'default'}
                                    label={doc.status === 'active'
                                        ? t('admin.announceStatusLive')
                                        : t('admin.announceStatusWithdrawn')}
                                />
                                {doc.status === 'active' && doc.autoOfflinePassed === true
                                    ? <Chip size="small" color="warning" label={t('admin.announceAutoOfflinePassed')} />
                                    : null}
                                <Typography variant="body2" color="text.secondary">
                                    {doc.level === 'important'
                                        ? t('admin.announceLevelImportant')
                                        : t('admin.announceLevelNormal')}
                                </Typography>
                            </Stack>
                            <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap' }}>
                                {doc.text}
                            </Typography>
                            {doc.link
                                ? (
                                    <Link
                                        href={doc.link}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        variant="body2"
                                        sx={{ alignSelf: 'flex-start' }}
                                    >
                                        {t('admin.announceLinkValue')}
                                    </Link>
                                )
                                : null}
                            {segments.length > 0
                                ? (
                                    <Typography variant="caption" color="text.secondary">
                                        {segments.map((segment, index) => (
                                            <React.Fragment key={segment.key}>
                                                {index > 0 ? ' · ' : null}
                                                <Box
                                                    component="span"
                                                    title={formatDateTime(segment.at, i18n.language, 'full') ?? undefined}
                                                >
                                                    {t(`admin.announceTime${SEGMENT_LABELS[segment.key]}`, {
                                                        time: formatDateTime(segment.at, i18n.language) ?? '—',
                                                    })}
                                                </Box>
                                            </React.Fragment>
                                        ))}
                                    </Typography>
                                )
                                : null}
                            {/* The operator line (W3): action label reuses the
                                audit event wordings; a deleted actor shows the
                                dash, exactly like the audit card's cells. */}
                            {lastAction
                                ? (
                                    <Typography variant="caption" color="text.secondary">
                                        {t('admin.announceLastAction', {
                                            actor: lastAction.actor ?? DASH,
                                            action: t(`audit.event.${lastAction.action}`),
                                            time: formatDateTime(lastAction.at, i18n.language) ?? DASH,
                                        })}
                                    </Typography>
                                )
                                : null}
                        </Stack>
                    )
                    : (
                        <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5 }}>
                            {t('admin.announceEmpty')}
                        </Typography>
                    )}

                {actionError ? <Alert severity="error" sx={{ mb: 2 }}>{actionError}</Alert> : null}

                <Stack spacing={2}>
                    <TextField
                        multiline
                        rows={4}
                        fullWidth
                        label={t('admin.announceText')}
                        value={form.text}
                        onChange={setField('text')}
                        error={textTooLong}
                        helperText={textTooLong
                            ? t('admin.announceTextTooLong')
                            : t('admin.announceCount', { n: textLength })}
                    />
                    <TextField
                        fullWidth
                        label={t('admin.announceLink')}
                        placeholder="https://…"
                        value={form.link}
                        onChange={setField('link')}
                        error={linkInvalid}
                        helperText={linkInvalid ? t('admin.announceLinkInvalid') : undefined}
                    />
                    <Stack
                        direction="row"
                        useFlexGap
                        spacing={2}
                        sx={{ flexWrap: 'wrap', rowGap: 2, alignItems: 'center' }}
                    >
                        <FormControl size="small" sx={{ minWidth: 140 }}>
                            <InputLabel id="announce-level-label">{t('admin.announceLevel')}</InputLabel>
                            <Select
                                labelId="announce-level-label"
                                label={t('admin.announceLevel')}
                                value={form.level}
                                onChange={setField('level')}
                            >
                                <MenuItem value="normal">{t('admin.announceLevelNormal')}</MenuItem>
                                <MenuItem value="important">{t('admin.announceLevelImportant')}</MenuItem>
                            </Select>
                        </FormControl>
                        <TextField
                            size="small"
                            type="datetime-local"
                            label={t('admin.announceOfflineAt')}
                            value={form.offlineAt}
                            onChange={setField('offlineAt')}
                            error={offlinePastError}
                            helperText={offlinePastError ? t('admin.announceOfflinePast') : undefined}
                            slotProps={{ inputLabel: { shrink: true } }}
                            sx={{ minWidth: 230 }}
                        />
                        {/* Clearing is offered while the stored notice has a
                            time; the emptied field goes out as null (D81). */}
                        {doc?.offlineAt
                            ? (
                                <Button
                                    size="small"
                                    disabled={busy}
                                    onClick={() => {
                                        setForm((prev) => ({ ...prev, offlineAt: '' }));
                                        setOfflinePastError(false);
                                    }}
                                >
                                    {t('admin.announceOfflineClear')}
                                </Button>
                            )
                            : null}
                    </Stack>
                    <Stack
                        direction="row"
                        useFlexGap
                        spacing={1}
                        sx={{ flexWrap: 'wrap', rowGap: 1 }}
                    >
                        <Button
                            variant="contained"
                            disabled={busy || !textOk}
                            onClick={publish}
                        >
                            {t('admin.announcePublish')}
                        </Button>
                        {onDisplay
                            ? (
                                <Button
                                    variant="contained"
                                    disabled={busy || !textOk}
                                    onClick={save}
                                >
                                    {t('admin.announceSave')}
                                </Button>
                            )
                            : null}
                        {onDisplay
                            ? (
                                <Button
                                    variant="outlined"
                                    color="warning"
                                    disabled={busy}
                                    onClick={withdraw}
                                >
                                    {t('admin.announceWithdraw')}
                                </Button>
                            )
                            : null}
                    </Stack>
                </Stack>
            </React.Fragment>
        );
    }

    return (
        <Card>
            {/* The header repeats the nav item's word, not a second name
                (D117 同一东西同名): zh was 公告管理 here against nav 公告. */}
            <CardHeader title={t('admin.announceTitle')} subheader={t('admin.announceDesc')} />
            <CardContent>{listing}</CardContent>
        </Card>
    );
}
