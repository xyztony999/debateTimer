import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import { useAuth } from '../context/AuthContext';
import { announcementService } from '../services/announcementService';
import {
    announcementSeverity,
    isBannerPath,
    readDismissedRevision,
    shouldShowAnnouncement,
    storeDismissedRevision,
} from '../utils/announcement';

/**
 * The one global notice banner (R21, P-05-02), mounted beside OfflineBanner
 * at the app root. It asks the server for the current notice once per app
 * load — no polling, no push (P-05 PRD §3.2) — and renders it in the normal
 * flow, above the app bar of the whitelisted pages, for signed-in accounts
 * only (D66). Closing records the notice's revision on this device only; a
 * new publish shows it to everyone again, an edit does not (D75).
 */
export default function AnnouncementBanner() {
    const { t } = useTranslation();
    const { user } = useAuth();
    const location = useLocation();
    const [announcement, setAnnouncement] = useState(null);
    const [dismissedRevision, setDismissedRevision] = useState(() => readDismissedRevision());
    const askedRef = useRef(false);

    useEffect(() => {
        // One read per app load, and only from a page that can show the
        // banner, so the excluded surfaces never ask (P-05 API §4.4.3). The
        // guard also keeps StrictMode's double-run from asking twice. A
        // failed read stays silent on purpose: the notice is secondary on a
        // page whose main task is timing (P-05 PRD §9), and the next reload
        // tries again — no error bar, no retry button. No cancellation
        // either: this instance lives as long as the app does, and a late
        // response after an unmount is a harmless no-op.
        if (askedRef.current || !user || !isBannerPath(location.pathname)) {
            return;
        }
        askedRef.current = true;
        announcementService.getCurrent().then((result) => {
            if (result.success) {
                setAnnouncement(result.data?.announcement ?? null);
            }
        });
    }, [user, location.pathname]);

    if (!shouldShowAnnouncement({
        announcement,
        dismissedRevision,
        signedIn: Boolean(user),
        pathname: location.pathname,
    })) {
        return null;
    }

    const important = announcement.level === 'important';
    return (
        <Alert
            variant="standard"
            severity={announcementSeverity(announcement.level)}
            role="status"
            square
            closeText={t('announce.close')}
            onClose={() => {
                // No round trip: the server does not learn of dismissals
                // (D67). Storage may refuse — the session fallback inside
                // still hides the banner for this visit.
                storeDismissedRevision(announcement.revision);
                setDismissedRevision(readDismissedRevision());
            }}
        >
            {/* The body is plain text, kept verbatim with its line breaks;
                nothing here renders HTML (P-05 PRD §5.5). */}
            <Box sx={{ minWidth: 0 }}>
                <Typography variant="body2" component="div" sx={{ whiteSpace: 'pre-wrap' }}>
                    <Box component="span" sx={{ fontWeight: 700 }}>{t('announce.label')}</Box>
                    {important
                        ? (
                            <Box component="span" sx={{ fontWeight: 700, ml: 1 }}>
                                {t('announce.importantTag')}
                            </Box>
                        )
                        : null}
                    <Box component="span" sx={{ ml: 1 }}>{announcement.text}</Box>
                </Typography>
                {announcement.link
                    ? (
                        <Link
                            href={announcement.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            variant="body2"
                            sx={{ display: 'inline-block', mt: 0.5 }}
                        >
                            {t('announce.linkLabel')}
                        </Link>
                    )
                    : null}
            </Box>
        </Alert>
    );
}
