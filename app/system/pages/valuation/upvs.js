import { apiGet, listQuery } from '../../kernel/api.js';
import { esc } from '../../kernel/dom.js';
import { t, pageText } from '../../localization/index.js';
const UPVS_PAGE = 50;
const ORDER = 'collection,section,table_no,name';
export async function searchUpvs(q, skip = 0, top = UPVS_PAGE, filter = null) {
    const query = listQuery({ filter, top, skip, orderBy: ORDER, extra: { $search: (q || '').trim() || null } });
    const body = await apiGet('/cost/upvs-tables?' + query);
    const items = Array.isArray(body) ? body : (body && body.items) || [];
    const total = body && body.metadata && body.metadata.pagination && body.metadata.pagination.total_count;
    return { items, total: total ?? items.length };
}
const odataText = (v) => `'${String(v).replace(/'/g, "''")}'`;
export async function collectionTables(code) {
    const filter = `collection eq ${odataText(code)}`;
    const first = await searchUpvs('', 0, 200, filter);
    let items = first.items;
    while (items.length < first.total) {
        const next = await searchUpvs('', items.length, 200, filter);
        if (!next.items.length)
            break;
        items = items.concat(next.items);
    }
    return items;
}
let collectionsPending = null;
export function upvsCollections() {
    if (!collectionsPending) {
        collectionsPending = apiGet('/cost/upvs-collections')
            .then((rows) => (Array.isArray(rows) ? rows : (rows && rows.items) || []).map((c) => ({ code: c.collection, count: c.count, withCost: c.with_cost ?? null, weightsOnly: c.weights_only ?? null, info: collectionOf(c) })))
            .catch((e) => { collectionsPending = null; throw e; });
    }
    return collectionsPending;
}
export const getUpvs = (id) => apiGet(`/cost/upvs-tables/${encodeURIComponent(id)}`);
const clean = (text) => String(text || '').replace(/\s+/g, ' ').trim().replace(/[,;]$/, '');
export const sectionText = clean;
const sectionShort = (section) => {
    const m = String(section || '').match(/^(отдел|раздел|глава)\s+([IVXLCDM\d]+)/i);
    return m ? `${m[1].toLowerCase()} ${m[2]}` : '';
};
function collectionOf(tb) {
    const raw = String(tb.collection_name || '');
    const m = raw.match(/^Сборник\s+(\S+?)(?:\s*\[[^\]]*\])?\s*(?:—|-)\s*(.*)$/);
    const no = m ? m[1] : String(tb.collection || '').replace(/[A-Za-zА-Яа-я]+$/, '');
    let title = m ? m[2] : raw;
    if (/раздел без кода серии/i.test(title))
        title = '';
    title = clean(title).replace(/[,.]\s*$/, '');
    return { no, title, code: tb.collection || '' };
}
export function collectionText(tb) {
    const c = collectionOf(tb);
    return t('cost.upvs.collectionNo', { no: c.no || c.code || '—' }) + (c.title ? ` · ${c.title}` : '');
}
export function upvsRef(tb) {
    const c = collectionOf(tb);
    return [
        c.no ? t('cost.upvs.collectionNo', { no: c.no }) + (c.code && c.code !== c.no ? ` (${c.code})` : '') : c.code,
        tb.volume ? t('cost.upvs.volume', { v: tb.volume }) : '',
        sectionShort(tb.section),
        tb.table_no ? t('cost.upvs.table', { v: tb.table_no }) : '',
        tb.variant ? t('cost.upvs.variantOf', { v: tb.variant }) : '',
    ].filter(Boolean).join(' · ');
}
export const upvsName = (tb) => clean(tb.name) || '—';
export function descriptionHTML(text) {
    return String(text || '').split(/\n+/).map((line) => line.trim()).filter(Boolean).map((line) => {
        const parts = line.split(/(?<=\.)\s+(?=[А-ЯЁA-Z])/).map((p) => p.trim()).filter(Boolean);
        return parts.length > 1
            ? `<ul class="va-desc-list">${parts.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`
            : `<p class="va-desc-p">${esc(line)}</p>`;
    }).join('');
}
export function upvsLabel(tb) {
    return `${upvsName(tb)} — ${upvsRef(tb)}`;
}
export function upvsCurrentHTML(tb) {
    return `<span class="va-upvs-cur">
    <b class="va-upvs-name">${esc(upvsName(tb))}</b>
    <span class="va-upvs-ref">${esc([collectionText(tb), sectionText(tb.section), tb.table_no ? t('cost.upvs.table', { v: tb.table_no }) : ''].filter(Boolean).join(' · '))}</span>
  </span>`;
}
const SECTION_SEP = ' · ';
const sectionPath = (section) => String(section || '').split(SECTION_SEP).map((x) => clean(x)).filter(Boolean);
export function groupTables(items) {
    const cols = [];
    const byCode = new Map();
    const node = (parent, key, title) => {
        let n = parent.children.find((c) => c.key === key);
        if (!n) {
            n = { key, title, children: [], tables: [], count: 0 };
            parent.children.push(n);
        }
        return n;
    };
    items.forEach((tb) => {
        let col = byCode.get(tb.collection);
        if (!col) {
            col = { code: tb.collection, info: collectionOf(tb), key: tb.collection, children: [], tables: [], count: 0 };
            byCode.set(tb.collection, col);
            cols.push(col);
        }
        let at = col;
        const trail = [col];
        sectionPath(tb.section).forEach((part, i, all) => {
            at = node(at, `${col.code}|${all.slice(0, i + 1).join(SECTION_SEP)}`, part);
            trail.push(at);
        });
        const tKey = `${tb.table_no || ''}|${tb.source_topic || tb.name || ''}`;
        let tbl = at.tables.find((x) => x.key === tKey);
        if (!tbl) {
            tbl = { key: tKey, no: tb.table_no || '', name: upvsName(tb), variants: [] };
            at.tables.push(tbl);
        }
        if (tbl.variants.length === 0)
            trail.forEach((n) => { n.count += 1; });
        tbl.variants.push(tb);
    });
    const nat = (a, b) => String(a).localeCompare(String(b), 'ru', { numeric: true });
    const tidy = (n) => {
        n.tables.sort((a, b) => nat(a.no, b.no) || nat(a.name, b.name));
        n.tables.forEach((tb) => tb.variants.sort((a, b) => nat(a.variant || '', b.variant || '')));
        n.children.forEach(tidy);
    };
    cols.forEach(tidy);
    return cols;
}
export function sectionKeys(tb) {
    return sectionPath(tb.section).map((_, i, all) => `${tb.collection}|${all.slice(0, i + 1).join(SECTION_SEP)}`);
}
export const SERIES = ['industrial', 'budget', 'other'];
export const seriesOf = (code) => (/H$/i.test(code || '') ? 'industrial' : /B$/i.test(code || '') ? 'budget' : 'other');
const seriesHeadHTML = (key) => `<div class="u-series" role="presentation">${esc(t('cost.upvs.series.' + key))}</div>`;
function collectionRowHTML(info, count = null) {
    const full = [t('cost.upvs.collectionNo', { no: info.no || info.code }), info.title].filter(Boolean).join(' · ');
    return `<div class="u-row u-col-row" title="${esc(full)}">
    <span class="u-num">${esc(String(info.no || info.code).padStart(2, '0'))}</span>
    <span class="u-name">${esc(info.title || full)}</span>${count != null ? `<span class="u-count">${count}</span>` : ''}
  </div>`;
}
function sectionRowHTML(title, count = null) {
    return `<div class="u-row u-sec-row" title="${esc(title)}">
    <span class="u-name">${esc(title)}</span>${count != null ? `<span class="u-count">${count}</span>` : ''}
  </div>`;
}
function tableRowHTML(tbl, selectedId) {
    const chosen = tbl.variants.find((v) => String(v.id) === String(selectedId));
    const target = chosen || tbl.variants[0];
    const on = !!chosen;
    return `<button type="button" role="option" class="u-row u-tbl-row${on ? ' on' : ''}" data-upvs-pick="${esc(target.id)}" aria-selected="${on}">
    <span class="u-no">${tbl.no ? esc(tbl.no) : '—'}</span><span class="u-tname" title="${esc(tbl.name)}">${esc(tbl.name)}</span></button>`;
}
function sectionsHTML(parent, selectedId) {
    const rows = parent.tables.map((tb) => tableRowHTML(tb, selectedId)).join('');
    const nodes = parent.children.map((n) => `<div class="u-node">${sectionRowHTML(n.title, n.count)}
      <div class="u-kids">${sectionsHTML(n, selectedId)}</div></div>`).join('');
    return nodes + rows;
}
export function tablesTreeHTML(items, selectedId) {
    const cols = groupTables(items);
    return SERIES.map((ser) => {
        const list = cols.filter((c) => seriesOf(c.code) === ser);
        if (!list.length)
            return '';
        return seriesHeadHTML(ser) + list.map((c) => `<div class="u-node">${collectionRowHTML(c.info, c.count)}
      <div class="u-kids">${sectionsHTML(c, selectedId)}</div></div>`).join('');
    }).join('');
}
export function upvsResultsHTML(state, selectedId = null) {
    if (state.error)
        return `<div class="va-pick-msg va-err">${esc(state.error)}</div>`;
    if (!state.items.length) {
        return `<div class="va-pick-msg muted">${state.loading ? pageText('cost.loading') : pageText('cost.upvs.nothing')}</div>`;
    }
    const more = state.items.length < state.total
        ? `<button type="button" class="btn btn-ghost btn-sm va-pick-more" data-upvs-more${state.loading ? ' disabled' : ''}>${pageText('cost.upvs.more', { shown: state.items.length, total: state.total })}</button>` : '';
    return `<div class="u-tree">${tablesTreeHTML(state.items, selectedId)}</div>${more}`;
}
const odataEq = (field, v) => (v == null || v === '' ? `${field} eq null` : `${field} eq '${String(v).replace(/'/g, "''")}'`);
export async function upvsVariants(tb) {
    if (!tb)
        return [];
    const filter = [odataEq('collection', tb.collection), odataEq('section', tb.section), odataEq('table_no', tb.table_no)].join(' and ');
    const page = await searchUpvs('', 0, 50, filter);
    return page.items
        .filter((x) => !tb.source_topic || !x.source_topic || x.source_topic === tb.source_topic)
        .sort((a, b) => String(a.variant || '').localeCompare(String(b.variant || ''), 'ru', { numeric: true }));
}
export function variantSwitchHTML(variants, currentId, attr, className = 'va-variants') {
    if (!variants || variants.length < 2)
        return '';
    return `<div class="tabs ${className}" role="tablist" aria-label="${pageText('cost.upvs.variant')}">
    <span class="va-variants-lbl">${pageText('cost.upvs.variant')}</span>
    ${variants.map((v) => {
        const on = String(v.id) === String(currentId);
        return `<button type="button" class="tab${on ? ' active' : ''}" role="tab" aria-selected="${on}" ${attr}="${esc(v.id)}">${esc(v.variant || "")}</button>`;
    }).join('')}</div>`;
}
const EXT_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>';
export function sourceLinkHTML(tb) {
    if (!tb || !tb.source_url || !/^https?:\/\//i.test(tb.source_url))
        return '';
    return `<a class="btn btn-ghost btn-sm va-source" href="${esc(tb.source_url)}" target="_blank" rel="noopener noreferrer"
    title="${pageText('cost.upvs.openSourceHint')}">${EXT_ICON}${pageText('cost.upvs.openSource')}</a>`;
}
export function createUpvsSearch(onChange) {
    const state = { q: '', items: [], total: 0, loading: false, error: '' };
    let seq = 0;
    let timer = 0;
    async function run(append) {
        const my = ++seq;
        state.loading = true;
        state.error = '';
        onChange(false);
        try {
            const page = await searchUpvs(state.q, append ? state.items.length : 0);
            if (my !== seq)
                return;
            state.items = append ? state.items.concat(page.items) : page.items;
            state.total = page.total;
        }
        catch (e) {
            if (my !== seq)
                return;
            state.error = (e && e.message) || t('cost.loadError');
        }
        state.loading = false;
        onChange(true);
    }
    return {
        state,
        search(q) {
            state.q = q;
            clearTimeout(timer);
            timer = setTimeout(() => run(false), 250);
        },
        now() { clearTimeout(timer); return run(false); },
        more() { if (!state.loading)
            run(true); },
        stop() { clearTimeout(timer); seq += 1; },
    };
}
