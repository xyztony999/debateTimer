import React, { Suspense, useEffect, useMemo, useState } from 'react';
import { Outlet, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import IconButton from '@mui/material/IconButton';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import { createTheme, ThemeProvider, useTheme } from '@mui/material/styles';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import LanguageSwitcher from '../LanguageSwitcher';
import { useAuth } from '../../context/AuthContext';
import { useColorMode } from '../../context/ColorModeContext';
import { accountService } from '../../services/accountService';
import { UnsavedGuardProvider, useUnsavedGuard } from './unsavedGuard';

/**
 * The admin console shell (admin-page v3.0 §4.0, D206/D209): one AppBar on
 * all seven URLs — the way back to the timer on its left, the fixed title
 * "Administration" in the middle, language / dark mode / sign-out on the
 * right — and a 1200px content column. The left navigation and the phone
 * drawer of R24 are gone: `/admin` is the card home page, the six areas are
 * reached from its cards and come back through their own "All settings" link.
 *
 * Inside the console the theme is nested: 8px corners and 1px card outlines
 * instead of shadows (D165/D209). The palette is the outer one, so light and
 * dark follow the rest of the app; theme.js itself is untouched.
 */
export default function AdminLayout() {
    const outerTheme = useTheme();
    const adminTheme = useMemo(() => createTheme(outerTheme, {
        shape: { borderRadius: 8 },
        components: {
            MuiCard: {
                styleOverrides: {
                    root: {
                        boxShadow: 'none',
                        border: `1px solid ${outerTheme.palette.divider}`,
                    },
                },
            },
        },
    }), [outerTheme]);

    return (
        <ThemeProvider theme={adminTheme}>
            <UnsavedGuardProvider>
                <AdminLayoutBody />
            </UnsavedGuardProvider>
        </ThemeProvider>
    );
}

function AdminLayoutBody() {
    const navigate = useNavigate();
    const { t } = useTranslation();
    const { logout } = useAuth();
    const { darkMode, toggleDarkMode } = useColorMode();
    const guard = useUnsavedGuard();
    const [totpUnavailable, setTotpUnavailable] = useState(false);

    useEffect(() => {
        document.body.classList.add('settings-body');
        return () => {
            document.body.classList.remove('settings-body');
        };
    }, []);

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

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', display: 'flex', flexDirection: 'column' }}>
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
                <Toolbar sx={{ gap: { xs: 0.5, sm: 1 } }}>
                    {/* Way back to the timer console: the same icon button the
                        settings page has (FX-18h). Unsaved work asks first. */}
                    <Tooltip title={t('settings.backToTimer')}>
                        <IconButton
                            color="inherit"
                            edge="start"
                            aria-label={t('settings.backToTimer')}
                            onClick={async () => {
                                if (!(await guard.run())) {
                                    return;
                                }
                                navigate('/');
                            }}
                        >
                            <ArrowBackIcon />
                        </IconButton>
                    </Tooltip>
                    {/* Fixed on every admin URL; the page's own h1 lives in the
                        content (FX-18h / FX-18n). */}
                    <Typography
                        variant="h6"
                        component="div"
                        sx={{
                            flexGrow: 1,
                            flexShrink: 0,
                            fontWeight: 500,
                            fontSize: { xs: '1rem', sm: '1.25rem' },
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {t('admin.title')}
                    </Typography>
                    <LanguageSwitcher variant="mui" size="small" compactAtXs />
                    <Tooltip title={darkMode ? t('timer.darkLight') : t('timer.darkDark')}>
                        <IconButton
                            color="inherit"
                            aria-label={darkMode ? t('timer.darkLight') : t('timer.darkDark')}
                            onClick={toggleDarkMode}
                        >
                            {darkMode ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
                        </IconButton>
                    </Tooltip>
                    <Button
                        color="inherit"
                        onClick={async () => {
                            if (!(await guard.run())) {
                                return;
                            }
                            await logout();
                            navigate('/login');
                        }}
                        sx={{ whiteSpace: 'nowrap', minWidth: 0, px: { xs: 0.5, sm: 1 } }}
                    >
                        {t('auth.logout')}
                    </Button>
                </Toolbar>
            </AppBar>

            <Container
                component="main"
                maxWidth={false}
                sx={{ pt: 3, pb: 6, width: '100%', maxWidth: 1200, mx: 'auto', px: { xs: 2, sm: 3 } }}
            >
                {totpUnavailable
                    ? <Alert severity="warning" sx={{ mb: 2 }}>{t('admin.totpUnavailableBanner')}</Alert>
                    : null}
                <Suspense fallback={null}>
                    <Outlet />
                </Suspense>
            </Container>
        </Box>
    );
}
