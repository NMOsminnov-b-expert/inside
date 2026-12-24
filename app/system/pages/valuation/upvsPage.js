import { columnButton, bindTools } from '../../kernel/tableTools.js';
import { areaColumns, beltGap, inThousands, separateWeights, variantKeys, zonePrice } from './upvsMatrix.js';
import { bindTableFilters, fieldText, fieldConditions, withoutField } from '../../kernel/tableFilters.js';
import { esc } from '../../kernel/dom.js';
import { apiGet, apiDownload, apiPostText, parseCsv, listQuery } from '../../kernel/api.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { go, MENU_HREF, UPVS_HREF } from '../../kernel/router.js';
import { setCrumbs } from '../../shell/shellStore.js';
import { pageText, t } from '../../localization/index.js';
import { pagerHTML, gridHeadHTML, PAGE_SIZES, loadPageSize, savePageSize } from '../../kernel/dataTable.js';
import { tableLayout, layoutColumns, layoutBoxAttrs, layoutColGroupHTML, bindTableLayout } from '../../kernel/columns.js';
import { openExportDialog, csvSample } from '../../kernel/exportDialog.js';
import { showFailure } from '../../kernel/failure.js';
import { getUpvs, upvsCollections, collectionTables, upvsVariants, sectionText } from './upvs.js';
import { loadLayout, saveLayout } from '../../kernel/layoutMemory.js';
const PANE = { c1: [280, 200, 460], c2: [280, 200, 520], card: [600, 420, 1100] };
const paneW = loadLayout('upvs.panes', Object.fromEntries(Object.entries(PANE).map(([k, v]) => [k, v[0]])));
const GRIP = (k) => `<div class="up-grip up-grip-${k}" data-up-grip="${k}" role="separator" aria-orientation="vertical" tabindex="0" aria-label="${esc(t('pages.drag.to.resize'))}" title="${esc(t('pages.drag.to.resize'))}"></div>`;
const MONEY_KEY = 'inside.upvs.money';
const money = (() => {
    try {
        const v = JSON.parse(localStorage.getItem(MONEY_KEY));
        return { index: typeof v?.index === 'string' ? v.index : '', show: Array.isArray(v?.show) ? v.show.filter((c) => ['rub', 'kgs', 'usd'].includes(c)) : [] };
    }
    catch {
        return { index: '', show: [] };
    }
})();
const saveMoney = () => { try {
    localStorage.setItem(MONEY_KEY, JSON.stringify(money));
}
catch { } };
const CURS = ['rub', 'kgs', 'usd'];
const paneVars = () => `--up-c1:${paneW.c1}px;--up-c2:${paneW.c2}px;--up-card:${paneW.card}px`;
const BELT = '3';
const INDUSTRY = {
    housing: ['04B', '05B', '06B', '07B', '08B', '09B', '10B', '28H', '31H', '32H', '34H', '35H'],
    industry: ['01H', '02H', '03H', '04H', '06H', '07H', '08H', '09H', '10H', '11H', '12H', '13H', '14H', '15H', '16H', '17H'],
    agro: ['02B', '26H'],
    transport: ['11B', '20H', '21H', '22H', '23H', '24H', '30H'],
    utility: ['03B', '05H', '27H', '29H', '37H'],
    trade: ['33H', '36H'],
};
const INDUSTRY_OF = Object.fromEntries(Object.entries(INDUSTRY).flatMap(([k, codes]) => codes.map((c) => [c, k])));
const industryOf = (code) => INDUSTRY_OF[String(code || '').toUpperCase()] || 'multi';
const codeChip = (code, cls = 'up-cd2') => `<span class="${cls} up-ind-${industryOf(code)}" title="${esc(T('industry.' + industryOf(code)))}">${esc(code)}</span>`;
const UNITS = ['m3', 'm2', 'm', 'mp', 'km', 'ha', 't', 'pc', 'row', 'other'];
const CAPS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'I–II', 'II–III'];
const HAS = ['cost', 'weights', 'notes', 'review'];
const REVIEW = ['belt_rows_lost', 'belt_drop', 'cost_missing', 'element_name', 'unit_missing', 'belt_strange', 'belt_dup', 'value_range', 'many_empty', 'weights_sum', 'no_columns', 'weight_column_in_cost'];
const TABS = ['cost', 'weights', 'desc', 'adj', 'calc'];
const SIZE_KEY = 'inside.upvs.pageSize';
const SEARCH_ICON = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const EXPORT_ICON = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 4v11m0 0-4-4m4 4 4-4M5 20h14"/></svg>';
const T = (key, params) => t('cost.upvs.' + key, params);
const P = (key, params) => pageText('cost.upvs.' + key, params);
const tidy = (x) => String(x || '').replace(/\s+/g, ' ').trim().replace(/([а-яё])-\s+([а-яё])/g, '$1$2')
    .replace(/куб\.\s*м(?![а-яё])/g, 'м³').replace(/кв\.\s*м(?![а-яё])/g, 'м²').replace(/Объем/g, 'Объём').replace(/объем/g, 'объём');
const unitLabel = (u) => (u ? (UNITS.includes(u) ? T('unit.' + u) : u) : '');
const num = (v, d = 2) => (v == null ? '' : Number(v).toLocaleString('ru-RU', { maximumFractionDigits: d }));
const odataText = (v) => `'${String(v).replace(/'/g, "''")}'`;
const anyOf = (field, values) => `(${values.map((v) => (v === '' ? `${field} eq null` : `${field} eq ${odataText(v)}`)).join(' or ')})`;
const stems = (q) => String(q || '').toLowerCase().replace(/ё/g, 'е').split(/[^a-zа-я0-9]+/)
    .filter((w) => w.length > 1).map((w) => (w.length >= 5 ? w.slice(0, Math.max(4, w.length - 2)) : w));
