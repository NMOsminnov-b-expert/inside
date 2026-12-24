import { actionSheet } from '../../kernel/dialog.js';
import { dateFieldHTML } from '../../kernel/dateField.js';
import { saveHotkeyAttrs } from '../../kernel/saveHotkey.js';
import { apiDelete, apiGet, apiPost, apiPut } from '../../kernel/api.js';
import { esc } from '../../kernel/dom.js';
import { go, COST_DICT_HREF, MENU_HREF, UPVS_HREF } from '../../kernel/router.js';
import { toast } from '../../kernel/toast.js';
import { confirmDialog } from '../../kernel/dialog.js';
import { showFailure } from '../../kernel/failure.js';
import { setLeaveGuard } from '../../kernel/leaveGuard.js';
import { isAdmin } from '../../kernel/session.js';
import { setCrumbs } from '../../shell/shellStore.js';
import { getFormatLocale, pageText, t } from '../../localization/index.js';
import { inputValue, parseInput, pocketStep, previewCalc, roundTo, roundingOf, sameDay, toPct, fromPct } from './costMath.js';
import { getType } from '../../kernel/registry.js';
import { MARKET_TABS, bindMarketDict, createMarketDraft, marketDictHTML } from './cmpDictView.js';
import { loadCmpDict } from './cmpDict.js';
const APPROACHES = ['cost', 'market', 'income'];
const APPROACH_STATE = { cost: 'live', market: 'demo', income: 'off' };
const GROUPS = ['invest', 'fx', 'scale', 'upvs'];
const PARAMS = {
    LoanRate: { group: 'invest', field: 'loan_rate', pct: true },
    LoanShare: { group: 'invest', field: 'loan_share', pct: true },
    Profit: { group: 'invest', field: 'profit', pct: true },
    BuildYears: { group: 'invest', field: 'build_years', unit: 'years' },
    UsdRate: { group: 'fx', field: 'usd_rate', unit: 'som' },
    EurRate: { group: 'fx', field: null, unit: 'som' },
    RubRate: { group: 'fx', field: null, unit: 'som' },
};
const PARAM_CODES = Object.keys(PARAMS);
const FIELD = { LoanRate: 'loan_rate', LoanShare: 'loan_share', Profit: 'profit', BuildYears: 'build_years', UsdRate: 'usd_rate', EurRate: 'eur_rate', RubRate: 'rub_rate' };
const paramLabel = (code) => t('cost.f.' + FIELD[code]);
const KINDS = ['civil', 'house', 'apartment', 'land', 'equipment', 'vehicle'];
const APPLY = {
    cost: ['yes', 'yes', 'no', 'no', 'no', 'no'],
    market: ['yes', 'yes', 'yes', 'yes', 'demo', 'demo'],
    income: ['demo', 'no', 'no', 'demo', 'no', 'no'],
};
export const REFRESH_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7"/></svg>';
const CHEV = '<svg class="ap-go" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
const today = () => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const tomorrow = () => { const d = new Date(Date.now() + 864e5); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
function dateText(iso) {
    const d = sameDay(iso);
    if (!d)
        return '—';
    const [y, m, day] = d.split('-').map(Number);
    return new Date(y, m - 1, day).toLocaleDateString(getFormatLocale());
}
const money = (v) => (v == null || !Number.isFinite(Number(v)) ? '—' : Math.round(Number(v)).toLocaleString(getFormatLocale()));
const unitText = (code) => (PARAMS[code].unit ? ' ' + t('ap.unit.' + PARAMS[code].unit) : '');
const paramValueText = (code, v) => (v == null ? '—' : PARAMS[code].pct ? `${inputValue(toPct(Number(v)), 3)} %` : inputValue(Number(v), 4) + unitText(code));
const editionsOf = (rows, code) => rows.filter((p) => p.code === code)
    .sort((a, b) => sameDay(a.valid_from).localeCompare(sameDay(b.valid_from)) || String(a.created).localeCompare(String(b.created)));
const editionAt = (rows, code, date) => editionsOf(rows, code).filter((p) => sameDay(p.valid_from) <= date).at(-1) || null;
function windowOf() {
    const d = new Date();
    const from = new Date(d.getFullYear(), d.getMonth() - 3, 1), to = new Date(d.getFullYear(), d.getMonth() + 3, 0);
    const iso = (x) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-01`;
    const months = [];
    for (let m = new Date(from); m <= to; m.setMonth(m.getMonth() + 1))
        months.push(iso(m));
    return { from: Date.parse(iso(from)), to: to.getTime(), months };
}
export function mountCostDict(host) {
    const scope = host.scope;
    let route = host.route;
    let dead = false;
    const ui = {
        approach: 'cost', group: 'invest', asof: today(),
        params: null, paramsError: null,
        usage: null, example: null,
        scale: null, scaleError: null, scaleDraft: null, scaleDirty: false,
        draft: null,
        busy: false, nbkrBusy: false, auditOpen: false,
        mtab: 'corrections', market: createMarketDraft(),
    };
    const drawer = document.createElement('aside');
    drawer.className = 'ap-drawer';
    drawer.setAttribute('role', 'dialog');
    drawer.setAttribute('aria-labelledby', 'apDrTitle');
    const scrim = document.createElement('div');
    scrim.className = 'ap-scrim';
    document.body.append(scrim, drawer);
    const offGuard = setLeaveGuard({
        dirty: () => ui.scaleDirty,
        ask: () => confirmDialog({ title: t('cost.leave.title'), text: t('cost.leave.text'), okLabel: t('cost.leave.ok'), danger: true }),
        discard: () => { ui.scaleDirty = false; },
    });
    async function loadParams() {
        ui.paramsError = null;
        try {
            const body = await apiGet('/cost/parameters');
            ui.params = Array.isArray(body) ? body : (body && body.items) || [];
        }
        catch (e) {
            ui.paramsError = e;
            ui.params = [];
        }
        if (!dead)
            render();
    }
    async function loadUsage() {
        try {
            ui.usage = await apiGet('/cost/parameters/usage');
            const samples = ui.usage?.samples || [];
            if (!samples.some((s) => s.id === ui.example))
                ui.example = samples[0]?.id ?? null;
        }
        catch {
            ui.usage = { total: 0, fixed: 0, parameters: [], samples: [], failed: true };
        }
        if (!dead)
            render();
    }
    async function loadScale() {
        ui.scaleError = null;
        try {
            ui.scale = await apiGet('/cost/wear-scale');
        }
        catch (e) {
            ui.scaleError = e;
            ui.scale = null;
        }
        const pockets = ui.scale && ui.scale.pockets && ui.scale.pockets.length
            ? ui.scale.pockets
            : [1, 2, 3, 4].map((pocket) => ({ pocket, wear_from: null, wear_to: null, repair_from: null, repair_to: null }));
        ui.scaleDraft = { valid_from: today(), pockets: pockets.map((p) => ({ ...p })) };
        ui.scaleDirty = false;
        if (!dead)
            render();
    }
    function applyRoute(r) {
        route = r;
        const q = (r && r.query) || {};
        ui.approach = APPROACHES.includes(q.approach) ? q.approach : 'cost';
        ui.group = GROUPS.includes(q.group) ? q.group : q.tab === 'scale' ? 'scale' : 'invest';
        ui.mtab = MARKET_TABS.includes(q.tab) ? q.tab : 'corrections';
        if (ui.draft && (ui.approach !== 'cost' || PARAMS[ui.draft.code].group !== ui.group)) {
            ui.draft = null;
            drawer.classList.remove('on');
            scrim.classList.remove('on');
            document.body.classList.remove('ap-dr-open');
        }
        if (!isAdmin()) {
            render();
            return;
        }
        if (ui.approach === 'market' && !ui.cmpLoaded) {
            loadCmpDict().then(() => { ui.cmpLoaded = true; ui.cmpError = null; if (!dead)
                render(); })
                .catch((e) => { ui.cmpError = e; if (!dead)
                render(); });
        }
        if (ui.approach === 'cost') {
            if (!ui.params)
                loadParams();
            if (!ui.usage)
                loadUsage();
            if (!ui.scaleDraft)
                loadScale();
        }
        render();
    }
    const samples = () => ui.usage?.samples || [];
    const exampleCalc = () => samples().find((s) => s.id === ui.example) || null;
    const usageOf = (code) => ui.usage?.parameters?.find((p) => p.code === code) || null;
    function flagsOf(code) {
        const eds = editionsOf(ui.params, code), cur = editionAt(ui.params, code, ui.asof), fl = [];
        if (cur && !cur.source) {
            const replaced = eds.some((e) => e !== cur && e.source && sameDay(e.valid_from) < sameDay(cur.valid_from));
            fl.push(replaced ? ['bad', t('ap.flag.noSource')] : ['gray', t('ap.flag.noSourceSeed')]);
        }
        const fut = eds.filter((e) => sameDay(e.valid_from) > today());
        if (fut.length)
            fl.push(['warn', t('ap.flag.future', { n: fut.length })]);
        if (!cur)
            fl.push(['warn', t('ap.flag.none')]);
        return fl;
    }
    function auditItems() {
        const out = [], gaps = new Map();
        const now = today();
        PARAM_CODES.forEach((code) => {
            const eds = editionsOf(ui.params, code), cur = editionAt(ui.params, code, now);
            if (cur && !cur.source && eds.some((e) => e !== cur && e.source && sameDay(e.valid_from) < sameDay(cur.valid_from))) {
                const prev = eds.filter((e) => e.source && sameDay(e.valid_from) < sameDay(cur.valid_from)).at(-1);
                out.push(['hi', t('ap.audit.noSource', { name: paramLabel(code), value: paramValueText(code, cur.value), date: dateText(cur.valid_from) }),
                    t('ap.audit.noSourceText', { prev: paramValueText(code, prev.value), source: prev.source, n: cur.calcs ?? 0 }), code]);
            }
            const far = eds.filter((e) => sameDay(e.valid_from) > now && Number(sameDay(e.valid_from).slice(0, 4)) > new Date().getFullYear() + 1);
            if (far.length)
                out.push(['md', t('ap.audit.far', { name: paramLabel(code), n: far.length, year: sameDay(far[0].valid_from).slice(0, 4) }),
                    t('ap.audit.farText', { sources: far.map((e) => e.source || '—').join(', ') }), code]);
            const first = eds[0], early = samples().filter((s) => first && sameDay(s.valuation_date) < sameDay(first.valid_from));
            if (first && early.length) {
                const key = sameDay(first.valid_from) + '/' + early.length;
                const g = gaps.get(key) || { date: first.valid_from, n: early.length, codes: [] };
                g.codes.push(code);
                gaps.set(key, g);
            }
        });
        gaps.forEach((g) => out.push(['md', t('ap.audit.gap', { name: g.codes.map(paramLabel).join(', '), date: dateText(g.date) }), t('ap.audit.gapText', { n: g.n }), g.codes[0]]));
        (ui.usage?.parameters || []).forEach((u) => {
            const total = u.on_reference + u.manual;
            if (total && u.manual / total >= 0.5)
                out.push(['lo', t('ap.audit.manual', { name: paramLabel(u.code), n: u.manual, total }), t('ap.audit.manualText'), u.code]);
        });
        return out;
    }
    function stateBox(title, text, action = '') {
        return `<div class="card va-state"><b>${esc(title)}</b>${text ? `<div class="muted">${esc(text)}</div>` : ''}${action}</div>`;
    }
    function segHTML() {
        if (scope.root.closest('.mshell'))
            return `<button type="button" class="ap-phone btn" data-approach-pick aria-haspopup="dialog">${pageText('cost.approach.' + ui.approach)} ▾</button>`;
        return `<div class="ap-seg" role="tablist" aria-label="${pageText('shell.approaches')}"><i class="ap-knob" aria-hidden="true"></i>${APPROACHES.map((a) => `<button type="button" role="tab" data-approach="${a}" aria-selected="${a === ui.approach}"${a === ui.approach ? ' class="on"' : ''}>
      <i class="ap-dot ap-dot-${APPROACH_STATE[a]}" aria-hidden="true"></i>${pageText('cost.approach.' + a)}</button>`).join('')}</div>`;
    }
    function asofHTML() {
        if (ui.approach !== 'cost')
            return scope.root.closest('.mshell')
                ? `<div class="ap-asof"><span>${pageText('ap.asof')}</span><b>${esc(dateText(ui.asof))}</b></div>` : '';
        const dates = [...new Set(samples().map((s) => sameDay(s.valuation_date)))].sort().reverse();
        return `<label class="ap-asof"><span>${pageText('ap.asof')}</span><select class="select" data-asof>
      <option value="${today()}">${pageText('ap.asof.today', { date: dateText(today()) })}</option>
      ${dates.map((d) => `<option value="${d}"${d === ui.asof ? ' selected' : ''}>${pageText('ap.asof.valuation', { date: dateText(d) })}</option>`).join('')}</select></label>`;
    }
    function applyHTML() {
        const cell = (v, ap, i) => `<div class="ap-ac${ap === ui.approach ? ' on' : ''}"><span class="ap-${v}">${v === 'yes' ? '✓ ' : ''}${pageText(`ap.apply.${ap}.${KINDS[i]}`)}</span></div>`;
        const byUse = (other) => KINDS.map((k, i) => {
            const v = APPLY[ui.approach][i];
            if ((v === 'no') !== other)
                return '';
            return `<div class="ap-ph-r${other ? ' off' : ''}"><b>${pageText('ap.kind.' + k)}</b><span class="ap-${v}">${other ? pageText('ap.apply.none') : `${v === 'yes' ? '✓ ' : ''}${pageText(`ap.apply.${ui.approach}.${k}`)}`}</span></div>`;
        }).join('');
        const other = byUse(true);
        return `<section class="card ap-apply" aria-label="${pageText('ap.apply.title')}">
      <div class="ap-ah">${pageText('ap.apply.kind')}</div>${KINDS.map((k) => `<div class="ap-ah">${pageText('ap.kind.' + k)}</div>`).join('')}
      ${APPROACHES.map((ap) => `<div class="ap-ar${ap === ui.approach ? ' on' : ''}"><i class="ap-dot ap-dot-${APPROACH_STATE[ap]}" aria-hidden="true"></i>${pageText('cost.approach.' + ap)}</div>${APPLY[ap].map((v, i) => cell(v, ap, i)).join('')}`).join('')}
    </section>
    <section class="card ap-apply-ph" aria-label="${pageText('ap.apply.title')}"><div class="ap-gh">${pageText('ap.apply.where')}</div>
      ${byUse(false)}
      ${other ? `<details><summary>${pageText('mobile.ui.kinds')}</summary>${other}</details>` : ''}
    </section>`;
    }
    function auditHTML() {
        if (ui.approach !== 'cost' || !ui.params || ui.paramsError)
            return '';
        const items = auditItems();
        if (!items.length)
            return `<div class="ap-audit ap-audit-ok"><span class="ap-pill"><span class="ap-cnt ok">✓</span>${pageText('ap.audit.clean')}</span></div>`;
        return `<div class="ap-audit${ui.auditOpen ? ' open' : ''}" data-audit-box>
      <button type="button" class="ap-pill" data-audit aria-expanded="${ui.auditOpen}"><span class="ap-cnt">${items.length}</span>${pageText('ap.audit.title', { date: dateText(today()) })}
        <svg class="ap-chev" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></button>
      <div class="ap-audit-list" role="list">${items.map(([sev, title, text, code], i) => `<div class="ap-audit-it" role="listitem" style="--i:${i}">
        <span class="ap-sev ap-sev-${sev}" aria-hidden="true">${sev === 'hi' ? '!' : sev === 'md' ? '·' : 'i'}</span>
        <div><b>${esc(title)}</b><span class="muted">${esc(text)}</span></div>
        <button type="button" class="btn btn-ghost btn-sm" data-open="${code}">${pageText('ap.open')}</button></div>`).join('')}</div></div>`;
    }
    function methodsHTML() {
        if (ui.approach !== 'cost')
            return '';
        const count = { invest: 4, fx: 3, scale: 4, upvs: '↗' };
        return `<nav class="card ap-methods" aria-label="${pageText('ap.methods')}"><div class="ap-mh">${pageText('cost.approach.cost')} · ${pageText('ap.state.live')}</div>
      ${GROUPS.map((g) => `<button type="button" class="ap-m${ui.group === g ? ' on' : ''}" data-group="${g}">${pageText('ap.group.' + g)}<span>${count[g]}</span></button>`).join('')}
      <div class="ap-msrc">${pageText('ap.storage.cost')}</div></nav>`;
    }
    function timelineHTML(code) {
        const w = windowOf(), span = w.to - w.from, eds = editionsOf(ui.params, code), cur = editionAt(ui.params, code, ui.asof);
        const x = (iso) => ((Date.parse(sameDay(iso)) - w.from) / span) * 100;
        const inside = eds.filter((e) => x(e.valid_from) >= 0 && x(e.valid_from) <= 100);
        const before = eds.filter((e) => x(e.valid_from) < 0), after = eds.filter((e) => x(e.valid_from) > 100);
        const next = cur ? eds.find((e) => sameDay(e.valid_from) > sameDay(cur.valid_from)) : null;
        const curFrom = cur ? Math.max(0, x(cur.valid_from)) : 0, curTo = next ? Math.min(100, x(next.valid_from)) : 100;
        const dot = (e, left) => {
            const cls = e === cur ? (e.source ? 'cur' : 'bad') : sameDay(e.valid_from) > today() ? 'fut' : '';
            return `<i class="ap-ed ${cls}" style="left:${left}%" title="${esc(dateText(e.valid_from) + ' — ' + paramValueText(code, e.value))}"></i>`;
        };
        const asof = x(ui.asof);
        return `<div class="ap-tl" aria-hidden="true"><div class="ap-tl-ax"></div>
      ${cur && curTo > curFrom ? `<div class="ap-tl-cur" style="left:${curFrom}%;width:${curTo - curFrom}%"></div>` : ''}
      ${w.months.map((m) => `<span class="ap-tl-m" style="left:${x(m)}%">${esc(new Date(m).toLocaleDateString(getFormatLocale(), { month: 'short' }))}</span>`).join('')}
      ${before.length ? `<span class="ap-tl-edge">${pageText('ap.tl.since', { year: sameDay(before[0].valid_from).slice(0, 4) })}</span>${dot(before.at(-1), 0)}` : ''}
      ${after.length ? `<span class="ap-tl-edge r">${esc(sameDay(after[0].valid_from).slice(0, 4))} →</span>${dot(after[0], 100)}` : ''}
      ${inside.map((e) => dot(e, x(e.valid_from))).join('')}
      ${asof >= 0 && asof <= 100 ? `<i class="ap-tl-asof" style="left:${asof}%"></i>` : ''}</div>`;
    }
    function paramRowsHTML(codes) {
        return codes.map((code) => {
            const cur = editionAt(ui.params, code, ui.asof), u = usageOf(code), P = PARAMS[code];
            const flags = flagsOf(code).map(([k, txt]) => `<span class="ap-tag ap-tag-${k}">${esc(txt)}</span>`).join('');
            const use = !P.field ? pageText('ap.use.fx')
                : u ? t('ap.use', { on: Number(u.on_reference), manual: Number(u.manual) }) : '';
            return `<div class="ap-row${ui.draft?.code === code ? ' sel' : ''}" data-open="${code}" tabindex="0" role="button" aria-label="${esc(t('ap.row.aria', { name: paramLabel(code) }))}">
        <div class="ap-nm"><b>${esc(paramLabel(code))}</b>${flags ? `<div class="ap-flags">${flags}</div>` : ''}</div>
        <div class="ap-val">${esc(paramValueText(code, cur?.value))}<small>${cur ? pageText('ap.since', { date: dateText(cur.valid_from) }) : pageText('ap.noValue')}</small></div>
        ${CHEV}
        <div class="ap-tlw">${timelineHTML(code)}</div>
        ${use ? `<div class="ap-use">${use}</div>` : ''}
      </div>`;
        }).join('');
    }
    function costMainHTML() {
        if (ui.group === 'scale')
            return scaleHTML();
        if (ui.group === 'upvs') {
            return `<div class="ap-gh">${pageText('ap.group.upvs')}<span class="ap-sp"></span><span class="ap-tag ap-tag-gray">${pageText('ap.upvs.tag')}</span></div>
        <div class="ap-note"><span>↗</span><span>${pageText('ap.upvs.text')} <a href="${UPVS_HREF}">${pageText('shell.upvs')}</a></span></div>`;
        }
        if (!ui.params)
            return `<div class="va-skel">${'<i class="sk-cell"></i>'.repeat(5)}</div>`;
        if (ui.paramsError)
            return stateBox(t('cost.loadError'), ui.paramsError.message, `<div class="va-state-actions"><button class="btn btn-primary btn-sm" data-params-retry>${pageText('cards.retry')}</button></div>`);
        const codes = PARAM_CODES.filter((c) => PARAMS[c].group === ui.group);
        const head = ui.group === 'fx'
            ? `<div class="ap-gh">${pageText('ap.group.fx')}<span class="ap-sp"></span><button type="button" class="btn btn-ghost btn-sm" data-nbkr-load${ui.nbkrBusy ? ' disabled aria-busy="true"' : ''} title="${pageText('cost.nbkr.loadHint')}">${REFRESH_ICON}${ui.nbkrBusy ? pageText('cost.nbkr.loading') : pageText('cost.nbkr.load')}</button></div>`
            : `<div class="ap-gh">${pageText('ap.group.invest')}<span class="ap-sp"></span><span class="ap-tag ap-tag-ok">${pageText('ap.invest.tag')}</span></div>`;
        return `${head}<div class="ap-rows">${paramRowsHTML(codes)}</div><div class="ap-note"><span>i</span><span>${pageText('ap.snapshot')}</span></div>`;
    }
    function scaleHTML() {
        if (!ui.scaleDraft)
            return `<div class="va-skel">${'<i class="sk-cell"></i>'.repeat(5)}</div>`;
        const d = ui.scaleDraft, base = ui.scale?.pockets || [];
        const W = 560, H = 210, l = 34, b = 24;
        const x = (v) => l + (Number(v) / 80) * (W - l - 10), y = (v) => H - b - (Number(v) / 120) * (H - b - 10);
        const filled = (ps) => ps.length && ps.every((p) => ['wear_from', 'wear_to', 'repair_from', 'repair_to'].every((k) => p[k] != null));
        const path = (ps) => ps.map((p, i) => `${i ? 'L' : 'M'}${x(p.wear_from)},${y(p.repair_from)} L${x(p.wear_to)},${y(p.repair_to)}`).join(' ');
        let grid = '';
        [0, 20, 40, 60, 80].forEach((v) => { grid += `<line x1="${x(v)}" x2="${x(v)}" y1="10" y2="${H - b}"/><text x="${x(v) - 6}" y="${H - 8}">${v}</text>`; });
        [0, 30, 60, 90, 120].forEach((v) => { grid += `<line x1="${l}" x2="${W - 10}" y1="${y(v)}" y2="${y(v)}"/><text x="4" y="${y(v) + 3}">${v}</text>`; });
        const ex = exampleCalc(), exPocket = ex && filled(d.pockets) ? previewCalc(ex, {}, d.pockets) : null;
        const chart = filled(d.pockets) ? `<svg class="ap-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${pageText('ap.scale.chart')}"><g class="g">${grid}</g>
      ${d.pockets.map((p, i) => `<rect class="p${i + 1}" x="${x(p.wear_from)}" y="${H - b - 6}" width="${Math.max(0, x(p.wear_to) - x(p.wear_from))}" height="6" rx="2"/>`).join('')}
      ${ui.scaleDirty && filled(base) ? `<path class="ln base" d="${path(base)}"/>` : ''}<path class="ln" d="${path(d.pockets)}"/>
      ${exPocket?.physical != null ? `<circle class="pt" cx="${x(ex.wear_total)}" cy="${y(exPocket.physical * 100)}" r="5"><title>${esc(`${ex.name || ''} ${ex.letter || ''}`)}</title></circle>` : ''}
      <text x="${l + 8}" y="20">${pageText('ap.scale.axes')}</text></svg>` : '';
        const cell = (i, k) => {
            const changed = ui.scaleDirty && base[i] && Number(base[i][k]) !== Number(d.pockets[i][k]);
            return `<td class="va-num"><input class="input va-cell${changed ? ' ap-changed' : ''}" data-sc="${i}" data-sc-f="${k}" inputmode="decimal" value="${esc(inputValue(d.pockets[i][k], 3))}" aria-label="${pageText('cost.scale.' + k)}"></td>`;
        };
        const step = (p) => { const s = pocketStep(p); return s == null ? '—' : inputValue(roundTo(s, 4), 4); };
        return `<div class="ap-gh">${pageText('ap.group.scale')}<span class="ap-sp"></span><span class="ap-tag ap-tag-info">${ui.scale && ui.scale.valid_from ? esc(t('cost.scale.current', { date: dateText(ui.scale.valid_from) })) : pageText('cost.scale.none')}</span></div>
      <div class="ap-scale">${ui.scaleError && ui.scaleError.status !== 404 ? `<div class="va-err">${esc(ui.scaleError.message)}</div>` : ''}${chart}
        <div class="va-scroll"><table class="va-tbl">
          <thead><tr><th>${pageText('cost.scale.pocket')}</th><th class="va-num">${pageText('cost.scale.wear_from')}</th><th class="va-num">${pageText('cost.scale.wear_to')}</th>
            <th class="va-num">${pageText('cost.scale.repair_from')}</th><th class="va-num">${pageText('cost.scale.repair_to')}</th><th class="va-num">${pageText('cost.scale.step')}</th></tr></thead>
          <tbody>${d.pockets.map((p, i) => `<tr><td><b>${esc(p.pocket)}</b></td>${cell(i, 'wear_from')}${cell(i, 'wear_to')}${cell(i, 'repair_from')}${cell(i, 'repair_to')}
            <td class="va-num"><output class="va-calc-inline" data-step="${i}">${step(p)}</output></td></tr>`).join('')}</tbody></table></div>
        <div class="va-note">${pageText('cost.scale.stepHint')}</div>
        <div class="va-actions">
          <label class="va-field va-inline"><span class="va-lbl">${pageText('cost.params.validFrom')}</span>${dateFieldHTML({ value: d.valid_from, attrs: 'data-sc-date' })}</label>
          <span class="va-dirty" ${ui.scaleDirty ? '' : 'hidden'} data-dirty>${pageText('ap.scale.dirty')}</span>
          ${ui.scaleDirty ? `<button type="button" class="btn btn-ghost btn-sm" data-sc-reset>${pageText('ap.reset')}</button>` : ''}
          <button type="button" class="btn btn-primary" data-sc-save ${saveHotkeyAttrs(pageText('cost.scale.save'))}${ui.busy ? ' disabled' : ''}>${pageText('cost.scale.save')}</button>
        </div></div>`;
    }
    function incomeHTML() {
        return `<section class="card ap-main"><div class="ap-gh">${pageText('ap.income.title')}<span class="ap-sp"></span><span class="ap-tag ap-tag-gray">${pageText('ap.state.off')}</span></div>
      <div class="ap-note"><span>i</span><span>${pageText('ap.income.text')}</span></div>
      <div class="va-scroll"><table class="va-tbl"><thead><tr><th>${pageText('cost.params.code')}</th><th class="va-num">${pageText('ap.income.excel')}</th><th>${pageText('ap.income.who')}</th></tr></thead><tbody>
        ${['cap', 'vacancy', 'opex'].map((k) => `<tr><td><b>${pageText('ap.income.' + k)}</b></td><td class="va-num">${pageText('ap.income.' + k + '.v')}</td><td class="muted">${pageText('ap.income.' + k + '.who')}</td></tr>`).join('')}
      </tbody></table></div></section>`;
    }
    const DIFF = [['loan', 'ap.pv.loan'], ['profit', 'ap.pv.profit'], ['replacement', 'ap.pv.replacement'], ['physical', 'ap.pv.physical', true], ['residual', 'ap.pv.residual', false, true], ['usd', 'ap.pv.usd', false, true]];
    function previewHTML() {
        const head = `<div class="ap-ph"><h3>${pageText('ap.pv.title')}</h3></div>`;
        if (!ui.usage)
            return `<aside class="card ap-preview">${head}<div class="va-skel">${'<i class="sk-cell"></i>'.repeat(4)}</div></aside>`;
        const ex = exampleCalc();
        if (!ex)
            return `<aside class="card ap-preview">${head}<div class="ap-empty">${pageText(ui.usage.failed ? 'ap.pv.failed' : 'ap.pv.none')}</div></aside>`;
        const digits = roundingOf(ex) ?? -2;
        const before = previewCalc(ex, {}, null, digits);
        const d = ui.draft, over = {};
        let what = '';
        if (d && PARAMS[d.code].field && d.value != null) {
            over[PARAMS[d.code].field] = d.value;
            what = t('ap.pv.what', { name: paramLabel(d.code), from: paramValueText(d.code, ex[PARAMS[d.code].field]), to: paramValueText(d.code, d.value) });
        }
        const scalePockets = ui.group === 'scale' && ui.scaleDirty ? ui.scaleDraft.pockets : null;
        if (scalePockets)
            what = t('ap.pv.whatScale');
        const after = previewCalc(ex, over, scalePockets, digits);
        const rows = DIFF.map(([k, label, pct, main]) => {
            const a = before[k], b = after[k], delta = a == null || b == null ? 0 : b - a;
            const fmt = (v) => (v == null ? '—' : pct ? `${inputValue(roundTo(v * 100, 1), 1)} %` : money(v));
            const dl = Math.abs(delta) < 1e-9 ? '' : `<small class="${delta > 0 ? 'up' : 'dn'}">${delta > 0 ? '+' : '−'}${pct ? inputValue(roundTo(Math.abs(delta) * 100, 1), 1) + ' ' + t('ap.pv.pp') : money(Math.abs(delta))}</small>`;
            return `<tr${main ? ' class="ap-tot"' : ''}><td>${pageText(label)}</td><td class="ap-n">${fmt(a)}</td><td class="ap-n">${what ? fmt(b) + dl : ''}</td></tr>`;
        }).join('');
        const opts = samples().map((s) => `<option value="${s.id}"${s.id === ex.id ? ' selected' : ''}>${esc(`${s.name || ''} ${s.letter || ''}`.trim())} · ${esc(money(s.residual_cost))}</option>`).join('');
        const fixed = ui.usage.fixed, drafts = ui.usage.total - fixed, vf = d?.valid_from || today();
        const impact = what ? `<div class="ap-impact"><div class="ap-cap">${pageText('ap.pv.after')}</div>
      <div class="ap-imp" style="--i:0"><span class="n t">${fixed}</span><span>${pageText('ap.pv.fixed')}</span></div>
      <div class="ap-imp" style="--i:1"><span class="n a">${drafts}</span><span>${pageText('ap.pv.drafts')}</span></div>
      <div class="ap-imp" style="--i:2"><span class="n b">→</span><span>${pageText('ap.pv.new', { date: dateText(vf) })}</span></div></div>`
            : `<div class="ap-empty">${pageText('ap.pv.hint')}</div>`;
        return `<aside class="card ap-preview" aria-label="${pageText('ap.pv.title')}">${head}<div class="ap-pb">
      <label class="ap-cap" for="apEx">${pageText('ap.pv.example')}</label><select class="select" id="apEx" data-example>${opts}</select>
      <div class="ap-pcard"><b>${esc(ex.address || '—')}</b><span class="muted">${esc(t('ap.pv.card', { kind: ex.kind || '—', date: dateText(ex.valuation_date), state: t(ex.fixed ? 'ap.pv.isFixed' : 'ap.pv.isDraft'), wear: inputValue(Number(ex.wear_total), 2), pocket: before.pocket ?? '—' }))}</span></div>
      <table class="ap-pt" data-pvt><thead><tr><th></th><th>${pageText('ap.pv.now')}</th><th>${what ? pageText('ap.pv.then') : ''}</th></tr></thead><tbody>${rows}</tbody></table>
      ${what ? `<div class="ap-what">${esc(what)}</div>` : ''}${impact}
      ${digits === -3 ? `<div class="ap-note ap-note-amber"><span>!</span><span>${esc(t('ap.pv.oldRounding', { value: money(previewCalc(ex).residual) }))}</span></div>` : ''}
    </div></aside>`;
    }
    function drawerError(d) {
        if (d.raw && d.value == null)
            return t('ap.dr.badNumber');
        if (d.raw && !d.source.trim())
            return t('ap.dr.needSource');
        return '';
    }
    function drawDrawer() {
        const d = ui.draft;
        if (!d)
            return;
        const code = d.code, P = PARAMS[code], cur = editionAt(ui.params, code, ui.asof);
        const eds = editionsOf(ui.params, code).slice().reverse();
        drawer.innerHTML = `<div class="ap-dh"><div><div class="ap-cap">${esc(code)}</div><h3 id="apDrTitle">${esc(paramLabel(code))}</h3></div><span class="ap-sp"></span>
        <button type="button" class="ap-x" data-dr-close aria-label="${pageText('cards.close')}">✕</button></div>
      <div class="ap-db">
        <div class="ap-big"><b>${esc(paramValueText(code, cur?.value))}</b><span class="muted">${esc(t('ap.dr.current', { date: dateText(ui.asof) }))}${cur ? ' · ' + esc(t('ap.since', { date: dateText(cur.valid_from) })) : ''}</span></div>
        <div class="ap-cap">${pageText('ap.dr.history')}</div>
        <div class="ap-eds">${eds.map((e, i) => {
            const isCur = e === cur, fut = sameDay(e.valid_from) > today();
            const tags = [isCur ? `<span class="ap-tag ap-tag-ok">${pageText('cost.params.current')}</span>` : '', fut ? `<span class="ap-tag ap-tag-warn">${pageText('ap.dr.future')}</span>` : '',
                !e.source ? `<span class="ap-tag ap-tag-gray">${pageText('ap.flag.noSourceSeed')}</span>` : ''].join('');
            const right = e.used ? `<span title="${pageText('cost.params.historyHint')}">${pageText('ap.dr.calcs', { n: e.calcs ?? 0 })}</span>`
                : `<button type="button" class="btn btn-ghost btn-sm" data-param-del="${esc(e.id)}"${ui.busy ? ' disabled' : ''}>${pageText('cost.remove')}</button>`;
            return `<div class="ap-ed-it${isCur ? ' cur' : ''}" style="--i:${i}"><span class="d">${esc(dateText(e.valid_from))}</span>
            <span><b>${esc(paramValueText(code, e.value))}</b> ${tags}<br><span class="muted">${esc(e.source || '—')}${e.created ? ' · ' + esc(t('ap.dr.added', { date: dateText(e.created) })) : ''}</span></span>
            <span class="r">${right}</span></div>`;
        }).join('') || `<div class="va-empty">${pageText('cost.params.empty')}</div>`}</div>
      </div>
      <form class="ap-df" data-dr-form><div class="ap-cap">${pageText('ap.dr.new')}</div>
        <div class="ap-form">
          <label class="va-field"><span class="va-lbl">${pageText('cost.params.validFrom')}</span>${dateFieldHTML({ value: d.valid_from, attrs: 'data-dr-date', required: true })}</label>
          <label class="va-field"><span class="va-lbl">${pageText('cost.params.value')}${P.pct ? ', %' : P.unit ? ', ' + pageText('ap.unit.' + P.unit) : ''}</span>
            <input class="input" data-dr-value inputmode="decimal" value="${esc(d.raw)}" placeholder="${esc(cur ? (P.pct ? inputValue(toPct(Number(cur.value)), 3) : inputValue(Number(cur.value), 4)) : '')}"></label>
          <label class="va-field ap-full"><span class="va-lbl">${pageText('cost.params.source')}</span><input class="input" data-dr-source value="${esc(d.source)}" placeholder="${pageText('ap.dr.sourceHint')}"></label>
        </div>
        <div class="ap-fa"><span class="ap-sp" data-dr-hint></span><button type="submit" class="btn btn-primary" data-dr-save>${pageText('ap.dr.save')}</button></div>
      </form>`;
        drawerState();
    }
    function drawerState() {
        const d = ui.draft, err = drawerError(d), hint = drawer.querySelector('[data-dr-hint]'), btn = drawer.querySelector('[data-dr-save]');
        if (hint)
            hint.innerHTML = err ? `<span class="va-err">${esc(err)}</span>` : PARAMS[d.code].field ? pageText('ap.dr.hint') : pageText('ap.dr.hintFx');
        if (btn)
            btn.disabled = ui.busy || d.value == null || !d.source.trim() || !d.valid_from;
    }
    function placeDrawer() {
        const pv = scope.$('.ap-preview')?.getBoundingClientRect();
        const side = pv && pv.left > 480 && pv.top < window.innerHeight - 200;
        const right = side ? Math.round(window.innerWidth - pv.left + 12) : 12;
        drawer.style.right = right + 'px';
        scrim.style.right = side ? right - 12 + 'px' : '0px';
    }
    function openDrawer(code) {
        if (!PARAMS[code] || !ui.params)
            return;
        ui.group = PARAMS[code].group;
        ui.auditOpen = false;
        if (!ui.draft || ui.draft.code !== code)
            ui.draft = { code, valid_from: tomorrow(), raw: '', value: null, source: '' };
        render();
        drawDrawer();
        placeDrawer();
        drawer.classList.add('on');
        scrim.classList.add('on');
        document.body.classList.add('ap-dr-open');
        setTimeout(() => drawer.querySelector('[data-dr-value]')?.focus(), 60);
    }
    function closeDrawer() {
        if (!ui.draft)
            return;
        const code = ui.draft.code;
        drawer.classList.remove('on');
        scrim.classList.remove('on');
        document.body.classList.remove('ap-dr-open');
        ui.draft = null;
        render();
        scope.$(`.ap-row[data-open="${code}"]`)?.focus();
    }
    function placeKnob() {
        const seg = scope.$('.ap-seg'), btn = seg?.querySelector('.on'), knob = seg?.querySelector('.ap-knob');
        if (!btn || !knob)
            return;
        knob.style.left = btn.offsetLeft + 'px';
        knob.style.width = btn.offsetWidth + 'px';
    }
    let lastView = '';
    function render() {
        if (dead)
            return;
        setCrumbs([{ label: t('cards.home'), to: MENU_HREF }, { label: t('shell.approaches'), current: true }]);
        const head = `<div class="page-topline ap-head"><h2>${pageText('shell.approaches')}</h2>${isAdmin() ? segHTML() + asofHTML() : ''}</div>`;
        if (!isAdmin()) {
            scope.setHTML(`<div class="va">${head}${stateBox(t('cost.dict.denied'), t('cost.dict.deniedText'), `<div class="va-state-actions"><a class="btn btn-ghost btn-sm" href="${MENU_HREF}">${pageText('cost.dict.back')}</a></div>`)}</div>`);
            return;
        }
        const view = ui.approach + '/' + ui.group;
        const anim = view !== lastView ? ' ap-in' : '';
        lastView = view;
        let work;
        if (ui.approach === 'market') {
            const body = ui.cmpError
                ? stateBox(t('cost.loadError'), ui.cmpError.message, `<div class="va-state-actions"><button class="btn btn-primary btn-sm" data-cmp-retry>${pageText('cards.retry')}</button></div>`)
                : !ui.cmpLoaded ? `<div class="va-skel">${'<i class="sk-cell"></i>'.repeat(5)}</div>` : marketDictHTML(ui.mtab, ui.market);
            work = `<div class="ap-work wide${anim}"><div><div class="ap-note ap-note-top"><span>i</span><span>${pageText('ap.market.stored')}</span></div>${body}</div></div>`;
        }
        else if (ui.approach === 'income') {
            work = `<div class="ap-work wide${anim}">${incomeHTML()}</div>`;
        }
        else {
            work = `<div class="ap-work">${methodsHTML()}<section class="card ap-main${anim}">${costMainHTML()}</section>${previewHTML()}</div>`;
        }
        const pvt = scope.$('[data-pvt]');
        const pvHad = !!scope.$('.ap-impact');
        scope.setHTML(`<div class="va va-admin ap">${head}${applyHTML()}${auditHTML()}${work}</div>`);
        placeKnob();
        if (pvHad)
            scope.$('.ap-impact')?.classList.add('still');
        if (pvt && ui.draft)
            scope.$('[data-pvt]')?.classList.add('ap-flash');
    }
    function refreshPreview() {
        const box = scope.$('.ap-preview');
        if (!box)
            return;
        const had = !!box.querySelector('.ap-impact');
        box.outerHTML = previewHTML();
        if (had)
            scope.$('.ap-impact')?.classList.add('still');
        const t2 = scope.$('[data-pvt]');
        if (t2) {
            t2.classList.remove('ap-flash');
            void t2.offsetWidth;
            t2.classList.add('ap-flash');
        }
    }
    const routeTo = (approach, extra = '') => go(COST_DICT_HREF + (approach === 'cost' ? (extra ? '?' + extra : '') : `?approach=${approach}${extra ? '&' + extra : ''}`));
    scope.on('click', '[data-approach-pick]', async (_e, btn) => {
        const choice = await actionSheet({ title: t('shell.approaches'),
            actions: APPROACHES.map(key => ({ key, label: t('cost.approach.' + key), accent: key === ui.approach })) });
        if (btn.isConnected && APPROACHES.includes(choice) && choice !== ui.approach) {
            closeDrawer();
            routeTo(choice);
        }
    });
    scope.on('click', '[data-approach]', (e, btn) => { closeDrawer(); routeTo(btn.dataset.approach); });
    scope.on('click', '[data-group]', (e, btn) => { routeTo('cost', btn.dataset.group === 'invest' ? '' : `group=${btn.dataset.group}`); });
    scope.on('click', '[data-mtab]', (e, btn) => { routeTo('market', btn.dataset.mtab === 'corrections' ? '' : `tab=${btn.dataset.mtab}`); });
    bindMarketDict(scope, ui.market, () => render());
    scope.on('click', '[data-audit]', () => { ui.auditOpen = !ui.auditOpen; render(); });
    scope.on('click', '[data-open]', (e, el) => openDrawer(el.dataset.open));
    scope.on('keydown', '.ap-row', (e, el) => { if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        openDrawer(el.dataset.open);
    } });
    scope.on('change', '[data-asof]', (e, el) => { ui.asof = el.value; render(); if (ui.draft)
        drawDrawer(); });
    scope.on('change', '[data-example]', (e, el) => { ui.example = Number(el.value); render(); });
    const onDocClick = (e) => {
        if (ui.auditOpen && !e.target.closest('[data-audit-box]')) {
            ui.auditOpen = false;
            render();
        }
    };
    const onKey = (e) => {
        if (e.key !== 'Escape')
            return;
        if (ui.draft)
            closeDrawer();
        else if (ui.auditOpen) {
            ui.auditOpen = false;
            render();
        }
    };
    document.addEventListener('click', onDocClick);
    document.addEventListener('keydown', onKey);
    scrim.addEventListener('click', closeDrawer);
    const onResize = () => { placeKnob(); if (ui.draft)
        placeDrawer(); };
    window.addEventListener('resize', onResize);
    scope.on('click', '[data-nbkr-load]', async () => {
        if (ui.nbkrBusy)
            return;
        ui.nbkrBusy = true;
        render();
        try {
            await apiPost('/cost/parameters/nbkr', {});
            toast(t('cost.nbkr.loaded'), 'ok');
            ui.nbkrBusy = false;
            await loadParams();
            return;
        }
        catch (err) {
            showFailure(err, { title: t('cost.nbkr.failed') });
        }
        ui.nbkrBusy = false;
        render();
    });
    scope.on('click', '[data-cmp-retry]', () => { ui.cmpError = null; render(); loadCmpDict({ force: true }).then(() => { ui.cmpLoaded = true; render(); }).catch((e) => { ui.cmpError = e; render(); }); });
    scope.on('click', '[data-params-retry]', () => { ui.params = null; render(); loadParams(); });
    drawer.addEventListener('click', async (e) => {
        if (e.target.closest('[data-dr-close]')) {
            closeDrawer();
            return;
        }
        const del = e.target.closest('[data-param-del]');
        if (!del)
            return;
        const p = ui.params.find((x) => String(x.id) === del.dataset.paramDel);
        if (!p)
            return;
        const ok = await confirmDialog({ title: t('cost.params.delTitle'), text: t('cost.params.delText', { name: paramLabel(p.code), date: dateText(p.valid_from) }), okLabel: t('cost.remove'), danger: true });
        if (!ok)
            return;
        ui.busy = true;
        drawerState();
        try {
            await apiDelete(`/cost/parameters/${encodeURIComponent(p.id)}`);
            toast(t('cost.deleted'), 'ok');
            ui.busy = false;
            await loadParams();
            drawDrawer();
            return;
        }
        catch (err) {
            showFailure(err);
        }
        ui.busy = false;
        drawerState();
    });
    drawer.addEventListener('input', (e) => {
        const d = ui.draft, el = e.target;
        if (!d)
            return;
        if (el.matches('[data-dr-value]')) {
            d.raw = el.value;
            const n = parseInput(el.value);
            d.value = n == null ? null : PARAMS[d.code].pct ? fromPct(n) : n;
        }
        if (el.matches('[data-dr-source]'))
            d.source = el.value;
        if (el.matches('[data-dr-date]'))
            d.valid_from = el.value;
        drawerState();
        refreshPreview();
    });
    drawer.addEventListener('submit', async (e) => {
        e.preventDefault();
        const d = ui.draft;
        if (!d || d.value == null || !d.source.trim() || !d.valid_from)
            return;
        ui.busy = true;
        drawerState();
        try {
            await apiPost('/cost/parameters', { code: d.code, valid_from: d.valid_from, value: d.value, source: d.source.trim() });
            toast(t('cost.saved'), 'ok');
            Object.assign(d, { raw: '', value: null, source: '' });
            ui.busy = false;
            await loadParams();
            drawDrawer();
            return;
        }
        catch (err) {
            showFailure(err, { title: t('cost.saveRefused') });
        }
        ui.busy = false;
        drawerState();
    });
    scope.on('input', '[data-sc]', (e, el) => {
        const i = Number(el.dataset.sc);
        ui.scaleDraft.pockets[i][el.dataset.scF] = parseInput(el.value);
        const wasDirty = ui.scaleDirty;
        ui.scaleDirty = true;
        const out = scope.$(`[data-step="${i}"]`);
        const s = pocketStep(ui.scaleDraft.pockets[i]);
        if (out)
            out.textContent = s == null ? '—' : inputValue(roundTo(s, 4), 4);
        const pos = el.selectionStart;
        if (!wasDirty || ui.scaleDraft.pockets.every((p) => ['wear_from', 'wear_to', 'repair_from', 'repair_to'].every((k) => p[k] != null))) {
            render();
            const again = scope.$(`[data-sc="${i}"][data-sc-f="${el.dataset.scF}"]`);
            again?.focus();
            try {
                again?.setSelectionRange(pos, pos);
            }
            catch { }
        }
    });
    scope.on('input', '[data-sc-date]', (e, el) => { ui.scaleDraft.valid_from = el.value; ui.scaleDirty = true; });
    scope.on('click', '[data-sc-reset]', () => { loadScale(); });
    scope.on('click', '[data-sc-save]', async () => {
        const d = ui.scaleDraft;
        const filled = d.pockets.every((p) => ['wear_from', 'wear_to', 'repair_from', 'repair_to'].every((k) => p[k] != null));
        if (!filled || !d.valid_from) {
            toast(t('cost.scale.incomplete'), 'err');
            return;
        }
        ui.busy = true;
        render();
        try {
            await apiPut('/cost/wear-scale', { valid_from: d.valid_from, pockets: d.pockets.map(({ pocket, wear_from, wear_to, repair_from, repair_to }) => ({ pocket, wear_from, wear_to, repair_from, repair_to })) });
            toast(t('cost.saved'), 'ok');
            ui.busy = false;
            await loadScale();
            return;
        }
        catch (err) {
            showFailure(err, { title: t('cost.saveRefused') });
        }
        ui.busy = false;
        render();
    });
    getType('civil')?.load().catch(() => null).then(() => { if (!dead)
        render(); });
    applyRoute(route);
    return {
        onRoute(r) { applyRoute(r); },
        destroy() {
            dead = true;
            offGuard();
            document.removeEventListener('click', onDocClick);
            document.removeEventListener('keydown', onKey);
            window.removeEventListener('resize', onResize);
            document.body.classList.remove('ap-dr-open');
            drawer.remove();
            scrim.remove();
        },
    };
}
