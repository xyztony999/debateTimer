// Pure brand-color math for site branding (R26, 设计方案 §1.1 D256/D257 —
// api-P-08-branding DA scope is the server side; this file is the front-end
// twin). No React, no DOM: the derivation and the three WCAG contrast checks
// are unit-tested directly (brandColor.test.js). The contrast ratio is the
// WCAG relative-luminance formula computed by hand — zero new dependencies.

/** The strict '#RRGGBB' shape — three-digit, rgb() and named forms refuse. */
export const BRAND_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

/** True for a strict '#RRGGBB' string. */
export function isValidBrandColor(value) {
    return typeof value === 'string' && BRAND_COLOR_RE.test(value);
}

/** trim + lowercase a '#RRGGBB' value; null for anything invalid (env 与保存同一口径). */
export function normalizeBrandColor(value) {
    if (typeof value !== 'string') {
        return null;
    }
    const trimmed = value.trim();
    return BRAND_COLOR_RE.test(trimmed) ? trimmed.toLowerCase() : null;
}

// --- color space conversions (hex ↔ RGB ↔ HSL), all internal -----------------

function hexToRgb(hex) {
    const value = Number.parseInt(hex.slice(1), 16);
    return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function rgbToHex({ r, g, b }) {
    const channel = (n) => Math.round(Math.min(255, Math.max(0, n)))
        .toString(16)
        .padStart(2, '0');
    return `#${channel(r)}${channel(g)}${channel(b)}`;
}

function rgbToHsl({ r, g, b }) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    let h = 0;
    let s = 0;
    if (max !== min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        if (max === rn) {
            h = (gn - bn) / d + (gn < bn ? 6 : 0);
        } else if (max === gn) {
            h = (bn - rn) / d + 2;
        } else {
            h = (rn - gn) / d + 4;
        }
        h /= 6;
    }
    return { h, s, l };
}

function hslToRgb({ h, s, l }) {
    if (s === 0) {
        const v = l * 255;
        return { r: v, g: v, b: v };
    }
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const channel = (t) => {
        let tt = t;
        if (tt < 0) tt += 1;
        if (tt > 1) tt -= 1;
        if (tt < 1 / 6) return p + (q - p) * 6 * tt;
        if (tt < 1 / 2) return q;
        if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
        return p;
    };
    return { r: channel(h + 1 / 3) * 255, g: channel(h) * 255, b: channel(h - 1 / 3) * 255 };
}

/** Hex '#rrggbb' → 'rgba(r, g, b, alpha)' — the format the auth-shell
    gradients and inline styles use. Null for an invalid color. */
