import { apiGet, apiPost, apiPut, apiPatch, apiDelete, listQuery } from './api.js';
import { createStore } from './store.js';
import { isInspectorOnly, realRolesMask, ROLE_BITS, session, onSignedIn } from './session.js';
import { putFile } from './fileUpload.js';
import { documentCard } from './documentsApi.js';
import { shrinkPhoto } from './imageShrink.js';
const BASE = '/inspections';
export const VISIT = { assigned: 38001, work: 38002, done: 38003, removed: 38004 };
const LIVE = [VISIT.assigned, VISIT.work];
export const MOVE = { waiting: 39001, allowed: 39002, refused: 39003, undone: 39004 };
export const inspections = createStore({ on: null, fields: null, visits: null, at: 0, docWaits: null });
let probing = null;
let failedAt = 0;
const RETRY_MS = 60_000;
export const visitsOn = () => isInspectorOnly() && inspections.state.on === true;
export function probeInspections() {
    if (!isInspectorOnly())
        return Promise.resolve(false);
    if (inspections.state.on != null)
        return Promise.resolve(inspections.state.on);
    if (probing)
        return probing;
    if (failedAt && Date.now() - failedAt < RETRY_MS)
        return Promise.resolve(false);
    probing = apiGet(`${BASE}/visits?` + listQuery({ filter: `inspector/id eq ${meId()}`, top: 1, skip: 0 }))
        .then(() => { inspections.set({ on: true }); ensureFields(); return true; })
        .catch((error) => {
        if (error?.status === 404 || error?.status === 405)
            inspections.set({ on: false });
        else
            failedAt = Date.now();
        return false;
    })
        .finally(() => { probing = null; });
    return probing;
}
let fieldsLoading = null;
export function ensureFields() {
    if (inspections.state.fields)
        return Promise.resolve(inspections.state.fields);
    fieldsLoading ||= apiGet(`${BASE}/fields`)
        .then((body) => { inspections.set({ fields: body }); return body; })
        .catch((error) => { if (error?.status === 404)
        inspections.set({ fields: { items: [] } }); return null; })
        .finally(() => { fieldsLoading = null; });
    return fieldsLoading;
}
onSignedIn(resetInspections);
export function resetInspections() {
    inspections.set({ on: null, fields: null, visits: null, at: 0, docWaits: null });
    pagesLoading = null;
    probing = null;
    fieldsLoading = null;
    failedAt = 0;
}
const meId = () => Number(session.state.userId) || -1;
export const listItems = (body) => (Array.isArray(body) ? body : body?.items || []);
export const isMissingError = (e) => String(e?.code) === '3806';
export function loadMyVisits({ live = false } = {}) {
    const state = live ? ` and (${LIVE.map((id) => `state/id eq ${id}`).join(' or ')})` : ` and state/id ne ${VISIT.removed}`;
    const user = meId();
    const filter = `inspector/id eq ${user}${state}`;
    return allPages((skip) => apiGet(`${BASE}/visits?` + listQuery({ filter, orderBy: 'planned_on,day_order', top: PAGE, skip })))
        .then((list) => {
        if (user !== meId())
            return [];
        if (!live)
            inspections.set({ visits: list, at: Date.now() });
        return list;
    });
}
const PAGE = 200;
async function allPages(get) {
    const out = [];
    for (let skip = 0; skip < 5000; skip += PAGE) {
        const body = await get(skip);
        const page = listItems(body);
        out.push(...page);
        const total = body?.metadata?.pagination?.total_count;
        if (page.length < PAGE || (total != null && out.length >= total))
            break;
    }
    return out;
}
export function visitForCard(cardId, visitId) {
    if (visitId != null) {
        if (!/^[1-9]\d*$/.test(visitId))
            return Promise.resolve(null);
        return getVisit(visitId).then((v) => String(v.card?.id) === String(cardId)
            && Number(v.inspector?.id) === meId() && v.state?.id !== VISIT.removed ? v : null);
    }
    const filter = `inspector/id eq ${meId()} and card/id eq ${Number(cardId) || -1} and state/id ne ${VISIT.removed}`;
    return apiGet(`${BASE}/visits?` + listQuery({ filter, orderBy: 'created desc', top: 10, skip: 0 }))
        .then((body) => pickVisit(listItems(body)));
}
export function pickVisit(list) {
    const live = list.filter(isLive);
    return live.find((v) => v.purpose === 'inspect') || live[0] || list.find((v) => v.state?.id === VISIT.done) || null;
}
export const getVisit = (id) => apiGet(`${BASE}/visits/${id}`);
export const visitAction = (id, action, body = {}) => apiPost(`${BASE}/visits/${id}/${action}`, body);
export const putValues = (visitId, itemId, values) => apiPut(`${BASE}/visits/${visitId}/items/${itemId}/values`, { values });
export const cardInspection = (cardId) => apiGet(`${BASE}/cards/${cardId}/inspection`);
export const fieldSets = () => listItems(inspections.state.fields);
export const reasonFits = (reason, use) => [].concat(reason.uses ?? reason.data?.uses ?? []).includes(use);
export const reasonsFor = (use) => apiGet('/dictionaries/InspectionReason/values')
    .then((body) => (body?.values || listItems(body)).filter((r) => !r.deleted && (!use || reasonFits(r, use))))
    .catch(() => []);
