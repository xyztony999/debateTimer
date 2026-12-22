import React, {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import { ThemeProvider } from '@mui/material/styles';
import { createAppTheme } from '../theme';
import { useColorMode } from './ColorModeContext';
import {
    DEFAULT_SITE_BRANDING,
    normalizeSiteBrandingView,
    resolveLogoSrc,
    siteBrandingService,
} from '../services/brandingService';
import { applyBrandDocumentEffects } from '../utils/siteTitle';

const SiteBrandingContext = createContext({
    branding: DEFAULT_SITE_BRANDING,
    logoSrc: null,
    refreshBranding: async () => true,
});

/**
 * The site-branding application layer (R26, global/site-branding PageSpec
 * v1.0): one anonymous read per app load (SB01) feeding every brand surface —
 * the theme factory's primary color (D242, 浅深两套共用一个 main), the tab
 * title / favicons / theme-color (SB02), the auth shell brand row, the timer
 * app bar and the projector's brand corner. Branding has nothing to do with
 * the signed-in state (DA-17): guests and admins see the same view.
 *
 * Mount point: App root, wrapping the whole rendered tree so the nested
 * MUI ThemeProvider it renders is the one every component sees. Until the
 * read lands (and after a failure — silent, no retry button, SB01) the
 * built-in look stands in, byte-identical to the pre-branding app (DA-18).
 * No polling, no push: a branding change is seen on the next page load, or
 * immediately via `refreshBranding()` when the administrator saves in place
 * (SB03, called by the site-branding admin form).
 */
export function SiteBrandingProvider({ children }) {
    const { darkMode } = useColorMode();
    const [branding, setBranding] = useState(DEFAULT_SITE_BRANDING);
    const askedRef = useRef(false);

    // SB01 — one read per app load. The guard also keeps StrictMode's
    // double-run from asking twice; a failed or rate-limited read stays
    // silent on purpose (the page's main task is timing / signing in, the
    // brand is atmosphere), and the next load naturally retries. Like the
    // announcement banner, no cancellation: a late response after an
    // unmount is a harmless no-op on a provider that lives as long as the
    // app does.
    useEffect(() => {
        if (askedRef.current) {
            return undefined;
        }
        askedRef.current = true;
        siteBrandingService.getCurrent().then((result) => {
            if (result.success) {
                setBranding(normalizeSiteBrandingView(result.data));
            }
        });
        return undefined;
    }, []);

    const logoSrc = useMemo(() => resolveLogoSrc(branding), [branding]);

    // SB02 ①②③ — document-level effects. Each write skips a missing
    // element instead of failing; restoring the defaults puts the captured
    // index.html values back.
    useEffect(() => {
        applyBrandDocumentEffects({
            name: branding.name,
            color: branding.color,
            logoHref: branding.hasLogo ? logoSrc : null,
        });
    }, [branding, logoSrc]);

    // SB02 ⑦ — the theme factory rebuilds with the brand color; both modes
    // share this single main (D242). Null keeps the built-in tokens.
    const theme = useMemo(
        () => createAppTheme(darkMode ? 'dark' : 'light', branding.color),
        [darkMode, branding.color],
    );

    // SB03 — the admin site-branding form calls this after save / clear so
    // the same page's app bar, tab and favicon follow at once (no reload).
    const refreshBranding = useCallback(async () => {
        const result = await siteBrandingService.getCurrent();
        if (result.success) {
            setBranding(normalizeSiteBrandingView(result.data));
        }
        return Boolean(result.success);
    }, []);

    const value = useMemo(
        () => ({ branding, logoSrc, refreshBranding }),
        [branding, logoSrc, refreshBranding],
    );

    return (
        <SiteBrandingContext.Provider value={value}>
            <ThemeProvider theme={theme}>{children}</ThemeProvider>
        </SiteBrandingContext.Provider>
    );
}

export function useSiteBranding() {
    return useContext(SiteBrandingContext);
}
