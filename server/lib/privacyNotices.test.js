import { expect, test } from 'bun:test';
import {
    PRIVACY_EFFECTIVE_DATE,
    PRIVACY_NOTICE_VERSION,
    PRIVACY_OPERATOR,
    PRIVACY_PLACEHOLDER_PATTERN,
    SUPPORTED_NOTICE_LANGS,
    findUnresolvedPlaceholders,
    getNotice,
} from './privacyNotices.js';

test('serves each supported language and falls back to English', () => {
    const titles = Object.fromEntries(SUPPORTED_NOTICE_LANGS.map((lng) => [lng, getNotice(lng).title]));
    expect(titles).toEqual({ en: 'Privacy Notice', 'fr-CA': 'Avis de confidentialité', 'zh-Hans': '隐私说明' });
    expect(getNotice('xx').lng).toBe('en');
    expect(getNotice(undefined).lng).toBe('en');
    expect(getNotice(['zh-Hans', 'en']).lng).toBe('en'); // non-string input is ignored
});

test('every language carries the same structure: 7 sections and the same number of items', () => {
    const reference = getNotice('en');
    expect(reference.sections).toHaveLength(7);
    for (const lng of SUPPORTED_NOTICE_LANGS) {
        const notice = getNotice(lng);
        expect(notice.version).toBe(PRIVACY_NOTICE_VERSION);
        // R27: passkey entries landed (8 / 5 / 6 / 8 / 7, then the two closing sections).
        expect(notice.sections.map((section) => section.items.length))
            .toEqual([8, 5, 6, 8, 7, 1, 2]);
        expect(notice.operator).toEqual(PRIVACY_OPERATOR);
        expect(typeof notice.intro).toBe('string');
        // Pure text only — nothing to render as HTML.
        const everything = [notice.title, notice.intro, ...notice.sections.flatMap((s) => [s.heading, ...s.items])].join('\n');
        expect(everything).not.toMatch(/<[a-z][^>]*>/i);
    }
});

test('the notice states the facts the design committed to', () => {
    const zh = getNotice('zh-Hans');
    const zhText = zh.sections.flatMap((section) => section.items).join('\n');
    const enText = getNotice('en').sections.flatMap((section) => section.items).join('\n');
    const frText = getNotice('fr-CA').sections.flatMap((section) => section.items).join('\n');
    // Retention: 184 days, backups 14 days, cookie 30 days.
    expect(zhText).toContain('184 天');
    expect(enText).toContain('184 days');
    expect(frText).toContain('184 jours');
    for (const text of [zhText, enText, frText]) {
        expect(text).toContain('14');
        expect(text).toContain('30');
    }
    // Where the data is kept.
    expect(zhText).toContain('新加坡');
    expect(enText).toContain('Singapore');
    expect(frText).toContain('Singapour');
    // The hosting provider (confirmed by the operator, 2026-11-24).
    expect(zhText).toContain('Vultr');
    // Third parties are named.
    for (const name of ['GitHub', 'Google', 'Cloudflare']) {
        expect(enText).toContain(name);
    }
    // Contact route for rights requests.
    for (const text of [zhText, enText, frText]) {
        expect(text).toContain(PRIVACY_OPERATOR.contactEmail);
    }
});

test('the notice makes no claim of legal conformity', () => {
    // Asserted with the phrase split up so this test file itself cannot trip a
    // search for the forbidden wording.
    const forbidden = ['已' + '合规', '确保' + '合规', '完全' + '合规'];
    const english = new RegExp('\\b' + ['c', 'o', 'm', 'p', 'l', 'i', 'a', 'n'].join('') + '[a-z]*', 'i');
    for (const lng of SUPPORTED_NOTICE_LANGS) {
        const notice = getNotice(lng);
        const everything = [notice.title, notice.intro, ...notice.sections.flatMap((s) => [s.heading, ...s.items])].join('\n');
        for (const phrase of forbidden) {
            expect(everything).not.toContain(phrase);
        }
        expect(everything).not.toMatch(english);
    }
});

test('returns copies — a caller cannot mutate the published notice', () => {
    const notice = getNotice('en');
    notice.sections[0].items.push('injected');
    notice.operator.name = 'someone else';
    expect(getNotice('en').sections[0].items).not.toContain('injected');
    expect(getNotice('en').operator.name).toBe(PRIVACY_OPERATOR.name);
});

