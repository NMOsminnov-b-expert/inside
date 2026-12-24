import { apiGet, apiPost, apiPut, apiDelete, listQuery } from './api.js';
import { sortedTypes } from './registry.js';
import { invalidateMetadata, onMetadataInvalidated } from './metadata.js';
export const BIT_LIMIT = 63;
const listeners = new Set();
export function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
function notify() {
    listeners.forEach((fn) => fn());
}
const MODULE_BY_CODE = {
    Apartment: 'apartment',
    ResidentialHouse: 'residential-house',
    Civil: 'civil',
    LandPlot: 'land-plot',
    Mechanisms: 'mechanisms',
    Vehicles: 'vehicle',
};
function kindLabel(code) {
    const id = MODULE_BY_CODE[code];
    const type = sortedTypes().find((t) => t.manifest.id === id);
    return type ? type.manifest.label : code;
}
function kindsOf(usedIn) {
    if (!Array.isArray(usedIn))
        return [];
    const order = sortedTypes().map((t) => t.manifest.label);
    const labels = new Set(usedIn.map((u) => kindLabel(u.kind)));
    const known = order.filter((l) => labels.has(l));
    const rest = [...labels].filter((l) => !order.includes(l)).sort((a, b) => a.localeCompare(b, 'ru'));
    return [...known, ...rest];
}
let list = [];
let loaded = false;
let loading = false;
let listError = null;
let generation = 0;
onMetadataInvalidated((reason) => {
    if (reason !== 'session')
        return;
    generation += 1;
    list = [];
    loaded = false;
    loading = false;
    listError = null;
    listPending = null;
    usage = null;
});
export function isLoading() { return loading; }
export function error() { return listError; }
export function allDictionaries() {
    if (!loaded && !loading)
        load();
    return list;
}
let listPending = null;
function load() {
    const current = generation;
    loading = true;
    listError = null;
    listPending = apiGet('/dictionaries')
        .then((body) => {
        if (current !== generation)
            return;
        const kinds = sortedTypes().length;
        list = (body.items || []).map((d) => ({
            code: d.code,
            key: d.code,
            title: d.name,
            note: '',
            kinds: kindsOf(d.used_in),
            kindCodes: (d.used_in || []).map((u) => u.kind),
            common: kindsOf(d.used_in).length === kinds,
            tree: d.hierarchical && !(d.parent_dictionaries || []).length,
            parentDicts: (d.parent_dictionaries || []).slice(),
            multi: d.multiple,
            valueCount: d.value_count,
            source: d.source || null,
            system: !!d.system,
            ownScreen: !!d.own_screen,
            editable: !!d.editable,
            pointId: d.point_id || null,
            rows: [],
            loaded: false,
        })).sort((a, b) => a.title.localeCompare(b.title, 'ru'));
        loaded = true;
    })
        .catch((e) => { if (current === generation)
        listError = e; })
        .finally(() => { if (current === generation) {
        loading = false;
        listPending = null;
        notify();
    } });
    return listPending;
}
export function ensureValues(dict, kind, withDeleted = false) {
    if (!dict)
        return [];
    const key = valuesKey(kind, withDeleted);
    if (dict.loadedKind !== key) {
        dict.loaded = false;
        dict.pending = false;
    }
    if (dict.loaded || dict.pending)
        return dict.rows;
    dict.pending = true;
    fetchValues(dict, kind, withDeleted).finally(() => { dict.pending = false; notify(); });
    return dict.rows;
}
function valuesKey(kind, withDeleted) {
    return `${kind || ''}|${withDeleted ? 'd' : ''}`;
}
function scopeFilter(kind, withDeleted) {
    return [kind ? `kind eq ${odataText(kind)}` : '', withDeleted ? 'deleted in (false,true)' : ''].filter(Boolean);
}
function fetchValues(dict, kind, withDeleted = false) {
    const filter = scopeFilter(kind, withDeleted).join(' and ');
    const q = filter ? '?' + listQuery({ filter }) : '';
    return apiGet(`/dictionaries/${encodeURIComponent(dict.code)}/values${q}`, { cache: 'no-cache' })
        .then((body) => {
        dict.loadedKind = valuesKey(kind, withDeleted);
        dict.version = body.version;
        dict.rows = toRows(body.values || [], dict.tree);
        dict.valueCount = liveValues(dict).length;
        dict.valuesError = null;
        dict.loaded = true;
    })
        .catch((e) => {
        dict.rows = [];
        dict.valuesError = e;
        dict.loaded = true;
    });
}
export function ensurePage(dict, opts) {
    if (!dict)
        return EMPTY_PAGE;
    const key = pageKey(opts);
    const was = dict.page;
    if (was && was.key === key)
        return was;
    const box = {
        key,
        rows: was ? was.rows : [],
        total: was ? was.total : 0,
        loading: true,
        error: null,
        ready: false,
    };
    dict.page = box;
    fetchPage(dict, opts, box).finally(() => { box.loading = false; notify(); });
    return box;
}
const EMPTY_PAGE = { key: '', rows: [], total: 0, loading: false, error: null, ready: true };
function pageKey({ kind = '', q = '', parentId = null, page = 1, pageSize = 25 }) {
    return [kind, q.trim().toLowerCase(), parentId || '', page, pageSize].join('|');
}
function odataText(value) {
    return `'${String(value).replace(/'/g, "''")}'`;
}
export function readValuesPage(dict, opts) {
    const { kind = '', q = '', parentId = null, page = 1, pageSize = 25 } = opts;
    const params = [];
    const filters = scopeFilter(kind, false);
    if (q.trim())
        filters.push(`contains(name,${odataText(q.trim())})`);
    if (parentId)
        filters.push(parentId === 'none' ? 'parent_id eq null' : `parent_id eq ${parentId}`);
    if (filters.length)
        params.push(`$filter=${encodeURIComponent(filters.join(' and '))}`);
    params.push(`$top=${pageSize}`);
    if (page > 1)
        params.push(`$skip=${(page - 1) * pageSize}`);
    return apiGet(`/dictionaries/${encodeURIComponent(dict.code)}/values?${params.join('&')}`, { cache: 'no-cache' });
}
function fetchPage(dict, opts, box) {
    return readValuesPage(dict, opts)
        .then((body) => {
        if (dict.page !== box)
            return;
        box.rows = toRows(body.values || [], false);
        box.total = body.total || 0;
        box.ready = true;
        if (!opts.q?.trim() && !opts.parentId)
            dict.valueCount = box.total;
    })
        .catch((e) => {
        if (dict.page !== box)
            return;
        box.rows = [];
        box.total = 0;
        box.error = e;
        box.ready = true;
    });
}
export function reloadPage(dict) {
    const box = dict && dict.page;
    if (!box)
        return Promise.resolve();
    const opts = pageOptsOf(box.key);
    dict.page = null;
    ensurePage(dict, opts);
    return Promise.resolve();
}
function pageOptsOf(key) {
    const [kind, q, parentId, page, pageSize] = key.split('|');
    return { kind, q, parentId: +parentId || null, page: +page || 1, pageSize: +pageSize || 25 };
}
export function reloadValues(dict) {
    const [kind, del] = (dict.loadedKind || '').split('|');
    const withDeleted = del === 'd';
    dict.loaded = false;
    dict.valuesError = null;
    dict.version = null;
    dict.pending = true;
    return fetchValues(dict, kind, withDeleted).finally(() => { dict.pending = false; notify(); });
}
function refreshAfterWrite(dict) {
    invalidateMetadata();
    const jobs = [];
    if (dict.page)
        jobs.push(reloadPage(dict));
    if (dict.loaded)
        jobs.push(reloadValues(dict));
    return Promise.all(jobs);
}
export function createValue(dict, { name, parentId = null, kinds = null, extra = null }) {
    return apiPost(`/dictionaries/${encodeURIComponent(dict.code)}/values`, {
        name,
        parent_id: parentId,
        ...(kinds ? { kinds } : {}),
        ...(extra || {}),
    }).then(() => refreshAfterWrite(dict));
}
export function updateValue(dict, id, { name, parentId = null, kinds = null, extra = null }) {
    return apiPut(`/dictionaries/${encodeURIComponent(dict.code)}/values/${id}`, {
        name,
        ...(parentId != null ? { parent_id: parentId } : {}),
        ...(kinds ? { kinds } : {}),
        ...(extra || {}),
    }).then(() => refreshAfterWrite(dict));
}
export function deleteValue(dict, id, replaceWith = null) {
    const q = replaceWith != null ? `?replaceWith=${encodeURIComponent(replaceWith)}` : '';
    return apiDelete(`/dictionaries/${encodeURIComponent(dict.code)}/values/${id}${q}`)
        .then(() => refreshAfterWrite(dict));
}
export function restoreValue(dict, id) {
    return apiPut(`/dictionaries/${encodeURIComponent(dict.code)}/values/${id}/restore`, {})
        .then(() => refreshAfterWrite(dict));
}
let usage = null;
let usagePending = null;
export function usageCatalog() {
    if (!usage && !usagePending) {
        const current = generation;
        usagePending = apiGet('/dictionaries/usage', { cache: 'no-cache' })
            .then((body) => {
            if (current !== generation)
                return;
            usage = {
                cards: body.cards || 0, documents: body.documents || 0, photos: body.photos || 0,
                byCode: new Map((body.items || []).map((i) => [i.code, { count: i.count, unit: i.unit }])),
            };
        })
            .catch(() => { usage = { cards: 0, documents: 0, photos: 0, byCode: new Map(), failed: true }; })
            .finally(() => { usagePending = null; notify(); });
    }
    return usage;
}
export function valuesUsage(dict) {
    if (!dict)
        return null;
    if (!dict.usage && !dict.usagePending) {
        dict.usagePending = apiGet(`/dictionaries/${encodeURIComponent(dict.code)}/usage`, { cache: 'no-cache' })
            .then((body) => {
            dict.usage = {
                count: body.count || 0, of: body.of || 0, unit: body.unit || 'card',
                byId: new Map((body.values || []).map((v) => [v.id, v.count])),
            };
        })
            .catch(() => { dict.usage = { count: 0, of: 0, unit: 'card', byId: new Map(), failed: true }; })
            .finally(() => { dict.usagePending = null; notify(); });
    }
    return dict.usage || null;
}
export function forgetUsage(dict) {
    if (dict)
        dict.usage = null;
    usage = null;
}
export function searchValues(q) {
    return apiGet(`/dictionaries/search?$search=${encodeURIComponent(q)}`, { cache: 'no-cache' })
        .then((body) => body.items || []);
}
export function reorderValues(dict, ids) {
    return apiPut(`/dictionaries/${encodeURIComponent(dict.code)}/values/order`, { value_ids: ids })
        .then(() => refreshAfterWrite(dict));
}
export function canReorder(dict) {
    return !!dict;
}
const BATCH_LIMIT = 50;
export async function loadBatch(codes, kind) {
    const list = [...new Set(codes)];
    if (list.length <= BATCH_LIMIT)
        return postBatch(list, kind);
    const parts = [];
    for (let i = 0; i < list.length; i += BATCH_LIMIT) {
        parts.push(list.slice(i, i + BATCH_LIMIT));
    }
    const answers = await Promise.all(parts.map((part) => postBatch(part, kind)));
    return Object.assign({}, ...answers);
}
const batchInFlight = new Map();
function postBatch(codes, kind) {
    const key = JSON.stringify([kind || '', [...codes].sort()]);
    const pending = batchInFlight.get(key);
    if (pending)
        return pending.then((body) => structuredClone(body));
    const p = apiPost('/dictionaries/batch', kind ? { codes, kind } : { codes }).finally(() => batchInFlight.delete(key));
    batchInFlight.set(key, p);
    return p;
}
export function toRows(values, hierarchical) {
    const row = (v) => ({
        id: v.id, name: v.name, originalName: v.original_name ?? v.name, bit: v.bit_order,
        kinds: (v.used_in || []).map((u) => u.kind),
        parentId: v.parent_id ?? null,
        manual: !!v.allows_manual_input,
        ...(v.translations ? { translations: v.translations } : {}),
        ...(v.descriptions ? { descriptions: v.descriptions } : {}),
        system: !!v.system,
        ...(v.code != null ? { code: v.code } : {}),
        ...(v.unit != null ? { unit: v.unit } : {}),
        ...(v.land ? { land: true } : {}),
        deleted: !!v.deleted,
    });
    if (!hierarchical) {
        return values.map(row);
    }
    const children = new Map();
    const roots = [];
    values.forEach((v) => {
        if (v.parent_id == null) {
            roots.push(v);
            return;
        }
        if (!children.has(v.parent_id))
            children.set(v.parent_id, []);
        children.get(v.parent_id).push(v);
    });
    const rows = [];
    const shown = new Set();
    roots.forEach((root) => {
        rows.push({ ...row(root), grp: true, open: true });
        shown.add(root.id);
        (children.get(root.id) || []).forEach((child) => {
            rows.push(row(child));
            shown.add(child.id);
        });
    });
    values.forEach((v) => {
        if (!shown.has(v.id))
            rows.push(row(v));
    });
    return rows;
}
export function liveValues(dict) {
    return (dict.rows || []).filter((r) => !r.grp && !r.deleted);
}
export function valueLabel(value) {
    if (!value)
        return '';
    const name = typeof value === 'string' ? value : value.name || '';
    return value && value.deleted ? `${name} (удалён)` : name;
}
