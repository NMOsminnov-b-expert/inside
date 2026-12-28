import { t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
import { SVOD } from '../../server/svod.js';
import { svodByRegion, svodCodeName, svodFind, svodGroups, svodRows, svodTotals } from './svod.js';
import { cardHTML, CHEVRON, headHTML, rowHTML, rowsHTML, totalHTML, REST_TONE } from './phoneParts.js';
const PAGE = 8;
const sum = (v) => v.reduce((a, x) => a + x, 0);
const ICON = {
    build: '<path d="M3 1h10v14H9.500v-3h-3v3H3zm2 2v1.500h1.500V3zm4.500 0v1.500H11V3zM5 6.500V8h1.500V6.500zm4.500 0V8H11V6.500z" fill-rule="evenodd"/>',
    sprout: '<path d="M7.300 15V9.600C4 9.600 2 7.600 2 4.500c2.700 0 4.700 1.100 5.500 3.100C8 4 10 2 14 2c0 4.200-2 6.400-5.300 6.600V15z"/>',
};
const KINDS = [[[4, 5], '--tone-violet', 'mechanisms'], [[2], '--tone-rose', 'structures'], [[1], '--tone-blue', 'build'], [[3], '--tone-amber', 'vehicle'],
    [[7], REST_TONE, 'land'], [[0], '--tone-teal', 'estate'], [[6], '--tone-green', 'sprout']];
const CODE_TONE = KINDS.flatMap(([idx, tone]) => idx.map((i) => [i, tone])).sort((a, b) => a[0] - b[0]).map(([, tone]) => tone);
const CODES = ['31111', '31112', '31113', '31121', '31122', '31123', '31411', '31412'];
const parts = (v) => `<div class="sp-kids">${rowsHTML(v.map((n, i) => ({ name: svodCodeName(CODES[i]), value: n, tone: CODE_TONE[i] })).filter((r) => r.value > 0).sort((a, b) => b.value - a.value))}</div>`;
const opener = (key, row) => rowHTML({ ...row, act: `data-sp-open="${key}" aria-expanded="false"`, arrow: true, cls: 'sp-opens' });
let regions = [];
export function openedHTML(key, all = false) {
    const [kind, a, b] = key.split(':');
    if (kind === 'r')
        return parts(regions[a].v);
    const group = SVOD[a];
    if (kind === 's')
        return parts(group.r[b][1]);
    const subs = group.r.map(([name, v], i) => ({ name, value: sum(v), i })).sort((x, y) => y.value - x.value);
    const shown = all || subs.length <= PAGE + 1 ? subs : subs.slice(0, PAGE);
    const total = sum(group.t), max = subs[0]?.value || 0;
    return `${parts(group.t)}<div class="sp-kids"><h4>${esc(t('pages.stats.svod.subsFull'))}<span>${fmtInt(subs.length)}</span></h4>
    ${shown.map((r) => opener(`s:${a}:${r.i}`, { name: r.name, value: r.value, total, max, tone: '--tone-blue' })).join('')}
    ${moreHTML(subs.length - shown.length, `data-sp-subs="${a}"`)}</div>`;
}
export const moreHTML = (rest, act) => (rest > 0 ? `<button type="button" class="sp-more" ${act}>${esc(t('pages.stats.tree.showAll', { n: fmtInt(rest) }))}</button>` : '');
export function groupsHTML(query = '', all = false) {
    const list = svodFind(query).map(([g, i]) => ({ name: g.n, value: sum(g.t), i })).sort((a, b) => b.value - a.value);
    if (!list.length)
        return `<p class="sp-empty">${esc(t('pages.stats.svod.none'))}</p>`;
    const shown = all || list.length <= PAGE + 1 ? list : list.slice(0, PAGE);
    return shown.map((r) => opener(`g:${r.i}`, { name: r.name, value: r.value, total: sum(svodTotals), max: list[0].value, tone: '--tone-blue' })).join('')
        + moreHTML(list.length - shown.length, 'data-sp-orgs');
}
export function svodPhoneHTML(tabLabel, icons) {
    const all = sum(svodTotals), icon = { ...icons, ...ICON };
    const name = (key, idx) => (key === 'structures' ? t('pages.stats.svod.structures') : idx.length > 1 || key === 'vehicle' ? tabLabel(key) : svodCodeName(CODES[idx[0]]));
    const kinds = KINDS.map(([idx, tone, key]) => ({ name: name(key, idx), value: sum(idx.map((i) => svodTotals[i])), tone, icon: icon[key] })).sort((a, b) => b.value - a.value);
    regions = svodByRegion();
    const top = Math.max(...regions.map((r) => r.value));
    return cardHTML(`${totalHTML(all)}<p class="sp-lead">${esc(t('pages.stats.phone.svodLead', { n: fmtInt(svodGroups + svodRows), g: fmtInt(svodGroups), s: fmtInt(svodRows) }))}</p>${rowsHTML(kinds, all)}`)
        + cardHTML(headHTML(t('pages.stats.byRegion'), all) + regions.map((r, i) => opener(`r:${i}`, { name: r.name || t('pages.stats.regionNone'), value: r.value, total: all, max: top, tone: r.name ? '--tone-teal' : REST_TONE })).join('')
            + `<button type="button" class="sp-more" data-st-map><span>${esc(t('pages.stats.svod.map'))}</span>${CHEVRON}</button>`)
        + cardHTML(`${headHTML(t('pages.stats.svod.title'), svodGroups)}
      <label class="sp-find"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12zM15.500 15.500 20 20"/></svg><input type="search" data-sp-find placeholder="${esc(t('pages.stats.svod.search'))}" aria-label="${esc(t('pages.stats.svod.search'))}"></label>
      <div data-sp-groups>${groupsHTML()}</div>`);
}
export function toggleRow(btn) {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    if (open)
        btn.insertAdjacentHTML('afterend', `<div class="sp-inside">${openedHTML(btn.dataset.spOpen)}</div>`);
    else
        btn.nextElementSibling?.remove();
}
