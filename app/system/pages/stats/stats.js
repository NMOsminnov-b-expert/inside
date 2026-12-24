import { appMenuItem, openAppMenu } from '../../kernel/appMenu.js';
import { setCardTabs } from '../../shell/shellStore.js';
import { glassMenu } from '../../kernel/glassMenu.js';
import { go } from '../../kernel/router.js';
import { t, getFormatLocale, getLocale } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { apiGet } from '../../kernel/api.js';
import { fmtInt } from '../../kernel/fmt.js';
import { MENU_HREF, STATS_HREF } from '../../kernel/router.js';
import { setActiveNav } from '../../shell/shellStore.js';
import { openShow } from './show.js';
import { openSvodMap } from './map.js';
import { createMotion } from './motion.js';
import { mountTeam } from './team.js';
import { mountTeamPhone } from './teamPhone.js';
import { statusHref } from '../../shell/phoneNav.js';
import { bindSheetDrag, sheetLeave } from '../../kernel/sheetDrag.js';
import { openLayer } from '../../kernel/layers.js';
import { pieMarkup, tileMarkup, treeLevelMarkup, instTree, fold as foldRows } from './parts.js';
import { badge, bindMonths, cardHTML, CHEVRON, donutHTML, gaugeHTML, headHTML, KIND_TONES, monthName, monthsHTML, REST_TONE, rowHTML, rowsHTML, share, STAGE, statusTone, stripHTML, totalHTML } from './phoneParts.js';
let svod = null;
let svodPhone = null;
let svodLoading = null;
const loadSvod = () => (svodLoading ??= Promise.all([import('./svod.js'), import('./svodPhone.js')]).then(([m, p]) => { svod = m; svodPhone = p; }, (e) => { svodLoading = null; throw e; }));
const TABS = ['overview', 'estate', 'vehicle', 'mechanisms', 'institutions', 'docs', 'inventories', 'svod'];
const PALETTE = ['--tone-blue', '--tone-teal', '--tone-violet', '--tone-amber', '--tone-green', '--tone-rose', '--tone-slate'];
const ICONS = {
    estate: '<path d="M8 1.5 1 7.4l1 1.2 1-.9V14h4v-4h2v4h4V7.7l1 .9 1-1.2z"/>',
    vehicle: '<path d="M3.2 4.2A2 2 0 0 1 5 3h6a2 2 0 0 1 1.8 1.2L14 7v5h-2v1.5h-2V12H6v1.5H4V12H2V7zM4.2 7h7.6l-.8-2H5zM4 10a1 1 0 1 0 0-2 1 1 0 0 0 0 2m8 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2"/>',
    mechanisms: '<path d="M7 1h2l.4 1.8 1.4.6 1.6-1 1.4 1.4-1 1.6.6 1.4L15 7v2l-1.8.4-.6 1.4 1 1.6-1.4 1.4-1.6-1-1.4.6L9 15H7l-.4-1.8-1.4-.6-1.6 1-1.4-1.4 1-1.6-.6-1.4L1 9V7l1.8-.4.6-1.4-1-1.6 1.4-1.4 1.6 1 1.4-.6zm1 4.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5"/>',
    institutions: '<path d="M8 1 1 4.5V6h14V4.5zM2 7h2v5H2zm4 0h2v5H6zm4 0h2v5h-2zM1 13h14v2H1z"/>',
    docs: '<path d="M3 1h6l4 4v10H3zm6 .8V5h3.2zM5 8h6v1H5zm0 2.5h6v1H5z"/>',
    svod: '<path d="M1 2h14v12H1zm1.5 1.5V6h3V3.5zm4.5 0V6h6.5V3.5zM2.5 7.5v5h3v-5zm4.5 0v5h6.5v-5z" fill-rule="evenodd"/>',
    inventories: '<path d="M8 1 1.5 4 8 7l6.5-3zM1 5v7l6.5 3V8zm14 0-6.5 3v7L15 12z"/>',
    check: '<path d="M6.3 12.2 2 7.9l1.4-1.4 2.9 2.9 6.3-6.3L14 4.5z"/>',
    note: '<path d="M2 2h12v9l-3 3H2zm9 12v-3h3M4.5 5h7v1h-7zm0 2.5h7v1h-7zm0 2.5H9v1H4.5z"/>',
    calc: '<path d="M3 1h10v14H3zm1.5 1.5v3h7v-3zM4.5 7v1.6h1.6V7zm2.7 0v1.6h1.6V7zm2.7 0v1.6h1.6V7zM4.5 9.8v1.6h1.6V9.8zm2.7 0v1.6h1.6V9.8zm2.7 0V13h1.6V9.8zM4.5 12.6v1.4h1.6v-1.4zm2.7 0v1.4h1.6v-1.4z"/>',
};
const LAND_ICON = '<path d="M1 13 5.500 5l3 5 2-3L15 13z"/>';
const PHOTO_ICON = '<path d="M1.500 3h13v10h-13zM3 11.500h10L9.800 7.200 7.400 10 5.900 8.400zM5.200 6.600a1.100 1.100 0 1 0 0-2.200 1.100 1.100 0 0 0 0 2.200" fill-rule="evenodd"/>';
const STRUCT_ICON = '<path d="M1 13h14v1.5H1zM2 12V8h1.5v4zm3.5 0V6H7v6zM9 12V6h1.5v6zm3.5 0V8H14v4zM1 7l7-4 7 4z"/>';
const TONE = { estate: '--tone-blue', vehicle: '--tone-amber', mechanisms: '--tone-violet', institutions: '--tone-teal', docs: '--tone-slate', inventories: '--tone-rose', svod: '--tone-teal' };
const tabLabel = (tab) => ({
    estate: t('movable.reg.tabEstate'), vehicle: t('movable.reg.tabVehicle'), mechanisms: t('movable.reg.tabMechanisms'),
    docs: t('pages.stats.docsTab'), svod: t('pages.stats.svodTab'),
}[tab] || t('pages.stats.' + tab));
function volume(bytes) {
    const gb = bytes / 1024 ** 3;
    if (gb >= 1024)
        return [gb / 1024, t('pages.stats.tb')];
    if (gb >= 1)
        return [gb, t('pages.stats.gb')];
    return [bytes / 1024 ** 2, t('pages.stats.mb')];
}
const fileType = (code) => ({ pdf: 'PDF', office: 'Word / Excel', image: t('pages.stats.images') }[code] || t('pages.stats.other'));
const named = (rows) => rows.map((r) => ({ ...r, name: r.name || t('pages.stats.noRegion') }));
const perMonth = (cum) => cum.map((v, i) => (i ? v - cum[i - 1] : v));
function mergeRegions(k) {
    const by = new Map();
    for (const kind of ['estate', 'vehicle', 'mechanisms'])
        for (const r of named(k[kind].by_region))
            by.set(r.name, (by.get(r.name) || 0) + r.value);
    return [...by].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
}
const TAB_KEY = 'inside.stats.tab';
let reloadTab = (() => {
    try {
        const nav = performance.getEntriesByType('navigation')[0];
        return nav?.type === 'reload' ? sessionStorage.getItem(TAB_KEY) : null;
    }
    catch {
        return null;
    }
})();
function initialTab() {
    const tab = TABS.includes(reloadTab) ? reloadTab : 'overview';
    reloadTab = null;
    return tab;
}
const withUnassigned = (rows, total) => {
    const rest = total - rows.reduce((a, r) => a + (r.parent == null ? r.value : 0), 0);
    return rest > 0 ? [...rows, { id: 9999, parent: null, name: t('pages.stats.unassigned'), value: rest }] : rows;
};
const equipmentTotal = (s) => s.kinds.mechanisms.total;
function tiles(s) {
    const k = s.kinds;
    return [
        ['estate', k.estate.total, t('pages.stats.objects'), k.estate.months, k.estate.week],
        ['vehicle', k.vehicle.total, t('pages.stats.units'), k.vehicle.months, k.vehicle.week],
        ['mechanisms', equipmentTotal(s), t('pages.stats.units'), k.mechanisms.months, k.mechanisms.week],
        ['institutions', s.institutions.total, '', null, null],
        ['docs', s.documents.total, '', s.documents.months, s.documents.week],
        ['inventories', s.inventories.units, t('pages.stats.positions.unit'), null, null],
    ];
}
function branches(list) {
    const r = (list || []).filter((x) => x.value > 0).sort((a, b) => b.value - a.value).map((x) => [x.name || t('pages.stats.noStatus'), Math.round(x.value)]);
    return r.length > 3 ? [...r.slice(0, 2), [t('pages.stats.rest'), r.slice(2).reduce((a, x) => a + x[1], 0)]] : r;
}
function view(tab, s) {
    const k = s.kinds;
    if (['estate', 'vehicle', 'mechanisms'].includes(tab)) {
        const x = k[tab];
        return {
            big: [tab === 'mechanisms' ? equipmentTotal(s) : x.total, tab === 'estate' ? t('pages.stats.objects') : t('pages.stats.units')], week: x.week,
            bars: [t('pages.stats.intake'), x.months, tab],
            branches: branches(x.by_type.filter((r) => r.value > 0).length > 1 ? x.by_type : x.by_status),
            split: [t('pages.stats.byStatus'), x.by_status],
            list: [t('pages.stats.byRegion'), named(x.by_region), 'pie'],
            tree: x.inst_tree,
        };
    }
    if (tab === 'institutions') {
        const i = s.institutions;
        return {
            big: [i.total, ''], week: null,
            branches: [[t('pages.stats.tops'), i.tops], [t('pages.stats.subs'), i.subs]],
            facts: [[t('pages.stats.tops'), i.tops, 0, { icon: 'institutions', tone: '--tone-teal' }], [t('pages.stats.subs'), i.subs, 0, { icon: 'institutions', tone: '--tone-blue' }],
                [t('pages.stats.withInventories'), i.with_inventories, 0, { icon: 'inventories', tone: '--tone-rose' }], [t('pages.stats.withCards'), i.with_cards, 0, { icon: 'estate', tone: '--tone-amber' }]],
            bars: [t('pages.stats.invInstitutions'), s.inventories.institution_months, 'institutions'],
            regions: [t('pages.stats.instByRegion'), i.by_region],
            split: [t('pages.stats.codStatus'), i.by_status],
            tree: withUnassigned(i.inst_tree || [], i.cards),
        };
    }
    if (tab === 'docs') {
        const d = s.documents, f = s.files;
        const [v, unit] = volume(f.bytes);
        return {
            big: [d.total, ''], week: d.week,
            branches: branches(d.by_kind),
            bars: [t('pages.stats.intake'), d.months, 'docs'],
            split: [t('pages.stats.byKind'), d.by_kind.slice(0, 6)],
            tree: d.inst_tree || [],
            list: [t('pages.stats.volumeByType'), f.by_type.map((r) => ({ name: fileType(r.name), value: r.value, bytes: true }))],
            facts: [[t('pages.stats.techPassports'), d.tech_passports, 0, { icon: 'estate', tone: '--tone-blue', of: d.total }], [t('pages.stats.stateActs'), d.state_acts, 0, { icon: 'docs', tone: '--tone-green', of: d.total }],
                [t('pages.stats.files'), f.total, 0, { icon: 'docs', tone: '--tone-amber', parts: f.by_type }], [t('pages.stats.volume') + ', ' + unit, v, 1, { icon: 'inventories', tone: '--tone-violet', parts: f.by_type }]],
        };
    }
    if (tab === 'inventories') {
        const n = s.inventories;
        return {
            big: [Math.round(n.qty), t('pages.stats.units')], week: null,
            branches: branches(n.by_status.map((r) => ({ ...r, name: r.name || t('pages.stats.noStatus') }))),
            facts: [[t('pages.stats.withInventories'), n.institutions, 0, { icon: 'institutions', tone: '--tone-teal' }], [t('pages.stats.invQty'), n.qty, 0, { icon: 'mechanisms', tone: '--tone-violet', parts: n.by_status }],
                [t('pages.stats.invDocs'), n.documents, 0, { icon: 'docs', tone: '--tone-blue' }], [t('pages.stats.invAllocated'), s.kinds.mechanisms.total, 0, { icon: 'estate', tone: '--tone-amber' }]],
            bars: [t('pages.stats.intake'), n.months, 'inventories'],
            regions: [t('pages.stats.byRegion'), n.by_region],
            split: [t('pages.stats.invStatus'), { grouped: invGroups(n, s.inv_undetermined) }],
            tree: n.inst_tree,
        };
    }
    return null;
}
const TZ = ['На оценку', 'На рассмотрении', 'На инвентаризацию'];
function invGroups(n, undetermined) {
    const by = new Map((n.by_status || []).map((r) => [r.name || '', r.value]));
    const tz = TZ.map((name, i) => ({ name: t('pages.stats.inv.' + i), value: by.get(name) || 0 }));
    const und = (undetermined || []).map((r) => ({ name: r.name, value: r.value }));
    if (by.get(''))
        und.push({ name: t('pages.stats.inv.noSub'), value: by.get('') });
    const known = new Set([...TZ, 'Вне ТЗ', '']);
    const other = [...by].filter(([k]) => !known.has(k)).map(([name, value]) => ({ name, value }));
    return [
        { name: t('pages.stats.inv.tz'), tone: '--tone-blue', value: tz.reduce((s, r) => s + r.value, 0), kids: tz },
        { name: t('pages.stats.inv.undetermined'), tone: '--tone-amber', value: und.reduce((s, r) => s + r.value, 0), kids: und, always: true },
        { name: t('pages.stats.inv.outside'), tone: '--tone-green', value: by.get('Вне ТЗ') || 0, kids: [] },
        ...other.map((r) => ({ ...r, tone: '--tone-slate', kids: [] })),
    ];
}
export function mountStats(host) {
    const scope = host.scope;
    const state = { tab: initialTab(), data: null, error: false, shift: 0 };
    const motion = createMotion();
    const { spring } = motion;
    const stopMotion = motion.stop;
    setActiveNav('stats');
    host.setCrumbs([{ label: t('pages.home'), to: MENU_HREF }, { label: t('shell.stats'), current: true }]);
    host.setDrawer(null);
    const tone = (v) => getComputedStyle(scope.root).getPropertyValue(v).trim() || 'currentColor';
    const label = (key) => `<span class="st-lbl" style="color:${tone(TONE[key])}"><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${ICONS[key]}</svg>${esc(tabLabel(key))}</span>`;
    function tileHTML([key, total, unit, months]) {
        const i = state.data.institutions;
        const pair = key === 'institutions' ? [[i.tops, t('pages.stats.instHeads')], [i.subs, t('pages.stats.instSubsShort')]] : null;
        return tileMarkup({ label: tabLabel(key), icon: ICONS[key], toneVar: TONE[key], total, unit, pair, mini: months ? perMonth(months) : null, attrs: `data-st-tab="${key}"` }, tone);
    }
    function chartHTML(cum, col, key) {
        const h = state.data.history, all = h?.[key] ?? perMonth(cum), names = h?.[key] ? h.months : state.data.months;
        const vals = all, months = names.slice(0, all.length), total = cum[cum.length - 1];
        const top = Math.max(1, ...vals) * 1.1;
        const axis = months.map((m, i) => `<span>${esc(monthName(m, 'short'))}${!i || m.endsWith('-01') ? `<small>${m.slice(0, 4)}</small>` : ''}</span>`).join('');
        const nav = all.length > 12 ? `<div class="st-win"><button type="button" data-st-win="1" data-key="${key}" data-col="${col}" aria-label="${esc(t('pages.stats.earlier'))}">‹</button><button type="button" data-st-win="-1" data-key="${key}" data-col="${col}" aria-label="${esc(t('pages.stats.later'))}">›</button></div>` : '';
        return `<div class="st-chart" data-vals="${vals.join(',')}" data-total="${total}" data-months="${months.join(',')}" data-cum="${cum.join(',')}">
        <div class="st-readout"><b data-r>${fmtInt(total)}</b><span data-rs>${esc(t('pages.stats.all'))}</span>${nav}</div>
        <div class="st-scroll" data-st-scroll><div class="st-scroll-in" style="width:${Math.max(100, (all.length / 12) * 100)}%"><div class="st-bars">${[0.5, 1].map((f) => `<span class="st-gl" style="bottom:${(f / 1.1) * 100}%"><em>${fmtInt((top / 1.1) * f)}</em></span>`).join('')}
          ${vals.map((v) => `<span class="st-b"><i style="height:${(v / top) * 100}%;background:${tone(col)}"></i></span>`).join('')}</div>
        <div class="st-axis">${axis}</div></div></div>
      </div>`;
    }
    function barsHTML(title, cum, col, span, key) {
        return `<section class="st-card ${span}"><h3>${esc(title)}</h3><p class="st-sub">${esc(t('pages.stats.cumulative'))}</p>
      ${chartHTML(cum, col, key)}</section>`;
    }
    const fold = (rows, keep) => foldRows(rows, keep, t('pages.stats.rest'));
    function groupedHTML(title, groups, span) {
        const tot = groups.reduce((s, g) => s + g.value, 0);
        if (!tot)
            return `<section class="st-card ${span}"><h3>${esc(title)}</h3><p class="st-sub">${esc(t('pages.stats.empty'))}</p></section>`;
        const pc = (v) => { const x = (v / tot) * 100; return (x && x < 1 ? x.toFixed(1) : Math.round(x)) + ' %'; };
        const col = (g, j) => j == null ? tone(g.tone) : `color-mix(in srgb, ${tone(g.tone)} ${100 - j * 22}%, white)`;
        const segs = groups.flatMap((g) => g.kids.length ? g.kids.map((k, j) => [k.value, col(g, j)]) : [[g.value, col(g)]]);
        const row = (r, c, kid) => `<div class="st-row${kid ? ' st-kid' : ' st-grp'}"><span class="st-dot" style="background:${c}"></span><span class="st-row-n">${esc(r.name)}</span><b>${fmtInt(r.value)}</b><span class="st-pc">${pc(r.value)}</span></div>`;
        return `<section class="st-card ${span}"><h3>${esc(title)}</h3><p class="st-sub">${esc(fmtInt(tot))} ${esc(t('pages.stats.all'))}</p>
      <div class="st-stack">${segs.filter(([v]) => v > 0).map(([v, c]) => `<i style="background:${c}" data-w="${(v / tot) * 100}"></i>`).join('')}</div>
      <div class="st-list">${groups.filter((g) => g.value > 0 || g.always).map((g) => row(g, col(g)) + g.kids.filter((k) => k.value > 0).map((k, j) => row(k, col(g, j), true)).join('')).join('')}</div></section>`;
    }
    function splitHTML(title, all, span) {
        if (all && all.grouped)
            return groupedHTML(title, all.grouped, span);
        const rows = fold(all, 5);
        const tot = rows.reduce((s, r) => s + r.value, 0);
        if (!tot)
            return `<section class="st-card ${span}"><h3>${esc(title)}</h3><p class="st-sub">${esc(t('pages.stats.empty'))}</p></section>`;
        const col = (i) => tone(PALETTE[i % PALETTE.length]);
        return `<section class="st-card ${span}"><h3>${esc(title)}</h3><p class="st-sub">${esc(fmtInt(tot))} ${esc(t('pages.stats.all'))}</p>
      <div class="st-stack">${rows.map((r, i) => `<i style="background:${col(i)}" data-w="${(r.value / tot) * 100}"></i>`).join('')}</div>
      <div class="st-list">${rows.map((r, i) => `<div class="st-row"><span class="st-dot" style="background:${col(i)}"></span><span class="st-row-n">${esc(r.name || '—')}</span><b>${fmtInt(r.value)}</b><span class="st-pc">${Math.round((r.value / tot) * 100)} %</span></div>`).join('')}</div></section>`;
    }
    function listHTML(title, rows, span) {
        if (!rows.length)
            return '';
        const max = Math.max(1, ...rows.map((r) => r.value));
        return `<section class="st-card ${span}"><h3>${esc(title)}</h3><div class="st-caps">${rows.map((r) => {
            const [v, unit] = r.bytes ? volume(r.value) : [r.value, ''];
            const shown = r.bytes ? `${v.toLocaleString(getFormatLocale(), { maximumFractionDigits: 1 })} ${unit}` : fmtInt(v);
            return `<div class="st-cap"><span class="st-cap-n" title="${esc(r.name)}">${esc(r.name)}</span><b>${esc(shown)}</b><span class="st-tr"><i data-w="${(r.value / max) * 100}"></i></span></div>`;
        }).join('')}</div></section>`;
    }
    function pieHTML(title, all, span, total, keep = 5) {
        if (!all.length)
            return '';
        const rows = all.map((r) => ({ ...r, name: r.name || t('pages.stats.noInstitution') }));
        const shown = rows.reduce((n, r) => n + r.value, 0);
        if (total > shown)
            rows.push({ name: t('pages.stats.rest'), value: total - shown });
        const top = fold(rows, keep);
        const tot = top.reduce((n, r) => n + r.value, 0);
        return pieMarkup(title, `${fmtInt(tot)} ${t('pages.stats.all')}`, top, span, tone);
    }
    function treeLevel() {
        if (state.tree.phone)
            return phoneTreeLevel();
        const unit = { estate: 'objects', vehicle: 'units', mechanisms: 'cards', institutions: 'cards', docs: 'docs', inventories: 'units' }[state.tab] || 'units';
        const labels = { own: t('pages.stats.instOwn'), all: t('pages.stats.instAll'), subs: t('pages.stats.instSubs'),
            name: t('pages.stats.tree.name'), value: t(`pages.stats.tree.${unit}`), share: t('pages.stats.tree.share'), subsHead: t('pages.stats.tree.subs') };
        return treeLevelMarkup(state.tree.rows, state.tree, labels, tone);
    }
    function regionsHTML(r, span) {
        return pieHTML(r[0], r[1].map((x) => ({ ...x, name: x.name || t('pages.stats.regionNone') })), span, 0, 9);
    }
    function treeHTML(rows) {
        if (!rows.length)
            return '';
        const path = state.tree && state.tree.tab === state.tab ? state.tree.path : [];
        state.tree = { rows, path, tab: state.tab };
        return `<section class="st-card s8"><h3>${esc(t('pages.stats.instTree'))}</h3><div data-st-tree>${treeLevel()}</div></section>`;
    }
    function treeGo(path, all = false) {
        state.tree = { ...state.tree, path, all };
        const el = scope.root.querySelector('[data-st-tree]');
        if (!el)
            return;
        const scrollers = [];
        for (let n = el.parentElement; n; n = n.parentElement)
            if (n.scrollTop)
                scrollers.push([n, n.scrollTop]);
        el.style.minHeight = state.tree.phone ? '' : `${el.offsetHeight}px`;
        el.innerHTML = treeLevel();
        scrollers.forEach(([n, top]) => { n.scrollTop = top; });
        el.querySelectorAll('[data-w]').forEach((i) => { i.style.width = i.dataset.w + '%'; });
    }
    function funnelHTML(stages, span, out = {}) {
        const rows = [...stages.map((st, i) => ({
                name: t('pages.stats.stage.' + st.stage),
                value: i < stages.length - 1 ? Math.max(0, st.value - stages[i + 1].value) : st.value,
            })), { name: t('pages.stats.stage.excluded'), value: out.excluded || 0 }].filter((r) => r.value > 0);
        return pieMarkup(t('pages.stats.funnel'), t('pages.stats.funnelHint'), rows, span, tone, fmtInt, 0.04);
    }
    const FEED_TONE = { card: '--tone-blue', document: '--tone-slate', photo: '--tone-teal', item: '--tone-violet',
        mlcheck: '--tone-green', confirm: '--tone-teal', note: '--tone-amber', notedone: '--tone-green', calc: '--tone-rose' };
    const FEED_ICON = { card: 'estate', document: 'docs', photo: 'institutions', item: 'inventories',
        mlcheck: 'check', confirm: 'check', note: 'note', notedone: 'note', calc: 'calc' };
    const ago = (at) => {
        const sec = Math.round((new Date(at) - Date.now()) / 1000);
        const rtf = new Intl.RelativeTimeFormat(getFormatLocale(), { numeric: 'auto', style: 'short' });
        const a = Math.abs(sec);
        return a < 60 ? rtf.format(sec, 'second') : a < 3600 ? rtf.format(Math.round(sec / 60), 'minute')
            : a < 86400 ? rtf.format(Math.round(sec / 3600), 'hour') : rtf.format(Math.round(sec / 86400), 'day');
    };
    const feedItem = (e) => `<div class="st-ev" data-at="${esc(e.at)}"><span class="st-ev-ic" style="background:${tone(FEED_TONE[e.kind])}"><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${ICONS[FEED_ICON[e.kind]]}</svg></span>
      <span class="st-ev-t"><span>${esc(t('pages.stats.ev.' + e.kind))}${e.count > 1 ? ` <b>+${fmtInt(e.count)}</b>` : ''}${e.title ? ` · <span class="st-muted">${esc(e.title)}</span>` : ''}</span><small>${esc(e.who || '')}</small></span>
      <small class="st-ev-ago">${esc(ago(e.at))}</small></div>`;
    const EV_TONE = { ...FEED_TONE, photo: '--tone-violet', document: '--tone-blue', confirm: '--tone-green', item: '--tone-teal' };
    const EV_ICON = { ...FEED_ICON, photo: PHOTO_ICON };
    const agoShort = (at) => {
        const min = Math.max(0, Math.round((Date.now() - new Date(at)) / 60000));
        const [n, unit] = min < 60 ? [min, 'minute'] : min < 1440 ? [Math.round(min / 60), 'hour'] : [Math.round(min / 1440), 'day'];
        return min ? new Intl.NumberFormat(getFormatLocale(), { style: 'unit', unit, unitDisplay: 'short' }).format(n) : new Intl.RelativeTimeFormat(getFormatLocale(), { numeric: 'auto' }).format(0, 'second');
    };
    const phoneEvent = (e) => `<div class="sp-ev" data-at="${esc(e.at)}">${badge(ICONS[EV_ICON[e.kind]] || EV_ICON[e.kind], EV_TONE[e.kind])}
      <span class="sp-ev-t"><b>${esc(t('pages.stats.ev.' + e.kind))}${e.count > 1 ? `, ${fmtInt(e.count)}` : ''}${e.title ? ` · ${esc(e.title)}` : ''}</b><small>${esc(e.who || '')}</small></span><small class="st-ev-ago">${esc(agoShort(e.at))}</small></div>`;
    function feedHTML(feed, span) {
        return `<section class="st-card ${span}"><h3><span class="st-live" aria-hidden="true"></span>${esc(t('pages.stats.feed'))}</h3><p class="st-sub">${esc(t('pages.stats.feedHint'))}</p>
      <div class="st-feed" data-st-feed>${feed.length ? feed.map(feedItem).join('') : `<p class="st-sub">${esc(t('pages.stats.empty'))}</p>`}</div></section>`;
    }
    function factsHTML(facts) {
        return `<div class="st-facts">${facts.map(([n, v, dec, o = {}]) => {
            const col = tone(o.tone || '--tone-blue');
            const pct = o.of ? Math.min(100, (v / o.of) * 100) : null, R = 19, C = 2 * Math.PI * R;
            const ring = pct == null ? '' : `<span class="st-fact-ring"><svg viewBox="0 0 48 48" aria-hidden="true"><circle r="${R}" cx="24" cy="24" fill="none" stroke="${col}" stroke-opacity=".18" stroke-width="6"/><circle class="st-ring" r="${R}" cx="24" cy="24" fill="none" stroke="${col}" stroke-width="6" stroke-linecap="round" stroke-dasharray="0 ${C}" data-len="${C * (pct / 100)}" data-c="${C}" transform="rotate(-90 24 24)"/></svg><b>${pct < 1 && pct > 0 ? '<1' : Math.round(pct)}%</b></span>`;
            const sum = o.parts ? o.parts.reduce((a, r) => a + r.value, 0) || 1 : 0;
            const parts = o.parts ? `<span class="st-fact-parts">${o.parts.map((r, i) => `<i data-w="${(r.value / sum) * 100}" style="background:${tone(PALETTE[i % PALETTE.length])}" title="${esc(r.name || '')}"></i>`).join('')}</span>` : '';
            return `<div class="st-card st-fact"><span class="st-lbl" style="color:${col}"><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${ICONS[o.icon || 'docs']}</svg>${esc(n)}</span>
        <span class="st-fact-row"><span class="st-fact-v" data-count="${v}"${dec ? ` data-dec="${dec}"` : ''}>0</span>${ring}</span>${parts}</div>`;
        }).join('')}</div>`;
    }
    const perKey = (key, cum) => {
        const h = state.data.history;
        return h?.[key] ? [h[key], h.months.slice(0, h[key].length)] : [perMonth(cum), state.data.months];
    };
    const months = (title, cum, key, toneVar) => monthsHTML(title, ...perKey(key, cum), toneVar);
    function newLineHTML(k) {
        const [estate, names] = perKey('estate', k.estate.months);
        const [vehicle] = perKey('vehicle', k.vehicle.months), [mechanisms] = perKey('mechanisms', k.mechanisms.months);
        const all = estate.map((v, i) => v + (vehicle[i] || 0) + (mechanisms[i] || 0));
        const i = all.length - 2;
        if (i < 0)
            return '';
        return `<div class="sp-new${all[i] ? '' : ' none'}"><b>${esc(t('pages.stats.phone.new', { n: fmtInt(all[i]), month: monthName(names[i], 'long') }))}</b>${i ? `<span>${esc(t('pages.stats.kpi.prev', { month: monthName(names[i - 1], 'long'), n: fmtInt(all[i - 1]) }))}</span>` : ''}</div>`;
    }
    function overviewHTML(s) {
        const k = s.kinds, f = s.funnel || [], at = (st) => (f.find((x) => x.stage === st) || {}).value || 0;
        const cards = (f[0]?.value || 0) + (s.funnel_out?.excluded || 0);
        const gauge = (st, toneVar) => gaugeHTML(at(st), cards, t('pages.stats.kpi.' + st), toneVar, t('pages.stats.kpi.ofCards', { n: fmtInt(cards) }));
        return cardHTML(donutHTML(['estate', 'vehicle', 'mechanisms'].map((key) => ({ name: tabLabel(key), value: k[key].total, tone: TONE[key] })), t('pages.stats.onRecord')) + newLineHTML(k))
            + `<div class="sp-pair">${gauge('certified', '--tone-teal')}${gauge('valued', '--tone-green')}</div>`
            + pathHTML(s) + regionLinesHTML(t('pages.stats.byRegion'), rawRegions(k))
            + `<section class="st-card sp-card st-tm st-tp" data-st-team></section>`
            + cardHTML(`${headHTML(t('pages.stats.feed'), t('pages.stats.phone.everyMinute'))}<div data-st-feed>${s.feed.length ? s.feed.map(phoneEvent).join('') : `<p class="sp-empty">${esc(t('pages.stats.empty'))}</p>`}</div>`);
    }
    function pathHTML(s) {
        const f = s.funnel || [];
        const rows = [...f.map((st, i) => ({ stage: st.stage, value: i < f.length - 1 ? Math.max(0, st.value - f[i + 1].value) : st.value })),
            { stage: 'excluded', value: s.funnel_out?.excluded || 0 }].filter((r) => r.value > 0 && STAGE[r.stage])
            .map((r) => ({ name: t('pages.stats.stage.' + r.stage), value: r.value, tone: STAGE[r.stage][1], act: state.statusIds ? `data-st-stage="${r.stage}"` : '', cls: r.stage === 'excluded' ? 'sp-out' : '' }));
        const tot = rows.reduce((a, r) => a + r.value, 0);
        return tot ? cardHTML(headHTML(t('pages.stats.path'), tot) + stripHTML(rows) + rowsHTML(rows, tot)) : '';
    }
    function loadStatusIds() {
        if (state.statusIds || !phone())
            return null;
        return apiGet('/dictionaries/StatusOc/values').then((b) => {
            state.statusIds = new Map((b.values || []).map((v) => [v.name, Number(v.id)]));
        }, () => { });
    }
    function stageByKind(stage) {
        const ids = new Set(STAGE[stage][0]);
        return ['estate', 'vehicle', 'mechanisms'].map((k) => [k, (state.data.kinds[k].by_status || [])
                .reduce((n, r) => n + (ids.has(state.statusIds.get(r.name)) ? r.value : 0), 0)]).filter(([, n]) => n > 0);
    }
    async function openStage(btn) {
        const stage = btn.dataset.stStage, ids = STAGE[stage][0];
        const kinds = stageByKind(stage);
        const to = (k) => go(statusHref(ids, k === 'estate' ? '' : k));
        if (kinds.length === 1) {
            to(kinds[0][0]);
            return;
        }
        if (!kinds.length) {
            to('estate');
            return;
        }
        const key = await glassMenu({ anchor: btn, actions: kinds.map(([k, n]) => ({ key: k, label: `${tabLabel(k)} · ${fmtInt(n)}` })) });
        if (key)
            to(key);
    }
    function statusLinesHTML(tab, list) {
        const rows = (list || []).filter((r) => r.value > 0).map((r) => {
            const id = state.statusIds?.get(r.name);
            return { name: r.name || t('pages.stats.noStatus'), value: r.value, tone: statusTone(id), href: id ? statusHref(id, tab === 'estate' ? '' : tab) : '' };
        });
        const tot = rows.reduce((a, r) => a + r.value, 0);
        return tot ? cardHTML(headHTML(t('pages.stats.byStatus'), tot) + rowsHTML(rows, tot)) : '';
    }
    function regionLinesHTML(title, list) {
        const none = list.filter((r) => !r.name).reduce((a, r) => a + r.value, 0);
        const named = list.filter((r) => r.name && r.value > 0).sort((a, b) => b.value - a.value);
        const tot = none + named.reduce((a, r) => a + r.value, 0);
        if (!tot)
            return '';
        const rest = named.slice(5).reduce((a, r) => a + r.value, 0);
        const rows = [...named.slice(0, 5).map((r) => ({ name: r.name, value: r.value, tone: '--tone-teal' })), ...(rest ? [{ name: t('pages.stats.rest'), value: rest, tone: REST_TONE }] : [])];
        return cardHTML(headHTML(title, tot) + rowsHTML(rows, tot)
            + (none ? rowHTML({ name: t('pages.stats.noRegion'), sub: t('pages.stats.noRegionHint'), value: none, total: tot, cls: 'sp-warn' }) : ''));
    }
    function rawRegions(k) {
        const by = new Map();
        for (const kind of ['estate', 'vehicle', 'mechanisms'])
            for (const r of k[kind].by_region)
                by.set(r.name || '', (by.get(r.name || '') || 0) + r.value);
        return [...by].map(([name, value]) => ({ name, value }));
    }
    function kindRows(list, keep = 7) {
        const rows = list.filter((r) => r.value > 0).sort((a, b) => b.value - a.value);
        if (rows.length < 2)
            return '';
        const top = rows.length > keep + 1 ? rows.slice(0, keep) : rows, rest = rows.slice(top.length);
        let i = 0;
        const out = top.map((r) => ({ ...r, name: r.name || t('pages.stats.noStatus'), tone: !r.name || /^не определ/i.test(r.name) ? REST_TONE : KIND_TONES[i++] || REST_TONE }));
        if (rest.length)
            out.push({ name: t('pages.stats.restN', { n: rest.length }), value: rest.reduce((a, r) => a + r.value, 0), tone: REST_TONE });
        return stripHTML(out) + rowsHTML(out);
    }
    function volumeLinesHTML(f) {
        const all = f.by_type.filter((r) => r.value > 0), tot = all.reduce((a, r) => a + r.value, 0);
        if (!tot)
            return '';
        const size = (bytes, digits) => { const [v, unit] = volume(bytes); return `${v.toLocaleString(getFormatLocale(), { maximumFractionDigits: digits })} ${unit}`; };
        const rows = all.filter((r) => r.value / tot >= 0.0005).sort((a, b) => b.value - a.value)
            .map((r, i) => ({ name: fileType(r.name), value: r.value, tone: KIND_TONES[i], shown: size(r.value, 2) }));
        return cardHTML(headHTML(t('pages.stats.volumeByType'), size(tot, 1), `${t('pages.stats.files')}: ${fmtInt(f.total)}`) + rowsHTML(rows, tot));
    }
    function groupedLinesHTML(title, groups) {
        const main = groups.slice(0, 3), other = groups.slice(3).filter((g) => g.value > 0);
        const all = other.length ? [...main, { name: t('pages.stats.otherLists'), tone: REST_TONE, value: other.reduce((a, g) => a + g.value, 0), kids: other, fold: true }] : main;
        const tot = all.reduce((a, g) => a + g.value, 0), max = Math.max(...all.map((g) => g.value));
        if (!tot)
            return '';
        const strip = stripHTML(all.flatMap((g) => (g.kids.length && !g.fold ? g.kids.map((k, j) => ({ value: k.value, tone: g.tone, mix: 100 - j * 22 })) : [g])));
        const kids = (g) => { const live = g.kids.filter((k) => k.value > 0); return live.length ? `<div class="sp-kids">${live.map((k) => rowHTML({ name: k.name, value: k.value, total: tot, tone: g.tone })).join('')}</div>` : ''; };
        const row = (g, more) => rowHTML({ name: g.name, value: g.value, total: tot, max, tone: g.tone, ...more });
        return cardHTML(headHTML(title, tot) + strip + all.filter((g) => g.value > 0 || g.always).map((g) => (g.fold
            ? `<details class="sp-fold">${row(g, { tag: 'summary', arrow: true, sub: g.kids.map((k) => k.name).join(', ') })}${kids(g)}</details>`
            : row(g) + kids(g))).join(''));
    }
    function phoneTreeLevel() {
        const trail = [];
        let level = instTree(state.tree.rows);
        for (const id of state.tree.path) {
            const node = level.find((r) => r.id === id);
            if (!node)
                break;
            trail.push(node);
            level = node.children;
        }
        const node = trail[trail.length - 1];
        const own = node ? node.value - level.reduce((n, r) => n + r.value, 0) : 0;
        const items = [...(own > 0 ? [{ name: t('pages.stats.instOwn'), value: own, children: [] }] : []), ...level].sort((a, b) => b.value - a.value);
        const total = items.reduce((n, r) => n + r.value, 0);
        const out = items.filter((r) => r.id === 9999), main = items.filter((r) => r.id !== 9999);
        const shown = state.tree.all || main.length <= 8 ? main : main.slice(0, 7);
        const max = main[0]?.value || 0;
        const crumbs = trail.length ? `<nav class="sp-crumbs"><button type="button" data-st-crumb="0">${esc(t('pages.stats.instAll'))}</button>${trail.map((n, i) => `${CHEVRON}${i < trail.length - 1
            ? `<button type="button" data-st-crumb="${i + 1}">${esc(n.name)}</button>` : `<b>${esc(n.name)}</b>`}`).join('')}</nav>` : '';
        return headHTML(t('pages.stats.instTree'), state.tab === 'institutions' ? t('pages.stats.sub.cards', { n: fmtInt(total) }) : total) + crumbs
            + shown.map((r) => rowHTML({ name: r.name, value: r.value, total, max, tone: PHONE_TONE[state.tab] || TONE[state.tab], arrow: r.children.length > 0,
                act: r.children.length ? `data-st-node="${r.id}"` : '', sub: r.children.length ? t('pages.stats.tree.subsN', { n: fmtInt(r.children.length) }) : '' })).join('')
            + (shown.length < main.length ? `<button type="button" class="sp-more" data-st-tree-all>${esc(t('pages.stats.tree.showAll', { n: fmtInt(main.length - shown.length) }))}</button>` : '')
            + out.map((r) => rowHTML({ name: r.name, value: r.value, total, cls: 'sp-out' })).join('');
    }
    function phoneTreeHTML(rows) {
        if (!rows?.length)
            return '';
        const path = state.tree && state.tree.tab === state.tab ? state.tree.path : [];
        state.tree = { rows, path, tab: state.tab, phone: true, all: false };
        return cardHTML(phoneTreeLevel(), 'data-st-tree');
    }
    const PHONE_TONE = { docs: '--tone-blue' };
    function phoneSectionHTML(s) {
        const tab = state.tab, v = view(tab, s), toneVar = PHONE_TONE[tab] || TONE[tab];
        const bars = v.bars ? months(v.bars[0], v.bars[1], v.bars[2], toneVar) : '';
        const tree = phoneTreeHTML(v.tree);
        if (tab === 'institutions') {
            const i = s.institutions, of = (n) => t('pages.stats.sub.shareInst', { p: share(n, i.total) });
            const levels = [{ name: t('pages.stats.tops'), value: i.tops, tone: '--tone-blue' }, { name: t('pages.stats.subs'), value: i.subs, tone: '--tone-teal' }];
            return cardHTML(totalHTML(i.total) + stripHTML(levels) + rowsHTML(levels, i.total))
                + `<div class="sp-pair">${gaugeHTML(i.with_inventories, i.total, t('pages.stats.withInventories'), '--tone-rose', of(i.with_inventories))}${gaugeHTML(i.with_cards, i.total, t('pages.stats.withCards'), '--tone-amber', of(i.with_cards))}</div>`
                + bars + regionLinesHTML(v.regions[0], v.regions[1]) + statusCard(v.split) + tree;
        }
        if (tab === 'docs') {
            const d = s.documents, of = (n) => t('pages.stats.sub.shareDocs', { p: share(n, d.total) });
            return cardHTML(totalHTML(d.total, t('pages.stats.docsCount').toLowerCase(), d.week) + kindRows(d.by_kind))
                + `<div class="sp-pair">${gaugeHTML(d.tech_passports, d.total, t('pages.stats.techPassports'), '--tone-blue', of(d.tech_passports))}${gaugeHTML(d.state_acts, d.total, t('pages.stats.stateActs'), '--tone-green', of(d.state_acts))}</div>`
                + bars + volumeLinesHTML(s.files) + tree;
        }
        if (tab === 'inventories') {
            const n = s.inventories;
            const facts = [{ name: t('pages.stats.invPositions'), value: n.units, icon: ICONS.inventories, tone: '--tone-rose' },
                { name: t('pages.stats.withInventories'), sub: t('pages.stats.sub.invDocs', { n: fmtInt(n.documents) }), value: n.institutions, icon: ICONS.institutions, tone: '--tone-teal' },
                { name: t('pages.stats.invAllocated'), sub: t('pages.stats.sub.equipCards'), value: s.kinds.mechanisms.total, icon: ICONS.mechanisms, tone: '--tone-violet' }];
            return cardHTML(totalHTML(Math.round(n.qty), t('pages.stats.units')) + facts.map(rowHTML).join(''))
                + groupedLinesHTML(t('pages.stats.invStatus'), v.split[1].grouped) + bars + regionLinesHTML(v.regions[0], v.regions[1]) + tree;
        }
        const k = s.kinds[tab];
        return cardHTML(totalHTML(v.big[0], v.big[1], v.week) + kindRows(k.by_type))
            + bars + statusLinesHTML(tab, k.by_status) + regionLinesHTML(t('pages.stats.byRegion'), k.by_region) + tree;
    }
    const statusCard = ([title, list]) => { const rows = kindRows(list); return rows ? cardHTML(headHTML(title, list.reduce((a, r) => a + r.value, 0)) + rows) : ''; };
    const showable = () => state.tab === 'overview' || state.tab === 'svod';
    function treeSum(lbl, total, unit, rows, toneVar) {
        if (rows.length < 2)
            return `<div class="st-sum">${lbl}<div class="st-big"><span data-roll="${total}"></span>${unit ? `<span class="st-unit">${esc(unit)}</span>` : ''}</div></div>`;
        const paths = rows.map((_, i) => { const y = ((i + 0.5) * 100) / rows.length; return `<path pathLength="1" d="M0 50 C20 50 20 ${y} 40 ${y}"/>`; }).join('');
        return `<div class="st-sum st-svtree">${lbl}<div class="st-svtree-in">
        <div class="st-svtree-root"><div class="st-big"><span data-roll="${total}"></span>${unit ? `<span class="st-unit">${esc(unit)}</span>` : ''}</div></div>
        <svg class="st-svtree-br" viewBox="0 0 40 100" preserveAspectRatio="none" style="--br:${tone(toneVar)}" aria-hidden="true">${paths}</svg>
        <div class="st-svtree-lv">${rows.map(([n, c], i) => `<b style="--i:${i}">${fmtInt(c)}</b><span class="n" style="--i:${i}">${esc(n)}</span>`).join('')}</div>
      </div></div>`;
    }
    function bodyHTML() {
        const s = state.data;
        if (phone()) {
            state.summary = '';
            return `<div class="sp">${state.tab === 'svod' ? svodPhone.svodPhoneHTML(tabLabel, { ...ICONS, structures: STRUCT_ICON, land: LAND_ICON }) : state.tab === 'overview' ? overviewHTML(s) : phoneSectionHTML(s)}</div>`;
        }
        if (state.tab === 'svod') {
            const rows = [[t('pages.stats.svod.groupsCap'), svod.svodGroups], [t('pages.stats.svod.subsFull'), svod.svodRows]];
            state.summary = treeSum(label('svod'), svod.svodGroups + svod.svodRows, t('pages.stats.svod.instUnit'), rows, '--tone-teal');
            const SV = { total: [t('pages.stats.svod.total'), ICONS.svod, '--tone-blue'], 31111: [svod.svodCodeName('31111'), ICONS.estate, '--tone-blue'],
                31112: [svod.svodCodeName('31112'), ICONS.estate, '--tone-teal'], 31411: [svod.svodCodeName('31411'), LAND_ICON, '--tone-green'], 31412: [svod.svodCodeName('31412'), LAND_ICON, '--tone-amber'],
                structures: [t('pages.stats.svod.structures'), STRUCT_ICON, '--tone-rose'] };
            const tile = ([key, total]) => {
                const [l, icon, toneVar] = SV[key] || [tabLabel(key), ICONS[key], TONE[key]];
                return tileMarkup({ label: l, icon, toneVar, total, still: true, attrs: 'tabindex="-1"' }, tone);
            };
            return `<div class="st-tiles st-tiles-4">${svod.svodTiles().map(tile).join('')}</div>
        <div class="st-grid">${pieMarkup(t('pages.stats.byRegion'), `${fmtInt(svod.svodByRegion().reduce((n, r) => n + r.value, 0))} ${t('pages.stats.all')}`, svod.svodByRegion().map((r) => ({ ...r, name: r.name || t('pages.stats.regionNone') })), 's12 st-rpie', tone, fmtInt, 0, svod.svodRegionHead())}</div>${svod.svodHTML()}`;
        }
        if (state.tab === 'overview') {
            const k = s.kinds;
            const total = k.estate.total + k.vehicle.total + k.mechanisms.total;
            const sum = s.months.map((_, i) => k.estate.months[i] + k.vehicle.months[i] + k.mechanisms.months[i]);
            state.summary = treeSum(`<div class="st-lbl st-muted">${esc(t('pages.stats.onRecord'))}</div>`, total, t('pages.stats.objects'), [[tabLabel('estate'), k.estate.total], [tabLabel('vehicle'), k.vehicle.total], [tabLabel('mechanisms'), k.mechanisms.total]], '--tone-blue');
            return `<div class="st-tiles">${tiles(s).map(tileHTML).join('')}</div>
        <div class="st-grid">${barsHTML(t('pages.stats.newObjects'), sum, '--tone-blue', 's7')}${pieHTML(t('pages.stats.byRegion'), mergeRegions(k), 's5')}
          ${funnelHTML(s.funnel, 's7', s.funnel_out)}${feedHTML(s.feed, 's5')}
          <section class="st-card s12 st-tm" data-st-team></section></div>`;
        }
        const v = view(state.tab, s);
        const tabTone = TONE[state.tab];
        state.summary = treeSum(label(state.tab), v.big[0], v.big[1], v.branches || [], tabTone);
        return `${v.facts ? factsHTML(v.facts) : ''}
      <div class="st-grid">
        ${v.bars ? barsHTML(v.bars[0], v.bars[1], tabTone, 's7', v.bars[2]) : ''}
        ${v.regions && !v.tree ? regionsHTML(v.regions, 's5') : ''}
        ${v.split ? splitHTML(v.split[0], v.split[1], v.regions && !v.tree ? 's6' : v.bars ? 's5' : 's6') : ''}
        ${v.list && !v.tree ? (v.list[2] === 'pie' ? pieHTML : listHTML)(v.list[0], v.list[1], 's6', v.list[3]) : ''}
        ${v.tree ? `${treeHTML(v.tree)}${v.regions ? regionsHTML(v.regions, 's4') : v.list ? (v.list[2] === 'pie' ? pieHTML(v.list[0], v.list[1], 's4', v.list[3], 9) : listHTML(v.list[0], v.list[1], 's4')) : ''}` : ''}
      </div>`;
    }
    function scrub(chart) {
        const vals = chart.dataset.vals.split(',').map(Number), last = vals.length - 1, names = chart.dataset.months.split(',');
        const box = chart.querySelector('[data-st-scroll]'), labels = [...chart.querySelectorAll('.st-gl em')];
        const [earlier, later] = chart.querySelectorAll('[data-st-win]');
        const place = () => {
            const max = box.scrollWidth - box.clientWidth, left = max - box.scrollLeft;
            labels.forEach((l) => { l.style.transform = `translateX(${-left}px)`; });
            if (earlier) {
                earlier.disabled = box.scrollLeft < 2;
                later.disabled = left < 2;
            }
            state.shift = max ? Math.round(left / (box.scrollWidth / vals.length)) : 0;
        };
        box.scrollLeft = box.scrollWidth - box.clientWidth - state.shift * (box.scrollWidth / vals.length);
        box.addEventListener('scroll', place, { passive: true });
        place();
        const bars = chart.querySelector('.st-bars'), cells = [...bars.querySelectorAll('.st-b')];
        const out = chart.querySelector('[data-r]'), caption = chart.querySelector('[data-rs]');
        const total = Number(chart.dataset.total), rest = vals.length;
        let cur = rest, shown = total, stop = () => { };
        const show = (i) => {
            cells.forEach((c, k) => c.classList.toggle('on', k === i));
            if (i === cur)
                return;
            cur = i;
            stop();
            stop = spring(shown, i === rest ? total : vals[i], (x) => { shown = x; out.textContent = fmtInt(x); }, 0.3);
            caption.textContent = i === rest ? t('pages.stats.all') : `${monthName(names[i], 'long')} ${names[i].slice(0, 4)}`;
        };
        const at = (e) => {
            const b = bars.getBoundingClientRect();
            return Math.max(0, Math.min(last, Math.floor(((e.clientX - b.left) / b.width) * vals.length)));
        };
        const end = () => { bars.classList.remove('scrub'); show(rest); };
        bars.addEventListener('pointerdown', (e) => { bars.setPointerCapture(e.pointerId); bars.classList.add('scrub'); show(at(e)); });
        bars.addEventListener('pointermove', (e) => {
            if (e.pointerType !== 'mouse' && !bars.hasPointerCapture(e.pointerId))
                return;
            bars.classList.add('scrub');
            show(at(e));
        });
        bars.addEventListener('pointerleave', (e) => { if (!bars.hasPointerCapture(e.pointerId))
            end(); });
        bars.addEventListener('pointerup', end);
        bars.addEventListener('pointercancel', end);
    }
    function animateIn() {
        motion.animateIn(scope.root);
        scope.root.querySelectorAll('.st-chart').forEach(scrub);
        scope.root.querySelectorAll('[data-sp-months]').forEach(bindMonths);
    }
    function moveThumb() {
        scope.root.querySelector('.st-seg')?.style.setProperty('--st-tone', `var(${TONE[state.tab] || '--tone-blue'})`);
        const on = scope.root.querySelector('.st-seg [aria-selected="true"]');
        const thumb = scope.root.querySelector('.st-thumb');
        if (!on || !thumb)
            return;
        const seg = on.parentElement;
        if (phone()) {
            const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            seg.scrollTo({ left: on.offsetLeft - (seg.clientWidth - on.offsetWidth) / 2, behavior: calm ? 'auto' : 'smooth' });
            return;
        }
        thumb.style.width = on.offsetWidth + 'px';
        thumb.style.transform = `translateX(${on.offsetLeft}px)`;
    }
    function freshText() {
        const at = state.data && state.data.computed_at;
        if (!at)
            return '';
        const d = new Date(at);
        if (Number.isNaN(d.getTime()))
            return '';
        const when = d.toLocaleString(getFormatLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        return t('pages.stats.freshAt', { when, ago: ago(at) });
    }
    function render() {
        stopMotion();
        if (state.tab === 'svod' && !svod)
            loadSvod().then(() => { if (!dead)
                render(); }, () => { if (!dead) {
                state.error = true;
                render();
            } });
        const seg = `<div class="st-segbar"><div class="st-seg" role="tablist"><span class="st-thumb" aria-hidden="true"></span>${TABS.map((k) => `<button type="button" role="tab" data-st-tab="${k}" aria-selected="${k === state.tab}">${esc(tabLabel(k))}</button>`).join('')}</div></div>`;
        phoneTabs();
        const head = `<header class="st-head"><button type="button" data-st-more hidden aria-hidden="true" tabindex="-1"></button><button type="button" data-st-reload hidden aria-hidden="true" tabindex="-1"></button><div class="st-head-l"><div class="st-title-row"><h1>${esc(t('shell.stats'))}</h1><button type="button" class="st-show-btn" data-st-show ${showable() ? '' : 'hidden'}><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M5 3.5v9l7.5-4.5z"/></svg>${esc(t('pages.stats.show'))}</button><button type="button" class="st-show-btn" data-st-map ${state.tab === 'svod' ? '' : 'hidden'}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round" aria-hidden="true"><path d="M1.5 3.5 5.5 2l5 1.5 4-1.5v10.500l-4 1.500-5-1.500-4 1.500zM5.500 2v10.500M10.500 3.500V14"/></svg>${esc(t('pages.stats.svod.map'))}</button></div><div class="st-fresh" data-st-at>${esc(freshText())}</div>${seg}</div><div class="st-card st-head-r" data-st-sum></div></header>`;
        state.summary = '';
        let body;
        if (state.error)
            body = `<section class="st-card st-state"><p>${esc(t('pages.stats.error'))}</p><button type="button" class="btn" data-st-retry>${esc(t('pages.stats.retry'))}</button></section>`;
        else if (!state.data || (state.tab === 'svod' && !svod))
            body = loaderHTML();
        else
            body = bodyHTML();
        let slot = scope.root.querySelector('[data-st-body]');
        if (!slot) {
            scope.setHTML(`<div class="st">${head}<div class="st-body" data-st-body></div></div>`);
            slot = scope.root.querySelector('[data-st-body]');
        }
        slot.innerHTML = body;
        const freshEl = scope.root.querySelector('[data-st-at]');
        if (freshEl)
            freshEl.textContent = freshText();
        const team = slot.querySelector('[data-st-team]');
        if (team)
            (team.classList.contains('st-tp') ? mountTeamPhone : mountTeam)(team, motion, tone);
        scope.root.querySelector('[data-st-sum]').innerHTML = state.summary;
        moveThumb();
        if (state.data && !state.error)
            animateIn();
    }
    const STEPS = ['cards', 'documents', 'inventories', 'files', 'institutions'];
    function loaderHTML() {
        const rings = ['--tone-rose', '--tone-green', '--tone-teal'].map((c, i) => {
            const R = 52 - i * 15;
            return `<circle r="${R}" cx="60" cy="60" fill="none" stroke="var(${c})" stroke-opacity=".16" stroke-width="11"/>
        <circle class="st-load-arc" style="--d:${1.4 + i * 0.35}s" r="${R}" cx="60" cy="60" fill="none" stroke="var(${c})" stroke-width="11" stroke-linecap="round" stroke-dasharray="${R * 2.2} ${R * 7}"/>`;
        }).join('');
        return `<section class="st-card st-load" role="status" aria-live="polite">
      <svg viewBox="0 0 120 120" aria-hidden="true">${rings}</svg>
      <div class="st-load-t"><b>${esc(t('pages.stats.loading'))}</b>
        <span class="st-load-step" data-st-step>${esc(t('pages.stats.loadStep.' + STEPS[0]))}</span>
        <small class="st-load-slow" data-st-slow hidden>${esc(t('pages.stats.loadSlow'))}</small></div></section>`;
    }
    let stepTimer = 0, slowTimer = 0;
    function startLoader() {
        let k = 0;
        stepTimer = setInterval(() => {
            const el = scope.root.querySelector('[data-st-step]');
            if (!el)
                return;
            k = (k + 1) % STEPS.length;
            el.classList.remove('in');
            void el.offsetWidth;
            el.classList.add('in');
            el.textContent = t('pages.stats.loadStep.' + STEPS[k]);
        }, 1400);
        slowTimer = setTimeout(() => { const el = scope.root.querySelector('[data-st-slow]'); if (el)
            el.hidden = false; }, 6000);
    }
    function stopLoader() { clearInterval(stepTimer); clearTimeout(slowTimer); }
    async function load() {
        state.error = false;
        render();
        startLoader();
        try {
            [state.data] = await Promise.all([apiGet('/stats'), loadStatusIds()]);
        }
        catch {
            state.error = true;
        }
        stopLoader();
        render();
    }
    scope.on('click', '[data-st-win]', (e, btn) => {
        const box = btn.closest('.st-chart').querySelector('[data-st-scroll]');
        box.scrollBy({ left: -Number(btn.dataset.stWin) * box.clientWidth, behavior: 'smooth' });
    });
    function selectTab(tab) {
        state.shift = 0;
        state.tab = tab;
        try {
            sessionStorage.setItem(TAB_KEY, state.tab);
        }
        catch { }
        scope.root.querySelectorAll('.st-seg [role="tab"]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.stTab === state.tab)));
        const st = scope.root.querySelector('.st');
        if (st)
            st.scrollTop = 0;
        if (phone())
            window.scrollTo(0, 0);
        render();
        scope.root.querySelector('[data-st-show]')?.toggleAttribute('hidden', !showable());
        scope.root.querySelector('[data-st-map]')?.toggleAttribute('hidden', state.tab !== 'svod');
    }
    scope.on('click', '[data-st-tab]', (_, btn) => selectTab(btn.dataset.stTab));
    const PHONE_TABS = ['overview', 'docs'];
    const phone = () => window.matchMedia?.('(max-width: 767px)').matches;
    function phoneTabs() {
        if (!phone()) {
            setCardTabs(null);
            return;
        }
        setCardTabs({
            items: PHONE_TABS.map((k) => ({ key: k, label: k === 'docs' ? t('shell.documents') : tabLabel(k), count: 0, icon: k === 'docs' ? 'docs' : 'st-' + k })),
            active: PHONE_TABS.includes(state.tab) ? state.tab : '',
            segSel: '.mshell .st-seg [data-st-tab="%"]',
            moreSel: '.mshell [data-st-more]',
        });
    }
    function openMore() {
        const root = scope.root.querySelector('.st');
        if (!root || root.querySelector('.st-more-sheet'))
            return;
        const d = state.data;
        const sub = {
            institutions: d ? `${fmtInt(d.institutions.tops)} ${t('pages.stats.instHeads')} · ${fmtInt(d.institutions.subs)} ${t('pages.stats.instSubsShort')}` : '',
            docs: d ? t('pages.stats.more.docsSub', { n: fmtInt(d.documents.total), f: fmtInt(d.files.total) }) : '',
            inventories: d ? `${fmtInt(d.inventories.units)} ${t('pages.stats.positions.unit')}` : '',
            svod: t('pages.stats.more.svodSub'),
        };
        const row = (attr, ic, col, label, small, on) => `<button type="button" class="st-more-row" ${attr} aria-current="${on}"><span class="st-more-ic" style="background:${col}"><svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${ic}</svg></span>
      <span class="st-more-tx"><b>${esc(label)}</b>${small ? `<small>${esc(small)}</small>` : ''}</span><span class="sp-ch" aria-hidden="true"></span></button>`;
        const rows = TABS.filter((k) => !PHONE_TABS.includes(k) && !['estate', 'vehicle', 'mechanisms'].includes(k)).map((k) => row(`data-st-more-tab="${k}"`, ICONS[k], tone(TONE[k]), tabLabel(k), sub[k], state.tab === k));
        if (state.tab === 'svod' && svod)
            rows.push(row('data-st-more-map', ICONS.svod, tone('--tone-blue'), t('pages.stats.svod.map'), '', false));
        const menu = appMenuItem();
        rows.push(row('data-st-more-menu', `<path transform="scale(.6667)" d="${menu.icon}"/>`, tone('--tone-slate'), menu.label, '', false));
        const back = document.createElement('div');
        back.className = 'msheet-back';
        back.innerHTML = `<div class="msheet st-more-sheet" role="dialog" aria-modal="true" aria-label="${esc(t('pages.stats.more.title'))}">
      <div class="msheet-heading"><h2>${esc(t('pages.stats.more.title'))}</h2><button type="button" class="msheet-close" data-st-more-close>${esc(t('cards.phone.done'))}</button></div>
      <div class="msheet-body"><div class="st-more-list">${rows.join('')}</div></div></div>`;
        root.appendChild(back);
        const sheet = back.firstElementChild;
        let open = true;
        const gone = () => { unbind(); back.remove(); };
        const release = openLayer({ root: sheet, modal: true, kind: 'sheet', close: () => close(), initial: sheet, history: true });
        const close = (then) => {
            if (!open)
                return;
            open = false;
            release();
            sheetLeave(sheet, back, () => { gone(); then?.(); });
        };
        const unbind = bindSheetDrag({ sheet, back, onDismiss: () => { open = false; release(); }, onGone: gone });
        back.onpointerdown = (e) => { if (e.target === back)
            close(); };
        sheet.querySelector('[data-st-more-close]').onclick = () => close();
        sheet.querySelector('[data-st-more-menu]').onclick = () => close(openAppMenu);
        sheet.querySelectorAll('[data-st-more-tab]').forEach((btn) => { btn.onclick = () => close(() => selectTab(btn.dataset.stMoreTab)); });
        sheet.querySelector('[data-st-more-map]')?.addEventListener('click', () => close(() => scope.root.querySelector('[data-st-map]')?.click()));
    }
    scope.on('click', '[data-st-more]', () => openMore());
    scope.on('click', '[data-st-reload]', () => load());
    scope.on('click', '[data-st-stage]', (_, btn) => openStage(btn));
    scope.on('click', '[data-st-node]', (e, btn) => treeGo([...state.tree.path, Number(btn.dataset.stNode)]));
    scope.on('click', '[data-st-tree-all]', () => treeGo(state.tree.path, true));
    scope.on('click', '[data-st-crumb]', (e, btn) => treeGo(state.tree.path.slice(0, Number(btn.dataset.stCrumb))));
    scope.on('click', '[data-st-retry]', () => load());
    function focusPie(pie, k) {
        pie.classList.toggle('focus', k != null);
        pie.querySelectorAll('[data-k]').forEach((el) => el.classList.toggle('on', el.dataset.k === k));
        const n = pie.querySelector('.st-pie-n');
        const row = k != null ? pie.querySelector(`.st-row[data-k="${k}"]`) : null;
        n.textContent = row ? row.dataset.v : n.dataset.c;
    }
    scope.on('pointerover', '.st-pie [data-k]', (e, el) => focusPie(el.closest('.st-pie'), el.dataset.k));
    scope.on('pointerout', '.st-pie [data-k]', (e, el) => focusPie(el.closest('.st-pie'), null));
    scope.on('click', '[data-sp-open]', (e, btn) => svodPhone.toggleRow(btn));
    scope.on('click', '[data-sp-subs]', (e, btn) => { btn.closest('.sp-inside').innerHTML = svodPhone.openedHTML(`g:${btn.dataset.spSubs}`, true); });
    scope.on('click', '[data-sp-orgs]', (e, btn) => { btn.parentElement.innerHTML = svodPhone.groupsHTML(scope.root.querySelector('[data-sp-find]').value, true); });
    scope.on('input', '[data-sp-find]', (e, input) => { scope.root.querySelector('[data-sp-groups]').innerHTML = svodPhone.groupsHTML(input.value); });
    scope.on('click', '[data-st-sv]', (e, row) => svod.svodToggle(row));
    scope.on('input', '[data-st-sv-q]', (e, input) => { scope.root.querySelector('[data-st-sv-body]').innerHTML = svod.svodBodyHTML(input.value); });
    scope.on('click', '[data-st-show]', () => {
        if (state.data)
            openShow(state.data, { tabLabel, icons: { ...ICONS, structures: STRUCT_ICON, land: LAND_ICON }, tones: TONE, ...(state.tab === 'svod' && svod ? { list: svod.svodSlides(tabLabel('svod'), t('pages.stats.svod.groups'), tabLabel) } : {}) });
    });
    let closeRelief;
    scope.on('click', '[data-st-map]', () => {
        if (!svod)
            return;
        const classic = () => openSvodMap(svod.svodMapData(tabLabel), { ...ICONS, structures: STRUCT_ICON });
        if (getLocale() !== 'ru')
            return classic();
        closeRelief = svod.openRelief(svod.svodReliefData(tabLabel), classic);
    });
    async function poll() {
        if (document.hidden || !state.data)
            return;
        try {
            const next = await apiGet('/stats');
            const box = scope.root.querySelector('[data-st-feed]');
            const known = new Set(state.data.feed.map((e) => e.at + e.kind));
            const fresh = next.feed.filter((e) => !known.has(e.at + e.kind));
            state.data = next;
            if (box && fresh.length) {
                box.insertAdjacentHTML('afterbegin', fresh.map(phone() ? phoneEvent : feedItem).join(''));
                while (box.children.length > 12)
                    box.lastElementChild.remove();
            }
            const freshEl = scope.root.querySelector('[data-st-at]');
            if (freshEl)
                freshEl.textContent = freshText();
            box?.querySelectorAll('[data-at]').forEach((el) => { el.querySelector('.st-ev-ago').textContent = (phone() ? agoShort : ago)(el.dataset.at); });
        }
        catch { }
    }
    const pollId = setInterval(poll, 60000);
    let dead = false;
    window.addEventListener('resize', moveThumb);
    load();
    return {
        onRoute: () => { },
        destroy: () => { dead = true; closeRelief?.(); stopMotion(); stopLoader(); clearInterval(pollId); window.removeEventListener('resize', moveThumb); setCardTabs(null); },
        href: () => STATS_HREF,
    };
}
