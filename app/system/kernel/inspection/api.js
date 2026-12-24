import { apiGet, apiPost, apiPatch, apiDelete, listQuery } from '../api.js';
const B = '/inspections';
const id = (v) => encodeURIComponent(v);
export function listOf(body) {
    const items = Array.isArray(body) ? body : (body && body.items) || [];
    const total = body?.metadata?.pagination?.total_count ?? items.length;
    return { items, total };
}
export const getFields = () => apiGet(`${B}/fields`);
export const inAssignmentQueue = (cardId) => apiGet(`${B}/queue?${listQuery({ filter: `card/id eq ${Number(cardId)} and eligible eq true`, top: 1 })}`)
    .then(body => listOf(body).items.some(row => row.eligible && row.card?.id === Number(cardId)));
export const getInspection = (cardId) => apiGet(`${B}/cards/${id(cardId)}/inspection`);
export const decideField = (cardId, itemId, field, action) => apiPost(`${B}/cards/${id(cardId)}/inspection/fields`, { card_item_id: Number(itemId), field, action });
export const pick = (cardId, body) => apiPost(`${B}/cards/${id(cardId)}/inspection/picks`, body);
export const acceptItem = (cardId, itemId, inspectorId) => apiPost(`${B}/cards/${id(cardId)}/inspection/items/${id(itemId)}/accept`, inspectorId ? { inspector_id: inspectorId } : {});
export const returnItems = (cardId, body) => apiPost(`${B}/cards/${id(cardId)}/inspection/return`, body);
export const recover = (cardId, action) => apiPost(`${B}/cards/${id(cardId)}/inspection/recover/${encodeURIComponent(action)}`, {});
export const acceptInspection = (cardId) => apiPost(`${B}/cards/${id(cardId)}/inspection/accept`, {});
export const confirmFound = (foundId) => apiPost(`${B}/found/${id(foundId)}/confirm`, {});
export const rejectFound = (foundId, reason) => apiPost(`${B}/found/${id(foundId)}/reject`, { reason });
export const sendEarly = (cardId, body) => apiPost(`${B}/cards/${id(cardId)}/inspection/early`, body);
export const editEarly = (cardId, ops) => apiPatch(`${B}/cards/${id(cardId)}/inspection/early`, ops);
export const cancelEarly = (cardId) => apiDelete(`${B}/cards/${id(cardId)}/inspection/early`);
export const getCardRequests = (cardId) => apiGet(`${B}/cards/${id(cardId)}/doc-requests`);
export const createRequest = (cardId, body) => apiPost(`${B}/cards/${id(cardId)}/doc-requests`, body);
export const editRequest = (reqId, ops) => apiPatch(`${B}/doc-requests/${id(reqId)}`, ops);
export const withdrawRequest = (reqId) => apiPost(`${B}/doc-requests/${id(reqId)}/withdraw`, {});
export const restoreRequest = (reqId) => apiPost(`${B}/doc-requests/${id(reqId)}/restore`, {});
export const getDocPages = () => apiGet(`${B}/doc-pages`);
export const acceptRow = (rowId, body) => apiPost(`${B}/doc-requests/rows/${id(rowId)}/accept`, body);
export const returnRow = (rowId, body) => apiPost(`${B}/doc-requests/rows/${id(rowId)}/return`, body);
export const rejectRow = (rowId, reason) => apiPost(`${B}/doc-requests/rows/${id(rowId)}/reject`, { reason });
export const fixAcceptedRow = (rowId, body) => apiPatch(`${B}/doc-requests/rows/${id(rowId)}/accepted`, body);
export const moveRow = (rowId, body) => apiPost(`${B}/doc-requests/rows/${id(rowId)}/move`, body);
export const getRowHistory = (rowId) => apiGet(`${B}/doc-requests/rows/${id(rowId)}/history`);
export const getScans = ({ filter, orderBy, top, skip }) => apiGet(`${B}/scans?${listQuery({ filter, orderBy, top, skip })}`);
export const getScanFacets = (filter) => apiGet(`${B}/scans/facets${filter ? `?${listQuery({ filter })}` : ''}`);
export const getCardSiteScans = (cardId) => apiGet(`${B}/cards/${id(cardId)}/scans?${listQuery({ orderBy: 'created desc', top: 200, skip: 0 })}`);
export { documentCard as getDocument } from '../documentsApi.js';
export const getCardItems = (cardId) => apiGet(`/cards/${id(cardId)}/items`);
export const searchCards = (q) => apiGet(`/search?${listQuery({ extra: { $search: q } })}`)
    .then((body) => (body?.groups || []).flatMap((g) => g.items || []).filter((h) => h.kind === 'card'));