export function emptyOnMissing(error) {
    if (error?.status === 404 || error?.status === 405)
        return [];
    throw error;
}
export function docRequests() {
    const filter = realRolesMask() === ROLE_BITS.insp ? undefined : `inspector/id eq ${meId()}`;
    return allPages((skip) => apiGet(`${BASE}/doc-requests?` + listQuery({ filter, top: PAGE, skip })));
}
export const docsForVisit = (id) => apiGet(`${BASE}/visits/${id}/documents`).then(listItems);
export const docRows = (list) => list.flatMap((r) => (Array.isArray(r.rows) ? r.rows.map((row) => ({ ...row, request: r, card: row.card?.id ? row.card : r.card })) : [r]));
export const answerRow = (rowId, body) => apiPut(`${BASE}/doc-requests/rows/${rowId}/answer`, body);
export const dropAnswer = (rowId) => apiDelete(`${BASE}/doc-requests/rows/${rowId}/answer`);
export const addScan = (visitId, body) => apiPost(`${BASE}/visits/${visitId}/scans`, body);
export const siteScans = () => allPages((skip) => apiGet(`${BASE}/scans?` + listQuery({ filter: `inspector/id eq ${meId()} and (source eq 'site' or source eq 'inventory')`, top: PAGE, skip }))).catch(emptyOnMissing);
export const visitScans = (visitId) => siteScans().then((list) => list.filter((r) => String(r.visit_id ?? r.visit?.id) === String(visitId)));
export const ROW = { wait: 41001, answered: 41002, accepted: 41003, returned: 41004, rejected: 41005 };
const ROW_BY_ID = Object.fromEntries(Object.entries(ROW).map(([code, id]) => [id, code]));
export const rowState = (row) => ROW_BY_ID[row?.state?.id] || String(row?.state?.code || 'wait');
export const rowWaits = (row) => ['wait', 'returned'].includes(rowState(row));
export const rowOpen = (row) => !['accepted', 'rejected'].includes(rowState(row));
export async function loadDocWork() {
    const [requests, scans] = await Promise.all([docRequests(), siteScans()]);
    const waits = docRows(requests).filter(rowWaits).length + scans.filter((r) => rowState(r) === 'returned').length;
    if (inspections.state.docWaits !== waits)
        inspections.set({ docWaits: waits });
    return { requests, scans };
}
export const refreshDocWaits = () => (visitsOn() ? loadDocWork().then(() => inspections.state.docWaits, () => inspections.state.docWaits) : Promise.resolve(null));
let pagesLoading = null;
export function docPages() {
    pagesLoading ||= apiGet(`${BASE}/doc-pages`).then((body) => (Array.isArray(body) ? body : listItems(body))).catch(() => { pagesLoading = null; return []; });
    return pagesLoading;
}
export const foundOf = (summary, visitId) => (summary?.found || []).filter((f) => String(f.visit_id) === String(visitId));
export const addFound = (visitId, body) => apiPost(`${BASE}/visits/${visitId}/found`, body);
export const saveFound = (id, data) => apiPatch(`${BASE}/found/${id}`, [{ op: 'replace', path: '/data', value: data }]);
export const deleteFound = (id) => apiDelete(`${BASE}/found/${id}`);
export const submitFound = (id) => apiPost(`${BASE}/found/${id}/submit`, {});
const ownNote = (visitId) => (n) => (n.visit_id != null ? String(n.visit_id) === String(visitId) : String(n.inspector?.id) === String(meId()));
export const myObjectNote = (summary, visitId) => (summary?.object?.notes || []).find(ownNote(visitId))?.text || '';
export const putObjectNote = (visitId, text) => apiPut(`${BASE}/visits/${visitId}/note`, { text: text || '' });
export function setObjectNote(summary, visitId, text, at = new Date().toISOString()) {
    if (!summary)
        return;
    const object = summary.object || (summary.object = { notes: [], contacts: [], photos_count: null });
    const notes = (object.notes || []).filter((n) => !ownNote(visitId)(n));
    object.notes = text ? [...notes, { visit_id: Number(visitId), inspector: { id: meId() }, text, at }] : notes;
}
export const DOCS_NONE_FIELD = 'docs_none';
export const finishDocsNone = (visitId) => visitAction(visitId, 'finish', { [DOCS_NONE_FIELD]: true });
export function coInspectors(summary, itemId = null) {
    const out = new Map();
    (summary?.items || []).forEach((item) => {
        if (itemId != null && String(item.card_item_id) !== String(itemId))
            return;
        (item.visits || []).forEach((v) => {
            const p = v.inspector;
            if (!p?.id || String(p.id) === String(meId()) || ['done', 'finished', 'removed'].includes(String(v.state)))
                return;
            const row = out.get(String(p.id)) || { id: p.id, full_name: p.full_name || '', phone: p.phone || '', items: [] };
            if (!row.phone && p.phone)
                row.phone = p.phone;
            row.items.push(item);
            out.set(String(p.id), row);
        });
    });
    return [...out.values()];
}
export const INBOX_VISIT_KINDS = [25008, 25009, 25010, 25011, 25012, 25013, 25014, 25021, 25023];
const span = (from, to) => `inspector/id eq ${meId()} and day ge ${from} and day le ${to}`;
export const dayReports = (from, to) => apiGet(`${BASE}/day-reports?` + listQuery({ filter: span(from, to), top: 62, skip: 0 })).then(listItems);
export const putDayReport = (date, kind, body) => apiPut(`${BASE}/day-reports/me/${date}/${kind}`, body);
export const dayPlans = (from, to) => apiGet(`${BASE}/day-plans?` + listQuery({ filter: span(from, to), top: 62, skip: 0 })).then(listItems);
export const timesheet = (month) => apiGet(`${BASE}/inspectors/timesheet/${month}?` + listQuery({ filter: `inspector/id eq ${meId()}` }))
    .then((body) => (body?.days ? body : listItems(body)[0] || null));
