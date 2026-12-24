import { t, getFormatLocale } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { apiGet, apiDownload, apiPostText, parseCsv, listQuery } from '../../kernel/api.js';
import { fmtInt } from '../../kernel/fmt.js';
import { toast } from '../../kernel/toast.js';
import { showFailure } from '../../kernel/failure.js';
import { loadPageSize } from '../../kernel/dataTable.js';
import { openExportDialog, csvSample } from '../../kernel/exportDialog.js';
import { createFlow } from './flow.js';
import { createPeople, KINDS } from './people.js';
import { canDistribute } from '../../kernel/pageRights.js';
import { CATEGORIES, initialStatus, workStatuses } from '../distribution/scope.js';
import { assignmentChips, assignmentQuery, assignmentScope, assignmentTitle, teamFilter } from './assignments.js';
import { mlZones, assignmentZones, workZones } from './teamSummary.js';
import { createSimple } from './simple.js';
const PERIODS = ['day', 'week', 'month', 'all'];
const SPAN = { day: 1, week: 7, month: 30 };
const STORE = 'inside.stats.team';
const SIZE_KEY = 'inside.stats.team.size';
const DAY_MAX = 50;
const dayKey = (d) => 'day:' + d;
const saved = (() => { try {
    return JSON.parse(localStorage.getItem(STORE) || 'null') || {};
}
catch {
    return {};
} })();
const ui = {
    mode: ['ml', 'dist'].includes(saved.mode) ? saved.mode : 'work', period: PERIODS.includes(saved.period) ? saved.period : 'day',
    range: null,
    date: null, sort: { key: 'done', dir: 'desc' }, page: 1, size: loadPageSize(SIZE_KEY, 25),
};
const CATS = ['estate', 'movable'];
ui.cat = CATS.includes(saved.cat) ? saved.cat : 'estate';
const TEAMS = ['cod', 'op'];
ui.team = [...TEAMS, 'both'].includes(saved.teamScope) ? saved.teamScope
    : saved.brief === false && TEAMS.includes(saved.team) ? saved.team : 'both';
