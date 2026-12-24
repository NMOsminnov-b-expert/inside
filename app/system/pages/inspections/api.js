import { supportsCardContacts } from '../../kernel/ocKinds.js';
import { apiGet, apiPost, apiPatch, apiPut, apiDelete, deliverFile, listQuery } from '../../kernel/api.js';
const B = '/inspections';
export const VISIT = { assigned: 38001, inWork: 38002, done: 38003, removed: 38004 };
export const MOVE = { waiting: 39001, allowed: 39002, refused: 39003, undone: 39004 };
export function listOf(body) {
    const items = (body && body.items) || [];
    const total = body?.metadata?.pagination?.total_count ?? items.length;
    return { items, total };
}
const q = (s) => `'${String(s).replace(/'/g, "''")}'`;
export function anyOf(path, values, quote = false) {
    const vs = [...(values || [])].filter((v) => v !== '' && v != null);
    if (!vs.length)
        return '';
    const one = (v) => `${path} eq ${quote ? q(v) : v}`;
    return vs.length === 1 ? one(vs[0]) : `(${vs.map(one).join(' or ')})`;
}
export function rangeOf(path, range) {
    const parts = [];
    if (range?.from !== '' && range?.from != null)
        parts.push(`${path} ge ${Number(range.from)}`);
    if (range?.to !== '' && range?.to != null)
        parts.push(`${path} le ${Number(range.to)}`);
    return parts.join(' and ');
}
export const andAll = (...parts) => parts.filter(Boolean).join(' and ');
const dayAfter = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d + 1); };
const dayStart = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
export function datesOf(path, r) {
    return andAll(r?.from ? `${path} ge ${r.from}` : '', r?.to ? `${path} le ${r.to}` : '');
}
export function momentsOf(path, r) {
    return andAll(r?.from ? `${path} ge ${dayStart(r.from).toISOString()}` : '', r?.to ? `${path} lt ${dayAfter(r.to).toISOString()}` : '');
}
export function textOf(path, v) {
    const text = String(v?.q ?? v ?? '').trim();
    if (!text)
        return '';
    if (v?.mode === 'eq')
        return `${path} eq ${q(text)}`;
    return `${v?.mode === 'starts' ? 'startswith' : 'contains'}(${path},${q(text)})`;
}
export const PAGE_MAX = 200;
export async function allOf(fetchPage, params = {}) {
    const items = [];
    for (let skip = 0;; skip += PAGE_MAX) {
        const page = await fetchPage({ ...params, top: PAGE_MAX, skip });
        items.push(...page.items);
        if (page.items.length < PAGE_MAX || items.length >= page.total)
            return { items, total: items.length };
    }
}
export function scopeFilter(scope, managerPath = 'manager/id') {
    return andAll(scope?.manager ? `${managerPath} eq ${Number(scope.manager)}` : '', anyOf('card/region/id', scope?.regions));
}
export const visitScope = (scope) => (scope?.manager ? `manager/id eq ${Number(scope.manager)}` : '');
function queueNumber(value) {
    const text = String(value?.q ?? value ?? '').trim();
    const compact = text.replace(/[\s-]/g, '');
    if (/^№\d{1,15}$/.test(compact))
        return 'card/id eq ' + compact.slice(1);
    return textOf('card/eni', { mode: value?.mode, q: /^\d+$/.test(compact) ? compact : text });
}
export function queueSearch(text) {
    const v = String(text || '').trim();
    return v ? `(contains(card/address,${q(v)}) or ${queueNumber(v)})` : '';
}
export function queueFilter(f = {}) {
    const early = [].concat(f.early || []);
    const requests = f.requestStates || [];
    const hasState = f.docs && requests.length === 1;
    return andAll(f.card ? `card/id eq ${Number(f.card)}` : '', queueSearch(f.search), f.gps?.length === 1 ? `has_gps eq ${f.gps[0] === 'present'}` : '', anyOf('card/type/id', f.types), early.length === 1 ? `early_sent eq ${early[0] === 'early'}` : '', anyOf('card/status/id', f.statuses), anyOf('coverage/state', f.coverage, true), anyOf('card/region/id', f.regions), anyOf('card/district/id', f.districts), anyOf('card/city/id', f.cities), anyOf('card/institution/id', f.institutions), [].concat(f.kit || []).includes('vehicle') ? 'has_vehicle eq true' : '', [].concat(f.kit || []).includes('equipment') ? 'has_equipment eq true' : '', rangeOf('card/area', f.area), rangeOf('coverage/free', f.free), f.docs ? '' : rangeOf('documents_count', f.docCount), textOf('card/address', f.addr), queueNumber(f.eni), momentsOf('inspection_sent_at', f.sent), f.docs ? 'open_doc_request eq true' : '', f.inventory ? 'inventory_representative eq true' : '', f.needsDocVisit || hasState ? `needs_doc_visit eq ${!!f.needsDocVisit || requests[0] === 'waiting'}` : '', f.eligible ? 'eligible eq true' : '', anyOf('card/region/id', f.personRegions));
}
export const getQueue = ({ filter, orderBy, top, skip }) => apiGet(`${B}/queue?${listQuery({ filter, orderBy, top, skip, extra: { $count: 'true' } })}`).then(listOf);
export const getQueueFacets = ({ filter }) => apiGet(`${B}/queue/facets?${listQuery({ filter })}`);
export const getVisits = ({ filter, orderBy, top, skip }) => apiGet(`${B}/visits?${listQuery({ filter, orderBy, top, skip, extra: { $count: 'true' } })}`).then(listOf);
export const getVisit = (id) => apiGet(`${B}/visits/${id}`);
export const assignVisit = (body) => apiPost(`${B}/visits/assign`, body);
export const createVisit = (body) => apiPost(`${B}/visits`, body);
export const patchVisit = (id, ops) => apiPatch(`${B}/visits/${id}`, ops);
export const moveVisits = (ids, plannedOn, reason) => apiPost(`${B}/visits/move`, { visit_ids: ids, planned_on: plannedOn, reason });
export const removeVisits = (ids, reason) => apiPost(`${B}/visits/remove`, { visit_ids: ids, reason });
export const restoreVisits = (ids, reason) => apiPost(`${B}/visits/restore`, { visit_ids: ids, reason });
export const reassignVisit = (id, inspectorId, reason) => apiPost(`${B}/visits/${id}/reassign`, { inspector_id: inspectorId, reason });
export const transferItem = (id, itemId, inspectorId, reason) => apiPost(`${B}/visits/${id}/transfer`, { card_item_id: itemId, inspector_id: inspectorId, reason });
export const recommend = (cardIds, date) => apiPost(`${B}/visits/recommend`, { card_ids: cardIds, date: date || undefined });
export const setDue = (cardIds, date) => apiPost(`${B}/due`, { card_ids: cardIds, date: date || null });
export const cardInspection = (cardId) => apiGet(`${B}/cards/${cardId}/inspection`);
export const cardContacts = (card) => supportsCardContacts(card.type)
    ? apiGet(`/cards/${card.id}/contacts`).then(listOf) : Promise.resolve(listOf(null));
