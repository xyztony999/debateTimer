import React, { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Stack from '@mui/material/Stack';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import { useFeedback } from '../../context/FeedbackContext';
import {
    deleteConfigurationById,
    listAllConfigurations,
} from '../../services/adminService';
import GalleryService from '../../services/GalleryService';
import AreaHead from './AreaHead';

/**
 * The "Debate templates" area (admin-page v2.0 §4.2, moved as it was): the
 * ledger of every account's templates with the acting-on-behalf edit deep
 * link, the display link, the gallery unpublish and the delete. It loads
 * only A5.
 */
export default function TemplatesArea() {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const theme = useTheme();
    // Only the layout for the actual viewport is rendered (MailArea's
    // isWide pattern) — no hidden duplicate in the DOM. md (≈900px) is the
    // admin skeleton's own compact breakpoint: below it the card's overflow
    // clipped the table (375 measured 539px of content in a 343px card).
    const isWide = useMediaQuery(theme.breakpoints.up('md'));
    const { confirm } = useFeedback();

    const [configs, setConfigs] = useState([]);
    const [error, setError] = useState('');

    const refresh = useCallback(async () => {
        const result = await listAllConfigurations();
        if (!result.success) {
            setError(result.message);
            return;
        }
        setError('');
        setConfigs(result.data);
    }, []);

    useEffect(() => {
        refresh();
    }, [refresh]);

    // The row actions, rendered by both the ledger table (md+) and the
    // stacked per-template cards (<900px): one source of truth for the
    // confirm flows (edit deep link / open display / unpublish / delete).
    const renderActions = (row) => (
        <>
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
        </>
    );

    const shareCell = (row) => (
        <>
            {row.shareEnabled ? t('share.enabled') : t('share.disabled')}
            {row.isPublic ? (
                <Chip size="small" color="primary" label={t('gallery.publicChip')} sx={{ ml: 1 }} />
            ) : null}
        </>
    );

    return (
        <Box>
            <AreaHead titleKey="admin.nav.templates" descKey="admin.templatesDesc" />
            {error ? <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert> : null}
            <Card>
                <CardContent>
                    {/* Ledger table from md (≈900px, the admin skeleton's own
                        compact breakpoint) up. Below md the card's overflow
                        clipped the table — the actions column sat outside the
                        viewport with nothing to scroll — so the same data
                        folds into one card per template (the users ledger's
                        pattern), keeping 编辑/删除 reachable at 375. */}
                    {isWide ? (
                    <Box sx={{ overflowX: 'auto' }}>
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
                                {/* Same empty-state sentence as the other ledgers
                                    (audit card pattern, admin-page §4.6) — the G4 gap. */}
                                {configs.length === 0 ? (
                                    <TableRow>
                                        <TableCell colSpan={4}>{t('admin.templatesEmpty')}</TableCell>
                                    </TableRow>
                                ) : configs.map((row) => (
                                    <TableRow key={row.id}>
                                        <TableCell>{row.name}</TableCell>
                                        <TableCell>{row.ownerUsername || row.ownerId}</TableCell>
                                        <TableCell>{shareCell(row)}</TableCell>
                                        <TableCell align="right">
                                            <Stack direction="row" spacing={1} sx={{ justifyContent: 'flex-end' }}>
                                                {renderActions(row)}
                                            </Stack>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    </Box>

                    ) : (
                    /* <900px: one card per template. Field labels reuse the
                        ledger's column headers (D117 同一东西同名). */
                    <Box>
                        {configs.length === 0 ? (
                            <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                                {t('admin.templatesEmpty')}
                            </Typography>
                        ) : configs.map((row) => (
                            <Box key={row.id} sx={{ py: 2, borderBottom: 1, borderColor: 'divider' }}>
                                <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                                    <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 500 }}>
                                        {row.name}
                                    </Typography>
                                    {row.isPublic ? (
                                        <Chip size="small" color="primary" label={t('gallery.publicChip')} />
                                    ) : null}
                                </Stack>
                                <Stack spacing={0.75} sx={{ mt: 1.5 }}>
                                    <Typography variant="body2">
                                        <Box component="span" sx={{ color: 'text.secondary' }}>{t('admin.owner')} </Box>
                                        {row.ownerUsername || row.ownerId}
                                    </Typography>
                                    <Typography variant="body2">
                                        <Box component="span" sx={{ color: 'text.secondary' }}>{t('share.status')} </Box>
                                        {row.shareEnabled ? t('share.enabled') : t('share.disabled')}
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
        </Box>
    );
}