ui.grouped = saved.grouped !== false;
const kindFits = (k) => (KINDS[ui.cat] || []).includes(k);
ui.kind = kindFits(saved.kind) ? saved.kind : '';
ui.metric = ['moved', 'oi', 'cert'].includes(saved.metric) ? saved.metric : 'moved';
ui.view = saved.view === 'kinds' ? 'kinds' : 'sum';
ui.brief = saved.brief !== false;
const assignment = assignmentScope(saved.assignment);
const persist = () => { try {
    localStorage.setItem(STORE, JSON.stringify({ mode: ui.mode, assignment, period: ui.period, cat: ui.cat, teamScope: ui.team, grouped: ui.grouped, kind: ui.kind, metric: ui.metric, view: ui.view, brief: ui.brief }));
}
catch { } };
const T = (k, p) => t('pages.stats.team.' + k, p);
const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const iso = (n) => new Date(n).toISOString().slice(0, 10);
const shift = (d, n) => iso(ms(d) + n * 864e5);
const diff = (a, b) => Math.round((ms(a) - ms(b)) / 864e5);
const human = (d, o = { day: 'numeric', month: 'long' }) => new Date(ms(d)).toLocaleDateString(getFormatLocale(), { ...o, timeZone: 'UTC' });
const weekday = (d) => (new Date(ms(d)).getUTCDay() + 6) % 7;
const todayIso = () => new Date(Date.now() + 6 * 36e5).toISOString().slice(0, 10);
const rangeOf = (base) => ui.range || { from: shift(base, -1), to: base };
const rangeDays = (r) => Array.from({ length: diff(r.to, r.from) + 1 }, (_, i) => shift(r.to, -i));
const dayLabel = (d, today) => (d === today ? T('today') : d === shift(today, -1) ? T('yesterday') : human(d));
const dayColumns = (r, today) => rangeDays(r).map((d) => ({
    key: dayKey(d), label: dayLabel(d, today), width: 110, minWidth: 70, align: 'right', sort: dayKey(d), pinned: true,
}));
export function mountTeam(host, motion, tone) {
    let data = null, error = false, busy = false, seq = 0, revealed = false, pickerMonth = null;
    const cache = new Map();
    let help = false, showCalendar = false;
    let dataOp = null, stock = null;
    const showDistribution = canDistribute();
    if (ui.mode === 'dist' && !showDistribution)
        ui.mode = 'work';
    const assigned = createSimple(host, {
        assignment, data: () => stock, render: () => render(), exportFile: exportAssignments,
    });
    let analytics = false;
    const employeeTable = () => ui.mode === 'ml' && !analytics;
    const split = () => employeeTable() && ui.team === 'both';
    const simpleOptions = {
        teams: () => split() ? TEAMS : [ui.team],
        data: (team) => split() && team === 'op' ? dataOp : data,
        render: () => render(), exportFile,
    };
    const simple = createSimple(host, simpleOptions);
    const detailed = createSimple(host, { ...simpleOptions, detailed: true });
    const table = () => ui.brief ? simple : detailed;
    const work = createSimple(host, { work: true, data: () => data, render });
    const flow = createFlow(() => host.querySelector('[data-st-fl]'), host, human);
    const flowCtx = () => ({ date: ui.date, cat: ui.cat, kind: ui.kind, team: ui.team });
    const people = createPeople(host, {
        data: () => data, ui, render: () => render(), persist: () => persist(), tone,
        dayCols: () => (ui.range ? dayColumns(range(), data?.today || todayIso()) : []),
        dayTitle: (d) => human(d, { day: 'numeric', month: 'long', year: 'numeric' }),
        rangeBtn: () => rangeBtnHTML(),
        exportFile: (anchor, spec) => exportFile(anchor, spec),
    });
    let rangeMonth = null, rangeAnchor = null;
    const range = () => rangeOf(ui.date || data?.today || todayIso());
    function setRange(next) {
        ui.range = next;
        ui.page = 1;
        load();
    }
    const $ = (s) => host.querySelector(s);
    const periodStart = () => (ui.period === 'all' ? data.start : shift(data.date, -(SPAN[ui.period] - 1)));
    function mlCalendar() {
        const values = data.calendar.moved || [];
        if (!split() || !dataOp)
            return values;
        const other = dataOp.calendar.moved || [];
        return values.map((v, i) => v + (other[i] || 0));
    }
    function paths() {
        if (ui.mode === 'dist')
            return ['/distribution?' + assignmentQuery(assignment)];
        const extra = { period: ui.period, date: ui.date };
        const ml = ui.mode === 'ml';
        if (ml && !employeeTable()) {
            const r = range();
            extra.days_from = r.from;
            extra.days_to = r.to;
        }
        const teams = split() ? TEAMS : [ml ? ui.team : 'cod'];
        return teams.map(team => '/stats/team?' + listQuery({ filter: teamFilter(ml ? ui.cat : '', ml ? ui.kind : '', team), extra }));
    }
    function applyResult(result) {
        if (ui.mode === 'dist')
            [stock] = result;
        else
            [data, dataOp] = result;
    }
    async function load() {
        const my = ++seq;
        const urls = paths();
        const key = urls.join('|');
        const slot = ui.mode === 'ml' && analytics ? 'analysis' : ui.mode;
        const prev = cache.get(slot);
        const cached = prev?.key === key && Date.now() - prev.time < 60000 ? prev.result : null;
        busy = true;
        error = false;
        host.classList.add('busy');
        pane.setAttribute('aria-busy', 'true');
        updateNav();
        const bounds = host.getBoundingClientRect();
        if (bounds.top >= 0 && bounds.top < window.innerHeight && bounds.height > 0) {
            host.style.minHeight = Math.round(Math.min(bounds.height, window.innerHeight - bounds.top)) + 'px';
        }
        applyResult(cached || []);
        if (ui.mode === 'ml' && !employeeTable())
            flow.load(flowCtx());
        render();
        try {
            const result = await Promise.all(urls.map(url => apiGet(url)));
            if (my !== seq)
                return;
            cache.set(slot, { key, result, time: Date.now() });
            applyResult(result);
        }
        catch {
            if (my !== seq)
                return;
            cache.delete(slot);
            applyResult([]);
            error = true;
        }
        busy = false;
        pane.setAttribute('aria-busy', 'false');
        host.classList.remove('busy');
        if (!cached || error || JSON.stringify(cached) !== JSON.stringify(cache.get(slot).result))
            render();
    }
    function calendarHTML() {
        const WEEKS = host.clientWidth && host.clientWidth < 600 ? 13 : 26;
        const vals = ui.mode === 'ml' ? mlCalendar() : data.calendar.work || [];
        const end = diff(data.date, data.today) < -(WEEKS * 7 - 7) ? data.date : data.today;
        const first = shift(end, -(weekday(end) + (WEEKS - 1) * 7));
        const at = (d) => vals[diff(d, data.start)] || 0;
        const days = Array.from({ length: diff(end, first) + 1 }, (_, i) => shift(first, i));
        const max = Math.max(1, ...days.map(at));
        const from = periodStart();
        const months = [];
        for (let w = 0; w < WEEKS; w++) {
            const d = shift(first, w * 7), prev = w ? shift(first, w * 7 - 7) : null;
            months.push(!prev || d.slice(5, 7) !== prev.slice(5, 7) ? `<span style="grid-column:${w + 1}">${esc(human(d, { month: 'short' }).replace('.', ''))}</span>` : '');
        }
        const cells = days.map((d) => {
            const n = at(d), off = d < data.start;
            const cls = ['st-tm-day', n ? 'h' : '', d === data.date ? 'sel' : d >= from && d <= data.date && ui.period !== 'day' ? 'rg' : '', d === data.today ? 'today' : ''].filter(Boolean).join(' ');
            return `<button type="button" class="${cls}" data-st-tm-day="${d}" style="--o:${n ? (0.18 + (n / max) * 0.82).toFixed(2) : 0}" title="${esc(human(d))}: ${fmtInt(n)}"
        aria-label="${esc(human(d))}, ${fmtInt(n)}" aria-pressed="${d === data.date}"${off ? ' disabled' : ''}></button>`;
        });
        const best = days.reduce((b, d) => (at(d) > at(b) ? d : b), days[0]);
        return `<div class="st-tm-cal-wrap"><div class="st-tm-dow">${[0, 2, 4].map((i) => `<span style="grid-row:${i + 2}">${esc(new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(getFormatLocale(), { weekday: 'short', timeZone: 'UTC' }))}</span>`).join('')}</div>
        <div class="st-tm-cal"><div class="st-tm-mo" style="grid-template-columns:repeat(${WEEKS},1fr)">${months.join('')}</div><div class="st-tm-grid${revealed ? ' shown' : ''}">${cells.join('')}</div></div></div>
      <div class="st-cal-leg"><span class="st-tm-scale">${esc(T('less'))}${[0.06, 0.3, 0.55, 0.8, 1].map((o) => `<i style="opacity:${o}"></i>`).join('')}${esc(T('more'))}</span>
        <span>${at(best) ? esc(T('best', { date: human(best), n: fmtInt(at(best)) })) : ''}</span></div>`;
    }
    function stageHTML() {
        const rows = data.ml || [];
        const sum = (k) => rows.reduce((a, r) => a + (r[k] || 0), 0);
        const ml = mlCalendar();
        const last = [];
        for (let d = data.date; d >= data.start && last.length < 5; d = shift(d, -1))
            if (weekday(d) < 5)
                last.push(ml[diff(d, data.start)] || 0);
        const pace = last.length ? last.reduce((a, n) => a + n, 0) / last.length : 0;
        const stale = data.snap && data.snap < data.date;
        return `<section class="st-tm-stage">
      <div class="st-tm-sec"><span class="st-tm-step">1</span><h3>${esc(T('pp.stage'))}</h3>
        <span class="st-sub">${esc(T('pace', { n: fmtInt(Math.round(pace)) }))} · ${esc(T('mx.metric.cert'))} · ${fmtInt(sum('certified'))}</span>
        ${stale ? `<small class="st-tm-note">${esc(T('noteStale', { date: human(data.snap) }))}</small>` : ''}</div>
      <div class="st-fl" data-st-fl>${flow.html()}</div>
    </section>`;
    }
    function rangeBtnHTML() {
        const r = range(), today = data.today;
        const text = !ui.range ? T('pp.daysOff') : r.from === r.to ? dayLabel(r.from, today) : `${human(r.from)} — ${human(r.to)}`;
        return `<div class="st-tm-date st-tm-range">
      <button type="button" class="st-tm-dbtn" data-st-tm-rpick aria-haspopup="dialog" aria-expanded="${!!rangeMonth}" title="${esc(T('rangeTitle'))}"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="2"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"/></svg>${esc(T('days'))}: ${esc(text)}</button>
      ${rangeMonth ? rangePickHTML() : ''}</div>`;
    }
    function rangePickHTML() {
        const vals = mlCalendar();
        const r = range(), lo = rangeAnchor || r.from, hi = rangeAnchor || r.to;
        const y = +rangeMonth.slice(0, 4), m = +rangeMonth.slice(5, 7);
        const first = `${rangeMonth}-01`, len = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const days = Array.from({ length: len }, (_, i) => shift(first, i));
        const at = (d) => (d >= data.start && d <= data.today ? vals[diff(d, data.start)] || 0 : 0);
        const max = Math.max(1, ...days.map(at));
        const prev = shift(first, -1), next = shift(first, len);
        const dow = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(getFormatLocale(), { weekday: 'short', timeZone: 'UTC' }));
        const quick = [['today', data.today, data.today], ['yesterday', shift(data.today, -1), shift(data.today, -1)], ['period.week', shift(data.today, -6), data.today]];
        return `<div class="st-tm-pick st-tm-rpick" role="dialog" aria-label="${esc(T('rangeTitle'))}">
      <div class="st-tm-pick-h"><button type="button" class="st-tm-nav" data-st-tm-rmonth="${prev.slice(0, 7)}" ${prev < data.start ? 'disabled' : ''} aria-label="${esc(T('prevMonth'))}">‹</button>
        <b>${esc(new Date(ms(first)).toLocaleDateString(getFormatLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }))}</b>
        <button type="button" class="st-tm-nav" data-st-tm-rmonth="${next.slice(0, 7)}" ${next > data.today ? 'disabled' : ''} aria-label="${esc(T('nextMonth'))}">›</button></div>
      <div class="st-tm-pick-g">${dow.map((d) => `<span>${esc(d)}</span>`).join('')}${'<i></i>'.repeat(weekday(first))}${days.map((d) => {
            const n = at(d), o = n ? 0.15 + (n / max) * 0.85 : 0, ok = d >= data.start && d <= data.today;
            const inside = d >= lo && d <= hi, end = d === lo || d === hi;
            return `<button type="button" data-st-tm-rday="${d}" style="--o:${o.toFixed(2)}" class="${o > 0.55 ? 'hi' : ''}${end ? ' on' : inside ? ' rng' : ''}${d === data.today ? ' today' : ''}" ${ok ? '' : 'disabled'} title="${ok ? fmtInt(n) : ''}">${+d.slice(8)}</button>`;
        }).join('')}</div>
      <div class="st-tm-pick-f"><span>${esc(T(rangeAnchor ? 'rangeEnd' : 'rangeHint', { n: DAY_MAX }))}</span></div>
      <div class="st-tm-pick-f st-tm-rquick">${quick.map(([k, f, to]) => `<button type="button" class="btn btn-ghost btn-sm" data-st-tm-rquick="${f}|${to}">${esc(T(k))}</button>`).join('')}
        ${ui.range ? `<button type="button" class="btn btn-ghost btn-sm" data-st-tm-rquick="-">${esc(T('pp.noDays'))}</button>` : ''}</div>
    </div>`;
    }
    function pickerHTML() {
        const vals = ui.mode === 'ml' ? mlCalendar() : data.calendar.work || [];
        const y = +pickerMonth.slice(0, 4), m = +pickerMonth.slice(5, 7);
        const first = `${pickerMonth}-01`, len = new Date(Date.UTC(y, m, 0)).getUTCDate();
        const days = Array.from({ length: len }, (_, i) => shift(first, i));
        const at = (d) => (d >= data.start && d <= data.today ? vals[diff(d, data.start)] || 0 : 0);
        const max = Math.max(1, ...days.map(at));
        const prev = shift(first, -1), next = shift(first, len);
        const dow = Array.from({ length: 7 }, (_, i) => new Date(Date.UTC(2024, 0, 1 + i)).toLocaleDateString(getFormatLocale(), { weekday: 'short', timeZone: 'UTC' }));
        return `<div class="st-tm-pick" role="dialog" aria-label="${esc(T('pick'))}">
      <div class="st-tm-pick-h"><button type="button" class="st-tm-nav" data-st-tm-month="${prev.slice(0, 7)}" ${prev < data.start ? 'disabled' : ''} aria-label="${esc(T('prevMonth'))}">‹</button>
        <b>${esc(new Date(ms(first)).toLocaleDateString(getFormatLocale(), { month: 'long', year: 'numeric', timeZone: 'UTC' }))}</b>
        <button type="button" class="st-tm-nav" data-st-tm-month="${next.slice(0, 7)}" ${next > data.today ? 'disabled' : ''} aria-label="${esc(T('nextMonth'))}">›</button></div>
      <div class="st-tm-pick-g">${dow.map((d) => `<span>${esc(d)}</span>`).join('')}${'<i></i>'.repeat(weekday(first))}${days.map((d) => {
            const n = at(d), o = n ? 0.15 + (n / max) * 0.85 : 0, ok = d >= data.start && d <= data.today;
            return `<button type="button" data-st-tm-day="${d}" style="--o:${o.toFixed(2)}" class="${o > 0.55 ? 'hi' : ''}${d === data.date && ui.period !== 'all' ? ' on' : ''}${d === data.today ? ' today' : ''}" ${ok ? '' : 'disabled'} title="${ok ? fmtInt(n) : ''}">${+d.slice(8)}</button>`;
        }).join('')}</div>
      <div class="st-tm-quick">${PERIODS.map(p => periodButton(p)).join('')}</div>
      <div class="st-tm-pick-f">${esc(T(ui.mode === 'ml' ? 'pickHintMl' : 'pickHint'))}</div>
    </div>`;
    }
    function mergeKinds(a, b) {
        const out = {};
        [...new Set([...Object.keys(a), ...Object.keys(b)])].forEach((k) => {
            const x = a[k] || {}, y = b[k] || {};
            out[k] = Object.fromEntries([...new Set([...Object.keys(x), ...Object.keys(y)])].map((f) => [f, (x[f] || 0) + (y[f] || 0)]));
        });
        return out;
    }
    function kindChipsHTML() {
        const all = split() && dataOp ? mergeKinds(data.kinds || {}, dataOp.kinds || {}) : data.kinds || {};
        const n = (k) => (all[k] ? all[k].held : 0);
        const shown = (KINDS[ui.cat] || []).filter((k) => k === 'vehicle' || k === ui.kind || n(k) || all[k]?.moved || all[k]?.oi || all[k]?.cert);
        if (!shown.length)
            return '';
        const chip = (k, label, count) => `<button type="button" class="st-by-chip" data-st-tm-kind="${k || '-'}" aria-pressed="${k === ui.kind}">${esc(label)}${count == null ? '' : `<b>${fmtInt(count)}</b>`}</button>`;
        return `<div class="st-by-chips" role="group" aria-label="${esc(T('ok.label'))}">${chip('', T('ok.all'), shown.reduce((a, k) => a + n(k), 0))}${shown.map((k) => chip(k, k === 'vehicle' ? t('pages.dist.cat.vehicle') : T('ok.' + k), n(k))).join('')}</div>`;
    }
    const modes = [['work', T('mode.work')], ['ml', T('mode.ml')]];
    if (showDistribution)
        modes.push(['dist', t('shell.distribution')]);
    const seg = (attr, list, cur, label) => `<div class="st-ld-seg st-tm-seg" role="group" aria-label="${esc(label)}">${list.map(([k, l]) => `<button type="button" ${attr}="${k}" aria-pressed="${k === cur}">${esc(l)}</button>`).join('')}</div>`;
    function periodButton(p) {
        const active = ui.period === p && data.date === data.today;
        return `<button type="button" data-st-tm-period="${p}" aria-pressed="${active}">${esc(T(p === 'day' ? 'today' : 'period.' + p))}</button>`;
    }
    function periodLabel(full = false) {
        const options = full ? { day: 'numeric', month: 'long', year: 'numeric' }
            : { day: 'numeric', month: 'short' };
        if (ui.period === 'all' && !full)
            return T('period.entire');
        if (ui.period === 'day')
            return full ? human(data.date, options) : human(data.date);
        return `${human(data.from, options)} – ${human(data.date, options)}`;
    }
    const modeButtons = () => seg('data-st-tm-mode', modes, ui.mode, T('mode.label'));
    const retry = () => `<p class="st-sub">${esc(t('pages.stats.error'))}</p><button type="button" class="btn" data-st-tm-retry>${esc(t('pages.stats.retry'))}</button>`;
    host.innerHTML = `<div class="st-tm-primary">
    <h3>${esc(T('title'))}</h3>${modeButtons()}
    <button type="button" data-tm-help aria-expanded="false"><i aria-hidden="true">i</i>${esc(T('summary.help'))}</button>
    </div><aside class="st-team-info" hidden></aside><div class="st-team-pane"></div>`;
    const pane = $('.st-team-pane');
    function updateNav() {
        host.querySelectorAll('[data-st-tm-mode]').forEach(btn => {
            btn.setAttribute('aria-pressed', String(btn.dataset.stTmMode === ui.mode));
        });
        $('[data-tm-help]').setAttribute('aria-expanded', String(help));
        const info = $('.st-team-info');
        info.hidden = !help;
        info.textContent = help ? T('summary.help.' + ui.mode) : '';
    }
    function renderAssignments() {
        pane.innerHTML = `<div class="st-tm-head st-tm-filters">
      <div class="st-tm-ctl">
        ${seg('data-st-tm-cat', CATEGORIES.map(k => [k, k === 'estate' ? T('cat.estate') : t('pages.dist.cat.vehicle')]), assignment.category, T('cat.label'))}
        ${seg('data-st-tm-team', TEAMS.map(k => [k, T('team.' + k)]), assignment.who, T('team.label'))}
      </div><span class="st-sub">${esc(T('dist.sub'))}</span>
    </div>
    ${assignmentChips(assignment, stock)}
    <div class="st-sm-sum">${assignmentZones(assignment, stock)}</div>
    ${assigned.html()}`;
        assigned.bind();
    }
    const viewButtons = () => seg('data-st-tm-brief', [['1', T('sm.brief')], ['0', T('sm.full')], ['analysis', T('summary.analysis')]], analytics ? 'analysis' : ui.brief ? '1' : '0', T('sm.view'));
    function mlSection() {
        const rows = split() ? [...data.ml, ...dataOp.ml] : data.ml;
        const queue = split() ? { cod: queueCount(data), op: queueCount(dataOp) } : data.queue;
        const zones = mlZones(rows, queue, ui.team, ui.cat, periodLabel(), human(data.snap || data.date));
        return `${kindChipsHTML()}<div class="st-sm-sum">${zones}</div>
      ${employeeTable() ? table().html(viewButtons()) : `<div class="st-tm-sec st-team-view"><h3>${esc(T('summary.staff'))}</h3>${viewButtons()}</div>` + stageHTML() + people.html()}`;
    }
    function queueCount(result) {
        return result.ml.reduce((n, r) => n + (r.held_left || 0), 0);
    }
    function workSection() {
        return `<div class="st-sm-sum">${workZones(data.work, periodLabel())}</div>
      ${showCalendar ? `<div class="st-tm-left">${calendarHTML()}</div>` : ''}
      ${work.html(`<button class="btn btn-sm btn-ghost" type="button" data-tm-calendar aria-expanded="${showCalendar}">${esc(T('summary.calendar'))}</button>`)}`;
    }
    function render() {
        if (error) {
            pane.innerHTML = retry();
            return;
        }
        if (!(ui.mode === 'dist' ? stock : data)) {
            pane.innerHTML = '<div class="st-tm-wait"></div>';
            return;
        }
        if (ui.mode === 'dist')
            return renderAssignments();
        const ml = ui.mode === 'ml';
        const allTime = ui.period === 'all';
        pane.innerHTML = `<div class="st-tm-head st-tm-filters">
        ${ml ? `<div class="st-tm-ctl">
          ${seg('data-st-tm-cat', CATS.map(c => [c, T('cat.' + c)]), ui.cat, T('cat.label'))}
          ${seg('data-st-tm-team', ['both', ...TEAMS].map(k => [k, T('team.' + k)]), ui.team, T('team.label'))}
        </div>` : `<span class="st-sub">${esc(T('summary.workTotal', { n: fmtInt(data.work.reduce((n, r) => n + r.total, 0)) }))}</span>`}
          <div class="st-tm-period">
          <div class="st-ld-seg st-tm-seg" role="group" aria-label="${esc(T('period.label'))}">${periodButton('day')}${periodButton('week')}${periodButton('all')}</div>
          <div class="st-tm-date">
            <button type="button" class="st-tm-nav" data-st-tm-step="-1" ${allTime || data.date <= data.start ? 'disabled' : ''} aria-label="${esc(T('prevDay'))}">‹</button>
            <button type="button" class="st-tm-dbtn" data-st-tm-pick title="${esc(periodLabel(true))}" aria-haspopup="dialog" aria-expanded="${!!pickerMonth}"><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="2" y="3" width="12" height="11" rx="2"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3"/></svg>${esc(periodLabel())}</button>
            <button type="button" class="st-tm-nav" data-st-tm-step="1" ${allTime || data.date >= data.today ? 'disabled' : ''} aria-label="${esc(T('nextDay'))}">›</button>
            ${pickerMonth ? pickerHTML() : ''}
          </div></div>
      </div>
      ${ml ? mlSection() : workSection()}`;
        if (employeeTable())
            table().bind();
        else if (ml)
            people.bind();
        else
            work.bind();
        reveal();
    }
    function reveal() {
        const grid = $('.st-tm-grid');
        if (!grid || revealed)
            return;
        revealed = true;
        [...grid.children].forEach((c, k) => { c.style.transitionDelay = `${200 + k * 3}ms`; });
        requestAnimationFrame(() => {
            grid.classList.add('shown');
            motion.later(() => [...grid.children].forEach((c) => { c.style.transitionDelay = ''; }), 1400);
        });
    }
    function setDate(d, period = 'day') {
        pickerMonth = null;
        ui.period = period;
        if (period === 'all')
            ui.range = null;
        persist();
        ui.date = d >= data.today ? null : d;
        ui.page = 1;
        load();
    }
    function exportFile(anchor, { key, title: head, columns, rows: all, text, grouped = false, team = ui.team, period = ui.period }) {
        const r = range();
        const path = '/stats/team/export?' + listQuery({
            filter: teamFilter(ui.cat, ui.kind, team),
            extra: { period, date: data.date, days_from: r.from, days_to: r.to, grouped: grouped ? 'true' : '' },
        });
        const title = head(periodLabel(true)) + (ui.cat ? ' · ' + T('cat.' + ui.cat) : '')
            + (ui.kind ? ' · ' + T('ok.' + ui.kind) : '') + (!employeeTable() ? ' · ' + T('team.' + team) : '');
        downloadTable(anchor, { key, title, columns, rows: all, text, path });
    }
    function exportAssignments(anchor, { key, columns, rows }) {
        const path = '/distribution/export?' + assignmentQuery(assignment);
        const extra = { ids: rows.map(r => r.id), labels: { total: T('sm.total.' + assignment.who) } };
        downloadTable(anchor, { key, title: assignmentTitle(assignment), columns, rows, path, extra });
    }
    function downloadTable(anchor, { key, title, columns, rows: all, text, path, extra = {} }) {
        openExportDialog({
            anchor, storeKey: key, title, columns, screen: columns.map((c) => c.key),
            counts: { all: all.length },
            text,
            loadSample: () => csvSample(apiPostText, parseCsv, path, { ...extra, title }, columns),
            onExport: async (req) => {
                try {
                    const { rows } = await apiDownload(path, { ...extra, format: req.format, title, columns: req.columns, look: req.look, options: req.options, pdf: req.pdf });
                    toast(`${t('pages.rows.exported')} ${rows ?? ''}`, 'ok');
                    return rows;
                }
                catch (e) {
                    showFailure(e, { title: t('pages.export.failed') });
                    throw e;
                }
            },
        });
    }
    host.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || b.disabled)
            return;
        if ('tmHelp' in b.dataset) {
            help = !help;
            return updateNav();
        }
        if ('tmCalendar' in b.dataset) {
            showCalendar = !showCalendar;
            return render();
        }
        if (b.dataset.stTmMode) {
            if (b.dataset.stTmMode === ui.mode)
                return;
            if (!modes.some(([key]) => key === b.dataset.stTmMode))
                return;
            ui.mode = b.dataset.stTmMode;
            pickerMonth = rangeMonth = rangeAnchor = null;
            persist();
            return load();
        }
        if ('stTmRetry' in b.dataset)
            return load();
        if (!host.contains(b))
            return;
        if (ui.mode === 'dist') {
            const { stTmCat: cat, stTmTeam: team, assignmentStatus: status } = b.dataset;
            if (CATEGORIES.includes(cat) && assignment.category !== cat) {
                assignment.category = cat;
                assignment.status = initialStatus(cat);
            }
            else if (TEAMS.includes(team))
                assignment.who = team;
            else if (status === 'all' || workStatuses(assignment.category).includes(Number(status)))
                assignment.status = status === 'all' ? 'all' : Number(status);
            else
                return;
            assigned.reset();
            persist();
            return load();
        }
        if (ui.mode === 'ml' && !employeeTable() && people.click(b))
            return;
        if (b.dataset.stTmKind) {
            ui.kind = b.dataset.stTmKind === '-' ? '' : b.dataset.stTmKind;
            ui.page = 1;
            people.reset();
            persist();
            return load();
        }
        if (b.dataset.stTmBrief) {
            const previous = analytics;
            analytics = b.dataset.stTmBrief === 'analysis';
            if (!analytics)
                ui.brief = b.dataset.stTmBrief === '1';
            persist();
            return previous === analytics ? render() : load();
        }
        if (b.dataset.stTmTeam) {
            ui.team = b.dataset.stTmTeam;
            ui.page = 1;
            people.reset();
            persist();
            return load();
        }
        if (b.dataset.stTmGrouped) {
            ui.grouped = b.dataset.stTmGrouped === '1';
            ui.page = 1;
            persist();
            return render();
        }
        if (b.dataset.stTmCat) {
            ui.cat = b.dataset.stTmCat;
            if (!kindFits(ui.kind))
                ui.kind = '';
            ui.page = 1;
            people.reset();
            persist();
            return load();
        }
        if (PERIODS.includes(b.dataset.stTmPeriod))
            return setDate(data.today, b.dataset.stTmPeriod);
        if (b.dataset.stTmDay)
            return setDate(b.dataset.stTmDay);
        if (b.dataset.stTmStep)
            return setDate(shift(data.date, +b.dataset.stTmStep), ui.period);
        if (b.dataset.stTmMonth) {
            pickerMonth = b.dataset.stTmMonth;
            return render();
        }
        if ('stTmPick' in b.dataset) {
            pickerMonth = pickerMonth ? null : data.date.slice(0, 7);
            return render();
        }
        if ('stTmRpick' in b.dataset) {
            rangeMonth = rangeMonth ? null : range().to.slice(0, 7);
            rangeAnchor = null;
            return render();
        }
        if (b.dataset.stTmRmonth) {
            rangeMonth = b.dataset.stTmRmonth;
            return render();
        }
        if (b.dataset.stTmRday) {
            const d = b.dataset.stTmRday;
            if (!rangeAnchor) {
                rangeAnchor = d;
                return render();
            }
            let [from, to] = rangeAnchor <= d ? [rangeAnchor, d] : [d, rangeAnchor];
            if (diff(to, from) >= DAY_MAX)
                from = shift(to, -(DAY_MAX - 1));
            rangeAnchor = null;
            rangeMonth = null;
            return setRange({ from, to });
        }
        if (b.dataset.stTmRquick) {
            const [from, to] = b.dataset.stTmRquick.split('|');
            rangeAnchor = null;
            rangeMonth = null;
            return setRange(from === '-' ? null : { from, to });
        }
        if ('ddToggle' in b.dataset && b.closest('[data-st-pp-cols], .st-tm-dd')) {
            e.stopPropagation();
            const dd = b.closest('.dd');
            const was = dd.classList.contains('open');
            document.querySelectorAll('.dd.open').forEach((x) => x.classList.remove('open'));
            if (!was)
                dd.classList.add('open');
            return;
        }
    });
    const outside = (e) => {
        if (!host.isConnected)
            return document.removeEventListener('pointerdown', outside, true);
        if (pickerMonth && !e.target.closest('.st-tm-head .st-tm-date')) {
            pickerMonth = null;
            $('.st-tm-head .st-tm-pick')?.remove();
            $('[data-st-tm-pick]')?.setAttribute('aria-expanded', 'false');
        }
        if (rangeMonth && !e.target.closest('.st-tm-range')) {
            rangeMonth = rangeAnchor = null;
            $('.st-tm-rpick')?.remove();
            $('[data-st-tm-rpick]')?.setAttribute('aria-expanded', 'false');
        }
    };
    document.addEventListener('pointerdown', outside, true);
    host.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && pickerMonth) {
            pickerMonth = null;
            render();
            $('[data-st-tm-pick]')?.focus();
        }
        if (e.key === 'Escape' && rangeMonth) {
            rangeMonth = null;
            rangeAnchor = null;
            render();
            $('[data-st-tm-rpick]')?.focus();
        }
    });
    load();
    return { reload: () => (busy ? null : load()) };
}
