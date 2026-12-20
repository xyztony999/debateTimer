import React, { useCallback, useEffect, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import LinearProgress from '@mui/material/LinearProgress';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import { getOverviewSummary } from '../../services/adminService';
import { formatDateTime } from '../../utils/dateTime';
import { overviewParticipants, truncateOverviewAnnouncement } from '../../utils/overview';
import AreaHead from './AreaHead';

/**
 * The admin overview (admin-page v2.0 §4.9): a read-only duty desk, read line
 * by line — five status rows, the recent-activity timeline and three quick
 * links. No KPI cards, no write operations; numbers appear once (the user
 * count), the rest are states.
 */
export default function OverviewArea() {
    const { t, i18n } = useTranslation();
    const [summary, setSummary] = useState(null);
    const [state, setState] = useState('loading'); // loading | ready | error

    const load = useCallback(async () => {
        setState('loading');
        const result = await getOverviewSummary();
        if (result.success) {
            setSummary(result.data);
            setState('ready');
        } else {
            setState('error');
        }
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    return (
        <Box>
            <AreaHead titleKey="admin.nav.overview" />
            {state === 'loading' ? <LinearProgress sx={{ mb: 3 }} /> : null}
            {state === 'error' ? (
                <Alert
                    severity="error"
                    action={(
                        <Button color="inherit" size="small" onClick={load}>
                            {t('common.retry')}
                        </Button>
                    )}
                >
                    {t('common.loadFailed')}
                </Alert>
            ) : null}
            {state === 'ready' && summary ? <OverviewBody summary={summary} /> : null}
        </Box>
    );
}

function OverviewBody({ summary }) {
    const { t, i18n } = useTranslation();

    // Who set the registration switch last, or that the server default is in
    // force — the same wording the site-settings area uses.
    const registrationNote = summary.registration?.source === 'admin' && summary.registration.updatedAt
        ? t('admin.overview.regChangedBy', {
            name: summary.registration.updatedBy || '—',
            time: formatDateTime(summary.registration.updatedAt, i18n.language),
        })
        : summary.registration?.source === 'env'
            ? t('admin.regNeverSet', {
                state: summary.registration.registrationOpen ? t('admin.stateOpen') : t('admin.stateClosed'),
            })
            : '';

    const announcement = summary.announcement;

    return (
        <Stack spacing={3} sx={{ maxWidth: 720 }}>
            {/* Label–value rows (FX-40b): label body2, value body1 — and the
                user count is the only number on the page. */}
            <Stack divider={<Divider flexItem />} spacing={1.5}>
                <OverviewRow
                    label={t('admin.nav.users')}
                    value={t('admin.overview.userCount', { count: summary.userCount })}
                    note={Number.isInteger(summary.newUsers7d) && summary.newUsers7d > 0
                        ? t('admin.overview.newUsers7d', { count: summary.newUsers7d })
                        : ''}
                />
                <OverviewRow
                    label={t('admin.overview.registration')}
                    value={summary.registration?.registrationOpen
                        ? t('admin.registrationOn')
                        : t('admin.registrationOff')}
                    note={registrationNote}
                />
                <OverviewRow
                    label={t('admin.overview.currentAnnouncement')}
                    value={announcement
                        ? truncateOverviewAnnouncement(announcement.text)
                        : t('admin.overview.noAnnouncement')}
                    valueSx={announcement
                        ? undefined
                        : { color: 'text.secondary', fontWeight: 400 }}
                    chip={announcement
                        ? (announcement.level === 'important'
                            ? t('admin.announceLevelImportant')
                            : t('admin.announceLevelNormal'))
                        : null}
                />
                <OverviewRow
                    label={t('admin.mail.channel')}
                    value={summary.mailReady ? t('admin.mail.channelOn') : t('admin.mail.channelOff')}
                    valueSx={summary.mailReady
                        ? { color: 'success.main' }
                        : { color: 'text.secondary', fontWeight: 400 }}
                />
                <OverviewRow
                    label={t('admin.totpStatus')}
                    value={summary.selfTotp?.enabled ? t('admin.totpOn') : t('admin.totpOff')}
                    note={t('admin.overview.selfNote')}
                />
            </Stack>

            {/* Recent activity: a plain text timeline; the full, filterable
                ledger lives in its own area (FX-40c). */}
            <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    {t('admin.overview.recentAudit')}
                </Typography>
                <Stack divider={<Divider flexItem />} spacing={1}>
                    {(summary.recentAudit?.items ?? []).map((item) => (
                        <Stack key={item.id} direction="row" spacing={1.5} sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
                            <Typography
                                variant="caption"
                                color="text.secondary"
                                title={formatDateTime(item.at, i18n.language, 'full') ?? undefined}
                                sx={{ minWidth: 96 }}
                            >
                                {formatDateTime(item.at, i18n.language) ?? '—'}
                            </Typography>
                            <Typography variant="body2">{t(`audit.event.${item.type}`)}</Typography>
                            <Typography variant="body2" color="text.secondary">
                                {overviewParticipants(item)}
                            </Typography>
                        </Stack>
                    ))}
                </Stack>
                <Link
                    component={RouterLink}
                    to="/admin/audit"
                    variant="body2"
                    sx={{ display: 'inline-block', mt: 1.5 }}
                >
                    {t('admin.overview.viewAllAudit')}
                </Link>
            </Box>

            {/* Quick links: the three most-visited areas, as plain text (FX-40d). */}
            <Box>
                <Typography variant="subtitle2" sx={{ mb: 1 }}>
                    {t('admin.overview.quickLinks')}
                </Typography>
                <Stack direction="row" spacing={2} divider={<Divider orientation="vertical" flexItem />}>
                    <Link component={RouterLink} to="/admin/users" variant="body2">
                        {t('admin.nav.users')}
                    </Link>
                    <Link component={RouterLink} to="/admin/templates" variant="body2">
                        {t('admin.nav.templates')}
                    </Link>
                    <Link component={RouterLink} to="/admin/mail" variant="body2">
                        {t('admin.nav.mail')}
                    </Link>
                </Stack>
            </Box>
        </Stack>
    );
}

function OverviewRow({ label, value, note, valueSx, chip }) {
    return (
        <Box>
            <Typography variant="body2" color="text.secondary">{label}</Typography>
            <Stack direction="row" spacing={1} sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}>
                <Typography variant="body1" sx={valueSx}>{value}</Typography>
                {chip ? <Chip size="small" label={chip} /> : null}
                {note ? (
                    <Typography variant="body2" color="text.secondary">{note}</Typography>
                ) : null}
            </Stack>
        </Box>
    );
}
