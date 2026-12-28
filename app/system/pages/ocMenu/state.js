import { fieldsFromQuery, hasFields } from '../../kernel/tableFilters.js';
import { isMobilePaging, mobilePageSize, saveMobilePageSize } from '../../kernel/mobilePaging.js';
import { PAGE_SIZES, DEFAULT_PAGE_SIZE } from '../../kernel/dataTable.js';
import { loadLayout } from '../../kernel/layoutMemory.js';
import { t as translateText } from '../../localization/index.js';
import { session, ROLES, myRoles, can } from '../../kernel/session.js';
import { loadColumns, saveColumns, clearColumns } from '../../kernel/columns.js';
import { getType } from '../../kernel/registry.js';
import { normalizeRegistryKind, registryKindOfType } from '../../kernel/router.js';
import { registryFields, colFiltersToQuery, colFiltersFromQuery } from './colFilters.js';
export { ROLES };
const ROLE_SLICES = {
    any: ['my-insp', 'my-appr', 'my-cod', 'my-op', 'my-all'],
    insp: ['my-insp', 'my-all'],
    appr: ['my-appr', 'my-all'],
    cod: ['my-cod', 'my-all'],
    op: ['my-op', 'my-all'],
    gov: ['my-all'],
    admin: ['my-insp', 'my-appr', 'my-cod', 'my-op', 'my-all'],
};
function roleSlices(key) {
    return ROLE_SLICES[key] || ROLE_SLICES.any;
}
export function myPerms() {
    const roles = myRoles();
    if (!roles.length)
        return { slices: [], create: false, assignInsp: false, setStatus: false, remove: false };
    const slices = roles.reduce((acc, r) => [...new Set([...acc, ...roleSlices(r.key)])], []);
    return {
        slices,
        create: can('create_cards'),
        assignInsp: can('edit_cards'),
        setStatus: can('move_status'),
        remove: can('delete_cards'),
    };
}
export const SOURCE_FLAGS = ['srcMl', 'srcInventory', 'srcManual'];
export const SOURCE_LABELS = {
    srcMl: translateText('ml.source.ml'),
    srcInventory: translateText('ml.source.inventory'),
    srcManual: translateText('ml.source.manual'),
};
export const FLAG_LABELS = {
    specials: translateText('pages.special.features'),
    pendingNotes: translateText('pages.pending.notes'),
    unassignedPhotos: translateText('pages.unassigned.photos'),
    mlUnverified: translateText('ml.slice.pending'),
    mlEni: translateText('ml.slice.eni'),
    mlTitle: translateText('ml.slice.title'),
    mlFull: translateText('ml.slice.full'),
    kindUndefined: translateText('ml.slice.undefined'),
    defects: translateText('pages.technical.passport.photo.discrepancy.2'),
    ml: translateText('ml.tabHint'),
    noResponsible: translateText('pages.staff.no.any'),
    noCod: translateText('pages.staff.no.cod'),
    noOp: translateText('pages.staff.no.op'),
    noInsp: translateText('pages.staff.no.insp'),
    noAppr: translateText('pages.staff.no.appr'),
};
export const COLUMNS = [
    { key: 'eni', label: translateText('pages.eni.code'), width: 126, mono: true, sort: 'eni' },
    { key: 'title', label: translateText('pages.address'), width: 0, minWidth: 320, sort: 'title' },
    { key: 'typeLabel', label: translateText('pages.appraisal.object.type'), width: 150 },
    { key: 'status', label: translateText('pages.status.2'), width: 142, sort: 'status' },
    { key: 'institution', label: translateText('pages.institution.2'), width: 150 },
    { key: 'city', label: translateText('pages.city.district'), width: 130 },
    { key: 'subordination', label: translateText('pages.reporting.relationship'), width: 160 },
    { key: 'landArea', label: translateText('pages.land.area.m'), width: 112, align: 'right', sort: 'landArea' },
    { key: 'owners', label: translateText('pages.owners'), width: 160 },
    { key: 'users', label: translateText('pages.users'), width: 150 },
    { key: 'tags', label: translateText('pages.tags'), width: 150, sort: 'specials' },
    { key: 'area', label: translateText('pages.area.m'), width: 104, align: 'right', sort: 'area' },
    { key: 'oiCount', label: translateText('pages.property.items'), width: 52, minWidth: 52, align: 'right', sort: 'oiCount' },
    { key: 'photos', label: translateText('pages.photos'), width: 70, minWidth: 70, align: 'right' },
    { key: 'docs', label: translateText('pages.docs'), width: 62, minWidth: 62, align: 'right' },
    { key: 'notes', label: translateText('pages.notes'), width: 92, minWidth: 92, align: 'right', sort: 'pendingNotes' },
    { key: 'cod', label: translateText('pages.staff.role.cod'), width: 150 },
    { key: 'op', label: translateText('pages.reg.operator'), width: 150 },
    { key: 'insp', label: translateText('pages.inspector'), width: 150 },
    { key: 'appr', label: translateText('pages.appraiser'), width: 150 },
    { key: 'updatedAt', label: translateText('pages.updated'), width: 140, sort: 'updatedAt' },
];
export const DEFAULT_SORT = { key: 'updatedAt', dir: 'desc' };
export const DEFAULT_COLUMNS = ['eni', 'title', 'typeLabel', 'status', 'institution', 'area', 'oiCount', 'notes', 'insp', 'updatedAt'];
const MOV_TAIL = [
    { key: 'status', label: translateText('pages.status.2'), width: 142, sort: 'status' },
    { key: 'institution', label: translateText('pages.institution.2'), width: 150 },
];
const MOV_COMMON = [
    { key: 'photos', label: translateText('pages.photos'), width: 70, minWidth: 70, align: 'right' },
    { key: 'docs', label: translateText('pages.docs'), width: 62, minWidth: 62, align: 'right' },
    { key: 'notes', label: translateText('pages.notes'), width: 92, minWidth: 92, align: 'right', sort: 'pendingNotes' },
    { key: 'cod', label: translateText('pages.staff.role.cod'), width: 140 },
    { key: 'op', label: translateText('pages.reg.operator'), width: 140 },
    { key: 'insp', label: translateText('pages.inspector'), width: 140 },
    { key: 'appr', label: translateText('pages.appraiser'), width: 140 },
    { key: 'owners', label: translateText('pages.owners'), width: 160 },
    { key: 'updatedAt', label: translateText('pages.updated'), width: 140, sort: 'updatedAt' },
];
const COLUMNS_VEHICLE = [
    { key: 'title', label: translateText('movable.reg.name'), width: 0, minWidth: 280, sort: 'title' },
    { key: 'regNo', label: translateText('movable.reg.regNoVehicle'), width: 136, mono: true },
    { key: 'vin', label: 'VIN', width: 190, mono: true },
    ...MOV_TAIL,
    { key: 'cost', label: translateText('movable.reg.cost'), hint: translateText('movable.reg.costHint'), width: 146, align: 'right' },
    ...MOV_COMMON,
];
const COLUMNS_MECH = [
    { key: 'title', label: translateText('movable.reg.name'), width: 0, minWidth: 280, sort: 'title' },
    { key: 'equipType', label: translateText('movable.reg.equipType'), width: 240 },
    { key: 'regNo', label: translateText('movable.reg.regNoMech'), hint: translateText('movable.reg.regNoMechHint'), width: 160 },
    ...MOV_TAIL,
    { key: 'positions', label: translateText('movable.reg.positions'), width: 90, align: 'right' },
    { key: 'qty', label: translateText('movable.reg.qty'), hint: translateText('movable.reg.qtyHint'), width: 104, align: 'right' },
    { key: 'cost', label: translateText('movable.reg.cost'), hint: translateText('movable.reg.costHint'), width: 146, align: 'right' },
    ...MOV_COMMON,
];
const TABS = {
    estate: { key: 'inside.reg.columns', defs: COLUMNS, defaults: DEFAULT_COLUMNS },
    vehicle: { key: 'inside.reg.columns.vehicle', defs: COLUMNS_VEHICLE, defaults: ['title', 'regNo', 'vin', 'status', 'institution', 'cost', 'insp', 'updatedAt'] },
    mechanisms: { key: 'inside.reg.columns.mechanisms', defs: COLUMNS_MECH, defaults: ['title', 'equipType', 'regNo', 'status', 'positions', 'qty', 'cost', 'insp', 'updatedAt'] },
};
const tabOf = (state) => TABS[normalizeRegistryKind(state && state.tab)];
let currentTab = 'estate';
export const isMovableTab = (state) => normalizeRegistryKind(state.tab) !== 'estate';
export const colDefs = (state) => tabOf(state).defs;
export const colDefaults = (state) => tabOf(state).defaults;
export const ESTATE_ONLY_FLAGS = ['defects', 'unassignedPhotos', 'mlEni', 'kindUndefined'];
export const flagsForTab = (tab) => isMovableTab({ tab })
    ? Object.fromEntries(Object.entries(FLAG_LABELS).filter(([key]) => !ESTATE_ONLY_FLAGS.includes(key)))
    : FLAG_LABELS;
