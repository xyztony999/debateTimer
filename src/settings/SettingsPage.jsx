import { useEffect, useRef } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import AppBar from '@mui/material/AppBar';
import Toolbar from '@mui/material/Toolbar';
import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import IconButton from '@mui/material/IconButton';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useTheme } from '@mui/material/styles';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import HelpOutlinedIcon from '@mui/icons-material/HelpOutlined';
import LightModeOutlinedIcon from '@mui/icons-material/LightModeOutlined';
import DarkModeOutlinedIcon from '@mui/icons-material/DarkModeOutlined';
import LanguageSwitcher from '../components/LanguageSwitcher';
import { normalizeOwnerScope } from '../utils/settingsScope';
import { useColorMode } from '../context/ColorModeContext';
import { useAuth } from '../context/AuthContext';
import { useFeedback } from '../context/FeedbackContext';
import { SETTINGS_TABS, carriesTemplateDeepLink, settingsTabIndex } from './tabs';
import { useTemplateEditor } from './useTemplateEditor';
import TemplatesTab from './TemplatesTab';
import TimerTab from './TimerTab';
import AccountTab from './AccountTab';

/**
 * The settings page, now three tabs on three URLs (S-01-account v1.2 §5.0,
 * decision D153): "Debate templates" at `/settings` (the default), "Timer
 * settings" at `/settings/timer`, "Account & security" at `/settings/account`.
 * The component stays mounted across tab switches — the tab is just the URL —
 * so the template form state lives here, above the tabs, and unsaved edits
 * survive switching tabs (FX-15c). Leaving the page with unsaved edits asks
 * first, in the interface language; a refresh or tab close falls back to the
 * browser's own beforeunload dialog.
 */
