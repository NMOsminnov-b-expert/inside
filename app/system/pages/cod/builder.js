import { __css } from '../../env.js';
import { foldRows, turnCarets } from '../../kernel/rowFold.js';
import { esc } from '../../kernel/dom.js';
import { apiGet, apiPost, apiPut, apiDelete, apiDownload, apiPostText, parseCsv, listQuery } from '../../kernel/api.js';
import { openExportDialog } from '../../kernel/exportDialog.js';
import { openModal, confirmDialog } from '../../kernel/dialog.js';
import { showFailure } from '../../kernel/failure.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { isoToRu } from '../../kernel/dateField.js';
import { COD_HREF, go, parse } from '../../kernel/router.js';
import { reportHeader } from './reportHeader.js';
import { t as translate, getFormatLocale } from '../../localization/index.js';
import { loadLayout, saveLayout } from '../../kernel/layoutMemory.js';
import { sections } from './sectionCard.js';
import { ACCESS, MAX_GROUPS, ROWS, VIEWS, addGroup, addGroupedColumn, blankValue, buildDefinition, chartRows, columnGroups, draftOf, groupedColumns, hasChildren, COUNT, itemKey, measureColumns, measureOf, measureValue, moveColumnGroup, moveInGroup, nameFilter, newDraft, opsFor, pieSlices, saveBody, segByCode, shiftColumnGroup, shiftInGroup, statusBars, statusCounts, validateDefinition, validateSave, visibleItems, } from './builderModel.js';
import { gridHeadHTML, countHTML, pagerHTML, bindListControls, loadPageSize, savePageSize, orderByOf, PAGE_SIZES, } from '../../kernel/dataTable.js';
import { plural as pluralWord, fmtLocale, fmtDate } from '../../kernel/fmt.js';
import { tableLayout, layoutColumns, layoutBoxAttrs, layoutColGroupHTML, bindTableLayout } from '../../kernel/columns.js';
await __css(new URL('./builder.css', import.meta.url).href);
const tr = (k, params) => translate(`pages.cod.bld.${k}`, params);
const PREVIEW_DELAY = 350;
const PREVIEW_ROWS = 500;
const SIZE_KEY = 'inside.cod.reports.pageSize';
const cssEsc = (v) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'));
const PIE_TONES = ['blue', 'teal', 'amber', 'violet', 'green', 'rose', 'slate'];
const cache = { fields: null, fieldsError: null, fieldsLoading: false, roles: null };
function loadFields(repaint) {
    if (cache.fields || cache.fieldsLoading)
        return;
    cache.fieldsLoading = true;
    cache.fieldsError = null;
    apiGet('/cod/builder/fields')
        .then((r) => { cache.fields = Array.isArray(r) ? r : (r && r.items) || []; })
        .catch((e) => { cache.fieldsError = e; })
        .finally(() => { cache.fieldsLoading = false; repaint(); });
}
function loadRoles() {
    if (cache.roles)
        return Promise.resolve(cache.roles);
    return apiGet('/dictionaries/Role/values').then((r) => {
        cache.roles = ((r && r.values) || []).map((v) => ({ id: v.id, name: v.name }));
        return cache.roles;
    });
}
const fields = () => cache.fields || [];
const fieldOf = (key) => fields().find((f) => f.key === key) || null;
const fieldName = (key) => (fieldOf(key) || {}).name || key;
const GROUP_EDGE = { institution: 'blue', assignment: 'amber', contact: 'teal', collection: 'green', documents: 'violet', assets: 'slate', metrics: 'rose' };
const EDGES = ['blue', 'teal', 'amber', 'violet', 'green', 'rose', 'slate'];
const FOLDED = new Set(['documents', 'assets']);
const groupCode = (f) => f.group || f.group_name || 'other';
const groupOfKey = (key) => { const f = fieldOf(key); return f ? groupCode(f) : 'other'; };
function fieldGroups() {
    const out = new Map();
    fields().forEach((f) => {
        const code = groupCode(f);
        if (!out.has(code))
            out.set(code, { code, name: f.group_name || f.group || tr('group.other'), fields: [] });
        out.get(code).fields.push(f);
    });
    const list = [...out.values()];
    list.forEach((g, i) => { g.edge = GROUP_EDGE[g.code] || EDGES[i % EDGES.length]; });
    return list;
}
const groupInfo = (code) => fieldGroups().find((g) => g.code === code) || { code, name: tr('group.other'), edge: 'slate', fields: [] };
const statusKey = () => (fields().find((f) => f.key === 'status') || fields().find((f) => f.type === 'list' && /статус/i.test(f.name)) || {}).key || null;
const SIDE_KEY = 'cod.builder.side';
const SIDES = ['fields', 'filters', 'sort'];
const b = {
    sig: null, mode: 'new', report: null, reportError: null, reportLoading: false,
    draft: newDraft(), q: '', pal: {}, palShow: false, palClosed: !!loadLayout('cod.builder.pal', false), side: loadLayout(SIDE_KEY, 'fields'), collapsed: new Set(), limit: PREVIEW_ROWS,
    preview: { loading: false, error: null, data: null, seq: 0 }, timer: 0,
    ctx: null,
};
const builderRoute = () => {
    const q = parse().query;
    return { id: q.report ? String(q.report) : null, run: q.run === '1' };
};
function enterBuilder(ctx) {
    const r = builderRoute();
    const sig = `${r.id || ''}|${r.run}`;
    if (sig === b.sig)
        return;
    b.sig = sig;
    b.mode = r.id ? (r.run ? 'open' : 'edit') : 'new';
    b.report = null;
    b.reportError = null;
    b.collapsed = new Set();
    b.limit = PREVIEW_ROWS;
    b.preview = { loading: false, error: null, data: null, seq: b.preview.seq + 1 };
    if (!r.id) {
        b.draft = newDraft(ctx.tabFilters());
        schedule(0);
        return;
    }
    loadReport(r.id);
}
function loadReport(id) {
    b.reportLoading = true;
    apiGet(`/cod/reports/${encodeURIComponent(id)}`)
        .then((rep) => { b.report = rep; b.draft = draftOfReport(rep); schedule(0); })
        .catch((e) => { b.reportError = e; })
        .finally(() => { b.reportLoading = false; paint(); });
}
const draftOfReport = (rep) => draftOf({ ...(rep.definition || {}), tab_filters: rep.keep_filters ? (rep.definition || {}).tab_filters : null });
function schedule(delay = PREVIEW_DELAY) {
    clearTimeout(b.timer);
    b.timer = setTimeout(run, delay);
}
function regroup() {
    if (cache.fields && b.mode !== 'open')
        b.draft.columns = groupedColumns(b.draft.columns, groupOfKey);
}
function run() {
    regroup();
    const def = buildDefinition(b.draft, fields());
    const seq = ++b.preview.seq;
    if (validateDefinition(def)) {
        b.preview = { loading: false, error: null, data: null, seq };
        paintPreview();
        return;
    }
    b.preview.loading = true;
    paintPreview();
    apiPost('/cod/builder/run', def)
        .then((res) => { if (seq === b.preview.seq)
        b.preview = { loading: false, error: null, data: res, seq }; })
        .catch((e) => { if (seq === b.preview.seq)
        b.preview = { loading: false, error: e, data: null, seq }; })
        .finally(() => { if (seq === b.preview.seq)
        paintPreview(); });
}
const change = (structural = true) => {
    b.collapsed = new Set();
    b.limit = PREVIEW_ROWS;
    if (structural)
        paint();
    schedule();
};
const rowsLabel = (v) => tr(`rows.${v}`);
const viewLabel = (v) => tr(`view.${v}`);
const accessLabel = (v) => tr(`access.${v}`);
const opLabel = (op) => tr(`op.${op}`);
const fmtNum = (v) => fmtLocale(v, 3);
const nameOfValue = (v) => (v && typeof v === 'object' ? v.name ?? '' : v);
function cellText(col, values, ctx, item = null) {
    const v = values ? values[col.key] : undefined;
    if (col.key === 'problem' && item && item.type === 'row' && !item.awaiting_reply)
        return '';
    if (col.key === 'problem' && (v == null || v === ''))
        return item && item.awaiting_reply ? `<span class="muted">${esc(translate('pages.cod.rep.problem.none'))}</span>` : '';
    if (item && item.type === 'row' && col.key === statusKey() && v != null && ctx.statusExtras) {
        const st = ctx.statuses.find((x) => x.id === item.status_id);
        return `<span class="cod-st">${st ? ctx.statusChip({ status: st.code }) : esc(nameOfValue(v))}${ctx.statusExtras(item)}</span>`;
    }
    if (v == null || v === '')
        return '<span class="muted">—</span>';
    if (col.type === 'number')
        return esc(fmtNum(v));
    if (col.type === 'percent')
        return esc(`${fmtNum(Math.round(Number(v)))}%`);
    if (col.type === 'date')
        return esc(fmtDate(v, isoToRu));
    if (col.type === 'bool')
        return esc(tr(v ? 'yes' : 'no'));
    return esc(nameOfValue(v));
}
function groupLabel(item, def) {
    if (item.label != null && item.label !== '')
        return item.label;
    const key = (def.group_by || [])[item.level || 0];
    if (key === 'operator')
        return translate('pages.cod.rep.noOperator');
    if (key === 'region')
        return translate('pages.cod.rep.noRegion');
    return tr('noValue');
}
function chip(key, { attr = '', extra = '', drag = '' } = {}) {
    const f = fieldOf(key);
    const num = f && (f.type === 'number' || f.type === 'percent');
    return `<span class="bld-chip${num ? ' bld-chip-num' : ''}" ${drag} ${attr}>${drag ? '<i class="bld-grip" aria-hidden="true">⋮⋮</i>' : ''}<span class="bld-chip-txt">${esc(fieldName(key))}</span>${extra}</span>`;
}
const CHEVRON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
const ICON_FOLDER = '<svg viewBox="0 0 14 12" width="12" height="11" aria-hidden="true"><path d="M1.4 3V2.1h4l1 1.3h6.2v7.5H1.4z" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>';
const OPEN_BY_DEFAULT = 'institution';
const pickedIn = (g) => g.fields.filter((f) => b.draft.columns.includes(f.key)).length;
const palOpen = (g) => (b.q.trim() ? true : b.pal[g.code] ?? (!FOLDED.has(g.code) && (g.code === OPEN_BY_DEFAULT || pickedIn(g) > 0)));
function fieldTreeHTML({ q, isOpen, branch, drag }) {
    const needle = q.trim().toLowerCase();
    const groups = fieldGroups().map((g) => ({ ...g, shown: g.fields.filter((f) => !needle || f.name.toLowerCase().includes(needle)) })).filter((g) => g.shown.length);
    if (!groups.length)
        return `<div class="tp-note tp-empty">${esc(tr('palette.none'))}</div>`;
    return groups.map((g, gi) => {
        const open = isOpen(g, gi);
        const picked = pickedIn(g);
        const list = g.shown.map((f) => {
            const used = b.draft.columns.includes(f.key);
            const dnd = drag ? ` draggable="true" data-bld-drag="${esc(f.key)}"` : '';
            return `<li><label class="tp-row tp-leaf bld-fld" role="treeitem" aria-level="2"${dnd} title="${esc(f.name)}">
        <input type="checkbox" data-bld-field="${esc(f.key)}" ${used ? 'checked' : ''} aria-label="${esc(tr(used ? 'palette.used' : 'palette.add'))}"><span class="tp-label">${esc(f.name)}</span></label></li>`;
        }).join('');
        return `<div class="tp-branch bld-fg${open ? ' open' : ''}">
      <button type="button" class="tp-row" role="treeitem" aria-level="1" ${branch}="${esc(g.code)}" aria-expanded="${open}" title="${esc(g.name)}"><span class="tp-chev">${CHEVRON}</span><span class="itree-ico">${ICON_FOLDER}</span><span class="tp-label">${esc(g.name)}</span><b class="tp-count${picked ? '' : ' bld-zero'}">${picked}</b></button>
      <ul class="tp-kids bld-fl" role="group"${open ? '' : ' hidden'}>${list}</ul></div>`;
    }).join('');
}
const paletteListHTML = () => fieldTreeHTML({ q: b.q, isOpen: palOpen, branch: 'data-bld-fg', drag: true });
const sideNow = () => (SIDES.includes(b.side) ? b.side : 'fields');
function sideTabsHTML() {
    const d = b.draft;
    const label = { fields: `${tr('side.fields')} · ${d.columns.length}`, filters: `${tr('side.filters')} · ${d.filters.length}`, sort: tr('side.sort') };
    const cur = sideNow();
    return `<div class="tpane-head bld-pal-h bld-side-tabs" role="tablist" aria-label="${esc(tr('palette.title'))}">${SIDES.map((s) => `<button type="button" role="tab" id="bld-side-${s}" class="bld-side-tab${s === cur ? ' active' : ''}" aria-selected="${s === cur}" aria-controls="bld-side-p-${s}" tabindex="${s === cur ? 0 : -1}" data-bld-side="${s}"${s === 'filters' ? ' data-bld-zone="filters"' : ''}>${esc(label[s])}</button>`).join('')}<button type="button" class="bld-pal-x" data-bld-rail aria-label="${esc(translate('pages.hide.filters'))}" title="${esc(translate('pages.hide.filters'))}">✕</button></div>`;
}
const sidePanel = (s, body) => `<div class="bld-side-p bld-side-${s}" role="tabpanel" id="bld-side-p-${s}" aria-labelledby="bld-side-${s}" data-bld-sidep="${s}"${s === sideNow() ? '' : ' hidden'}>${body}</div>`;
function paletteHTML() {
    const picked = b.draft.columns.length;
    const fieldsBody = `<div class="tpane-search bld-pal-in"><input class="input bld-pal-q" type="search" data-bld-q value="${esc(b.q)}" autocomplete="off" placeholder="${esc(tr('palette.search'))}" aria-label="${esc(tr('palette.search'))}"></div>
      <div class="tpane-body bld-pal-list" role="tree" aria-label="${esc(tr('palette.title'))}" data-bld-pal-list>${paletteListHTML()}</div>
      <div class="tp-note bld-pal-hint">${esc(tr('palette.hint'))}</div>`;
    return `<div class="bld-tree">
      <button type="button" class="bld-pal-tgl" data-bld-paltgl aria-expanded="${b.palShow}"><span>${esc(tr('palette.title'))}</span><span class="muted">${esc(tr('palette.picked', { n: picked }))}</span><i aria-hidden="true">${b.palShow ? '▾' : '▸'}</i></button>
      ${sideTabsHTML()}
      ${sidePanel('fields', fieldsBody)}
      ${sidePanel('filters', `<div class="bld-side-pad">${filtersBodyHTML()}</div>`)}
      ${sidePanel('sort', `<div class="bld-side-pad">${sortBodyHTML()}</div>`)}</div>`;
}
function selectSide(el, side, focus) {
    b.side = side;
    saveLayout(SIDE_KEY, side);
    el.querySelectorAll('[data-bld-side]').forEach((x) => {
        const on = x.dataset.bldSide === side;
        x.classList.toggle('active', on);
        x.setAttribute('aria-selected', String(on));
        x.tabIndex = on ? 0 : -1;
        if (on && focus)
            x.focus();
    });
    el.querySelectorAll('[data-bld-sidep]').forEach((x) => { x.hidden = x.dataset.bldSidep !== side; });
}
function filtersBodyHTML() {
    const filterable = fields().filter((f) => f.filterable !== false);
    const tabs = b.ctx.tabLabels();
    return `${tabs.length ? `<div class="bld-chips bld-tabf"><span class="muted">${esc(tr('filter.tab'))}</span>${tabs.map((x) => `<span class="bld-chip bld-chip-tab">${esc(x)}</span>`).join('')}</div>` : ''}
        <div class="bld-flts">${filtersHTML()}</div>
        <select class="select bld-add" data-bld-fadd aria-label="${esc(tr('filter.add'))}">${optionList(filterable, `+ ${tr('filter.add')}`)}</select>`;
}
function sortBodyHTML() {
    const d = b.draft;
    const sortable = d.columns.map(fieldOf).filter((f) => f && f.sortable !== false);
    const sort = d.sort[0] || null;
    return `<div class="bld-row"><select class="select" data-bld-sort aria-label="${esc(tr('sort.by'))}"><option value="">${esc(tr('sort.none'))}</option>${sortable.map((f) => `<option value="${esc(f.key)}" ${sort && sort.key === f.key ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select>
        ${sort ? `<button type="button" class="btn btn-ghost btn-sm" data-bld-sortdir aria-label="${esc(tr(sort.desc ? 'sort.desc' : 'sort.asc'))}">${sort.desc ? '↓' : '↑'} ${esc(tr(sort.desc ? 'sort.desc' : 'sort.asc'))}</button>` : ''}</div>
        <label class="cod-chk"><input type="checkbox" data-bld-tot="groups" ${d.totals.groups ? 'checked' : ''}><span>${esc(tr('totals.groups'))}</span></label>
        <label class="cod-chk"><input type="checkbox" data-bld-tot="grand" ${d.totals.grand ? 'checked' : ''}><span>${esc(tr('totals.grand'))}</span></label>`;
}
const optionList = (list, empty) => {
    const keys = new Set(list.map((f) => f.key));
    const groups = fieldGroups().map((g) => ({ g, items: g.fields.filter((f) => keys.has(f.key)) })).filter((x) => x.items.length);
    const opt = (f) => `<option value="${esc(f.key)}">${esc(f.name)}</option>`;
    return `<option value="">${esc(empty)}</option>${groups.map(({ g, items }) => `<optgroup label="${esc(g.name)}" data-edge="${esc(g.edge)}">${items.map(opt).join('')}</optgroup>`).join('')}`;
};
function filterValueHTML(f, i) {
    const fd = fieldOf(f.key) || {};
    const values = fd.values || [];
    const label = esc(fieldName(f.key));
    if (f.op === 'between') {
        const type = fd.type === 'date' ? 'date' : 'number';
        const [a, z] = Array.isArray(f.value) ? f.value : [null, null];
        return `<input class="input bld-flt-in" type="${type}" data-bld-fa="${i}" value="${esc(a ?? '')}" aria-label="${label}: ${esc(tr('filter.from'))}" placeholder="${esc(tr('filter.from'))}">
      <span class="muted">–</span><input class="input bld-flt-in" type="${type}" data-bld-fb="${i}" value="${esc(z ?? '')}" aria-label="${label}: ${esc(tr('filter.to'))}" placeholder="${esc(tr('filter.to'))}">`;
    }
    if (f.op === 'is') {
        return `<select class="select" data-bld-fbool="${i}" aria-label="${label}"><option value="1" ${f.value ? 'selected' : ''}>${esc(tr('yes'))}</option><option value="0" ${f.value ? '' : 'selected'}>${esc(tr('no'))}</option></select>`;
    }
    if (f.op === 'in' && values.length) {
        const picked = new Set((f.value || []).map(String));
        return `<select class="select bld-flt-multi" multiple size="${Math.min(4, values.length)}" data-bld-fmulti="${i}" aria-label="${label}">${values.map((v) => `<option value="${esc(v.id)}" ${picked.has(String(v.id)) ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`;
    }
    if ((f.op === 'eq' || f.op === 'ne') && values.length) {
        return `<select class="select" data-bld-fval="${i}" aria-label="${label}"><option value="">${esc(tr('filter.pick'))}</option>${values.map((v) => `<option value="${esc(v.id)}" ${String(v.id) === String(f.value) ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}</select>`;
    }
    return `<input class="input bld-flt-in" data-bld-fval="${i}" value="${esc(Array.isArray(f.value) ? '' : f.value ?? '')}" aria-label="${label}" placeholder="${esc(tr('filter.value'))}">`;
}
function filtersHTML() {
    return b.draft.filters.map((f, i) => {
        const ops = opsFor((fieldOf(f.key) || {}).type);
        return `<div class="bld-flt"><span class="bld-flt-name">${esc(fieldName(f.key))}</span>
      ${ops.length > 1 ? `<select class="select" data-bld-fop="${i}" aria-label="${esc(tr('filter.op'))}">${ops.map((op) => `<option value="${op}" ${op === f.op ? 'selected' : ''}>${esc(opLabel(op))}</option>`).join('')}</select>` : `<span class="muted">${esc(opLabel(f.op))}</span>`}
      ${filterValueHTML(f, i)}
      <button type="button" class="bld-x" data-bld-fdel="${i}" aria-label="${esc(tr('remove', { name: fieldName(f.key) }))}">×</button></div>`;
    }).join('');
}
function colBlocksHTML() {
    const blocks = columnGroups(b.draft.columns, groupOfKey);
    const mv = (attr, val, label, dis, sym) => `<button type="button" class="bld-mv" data-${attr}="${esc(val)}" ${dis ? 'disabled' : ''} aria-label="${esc(label)}">${sym}</button>`;
    return blocks.map((blk, bi) => {
        const g = groupInfo(blk.group);
        const rows = blk.keys.map((key, i) => `<div class="bld-crow" draggable="true" data-bld-col="${esc(key)}">
        <i class="bld-grip" aria-hidden="true">⋮⋮</i><span class="bld-crow-txt" title="${esc(fieldName(key))}">${esc(fieldName(key))}</span>
        ${mv('bld-cmove', `${key}|-1`, tr('col.up', { name: fieldName(key) }), !i, '‹')}${mv('bld-cmove', `${key}|1`, tr('col.down', { name: fieldName(key) }), i === blk.keys.length - 1, '›')}
        <button type="button" class="bld-x" data-bld-cdel="${esc(key)}" aria-label="${esc(tr('remove', { name: fieldName(key) }))}">×</button></div>`).join('');
        return `<div class="bld-cg" data-edge="${g.edge}" data-bld-cg="${esc(blk.group)}">
      <div class="bld-cg-head" draggable="true" data-bld-cgh="${esc(blk.group)}"><i class="bld-grip" aria-hidden="true">⋮⋮</i><span class="bld-cg-name">${esc(g.name)}</span>
        ${mv('bld-gmove', `${blk.group}|-1`, tr('col.groupUp', { name: g.name }), !bi, '‹')}${mv('bld-gmove', `${blk.group}|1`, tr('col.groupDown', { name: g.name }), bi === blocks.length - 1, '›')}</div>
      <div class="bld-cg-list">${rows}</div></div>`;
    }).join('');
}
const STEPS_KEY = 'cod.builder.steps';
const plural = (base, n) => {
    const form = new Intl.PluralRules(getFormatLocale()).select(n);
    return tr(`${base}.${['one', 'few', 'many'].includes(form) ? form : 'other'}`, { n });
};
function stepSummary(step) {
    const d = b.draft;
    if (step === 'rows') {
        return [rowsLabel(d.rows), d.tree && d.rows !== 'obj' ? tr('sum.tree') : '', d.group_by.map(fieldName).join(' → ')].filter(Boolean).join(' · ');
    }
    if (step === 'columns')
        return plural('sum.cols', d.columns.length);
    return viewLabel(d.view);
}
const steps = sections(STEPS_KEY);
const stepHTML = (step, idx, tone, title, body, attrs = '') => steps.section(step, idx, tone, title.replace(/^\d+\s*·\s*/, ''), stepSummary(step), body, { attrs, cls: 'bld-step', bodyCls: 'bld-step-body' });
function configHTML() {
    const d = b.draft;
    const all = fields();
    const groupable = all.filter((f) => f.groupable !== false && f.type === 'list' && !d.group_by.includes(f.key));
    const groups = d.group_by.map((key, i) => `${i ? '<span class="bld-arrow" aria-hidden="true">→</span>' : ''}${chip(key, { extra: `<button type="button" class="bld-x" data-bld-gdel="${i}" aria-label="${esc(tr('remove', { name: fieldName(key) }))}">×</button>` })}`).join('');
    const rowsBody = `<div class="bld-row"><select class="select" data-bld-rows aria-label="${esc(tr('step.rows'))}">${ROWS.map((v) => `<option value="${v}" ${v === d.rows ? 'selected' : ''}>${esc(rowsLabel(v))}</option>`).join('')}</select>
      <label class="cod-chk"><input type="checkbox" data-bld-tree ${d.tree && d.rows !== 'obj' ? 'checked' : ''} ${d.rows === 'obj' ? 'disabled' : ''}><span>${esc(tr('rows.tree'))}</span></label></div>
      <div class="bld-sub">${esc(tr('step.group'))}</div>
      <div class="bld-chips">${groups}${d.group_by.length < MAX_GROUPS && groupable.length ? `<select class="select bld-add" data-bld-gadd aria-label="${esc(tr('group.add'))}">${optionList(groupable, `+ ${tr('group.add')}`)}</select>` : ''}</div>
      ${d.group_by.length ? '' : `<div class="ihint">${esc(tr('group.hint'))}</div>`}`;
    const colsBody = `${all.length ? `<button type="button" class="btn btn-ghost btn-sm bld-add bld-cpick" data-bld-cpick aria-haspopup="tree" aria-expanded="${cp.open}" aria-controls="bld-cpop">+ ${esc(tr('col.add'))} <span aria-hidden="true">▾</span></button>` : ''}
      <div class="bld-cgs" data-bld-cols>${colBlocksHTML()}</div>
      ${d.columns.length ? `<div class="ihint">${esc(tr('col.hint'))}</div>` : `<div class="bld-warn" role="status">${esc(tr('err.noColumns'))}</div>`}`;
    return `<div class="bld-steps">
    ${stepHTML('rows', 1, 'teal', tr('step.rowsGroup'), rowsBody, 'data-bld-zone="group"')}
    ${stepHTML('columns', 2, 'blue', tr('step.columns'), colsBody, 'data-bld-zone="columns"')}
  </div>`;
}
function measureHTML() {
    if (b.draft.view === 'table')
        return '';
    const cols = measureColumns(b.draft.columns.map((key) => fieldOf(key)).filter(Boolean));
    const cur = measureOf(cols, b.draft.measure).key;
    return `<label class="bld-row bld-measure"><span class="muted">${esc(tr('chart.by'))}</span>
    <select class="select" data-bld-measure aria-label="${esc(tr('chart.by'))}"><option value="${COUNT}" ${cur === COUNT ? 'selected' : ''}>${esc(tr('chart.count'))}</option>${cols.map((c) => `<option value="${esc(c.key)}" ${cur === c.key ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>`;
}
const measureName = (m) => (m.count ? tr('chart.count') : m.name);
const measureHint = (m) => `<div class="ihint">${esc(tr('chart.measure', { name: measureName(m) }))}</div>`;
const shorten = (text, n) => { const v = String(text); return v.length > n ? `${v.slice(0, n - 1)}…` : v; };
const viewTabsHTML = () => `<div class="tabs cod-switch bld-views" role="tablist">${VIEWS.map((v) => `<button type="button" role="tab" class="tab ${b.draft.view === v ? 'active' : ''}" aria-selected="${b.draft.view === v}" data-bld-view="${v}">${esc(viewLabel(v))}</button>`).join('')}</div>`;
function summaryChips() {
    const d = b.draft;
    const list = [tr('sum.rows', { v: rowsLabel(d.rows) })];
    if (d.group_by.length)
        list.push(tr('sum.group', { v: d.group_by.map(fieldName).join(' → ') }));
    d.filters.forEach((f) => list.push(`${fieldName(f.key)} ${opLabel(f.op)}`));
    return `<div class="bld-chips">${list.map((x) => `<span class="bld-chip bld-chip-tab">${esc(x)}</span>`).join('')}</div>`;
}
function headHTML() {
    const rep = b.report;
    const canEdit = !rep || rep.can_edit;
    const title = b.mode === 'open' && rep ? rep.name : tr(b.mode === 'new' ? 'title.new' : 'title.edit');
    const sub = b.mode === 'new' ? tr('title.newSub') : rep ? (b.mode === 'open' ? rep.description || '' : `«${rep.name}»`) : '';
    const acts = b.mode === 'open'
        ? `${exportMenuHTML()}${rep && rep.can_edit ? `<button type="button" class="btn btn-ghost btn-sm" data-bld-edit>${esc(tr('act.edit'))}</button>` : ''}<button type="button" class="btn btn-ghost btn-sm" data-bld-copy>${esc(tr('act.copy'))}</button>`
        : `${exportMenuHTML()}<button type="button" class="btn btn-ghost btn-sm" data-bld-reset>${esc(tr('act.reset'))}</button>
       <button type="button" class="btn btn-ghost btn-sm" data-bld-saveas>${esc(tr('act.saveAs'))}</button>
       ${canEdit ? `<button type="button" class="btn btn-primary btn-sm" data-bld-save>${esc(tr('act.save'))}</button>` : `<button type="button" class="btn btn-primary btn-sm" data-bld-copy>${esc(tr('act.copy'))}</button>`}`;
    return `<div class="ihead plate" data-edge="blue"><div class="ihead-main"><div class="ititle">
      <button type="button" class="btn btn-ghost btn-sm" data-bld-back>← ${esc(tr('back'))}</button>
      <h2>${esc(title)}</h2>${sub ? `<span class="muted">${esc(sub)}</span>` : ''}</div>
      <div class="ihint">${esc(tr(b.mode === 'open' ? 'open.hint' : 'intro'))}</div>
      ${!canEdit && b.mode === 'edit' ? `<div class="bld-warn" role="status">${esc(tr('err.foreign'))}</div>` : ''}</div>
    <div class="ihead-actions">${acts}</div></div>`;
}
const EXPORT_FORMATS = [['xlsx', 'pages.export.xlsx'], ['csv', 'pages.export.csv.item'], ['pdf', 'pages.export.pdf']];
const exportItemsHTML = (attr, extra = '') => EXPORT_FORMATS
    .map(([f, key]) => `<button type="button" role="menuitem" ${extra} ${attr}="${f}">${esc(translate(key))}</button>`).join('');
const exportMenuHTML = () => `<button type="button" class="btn btn-ghost btn-sm bld-export" data-bld-export aria-haspopup="dialog">${esc(translate('pages.exp.button'))}</button>`;
function openBuilderExport(anchor, title, path, body) {
    const columns = [];
    const screen = [];
    openExportDialog({
        anchor, storeKey: 'cod.builder', title, columns, screen, locked: true, order: false, sheet: false,
        counts: { all: null },
        text: (key, row) => row[key],
        loadSample: async () => {
            const [head = [], ...lines] = parseCsv(await apiPostText(path, { ...body, format: 'csv' }));
            head.forEach((label, i) => { columns.push({ key: `c${i}`, label }); screen.push(`c${i}`); });
            return lines.filter((l) => l.some(Boolean)).map((l) => Object.fromEntries(head.map((_, i) => [`c${i}`, l[i] ?? ''])));
        },
        onExport: async (req) => {
            try {
                const { rows } = await apiDownload(path, { ...body, format: req.format });
                b.ctx.toast(`${translate('pages.rows.exported')} ${rows ?? ''}`, 'ok');
                return rows;
            }
            catch (e) {
                showFailure(e, { toast: b.ctx.toast, title: translate('pages.export.failed') });
                throw e;
            }
        },
    });
}
async function download(path, body) {
    try {
        const { rows } = await apiDownload(path, body);
        b.ctx.toast(`${translate('pages.rows.exported')} ${rows ?? ''}`, 'ok');
    }
    catch (e) {
        showFailure(e, { toast: b.ctx.toast, title: translate('pages.export.failed') });
    }
}
function exportDraft(anchor) {
    const def = buildDefinition(b.draft, fields());
    const err = validateDefinition(def);
    if (err) {
        b.ctx.toast(tr(`err.${err}`), 'warn');
        return;
    }
    const title = b.report ? b.report.name : tr('export.untitled');
    openBuilderExport(anchor, title, '/cod/builder/export', { definition: def, title });
}
const exportSaved = (r, format) => download(`/cod/reports/${encodeURIComponent(r.id)}/export`, { format });
function bindDropdowns(el) {
    el.querySelectorAll('[data-dd-toggle]').forEach((x) => {
        x.onclick = (e) => {
            e.stopPropagation();
            const dd = x.closest('.dd');
            const open = !dd.classList.contains('open');
            dd.classList.toggle('open', open);
            x.setAttribute('aria-expanded', String(open));
            if (open)
                document.addEventListener('click', () => { dd.classList.remove('open'); x.setAttribute('aria-expanded', 'false'); }, { once: true });
        };
    });
}
function builderInner() {
    if (cache.fieldsError)
        return loadErrorHTML(cache.fieldsError, { retryAttr: 'data-bld-retry' });
    if (b.reportError)
        return `${headHTML()}${loadErrorHTML(b.reportError, { retryAttr: 'data-bld-retry' })}`;
    if (!cache.fields || (b.mode !== 'new' && !b.report))
        return skeletonHTML({ key: 'bld', cols: 4, rows: 6 });
    if (b.mode === 'open') {
        return `${headHTML()}<section class="cod-panel"><div class="cod-panel-head">${summaryChips()}${viewTabsHTML()}</div>
      <div data-bld-preview>${previewHTML()}</div></section>`;
    }
    regroup();
    const railOpen = !b.palClosed;
    return `${headHTML()}<div class="bld-grid">
    <button type="button" class="reg-facets-tab bld-rail" data-bld-rail aria-controls="bld-pal" aria-expanded="${railOpen}" title="${esc(translate(railOpen ? 'pages.hide.filters' : 'pages.show.filters'))}">
      <span class="reg-facets-tab-arrow ${railOpen ? '' : 'closed'}">◂</span><span class="reg-facets-tab-label">${esc(tr('palette.title'))}</span></button>
    <div class="bld-pal-wrap${b.palClosed ? ' closed' : ''}" data-bld-palwrap><aside id="bld-pal" class="bld-pal${b.palShow ? ' is-open' : ''}" aria-label="${esc(tr('palette.title'))}">${paletteHTML()}</aside></div>
    <div class="bld-work">${configHTML()}</div>
    ${steps.section('preview', 3, 'violet', tr('preview.title'), tr('preview.sub'), `<div data-bld-preview>${previewHTML()}</div>`, { cls: 'bld-step bld-prev-panel', bodyCls: 'bld-step-body', tools: `${b.draft.view === 'table' ? '' : measureHTML()}${viewTabsHTML()}` })}</div>`;
}
function previewHTML() {
    const p = b.preview;
    if (validateDefinition(buildDefinition(b.draft, fields())))
        return `<div class="ihint">${esc(tr('err.noColumns'))}</div>`;
    if (p.error)
        return loadErrorHTML(p.error, { retryAttr: 'data-bld-run' });
    if (!p.data)
        return skeletonHTML({ key: 'bld-prev', cols: 4, rows: 5 });
    const items = p.data.items || [];
    const cols = p.data.columns || [];
    const busy = p.loading ? ` <span class="muted" role="status">${esc(translate('pages.cod.rep.loading'))}</span>` : '';
    if (!items.some((it) => it.type === 'row' || it.type === 'group'))
        return `<div class="bld-empty" role="status">${esc(tr('empty'))}</div>`;
    const body = b.draft.view === 'table' ? tableHTML(items, cols)
        : b.draft.view === 'columns' ? columnsHTML(items, cols)
            : b.draft.view === 'bars' ? barsHTML(items, cols) : pieHTML(items, cols);
    return `<div class="bld-prev${p.loading ? ' is-busy' : ''}">${busy}${body}</div>`;
}
const isNum = (c) => c.type === 'number' || c.type === 'percent';
function previewLayout(cols) {
    const defs = cols.map((c, i) => (i === 0 ? { key: c.key, label: c.name, cls: 'bld-name', width: 0, minWidth: 240, pinned: true }
        : isNum(c) ? { key: c.key, label: c.name, num: true, width: 110, minWidth: 64 }
            : { key: c.key, label: c.name, width: c.key === 'problem' ? 240 : 160, minWidth: 80 }));
    const lay = tableLayout(`inside.cod.bld.preview.${(b.report && b.report.id) || 'new'}.columns`, defs);
    lay.order = defs.map((c) => c.key);
    return lay;
}
function tableHTML(items, cols) {
    const def = buildDefinition(b.draft, fields());
    const vis = visibleItems(items, b.collapsed);
    let tops = 0;
    const shown = vis.filter(({ item }) => ((item.level || 0) === 0 ? ++tops : tops) <= b.limit);
    const topTotal = vis.filter(({ item }) => (item.level || 0) === 0).length;
    const lay = previewLayout(cols);
    const rows = shown.map(({ item, index }) => {
        const lvl = item.level || 0;
        const key = itemKey(item, index);
        const kids = item.type !== 'total' && hasChildren(items, index);
        const open = !b.collapsed.has(key);
        const caret = kids ? `<button type="button" class="bld-caret${open ? ' open' : ''}" data-bld-toggle="${index}" aria-expanded="${open}" aria-label="${esc(tr(open ? 'collapse' : 'expand'))}"><span aria-hidden="true">▸</span></button>` : '<span class="bld-caret-gap"></span>';
        const first = item.type === 'row' ? cellText(cols[0], item.values, b.ctx)
            : esc(item.type === 'total' ? (item.label || tr('total')) : groupLabel(item, def));
        const full = item.type === 'row' ? nameOfValue((item.values || {})[cols[0].key]) || item.label
            : item.type === 'total' ? (item.label || tr('total')) : groupLabel(item, def);
        const cells = cols.slice(1).map((c) => {
            const v = (item.values || {})[c.key];
            const drill = c.type === 'number' && Number(v) > 0;
            return `<td class="${c.type === 'number' || c.type === 'percent' ? 'num' : ''}${c.key === 'problem' ? ' bld-problem' : ''}">${drill
                ? `<button type="button" class="cod-num-btn" data-bld-cell="${index}|${esc(c.key)}" aria-label="${esc(`${c.name}: ${v} — ${tr('cards.open')}`)}">${cellText(c, item.values, b.ctx, item)}</button>`
                : cellText(c, item.values, b.ctx, item)}</td>`;
        }).join('');
        return `<tr data-rk="${esc(key)}" class="bld-tr bld-tr-${item.type}"><td class="bld-first bld-name"><span class="bld-ind" style="--lvl:${lvl}">${caret}<span class="bld-name-txt" title="${esc(full ?? '')}">${first}</span></span></td>${cells}</tr>`;
    }).join('');
    const more = topTotal > b.limit ? `<div class="bld-more"><span class="ihint">${esc(tr('preview.shown', { n: b.limit, total: topTotal }))}</span><button type="button" class="btn btn-ghost btn-sm" data-bld-more>${esc(tr('more'))}</button></div>` : '';
    return `<div class="bld-tbl-wrap dtbl-plate" ${layoutBoxAttrs(lay)}><table class="itbl dtbl-grid bld-tbl" data-layout>${layoutColGroupHTML(lay)}${gridHeadHTML(layoutColumns(lay), null, { resizable: true })}<tbody>${rows}</tbody></table></div>${more}`;
}
function columnsHTML(items, cols) {
    const m = measureOf(cols, b.draft.measure);
    const def = buildDefinition(b.draft, fields());
    const rows = chartRows(items).slice(0, 60);
    const vals = rows.map((it) => measureValue(it, m));
    const max = Math.max(1, ...vals);
    const labels = rows.map((it) => String(it.type === 'row' ? nameOfValue((it.values || {})[cols[0].key]) || it.label : groupLabel(it, def)));
    const slot = 64;
    const w = Math.max(640, rows.length * slot);
    const tilt = rows.length > 6 || labels.some((l) => l.length > 10);
    const foot = tilt ? 96 : 28;
    const top = 22;
    const plot = 220;
    const h = top + plot + foot;
    const bw = Math.min(56, slot * 0.6);
    const step = w / Math.max(1, rows.length);
    const bars = rows.map((it, i) => {
        const v = vals[i];
        const bh = Math.max(v ? 2 : 0, (v / max) * plot);
        const cx = step * i + step / 2;
        const base = top + plot;
        const label = labels[i];
        const short = shorten(label, tilt ? 22 : 12);
        const text = tilt
            ? `<text class="bld-svg-l" x="${cx}" y="${base + 14}" text-anchor="end" transform="rotate(-35 ${cx} ${base + 14})">${esc(short)}</text>`
            : `<text class="bld-svg-l" x="${cx}" y="${base + 18}" text-anchor="middle">${esc(short)}</text>`;
        return `<g class="bld-pt" tabindex="0" role="button" data-bld-pt="${items.indexOf(it)}" aria-label="${esc(`${label}: ${fmtNum(v)} — ${tr('cards.open')}`)}">
      <title>${esc(`${label}: ${fmtNum(v)}`)}</title>
      <rect class="bld-col-bar" x="${cx - bw / 2}" y="${base - bh}" width="${bw}" height="${bh}" rx="3"/>
      <text class="bld-svg-n" x="${cx}" y="${base - bh - 6}" text-anchor="middle">${esc(fmtNum(v))}</text>${text}</g>`;
    }).join('');
    return `${measureHint(m)}<div class="bld-svg-wrap"><svg class="bld-svg bld-svg-cols" style="min-width:${rows.length * 28}px" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(viewLabel('columns'))}">
    <line class="bld-axis" x1="0" x2="${w}" y1="${top + plot}" y2="${top + plot}"/>${bars}</svg></div>`;
}
function barsHTML(items, cols) {
    const m = measureOf(cols, b.draft.measure);
    const sk = statusKey();
    const level = sk ? b.draft.group_by.indexOf(sk) : -1;
    if (level < 0) {
        return `<div class="ihint">${esc(tr('bars.needStatus'))}</div>${sk && b.draft.group_by.length < MAX_GROUPS ? `<button type="button" class="btn btn-ghost btn-sm" data-bld-addstatus>${esc(tr('bars.addStatus'))}</button>` : ''}`;
    }
    const def = buildDefinition(b.draft, fields());
    const bars = statusBars(items, level, m);
    const counts = (segs) => statusCounts(segs, b.ctx.statuses);
    const totals = {};
    const scale = Math.max(1, ...bars.map((bar) => bar.segs.reduce((s, x) => s + x.value, 0)));
    const rows = bars.map((bar, i) => {
        const c = counts(bar.segs);
        Object.entries(c).forEach(([k, v]) => { totals[k] = (totals[k] || 0) + v; });
        const sum = Object.values(c).reduce((s, v) => s + v, 0);
        const label = bar.item ? groupLabel(bar.item, def) : tr('total');
        return `<div class="bld-bar-row"><span class="bld-bar-name" title="${esc(label)}">${esc(label)}</span>
      <div class="bld-bar-track">${b.ctx.stackHTML(c, scale, { labels: true, drill: `b=${i}`, who: label })}</div><b class="bld-bar-sum">${esc(fmtNum(sum))}</b></div>`;
    }).join('');
    return `${measureHint(m)}<div class="ihint">${esc(tr('bars.hint'))}</div><div class="bld-bars" data-bld-bars>${rows}</div>${b.ctx.legendHTML(totals)}`;
}
function arcPath(cx, cy, r, from, to) {
    if (to - from >= Math.PI * 2 - 1e-6)
        return `M${cx} ${cy - r}A${r} ${r} 0 1 1 ${cx - 0.01} ${cy - r}Z`;
    const p = (a) => [cx + r * Math.sin(a), cy - r * Math.cos(a)];
    const [x1, y1] = p(from);
    const [x2, y2] = p(to);
    return `M${cx} ${cy}L${x1.toFixed(2)} ${y1.toFixed(2)}A${r} ${r} 0 ${to - from > Math.PI ? 1 : 0} 1 ${x2.toFixed(2)} ${y2.toFixed(2)}Z`;
}
function pieHTML(items, cols) {
    const m = measureOf(cols, b.draft.measure);
    const def = buildDefinition(b.draft, fields());
    const rows = chartRows(items).slice(0, 12);
    const vals = rows.map((it) => measureValue(it, m));
    const slices = pieSlices(vals);
    if (!slices.length)
        return `<div class="bld-empty" role="status">${esc(tr('empty'))}</div>`;
    const labelOf = (it) => String(it.type === 'row' ? nameOfValue((it.values || {})[cols[0].key]) || it.label : groupLabel(it, def));
    const pct = (i) => Math.round(slices[i].share * 100);
    const paths = rows.map((it, i) => {
        if (!vals[i])
            return '';
        const text = `${labelOf(it)}: ${fmtNum(vals[i])} (${pct(i)}%)`;
        const mid = (slices[i].from + slices[i].to) / 2;
        const tag = slices[i].share >= 0.06
            ? `<text class="bld-slice-t" x="${(100 + 62 * Math.sin(mid)).toFixed(1)}" y="${(100 - 62 * Math.cos(mid) + 4).toFixed(1)}" text-anchor="middle" aria-hidden="true">${pct(i)}%</text>` : '';
        return `<g class="bld-pt" tabindex="0" role="button" data-bld-pt="${items.indexOf(it)}" aria-label="${esc(`${text} — ${tr('cards.open')}`)}"><title>${esc(text)}</title>
      <path class="bld-slice lc-${PIE_TONES[i % PIE_TONES.length]}" d="${arcPath(100, 100, 94, slices[i].from, slices[i].to)}"/>${tag}</g>`;
    }).join('');
    const legend = rows.map((it, i) => `<button type="button" class="bld-leg" data-bld-pt="${items.indexOf(it)}" title="${esc(`${labelOf(it)}: ${fmtNum(vals[i])} (${pct(i)}%)`)}"><i class="cod-sw lc-${PIE_TONES[i % PIE_TONES.length]}"></i><span>${esc(labelOf(it))}</span><b>${esc(fmtNum(vals[i]))} <span class="muted">${pct(i)}%</span></b></button>`).join('');
    return `${measureHint(m)}<div class="bld-pie"><svg class="bld-svg bld-svg-pie" viewBox="0 0 200 200" role="img" aria-label="${esc(viewLabel('pie'))}">${paths}</svg><div class="bld-legend">${legend}</div></div>`;
}
const root = () => document.querySelector('[data-bld-root]');
function paint() {
    const el = root();
    if (!el) {
        if (b.ctx)
            b.ctx.repaint();
        return;
    }
    if (el.dataset.bldRoot === 'list') {
        el.innerHTML = listInner();
        bindList(el);
        return;
    }
    el.innerHTML = builderInner();
    bindBuilderRoot(el);
    syncColPop();
}
function paintPreview() {
    const el = document.querySelector('[data-bld-preview]');
    if (!el)
        return;
    el.innerHTML = previewHTML();
    bindPreview(el);
}
export function builderHTML(ctx) {
    b.ctx = ctx;
    loadFields(paint);
    enterBuilder(ctx);
    return `<div class="imain cod-main bld bld-builder" data-bld-root="builder">${builderInner()}</div>`;
}
export function bindBuilder(scopeRoot, ctx) {
    b.ctx = ctx;
    const el = scopeRoot.querySelector('[data-bld-root]');
    if (!el)
        return;
    if (el.dataset.bldRoot === 'list')
        bindList(el);
    else
        bindBuilderRoot(el);
}
const setDraft = (patch, structural = true) => { Object.assign(b.draft, patch); change(structural); };
let dragged = null;
function bindBuilderRoot(el) {
    const $ = (q) => el.querySelector(q);
    const $$ = (q) => el.querySelectorAll(q);
    const on = (q, ev, fn) => $$(q).forEach((x) => x.addEventListener(ev, (e) => fn(x, e)));
    on('[data-bld-retry]', 'click', () => {
        cache.fieldsError = null;
        if (b.reportError) {
            b.reportError = null;
            b.sig = null;
            enterBuilder(b.ctx);
        }
        loadFields(paint);
        paint();
    });
    on('[data-bld-back]', 'click', () => b.ctx.back());
    on('[data-bld-edit]', 'click', () => go(`${COD_HREF}?view=builder&report=${encodeURIComponent(b.report.id)}`));
    on('[data-bld-copy]', 'click', () => copyReport(b.report.id, true));
    on('[data-bld-reset]', 'click', () => {
        b.draft = b.report ? draftOfReport(b.report) : newDraft(b.ctx.tabFilters());
        change();
    });
    on('[data-bld-save]', 'click', () => saveDialog(false));
    bindDropdowns(el);
    on('[data-bld-export]', 'click', (x) => exportDraft(x));
    on('[data-bld-saveas]', 'click', () => saveDialog(true));
    on('[data-bld-view]', 'click', (x) => setDraft({ view: x.dataset.bldView }));
    on('[data-bld-measure]', 'change', (x) => setDraft({ measure: x.value }));
    const q = $('[data-bld-q]');
    if (q)
        q.addEventListener('input', () => { b.q = q.value; repaintPalette(el); });
    on('[data-bld-rail]', 'click', () => {
        b.palClosed = !b.palClosed;
        saveLayout('cod.builder.pal', b.palClosed);
        $('[data-bld-palwrap]')?.classList.toggle('closed', b.palClosed);
        const rail = $('.bld-rail');
        if (rail) {
            rail.setAttribute('aria-expanded', String(!b.palClosed));
            rail.title = translate(b.palClosed ? 'pages.show.filters' : 'pages.hide.filters');
            rail.querySelector('.reg-facets-tab-arrow')?.classList.toggle('closed', b.palClosed);
        }
    });
    on('[data-bld-paltgl]', 'click', (x) => {
        b.palShow = !b.palShow;
        x.setAttribute('aria-expanded', String(b.palShow));
        x.querySelector('i').textContent = b.palShow ? '▾' : '▸';
        x.closest('.bld-pal').classList.toggle('is-open', b.palShow);
    });
    bindPalette(el);
    on('[data-bld-side]', 'click', (x) => selectSide(el, x.dataset.bldSide));
    on('[data-bld-side]', 'keydown', (x, e) => {
        const i = SIDES.indexOf(x.dataset.bldSide);
        const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: SIDES.length - 1 }[e.key];
        if (to === undefined)
            return;
        e.preventDefault();
        selectSide(el, SIDES[(to + SIDES.length) % SIDES.length], true);
    });
    steps.bind(el);
    on('[data-bld-rows]', 'change', (x) => setDraft({ rows: x.value, tree: x.value === 'obj' ? false : b.draft.tree }));
    on('[data-bld-tree]', 'change', (x) => setDraft({ tree: x.checked }));
    on('[data-bld-gadd]', 'change', (x) => { if (x.value)
        setDraft({ group_by: addGroup(b.draft.group_by, x.value) }); });
    on('[data-bld-gdel]', 'click', (x) => setDraft({ group_by: b.draft.group_by.filter((_, i) => i !== +x.dataset.bldGdel) }));
    on('[data-bld-sort]', 'change', (x) => setDraft({ sort: x.value ? [{ key: x.value, desc: !!(b.draft.sort[0] || {}).desc }] : [] }));
    on('[data-bld-sortdir]', 'click', () => setDraft({ sort: b.draft.sort.map((s, i) => (i ? s : { ...s, desc: !s.desc })) }));
    on('[data-bld-tot]', 'change', (x) => setDraft({ totals: { ...b.draft.totals, [x.dataset.bldTot]: x.checked } }));
    on('[data-bld-cpick]', 'click', (x) => (cp.open ? closeColPop(false) : openColPop(x)));
    on('[data-bld-cdel]', 'click', (x) => {
        const key = x.dataset.bldCdel;
        setDraft({ columns: b.draft.columns.filter((k) => k !== key), sort: b.draft.sort.filter((s) => s.key !== key) });
    });
    const refocus = (attr, id, delta) => {
        const r = root();
        const btn = r && (r.querySelector(`[data-${attr}="${cssEsc(`${id}|${delta}`)}"]:not(:disabled)`) || r.querySelector(`[data-${attr}="${cssEsc(`${id}|${-delta}`)}"]`));
        if (btn)
            btn.focus();
    };
    on('[data-bld-cmove]', 'click', (x) => {
        const [key, d] = x.dataset.bldCmove.split('|');
        setDraft({ columns: shiftInGroup(b.draft.columns, key, +d, groupOfKey) });
        refocus('bld-cmove', key, +d);
    });
    on('[data-bld-gmove]', 'click', (x) => {
        const [g, d] = x.dataset.bldGmove.split('|');
        setDraft({ columns: shiftColumnGroup(b.draft.columns, g, +d, groupOfKey) });
        refocus('bld-gmove', g, +d);
    });
    const clearOver = () => el.querySelectorAll('.is-over').forEach((z) => z.classList.remove('is-over'));
    on('[data-bld-col]', 'dragstart', (x, e) => {
        e.stopPropagation();
        dragged = { kind: 'col', key: x.dataset.bldCol };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', dragged.key);
        x.classList.add('is-drag');
    });
    on('[data-bld-col]', 'dragend', (x) => { x.classList.remove('is-drag'); dragged = null; clearOver(); });
    const colAccepts = (x) => dragged && (dragged.kind === 'field' || (dragged.kind === 'col' && groupOfKey(dragged.key) === groupOfKey(x.dataset.bldCol)));
    on('[data-bld-col]', 'dragover', (x, e) => { if (colAccepts(x)) {
        e.preventDefault();
        x.classList.add('is-over');
    } });
    on('[data-bld-col]', 'dragleave', (x) => x.classList.remove('is-over'));
    on('[data-bld-col]', 'drop', (x, e) => {
        if (!colAccepts(x))
            return;
        e.preventDefault();
        e.stopPropagation();
        const to = x.dataset.bldCol;
        if (dragged.kind === 'col')
            setDraft({ columns: moveInGroup(b.draft.columns, dragged.key, to, groupOfKey) });
        else
            setDraft({ columns: addGroupedColumn(b.draft.columns, dragged.key, groupOfKey, to) });
        dragged = null;
    });
    on('[data-bld-cgh]', 'dragstart', (x, e) => {
        dragged = { kind: 'cg', group: x.dataset.bldCgh };
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', dragged.group);
        x.closest('[data-bld-cg]').classList.add('is-drag');
    });
    on('[data-bld-cgh]', 'dragend', (x) => { x.closest('[data-bld-cg]').classList.remove('is-drag'); dragged = null; clearOver(); });
    on('[data-bld-cg]', 'dragover', (x, e) => { if (dragged && dragged.kind === 'cg') {
        e.preventDefault();
        x.classList.add('is-over');
    } });
    on('[data-bld-cg]', 'dragleave', (x, e) => { if (!x.contains(e.relatedTarget))
        x.classList.remove('is-over'); });
    on('[data-bld-cg]', 'drop', (x, e) => {
        if (!dragged || dragged.kind !== 'cg')
            return;
        e.preventDefault();
        e.stopPropagation();
        setDraft({ columns: moveColumnGroup(b.draft.columns, dragged.group, x.dataset.bldCg, groupOfKey) });
        dragged = null;
    });
    on('[data-bld-zone]', 'dragover', (x, e) => { if (dragged && dragged.kind === 'field') {
        e.preventDefault();
        x.classList.add('is-over');
    } });
    on('[data-bld-zone]', 'dragleave', (x, e) => { if (!x.contains(e.relatedTarget))
        x.classList.remove('is-over'); });
    on('[data-bld-zone]', 'drop', (x, e) => {
        e.preventDefault();
        x.classList.remove('is-over');
        if (!dragged || dragged.kind !== 'field')
            return;
        if (x.dataset.bldSide)
            selectSide(el, x.dataset.bldSide);
        dropField(x.dataset.bldZone, dragged.key);
        dragged = null;
    });
    on('[data-bld-fadd]', 'change', (x) => { if (x.value)
        dropField('filters', x.value); });
    on('[data-bld-fdel]', 'click', (x) => setDraft({ filters: b.draft.filters.filter((_, i) => i !== +x.dataset.bldFdel) }));
    on('[data-bld-fop]', 'change', (x) => {
        const i = +x.dataset.bldFop;
        setDraft({ filters: b.draft.filters.map((f, j) => (j === i ? { ...f, op: x.value, value: blankValue(x.value) } : f)) });
    });
    const setValue = (i, fn) => { b.draft.filters = b.draft.filters.map((f, j) => (j === i ? { ...f, value: fn(f.value) } : f)); change(false); };
    on('[data-bld-fval]', 'input', (x) => setValue(+x.dataset.bldFval, () => x.value));
    on('[data-bld-fval]', 'change', (x) => setValue(+x.dataset.bldFval, () => (x.tagName === 'SELECT' && x.value !== '' && !Number.isNaN(Number(x.value)) ? Number(x.value) : x.value)));
    on('[data-bld-fbool]', 'change', (x) => setValue(+x.dataset.bldFbool, () => x.value === '1'));
    on('[data-bld-fmulti]', 'change', (x) => setValue(+x.dataset.bldFmulti, () => [...x.selectedOptions].map((o) => (Number.isNaN(Number(o.value)) ? o.value : Number(o.value)))));
    on('[data-bld-fa]', 'input', (x) => setValue(+x.dataset.bldFa, (v) => [x.value, (v || [])[1] ?? null]));
    on('[data-bld-fb]', 'input', (x) => setValue(+x.dataset.bldFb, (v) => [(v || [])[0] ?? null, x.value]));
    const pv = $('[data-bld-preview]');
    if (pv)
        bindPreview(pv);
}
function dropField(zone, key) {
    const f = fieldOf(key);
    if (!f)
        return;
    if (zone === 'group') {
        if (f.groupable === false || f.type !== 'list') {
            b.ctx.toast(tr('err.notGroupable', { name: f.name }), 'warn');
            return;
        }
        if (b.draft.group_by.length >= MAX_GROUPS) {
            b.ctx.toast(tr('err.maxGroups'), 'warn');
            return;
        }
        setDraft({ group_by: addGroup(b.draft.group_by, key) });
    }
    else if (zone === 'filters') {
        if (f.filterable === false)
            return;
        const op = opsFor(f.type)[0];
        setDraft({ filters: [...b.draft.filters, { key, op, value: blankValue(op) }] });
    }
    else
        setDraft({ columns: addGroupedColumn(b.draft.columns, key, groupOfKey) });
}
function repaintPalette(el) {
    const list = el.querySelector('[data-bld-pal-list]');
    if (!list)
        return;
    list.innerHTML = paletteListHTML();
    bindPalette(list);
}
const bindFieldChecks = (el) => el.querySelectorAll('[data-bld-field]').forEach((x) => {
    x.onchange = () => {
        const key = x.dataset.bldField;
        setDraft({ columns: x.checked ? addGroupedColumn(b.draft.columns, key, groupOfKey) : b.draft.columns.filter((k) => k !== key) });
    };
});
function bindPalette(el) {
    bindFieldChecks(el);
    el.querySelectorAll('[data-bld-fg]').forEach((x) => {
        x.onclick = () => {
            const code = x.dataset.bldFg;
            b.pal[code] = x.getAttribute('aria-expanded') !== 'true';
            const r = x.closest('[data-bld-root]') || document;
            repaintPalette(r);
            const again = r.querySelector(`[data-bld-fg="${cssEsc(code)}"]`);
            if (again)
                again.focus();
        };
    });
    el.querySelectorAll('[data-bld-drag]').forEach((x) => {
        x.ondragstart = (e) => {
            dragged = { kind: 'field', key: x.dataset.bldDrag };
            e.dataTransfer.effectAllowed = 'copy';
            e.dataTransfer.setData('text/plain', x.dataset.bldDrag);
        };
        x.ondragend = () => { dragged = null; document.querySelectorAll('.bld .is-over').forEach((z) => z.classList.remove('is-over')); };
    });
}
const cp = { open: false, q: '', groups: {}, pop: null, off: null };
const cpOpen = (g, i) => (cp.q.trim() ? true : cp.groups[g.code] ?? (i === 0 || pickedIn(g) > 0));
const cpBtn = () => root()?.querySelector('[data-bld-cpick]') || null;
function placeColPop() {
    const btn = cpBtn();
    const pop = cp.pop;
    if (!btn || !pop)
        return;
    const r = btn.getBoundingClientRect();
    const gap = 6;
    const w = Math.min(360, window.innerWidth - 16);
    const below = window.innerHeight - r.bottom - gap - 8;
    const above = r.top - gap - 8;
    const up = below < 240 && above > below;
    pop.style.width = `${w}px`;
    pop.style.left = `${Math.max(8, Math.min(r.left, window.innerWidth - w - 8))}px`;
    pop.style.maxHeight = `${Math.max(160, Math.min(window.innerHeight * 0.6, up ? above : below))}px`;
    pop.style.top = up ? '' : `${r.bottom + gap}px`;
    pop.style.bottom = up ? `${window.innerHeight - r.top + gap}px` : '';
}
function paintColPopList(keepFocus) {
    const list = cp.pop?.querySelector('[data-bld-cplist]');
    if (!list)
        return;
    const active = keepFocus && list.contains(document.activeElement) ? document.activeElement : null;
    const ref = active && (active.dataset.bldField ? `[data-bld-field="${cssEsc(active.dataset.bldField)}"]` : active.dataset.bldCpg ? `[data-bld-cpg="${cssEsc(active.dataset.bldCpg)}"]` : null);
    list.innerHTML = fieldTreeHTML({ q: cp.q, isOpen: cpOpen, branch: 'data-bld-cpg', drag: false });
    bindFieldChecks(list);
    list.querySelectorAll('[data-bld-cpg]').forEach((x) => {
        x.onclick = () => { cp.groups[x.dataset.bldCpg] = x.getAttribute('aria-expanded') !== 'true'; paintColPopList(false); list.querySelector(`[data-bld-cpg="${cssEsc(x.dataset.bldCpg)}"]`)?.focus(); };
    });
    if (ref)
        list.querySelector(ref)?.focus();
}
function colPopKeys(e) {
    const list = cp.pop.querySelector('[data-bld-cplist]');
    if (!list.contains(e.target))
        return;
    const items = [...list.querySelectorAll('[data-bld-cpg], .tp-kids:not([hidden]) [data-bld-field]')];
    const i = items.indexOf(e.target);
    if (i < 0)
        return;
    const cur = items[i];
    const isGroup = !!cur.dataset.bldCpg;
    let to = null;
    if (e.key === 'ArrowDown')
        to = items[i + 1];
    else if (e.key === 'ArrowUp')
        to = items[i - 1] || cp.pop.querySelector('[data-bld-cpq]');
    else if (e.key === 'ArrowRight' && isGroup) {
        if (cur.getAttribute('aria-expanded') !== 'true') {
            cur.click();
            e.preventDefault();
            return;
        }
        to = items[i + 1];
    }
    else if (e.key === 'ArrowLeft') {
        if (isGroup) {
            if (cur.getAttribute('aria-expanded') === 'true') {
                cur.click();
                e.preventDefault();
            }
            return;
        }
        to = cur.closest('.tp-branch').querySelector('[data-bld-cpg]');
    }
    else
        return;
    e.preventDefault();
    if (to)
        to.focus();
}
function openColPop(btn) {
    if (cp.open)
        return;
    cp.open = true;
    cp.q = '';
    cp.groups = {};
    const pop = document.createElement('div');
    pop.className = 'bld-cpop';
    pop.id = 'bld-cpop';
    pop.innerHTML = `<div class="bld-cpop-q"><input class="input" type="search" data-bld-cpq autocomplete="off" placeholder="${esc(tr('palette.search'))}" aria-label="${esc(tr('palette.search'))}"></div>
    <div class="bld-tree tpane-body bld-cpop-tree" role="tree" aria-label="${esc(tr('col.pick'))}" data-bld-cplist></div>`;
    document.body.appendChild(pop);
    cp.pop = pop;
    paintColPopList(false);
    btn.setAttribute('aria-expanded', 'true');
    placeColPop();
    const q = pop.querySelector('[data-bld-cpq]');
    q.addEventListener('input', () => { cp.q = q.value; paintColPopList(false); });
    q.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') {
        e.preventDefault();
        pop.querySelector('[data-bld-cpg]')?.focus();
    } });
    pop.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            closeColPop(true);
            return;
        }
        colPopKeys(e);
    });
    const outside = (e) => { if (!pop.contains(e.target) && !e.target.closest?.('[data-bld-cpick]'))
        closeColPop(false); };
    const reflow = () => placeColPop();
    document.addEventListener('mousedown', outside, true);
    window.addEventListener('resize', reflow);
    window.addEventListener('scroll', reflow, true);
    cp.off = () => {
        document.removeEventListener('mousedown', outside, true);
        window.removeEventListener('resize', reflow);
        window.removeEventListener('scroll', reflow, true);
    };
    q.focus();
}
function closeColPop(focusBtn) {
    if (!cp.open)
        return;
    cp.open = false;
    cp.off?.();
    cp.off = null;
    cp.pop?.remove();
    cp.pop = null;
    const btn = cpBtn();
    if (btn) {
        btn.setAttribute('aria-expanded', 'false');
        if (focusBtn)
            btn.focus();
    }
}
function syncColPop() {
    if (!cp.open)
        return;
    const btn = cpBtn();
    if (!btn) {
        closeColPop(false);
        return;
    }
    btn.setAttribute('aria-expanded', 'true');
    paintColPopList(true);
    placeColPop();
}
function bindPreview(el) {
    const items = () => (b.preview.data && b.preview.data.items) || [];
    el.querySelectorAll('[data-bld-run]').forEach((x) => { x.onclick = () => run(); });
    el.querySelectorAll('[data-bld-more]').forEach((x) => { x.onclick = () => { b.limit += PREVIEW_ROWS; paintPreview(); }; });
    const cols = b.preview.data && b.preview.data.columns;
    if (cols && cols.length)
        bindTableLayout(el.querySelector('.bld-tbl-wrap[data-col-box]'), previewLayout(cols));
    el.querySelectorAll('[data-bld-toggle]').forEach((x) => {
        x.onclick = () => {
            const i = +x.dataset.bldToggle;
            const key = itemKey(items()[i], i);
            const was = new Map([...document.querySelectorAll('[data-bld-toggle]')].map((c) => [c.dataset.bldToggle, c.classList.contains('open')]));
            foldRows(() => [...document.querySelectorAll('.bld-tbl tr[data-rk]')], 'rk', () => {
                if (b.collapsed.has(key))
                    b.collapsed.delete(key);
                else
                    b.collapsed.add(key);
                paintPreview();
            });
            turnCarets([...document.querySelectorAll('[data-bld-toggle]')], (c) => was.get(c.dataset.bldToggle));
            const again = document.querySelector(`[data-bld-toggle="${i}"]`);
            if (again)
                again.focus();
        };
    });
    el.querySelectorAll('[data-bld-cell]').forEach((x) => {
        x.onclick = () => {
            const [i, col] = x.dataset.bldCell.split('|');
            const it = items()[+i];
            if (it)
                openCards(it, col);
        };
    });
    el.querySelectorAll('[data-bld-pt]').forEach((x) => {
        const open = () => { const it = items()[+x.dataset.bldPt]; if (it)
            openCards(it, null); };
        x.onclick = open;
        x.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            open();
        } };
    });
    el.querySelectorAll('[data-bld-addstatus]').forEach((x) => { x.onclick = () => setDraft({ group_by: addGroup(b.draft.group_by, statusKey()) }); });
    const bars = el.querySelector('[data-bld-bars]');
    if (bars) {
        const sk = statusKey();
        const level = b.draft.group_by.indexOf(sk);
        const list = statusBars(items(), level, measureOf(b.preview.data.columns, b.draft.measure));
        bars.querySelectorAll('[data-cod-drill]').forEach((x) => {
            x.onclick = (e) => {
                e.stopPropagation();
                const p = new URLSearchParams(x.dataset.codDrill);
                const bar = list[+p.get('b')];
                const seg = segByCode(bar, p.get('status'), b.ctx.statuses);
                if (seg)
                    openCards(seg.item, null);
            };
        });
    }
    if (b.ctx.bindTip)
        b.ctx.bindTip(el);
}
const CARD_WIDTHS = { name: [0, 220], operator: [180, 110], status: [230, 140], problem: [260, 140] };
const cardsLayout = () => tableLayout('inside.cod.bld.cards.columns', Object.entries(CARD_WIDTHS)
    .map(([k, [width, minWidth]]) => ({ key: k, label: translate(`pages.cod.export.col.${k}`), cls: `cod-c-${k}`, width, minWidth })));
