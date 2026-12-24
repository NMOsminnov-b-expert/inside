import { t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
import { ZONES, CITIES, TOWNS } from './kgz-map-data.js';
import { SVOD, SVOD_REGIONS } from '../../server/svod.js';
export { openRelief } from './relief/index.js';
const CODES = ['31111', '31112', '31113', '31121', '31122', '31123', '31411', '31412'];
const code = (c) => c.slice(0, 5);
const name = (c) => t('pages.stats.svod.code.' + c);
export const svodTotals = CODES.map((_, i) => SVOD.reduce((a, g) => a + g.t[i], 0));
export const svodRows = SVOD.reduce((a, g) => a + g.r.length, 0);
export const svodGroups = SVOD.length;
const sum = (...idx) => idx.reduce((a, i) => a + svodTotals[i], 0);
const GROUPS = [['estate', '--tone-blue', [0, 1, 6, 7]], ['structures', '--tone-rose', [2]], ['vehicle', '--tone-amber', [3]], ['mechanisms', '--tone-violet', [4, 5]]];
export const SVOD_KEYS = GROUPS.map(([k]) => k);
const groupLabel = (k, tabLabel) => (k === 'structures' ? t('pages.stats.svod.structures') : tabLabel(k));
export const svodKinds = (tabLabel) => GROUPS.map(([k, tone, idx]) => [groupLabel(k, tabLabel), tone, idx]);
export const svodTiles = () => [
    ['total', svodTotals.reduce((a, c) => a + c, 0)],
    ['31111', sum(0)], ['31112', sum(1)], ['31411', sum(6)], ['31412', sum(7)],
    ['structures', sum(2)], ['vehicle', sum(3)], ['mechanisms', sum(4, 5)],
];
export const svodCodeName = name;
export function svodByRegion() {
    const out = new Map();
    SVOD.forEach((g) => g.r.forEach(([, v, k]) => {
        const n = SVOD_REGIONS[k] ?? null;
        const row = out.get(n) || CODES.map(() => 0);
        v.forEach((x, i) => { row[i] += x; });
        out.set(n, row);
    }));
    const whole = CODES.map((_, i) => [...out.values()].reduce((n, r) => n + r[i], 0));
    const share = (v, i) => { const p = (v / whole[i]) * 100; return p < 1 ? '<1' : Math.round(p); };
    const top = CODES.map((_, i) => Math.max(1, ...[...out.values()].map((r) => r[i])));
    const cell = (v, i) => (v ? `<i><b>${share(v, i)}%</b><small> — ${fmtInt(v)}</small><u style="width:${Math.max(3, Math.round((v / top[i]) * 100))}%;background:var(--tone-${TONES[i]})"></u></i>` : '<i class="st-sv-0">—</i>');
    return [...out].map(([name, r]) => ({ name, value: r.reduce((a, x) => a + x, 0), v: r, cells: `<span class="st-rcells">${r.map(cell).join('')}</span>` })).sort((a, b) => b.value - a.value);
}
export const svodRegionHead = () => `<div class="st-row st-rhead"><span class="st-dot"></span><span class="st-row-n"></span><span class="st-rcells">${CODES.map((c) => `<i title="${esc(name(c))}">${code(c)}<small>${esc(name(c))}</small></i>`).join('')}</span><b>${esc(t('pages.stats.svod.all'))}</b><small></small></div>`;
export function svodReliefData(tabLabel) {
    const places = [...ZONES, ...CITIES];
    const byName = new Map(places.map(({ name }, i) => [name, i + 1]));
    const areas = [{ name: 'Кыргызстан' }, ...places, { name: 'Регион не определён' }]
        .map((place) => ({ ...place, n: 0, g: new Set(), v: CODES.map(() => 0) }));
    SVOD.forEach((group, id) => group.r.forEach(([, counts, region]) => {
        const index = byName.get(SVOD_REGIONS[region]) ?? areas.length - 1;
        for (const area of [areas[0], areas[index]]) {
            area.n += 1;
            area.g.add(id);
            counts.forEach((count, i) => { area.v[i] += count; });
        }
    }));
    return {
        areas: areas.map((area) => ({ ...area, g: area.g.size })),
        towns: TOWNS,
        kinds: svodKinds(tabLabel),
        codes: CODES.map((c) => c + ' ' + name(c)),
    };
}
export function svodMapData(tabLabel) {
    const { areas, kinds } = svodReliefData(tabLabel);
    const split = (v) => kinds.map(([label, tone, idx]) => [
        label, idx.reduce((a, i) => a + v[i], 0), tone, idx.map((i) => [name(CODES[i]), v[i]]),
    ]);
    const regions = areas.slice(1, -1).map((area) => ({
        name: area.name, rows: area.n, depts: area.g,
        value: area.v.reduce((a, c) => a + c, 0), kinds: split(area.v),
    }));
    const total = svodTotals.reduce((a, c) => a + c, 0);
    const all = split(svodTotals);
    const outside = total - regions.reduce((a, r) => a + r.value, 0);
    return { groups: svodGroups, subs: svodRows, total, regions, all, outside };
}
export function svodSlides(label, unit, tabLabel) {
    const kinds = svodKinds(tabLabel);
    const pieOf = (v) => kinds.map(([n, tone, idx], k) => [n, idx.reduce((a, i) => a + v[i], 0), tone, SVOD_KEYS[k], idx.map((i) => [name(CODES[i]), v[i]])]);
    const regions = new Map();
    SVOD.forEach((g) => g.r.forEach(([, v, k]) => {
        if (SVOD_REGIONS[k] == null)
            return;
        const x = regions.get(k) || { v: CODES.map(() => 0), rows: 0 };
        v.forEach((n, i) => { x.v[i] += n; });
        x.rows += 1;
        regions.set(k, x);
    }));
    const common = { key: 'svod', scene: 'institutions' };
    const count = (v) => v.reduce((a, n) => a + n, 0);
    const none = CODES.map(() => 0);
    SVOD.forEach((g) => g.r.forEach(([, v, k]) => { if (SVOD_REGIONS[k] == null)
        v.forEach((n, i) => { none[i] += n; }); }));
    const noneRow = count(none) ? [{ name: t('pages.stats.regionNone'), value: count(none), kinds: pieOf(none) }] : [];
    const list = [...regions].sort(([, a], [, b]) => count(b.v) - count(a.v)).map(([k, x]) => ({ name: SVOD_REGIONS[k], rows: x.rows, value: count(x.v), kinds: pieOf(x.v) }));
    return [
        { ...common, plain: true, intro: true, label, value: svodGroups, unit, facts: [[t('pages.stats.svod.subs'), svodRows]] },
        { ...common, plain: true, label: t('pages.stats.byRegion'), value: count(svodTotals), unit: '', table: { heads: kinds.map(([n, tone]) => [n, tone]), rows: [...list, ...noneRow] } },
        { ...common, plain: true, label: t('pages.stats.svod.estateKinds'), value: [0, 1, 6, 7].reduce((a, i) => a + svodTotals[i], 0), unit: '',
            kinds: [[0, '--tone-blue'], [1, '--tone-teal'], [6, '--tone-green'], [7, '--tone-amber']].map(([i, tone]) => [name(CODES[i]), svodTotals[i], tone, 'estate', []]) },
        { ...common, plain: true, label: t('pages.stats.svod.otherKinds'), noNum: true, value: [2, 3, 4, 5].reduce((a, i) => a + svodTotals[i], 0), unit: '',
            kinds: [[[2], '--tone-rose', 'structures', t('pages.stats.svod.structures')], [[3], '--tone-amber', 'vehicle', tabLabel('vehicle')], [[4, 5], '--tone-violet', 'mechanisms', tabLabel('mechanisms')]]
                .map(([idx, tone, key, n]) => [n, idx.reduce((a, i) => a + svodTotals[i], 0), tone, key, idx.map((i) => [name(CODES[i]), svodTotals[i]])]) },
        leaders(),
        ...list.map((r) => ({ ...common, plain: true, label: r.name, value: r.value, unit: '', facts: [[t('pages.stats.svod.subs'), r.rows]], kinds: r.kinds })),
    ];
    function leaders() {
        const cats = [[[1], '--tone-blue', 'pages.stats.svod.leadNonres'], [[0], '--tone-teal', 'pages.stats.svod.leadRes'],
            [[6, 7], '--tone-green', 'pages.stats.svod.leadLand'], [[2], '--tone-rose', 'pages.stats.svod.leadStruct']];
        const rows = cats.map(([idx, tone, key]) => {
            const [k, x] = [...regions].reduce((best, cur) => (idx.reduce((a, i) => a + cur[1].v[i], 0) > idx.reduce((a, i) => a + best[1].v[i], 0) ? cur : best));
            const v = idx.reduce((a, i) => a + x.v[i], 0), all = idx.reduce((a, i) => a + svodTotals[i], 0);
            return { title: t(key), region: SVOD_REGIONS[k], value: v, share: Math.round((v / all) * 100), tone };
        });
        return { ...common, plain: true, label: t('pages.stats.svod.leaders'), value: list.length, unit: t('pages.stats.svod.leadersUnit'), leaders: rows };
    }
}
const TONES = ['blue', 'blue', 'rose', 'amber', 'violet', 'violet', 'blue', 'blue'];
const maxes = CODES.map((_, i) => Math.max(1, ...SVOD.map((g) => g.t[i])));
function heat(v, i) {
    if (!v)
        return '<td class="st-sv-0">—</td>';
    const w = Math.max(3, Math.round((v / maxes[i]) * 100));
    return `<td>${fmtInt(v)}<i class="st-sv-bar" style="width:${w}%;background:var(--tone-${TONES[i]})"></i></td>`;
}
const sumTd = (v) => `<td class="st-sv-sum">${fmtInt(v.reduce((a, x) => a + x, 0))}</td>`;
const rowHTML = (g, i) => `<tr class="st-sv-g" data-st-sv="${i}" aria-expanded="false"><th scope="row" title="${esc(g.n)}"><span class="st-sv-ch">›</span>${esc(g.n)}</th>${g.t.map(heat).join('')}${sumTd(g.t)}</tr>`;
export function svodFind(query = '') {
    const q = query.trim().toLowerCase();
    return SVOD.map((g, i) => [g, i]).filter(([g]) => !q || g.n.toLowerCase().includes(q) || (g.c || '').toLowerCase().includes(q) || g.r.some((r) => r[0].toLowerCase().includes(q)));
}
export function svodBodyHTML(query = '') {
    const rows = svodFind(query);
    return rows.length ? rows.map(([g, i]) => rowHTML(g, i)).join('') : `<tr><td class="st-sv-none" colspan="${CODES.length + 2}">${esc(t('pages.stats.svod.none'))}</td></tr>`;
}
export function svodToggle(row) {
    const g = SVOD[+row.dataset.stSv];
    const open = row.getAttribute('aria-expanded') !== 'true';
    row.setAttribute('aria-expanded', String(open));
    if (!open) {
        while (row.nextElementSibling?.classList.contains('st-sv-s'))
            row.nextElementSibling.remove();
        return;
    }
    row.insertAdjacentHTML('afterend', g.r.map(([n, v]) => `<tr class="st-sv-s"><th scope="row" title="${esc(n)}">${esc(n)}</th>${v.map(heat).join('')}${sumTd(v)}</tr>`).join(''));
}
export function svodHTML() {
    const heads = CODES.map((c) => `<th scope="col" title="${esc(name(c))}">${code(c)}<small>${esc(name(c))}</small></th>`).join('');
    const foot = svodTotals.map((v) => `<td>${fmtInt(v)}</td>`).join('') + sumTd(svodTotals);
    return `<section class="st-card st-sv"><div class="st-sv-head"><h3>${esc(t('pages.stats.svod.title'))}</h3><input class="st-sv-q" type="search" data-st-sv-q placeholder="${esc(t('pages.stats.svod.search'))}" aria-label="${esc(t('pages.stats.svod.search'))}"></div>
      <div class="st-sv-wrap"><table><thead><tr><th scope="col">${esc(t('pages.stats.svod.org'))}</th>${heads}<th scope="col" class="st-sv-sum">${esc(t('pages.stats.svod.sum'))}</th></tr></thead>
      <tbody data-st-sv-body>${svodBodyHTML()}</tbody><tfoot><tr><th scope="row">${esc(t('pages.stats.svod.total'))}</th>${foot}</tr></tfoot></table></div></section>`;
}
