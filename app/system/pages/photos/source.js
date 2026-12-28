import { fieldConditions, hasFields } from '../../kernel/tableFilters.js';
import { photoFields } from './filters.js';
import { isMobilePaging, mobilePageSize, saveMobilePageSize, pageSizeOk } from '../../kernel/mobilePaging.js';
import { t as translateText } from '../../localization/index.js';
import { apiGet, listQuery, ApiError } from '../../kernel/api.js';
import { onSignedIn } from '../../kernel/session.js';
export const PAGE_SIZES = [25];
const DEFAULT_PAGE_SIZE = 25;
const PAGE_SIZE_KEY = 'inside.photos.pageSize';
export function loadPageSize() {
    if (isMobilePaging())
        return mobilePageSize();
    try {
        const v = +localStorage.getItem(PAGE_SIZE_KEY);
        return PAGE_SIZES.includes(v) ? v : DEFAULT_PAGE_SIZE;
    }
    catch {
        return DEFAULT_PAGE_SIZE;
    }
}
function savePageSize(size) {
    if (isMobilePaging()) {
        saveMobilePageSize(size);
        return;
    }
    try {
        localStorage.setItem(PAGE_SIZE_KEY, String(size));
    }
    catch { }
}
const listeners = new Set();
let cache = null;
let stacks = null;
let lastError = null;
let loading = 0;
export function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
const notify = () => listeners.forEach((fn) => fn());
export function isLoading() { return loading > 0; }
export function error() { return lastError; }
const MODULE_BY_CODE = {
    Apartment: 'apartment',
    ResidentialHouse: 'residential-house',
    Civil: 'civil',
    LandPlot: 'land-plot',
    Mechanisms: 'mechanisms',
    Vehicles: 'vehicle',
};
const name = (ref) => (ref ? ref.name : '');
export function adapt(d) {
    return {
        id: String(d.id),
        cardId: d.card_id || null,
        cardItemId: d.card_item_id || null,
        typeId: MODULE_BY_CODE[d.card_type ? d.card_type.code : ''] || '',
        typeCode: d.card_type ? d.card_type.code || '' : '',
        cardType: name(d.card_type),
        eni: d.card_eni || '',
        title: d.card_title || '',
        institution: name(d.card_institution),
        category: name(d.category) || translateText('pages.no.category'),
        fileName: d.name || '',
        date: (d.doc_date || '').slice(0, 10),
        size: d.size || 0,
        url: d.url || '',
    };
}
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
const SORT_PATHS = {
    date: 'doc_date',
    added: 'confirmed_at',
    eni: 'card_eni',
};
export function orderBy(sort) {
    const path = SORT_PATHS[sort && sort.key] || 'confirmed_at';
    return `${path} ${sort && sort.dir === 'asc' ? 'asc' : 'desc'}`;
}
export function odataFilter(filter) {
    const parts = [];
    const columns = fieldConditions(photoFields, filter.fields);
    if (columns)
        parts.push(columns);
    if (filter.cardId)
        parts.push(`card_id eq ${Number(filter.cardId)}`);
    if (filter.category)
        parts.push(`category/name eq ${lit(filter.category)}`);
    if (filter.noDate)
        parts.push('doc_date eq null');
    if (filter.noItem)
        parts.push('card_item_id eq null');
    (filter.q || '').trim().split(/\s+/).filter(Boolean).forEach((word) => {
        const v = word.toLowerCase().replace(/'/g, "''");
        parts.push('('
            + [`contains(tolower(name),'${v}')`,
                `contains(tolower(category/name),'${v}')`,
                `contains(tolower(card_eni),'${v}')`,
                `contains(tolower(card_title),'${v}')`,
                `contains(tolower(card_institution/name),'${v}')`].join(' or ')
            + ')');
    });
    return parts.join(' and ');
}
export function isFilterEmpty(filter) {
    return !hasFields(filter.fields) && !filter.q && !filter.category && !filter.noDate && !filter.noItem;
}
const keyOf = (filter, sort, size) => JSON.stringify([filter, sort, size]);
function ensureCache(filter, sort, size) {
    const key = keyOf(filter, sort, size);
    if (!cache || cache.key !== key) {
        cache = { key, filter, sort, size, total: null, pages: new Map(), pending: new Set(), failed: new Set() };
    }
    return cache;
}
function loadPage(entry, page) {
    if (entry.pages.has(page) || entry.pending.has(page) || entry.failed.has(page))
        return;
    entry.pending.add(page);
    loading += 1;
    const query = listQuery({
        filter: odataFilter(entry.filter),
        orderBy: orderBy(entry.sort),
        top: entry.size,
        skip: page * entry.size,
    });
    apiGet('/photos?' + query)
        .then((body) => {
        if (cache !== entry)
            return;
        entry.total = body.metadata.pagination.total_count;
        entry.pages.set(page, (body.items || []).map(adapt));
        lastError = null;
    })
        .catch((e) => {
        if (cache !== entry)
            return;
        lastError = e instanceof ApiError ? e : new ApiError(0, 'unknown', translateText('pages.could.not.retrieve.photos'));
        entry.total = entry.total ?? 0;
        entry.failed.add(page);
    })
        .finally(() => {
        entry.pending.delete(page);
        loading -= 1;
        notify();
    });
}
export function queryPage({ filter, sort, page = 1, size = DEFAULT_PAGE_SIZE }) {
    const entry = ensureCache(filter, sort, size);
    const idx = Math.max(0, page - 1);
    loadPage(entry, idx);
    return { rows: entry.pages.get(idx) || [], total: entry.total ?? 0, ready: entry.total !== null };
}
export function total(filter, sort, size = DEFAULT_PAGE_SIZE) {
    const entry = ensureCache(filter, sort, size);
    if (entry.total === null)
        loadPage(entry, 0);
    return entry.total ?? 0;
}
export function ready(filter, sort, size = DEFAULT_PAGE_SIZE) {
    return ensureCache(filter, sort, size).total !== null;
}
const WHOLE_CHUNK = 200;
export function queryAll({ filter, sort }) {
    const entry = ensureCache(filter, sort, WHOLE_CHUNK);
    loadPage(entry, 0);
    const pages = entry.total == null ? 1 : Math.max(1, Math.ceil(entry.total / WHOLE_CHUNK));
    const rows = [];
    let complete = entry.total != null;
    for (let i = 0; i < pages; i++) {
        loadPage(entry, i);
        const got = entry.pages.get(i);
        if (got)
            rows.push(...got);
        else if (!entry.failed.has(i))
            complete = false;
    }
    return { rows, total: entry.total ?? 0, ready: entry.total !== null, complete };
}
export function refresh() {
    cache = null;
    notify();
}
export function reset() {
    cache = null;
    stacks = null;
    shotsAsked.clear();
    shotsByCard.clear();
    lastError = null;
}
onSignedIn(reset);
const stacksKeyOf = (q) => JSON.stringify(q || '');
function ensureStacks(q) {
    const key = stacksKeyOf(q);
    if (!stacks || stacks.key !== key) {
        stacks = { key, q, items: [], page: 1, pageSize: stacks ? stacks.pageSize : loadPageSize(),
            total: null, loading: false, loaded: false, error: null };
    }
    return stacks;
}
function cardsFilter(q) {
    const parts = [];
    (q || '').trim().split(/\s+/).filter(Boolean).forEach((word) => {
        const v = word.toLowerCase().replace(/'/g, "''");
        parts.push('('
            + [`contains(tolower(eni),'${v}')`,
                `contains(tolower(title),'${v}')`,
                `contains(tolower(institution/name),'${v}')`].join(' or ')
            + ')');
    });
    return parts.join(' and ');
}
const SHOTS_IN_STACK = 5;
const shotsByCard = new Map();
const shotsAsked = new Set();
export function ensureShots(list) {
    const stacks = (Array.isArray(list) ? list : [list]).filter(Boolean);
    let restored = false;
    stacks.forEach((stack) => {
        if (stack.shots)
            return;
        const known = shotsByCard.get(String(stack.cardId));
        if (known && known.length) {
            stack.shots = known;
            restored = true;
        }
    });
    if (restored)
        queueMicrotask(notify);
    const wanted = stacks.filter((i) => !i.shots && !shotsAsked.has(i.cardId));
    if (!wanted.length)
        return;
    wanted.forEach((i) => shotsAsked.add(i.cardId));
    const ids = wanted.map((i) => i.cardId).join(',');
    apiGet('/documents/stacks?' + listQuery({
        filter: `card_id in (${ids})`,
        top: wanted.length,
        extra: { per: SHOTS_IN_STACK },
    }))
        .then((body) => {
        const rows = Array.isArray(body) ? body : (body && body.items) || [];
        const byCard = new Map(rows.map((i) => [String(i.card_id), i.urls || []]));
        let changed = false;
        wanted.forEach((stack) => {
            const urls = byCard.get(String(stack.cardId));
            if (urls && urls.length) {
                shotsByCard.set(String(stack.cardId), urls);
                stack.shots = urls;
                changed = true;
            }
        });
        if (changed)
            notify();
    })
        .catch(() => { wanted.forEach((i) => shotsAsked.delete(i.cardId)); });
}
export function loadStacks(q) {
    const entry = ensureStacks(q);
    if (entry.loading)
        return entry;
    entry.loading = true;
    entry.error = null;
    loading += 1;
    const term = cardsFilter(entry.q);
    const query = listQuery({
        filter: [term, 'metrics/photos gt 0'].filter(Boolean).join(' and '),
        orderBy: 'metrics/photos desc',
        top: entry.pageSize,
        skip: (entry.page - 1) * entry.pageSize,
    });
    apiGet('/cards?' + query)
        .then((body) => {
        if (stacks !== entry)
            return;
        entry.total = body.metadata.pagination.total_count;
        entry.items = (body.items || []).map((c) => ({
            cardId: c.id,
            eni: c.eni || '',
            title: c.title || '',
            institution: (c.institution || {}).name || '',
            typeId: MODULE_BY_CODE[c.type ? c.type.code : ''] || '',
            cardType: (c.type || {}).name || '',
            count: (c.metrics || {}).photos || 0,
            shots: null,
        }));
        entry.loaded = true;
        lastError = null;
    })
        .catch((e) => {
        if (stacks !== entry)
            return;
        lastError = e instanceof ApiError ? e : new ApiError(0, 'unknown', translateText('pages.could.not.retrieve.properties.2'));
        entry.error = lastError;
        entry.items = [];
        entry.total = 0;
        entry.loaded = true;
    })
        .finally(() => {
        if (stacks === entry)
            entry.loading = false;
        loading -= 1;
        notify();
    });
    return entry;
}
export function setStacksPage(q, page) {
    const entry = ensureStacks(q);
    const last = Math.max(1, Math.ceil((entry.total || 0) / entry.pageSize));
    const next = Math.min(Math.max(1, page), last);
    if (next === entry.page)
        return entry;
    entry.page = next;
    entry.loaded = false;
    return loadStacks(q);
}
export function setStacksPageSize(q, size) {
    const entry = ensureStacks(q);
    if (!pageSizeOk(size, PAGE_SIZES) || size === entry.pageSize)
        return entry;
    entry.pageSize = size;
    savePageSize(size);
    entry.page = 1;
    entry.loaded = false;
    return loadStacks(q);
}
export function applyPageSize(size) {
    if (!pageSizeOk(size, PAGE_SIZES))
        return;
    savePageSize(size);
    if (!stacks || stacks.pageSize === size)
        return;
    stacks.pageSize = size;
    stacks.page = 1;
    stacks.loaded = false;
}
export function stacksState(q) {
    const entry = ensureStacks(q);
    if (!entry.loaded && !entry.loading)
        loadStacks(q);
    return entry;
}
