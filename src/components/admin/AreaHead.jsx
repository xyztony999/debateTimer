import React, { useEffect, useRef } from 'react';
import { Link as RouterLink, useLocation, useNavigationType, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { useUnsavedGuard } from './unsavedGuard';

/**
 * An area page's head (admin-page v3.0 §4.0 FX-18n): the "‹ All settings"
 * link back to the card home page — the first focusable element in the
 * content — then the area title as the page's one h1 (moved down from the
 * R24 AppBar), plus the one-line subtitle the users / templates / site
 * settings areas carry.
 *
 * Leaving asks the unsaved-work guard first (FX-081). Stepping in from a
 * home card moves focus onto the title (FX-18o); a direct URL, reload,
 * browser back/forward or an in-area `?edit=` change leaves focus alone.
 */
export default function AreaHead({ titleKey, descKey }) {
    const { t } = useTranslation();
    const navigate = useNavigate();
    const location = useLocation();
    const navigationType = useNavigationType();
    const guard = useUnsavedGuard();
    const headingRef = useRef(null);
    const focusHeadingRef = useRef(
        navigationType === 'PUSH' && Boolean(location.state?.fromHomeCard),
    );

    useEffect(() => {
        if (!focusHeadingRef.current) {
            return;
        }
        focusHeadingRef.current = false;
        headingRef.current?.focus();
    }, []);

    return (
        <Box sx={{ mb: 3 }}>
            <Box
                component={RouterLink}
                to="/admin"
                aria-label={t('admin.home.backAria')}
                onClick={async (event) => {
                    event.preventDefault();
                    if (!(await guard.run())) {
                        return;
                    }
                    navigate('/admin', { state: { fromArea: location.pathname } });
                }}
                sx={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 0.5,
                    mb: 1.5,
                    typography: 'body2',
                    textDecoration: 'none',
                    color: 'text.secondary',
                    borderRadius: 1,
                    '&:hover': { color: 'primary.main' },
                    '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: 2,
                    },
                }}
            >
                <ArrowBackIcon aria-hidden sx={{ fontSize: 18 }} />
                {t('admin.home.title')}
            </Box>
            <Typography
                variant="h6"
                component="h1"
                tabIndex={-1}
                ref={headingRef}
                sx={{ fontWeight: 500, outline: 'none' }}
            >
                {t(titleKey)}
            </Typography>
            {descKey ? (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {t(descKey)}
                </Typography>
            ) : null}
        </Box>
    );
}
