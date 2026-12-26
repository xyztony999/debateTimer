import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import Alert from '@mui/material/Alert';
import Box from '@mui/material/Box';
import BrandMark from '../BrandMark';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import FormHelperText from '@mui/material/FormHelperText';
import LinearProgress from '@mui/material/LinearProgress';
import Radio from '@mui/material/Radio';
import RadioGroup from '@mui/material/RadioGroup';
import Stack from '@mui/material/Stack';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import { useFeedback } from '../../context/FeedbackContext';
import { useSiteBranding } from '../../context/SiteBrandingContext';
import {
    siteBrandingService,
    resolveLogoSrc,
} from '../../services/brandingService';
import {
    SITE_BRANDING_SWATCHES,
    LOGO_MAX_BYTES,
    bytesToBase64,
    buildSiteBrandingPayload,
    checkLogoBytes,
    siteBrandingFormValues,
    siteBrandingHeadState,
    siteBrandingIsDirty,
    siteBrandingSaveAvailable,
    siteBrandingServerErrorKey,
    validateSiteBrandingForm,
} from '../../utils/siteBranding';
import {
    DARK_PAPER,
    LIGHT_PAPER,
    brandContrastReport,
    brandPalette,
    normalizeBrandColor,
} from '../../utils/brandColor';
import { formatDateTime } from '../../utils/dateTime';

const MONO = { fontFamily: 'Monaco, Consolas, "Courier New", monospace' };

// The built-in tokens (theme.js): what the two preview strips show while no
// custom color is in force — the look that is actually live right now.
const BUILT_IN_LIGHT_MAIN = '#1e3a5f';
const BUILT_IN_DARK_MAIN = '#90caf9';

/**
 * The "Site branding" card, the second card of the site settings area
 * (admin-page v4.0 §5.5, FX-085~FX-100; 设计方案 R26 §1.4 ①): one form, one
 * Save — the whole-record semantics of BRANDING-SAVE. Three head-line states,
 * the Logo's inline upload with its three client checks and pending state,
 * the brand color with eight preset swatches and the two-strip live preview,
 * the public site address, and the landing-page switch that is disabled —
 * with a standing reason line — on deployments that do not serve their own
 * root. Field refusals land under their field with the same wording the
 * pre-check and the server's field-level 400 use.
 *
 * A save or a clear refills the card from the answer and refreshes the
 * global branding context, so the tab title, favicon, theme color, app bars
 * and the sign-in shell follow at once (FX-094, site-branding SB03).
 */
export default function SiteBrandingCard({ guardRef }) {
    const { t } = useTranslation();

    const [view, setView] = useState(null);
    const [state, setState] = useState('loading'); // loading | ready | error

    const load = useCallback(async () => {
        setState('loading');
        const result = await siteBrandingService.getAdminCurrent();
        if (!result.success) {
            setState('error');
            return;
        }
        setView(result.data);
        setState('ready');
    }, []);

    useEffect(() => {
        load();
    }, [load]);

    return (
        <Card sx={{ mt: 3 }}>
            <CardContent>
                <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 500, lineHeight: 1.5 }}>
                    {t('admin.siteBranding.title')}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                    {t('admin.siteBranding.desc')}
                </Typography>

                {state === 'loading' ? <LinearProgress aria-label={t('admin.siteBranding.title')} sx={{ mt: 2 }} /> : null}
                {state === 'error' ? (
                    <Stack direction="row" spacing={1} sx={{ mt: 2, alignItems: 'center' }}>
                        <Alert severity="error">{t('common.loadFailed')}</Alert>
                        <Button variant="outlined" size="small" onClick={() => load()}>
                            {t('common.retry')}
                        </Button>
                    </Stack>
                ) : null}
                {state === 'ready' && view ? (
                    <SiteBrandingForm view={view} onReplace={setView} guardRef={guardRef} />
                ) : null}
            </CardContent>
        </Card>
    );
}

/**
 * The form itself (FX-085~FX-100). Only rendered once the read succeeded —
 * loading and failure stay inside the card above (FX-097).
 */
