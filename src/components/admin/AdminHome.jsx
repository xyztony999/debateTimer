import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigationType, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardActionArea from '@mui/material/CardActionArea';
import CardContent from '@mui/material/CardContent';
import Chip from '@mui/material/Chip';
import Divider from '@mui/material/Divider';
import LinearProgress from '@mui/material/LinearProgress';
import Link from '@mui/material/Link';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import AccountCircleOutlinedIcon from '@mui/icons-material/AccountCircleOutlined';
import CampaignOutlinedIcon from '@mui/icons-material/CampaignOutlined';
import CheckCircleOutlineOutlinedIcon from '@mui/icons-material/CheckCircleOutlineOutlined';
import ChevronRightOutlinedIcon from '@mui/icons-material/ChevronRightOutlined';
import ErrorOutlineOutlinedIcon from '@mui/icons-material/ErrorOutlineOutlined';
import FormatListNumberedOutlinedIcon from '@mui/icons-material/FormatListNumberedOutlined';
import MailOutlinedIcon from '@mui/icons-material/MailOutlined';
import PeopleOutlinedIcon from '@mui/icons-material/PeopleOutlined';
import ReceiptLongOutlinedIcon from '@mui/icons-material/ReceiptLongOutlined';
import TuneOutlinedIcon from '@mui/icons-material/TuneOutlined';
import { useAuth } from '../../context/AuthContext';
import { getOverviewSummary } from '../../services/adminService';
import { formatDateTime } from '../../utils/dateTime';
import { selfTotpSummary } from '../../utils/passkeyView';
import {
    auditLatestAt,
    mailCardStatusKey,
    mailMissingKeys,
    mailMissingSeparator,
    newUsers7dCount,
    overviewParticipants,
    pluralCountKey,
    registrationNoteKind,
    truncateOverviewAnnouncement,
} from '../../utils/overview';
import { ADMIN_HOME_CARDS } from './homeCards';
import { useUnsavedGuard } from './unsavedGuard';

const CARD_ICONS = {
    PeopleOutlined: PeopleOutlinedIcon,
    FormatListNumberedOutlined: FormatListNumberedOutlinedIcon,
    CampaignOutlined: CampaignOutlinedIcon,
    MailOutlined: MailOutlinedIcon,
    ReceiptLongOutlined: ReceiptLongOutlinedIcon,
    TuneOutlined: TuneOutlinedIcon,
};

/**
 * The admin home page — "All settings" (admin-page v3.0 §4.9, FX-40a~40f,
 * D207/D208): six cards, one per area, each a whole-card link saying what
 * the area is like right now, with the account row beside the title and the
 * recent activity below. Read-only: the home makes no write calls. Loading
 * shows one bar under the title; a failed aggregate shows the retry instead
 * of half the page (A10 answers 500 as a whole when any source fails).
 */
export default function AdminHome() {
    const { t } = useTranslation();
    const { user } = useAuth();
    const location = useLocation();
    const navigationType = useNavigationType();

    // FX-18o: coming back from an area through its "All settings" link lands
    // focus on the card that was left, once the data is in; a failed load
    // lands on the retry button instead. A direct URL, reload or browser
    // back/forward carries no `fromArea` state and leaves focus alone.
    const returnAreaRef = useRef(
        navigationType === 'PUSH' && typeof location.state?.fromArea === 'string'
            ? location.state.fromArea
            : null,
    );
    const cardRefs = useRef({});
    const retryRef = useRef(null);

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

    useEffect(() => {
        if (state === 'ready') {
            const areaPath = returnAreaRef.current;
            if (areaPath) {
                returnAreaRef.current = null;
                cardRefs.current[areaPath]?.focus();
            }
        } else if (state === 'error') {
            if (returnAreaRef.current) {
                returnAreaRef.current = null;
                retryRef.current?.focus();
            }
        }
    }, [state]);

    return (
        <Box>
            <Box
                sx={{
                    display: 'flex',
                    flexDirection: { xs: 'column', md: 'row' },
                    justifyContent: 'space-between',
                    alignItems: 'flex-start',
                    gap: 1.5,
                    mb: 2,
                }}
            >
                <Typography variant="h5" component="h1" sx={{ fontWeight: 500 }}>
                    {t('admin.home.title')}
                </Typography>
                {state === 'ready' && summary ? (
                    <AccountRow
                        username={user?.username ?? ''}
                        selfTotp={summary.selfTotp}
                    />
                ) : null}
            </Box>

            {state === 'loading' ? <LinearProgress sx={{ mb: 3 }} /> : null}
            {state === 'error' ? (
                <Alert
                    severity="error"
                    action={(
                        <Button ref={retryRef} color="inherit" size="small" onClick={load}>
                            {t('common.retry')}
                        </Button>
                    )}
                >
                    {t('common.loadFailed')}
                </Alert>
            ) : null}
            {state === 'ready' && summary ? <HomeBody summary={summary} cardRefs={cardRefs} /> : null}
        </Box>
    );
}