export const getDocRequests = ({ filter, top }) => apiGet(`${B}/doc-requests?${listQuery({ filter, top })}`).then(listOf);
export const cardDocuments = (id) => apiGet(`${B}/cards/${id}/documents`).then(listOf);
export const cardDocRequests = (id) => apiGet(`${B}/cards/${id}/doc-requests`).then(listOf);
export const addDocRow = (id, title) => apiPost(`${B}/doc-requests/${id}/rows`, { rows: [{ kind: 'doc', title }] });
export const visitDocuments = (id) => apiGet(`${B}/visits/${id}/documents`);
export const putVisitDocuments = (id, documentIds) => apiPut(`${B}/visits/${id}/documents`, { document_ids: documentIds });
export const getMoveRequests = ({ filter, orderBy, top, skip }) => apiGet(`${B}/move-requests?${listQuery({ filter, orderBy, top, skip })}`).then(listOf);
export const allowMove = (id) => apiPost(`${B}/move-requests/${id}/allow`, {});
export const refuseMove = (id, note) => apiPost(`${B}/move-requests/${id}/refuse`, { note });
export const undoMove = (id) => apiPost(`${B}/move-requests/${id}/undo`, {});
export const getSignals = ({ filter }) => apiGet(`${B}/signals?${listQuery({ filter })}`).then(listOf);
export const dismissSignal = (key) => apiPost(`${B}/signals/${encodeURIComponent(key)}/dismiss`, {});
export const getInspectors = ({ filter, search, top, skip, orderBy }) => apiGet(`${B}/inspectors?${listQuery({ filter, orderBy, top, skip, extra: { $count: 'true', $search: search } })}`).then(listOf);
export const getInspectorsSummary = ({ filter }) => apiGet(`${B}/inspectors/summary?${listQuery({ filter })}`);
export const getInspector = (id) => apiGet(`${B}/inspectors/${id}`);
export const patchInspector = (id, ops) => apiPatch(`${B}/inspectors/${id}`, ops);
export const setManager = (id, managerId, reason) => apiPost(`${B}/inspectors/${id}/manager`, {
    manager_id: managerId, ...(reason?.trim() ? { reason: reason.trim() } : {}),
});
export const getPeriods = (id, filter) => apiGet(`${B}/inspectors/${id}/periods?${listQuery({ filter })}`).then(listOf);
export const addPeriod = (id, body) => apiPost(`${B}/inspectors/${id}/periods`, body);
export const patchPeriod = (id, periodId, ops) => apiPatch(`${B}/inspectors/${id}/periods/${periodId}`, ops);
export const deletePeriod = (id, periodId) => apiDelete(`${B}/inspectors/${id}/periods/${periodId}`);
export const getManagerLog = (id) => apiGet(`${B}/inspectors/${id}/manager-log`).then(listOf);
export const addField = (body) => apiPost(`${B}/inspectors/fields`, body);
export const deleteField = (id) => apiDelete(`${B}/inspectors/fields/${id}`);
export const deleteDayPlan = (id, date) => apiDelete(`${B}/inspectors/${id}/plans/${date}`);
export const dictValues = (code) => apiGet(`/dictionaries/${code}/values`).then((r) => r.values || r.items || []);
export async function getRegionals(bit) {
    const rows = [];
    for (let skip = 0;; skip += 200) {
        const body = await apiGet(`/users?${listQuery({ top: 200, skip })}`);
        const items = body.items || [];
        rows.push(...items);
        const total = body?.metadata?.pagination?.total_count;
        if (items.length < 200 || (total != null && rows.length >= total))
            break;
    }
    return rows.filter((u) => (Number(u.roles_mask) & bit) !== 0).map((u) => ({ id: u.id, full_name: u.name || u.full_name || u.login }));
}
export const getFields = () => apiGet(`${B}/inspectors/fields`).then(listOf);
export function timesheetExportPath(month, filter) {
    const query = listQuery({ filter });
    const path = `${B}/inspectors/timesheet/${month}/export`;
    return query ? `${path}?${query}` : path;
}
export const getTimesheet = (month, filter) => apiGet(`${B}/inspectors/timesheet/${month}?${listQuery({ filter })}`);
export const getDayPlans = ({ filter }) => apiGet(`${B}/day-plans?${listQuery({ filter })}`).then(listOf);
export const putDayPlan = (id, date, body) => apiPut(`${B}/inspectors/${id}/plans/${date}`, body);
export const getDayReports = ({ filter, orderBy, top, skip }) => apiGet(`${B}/day-reports?${listQuery({ filter, orderBy, top, skip, extra: { $count: 'true' } })}`).then(listOf);
export const getNorms = () => apiGet(`${B}/norms`).then(listOf);
export const putNorms = (items) => apiPut(`${B}/norms`, { items });
export const getStats = (from, to, filter) => apiGet(`${B}/stats/${from}/${to}?${listQuery({ filter })}`).then(listOf);
export const getRegionStats = (from, to, filter) => apiGet(`${B}/stats/regions/${from}/${to}?${listQuery({ filter })}`).then(listOf);
export const getCard = (id) => apiGet(`/cards/${Number(id)}`);
export const getEvents = ({ filter, orderBy, top, skip }) => apiGet(`${B}/events?${listQuery({ filter, orderBy, top, skip, extra: { $count: 'true' } })}`).then(listOf);
export const XLSX = {
    stats: (from, to) => `${B}/stats/${from}/${to}/xlsx`,
    fuel: (from, to) => `${B}/day-reports/fuel/${from}/${to}/xlsx`,
    profiles: () => `${B}/inspectors/xlsx`,
};
export async function downloadXlsx(path, filter, name) {
    const query = listQuery({ filter });
    const res = await apiGet(query ? `${path}?${query}` : path, { raw: true });
    return (await deliverFile(res, name)).name;
}