export async function uploadScan({ name, kindId = null, docDate = null, files, onPage }) {
    const doc = await apiPost('/documents', { name, kind_id: kindId, doc_date: docDate });
    let n = 0;
    for (const raw of files) {
        const file = await lightPhoto(raw);
        const slot = await apiPost(`/documents/${doc.id}/files`, { name: file.name || `${n + 1}.jpg`, content_type: file.type || 'application/octet-stream' });
        await putFile(slot.upload_url, file);
        await apiPost(`/documents/${doc.id}/files/${slot.id}/confirm`, {});
        onPage?.(++n, files.length);
    }
    return doc.id;
}
export const scanFiles = (documentId) => documentCard(documentId).then((doc) => (doc?.files || []).filter((f) => !f.pending));
async function lightPhoto(file) {
    if (!/^image\//.test(file.type || ''))
        return file;
    try {
        const out = await shrinkPhoto(file);
        if (!out?.blob || out.blob === file)
            return file;
        return new File([out.blob], out.name || file.name || 'page.jpg', { type: out.type || out.blob.type || file.type });
    }
    catch {
        return file;
    }
}
export async function uploadOdometer(date, raw) {
    const file = await lightPhoto(raw);
    const slot = await apiPost(`${BASE}/day-reports/me/${date}/photos`, { content_type: file.type || 'image/jpeg' });
    await putFile(slot.upload_url, file);
    return slot.id;
}
const bishkekDay = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bishkek' });
export function isoDay(d) {
    if (!d)
        return bishkekDay.format(new Date());
    const z = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())}`;
}
export function addDays(iso, n) {
    const [y, m, d] = String(iso).split('-').map(Number);
    return isoDay(new Date(y, m - 1, d + n));
}
export const dateOf = (iso) => { const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
export const isLive = (v) => LIVE.includes(v?.state?.id);
const datePart = (date) => String(date || '').slice(0, 10);
export const dayOf = (v) => datePart(v?.pinned_on || v?.planned_on);
export const dueOf = (v) => datePart(v && Object.hasOwn(v, 'due_on') ? v.due_on : v?.card?.inspection_due);
export const visitOrder = (a, b) => (a.priority?.id || 44003) - (b.priority?.id || 44003)
    || (dayOf(a) || '9').localeCompare(dayOf(b) || '9') || (Number(a.day_order) || 0) - (Number(b.day_order) || 0);
export function pinAction(v, today = isoDay()) {
    if (v.state?.id !== VISIT.assigned || v.started_at)
        return '';
    if (datePart(v.pinned_on) === today)
        return 'unpin';
    return 'take';
}
export function assignedItems(visit, items) {
    if (!items || visit?.purpose === 'docs' || visit?.purpose === 'inventory')
        return [];
    if (!visit?.items?.length)
        return items;
    const ids = new Set(visit.items.map((x) => String(x.id)));
    return items.filter((x) => ids.has(String(x.id)));
}
export function isOverdue(v, today = isoDay()) {
    if (!isLive(v))
        return false;
    const due = dueOf(v);
    return (!!due && due < today) || (!Object.hasOwn(v, 'due_on') && !!dayOf(v) && dayOf(v) < today);
}
export const isReturned = (v) => isLive(v) && !!v.returned;
export const SEGS = ['todo', 'done', 'all'];
export const CHIPS = ['returned', 'overdue', 'docs', 'nodate'];
export function inSeg(v, seg) {
    if (seg === 'todo')
        return isLive(v);
    if (seg === 'done')
        return v.state?.id === VISIT.done;
    return v.state?.id !== VISIT.removed;
}
export function inChip(v, chip, today = isoDay()) {
    if (chip === 'returned')
        return isReturned(v);
    if (chip === 'overdue')
        return isOverdue(v, today);
    if (chip === 'docs')
        return isLive(v) && v.purpose === 'docs';
    if (chip === 'nodate')
        return isLive(v) && !dayOf(v);
    return true;
}
export function groupVisits(list, today = isoDay()) {
    const groups = { returned: [], today: [], overdue: [], later: [], past: [], nodate: [], done: [] };
    list.slice().sort(visitOrder).forEach((v) => {
        if (!isLive(v)) {
            if (v.state?.id === VISIT.done)
                groups.done.push(v);
            return;
        }
        if (isReturned(v))
            groups.returned.push(v);
        else if (isOverdue(v, today))
            groups.overdue.push(v);
        else if (dayOf(v) === today)
            groups.today.push(v);
        else if (dayOf(v) > today)
            groups.later.push(v);
        else if (dayOf(v))
            groups.past.push(v);
        else
            groups.nodate.push(v);
    });
    return groups;
}
export function nextVisit(list, today = isoDay()) {
    const g = groupVisits(list, today);
    return list.find((v) => v.state?.id === VISIT.work && !v.returned) || g.returned[0] || g.today[0] || g.overdue[0] || g.later[0] || null;
}
export const isFilled = (value) => value != null && value !== '' && !(Array.isArray(value) && !value.length)
    && !(typeof value === 'object' && !Array.isArray(value) && (value.value == null || value.value === ''));
export function sectionsFor(kind) {
    return fieldSets().find((x) => x.kind === kind)?.sections || [];
}
export function itemOf(summary, itemId) {
    return (summary?.items || []).find((x) => String(x.card_item_id) === String(itemId)) || null;
}
export const myValues = (item) => (item?.values && (item.values[String(meId())] || item.values[meId()])) || {};
export const myReview = (item) => (item?.reviews || []).filter((r) => String(r.inspector_id) === String(meId())).at(-1) || null;
export const myPhotos = (item) => Number(item?.photos_count?.by_inspector?.[String(meId())] ?? 0) || 0;
export function fieldShown(field, values = {}) {
    const cond = field.show_if;
    if (!cond || !cond.code)
        return true;
    const ids = [].concat(cond.value_ids ?? []).map(String);
    const picked = [].concat(values[cond.code] ?? []).map((x) => String(x?.id ?? x));
    return picked.some((id) => ids.includes(id));
}
export function fieldProgress(sections, values = {}) {
    let n = 0, m = 0, req = 0;
    (sections || []).forEach((s) => (s.fields || []).forEach((f) => {
        if (f.code === 'note' || !fieldShown(f, values))
            return;
        m += 1;
        if (isFilled(values[f.code]))
            n += 1;
        else if (f.required)
            req += 1;
    }));
    return { n, m, req };
}
export function valueLabel(field, value, { yes = 'Да', no = 'Нет', locale } = {}) {
    if (!isFilled(value))
        return '';
    if (field.type === 'bool')
        return value ? yes : no;
    if (field.type === 'unit_number') {
        const unit = (field.units || []).find((u) => String(u.id) === String(value.unit))?.name || value.unit || '';
        return [Number(value.value).toLocaleString(locale), unit].filter(Boolean).join(' ');
    }
    if (field.type === 'number')
        return Number(value).toLocaleString(locale);
    const opts = field.options || [];
    const name = (x) => (x && typeof x === 'object' ? x.name : (opts.find((o) => String(o.id) === String(x))?.name ?? String(x)));
    return [].concat(value).map(name).filter(Boolean).join(', ');
}
