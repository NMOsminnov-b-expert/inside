import { auditPage, bindAuditFields, auditDefs, auditRail, bindAuditTools, auditColumns } from '../../kernel/auditFilters.js';
import { getFormatLocale, t as translateText, pageText } from '../../localization/index.js';
import { esc, isPhone } from '../../kernel/dom.js';
import { apiGet } from '../../kernel/api.js';
import { historyQuery } from '../../kernel/historyFeed.js';
import { pagerHTML, headHTML, PAGE_SIZES as SIZES } from '../../kernel/dataTable.js';
import { columnVarsStyle, cellStyle, bindColumnResize } from '../../kernel/columns.js';
const COLUMNS = [
    { key: 'kind', label: translateText('pages.event'), width: 180, minWidth: 120 },
    { key: 'what', label: translateText('pages.what'), width: 200, minWidth: 120 },
    { key: 'old', label: translateText('pages.before'), width: 200, minWidth: 90 },
    { key: 'new', label: translateText('pages.after'), width: 200, minWidth: 90 },
    { key: 'actor', label: translateText('pages.who'), width: 180, minWidth: 120 },
    { key: 'at', label: translateText('pages.when'), width: 140, minWidth: 110 },
];
const WIDTHS_KEY = 'inside.inst.audit.widths';
let widths = null;
function columnWidths() {
    if (widths)
        return widths;
    try {
        widths = JSON.parse(localStorage.getItem(WIDTHS_KEY) || '{}');
    }
    catch {
        widths = {};
    }
    return widths;
}
function saveWidths() {
    try {
        localStorage.setItem(WIDTHS_KEY, JSON.stringify(widths || {}));
    }
    catch { }
}
function bindAuditColumns(scope) {
    bindColumnResize(scope, {
        rootSel: '[data-iaudit-box]',
        cols: auditColumns(WIDTHS_KEY, COLUMNS),
        onCommit: (next) => { Object.assign(columnWidths(), next); saveWidths(); },
    });
}
const cache = new Map();
const actorsCache = new Map();
const PAGE_SIZE = 25;
let page = 1;
let size = PAGE_SIZE;
let filter = { actorId: '', from: '', to: '', text: '' };
const FACETS_KEY = 'inside.inst.audit.facets';
function loadFacetsOpen() {
    try {
        const v = localStorage.getItem(FACETS_KEY);
        return v === null ? !isPhone() : v === '1';
    }
    catch {
        return !isPhone();
    }
}
let facetsOpen = loadFacetsOpen();
function setAuditPage(next) { page = Math.max(1, next); }
function setAuditSize(next) { size = next; page = 1; }
export function resetAuditPage() { page = 1; }
function auditFacetsOpen() { return facetsOpen; }
function setAuditFacetsOpen(open) {
    facetsOpen = open;
    try {
        localStorage.setItem(FACETS_KEY, open ? '1' : '0');
    }
    catch { }
}
function setAuditFilter(patch) {
    filter = { ...filter, ...patch };
    page = 1;
}
export function resetAuditFilter() {
    filter = { actorId: '', from: '', to: '', text: '' };
    page = 1;
}
function isFiltered() {
    return !!(Object.keys(filter.fields || {}).length || filter.actorId || filter.from || filter.to || filter.text.trim());
}
const KIND_LABELS = {
    created: translateText('pages.institution.created'),
    renamed: translateText('pages.renamed'),
    moved: translateText('pages.moved'),
    deleted: translateText('pages.deleted'),
    replaced: translateText('pages.replaced'),
    reordered: translateText('pages.order.changed'),
    contact_added: translateText('cards.contacts.audit.added'),
    contact_changed: translateText('cards.contacts.audit.changed'),
    contact_removed: translateText('cards.contacts.audit.removed'),
    staff_changed: translateText('pages.staff.changed'),
};
const TONES = {
    moved: 'tone-warn',
    contact_removed: 'tone-bad',
    deleted: 'tone-bad',
    replaced: 'tone-warn',
};
const moment = (iso) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(getFormatLocale(), { dateStyle: 'short', timeStyle: 'short' });
};
const baseOf = (id) => (String(id).startsWith('/') ? String(id) : `/institutions/${encodeURIComponent(id)}`);
function loadHistory(id, filter, signal) {
    return apiGet(`${baseOf(id)}/history?${historyQuery(filter)}`, signal ? { signal } : undefined);
}
export function auditOf(id, onLoad) {
    const key = `${id}|${page}|${size}|${filter.actorId}|${filter.from}|${filter.to}|${filter.text.trim()}|${JSON.stringify(filter.fields)}`;
    const hit = cache.get(key);
    if (hit) {
        if (onLoad && hit.loading)
            hit.onLoad.add(onLoad);
        return hit;
    }
    const state = {
        loading: true, error: null, items: [], total: 0, page, size,
        onLoad: new Set(onLoad ? [onLoad] : []),
    };
    cache.set(key, state);
    auditPage((args) => loadHistory(id, args), { skip: (page - 1) * size, top: size, ...filter }, definitions(), filter.fields)
        .then((body) => {
        state.items = Array.isArray(body) ? body : (body && body.items) || [];
        state.total = (((body || {}).metadata || {}).pagination || {}).total_count ?? state.items.length;
    })
        .catch((e) => { state.error = e; })
        .finally(() => {
        state.loading = false;
        const subs = [...state.onLoad];
        state.onLoad.clear();
        subs.forEach((fn) => fn());
    });
    return state;
}
export function forgetAudit(id) {
    [...cache.keys()]
        .filter((key) => key.startsWith(`${id}|`))
        .forEach((key) => cache.delete(key));
    actorsCache.delete(id);
}
export function ensureAuditActors(id, onLoad) { return actorsFor(id, onLoad); }
function actorsFor(id, onLoad) {
    const hit = actorsCache.get(id);
    if (hit) {
        if (onLoad && hit.loading)
            hit.onLoad.add(onLoad);
        return hit.items;
    }
    const state = { items: [], loading: true, onLoad: new Set(onLoad ? [onLoad] : []) };
    actorsCache.set(id, state);
    apiGet(`${baseOf(id)}/history/actors`)
        .then((body) => { state.items = Array.isArray(body) ? body : (body && body.items) || []; })
        .catch(() => { })
        .finally(() => {
        state.loading = false;
        const subs = [...state.onLoad];
        state.onLoad.clear();
        subs.forEach((fn) => fn());
    });
    return state.items;
}
const dash = '<span class="muted">—</span>';
const value = (v) => (v ? esc(v) : dash);
const td = (col, widths, html, extra = '') => `<div class="dtbl-td ${extra}" style="${cellStyle(col, widths)}">${html}</div>`;
function rowHTML(i, cols, widths) {
    const label = KIND_LABELS[i.kind] || i.kind || translateText('pages.event');
    const actor = (i.actor && i.actor.name) || translateText('pages.system');
    const cells = {
        kind: `<span class="ia-dot ${TONES[i.kind] || 'tone-ok'}"></span>${esc(label)}`,
        what: value(i.field || i.subject_title),
        old: value(i.old_value),
        new: value(i.new_value),
        actor: esc(actor),
        at: esc(moment(i.at)),
    };
    return `<div class="dtbl-tr">${cols.map((c) => td(c, widths, cells[c.key], c.key === 'at' ? 'ia-when' : '')).join('')}</div>`;
}
function definitions() {
    return auditDefs(i => i.field || i.subject_title, i => KIND_LABELS[i.kind] || i.kind || translateText('pages.event'));
}
function bindExtraFilters(scope, onChanged) {
    const root = scope.$('[data-iaudit-scope]');
    if (!root)
        return;
    const owner = root.dataset.owner;
    bindAuditTools(root, {
        key: WIDTHS_KEY, columns: COLUMNS, state: auditOf(owner), defs: definitions(), opts: { ...filter },
        fetchPage: (args) => loadHistory(owner, args), redraw: onChanged,
        actor: (a) => a?.name || translateText('pages.system'),
    });
    bindAuditFields(root, COLUMNS, definitions(), actorsFor(owner), filter.fields, filter, (args, signal) => loadHistory(owner, args, signal), fields => { setAuditFilter({ fields }); onChanged(); });
}
function feedHTML(state) {
    if (state.loading)
        return `<div class="iempty small"><b>${pageText('pages.loading.institution.history')}</b></div>`;
    if (state.error) {
        return `<div class="iempty small"><b>${pageText('pages.history.unavailable')}</b>
      <span>${pageText('pages.the.audit.storage.did.not.respond')}</span></div>`;
    }
    if (!state.items.length) {
        return isFiltered()
            ? `<div class="iempty small"><b>${pageText('pages.no.records.match.the.selected.filters')}</b></div>`
            : `<div class="iempty small"><b>${pageText('pages.no.events.yet')}</b>
        <span>${pageText('pages.detail.recent.changes.may.take.a.few.seconds.to.appear.institutions.loaded.with.th')}</span></div>`;
    }
    const cols = auditColumns(WIDTHS_KEY, COLUMNS);
    const sizes = columnWidths();
    return `<div class="ia-table-box dtbl-box" data-iaudit-box style="${columnVarsStyle(cols, sizes)}">
    ${headHTML({ cols, widths: sizes })}
    <div class="ia-rows">${state.items.map((i) => rowHTML(i, cols, sizes)).join('')}</div>
  </div>
  <div class="dtbl-foot ia-foot">${pagerHTML({
        page: state.page, pageSize: state.size, total: state.total, sizes: SIZES,
    })}</div>`;
}
export function auditHTML(state, id, onLoad) {
    actorsFor(id, onLoad);
    const open = facetsOpen;
    return `<div class="hist-scroll">
    <div>
      <div class="hist-view">
        <div class="reg-main" data-iaudit-scope data-owner="${esc(id)}">
          <button class="reg-facets-tab" data-iaudit-facets-toggle aria-controls="inst-audit-filters"
            aria-expanded="${open}" title="${open ? translateText('pages.hide.filters') : translateText('pages.show.filters')}">
            <span class="reg-facets-tab-arrow ${open ? '' : 'closed'}">◂</span>
            <span class="reg-facets-tab-label">${pageText('pages.filters')}</span>
          </button>

          <aside id="inst-audit-filters" class="reg-facets-wrap ${open ? '' : 'closed'}" data-iaudit-facets-wrap>
            <div class="reg-facets" ${isPhone() ? 'role="dialog" aria-modal="true" aria-label="Фильтры аудита"' : ''}>
              <div class="reg-mobile-filter-head"><b>${pageText('pages.filters')}</b>
                <button class="btn btn-ghost" data-iaudit-facets-close>${pageText('pages.done')}</button></div>
              ${auditRail('data-iaudit-reset', isFiltered())}
            </div>
          </aside>

          <section class="reg-body">
            <div class="hist-topline">
              <div class="search-box">
                <input class="input" data-iaudit-text placeholder="${pageText('pages.search.by.field.event.or.value')}" value="${esc(filter.text)}">
              </div>
            </div>
            ${feedHTML(state)}
          </section>
        </div>
      </div>
    </div>
  </div>`;
}
export function bindAudit(scope, onChanged) {
    bindAuditColumns(scope);
    bindExtraFilters(scope, onChanged);
    scope.$$('[data-page-to]').forEach((b) => b.onclick = () => {
        setAuditPage(Number(b.dataset.pageTo));
        onChanged();
    });
    const sizeSel = scope.$('[data-page-size]');
    if (sizeSel)
        sizeSel.onchange = () => { setAuditSize(Number(sizeSel.value)); onChanged(); };
    const tab = scope.$('[data-iaudit-facets-toggle]');
    const wrap = scope.$('[data-iaudit-facets-wrap]');
    const setOpen = (open) => {
        setAuditFacetsOpen(open);
        if (wrap)
            wrap.classList.toggle('closed', !open);
        if (!tab)
            return;
        tab.setAttribute('aria-expanded', String(open));
        tab.title = open ? translateText('pages.hide.filters') : translateText('pages.show.filters');
        const arrow = tab.querySelector('.reg-facets-tab-arrow');
        if (arrow)
            arrow.classList.toggle('closed', !open);
    };
    if (tab)
        tab.onclick = () => setOpen(!auditFacetsOpen());
    const close = scope.$('[data-iaudit-facets-close]');
    if (close)
        close.onclick = () => setOpen(false);
    if (wrap)
        wrap.onclick = (e) => { if (e.target === wrap && isPhone())
            setOpen(false); };
    const text = scope.$('[data-iaudit-text]');
    if (text)
        text.oninput = () => {
            const at = text.selectionStart;
            setAuditFilter({ text: text.value });
            onChanged();
            const again = scope.$('[data-iaudit-text]');
            if (!again)
                return;
            again.focus();
            again.setSelectionRange(at, at);
        };
    const reset = scope.$('[data-iaudit-reset]');
    if (reset)
        reset.onclick = () => { resetAuditFilter(); onChanged(); };
}
