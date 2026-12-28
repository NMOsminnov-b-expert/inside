import { t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
import { bindTableFilters, matchesFields, hasFields } from '../../kernel/tableFilters.js';
import { headHTML, rowsHTML, pagerHTML, bindListControls, savePageSize, PAGE_SIZES } from '../../kernel/dataTable.js';
import { columnVarsStyle, bindColumnResize, loadColumns, saveColumns, clearColumns, cellStyle, orderedColumns, columnsButtonHTML, columnsMenuHTML, bindColumnsMenu } from '../../kernel/columns.js';
import { byRole, rolePage, roleHeadText, clampPage } from './roleGroups.js';
export const KINDS = {
    estate: ['land', 'house', 'apartment', 'nonres', 'production', 'undefined'],
    movable: ['vehicle', 'mechanisms'],
};
const METRICS = { estate: ['moved', 'oi', 'cert'], movable: ['moved', 'cert'] };
const FIELD = { moved: ['moved', 'moved_other', 'moved'], oi: ['oi_done', 'oi_other', 'oi'], cert: ['certified', 'cert_other', 'cert'] };
const STATUSES = [11, 24, 26, 25];
const COLS_KEY = 'inside.stats.team.pp.columns.v2';
const KCOLS_KEY = 'inside.stats.team.pp.kinds.v1';
const SIZE_KEY = 'inside.stats.team.size';
const PALETTE = ['--tone-blue', '--tone-teal', '--tone-violet', '--tone-amber', '--tone-green', '--tone-rose', '--tone-slate'];
const CHEVRON = '<svg viewBox="0 0 16 16" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 4 4 4-4 4"/></svg>';
const T = (k, p) => t('pages.stats.team.' + k, p);
const initials = (n) => String(n || '').split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
const num = (n) => (n ? fmtInt(n) : '<span class="muted">0</span>');
const days1 = (n) => (Math.round(n * 10) / 10).toLocaleString('ru-RU');
export function createPeople(host, ctx) {
    const ui = ctx.ui;
    const open = new Set();
    const metrics = () => METRICS[ui.cat] || METRICS.estate;
    const metric = () => (metrics().includes(ui.metric) ? ui.metric : 'moved');
    const kinds = () => (ui.kind ? [ui.kind] : KINDS[ui.cat] || KINDS.estate);
    const statuses = () => (ui.cat === 'movable' ? [11, 24] : STATUSES);
    const kindsView = () => ui.view === 'kinds';
    const SUM_COLUMNS = () => [
        { key: 'name', label: T('col.name'), width: 0, minWidth: 220, sort: 'name', pinned: true, fixed: true },
        { key: 'held', label: T('pp.col.held'), width: 240, minWidth: 160, sort: 'held', pinned: true },
        { key: 'done', label: T('pp.col.done.' + metric()), width: 150, minWidth: 100, align: 'right', sort: 'done', pinned: true },
        ...statuses().map((id) => ({ key: 'st:' + id, label: T('st.' + id), width: 120, minWidth: 80, align: 'right', sort: 'st:' + id, pinned: true })),
        { key: 'hands', label: T('pp.col.hands'), width: 110, minWidth: 80, align: 'right', sort: 'hands', pinned: true },
        { key: 'runway', label: T('pp.col.runway'), width: 110, minWidth: 90, align: 'right', sort: 'runway', pinned: true },
        { key: 'trend', label: T('col.trend'), width: 124, minWidth: 100, pinned: true },
    ];
    const KIND_COLUMNS = () => [
        { key: 'name', label: T('col.name'), width: 0, minWidth: 220, sort: 'name', pinned: true, fixed: true },
        ...kinds().map((k) => ({ key: 'k:' + k, label: T('ok.' + k), width: 130, minWidth: 80, align: 'right', sort: 'k:' + k, pinned: true })),
        { key: 'ktotal', label: T('col.total'), width: 120, minWidth: 80, align: 'right', sort: 'ktotal', pinned: true },
    ];
    const sumDefaults = () => SUM_COLUMNS().filter((c) => !c.fixed).map((c) => c.key);
    let sum = loadColumns(COLS_KEY, SUM_COLUMNS(), sumDefaults());
    let kin = loadColumns(KCOLS_KEY, KIND_COLUMNS(), KIND_COLUMNS().map((c) => c.key));
    const keepSum = () => saveColumns(COLS_KEY, SUM_COLUMNS(), sum.order, sum.widths);
    const keepKin = () => saveColumns(KCOLS_KEY, KIND_COLUMNS(), KIND_COLUMNS().map((c) => c.key), kin.widths);
    const widths = () => (kindsView() ? kin.widths : sum.widths);
    function columns() {
        if (kindsView())
            return KIND_COLUMNS();
        const base = orderedColumns(SUM_COLUMNS(), sum.order);
        if (!ui.range)
            return base;
        const at = base.findIndex((c) => c.key === 'done');
        base.splice(at < 0 ? 1 : at + 1, 0, ...ctx.dayCols());
        return base;
    }
    function rowOf(r) {
        const [selfKey, otherKey, kindKey] = FIELD[metric()];
        const by = r.by_status || {};
        const row = {
            ...r, done: r[selfKey] || 0, other: r[otherKey] || 0,
            hands: statuses().reduce((a, s) => a + (by[s] || 0), 0),
            runway: r.days ?? null, trend: (metric() === 'oi' ? r.oi_trend : r.moved_trend) || [], ktotal: 0, kother: 0,
        };
        kinds().forEach((k) => {
            const v = (r.by_kind || {})[k] || {};
            row['k:' + k] = v[kindKey] || 0;
            row['o:' + k] = v[kindKey + '_other'] || 0;
            row.ktotal += row['k:' + k];
            row.kother += row['o:' + k];
        });
        statuses().forEach((s) => { row['st:' + s] = by[s] || 0; });
        Object.entries(r.moved_days || {}).forEach(([d, n]) => { row['day:' + d] = n; });
        return row;
    }
    const rows = () => (ctx.data()?.ml || []).map(rowOf).filter((r) => r.held || r.hands || r.done || r.other || r.ktotal || r.kother);
    function sorted(list) {
        const { key, dir } = ui.sort;
        const k = dir === 'asc' ? 1 : -1;
        return list.slice().sort((a, b) => {
            const x = a[key], y = b[key];
            const c = key === 'name' ? String(x || '').localeCompare(String(y || ''), 'ru') : (x ?? -1) - (y ?? -1);
            return c * k || a.name.localeCompare(b.name, 'ru');
        });
    }
    function totalOf(list, name) {
        const s = (k) => list.reduce((a, r) => a + (r[k] || 0), 0);
        const tot = { id: 0, name, runway: null, by_status: {}, trend: Array.from({ length: 14 }, (_, i) => list.reduce((a, r) => a + (r.trend[i] || 0), 0)) };
        ['held', 'held_self', 'held_other', 'held_left', 'done', 'other', 'hands', 'ktotal', 'kother'].forEach((k) => { tot[k] = s(k); });
        STATUSES.forEach((st) => { tot.by_status[st] = list.reduce((a, r) => a + ((r.by_status || {})[st] || 0), 0); tot['st:' + st] = tot.by_status[st]; });
        kinds().forEach((k) => { tot['k:' + k] = s('k:' + k); tot['o:' + k] = s('o:' + k); });
        ctx.dayCols().forEach((c) => { tot[c.key] = s(c.key); });
        return tot;
    }
    const pct = (n, of) => (of ? (n / of) * 100 : 0).toFixed(2);
    const otherTag = (n, long) => (n ? ` <small class="st-pp-oth" title="${esc(T('mx.otherTitle', { n: fmtInt(n) }))}">${esc(long ? T('pp.other', { n: fmtInt(n) }) : T('mx.other', { n: fmtInt(n) }))}</small>` : '');
    let peak = 1;
    function trendSVG(arr) {
        const max = Math.max(1, ...arr), w = 6, gap = 2, h = 22;
        return `<svg class="st-tm-trend" viewBox="0 0 ${arr.length * (w + gap)} ${h}" aria-hidden="true">${arr.map((n, i) => {
            const bh = n ? Math.max(2, (n / max) * h) : 1;
            return `<rect x="${i * (w + gap)}" y="${h - bh}" width="${w}" height="${bh}" rx="1.5"${i === arr.length - 1 ? ' class="cur"' : ''}${n ? '' : ' opacity=".3"'}/>`;
        }).join('')}</svg>`;
    }
    function nameCell(r) {
        if (!r.id)
            return `<b>${esc(r.name)}</b>`;
        const on = open.has(r.id);
        return `<span class="st-tm-who"><button type="button" class="st-pp-tw${on ? ' on' : ''}" data-st-pp-open="${r.id}" aria-expanded="${on}" aria-label="${esc(T('pp.open', { name: r.name }))}">${CHEVRON}</button>
      <span class="st-ld-av" style="background:${ctx.tone(PALETTE[r.id % PALETTE.length])}">${esc(initials(r.name))}</span>
      <span class="st-pp-nm"><span class="st-tm-ell" title="${esc(r.name)}">${esc(r.name)}</span>${r.held ? `<small>${esc(T('by.held', { n: fmtInt(r.held) }))}</small>` : ''}</span></span>`;
    }
    function runwayCell(r) {
        if (r.runway == null)
            return r.id ? `<span class="muted" title="${esc(T('pp.adv.' + (r.advice || 'idle'), { n: fmtInt(r.advice_n || 0) }))}">—</span>` : '';
        const adv = r.advice || 'ok';
        return `<span class="st-pp-run" title="${esc(T('pp.adv.' + adv, { n: fmtInt(r.advice_n || 0) }))}"><i class="${esc(adv)}"></i>${esc(T('pp.runway', { n: days1(r.runway) }))}</span>`;
    }
    function cell(c, r) {
        switch (c.key) {
            case 'name': return nameCell(r);
            case 'held': return r.held ? `<span class="st-pp-held"><span class="st-by-bar" role="img" aria-label="${esc(T('by.aria', { s: fmtInt(r.held_self), o: fmtInt(r.held_other), l: fmtInt(r.held_left) }))}">
          <i class="s" style="width:${pct(r.held_self, r.held)}%"></i><i class="o" style="width:${pct(r.held_other, r.held)}%"></i></span>
          <em><b class="s">${fmtInt(r.held_self)}</b> · <b class="o">${fmtInt(r.held_other)}</b> · ${fmtInt(r.held_left)}</em></span>` : '<span class="muted">—</span>';
            case 'done': return `<b${r.done ? '' : ' class="muted"'}>${fmtInt(r.done)}</b>${otherTag(r.other, true)}`;
            case 'hands': return `<b${r.hands ? '' : ' class="muted"'}>${fmtInt(r.hands)}</b>`;
            case 'runway': return runwayCell(r);
            case 'trend': return trendSVG(r.trend || []);
            case 'ktotal': return `<b>${fmtInt(r.ktotal)}</b>${otherTag(r.kother)}`;
            default: {
                if (c.key.startsWith('k:')) {
                    const self = r[c.key], other = r['o:' + c.key.slice(2)];
                    const heat = r.id && self ? Math.min(1, self / peak).toFixed(2) : 0;
                    return `<span class="st-mx-c" style="--h:${heat}">${self ? `<b>${fmtInt(self)}</b>` : '<span class="muted">—</span>'}${otherTag(other)}</span>`;
                }
                return c.key.startsWith('day:') || c.key.startsWith('st:') ? num(r[c.key]) : '';
            }
        }
    }
    function detailHTML(r) {
        const [, , kindKey] = FIELD[metric()];
        const sts = statuses();
        const held = r.held_by_kind || {}, done = r.by_kind || {};
        const list = (KINDS[ui.cat] || KINDS.estate).filter((k) => held[k] || done[k]);
        if (!list.length)
            return `<div class="st-pp-det" role="region" aria-label="${esc(r.name)}"><p class="muted">${esc(T('pp.det.empty'))}</p></div>`;
        const n = (v, b) => (v ? (b ? `<b>${fmtInt(v)}</b>` : fmtInt(v)) : '<span class="muted">0</span>');
        const vals = (k) => {
            const h = held[k] || {}, d = done[k] || {};
            return [...sts.map((s) => h[s] || 0), h.held || 0, h.done || 0, h.left || 0, d[kindKey] || 0, d[kindKey + '_other'] || 0];
        };
        const rows = list.map((k) => [k, vals(k)]);
        const sum = rows.reduce((a, [, v]) => a.map((x, i) => x + v[i]), rows[0][1].map(() => 0));
        const bold = sts.length;
        const tr = (label, v, cls = '') => `<tr class="${cls}"><td>${label}</td>${v.map((x, i) => `<td class="n">${n(x, i === bold || cls)}</td>`).join('')}</tr>`;
        return `<div class="st-pp-det" role="region" aria-label="${esc(r.name)}">
      <table class="st-pp-dt"><thead><tr><th>${esc(T('pp.det.kind'))}</th>${sts.map((s) => `<th class="n">${esc(T('st.' + s))}</th>`).join('')}
        <th class="n">${esc(T('sm.col.held'))}</th><th class="n">${esc(T('sm.col.done'))}</th><th class="n">${esc(T('sm.col.left'))}</th>
        <th class="n">${esc(T('mx.metric.' + metric()))}</th><th class="n">${esc(T('pp.det.other'))}</th></tr></thead>
      <tbody>${rows.map(([k, v]) => tr(`<i class="st-pp-kdot" style="background:var(${PALETTE[(KINDS[ui.cat] || KINDS.estate).indexOf(k) % PALETTE.length]})"></i>${esc(T('ok.' + k))}`, v, k === ui.kind ? 'on' : '')).join('')}
        ${list.length > 1 ? tr(esc(T('col.total')), sum, 'tot') : ''}</tbody></table>
    </div>`;
    }
    function bodyHTML(cols, list) {
        const w = widths();
        const one = (r, i) => rowsHTML({ cols, widths: w, rows: [r], startIndex: i, cell, rowKey: (x) => x.id }) + (open.has(r.id) ? detailHTML(r) : '');
        const totalRow = (row, cls) => `<div class="dtbl-tr ${cls}">${cols.map((c) => `<div class="dtbl-td ${c.align === 'right' ? 'right' : ''}" style="${cellStyle(c, w)}">${cell(c, row)}</div>`).join('')}</div>`;
        let body;
        if (ui.grouped) {
            let i = 0;
            body = rolePage(byRole(list), ui.page, ui.size).map(({ group: g, rows: part, ends }) => `<div class="dtbl-tr st-tm-ghead"><div class="dtbl-td">${esc(roleHeadText(g))}</div></div>
        ${part.map((r) => one(r, i++)).join('')}
        ${ends ? totalRow(totalOf(g.rows, T('group.total', { name: g.name })), 'st-tm-gtotal') : ''}`).join('');
        }
        else {
            const from = (ui.page - 1) * ui.size;
            body = list.slice(from, from + ui.size).map((r, i) => one(r, from + i)).join('');
        }
        return body + totalRow(totalOf(list, T('total', { n: list.length })), 'st-tm-total');
    }
    let fields = {};
    let fieldScope = '';
    const filterDefs = (cols) => Object.fromEntries(cols.filter(c => c.key !== 'trend').map(({ key }) => [
        key, { kind: key === 'name' ? 'text' : 'number', read: r => r[key] ?? (key.startsWith('day:') ? 0 : null) },
    ]));
    function html() {
        const d = ctx.data();
        if (!d)
            return '';
        const cols = columns();
        const nextScope = [ui.cat, ui.kind, ui.view, metric()].join('|');
        if (fieldScope !== nextScope)
            fields = {};
        fieldScope = nextScope;
        const defs = filterDefs(cols);
        for (const key of Object.keys(fields))
            if (!defs[key])
                delete fields[key];
        const all = sorted(rows().filter(r => matchesFields(defs, fields, r)));
        ui.page = clampPage(ui.page, ui.size, all.length);
        peak = Math.max(1, ...all.flatMap((r) => kinds().map((k) => r['k:' + k])));
        const seg = (attr, list, cur, label) => `<div class="st-ld-seg st-tm-seg" role="group" aria-label="${esc(label)}">${list.map(([k, l]) => `<button type="button" ${attr}="${k}" aria-pressed="${k === cur}">${esc(l)}</button>`).join('')}</div>`;
        const menuOpen = !!host.querySelector('[data-st-pp-cols].open');
        return `<section class="st-pp" aria-label="${esc(T('pp.title'))}">
      <div class="st-tm-sec"><span class="st-tm-step">2</span><h3>${esc(T('pp.title'))}</h3><span class="st-sub" title="${esc(T('by.hint'))}">${esc(T('pp.sub'))}</span></div>
      <div class="st-tm-bar st-pp-bar">
        ${seg('data-st-pp-metric', metrics().map((m) => [m, T('mx.metric.' + m)]), metric(), T('mx.metric.label'))}
        ${seg('data-st-pp-view', [['sum', T('pp.view.sum')], ['kinds', T('pp.view.kinds')]], kindsView() ? 'kinds' : 'sum', T('pp.view.label'))}
        <span class="st-tm-sp"></span>
        ${kindsView() ? '' : `<div class="st-by-legend" aria-hidden="true"><span><i class="s"></i>${esc(T('by.legendSelf'))}</span><span><i class="o"></i>${esc(T('by.legendOther'))}</span><span><i class="l"></i>${esc(T('by.legendLeft'))}</span></div>`}
        ${seg('data-st-tm-grouped', [['1', T('group.by')], ['0', T('group.list')]], ui.grouped ? '1' : '0', T('group.label'))}
        ${kindsView() ? '' : ctx.rangeBtn()}
        ${kindsView() ? '' : `<div class="dd st-tm-cols${menuOpen ? ' open' : ''}" data-st-pp-cols>${columnsButtonHTML()}<div class="dd-menu docs-cols">${columnsMenuHTML(SUM_COLUMNS(), sum.order)}</div></div>`}
        ${hasFields(fields) ? '<button type="button" class="btn btn-ghost btn-sm" data-pp-clear>Сбросить фильтры</button>' : ''}
        <button type="button" class="btn btn-ghost btn-sm" data-st-pp-export title="${esc(t('pages.export.hint'))}" aria-haspopup="dialog" ${all.length || hasFields(fields) ? '' : 'disabled'}>${hasFields(fields) ? 'Выгрузить всех' : esc(t('pages.exp.button'))}</button>
      </div>
      ${all.length ? `<div class="dtbl-box st-tm-box" data-st-pp-box style="${columnVarsStyle(cols, widths())}">
          ${headHTML({ cols, widths: widths(), sort: ui.sort })}
          <div class="st-tm-rows">${bodyHTML(cols, all)}</div>
        </div>
        <div class="dtbl-foot">${pagerHTML({ page: ui.page, pageSize: ui.size, total: all.length, sizes: PAGE_SIZES })}</div>`
            : `<p class="st-sub st-tm-empty">${esc(T('by.empty'))}</p>`}
    </section>`;
    }
    function bind() {
        const box = host.querySelector('.st-pp');
        if (!box)
            return;
        const change = values => { fields = values; ui.page = 1; ctx.render(); };
        const clear = box.querySelector('[data-pp-clear]');
        if (clear)
            clear.onclick = () => change({});
        const cols = columns();
        bindTableFilters(box, { id: 'people', defs: filterDefs(cols), cols, values: fields, change });
        const scope = { $: (s) => box.querySelector(s), $$: (s) => [...box.querySelectorAll(s)] };
        bindListControls(box, {
            sort: ui.sort,
            onSort: (s) => { ui.sort = s; ctx.render(); },
            onPage: (p) => { ui.page = p; ctx.render(); },
            onSize: (n) => { ui.size = n; ui.page = 1; savePageSize(SIZE_KEY, n); ctx.render(); },
        });
        bindColumnResize(scope, {
            rootSel: '[data-st-pp-box]', cols: columns(), widths: widths(),
            onCommit(patch) { Object.assign(widths(), patch); (kindsView() ? keepKin : keepSum)(); },
        });
        if (!kindsView())
            bindColumnsMenu(scope, {
                defs: SUM_COLUMNS(), order: sum.order,
                onOrder(next) { sum.order = next; keepSum(); ctx.render(); },
                onReset() { clearColumns(COLS_KEY); sum = { order: sumDefaults(), widths: {} }; ctx.render(); },
            });
    }
    function exportTable(anchor) {
        const m = metric();
        const [selfKey, otherKey] = FIELD[m];
        const out = [{ key: 'name', label: T('col.name') }];
        const add = (key, label) => out.push({ key, label, num: true });
        if (kindsView()) {
            [...kinds(), 'total'].forEach((k) => {
                const label = k === 'total' ? T('col.total') : T('ok.' + k);
                add(`ok:${m}:${k}`, label);
                add(`oo:${m}:${k}`, T('mx.otherCol', { name: label }));
            });
        }
        else {
            columns().forEach((c) => {
                if (c.key === 'held') {
                    add('held', T('col.held'));
                    add('held_self', T('col.heldSelf'));
                    add('held_other', T('col.heldOther'));
                    add('held_left', T('col.heldLeft'));
                }
                if (c.key === 'done') {
                    add(selfKey, c.label);
                    add(otherKey, T('mx.otherCol', { name: c.label }));
                }
                if (c.key.startsWith('st:'))
                    add(c.key, c.label);
                if (c.key === 'hands')
                    add('total', c.label);
                if (c.key === 'runway') {
                    add('runway_days', t('pages.stats.flow.x.days'));
                    add('pace', t('pages.stats.flow.x.pace'));
                }
                if (c.key.startsWith('day:'))
                    add(c.key, ctx.dayTitle(c.key.slice(4)));
            });
        }
        const text = (key, r) => {
            if (key === 'name')
                return r.name;
            if (key === 'total')
                return r.hands;
            if (key.startsWith('st:'))
                return (r.by_status || {})[key.slice(3)] || 0;
            if (key === 'runway_days')
                return r.runway == null ? '' : days1(r.runway);
            if (key === 'pace')
                return r.pace == null ? '' : days1(r.pace);
            if (key.startsWith('ok:') || key.startsWith('oo:')) {
                const k = key.split(':')[2], other = key.startsWith('oo:');
                return k === 'total' ? (other ? r.kother : r.ktotal) : r[(other ? 'o:' : 'k:') + k];
            }
            return r[key] ?? 0;
        };
        ctx.exportFile(anchor, { key: kindsView() ? 'stats-team-pp-kinds' : 'stats-team-pp', title: (date) => T('pp.fileTitle', { date, what: T('mx.metric.' + m) }), columns: out, rows: rows(), text, grouped: ui.grouped });
    }
    function click(b) {
        if (!b.closest('.st-pp'))
            return false;
        if (b.dataset.stPpOpen) {
            const id = +b.dataset.stPpOpen;
            if (open.has(id))
                open.delete(id);
            else
                open.add(id);
            ctx.render();
            return true;
        }
        if (b.dataset.stPpMetric) {
            ui.metric = b.dataset.stPpMetric;
            ctx.persist();
            ctx.render();
            return true;
        }
        if (b.dataset.stPpView) {
            ui.view = b.dataset.stPpView;
            ui.page = 1;
            ctx.persist();
            ctx.render();
            return true;
        }
        if ('stPpExport' in b.dataset) {
            exportTable(b);
            return true;
        }
        return false;
    }
    const reset = () => { kin = loadColumns(KCOLS_KEY, KIND_COLUMNS(), KIND_COLUMNS().map((c) => c.key)); };
    return { html, bind, click, reset, hasOpen: () => open.size > 0 };
}