function hl(text, ss) {
    const s = String(text || '');
    if (!ss.length)
        return esc(s);
    const low = s.toLowerCase().replace(/ё/g, 'е');
    const marks = [];
    ss.forEach((w) => { let i = 0; while ((i = low.indexOf(w, i)) >= 0) {
        marks.push([i, i + w.length]);
        i += w.length;
    } });
    if (!marks.length)
        return esc(s);
    marks.sort((a, b) => a[0] - b[0]);
    let out = '';
    let p = 0;
    marks.forEach(([a, b]) => { if (a < p)
        return; out += esc(s.slice(p, a)) + '<mark>' + esc(s.slice(a, b)) + '</mark>'; p = b; });
    return out + esc(s.slice(p));
}
function columnsDefs() {
    return [
        { key: 'collection', label: T('col.collection'), sort: 'collection', width: 78, minWidth: 64, funnel: 'coll' },
        { key: 'table_no', label: T('col.no'), sort: 'table_no', width: 72, minWidth: 56 },
        { key: 'name', label: T('col.name'), sort: 'name', minWidth: 220 },
        { key: 'section', label: T('col.section'), sort: 'section', width: 240, minWidth: 110 },
        { key: 'unit', label: T('col.unit'), sort: 'unit', width: 82, minWidth: 64, funnel: 'unit' },
        { key: 'cost', label: T('col.cost', { belt: BELT }), sort: 'cost_min', width: 150, minWidth: 110, num: true, funnel: 'cost' },
        { key: 'variant', label: T('col.variant'), width: 70, minWidth: 56 },
        { key: 'cap', label: T('col.cap'), sort: 'cap_group', width: 84, minWidth: 64, funnel: 'cap' },
        { key: 'has', label: T('col.has'), width: 74, minWidth: 64, funnel: 'has' },
    ];
}
const EXPORT_COLUMNS = () => [
    ['collection', T('col.collection')], ['collection_name', T('x.collectionName')], ['section', T('col.section')],
    ['table_no', T('col.no')], ['name', T('col.name')], ['variant', T('col.variant')], ['unit', T('col.unit')],
    ['cost_min', T('x.costMin', { belt: BELT })], ['cost_max', T('x.costMax', { belt: BELT })], ['cap_group', T('col.cap')],
    ...Array.from({ length: 10 }, (_, i) => [`belt_${i + 1}`, T('x.belt', { belt: i + 1 })]),
    ['weights', T('tab.weights')], ['description', T('tab.desc')], ['notes', T('x.notes')], ['source_url', T('x.source')],
].map(([key, label]) => ({ key, label, num: key.startsWith('belt_') || key.startsWith('cost_'), cat: ['collection', 'unit', 'cap_group'].includes(key) }));
const exportKeys = { cost: ['cost_min', 'cost_max'], cap: ['cap_group'], has: ['weights'] };
export function mountUpvsPage(host) {
    const scope = host.scope;
    let dead = false;
    let reqSeq = 0;
    const st = {
        cols: null, colsError: null, total: null,
        series: '', coll: null, sec: null, secs: {},
        q: '', f: { coll: new Set(), unit: new Set(), cap: new Set(), has: new Set(), cost: [null, null] },
        sort: null, page: 1, size: loadPageSize(SIZE_KEY, 25),
        rows: [], count: 0, loading: true, error: null,
        sel: null, detail: null, detailError: null, detailLoading: false, variants: null,
        tab: 'cost', matrix: 0, keys: null, separate: false, closed: new Set(), folds: new Map(), focusBelt: false, variant: null, texts: {},
        calc: { vol: '', bas: '', wear: {} }, rates: null,
    };
    const fields = { table_no: { path: 'table_no' }, name: { path: 'name' }, section: { path: 'section' }, variant: { path: 'variant' } };
    function filterOf() {
        const f = st.f;
        const parts = [];
        const extra = fieldConditions(fields, st.fields);
        if (extra)
            parts.push(extra);
        if (st.series)
            parts.push(`endswith(collection,${odataText(st.series)})`);
        if (st.coll)
            parts.push(`collection eq ${odataText(st.coll)}`);
        if (st.coll && st.sec != null)
            parts.push(`section eq ${odataText(st.sec)}`);
        if (f.coll.size)
            parts.push(anyOf('collection', [...f.coll]));
        if (f.unit.size)
            parts.push(anyOf('unit', [...f.unit]));
        if (f.cap.size)
            parts.push(anyOf('cap_group', [...f.cap]));
        if (f.has.has('cost'))
            parts.push('cost_min ne null');
        if (f.has.has('weights'))
            parts.push('has_weights eq true');
        if (f.has.has('notes'))
            parts.push('has_notes eq true');
        if (f.has.has('review'))
            parts.push('needs_review eq true');
        if (f.cost[0] != null)
            parts.push(`cost_max ge ${f.cost[0]}`);
        if (f.cost[1] != null)
            parts.push(`cost_min le ${f.cost[1]}`);
        return parts.join(' and ');
    }
    const orderOf = () => (st.sort ? `${st.sort.key} ${st.sort.dir}` : 'collection,table_no,name');
    const queryOf = (paged = true) => listQuery({
        filter: filterOf(), orderBy: orderOf(),
        top: paged ? st.size : undefined, skip: paged ? (st.page - 1) * st.size : undefined,
        extra: { $search: st.q.trim() },
    });
    async function loadRows() {
        const seq = ++reqSeq;
        st.loading = true;
        st.error = null;
        renderTable();
        try {
            const body = await apiGet('/cost/upvs-tables?' + queryOf());
            if (seq !== reqSeq || dead)
                return;
            st.rows = body.items || [];
            st.count = body.metadata?.pagination?.total_count ?? st.rows.length;
        }
        catch (e) {
            if (seq !== reqSeq || dead)
                return;
            st.error = e;
            st.rows = [];
        }
        st.loading = false;
        renderTable();
    }
    async function loadCols() {
        st.colsError = null;
        try {
            st.cols = await upvsCollections();
            st.total = st.cols.reduce((s, c) => s + (c.count || 0), 0);
        }
        catch (e) {
            st.colsError = e;
            st.cols = [];
        }
        if (!dead)
            render();
    }
    async function loadSections(code) {
        if (st.secs[code])
            return;
        st.secs[code] = { items: null, error: null };
        renderCols();
        try {
            const items = await collectionTables(code);
            const m = new Map();
            items.forEach((i) => m.set(i.section || '', (m.get(i.section || '') || 0) + 1));
            st.secs[code].items = [...m.entries()].map(([section, count]) => ({ section, count }));
        }
        catch (e) {
            st.secs[code].error = e;
        }
        if (!dead)
            renderCols();
    }
    async function loadDetail(id) {
        const sibling = (st.variants || []).some((v) => String(v.id) === String(id));
        st.sel = String(id);
        st.detailError = null;
        if (!sibling) {
            st.detailLoading = true;
            st.variants = null;
            st.variant = null;
        }
        renderCard();
        markSelected();
        try {
            const d = await getUpvs(id);
            if (dead || st.sel !== String(id))
                return;
            const variants = sibling ? st.variants : await upvsVariants(d).catch(() => []);
            if (dead || st.sel !== String(id))
                return;
            st.detail = d;
            st.variants = variants;
            st.separate = separateWeights(d.costs, variants);
            st.keys = variantKeys(d.costs || [], variants);
            if (!sibling) {
                st.folds.clear();
                st.matrix = 0;
                st.focusBelt = false;
            }
            const match = st.keys?.findIndex((keys) => keys.includes(d.variant)) ?? -1;
            if (match >= 0)
                st.matrix = match;
            if (!d.costs?.[st.matrix])
                st.matrix = 0;
            if (!sibling)
                st.closed = new Set((d.costs?.length ? d.costs : d.tables || []).map((_, i) => i));
            if (!sibling || st.tab === 'cost')
                st.closed.delete(st.matrix);
            const cols = currentMatrix(d)?.columns || [];
            const at = match >= 0 ? st.keys[match].indexOf(d.variant)
                : cols.findIndex((c) => c.variant && letters(d.variant).includes(c.variant));
            const keepColumn = sibling && cols[st.variant] && (st.separate || String(siblingFor(d, st.variant)?.id) === String(id));
            if (!keepColumn)
                st.variant = at >= 0 ? at : 0;
            if (d.collection && !st.texts[d.collection])
                loadTexts(d.collection);
        }
        catch (e) {
            st.detailError = e;
            st.detail = null;
        }
        st.detailLoading = false;
        if (!dead)
            renderCard();
    }
    async function loadTexts(code) {
        st.texts[code] = { items: null, error: null };
        try {
            const body = await apiGet('/cost/upvs-texts?' + listQuery({ filter: `collection eq ${odataText(code)}`, top: 200 }));
            st.texts[code].items = body.items || [];
        }
        catch (e) {
            st.texts[code].error = e;
        }
        if (!dead && st.tab === 'adj')
            renderCard();
    }
    function coverHTML(c) {
        if (c.withCost == null || !c.count)
            return '';
        const pc = (n) => Math.round((n / c.count) * 1000) / 10;
        return `<span class="up-cbar" title="${esc(T('cover', { cost: c.withCost, n: c.count, w: c.weightsOnly }))}">
      <i class="c" style="width:${pc(c.withCost)}%"></i><i class="w" style="width:${pc(c.weightsOnly)}%"></i></span>`;
    }
    function collsHTML() {
        if (st.colsError)
            return loadErrorHTML(st.colsError, { retryAttr: 'data-up-reload' });
        if (st.cols == null)
            return skeletonHTML({ key: 'upvs-cols', lines: true, rows: 8 });
        const list = st.cols.filter((c) => !st.series || String(c.code).endsWith(st.series));
        if (!list.length)
            return `<div class="up-hint">${P('noCollections')}</div>`;
        return list.map((c) => `<button type="button" class="up-it${st.coll === c.code ? ' on' : ''}" data-up-coll="${esc(c.code)}"
        title="${esc(c.info.title || c.code)}">
        ${codeChip(c.code, 'up-cd')}<span class="up-cn">${esc(c.info.title || '')}</span><span class="up-k">${c.count}</span>${coverHTML(c)}</button>`).join('');
    }
    function secsHTML() {
        if (!st.coll)
            return '';
        const box = st.secs[st.coll];
        if (!box || (!box.items && !box.error))
            return skeletonHTML({ key: 'upvs-secs', lines: true, rows: 6 });
        if (box.error)
            return loadErrorHTML(box.error, { retryAttr: 'data-up-secs-retry' });
        const c = st.cols?.find((x) => x.code === st.coll);
        return `<button type="button" class="up-sec${st.sec == null ? ' on' : ''}" data-up-sec=""><span><b>${P('allSections')}</b>
        <small>${esc(c?.info.title || '')}</small></span><i>${c?.count ?? ''}</i></button>`
            + box.items.map((s, i) => `<button type="button" class="up-sec${st.sec === s.section ? ' on' : ''}" data-up-sec="${i}">
        <span>${esc(sectionText(s.section) || '—')}</span><i>${s.count}</i></button>`).join('');
    }
    const legendHTML = () => `<b>${P('legendBar')}</b>
    <div class="up-lg-row"><span><i class="c"></i>${P('legendCost')}</span><span><i class="w"></i>${P('legendWeights')}</span></div>
    <b>${P('legendCode')}</b>
    <div class="up-lg-list">${[...Object.keys(INDUSTRY), 'multi'].map((k) => `<span><i class="up-ind-${k}"></i>${P('industry.' + k)}</span>`).join('')}</div>`;
    let infoEl = null;
    function showInfo(btn) {
        if (infoEl)
            return;
        infoEl = document.createElement('div');
        infoEl.className = 'reg-colpop up-legend';
        infoEl.setAttribute('role', 'tooltip');
        infoEl.innerHTML = legendHTML();
        document.body.append(infoEl);
        const r = btn.getBoundingClientRect();
        infoEl.style.left = `${Math.max(8, Math.min(r.left - 12, window.innerWidth - infoEl.offsetWidth - 8))}px`;
        infoEl.style.top = `${r.bottom + 6}px`;
        btn.setAttribute('aria-expanded', 'true');
    }
    function hideInfo() {
        infoEl?.remove();
        infoEl = null;
        scope.$('[data-up-info]')?.setAttribute('aria-expanded', 'false');
    }
    let filtersOpen = false;
    function colsPanelHTML() {
        const filters = `<details class="up-filters" ${filtersOpen ? 'open' : ''}>
      <summary>Фильтры</summary><div data-up-fields></div></details>`;
        const seg = ['', 'H', 'B'].map((v) => `<button type="button" aria-pressed="${st.series === v}" data-up-series="${v}">${P('series.' + (v || 'all'))}</button>`).join('');
        return `<section class="up-colp up-c1${st.coll ? ' narrow' : ''}" aria-label="${esc(T('collections'))}">
        <div class="up-colh"><span class="up-ty">${P('collections')}</span>
          <button type="button" class="up-info" data-up-info aria-label="${esc(T('legendTitle'))}" aria-expanded="false">i</button>
          <span class="up-sp"></span><b class="up-k">${st.cols ? st.cols.length : ''}</b></div>
        <div class="up-seg" role="group">${seg}</div>
        ${st.coll ? '' : filters}
        <div class="up-list" data-up-colls>${collsHTML()}</div>
        ${st.coll ? '' : GRIP('c1')}
      </section>
      <section class="up-colp up-c2${st.coll ? '' : ' gone'}" aria-label="${esc(T('sections'))}" ${st.coll ? '' : 'inert'}>
        <div class="up-colh"><span class="up-ty">${P('sections')}</span><b class="up-c2t">${esc(st.coll || '')}</b><span class="up-sp"></span>
          <button type="button" class="up-x" data-up-uncoll aria-label="${esc(T('closeCollection'))}">✕</button></div>
        ${st.coll ? filters : ''}
        <div class="up-list" data-up-secs>${secsHTML()}</div>
        ${st.coll ? GRIP('c2') : ''}
      </section>`;
    }
    const layoutOf = () => tableLayout('inside.upvs.cols', columnsDefs(), { selectable: true });
    const fOn = (k) => (k === 'cost' ? st.f.cost.some((x) => x != null) : st.f[k].size > 0);
    function cellHTML(c, r, ss) {
        switch (c.key) {
            case 'collection': return codeChip(r.collection);
            case 'table_no': return `<span class="num">${esc(r.table_no || '—')}</span>`;
            case 'name': return `<span class="up-ell2" title="${esc(r.name)}">${hl(r.name, ss)}</span>`;
            case 'section': return `<span class="up-ell muted" title="${esc(r.section || '')}">${hl(sectionText(r.section || ''), ss)}</span>`;
            case 'unit': return r.unit ? `<span class="up-tag">${esc(unitLabel(r.unit))}</span>` : '<span class="muted">—</span>';
            case 'cost':
                if (r.cost_min == null)
                    return `<span class="muted">${P('noCost')}</span>`;
                return r.cost_min === r.cost_max ? num(r.cost_min) : `${num(r.cost_min)}–${num(r.cost_max)}`;
            case 'variant': return r.variant ? `<span class="muted">${esc(r.variant)}</span>` : '';
            case 'cap': return r.cap_group ? `<span class="up-tag">${esc(r.cap_group)}</span>` : '';
            case 'has': return `<span class="up-dots" title="${esc([r.cost_min != null ? T('has.cost') : '', r.has_weights ? T('has.weights') : '', r.has_notes ? T('has.notes') : '', r.needs_review ? T('has.review') : ''].filter(Boolean).join(', '))}">
          <i class="${r.cost_min != null ? 'c' : ''}"></i><i class="${r.has_weights ? 'w' : ''}"></i><i class="${r.has_notes ? 'n' : ''}"></i>${r.needs_review ? `<b class="up-rv" title="${esc(T('has.review'))}">!</b>` : ''}</span>`;
            default: return '';
        }
    }
    function chipsHTML() {
        const ch = [];
        for (const [key, v] of Object.entries(st.fields || {}))
            ch.push([key, columnsDefs().find(c => c.key === key).label, fieldText(fields[key], v)]);
        if (st.q.trim())
            ch.push(['q', T('chip.q'), st.q.trim()]);
        if (st.f.coll.size)
            ch.push(['coll', T('col.collection'), [...st.f.coll].join(', ')]);
        if (st.f.unit.size)
            ch.push(['unit', T('col.unit'), [...st.f.unit].map((u) => (u ? unitLabel(u) : T('noUnit'))).join(', ')]);
        if (st.f.cap.size)
            ch.push(['cap', T('col.cap'), [...st.f.cap].map((u) => u || T('noCap')).join(', ')]);
        if (st.f.has.size)
            ch.push(['has', T('col.has'), [...st.f.has].map((u) => T('has.' + u)).join(' + ')]);
        if (fOn('cost'))
            ch.push(['cost', T('col.cost', { belt: BELT }), st.f.costExact ? '= ' + st.f.cost[0] : `${st.f.cost[0] ?? '…'} – ${st.f.cost[1] ?? '…'}`]);
        return ch.map(([k, l, v]) => `<span class="up-fchip"><i>${esc(l)}</i><span>${esc(v)}</span>
      <button type="button" data-up-unchip="${k}" aria-label="${esc(T('removeFilter'))}">✕</button></span>`).join('')
            + (ch.length > 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-up-reset>${P('resetAll')}</button>` : '');
    }
    function tableHTML() {
        if (st.error)
            return `<div class="up-pad">${loadErrorHTML(st.error, { retryAttr: 'data-up-retry' })}</div>`;
        if (st.loading && !st.rows.length)
            return `<div class="up-pad">${skeletonHTML({ key: 'upvs-rows', cols: 6, rows: 10, label: t('cost.loading') })}</div>`;
        if (!st.rows.length) {
            return `<div class="up-empty"><b>${P('nothing')}</b><span>${st.q.trim() ? esc(T('nothingQ', { q: st.q.trim() })) : ''} ${P('nothingHint')}</span>
        <button type="button" class="btn btn-ghost" data-up-reset>${P('resetFilters')}</button></div>`;
        }
        if (scope.root.closest('.mshell'))
            return phoneListHTML();
        const lay = layoutOf();
        const cols = layoutColumns(lay);
        const ss = stems(st.q);
        const head = gridHeadHTML(cols, st.sort, { resizable: true });
        const body = st.rows.map((r, i) => `<tr data-up-row="${r.id}" class="${String(r.id) === st.sel ? 'sel' : ''}${i % 2 ? ' odd' : ''}" tabindex="0">
      ${cols.map((c) => `<td class="${c.num ? 'num' : ''} up-c-${c.key}">${cellHTML(c, r, ss)}</td>`).join('')}</tr>`).join('');
        return `<div class="dtbl-plate up-scroll${st.loading ? ' busy' : ''}" data-up-tbl ${layoutBoxAttrs(lay)}><table class="itbl dtbl-grid up-tbl" data-layout>${layoutColGroupHTML(lay)}${head}<tbody>${body}</tbody></table></div>
      <div class="dtbl-foot up-foot"><span class="up-foot-note">${P('footNote', { belt: BELT })}</span>
        <div class="up-pager">${pagerHTML({ page: st.page, pageSize: st.size, total: st.count, sizes: PAGE_SIZES })}</div></div>`;
    }
    function phoneListHTML() {
        const ss = stems(st.q);
        const k = indexOf();
        const price = (r) => {
            if (r.cost_min == null)
                return `<b class="none">${esc(T('mobile.noPrice'))}</b>`;
            const lo = k ? r.cost_min * k : r.cost_min;
            const hi = k ? r.cost_max * k : r.cost_max;
            const cur = esc(T(k ? 'cur.kgs' : 'rub'));
            return `<b>${lo === hi ? num(lo, 0) : `${num(lo, 0)}–${num(hi, 0)}`}</b><small>${cur}${r.unit ? ` / ${esc(unitLabel(r.unit))}` : ''}</small>`;
        };
        const signature = r => JSON.stringify([r.collection, r.name, r.table_no, r.section]);
        const list = st.rows.map((r, i) => {
            const first = !i || signature(r) !== signature(st.rows[i - 1]);
            const title = first ? `<header class="up-family"><b>${hl(r.name, ss)}</b>
        <small>${codeChip(r.collection)} ${r.table_no ? esc(T('table', { v: r.table_no })) : ''}${r.section ? ' · ' + hl(sectionText(r.section), ss) : ''}</small></header>` : '';
            const label = r.variant ? T('variantOf', { v: r.variant }) : T('table', { v: r.table_no || r.id });
            return `${title}<div class="up-mrow${String(r.id) === st.sel ? ' sel' : ''}" data-up-row="${r.id}" role="link" tabindex="0" style="--i:${i}" aria-label="${esc([r.name, label, r.cap_group].filter(Boolean).join(', '))}">
        <span class="up-mrow-main"><b>${esc(label)}</b>${r.cap_group ? `<small>${esc(r.cap_group)}</small>` : ''}</span>
        <span class="up-mrow-price">${price(r)}</span>
      </div>`;
        }).join('');
        return `<div class="up-mlist${st.loading ? ' busy' : ''}">${list}</div>
      <div class="dtbl-foot up-foot"><div class="up-pager">${pagerHTML({ page: st.page, pageSize: st.size, total: st.count, sizes: PAGE_SIZES })}</div></div>`;
    }
    const TONES = ['--tone-blue', '--tone-teal', '--tone-amber', '--tone-violet', '--tone-rose', '--tone-green', '--tone-slate', '--blue-700', '--ink-faint'];
    const rawTableHTML = (tb, plain) => `${tb.caption ? `<h3><small>${esc(tb.caption)}</small></h3>` : ''}
      <div class="up-mxw"><table class="up-raw${plain ? ' plain' : ''}">${(tb.cells || []).map((row) => `<tr>${row.map((c, i) => (i && row[i - 1] === c ? '' : `<td${spanOf(row, i)}>${esc(c)}</td>`)).join('')}</tr>`).join('')}</table></div>`;
    const spanOf = (row, i) => { let n = 1; while (i + n < row.length && row[i + n] === row[i])
        n++; return n > 1 ? ` colspan="${n}"` : ''; };
    function sourceTablesHTML(d) {
        if (!d.tables?.length)
            return '';
        return `<div class="up-note warn">${P('rawHint')}</div>` + d.tables.map((tb, i) => d.tables.length === 1 ? rawTableHTML(tb, false)
            : sectionHTML(i, tidy(tb.caption) || T('table', { v: i + 1 }), rawTableHTML({ cells: tb.cells }, false), !st.closed.has(i))).join('');
    }
    function rawKind(d) {
        if (!d.tables?.length || d.costs?.length)
            return null;
        if (d.check === 'cost_not_parsed')
            return 'cost';
        if (d.elements?.length)
            return null;
        const head = d.tables.map((tb) => `${tb.caption || ''} ${(tb.cells || []).slice(0, 3).flat().join(' ')}`).join(' ');
        return /удельн/i.test(head) ? 'weights' : 'cost';
    }
    function sections(items) {
        return items.filter(Boolean).map(([key, title, body, open = true, hint = ''], i) => {
            const id = st.tab + '-' + key;
            return sectionHTML(i, title, body, st.folds.get(id) ?? open, id, hint);
        }).join('');
    }
    const chevron = '<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 4 4 4-4 4"/></svg>';
    function sectionHTML(i, title, html, open, id = i, hint = '') {
        return `<section class="up-part">
      <button type="button" data-up-part="${id}" aria-expanded="${open}">
        <b>${String(i + 1).padStart(2, '0')}</b><span>${esc(title)}</span>${hint ? `<small>${esc(hint)}</small>` : ''}
        ${chevron}
      </button><div class="up-fold" ${open ? '' : 'inert'}><div><div class="up-part-in">${html}</div></div></div>
    </section>`;
    }
    const currentMatrix = (d) => d.costs?.[st.matrix] || d.costs?.[0];
    const priceText = (v) => v == null ? '<span class="muted">—</span>' : num(v, 5);
    const selected = (mi, i) => mi === st.matrix && i === st.variant;
    const cellAttrs = (mi, i) => `data-up-var="${i}" data-up-matrix="${mi}"`;
    function beltTable(m, mi, row, area, unit) {
        const body = m.columns.map((c, i) => {
            const item = area?.items[i];
            const label = [c.group, c.no, c.name || c.label, c.spec, c.unit].filter(Boolean).join(' · ');
            return `<tr ${cellAttrs(mi, i)} class="${selected(mi, i) ? 'bel' : ''}">
        <td>${esc(c.variant || String(i + 1))}</td><td>${esc(item?.name || tidy(label) || '—')}</td>
        ${item ? `<td>${esc(item.grade)}</td><td>${esc(item.limit)}</td>` : ''}
        <td>${priceText(row.values[i])}</td></tr>`;
        }).join('');
        return `<div class="up-mxw"><table class="up-mx up-belt-list"><thead><tr>
      <th>${P('variant')}</th><th>${P('position')}</th>
      ${area ? `<th>${P('grade')}</th><th>${P('areaLimit')}</th>` : ''}
      <th>${esc(unit)}</th></tr></thead><tbody>${body}</tbody></table></div>`;
    }
    function gridHTML(m, mi, area, short, review) {
        const group = area ? `<tr><th rowspan="2">${P('belt')}</th>${area.groups.map((g) => `<th class="boundary" colspan="${g.span}">${esc(g.title)}</th>`).join('')}</tr>` : '';
        const axis = m.axis === 'param' ? esc(m.row_label || T('position')) : P(m.axis === 'climate' ? 'district' : 'belt');
        const head = m.columns.map((c, i) => {
            const label = area?.items[i].limit || short.labels[i] || (m.columns.length === 1 ? T('tab.cost') : '—');
            return `<th title="${esc(c.label || '')}" class="${selected(mi, i) ? 'on' : ''} ${area?.items[i].start ? 'boundary' : ''}">${c.variant ? `<span class="up-vl">${esc(c.variant)}</span>` : ''}${esc(label)}</th>`;
        }).join('');
        const body = m.rows.map((row, j) => {
            const missing = review && m.axis === 'belt' && beltGap(m.rows, j);
            const bel = m.axis === 'belt' && row.belt === BELT;
            const gap = missing ? `<tr class="up-gap"><td>${missing}</td><td colspan="${m.columns.length}">${P('missingBelt')}</td></tr>` : '';
            return `${gap}<tr class="${bel ? 'bel' : ''}"><td>${esc(row.belt)}</td>${row.values.map((v, i) => `<td class="${selected(mi, i) ? (bel ? 'on pick' : 'on') : ''} ${area?.items[i]?.start ? 'boundary' : ''}" ${cellAttrs(mi, i)}>${priceText(v)}</td>`).join('')}</tr>`;
        }).join('');
        return `<div class="up-mxw"><table class="up-mx upvs-matrix"><thead>${group}<tr>${area ? '' : `<th>${axis}</th>`}${head}</tr></thead><tbody>${body}</tbody></table></div>`;
    }
    function costTab(d) {
        if (rawKind(d) === 'cost')
            return sourceTablesHTML(d);
        if (d.check === 'cost_not_parsed')
            return `<div class="up-note warn">${P('notParsed')}</div>`;
        if (!d.costs?.length)
            return `<div class="up-note">${P('noCostTable')}</div>`;
        const canFocus = d.costs.every((m) => m.axis === 'belt' && m.columns.length && m.rows.filter((r) => r.belt === BELT).length === 1);
        const focus = canFocus && st.focusBelt;
        const controls = canFocus ? `<div class="up-mode"><div class="up-vseg" role="group">
      <button type="button" data-up-focus="0" aria-pressed="${!focus}">${P('allBelts')}</button>
      <button type="button" data-up-focus="1" aria-pressed="${focus}">${P('belt')} ${BELT}</button></div>
      <span>${P('beltIs', { belt: BELT })}</span></div>` : '';
        const parts = d.costs.map((m, mi) => {
            const area = m.axis === 'belt' ? areaColumns(m.columns) : null;
            const short = colShorts(m);
            const title = area?.title || tidy(m.caption).replace(/(\d)м$/u, '$1 м') || T('tab.cost');
            const unit = unitLabel(m.unit) || m.unit_raw;
            const price = m.axis === 'param' || m.unit === 'other' ? m.unit_raw || ''
                : !unit || m.unit === 'row' || m.unit_raw === 'разные' ? T('tab.cost')
                    : T(inThousands(d, m) ? 'thousandPer' : 'rubPer', { unit });
            const axes = area ? T('areaAxis') : short.axes.join(' · ');
            const table = focus ? beltTable(m, mi, m.rows.find((r) => r.belt === BELT), area, price)
                : listOf(m) ? listMatrix(m, mi) : gridHTML(m, mi, area, short, d.review?.includes('belt_rows_lost'));
            const html = (focus ? '' : `<div class="up-axis"><span>${esc(axes)}</span><b>${esc(price)}</b></div>`) + table;
            return sectionHTML(mi, title, html, !st.closed.has(mi));
        }).join('');
        return controls + parts + (d.notes?.length && d.notes[0].length > 16 ? `<p class="up-capt">${esc(tidy(d.notes[0]))}</p>` : '');
    }
    const listOf = (m) => m.axis === 'belt' && m.columns.length > 12;
    function listMatrix(m, mi) {
        const bi = m.rows.findIndex((r) => r.belt === BELT);
        const has = (k) => m.columns.some((c) => c[k]);
        const cols = [has('no') && 'no', 'name', has('unit') && 'unit', has('spec') && 'spec'].filter(Boolean);
        const span = cols.length + m.rows.length;
        let grp = '';
        const body = m.columns.map((c, i) => {
            const g = c.group || '';
            const head = g && g !== grp ? `<tr class="up-lg"><td colspan="${span}">${esc(g)}</td></tr>` : '';
            grp = g;
            const text = (k) => (k === 'name' ? c.name || c.label : c[k]) || '';
            return `${head}<tr>${cols.map((k) => `<td class="up-l-${k}">${esc(text(k))}</td>`).join('')}${m.rows.map((r, j) => {
                const v = r.values[i];
                return `<td class="${j === bi ? 'bel' : ''}${j === bi && selected(mi, i) ? ' pick' : ''}" ${cellAttrs(mi, i)}>${v == null ? '<span class="muted">—</span>' : num(v)}</td>`;
            }).join('')}</tr>`;
        }).join('');
        return `<div class="up-mxw"><table class="up-mx up-plist"><thead>
      <tr>${cols.map((k) => `<th rowspan="2" class="up-l-${k}">${P(`list.${k}`)}</th>`).join('')}<th colspan="${m.rows.length}" class="up-l-belts">${P('list.belts')}</th></tr>
      <tr>${m.rows.map((r, j) => `<th class="${j === bi ? 'bel' : ''}">${esc(r.belt)}</th>`).join('')}</tr></thead>
      <tbody>${body}</tbody></table></div>`;
    }
    const manualIndex = () => { const v = parseFloat(String(money.index).replace(/\s/g, '').replace(',', '.')); return Number.isFinite(v) && v > 0 ? v : null; };
    const autoIndex = () => (st.rates?.rub > 0 ? st.rates.rub : null);
    const indexOf = () => manualIndex() ?? autoIndex();
    const indexNote = () => (manualIndex() != null ? P('curNote', { k: num(indexOf(), 4), usd: usdRate() ? num(usdRate(), 4) : '—', date: rateDate() })
        : P('curNoteAuto', { k: num(indexOf(), 4), usd: usdRate() ? num(usdRate(), 4) : '—', date: rateDate() }));
    const usdRate = () => st.rates?.usd ?? null;
    const rateDate = () => (st.rates?.date ? String(st.rates.date).split('-').reverse().join('.') : '');
    async function loadRates() {
        if (st.rates)
            return;
        st.rates = {};
        try {
            st.rates = await apiGet('/cost/nbkr-rates');
        }
        catch {
            st.rates = {};
        }
        if (dead)
            return;
        scope.$$('.up-tools [data-up-index]').forEach((x) => { x.placeholder = autoIndex() ? num(autoIndex(), 4) : '—'; });
        renderCard();
    }
    const inCur = (rub, cur) => {
        if (rub == null)
            return null;
        if (cur === 'rub')
            return rub;
        const k = indexOf();
        if (k == null)
            return null;
        return cur === 'kgs' ? rub * k : usdRate() ? (rub * k) / usdRate() : null;
    };
    const curOn = (cur) => money.show.includes(cur);
    function colShorts(m) {
        const parts = m.columns.map((c) => tidy(c.label || '').split(' · '));
        const depth = Math.max(1, ...parts.map((x) => x.length));
        let lv = parts.map((x) => Array.from({ length: depth }, (_, i) => x[i] ?? ''));
        const axes = [];
        if (lv.length > 1) {
            for (let k = depth - 1; k >= 0; k--) {
                const v = lv[0][k];
                if (!v || !lv.every((r) => r[k] === v) || !lv.some((r) => r.some((x, i) => i !== k && x)))
                    continue;
                axes.unshift(v.replace(/,?\s*до$/i, ''));
                if (/(^|[\s,])до$/i.test(v))
                    lv = lv.map((r) => r.map((x, i) => (i === k + 1 && /^\d[\d\s]*$/.test(x) ? `до ${x}` : x)));
                lv = lv.map((r) => r.filter((_, i) => i !== k));
            }
        }
        return { labels: lv.map((r) => r.filter(Boolean).join(' · ')), axes };
    }
    const letters = (v) => String(v || '').split(/[,\s—–-]+/).filter(Boolean);
    const siblingFor = (d, i) => {
        if (st.separate)
            return null;
        if (st.keys)
            return st.variants.find((v) => v.variant === st.keys[st.matrix]?.[i]);
        if (st.matrix !== 0)
            return null;
        const c = currentMatrix(d)?.columns?.[i];
        return c?.variant ? (st.variants || []).find((v) => letters(v.variant).includes(c.variant)) : null;
    };
    const linked = (d) => (st.variants || []).length > 1 && (currentMatrix(d)?.columns || []).some((c, i) => c.variant && siblingFor(d, i));
    function pickCol(i, mi = st.matrix) {
        st.matrix = mi;
        const d = st.detail;
        st.variant = i;
        const sib = d && siblingFor(d, i);
        if (sib && String(sib.id) !== String(d.id))
            go(`${UPVS_HREF}?table=${encodeURIComponent(sib.id)}`, { replace: true });
        else
            renderCard();
    }
    function varSegHTML(d, withPrice) {
        const m = currentMatrix(d);
        if (!m || m.columns.length < 2 || listOf(m))
            return '';
        const { labels } = colShorts(m);
        const p = beltPrice(d);
        return `<div class="up-var"><span class="muted">${P('variant')}</span><div class="up-vseg" role="group">${m.columns.map((c, i) => `<button type="button" aria-pressed="${i === st.variant}" data-up-col="${i}">${c.variant ? `<b>${esc(c.variant)}</b>` : ''}${esc(labels[i] || '—')}</button>`).join('')}</div>
      ${withPrice && p != null ? `<span class="muted">${P('beltPrice', { belt: BELT })} <b class="up-strong">${num(p)}</b> ${esc(T('rubPer', { unit: unitLabel(m.unit) || m.unit_raw || '' }))}</span>` : ''}</div>`;
    }
    const beltPrice = (d) => zonePrice(d, currentMatrix(d), BELT, st.variant);
    const SPEC = [
        ['floors', /^(?:здани[еяй]|сооружени[ея])\s+(.*этажн\S*.*)$/i, null],
        ['found', /^фундамент\S*\s+(.*)$/i, /фундамент/i],
        ['walls', /^стены\s+(.*)$/i, /стен/i],
        ['frame', /^(?:каркас\S*|колонны)\s+(.*)$/i, /каркас|колонн/i],
        ['slabs', /^перекрыти\S*\s+(.*)$/i, /перекрыт/i],
        ['cover', /^покрыти\S*\s+(.*)$/i, /покрыт|перекрыт/i],
        ['roof', /^(?:кровл|крыш)\S*\s+(.*)$/i, /кровл|крыш/i],
        ['floor', /^полы\s+(.*)$/i, /^полы/i],
        ['open', /^(?:окна|проемы|двери)\S*\s+(.*)$/i, /проем|окна/i],
        ['eq', /оборудован\S*\s+(.*)$/i, /сантехн|электротехн|благоустр/i],
        ['cap', /^группа капитальности\s+(.+)/i, null],
    ];
    const nominative = (w) => w.trim().replace(/ием$/, 'ие').replace(/цией$/, 'ция').replace(/ией$/, 'ия').replace(/ой$/, 'а').replace(/ом$/, '').replace(/ами$/, 'а');
    function specOf(d) {
        const els = d.elements || [];
        const rows = [], rest = [];
        const sentences = String(d.description || '').replace(/\n/g, ' ').split(/\.\s+|\.$/)
            .flatMap((x) => x.split(/,\s+(?=покрыти|кровл|полы)/i)).map((x) => x.trim()).filter(Boolean);
        for (const x of sentences) {
            const hit = SPEC.find(([, rx]) => rx.test(x));
            if (!hit) {
                rest.push(x);
                continue;
            }
            const val = x.match(hit[1])[1].replace(/\.$/, '');
            const el = hit[2] ? els.find((e) => hit[2].test(e.name)) : null;
            rows.push({ key: hit[0] === 'frame' && /^колонны/i.test(x) ? 'columns' : hit[0], val, el });
        }
        return { rows, rest };
    }
    const cap1 = (x) => x.charAt(0).toUpperCase() + x.slice(1);
    function materialOf(spec, name) {
        const rs = spec.rows.filter((r) => r.el?.name === name && r.key !== 'eq');
        return rs.length > 1 ? rs.map((r) => `${P('spec.' + r.key).toLowerCase()} — ${r.val}`).join(', ') : rs.map((r) => cap1(r.val)).join('');
    }
    function weightChoices(d) {
        return `<div class="up-var"><span class="muted">${P('tab.weights')}</span><div class="up-vseg" role="group">${st.variants.map((v) => `<button type="button" aria-pressed="${String(v.id) === String(d.id)}" data-up-variant="${v.id}">${esc(v.variant || '—')}</button>`).join('')}</div></div>`;
    }
    function weightsTab(d) {
        const sw = linked(d) ? varSegHTML(d, true)
            : !st.separate && st.variants?.length > 1 ? weightChoices(d) : '';
        const els = [...(d.elements || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
        if (!els.length)
            return rawKind(d) === 'weights' ? sourceTablesHTML(d) : `${sw}<div class="up-note">${P('noWeights')}</div>`;
        const sum = els.reduce((a, e) => a + (e.weight || 0), 0);
        const spec = specOf(d);
        const p = beltPrice(d);
        const unit = unitLabel(currentMatrix(d)?.unit) || currentMatrix(d)?.unit_raw || '';
        const R = 64, C = 2 * Math.PI * R;
        let off = 0;
        const arcs = els.map((e, i) => {
            const len = ((e.weight || 0) / (sum || 1)) * C;
            const arc = `<circle class="up-arc" data-k="${i}" r="${R}" cx="80" cy="80" fill="none" stroke="var(${TONES[i % TONES.length]})" stroke-width="22"
        stroke-dasharray="${Math.max(0, len - (els.length > 1 ? 2 : 0)).toFixed(2)} ${C.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 80 80)"/>`;
            off += len;
            return arc;
        }).join('');
        const curs = p != null ? CURS.filter(curOn) : [];
        if (curs.some((c) => c !== 'rub'))
            loadRates();
        const curSeg = p != null ? `<span class="up-curs" role="group" aria-label="${esc(T('curTitle'))}">${CURS.map((c) => `<button type="button" data-up-cur="${c}" aria-pressed="${curs.includes(c)}">${P('cur.' + c)}</button>`).join('')}</span>` : '';
        const askIndex = curs.some((c) => c !== 'rub') && indexOf() == null
            ? `<label class="up-idx up-idx-in">${P('needIndexHere')}<span>${P('indexLabel')}</span><input inputmode="decimal" data-up-index value="${esc(money.index)}" placeholder="—" aria-label="${esc(T('indexTitle'))}">${P('cur.kgs')}</label>` : '';
        const price = st.separate && p != null ? `${P('beltPrice', { belt: BELT })} <b>${num(p)} ${esc(T('rubPer', { unit }))}</b>` : P('curTitle');
        const content = `${curSeg ? `<div class="up-currency-row">${price}${curSeg}</div>` : ''}${askIndex}
      <div class="up-pie" data-up-pie><svg viewBox="0 0 160 160" aria-hidden="true">${arcs}<text x="80" y="86" text-anchor="middle" class="up-pie-n" data-total="${num(sum)} %">${num(sum)} %</text><text x="80" y="104" text-anchor="middle" class="up-pie-cap"></text></svg>
        <div class="up-pl" style="--currencies:${curs.length}">${curs.length ? `<div class="up-prh"><span></span><span>${P('wearEl')}</span><span>${P('wearW')}</span>${curs.map((c) => `<span>${esc(T('curPer.' + c, { unit }))}</span>`).join('')}</div>` : ''}${els.map((e, i) => {
            const mat = materialOf(spec, e.name);
            const part = (p * (e.weight || 0)) / 100;
            return `<div class="up-pr" data-k="${i}" data-v="${num(e.weight)} %" data-n="${esc(e.name)}"><span class="up-sw" style="background:var(${TONES[i % TONES.length]})"></span>
          <span class="up-pn">${esc(e.name)}${mat ? `<small>${esc(mat)}</small>` : ''}</span><b>${num(e.weight)} %</b>${curs.map((c) => `<span class="up-rub" data-unit="${esc(T('curPer.' + c, { unit }))}">${inCur(part, c) == null ? '—' : num(inCur(part, c))}</span>`).join('')}</div>`;
        }).join('')}</div></div>
      ${curs.length ? `<p class="up-capt">${P('weightsRubHint', { belt: BELT })}${curs.some((c) => c !== 'rub') && indexOf() != null ? ` ${indexNote()}` : ''}</p>` : ''}`;
        return sw + sections([['shares', T('weightsTitle'), content, true, T('sumIs', { v: num(sum) })]]);
    }
    function descTab(d) {
        const spec = specOf(d);
        const place = `<div class="up-place">${[d.collection_name, sectionText(d.section || ''), d.table_no ? T('table', { v: d.table_no }) : '']
            .filter(Boolean).map((x) => `<span>${esc(x)}</span>`).join('')}</div>`;
        const extra = [
            d.notes?.length && ['notes', T('tableNotes'), d.notes.map((n) => `<div class="up-note">${esc(n)}</div>`).join('')],
            ['place', T('place'), place, false],
        ];
        const source = String(d.description || '').split('\n').filter(Boolean).map((x) => `<p>${esc(x)}</p>`).join('');
        if (spec.rows.length < 2)
            return sections([
                ['description', T('description'), source || `<p class="muted">${P('noDescription')}</p>`], ...extra,
            ]);
        const cell = (r) => {
            if (r.key === 'eq')
                return `<span class="up-chips2">${r.val.split(/,\s*|\s+и\s+/).filter(Boolean).map((x) => `<span>${esc(nominative(x))}</span>`).join('')}</span>`;
            if (r.key === 'cap')
                return `<span class="up-capg"><b>${esc(r.val)}</b>${P('capWord')}</span>`;
            return esc(cap1(r.val));
        };
        const passport = `
      <div class="up-spec">${spec.rows.map((r) => `<div class="k">${P('spec.' + r.key)}</div><div class="v">${cell(r)}</div><div class="p">${r.el ? `<b>${num(r.el.weight)} %</b> ${P('ofWeights')}` : ''}</div>`).join('')}</div>
      ${spec.rest.length ? `<p class="up-capt">${esc(spec.rest.join('. '))}.</p>` : ''}
    `;
        return sections([
            ['spec', T('specTitle'), passport],
            ['source', T('specSource'), source, false], ...extra,
        ]);
    }
    const sectionKey = (x) => String(x || '').split('.')[0].trim().toLowerCase();
    function rulesOf(d, items) {
        const own = items.filter((x) => !x.section || sectionKey(x.section) === sectionKey(d.section));
        const rules = [], examples = [], rest = [];
        for (const x of own) {
            let ex = null;
            for (const par of String(x.text || '').split(/\n\s*\n/).map((y) => y.trim()).filter(Boolean)) {
                if (/^Пример\s*\d/i.test(par)) {
                    ex = { title: par, body: [] };
                    examples.push(ex);
                    continue;
                }
                if (ex && (/=/.test(par) || /^(где|пользуясь|согласно|находим|расч[её]т|требуется|при этом)/i.test(par))) {
                    ex.body.push(par);
                    continue;
                }
                ex = null;
                if (/^Таблица\s+\d+\.?$|^_{3,}|^\*|^[IVX]+\s+—/.test(par))
                    continue;
                const k = /коэффициент\S*\s+(\d+,\d+)/i.exec(par);
                const plus = /увеличени\S*\s+на\s+(\d+(?:,\d+)?)\s*%/i.exec(par);
                const minus = /уменьш\S*\s+на\s+(\d+(?:,\d+)?)\s*%/i.exec(par);
                const badge = k ? { k: `×${k[1]}`, cls: '' } : plus ? { k: `+${plus[1]} %`, cls: 'plus' } : minus ? { k: `−${minus[1]} %`, cls: '' }
                    : /не учтен|не следует|распространя|экстраполяц|учтены затраты|принимать по/i.test(par) ? { k: T('ruleNote'), cls: 'info' } : null;
                if (!badge) {
                    rest.push(par);
                    continue;
                }
                const title = ruleTitle(par), same = rules.find((r) => r.text === par);
                if (same) {
                    if (!same.from.includes(x.name))
                        same.from += ` · ${x.name}`;
                    continue;
                }
                rules.push({ ...badge, title, text: par, from: x.name, basement: Boolean(k) && /подвал/i.test(par), coef: k ? Number(k[1].replace(',', '.')) : null });
            }
        }
        return { rules, examples, rest, others: items.length - own.length };
    }
    function ruleTitle(par) {
        const known = [[/^К каждой таблице.*группа капитальности/i, 'rt.capital'], [/подвал/i, 'rt.basement'], [/10-го территориального пояса/i, 'rt.belt10'], [/встроенн\S* котельн/i, 'rt.boiler'], [/блоков|туфа|ракушечника/i, 'rt.stone'],
            [/кровел\S* из материалов/i, 'rt.roof'], [/превышающих объем/i, 'rt.bigger'], [/учтены затраты/i, 'rt.included'], [/климатическ\S* район/i, 'rt.climate']];
        const hit = known.find(([rx]) => rx.test(par));
        if (hit)
            return T(hit[1]);
        const first = par.split(/(?<=[.:])\s/)[0];
        return first.length > 90 ? first.slice(0, 88) + '…' : first;
    }
    function adjTab(d) {
        const box = st.texts[d.collection];
        const capts = (d.adjust || []).map((tb) => String(tb.caption || '').trim());
        const notes = (d.notes || []).filter((n) => !capts.some((c) => c && (c.includes(n.trim()) || n.trim().includes(c))));
        const parts = [
            ...(d.adjust || []).map((tb, i) => ['table-' + i, tidy(tb.caption) || T('adjTables'), rawTableHTML({ cells: tb.cells }, true), i === 0]),
            notes.length && ['notes', T('tableNotes'), notes.map((n) => `<div class="up-note">${esc(n)}</div>`).join('')],
        ];
        if (!box || (!box.items && !box.error))
            return sections(parts) + skeletonHTML({ key: 'upvs-texts', lines: true, rows: 4 });
        if (box.error)
            return sections(parts) + loadErrorHTML(box.error, { retryAttr: 'data-up-texts-retry' });
        if (!box.items.length)
            return sections(parts) + `<p class="muted">${P('noTexts')}</p>`;
        const { rules, examples, rest, others } = rulesOf(d, box.items);
        const other = box.items.filter((x) => x.section && sectionKey(x.section) !== sectionKey(d.section));
        return sections([...parts,
            rules.length && ['rules', T('rulesTitle', { code: d.collection }), `<p class="up-capt">${P('rulesHint')}</p>
      <div class="up-rules">${rules.map((r, i) => {
                    const id = 'rule-' + i;
                    const open = st.folds.get(id) ?? (i === 0);
                    return `<div class="up-rule">
          <button type="button" data-up-part="${id}" aria-expanded="${open}">
            <span class="up-rk ${r.cls}">${esc(r.k)}</span><b>${esc(r.title)}</b>${chevron}
          </button>
          <div class="up-fold" ${open ? '' : 'inert'}><div><p>${esc(r.text)}</p><small>${esc(r.from)}</small></div></div>
        </div>`;
                }).join('')}</div>`, true, String(rules.length)],
            examples.length && ['examples', T('examplesTitle'), examples.map((e) => {
                    const f = e.body.find((y) => /=/.test(y));
                    return `<details class="up-ex"><summary>${esc(e.title.split(/(?<=\.)\s/).slice(0, 2).join(' '))}</summary>${f ? `<div class="up-fx">${esc(f.split(/,\s*где/)[0])}</div>` : ''}${e.body.map((y) => `<p>${esc(y)}</p>`).join('')}</details>`;
                }).join(''), false, String(examples.length)],
            (rest.length || others) && ['rest', T('restTitle', { n: rest.length, m: others }),
                rest.map((y) => `<p>${esc(y)}</p>`).join('') + other.map((x) => `<details class="up-tech"><summary>${esc(x.name)}<small>${esc(sectionText(x.section))}</small></summary><div class="up-tx">${esc(x.text || '')}</div></details>`).join(''), false],
        ]) + `<p class="up-capt">${P('adjIntro')}</p>`;
    }
    const parseNum = (v) => parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.'));
    function calcTab(d) {
        loadRates();
        const m = currentMatrix(d);
        const p = beltPrice(d);
        const unit = unitLabel(m?.unit) || m?.unit_raw || T('unit.m3');
        const vol = parseNum(st.calc.vol), bas = parseNum(st.calc.bas) || 0;
        const { labels } = m ? colShorts(m) : { labels: [] };
        const lim = (m?.columns || []).map((c) => parseNum((/(\d[\d\s]*)\s*$/.exec(c.label || '') || [])[1]));
        const fits = Number.isFinite(vol) && lim.some(Number.isFinite) ? lim.findIndex((n) => n >= vol + bas) : -1;
        const want = fits >= 0 ? fits : Number.isFinite(vol) && lim.some(Number.isFinite) ? lim.length - 1 : st.variant;
        const box = st.texts[d.collection];
        const rule = box?.items ? rulesOf(d, box.items).rules.find((r) => r.basement && r.coef) : null;
        const base = Number.isFinite(vol) && p != null ? vol * p : null;
        const full = base == null ? null : base + (rule && bas ? bas * p * rule.coef : 0);
        const els = [...(d.elements || [])].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0));
        const wear = els.reduce((a, e) => a + ((e.weight || 0) * (parseNum(st.calc.wear[e.name]) || 0)) / 100, 0);
        const step = (n, title, hint, right, off) => `<div class="up-st${off ? ' off' : ''}"><span class="n">${n}</span><span class="h">${title}<small>${hint}</small></span><span class="v">${right}</span></div>`;
        let n = 0;
        const steps = `<div class="up-steps">
        ${step(++n, P('volumeOf', { unit }), P('volumeHint'), `<input class="input" inputmode="decimal" data-up-calc="vol" value="${esc(st.calc.vol)}" placeholder="0" aria-label="${esc(T('volumeOf', { unit }))}">`)}
        ${m && m.columns.length > 1 ? step(++n, P('variantStep'), want !== st.variant ? `${P('variantSuggest')} <button type="button" class="up-more" data-up-col="${want}">«${esc(m.columns[want]?.variant || want + 1)}» ${esc(labels[want] || '')}</button>` : P('variantOk'), `«${esc(m.columns[st.variant]?.variant || st.variant + 1)}» ${esc(labels[st.variant] || '')}`) : ''}
        ${step(++n, P('unitPrice', { belt: BELT }), p != null && inThousands(d, m) ? `${P('priceHint')} · ${num(p / 1000, 5)} × 1 000` : P('priceHint'), p != null ? `${num(p)} ${esc(T('rub'))}` : esc(T('noCost')))}
        ${rule ? step(++n, P('basementStep'), P('basementHint', { k: num(rule.coef) }), `<input class="input" inputmode="decimal" data-up-calc="bas" value="${esc(st.calc.bas)}" placeholder="${esc(T('none'))}" aria-label="${esc(T('basementStep'))}">`, !bas) : ''}
        ${step(++n, P('flowBase'), Number.isFinite(vol) && p != null ? `${num(vol, 0)} × ${num(p)}${rule && bas ? ` + ${num(bas, 0)} × ${num(p)} × ${num(rule.coef)}` : ''}` : P('volumeFirst'), full != null ? `${num(full, 0)} ${esc(T('rub1969'))}` : '—')}
        ${indexOf() == null ? step(++n, P('flowIndex'), P('indexMissing'), '—', true)
            : step(++n, manualIndex() != null ? P('indexStep', { k: num(indexOf(), 4) }) : P('indexStepAuto', { k: num(indexOf(), 4) }), usdRate() ? P('usdHint', { usd: num(usdRate(), 4), date: rateDate() }) : P('indexHint'), full != null ? `${num(full * indexOf(), 0)} ${esc(T('cur.kgs'))}${usdRate() ? `<small>${num((full * indexOf()) / usdRate(), 0)} $</small>` : ''}` : '—')}
      </div>`;
        const wearTable = `<p class="up-capt">${P('wearHint')}</p>
      <div class="up-mxw"><table class="up-wear"><thead><tr><th>${P('wearEl')}</th><th>${P('wearW')}</th><th>${P('wearPct')}</th><th>${P('wearPart')}</th></tr></thead>
        <tbody>${els.map((e) => {
            const x = parseNum(st.calc.wear[e.name]) || 0;
            return `<tr><td>${esc(e.name)}</td><td>${num(e.weight)} %</td>
          <td><input class="input" inputmode="decimal" data-up-calc="wear" data-up-el="${esc(e.name)}" value="${esc(st.calc.wear[e.name] ?? '')}" placeholder="0" aria-label="${esc(T('wearPct'))}: ${esc(e.name)}"></td>
          <td>${num(((e.weight || 0) * x) / 100, 1)} %<span class="up-wbar2"><i style="width:${Math.min(100, x)}%"></i></span></td></tr>`;
        }).join('')}</tbody>
        <tfoot><tr><td>${P('wearTotal')}</td><td>${num(els.reduce((a, e) => a + (e.weight || 0), 0))} %</td><td></td><td>${num(wear, 1)} %</td></tr></tfoot></table></div>`;
        return sections([
            ['base', T('calcTitle'), steps],
            els.length && ['wear', T('wearTitle'), wearTable, true, num(wear, 1) + ' %'],
        ]) + (els.length ? `<div class="up-total"><span>${P('restCost')}</span><b>${full != null ? `${num(full * (1 - wear / 100), 0)} ${esc(T('rub1969'))}` : '—'}${full != null && indexOf() != null
            ? `<small>${num(full * (1 - wear / 100) * indexOf(), 0)} ${esc(T('cur.kgs'))}${usdRate() ? ` · ${num((full * (1 - wear / 100) * indexOf()) / usdRate(), 0)} $` : ''}</small>` : ''}</b></div>` : '');
    }
    function tabsOf(d) {
        const raw = rawKind(d);
        return TABS.filter((k) => (k === 'cost' ? d.costs?.length || raw === 'cost'
            : k === 'weights' ? d.elements?.length || raw === 'weights'
                : k === 'calc' ? d.costs?.length : true));
    }
    function reviewHTML(d) {
        const kinds = (d.review || []).filter((k) => REVIEW.includes(k));
        if (!kinds.length)
            return '';
        return `<div class="up-note warn up-review"><b>${P('reviewTitle')}</b>${kinds.map((k) => `<span>${P('review.' + k)}</span>`).join('')}</div>`;
    }
    function cardBodyHTML() {
        if (st.detailLoading)
            return skeletonHTML({ key: 'upvs-card', lines: true, rows: 8 });
        if (st.detailError)
            return loadErrorHTML(st.detailError, { retryAttr: 'data-up-detail-retry' });
        const d = st.detail;
        if (!d)
            return '';
        const tabs = tabsOf(d);
        if (!tabs.includes(st.tab))
            st.tab = tabs[0];
        const choose = st.separate && ['weights', 'calc'].includes(st.tab) ? weightChoices(d) : '';
        const warning = st.separate && ['cost', 'weights', 'calc'].includes(st.tab)
            ? `<div class="up-note warn">${P('checkVariant')}</div>` : '';
        return reviewHTML(d) + warning + choose + ({ cost: costTab, weights: weightsTab, desc: descTab, adj: adjTab, calc: calcTab })[st.tab](d);
    }
    function cardHTML() {
        const d = st.detail;
        const open = st.sel != null;
        const head = d && !st.detailLoading ? `<div class="up-crumbs">${codeChip(d.collection)}<span>${esc(sectionText(d.section || '') || '—')}</span><span class="up-sp"></span>
        <button type="button" class="up-ib" data-up-step="-1" aria-label="${esc(T('prev'))}" title="${esc(T('prev'))}">↑</button>
        <button type="button" class="up-ib" data-up-step="1" aria-label="${esc(T('next'))}" title="${esc(T('next'))}">↓</button>
        <button type="button" class="up-ib" data-up-close aria-label="${esc(T('closeCard'))}" title="${esc(T('closeCard'))}">✕</button></div>
      <h2>${d.table_no ? `<span class="up-no">${esc(T('table', { v: d.table_no }))}</span>` : ''}${esc(d.name)}</h2>
      <div class="up-pills">
        ${d.costs?.length ? `<span class="up-pill c">${esc(T('costOf', { unit: unitLabel(currentMatrix(d).unit) || currentMatrix(d).unit_raw || '' }))}</span>` : `<span class="up-pill">${P('onlyWeights')}</span>`}
        ${d.elements?.length ? `<span class="up-pill w">${esc(T('weightsN', { n: d.elements.length }))}</span>` : ''}
        ${d.cap_group ? `<span class="up-pill">${esc(T('capGroup', { v: d.cap_group }))}</span>` : ''}
        ${d.review?.length ? `<span class="up-pill r">${P('reviewPill')}</span>` : ''}
        ${d.source_url ? `<a class="up-pill" href="${esc(d.source_url)}" target="_blank" rel="noopener noreferrer">${P('source')} ↗</a>` : ''}
      </div>
      <div class="up-tabs" role="tablist">${tabsOf(d).map((k) => `<button type="button" role="tab" aria-selected="${st.tab === k}" data-up-tab="${k}">${P('tab.' + k)}</button>`).join('')}</div>`
            : `<div class="up-crumbs"><span class="up-sp"></span><button type="button" class="up-ib" data-up-close aria-label="${esc(T('closeCard'))}">✕</button></div>`;
        return `<aside class="up-card${open ? ' open' : ''}" aria-label="${esc(T('card'))}" ${open ? '' : 'inert'}>${GRIP('card')}
      <div class="up-ch">${head}</div>
      <div class="up-cb" data-up-cb>${cardBodyHTML()}</div>
      <div class="up-cf"><small>${P('readOnly')}</small><span class="up-sp"></span>
        <button type="button" class="btn btn-ghost btn-sm" data-up-export-one ${d ? '' : 'disabled'}>${EXPORT_ICON}${P('exportOne')}</button></div>
    </aside>`;
    }
    function render() {
        if (dead)
            return;
        setCrumbs([{ label: t('cards.home'), to: MENU_HREF }, { label: t('cost.upvs.page'), current: true }]);
        const focus = document.activeElement?.matches?.('[data-up-q]') ? document.activeElement.selectionStart : null;
        scope.setHTML(`<div class="up" style="${paneVars()}">
      <div class="up-tools">
        <div class="upvs-heading"><h1>${P('page')}</h1><span class="up-sub">${st.total == null ? '' : P('sub', { colls: st.cols.length, n: st.total.toLocaleString('ru-RU') })}</span></div>
        <label class="up-search">${SEARCH_ICON}<input type="search" data-up-q value="${esc(st.q)}" placeholder="${esc(T('searchPurpose'))}" aria-label="${esc(T('searchPurpose'))}" autocomplete="off"></label>
        <span class="up-belt" title="${esc(T('beltTitle'))}">${P('beltIs', { belt: BELT })}</span>
        <label class="up-idx" title="${esc(T('indexTitle'))}">${P('indexLabel')}<input inputmode="decimal" data-up-index value="${esc(money.index)}" placeholder="${autoIndex() ? num(autoIndex(), 4) : '—'}" aria-label="${esc(T('indexTitle'))}">${P('cur.kgs')}</label>
      </div>
      <div class="up-work">
        <div class="up-cols" data-up-cols>${colsPanelHTML()}</div>
        <div class="up-main">
          <div class="up-bar"><div class="up-chips" data-up-chips>${chipsHTML()}</div><span class="up-sp"></span>
            <button type="button" class="btn btn-ghost" data-up-export aria-haspopup="dialog">${EXPORT_ICON}${P('export')}</button>${columnButton()}</div>
          <div class="up-tblw" data-up-tblw>${tableHTML()}</div>
        </div>
      </div>
      ${cardHTML()}
    </div>`);
        bindTools(scope.root, () => ({ layout: layoutOf(), redraw: renderTable }));
        bindTable();
        if (focus != null) {
            const q = scope.$('[data-up-q]');
            if (q) {
                q.focus();
                q.setSelectionRange(focus, focus);
            }
        }
    }
    function renderTable() {
        const box = scope.$('[data-up-tblw]');
        if (!box)
            return render();
        box.innerHTML = tableHTML();
        const chips = scope.$('[data-up-chips]');
        if (chips)
            chips.innerHTML = chipsHTML();
        bindTable();
    }
    function renderCols() {
        const box = scope.$('[data-up-cols]');
        if (box) {
            box.innerHTML = colsPanelHTML();
            bindFilters();
        }
    }
    function renderCard() {
        const old = scope.$('.up-card');
        if (!old)
            return render();
        const tmp = document.createElement('div');
        tmp.innerHTML = cardHTML();
        const next = tmp.firstElementChild;
        const prev = old.querySelector('[data-up-cb]');
        const keep = prev && !st.detailLoading && old.querySelector(`[data-up-tab="${st.tab}"][aria-selected="true"]`);
        const scrollTop = keep ? prev.scrollTop : 0;
        const scrollers = '.up-mxw, .up-vseg, .up-pl';
        const left = keep ? Array.from(prev.querySelectorAll(scrollers), (el) => el.scrollLeft) : [];
        if (keep)
            next.classList.add('up-refresh');
        old.replaceWith(next);
        if (keep)
            next.querySelectorAll(scrollers).forEach((el, i) => { if (left[i])
                el.scrollLeft = left[i]; });
        const tabs = next.querySelector('.up-tabs');
        const active = tabs?.querySelector('[aria-selected=true]');
        if (active && tabs.scrollWidth > tabs.clientWidth)
            tabs.scrollLeft = active.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2;
        if (scrollTop)
            next.querySelector('[data-up-cb]').scrollTop = scrollTop;
    }
    function markSelected() {
        scope.$$('[data-up-row]').forEach((tr) => tr.classList.toggle('sel', tr.dataset.upRow === st.sel));
    }
    function bindFilters() {
        const rail = scope.$('[data-up-fields]');
        if (rail)
            rail.parentElement.ontoggle = () => { filtersOpen = rail.parentElement.open; };
        const defs = { ...fields };
        const values = { ...st.fields };
        const cols = columnsDefs();
        for (const { key, funnel } of cols) {
            if (!funnel)
                continue;
            if (funnel === 'cost') {
                defs[key] = { kind: 'number' };
                if (fOn(funnel))
                    values[key] = { from: st.f.cost[0] ?? '', to: st.f.cost[1] ?? '', exact: st.f.costExact };
            }
            else {
                defs[key] = { kind: 'list', hint: funnel === 'has' ? P('hasHint') : undefined, options: filterOptions(funnel).map(([value, label]) => ({ value, label })) };
                if (fOn(funnel))
                    values[key] = [...st.f[funnel]];
            }
        }
        bindTableFilters(scope.$('[data-up-tbl]') || rail, {
            id: 'upvs', defs, values, cols, rail,
            groups: [[t('pages.ft.g.books'), 'collection'], [t('pages.ft.g.features'), 'unit cost cap has']],
            change: (_, key, value) => {
                const funnel = cols.find(c => c.key === key)?.funnel;
                if (funnel === 'cost') {
                    st.f.costExact = !!value?.exact;
                    st.f.cost = ['from', 'to'].map(k => value?.[k] !== '' && value?.[k] != null ? Number(value[k]) : null);
                }
                else if (funnel)
                    st.f[funnel] = new Set(value || []);
                else
                    st.fields = withoutField(st.fields, key, value);
                st.page = 1;
                loadRows();
            },
        });
    }
    function bindTable() {
        const tbl = scope.$('[data-up-tbl]');
        bindFilters();
        if (tbl)
            bindTableLayout(tbl, layoutOf(), { onOrder: () => renderTable() });
        scope.$$('th[data-sort]').forEach((th) => th.onclick = (e) => {
            if (e.target.closest('.col-grip, [data-up-fun]'))
                return;
            const key = th.dataset.sort;
            st.sort = st.sort?.key === key ? (st.sort.dir === 'asc' ? { key, dir: 'desc' } : null) : { key, dir: 'asc' };
            st.page = 1;
            loadRows();
        });
        scope.$$('[data-page-to]').forEach((b) => b.onclick = () => { st.page = Math.max(1, +b.dataset.pageTo); loadRows(); scope.$('[data-up-tbl]')?.scrollTo?.(0, 0); });
        const size = scope.$('[data-page-size]');
        if (size)
            size.onchange = () => { st.size = +size.value; savePageSize(SIZE_KEY, st.size); st.page = 1; loadRows(); };
    }
    const setPane = (k, w, save) => {
        const [, min, max] = PANE[k];
        paneW[k] = Math.round(Math.min(max, Math.max(min, w)));
        scope.$('.up')?.style.setProperty(`--up-${k}`, `${paneW[k]}px`);
        if (save)
            saveLayout('upvs.panes', paneW);
    };
    scope.on('pointerdown', '[data-up-grip]', (e, grip) => {
        if (e.button !== 0)
            return;
        e.preventDefault();
        const k = grip.dataset.upGrip;
        const dir = k === 'card' ? -1 : 1;
        const x0 = e.clientX;
        const w0 = paneW[k];
        const box = scope.$('.up');
        box.classList.add('up-dragging');
        try {
            grip.setPointerCapture(e.pointerId);
        }
        catch { }
        const move = (ev) => setPane(k, w0 + dir * (ev.clientX - x0), false);
        const done = () => {
            grip.removeEventListener('pointermove', move);
            grip.removeEventListener('pointerup', done);
            grip.removeEventListener('pointercancel', done);
            grip.removeEventListener('lostpointercapture', done);
            box.classList.remove('up-dragging');
            setPane(k, paneW[k], true);
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', done);
        grip.addEventListener('pointercancel', done);
        grip.addEventListener('lostpointercapture', done);
    });
    scope.on('dblclick', '[data-up-grip]', (e, grip) => setPane(grip.dataset.upGrip, PANE[grip.dataset.upGrip][0], true));
    scope.on('keydown', '[data-up-grip]', (e, grip) => {
        const k = grip.dataset.upGrip;
        const step = (e.shiftKey ? 64 : 16) * (k === 'card' ? -1 : 1);
        const to = { ArrowLeft: paneW[k] - step, ArrowRight: paneW[k] + step }[e.key];
        if (to == null)
            return;
        e.preventDefault();
        setPane(k, to, true);
    });
    function filterOptions(kind) {
        return kind === 'coll' ? (st.cols || []).map((c) => [c.code, `${c.code} · ${c.info.title || ''}`])
            : kind === 'unit' ? [...UNITS.map((u) => [u, unitLabel(u)]), ['', T('noUnit')]]
                : kind === 'cap' ? [...CAPS.map((c) => [c, T('capGroup', { v: c })]), ['', T('noCap')]]
                    : HAS.map((h) => [h, T('has.' + h)]);
    }
    function openExport(anchor, one) {
        const columns = EXPORT_COLUMNS();
        const labels = Object.fromEntries(UNITS.map((u) => [`unit:${u}`, unitLabel(u)]));
        const path = '/cost/upvs-tables/export?' + queryOf(false);
        const title = one && st.detail ? `${T('page')} ${st.detail.collection} ${T('table', { v: st.detail.table_no || '' })}` : T('page');
        const ids = one && st.detail ? [st.detail.id] : undefined;
        const context = [st.q.trim() && `${T('chip.q')}: ${st.q.trim()}`, st.coll && `${T('col.collection')}: ${st.coll}`, ...[...scope.$$('.up-fchip')].map((c) => c.textContent.replace('✕', '').trim())]
            .filter(Boolean);
        openExportDialog({
            anchor, storeKey: 'upvs', title, columns, screen: layoutColumns(layoutOf()).flatMap((c) => exportKeys[c.key] || [c.key]),
            counts: { all: one ? 1 : st.count, page: one ? undefined : st.rows.length },
            context: [...new Set(context)],
            text: (key, row) => row[key],
            loadSample: () => csvSample(apiPostText, parseCsv, path, { title, labels, ids: ids || st.rows.slice(0, 12).map((r) => r.id) }, columns),
            onExport: async (req) => {
                try {
                    const pageIds = req.scope === 'page' ? st.rows.map((r) => r.id) : undefined;
                    const { rows } = await apiDownload(path, { format: req.format, title, columns: req.columns, labels, look: req.look, options: req.options, pdf: req.pdf, ids: ids || pageIds });
                    host.toast?.(`${t('pages.rows.exported')} ${rows ?? ''}`, 'ok');
                    return rows;
                }
                catch (e) {
                    showFailure(e, { toast: host.toast, title: t('pages.export.failed') });
                    throw e;
                }
            },
        });
    }
    let qT = null;
    scope.on('input', '[data-up-q]', (e, el) => {
        clearTimeout(qT);
        qT = setTimeout(() => { st.q = el.value; st.page = 1; loadRows(); }, 300);
    });
    scope.on('click', '[data-up-series]', (e, b) => {
        st.series = b.dataset.upSeries;
        if (st.coll && st.series && !st.coll.endsWith(st.series)) {
            st.coll = null;
            st.sec = null;
        }
        st.page = 1;
        renderCols();
        loadRows();
    });
    scope.on('click', '[data-up-coll]', (e, b) => {
        const code = b.dataset.upColl;
        st.coll = st.coll === code ? null : code;
        st.sec = null;
        st.page = 1;
        if (st.coll)
            loadSections(st.coll);
        renderCols();
        loadRows();
    });
    scope.on('click', '[data-up-uncoll]', () => { st.coll = null; st.sec = null; st.page = 1; renderCols(); loadRows(); });
    scope.on('click', '[data-up-sec]', (e, b) => {
        const i = b.dataset.upSec;
        st.sec = i === '' ? null : st.secs[st.coll].items[+i].section;
        st.page = 1;
        renderCols();
        loadRows();
    });
    scope.on('mouseover', '[data-up-info]', (e, b) => showInfo(b));
    scope.on('mouseout', '[data-up-info]', () => hideInfo());
    scope.on('focusin', '[data-up-info]', (e, b) => showInfo(b));
    scope.on('focusout', '[data-up-info]', () => hideInfo());
    scope.on('click', '[data-up-info]', (e, b) => { if (infoEl)
        hideInfo();
    else
        showInfo(b); });
    scope.on('click', '[data-up-unchip]', (e, b) => {
        const k = b.dataset.upUnchip;
        if (Object.hasOwn(fields, k))
            delete st.fields[k];
        else if (k === 'q') {
            st.q = '';
            const q = scope.$('[data-up-q]');
            if (q)
                q.value = '';
        }
        else if (k === 'cost')
            st.f.cost = [null, null];
        else
            st.f[k].clear();
        st.page = 1;
        loadRows();
    });
    scope.on('click', '[data-up-reset]', () => {
        st.fields = {};
        st.q = '';
        ['coll', 'unit', 'cap', 'has'].forEach((k) => st.f[k].clear());
        st.f.cost = [null, null];
        const q = scope.$('[data-up-q]');
        if (q)
            q.value = '';
        st.page = 1;
        loadRows();
    });
    scope.on('click', '[data-up-row]', (e, tr) => { if (!e.target.closest('a, button'))
        go(`${UPVS_HREF}?table=${encodeURIComponent(tr.dataset.upRow)}`); });
    scope.on('keydown', '[data-up-row]', (e, tr) => { if (e.key === 'Enter')
        go(`${UPVS_HREF}?table=${encodeURIComponent(tr.dataset.upRow)}`); });
    scope.on('click', '[data-up-close]', () => go(UPVS_HREF));
    scope.on('click', '[data-up-step]', (e, b) => {
        const i = st.rows.findIndex((r) => String(r.id) === st.sel);
        const n = st.rows[i + +b.dataset.upStep];
        if (n)
            go(`${UPVS_HREF}?table=${encodeURIComponent(n.id)}`, { replace: true });
    });
    const pieFocus = (pie, k) => {
        const n = pie.querySelector('.up-pie-n');
        const cap = pie.querySelector('.up-pie-cap');
        pie.classList.toggle('focus', k != null);
        pie.querySelectorAll('[data-k]').forEach((x) => x.classList.toggle('on', x.dataset.k === k));
        const row = k == null ? null : pie.querySelector(`.up-pr[data-k="${k}"]`);
        n.textContent = row ? row.dataset.v : n.dataset.total;
        const name = row ? row.dataset.n : '';
        cap.textContent = name.length > 18 ? name.slice(0, 17) + '…' : name;
    };
    scope.on('mouseover', '[data-up-pie] [data-k]', (e, el) => pieFocus(el.closest('[data-up-pie]'), el.dataset.k));
    scope.on('mouseout', '[data-up-pie] [data-k]', (e, el) => pieFocus(el.closest('[data-up-pie]'), null));
    scope.on('click', '[data-up-tab]', (e, b) => { st.tab = b.dataset.upTab; renderCard(); });
    scope.on('click', '[data-up-part]', (e, b) => {
        const id = b.dataset.upPart;
        const open = b.getAttribute('aria-expanded') !== 'true';
        if (id.includes('-'))
            st.folds.set(id, open);
        else if (open)
            st.closed.delete(+id);
        else
            st.closed.add(+id);
        b.setAttribute('aria-expanded', String(open));
        b.nextElementSibling.inert = !open;
    });
    scope.on('click', '[data-up-focus]', (e, b) => {
        st.focusBelt = b.dataset.upFocus === '1';
        st.closed = new Set(st.detail.costs.map((_, i) => i).filter((i) => !st.focusBelt && i !== st.matrix));
        scope.$('[data-up-cb]').innerHTML = cardBodyHTML();
        scope.$(`[data-up-focus="${b.dataset.upFocus}"]`)?.focus({ preventScroll: true });
    });
    scope.on('click', '[data-up-var]', (e, td) => pickCol(+td.dataset.upVar, +td.dataset.upMatrix));
    scope.on('click', '[data-up-col]', (e, b) => pickCol(+b.dataset.upCol));
    scope.on('click', '[data-up-cur]', (e, b) => {
        const c = b.dataset.upCur;
        money.show = money.show.includes(c) ? money.show.filter((x) => x !== c) : [...money.show, c];
        saveMoney();
        renderCard();
        if (c !== 'rub' && indexOf() == null)
            scope.$('[data-up-cb] [data-up-index]')?.focus();
    });
    scope.on('input', '[data-up-index]', (e, el) => {
        money.index = el.value.trim();
        saveMoney();
        scope.$$('[data-up-index]').forEach((x) => { if (x !== el)
            x.value = el.value; });
        if (!el.closest('[data-up-cb]'))
            renderCard();
    });
    scope.on('change', '[data-up-index]', (e, el) => { if (el.closest('[data-up-cb]'))
        renderCard(); });
    scope.on('click', '[data-up-variant]', (e, b) => go(`${UPVS_HREF}?table=${encodeURIComponent(b.dataset.upVariant)}`, { replace: true }));
    scope.on('input', '[data-up-calc]', (e, el) => {
        const kind = el.dataset.upCalc, name = el.dataset.upEl;
        if (kind === 'wear')
            st.calc.wear[name] = el.value;
        else
            st.calc[kind] = el.value;
        const at = el.selectionStart;
        renderCard();
        const again = scope.$(kind === 'wear' ? `[data-up-calc="wear"][data-up-el="${CSS.escape(name)}"]` : `[data-up-calc="${kind}"]`);
        if (again) {
            again.focus({ preventScroll: true });
            again.setSelectionRange(at, at);
        }
    });
    scope.on('click', '[data-up-export]', (e, b) => openExport(b, false));
    scope.on('click', '[data-up-export-one]', (e, b) => openExport(b, true));
    scope.on('click', '[data-up-retry]', () => loadRows());
    scope.on('click', '[data-up-reload]', () => { st.cols = null; renderCols(); loadCols(); });
    scope.on('click', '[data-up-secs-retry]', () => { delete st.secs[st.coll]; loadSections(st.coll); });
    scope.on('click', '[data-up-detail-retry]', () => { if (st.sel)
        loadDetail(st.sel); });
    scope.on('click', '[data-up-texts-retry]', () => { if (st.detail) {
        delete st.texts[st.detail.collection];
        loadTexts(st.detail.collection);
        renderCard();
    } });
    const onKey = (e) => {
        if (e.key === 'Escape') {
            if (infoEl) {
                hideInfo();
                return;
            }
            if (st.sel && !document.querySelector('.xpd'))
                go(UPVS_HREF);
            return;
        }
        if (!st.sel || /INPUT|SELECT|TEXTAREA/.test(document.activeElement?.tagName || ''))
            return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const i = st.rows.findIndex((r) => String(r.id) === st.sel);
            const n = st.rows[i + (e.key === 'ArrowDown' ? 1 : -1)];
            if (n) {
                e.preventDefault();
                go(`${UPVS_HREF}?table=${encodeURIComponent(n.id)}`, { replace: true });
            }
        }
    };
    document.addEventListener('keydown', onKey);
    function applyRoute(r) {
        const id = r.query && r.query.table;
        if (id && String(id) !== st.sel)
            loadDetail(id);
        else if (!id && st.sel) {
            st.sel = null;
            st.detail = null;
            st.variants = null;
            renderCard();
            markSelected();
        }
    }
    render();
    loadCols();
    loadRows();
    applyRoute(host.route);
    if (scope.root.closest('.mshell'))
        loadRates().then(() => { if (!dead)
            renderTable(); });
    return {
        onRoute: applyRoute,
        destroy() {
            dead = true;
            hideInfo();
            document.removeEventListener('keydown', onKey);
        },
    };
}
