import { t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { apiGet, apiPut, apiDownload, apiPostText, parseCsv, listQuery } from '../../kernel/api.js';
import { fmtInt } from '../../kernel/fmt.js';
import { teamFilter } from './assignments.js';
import { toast } from '../../kernel/toast.js';
import { showFailure } from '../../kernel/failure.js';
import { formDialog } from '../../kernel/dialog.js';
import { openExportDialog, csvSample } from '../../kernel/exportDialog.js';
const T = (k, p) => t('pages.stats.flow.' + k, p);
const STAGES = ['11', '24', '26', '25'];
const FINAL = '12';
const TONE = { 11: '--tone-slate', 24: '--tone-blue', 26: '--tone-amber', 25: '--tone-green', 12: '--tone-teal' };
const stName = (s) => (s === FINAL ? T('st12') : t('pages.stats.team.st.' + s));
const ICON = {
    arrow: '<svg viewBox="0 0 24 10" width="26" height="10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1 5h20M17 1l4 4-4 4"/></svg>',
    gear: '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="8" r="2.2"/><path d="M8 1.8v1.6M8 12.6v1.6M1.8 8h1.6M12.6 8h1.6M3.6 3.6l1.1 1.1M11.3 11.3l1.1 1.1M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1"/></svg>',
};
export function createFlow(box, host, human) {
    let data = null, error = false, seq = 0, ctx = null;
    const stagesOf = () => (ctx?.cat === 'movable' ? ['11', '24'] : STAGES);
    const query = (block) => listQuery({ filter: teamFilter(ctx?.cat, ctx?.kind, ctx?.team), extra: { date: ctx?.date, block } });
    async function load(next) {
        ctx = next;
        data = null;
        error = false;
        const my = ++seq;
        box()?.classList.add('busy');
        try {
            const r = await apiGet('/stats/team/flow?' + query());
            if (my !== seq)
                return;
            data = r;
            error = false;
        }
        catch {
            if (my !== seq)
                return;
            error = true;
        }
        paint();
    }
    const paint = () => { const el = box(); if (el) {
        el.classList.remove('busy');
        el.innerHTML = inner();
    } };
    const exportBtn = (block, n, label = t('pages.exp.button')) => `<button type="button" class="btn btn-ghost btn-sm" data-st-fl-export="${block}" title="${esc(t('pages.export.hint'))}" aria-haspopup="dialog" ${n ? '' : 'disabled'}>${esc(label)}</button>`;
    function stagesHTML() {
        const stages = (data.stages || []).filter((s) => s.status === FINAL || stagesOf().includes(s.status));
        const max = Math.max(1, ...stages.map((s) => s.count));
        const known = data.log_since && data.log_since <= data.date;
        const card = (s) => {
            const fin = s.status === FINAL;
            return `<div class="st-fl-st${fin ? ' fin' : ''}" style="--c:var(${TONE[s.status]})">
        <span class="st-fl-stn">${esc(stName(s.status))}</span><b>${fmtInt(s.count)}</b>
        <span class="st-fl-stb"><i style="width:${(s.count / max) * 100}%"></i></span>
        ${fin ? `<span class="st-fl-old">${esc(T('done'))}</span>` : ''}
        ${s.back ? `<span class="st-fl-back">${esc(T('back', { n: fmtInt(s.back) }))}</span>` : ''}
      </div>`;
        };
        const arrow = (s) => `<div class="st-fl-ar${known ? '' : ' off'}"><span>${known ? fmtInt(s.out) : '—'}</span><small>${esc(T('perDay'))}</small>${ICON.arrow}</div>`;
        return `<div class="st-fl-flow">${stages.map((s, i) => card(s) + (i < stages.length - 1 ? arrow(s) : '')).join('')}</div>
      ${known ? '' : `<p class="st-fl-note">${esc(data.log_since ? T('flow.since', { date: human(data.log_since) }) : T('flow.noLog'))}</p>`}`;
    }
    function inner() {
        if (error && !data)
            return `<p class="st-sub">${esc(t('pages.stats.error'))}</p><button type="button" class="btn btn-sm" data-st-fl-retry>${esc(t('pages.stats.retry'))}</button>`;
        if (!data)
            return '<div class="st-tm-wait"></div>';
        const s = data.settings;
        return `<div class="st-fl-bar0"><div><h4>${esc(T('flow.title'))}</h4><p class="st-sub">${esc(T(data.snap && data.snap < data.date ? 'subSnap' : 'sub', { date: human(data.snap || data.date, { day: 'numeric', month: 'long', year: 'numeric' }) }))}</p></div>
        <span class="st-fl-cfg">${esc(T('cfg', { lo: s.runway_low, hi: s.runway_high }))}</span>
        ${data.can_tune ? `<button type="button" class="btn btn-ghost btn-sm" data-st-fl-tune>${ICON.gear}${esc(T('tune'))}</button>` : ''}
        ${exportBtn('flow', (data.stages || []).length)}</div>
      ${stagesHTML()}`;
    }
    async function tune() {
        const s = data.settings;
        const num = (v, a, b) => { const n = Number(v); return Number.isInteger(n) && n >= a && n <= b ? n : null; };
        await formDialog({
            title: T('tune.title'), okLabel: t('cards.save'),
            fields: [
                { key: 'runway_low', label: T('tune.low'), value: String(s.runway_low), required: true, maxlength: 2 },
                { key: 'runway_high', label: T('tune.high'), value: String(s.runway_high), required: true, maxlength: 2 },
                { key: 'runway_target', label: T('tune.target'), value: String(s.runway_target), required: true, maxlength: 2 },
            ],
            async onSubmit(v) {
                const next = { runway_low: num(v.runway_low, 1, 60), runway_high: num(v.runway_high, 2, 90), runway_target: num(v.runway_target, 1, 90) };
                const bad = Object.keys(next).find((k) => next[k] == null);
                if (bad)
                    throw Object.assign(new Error(T('tune.badNumber')), { field: bad });
                if (next.runway_low >= next.runway_high)
                    throw Object.assign(new Error(T('tune.badOrder')), { field: 'runway_high' });
                if (next.runway_target < next.runway_low || next.runway_target > next.runway_high)
                    throw Object.assign(new Error(T('tune.badTarget')), { field: 'runway_target' });
                await apiPut('/stats/team/flow/settings', next);
                toast(T('tune.saved'), 'ok');
                load(ctx);
            },
        });
    }
    function openExport(block, anchor) {
        const num = (key, label) => ({ key, label, num: true });
        const columns = [{ key: 'status', label: T('x.status') }, num('count', T('x.count')), num('out', T('x.out')), num('back', T('x.back'))];
        const path = '/stats/team/flow/export?' + query(block);
        const labels = Object.fromEntries([...STAGES, FINAL].map((s) => ['status:' + s, stName(s)]));
        const title = `${T('file.' + block)} · ${human(data.date, { day: 'numeric', month: 'long', year: 'numeric' })}` + (ctx?.team ? ' · ' + t('pages.stats.team.team.' + ctx.team) : '');
        openExportDialog({
            anchor, storeKey: 'stats-flow-' + block, title, columns, screen: columns.map((c) => c.key),
            counts: { all: (data.stages || []).length },
            text: (key, row) => row[key],
            loadSample: () => csvSample(apiPostText, parseCsv, path, { title, labels }, columns),
            onExport: async (req) => {
                try {
                    const { rows } = await apiDownload(path, { format: req.format, title, labels, columns: req.columns, look: req.look, options: req.options, pdf: req.pdf });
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
        const b = e.target.closest('[data-st-fl-export],[data-st-fl-tune],[data-st-fl-retry]');
        if (!b || b.disabled || !box()?.contains(b))
            return;
        if (b.dataset.stFlExport)
            return openExport(b.dataset.stFlExport, b);
        if ('stFlTune' in b.dataset)
            return tune();
        if ('stFlRetry' in b.dataset)
            return load(ctx);
    });
    return { html: inner, load };
}