function SiteBrandingForm({ view, onReplace, guardRef }) {
    const { t, i18n } = useTranslation();
    const { notify, confirm } = useFeedback();
    const { refreshBranding } = useSiteBranding();

    const loadedValues = useMemo(() => siteBrandingFormValues(view), [view]);
    const [values, setValues] = useState(loadedValues);
    const [baseline, setBaseline] = useState(loadedValues);
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState(false);
    const [notice, setNotice] = useState(null); // 'saved' after a successful save
    const [saving, setSaving] = useState(false);
    const [clearing, setClearing] = useState(false);

    // The Logo's pending disposition (FX-088): null = as loaded;
    // { kind: 'new', data, previewSrc } = replace on save;
    // { kind: 'remove' } = remove on save. The two never coexist.
    const [pendingLogo, setPendingLogo] = useState(null);
    const [logoBusy, setLogoBusy] = useState(false);
    const [logoError, setLogoError] = useState(null);

    const busy = saving || clearing;
    const saveRef = useRef(null);
    const fileRef = useRef(null);
    const alertRef = useRef(null);

    const modeLocked = view?.siteModeAvailable === false;

    // Every fresh read view (load, save answer, clear answer) refills the
    // fields and clears the pending Logo disposition; the "saved" sentence is
    // not touched here — it lingers until the next edit (FX-094).
    useEffect(() => {
        setValues(loadedValues);
        setBaseline(loadedValues);
        setErrors({});
        setFormError(false);
        setPendingLogo(null);
        setLogoError(null);
    }, [loadedValues]);

    const fieldsDirty = siteBrandingIsDirty(values, baseline);
    const dirty = fieldsDirty || pendingLogo !== null;
    const head = siteBrandingHeadState(view);
    const available = siteBrandingSaveAvailable({ state: 'ready', source: view?.source, dirty, busy });

    const headText = head.kind === 'admin'
        ? t('admin.siteBranding.sourceAdmin', {
            name: view.updatedBy || '—',
            time: formatDateTime(view.updatedAt, i18n.language) ?? '—',
        })
        : t(head.headKey);

    const confirmDiscard = useCallback(async () => {
        if (!dirty) {
            return true;
        }
        return confirm({
            title: t('admin.mail.unsavedTitle'),
            message: t('admin.siteBranding.unsavedBody'),
            confirmLabel: t('admin.mail.unsavedLeave'),
            cancelLabel: t('admin.mail.unsavedStay'),
            confirmColor: 'error',
        });
    }, [confirm, dirty, t]);

    // The area-level guard (FX-098): the area's exits — and, through the
    // registered callback, this card's own clear — ask about unsaved edits
    // first. The registration switch does not join the guard.
    useEffect(() => {
        if (!guardRef) {
            return undefined;
        }
        guardRef.current = confirmDiscard;
        return () => {
            guardRef.current = null;
        };
    }, [confirmDiscard, guardRef]);

    // A refresh or tab close falls to the browser's own dialog (FX-098).
    const dirtyRef = useRef(dirty);
    useEffect(() => {
        dirtyRef.current = dirty;
    });
    useEffect(() => {
        const handler = (event) => {
            if (dirtyRef.current) {
                event.preventDefault();
                event.returnValue = '';
            }
        };
        window.addEventListener('beforeunload', handler);
        return () => window.removeEventListener('beforeunload', handler);
    }, []);

    // A whole-form refusal moves focus onto its alert (FX-099).
    useEffect(() => {
        if (formError) {
            alertRef.current?.focus();
        }
    }, [formError]);

    // After a successful save focus stays on the Save button (FX-099); it is
    // aria-disabled rather than disabled so it can still hold focus.
    useEffect(() => {
        if (notice === 'saved') {
            saveRef.current?.focus();
        }
    }, [notice]);

    const handleChange = (field) => (event) => {
        const next = event.target.value;
        setValues((prev) => ({ ...prev, [field]: next }));
        setNotice(false);
        setErrors((prev) => {
            if (!prev[field]) {
                return prev;
            }
            const copy = { ...prev };
            delete copy[field];
            return copy;
        });
    };

    const setField = (field, value) => {
        setValues((prev) => ({ ...prev, [field]: value }));
        setNotice(false);
        setErrors((prev) => {
            if (!prev[field]) {
                return prev;
            }
            const copy = { ...prev };
            delete copy[field];
            return copy;
        });
    };

    // Fields are found by their ids so the first refusal can take focus
    // (FX-099); the site mode lands on its first radio.
    const focusField = (field) => {
        const id = field === 'siteMode' ? 'site-branding-siteMode' : `site-branding-${field}`;
        document.getElementById(id)?.focus();
    };

    // --- Logo upload (FX-088): read, three client checks, pending state. ---

    const handleFilePicked = (event) => {
        const file = event.target.files?.[0];
        event.target.value = ''; // re-picking the same file must fire again
        if (!file) {
            return;
        }
        setLogoError(null);
        if (file.size > LOGO_MAX_BYTES) {
            setLogoError('admin.siteBranding.logoTooLarge');
            return;
        }
        setLogoBusy(true);
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const bytes = new Uint8Array(reader.result);
                const check = checkLogoBytes(bytes);
                if (!check.ok) {
                    setLogoError(check.errorKey);
                } else {
                    const data = bytesToBase64(bytes);
                    // Picking a new file states the replace intent: a pending
                    // removal is cancelled (the two never submit together).
                    setPendingLogo({ kind: 'new', data, previewSrc: `data:image/png;base64,${data}` });
                }
            } catch {
                setLogoError('admin.siteBranding.logoReadFailed');
            }
            setLogoBusy(false);
        };
        reader.onerror = () => {
            setLogoError('admin.siteBranding.logoReadFailed');
            setLogoBusy(false);
        };
        reader.readAsArrayBuffer(file);
    };

    const handleRemoveLogo = () => {
        setLogoError(null);
        setPendingLogo({ kind: 'remove' });
        setNotice(false);
    };

    // --- save and clear (FX-093~FX-096) -------------------------------------

    const handleSave = async (event) => {
        event.preventDefault();
        if (!available) {
            return;
        }
        const check = validateSiteBrandingForm(values, view);
        if (!check.ok) {
            setErrors(check.errors);
            setFormError(false);
            setNotice(false);
            focusField(check.firstErrorField);
            return;
        }
        setErrors({});
        setFormError(false);
        setNotice(false);
        setSaving(true);
        const result = await siteBrandingService.saveAdmin(buildSiteBrandingPayload(values, pendingLogo));
        setSaving(false);
        if (!result.success) {
            if (result.status === 400 && result.field) {
                const key = siteBrandingServerErrorKey(result.field, result.message);
                if (key) {
                    setErrors({ [result.field]: key });
                    focusField(result.field);
                    return;
                }
            }
            setFormError(true);
            return;
        }
        onReplace(result.data);
        setNotice('saved');
        // The app-wide surfaces (tab, favicon, theme color, app bars, sign-in
        // shell) follow in place (FX-094, SB03).
        refreshBranding();
    };

    const handleClear = async () => {
        if (busy) {
            return;
        }
        // With unsaved edits, first confirm discarding them — then the clear
        // confirmation, each about its own object (FX-096).
        if (dirty && !(await confirmDiscard())) {
            return;
        }
        const accepted = await confirm({
            title: t('settings.confirmTitle'),
            message: t('admin.siteBranding.clearConfirm'),
            confirmLabel: t('admin.siteBranding.clearLabel'),
            confirmColor: 'error',
        });
        if (!accepted) {
            return;
        }
        setErrors({});
        setFormError(false);
        setNotice(false);
        setClearing(true);
        const result = await siteBrandingService.clearAdmin();
        setClearing(false);
        if (!result.success) {
            setFormError(true);
            return;
        }
        onReplace(result.data);
        notify(t('admin.siteBranding.cleared'), { severity: 'success' });
        refreshBranding();
    };

    // --- the pieces the preview and Logo rows need ---------------------------

    // The color as displayed: a complete #RRGGBB value lowercases at once
    // (FX-089), anything else stays as typed until the pre-check speaks.
    const colorDisplay = normalizeBrandColor(values.primaryColor) ?? values.primaryColor;
    const colorValid = normalizeBrandColor(values.primaryColor);

    const palettes = useMemo(() => (colorValid
        ? { light: brandPalette(colorValid, 'light'), dark: brandPalette(colorValid, 'dark') }
        : {
            light: brandPalette(BUILT_IN_LIGHT_MAIN, 'light'),
            dark: brandPalette(BUILT_IN_DARK_MAIN, 'dark'),
        }), [colorValid]);
    const report = useMemo(() => (colorValid ? brandContrastReport(colorValid) : null), [colorValid]);

    const modeReportPass = (mode) => {
        if (!report?.[mode]) {
            return true;
        }
        const entry = report[mode];
        return entry.buttonText.pass && entry.textOnBackground.pass && entry.uiOnBackground.pass;
    };
    const warnLight = colorValid ? !modeReportPass('light') : false;
    const warnDark = colorValid ? !modeReportPass('dark') : false;

    // The Logo shown in the 96px square: the pending image while replacing,
    // nothing while a removal is pending, the loaded record's otherwise (via
    // the cache-stamped logo endpoint), or the built-in mark when unset.
    const loadedLogoSrc = view?.hasLogo
        ? resolveLogoSrc({ hasLogo: true, logoUrl: view.logoUrl, logoUpdatedAt: view.logo?.updatedAt })
        : null;
    const shownLogoSrc = pendingLogo?.kind === 'new'
        ? pendingLogo.previewSrc
        : (pendingLogo?.kind === 'remove' ? null : loadedLogoSrc);
    const logoSet = shownLogoSrc !== null;
    // The remove button exists only while there is a Logo to remove — the
    // loaded record's, or one picked but not saved yet (FX-088).
    const canRemoveLogo = pendingLogo?.kind === 'new' || (view?.hasLogo && pendingLogo === null);

    return (
        <Box component="form" noValidate onSubmit={handleSave} sx={{ mt: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {headText}
            </Typography>

            <Box sx={{ mt: 2 }}>
                <TextField
                    fullWidth
                    label={t('admin.siteBranding.nameLabel')}
                    value={values.siteName}
                    onChange={handleChange('siteName')}
                    error={Boolean(errors.siteName)}
                    helperText={errors.siteName ? t(errors.siteName) : t('admin.siteBranding.nameHelper')}
                    id="site-branding-siteName"
                    slotProps={{ htmlInput: { maxLength: 120 } }}
                />
            </Box>

            <Box sx={{ mt: 2, display: 'flex', gap: 2, alignItems: 'flex-start', flexWrap: { xs: 'wrap', sm: 'nowrap' } }}>
                <Box
                    sx={{
                        width: 96,
                        height: 96,
                        flexShrink: 0,
                        borderRadius: 1.5,
                        border: '1px solid',
                        borderColor: 'divider',
                        bgcolor: 'action.hover',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        overflow: 'hidden',
                    }}
                >
                    {shownLogoSrc ? (
                        <Box
                            component="img"
                            src={shownLogoSrc}
                            alt=""
                            data-testid="branding-logo-preview"
                            sx={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                        />
                    ) : (
                        <BrandMark size={48} />
                    )}
                </Box>
                <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 0.5 }}>
                        <Typography variant="body2" sx={{ fontWeight: 500 }}>
                            {t('admin.siteBranding.logoLabel')}
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                            {logoSet ? t('admin.siteBranding.logoStateSet') : t('admin.siteBranding.logoStateUnset')}
                        </Typography>
                    </Stack>
                    <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                        {t('admin.siteBranding.logoHelper')}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 1, alignItems: 'center' }}>
                        <Button
                            variant="outlined"
                            size="small"
                            disabled={logoBusy}
                            onClick={() => fileRef.current?.click()}
                        >
                            {logoBusy ? t('admin.siteBranding.logoUploading') : t('admin.siteBranding.logoUpload')}
                        </Button>
                        {canRemoveLogo ? (
                            <Button size="small" color="error" onClick={handleRemoveLogo}>
                                {t('admin.siteBranding.logoRemove')}
                            </Button>
                        ) : null}
                        <input
                            ref={fileRef}
                            type="file"
                            accept="image/png"
                            style={{ display: 'none' }}
                            onChange={handleFilePicked}
                        />
                    </Stack>
                    {logoError ? (
                        <Typography variant="caption" color="error" sx={{ display: 'block', mt: 0.5 }}>
                            {t(logoError)}
                        </Typography>
                    ) : null}
                </Box>
            </Box>

            <Box sx={{ mt: 2 }}>
                <TextField
                    fullWidth
                    label={t('admin.siteBranding.colorLabel')}
                    value={colorDisplay}
                    onChange={handleChange('primaryColor')}
                    error={Boolean(errors.primaryColor)}
                    helperText={errors.primaryColor ? t(errors.primaryColor) : t('admin.siteBranding.colorHelper')}
                    id="site-branding-primaryColor"
                    slotProps={{ input: { sx: { ...MONO, fontSize: '0.85rem', maxWidth: 240 } } }}
                />
                <Stack direction="row" spacing={1} sx={{ mt: 1, alignItems: 'center', flexWrap: 'wrap', rowGap: 1 }}>
                    {SITE_BRANDING_SWATCHES.map((swatch) => (
                        <Button
                            key={swatch}
                            aria-label={swatch}
                            title={swatch}
                            onClick={() => setField('primaryColor', swatch.toLowerCase())}
                            sx={{
                                minWidth: 0,
                                width: 28,
                                height: 28,
                                p: 0,
                                borderRadius: 1,
                                border: '1px solid',
                                borderColor: 'divider',
                                bgcolor: swatch,
                                '&:hover': { bgcolor: swatch },
                                '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main', outlineOffset: 2 },
                            }}
                        />
                    ))}
                </Stack>
            </Box>

            {/* The two-strip preview (FX-090): real tokens of both modes,
                recomputed from the input as it types; below each strip its
                contrast warning when that mode falls short (D257 — the
                warning informs, it does not block, D235). */}
            <Box sx={{ mt: 2, display: 'grid', gap: 2, gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' } }}>
                <PreviewStrip
                    label={t('admin.siteBranding.previewLight')}
                    palette={palettes.light}
                    background={LIGHT_PAPER}
                    warning={warnLight ? t('admin.siteBranding.colorWarnText') : null}
                    saveLabel={t('admin.siteBranding.save')}
                    testId="branding-preview-light"
                />
                <PreviewStrip
                    label={t('admin.siteBranding.previewDark')}
                    palette={palettes.dark}
                    background={DARK_PAPER}
                    warning={warnDark ? t('admin.siteBranding.colorWarnDark') : null}
                    saveLabel={t('admin.siteBranding.save')}
                    testId="branding-preview-dark"
                />
            </Box>

            <Box sx={{ mt: 2 }}>
                <TextField
                    fullWidth
                    label={t('admin.siteBranding.publicUrlLabel')}
                    placeholder={t('admin.siteBranding.publicUrlPlaceholder')}
                    value={values.publicBaseUrl}
                    onChange={handleChange('publicBaseUrl')}
                    error={Boolean(errors.publicBaseUrl)}
                    helperText={errors.publicBaseUrl ? t(errors.publicBaseUrl) : (
                        <>
                            <Box component="span" sx={{ display: 'block' }}>
                                {t('admin.siteBranding.publicUrlHelper')}
                            </Box>
                            <Box component="span" sx={{ display: 'block' }}>
                                {t('admin.siteBranding.publicUrlPasskeyNote')}
                            </Box>
                        </>
                    )}
                    id="site-branding-publicBaseUrl"
                    slotProps={{ input: { sx: { ...MONO, fontSize: '0.85rem' } } }}
                />
            </Box>

            <Divider sx={{ mt: 3, mb: 2 }} />
            <Typography variant="body2" sx={{ fontWeight: 500 }}>
                {t('admin.siteBranding.modeTitle')}
            </Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>
                {t('admin.siteBranding.modeDesc')}
            </Typography>
            <FormControl error={Boolean(errors.siteMode)} sx={{ mt: 1 }}>
                <RadioGroup row name="siteMode" value={values.siteMode} onChange={handleChange('siteMode')}>
                    <FormControlLabel
                        value="site"
                        control={<Radio id="site-branding-siteMode" disabled={modeLocked} size="small" />}
                        label={t('admin.siteBranding.modeSite')}
                    />
                    <FormControlLabel
                        value="app"
                        control={<Radio id="site-branding-siteMode-app" disabled={modeLocked} size="small" />}
                        label={t('admin.siteBranding.modeApp')}
                    />
                </RadioGroup>
                {errors.siteMode ? <FormHelperText>{t(errors.siteMode)}</FormHelperText> : null}
            </FormControl>
            {modeLocked ? (
                <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
                    {t('admin.siteBranding.modeDisabled')}
                </Typography>
            ) : null}

            {formError ? (
                <Alert ref={alertRef} tabIndex={-1} severity="error" sx={{ mt: 2, outline: 'none' }}>
                    {t('common.actionFailed')}
                </Alert>
            ) : null}
            {notice === 'saved' ? (
                <Alert severity="success" sx={{ mt: 2 }}>
                    {t('admin.siteBranding.saved')}
                </Alert>
            ) : null}

            <Stack
                direction={{ xs: 'column', sm: 'row' }}
                spacing={1}
                sx={{
                    mt: 2,
                    alignItems: { xs: 'stretch', sm: 'center' },
                    justifyContent: { sm: 'flex-end' },
                }}
            >
                {head.showClear ? (
                    <Button
                        color="error"
                        onClick={handleClear}
                        disabled={busy}
                        sx={{ alignSelf: { xs: 'flex-start', sm: 'auto' } }}
                    >
                        {t('admin.siteBranding.clearLabel')}
                    </Button>
                ) : null}
                <Button
                    ref={saveRef}
                    type="submit"
                    variant="contained"
                    aria-disabled={available ? undefined : 'true'}
                    sx={{
                        width: { xs: '100%', sm: 'auto' },
                        '&[aria-disabled="true"]': { opacity: 0.38 },
                    }}
                >
                    {t('admin.siteBranding.save')}
                </Button>
            </Stack>
        </Box>
    );
}