export function withAlpha(color, alpha) {
    const normalized = normalizeBrandColor(color);
    if (!normalized) {
        return null;
    }
    const { r, g, b } = hexToRgb(normalized);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function atLightness(hex, l) {
    const { h, s } = rgbToHsl(hexToRgb(hex));
    return rgbToHex(hslToRgb({ h, s, l: Math.min(1, Math.max(0, l)) }));
}

function lightnessOf(hex) {
    return rgbToHsl(hexToRgb(hex)).l;
}

// --- WCAG relative luminance and contrast ratio (no library) -----------------

function channelLuminance(channel8bit) {
    const c = channel8bit / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex) {
    const normalized = normalizeBrandColor(hex);
    if (!normalized) {
        return null;
    }
    const { r, g, b } = hexToRgb(normalized);
    return 0.2126 * channelLuminance(r) + 0.7152 * channelLuminance(g) + 0.0722 * channelLuminance(b);
}

export function contrastRatio(hexA, hexB) {
    const la = relativeLuminance(hexA);
    const lb = relativeLuminance(hexB);
    if (la === null || lb === null) {
        return null;
    }
    const [lighter, darker] = la >= lb ? [la, lb] : [lb, la];
    return (lighter + 0.05) / (darker + 0.05);
}

// --- derivation (设计方案 §1.1: 派生档不硬编码，由程序从 main 推导) -----------

/** The dark-mode paper token of theme.js — the floor check's reference. */
export const DARK_PAPER = '#1a2332';
/** The light-mode text surface (paper) for the text-contrast check. */
export const LIGHT_PAPER = '#ffffff';
/** The dark ink the current dark theme uses as contrastText. */
export const CONTRAST_TEXT_INK = '#0d1b2a';
export const CONTRAST_TEXT_WHITE = '#ffffff';

const DERIVE_RULES = Object.freeze({
    light: Object.freeze({ lightDelta: 0.12, darkDelta: -0.1 }),
    dark: Object.freeze({ lightDelta: 0.18, darkDelta: -0.08 }),
});

// Dark-surface floor: below 3:1 against the dark paper the main color is
// brightened in +5%L steps up to +25%L total; past the cap the capped value
// stays and the contrast warning (admin preview) is what tells the manager.
const DARK_FLOOR_RATIO = 3;
const DARK_FLOOR_STEP = 0.05;
const DARK_FLOOR_CAP = 0.25;
const CONTRAST_TEXT_LUMINANCE_MIN = 0.35;

function brightenForDarkSurface(hex) {
    let current = hex;
    let l = lightnessOf(current);
    const cap = lightnessOf(current) + DARK_FLOOR_CAP;
    let applied = false;
    while (contrastRatio(current, DARK_PAPER) < DARK_FLOOR_RATIO && l < cap) {
        l = Math.min(cap, l + DARK_FLOOR_STEP);
        current = atLightness(hex, l);
        applied = true;
    }
    return { hex: current, applied };
}

/**
 * The four primary tokens for one brand color under one mode (§1.1 table).
 * The single brand color feeds `main` in both modes (D242); `light`/`dark`
 * are derived HSL-lightness steps, `contrastText` picks white vs. dark ink
 * from the main color's WCAG luminance. Returns null for an invalid color —
 * callers keep the built-in theme then.
 */
export function brandPalette(color, mode = 'light') {
    const normalized = normalizeBrandColor(color);
    if (!normalized) {
        return null;
    }
    const isDark = mode === 'dark';

    let main = normalized;
    let darkFloorApplied = false;
    if (isDark) {
        const brightened = brightenForDarkSurface(main);
        main = brightened.hex;
        darkFloorApplied = brightened.applied;
    }

    const rules = isDark ? DERIVE_RULES.dark : DERIVE_RULES.light;
    return {
        main,
        light: atLightness(main, lightnessOf(main) + rules.lightDelta),
        dark: atLightness(main, lightnessOf(main) + rules.darkDelta),
        // A bright main carries the dark ink, a dark main carries white —
        // the only direction that reproduces the built-in tokens (dark
        // primary #90caf9 → ink, light primary #1e3a5f → white). The design
        // table's original arrow (「亮度 ≥ 0.35 → 白」) contradicted both its
        // own check ① (「理论上恒过」) and the built-in values; corrected in
        // R26 设计说明 §1.1 (2026-12-21, copy_changed).
        contrastText: relativeLuminance(main) >= CONTRAST_TEXT_LUMINANCE_MIN
            ? CONTRAST_TEXT_INK
            : CONTRAST_TEXT_WHITE,
        darkFloorApplied,
    };
}

// --- the three contrast checks (D257 口径; admin preview 警告的消费方) -------

const TEXT_MIN_RATIO = 4.5;
const UI_MIN_RATIO = 3;

/**
 * The three checks of 设计方案 §1.1 (D257) for both modes at once:
 *   buttonText        ① main as a button background under contrastText ≥ 4.5
 *   textOnBackground  ② main as link / emphasis text on the mode paper ≥ 4.5
 *   uiOnBackground    ③ main as focus ring / stroke / progress on paper ≥ 3
 * The dark mode's floor-brightened main is what gets measured, so a color
 * saved despite the floor only warns when it still fails after the lift.
 */
export function brandContrastReport(color) {
    const normalized = normalizeBrandColor(color);
    if (!normalized) {
        return null;
    }
    const check = (mode, surface) => {
        const palette = brandPalette(normalized, mode);
        const onButton = contrastRatio(palette.main, palette.contrastText);
        const onSurface = contrastRatio(palette.main, surface);
        return {
            buttonText: { ratio: onButton, pass: onButton >= TEXT_MIN_RATIO },
            textOnBackground: { ratio: onSurface, pass: onSurface >= TEXT_MIN_RATIO },
            uiOnBackground: { ratio: onSurface, pass: onSurface >= UI_MIN_RATIO },
        };
    };
    return {
        light: check('light', LIGHT_PAPER),
        dark: check('dark', DARK_PAPER),
    };
}
