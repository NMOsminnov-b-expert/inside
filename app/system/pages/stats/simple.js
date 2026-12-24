import { connectRail, railHTML, matchesFields, hasFields } from '../../kernel/tableFilters.js';
import { t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
import { headHTML, pagerHTML, bindListControls, savePageSize, loadPageSize, PAGE_SIZES } from '../../kernel/dataTable.js';
import { columnVarsStyle, bindColumnResize, loadColumns, saveColumns, cellStyle } from '../../kernel/columns.js';
import { assignedRows } from './assignments.js';
import { isMobilePaging } from '../../kernel/mobilePaging.js';
import { clampPage } from './roleGroups.js';
const T = (k, p) => t('pages.stats.team.' + k, p);
const SIZE_KEY = 'inside.stats.team.sm.size';
const WORK = ['total', 'cards', 'documents', 'items', 'photos', 'confirmed', 'ml', 'notes', 'notes_done', 'calcs'];
const EXPORT = { name: 'name', checked: 'checked', last: 'last_oi', oi: 'oi_done', cert: 'certified', held: 'held', left: 'held_left' };
const DIST_EXPORT = { name: 'name', held: 'assigned', done: 'started', left: 'unstarted' };
export const personRow = r => ({
    id: r.id, name: r.name, checked: r.checked || 0, last: (r.moved || 0) - (r.checked || 0),
    oi: r.oi_done || 0, cert: r.certified || 0, left: r.held_left || 0, held: r.held || 0,
});
export function totals(rows, keys) {
    return Object.fromEntries(keys.map(k => [k, rows.reduce((n, row) => n + (row[k] || 0), 0)]));
}
export function createSimple(host, ctx) {
    const { assignment, work, detailed } = ctx;
    const metricKeys = work ? WORK : assignment ? ['held', 'done', 'left'] : ['checked', 'last', ...(detailed ? ['oi', 'cert'] : []), 'held', 'left'];
    const keys = ['name', ...metricKeys];
    const labels = {
        name: 'sm.col.name', checked: 'actions.accepted', last: 'actions.last', held: 'sm.col.held',
        oi: 'summary.oi', cert: 'summary.cert', done: 'dist.started', left: assignment ? 'dist.unstarted' : 'summary.waiting', ml: 'actions.accepted',
    };
    const small = isMobilePaging();
    const cols = keys.map(key => ({
        key, label: T(labels[key] || 'summary.' + key), sort: key, pinned: true,
        ...(key === 'name' ? { width: small ? 144 : 280, minWidth: 140, fixed: true }
            : { width: small ? 112 : work ? 115 : 170, minWidth: 90, align: 'right' }),
    }));
    const id = work ? 'work' : assignment ? 'dist' : detailed ? 'details' : 'ml';
    const store = 'inside.stats.team.' + id + '.columns.v6';
    const { widths } = loadColumns(store, cols, keys);
    const state = { sort: { key: metricKeys[0], dir: 'desc' }, size: loadPageSize(SIZE_KEY, 25), fields: {} };
    const closed = new Set();
    let pages = {};
    const defs = Object.fromEntries(keys.map(key => [key, { kind: key === 'name' ? 'text' : 'number', read: r => r[key] }]));
    const teams = () => work ? ['work'] : assignment ? [assignment.who] : ctx.teams();
    const label = team => team === 'work' ? T('summary.everyone') : T('team.' + team);
    const rowsOf = team => {
        const data = ctx.data(team);
        if (work)
            return data.work || [];
        if (assignment)
            return assignedRows(data);
        return (data.ml || []).filter(r => r.held || r.moved || (detailed && (r.oi_done || r.certified))).map(personRow);
    };
    const selected = team => rowsOf(team).filter(r => matchesFields(defs, state.fields, r));
    function sorted(rows) {
        const { key, dir } = state.sort;
        return rows.sort((a, b) => (dir === 'asc' ? 1 : -1) *
            (key === 'name' ? a.name.localeCompare(b.name, 'ru') : a[key] - b[key]));
    }
    function line(row, group = '') {
        return `<div role="row" class="dtbl-tr${group ? ' st-sm-group' : ''}">${cols.map(c => {
            const n = row[c.key];
            const name = group ? row.name : `<span class="st-sm-name" title="${esc(row.name)}">${esc(row.name)}</span>`;
            return `<div role="gridcell" class="dtbl-td${c.key === 'name' ? '' : ' right'}" data-metric="${c.key}" style="${cellStyle(c, widths)}">
        ${c.key === 'name' ? name : n ? fmtInt(n) : '<span class="muted">0</span>'}</div>`;
        }).join('')}</div>`;
    }
    function section(team) {
        const list = sorted(selected(team));
        const open = !closed.has(team);
        const name = `<button type="button" data-sm-toggle="${team}" aria-expanded="${open}"><i></i>${esc(label(team))}
      <small>${esc(T('sm.people', { n: list.length }))}</small></button>`;
        const page = clampPage(pages[team] || 1, state.size, list.length);
        pages[team] = page;
        const body = list.slice((page - 1) * state.size, page * state.size).map(row => line(row)).join('');
        const pager = list.length > state.size || list.length > PAGE_SIZES[0]
            ? `<div class="dtbl-foot">${pagerHTML({ page, pageSize: state.size, total: list.length, sizes: PAGE_SIZES })}</div>` : '';
        const empty = `<p class="st-sub st-tm-empty">${esc(t('pages.stats.noLeaders'))}</p>`;
        return `<div data-st-sm="${team}">${line({ name, ...totals(list, metricKeys) }, team)}
      ${open ? (body || empty) + pager : ''}</div>`;
    }
    function exportTeam(anchor, team) {
        const map = assignment ? DIST_EXPORT : EXPORT;
        ctx.exportFile(anchor, {
            key: 'inside.stats.team.' + id + '.export.v6.' + team, team, grouped: team === 'cod',
            title: date => `${label(team)} · ${date}`,
            columns: cols.map(c => ({ key: map[c.key], label: c.label })),
            rows: assignment ? sorted(selected(team)) : rowsOf(team),
        });
    }
    function html(view = '') {
        const clear = hasFields(state.fields) ? `<button class="btn btn-sm btn-ghost" data-sm-clear>${esc(T('summary.clear'))}</button>` : '';
        const buttons = work ? '' : teams().map(team => {
            const active = assignment ? selected(team).length : rowsOf(team).length;
            const action = !assignment && hasFields(state.fields) ? T('summary.exportAll') : t('pages.exp.button');
            return `<button type="button" class="btn btn-sm btn-ghost" data-st-sm-export="${team}" aria-haspopup="dialog" ${active ? '' : 'disabled'}>${esc(action)}${teams().length > 1 ? ' · ' + esc(label(team)) : ''}</button>`;
        }).join('');
        return `<div class="st-sm-team" data-simple="${id}">
      <div class="st-tm-sec st-team-view"><h3>${esc(T(assignment ? 'summary.assignments' : 'summary.staff'))}</h3>
        <div class="st-tm-ctl">${clear}${buttons}</div>${view}</div>
      <div class="reg-main">${railHTML(state)}<div class="reg-body">
        <div class="dtbl-box st-tm-box" data-st-sm-box style="${columnVarsStyle(cols, widths)}">
          ${headHTML({ cols, widths, sort: state.sort })}
          <div class="st-tm-rows">${teams().map(section).join('')}</div>
        </div>
      </div></div></div>`;
    }
    function bind() {
        const box = host.querySelector('[data-simple="' + id + '"]');
        if (!box)
            return;
        const change = fields => { state.fields = fields; pages = {}; ctx.render(); };
        const clear = box.querySelector('[data-sm-clear]');
        if (clear)
            clear.onclick = () => change({});
        box.querySelectorAll('[data-st-sm-export]').forEach(btn => { btn.onclick = () => exportTeam(btn, btn.dataset.stSmExport); });
        bindListControls(box, { sort: state.sort, onSort: sort => { state.sort = sort; pages = {}; ctx.render(); } });
        teams().forEach(team => {
            const root = box.querySelector(`[data-st-sm="${team}"]`);
            root.querySelector('[data-sm-toggle]').onclick = () => {
                if (closed.has(team))
                    closed.delete(team);
                else
                    closed.add(team);
                ctx.render();
                host.querySelector(`[data-sm-toggle="${team}"]`)?.focus({ preventScroll: true });
            };
            bindListControls(root, {
                onPage: p => { pages[team] = p; ctx.render(); },
                onSize: n => { state.size = n; pages = {}; savePageSize(SIZE_KEY, n); ctx.render(); },
            });
        });
        connectRail(box, state, {
            id: 'stats-team-' + id, defs, cols, change,
            count: (key, v) => teams().flatMap(rowsOf).filter(row => matchesFields(defs, { ...state.fields, [key]: v }, row)).length,
            groups: [[T('sm.col.name'), 'name'], [T('title'), metricKeys.join(' ')]],
        });
        const scope = { $: s => box.querySelector(s), $$: s => [...box.querySelectorAll(s)] };
        bindColumnResize(scope, {
            rootSel: '[data-st-sm-box]', cols, widths,
            onCommit(patch) { Object.assign(widths, patch); saveColumns(store, cols, keys, widths); },
        });
    }
    return { html, bind, reset: () => { state.fields = {}; pages = {}; } };
}