/**
 * The account row (FX-18m): the signed-in account's name over its own
 * two-step state — on, passkeys only (with the count), or off (FX-43d) —
 * one link to the settings page's account tab, the place that can change it.
 * Leaving the console runs the unsaved-work guard first.
 */
function AccountRow({ username, selfTotp }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const guard = useUnsavedGuard();
    const totpState = selfTotpSummary(selfTotp);

    return (
        <Box
            component={RouterLink}
            to="/settings/account"
            aria-label={t('admin.home.selfLinkAria', { name: username })}
            onClick={async (event) => {
                event.preventDefault();
                if (!(await guard.run())) {
                    return;
                }
                navigate('/settings/account');
            }}
            sx={{
                display: 'inline-flex',
                flexDirection: 'column',
                alignItems: { xs: 'flex-start', md: 'flex-end' },
                textDecoration: 'none',
                color: 'inherit',
                borderRadius: 1,
                '&:hover .admin-account-name': { color: 'primary.main' },
                '&:focus-visible': {
                    outline: '2px solid',
                    outlineColor: 'primary.main',
                    outlineOffset: 2,
                },
            }}
        >
            <Stack direction="row" spacing={0.75} sx={{ alignItems: 'center' }}>
                <AccountCircleOutlinedIcon aria-hidden sx={{ fontSize: 18, color: 'text.secondary' }} />
                <Typography variant="subtitle2" className="admin-account-name" sx={{ fontWeight: 500 }}>
                    {username}
                </Typography>
            </Stack>
            <Typography variant="caption" color="text.secondary">
                {t(totpState.key, { count: totpState.count })}
            </Typography>
        </Box>
    );
}

function HomeBody({ summary, cardRefs }) {
    const { t, i18n } = useTranslation();
    const lng = i18n.language;
    const items = Array.isArray(summary.recentAudit?.items) ? summary.recentAudit.items : [];

    return (
        <>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1fr 1fr', lg: '1fr 1fr 1fr' },
                    gap: 2,
                    alignItems: 'stretch',
                }}
            >
                {ADMIN_HOME_CARDS.map((card) => (
                    <HomeCard
                        key={card.path}
                        card={card}
                        content={buildCardContent(card.path, summary, t, lng)}
                        cardRef={(node) => {
                            if (node) {
                                cardRefs.current[card.path] = node;
                            } else {
                                delete cardRefs.current[card.path];
                            }
                        }}
                    />
                ))}
            </Box>

            {/* Recent activity (FX-40e): no card shell — it is secondary to
                the six cards; reading width 720, the full ledger one click
                away in its header row. */}
            <Box sx={{ mt: 4, maxWidth: 720 }}>
                <Stack direction="row" sx={{ alignItems: 'baseline', justifyContent: 'space-between', mb: 1 }}>
                    <Typography variant="subtitle2" sx={{ fontWeight: 500 }}>
                        {t('admin.overview.recentAudit')}
                    </Typography>
                    <Link component={RouterLink} to="/admin/audit" variant="body2">
                        {t('admin.overview.viewAllAudit')}
                    </Link>
                </Stack>
                {items.length === 0 ? (
                    <Typography variant="body2" color="text.secondary">
                        {t('admin.home.recentEmpty')}
                    </Typography>
                ) : (
                    <Stack divider={<Divider flexItem />} spacing={1}>
                        {items.map((item) => (
                            <Stack
                                key={item.id}
                                direction="row"
                                spacing={1.5}
                                sx={{ alignItems: 'baseline', flexWrap: 'wrap' }}
                            >
                                <Typography
                                    variant="caption"
                                    color="text.secondary"
                                    title={formatDateTime(item.at, lng, 'full') ?? undefined}
                                    sx={{ minWidth: 96 }}
                                >
                                    {formatDateTime(item.at, lng) ?? '—'}
                                </Typography>
                                <Typography variant="body2">{t(`audit.event.${item.type}`)}</Typography>
                                <Typography variant="body2" color="text.secondary">
                                    {overviewParticipants(item)}
                                </Typography>
                            </Stack>
                        ))}
                    </Stack>
                )}
            </Box>
        </>
    );
}