/**
 * One preview strip: a button, a link and a focus ring painted with the real
 * derived tokens of one mode on that mode's paper (FX-090). Purely
 * demonstrative — aria-hidden samples, the label carries the words.
 */
function PreviewStrip({ label, palette, background, warning, saveLabel, testId }) {
    return (
        <Box sx={{ minWidth: 0 }} data-testid={testId}>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 0.5 }}>
                {label}
            </Typography>
            <Box
                sx={{
                    bgcolor: background,
                    borderRadius: 1.5,
                    border: '1px solid',
                    borderColor: 'divider',
                    p: 1.25,
                    display: 'flex',
                    alignItems: 'center',
                    gap: 1.5,
                    flexWrap: 'wrap',
                }}
            >
                <Box
                    aria-hidden
                    component="span"
                    sx={{
                        bgcolor: palette.main,
                        color: palette.contrastText,
                        px: 1.25,
                        py: 0.5,
                        borderRadius: 1,
                        fontSize: '0.8125rem',
                        fontWeight: 500,
                        lineHeight: 1.6,
                    }}
                >
                    {saveLabel}
                </Box>
                <Box
                    aria-hidden
                    component="span"
                    sx={{ color: palette.main, textDecoration: 'underline', fontSize: '0.8125rem' }}
                >
                    {palette.main}
                </Box>
                <Box
                    aria-hidden
                    sx={{ width: 40, height: 14, border: '2px solid', borderColor: palette.main, borderRadius: 1 }}
                />
            </Box>
            {warning ? (
                <Typography variant="caption" sx={{ color: 'warning.main', display: 'block', mt: 0.5 }}>
                    {warning}
                </Typography>
            ) : null}
        </Box>
    );
}
