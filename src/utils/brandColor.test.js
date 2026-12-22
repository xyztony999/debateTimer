import { describe, it, expect } from 'bun:test';
import {
    DARK_PAPER,
    LIGHT_PAPER,
    brandContrastReport,
    brandPalette,
    contrastRatio,
    isValidBrandColor,
    normalizeBrandColor,
    relativeLuminance,
    withAlpha,
} from './brandColor.js';

describe('isValidBrandColor / normalizeBrandColor', () => {
    it('accepts the strict #RRGGBB shape only', () => {
        expect(isValidBrandColor('#1E3A5F')).toBe(true);
        expect(isValidBrandColor('#7b1fa2')).toBe(true);
        expect(isValidBrandColor('#7b1fa')).toBe(false);
        expect(isValidBrandColor('#7b1fa22')).toBe(false);
        expect(isValidBrandColor('7b1fa2')).toBe(false);
        expect(isValidBrandColor('rgb(30,58,95)')).toBe(false);
        expect(isValidBrandColor('navy')).toBe(false);
        expect(isValidBrandColor('')).toBe(false);
        expect(isValidBrandColor(null)).toBe(false);
        expect(isValidBrandColor(0x1e3a5f)).toBe(false);
    });

    it('normalizes by trim and lowercase, and refuses everything else (env 与保存同一口径)', () => {
        expect(normalizeBrandColor('  #7B1FA2  ')).toBe('#7b1fa2');
        expect(normalizeBrandColor('#1E3A5F')).toBe('#1e3a5f');
        expect(normalizeBrandColor('#7b1fa')).toBeNull();
        expect(normalizeBrandColor(undefined)).toBeNull();
        expect(normalizeBrandColor('')).toBeNull();
    });
});

describe('contrastRatio / relativeLuminance (WCAG, no library)', () => {
    it('reproduces the known pairs of the built-in theme', () => {
        // White on the light primary is the built-in button pair.
        expect(contrastRatio('#1e3a5f', '#ffffff')).toBeCloseTo(11.5, 1);
        // #90CAF9 as text on white is the admin docs' low-contrast sample.
        expect(contrastRatio('#90caf9', '#ffffff')).toBeCloseTo(1.75, 2);
        expect(relativeLuminance('#ffffff')).toBeCloseTo(1, 3);
        expect(relativeLuminance('#000000')).toBeCloseTo(0, 3);
    });

    it('is symmetric and never below 1', () => {
        expect(contrastRatio('#90caf9', DARK_PAPER)).toBeCloseTo(contrastRatio(DARK_PAPER, '#90caf9'), 6);
        expect(contrastRatio('#1a2332', '#1a2332')).toBeCloseTo(1, 6);
    });
});

describe('brandPalette — 默认色回归 (B7)', () => {
    it('derives the built-in light tokens from #1e3a5f (white text stays)', () => {
        expect(brandPalette('#1e3a5f', 'light')).toEqual({
            main: '#1e3a5f',
            light: '#2d568e',
            dark: '#122238',
            contrastText: '#ffffff',
            darkFloorApplied: false,
        });
    });

    it('derives the built-in dark tokens from #90caf9 (ink text stays, no floor lift)', () => {
        expect(brandPalette('#90caf9', 'dark')).toEqual({
            main: '#90caf9',
            light: '#e7f4fe',
            dark: '#69b8f7',
            contrastText: '#0d1b2a',
            darkFloorApplied: false,
        });
    });

    it('uses one main in both modes (D242) — same hue, the lightness steps differ', () => {
        // #7b1fa2 needs the dark-floor lift, so its two mains differ by the
        // lift only; #90caf9 (built-in dark primary) needs none.
        expect(brandPalette('#7b1fa2', 'light').main).toBe('#7b1fa2');
        expect(brandPalette('#90caf9', 'light').main).toBe('#90caf9');
        expect(brandPalette('#90caf9', 'dark').main).toBe('#90caf9');
        // +12%L in light mode, +18%L in dark mode.
        expect(brandPalette('#7b1fa2', 'light').light).toBe('#a229d5');
        expect(brandPalette('#7b1fa2', 'dark').light).toBe('#c982e7');
    });
});

