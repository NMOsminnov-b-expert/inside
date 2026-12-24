import { __css } from '../../env.js';
import { pageText, t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtDate, norm } from '../../kernel/fmt.js';
import { glueAddress, shortPlace, splitAddress } from '../../kernel/phoneKit.js';
import { cardRouteKind } from '../../kernel/ocKinds.js';
import { createTreePane } from '../../kernel/treePane.js';
import { loadLayout } from '../../kernel/layoutMemory.js';
import { MOVE } from './api.js';
import { gridFooter, gridHTML, pageRows, sortRows } from './grid.js';
import { localTableHTML, filterRows } from './localFilters.js';
import { sections } from '../cod/sectionCard.js';
await __css(new URL('./todayTree.css', import.meta.url).href);
const T = (k, p) => t('insp.today.' + k, p);
export const GROUPS = [
    { key: 'decide', kinds: ['fired', 'doc', 'move', 'early', 'failed', 'handed', 'transferred', 'retake'] },
    { key: 'terms', kinds: ['overdue', 'missed', 'stalled', 'absence'] },
    { key: 'people', kinds: ['trips', 'away', 'no_morning', 'late_start', 'no_evening', 'poa'] },
];
export const SIGNAL_SLICE = {
    after_fired: 'fired', failed: 'failed', incomplete: 'handed', transferred: 'transferred', scan_not_retaken: 'retake',
    overdue: 'overdue', missed: 'missed', stuck_start: 'stalled', stuck_finish: 'stalled', day_off: 'absence',
    no_morning: 'no_morning', late_start: 'late_start', no_evening: 'no_evening', poa_expiring: 'poa',
};
export const DISMISSABLE = new Set(['failed', 'handed', 'transferred']);
export const JOURNAL_ONLY = new Set(['skipped', 'taken', 'carried', 'move_requested', 'finished']);
export function buildModel({ signals = [], moves = [], decided = [], docs = [], early = [], trips = [], away = [] }) {
    const by = {};
    GROUPS.forEach((g) => g.kinds.forEach((k) => { by[k] = []; }));
    signals.forEach((s) => { const k = SIGNAL_SLICE[s.kind]; if (k && by[k] && !JOURNAL_ONLY.has(s.kind))
        by[k].push(s); });
    by.move = moves;
    by.doc = docs;
    by.early = early;
    by.trips = trips;
    by.away = away;
    return { by, decided };
}
export const countOf = (model, kind) => (model.by[kind] || []).length;
export const groupCount = (model, g) => g.kinds.filter((k) => k !== 'trips' && k !== 'away').reduce((a, k) => a + countOf(model, k), 0);
export const totalCount = (model) => GROUPS.reduce((a, g) => a + groupCount(model, g), 0);
const HOT = new Set(['fired', 'doc', 'move', 'overdue', 'no_morning']);
export function filterModel(model, text) {
    const q = norm(text).trim();
    if (!q)
        return model;
    const hit = (s) => [s.card?.address, s.card?.eni, s.visit?.card?.address, s.inspector?.full_name, s.text, s.note, s.reason?.name].some((v) => v && norm(v).includes(q));
    const by = {};
    Object.entries(model.by).forEach(([k, list]) => { by[k] = list.filter(hit); });
    return { by, decided: model.decided.filter(hit) };
}
const ICONS = {
    overview: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    decide: 'M8 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3M8 3h8v4H8zM12 11v4m0 3h.01',
    terms: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 7v5l4 2',
    people: 'M14 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M3 20v-1a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v1M17 5a3 3 0 0 1 0 6m1 3a5 5 0 0 1 3 5v1',
    decided: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12l3 3 5-6',
};
const icon = (key) => `<span class="ins-tree-icon"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${ICONS[key]}"/></svg></span>`;
export function createTodayTree(phone = false) {
    const rail = loadLayout('insp.today', { open: true, w: 320 });
    return createTreePane({ key: phone ? 'insp.today.phone' : 'insp.today', title: () => T('slices'), search: false,
        width: Math.min(420, rail.w), min: 200, max: 420, collapsedDefault: phone || !rail.open });
}
export function slicesHTML(model, slice, tree = createTodayTree(), q = '') {
    const leaf = (kind) => {
        const decided = kind === 'decided';
        const count = decided ? model.decided.length : countOf(model, kind);
        return { id: kind, label: T(decided ? 'decidedSlice' : 'kind.' + kind), count,
            cls: !count ? 'ins-tree-zero' : HOT.has(kind) ? 'ins-tree-hot' : '' };
    };
    const branch = (key, count, kinds) => ({
        id: 'group:' + key, label: T('group.' + key), count, icon: icon(key), open: true,
        cls: `ins-tree-group tone-${key}${kinds.includes(slice) ? ' has-selection' : ''}`,
        children: kinds.map(leaf),
    });
    const nodes = [
        { id: 'overview', label: T('overview'), count: totalCount(model), cls: 'ins-tree-overview', icon: icon('overview') },
        ...GROUPS.map((g) => branch(g.key, groupCount(model, g), g.kinds)),
        branch('decided', model.decided.length, ['decided']),
    ];
    return tree.html({ nodes, selected: slice, q, cls: 'ins-today-tree' });
}
export function revealSlice(tree, slice) {
    const group = slice === 'decided' ? 'decided' : GROUPS.find((g) => g.kinds.includes(slice))?.key;
    if (group && tree.isOpen('group:' + group) === false)
        tree.expand(['group:' + group]);
}
const d = (v) => (v ? fmtDate(v) : '—');
const who = (p) => esc(p?.full_name || '—');
const addr = (c, phone = false) => {
    if (!phone || !c?.address)
        return esc(c?.address || c?.eni || '—');
    const { street, place } = splitAddress(c.address, c.city);
    return esc(glueAddress([street, shortPlace(place)].filter(Boolean).join(', ')));
};
const noteHTML = (note) => `<details class="ins-reason"><summary>${esc(note)}</summary></details>`;
export function cardHref(card) {
    const kind = cardRouteKind(card);
    return kind && card?.id != null ? `#/oc/${kind.id}/${card.id}` : '';
}
export function moveItemHTML(m, { canDecide, refuse, phone }) {
    const open = refuse === m.id;
    const acts = !canDecide ? '' : open ? '' : `<div class="a"><button class="btn btn-ok btn-sm" data-move-allow="${m.id}">${esc(T('allow'))}</button>
    <button class="btn btn-danger btn-sm" data-move-refuse="${m.id}">${esc(T('refuse'))}</button></div>`;
    return `<div class="ins-it" data-move="${m.id}"><div class="t"><b>${addr(m.card || m.visit?.card, phone)}</b>
    <small>${who(m.inspector)} · ${d(m.from_date)} → <b>${d(m.to_date)}</b> · ${esc(m.reason?.name || '')}${m.note && !phone ? ' — ' + esc(m.note) : ''}</small>${m.note && phone ? noteHTML(m.note) : ''}
    ${open ? `<form class="ins-why" data-refuse-form="${m.id}"><input class="input" name="note" required placeholder="${esc(T('refuseNote'))}" aria-label="${esc(T('refuseNote'))}">
      <button class="btn btn-danger btn-sm" type="submit">${esc(T('refuse'))}</button><button class="btn btn-ghost btn-sm" type="button" data-refuse-cancel>${esc(T('cancel'))}</button></form>
      <span class="ins-why-hint">${esc(T('refuseHint'))}</span>` : ''}</div>${acts}</div>`;
}
export function decidedItemHTML(m, { canDecide, phone }) {
    const ok = m.state?.id === MOVE.allowed;
    return `<div class="ins-it"><div class="t"><b>${addr(m.card || m.visit?.card, phone)} — ${esc(T(ok ? 'allowed' : 'refused'))}</b>
    <small>${who(m.inspector)} · ${d(m.from_date)} → ${d(m.to_date)}${m.decision_note ? ` · «${esc(m.decision_note)}»` : ''} · ${who(m.decided_by)}</small></div>
    ${canDecide && m.can_undo !== false ? `<div class="a"><button class="btn btn-ghost btn-sm" data-move-undo="${m.id}">${esc(T('undo'))}</button></div>` : ''}</div>`;
}
const ACT = {
    fired: 'reassign', doc: 'assignTrip', early: 'toQueue', failed: 'assignAgain', overdue: 'openPlan', missed: 'openPlan',
    stalled: 'openPlan', absence: 'openPlan', no_morning: 'reports', no_evening: 'reports', poa: 'profile', handed: 'openCard',
    away: 'profile', transferred: 'profile', retake: 'openCard',
};
export function itemHTML(kind, s, { canDecide, phone }) {
    const card = s.card || s.visit?.card;
    const sub = [s.inspector && card ? who(s.inspector) : '', s.date ? d(s.date) : '', s.text ? esc(s.text) : '', card?.type?.name ? esc(card.type.name) : ''].filter(Boolean).join(' · ');
    const act = ACT[kind];
    const btn = act ? `<button class="btn btn-ghost btn-sm" data-act="${act}" data-kind="${kind}" data-card="${card?.id ?? ''}" data-inspector="${s.inspector?.id ?? ''}" data-visit="${s.visit_id ?? s.visit?.id ?? ''}" data-href="${esc(cardHref(card))}">${esc(T('act.' + act))}</button>` : '';
    const done = canDecide && DISMISSABLE.has(kind) && s.key ? `<button class="btn btn-ghost btn-sm" data-dismiss="${esc(s.key)}">${esc(T('dismiss'))}</button>` : '';
    const decideOnly = ['reassign', 'assignTrip', 'assignAgain'].includes(act);
    return `<div class="ins-it"><div class="t"><b>${card ? addr(card, phone) : who(s.inspector)}</b>${sub ? `<small>${sub}</small>` : ''}</div>
    <div class="a">${decideOnly && !canDecide ? '' : btn}${done}</div></div>`;
}
export function tripItemHTML(p) {
    const rep = (r, letter) => `<span class="ins-rep ${r === 'ok' ? 'ok' : r === 'missing' ? 'no' : r === 'late' ? 'late' : 'wait'}" title="${esc(T('rep.' + letter + '.' + (r || 'wait')))}">${esc(T('rep.' + letter))}</span>`;
    return `<div class="ins-it"><div class="t"><b>${who(p.inspector)}</b><small>${esc(T('tripsN', { n: p.count }))}</small></div>
    <div class="a ins-who">${rep(p.morning, 'm')}${rep(p.evening, 'e')}</div></div>`;
}
const rowOf = (kind, ctx) => (kind === 'move' ? (m) => moveItemHTML(m, ctx) : kind === 'trips' ? tripItemHTML : (s) => itemHTML(kind, s, ctx));
export const overviewSections = sections('insp.today.overview');
const TONE = { away: 'amber', move: 'amber', doc: 'violet', decided: 'green', trips: 'blue', early: 'teal' };
function blockHTML(key, idx, title, count, hot, body, more = '') {
    const chip = `<span class="chip ${hot && count ? 'chip-rose' : key === 'decided' ? 'chip-teal' : 'chip-blue'}"><span class="chip-txt">${count}</span></span>`;
    return overviewSections.section(key, idx, TONE[key] || 'slate', title, '', body, { tools: chip + more, bodyCls: 'ins-sec-list' });
}
function secHTML(kind, idx, items, ctx, limit) {
    if (ctx.phone && !items.length)
        return '';
    const list = limit ? items.slice(0, limit) : items;
    const more = limit && items.length > limit ? `<button type="button" class="btn btn-ghost btn-sm" data-slice="${kind}">${esc(T('all', { n: items.length }))}</button>` : '';
    return blockHTML(kind, idx, T('kind.' + kind), items.length, HOT.has(kind), list.length ? list.map(rowOf(kind, ctx)).join('') : `<div class="ins-it ins-muted">${esc(T('none'))}</div>`, more);
}
export function overviewHTML(model, ctx) {
    const tile = (key, n, cls = '') => `<div class="ins-tile"><span>${esc(T('group.' + key))}</span><b class="${cls}">${n}</b></div>`;
    const [decide, terms, people] = GROUPS;
    const pending = decide.kinds.filter(k => !['move', 'doc', 'early'].includes(k) && model.by[k]?.length)
        .map((key, i) => secHTML(key, i + 3, model.by[key], ctx, 3));
    const offset = pending.length;
    const decidedBody = model.decided.length ? model.decided.slice(0, 4).map((m) => decidedItemHTML(m, ctx)).join('') : `<div class="ins-it ins-muted">${esc(T('none'))}</div>`;
    const decidedMore = model.decided.length > 4 ? `<button type="button" class="btn btn-ghost btn-sm" data-slice="decided">${esc(T('all', { n: model.decided.length }))}</button>` : '';
    return `<div class="ins-tiles">${tile('decide', groupCount(model, decide), groupCount(model, decide) ? 'bad' : '')}${tile('terms', groupCount(model, terms))}${tile('people', groupCount(model, people))}${tile('decided', model.decided.length, 'ok')}</div>
    <div class="ins-cols"><div class="ins-col-fixed">${secHTML('move', 1, model.by.move, ctx, 3)}${secHTML('doc', 2, model.by.doc, ctx, 3)}${pending.join('')}${ctx.phone && !model.decided.length ? '' : blockHTML('decided', 3 + offset, T('group.decided'), model.decided.length, false, decidedBody, decidedMore)}</div>
    <div class="ins-col-fixed">${secHTML('trips', 4 + offset, model.by.trips, ctx, 12)}${secHTML('away', 5 + offset, model.by.away, ctx, 4)}${secHTML('early', 6 + offset, model.by.early, ctx, 3)}</div></div>`;
}
const cardOf = (s) => s.card || s.visit?.card;
const actBtn = (kind, s) => {
    const act = ACT[kind];
    const card = cardOf(s);
    return act ? `<button type="button" class="btn btn-ghost btn-sm" data-act="${act}" data-kind="${kind}" data-card="${card?.id ?? ''}" data-inspector="${s.inspector?.id ?? ''}" data-visit="${s.visit_id ?? s.visit?.id ?? ''}" data-href="${esc(cardHref(card))}">${esc(T('act.' + act))}</button>` : '';
};
const ell = (text) => `<span class="ell" title="${esc(text)}">${esc(text || '—')}</span>`;
export function sliceCols(kind, ctx) {
    const cols = columnsOf(kind, ctx);
    const action = ACT[kind];
    if (!ctx.canDecide && (!action || ['reassign', 'assignTrip', 'assignAgain'].includes(action))) {
        return cols.filter(c => c.key !== 'act');
    }
    return cols;
}
function columnsOf(kind, ctx) {
    const object = { key: 'object', label: T('col.object'), filterKind: 'text', sort: 'object', width: 0, minWidth: 220, pinned: true, value: (s) => cardOf(s)?.address || cardOf(s)?.eni || '', cell: (s) => ell(cardOf(s)?.address || cardOf(s)?.eni || '') };
    const who = { key: 'who', label: T('col.inspector'), sort: 'who', width: 190, minWidth: 110, value: (s) => s.inspector?.full_name || '', cell: (s) => ell(s.inspector?.full_name || '') };
    if (kind === 'away') {
        return [{ ...who, width: 0, minWidth: 200, pinned: true },
            { key: 'text', label: T('col.reason'), width: 190, minWidth: 120, value: s => s.text, cell: s => ell(s.text) },
            { key: 'date', label: T('until'), filterKind: 'date', sort: 'date', width: 140, minWidth: 110, value: s => s.date, cell: s => d(s.date) },
            { key: 'act', label: '', width: 180, minWidth: 120, cell: s => actBtn(kind, s) }];
    }
    if (kind === 'trips') {
        const rep = (r, letter) => `<span class="chip ${r === 'ok' ? 'chip-teal' : r === 'missing' ? 'chip-rose' : r === 'late' ? 'chip-amber' : 'chip-slate'}"><span class="chip-txt">${esc(T('rep.' + letter + '.' + (r || 'wait')))}</span></span>`;
        return [{ ...who, width: 0, minWidth: 200, pinned: true },
            { key: 'count', filterKind: 'number', label: T('col.trips'), sort: 'count', num: true, width: 110, minWidth: 80, value: (p) => p.count, cell: (p) => String(p.count) },
            { key: 'morning', filterValue: p => T('rep.m.' + (p.morning || 'wait')), label: T('col.morning'), width: 220, minWidth: 140, cell: (p) => rep(p.morning, 'm') },
            { key: 'evening', filterValue: p => T('rep.e.' + (p.evening || 'wait')), label: T('col.evening'), width: 220, minWidth: 140, cell: (p) => rep(p.evening, 'e') }];
    }
    if (kind === 'move' || kind === 'decided') {
        const dates = { key: 'dates', filterKind: 'date', label: T('col.dates'), sort: 'dates', width: 200, minWidth: 150, value: (m) => m.to_date || '', cell: (m) => `<span class="num">${d(m.from_date)} → <b>${d(m.to_date)}</b></span>` };
        if (kind === 'decided') {
            return [object, who, dates,
                { key: 'decision', filterValue: m => T(m.state?.id === MOVE.allowed ? 'allowed' : 'refused'), label: T('col.decision'), width: 300, minWidth: 160, cell: (m) => `<span class="chip ${m.state?.id === MOVE.allowed ? 'chip-teal' : 'chip-amber'}"><span class="chip-txt">${esc(T(m.state?.id === MOVE.allowed ? 'allowed' : 'refused'))}</span></span> ${ell([m.decision_note ? `«${m.decision_note}»` : '', m.decided_by?.full_name].filter(Boolean).join(' · '))}` },
                { key: 'act', label: '', width: 120, minWidth: 100, cell: (m) => (ctx.canDecide && m.can_undo !== false ? `<button type="button" class="btn btn-ghost btn-sm" data-move-undo="${m.id}">${esc(T('undo'))}</button>` : '') }];
        }
        const reason = m => [m.reason?.name, m.note].filter(Boolean).join(' — ');
        return [object, who, dates,
            { key: 'reason', filterKind: 'text', filterValue: reason, label: T('col.reason'), width: 240, minWidth: 140, cell: (m) => ell(reason(m)) },
            { key: 'act', label: '', width: 330, minWidth: 220, cell: (m) => {
                    if (!ctx.canDecide)
                        return '';
                    if (ctx.refuse === m.id)
                        return `<form class="ins-why" data-refuse-form="${m.id}"><input class="input" name="note" required placeholder="${esc(T('refuseNote'))}" aria-label="${esc(T('refuseNote'))}" title="${esc(T('refuseHint'))}">
          <button class="btn btn-danger btn-sm" type="submit">${esc(T('refuse'))}</button><button class="btn btn-ghost btn-sm" type="button" data-refuse-cancel>${esc(T('cancel'))}</button></form>`;
                    return `<button type="button" class="btn btn-ok btn-sm" data-move-allow="${m.id}">${esc(T('allow'))}</button> <button type="button" class="btn btn-danger btn-sm" data-move-refuse="${m.id}">${esc(T('refuse'))}</button>`;
                } }];
    }
    const details = s => [s.text, cardOf(s)?.type?.name, cardOf(s)?.institution?.name].filter(Boolean).join(' · ');
    return [object, who,
        { key: 'date', filterKind: 'date', nullable: true, label: T('col.date'), sort: 'date', width: 110, minWidth: 90, value: (s) => s.date || cardOf(s)?.inspection_due || '', cell: (s) => `<span class="num">${d(s.date || cardOf(s)?.inspection_due)}</span>` },
        { key: 'text', filterKind: 'text', filterValue: details, label: T('col.what'), width: 300, minWidth: 140, cell: (s) => ell(details(s)) },
        { key: 'act', label: '', width: 250, minWidth: 150, cell: (s) => `${actBtn(kind, s)}${ctx.canDecide && DISMISSABLE.has(kind) && s.key ? ` <button type="button" class="btn btn-ghost btn-sm" data-dismiss="${esc(s.key)}">${esc(T('dismiss'))}</button>` : ''}` }];
}
function phoneSliceHTML(g, cols, items) {
    const sort = cols.filter(c => c.sort && items.some(row => c.value(row) !== '')).map(c => {
        const active = g.sort?.key === c.sort;
        const arrow = active ? (g.sort.dir === 'desc' ? ' ↓' : ' ↑') : '';
        return `<button type="button" class="btn btn-sm ${active ? 'btn-primary' : 'btn-ghost'}" data-sort="${esc(c.sort)}" aria-pressed="${active}">${esc(c.label)}${arrow}</button>`;
    }).join('');
    const rows = pageRows(sortRows(items, cols, g.sort), g).map(row => {
        const fields = cols.map(c => {
            const value = c.cell(row);
            if (!value || (c.value && c.value(row) === ''))
                return '';
            return c.key === 'act' ? `<div class="a">${value}</div>` :
                `<div class="ins-day-field"><small>${esc(c.label)}</small><div>${value}</div></div>`;
        }).join('');
        return `<article class="ins-day-item">${fields}</article>`;
    }).join('');
    return `<div data-today-sort role="group" aria-label="${esc(t('pages.sort'))}">${sort}</div>
    ${rows}${gridFooter(g, items.length)}`;
}
export function sliceTableHTML(kind, items, ctx) {
    const g = ctx.grid || { key: `today.${kind}`, sort: null, page: 1, size: 25 };
    const cols = sliceCols(kind, ctx);
    const message = Object.keys(g.fields || {}).length || ctx.q ? pageText('pages.nothing.found') : T('none');
    if (ctx.phone)
        return items.length ? phoneSliceHTML(g, cols, items) : `<div class="dtbl-empty">${esc(message)}</div>`;
    return gridHTML({ g, cols, rows: items, empty: `<div class="dtbl-empty"><b>${esc(message)}</b></div>` });
}
export const sliceItems = (model, slice) => slice === 'decided' ? model.decided : model.by[slice] || [];
export function feedHTML(model, ctx) {
    const head = ctx.canDecide ? '' : `<div class="ins-note">${esc(ctx.managerName ? T('scoped', { name: ctx.managerName }) : T('readOnly'))}</div>`;
    if (ctx.slice === 'overview' && !totalCount(model) && !model.decided.length && !model.by.trips.length && !model.by.away.length) {
        return head + `<div class="dtbl-empty"><b>${esc(T(ctx.q ? 'emptySearch' : 'emptyTitle'))}</b><span>${esc(T(ctx.q ? 'emptySearchText' : 'emptyText'))}</span></div>`;
    }
    if (ctx.slice === 'overview')
        return head + overviewHTML(model, ctx);
    const g = ctx.grid || { key: 'today.' + ctx.slice };
    const items = filterRows(g, sliceCols(ctx.slice, ctx), sliceItems(model, ctx.slice));
    return head + `<div class="dtbl-bar"><div class="dtbl-count"><b>${items.length}</b><span>${esc(ctx.slice === 'decided' ? T('group.decided') : T('kind.' + ctx.slice))}</span></div></div>` + localTableHTML(g, sliceTableHTML(ctx.slice, items, ctx));
}
export function todayHTML(model, ctx) {
    const shown = filterModel(model, ctx.q);
    return `<div class="reg-main ins-today">${slicesHTML(shown, ctx.slice, ctx.tree, ctx.q)}<section class="reg-body ins-feed">${feedHTML(shown, ctx)}</section></div>`;
}
