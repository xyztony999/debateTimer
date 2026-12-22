// Document-level brand side effects of site branding (R26, site-branding
// PageSpec SB02 / 设计方案 §1.4 ⑤): the tab title, the two favicon links and
// the theme-color meta. Plain DOM writes, no React — the provider calls this
// on every branding change. Anything missing from the document is skipped,
// never fatal (SB02: 任一面应用失败只跳过该面).
//
// The build-time defaults of index.html are captured before the first write
// and are what a fall-back-to-default restores, so a branding reset mid-
// session returns the tab to the built-in values instead of keeping the last
// custom ones.
//
// Deliberately NOT touched (D242/D267, 设计方案 §1.4 ⑤⑥ — 静态托管降级，界
// 面不声称跟随): the PWA manifest name/icons and the apple-touch-icon /
// apple-mobile-web-app-title snapshot values.

function readIconLinks() {
    if (typeof document === 'undefined') {
        return [];
    }
    return Array.from(document.querySelectorAll('link[rel="icon"]'));
}

let baseline = null;

/** The static index.html values, captured before the first brand write. */
function captureBaseline() {
    if (baseline || typeof document === 'undefined') {
        return baseline;
    }
    baseline = {
        title: document.title,
        themeColor: document.querySelector('meta[name="theme-color"]')?.getAttribute('content') ?? null,
        iconHrefs: readIconLinks().map((link) => link.getAttribute('href')),
    };
    return baseline;
}

/** Test seam: forget the captured build-time values. */
export function resetBrandDocumentBaseline() {
    baseline = null;
}

/**
 * Apply one branding view to the document:
 *   title      ← `name` (null → the built-in title)
 *   favicons   ← `logoHref` on both rel=icon links (null → the built-in hrefs)
 *   themeColor ← `color` (null → the built-in value)
 */
export function applyBrandDocumentEffects({ name, color, logoHref }) {
    if (typeof document === 'undefined') {
        return;
    }
    const base = captureBaseline();

    // ① Tab title: the site name as-is, no truncation (浏览器标签自身截断).
    if (typeof name === 'string' && name.length > 0) {
        document.title = name;
    } else if (base?.title) {
        document.title = base.title;
    }

    // ② Favicons: one PNG source, both rel=icon links point at it
    // (hasLogo=false 不写 — 未设置时内置图标不动).
    const iconLinks = readIconLinks();
    iconLinks.forEach((link, index) => {
        const href = logoHref || base?.iconHrefs[index];
        if (href) {
            link.setAttribute('href', href);
        }
    });

    // ③ Mobile browser chrome color.
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
        const content = color || base?.themeColor;
        if (content) {
            themeMeta.setAttribute('content', content);
        }
    }
}