/**
 * One card of the home grid (FX-18j / FX-18l): the whole card is the link;
 * the titled row carries the icon, the area name, the mail state icon (mail
 * card only) and a decorative chevron. The card's text is its accessible
 * name. Enter and Space both open it — an anchor responds to Enter natively,
 * so Space is handled here (CardActionArea's button semantics).
 */
function HomeCard({ card, content, cardRef }) {
    const { t } = useTranslation();
    const Icon = CARD_ICONS[card.icon];

    return (
        <Card
            sx={{
                minHeight: 116,
                height: '100%',
                display: 'flex',
                // FX-18l: the 2px focus ring with its 2px offset lives on the
                // CardActionArea; MUI's default Card overflow would clip it.
                overflow: 'visible',
                transition: 'border-color 120ms ease',
                '&:hover': { borderColor: 'primary.main' },
                '&:focus-within': { borderColor: 'primary.main' },
                '& .admin-home-card-focus': {
                    outline: '2px solid',
                    outlineColor: 'primary.main',
                    outlineOffset: '2px',
                },
            }}
        >
            <CardActionArea
                ref={cardRef}
                component={RouterLink}
                to={card.path}
                state={{ fromHomeCard: true }}
                data-card-path={card.path}
                focusVisibleClassName="admin-home-card-focus"
                onKeyDown={(event) => {
                    if (event.key === ' ') {
                        event.preventDefault();
                        event.currentTarget.click();
                    }
                }}
                sx={{ height: '100%', width: '100%', display: 'flex', alignItems: 'stretch' }}
            >
                <CardContent
                    sx={{
                        width: '100%',
                        display: 'flex',
                        gap: 1.5,
                        alignItems: 'flex-start',
                        p: 2,
                        '&:last-child': { pb: 2 },
                    }}
                >
                    <Icon aria-hidden sx={{ color: 'primary.main', fontSize: 24, mt: 0.25 }} />
                    <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Stack direction="row" spacing={1} sx={{ alignItems: 'center' }}>
                            <Typography
                                variant="subtitle1"
                                component="span"
                                sx={{ fontWeight: 500, lineHeight: 1.5 }}
                            >
                                {t(card.labelKey)}
                            </Typography>
                            <Box sx={{ flexGrow: 1 }} />
                            {content.mailConfigured === true ? (
                                <CheckCircleOutlineOutlinedIcon
                                    aria-hidden
                                    sx={{ color: 'success.main', fontSize: 20 }}
                                />
                            ) : content.mailConfigured === false ? (
                                <ErrorOutlineOutlinedIcon
                                    aria-hidden
                                    sx={{ color: 'warning.main', fontSize: 20 }}
                                />
                            ) : null}
                            <ChevronRightOutlinedIcon aria-hidden sx={{ color: 'text.secondary', fontSize: 22 }} />
                        </Stack>
                        <Typography
                            variant="body1"
                            sx={{ color: 'text.primary', mt: 0.5, overflowWrap: 'anywhere' }}
                        >
                            {content.status}
                        </Typography>
                        {content.support || content.chip ? (
                            <Stack
                                direction="row"
                                spacing={1}
                                sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5, mt: 0.25 }}
                            >
                                {content.support ? (
                                    <Typography
                                        variant="body2"
                                        color="text.secondary"
                                        sx={{ overflowWrap: 'anywhere' }}
                                    >
                                        {content.support}
                                    </Typography>
                                ) : null}
                                {content.chip ? <Chip size="small" label={content.chip} /> : null}
                            </Stack>
                        ) : null}
                    </Box>
                </CardContent>
            </CardActionArea>
        </Card>
    );
}