export const typeOnTab = (typeId, tab) => registryKindOfType(getType(typeId)?.manifest) === normalizeRegistryKind(tab);
export function trimRecent(list, max) {
    const seen = {};
    return list.filter((r) => {
        const tab = registryKindOfType(getType(r.typeId)?.manifest);
        seen[tab] = (seen[tab] || 0) + 1;
        return seen[tab] <= max;
    });
}
export function todayIso() {
    return new Date().toISOString().slice(0, 10);
}
export function emptyFilter() {
    return {
        q: '',
        status: [],
        typeId: [],
        region: [],
        city: [],
        institution: [],
        insp: [],
        op: [],
        cod: [],
        flags: [],
        staleDays: 0,
        mine: null,
        today: todayIso(),
        tab: currentTab,
        cols: {},
    };
}
export { PAGE_SIZES, DEFAULT_PAGE_SIZE };
const PAGE_SIZE_KEY = 'inside.reg.pageSize';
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
export function savePageSize(size) {
    if (isMobilePaging()) {
        saveMobilePageSize(size);
        return;
    }
    try {
        localStorage.setItem(PAGE_SIZE_KEY, String(size));
    }
    catch { }
}
export function loadColumnSetup(tab = 'estate') {
    const t = TABS[normalizeRegistryKind(tab)];
    return loadColumns(t.key, t.defs, t.defaults);
}
export function saveColumnSetup(state) {
    const t = tabOf(state);
    saveColumns(t.key, t.defs, state.columns, state.colWidths);
}
export function clearColumnSetup(state) {
    clearColumns(tabOf(state).key);
}
function setTab(state, tab) {
    currentTab = normalizeRegistryKind(tab);
    state.tab = currentTab;
    state.filter.tab = currentTab;
    const setup = loadColumnSetup(currentTab);
    state.columns = setup.order;
    state.colWidths = setup.widths;
}
export const selKey = (id) => String(id);
export function createState() {
    const setup = loadColumnSetup();
    const s = {
        tab: 'estate',
        filter: emptyFilter(),
        sort: { ...DEFAULT_SORT },
        columns: setup.order,
        colWidths: setup.widths,
        facetsOpen: loadLayout('ocMenu.filters', false),
        compact: loadLayout('ocMenu.compact', false),
        selected: new Map(),
        page: 1,
        pageSize: loadPageSize(),
        previewId: null,
        previewType: null,
        recent: [],
        sliceKey: null,
    };
    Object.defineProperty(s, 'person', {
        enumerable: true,
        get() { return session.state.person; },
        set(v) { session.set({ person: v }); },
    });
    Object.defineProperty(s, 'role', {
        enumerable: true,
        get() { return session.state.role; },
        set(v) { session.set({ role: v }); },
    });
    Object.defineProperty(s, 'institutions', {
        enumerable: true,
        get() { return session.state.institutions; },
        set(v) { session.set({ institutions: v }); },
    });
    return s;
}
const LIST_KEYS = ['status', 'typeId', 'region', 'city', 'institution', 'insp', 'op', 'cod', 'flags'];
export function stateToQuery(state) {
    const f = state.filter;
    const q = {};
    if (isMovableTab(state))
        q.tab = state.tab;
    if (f.q)
        q.q = f.q;
    LIST_KEYS.forEach((k) => { if (f[k].length)
        q[k] = f[k].join('~'); });
    if (f.staleDays)
        q.stale = String(f.staleDays);
    if (f.mine)
        q.mine = f.mine.role;
    if (hasFields(f.fields))
        q.fields = JSON.stringify(f.fields);
    const cf = colFiltersToQuery(f);
    if (cf)
        q.cf = cf;
    if (state.sort.key !== DEFAULT_SORT.key || state.sort.dir !== DEFAULT_SORT.dir)
        q.sort = state.sort.key + ':' + state.sort.dir;
    if (state.sliceKey)
        q.slice = state.sliceKey;
    if (state.page > 1)
        q.page = String(state.page);
    if (state.pageSize !== DEFAULT_PAGE_SIZE)
        q.size = String(state.pageSize);
    return q;
}
export function applyQueryToState(state, query) {
    const tab = normalizeRegistryKind(query.tab);
    if (tab !== state.tab)
        setTab(state, tab);
    currentTab = tab;
    const f = emptyFilter();
    if (query.q)
        f.q = query.q.toLowerCase();
    LIST_KEYS.forEach((k) => { if (query[k])
        f[k] = query[k].split('~').filter(Boolean); });
    if (isMovableTab(state))
        f.typeId = [];
    const allowed = flagsForTab(tab);
    f.flags = f.flags.filter(key => SOURCE_FLAGS.includes(key) || Object.hasOwn(allowed, key));
    if (query.stale)
        f.staleDays = +query.stale || 0;
    if (query.mine)
        f.mine = { role: query.mine, person: state.person };
    if (query.fields)
        f.fields = fieldsFromQuery(query.fields, registryFields(tab));
    f.cols = colFiltersFromQuery(query.cf, tab);
    state.filter = f;
    state.sliceKey = query.slice || null;
    const size = +query.size;
    state.pageSize = isMobilePaging() ? mobilePageSize() : PAGE_SIZES.includes(size) ? size : loadPageSize();
    state.page = Math.max(1, +query.page || 1);
    if (query.sort) {
        const [key, dir] = query.sort.split(':');
        state.sort = { key: key || DEFAULT_SORT.key, dir: dir === 'asc' ? 'asc' : 'desc' };
    }
    else {
        state.sort = { ...DEFAULT_SORT };
    }
    return state;
}
export function hashFor(state) {
    const q = stateToQuery(state);
    const qs = Object.entries(q)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&');
    return '#/' + (qs ? '?' + qs : '');
}
export function isFilterEmpty(f) {
    return !f.q && !f.status.length && !f.typeId.length && !(f.region || []).length && !f.city.length
        && !f.institution.length && !f.insp.length && !(f.op || []).length && !(f.cod || []).length && !f.flags.length
        && !f.staleDays && !f.mine && !hasFields(f.fields) && !colFiltersToQuery(f);
}
