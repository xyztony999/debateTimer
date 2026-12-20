import React, { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { Link as RouterLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import AppBar from '@mui/material/AppBar';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Drawer from '@mui/material/Drawer';
import IconButton from '@mui/material/IconButton';
import Toolbar from '@mui/material/Toolbar';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import MenuIcon from '@mui/icons-material/Menu';
import LanguageSwitcher from '../LanguageSwitcher';
import { useAuth } from '../../context/AuthContext';
import { useColorMode } from '../../context/ColorModeContext';
import { accountService } from '../../services/accountService';
import { ADMIN_NAV_ITEMS, activeAdminNavIndex } from './navItems';
import { UnsavedGuardProvider, useUnsavedGuard } from './unsavedGuard';

// The backend is one place with its own entrance hall: a solid deep-blue
// 220px navigation on the left (D150/D151), the content beside it at most
// 1200px wide.
const NAV_WIDTH = 220;

/**
 * The admin console skeleton (admin-page v2.0 §4.0): permanent left nav on
 * ≥900px widths, a temporary drawer behind an AppBar hamburger below that.
 * The seven areas render into the Outlet; each loads only its own data.
 * An area holding unsaved work (today: the mail-template editor, FX-42i)
 * installs a guard that these own exits run before leaving.
 */
export default function AdminLayout() {
    return (
        <UnsavedGuardProvider>
            <AdminLayoutBody />
        </UnsavedGuardProvider>
    );
}

function AdminLayoutBody() {
    const navigate = useNavigate();
    const location = useLocation();
    const { t } = useTranslation();
    const { logout } = useAuth();
    const { darkMode, toggleDarkMode } = useColorMode();
    const theme = useTheme();
    const isWide = useMediaQuery(theme.breakpoints.up('md'));
    const guard = useUnsavedGuard();

    const [drawerOpen, setDrawerOpen] = useState(false);
    const [totpUnavailable, setTotpUnavailable] = useState(false);
    const hamburgerRef = useRef(null);
    const activeIndex = activeAdminNavIndex(location.pathname);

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

    const closeDrawer = () => {
        setDrawerOpen(false);
        // FX-18d: after the drawer closes, focus lands back on the hamburger.
        hamburgerRef.current?.focus();
    };

    const darkPaper = darkMode
        ? { bgcolor: 'background.paper', color: 'text.primary' }
        : { bgcolor: 'primary.main', color: 'primary.contrastText' };

    const nav = (
        <Box
            component="nav"
            aria-label={t('admin.title')}
            sx={{
                display: 'flex',
                flexDirection: 'column',
                height: '100%',
                ...darkPaper,
            }}
        >
            <Typography variant="h6" sx={{ px: 2, pt: 2.5, pb: 1.5, fontWeight: 500 }}>
                {t('admin.title')}
            </Typography>
            <Divider sx={{ borderColor: darkMode ? 'divider' : 'rgba(255,255,255,0.18)' }} />
            <Box sx={{ py: 1, flexGrow: 1 }}>
                {ADMIN_NAV_ITEMS.map((item, index) => {
                    const active = index === activeIndex;
                    return (
                        // Pure-text items, no icons, no grouping (D151): the selected
                        // one is marked by the 3px rounded bar on its left edge.
                        // Leaving with unsaved work asks first (FX-42i). The router
                        // decides on this click synchronously, so the click is held
                        // here and the navigation is done by hand once the guard —
                        // when there is one — has let it through.
                        <Box
                            key={item.path}
                            component={RouterLink}
                            to={item.path}
                            onClick={async (event) => {
                                event.preventDefault();
                                if (!(await guard.run())) {
                                    return;
                                }
                                if (!isWide) {
                                    closeDrawer();
                                }
                                navigate(item.path);
                            }}
                            aria-current={active ? 'page' : undefined}
                            sx={(currentTheme) => ({
                                position: 'relative',
                                display: 'block',
                                px: 2,
                                py: 1.1,
                                textDecoration: 'none',
                                color: 'inherit',
                                typography: 'subtitle2',
                                fontWeight: active ? 500 : 400,
                                opacity: active ? 1 : 0.85,
                                // Hover is an 8% white veil, on either color mode.
                                '&:hover': { bgcolor: 'rgba(255,255,255,0.08)' },
                                ...(active
                                    ? {
                                        bgcolor: 'rgba(255,255,255,0.06)',
                                        // The bar colour is the theme's own #90caf9
                                        // (dark-mode primary), used on both modes.
                                        '&::before': {
                                            content: '""',
                                            position: 'absolute',
                                            left: 0,
                                            top: 6,
                                            bottom: 6,
                                            width: 3,
                                            borderRadius: 1.5,
                                            bgcolor: currentTheme.palette.mode === 'dark'
                                                ? 'primary.main'
                                                : '#90caf9',
                                        },
                                    }
                                    : {}),
                            })}
                        >
                            {t(item.labelKey)}
                        </Box>
                    );
                })}
            </Box>
            {/* Way back to the timer console sits with the navigation, not in
                the AppBar (D151); sign-out, language and dark mode stay there. */}
            <Box sx={{ p: 2 }}>
                <Button
                    fullWidth
                    color="inherit"
                    sx={{ justifyContent: 'flex-start', px: 0.5 }}
                    onClick={async () => {
                        if (!(await guard.run())) {
                            return;
                        }
                        if (!isWide) {
                            setDrawerOpen(false);
                        }
                        navigate('/');
                    }}
                >
                    {t('settings.backToTimer')}
                </Button>
            </Box>
        </Box>
    );

    const drawerPaper = {
        width: NAV_WIDTH,
        boxSizing: 'border-box',
        border: 0,
        backgroundImage: 'none',
    };

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', display: 'flex' }}>
            {isWide ? (
                // The root reserves the 220px column (MUI's docked-drawer
                // pattern); without it the paper would overlay the content.
                <Drawer
                    variant="permanent"
                    open
                    sx={{ width: NAV_WIDTH, flexShrink: 0, '& .MuiDrawer-paper': drawerPaper }}
                >
                    {nav}
                </Drawer>
            ) : (
                <Drawer
                    open={drawerOpen}
                    onClose={closeDrawer}
                    sx={{ '& .MuiDrawer-paper': drawerPaper }}
                >
                    {nav}
                </Drawer>
            )}

            <Box sx={{ flexGrow: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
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
                    <Toolbar sx={{ gap: 1 }}>
                        {!isWide ? (
                            <Tooltip title={t('admin.nav.openMenu')}>
                                <IconButton
                                    ref={hamburgerRef}
                                    color="inherit"
                                    edge="start"
                                    onClick={() => setDrawerOpen(true)}
                                    aria-label={t('admin.nav.openMenu')}
                                >
                                    <MenuIcon />
                                </IconButton>
                            </Tooltip>
                        ) : null}
                        {/* The AppBar's title slot carries the current area's name
                            — the same word as the nav item and the area head. */}
                        <Typography variant="h6" component="h1" noWrap sx={{ flexGrow: 1, fontWeight: 500 }}>
                            {t(ADMIN_NAV_ITEMS[activeIndex].labelKey)}
                        </Typography>
                        <LanguageSwitcher variant="mui" size="small" />
                        <Tooltip title={darkMode ? t('timer.darkLight') : t('timer.darkDark')}>
                            <IconButton color="inherit" onClick={toggleDarkMode}>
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
                        >
                            {t('auth.logout')}
                        </Button>
                    </Toolbar>
                </AppBar>

                <Container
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
        </Box>
    );
}
