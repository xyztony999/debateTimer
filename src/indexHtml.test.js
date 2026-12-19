import { describe, expect, it } from 'bun:test';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// M-5: the reset and verification links carry a one-time token in the URL
// while the page loads third-party fonts. index.html must declare the
// no-referrer policy BEFORE the first font request, so even browsers (and
// in-app webviews) without the modern default never send the full URL to the
// font host. The app reads document.referrer nowhere (checked this round:
// src/ only writes `noreferrer` on outbound links / window.open) — nothing
// depends on receiving a Referer.

const html = readFileSync(fileURLToPath(new URL('../index.html', import.meta.url)), 'utf8');

describe('index.html referrer policy (M-5)', () => {
    it('declares no-referrer ahead of every third-party resource', () => {
        const meta = '<meta name="referrer" content="no-referrer" />';
        expect(html).toContain(meta);
        const metaAt = html.indexOf(meta);
        const firstFontAt = html.indexOf('fonts.googleapis.com');
        expect(firstFontAt).toBeGreaterThan(metaAt);
    });

    it('carries an explanatory comment with the meta', () => {
        const metaAt = html.indexOf('<meta name="referrer"');
        const commentAt = html.lastIndexOf('<!--', metaAt);
        expect(commentAt).toBeGreaterThanOrEqual(0);
        expect(html.slice(commentAt, metaAt)).toContain('no-referrer');
    });
});
