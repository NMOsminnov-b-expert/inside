import { inspectorNames } from '../../kernel/cardInspectors.js';
import { fieldConditions } from '../../kernel/tableFilters.js';
import { t as translateText } from '../../localization/index.js';
import { session, onSignedIn } from '../../kernel/session.js';
import { apiGet, apiPost, listQuery, ApiError, isAborted } from '../../kernel/api.js';
import { sortedTypes } from '../../kernel/registry.js';
import { refreshInstitutions } from '../../kernel/institutions.js';
import { parseSearch } from './search.js';
import { registryFields, colFiltersOData, liveColFilters } from './colFilters.js';
import { shownOfCode, labelOfCode } from '../../modules/civil/card/typology.js';
import { EMPTY, emptyLabel, odataAnyOf } from '../../kernel/emptyOption.js';
import { SOURCE_FLAGS } from './state.js';
const DEFAULT_PAGE = 50;
const listeners = new Set();
let cache = null;
let facetsCache = null;
let lastError = null;
let loading = 0;
export function onChange(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
function notify() {
    listeners.forEach((fn) => fn());
}
export function isRefreshing() {
    return !!cache && [...cache.pending].some(page => cache.pages.has(page));
}
export function isLoading() { return loading > 0; }
export function error() { return lastError; }
const keyFilter = (filter) => ({ ...filter, cols: liveColFilters(filter) });
function keyOf(filter, sort, size) {
    return JSON.stringify([keyFilter(filter), sort, size]);
}
const SORT_PATHS = {
    updatedAt: 'updated',
    eni: 'eni',
    title: 'title',
    status: 'status/sort_order',
    area: 'metrics/area',
    landArea: 'metrics/land_area',
    oiCount: 'metrics/oi_count',
    pendingNotes: 'metrics/pending_notes',
    specials: 'flags/specials',
};
export function orderBy(sort) {
    const path = SORT_PATHS[sort && sort.key] || 'updated';
    return `${path} ${sort && sort.dir === 'asc' ? 'asc' : 'desc'}`;
}
const FLAG_PATHS = {
    ml: 'flags/ml',
    srcMl: 'flags/source_ml',
    srcInventory: 'flags/source_inventory',
    srcManual: 'flags/source_manual',
    mlUnverified: 'flags/ml_unverified',
    mlEni: 'flags/ml_eni',
    mlTitle: 'flags/ml_title',
    mlFull: 'flags/ml_full',
    kindUndefined: 'flags/kind_undefined',
    defects: 'flags/defects',
    pendingNotes: 'flags/pending_notes',
    specials: 'flags/specials',
    unassignedPhotos: 'flags/unassigned_photos',
    noResponsible: 'flags/no_responsible',
    noCod: 'flags/no_cod',
    noOp: 'flags/no_op',
    noInsp: 'flags/no_insp',
    noAppr: 'flags/no_appr',
};
const SEARCH_PATHS = [
    'eni', 'title', 'subordination/name',
    'institution/name',
    'responsible/gov/name', 'responsible/cod/name',
    'responsible/appr/name', 'responsible/insp/name',
];
const MOVABLE_CODES = { vehicle: 'Vehicles', mechanisms: 'Mechanisms' };
const SEARCH_PATHS_MOV = ['title', 'reg_no', 'vin', 'makes', 'institution/name'];
function searchFilter(term, tab) {
    const { text, digits } = parseSearch(term);
    if (!text)
        return '';
    const v = text.replace(/'/g, "''");
    const movable = !!tab && tab !== 'estate';
    const paths = movable ? SEARCH_PATHS_MOV : tab ? SEARCH_PATHS : [...new Set([...SEARCH_PATHS, ...SEARCH_PATHS_MOV])];
    const byField = paths.map((path) => `contains(tolower(${path}),'${v}')`);
    if (movable)
        return '(' + byField.join(' or ') + ')';
    if (digits)
        byField.push(`contains(eni,'${digits}')`);
    return '(' + byField.join(' or ') + ')';
}
export function odataFilter(filter) {
    const parts = [];
    const anyOf = (path, values) => {
        if (!values || !values.length)
            return;
        parts.push('(' + values.map((v) => `${path} eq ${v}`).join(' or ') + ')');
    };
    anyOf('status/id', filter.status);
    if (filter.typeId && filter.typeId.length) {
        parts.push('(' + filter.typeId.map((v) => {
            const [id, buildingType] = String(v).split(':');
            return buildingType ? `(type/id eq ${id} and building_type eq '${buildingType.replace(/'/g, "''")}')` : `type/id eq ${id}`;
        }).join(' or ') + ')');
    }
    [['region/id', filter.region], ['city/id', filter.city], ['institution/id', filter.institution],
        ['responsible/op/id', filter.op], ['responsible/cod/id', filter.cod]]
        .forEach(([path, values]) => { const cond = odataAnyOf(path, values); if (cond)
        parts.push(cond); });
    if (filter.insp?.length) {
        const options = filter.insp.map(id => id === EMPTY ? 'flags/no_insp eq true'
            : `(responsible/insp/id eq ${id} or inspectors/any(v:v/id eq ${id}))`);
        parts.push(`(${options.join(' or ')})`);
    }
    const sources = (filter.flags || []).filter((flag) => SOURCE_FLAGS.includes(flag)).map((flag) => `${FLAG_PATHS[flag]} eq true`);
    if (sources.length)
        parts.push(sources.length > 1 ? `(${sources.join(' or ')})` : sources[0]);
    (filter.flags || []).filter((flag) => !SOURCE_FLAGS.includes(flag)).forEach((flag) => {
        const path = FLAG_PATHS[flag];
        if (path)
            parts.push(`${path} eq true`);
    });
    const search = searchFilter(filter.q, filter.tab);
    if (search)
        parts.push(search);
    if (filter.tab === 'estate')
        parts.push('movable eq false');
    else if (filter.tab)
        parts.push(`type/code eq '${MOVABLE_CODES[filter.tab] || filter.tab}'`);
    const mine = mineFilter(filter.mine);
    if (mine)
        parts.push(mine);
    const stale = staleFilter(filter.staleDays);
    if (stale)
        parts.push(stale);
    const conditions = fieldConditions(registryFields(filter.tab), filter.fields);
    if (conditions)
        parts.push(conditions);
    parts.push(...colFiltersOData(filter));
    return parts.join(' and ');
}
const MINE_PATHS = {
    insp: ['responsible/insp/id'],
    appr: ['responsible/appr/id'],
    cod: ['responsible/cod/id'],
    gov: ['responsible/gov/id'],
    op: ['responsible/op/id'],
    any: ['responsible/insp/id', 'responsible/appr/id', 'responsible/cod/id', 'responsible/gov/id', 'responsible/op/id'],
};
function mineFilter(mine) {
    if (!mine)
        return '';
    const userId = session.state.userId;
    if (!userId)
        return '';
    const paths = MINE_PATHS[mine.role] || MINE_PATHS.any;
    return '(' + paths.map((p) => p === 'responsible/insp/id' ? `(${p} eq ${userId} or inspectors/any(v:v/id eq ${userId}))` : `${p} eq ${userId}`).join(' or ') + ')';
}
function staleFilter(days) {
    if (!days)
        return '';
    const edge = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
    return `updated lt ${edge.toISOString()}`;
}
const MODULE_BY_CODE = {
    Apartment: 'apartment',
    ResidentialHouse: 'residential-house',
    Civil: 'civil',
    LandPlot: 'land-plot',
    Mechanisms: 'mechanisms',
    Vehicles: 'vehicle',
    Undefined: 'civil',
};
function moduleOf(code) {
    const id = MODULE_BY_CODE[code];
    return sortedTypes().find((t) => t.manifest.id === id) || null;
}
function nameOf(ref) { return ref ? ref.name : ''; }
export function adapt(row) {
    const module = moduleOf(row.type && row.type.code);
    const m = row.metrics || {};
    const f = row.flags || {};
    return {
        id: row.id,
        typeId: module ? module.manifest.id : '',
        typeLabel: nameOf(row.type),
        buildingType: row.building_type || '',
        buildingLabel: labelOfCode(row.building_type),
        typeIcon: module ? module.manifest.id : '',
        title: row.title || '',
        movable: !!row.movable,
        regNo: row.reg_no || '',
        plate: row.plate || '',
        vin: row.vin || '',
        makes: row.makes || '',
        totals: row.movable_totals ? {
            positions: row.movable_totals.positions || 0,
            accountCode: row.movable_totals.account_code || '',
            qty: row.movable_totals.quantity || 0,
            cost: row.movable_totals.balance_cost ?? null,
        } : null,
        subtitle: nameOf(row.institution),
        eni: row.eni || '',
        mlUrl: row.ml_url || '',
        status: nameOf(row.status),
        statusId: row.status ? row.status.id : null,
        returnReason: row.return_reason || '',
        city: nameOf(row.city),
        institution: nameOf(row.institution),
        subordination: nameOf(row.subordination),
        owners: row.owners || [],
        users: row.users || [],
        purposeTP: row.purpose_tp || '',
        resp: {
            gov: nameOf(row.responsible && row.responsible.gov),
            cod: nameOf(row.responsible && row.responsible.cod),
            op: nameOf(row.responsible && row.responsible.op),
            appr: nameOf(row.responsible && row.responsible.appr),
            insp: inspectorNames(row),
        },
        letters: row.letters || [],
        items: row.items || [],
        metrics: {
            area: m.area || 0,
            landArea: m.land_area || 0,
            areaSource: m.area_source || null,
            landAreaSource: m.land_area_source || null,
            oiCount: m.oi_count || 0,
            photos: m.photos || 0,
            docs: m.docs || 0,
            pendingNotes: m.pending_notes || 0,
        },
        flags: {
            ml: !!f.ml,
            mlStage: {
                status: row.status ? row.status.id : null,
                movable: !!row.movable,
                total: m.oi_to_certify || 0,
                done: m.oi_certified || 0,
            },
            mlUnverified: !!f.ml_unverified,
            mlEni: !!f.ml_eni,
            mlTitle: !!f.ml_title,
            mlFull: !!f.ml_full,
            kindUndefined: !!f.kind_undefined,
            defects: !!f.defects,
            pendingNotes: !!f.pending_notes,
            specials: !!f.specials,
            unassignedPhotos: !!f.unassigned_photos,
            noResponsible: !!f.no_responsible,
            noCod: !!f.no_cod,
            noOp: !!f.no_op,
            noInsp: !!f.no_insp,
            noAppr: !!f.no_appr,
        },
        updatedAt: row.updated || '',
    };
}
function ensureCache(filter, sort, size = DEFAULT_PAGE) {
    const key = keyOf(filter, sort, size);
    if (!cache || cache.key !== key) {
        cache?.ctl.abort();
        cache = { key, filter, sort, size, total: null, pages: new Map(), pending: new Set(), failed: new Set(), ctl: new AbortController() };
    }
    return cache;
}
function loadPage(entry, page) {
    const revalidate = !!(entry.stale && entry.stale.has(page));
    if ((entry.pages.has(page) && !revalidate) || entry.pending.has(page) || entry.failed.has(page))
        return;
    if (revalidate)
        entry.stale.delete(page);
    entry.pending.add(page);
    if (!revalidate)
        loading += 1;
    const query = listQuery({
        filter: odataFilter(entry.filter),
        orderBy: orderBy(entry.sort),
        top: entry.size,
        skip: page * entry.size,
    });
    apiGet('/cards?' + query, { signal: entry.ctl.signal })
        .then((body) => {
        if (cache !== entry)
            return;
        entry.total = body.metadata.pagination.total_count;
        entry.pages.set(page, (body.items || []).map(adapt));
        lastError = null;
    })
        .catch((e) => {
        if (cache !== entry || isAborted(e))
            return;
        if (revalidate)
            return;
        lastError = e instanceof ApiError ? e : new ApiError(0, 'unknown', translateText('pages.could.not.retrieve.registry'));
        entry.total = entry.total ?? 0;
        entry.failed.add(page);
    })
        .finally(() => {
        entry.pending.delete(page);
        if (!revalidate)
            loading -= 1;
        notify();
    });
}
export function queryPage({ filter, sort, offset = 0, limit = 60, size = DEFAULT_PAGE }) {
    const entry = ensureCache(filter, sort, size);
    const first = Math.floor(offset / entry.size);
    const wanted = Math.floor((offset + limit - 1) / entry.size);
    const last = entry.total === null
        ? wanted
        : Math.min(wanted, Math.floor(Math.max(0, entry.total - 1) / entry.size));
    for (let page = first; page <= last; page++)
        loadPage(entry, page);
    const rows = [];
    for (let i = offset; i < offset + limit; i++) {
        const page = entry.pages.get(Math.floor(i / entry.size));
        const row = page ? page[i % entry.size] : null;
        if (!row)
            break;
        rows.push(row);
    }
    return { rows, total: entry.total ?? 0, ready: entry.total !== null };
}
export function loaded(filter, sort, size = DEFAULT_PAGE) {
    const entry = ensureCache(filter, sort, size);
    let count = 0;
    for (let page = 0; entry.pages.has(page); page++) {
        const rows = entry.pages.get(page);
        count += rows.length;
        if (rows.length < entry.size)
            break;
    }
    return { count, total: entry.total, pending: entry.pending.size > 0, failed: entry.failed.size > 0 };
}
export function total(filter, sort, size = DEFAULT_PAGE) {
    const entry = ensureCache(filter, sort, size);
    if (entry.total === null)
        loadPage(entry, 0);
    return entry.total ?? 0;
}
const EMPTY_FACETS = {
    typeId: [], status: [], region: [], institution: [], city: [], insp: [], op: [], cod: [], flags: {}, slices: {},
};
const FACET_FIELDS = {
    status: 'status', typeId: 'type', region: 'region',
    city: 'city', institution: 'institution', insp: 'inspector', op: 'operator', cod: 'cod',
};
const EMPTY_FACETS_OF = ['region', 'city', 'institution', 'insp', 'op', 'cod'];
const FLAG_KEYS = {
    ml: 'ml', ml_unverified: 'mlUnverified', ml_eni: 'mlEni', ml_title: 'mlTitle', ml_full: 'mlFull',
    kind_undefined: 'kindUndefined', defects: 'defects',
    pending_notes: 'pendingNotes', specials: 'specials', unassigned_photos: 'unassignedPhotos',
    no_responsible: 'noResponsible', no_cod: 'noCod', no_op: 'noOp', no_insp: 'noInsp', no_appr: 'noAppr',
    source_ml: 'srcMl', source_inventory: 'srcInventory', source_manual: 'srcManual',
};
export function facets(filter) {
    const key = JSON.stringify(keyFilter(filter));
    const revalidate = !!(facetsCache && facetsCache.key === key && facetsCache.stale && !facetsCache.pending);
    if (!facetsCache || facetsCache.key !== key || revalidate) {
        if (!revalidate)
            facetsCache?.ctl?.abort();
        const ctl = new AbortController();
        const data = facetsCache?.tab === filter.tab ? facetsCache?.data : null;
        const entry = { key, tab: filter.tab, data, pending: true, ctl };
        facetsCache = entry;
        if (!revalidate)
            loading += 1;
        Promise.all([apiGet('/cards/facets?' + listQuery({ filter: odataFilter(filter) }), { signal: ctl.signal }), ensureCardTypes().catch(() => [])])
            .then(([body, types]) => {
            if (facetsCache !== entry)
                return;
            entry.data = translateFacets(body, types);
        })
            .catch(() => {
            if (facetsCache !== entry)
                return;
            if (!revalidate)
                entry.data = EMPTY_FACETS;
        })
            .finally(() => {
            if (facetsCache === entry)
                entry.pending = false;
            if (!revalidate)
                loading -= 1;
            notify();
        });
    }
    return (facetsCache && facetsCache.data) || EMPTY_FACETS;
}
const BUILDING_ORDER = ['Civil', 'Production', 'Other', 'CivilProduction', 'CivilOther', 'ProductionOther', 'Mixed', 'Undefined'];
function translateFacets(body, types = []) {
    const out = { flags: {}, slices: body.slices || {} };
    Object.entries(FACET_FIELDS).forEach(([front, server]) => {
        out[front] = (body[server] || []).map((i) => ({
            value: String(i.id), label: i.name, n: i.count,
        }));
        if (EMPTY_FACETS_OF.includes(front))
            out[front].unshift({ value: EMPTY, label: emptyLabel(), n: (body.empty || {})[server] || 0, empty: true });
    });
    const civil = types.find((i) => i.code === 'Civil');
    const split = (body.building_type || []).filter((i) => i.count > 0)
        .sort((a, b) => BUILDING_ORDER.indexOf(a.code) - BUILDING_ORDER.indexOf(b.code));
    if (civil && split.length) {
        out.typeId = out.typeId.flatMap((e) => e.value !== String(civil.id) ? [e]
            : split.map((i) => ({ value: `${civil.id}:${i.code}`, label: shownOfCode(i.code), n: i.count })));
    }
    (body.flags || []).forEach((i) => {
        const key = FLAG_KEYS[i.code];
        if (key)
            out.flags[key] = i.count;
    });
    return out;
}
let typesPending = null;
let serverTypes = null;
function ensureCardTypes() {
    if (serverTypes)
        return Promise.resolve(serverTypes);
    if (typesPending)
        return typesPending;
    typesPending = apiGet('/cards/types')
        .then((body) => { serverTypes = body.items || []; return serverTypes; })
        .finally(() => { typesPending = null; });
    return typesPending;
}
export async function createCard(typeCode, fields) {
    const types = await ensureCardTypes();
    const type = types.find((t) => t.code === typeCode);
    if (!type)
        throw new Error(translateText('pages.the.server.does.not.recognize.this.appraisal.object.kind'));
    const created = await apiPost('/cards', { type_id: type.id, ...fields });
    refreshInstitutions().catch(() => { });
    return created;
}
export function slices() {
    return (facetsCache && facetsCache.data && facetsCache.data.slices) || {};
}
const noMatches = () => ({ eni: [], address: [], institution: [], letter: [] });
let locateCache = { term: null, data: noMatches(), ready: Promise.resolve(noMatches()) };
export function locate(term) {
    const q = (term || '').trim();
    if (!q)
        return noMatches();
    if (locateCache.term !== q) {
        const entry = { term: q, data: noMatches(), ready: null };
        entry.ready = apiGet('/cards/locate?' + listQuery({ extra: { $search: q } }))
            .then((body) => {
            if (locateCache !== entry)
                return noMatches();
            entry.data = body || noMatches();
            notify();
            return entry.data;
        })
            .catch(() => noMatches());
        locateCache = entry;
    }
    return locateCache.data;
}
export function locateReady(term) {
    const q = (term || '').trim();
    if (!q)
        return Promise.resolve(noMatches());
    locate(q);
    return locateCache.ready;
}
export function summaryById(id) {
    if (!cache)
        return null;
    const key = Number(id);
    for (const page of cache.pages.values()) {
        const row = page.find((i) => i.id === key);
        if (row)
            return row;
    }
    return null;
}
export function retryFailed() {
    if (cache)
        cache.failed.clear();
    lastError = null;
}
export function reset({ keep = false } = {}) {
    lastError = null;
    if (keep && cache) {
        cache.stale = new Set(cache.pages.keys());
        cache.failed.clear();
        if (facetsCache && facetsCache.data)
            facetsCache.stale = true;
        return;
    }
    cache = null;
    if (facetsCache && facetsCache.data)
        facetsCache.stale = true;
}
onSignedIn(() => { reset(); facetsCache = null; notify(); });
