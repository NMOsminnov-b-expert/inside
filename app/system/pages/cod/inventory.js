import { __css } from '../../env.js';
import { tableTools, bindTools, collectPages } from '../../kernel/tableTools.js';
import { bindTableFilters, hasFields, withoutField } from '../../kernel/tableFilters.js';
import { inventoryFields } from './inventoryModel.js';
await __css(new URL('./inventory.css', import.meta.url).href);
import { esc, isPhone } from '../../kernel/dom.js';
import { chipHTML } from '../../kernel/chip.js';
import { apiGet, listQuery } from '../../kernel/api.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { tableLayout, layoutColumns, layoutBoxAttrs, layoutColGroupHTML, bindTableLayout } from '../../kernel/columns.js';
import { pagerHTML, gridHeadHTML, bindListControls, loadPageSize, savePageSize, PAGE_SIZES } from '../../kernel/dataTable.js';
import { t as translate, pageText } from '../../localization/index.js';
import { fmtLocale as fmtNum, fmtMoney } from '../../kernel/fmt.js';
import { createSectionState, toggleFacet, facetsHeadHTML, facetOptionHTML, facetSectionHTML } from '../../kernel/facetsPanel.js';
import { emptyOptionHTML, isEmptyValue } from '../../kernel/emptyOption.js';
import { ALLOC, ALLOC_TONE, ALLOC_QUIET, STATUS_TONE, typeTone, shortWords, codeTitle, INV_STATUSES, GROUP_MODES, inventoryFilter, inventoryOrder, groupRows, flatten, toggleRows, checkState, rangeIds, summaryByCode, allocCounts, statusCounts, cardsOf, checksOf, NO_CODE, NO_STATUS, foldSame, } from './inventoryModel.js';
import { aggHTML, animateAgg } from './inventoryAgg.js';
import { bindUnresolved, pickSub, moveOwner, invalidateOwner } from './inventoryOwner.js';
import { openCreateCards, openAddToCard, allocate, makeKit, skipRows, resetRows } from './inventoryAlloc.js';
export const tx = (k, p) => translate(`pages.cod.inv.${k}`, p);
const SIZE_KEY = 'inside.cod.inventory.size';
const FOPEN_KEY = 'inside.cod.inventory.filters';
const readFOpen = () => { if (isPhone())
    return false; try {
    return localStorage.getItem(FOPEN_KEY) !== '0';
}
catch {
    return true;
} };
const MODE_KEY = 'inside.cod.inventory.mode';
const readMode = () => { try {
    const v = localStorage.getItem(MODE_KEY);
    return GROUP_MODES.includes(v) ? v : 'inst';
}
catch {
    return 'inst';
} };
const STATUS_OFF = ['Вне ТЗ'];
const sections = createSectionState('inventory');
const inv = {
    node: null, scope: 'own', view: null, viewPicked: false, mode: readMode(), fOpen: readFOpen(), page: 1, size: loadPageSize(SIZE_KEY, 50),
    sort: null, f: { q: '', code: '', statusOff: [...STATUS_OFF], alloc: '', card: '', inst: '', checks: '' },
    collapsed: new Set(), sel: new Set(), rows: new Map(), anchor: null,
};
const cache = new Map();
const totalOf = (d) => d?.metadata?.pagination?.total_count ?? d?.total_count ?? (d?.items || []).length;
const SPLIT_STEP = 100;
function resetFor(nodeId) {
    if (inv.node === nodeId)
        return;
    Object.assign(inv, { node: nodeId, scope: 'own', depth: 0, mode: readMode(), page: 1, f: { q: '', code: '', statusOff: [...STATUS_OFF], alloc: '', card: '', inst: '', checks: '' }, sel: new Set(), rows: new Map(), anchor: null, collapsed: new Set(), splitTop: SPLIT_STEP, splitShut: new Set() });
}
function presetFilter(nodeId, patch, scope) {
    resetFor(nodeId);
    Object.assign(inv.f, patch);
    if (scope)
        inv.scope = scope;
    inv.view = scope === 'tree' ? 'agg' : 'table';
    inv.viewPicked = true;
    inv.page = 1;
}
export const invalidate = () => cache.clear();
const base = (id, scope) => `/cod/nodes/${id}/inventory${scope === 'tree' ? '/tree' : ''}`;
function load(url, repaint) {
    let s = cache.get(url);
    if (s)
        return s;
    s = { data: null, error: null };
    cache.set(url, s);
    apiGet(url).then((d) => { s.data = d || {}; }).catch((e) => { s.error = e; }).finally(() => repaint());
    return s;
}
export const summaryOf = (id, scope, repaint) => load(`${base(id, scope)}/summary`, repaint);
const depthIds = (ctx) => (inv.depth === 'all' || !inv.depth ? null : [ctx.nodeId, ...(ctx.levels || []).filter((l) => l.depth <= inv.depth).map((l) => l.nodeId)]);
function inventoryQuery(ctx) {
    const ids = ctx && depthIds(ctx);
    return { filter: [inventoryFilter(inv.f), ids ? `cod_node_id in (${ids.join(',')})` : ''].filter(Boolean).map((x) => `(${x})`).join(' and '), orderBy: inventoryOrder(inv.mode, inv.sort) };
}
function pageOf(id, repaint, ctx) {
    const q = listQuery({ ...inventoryQuery(ctx), top: inv.size, skip: (inv.page - 1) * inv.size });
    return load(`${base(id, inv.scope)}?${q}`, repaint);
}
const codeLabel = (code) => (code ? codeTitle(code) : tx('noCode'));
const pill = (text, tone, title, quiet) => chipHTML(text, { tone, title: title || undefined, ring: !!quiet });
const allocChip = (r) => {
    const a = r.alloc || 'no';
    const chip = pill(tx(`alloc.${a}`), ALLOC_TONE[a] || 'slate', '', ALLOC_QUIET.has(a));
    const card = r.card_id ? ` <button type="button" class="cod-link inv-card-link" data-inv-card="${r.card_id}" title="${esc(r.card_title || '')}">${esc(r.card_title || `№ ${r.card_id}`)}</button>` : '';
    return `<span class="inv-alloc">${chip}${card}</span>`;
};
const head = (k) => ({ label: tx(`col.${k}`), html: esc(tx(`colShort.${k}`)) });
const invLayout = () => tableLayout(`inside.cod.inventory.columns.v2${inv.hasKids ? '' : '.own'}`, [
    { key: 'check', label: '', fixed: true, width: 40 },
    { key: 'name', label: tx('col.name'), sort: 'name', width: 0, minWidth: 240, pinned: true },
    { key: 'type', ...head('type'), sort: 'object_type', width: 170, minWidth: 100 },
    { key: 'inv_no', ...head('invNo'), sort: 'inv_no', width: 110, minWidth: 70 },
    ...(inv.hasKids ? [{ key: 'src', ...head('src'), sort: 'institution_name', width: 220, minWidth: 120 }] : []),
    { key: 'qty', ...head('qty'), sort: 'qty', num: true, width: 70, minWidth: 56 },
    { key: 'cost_initial', ...head('costInitial'), sort: 'cost_initial', num: true, width: 130, minWidth: 100 },
    { key: 'cost_balance', ...head('costBalance'), sort: 'cost_balance', num: true, width: 130, minWidth: 100 },
    { key: 'inv_status', ...head('invStatus'), sort: 'inv_status', width: 140, minWidth: 90 },
    { key: 'alloc', ...head('alloc'), sort: 'alloc', width: 220, minWidth: 120 },
], { selectable: true });
const CHECKS = new Set(['cost_negative', 'cost_high', 'cost_low', 'sub_unknown']);
const srcLine = (r) => `<span class="muted inv-src">${esc([r.sheet, r.source_row ? tx('srcRow', { n: r.source_row }) : ''].filter(Boolean).join(' · '))}</span>`;
const cellOf = (r) => ({
    check: `<input type="checkbox" data-inv-row="${r.id}" ${inv.sel.has(String(r.id)) ? 'checked' : ''} aria-label="${esc(r.name)}">`,
    name: `<span class="ell" title="${esc(r.name)}">${esc(r.name)}</span>${inv.hasKids ? '' : srcLine(r)}${checksOf(r).map((c) => ` ${chipHTML(CHECKS.has(c.code) ? tx(`chk.${c.code}`) : tx('check'), { tone: c.code === 'sub_unknown' ? 'amber' : 'rose', title: c.text || undefined })}`).join('')}`,
    type: r.object_type ? pill(shortWords(r.object_type), typeTone(r.object_type), r.object_type) : '<span class="muted">—</span>',
    inv_no: r.inv_no ? `<span class="mono">${esc(r.inv_no)}</span>` : '<span class="muted">—</span>',
    src: `<span class="ell">${esc(r.institution_name || '')}</span>${srcLine(r)}`,
    qty: fmtNum(r.qty, 3), cost_initial: fmtMoney(r.cost_initial), cost_balance: fmtMoney(r.cost_balance),
    inv_status: r.inv_status ? pill(r.inv_status === 'Основной список' ? tx('st.main') : r.inv_status, STATUS_TONE[r.inv_status] || 'slate', r.inv_status) : '<span class="muted">—</span>',
    alloc: allocChip(r) + (r.skip_reason ? `<span class="muted inv-src">${esc(r.skip_reason)}</span>` : '')
        + (inv.scope === 'tree' && r.cod_node_id && r.cod_node_id !== inv.node ? `<button type="button" class="cod-link inv-at-sub" data-inv-at-sub="${r.cod_node_id}">${esc(tx('atSub'))}</button>` : ''),
});
const groupTitle = (g, mode = inv.mode) => {
    if (mode === 'alloc' && g.level === 0)
        return tx(`alloc.${g.label || 'no'}`);
    if ((mode === 'inst' && g.level === 1) || (mode === 'type' && g.level === 0) || (mode === 'alloc' && g.level === 1)) {
        return codeLabel(g.label);
    }
    return g.label || tx(mode === 'type' ? 'noType' : 'noInst');
};
function groupTotal(g, sum) {
    const totals = sum?.data?.totals;
    if (!totals || (inv.depth && inv.depth !== 'all') || inv.f.q || hasFields(inv.f.fields) || inv.f.statusOff.length || inv.f.card || inv.f.inst || inv.f.checks)
        return g;
    const [a, b] = g.key.split('|');
    const pick = (fn) => { const list = totals.filter(fn); return list.length ? { count: list.reduce((x, t) => x + (+t.rows || 0), 0), cost: list.filter((t) => t.alloc !== 'chk').reduce((x, t) => x + (+t.cost || 0), 0) } : null; };
    const code = (t, c) => String(t.account_code || '') === c;
    const alloc = (t) => !inv.f.alloc || t.alloc === inv.f.alloc;
    const codeF = (t) => !inv.f.code || (inv.f.code === NO_CODE ? !t.account_code : String(t.account_code || '') === inv.f.code);
    let r = null;
    if (inv.mode === 'type' && g.level === 0)
        r = pick((t) => code(t, a) && alloc(t));
    else if (inv.mode === 'alloc' && g.level === 0)
        r = pick((t) => t.alloc === a && codeF(t));
    else if (inv.mode === 'alloc' && g.level === 1)
        r = pick((t) => t.alloc === a && code(t, b));
    else if (inv.mode === 'inst' && g.level === 0 && inv.scope === 'own')
        r = pick((t) => alloc(t) && codeF(t));
    else if (inv.mode === 'inst' && g.level === 1 && inv.scope === 'own')
        r = pick((t) => code(t, b) && alloc(t));
    else if (inv.mode === 'inst' && g.level === 0 && !inv.f.alloc && !inv.f.code) {
        const k = (sum.data.children || []).find((c) => String(c.institution_id) === a);
        if (k)
            r = { count: +k.rows || 0, cost: +k.cost || 0 };
    }
    return r ? { ...g, ...r } : g;
}
function groupRowHTML(g, span, sum) {
    const ids = g.rows.map((r) => String(r.id));
    const st = checkState(ids, inv.sel);
    const open = !inv.collapsed.has(g.key);
    const t = groupTotal(g, sum);
    return `<tr class="inv-g inv-g${g.level}" data-inv-gkey="${esc(g.key)}"><td colspan="${span}"><div class="inv-g-in">
    <button type="button" class="cod-caret${open ? ' open' : ''}" data-inv-fold="${esc(g.key)}" aria-expanded="${open}" aria-label="${esc(groupTitle(g))}"></button>
    <input type="checkbox" data-inv-group="${esc(g.key)}" ${st.checked ? 'checked' : ''} ${st.indeterminate ? 'data-indet' : ''} aria-label="${esc(tx('pickGroup'))}">
    <b class="ell">${esc(g.title || groupTitle(g))}</b><span class="muted">${esc(tx('groupSum', { n: fmtNum(t.count), cost: fmtMoney(t.cost) }))}</span></div></td></tr>`;
}
const FILTER_KEYS = ['inst', 'code', 'card', 'alloc', 'checks'];
function facetsPanelHTML(ctx, sum) {
    const f = inv.f;
    const kids = sum.data?.children || [];
    const counts = allocCounts(sum.data?.totals);
    const sec = (key, label, items) => facetSectionHTML({ key, label, open: sections.isOpen(key, 0, key === 'status' ? String(f.statusOff) !== String(STATUS_OFF) : !!f[key]), selected: f[key] ? 1 : 0, toggleAttr: 'data-inv-fsec',
        body: items.map(([v, l, n], i) => {
            const on = key === 'status' ? !f.statusOff.includes(v) : String(f[key]) === String(v);
            return isEmptyValue(v) ? emptyOptionHTML({ attr: `data-inv-opt="${key}" value`, on, count: n ?? null, sep: i === 0 && items.length > 1 })
                : facetOptionHTML({ attr: `data-inv-opt="${key}" value`, value: v, label: l, on, count: n ?? null });
        }).join('') });
    const stc = statusCounts(sum.data?.totals);
    const parts = [
        inv.scope === 'tree' && kids.length ? sec('inst', tx('col.inst'), [[ctx.institutionId, tx('onlyOwn')], ...kids.filter((k) => k.institution_id).map((k) => [k.institution_id, k.institution_name, fmtNum(k.rows)])]) : '',
        sec('code', tx('col.code'), summaryByCode(sum.data?.totals).map((c) => [c.code || NO_CODE, codeLabel(c.code), fmtNum(c.rows)])),
        sec('alloc', tx('col.alloc'), ALLOC.filter((a) => counts[a] || f.alloc === a).map((a) => [a, tx(`alloc.${a}`), fmtNum(counts[a])])),
        sec('status', tx('col.invStatus'), [...(stc[NO_STATUS] || f.statusOff.includes(NO_STATUS) ? [[NO_STATUS, '', fmtNum(stc[NO_STATUS] || 0)]] : []),
            ...INV_STATUSES.map((x) => [x, x, fmtNum(stc[x] || 0)])]),
        sec('card', tx('col.card'), [['none', tx('card.none')], ['some', tx('card.some')]]),
        sec('checks', tx('chk.title'), [['1', tx('chk.filter')]]),
    ].join('');
    return `<button type="button" class="reg-facets-tab" data-inv-facets aria-controls="inv-filters" aria-expanded="${inv.fOpen}" title="${esc(translate(inv.fOpen ? 'pages.hide.filters' : 'pages.show.filters'))}">
      <span class="reg-facets-tab-arrow ${inv.fOpen ? '' : 'closed'}">◂</span><span class="reg-facets-tab-label">${pageText('pages.filters')}</span></button>
    <aside id="inv-filters" class="reg-facets-wrap ${inv.fOpen ? '' : 'closed'}" data-inv-facets-wrap>
      <div class="reg-facets" ${isPhone() ? `role="dialog" aria-modal="true" aria-label="${esc(pageText('pages.filters'))}"` : ''}>
        <div class="reg-mobile-filter-head"><b>${pageText('pages.filters')}</b><button class="btn btn-ghost" data-inv-facets-close>${pageText('pages.done')}</button></div>
        ${facetsHeadHTML({ resetAttr: 'data-inv-reset', disabled: !hasFields(f.fields) && !FILTER_KEYS.some((k) => f[k]) && String(f.statusOff) === String(STATUS_OFF) })}${parts}
      </div></aside>`;
}
const VIEW_ICONS = {
    table: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="2.4" rx="1"/><rect x="1.5" y="6.8" width="13" height="2.4" rx="1"/><rect x="1.5" y="11.1" width="13" height="2.4" rx="1"/></svg>',
    agg: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="9" height="2.6" rx="1"/><rect x="1.5" y="6.7" width="13" height="2.6" rx="1"/><rect x="1.5" y="10.9" width="6" height="2.6" rx="1"/></svg>',
    all: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="13" height="2.4" rx="1"/><rect x="1.5" y="6.8" width="13" height="2.4" rx="1"/><rect x="1.5" y="11.1" width="13" height="2.4" rx="1"/></svg>',
    split: '<svg viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="2.5" width="5.6" height="11" rx="1.2"/><rect x="8.9" y="2.5" width="5.6" height="11" rx="1.2"/></svg>',
};
function toolbarHTML(ctx, sum, total) {
    const f = inv.f;
    const kids = sum.data?.children || [];
    const insts = [[ctx.institutionId, tx('onlyOwn')], ...kids.filter((k) => k.institution_id).map((k) => [k.institution_id, k.institution_name])];
    const chipText = (k) => {
        if (k === 'checks')
            return tx('chk.filter');
        if (k === 'alloc')
            return tx(`alloc.${f.alloc}`);
        if (k === 'card')
            return tx(`card.${f.card}`);
        if (k === 'code')
            return f.code === NO_CODE ? tx('noCode') : codeLabel(f.code);
        if (k === 'inst')
            return (insts.find(([v]) => String(v) === String(f.inst)) || [null, f.inst])[1];
        return f[k];
    };
    const on = FILTER_KEYS.filter((k) => f[k]);
    const chips = on.length ? `<div class="inv-chips">${on.map((k) => `<span class="inv-fchip">${esc(chipText(k))}<button type="button" data-inv-unf="${k}" aria-label="${esc(tx('reset'))}">×</button></span>`).join('')}</div>` : '';
    const group = inv.view === 'table' ? `<select class="select inv-gsel" data-inv-groupby aria-label="${esc(tx('groupBy'))}" title="${esc(tx('groupBy'))}">${GROUP_MODES.filter((m) => m !== 'alloc' && (m !== 'inst' || inv.depth)).map((m) => `<option value="${m}" ${inv.mode === m ? 'selected' : ''}>${esc(tx('groupsOpt', { mode: tx(`mode.${m}`) }))}</option>`).join('')}</select>` : '';
    const view = viewSwitchHTML();
    const maxDepth = Math.max(0, ...(ctx.levels || []).map((l) => l.depth));
    const depth = maxDepth && inv.view === 'table' ? `<select class="select inv-gsel" data-inv-depth aria-label="${esc(tx('depth.label'))}" title="${esc(tx('depth.label'))}">${[0, ...Array.from({ length: maxDepth - 1 }, (_, i) => i + 1), 'all'].map((d) => `<option value="${d}" ${String(inv.depth) === String(d) ? 'selected' : ''}>${esc(d === 0 ? tx('depth.own') : d === 'all' ? tx('depth.all') : tx('depth.n', { n: d }))}</option>`).join('')}</select>` : '';
    return `<div class="inv-bar">
    <div class="search-box inv-q-box"><input class="input inv-q" type="search" data-inv-q value="${esc(f.q)}" placeholder="${esc(tx('search'))}" aria-label="${esc(tx('search'))}"></div>
    <b class="inv-count">${esc(tx('count', { n: fmtNum(total ?? 0) }))}</b>
    <span class="inv-bar-end">${depth}${group}${inv.view === 'table' ? tableTools() : ''}${view}</span>
  </div>${chips}`;
}
const subsLabel = (ctx, sum) => tx('agg.counts', { d: fmtNum(sum?.data?.children_direct ?? (ctx.kids || []).length), t: fmtNum(sum?.data?.children_total ?? ctx.subsCount ?? 0) });
function viewSwitchHTML() {
    const list = ['agg', 'table', 'split'];
    return `<span class="vsw inv-vsw" role="group" aria-label="${esc(tx('view.label'))}">${list.map((v) => `<button type="button" class="vsw-btn ${inv.view === v ? 'on' : ''}" data-inv-view="${v}" aria-pressed="${inv.view === v}" title="${esc(tx(`view.${v}`))}" aria-label="${esc(tx(`view.${v}`))}">${VIEW_ICONS[v]}</button>`).join('')}</span>`;
}
function actionsHTML(readOnly) {
    const n = inv.sel.size;
    if (!n)
        return '';
    const b = (k, cls = 'btn-ghost') => `<button type="button" class="btn ${cls} btn-sm" data-inv-act="${k}" ${readOnly ? 'disabled' : ''}>${esc(tx(`act.${k}`))}</button>`;
    if (inv.hasKids && picked().length && picked().every((r) => r.cod_node_id === inv.node)) {
        return `<div class="inv-acts" role="toolbar"><b>${esc(tx('picked', { n }))}</b><button type="button" class="btn btn-primary btn-sm" data-inv-act="owner">${esc(tx('unres.pick'))}</button><button type="button" class="btn btn-ghost btn-sm" data-inv-clear>${esc(tx('clear'))}</button></div>`;
    }
    return `<div class="inv-acts" role="toolbar"><b>${esc(tx('picked', { n }))}</b>${b('card', 'btn-primary')}${b('add')}${b('kit')}${b('skip')}${b('reset')}${picked().some((r) => r.alloc === 'chk') ? b('check') : ''}
    <button type="button" class="btn btn-ghost btn-sm" data-inv-clear>${esc(tx('clear'))}</button>
    ${readOnly ? `<span class="muted">${esc(tx('readOnly'))}</span>` : ''}</div>`;
}
function tableHTML(ctx, s, sum) {
    const items = s.data.items || [];
    items.forEach((r) => inv.rows.set(String(r.id), r));
    const total = totalOf(s.data);
    if (!items.length) {
        const filtered = Object.values(inv.f).some(Boolean);
        return `<div class="iempty"><b>${esc(tx(filtered ? 'emptyFiltered' : 'empty'))}</b><span>${esc(tx(filtered ? 'emptyFilteredHint' : 'emptyHint'))}</span></div>`;
    }
    const lay = invLayout();
    const cols = layoutColumns(lay);
    const groups = groupRows(items, inv.mode);
    const flat = flatten(groups, inv.collapsed);
    const single = new Set(groups.filter((g) => g.kids.length === 1).map((g) => g.kids[0].key));
    const head = gridHeadHTML(cols.map((c) => (c.key === 'check' ? { ...c, html: `<input type="checkbox" data-inv-page aria-label="${esc(tx('pickPage'))}" title="${esc(tx('pickHint'))}">` } : c)), inv.sort, { resizable: true });
    const body = flat.map((x, i) => {
        if (x.group) {
            if (x.group.level === 0 && x.group.kids.length === 1)
                return groupRowHTML({ ...x.group, title: `${groupTitle(x.group)} · ${groupTitle(x.group.kids[0])}` }, cols.length, sum);
            if (x.group.level === 1 && single.has(x.group.key))
                return '';
            return groupRowHTML(x.group, cols.length, sum);
        }
        const r = x.row;
        const v = cellOf(r);
        return `<tr data-inv-tr="${r.id}" class="${inv.sel.has(String(r.id)) ? 'sel' : ''}${i % 2 ? ' odd' : ''}">${cols.map((c) => `<td class="${c.num ? 'num' : ''} inv-c-${c.key}">${v[c.key]}</td>`).join('')}</tr>`;
    }).join('');
    const sumCost = items.filter((r) => r.alloc !== 'chk').reduce((a, r) => a + (+r.cost_initial || 0), 0);
    const sumBal = items.filter((r) => r.alloc !== 'chk').reduce((a, r) => a + (+r.cost_balance || 0), 0);
    const foot = `<tr class="cod-tbl-sum">${cols.map((c) => `<td class="${c.num ? 'num' : ''}">${c.key === 'name' ? `<b>${esc(tx('pageSum', { n: items.length }))}</b>` : c.key === 'cost_initial' ? `<b>${fmtMoney(sumCost)}</b>` : c.key === 'cost_balance' ? `<b>${fmtMoney(sumBal)}</b>` : ''}</td>`).join('')}</tr>`;
    return `<div class="cod-tbl-scroll dtbl-plate inv-scroll" data-inv-tbl ${layoutBoxAttrs(lay)}><table class="itbl dtbl-grid inv-tbl" data-layout>${layoutColGroupHTML(lay)}${head}<tbody>${body}${foot}</tbody></table></div>
    <div class="dtbl-foot" data-inv-pager><span class="muted">${esc(tx('checkNote'))}</span>${pagerHTML({ page: inv.page, pageSize: inv.size, total, sizes: PAGE_SIZES })}</div>`;
}
function splitHTML(ctx) {
    const filter = inventoryFilter({ ...inv.f, alloc: 'no', card: '' });
    const batches = Array.from({ length: Math.max(1, Math.round((inv.splitTop || SPLIT_STEP) / SPLIT_STEP)) }, (_, i) => load(`${base(ctx.nodeId, 'own')}?${listQuery({ filter, orderBy: inventoryOrder('type', null), top: SPLIT_STEP, skip: i * SPLIT_STEP })}`, ctx.repaint));
    const left = batches[0];
    const right = cardsLoad(ctx.nodeId, ctx.repaint);
    const failed = batches.find((x) => x.error);
    if (failed || right.error)
        return loadErrorHTML((failed || right).error, { retryAttr: 'data-inv-retry' });
    if (!left.data || !right.data)
        return skeletonHTML({ key: 'inv-split', cols: 2, rows: 8 });
    inv.splitBusy = batches.some((x) => !x.data);
    const leftData = { ...left.data, items: batches.filter((x) => x.data).flatMap((x) => x.data.items || []) };
    const rows = leftData.items || [];
    rows.forEach((r) => inv.rows.set(String(r.id), r));
    const cards = cardList(right.data);
    const byType = groupRows(rows, 'type');
    const line = (p) => {
        const ids = p.ids.join(',');
        const st = checkState(p.ids, inv.sel);
        return `<li class="inv-dr${st.checked ? ' sel' : ''}" draggable="true" data-inv-drag="${ids}"><input type="checkbox" data-inv-pack="${ids}" ${st.checked ? 'checked' : ''} ${st.indeterminate ? 'data-indet' : ''} aria-label="${esc(p.name)}"><span class="ell">${esc(p.name)}${p.ids.length > 1 ? ` <b class="inv-dr-n">×${p.ids.length}</b>` : ''}</span><span class="muted num" title="${esc(tx('split.costHint'))}">${esc(tx('split.cost', { cost: fmtMoney(p.cost) }))}</span></li>`;
    };
    const fold = (key, head, body, cls) => {
        const open = !inv.splitShut.has(key);
        return `<div class="inv-fold ${cls}${open ? ' open' : ''}" data-inv-fold-box="${esc(key)}"><button type="button" class="inv-fold-h" data-inv-sfold="${esc(key)}" aria-expanded="${open}"><span class="cod-caret${open ? ' open' : ''}" aria-hidden="true"></span>${head}</button><div class="inv-fold-b"><div>${body}</div></div></div>`;
    };
    const total = totalOf(leftData);
    const more = rows.length < total ? `<div class="inv-more muted" data-inv-more>${esc(tx('split.more', { n: rows.length, total }))}</div>` : '';
    const leftHTML = rows.length ? byType.map((g) => fold(g.key, `<b class="ell">${esc(groupTitle(g, 'type'))}</b> <span class="muted">${g.count}</span>`, g.kids.map((k) => fold(k.key, `<span class="ell">${esc(groupTitle(k, 'type'))}</span> <span class="muted">${k.count}</span>`, `<ul>${foldSame(k.rows).map(line).join('')}</ul>`, 'inv-dg-k')).join(''), 'inv-dg')).join('') + more
        : `<div class="iempty"><b>${esc(tx('split.allDone'))}</b></div>`;
    const target = (id, title, sub) => `<li class="inv-drop" data-inv-drop="${id}" tabindex="0"><b class="ell">${esc(title)}</b><span class="muted">${esc(sub)}</span>${id !== 'new' ? `<button type="button" class="cod-link inv-drop-open" data-inv-card="${id}">${esc(tx('split.openCard'))}</button>` : ''}</li>`;
    const moveTo = inv.sel.size ? `<div class="inv-move"><select class="select" data-inv-moveto aria-label="${esc(tx('split.moveTo'))}"><option value="new">${esc(tx('split.newCard'))}</option>${cards.map((c) => `<option value="${c.id}">${esc(c.title)}</option>`).join('')}</select><button type="button" class="btn btn-primary btn-sm" data-inv-move ${ctx.readOnly ? 'disabled' : ''}>${esc(tx('split.move', { n: inv.sel.size }))}</button></div>` : '';
    return `<div class="inv-split">
    <section class="inv-col"><div class="inv-col-h"><b>${esc(tx('split.left'))}</b><span class="muted">${esc(tx('split.leftHint', { n: total }))}</span></div><div class="inv-col-b">${leftHTML}</div></section>
    <section class="inv-col"><div class="inv-col-h"><b>${esc(tx('split.right'))}</b><span class="muted">${esc(tx('split.rightHint'))}</span></div>${moveTo}
      <ul class="inv-col-b inv-drops">${target('new', `+ ${tx('split.newCard')}`, tx('split.newHint'))}${cards.map((c) => target(c.id, c.title, tx('split.units', { n: c.rows }))).join('')}</ul></section></div>`;
}
export function inventoryTabHTML(ctx) {
    resetFor(ctx.nodeId);
    inv.hasKids = !!ctx.hasKids;
    inv.repaint = ctx.repaint;
    if (inv.mode === 'alloc')
        inv.mode = 'type';
    if (!ctx.nodeId)
        return `<div class="iempty"><b>${esc(tx('noNode'))}</b><span>${esc(tx('noNodeHint'))}</span></div>`;
    if (!inv.viewPicked || !['agg', 'table', 'split'].includes(inv.view))
        inv.view = ctx.hasKids ? 'agg' : 'table';
    if (inv.view === 'agg') {
        const tree = summaryOf(ctx.nodeId, 'tree', ctx.repaint);
        const own = summaryOf(ctx.nodeId, 'own', ctx.repaint);
        const total = tree.data ? (tree.data.totals || []).reduce((a, t) => a + (+t.rows || 0), 0) : 0;
        const subs = ctx.hasKids ? `<span class="muted inv-scope">${esc(subsLabel(ctx, tree))}</span>` : '';
        return `<div class="inv" data-inv><div class="inv-bar inv-agg-bar"><b class="inv-count">${esc(tx('count', { n: fmtNum(total) }))}</b>
      <span class="inv-bar-end">${subs}${viewSwitchHTML()}</span></div>
      ${aggHTML({ ...ctx, tree, own, codeLabel, state: inv })}</div>`;
    }
    const maxDepth = Math.max(0, ...(ctx.levels || []).map((l) => l.depth));
    if (inv.depth !== 'all' && inv.depth > maxDepth)
        inv.depth = maxDepth ? 'all' : 0;
    if (inv.depth === maxDepth && maxDepth)
        inv.depth = 'all';
    inv.scope = inv.depth ? 'tree' : 'own';
    if (inv.mode === 'inst' && !inv.depth)
        inv.mode = 'type';
    const sum = summaryOf(ctx.nodeId, inv.scope, ctx.repaint);
    const readOnly = ctx.readOnly || inv.scope === 'tree';
    let body;
    let page = null;
    if (inv.view === 'split')
        body = splitHTML({ ...ctx, readOnly });
    else {
        const s = pageOf(ctx.nodeId, ctx.repaint, ctx);
        page = s;
        body = s.error ? loadErrorHTML(s.error, { retryAttr: 'data-inv-retry' }) : !s.data ? skeletonHTML({ key: 'inv-table', cols: 8, rows: 10 }) : tableHTML(ctx, s, sum);
    }
    const total = page ? (page.data ? totalOf(page.data) : null)
        : sum.data ? (sum.data.totals || []).reduce((a, t) => a + (+t.rows || 0), 0) : null;
    const intro = inv.scope === 'tree' ? `<div class="ihint inv-tree-hint">${esc(tx('treeHint'))}</div>` : '';
    return `<div class="inv" data-inv><div class="reg-main inv-main">${facetsPanelHTML(ctx, sum)}<section class="reg-body inv-body">${toolbarHTML(ctx, sum, total)}${intro}${actionsHTML(readOnly)}${body}</section></div></div>`;
}
const picked = () => [...inv.sel].map((id) => inv.rows.get(id)).filter(Boolean);
export function bindInventory(root, ctx) {
    const box = root.querySelector('[data-inv]');
    if (!box)
        return;
    const $ = (q) => box.querySelector(q);
    const $$ = (q) => [...box.querySelectorAll(q)];
    const again = (fn) => (...a) => { fn(...a); ctx.repaint(); };
    const refetch = () => { inv.page = 1; ctx.repaint(); };
    const values = { ...inv.f.fields };
    const defs = { ...inventoryFields };
    for (const [col, facet] of [['alloc', 'alloc'], ['inv_status', 'status']]) {
        const options = $$('[data-inv-opt="' + facet + '"]').map(el => ({ value: el.value, label: el.closest('label')?.querySelector('.reg-facet-l')?.textContent || el.value }));
        defs[col] = { kind: 'list', options, single: facet === 'alloc' };
        if (facet === 'alloc' && inv.f.alloc)
            values.alloc = [inv.f.alloc];
        if (facet === 'status' && inv.f.statusOff.length)
            values.inv_status = options.filter(x => !inv.f.statusOff.includes(x.value)).map(x => x.value);
    }
    bindTableFilters(box, { id: 'inventory', badge: { inst: inv.f.inst && 'Учреждение', code: inv.f.code && 'Код счёта', card: inv.f.card && 'Карточка', checks: inv.f.checks && 'Проверки', inv_status: inv.f.statusOff.length ? 'Статус' : null }, rail: $('.reg-facets'), headers: $$('.inv-tbl th[data-col]'), cols: layoutColumns(invLayout()), defs, values,
        groups: [[translate('mobile.kind.title'), 'name type inv_no'], [translate('pages.affiliation'), 'inst src card alloc status checks'], [translate('pages.ft.g.account'), 'code qty cost_initial cost_balance']],
        change: (_, key, v) => {
            if (key === 'alloc')
                inv.f.alloc = v?.[0] || '';
            else if (key === 'inv_status')
                inv.f.statusOff = v ? defs.inv_status.options.filter(x => !v.includes(x.value)).map(x => x.value) : [];
            else
                inv.f.fields = withoutField(inv.f.fields, key, v);
            refetch();
        } });
    const gb = $('[data-inv-groupby]');
    if (gb)
        gb.onchange = again(() => { inv.mode = gb.value; inv.page = 1; inv.collapsed = new Set(); try {
            localStorage.setItem(MODE_KEY, inv.mode);
        }
        catch { } });
    const ftab = $('[data-inv-facets]');
    const fwrap = $('[data-inv-facets-wrap]');
    const setOpen = (open) => {
        inv.fOpen = open;
        if (!isPhone())
            try {
                localStorage.setItem(FOPEN_KEY, open ? '1' : '0');
            }
            catch { }
        fwrap?.classList.toggle('closed', !open);
        if (!ftab)
            return;
        ftab.setAttribute('aria-expanded', String(open));
        ftab.title = translate(open ? 'pages.hide.filters' : 'pages.show.filters');
        ftab.querySelector('.reg-facets-tab-arrow')?.classList.toggle('closed', !open);
    };
    if (ftab)
        ftab.onclick = () => setOpen(!inv.fOpen);
    const fclose = $('[data-inv-facets-close]');
    if (fclose)
        fclose.onclick = () => setOpen(false);
    if (fwrap)
        fwrap.onclick = (e) => { if (e.target === fwrap && isPhone())
            setOpen(false); };
    $$('[data-inv-fsec]').forEach((b) => { b.onclick = () => { sections.toggle(b.dataset.invFsec, !toggleFacet(b)); }; });
    $$('[data-inv-opt]').forEach((c) => {
        c.onchange = () => {
            const k = c.dataset.invOpt;
            if (k === 'status')
                inv.f.statusOff = c.checked ? inv.f.statusOff.filter((x) => x !== c.value) : [...inv.f.statusOff, c.value];
            else
                inv.f[k] = c.checked ? c.value : '';
            refetch();
        };
    });
    $$('[data-inv-crumb]').forEach((b) => { b.onclick = () => ctx.openNodeAt(+b.dataset.invCrumb, 'inventory'); });
    $$('[data-inv-kid]').forEach((tr) => {
        const open = () => ctx.openNodeAt(+tr.dataset.invKid, 'inventory');
        tr.onclick = open;
        tr.onkeydown = (e) => { if (e.key === 'Enter')
            open(); };
    });
    $$('[data-inv-unres-toggle]').forEach((b) => { b.onclick = again(() => { inv.unresOpen = !inv.unresOpen; }); });
    if ($('.inv-agg'))
        animateAgg(box, inv.repaint);
    bindUnresolved(box, { ...ctx, state: inv }, () => { invalidate(); invalidateOwner(); ctx.afterAllocate(); });
    const st = $('[data-inv-scope-toggle]');
    if (st)
        st.onclick = again(() => { inv.scope = inv.scope === 'tree' ? 'own' : 'tree'; inv.f.inst = ''; inv.page = 1; inv.sel = new Set(); });
    $$('[data-inv-unf]').forEach((b) => { b.onclick = () => { inv.f[b.dataset.invUnf] = ''; refetch(); }; });
    const dp = $('[data-inv-depth]');
    if (dp)
        dp.onchange = again(() => { inv.depth = dp.value === 'all' ? 'all' : +dp.value; inv.page = 1; inv.sel = new Set(); inv.mode = inv.depth ? 'inst' : 'type'; });
    $$('[data-inv-view]').forEach((b) => { b.onclick = again(() => { inv.view = b.dataset.invView; inv.viewPicked = true; }); });
    const q = $('[data-inv-q]');
    if (q) {
        let timer = 0;
        q.oninput = () => { clearTimeout(timer); timer = setTimeout(() => { inv.f.q = q.value; inv.page = 1; ctx.repaintKeep(); }, 350); };
    }
    const reset = $('[data-inv-reset]');
    if (reset)
        reset.onclick = () => { inv.f = { q: '', code: '', statusOff: [...STATUS_OFF], alloc: '', card: '', inst: '', checks: '' }; refetch(); };
    $$('[data-inv-retry]').forEach((b) => { b.onclick = () => { invalidate(); ctx.repaint(); }; });
    $$('[data-inv-fold]').forEach((b) => { b.onclick = again(() => { const k = b.dataset.invFold; if (inv.collapsed.has(k))
        inv.collapsed.delete(k);
    else
        inv.collapsed.add(k); }); });
    $$('[data-inv-at-sub]').forEach((b) => {
        b.onclick = (e) => {
            e.stopPropagation();
            const id = +b.dataset.invAtSub;
            const f = { ...inv.f, inst: '' };
            presetFilter(id, f, 'own');
            ctx.openNodeAt(id, 'inventory');
        };
    });
    $$('[data-inv-card]').forEach((b) => { b.onclick = (e) => { e.stopPropagation(); ctx.openCard(+b.dataset.invCard); }; });
    const order = $$('[data-inv-row]').map((c) => c.dataset.invRow);
    $$('[data-inv-row]').forEach((c) => {
        c.onclick = (e) => {
            const id = c.dataset.invRow;
            const ids = e.shiftKey && inv.anchor ? rangeIds(order, inv.anchor, id) : [id];
            inv.sel = toggleRows(inv.sel, ids, c.checked);
            inv.anchor = id;
            ctx.repaint();
        };
    });
    $$('[data-inv-pack]').forEach((c) => {
        if (c.hasAttribute('data-indet'))
            c.indeterminate = true;
        c.onclick = again(() => { inv.sel = toggleRows(inv.sel, c.dataset.invPack.split(','), c.checked); });
    });
    const groupIds = (key) => order.filter((id) => { const r = inv.rows.get(id); return r && rowInGroup(r, key); });
    $$('[data-inv-group]').forEach((c) => {
        if (c.hasAttribute('data-indet'))
            c.indeterminate = true;
        c.onclick = again(() => { inv.sel = toggleRows(inv.sel, groupIds(c.dataset.invGroup), c.checked); });
    });
    const pageBox = $('[data-inv-page]');
    if (pageBox) {
        const st = checkState(order, inv.sel);
        pageBox.checked = st.checked;
        pageBox.indeterminate = st.indeterminate;
        pageBox.onclick = again(() => { inv.sel = toggleRows(inv.sel, order, pageBox.checked); });
    }
    const clear = $('[data-inv-clear]');
    if (clear)
        clear.onclick = again(() => { inv.sel = new Set(); });
    const tbl = $('[data-inv-tbl]');
    if (inv.view === 'table') {
        const download = $('[data-table-export]');
        if (download)
            download.disabled = !tbl;
        bindTools(box, () => {
            const data = pageOf(ctx.nodeId, ctx.repaint, ctx).data;
            const total = totalOf(data);
            const params = inventoryQuery(ctx);
            const path = base(ctx.nodeId, inv.scope);
            return {
                key: 'inventory', title: translate('movable.inv.title'), toast: ctx.toast,
                layout: invLayout(), redraw: () => ctx.repaint(),
                page: data?.items || [], total, selected: inv.sel, id: (r) => String(r.id),
                categories: ['type', 'src', 'inv_status', 'alloc'],
                all: () => collectPages(total, async (skip, top) => (await apiGet(path + '?' + listQuery({ ...params, top, skip }))).items),
                text: (key, r) => {
                    if (key === 'type')
                        return r.object_type;
                    if (key === 'src')
                        return r.institution_name;
                    if (key === 'alloc')
                        return [tx(`alloc.${r.alloc || 'no'}`), r.card_title, r.skip_reason].filter(Boolean).join(' · ');
                    return r[key];
                },
            };
        });
    }
    if (tbl) {
        bindTableLayout(tbl, invLayout(), { onOrder: () => ctx.repaint() });
        bindListControls(tbl, { sort: inv.sort, onSort: (sort) => { inv.sort = sort; refetch(); } });
    }
    bindListControls($('[data-inv-pager]'), {
        onPage: (p) => { inv.page = p; ctx.repaint(); },
        onSize: (n) => { inv.size = n; inv.page = 1; savePageSize(SIZE_KEY, n); ctx.repaint(); },
    });
    const done = (res) => {
        if (!res)
            return;
        inv.sel = new Set();
        invalidate();
        ctx.afterAllocate();
    };
    const run = { card: () => openCreateCards(ctx, picked()), add: () => openAddToCard(ctx, picked(), knownCards(ctx)), kit: () => makeKit(ctx, picked()), skip: () => skipRows(ctx, picked()), reset: () => resetRows(ctx, picked()),
        owner: async () => { const node = await pickSub(ctx, tx('unres.rowsTitle', { n: picked().length })); return node && await moveOwner(ctx, { row_ids: picked().map((r) => r.id), cod_node_id: node }) ? {} : null; }, check: () => allocate(ctx, picked().filter((r) => r.alloc === 'chk'), { action: 'check_ok' }) };
    $$('[data-inv-act]').forEach((b) => { b.onclick = async () => done(await run[b.dataset.invAct]()); });
    bindSplit(box, ctx, done);
}
function rowInGroup(r, key) {
    const [a, b] = key.split('|');
    const ka = inv.mode === 'type' ? String(r.account_code || '') : inv.mode === 'alloc' ? (r.alloc || 'no') : String(r.institution_id ?? '');
    const kb = inv.mode === 'type' ? (r.object_type || '') : String(r.account_code || '');
    return ka === a && (b === undefined || kb === b);
}
const cardsLoad = (id, repaint) => load(`${base(id, 'own')}/cards?${listQuery({ orderBy: 'title asc', top: 200, skip: 0 })}`, repaint);
const cardList = (d) => (d?.items || []).map((c) => ({ id: c.id, title: c.title || `№ ${c.id}`, rows: c.units ?? c.rows ?? 0 }));
const knownCards = (ctx) => { const s = cardsLoad(ctx.nodeId, ctx.repaint); return s.data ? cardList(s.data) : cardsOf([...inv.rows.values()]); };
function bindSplit(box, ctx, done) {
    box.querySelectorAll('[data-inv-sfold]').forEach((b) => {
        b.onclick = () => {
            const key = b.dataset.invSfold;
            const el = b.closest('[data-inv-fold-box]');
            const open = !el.classList.contains('open');
            el.classList.toggle('open', open);
            b.setAttribute('aria-expanded', String(open));
            b.querySelector('.cod-caret')?.classList.toggle('open', open);
            if (open)
                inv.splitShut.delete(key);
            else
                inv.splitShut.add(key);
        };
    });
    const list = box.querySelector('.inv-col-b');
    if (list && inv.splitScroll)
        list.scrollTop = inv.splitScroll;
    const sentinel = box.querySelector('[data-inv-more]');
    if (list && sentinel && !inv.splitBusy && 'IntersectionObserver' in window) {
        const io = new IntersectionObserver((es) => {
            if (!es.some((e) => e.isIntersecting))
                return;
            io.disconnect();
            inv.splitScroll = list.scrollTop;
            inv.splitTop = (inv.splitTop || SPLIT_STEP) + SPLIT_STEP;
            ctx.repaint();
        }, { root: list, rootMargin: '0px 0px 300px 0px' });
        io.observe(sentinel);
    }
    if (list)
        list.onscroll = () => { inv.splitScroll = list.scrollTop; };
    const drops = [...box.querySelectorAll('[data-inv-drop]')];
    if (!drops.length)
        return;
    const toTarget = async (target) => {
        const rows = picked();
        if (!rows.length)
            return;
        if (target === 'new')
            done(await openCreateCards(ctx, rows));
        else
            done(await allocate(ctx, rows, { action: 'add', card_id: +target }));
    };
    box.querySelectorAll('[data-inv-drag]').forEach((li) => {
        li.ondragstart = (e) => {
            const ids = li.dataset.invDrag.split(',');
            if (!ids.every((id) => inv.sel.has(id)))
                inv.sel = toggleRows(inv.sel, ids, true);
            e.dataTransfer.setData('text/x-inv-rows', [...inv.sel].join(','));
            e.dataTransfer.effectAllowed = 'move';
            box.classList.add('inv-dragging');
            const ghost = document.createElement('div');
            ghost.className = 'inv-ghost';
            ghost.textContent = tx('split.dragN', { n: inv.sel.size });
            document.body.appendChild(ghost);
            e.dataTransfer.setDragImage?.(ghost, 10, 10);
            setTimeout(() => ghost.remove(), 0);
        };
        li.ondragend = () => box.classList.remove('inv-dragging');
    });
    drops.forEach((d) => {
        if (ctx.readOnly)
            return;
        d.ondragover = (e) => { if (e.dataTransfer.types.includes('text/x-inv-rows')) {
            e.preventDefault();
            d.classList.add('on');
        } };
        d.ondragleave = () => d.classList.remove('on');
        d.ondrop = (e) => { e.preventDefault(); d.classList.remove('on'); toTarget(d.dataset.invDrop); };
        d.onkeydown = (e) => { if (e.key === 'Enter')
            toTarget(d.dataset.invDrop); };
    });
    const mv = box.querySelector('[data-inv-move]');
    if (mv)
        mv.onclick = () => toTarget(box.querySelector('[data-inv-moveto]').value);
}
const ASSETS_SIZE_KEY = 'inside.cod.assets.size';
const assetsPg = { node: null, codes: 1, kids: 1, size: loadPageSize(ASSETS_SIZE_KEY, 25) };
function pageSlice(list, key) {
    const last = Math.max(1, Math.ceil(list.length / assetsPg.size));
    assetsPg[key] = Math.min(assetsPg[key], last);
    const rows = list.slice((assetsPg[key] - 1) * assetsPg.size, assetsPg[key] * assetsPg.size);
    const pager = list.length > PAGE_SIZES[0] ? `<div class="dtbl-foot" data-inv-apager="${key}">${pagerHTML({ page: assetsPg[key], pageSize: assetsPg.size, total: list.length, sizes: PAGE_SIZES })}</div>` : '';
    return { rows, pager };
}
export function inventoryAssetsHTML(ctx, part = 'codes') {
    if (assetsPg.node !== ctx.nodeId)
        Object.assign(assetsPg, { node: ctx.nodeId, codes: 1, kids: 1 });
    if (!ctx.nodeId)
        return '';
    const scope = ctx.hasKids ? 'tree' : 'own';
    const s = summaryOf(ctx.nodeId, scope, ctx.repaint);
    const own = ctx.hasKids ? summaryOf(ctx.nodeId, 'own', ctx.repaint) : s;
    if (s.error)
        return loadErrorHTML(s.error, { retryAttr: 'data-inv-retry' });
    if (!s.data || !own.data)
        return skeletonHTML({ key: 'inv-assets', cols: 4, rows: 4 });
    const codes = summaryByCode((ctx.hasKids ? s : own).data.totals);
    const all = null;
    const unres = ctx.hasKids ? (own.data.unresolved ?? s.data.unresolved ?? (own.data.totals || []).reduce((a, t) => a + (+t.rows || 0), 0)) : 0;
    const byCode = new Map((all || []).map((c) => [c.code, c]));
    const codePage = pageSlice([...new Set([...codes.map((c) => c.code), ...(all || []).map((c) => c.code)])].sort(), 'codes');
    const codeRows = codes.length || all?.length ? codePage.rows.map((code) => {
        const c = codes.find((x) => x.code === code) || { rows: 0, cost: 0, done: 0 };
        const t = byCode.get(code);
        return `<tr><td class="ell">${esc(codeLabel(code))}</td>
      <td class="num"><button type="button" class="cod-link" data-inv-open="${esc(code || NO_CODE)}|${ctx.hasKids ? 'tree' : 'own'}" ${c.rows ? '' : 'disabled'}>${fmtNum(c.rows)}</button></td><td class="num">${fmtMoney(c.cost)}</td>
      <td class="num">${c.rows ? `${Math.round(c.done / c.rows * 100)}%` : '—'}</td>
      ${all ? `<td class="num"><button type="button" class="cod-link" data-inv-open="${esc(code || NO_CODE)}|tree">${fmtNum(t?.rows || 0)}</button></td><td class="num">${fmtMoney(t?.cost || 0)}</td>` : ''}</tr>`;
    }).join('') : '';
    const table = codeRows ? `<div class="cod-tbl-scroll dtbl-plate"><table class="itbl dtbl-grid inv-asum"><thead><tr><th>${esc(tx('col.code'))}</th><th class="num">${esc(tx('col.rows'))}</th><th class="num">${esc(tx('col.costInitial'))}</th><th class="num">${esc(tx('col.done'))}</th>${all ? `<th class="num">${esc(tx('col.rowsTree'))}</th><th class="num">${esc(tx('col.costTree'))}</th>` : ''}</tr></thead><tbody>${codeRows}</tbody></table></div>${codePage.pager}`
        : `<div class="iempty"><b>${esc(tx('empty'))}</b><span>${esc(tx('emptyHint'))}</span></div>`;
    const kidsAll = s.data.children || [];
    const kidPage = pageSlice(kidsAll, 'kids');
    const kids = kidPage.rows;
    const kidsTable = ctx.hasKids ? `${kidsAll.length ? `<div class="cod-tbl-scroll dtbl-plate"><table class="itbl dtbl-grid inv-asum"><thead><tr><th>${esc(tx('col.inst'))}</th><th class="num">${esc(tx('col.rows'))}</th><th class="num">${esc(tx('col.costInitial'))}</th><th class="num">${esc(tx('col.cards'))}</th><th class="num">${esc(tx('col.done'))}</th></tr></thead><tbody>
    ${kids.map((k) => `<tr class="inv-kid" data-inv-kid="${k.cod_node_id}" tabindex="0"><td class="ell">${esc(k.institution_name)}</td><td class="num">${fmtNum(k.rows)}</td><td class="num">${fmtMoney(k.cost)}</td><td class="num">${fmtNum(k.cards)}</td><td class="num">${k.alloc_done_pct == null ? '—' : `${fmtNum(k.alloc_done_pct, 1)}%`}</td></tr>`).join('')}</tbody></table></div>${kidPage.pager}` : `<div class="ihint">${esc(tx('assets.noSubs'))}</div>`}` : '';
    const warn = unres ? `<div class="inv-warn-line"><span class="inv-warn-n">${esc(tx('agg.unresN', { n: fmtNum(unres) }))}</span><button type="button" class="cod-link" data-inv-open-unres>${esc(tx('node.toObjects'))}</button></div>` : '';
    if (part === 'kids')
        return `<div class="inv-assets" data-inv-assets><div class="ihint">${esc(tx('assets.subsHint'))}</div>${kidsTable}</div>`;
    return `<div class="inv-assets" data-inv-assets><div class="ihint">${esc(tx('assets.intro'))}</div>${warn}${table}</div>`;
}
export function bindInventoryAssets(root, ctx) {
    root.querySelectorAll('[data-inv-retry]').forEach((b) => { b.onclick = () => { invalidate(); ctx.repaint(); }; });
    root.querySelectorAll('[data-inv-assets]').forEach((box) => bindAssetsBox(box, ctx));
}
function bindAssetsBox(box, ctx) {
    box.querySelectorAll('[data-inv-open]').forEach((b) => {
        b.onclick = () => { const [code, scope] = b.dataset.invOpen.split('|'); presetFilter(ctx.nodeId, { code }, scope); ctx.openTab('inventory'); };
    });
    box.querySelectorAll('[data-inv-apager]').forEach((pg) => bindListControls(pg, {
        onPage: (n) => { assetsPg[pg.dataset.invApager] = n; ctx.repaint(); },
        onSize: (n) => { assetsPg.size = n; assetsPg.codes = 1; assetsPg.kids = 1; savePageSize(ASSETS_SIZE_KEY, n); ctx.repaint(); },
    }));
    const ou = box.querySelector('[data-inv-open-unres]');
    if (ou)
        ou.onclick = () => { resetFor(ctx.nodeId); inv.view = 'agg'; inv.viewPicked = true; inv.unresOpen = true; ctx.openTab('inventory'); };
    box.querySelectorAll('[data-inv-kid]').forEach((tr) => {
        const open = () => ctx.openNodeById(+tr.dataset.invKid);
        tr.onclick = open;
        tr.onkeydown = (e) => { if (e.key === 'Enter')
            open(); };
    });
}