describe('brandPalette — 派生与深色兜底', () => {
    it('returns null for an invalid color so callers keep the built-in theme', () => {
        expect(brandPalette(null, 'light')).toBeNull();
        expect(brandPalette('nope', 'dark')).toBeNull();
    });

    it('clamps the lightness steps instead of leaving the hex range', () => {
        // −10%L from a near-black main must clamp at black, not wrap.
        const palette = brandPalette('#101820', 'light');
        expect(palette.dark).toBe('#000000');
        expect(palette.main).toBe('#101820');
    });

    it('lifts a too-dark main against the dark paper in +5%L steps until 3:1 (B7 步进)', () => {
        // #2a4a6a sits ~1.7:1 against #1a2332; a few steps reach 3.04:1.
        const palette = brandPalette('#2a4a6a', 'dark');
        expect(palette.darkFloorApplied).toBe(true);
        expect(palette.main).toBe('#4070a1');
        expect(contrastRatio(palette.main, DARK_PAPER)).toBeGreaterThanOrEqual(3);
    });

    it('stops at the +25%L cap and keeps the capped value when 3:1 stays out of reach', () => {
        const palette = brandPalette('#000000', 'dark');
        expect(palette.darkFloorApplied).toBe(true);
        // Pure black + 25%L is the neutral grey at exactly 25% lightness.
        expect(palette.main).toBe('#404040');
        expect(contrastRatio(palette.main, DARK_PAPER)).toBeLessThan(3);
    });

    it('leaves a dark-mode main alone once it already clears 3:1', () => {
        expect(brandPalette('#4fc3f7', 'dark').darkFloorApplied).toBe(false);
        expect(brandPalette('#4fc3f7', 'dark').main).toBe('#4fc3f7');
    });
});

describe('brandContrastReport — 三口径 (D257)', () => {
    it('marks #90CAF9 as failing the light checks but passing on the dark surface (admin-page v4.0 §8.14 样例)', () => {
        const report = brandContrastReport('#90CAF9');
        expect(report.light.buttonText.pass).toBe(true);
        expect(report.light.textOnBackground.pass).toBe(false);
        expect(report.light.uiOnBackground.pass).toBe(false);
        expect(report.dark.textOnBackground.pass).toBe(true);
        expect(report.dark.uiOnBackground.pass).toBe(true);
        expect(report.light.textOnBackground.ratio).toBeCloseTo(1.75, 2);
    });

    it('measures the button check against the chosen contrast text', () => {
        const report = brandContrastReport('#7b1fa2');
        const palette = brandPalette('#7b1fa2', 'light');
        expect(report.light.buttonText.ratio)
            .toBeCloseTo(contrastRatio(palette.main, palette.contrastText), 6);
        expect(report.light.buttonText.pass).toBe(true);
    });

    it('applies the 4.5 / 3 thresholds to the right checks', () => {
        const report = brandContrastReport('#7b1fa2');
        // #7b1fa2 on the dark paper: ~3.13:1 — inside the UI band, outside text.
        expect(report.dark.uiOnBackground.pass).toBe(true);
        expect(report.dark.textOnBackground.pass).toBe(false);
        expect(report.dark.uiOnBackground.ratio).toBeCloseTo(3.13, 2);
    });

    it('is null for an invalid color', () => {
        expect(brandContrastReport('nope')).toBeNull();
    });
});

describe('withAlpha', () => {
    it('renders the rgba() strings the auth-shell gradients use', () => {
        expect(withAlpha('#7B1FA2', 0.12)).toBe('rgba(123, 31, 162, 0.12)');
        expect(withAlpha('#1e3a5f', 0.7)).toBe('rgba(30, 58, 95, 0.7)');
        expect(withAlpha('bad', 0.12)).toBeNull();
    });

    it('agrees with the built-in gradient constants for the default colors', () => {
        // AuthShell.jsx hardcodes rgba(30, 58, 95, 0.12) / rgba(74, 111, 165, 0.16);
        // the brand path must produce the same shape of value.
        expect(withAlpha('#1e3a5f', 0.12)).toBe('rgba(30, 58, 95, 0.12)');
        expect(LIGHT_PAPER).toBe('#ffffff');
    });
});
