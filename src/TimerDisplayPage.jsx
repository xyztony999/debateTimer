import React, { useCallback, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import LanguageSwitcher from './components/LanguageSwitcher';
import SoundSettingsPanel from './components/SoundSettingsPanel';
import StatusPage from './components/StatusPage';
import TimerBox from './components/TimerBox';
import useDebateTimer from './timer/useDebateTimer';
import useTimerKeyboardShortcuts from './timer/useTimerKeyboardShortcuts';
import { stageDisplayName } from './utils/stageDisplayName';
import { useSiteBranding } from './context/SiteBrandingContext';
import './timer/display.css';

/**
 * Big-screen view (大屏端): an independent lightweight page — no MUI, no
 * navigation chrome. Follows a live control session read-only (BR-5);
 * falls back to a fully operable standalone timer when no session drives
 * it. Fullscreen via the ⛶ button or F.
 */
export default function TimerDisplayPage() {
    const { token } = useParams();
    const { t, i18n } = useTranslation();
    const [soundPanelOpen, setSoundPanelOpen] = useState(false);
    const [fullscreen, setFullscreen] = useState(false);
    // Site branding (R26, D260): the projector keeps its own tuned `--dt-*`
    // palette — the only brand surface here is the corner in the top bar,
    // and it renders only when the site actually customized name or logo.
    const { branding, logoSrc } = useSiteBranding();
    const showBrandCorner = branding.name !== null || branding.hasLogo;

    const {
        config,
        status,
        state,
        derived,
        following,
        displayBanner,
        actions,
    liveSides,
    } = useDebateTimer({ shareToken: token });

    useTimerKeyboardShortcuts({
        enabled: !following,
        isDual: derived.isDual,
        handlers: {
            onAnyInput: actions.cancelAdvance,
            onPrevStage: () => actions.goToAdjacentStage(-1),
            onNextStage: () => actions.goToAdjacentStage(1),
            toggleAff: actions.toggleAff,
            resetAff: () => {
                if (!state.sides.aff.running) {
                    actions.resetAff();
                }
            },
            toggleNeg: actions.toggleNeg,
            resetNeg: () => {
                if (!state.sides.neg.running) {
                    actions.resetNeg();
                }
            },
            toggleSingle: actions.toggleSingle,
            resetSingle: () => {
                if (state.sides.single.running) {
                    return;
                }
                if (state.stageId === 'sound_check') {
                    actions.prepZeroSingle();
                } else {
                    actions.resetSingle();
                }
            },
        },
    });

    const toggleFullscreen = useCallback(() => {
        if (document.fullscreenElement) {
            document.exitFullscreen?.();
        } else {
            document.documentElement.requestFullscreen?.();
        }
    }, []);

    useEffect(() => {
        const onChange = () => setFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', onChange);
        return () => document.removeEventListener('fullscreenchange', onChange);
    }, []);

    // F toggles fullscreen in every mode (a local display concern, never
    // forwarded to the session).
    useEffect(() => {
        const onKey = (event) => {
            if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) {
                return;
            }
            const target = event.target;
            if (target instanceof Element
                && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) {
                return;
            }
            if (event.key === 'f' || event.key === 'F') {
                event.preventDefault();
                toggleFullscreen();
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [toggleFullscreen]);

    const affLabel = config.teamNames?.aff || t('timer.affirmative');
    const negLabel = config.teamNames?.neg || t('timer.negative');

    // D42 (v1.1): prebuilt clock elements — the RAF readout publishes
    // stable side-view references, so this memo re-mints only the element
    // whose digits moved; unchanged clocks reconcile as identical element
    // references and skip their subtrees. (Hooks above the early returns.)
    const clockEls = React.useMemo(() => ({
        aff: (
            <TimerBox
                variant="display"
                sideState={liveSides.aff}
                blinking={derived.blinking.aff}
                active={derived.isFree && derived.activeSide === 'aff'}
                title={affLabel}
                badge={t('timer.affBadge')}
                graceText={t('timer.graceHint')}
                readonly={following}
                readonlyText={following ? t('timer.display.following') : null}
                startTitle={t('timer.shortcutAffToggle')}
                stopTitle={t('timer.shortcutAffToggle')}
                resetTitle={t('timer.shortcutAffReset')}
                onStart={actions.startAff}
                onStop={actions.stopAff}
                onReset={actions.resetAff}
            />
        ),
        neg: (
            <TimerBox
                variant="display"
                sideState={liveSides.neg}
                blinking={derived.blinking.neg}
                active={derived.isFree && derived.activeSide === 'neg'}
                title={negLabel}
                badge={t('timer.negBadge')}
                graceText={t('timer.graceHint')}
                readonly={following}
                readonlyText={following ? t('timer.display.following') : null}
                startTitle={t('timer.shortcutNegToggle')}
                stopTitle={t('timer.shortcutNegToggle')}
                resetTitle={t('timer.shortcutNegReset')}
                onStart={actions.startNeg}
                onStop={actions.stopNeg}
                onReset={actions.resetNeg}
            />
        ),
        single: (
            <TimerBox
                variant="display"
                sideState={liveSides.single}
                blinking={derived.blinking.single}
                graceText={t('timer.graceHint')}
                readonly={following}
                readonlyText={following ? t('timer.display.following') : null}
                hint={t('timer.hintSingle')}
                startTitle={t('timer.shortcutSingleToggle')}
                stopTitle={t('timer.shortcutSingleToggle')}
                resetTitle={t('timer.shortcutSingleReset')}
                onStart={actions.toggleSingle}
                onStop={actions.toggleSingle}
                onReset={actions.resetSingle}
            />
        ),
    }), [
        liveSides.aff, liveSides.neg, liveSides.single,
        derived.blinking.aff, derived.blinking.neg, derived.blinking.single,
        derived.isFree, derived.activeSide,
        following, affLabel, negLabel, t,
        actions.startAff, actions.stopAff, actions.resetAff,
        actions.startNeg, actions.stopNeg, actions.resetNeg,
        actions.toggleSingle, actions.resetSingle,
    ]);

    if (status === 'loading') {
        return null;
    }
    if (status === 'missing' || status === 'error') {
        return <StatusPage variant="display" />;
    }

    const stageName = stageDisplayName(t, state.stageId, config.stageLabels, i18n.language);
    const bannerClass = displayBanner ? `dt-banner dt-banner--${displayBanner}` : 'dt-banner';
    const bannerText = displayBanner === 'following' ? t('timer.display.following')
        : displayBanner === 'weak' ? t('timer.display.weakSignal')
            : displayBanner === 'ended' ? t('timer.display.sessionEnded')
                : '';

    return (
        <div className="dt-display">
            <header className="dt-bar">
                <span className={bannerClass} role="status">{bannerText}</span>
                <div className="dt-right">
                    <div className="dt-actions">
                        <LanguageSwitcher className="dt-lang" />
                        {/* FR-C01-04-12 (v1.1): sound settings belong to the
                            device that owns the runtime. While following, this
                            screen is silent (BR-C01-14) — the entry stays hidden
                            so it can never advertise a no-op; standalone
                            fallback mode plays locally and shows it. */}
                        {!following ? (
                            <button
                                type="button"
                                className="dt-icon-btn"
                                onClick={() => setSoundPanelOpen((open) => !open)}
                                title={t('settings.soundTitle')}
                            >
                                🔊
                            </button>
                        ) : null}
                        <button
                            type="button"
                            className="dt-icon-btn"
                            onClick={toggleFullscreen}
                            title={fullscreen ? t('timer.display.exitFullscreen') : t('timer.display.fullscreen')}
                        >
                            {fullscreen ? '⤡' : '⛶'}
                        </button>
                    </div>
                    {/* Brand corner (D260): only on a customized site, muted,
                        after the action group — projector atmosphere, not an
                        interactive control, so read screens skip it. */}
                    {showBrandCorner ? (
                        <div className="dt-brand" aria-hidden="true">
                            {logoSrc ? <img className="dt-brand-logo" src={logoSrc} alt="" /> : null}
                            {branding.name ? <span className="dt-brand-name">{branding.name}</span> : null}
                        </div>
                    ) : null}
                </div>
            </header>

            {soundPanelOpen && !following ? (
                <div className="dt-sound-panel">
                    <SoundSettingsPanel />
                </div>
            ) : null}

            <main className="dt-main">
                <div className="dt-stage-name">{stageName}</div>
                <div className="dt-clocks">
                    {derived.isDual ? (
                        <React.Fragment>
                            {clockEls.aff}
                            {clockEls.neg}
                        </React.Fragment>
                    ) : (
                        clockEls.single
                    )}
                </div>

                {derived.freeLocked ? (
                    <p className="dt-note dt-note--locked" role="status">{t('timer.free.locked')}</p>
                ) : null}
                {!following ? <p className="dt-note">{t('timer.hintStage')}</p> : null}
            </main>
        </div>
    );
}