const SettingsPage = () => {
    const navigate = useNavigate();
    const location = useLocation();
    const [searchParams] = useSearchParams();
    const { t } = useTranslation();
    const { darkMode, toggleDarkMode } = useColorMode();
    const { user, logout } = useAuth();
    const { confirm, alert: showAlert } = useFeedback();
    const theme = useTheme();
    // Below sm the right-hand controls already wrap to the second row; on
    // an administrator account the extra Admin entry goes on the title row
    // (instead of squeezing Sign out or overflowing the viewport). The
    // control sizes and the ordinary-user layout stay exactly as they are.
    const isNarrow = useMediaQuery(theme.breakpoints.down('sm'));

    // Admin deep links carry ?ownerId=&name=; editing one's OWN templates must
    // behave like a normal visit (no banner, memory kept), and ?name=
    // preselects that template over the remembered one. The parameters belong
    // to the templates tab: arriving on another tab with them switches there.
    const ownerId = normalizeOwnerScope(
        user?.role === 'admin' ? (searchParams.get('ownerId') || undefined) : undefined,
        user?.id,
    );
    const tabIndex = settingsTabIndex(location.pathname);

    useEffect(() => {
        if (tabIndex !== 0 && carriesTemplateDeepLink(searchParams)) {
            const query = searchParams.toString();
            navigate(`/settings${query ? `?${query}` : ''}`, { replace: true });
        }
    }, [tabIndex, searchParams, navigate]);

    const editor = useTemplateEditor({ ownerId, deepLinkName: searchParams.get('name') });

    // The beforeunload hook needs the newest dirty check at unload time, when
    // no render has run; keep a live reference to the closure.
    const isDirtyRef = useRef(editor.isDirty);
    useEffect(() => {
        isDirtyRef.current = editor.isDirty;
    });

    useEffect(() => {
        document.body.classList.add('settings-body');
        return () => {
            document.body.classList.remove('settings-body');
        };
    }, []);

    useEffect(() => {
        const handler = (event) => {
            if (isDirtyRef.current()) {
                // The browser renders its own dialog; the text is not
                // translatable — the in-app confirm covers the spoken exits.
                event.preventDefault();
                event.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handler);
        return () => {
            window.removeEventListener('beforeunload', handler);
        };
    }, []);

    const confirmDiscard = async () => {
        if (!editor.isDirty()) {
            return true;
        }
        return confirm({
            title: t('settings.unsavedTitle'),
            message: t('settings.unsavedBody'),
            confirmLabel: t('settings.unsavedLeave'),
            cancelLabel: t('settings.unsavedStay'),
            confirmColor: 'error',
        });
    };

    const leaveSettings = async (to) => {
        if (!(await confirmDiscard())) {
            return;
        }
        navigate(to);
    };

    const handleLogout = async () => {
        if (!(await confirmDiscard())) {
            return;
        }
        await logout();
        navigate('/login');
    };

    const handleTabChange = (_event, value) => {
        const tab = SETTINGS_TABS[value];
        if (!tab || value === tabIndex) {
            return;
        }
        navigate(tab.path);
        // FX-15e: after the switch, focus sits on the tab's own title.
        document.getElementById(`settings-tab-${value}`)?.focus({ preventScroll: true });
    };

    return (
        <Box sx={{ minHeight: '100vh', bgcolor: 'background.default', pb: 6 }}>
            <AppBar
                position="sticky"
                elevation={0}
                color={darkMode ? 'default' : 'primary'}
                sx={{
                    borderBottom: 1,
                    borderColor: 'divider',
                    ...(darkMode
                        ? {
                            bgcolor: 'background.paper',
                            color: 'text.primary',
                            backgroundImage: 'none',
                        }
                        : {}),
                }}
            >
                <Toolbar sx={{ gap: 1, flexWrap: 'wrap', py: { xs: 1, sm: 0 } }}>
                    <Tooltip title={t('settings.backToTimer')}>
                        <IconButton
                            color="inherit"
                            edge="start"
                            onClick={() => leaveSettings('/')}
                            aria-label={t('settings.backToTimer')}
                        >
                            <ArrowBackIcon />
                        </IconButton>
                    </Tooltip>
                    <Typography
                        variant="h6"
                        component="h1"
                        color="inherit"
                        sx={{ flexGrow: 1, fontWeight: 500 }}
                    >
                        {t('settings.pageTitle')}
                    </Typography>
                    {isNarrow && user?.role === 'admin' ? (
                        <Button color="inherit" onClick={() => leaveSettings('/admin')}>
                            {t('admin.short')}
                        </Button>
                    ) : null}
                    <Box
                        role="toolbar"
                        aria-label={t('settings.toolbar')}
                        sx={{
                            display: 'flex',
                            alignItems: 'center',
                            flexWrap: 'wrap',
                            maxWidth: '100%',
                            gap: 1.5,
                        }}
                    >
                        <LanguageSwitcher variant="mui" size="small" />
                        {!isNarrow && user?.role === 'admin' ? (
                            <Button color="inherit" onClick={() => leaveSettings('/admin')}>
                                {t('admin.short')}
                            </Button>
                        ) : null}
                        <Tooltip title={darkMode ? t('timer.darkLight') : t('timer.darkDark')}>
                            <IconButton
                                color="inherit"
                                onClick={toggleDarkMode}
                                aria-label={darkMode ? t('timer.darkLight') : t('timer.darkDark')}
                            >
                                {darkMode ? <LightModeOutlinedIcon /> : <DarkModeOutlinedIcon />}
                            </IconButton>
                        </Tooltip>
                        <Tooltip title={t('settings.helpTitle')}>
                            <IconButton
                                color="inherit"
                                onClick={() => showAlert({
                                    title: t('settings.helpTitle'),
                                    message: t('settings.helpAlert'),
                                })}
                                aria-label={t('settings.help')}
                            >
                                <HelpOutlinedIcon />
                            </IconButton>
                        </Tooltip>
                        <Button color="inherit" onClick={handleLogout}>
                            {t('auth.logout')}
                        </Button>
                    </Box>
                </Toolbar>
            </AppBar>

            {/* The tab row: one URL per tab (FX-15a); the indicator follows the
                current URL, so back/forward and deep links land correctly. */}
            <Box sx={{ bgcolor: 'background.paper', borderBottom: 1, borderColor: 'divider' }}>
                <Container maxWidth="lg">
                    <Tabs
                        value={tabIndex}
                        onChange={handleTabChange}
                        aria-label={t('settings.pageTitle')}
                        // 走查 R27：窄屏（<600px，375 英文/法文）三栏并排时文字放不下——
                        // 窄屏改等宽 + 标签可换行，避免横向滚动与箭头裁掉首尾两项。
                        variant={isNarrow ? 'fullWidth' : 'scrollable'}
                        {...(isNarrow ? {} : { scrollButtons: 'auto', allowScrollButtonsMobile: true })}
                        sx={{ minHeight: 48 }}
                    >
                        {SETTINGS_TABS.map((tab, index) => (
                            <Tab
                                key={tab.path}
                                id={`settings-tab-${index}`}
                                label={t(tab.labelKey)}
                                sx={{
                                    minHeight: 48,
                                    fontWeight: 500,
                                    ...(isNarrow ? {
                                        px: 1,
                                        whiteSpace: 'normal',
                                        lineHeight: 1.25,
                                        textAlign: 'center',
                                    } : {}),
                                }}
                            />
                        ))}
                    </Tabs>
                </Container>
            </Box>

            <Container maxWidth="lg" sx={{ pt: 3 }}>
                {/* Tab 行下直接是当前栏内容（设计方案 §1.4 ⑦）：不再有共享副文本，
                    「自定义辩论比赛时间和计时器」对账号与安全栏文不对题。 */}
                {tabIndex === 0 ? <TemplatesTab editor={editor} ownerId={ownerId} /> : null}
                {tabIndex === 1 ? <TimerTab /> : null}
                {tabIndex === 2 ? <AccountTab /> : null}
            </Container>
        </Box>
    );
};

export default SettingsPage;