/** The two-line text and (mail card only) state icon of one card (FX-40b). */
function buildCardContent(path, summary, t, lng) {
    switch (path) {
        case '/admin/users': {
            const userCount = Number.isInteger(summary.userCount) ? summary.userCount : 0;
            const newUsers = newUsers7dCount(summary);
            return {
                status: t('admin.overview.userCount', { count: userCount }),
                support: newUsers > 0 ? t('admin.overview.newUsers7d', { count: newUsers }) : '',
            };
        }
        case '/admin/templates': {
            const templateCount = Number.isInteger(summary.templateCount) ? summary.templateCount : 0;
            const publicCount = Number.isInteger(summary.publicTemplateCount)
                ? summary.publicTemplateCount
                : 0;
            return {
                status: t(pluralCountKey('admin.home.templateCount', templateCount), { count: templateCount }),
                support: t(pluralCountKey('admin.home.publicTemplateCount', publicCount), { count: publicCount }),
            };
        }
        case '/admin/announcements': {
            const announcement = summary.announcement;
            if (!announcement) {
                return { status: t('admin.overview.noAnnouncement'), support: '', chip: '' };
            }
            return {
                status: truncateOverviewAnnouncement(announcement.text),
                support: t('admin.announceTimePublished', {
                    time: formatDateTime(announcement.publishedAt, lng) ?? '—',
                }),
                chip: announcement.level === 'important'
                    ? t('admin.announceLevelImportant')
                    : t('admin.announceLevelNormal'),
            };
        }
        case '/admin/mail': {
            const mail = summary.mail ?? {};
            const statusKey = mailCardStatusKey(mail);
            let status = t(statusKey);
            if (statusKey === 'admin.home.mailOff') {
                const missingKeys = mailMissingKeys(mail.missing);
                if (missingKeys.length > 0) {
                    const missingText = missingKeys
                        .map((key) => t(key))
                        .join(mailMissingSeparator(lng));
                    status += t('admin.home.mailMissing', { missing: missingText });
                }
            }
            return {
                status,
                support: mail.userVisible
                    ? t('admin.mail.userVisible')
                    : t('admin.mail.userNotVisible'),
                mailConfigured: Boolean(mail.configured),
            };
        }
        case '/admin/audit': {
            const total = Number.isInteger(summary.recentAudit?.total) ? summary.recentAudit.total : 0;
            const latestAt = auditLatestAt(summary);
            return {
                status: t(pluralCountKey('admin.home.auditTotal', total), { count: total }),
                support: latestAt === null
                    ? ''
                    : t('admin.home.auditLatest', { time: formatDateTime(latestAt, lng) ?? '—' }),
            };
        }
        case '/admin/settings': {
            const registration = summary.registration;
            const open = Boolean(registration?.registrationOpen);
            const kind = registrationNoteKind(registration);
            let support = '';
            if (kind === 'changed') {
                support = t('admin.overview.regChangedBy', {
                    name: registration.updatedBy || '—',
                    time: formatDateTime(registration.updatedAt, lng) ?? '—',
                });
            } else if (kind === 'default') {
                support = t('admin.regNeverSet', {
                    state: open ? t('admin.stateOpen') : t('admin.stateClosed'),
                });
            }
            return {
                status: open ? t('admin.registrationOn') : t('admin.registrationOff'),
                support,
            };
        }
        default:
            return { status: '', support: '' };
    }
}