function openCards(item, columnKey) {
    const definition = buildDefinition(b.draft, fields());
    const title = `${item.label || tr('total')}${columnKey ? ` · ${(b.preview.data.columns.find((c) => c.key === columnKey) || {}).name || ''}` : ''}`;
    const st = { rows: [], total: 0, page: 1, size: loadPageSize(SIZE_KEY), loading: true, error: null, seq: 0 };
    const lay = cardsLayout();
    const cols = layoutColumns(lay);
    const text = (v, empty) => (v ? `<span title="${esc(v)}">${esc(v)}</span>` : `<span class="muted">${esc(empty)}</span>`);
    const cell = (k, n) => (k === 'name' ? `<b title="${esc(n.name)}">${esc(n.name)}</b>`
        : k === 'operator' ? text(n.operator, translate('pages.cod.rep.noOperator'))
            : k === 'status' ? `<span class="cod-cell-chips">${b.ctx.statusChip(n)}</span>`
                : n.awaiting ? text(n.problem, translate('pages.cod.rep.problem.none')) : '');
    let back = null;
    const listHTML = () => {
        if (st.error && !st.rows.length)
            return loadErrorHTML(st.error, { retryAttr: 'data-bld-cards-retry' });
        if (st.loading && !st.rows.length)
            return skeletonHTML({ key: 'bld-cards', cols: 3, rows: 4 });
        if (!st.rows.length)
            return `<div class="ihint">${esc(translate('pages.cod.rep.list.empty'))}</div>`;
        return `${countHTML(st.total, pluralWord(st.total, translate('pages.cod.rep.count.one'), translate('pages.cod.rep.count.few'), translate('pages.cod.rep.count.many')))}
      <div class="dtbl-plate dtbl-plate-fit${st.loading ? ' is-busy' : ''}" ${layoutBoxAttrs(lay)}><table class="dtbl-grid cod-cards" data-layout>${layoutColGroupHTML(lay)}${gridHeadHTML(cols, null, { resizable: true })}
        <tbody>${st.rows.map((n, i) => `<tr data-row="${i}" data-bld-card="${i}" tabindex="0" title="${esc(translate('pages.cod.rep.open'))}">${cols.map((c) => `<td class="${c.cls}">${cell(c.key, n)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <div class="dtbl-foot">${pagerHTML({ page: st.page, pageSize: st.size, total: st.total, sizes: PAGE_SIZES })}</div>`;
    };
    const draw = (close) => {
        if (!back)
            return;
        const box = back.querySelector('[data-bld-cards]');
        box.innerHTML = listHTML();
        const open = (x) => { const n = st.rows[+x.dataset.bldCard]; close(); b.ctx.openNode(n.key); };
        box.querySelectorAll('[data-bld-card]').forEach((x) => {
            x.onclick = () => open(x);
            x.onkeydown = (e) => { if (e.target === x && e.key === 'Enter') {
                e.preventDefault();
                open(x);
            } };
        });
        bindTableLayout(box.querySelector('[data-col-box]'), lay, { onOrder: () => draw(close) });
        bindListControls(box, {
            onPage: (n) => { st.page = n; load(close); },
            onSize: (n) => { st.size = n; st.page = 1; savePageSize(SIZE_KEY, n); load(close); },
        });
        box.querySelectorAll('[data-bld-cards-retry]').forEach((x) => { x.onclick = () => load(close); });
    };
    const load = (close) => {
        const seq = ++st.seq;
        st.loading = true;
        st.error = null;
        draw(close);
        apiPost(`/cod/builder/cards?${listQuery({ top: st.size, skip: (st.page - 1) * st.size })}`, { definition, ...(item.type === 'row' && item.node_id != null ? { node_id: item.node_id } : { path: item.path || [] }), column_key: columnKey || undefined })
            .then((res) => {
            if (seq !== st.seq)
                return;
            const list = Array.isArray(res) ? res : (res && res.items) || [];
            st.rows = list.map(b.ctx.repRow);
            st.total = ((res && res.metadata) || {}).pagination ? res.metadata.pagination.total_count ?? st.rows.length : st.rows.length;
        })
            .catch((e) => { if (seq !== st.seq)
            return; st.error = e; if (st.rows.length)
            showFailure(e, { toast: b.ctx.toast }); })
            .finally(() => { if (seq === st.seq) {
            st.loading = false;
            draw(close);
        } });
    };
    openModal(`<div class="modal-head">${esc(title)}</div><div class="modal-body bld-cards" data-bld-cards></div>
    <div class="modal-foot"><button type="button" class="btn btn-ghost" data-modal-cancel>${esc(translate('pages.cod.rep.close'))}</button></div>`, {
        dismiss: (close) => close(),
        onMount(el, close) {
            back = el;
            el.querySelector('.modal').classList.add('cod-modal-wide');
            el.querySelector('[data-modal-cancel]').onclick = close;
            load(close);
        },
    });
}
function saveDialog(asNew) {
    const def = buildDefinition(b.draft, fields());
    const colErr = validateDefinition(def);
    if (colErr) {
        b.ctx.toast(tr(`err.${colErr}`), 'warn');
        return;
    }
    const rep = b.report;
    const st = {
        name: asNew ? (rep ? tr('save.copyName', { name: rep.name }) : '') : rep ? rep.name : '',
        description: rep ? rep.description || '' : '',
        access_mode: rep && ACCESS.includes(rep.access_mode) ? rep.access_mode : 'me',
        role_ids: rep ? (rep.role_ids || []).slice() : [],
        keep_filters: rep ? !!rep.keep_filters : true,
    };
    let roles = cache.roles || (rep && rep.roles) || [];
    const rolesHTML = () => {
        const picked = st.role_ids.map((id) => roles.find((r) => r.id === id) || { id, name: String(id) });
        const free = roles.filter((r) => !st.role_ids.includes(r.id));
        return `${picked.map((r) => `<span class="bld-chip">${esc(r.name)}<button type="button" class="bld-x" data-bld-rdel="${r.id}" aria-label="${esc(tr('remove', { name: r.name }))}">×</button></span>`).join('')}
      ${free.length ? `<select class="select bld-add" data-bld-radd aria-label="${esc(tr('save.addRole'))}"><option value="">+ ${esc(tr('save.addRole'))}</option>${free.map((r) => `<option value="${r.id}">${esc(r.name)}</option>`).join('')}</select>` : ''}`;
    };
    const radio = (v) => `<label class="bld-radio"><input type="radio" name="bld-access" value="${v}" data-bld-access ${st.access_mode === v ? 'checked' : ''}><span>${esc(accessLabel(v))}</span></label>`;
    const body = `<div class="bld-save">
    <label class="ifield"><span>${esc(tr('save.name'))} *</span><input class="input" data-bld-sname maxlength="200" value="${esc(st.name)}" required></label>
    <label class="ifield"><span>${esc(tr('save.description'))}</span><input class="input" data-bld-sdesc maxlength="500" value="${esc(st.description)}"></label>
    <fieldset class="bld-fs"><legend>${esc(tr('save.access'))}</legend>${radio('me')}
      <div class="bld-roles">${radio('roles')}<div class="bld-chips" data-bld-roles>${rolesHTML()}</div></div>${radio('all')}</fieldset>
    <label class="cod-chk"><input type="checkbox" data-bld-keep ${st.keep_filters ? 'checked' : ''}><span>${esc(tr('save.keep'))}</span></label>
    <div class="ihint">${esc(tr('save.hint'))}</div></div>`;
    openModal(`<div class="modal-head">${esc(tr(asNew && rep ? 'save.titleAs' : 'save.title'))}</div><div class="modal-body">${body}<div class="modal-err" data-modal-err hidden></div></div>
    <div class="modal-foot"><button type="button" class="btn btn-ghost" data-modal-cancel>${esc(tr('cancel'))}</button><button type="button" class="btn btn-ok" data-modal-ok>${esc(tr('act.save'))}</button></div>`, {
        dismiss: (close) => close(),
        onMount(back, close) {
            const err = back.querySelector('[data-modal-err]');
            const showErr = (text) => { err.textContent = text; err.hidden = !text; };
            const drawRoles = () => {
                const box = back.querySelector('[data-bld-roles]');
                box.innerHTML = rolesHTML();
                box.querySelectorAll('[data-bld-rdel]').forEach((x) => { x.onclick = () => { st.role_ids = st.role_ids.filter((id) => String(id) !== x.dataset.bldRdel); drawRoles(); }; });
                const add = box.querySelector('[data-bld-radd]');
                if (add)
                    add.onchange = () => { if (add.value) {
                        st.role_ids.push(Number(add.value));
                        st.access_mode = 'roles';
                        back.querySelector('[data-bld-access][value="roles"]').checked = true;
                        drawRoles();
                    } };
            };
            loadRoles().then((r) => { roles = r; drawRoles(); }).catch((e) => showFailure(e, { toast: b.ctx.toast }));
            drawRoles();
            back.querySelectorAll('[data-bld-access]').forEach((x) => { x.onchange = () => { st.access_mode = x.value; }; });
            back.querySelector('[data-modal-cancel]').onclick = close;
            const name = back.querySelector('[data-bld-sname]');
            name.focus();
            const ok = back.querySelector('[data-modal-ok]');
            ok.onclick = async () => {
                st.name = name.value;
                st.description = back.querySelector('[data-bld-sdesc]').value;
                st.keep_filters = back.querySelector('[data-bld-keep]').checked;
                const bad = validateSave(st, def);
                if (bad) {
                    showErr(tr(`err.${bad}`));
                    if (bad === 'noName')
                        name.focus();
                    return;
                }
                showErr('');
                ok.disabled = true;
                try {
                    const payload = saveBody(st, b.draft, fields());
                    const saved = !asNew && rep && rep.can_edit ? await apiPut(`/cod/reports/${encodeURIComponent(rep.id)}`, payload) : await apiPost('/cod/reports', payload);
                    const id = (saved && saved.id) ?? (rep && !asNew ? rep.id : null);
                    close();
                    b.ctx.toast(tr('save.done', { name: payload.name }), 'ok');
                    if (id != null) {
                        b.report = { ...(saved || {}), ...payload, id, can_edit: true };
                        b.sig = `${id}|false`;
                        b.mode = 'edit';
                        go(`${COD_HREF}?view=builder&report=${encodeURIComponent(id)}`, { replace: !rep || !asNew });
                    }
                    paint();
                }
                catch (e) {
                    showFailure(e, { toast: b.ctx.toast, title: tr('save.failed') });
                }
                finally {
                    ok.disabled = false;
                }
            };
        },
    });
}
async function copyReport(id, openCopy) {
    try {
        const copy = await apiPost(`/cod/reports/${encodeURIComponent(id)}/copy`, {});
        b.ctx.toast(tr('copy.done'), 'ok');
        if (openCopy && copy && copy.id != null)
            go(`${COD_HREF}?view=builder&report=${encodeURIComponent(copy.id)}`);
        else {
            forgetList();
            loadList();
        }
    }
    catch (e) {
        showFailure(e, { toast: b.ctx.toast, title: tr('copy.failed') });
    }
}
const L = {
    q: '', items: [], total: 0, page: 1, size: loadPageSize(SIZE_KEY), sort: { key: 'updated', dir: 'desc' },
    loading: false, error: null, loaded: false, seq: 0, timer: 0,
};
const forgetList = () => { L.items = []; L.total = 0; L.page = 1; L.loaded = false; };
function loadList() {
    const seq = ++L.seq;
    L.loading = true;
    L.error = null;
    apiGet(`/cod/reports?${listQuery({ filter: nameFilter(L.q) || undefined, orderBy: orderByOf(L.sort), top: L.size, skip: (L.page - 1) * L.size })}`)
        .then((res) => {
        if (seq !== L.seq)
            return;
        const list = Array.isArray(res) ? res : (res && res.items) || [];
        L.items = list;
        L.total = ((res && res.metadata) || {}).pagination ? res.metadata.pagination.total_count ?? L.items.length : L.items.length;
        L.loaded = true;
        if (!list.length && L.page > 1) {
            L.page = Math.max(1, Math.ceil(L.total / L.size));
            loadList();
        }
    })
        .catch((e) => { if (seq === L.seq)
        L.error = e; })
        .finally(() => { if (seq === L.seq) {
        L.loading = false;
        paintList();
    } });
}
function accessText(r) {
    if (!ACCESS.includes(r.access_mode))
        return '—';
    const names = (r.roles || []).map((x) => x.name).filter(Boolean);
    return r.access_mode === 'roles' && names.length ? tr('access.rolesList', { names: names.join(', ') }) : accessLabel(r.access_mode);
}
const myReportsLayout = () => tableLayout('inside.cod.myreports.columns', [
    { key: 'name', label: tr('list.col.name'), sort: 'name', width: 0, minWidth: 220 },
    { key: 'author', label: tr('list.col.author'), sort: 'author/name', width: 170, minWidth: 100 },
    { key: 'access', label: tr('list.col.access'), sort: 'access_mode', width: 170, minWidth: 100 },
    { key: 'view', label: tr('list.col.view'), width: 110, minWidth: 80 },
    { key: 'updated', label: tr('list.col.updated'), sort: 'updated', num: true, width: 110, minWidth: 90 },
    { key: 'acts', label: '', html: `<span class="sr-only">${esc(tr('list.col.actions'))}</span>`, width: 220, fixed: true },
]);
function listCells(r, i) {
    return {
        name: `<td data-label="${esc(tr('list.col.name'))}"><b>${esc(r.name)}</b>${r.description ? `<span class="muted bld-desc">${esc(r.description)}</span>` : ''}</td>`,
        author: `<td data-label="${esc(tr('list.col.author'))}">${esc((r.author && r.author.name) || '—')}</td>`,
        access: `<td data-label="${esc(tr('list.col.access'))}">${esc(accessText(r))}</td>`,
        view: `<td data-label="${esc(tr('list.col.view'))}">${esc(VIEWS.includes(r.view) ? viewLabel(r.view) : '—')}</td>`,
        updated: `<td data-label="${esc(tr('list.col.updated'))}" class="num">${esc(fmtDate(r.updated, isoToRu) || '—')}</td>`,
        acts: `<td class="bld-acts"><div class="bld-iacts">
      ${iconBtn('open', `data-bld-lopen="${i}"`, tr('act.open'), r.name)}
      <div class="dd bld-acts-dd">${iconBtn('export', 'data-bld-lxtgl aria-haspopup="menu" aria-expanded="false"', tr('act.export'), r.name)}<div class="dd-menu" role="menu">${exportItemsHTML('data-format', `data-bld-lexport="${i}"`)}</div></div>
      ${r.can_edit ? iconBtn('edit', `data-bld-ledit="${i}"`, tr('act.edit'), r.name) : ''}
      ${iconBtn('copy', `data-bld-lcopy="${i}"`, tr('act.copy'), r.name)}
      ${r.can_edit ? iconBtn('del', `data-bld-ldel="${i}"`, tr('act.delete'), r.name) : ''}</div></td>`,
    };
}
function listRowsHTML() {
    if (L.error && !L.items.length)
        return loadErrorHTML(L.error, { retryAttr: 'data-bld-list-retry' });
    if (!L.loaded)
        return skeletonHTML({ key: 'bld-list', cols: 5, rows: 5 });
    if (!L.items.length && L.page === 1) {
        return `<div class="bld-empty" role="status">${esc(tr(L.q.trim() ? 'list.notFound' : 'list.empty'))}</div>`;
    }
    const lay = myReportsLayout();
    const cols = layoutColumns(lay);
    const body = L.items.map((r, i) => { const cells = listCells(r, i); return `<tr>${cols.map((c) => cells[c.key]).join('')}</tr>`; }).join('');
    return `${countHTML(L.total, pluralWord(L.total, tr('list.count.one'), tr('list.count.few'), tr('list.count.many')))}
    <div class="bld-list-wrap dtbl-plate${L.loading ? ' is-busy' : ''}" ${layoutBoxAttrs(lay)}><table class="itbl dtbl-grid bld-list" data-layout>${layoutColGroupHTML(lay)}${gridHeadHTML(cols, L.sort, { resizable: true })}<tbody>${body}</tbody></table></div>
    <div class="dtbl-foot">${pagerHTML({ page: L.page, pageSize: L.size, total: L.total, sizes: PAGE_SIZES })}</div>`;
}
const ICONS = {
    open: '<path d="M1.5 8s2.5-5 6.5-5 6.5 5 6.5 5-2.5 5-6.5 5-6.5-5-6.5-5z"/><circle cx="8" cy="8" r="2"/>',
    edit: '<path d="M11 2.5l2.5 2.5L5 13.5H2.5V11z"/><path d="M9.5 4l2.5 2.5"/>',
    copy: '<rect x="5" y="5" width="8.5" height="8.5" rx="1.5"/><path d="M3 10.5V3.5A1 1 0 0 1 4 2.5h6.5"/>',
    del: '<path d="M2.5 4.5h11M6 4.5V3h4v1.5M4 4.5l.7 9h6.6l.7-9"/>',
    export: '<path d="M8 2v7.5M5 6.5l3 3 3-3"/><path d="M2.5 10v2.5a1 1 0 0 0 1 1h9a1 1 0 0 0 1-1V10"/>',
};
const iconBtn = (kind, attr, label, name) => `<button type="button" class="bld-ibtn bld-ibtn-${kind}" ${attr} title="${esc(label)}" aria-label="${esc(`${label}: ${name}`)}"><svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[kind]}</svg></button>`;
function listInner() {
    const actions = `<input class="input bld-search" type="search" data-bld-lq value="${esc(L.q)}" placeholder="${esc(tr('list.search'))}" aria-label="${esc(tr('list.search'))}">
    <button type="button" class="btn btn-primary btn-sm" data-bld-new>+ ${esc(tr('create'))}</button>`;
    return `${reportHeader('myreports', { actions })}
    <section class="cod-panel"><div data-bld-lrows>${listRowsHTML()}</div><div class="ihint">${esc(tr('list.hint'))}</div></section>`;
}
function paintList() {
    const el = document.querySelector('[data-bld-lrows]');
    if (!el)
        return;
    el.innerHTML = listRowsHTML();
    bindListRows(el);
}
export function myReportsHTML(ctx) {
    b.ctx = ctx;
    if (!L.loaded && !L.loading)
        loadList();
    return `<div class="imain cod-main bld" data-bld-root="list">${listInner()}</div>`;
}
function bindList(el) {
    el.querySelectorAll('[data-bld-back]').forEach((x) => { x.onclick = () => b.ctx.back(); });
    el.querySelectorAll('[data-bld-new]').forEach((x) => { x.onclick = () => openBuilder(); });
    const q = el.querySelector('[data-bld-lq]');
    if (q)
        q.oninput = () => { L.q = q.value; clearTimeout(L.timer); L.timer = setTimeout(() => { L.page = 1; loadList(); }, 300); };
    bindListRows(el);
}
function bindListRows(el) {
    const at = (x, attr) => L.items[+x.dataset[attr]];
    el.querySelectorAll('[data-bld-list-retry]').forEach((x) => { x.onclick = () => loadList(); });
    bindTableLayout(el.querySelector('[data-col-box]'), myReportsLayout(), { onOrder: () => paintList() });
    bindListControls(el, {
        sort: L.sort,
        onSort: (sort) => { L.sort = sort; L.page = 1; loadList(); paintList(); },
        onPage: (n) => { L.page = n; loadList(); paintList(); },
        onSize: (n) => { L.size = n; L.page = 1; savePageSize(SIZE_KEY, n); loadList(); paintList(); },
    });
    el.querySelectorAll('[data-bld-lopen]').forEach((x) => { x.onclick = () => go(`${COD_HREF}?view=builder&report=${encodeURIComponent(at(x, 'bldLopen').id)}&run=1`); });
    el.querySelectorAll('[data-bld-ledit]').forEach((x) => { x.onclick = () => go(`${COD_HREF}?view=builder&report=${encodeURIComponent(at(x, 'bldLedit').id)}`); });
    el.querySelectorAll('[data-bld-lcopy]').forEach((x) => { x.onclick = () => copyReport(at(x, 'bldLcopy').id, false); });
    el.querySelectorAll('[data-bld-lxtgl]').forEach((x) => {
        x.onclick = (e) => {
            e.stopPropagation();
            const dd = x.closest('.dd');
            const open = !dd.classList.contains('open');
            el.querySelectorAll('.bld-acts-dd.open').forEach((o) => { o.classList.remove('open'); o.querySelector('[data-bld-lxtgl]').setAttribute('aria-expanded', 'false'); });
            dd.classList.toggle('open', open);
            x.setAttribute('aria-expanded', String(open));
            const menu = dd.querySelector('.dd-menu');
            if (open && menu) {
                const r = x.getBoundingClientRect();
                Object.assign(menu.style, { position: 'fixed', top: `${r.bottom + 4}px`, right: `${Math.max(8, window.innerWidth - r.right)}px`, left: 'auto' });
            }
            if (open)
                document.addEventListener('click', () => { dd.classList.remove('open'); x.setAttribute('aria-expanded', 'false'); }, { once: true });
        };
    });
    el.querySelectorAll('[data-bld-lexport]').forEach((x) => { x.onclick = () => exportSaved(at(x, 'bldLexport'), x.dataset.format); });
    el.querySelectorAll('[data-bld-ldel]').forEach((x) => {
        x.onclick = async () => {
            const r = at(x, 'bldLdel');
            const ok = await confirmDialog({ title: tr('del.title'), text: tr('del.text', { name: r.name }), okLabel: tr('act.delete'), danger: true });
            if (!ok)
                return;
            try {
                await apiDelete(`/cod/reports/${encodeURIComponent(r.id)}`);
                b.ctx.toast(tr('del.done', { name: r.name }), 'removed');
                loadList();
            }
            catch (e) {
                showFailure(e, { toast: b.ctx.toast, title: tr('del.failed') });
            }
        };
    });
}
export function openBuilder() {
    b.sig = null;
    go(`${COD_HREF}?view=builder`);
}
export function openMyReports() {
    forgetList();
    go(`${COD_HREF}?view=myreports`);
}
export const builderCrumb = (view) => view === 'myreports' ? tr('list.title') : b.mode === 'open' && b.report ? b.report.name : tr(b.mode === 'edit' ? 'title.edit' : 'title.new');
