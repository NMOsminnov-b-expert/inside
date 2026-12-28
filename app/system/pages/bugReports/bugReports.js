import { connectRail, railHTML, fieldCondition, fieldConditions, filterRows, withoutField } from '../../kernel/tableFilters.js';
import { t } from '../../localization/index.js';
import { esc, isPhone } from '../../kernel/dom.js';
import { fmtEni, fmtDate, fmtDateTime, fmtSize } from '../../kernel/fmt.js';
import { toast } from '../../kernel/toast.js';
import { showFailure } from '../../kernel/failure.js';
import { apiGet, apiPost, listQuery } from '../../kernel/api.js';
import { MENU_HREF, BUG_REPORTS_HREF, BUG_REPORTS_MINE_HREF, go } from '../../kernel/router.js';
import { isAdmin } from '../../kernel/session.js';
import { headHTML, rowsHTML, pagerHTML, PAGE_SIZES, loadPageSize, savePageSize } from '../../kernel/dataTable.js';
import { columnVarsStyle, bindColumnResize, loadColumns, saveColumns, applyFit } from '../../kernel/columns.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { failedCount } from '../../kernel/bugContext.js';
const COLS_KEY = 'inside.bugReports.columns.compact';
const SIZE_KEY = 'inside.bugReports.pageSize';
export const STATUSES = ['new', 'in_work', 'done', 'rejected'];
const STATUS_TONE = { new: 'blue', in_work: 'amber', done: 'green', rejected: 'slate' };
const SORTABLE = { id: 'id', created: 'created', kind: 'kind', status: 'status' };
const COLUMNS = (mine) => [
    { key: 'id', label: t('bug.col.id'), width: 86, minWidth: 86, sort: 'id', align: 'right', mono: true },
    { key: 'text', label: t('bug.col.text'), width: 0, minWidth: 186, sort: 'kind' },
    ...(mine ? [] : [{ key: 'who', label: t('bug.col.who'), width: 130, minWidth: 108 }]),
    { key: 'created', label: t('bug.col.when'), width: 114, minWidth: 108, sort: 'created' },
    { key: 'status', label: t('bug.col.status'), width: 116, minWidth: 116, sort: 'status' },
];
const statusChip = (s) => `<span class="chip chip-${STATUS_TONE[s] || 'slate'}"><i></i><span class="chip-txt">${esc(t('bug.status.' + s))}</span></span>`;
const kindText = (k) => t('bug.kind.' + k);
const shortName = (n) => { const [a, b] = String(n || '').trim().split(/\s+/); return b ? `${a} ${b[0]}.` : a || ''; };
const clock = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); };
const size = (b) => fmtSize(b, t('pages.kb'), t('pages.mb'));
export function screenLabel(r) {
    if (r.item_label)
        return t('bug.screen.item', { v: r.item_label });
    if (r.card_item_id)
        return t('bug.tab.item');
    if (r.card_id)
        return t('bug.screen.card');
    const m = /^#\/([^/?]+)/.exec(r.route || '');
    return m ? m[1] : '—';
}
export function valueAt(record, path) {
    if (!record || !path)
        return undefined;
    const parts = String(path).replace(/^\//, '').split('/').map((p) => p.replace(/~1/g, '/').replace(/~0/g, '~'));
    let cur = record;
    for (const p of parts) {
        if (cur == null || typeof cur !== 'object')
            return undefined;
        if (p in cur) {
            cur = cur[p];
            continue;
        }
        const base = p.endsWith('_id') ? p.slice(0, -3) : p.endsWith('_ids') ? p.slice(0, -4) : null;
        if (base && cur[base] && typeof cur[base] === 'object') {
            cur = Array.isArray(cur[base]) ? cur[base].map((v) => v && v.id) : cur[base].id;
            continue;
        }
        return undefined;
    }
    return cur;
}
const show = (v) => {
    if (v === undefined)
        return '—';
    if (v === null || v === '')
        return '∅';
    if (typeof v === 'object')
        return JSON.stringify(v);
    return String(v);
};
const same = (a, b) => show(a) === show(b);
const attrSent = (a) => (a.value_id != null ? a.value_id : a.value_mask != null ? a.value_mask : a.number != null ? a.number : a.text ?? a.manual_text ?? null);
const attrStored = (a) => (a ? (a.value ? a.value.id : a.values ? a.values.map((v) => v.id) : a.number != null ? a.number : a.text ?? a.manual_text ?? null) : undefined);
const attrShown = (a) => (a ? (a.value ? a.value.name : a.values ? a.values.map((v) => v.name).join(', ') : a.number != null ? a.number : a.text ?? a.manual_text ?? null) : undefined);
function expandOp(op, record) {
    const sent = op.op === 'remove' ? null : op.value;
    if (op.path === '/attributes' && Array.isArray(sent)) {
        const stored = (record && record.attributes) || [];
        return sent.map((a) => {
            const db = stored.find((x) => x.point && x.point.id === a.data_point_id);
            const name = (db && db.point.name) || `${t('bug.diff.field')} ${a.data_point_id}`;
            const same = db !== undefined && show(attrStored(db)) === show(attrSent(a));
            return { field: name, patch: same ? attrShown(db) : attrSent(a), db: attrShown(db), bad: db !== undefined && !same };
        });
    }
    if (op.path === '/measures' && Array.isArray(sent)) {
        const stored = (record && record.measures) || [];
        return sent.map((m) => {
            const db = stored.find((x) => x.measure_type && x.measure_type.id === m.measure_type_id);
            const name = (db && db.measure_type.name) || `measure ${m.measure_type_id}`;
            return { field: name, patch: m.value, db: db ? db.value : undefined, bad: !!db && !same(m.value, db.value) };
        });
    }
    const db = valueAt(record, op.path);
    const complex = sent !== null && typeof sent === 'object';
    return [{ field: op.path, patch: sent, db, bad: !complex && db !== undefined && !same(sent, db), mono: true }];
}
export function diffRows(report) {
    const ctx = report.context || {};
    const snap = report.server_snapshot || {};
    const card = snap.card || null;
    const itemId = report.card_item_id != null ? String(report.card_item_id) : null;
    const record = itemId ? (card && (card.items || []).find((i) => String(i.id) === itemId)) || null : card;
    const target = itemId ? `/items/${itemId}` : `/cards/${report.card_id}`;
    const patches = ((ctx.trail && ctx.trail.patches) || []).filter((p) => String(p.path || '').endsWith(target));
    const last = patches[patches.length - 1] || null;
    const sentRows = last ? last.ops.flatMap((op) => expandOp(op, record)).map((r) => ({ screen: undefined, notSent: false, ...r })) : [];
    const norm = (x) => String(x || '').trim().toLowerCase();
    const unsaved = (ctx.unsaved || []).map((f) => {
        const twin = sentRows.find((r) => norm(r.field) === norm(f.label));
        if (twin)
            sentRows.splice(sentRows.indexOf(twin), 1);
        return { field: f.label, screen: f.value, patch: twin ? twin.patch : null, db: twin ? twin.db : undefined, bad: true, notSent: true };
    });
    const quiet = (r) => !r.bad && (r.patch == null || r.patch === '' || (Array.isArray(r.patch) && !r.patch.length));
    const rows = [...unsaved, ...sentRows.filter((r) => !quiet(r)), ...sentRows.filter(quiet)];
    if (last) {
        rows.push({
            field: t('bug.diff.version'), screen: undefined,
            patch: last.version_after ? `${last.version} → ${last.version_after}` : last.version,
            db: record ? record.version : undefined, bad: false, notSent: false, version: true,
        });
    }
    return { rows, last, record, patches };
}
export function mountBugReports(host) {
    const scope = host.scope;
    const query = (host.route && host.route.query) || {};
    const admin = isAdmin();
    const mine = !admin || !!query.mine;
    host.setCrumbs([{ label: t('pages.home'), to: MENU_HREF }, { label: t(mine ? 'bug.page.mine' : 'bug.page.title'), current: true }]);
    host.setDrawer?.(null);
    const cols = COLUMNS(mine);
    const saved = loadColumns(COLS_KEY + (mine ? '.mine' : ''), cols, cols.map((c) => c.key));
    const widths = saved.widths;
    const defs = {
        id: { kind: 'number', path: 'id' }, created: { kind: 'date', clock: true, path: 'created' },
        ...(mine ? {} : { who: { path: 'user/name' } }), kind: { path: 'kind', title: t('bug.col.kind'), kind: 'list', read: r => r.kind, optionLabel: kindText },
        text: { path: 'text' }, screen: { path: 'route', title: t('bug.col.screen'), kind: 'list', read: r => r.route }, status: { kind: 'list', single: true, path: 'status', options: STATUSES.map(k => ({ value: k, label: t('bug.status.' + k) })) },
    };
    function searchFilter() {
        const q = st.search.trim();
        if (!q)
            return '';
        const terms = [fieldCondition(defs.text, q)];
        if (!mine)
            terms.push(fieldCondition(defs.who, q));
        const id = q.replace(/^[№#]\s*/, '');
        if (/^\d{1,15}$/.test(id))
            terms.push(fieldCondition(defs.id, { exact: true, from: id }));
        return `(${terms.join(' or ')})`;
    }
    const where = fields => [searchFilter(), st.status === 'all' ? '' : `status eq '${st.status}'`, fieldConditions(defs, fields)].filter(Boolean).join(' and ');
    const st = {
        status: STATUSES.includes(query.status) || query.status === 'all' ? query.status : (mine ? 'all' : 'new'),
        sort: { key: 'created', dir: 'desc' },
        page: 1, size: loadPageSize(SIZE_KEY, PAGE_SIZES[0]),
        items: [], total: 0, counts: null, loading: true, error: null,
        selected: query.id ? String(query.id) : null, report: null, reportError: null, reportLoading: false,
        tab: 'item', comment: '', search: '', diagnostics: false,
    };
    const drafts = new Map();
    let seq = 0;
    let timer;
    const syncHash = () => {
        const q = new URLSearchParams();
        if (mine && admin)
            q.set('mine', '1');
        if (st.status !== (mine ? 'all' : 'new'))
            q.set('status', st.status);
        if (st.selected)
            q.set('id', st.selected);
        const h = BUG_REPORTS_HREF + (q.toString() ? '?' + q.toString() : '');
        if (location.hash !== h)
            history.replaceState(history.state, '', h);
    };
    async function load() {
        clearTimeout(timer);
        const my = ++seq;
        st.loading = true;
        st.error = null;
        render();
        const orderBy = `${SORTABLE[st.sort.key] || 'created'} ${st.sort.dir}`;
        const filter = where(st.fields);
        try {
            const [list, counts] = await Promise.all([
                apiGet(`/bug-reports${mine ? '/mine' : ''}?${listQuery({ filter, orderBy, top: st.size, skip: (st.page - 1) * st.size })}`),
                mine ? Promise.resolve(null) : apiGet('/bug-reports/counts').catch(() => st.counts),
            ]);
            if (my !== seq)
                return;
            st.items = (list && list.items) || [];
            st.total = (list && list.metadata && list.metadata.pagination && list.metadata.pagination.total_count) || 0;
            st.counts = counts;
            st.loading = false;
            if (!st.selected && st.items.length && !isPhone())
                st.selected = String(st.items[0].id);
            render();
            if (st.selected && String(st.report?.id) !== st.selected)
                void loadReport(st.selected);
        }
        catch (e) {
            if (my !== seq)
                return;
            st.loading = false;
            st.error = e;
            render();
        }
    }
    async function loadReport(id) {
        st.diagnostics = false;
        st.reportLoading = true;
        st.reportError = null;
        paintSide();
        try {
            const report = await apiGet(`/bug-reports/${encodeURIComponent(id)}`);
            if (st.selected !== String(id))
                return;
            st.report = report;
            st.comment = drafts.get(String(id)) ?? report.status_comment ?? '';
            st.reportLoading = false;
            if (!report.card_id && st.tab === 'item')
                st.tab = 'env';
        }
        catch (e) {
            if (st.selected !== String(id))
                return;
            st.report = null;
            st.reportError = e;
            st.reportLoading = false;
        }
        paintSide();
    }
    const chipsHTML = () => {
        if (mine)
            return '';
        const c = st.counts || {};
        const items = [
            { key: 'all', label: t('bug.chip.all'), n: c.all, tone: 'slate' },
            ...STATUSES.map((s) => ({ key: s, label: t(s === 'new' ? 'bug.chip.new' : 'bug.status.' + s), n: c[s === 'in_work' ? 'in_work' : s], tone: STATUS_TONE[s] })),
        ];
        return `<div class="brp-chips" role="group" aria-label="${esc(t('bug.col.status'))}">${items.map((i) => `<button type="button"
      class="chip chip-${i.tone} brp-chip${st.status === i.key ? ' on' : ''}" aria-pressed="${st.status === i.key}" data-br-status="${i.key}"><i></i><span class="chip-txt">${esc(i.label)}${i.n != null ? ` · ${i.n}` : ''}</span></button>`).join('')}</div>`;
    };
    function cell(c, r) {
        switch (c.key) {
            case 'id': return esc(r.id);
            case 'created': return `<time class="brp-two" datetime="${esc(r.created)}">${esc(fmtDate(r.created))}<small>${esc(clock(r.created).slice(0, 5))}</small></time>`;
            case 'who': return `<span class="brp-ell" title="${esc(r.user && r.user.name)}">${esc(shortName(r.user && r.user.name))}</span>`;
            case 'text': {
                const detail = [kindText(r.kind), screenLabel(r), r.eni && fmtEni(r.eni)].filter(Boolean).join(' · ');
                return `<span class="brp-two"><b class="brp-ell" title="${esc(r.text)}">${esc(r.text)}</b><small class="brp-ell" title="${esc(detail)}">${esc(detail)}</small></span>`;
            }
            case 'status': return statusChip(r.status);
            default: return '';
        }
    }
    const phoneCardsHTML = () => st.items.map((r) => `<button type="button" class="brp-card${r.status === 'new' ? ' new' : ''}" data-row="${esc(r.id)}">
      <span class="brp-card-top"><b>№ ${esc(r.id)}</b> ${esc(kindText(r.kind))}<span class="brp-sp"></span>${statusChip(r.status)}</span>
      <span class="brp-card-text">${esc(r.text)}</span>
      <small class="muted">${esc([fmtDateTime(r.created), mine ? '' : shortName(r.user && r.user.name), screenLabel(r), r.eni ? fmtEni(r.eni) : ''].filter(Boolean).join(' · '))}</small>
    </button>`).join('');
    function listHTML() {
        if (st.loading && !st.items.length)
            return skeletonHTML({ key: 'bug-reports', cols: cols.length, rows: 6, lines: isPhone() });
        if (st.error)
            return loadErrorHTML(st.error, { retryAttr: 'data-br-retry' });
        if (!st.items.length) {
            if (st.search.trim() || fieldConditions(defs, st.fields))
                return `<div class="brp-empty">${esc(t('pages.nothing.found'))}</div>`;
            const filtered = st.status !== 'all' && st.total === 0 && st.counts && st.counts.all > 0;
            return `<div class="brp-empty"><p>${esc(filtered ? t('bug.emptyFilter') : mine ? t('bug.emptyMine') : t('bug.empty'))}</p>
        ${filtered ? `<button type="button" class="btn btn-ghost btn-sm" data-br-status="all">${esc(t('bug.emptyReset'))}</button>` : ''}</div>`;
        }
        if (isPhone())
            return `<div class="brp-cards">${phoneCardsHTML()}</div>`;
        return `<div class="dtbl-box brp-box" data-br-cols style="${columnVarsStyle(cols, widths)}">${headHTML({ cols, widths, sort: st.sort })}
      <div class="brp-rows">${rowsHTML({ cols, widths, rows: st.items, cell, rowKey: (r) => r.id })}</div></div>`;
    }
    const footHTML = () => (st.items.length && (!isPhone() || st.total > st.size) ? `<div class="brp-foot dtbl-foot">${pagerHTML({ page: st.page, pageSize: st.size, total: st.total, sizes: PAGE_SIZES })}</div>` : '');
    let tableObserver;
    function render() {
        tableObserver?.disconnect();
        const search = scope.$('[data-br-search]');
        const caret = search && search === document.activeElement ? [search.selectionStart, search.selectionEnd] : null;
        const placeholder = t(mine ? 'bug.searchMine' : 'bug.search');
        const phoneDetail = isPhone() && st.selected;
        scope.setHTML(`<div class="reg brp-screen${phoneDetail ? ' brp-detail' : ''}">
      <div class="page-topline brp-top">
        <h2>${esc(t(mine ? 'bug.page.mine' : 'bug.page.title'))}</h2>
        ${phoneDetail ? '' : `<input class="input" data-search data-br-search value="${esc(st.search)}" placeholder="${esc(placeholder)}" aria-label="${esc(placeholder)}">`}
        <span class="brp-sp"></span>
        ${chipsHTML()}
        ${admin ? `<a class="btn btn-ghost btn-sm" href="${mine ? BUG_REPORTS_HREF : BUG_REPORTS_MINE_HREF}">${esc(t(mine ? 'bug.page.all' : 'bug.page.mine'))}</a>` : ''}
      </div>
      <div class="brp-main">
        ${isPhone() ? '' : railHTML(st)}
        <section class="brp-list" aria-busy="${st.loading}">${listHTML()}${footHTML()}</section>
        <aside class="brp-side" data-br-side aria-live="polite"></aside>
      </div>
    </div>`);
        if (caret && !phoneDetail) {
            const input = scope.$('[data-br-search]');
            input.focus({ preventScroll: true });
            input.setSelectionRange(...caret);
        }
        connectRail(scope.root, st, {
            id: 'bugs', cols, defs, values: { ...st.fields, status: st.status === 'all' ? null : [st.status] },
            groups: [[t('pages.docEdit.registration'), 'id created who'], [t('cards.description'), 'kind screen text'], [t('bug.side.processing'), 'status']],
            load: (key, signal) => filterRows('/bug-reports' + (mine ? '/mine' : ''), where(withoutField(st.fields, key)), signal),
            change: (_, key, value) => {
                if (!key || key === 'status')
                    st.status = value?.[0] || 'all';
                if (!key) {
                    st.fields = {};
                    st.search = '';
                }
                else if (key !== 'status')
                    st.fields = withoutField(st.fields, key, value);
                st.page = 1;
                st.selected = null;
                st.report = null;
                load();
            },
        });
        markSelected();
        paintSide();
        if (!isPhone()) {
            const box = scope.root.querySelector('[data-br-cols]');
            if (box) {
                const subject = box.querySelector('[data-sort="kind"]');
                if (subject)
                    subject.title = t('bug.col.kind') + ' ' + t('cards.clickSort');
                applyFit(box, cols, widths);
                tableObserver = new ResizeObserver((_, observer) => {
                    if (!box.isConnected)
                        observer.disconnect();
                    else if (!box.classList.contains('col-resizing'))
                        applyFit(box, cols, widths);
                });
                tableObserver.observe(box);
            }
            bindColumnResize(scope, {
                rootSel: '[data-br-cols]', cols, widths,
                onCommit(patch) { Object.assign(widths, patch); saveColumns(COLS_KEY + (mine ? '.mine' : ''), cols, cols.map((c) => c.key), widths); },
            });
        }
        syncHash();
    }
    const markSelected = () => {
        scope.root.querySelectorAll('[data-row]').forEach((row) => {
            const on = row.dataset.row === st.selected;
            row.classList.toggle('sel', on);
            row.setAttribute('aria-current', on ? 'true' : 'false');
        });
    };
    const kv = (pairs) => `<dl class="brp-kv">${pairs.filter(([, v]) => v != null && v !== '').map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`;
    function envHTML(r) {
        const c = r.context || {};
        const env = c.env || {};
        const user = c.user || {};
        const screen = c.screen || {};
        return kv([
            [t('bug.col.screen'), screen.route],
            [t('bug.ctx.eni', { v: '' }).trim(), screen.eni ? fmtEni(screen.eni) : null],
            [t('bug.col.status'), screen.item_status || screen.status],
            [t('bug.ctx.youL'), [user.name, user.login, ...(user.roles || [])].filter(Boolean).join(' · ')],
            ['E-state', env.app_version],
            [t('bug.ctx.envL'), [env.browser, env.os, env.device].filter(Boolean).join(' · ')],
            [t('bug.env.window'), [env.window, env.screen && `(${env.screen}, ×${env.dpr})`].filter(Boolean).join(' ')],
            [t('bug.env.themeLang'), [env.theme === 'dark' ? t('bug.ctx.themeDark') : t('bug.ctx.themeLight'), env.lang, env.online === false ? 'offline' : ''].filter(Boolean).join(' · ')],
            [t('bug.report'), c.failure && `${c.failure.status || ''} ${c.failure.message}`.trim()],
            [t('bug.ctx.unsavedL'), (c.unsaved || []).length ? (c.unsaved || []).map((f) => `${f.label}: ${f.was} → ${f.value}`).join('; ') : null],
        ]);
    }
    function diffHTML(r) {
        const { rows, last } = diffRows(r);
        const table = rows.length ? `<table class="brp-diff"><thead><tr><th>${esc(t('bug.diff.field'))}</th><th>${esc(t('bug.diff.screen'))}</th>
        <th>${esc(t('bug.diff.patch'))}</th><th>${esc(t('bug.diff.db'))}</th></tr></thead><tbody>${rows.map((row) => `<tr class="${row.bad ? 'bad' : ''}">
        <td class="${row.mono ? 'mono' : ''}">${esc(row.field)}</td><td>${esc(show(row.screen))}</td>
        <td class="${row.notSent ? 'miss' : ''}">${row.notSent ? esc(t('bug.diff.notSent')) + (row.patch != null ? `<small class="brp-was">${esc(t('bug.diff.sentBefore', { v: show(row.patch) }))}</small>` : '') : esc(show(row.patch))}</td><td>${esc(show(row.db))}</td></tr>`).join('')}</tbody></table>`
            : `<p class="muted">${esc(t('bug.tab.empty'))}</p>`;
        return `${table}${last ? '' : `<p class="muted brp-note">${esc(t('bug.diff.noPatch'))}</p>`}
      ${rows.some((x) => x.notSent) ? `<p class="brp-note">${esc(t('bug.diff.note'))}</p>` : ''}`;
    }
    const reqLine = (q) => `<div class="${q.status === 0 || q.status >= 400 ? 'e' : ''}">${esc(clock(q.at))} ${esc(q.method)} ${esc(q.path)} → ${esc(q.status || 'network')} · ${esc(q.ms)} ms${q.code ? ' · ' + esc(q.code) : ''}</div>`;
    function requestsHTML(r) {
        const trail = (r.context && r.context.trail) || {};
        const list = [...(trail.requests || [])].reverse();
        const patches = [...(trail.patches || [])].reverse();
        return `${list.length ? `<div class="brp-req">${list.map(reqLine).join('')}</div>` : `<p class="muted">${esc(t('bug.tab.empty'))}</p>`}
      ${patches.length ? `<details class="brp-raw"><summary>PATCH · ${patches.length}</summary><pre>${esc(JSON.stringify(patches, null, 2))}</pre></details>` : ''}`;
    }
    function actionsHTML(r) {
        const list = [...(((r.context && r.context.trail) || {}).actions || [])].reverse();
        return list.length ? `<div class="brp-req">${list.map((a) => `<div>${esc(clock(a.at))} ${esc(a.kind)} ${esc(a.route || [a.tag, a.label && `«${a.label}»`].filter(Boolean).join(' '))}</div>`).join('')}</div>`
            : `<p class="muted">${esc(t('bug.tab.empty'))}</p>`;
    }
    function errorsHTML(r) {
        const trail = (r.context && r.context.trail) || {};
        const errors = [...(trail.errors || [])].reverse();
        const toasts = [...(trail.toasts || [])].reverse();
        if (!errors.length && !toasts.length)
            return `<p class="muted">${esc(t('bug.tab.empty'))}</p>`;
        return `<div class="brp-req">${errors.map((e) => `<div class="e">${esc(clock(e.at))} ${esc(e.kind)}: ${esc(e.message)}${e.stack ? `<pre>${esc(e.stack)}</pre>` : ''}</div>`).join('')}
      ${toasts.map((x) => `<div class="${x.type === 'err' ? 'e' : ''}">${esc(clock(x.at))} toast/${esc(x.type)}: ${esc(x.text)}</div>`).join('')}</div>`;
    }
    function serverHTML(r) {
        const snap = r.server_snapshot;
        if (!snap)
            return `<p class="muted">${esc(t('bug.ctx.serverNone'))}</p>`;
        const history = snap.history || [];
        return `${snap.taken_at ? `<p class="muted">${esc(fmtDateTime(snap.taken_at))}</p>` : ''}
      ${history.length ? `<div class="brp-req">${history.map((h) => `<div>${esc(fmtDateTime(h.at))} ${esc(h.kind)} ${esc([h.subject_title, h.field, h.old_value != null || h.new_value != null ? `${h.old_value ?? '∅'} → ${h.new_value ?? '∅'}` : '', h.to_status && h.to_status.name, h.actor && h.actor.name].filter(Boolean).join(' · '))}</div>`).join('')}</div>` : ''}
      ${snap.error ? `<p class="brp-note">${esc(snap.error)}</p>` : ''}
      ${snap.card ? `<details class="brp-raw"><summary>GET /cards/${esc(snap.card.id)}</summary><pre>${esc(JSON.stringify(snap.card, null, 2))}</pre></details>` : ''}`;
    }
    function tabsOf(r) {
        const trail = (r.context && r.context.trail) || {};
        const bad = failedCount(trail.requests);
        const errs = (trail.errors || []).length;
        return [
            { key: 'env', label: t('bug.tab.env') },
            ...(r.card_id ? [{ key: 'item', label: t(r.card_item_id ? 'bug.tab.item' : 'bug.tab.card') }] : []),
            { key: 'requests', label: t('bug.tab.requests'), n: bad },
            { key: 'actions', label: t('bug.tab.actions') },
            { key: 'errors', label: t('bug.tab.errors'), n: errs },
            { key: 'server', label: t('bug.tab.server') },
        ];
    }
    const TAB_BODY = { env: envHTML, item: diffHTML, requests: requestsHTML, actions: actionsHTML, errors: errorsHTML, server: serverHTML };
    function sideHTML() {
        if (!st.selected)
            return `<p class="muted brp-pick">${esc(t('bug.side.pick'))}</p>`;
        if (st.reportError)
            return loadErrorHTML(st.reportError, { retryAttr: 'data-br-reload' });
        const r = st.report;
        if (!r || String(r.id) !== st.selected)
            return skeletonHTML({ key: 'bug-report', rows: 5, lines: true });
        const shot = (r.files || []).find((f) => f.role === 'screenshot');
        const files = (r.files || []).filter((f) => f.role === 'file');
        const tabs = tabsOf(r);
        if (!tabs.some((x) => x.key === st.tab))
            st.tab = tabs[0].key;
        const action = (status, label, cls) => (r.status === status ? '' : `<button type="button" class="btn ${cls} btn-sm" data-br-set="${status}">${esc(label)}</button>`);
        const author = r.user?.name || '';
        const initials = author.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('');
        return `<div class="brp-side-head">
        ${isPhone() ? `<button type="button" class="btn btn-ghost btn-sm" data-br-back>‹ ${esc(t('bug.side.back'))}</button>` : ''}
        <b class="brp-side-title">${esc(t('bug.side.title', { id: r.id }))}</b>
        ${statusChip(r.status)}
        ${r.route ? `<a class="btn btn-ghost btn-sm" href="${esc(r.route)}" data-br-open>${esc(t('bug.side.open'))}</a>` : ''}
      </div>
      <div class="brp-meta">
        ${initials ? `<span class="brp-avatar" aria-hidden="true">${esc(initials)}</span>` : ''}
        <div>${author ? `<b>${esc(author)}</b>` : ''}${esc([kindText(r.kind), fmtDateTime(r.created)].join(' · '))}</div>
      </div>
      <div class="brp-message"><p class="brp-text">${esc(r.text)}</p>${r.eni ? `<small>${esc(screenLabel(r))} · ${esc(fmtEni(r.eni))}</small>` : ''}</div>
      ${shot ? `<a class="brp-shot" href="${esc(shot.url)}" target="_blank" rel="noopener"><img src="${esc(shot.url)}" alt="${esc(t('bug.shot.alt'))}" loading="lazy"></a>` : ''}
      ${files.length ? `<div class="bug-files">${files.map((f) => `<a class="bug-file" href="${esc(f.url)}&download=1">${/^image\//.test(f.content_type || '') ? '🖼' : '📄'} ${esc(f.name)} · ${esc(size(f.size))}</a>`).join('')}</div>` : ''}
      ${r.status_comment || r.handled_by ? `<p class="brp-note">${esc([r.status_comment, r.handled_by && `${r.handled_by.name}${r.updated ? ', ' + fmtDateTime(r.updated) : ''}`].filter(Boolean).join(' — '))}</p>` : ''}
      ${admin && !mine ? `<section class="brp-process">
        <h3><span>01</span>${esc(t('bug.side.processing'))}</h3>
        <label class="bug-l" for="brComment">${esc(t('bug.side.comment'))}</label>
        <textarea id="brComment" class="bug-ta brp-comment" data-br-comment maxlength="2000" placeholder="${esc(t('bug.side.commentPh'))}">${esc(st.comment)}</textarea>
        <div class="brp-actions">
          ${action('in_work', t('bug.side.take'), 'btn-primary')}
          ${action('done', t('bug.side.done'), 'btn-ok')}
          ${action('rejected', t('bug.side.reject'), 'btn-ghost')}
          ${r.status !== 'new' ? `<button type="button" class="btn btn-ghost btn-sm" data-br-set="new">${esc(t('bug.side.reopen'))}</button>` : ''}
        </div>
      </section>` : ''}
      <details class="brp-diagnostics" ${st.diagnostics ? 'open' : ''}>
        <summary>${esc(t('bug.side.diagnostics'))}${r.app_version ? ' · v' + esc(r.app_version) : ''}</summary>
        ${admin && !mine ? `<button type="button" class="btn btn-ghost btn-sm" data-br-zip>${esc(t('bug.side.zip'))}</button>` : ''}
      <div class="brp-tabs" role="tablist">${tabs.map((x) => `<button type="button" role="tab" aria-selected="${st.tab === x.key}" class="${st.tab === x.key ? 'on' : ''}" data-br-tab="${x.key}">${esc(x.label)}${x.n ? `<em>${x.n}</em>` : ''}</button>`).join('')}</div>
      <div class="brp-tab" role="tabpanel">${TAB_BODY[st.tab](r)}</div></details>`;
    }
    function paintSide() {
        const side = scope.root.querySelector('[data-br-side]');
        if (!side)
            return;
        side.innerHTML = sideHTML();
        const diagnostics = side.querySelector('.brp-diagnostics');
        if (diagnostics)
            diagnostics.ontoggle = () => {
                if (diagnostics.isConnected)
                    st.diagnostics = diagnostics.open;
            };
    }
    async function setStatus(status) {
        const r = st.report;
        if (!r)
            return;
        const box = scope.root.querySelector('[data-br-comment]');
        const comment = box ? box.value : st.comment;
        try {
            const updated = await apiPost(`/bug-reports/${encodeURIComponent(r.id)}/status`, { status, comment: comment || null });
            drafts.delete(String(r.id));
            if (String(r.id) !== st.selected) {
                void load();
                return;
            }
            st.report = updated;
            st.comment = updated.status_comment || '';
            const row = st.items.find((i) => String(i.id) === String(r.id));
            if (row)
                row.status = updated.status;
            toast(t('bug.side.saved', { id: r.id, status: t('bug.status.' + status) }), 'ok');
            try {
                st.counts = await apiGet('/bug-reports/counts');
            }
            catch { }
            render();
        }
        catch (e) {
            showFailure(e);
        }
    }
    async function downloadZip() {
        const r = st.report;
        if (!r)
            return;
        try {
            const res = await apiGet(`/bug-reports/${encodeURIComponent(r.id)}/archive`, { raw: true });
            const blob = await res.blob();
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = `bug-report-${r.id}.zip`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        }
        catch (e) {
            showFailure(e);
        }
    }
    scope.on('input', '[data-br-search]', (_, input) => {
        st.search = input.value;
        clearTimeout(timer);
        timer = setTimeout(() => {
            if (!scope.$('[data-br-search]')?.isConnected)
                return;
            st.page = 1;
            st.selected = null;
            st.report = null;
            void load();
        }, 260);
    });
    scope.on('input', '[data-br-comment]', (_, input) => {
        st.comment = input.value;
        drafts.set(st.selected, st.comment);
    });
    scope.root.addEventListener('click', (e) => {
        const el = e.target instanceof Element ? e.target : null;
        if (!el)
            return;
        const status = el.closest('[data-br-status]');
        if (status) {
            st.status = status.dataset.brStatus;
            st.page = 1;
            st.selected = null;
            st.report = null;
            void load();
            return;
        }
        if (el.closest('[data-br-retry]')) {
            void load();
            return;
        }
        if (el.closest('[data-br-reload]')) {
            void loadReport(st.selected);
            return;
        }
        if (el.closest('[data-br-back]')) {
            st.selected = null;
            render();
            return;
        }
        const set = el.closest('[data-br-set]');
        if (set) {
            void setStatus(set.dataset.brSet);
            return;
        }
        if (el.closest('[data-br-zip]')) {
            void downloadZip();
            return;
        }
        const tab = el.closest('[data-br-tab]');
        if (tab) {
            const box = scope.root.querySelector('[data-br-comment]');
            if (box)
                st.comment = box.value;
            st.tab = tab.dataset.brTab;
            paintSide();
            return;
        }
        const open = el.closest('[data-br-open]');
        if (open) {
            e.preventDefault();
            go(open.getAttribute('href'));
            return;
        }
        const th = el.closest('[data-sort]');
        if (th && !el.closest('.col-grip')) {
            const key = th.dataset.sort;
            st.sort = st.sort.key === key ? { key, dir: st.sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: key === 'created' || key === 'id' ? 'desc' : 'asc' };
            st.page = 1;
            void load();
            return;
        }
        const page = el.closest('[data-page-to]');
        if (page && !page.disabled) {
            st.page = Math.max(1, Number(page.dataset.pageTo));
            void load();
            return;
        }
        const row = el.closest('[data-row]');
        if (row) {
            if (st.selected === row.dataset.row && st.report)
                return;
            st.selected = row.dataset.row;
            const side = scope.$('[data-br-side]');
            if (side)
                side.scrollTop = 0;
            st.tab = 'item';
            if (isPhone())
                render();
            else {
                markSelected();
                syncHash();
            }
            void loadReport(st.selected);
        }
    });
    scope.root.addEventListener('keydown', (e) => {
        const row = e.target instanceof Element && e.target.closest('[data-row]');
        if (row && e.key === 'Enter')
            row.click();
    });
    scope.root.addEventListener('change', (e) => {
        const el = e.target;
        if (el.matches && el.matches('[data-page-size]')) {
            const n = Number(el.value);
            if (!PAGE_SIZES.includes(n))
                return;
            st.size = n;
            st.page = 1;
            savePageSize(SIZE_KEY, n);
            void load();
        }
    });
    void load();
}