test('placeholder bookkeeping: the notice carries no unfilled placeholder', () => {
    expect(PRIVACY_PLACEHOLDER_PATTERN.test('{{LIKE_THIS}}')).toBe(true);
    expect(PRIVACY_PLACEHOLDER_PATTERN.test('2026-12-01')).toBe(false);
    // Set at release, as an ISO day; until then the release-time placeholder
    // (R27 S-01 API §3.6) is the one unresolved value allowed to remain.
    expect(PRIVACY_EFFECTIVE_DATE).toMatch(/^(\d{4}-\d{2}-\d{2}|\{\{PRIVACY_EFFECTIVE_DATE\}\})$/);
    expect(findUnresolvedPlaceholders()).toEqual(
        PRIVACY_EFFECTIVE_DATE === '{{PRIVACY_EFFECTIVE_DATE}}' ? ['{{PRIVACY_EFFECTIVE_DATE}}'] : [],
    );
});

test('the notice version is a stable, sortable string', () => {
    expect(PRIVACY_NOTICE_VERSION).toMatch(/^\d{4}\.\d{1,2}\.\d+$/);
});

test('R27: version and effective date are identical across the three languages', () => {
    const notices = SUPPORTED_NOTICE_LANGS.map((lng) => getNotice(lng));
    expect(notices.map((notice) => notice.version)).toEqual([
        PRIVACY_NOTICE_VERSION, PRIVACY_NOTICE_VERSION, PRIVACY_NOTICE_VERSION,
    ]);
    expect(notices.map((notice) => notice.effectiveDate)).toEqual([
        PRIVACY_EFFECTIVE_DATE, PRIVACY_EFFECTIVE_DATE, PRIVACY_EFFECTIVE_DATE,
    ]);
    // The fallback language reports the same values.
    expect(getNotice('xx').version).toBe(PRIVACY_NOTICE_VERSION);
    expect(getNotice('xx').effectiveDate).toBe(PRIVACY_EFFECTIVE_DATE);
    // The version constant itself is never a placeholder.
    expect(PRIVACY_PLACEHOLDER_PATTERN.test(PRIVACY_NOTICE_VERSION)).toBe(false);
});

