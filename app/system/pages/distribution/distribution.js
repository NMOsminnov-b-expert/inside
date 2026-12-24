import { tableTools, bindTools, cellText } from '../../kernel/tableTools.js';
import { CATEGORIES, WORK, workStatuses, initialStatus, statusLabel } from './scope.js';
import { bindTableFilters, matchesFields, hasFields, withoutField } from '../../kernel/tableFilters.js';
import { t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
import { toast } from '../../kernel/toast.js';
import { showFailure } from '../../kernel/failure.js';
import { apiGet, apiPost, listQuery } from '../../kernel/api.js';
import { confirmDialog } from '../../kernel/dialog.js';
import { getFormatLocale } from '../../localization/index.js';
import { MENU_HREF } from '../../kernel/router.js';
import { setActiveNav } from '../../shell/shellStore.js';
import { headHTML, rowsHTML, pagerHTML, pageCountOf, PAGE_SIZES } from '../../kernel/dataTable.js';
import { columnVarsStyle, columnWidth, bindColumnResize, tableLayout, layoutColumns, saveColumns } from '../../kernel/columns.js';
import { createSectionState, toggleFacet, facetsHeadHTML, facetOptionHTML, facetSectionHTML } from '../../kernel/facetsPanel.js';
import { emptyOptionHTML, isEmptyValue } from '../../kernel/emptyOption.js';
import { openLayer } from '../../kernel/layers.js';
import { bindSheetDrag, sheetLeave } from '../../kernel/sheetDrag.js';
import { holdSheetHistory } from '../../shell/sheetHistory.js';
const T = (k, p) => t('pages.dist.' + k, p);
const COLS_KEY = 'inside.dist.columns';
const STORE = 'inside.dist';
const TONES = ['--tone-blue', '--tone-teal', '--tone-violet', '--tone-amber', '--tone-green', '--tone-rose', '--tone-slate'];
const OI_KINDS = ['land', 'house', 'apartment', 'outbuilding', 'nonres'];
const ACTIONS = ['move', 'free', 'all', 'level', 'release', 'complex'];
const ACT_ICON = { move: 'M2 5h9M8 2l3 3-3 3M14 11H5M8 8l-3 3 3 3', free: 'M8 2v8M5 7l3 3 3-3M2 13h12', all: 'M2 8h11M10 4l4 4-4 4', level: 'M2 5h12M2 8h12M2 11h12', release: 'M14 8H3M6 4 2 8l4 4', complex: 'M4 4l8 8M12 4l-8 8' };
const SOURCES = ['', 'ml', 'manual'];
const LOADS = ['over', 'norm', 'under'];
const KINDS = { estate: ['land', 'house', 'apartment', 'nonres', 'production', 'undefined'], vehicle: ['vehicle'], mechanisms: ['mechanisms'] };
const KIND_TONES = ['--tone-blue', '--tone-teal', '--tone-violet', '--tone-amber', '--tone-rose', '--tone-slate'];
const kindLabel = (k) => T('ok.' + k);
const CHEVRON = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 4 4 4-4 4"/></svg>';
const initials = (n) => String(n || '').split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
const short = (n) => { const [a, b] = String(n || '').split(/\s+/); return b ? `${a} ${b[0]}.` : a || ''; };
const svg = (d, s = 16) => `<svg width="${s}" height="${s}" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const tone = (id) => `var(${TONES[Number(id) % TONES.length]})`;
const SEARCH = svg('M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM14 14l-3.5-3.5', 14);
const phone = () => window.matchMedia?.('(max-width: 767px)').matches;
export function mountDistribution(host) {
    const scope = host.scope;
    setActiveNav('distribution');
    host.setCrumbs([{ label: t('pages.home'), to: MENU_HREF }, { label: T('title'), current: true }]);
    host.setDrawer?.(null);
    let saved;
    try {
        saved = JSON.parse(localStorage.getItem(STORE) || 'null') || {};
    }
    catch {
        saved = {};
    }
    const sections = createSectionState('distribution');
    const category = CATEGORIES.includes(saved.category) ? saved.category : 'estate';
    const st = {
        data: null, error: false, log: [], preview: null, busy: false,
        rail: phone() ? false : saved.rail !== false, drawer: false, pane: 'cmd',
        who: saved.who === 'op' ? 'op' : 'cod',
        category, statuses: new Set([initialStatus(category)]), det: new Set(), source: '', regions: new Set(), types: new Set(),
        q: '', loads: new Set(), fields: {},
        action: 'move', amount: 10, percent: false, relMode: 'pcs', oiMin: '', oiMax: '', takeStarted: true, from: new Set(), fromCod: new Set(), to: new Set(), toOp: new Set(), untouched: false, pq: { from: '', to: '' }, psort: {},
        sort: { key: 'assigned', dir: 'desc' },
        page: 1, size: PAGE_SIZES.includes(saved.size) ? saved.size : PAGE_SIZES[0], whichOpen: false,
        step: '', menu: false, restoreRail: null, jopen: new Set(), jtouched: false, fix: null,
    };
    const persist = () => { try {
        localStorage.setItem(STORE, JSON.stringify({ rail: phone() ? saved.rail : (st.restoreRail ?? st.rail), category: st.category, who: st.who, size: st.size }));
    }
    catch { } };
    const work = () => workStatuses(st.category);
    const people = () => st.data?.people || [];
    const byId = (id) => people().find((p) => p.id === id);
    const codPeople = () => (st.who === 'op' && (st.action === 'move' || st.action === 'all') ? st.data?.cod_people || [] : []);
    const codById = (id) => (st.data?.cod_people || []).find((p) => p.id === id);
    const crossOk = () => st.action === 'move' || st.action === 'all';
    const opPeople = () => (st.who === 'cod' && crossOk() ? st.data?.operators || [] : []);
    const opById = (id) => (st.data?.operators || []).find((p) => p.id === id);
    const toOperators = () => opPeople().length > 0 && st.toOp.size > 0;
    const oiAll = (p) => OI_KINDS.reduce((a, k) => a + (p.oi?.[k]?.all || 0), 0) + (p.oi?.other?.all || 0);
    const load = (p) => p.assigned;
    const stCount = (p, id) => p.by_status?.[id] || 0;
    const stAvg = (id) => { const a = active(); return Math.round(a.reduce((n, p) => n + stCount(p, id), 0) / Math.max(1, a.length)); };
    const active = () => people().filter((p) => p.assigned > 0);
    const avg = () => Math.round(active().reduce((a, p) => a + load(p), 0) / Math.max(1, active().length));
    const loadOf = (p) => (!p.assigned ? 'under' : load(p) > avg() * 1.3 ? 'over' : load(p) < avg() * 0.5 ? 'under' : 'norm');
    let seq = 0, loading = false;
    const cache = new Map();
    async function load_() {
        const my = ++seq;
        loading = true;
        invalidatePreview();
        const who = `who eq '${st.who}'`;
        const parts = [who, `category eq '${st.category}'`];
        if (st.statuses.size)
            parts.push(`status/id in (${[...st.statuses].join(',')})`);
        if (st.source)
            parts.push(`source eq '${st.source}'`);
        if (st.regions.size) {
            const ids = [...st.regions].filter((id) => id !== 0);
            const any = [ids.length ? `region/id in (${ids.join(',')})` : '', st.regions.has(0) ? 'region/id eq null' : ''].filter(Boolean);
            parts.push(any.length > 1 ? `(${any.join(' or ')})` : any[0]);
        }
        if (st.types.size)
            parts.push(`type/id in (${[...st.types].join(',')})`);
        const q = listQuery({ filter: parts.join(' and ') });
        const key = q, hit = cache.get(key);
        if (hit && st.data) {
            st.data = hit.data;
            st.log = hit.log;
            render();
        }
        else
            scope.root.querySelector('.ld-body')?.classList.add('busy');
        try {
            const [data, log] = await Promise.all([apiGet('/distribution?' + q), apiGet('/distribution/log?' + listQuery({ filter: who }))]);
            cache.set(key, { data, log: log || [] });
            if (my !== seq)
                return;
            st.data = data;
            st.log = log || [];
            st.error = false;
            [...st.from, ...st.to].forEach((id) => { if (!byId(id)) {
                st.from.delete(id);
                st.to.delete(id);
            } });
            [...st.fromCod].forEach((id) => { if (!codById(id))
                st.fromCod.delete(id); });
            [...st.toOp].forEach((id) => { if (!opById(id))
                st.toOp.delete(id); });
        }
        catch (e) {
            if (my !== seq)
                return;
            st.error = true;
            showFailure(e, { title: T('loadFailed') });
        }
        loading = false;
        render();
        refreshPreview();
    }
    let pseq = 0, ptimer = 0;
    const oiNum = (v) => (v === '' || v == null || Number.isNaN(Number(v)) ? null : Math.max(0, Math.floor(Number(v))));
    const oiRange = () => ({ oi_min: oiNum(st.oiMin), oi_max: oiNum(st.oiMax) });
    const releaseCmd = () => ({
        who: 'op', view: 'oc', action: 'release', from: [...st.from], from_cod: [], to: [],
        amount: st.relMode === 'all' ? 0 : Number(st.amount) || 0, percent: st.relMode === 'pct',
        category: st.category, statuses: [...st.statuses], source: st.source, regions: [...st.regions], types: [...st.types], untouched: st.untouched, ...oiRange(),
    });
    const opsWithCards = () => people().filter((p) => p.assigned > 0).map((p) => p.id);
    const complexCmd = () => ({
        ...releaseCmd(), from: opsWithCards(), amount: 0, percent: false, untouched: !st.takeStarted, oi_max: null,
    });
    const command = () => (st.action === 'complex' ? complexCmd() : st.action === 'release' ? releaseCmd() : toOperators() ? {
        who: 'op', view: 'oc', action: st.action, from: [], from_cod: [...st.from], to: [...st.toOp], amount: Number(st.amount) || 0,
        percent: st.percent, category: st.category, statuses: [...st.statuses], source: st.source, regions: [...st.regions], types: [...st.types], untouched: st.untouched, ...oiRange(),
    } : {
        who: st.who, view: 'oc', action: st.action, from: [...st.from], from_cod: codPeople().length ? [...st.fromCod] : [], to: [...st.to], amount: Number(st.amount) || 0,
        percent: st.action === 'move' && st.percent, category: st.category, statuses: [...st.statuses], source: st.source, regions: [...st.regions], types: [...st.types], untouched: st.untouched, ...oiRange(),
    });
    const ready = () => (st.action === 'complex' ? oiNum(st.oiMin) > 0 && opsWithCards().length > 0
        : st.action === 'release' ? st.from.size > 0 && (st.relMode === 'all' || Number(st.amount) > 0)
            : st.action === 'level' ? st.from.size + st.to.size >= 2
                : toOperators() ? st.from.size > 0
                    : st.to.size > 0 && (st.action === 'free' || st.from.size > 0 || (codPeople().length > 0 && st.fromCod.size > 0)));
    const percentMode = () => st.action === 'move' ? st.percent : st.action === 'release' && st.relMode === 'pct';
    function amountError() {
        if (!['move', 'free', 'release'].includes(st.action) || (st.action === 'release' && st.relMode === 'all'))
            return '';
        const n = Number(st.amount);
        if (!Number.isSafeInteger(n) || n < 1 || (percentMode() && n > 100))
            return T(percentMode() ? 'pctError' : 'amountError');
        return '';
    }
    let confirmed = null, conflict = false, failed = false;
    function invalidatePreview() {
        clearTimeout(ptimer);
        ++pseq;
        confirmed = null;
        failed = false;
        if (st.step === 'review')
            st.step = '';
        st.preview = null;
        scope.root.querySelectorAll('[data-ds-apply], [data-ds-review]').forEach((button) => { button.disabled = true; });
    }
    function refreshPreview() {
        invalidatePreview();
        if (!st.drawer || st.pane !== 'cmd')
            return;
        paintDrawer();
        if (st.step || loading || st.error || st.busy || !ready() || amountError())
            return;
        const my = pseq, request = command();
        ptimer = setTimeout(async () => {
            try {
                const r = await apiPost('/distribution/preview', request);
                if (my !== pseq)
                    return;
                if (!r.preview_token)
                    throw new Error(T('previewFailed'));
                confirmed = request;
                st.preview = r;
                paintDrawer();
            }
            catch (e) {
                if (my !== pseq)
                    return;
                failed = true;
                paintDrawer();
                showFailure(e, { title: T('previewFailed') });
            }
        }, 250);
    }
    async function apply() {
        if (st.step !== 'review' || st.busy || loading || !st.preview?.cards || !confirmed || !ready() || amountError())
            return;
        if (JSON.stringify(confirmed) !== JSON.stringify(command()))
            return refreshPreview();
        const preview = st.preview;
        const request = { ...confirmed, preview_token: preview.preview_token };
        conflict = false;
        st.busy = true;
        invalidatePreview();
        paintDrawer();
        try {
            const r = await apiPost('/distribution/apply', request);
            toast(preview.summary?.requested > r.cards
                ? T('partialDone', { n: fmtInt(r.cards), total: fmtInt(preview.summary.requested) })
                : T('applied', { n: fmtInt(r.cards), unit: plural(r.cards) }), 'ok');
            st.from.clear();
            st.fromCod.clear();
            st.to.clear();
            st.toOp.clear();
            st.preview = null;
            st.pane = 'log';
            st.fix = null;
            st.jtouched = false;
            cache.clear();
        }
        catch (e) {
            conflict = e.status === 409;
            if (conflict)
                toast(T('changed'), 'warn');
            else
                showFailure(e, { title: T('applyFailed') });
        }
        st.busy = false;
        await load_();
    }
    async function rollback(id) {
        const j = st.log.find((x) => String(x.id) === String(id));
        const n = j?.returnable || 0;
        const ok = await confirmDialog({ title: T('undoTitle'), text: T('undoText', { n: fmtInt(n), unit: plural(n) }), okLabel: T('undoOk', { n: fmtInt(n) }), danger: true, okClass: 'ld-red' });
        if (!ok)
            return;
        try {
            const r = await apiPost(`/distribution/log/${id}/rollback`, {});
            toast(T('rolledBack', { n: fmtInt(r.returned) }), 'ok');
        }
        catch (e) {
            showFailure(e, { title: T('rollbackFailed') });
        }
        cache.clear();
        await load_();
    }
    function fixLoad(id) {
        const p = byId(id);
        if (!p)
            return;
        const a = avg(), gap = load(p) - a, over = gap > 0, n = Math.abs(gap);
        const free = st.data?.free_cards || 0;
        st.from.clear();
        st.to.clear();
        st.fromCod.clear();
        st.toOp.clear();
        st.pq = { from: '', to: '' };
        st.fix = { name: p.name, n, over };
        if (!over && free >= n) {
            st.action = 'free';
            st.amount = n;
            st.to.add(id);
        }
        else {
            st.action = 'level';
            st.from.add(id);
            const others = people().filter((x) => x.id !== id && (over ? load(x) < a : load(x) > a))
                .sort((x, y) => (over ? load(x) - load(y) : load(y) - load(x)));
            let covered = 0;
            for (const x of others) {
                if (covered >= n)
                    break;
                st.from.add(x.id);
                covered += Math.abs(load(x) - a);
            }
        }
        paintRoles();
        openDrawer('cmd');
    }
    const actions = () => ACTIONS.filter((k) => !['release', 'complex'].includes(k) || st.who === 'op');
    const plural = (n) => (n % 10 === 1 && n % 100 !== 11 ? T('card1') : [2, 3, 4].includes(n % 10) && ![12, 13, 14].includes(n % 100) ? T('card2') : T('card5'));
    function railHTML() {
        const count = (k) => people().filter((p) => loadOf(p) === k).length;
        const used = hasFields(st.fields) || st.q || st.loads.size || st.regions.size || st.source || st.types.size;
        const sec = (key, label, sel, body) => facetSectionHTML({ key, label, open: sections.isOpen(key, 0, true), selected: sel, toggleAttr: 'data-ds-sec', body: `<div class="ld-fb">${body}</div>` });
        return `<button type="button" class="reg-facets-tab" data-ds-rail data-m-filters aria-pressed="${st.rail}" title="${esc(T(st.rail ? 'hideFilters' : 'showFilters'))}">
        <span class="reg-facets-tab-arrow ${st.rail ? '' : 'closed'}">◂</span><span class="reg-facets-tab-label">${esc(t('pages.filters'))}</span></button>
      <aside class="reg-facets-wrap ${st.rail ? '' : 'closed'}"${phone() ? ' data-ds-railback' : ''}><div class="reg-facets">
        ${phone() ? `<div class="reg-mobile-filter-head"><b>${esc(t('pages.filters'))}</b><button type="button" class="btn btn-ghost" data-ds-rail>${esc(t('pages.done'))}</button></div>` : ''}
        ${facetsHeadHTML({ resetAttr: 'data-ds-clear', disabled: !used })}
        ${sec('cat', T('category'), 0, CATEGORIES.map((c) => `<label class="reg-facet-opt ${st.category === c ? 'on' : ''}"><input type="radio" name="ds-cat" data-ds-cat="${c}" ${st.category === c ? 'checked' : ''}><span class="reg-facet-l">${esc(T('cat.' + c))}</span></label>`).join(''))}
        ${st.category === 'estate' ? sec('type', T('type'), st.types.size, (st.data?.types || []).map((x) => facetOptionHTML({ attr: 'data-ds-type', value: String(x.id), label: x.name, on: st.types.has(x.id), count: x.n })).join('')) : ''}
        ${sec('source', T('source'), st.source ? 1 : 0, SOURCES.map((k) => `<label class="reg-facet-opt ${st.source === k ? 'on' : ''}"><input type="radio" name="ds-src" data-ds-source="${k || 'any'}" ${st.source === k ? 'checked' : ''}><span class="reg-facet-l">${esc(T('source.' + (k || 'any')))}</span>${k ? `<span class="reg-facet-n">${fmtInt(st.data?.sources?.[k] || 0)}</span>` : ''}</label>`).join(''))}
        ${sec('load', T('load'), st.loads.size, LOADS.map((k) => facetOptionHTML({ attr: 'data-ds-load', value: k, label: T('load.' + k), on: st.loads.has(k), count: count(k) })).join(''))}
        ${sec('region', T('region'), st.regions.size, (st.data?.no_region || st.regions.has(0) ? emptyOptionHTML({ attr: 'data-ds-region', on: st.regions.has(0), count: st.data?.no_region ?? 0, sep: (st.data?.regions || []).length > 0 }) : '') + (st.data?.regions || []).map((r) => facetOptionHTML({ attr: 'data-ds-region', value: String(r.id), label: r.name, on: st.regions.has(r.id), count: r.n })).join(''))}
      </div></aside>`;
    }
    const definitions = () => [
        { key: 'name', label: T('col.person'), width: 230, minWidth: 160, sort: 'name' },
        { key: 'role', label: T('col.role'), width: 190, minWidth: 170 },
        { key: 'assigned', label: T('selection'), width: 142, minWidth: 136, align: 'right', sort: 'assigned' },
        ...(st.drawer ? [
            { key: 'delta', label: T('delta'), width: 108, minWidth: 80, align: 'right' },
            { key: 'after', label: T(toOperators() ? 'withoutOp' : 'after'), width: 124, minWidth: 72, align: 'right' },
        ] : []),
        ...work().map((id) => ({ key: 'st:' + id, label: statusLabel(id), width: 132, minWidth: 96, align: 'right', sort: 'st:' + id })),
        { key: 'kinds', label: T('col.kinds'), width: 160, minWidth: 110 },
        { key: 'oiAll', label: T('col.oi'), width: 96, minWidth: 70, align: 'right', sort: 'oiAll' },
        { key: 'moved', label: T('col.moved'), width: 150, minWidth: 110, align: 'right', sort: 'moved' },
        { key: 'pace', label: T('col.pace'), width: 96, minWidth: 70, align: 'right', sort: 'pace' },
        { key: 'load', label: T('col.load'), width: 210, minWidth: 170, sort: 'load' },
        { key: 'trend', label: T('col.trend'), width: 130, minWidth: 110 },
    ];
    const layoutOf = () => tableLayout([COLS_KEY, st.category, st.who, st.drawer ? 'plan' : 'list'].join('.'), definitions().map((c) => ({ ...c, tool: ['name', 'role', 'assigned', 'delta', 'after'].includes(c.key), exportable: c.key !== 'role' })), { selectable: true });
    const COLUMNS = () => layoutColumns(layoutOf());
    function saveWidths(patch) {
        const layout = layoutOf();
        Object.assign(layout.widths, patch);
        saveColumns(layout.key, layout.defs, layout.order, layout.widths);
        syncMin();
    }
    function exportValue(key, p) {
        if (key.startsWith('st:'))
            return stCount(p, Number(key.slice(3)));
        if (key === 'kinds')
            return kindsOf().filter((k) => kindCount(p, k)).map((k) => kindLabel(k) + ' · ' + kindCount(p, k)).join(', ');
        if (key === 'oiAll')
            return oiAll(p);
        if (key === 'trend')
            return (p.trend || []).join(', ');
        if (key === 'load')
            return T('load.' + loadOf(p));
        if (key === 'delta' || key === 'after')
            return cellText(planCell(key, p));
        return p[key];
    }
    const tableVars = (c) => `${columnVarsStyle(c, widths)};--table-min:${Math.round(c.reduce((a, x) => a + (columnWidth(x, widths) || x.width || 0), 0))}px`;
    const syncMin = () => { const box = scope.root.querySelector('[data-ds-cols]'); if (box)
        box.style.setProperty('--table-min', tableVars(COLUMNS()).split('--table-min:')[1]); };
    let widths = {};
    const defs = Object.fromEntries([...WORK.map(id => 'st:' + id), 'moved', 'pace', 'oiAll'].map(k => [k, { kind: 'number', read: p => sortVal(p, k) }]));
    defs.name = { kind: 'text', read: p => p.name };
    defs.assigned = { kind: 'number', read: p => load(p) };
    defs.load = { kind: 'list', read: p => loadOf(p), options: LOADS.map(value => ({ value, label: T('load.' + value) })) };
    const visible = (fields = st.fields, loads = st.loads) => people().filter(p => matchesFields(defs, fields, p)
        && (!st.q || p.name.toLowerCase().includes(st.q.toLowerCase()))
        && (!loads.size || loads.has(loadOf(p))));
    const sortVal = (p, k) => (k === 'name' ? p.name
        : k === 'load' ? load(p) - avg()
            : k.startsWith('st:') ? stCount(p, k.slice(3)) : k === 'oiAll' ? oiAll(p) : p[k] || 0);
    const rowsData = () => visible().slice().sort((a, b) => {
        const k = st.sort.key, d = st.sort.dir === 'asc' ? 1 : -1, x = sortVal(a, k), y = sortVal(b, k);
        return (typeof x === 'string' ? x.localeCompare(y, 'ru') : x - y) * d || a.name.localeCompare(b.name, 'ru');
    });
    const pageRows = (rows) => { const last = pageCountOf(rows.length, st.size); if (st.page > last)
        st.page = last; return rows.slice((st.page - 1) * st.size, st.page * st.size); };
    const footHTML = (rows) => `<div class="ld-foot dtbl-foot"><span>${esc(T('shown', { n: rows.length, all: people().length }))}</span>
      <span class="ld-sp"></span>${pagerHTML({ page: st.page, pageSize: st.size, total: rows.length, sizes: PAGE_SIZES })}</div>`;
    function planCell(key, p) {
        const cod = toOperators();
        const row = st.preview?.people.find((x) => x.id === p.id && !!x.cod === cod);
        if (!row)
            return '<span class="muted">—</span>';
        const delta = row.after - row.before;
        const base = cod ? p.assigned - (p.with_operator || 0) : p.assigned;
        if (key === 'after')
            return `${cod ? fmtInt(base) + ' → ' : ''}<b>${fmtInt(base + delta)}</b>`;
        return delta ? `<span class="num ${delta > 0 ? 'up' : 'down'}">${delta > 0 ? '+' : '−'}${fmtInt(Math.abs(delta))}</span>` : '—';
    }
    function cell(c, p) {
        if (c.key === 'delta' || c.key === 'after')
            return planCell(c.key, p);
        if (c.key.startsWith('st:')) {
            const id = Number(c.key.slice(3)), n = stCount(p, id);
            if (!st.statuses.has(id))
                return `<span class="muted">${fmtInt(n)}</span>`;
            const d = !st.drawer && p.assigned ? stAvg(id) - n : 0;
            const dd = d > 0 ? ` <small class="ld-dl up">+${fmtInt(d)}</small>` : d < 0 ? ` <small class="ld-dl dn">−${fmtInt(-d)}</small>` : '';
            return `${n ? fmtInt(n) : '<span class="muted">0</span>'}${dd}`;
        }
        switch (c.key) {
            case 'name': return `<span class="ld-who"><button type="button" class="ld-tw${st.det.has(p.id) ? ' on' : ''}" data-ds-det="${p.id}" aria-expanded="${st.det.has(p.id)}" aria-label="${esc(T('det.open', { name: p.name }))}">${CHEVRON}</button><span class="ld-av" style="background:${tone(p.id)}">${esc(initials(p.name))}</span><span class="ld-nm"><span class="ld-ell" title="${esc(p.name)}">${esc(p.name)}</span><small>${esc(p.region || '—')}</small></span></span>`;
            case 'role': {
                const lvl = st.action === 'level', inF = st.from.has(p.id), inT = st.to.has(p.id);
                if (lvl)
                    return `<span class="ld-roles"><button type="button" class="ld-rb ${inF || inT ? 'on lvl' : ''}" data-ds-part="${p.id}" aria-pressed="${inF || inT}">${inF || inT ? svg('M3 8.5 6.5 12 13 4', 12) : svg('M8 3v10M3 8h10', 12)}${esc(T('role.part'))}</button></span>`;
                return `<span class="ld-roles">
          <button type="button" class="ld-rb ${inF ? 'on from' : ''}" data-ds-from="${p.id}" aria-pressed="${inF}" ${st.action === 'free' || st.action === 'complex' ? 'disabled' : ''} title="${esc(T('role.fromHint'))}">${svg('M10 4 6 8l4 4', 12)}${esc(T('role.from'))}</button>
          <button type="button" class="ld-rb ${inT ? 'on to' : ''}" data-ds-to="${p.id}" aria-pressed="${inT}" ${st.action === 'release' || st.action === 'complex' ? 'disabled' : ''} title="${esc(T('role.toHint'))}">${esc(T('role.to'))}${svg('m6 4 4 4-4 4', 12)}</button></span>`;
            }
            case 'assigned': return `<b>${fmtInt(p.assigned)}</b>`;
            case 'pace': return p.pace ? esc((Math.round(p.pace * 10) / 10).toLocaleString('ru-RU')) : '<span class="muted">—</span>';
            case 'moved': return `${p.moved ? `<b>${fmtInt(p.moved)}</b>` : '<span class="muted">0</span>'}${p.moved_other ? ` <small class="ld-oth" title="${esc(T('otherHint', { n: fmtInt(p.moved_other) }))}">${esc(T('other', { n: fmtInt(p.moved_other) }))}</small>` : ''}`;
            case 'kinds': return kindsBar(p);
            case 'oiAll': return oiAll(p) ? fmtInt(oiAll(p)) : '<span class="muted">0</span>';
            case 'trend': return trendSVG(p.trend || []);
            case 'load': {
                const l = loadOf(p), a = Math.max(1, avg()), d = load(p) - a;
                const w = Math.min(50, (Math.abs(d) / a) * 50);
                const pill = l === 'over' ? T('pillOver', { n: fmtInt(d) }) : l === 'under' ? T('pillUnder', { n: fmtInt(-d) }) : T('pillNorm');
                const tip = `${l === 'over' ? T('loadOver', { n: fmtInt(d) }) : l === 'under' ? T('loadUnder', { n: fmtInt(-d) }) : T('loadNorm')}. ${T('loadHint', { a: fmtInt(a) })}`;
                const fix = l === 'norm' ? `<span class="ld-dev-p">${esc(pill)}</span>`
                    : `<button type="button" class="ld-dev-p" data-ds-fix="${p.id}" title="${esc(T(l === 'over' ? 'fixOverHint' : 'fixUnderHint'))}">${esc(pill)}</button>`;
                return `<span class="ld-dev ${l}" title="${esc(tip)}"><span class="ld-dev-t"><i class="${d >= 0 ? 'pos' : 'neg'}" style="width:${w}%"></i></span>${fix}</span>`;
            }
            default: return '';
        }
    }
    const kindsOf = () => KINDS[st.category] || KINDS.estate;
    const kindCount = (p, k) => Object.values(p.kinds?.[k]?.by || {}).reduce((a, n) => a + n, 0);
    function kindsBar(p) {
        const all = kindsOf().reduce((a, k) => a + kindCount(p, k), 0);
        if (!all)
            return '<span class="muted">—</span>';
        const parts = kindsOf().map((k, i) => [k, kindCount(p, k), KIND_TONES[i % KIND_TONES.length]]).filter(([, n]) => n);
        const tip = parts.map(([k, n]) => `${kindLabel(k)}: ${fmtInt(n)}`).join(' · ');
        return `<span class="ld-kbar" title="${esc(tip)}" role="img" aria-label="${esc(tip)}">${parts.map(([, n, c]) => `<i style="width:${((n / all) * 100).toFixed(2)}%;background:var(${c})"></i>`).join('')}</span>`;
    }
    function detailHTML(p) {
        const sts = work();
        const list = kindsOf().filter((k) => p.kinds?.[k]);
        if (!list.length)
            return `<div class="ld-det"><p class="muted">${esc(T('det.empty'))}</p></div>`;
        const row = (k) => {
            const v = p.kinds[k], by = v.by || {};
            return `<tr><td><i class="ld-kdot" style="background:var(${KIND_TONES[kindsOf().indexOf(k) % KIND_TONES.length]})"></i>${esc(kindLabel(k))}</td>${sts.map((s) => `<td class="n${by[s] ? '' : ' muted'}">${fmtInt(by[s] || 0)}</td>`).join('')}
        <td class="n"><b>${fmtInt(kindCount(p, k))}</b></td><td class="n">${v.moved ? fmtInt(v.moved) : '<span class="muted">0</span>'}${v.moved_other ? ` <small class="ld-oth">${esc(T('other', { n: fmtInt(v.moved_other) }))}</small>` : ''}</td></tr>`;
        };
        return `<div class="ld-det" role="region" aria-label="${esc(p.name)}"><b>${esc(T('det.title'))}</b>
      <table class="ld-dt"><thead><tr><th>${esc(T('det.kind'))}</th>${sts.map((s) => `<th class="n">${esc(statusLabel(s))}</th>`).join('')}<th class="n">${esc(T('col.total'))}</th><th class="n">${esc(T('col.moved'))}</th></tr></thead>
      <tbody>${list.map(row).join('')}</tbody></table></div>`;
    }
    const bodyRows = (c, rows) => pageRows(rows).map((r, i) => rowsHTML({ cols: c, widths, rows: [r], startIndex: (st.page - 1) * st.size + i, cell, rowKey: (x) => x.id }) + (st.det.has(r.id) ? detailHTML(r) : '')).join('');
    function pillOf(p) {
        const d = load(p) - avg();
        const l = Math.round(Math.abs(d)) ? loadOf(p) : 'norm';
        return `<span class="ld-pr-l ${l}">${esc(l === 'over' ? T('pillOver', { n: fmtInt(d) }) : l === 'under' ? T('pillUnder', { n: fmtInt(-d) }) : T('pillNorm'))}</span>`;
    }
    function phoneRowHTML(p) {
        const role = st.from.has(p.id) ? ` · ${T('role.from')}` : st.to.has(p.id) ? ` · ${T('role.to')}` : '';
        return `<button type="button" class="ld-pr" data-ds-person="${p.id}"><span class="ld-av" style="background:${tone(p.id)}">${esc(initials(p.name))}</span>
      <span class="ld-pr-tx"><b>${esc(p.name)}</b><small>${esc((p.region || '—') + role)}</small>${p.assigned ? kindsBar(p) : ''}</span>
      <span class="ld-pr-n"><b>${fmtInt(p.assigned)}</b>${pillOf(p)}</span><span class="ld-pr-ch" aria-hidden="true"></span></button>`;
    }
    const phoneListHTML = (rows) => `<div class="ld-plist" data-ds-plist>${rows.length ? rows.map(phoneRowHTML).join('') : `<p class="muted ld-empty">${esc(T('emptyFilter'))}</p>`}</div>`;
    function personBodyHTML(p) {
        const kv = (l, v) => `<div class="ld-kv"><span>${esc(l)}</span><span>${v}</span></div>`;
        return `<div class="ld-kvs">${work().map((id) => kv(statusLabel(id), fmtInt(stCount(p, id)))).join('')}
        ${kv(T('selection'), `<b>${fmtInt(p.assigned)}</b>`)}${kv(T('col.oi'), fmtInt(oiAll(p)))}${kv(T('col.moved'), cell({ key: 'moved' }, p))}
        ${kv(T('col.pace'), cell({ key: 'pace' }, p))}${kv(T('col.load'), pillOf(p))}${kv(T('col.trend'), trendSVG(p.trend || []))}</div>
      ${detailHTML(p)}<div class="ld-proles" data-ds-roles="${p.id}">${cell({ key: 'role' }, p)}</div>`;
    }
    let personClose = null;
    function openPerson(id) {
        const p = byId(id), root = scope.root.querySelector('.ld-screen');
        if (!p || !root)
            return;
        const back = document.createElement('div');
        back.className = 'msheet-back';
        back.innerHTML = `<div class="msheet ld-psheet" role="dialog" aria-modal="true" aria-label="${esc(p.name)}">
      <div class="msheet-heading"><h2>${esc(p.name)}</h2><button type="button" class="msheet-close" data-ds-pclose>${esc(t('cards.phone.done'))}</button></div>
      <div class="msheet-body" data-ds-pbody="${p.id}">${personBodyHTML(p)}</div></div>`;
        root.appendChild(back);
        const sheet = back.firstElementChild;
        let open = true;
        const gone = () => { unbind(); back.remove(); if (personClose === close)
            personClose = null; };
        const release = openLayer({ root: sheet, modal: true, kind: 'sheet', close: () => close(), initial: sheet });
        const unhold = holdSheetHistory(() => { if (back.isConnected)
            close(); });
        const close = (then) => {
            if (!open)
                return;
            open = false;
            unhold();
            release();
            sheetLeave(sheet, back, () => { gone(); then?.(); });
        };
        const unbind = bindSheetDrag({ sheet, back, onDismiss: () => { open = false; unhold(); release(); }, onGone: gone });
        back.onpointerdown = (e) => { if (e.target === back)
            close(); };
        sheet.querySelector('[data-ds-pclose]').onclick = () => close();
        personClose = close;
    }
    function trendSVG(arr) {
        const max = Math.max(1, ...arr), w = 6, gap = 2, h = 22;
        return `<svg class="ld-trend" viewBox="0 0 ${arr.length * (w + gap)} ${h}" aria-hidden="true">${arr.map((n, i) => {
            const bh = n ? Math.max(2, (n / max) * h) : 1;
            return `<rect x="${i * (w + gap)}" y="${h - bh}" width="${w}" height="${bh}" rx="1.5"${i === arr.length - 1 ? ' class="cur"' : ''}${n ? '' : ' opacity=".3"'}/>`;
        }).join('')}</svg>`;
    }
    function decorateHead() {
        const values = { ...st.fields };
        if (st.loads.size)
            values.load = [...st.loads];
        bindTableFilters(scope.root, {
            id: 'distribution', defs, cols: COLUMNS(), values, rail: scope.$('.reg-facets'),
            badge: { region: st.regions.size ? T('region') : null, source: st.source && T('source'), type: st.types.size ? T('type') : null },
            groups: [[t('pages.employees'), 'load region', 'who'], [t('pages.ft.g.cards'), 'cat type source', 'home'], [t('pages.ft.g.metrics'), ['assigned', ...work().map(id => 'st:' + id), 'oiAll'].join(' '), 'chart'], [t('pages.ft.g.trend'), 'moved pace', 'bolt']],
            count: (key, value) => key === 'load' ? visible(st.fields, new Set(value)).length : visible(withoutField(st.fields, key, value)).length,
            change: (_, key, value) => {
                if (key === 'load')
                    st.loads = new Set(value || []);
                else
                    st.fields = withoutField(st.fields, key, value);
                st.page = 1;
                render();
            },
        });
    }
    const SORTS = ['hi', 'lo', 'az'];
    function selectable(key) {
        const list = key === 'fromCod' ? codPeople() : key === 'toOp' ? opPeople() : st.action === 'level' ? visible() : people();
        const other = key === 'from' ? st.to : key === 'to' ? st.from : null;
        const q = st.pq[st.step].trim().toLowerCase();
        return list.filter((p) => !other?.has(p.id) && (!q || p.name.toLowerCase().includes(q))
            && (key !== 'from' || st.action === 'level' || load(p) > 0));
    }
    function plistHTML(key, toneKey, list, num, set, other, defSort) {
        const q = st.pq[key === 'toOp' ? 'to' : key === 'fromCod' ? 'from' : key].trim().toLowerCase();
        const sort = st.psort[key] || defSort;
        const max = Math.max(1, ...list.map(num));
        const cmp = (a, b) => (sort === 'az' ? 0 : sort === 'hi' ? num(b) - num(a) : num(a) - num(b)) || a.name.localeCompare(b.name, 'ru');
        const picked = list.filter((p) => set.has(p.id)).sort(cmp);
        const rest = list.filter((p) => !set.has(p.id) && (!q || p.name.toLowerCase().includes(q)));
        const free = rest.filter((p) => !other?.has(p.id)).sort(cmp), busy = rest.filter((p) => other?.has(p.id)).sort(cmp);
        const row = (p, on, off) => `<button type="button" class="ld-po${on ? ` on ${toneKey}` : ''}" data-ds-toggle="${key}|${p.id}" aria-pressed="${on}" ${off ? `disabled title="${esc(T('plBusy'))}"` : ''}>
        <span class="ld-ck"></span><span class="ld-av sm" style="background:${tone(p.id)}">${esc(initials(p.name))}</span><span class="ld-ell" title="${esc(p.name)}">${esc(p.name)}</span>
        <span class="ld-pbar"><i style="width:${Math.round((num(p) / max) * 100)}%"></i></span><em>${fmtInt(num(p))}</em></button>`;
        const rows = picked.map((p) => row(p, true)).concat(free.map((p) => row(p, false)), busy.map((p) => row(p, false, true))).join('');
        const found = picked.length + free.length + busy.length;
        const eligible = selectable(key);
        return `<div class="ld-pl-h"><span>${esc(q ? T('plFound', { n: fmtInt(found), all: fmtInt(list.length) }) : T('plAll', { n: fmtInt(list.length) }))}${set.size ? ` · <b>${esc(T('plSel', { n: fmtInt(set.size) }))}</b>` : ''}</span>
        <span class="ld-sel sm"><select data-ds-psort="${key}" aria-label="${esc(T('plSort'))}">${SORTS.map((s) => `<option value="${s}" ${s === sort ? 'selected' : ''}>${esc(T(`plSort.${s}`))}</option>`).join('')}</select></span></div>
      <div class="ld-bulk-tools">
        <button type="button" class="ld-link" data-ds-add="${key}" ${eligible.every((p) => set.has(p.id)) ? 'disabled' : ''}>${esc(T('pickAll', { n: fmtInt(eligible.length) }))}</button>
        <button type="button" class="ld-link" data-ds-none="${key}" ${set.size ? '' : 'disabled'}>${esc(T('levelNone'))}</button>
      </div>
      <div class="ld-pl ${toneKey}">${rows ? `<div class="ld-pl-in" data-ds-pl="${key}">${rows}</div><span class="ld-pl-more" hidden></span>` : `<p class="muted ld-none">${esc(T('nobody'))}</p>`}</div>`;
    }
    function pickerHTML(kind) {
        const lvl = st.action === 'level', toneKey = lvl ? 'lvl' : kind;
        const num = kind === 'from' && toOperators() ? (p) => p.assigned - (p.with_operator || 0) : load;
        const list = kind === 'from' && !lvl ? people().filter((p) => load(p) > 0 || st.from.has(p.id)) : people();
        return `<label class="ld-search sm">${svg('M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM14 14l-3.5-3.5', 13)}<input type="text" placeholder="${esc(T('findName'))}" value="${esc(st.pq[kind])}" data-ds-pq="${kind}"></label>
      ${kind === 'from' && toOperators() ? `<small class="muted">${esc(T('withoutOpHint'))}</small>` : ''}
      ${plistHTML(kind, toneKey, list, num, st[kind], lvl ? null : kind === 'from' ? st.to : st.from, kind === 'to' && !lvl ? 'lo' : 'hi')}`;
    }
    function codPickerHTML() {
        const list = codPeople();
        if (!list.length)
            return '';
        return `<span class="ld-sug-h">${esc(T('codFrom'))}</span><small class="muted">${esc(T('codFromHint'))}</small>
      ${plistHTML('fromCod', 'from', list, load, st.fromCod, null, 'hi')}`;
    }
    function opPickerHTML() {
        const list = opPeople();
        if (!list.length)
            return '';
        return `<span class="ld-sug-h">${esc(T('opTo'))}</span><small class="muted">${esc(T('codFromHint'))}</small>
      ${plistHTML('toOp', 'to', list, (p) => p.assigned, st.toOp, null, 'lo')}`;
    }
    function syncMore(el) {
        const hint = el.nextElementSibling;
        if (!hint)
            return;
        const rowH = el.firstElementChild?.offsetHeight || 34;
        const below = Math.ceil((el.scrollHeight - el.scrollTop - el.clientHeight - 2) / rowH);
        hint.hidden = below <= 0;
        if (below > 0)
            hint.textContent = T('plMore', { n: fmtInt(below) });
    }
    function summaryHTML(summary, cards, names, logged = false) {
        if (!summary)
            return '';
        const { requested, available, with_operator, outside_oi, started, no_cod, limited } = summary;
        const partial = cards < requested;
        const perPerson = !logged && partial && limited?.length && st.from.size + st.fromCod.size > 1;
        const reasons = [];
        if (partial) {
            for (const [key, n] of Object.entries({ with_operator, outside_oi, started, no_cod })) {
                if (n)
                    reasons.push(T('reason.' + key, { n: fmtInt(n) }));
            }
            for (const item of limited || []) {
                const name = names.find((p) => p.id === item.id && !!p.cod === !!item.cod)?.name;
                if (name && (limited.length > 1 || available > item.available))
                    reasons.push(name + ' · ' + T('canGive', { n: fmtInt(item.available) }));
            }
            if (perPerson)
                reasons.push(T('groupRule', { n: fmtInt(+st.amount) }));
            if (!reasons.length)
                reasons.push(T('poolLimit'));
        }
        return `<div class="ld-result${partial ? ' partial' : ''}">
      <b>${esc(T(logged ? 'logged' : perPerson ? 'groupPlan' : 'amounts', { requested: fmtInt(requested), available: fmtInt(available), actual: fmtInt(cards) }))}</b>
      ${reasons.map((reason) => `<span>${esc(reason)}</span>`).join('')}</div>`;
    }
    function previewHTML() {
        const pv = st.preview;
        const rel = st.action === 'release';
        if (!ready())
            return `<div class="ld-prev empty"><p>${esc(T(rel ? 'hintRelease' : st.action === 'level' ? 'hintLevel' : st.action === 'free' ? 'hintFree' : 'hintMove'))}</p></div>`;
        if (!pv)
            return `<div class="ld-prev empty"><p>${esc(T('counting'))}</p></div>`;
        const skipped = rel && pv.skipped_no_cod ? `<p class="ld-note warn">${esc(T('relSkipped', { n: fmtInt(pv.skipped_no_cod) }))}</p>` : '';
        if (!pv.cards)
            return `<div class="ld-prev empty"><p>${esc(T('nothing'))}</p>${skipped}</div>`;
        const relNotes = rel ? `${pv.started ? `<p class="ld-note">${esc(T('relStarted', { n: fmtInt(pv.started) }))}</p>` : ''}${skipped}` : '';
        const ps = pv.people.slice().sort((a, b) => (a.after - a.before) - (b.after - b.before));
        const personKey = (id, cod) => (cod ? 'cod:' : 'team:') + id;
        const participants = new Map(ps.map((p) => [personKey(p.id, p.cod), { name: p.name, paths: [] }]));
        for (const m of pv.moves || []) {
            const from = participants.get(personKey(m.from, m.from_cod));
            const to = participants.get(personKey(m.to, false));
            from?.paths.push(['→', to?.name || T('codTag'), m.cards]);
            to?.paths.push(['←', from?.name || T('freeShort'), m.cards]);
        }
        const transfer = (p) => {
            const paths = participants.get(personKey(p.id, p.cod)).paths;
            const delta = p.after - p.before;
            const label = p.cod ? T('codFrom') : toOperators() ? T('opTag') : '';
            const cells = `<span class="ld-recipient">${esc(p.name)}${label ? `<small class="muted">${esc(label)}</small>` : ''}</span>
        <span class="num">${fmtInt(p.before)}</span>
        <span class="num ${delta > 0 ? 'up' : delta < 0 ? 'down' : ''}">${delta ? (delta > 0 ? '+' : '−') + fmtInt(Math.abs(delta)) : '—'}</span>
        <b class="num">${fmtInt(p.after)}</b>`;
            if (!paths.length)
                return `<div class="ld-transfer">${cells}</div>`;
            return `<details class="ld-paths"><summary class="ld-transfer">${cells}</summary>
        ${paths.map(([arrow, name, cards]) => `<div><span>${arrow} ${esc(name)}</span><b>${fmtInt(cards)}</b></div>`).join('')}</details>`;
        };
        const reviewGroup = (key, list) => {
            if (!list.length)
                return '';
            const mark = key === 'all' ? '↔' : key === 'from' ? '−' : '+';
            return `<div class="ld-zone ld-zone-${pickerTone(key)}">
        ${zoneHead(mark, pickerTitle(key), `<strong>${fmtInt(list.length)}</strong>`)}
        <div class="ld-plan-rows">
          <div class="ld-transfer ld-plan-head"><span>${esc(T('col.person'))}</span><span>${esc(T('before'))}</span><span>+/−</span><span>${esc(T('after'))}</span></div>
          ${list.map(transfer).join('')}
        </div></div>`;
        };
        const giver = (p) => p.cod || (!toOperators() && st.from.has(p.id)) || st.action === 'complex';
        const [b0, b1] = pv.spread_before, [a0, a1] = pv.spread_after;
        const lvl = st.action === 'level' ? `<div class="ld-lvl">
        <div><span>${esc(T('spreadWas'))}</span><b>${fmtInt(b0)}–${fmtInt(b1)}</b></div>${svg('M2 8h11M10 4l4 4-4 4', 14)}
        <div class="ok"><span>${esc(T('spreadNow'))}</span><b>${fmtInt(a0)}–${fmtInt(a1)}</b></div></div>
        ${pv.shortage || a1 - a0 > 1 ? `<p class="ld-note">${esc(T('levelNote'))}</p>` : ''}` : '';
        return `<div class="ld-prev">
      <div class="ld-prev-h"><b>${esc(T('before→after'))}</b><span class="muted">${esc(T('sumCards', { c: fmtInt(pv.cards), cu: plural(pv.cards) }))}${rel ? ` · ${esc(T('relOi', { n: fmtInt(pv.oi || 0) }))}` : ''} ${esc(stWhere())}${pv.no_cod ? ` · <b class="ld-warn-n">${esc(T('noCod', { n: fmtInt(pv.no_cod) }))}</b>` : ''}</span></div>
      ${lvl}${relNotes}
      ${pv.no_cod ? `<p class="ld-note warn">${esc(T('noCodNote'))}</p>` : ''}
      ${st.action === 'level' ? reviewGroup('all', ps) : reviewGroup('from', ps.filter(giver)) + reviewGroup('to', ps.filter((p) => !giver(p)))}
    </div>`;
    }
    function whichHTML() {
        const types = (st.data?.types || []).filter((x) => st.types.has(x.id)).map((x) => x.name);
        const parts = [
            ...(types.length ? [types.join(', ')] : []),
            st.source ? T('source.' + st.source) : T('whichAnySource'),
            ...(st.regions.size ? [T('whichRegions', { n: st.regions.size })] : []),
            ...(oiLabel() ? [oiLabel()] : []),
        ];
        const typeChips = st.category === 'estate' && st.data?.types?.length ? `<div class="ld-chips">${st.data.types.map((x) => `<label class="ld-chip ${st.types.has(x.id) ? 'on' : ''}"><input type="checkbox" data-ds-type="${x.id}" ${st.types.has(x.id) ? 'checked' : ''}>${esc(x.name)}<em>${fmtInt(x.n)}</em></label>`).join('')}</div>` : '';
        const body = st.whichOpen ? `${typeChips}
      <div class="ld-row"><div class="ld-seg sm" role="radiogroup" aria-label="${esc(T('source'))}">${SOURCES.map((k) => `<button type="button" role="radio" data-ds-src="${k || 'any'}" aria-checked="${st.source === k}" aria-pressed="${st.source === k}">${esc(T('source.' + (k || 'any')))}</button>`).join('')}</div></div>` : '';
        return `<div class="ld-blk ld-which ${st.whichOpen ? 'open' : ''}">
      <div class="ld-sum"><span class="ld-sum-l">${esc(T('which'))}</span><span class="ld-sum-t ld-ell" title="${esc(parts.join(' · '))}">${esc(parts.join(' · '))}</span>
        <button type="button" class="ld-link" data-ds-which aria-expanded="${st.whichOpen}">${esc(T(st.whichOpen ? 'whichHide' : 'whichEdit'))}</button></div>
      ${body}</div>`;
    }
    const oiLabel = () => {
        const a = oiNum(st.oiMin), b = oiNum(st.oiMax);
        return a != null && b != null ? T('oiBetween', { a, b }) : a != null ? T('oiAtLeast', { a }) : b != null ? T('oiAtMost', { b }) : '';
    };
    const oiHTML = () => `<div class="ld-row ld-oi"><span class="ld-lbl">${esc(T('oiRange'))}</span>
      <label class="ld-num sm"><span class="muted">${esc(T('oiFrom'))}</span><input type="number" min="0" inputmode="numeric" value="${esc(String(st.oiMin))}" data-ds-oi="min" aria-label="${esc(T('oiRange') + ' ' + T('oiFrom'))}"></label>
      <label class="ld-num sm"><span class="muted">${esc(T('oiTo'))}</span><input type="number" min="0" inputmode="numeric" value="${esc(String(st.oiMax))}" data-ds-oi="max" aria-label="${esc(T('oiRange') + ' ' + T('oiTo'))}"></label>
      ${oiLabel() ? '' : `<span class="muted">${esc(T('oiAny'))}</span>`}</div>`;
    function complexHTML() {
        const pv = ready() ? st.preview : null;
        const types = st.category === 'estate' && st.data?.types?.length
            ? `<span class="ld-cx-l">${esc(T('cx.kind'))}</span><div class="ld-chips">${st.data.types.map((x) => `<label class="ld-chip ${st.types.has(x.id) ? 'on' : ''}"><input type="checkbox" data-ds-type="${x.id}" ${st.types.has(x.id) ? 'checked' : ''}>${esc(x.name)}<em>${fmtInt(x.n)}</em></label>`).join('')}</div>` : '';
        const num = (v, l, cls = '') => `<div class="ld-cx-n"><b class="${cls}">${v == null ? '—' : fmtInt(v)}</b><span>${esc(l)}</span></div>`;
        const ps = (pv?.people || []).filter((p) => p.after !== p.before).sort((x, y) => (y.before - y.after) - (x.before - x.after));
        const table = ps.length ? `<table class="ld-cx-t"><thead><tr><th>${esc(T('cx.op'))}</th><th class="n">${esc(T('cx.gone'))}</th><th class="n">${esc(T('cx.left'))}</th></tr></thead>
      <tbody>${ps.map((p) => `<tr><td><span class="ld-ell" title="${esc(p.name)}">${esc(p.name)}</span></td><td class="n down">−${fmtInt(p.before - p.after)}</td><td class="n">${fmtInt(p.after)}</td></tr>`).join('')}</tbody></table>` : '';
        const hint = !oiNum(st.oiMin) ? T('cx.needOi') : !pv ? T('counting') : !pv.cards ? T('nothing') : '';
        return `<div class="ld-zone ld-zone-amber">${zoneHead(3, T('cx.title'))}
      <div class="ld-zone-body ld-cx"><small class="muted">${esc(T('cx.hint'))}</small>
        ${types}
        <span class="ld-cx-l">${esc(T('cx.oi'))}</span>
        <div class="ld-row"><span class="muted">${esc(T('oiFrom'))}</span><label class="ld-num sm"><input type="number" min="1" inputmode="numeric" value="${esc(String(st.oiMin))}" data-ds-oi="min" aria-label="${esc(T('cx.oi'))}"></label><span class="muted">${esc(T('cx.andMore'))}</span></div>
        <span class="ld-cx-l">${esc(T('cx.found'))}</span>
        <div class="ld-cx-ns">${num(pv?.cards, T('cx.cards'))}${num(pv?.oi, T('cx.oiN'))}${num(pv?.started, T('cx.started'), 'warn')}</div>
        ${hint ? `<p class="muted">${esc(hint)}</p>` : table}
        <label class="ld-fc"><input type="checkbox" data-ds-takestarted ${st.takeStarted ? 'checked' : ''}><span>${esc(T('cx.takeStarted'))}</span></label>
        ${pv?.skipped_no_cod ? `<p class="ld-note warn">${esc(T('relSkipped', { n: fmtInt(pv.skipped_no_cod) }))}</p>` : ''}
      </div></div>`;
    }
    const pickerTitle = (key) => T(key === 'to' ? 'toTitle' : st.action === 'level' ? 'between' : ['release', 'complex'].includes(st.action) ? 'relFromTitle' : 'fromTitle');
    const pickerTone = (key) => st.action === 'level' ? 'blue' : key === 'to' ? 'teal' : 'amber';
    const pickerNumber = (key) => key === 'to' && st.action !== 'free' ? 4 : 3;
    function zoneHead(mark, title, end = '') {
        return `<span class="ld-zone-head"><span class="ld-zone-index">${esc(String(mark))}</span>
      <b>${esc(title)}</b>${end}</span>`;
    }
    function groupHTML(key) {
        const from = key === 'from';
        const list = [...st[key]].map(byId).concat(from ? [...st.fromCod].map(codById) : [...st.toOp].map(opById)).filter(Boolean);
        const label = list.length === 1 ? list[0].name : list.length ? T('plSel', { n: fmtInt(list.length) }) : T('pickPeople');
        const hint = !from && st.toOp.size ? T('opTo') : from && st.fromCod.size ? T('codFrom') : '';
        return `<button type="button" class="ld-zone ld-zone-${pickerTone(key)}" data-ds-pick="${key}">
      ${zoneHead(pickerNumber(key), pickerTitle(key), CHEVRON)}
      <span class="ld-group-line">
        <span class="ld-group-name"><b>${esc(label)}</b>${hint ? `<small>${esc(hint)}</small>` : ''}</span>
        ${list.length ? `<span class="ld-faces">${list.slice(0, 3).map((p) => `<span class="ld-av" style="background:${tone(p.id)}">${esc(initials(p.name))}</span>`).join('')}
          ${list.length > 3 ? `<span class="ld-av ld-extra">+${list.length - 3}</span>` : ''}</span>` : ''}
      </span></button>`;
    }
    function selectionHTML(key) {
        const from = key === 'from';
        const hint = from ? st.action === 'level' ? 'betweenHint' : st.action === 'release' ? 'relFromHint' : 'fromHint'
            : st.action === 'free' ? 'toHintFree' : 'toHint';
        return `<div class="ld-dr-b ld-select" data-ds-scroll>
      <div class="ld-zone ld-zone-${pickerTone(key)}">${zoneHead(pickerNumber(key), pickerTitle(key))}
        <small class="ld-zone-body muted">${esc(T(hint))}</small></div>
      ${pickerHTML(key)}${from ? codPickerHTML() : opPickerHTML()}
      </div><div class="ld-dr-f"><span>${esc(T('plSel', { n: st[key].size + (from ? st.fromCod.size : st.toOp.size) }))}</span>
        <button type="button" class="btn btn-primary" data-ds-edit>${esc(t('pages.done'))}</button></div>`;
    }
    function splitHTML() {
        if (!st.preview?.cards || !['move', 'all', 'free'].includes(st.action))
            return '';
        const ids = toOperators() ? st.toOp : st.to;
        const shares = st.preview.people.filter((p) => !p.cod && ids.has(p.id)).map((p) => p.after - p.before);
        if (shares.length < 2)
            return '';
        const min = Math.min(...shares), max = Math.max(...shares);
        return `<div class="ld-sum"><span>${esc(T('eachGets'))}</span><b>${min === max ? fmtInt(min) : fmtInt(min) + '–' + fmtInt(max)}</b></div>`;
    }
    function cmdHTML() {
        if (st.step === 'from' || st.step === 'to')
            return selectionHTML(st.step);
        const a = st.action;
        const amount = a === 'release'
            ? `<div class="ld-row"><span class="ld-num">${st.relMode === 'all' ? '' : `<input type="number" min="1" ${percentMode() ? 'max="100"' : ''} aria-label="${esc(T('howMany'))}" value="${esc(String(st.amount))}" data-ds-amount>`}
          <span class="ld-sel"><select data-ds-relmode aria-label="${esc(T('howMany'))}"><option value="pct" ${st.relMode === 'pct' ? 'selected' : ''}>${esc(T('pctEach'))}</option><option value="pcs" ${st.relMode === 'pcs' ? 'selected' : ''}>${esc(T('cardsEach'))}</option><option value="all" ${st.relMode === 'all' ? 'selected' : ''}>${esc(T('relAll'))}</option></select></span></span></div>
        <label class="ld-row ld-fc"><input type="checkbox" data-ds-untouched ${st.untouched ? 'checked' : ''}><span>${esc(T('untouchedOp'))}</span></label>`
            : a === 'move' || a === 'free'
                ? `<div class="ld-row"><span class="ld-num"><input type="number" min="1" ${percentMode() ? 'max="100"' : ''} aria-label="${esc(T('howMany'))}" value="${esc(String(st.amount))}" data-ds-amount>
          ${a === 'move' ? `<span class="ld-sel"><select data-ds-unit aria-label="${esc(T('howMany'))}"><option value="pct" ${st.percent ? 'selected' : ''}>${esc(T('pctEach'))}</option><option value="pcs" ${st.percent ? '' : 'selected'}>${esc(T('cardsEach'))}</option></select></span>` : `<span class="muted">${esc(plural(+st.amount))}</span>
          ${availableFree() && !st.error ? `<button type="button" class="ld-link" data-ds-free-all>${esc(T('plAll', { n: fmtInt(availableFree()) }))}</button>` : ''}`}</span></div>` : '';
        const fixNote = st.fix ? `<div class="ld-fixnote">${svg(ACT_ICON[a] || ACT_ICON.level, 16)}<span>${esc(T(st.fix.over ? 'fixFromOver' : 'fixFromUnder', { name: short(st.fix.name), n: fmtInt(st.fix.n) }))}<small>${esc(T('fixNote'))}</small></span></div>` : '';
        const cnt = (id) => (st.data?.statuses || []).find((x) => x.id === id)?.n || 0;
        const stOpts = [...work().map((id) => ({ v: String(id), l: statusLabel(id), n: cnt(id) })), { v: 'all', l: T(st.category === 'estate' ? 'stAll' : 'stBoth'), n: work().reduce((m, id) => m + cnt(id), 0) }]
            .map((o) => `<option value="${o.v}" ${o.v === stSelValue() ? 'selected' : ''}>${esc(o.l)} — ${fmtInt(o.n)}</option>`).join('');
        const menu = `<div class="ld-acts" role="radiogroup" aria-label="${esc(T('what'))}">${actions().map((k) => `<button type="button" role="radio" data-ds-action="${k}" aria-checked="${k === a}" class="ld-act">
        <span class="ld-act-i">${svg(ACT_ICON[k], 15)}</span><span class="ld-act-t"><b>${esc(T('act.' + k))}</b><small>${esc(T('act.' + k + '.hint'))}</small></span></button>`).join('')}</div>`;
        const action = `<div class="ld-zone ld-zone-violet">
      <button type="button" class="ld-action-head" data-ds-menu aria-expanded="${st.menu}">
        ${zoneHead(1, T('what'), `<span>${esc(T(st.menu ? 'whichHide' : 'act.' + a))}</span>${CHEVRON}`)}
      </button>${st.menu ? `<div class="ld-zone-body">${menu}</div>` : ''}</div>`;
        const filters = `<div class="ld-zone ld-zone-blue">${zoneHead(2, T('stPick'))}
      <div class="ld-zone-body">
        <label class="ld-sum ld-filter"><span>${esc(T('category'))}</span><span class="ld-sel"><select data-ds-category>
          ${CATEGORIES.map((c) => `<option value="${c}" ${st.category === c ? 'selected' : ''}>${esc(T('cat.' + c))}</option>`).join('')}
        </select></span></label>
        <label class="ld-sum ld-filter"><span>${esc(T('status'))}</span><span class="ld-sel"><select data-ds-stsel>${stOpts}</select></span></label>
        ${a === 'complex' ? '' : whichHTML() + oiHTML()}
      </div></div>`;
        const count = st.from.size + st.fromCod.size;
        const freeInfo = a === 'free' ? `<span>${esc(freeLabel())} · ${st.error || availableFree() == null ? '—' : fmtInt(availableFree())}</span>` : '';
        const math = count > 1 && (a === 'move' && !st.percent || a === 'release' && st.relMode === 'pcs') && !amountError()
            ? `<span class="ld-math">${fmtInt(count)} × ${fmtInt(+st.amount)} = ${fmtInt(count * st.amount)}</span>` : '';
        const pv = st.preview, review = st.step === 'review' && pv?.cards;
        const total = pv?.cards ? T('sumCards', { c: fmtInt(pv.cards), cu: plural(pv.cards) }) : '';
        const label = review ? T(a === 'complex' ? 'cx.applyN' : a === 'release' ? 'relApplyN' : 'applyN', { n: fmtInt(pv.cards), unit: plural(pv.cards) })
            : T('review') + (pv?.cards ? ' · ' + fmtInt(pv.cards) : '');
        const prompt = failed ? `<div class="ld-sum"><span>${esc(T('planFailed'))}</span><button type="button" class="ld-link" data-ds-retry>${esc(T('retryPlan'))}</button></div>`
            : !amountError() && a !== 'complex' && !pv?.cards ? previewHTML() : '';
        return `<div class="ld-dr-b ld-setup" data-ds-scroll>
      ${review ? `<b>${esc(T('act.' + a))} · ${esc(T('cat.' + st.category))}</b>${splitHTML()}${previewHTML()}` : `
        ${action}${filters}
        ${fixNote}
        ${a === 'complex' ? complexHTML() + (failed ? prompt : '') : `
          ${a !== 'free' ? groupHTML('from') : ''}
          ${a !== 'level' && a !== 'release' ? groupHTML('to') : ''}
          ${amount ? `<div class="ld-zone ld-zone-blue">${zoneHead(a === 'move' ? 5 : 4, T('howMany'), freeInfo || math)}
            <div class="ld-zone-body">${amount}${splitHTML()}</div></div>` : splitHTML()}
          ${prompt}`}
      `}
      </div>
      <div class="ld-dr-f">
        <div class="ld-feedback" aria-live="polite">
          ${conflict ? `<p class="ld-note warn">${esc(T('changed'))}</p>` : ''}
          ${amountError() ? `<p class="ld-note warn">${esc(amountError())}</p>` : ''}
          ${pv?.summary ? summaryHTML(pv.summary, pv.cards, pv.people) : total ? `<b>${esc(total)}</b>` : ''}
        </div>
        <button type="button" class="btn btn-ghost btn-sm" ${review ? 'data-ds-edit' : 'data-ds-reset'}>${esc(review ? T('whichEdit') : t('pages.reset'))}</button>
        <button type="button" class="btn btn-primary btn-sm" ${review ? 'data-ds-apply' : 'data-ds-review'} ${pv?.cards && !st.busy ? '' : 'disabled'}>${esc(label)}</button></div>`;
    }
    function logHTML() {
        if (!st.log.length)
            return `<div class="ld-dr-b"><p class="muted">${esc(T('logEmpty'))}</p></div>`;
        const loc = getFormatLocale();
        const dayKey = (d) => `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
        const now = new Date(), yest = new Date(now);
        yest.setDate(now.getDate() - 1);
        const dayLabel = (d) => {
            const dm = d.toLocaleDateString(loc, { day: 'numeric', month: 'long' });
            return dayKey(d) === dayKey(now) ? `${T('today')} · ${dm}` : dayKey(d) === dayKey(yest) ? `${T('yesterday')} · ${dm}` : dm;
        };
        const hm = (s) => new Date(s).toLocaleTimeString(loc, { hour: '2-digit', minute: '2-digit' });
        const person = (name, id, role) => `<span class="ld-jwho">${name ? `<span class="ld-av sm" style="background:${tone(id)}">${esc(initials(name))}</span>` : '<span class="ld-jfree"></span>'}
      <span class="ld-jnm"><b title="${esc(name || '')}">${esc(name ? short(name) : T('freeShort'))}</b>${role ? `<small>${esc(role)}</small>` : ''}</span></span>`;
        let day = '';
        return `<div class="ld-dr-b" data-ds-scroll><div class="ld-jrows">${st.log.map((j, i) => {
            const c = typeof j.command === 'string' ? JSON.parse(j.command) : j.command || {};
            const act = c.action || 'move', moves = j.moves || [], d = new Date(j.created), rolled = !!j.rolled_back_at, ret = j.returnable || 0;
            const fromCod = moves.some((m) => m.from_team === 'cod');
            const team = j.who === 'op' ? T(act === 'release' ? 'jRelease' : fromCod ? 'jFromCod' : 'jToOp') : T('jCod');
            const toRole = j.who === 'op' ? T('opTag') : T('codTag');
            const chip = rolled ? `<span class="ld-jchip">${esc(T('jRolled', { t: hm(j.rolled_back_at) }))}</span>`
                : ret && ret === j.cards ? `<span class="ld-jchip ok">${esc(T('jCanUndo'))}</span>`
                    : ret ? `<span class="ld-jchip part">${esc(T('jPart'))}</span>` : `<span class="ld-jchip">${esc(T('jAllBusy'))}</span>`;
            const open = st.jtouched ? st.jopen.has(j.id) : i === 0;
            const dk = dayKey(d), head = dk !== day ? `<div class="ld-jday">${esc(dayLabel(d))}</div>` : '';
            day = dk;
            const rows = moves.map((m) => `<div class="ld-jtr">
          ${person(m.from_name, m.from, m.from_name ? (m.from_team === 'cod' ? T('codTag') : toRole) : '')}
          <span class="ld-jarr">${svg('M3 8h10M9 4l4 4-4 4', 14)}</span>
          ${m.to == null && act === 'release' ? `<span class="ld-jwho"><span class="ld-jnm"><b>${esc(T('codTag'))}</b></span></span>` : person(m.to_name, m.to, toRole)}
          <span class="ld-jnum">${fmtInt(m.cards)}${rolled ? '' : `<small>${esc(m.returnable ? T('jMoveBack', { n: fmtInt(m.returnable) }) : T('jMoveBusy'))}</small>`}</span></div>`).join('');
            const foot = rolled ? `<p>${esc(T('wasRolledBack', { n: fmtInt(j.rolled_back_cards || 0) }))}</p>`
                : ret ? `<p>${esc(ret === j.cards ? T('jAllBack', { n: fmtInt(ret) }) : T('jPartBack', { k: fmtInt(j.cards - ret), n: fmtInt(ret) }))}</p>
            <button type="button" class="btn btn-sm ld-red" data-ds-undo="${j.id}">${esc(T('rollbackN', { n: fmtInt(ret) }))}</button>`
                    : `<p>${esc(T('noRollback'))}</p>`;
            return `${head}<div class="ld-jr ${open ? 'open' : ''} ${rolled ? 'off' : ''}">
        <button type="button" class="ld-jr-h" data-ds-jtoggle="${j.id}" aria-expanded="${open}">
          <span class="ld-jr-i">${svg(ACT_ICON[act] || ACT_ICON.move, 15)}</span>
          <span class="ld-jr-t"><b>${esc(T('act.' + act))} · ${fmtInt(j.cards)} ${esc(plural(j.cards))}</b><small>${esc(hm(j.created))} · ${esc(short(j.author))} · ${esc(team)}</small></span>
          ${chip}<span class="ld-jchev">${svg('m6 4 4 4-4 4', 12)}</span></button>
        ${open ? `${summaryHTML(c.summary, j.cards, moves.map((m) => ({ id: Number(m.from), cod: m.from_team === 'cod', name: m.from_name })), true)}<div class="ld-jtb"><div class="ld-jtr h"><span>${esc(T('jFrom'))}</span><span></span><span>${esc(T('jTo'))}</span><span style="text-align:right">${esc(T('jCards'))}</span></div>${rows}</div>
        <div class="ld-jft">${foot}</div>` : ''}</div>`;
        }).join('')}</div></div>`;
    }
    function drawerHeaderHTML() {
        if (st.step === 'from' || st.step === 'to') {
            return `<button type="button" class="btn btn-ghost ld-back" data-ds-back>
        ${svg('M14 8H2m5-5L2 8l5 5')}${esc(T('backToDistribution'))}</button>`;
        }
        return `<div class="ld-tabs" role="tablist">
          <button type="button" role="tab" data-ds-pane="cmd" aria-selected="${st.pane === 'cmd'}">${esc(T('tabCmd'))}</button>
          <button type="button" role="tab" data-ds-pane="log" aria-selected="${st.pane === 'log'}">${esc(T('tabLog'))} <span class="pill-mini">${st.log.length}</span></button></div>
        <button type="button" class="ld-x" data-ds-close aria-label="${esc(T('close'))}">${svg('M4 4l8 8M12 4l-8 8')}</button>`;
    }
    function drawerHTML() {
        return `<aside class="ld-drawer" aria-hidden="${!st.drawer}" ${st.drawer ? '' : 'inert'} data-ds-drawer data-step="${st.step}">
      <div class="ld-dr-h">${drawerHeaderHTML()}</div>
      ${st.pane === 'log' ? logHTML() : cmdHTML()}
    </aside>`;
    }
    function paintDrawer() {
        const dr = scope.root.querySelector('[data-ds-drawer]');
        if (!dr)
            return render();
        const top = dr.dataset.step === st.step ? dr.querySelector('[data-ds-scroll]')?.scrollTop || 0 : 0;
        const focus = document.activeElement?.closest?.('[data-ds-drawer]') ? document.activeElement : null;
        const sel = focus?.dataset?.dsToggle ? `[data-ds-toggle="${focus.dataset.dsToggle}"]`
            : focus?.dataset?.dsPq ? `[data-ds-pq="${focus.dataset.dsPq}"]` : focus?.dataset?.dsOi ? `[data-ds-oi="${focus.dataset.dsOi}"]`
                : focus?.matches?.('[data-ds-amount]') ? '[data-ds-amount]' : null;
        const pos = focus?.selectionStart;
        const lists = Object.fromEntries([...dr.querySelectorAll('[data-ds-pl]')].map((el) => [el.dataset.dsPl, el.scrollTop]));
        dr.outerHTML = drawerHTML();
        scope.root.querySelectorAll('[data-ds-pl]').forEach((el) => { el.scrollTop = lists[el.dataset.dsPl] || 0; syncMore(el); });
        const sc = scope.root.querySelector('[data-ds-scroll]');
        if (sc)
            sc.scrollTop = top;
        if (sel) {
            const el = scope.root.querySelector(sel);
            el?.focus({ preventScroll: true });
            if (el && pos != null)
                el.setSelectionRange(pos, pos);
        }
        paintRoles();
        const bar = scope.root.querySelector('.ld-stbar');
        if (bar)
            bar.outerHTML = statusBarHTML();
    }
    function paintRoles() {
        if (phone()) {
            scope.root.querySelectorAll('[data-ds-pbody]').forEach((el) => { const p = byId(Number(el.dataset.dsPbody)); if (p)
                el.innerHTML = personBodyHTML(p); });
            const list = scope.root.querySelector('[data-ds-plist]');
            if (list)
                list.outerHTML = phoneListHTML(rowsData());
            return;
        }
        const after = scope.root.querySelector('[data-col="after"] .col-label');
        if (after)
            after.textContent = T(toOperators() ? 'withoutOp' : 'after');
        scope.root.querySelectorAll('[data-ds-cols] .dtbl-tr').forEach((tr) => {
            const p = byId(Number(tr.dataset.row));
            const td = tr.querySelectorAll('.dtbl-td')[1];
            if (!p || !td)
                return;
            td.innerHTML = cell({ key: 'role' }, p);
            if (st.drawer) {
                const cells = tr.querySelectorAll('.dtbl-td');
                cells[3].innerHTML = planCell('delta', p);
                cells[4].innerHTML = planCell('after', p);
            }
        });
    }
    const freeCount = () => st.data?.free_cards ?? 0;
    const availableFree = () => oiLabel() ? st.preview?.summary?.available : freeCount();
    const freeLabel = () => T(st.who === 'cod' ? 'withoutCod' : 'withoutOp');
    function freeStatHTML() {
        const n = freeCount();
        return `<button type="button" class="ld-stat f ld-free" data-ds-free ${n && !loading && !st.error ? '' : 'disabled'}
      title="${esc(T('statFreeHint'))}"><span>${esc(freeLabel())} <b>${st.error ? '—' : fmtInt(n)}</b></span>${n && !st.error ? `<strong>${esc(T('freeGo'))} →</strong>` : ''}</button>`;
    }
    function statsHTML() {
        const ps = people(), all = ps.reduce((a, p) => a + load(p), 0);
        const withOp = ps.reduce((n, p) => n + (p.with_operator || 0), 0);
        const loads = active().map(load), min = loads.length ? Math.min(...loads) : 0, max = loads.length ? Math.max(...loads) : 0;
        const k = (cls, l, v, tt) => `<span class="ld-stat ${cls}" title="${esc(tt)}"><b>${v}</b>${esc(l)}</span>`;
        if (phone()) {
            return `<div class="ld-stats ld-compact">
        ${k('', T('statAssigned'), fmtInt(all), T('statAssignedHint'))}
        ${freeStatHTML()}
        ${k('', T('statAvg', { a: fmtInt(min), b: fmtInt(max) }), fmtInt(avg()), T('statAvgHint'))}
        <details><summary>${esc(t('mobile.ui.totals'))}</summary>
          ${st.who === 'cod' ? k('', T('withOp'), fmtInt(withOp), T('withOpHint')) + k('', T('withoutOp'), fmtInt(all - withOp), T('withoutOpHint'))
                : k('', T('statCodOnly'), fmtInt((st.data?.cod_people || []).reduce((a, p) => a + p.assigned, 0)), T('statCodOnlyHint'))}
          <p class="muted">${esc(T('statAvgHint'))}</p>
        </details>
      </div>`;
        }
        return `<div class="ld-stats">
      ${k('', T('statAssigned'), fmtInt(all), T('statAssignedHint'))}
      ${st.who === 'cod' ? k('', T('withOp'), fmtInt(withOp), T('withOpHint')) + k('', T('withoutOp'), fmtInt(all - withOp), T('withoutOpHint')) : ''}
      ${freeStatHTML()}
      ${st.who === 'op' ? k('', T('statCodOnly'), fmtInt((st.data?.cod_people || []).reduce((a, p) => a + p.assigned, 0)), T('statCodOnlyHint')) : ''}
      ${k('', T('statAvg', { a: fmtInt(min), b: fmtInt(max) }), fmtInt(avg()), T('statAvgHint'))}
    </div>`;
    }
    function paintTable(withHead = false) {
        const list = scope.root.querySelector('[data-ds-plist]');
        if (list) {
            list.outerHTML = phoneListHTML(rowsData());
            return;
        }
        const box = scope.root.querySelector('[data-ds-cols]');
        if (!box)
            return render();
        widths = layoutOf().widths;
        const c = COLUMNS(), rows = rowsData();
        const body = `<div class="ld-rows">${rows.length ? bodyRows(c, rows) : `<p class="muted ld-empty">${esc(T('emptyFilter'))}</p>`}</div>`;
        if (withHead) {
            const top = box.scrollTop, left = box.scrollLeft;
            box.style.cssText = tableVars(c);
            box.innerHTML = headHTML({ cols: c, widths, sort: st.sort }) + body;
            box.scrollTop = top;
            box.scrollLeft = left;
            decorateHead();
            bindColumnResize(scope, { rootSel: '[data-ds-cols]', cols: c, widths, onCommit: saveWidths });
        }
        else {
            box.querySelector('.ld-rows').outerHTML = body;
            box.querySelectorAll('.ld-fun').forEach((f) => f.remove());
            box.querySelectorAll('.dtbl-th.filtered').forEach((th) => th.classList.remove('filtered'));
            decorateHead();
        }
        const foot = scope.root.querySelector('.ld-foot');
        if (foot)
            foot.outerHTML = footHTML(rows);
        markCols();
    }
    const allWork = () => work().every((id) => st.statuses.has(id));
    const stWhere = () => (allWork() ? T(st.category === 'estate' ? 'stInAll' : 'stInBoth') : T('stIn', { s: statusLabel([...st.statuses][0]) }));
    const stSelValue = () => (allWork() ? 'all' : String([...st.statuses][0]));
    const statusBarHTML = () => `<div class="ld-stbar muted"><b>${esc(T('cat.' + st.category))}</b> · ${esc(st.drawer ? (toOperators() ? T('codPreview') : T('selection') + ' · ' + stWhere()) : T('stCaption', { where: stWhere() }))}</div>`;
    function markCols() {
        const keys = COLUMNS().map((c) => c.key);
        work().forEach((id) => {
            const on = st.statuses.has(id), n = keys.indexOf('st:' + id);
            scope.root.querySelectorAll(`[data-ds-cols] .dtbl-th[data-sort="st:${id}"]`).forEach((th) => th.classList.toggle('ld-hl', on));
            scope.root.querySelectorAll('[data-ds-cols] .dtbl-tr').forEach((tr) => tr.querySelectorAll('.dtbl-td')[n]?.classList.toggle('ld-hl', on));
        });
    }
    let opening = false;
    function render() {
        if (!st.data) {
            scope.setHTML(`<div class="reg ld-screen"><div class="page-topline ld-top"><h2>${esc(T('title'))}</h2></div>${st.error ? `<p class="muted">${esc(T('loadFailed'))}</p>` : '<div class="ld-wait"></div>'}</div>`);
            return;
        }
        widths = layoutOf().widths;
        const c = COLUMNS(), rows = rowsData();
        const slide = opening;
        opening = false;
        scope.setHTML(`<div class="reg ld-screen">
      <div class="page-topline ld-top">
        <h2>${esc(T('title'))}</h2>
        <div class="ld-seg" role="group" aria-label="${esc(T('whoLabel'))}">
          <button type="button" data-ds-who="op" aria-pressed="${st.who === 'op'}">${esc(T('who.op'))}</button>
          <button type="button" data-ds-who="cod" aria-pressed="${st.who === 'cod'}">${esc(T('who.cod'))}</button></div>
        ${statsHTML()}
        <span class="ld-sp"></span>
        ${phone() ? '' : tableTools()}
        <button type="button" class="btn btn-primary" data-ds-open>${svg('M2 5h8M2 11h12M12 3l2 2-2 2', 14)} ${esc(T('distribute'))}</button>
        ${phone() ? `<button type="button" class="btn" data-ds-log>${esc(T('tabLog'))}${st.log.length ? ` · ${st.log.length}` : ''}</button>` : ''}
      </div>
      <div class="reg-main ld-body ${st.drawer && !slide ? 'open' : ''}">
        ${railHTML()}
        <section class="reg-body">
          <div class="ld-list-search"><label class="ld-search">${SEARCH}<input type="search" placeholder="${esc(T('searchName'))}" value="${esc(st.q)}" data-ds-q></label>${statusBarHTML()}</div>
          ${phone() ? phoneListHTML(rows) : `<div class="ld-view"><div class="dtbl-box ld-box" data-ds-cols style="${tableVars(c)}">${headHTML({ cols: c, widths, sort: st.sort })}
            <div class="ld-rows">${rows.length ? bodyRows(c, rows) : `<p class="muted ld-empty">${esc(T('emptyFilter'))}</p>`}</div></div></div>
          ${footHTML(rows)}`}
        </section>
        <div class="ld-dwrap">${drawerHTML()}</div>
      </div>
    </div>`);
        decorateHead();
        markCols();
        scope.root.querySelectorAll('[data-ds-pl]').forEach(syncMore);
        bindColumnResize(scope, { rootSel: '[data-ds-cols]', cols: c, widths, onCommit: saveWidths });
        bindTools(scope.root, () => {
            const list = rowsData();
            return {
                key: layoutOf().key, title: T('title') + ' · ' + T('who.' + st.who), layout: layoutOf(), redraw: () => paintTable(true),
                page: pageRows(list), total: list.length, all: () => list,
                text: exportValue, toast: host.toast, categories: ['load'],
                numbers: definitions().filter((c) => c.sort && !['name', 'load'].includes(c.key)).map((c) => c.key),
            };
        });
        if (slide)
            requestAnimationFrame(() => requestAnimationFrame(() => { if (st.drawer)
                scope.root.querySelector('.ld-body')?.classList.add('open'); }));
    }
    let drawerHold = null;
    let railHold = null;
    function backToForm() {
        const step = st.step;
        st.step = '';
        if (step === 'from' || step === 'to') {
            if (st.preview)
                paintDrawer();
            else
                refreshPreview();
            scope.root.querySelector(`[data-ds-pick="${step}"]`)?.focus();
        }
        else
            paintDrawer();
    }
    function drawerBack() {
        drawerHold?.();
        drawerHold = null;
        if (!scope.root.isConnected || !st.drawer)
            return;
        if (!st.step)
            return shutDrawer();
        drawerHold = holdSheetHistory(drawerBack);
        backToForm();
    }
    function redrawLayout() {
        const top = scope.root.querySelector('[data-ds-cols]')?.scrollTop || 0;
        render();
        const box = scope.root.querySelector('[data-ds-cols]');
        if (box)
            box.scrollTop = top;
    }
    function shutDrawer() {
        invalidatePreview();
        conflict = false;
        st.drawer = false;
        st.step = '';
        st.menu = false;
        if (st.restoreRail != null) {
            st.rail = st.restoreRail;
            st.restoreRail = null;
        }
        redrawLayout();
        scope.root.querySelector('.ld-body')?.classList.remove('open');
        const unhold = drawerHold;
        drawerHold = null;
        unhold?.();
    }
    const openDrawer = (pane) => {
        personClose?.();
        st.pane = pane;
        st.step = '';
        st.menu = false;
        if (phone() && !st.drawer && !drawerHold)
            drawerHold = holdSheetHistory(drawerBack);
        if (!st.drawer) {
            if (!phone()) {
                st.restoreRail = st.rail;
                st.rail = false;
            }
            st.drawer = true;
            opening = true;
            redrawLayout();
        }
        if (pane === 'log')
            paintDrawer();
        refreshPreview();
    };
    const changed = () => { conflict = false; refreshPreview(); };
    scope.root.addEventListener('click', (e) => {
        const ph = e.target.closest('[data-ds-person], [data-ds-log]');
        if (ph?.dataset.dsPerson)
            return openPerson(Number(ph.dataset.dsPerson));
        if (ph && 'dsLog' in ph.dataset)
            return openDrawer('log');
        if (e.target.matches?.('[data-ds-railback]') && st.rail) {
            scope.root.querySelector('[data-ds-rail]')?.click();
            return;
        }
        const b = e.target.closest('button');
        if (!b) {
            const th = e.target.closest('[data-sort]');
            if (th && !e.target.closest('[data-col-grip]')) {
                const k = th.dataset.sort;
                st.sort = { key: k, dir: st.sort.key === k && st.sort.dir === 'desc' ? 'asc' : 'desc' };
                st.page = 1;
                paintTable(true);
            }
            return;
        }
        if (b.disabled || st.busy)
            return;
        const d = b.dataset;
        if (d.dsDet) {
            const id = Number(d.dsDet);
            if (st.det.has(id))
                st.det.delete(id);
            else
                st.det.add(id);
            return paintTable();
        }
        if (d.pageTo && b.closest('.ld-foot')) {
            st.page = Number(d.pageTo);
            return paintTable();
        }
        if ('dsWhich' in d) {
            st.whichOpen = !st.whichOpen;
            return paintDrawer();
        }
        if ('dsRail' in d) {
            st.rail = !st.rail;
            persist();
            if (phone()) {
                if (st.rail && !railHold)
                    railHold = holdSheetHistory(() => { railHold = null; if (st.rail)
                        scope.root.querySelector('[data-ds-rail]')?.click(); });
                else if (!st.rail && railHold) {
                    const unhold = railHold;
                    railHold = null;
                    unhold();
                }
            }
            scope.root.querySelector('.reg-facets-wrap')?.classList.toggle('closed', !st.rail);
            scope.root.querySelector('.reg-facets-tab-arrow')?.classList.toggle('closed', !st.rail);
            scope.root.querySelector('.ld-body')?.classList.toggle('norail', !st.rail);
            b.setAttribute('aria-pressed', String(st.rail));
            return;
        }
        if (d.dsSec) {
            sections.toggle(d.dsSec, !toggleFacet(b));
            return;
        }
        if (d.dsSrc) {
            st.source = d.dsSrc === 'any' ? '' : d.dsSrc;
            return load_();
        }
        if ('dsMenu' in d) {
            st.menu = !st.menu;
            return paintDrawer();
        }
        if (d.dsPick) {
            st.step = d.dsPick;
            st.menu = false;
            st.pq[st.step] = '';
            paintDrawer();
            return scope.root.querySelector('[data-ds-back]')?.focus({ preventScroll: true });
        }
        if ('dsEdit' in d || 'dsBack' in d)
            return backToForm();
        if ('dsRetry' in d)
            return refreshPreview();
        if ('dsReview' in d) {
            if (st.preview?.cards && confirmed && !loading) {
                st.step = 'review';
                paintDrawer();
            }
            return;
        }
        if (d.dsAdd || d.dsNone) {
            const key = d.dsAdd || d.dsNone;
            if (d.dsNone)
                st[key].clear();
            else {
                selectable(key).forEach((p) => st[key].add(p.id));
                if (key === 'to')
                    st.toOp.clear();
                if (key === 'toOp')
                    st.to.clear();
            }
            return changed();
        }
        if (d.dsWho) {
            if (d.dsWho === st.who)
                return;
            scope.root.querySelectorAll('[data-ds-who]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.dsWho === d.dsWho)));
            st.step = '';
            st.menu = false;
            st.fix = null;
            st.jtouched = false;
            if (d.dsWho === 'cod' && (st.action === 'release' || st.action === 'complex'))
                st.action = 'move';
            st.who = d.dsWho;
            st.page = 1;
            st.from.clear();
            st.fromCod.clear();
            st.to.clear();
            st.toOp.clear();
            st.preview = null;
            persist();
            return load_();
        }
        if ('dsFree' in d) {
            if (!freeCount() || loading || st.error)
                return;
            st.action = 'free';
            st.amount = freeCount();
            st.fix = null;
            st.untouched = false;
            st.from.clear();
            st.fromCod.clear();
            st.toOp.clear();
            st.oiMin = '';
            st.oiMax = '';
            conflict = false;
            return openDrawer('cmd');
        }
        if ('dsFreeAll' in d) {
            if (!availableFree() || loading || st.error)
                return;
            st.amount = availableFree();
            return changed();
        }
        if ('dsOpen' in d) {
            if (st.drawer && st.pane === 'cmd')
                return shutDrawer();
            return openDrawer('cmd');
        }
        if ('dsLog' in d)
            return openDrawer('log');
        if ('dsClose' in d) {
            st.fix = null;
            return shutDrawer();
        }
        if (d.dsPane) {
            invalidatePreview();
            st.step = '';
            st.menu = false;
            st.pane = d.dsPane;
            paintDrawer();
            const sc = scope.root.querySelector('[data-ds-scroll]');
            if (sc)
                sc.scrollTop = 0;
            return refreshPreview();
        }
        const pick = (kind, id) => {
            const set = st[kind], other = kind === 'from' ? st.to : kind === 'to' ? st.from : null;
            if (set.has(id))
                set.delete(id);
            else {
                set.add(id);
                other?.delete(id);
            }
            if (kind === 'to' && set.has(id))
                st.toOp.clear();
            if (kind === 'toOp' && set.has(id))
                st.to.clear();
            if (!st.drawer || st.pane !== 'cmd')
                openDrawer('cmd');
            else
                changed();
        };
        if (d.dsFrom)
            return pick('from', Number(d.dsFrom));
        if (d.dsTo)
            return pick('to', Number(d.dsTo));
        if (d.dsPart)
            return pick('from', Number(d.dsPart));
        if (d.dsToggle) {
            const [k, id] = d.dsToggle.split('|');
            return pick(k, Number(id));
        }
        if (d.dsAction) {
            st.menu = false;
            if (st.action === d.dsAction)
                return paintDrawer();
            st.action = d.dsAction;
            st.fix = null;
            st.untouched = false;
            if (st.action === 'release' || st.action === 'complex') {
                st.to.clear();
                st.toOp.clear();
                st.fromCod.clear();
            }
            if (st.action === 'complex') {
                st.from.clear();
                if (!oiNum(st.oiMin))
                    st.oiMin = 4;
                st.oiMax = '';
            }
            if (st.action === 'free') {
                st.from.clear();
                if (freeCount() && !oiLabel())
                    st.amount = freeCount();
            }
            if (st.action === 'free' || st.action === 'level') {
                st.fromCod.clear();
                st.toOp.clear();
            }
            if (st.action === 'level') {
                st.to.forEach((id) => st.from.add(id));
                st.to.clear();
            }
            return changed();
        }
        if ('dsClear' in d) {
            st.fields = {};
            st.q = '';
            st.loads.clear();
            st.regions.clear();
            st.types.clear();
            st.source = '';
            return load_();
        }
        if ('dsReset' in d) {
            st.fix = null;
            st.from.clear();
            st.fromCod.clear();
            st.to.clear();
            st.toOp.clear();
            return changed();
        }
        if ('dsApply' in d)
            return apply();
        if (d.dsUndo)
            return rollback(d.dsUndo);
        if (d.dsJtoggle) {
            if (!st.jtouched) {
                st.jtouched = true;
                st.jopen = new Set(st.log.length ? [st.log[0].id] : []);
            }
            const id = st.log.find((x) => String(x.id) === d.dsJtoggle)?.id;
            if (st.jopen.has(id))
                st.jopen.delete(id);
            else
                st.jopen.add(id);
            return paintDrawer();
        }
        if (d.dsFix)
            return fixLoad(Number(d.dsFix));
    });
    scope.root.addEventListener('scroll', (e) => { if (e.target.dataset?.dsPl)
        syncMore(e.target); }, true);
    scope.root.addEventListener('input', (e) => {
        const d = e.target.dataset;
        if ('dsQ' in d) {
            st.q = e.target.value;
            st.page = 1;
            return paintTable();
        }
        if (d.dsPq) {
            st.pq[d.dsPq] = e.target.value;
            return paintDrawer();
        }
        if ('dsAmount' in d) {
            st.amount = e.target.value;
            changed();
        }
        if (d.dsOi) {
            st[d.dsOi === 'min' ? 'oiMin' : 'oiMax'] = e.target.value;
            refreshPreview();
        }
    });
    scope.root.addEventListener('change', (e) => {
        const x = e.target, d = x.dataset;
        if ('pageSize' in d && x.closest('.ld-foot')) {
            st.size = Number(x.value) || PAGE_SIZES[0];
            st.page = 1;
            persist();
            return paintTable();
        }
        if ('dsLoad' in d) {
            if (x.checked)
                st.loads.add(d.dsLoad);
            else
                st.loads.delete(d.dsLoad);
            st.page = 1;
            scope.root.querySelectorAll(`[data-ds-load="${d.dsLoad}"]`).forEach((i) => { i.checked = x.checked; });
            paintTable();
            if (phone())
                decorateHead();
            return;
        }
        if ('dsRegion' in d) {
            const id = isEmptyValue(d.dsRegion) ? 0 : Number(d.dsRegion);
            if (x.checked)
                st.regions.add(id);
            else
                st.regions.delete(id);
            return load_();
        }
        if ('dsCat' in d || 'dsCategory' in d) {
            const next = d.dsCat ?? x.value;
            if (!CATEGORIES.includes(next) || next === st.category)
                return;
            st.category = next;
            st.statuses = new Set([initialStatus(next)]);
            st.types.clear();
            st.page = 1;
            st.fix = null;
            for (const id of WORK)
                delete st.fields['st:' + id];
            if (st.sort.key.startsWith('st:'))
                st.sort = { key: 'assigned', dir: 'desc' };
            persist();
            return load_();
        }
        if ('dsType' in d) {
            const id = Number(d.dsType);
            if (x.checked)
                st.types.add(id);
            else
                st.types.delete(id);
            return load_();
        }
        if ('dsSource' in d) {
            st.source = d.dsSource === 'any' ? '' : d.dsSource;
            return load_();
        }
        if ('dsStsel' in d) {
            st.statuses = new Set(x.value === 'all' ? work() : [Number(x.value)]);
            st.page = 1;
            return load_();
        }
        if ('dsUnit' in d) {
            st.percent = x.value === 'pct';
            return changed();
        }
        if ('dsRelmode' in d) {
            st.relMode = x.value;
            return changed();
        }
        if ('dsUntouched' in d) {
            st.untouched = x.checked;
            return changed();
        }
        if ('dsTakestarted' in d) {
            st.takeStarted = x.checked;
            return changed();
        }
        if (d.dsOi)
            return changed();
        if (d.dsPsort) {
            st.psort[d.dsPsort] = x.value;
            return paintDrawer();
        }
    });
    scope.root.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !st.drawer)
            return;
        e.stopPropagation();
        if (st.step)
            return scope.root.querySelector('[data-ds-edit]')?.click();
        if (st.menu) {
            st.menu = false;
            return paintDrawer();
        }
        shutDrawer();
    });
    render();
    load_();
    return { destroy() { ++seq; invalidatePreview(); } };
}