test('R27: all three languages carry the passkey entries (collection, purpose, retention, third party, rights)', () => {
    const zh = getNotice('zh-Hans');
    const en = getNotice('en');
    const fr = getNotice('fr-CA');
    const items = (notice, index) => notice.sections[index].items;
    const text = (notice, index) => items(notice, index).join('\n');

    // Section 1 (collection): 8 items, the two-factor parenthetical rewritten
    // and the passkey entry listing all seven stored facts.
    for (const notice of [zh, en, fr]) {
        expect(items(notice, 0)).toHaveLength(8);
    }
    expect(items(zh, 0)[1]).toContain('管理员账号必须开启两步验证或添加通行密钥，二者之一');
    expect(items(en, 0)[1]).toContain('administrator accounts must turn on two-factor verification or add a passkey');
    expect(items(fr, 0)[1]).toContain('les comptes administrateurs doivent activer la vérification en deux étapes ou ajouter une clé d’accès');

    const zhPasskeyInfo = items(zh, 0)[2];
    expect(zhPasskeyInfo).toStartWith('通行密钥信息：');
    for (const term of ['公钥', '标识', '名称', '添加时间', '最近使用时间', '算法', '计数', '私钥', '型号']) {
        expect(zhPasskeyInfo).toContain(term);
    }
    const enPasskeyInfo = items(en, 0)[2];
    expect(enPasskeyInfo).toStartWith('Passkey information:');
    for (const term of ['public key', 'identifier', 'the name you give it', 'when you added it', 'when it was last used', 'algorithm', 'counter', 'private key', 'model']) {
        expect(enPasskeyInfo).toContain(term);
    }
    const frPasskeyInfo = items(fr, 0)[2];
    expect(frPasskeyInfo).toStartWith('Informations de clé d’accès :');
    for (const term of ['clé publique', 'identifiant', 'le nom que vous lui donnez', 'date d’ajout', 'date de dernière utilisation', 'algorithme', 'compteur', 'clé privée', 'modèle']) {
        expect(frPasskeyInfo).toContain(term);
    }

    // Section 2 (purposes): 5 items, rate-limit sentence extended + passkey purpose.
    for (const notice of [zh, en, fr]) {
        expect(items(notice, 1)).toHaveLength(5);
    }
    expect(text(zh, 1)).toContain('对登录、注册、两步验证和通行密钥的尝试按来源 IP 和账号限流');
    expect(text(en, 1)).toContain('sign-in, registration, two-factor and passkey attempts are rate-limited');
    expect(text(fr, 1)).toContain('de vérification en deux étapes et de clé d’accès sont limitées');
    expect(items(zh, 1)[1]).toBe('让你不用输入密码即可登录，并在两步验证中代替动态口令：验证你持有已添加的通行密钥。');
    expect(items(en, 1)[1]).toBe('To let you sign in without a password and to replace one-time codes in two-factor verification, by checking that you hold a passkey you have added.');
    expect(items(fr, 1)[1]).toBe('Vous permettre de vous connecter sans mot de passe et de remplacer les codes à usage unique lors de la vérification en deux étapes, en vérifiant que vous détenez une clé d’accès que vous avez ajoutée.');

    // Section 3 (retention): 6 items, passkey retention mentions password reset.
    for (const notice of [zh, en, fr]) {
        expect(items(notice, 2)).toHaveLength(6);
    }
    expect(items(zh, 2)[2]).toBe('通行密钥信息：保存至你在设置页删除该通行密钥、管理员重置你的两步验证、你的密码被重置或账号删除为止。');
    expect(items(en, 2)[2]).toBe('Passkey information: until you delete the passkey on the settings page, an administrator resets your two-factor verification, your password is reset, or the account is deleted.');
    expect(items(fr, 2)[2]).toBe('Informations de clé d’accès : jusqu’à ce que vous supprimiez la clé d’accès à la page des paramètres, qu’un administrateur réinitialise votre vérification en deux étapes, que votre mot de passe soit réinitialisé ou que le compte soit supprimé.');

    // Section 4 (third parties): 8 items, password manager or device entry.
    for (const notice of [zh, en, fr]) {
        expect(items(notice, 3)).toHaveLength(8);
    }
    expect(text(zh, 3)).toContain('你自己选用的密码管理服务或设备');
    expect(text(en, 3)).toContain('The password manager or device you choose yourself');
    expect(text(fr, 3)).toContain('Le gestionnaire de mots de passe ou l’appareil que vous choisissez vous-même');

    // Section 5 (rights): 7 items, access rewritten + passkey rights entry.
    for (const notice of [zh, en, fr]) {
        expect(items(notice, 4)).toHaveLength(7);
    }
    expect(items(zh, 4)[0]).toContain('「通行密钥」中查看你已添加的通行密钥');
    expect(items(en, 4)[0]).toContain('view your added passkeys under "Passkeys"');
    expect(items(fr, 4)[0]).toContain('consultez vos clés d’accès ajoutées dans « Clés d’accès »');
    expect(items(zh, 4)[4]).toBe('通行密钥：可以在设置页查看、改名或删除你添加的通行密钥。');
    expect(items(en, 4)[4]).toBe('Passkeys: you can view, rename or delete the passkeys you have added on the settings page.');
    expect(items(fr, 4)[4]).toBe('Clés d’accès : vous pouvez consulter, renommer ou supprimer les clés d’accès que vous avez ajoutées à la page des paramètres.');

    // The "does not collect device identifiers" sentence is unchanged.
    expect(items(zh, 0)[6]).toContain('设备标识');
    expect(items(en, 0)[6]).toContain('device identifiers');
    expect(items(fr, 0)[6]).toContain('identifiants d’appareil');
});

test('R27: placeholders are limited to the release effective-date token and the release version rule', () => {
    // Only the runtime name is recognised by the startup exemption and the
    // frontend date formatter — never the outdated {{EFFECTIVE_DATE}} spelling.
    expect(findUnresolvedPlaceholders()).not.toContain('{{EFFECTIVE_DATE}}');
    if (PRIVACY_EFFECTIVE_DATE === '{{PRIVACY_EFFECTIVE_DATE}}') {
        expect(findUnresolvedPlaceholders()).toEqual(['{{PRIVACY_EFFECTIVE_DATE}}']);
        expect(getNotice('en').effectiveDate).toBe('{{PRIVACY_EFFECTIVE_DATE}}');
    } else {
        expect(PRIVACY_EFFECTIVE_DATE).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(findUnresolvedPlaceholders()).toEqual([]);
    }
    // No other placeholder may lurk in any language.
    for (const lng of SUPPORTED_NOTICE_LANGS) {
        const notice = getNotice(lng);
        const body = [notice.title, notice.intro, ...notice.sections.flatMap((s) => [s.heading, ...s.items])].join('\n');
        expect(body).not.toMatch(/\{\{[A-Z0-9_]+\}\}/);
    }
});
