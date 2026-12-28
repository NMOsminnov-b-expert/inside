import { t } from '../../localization/index.js';
import { fmtLocale } from '../fmt.js';
const VISIT_STATE = { 38001: 'assigned', 38002: 'in_work', 38003: 'finished', 38004: 'removed' };
const VISIT_CODE = { assigned: 'assigned', progress: 'in_work', done: 'finished', removed: 'removed' };
const REQUEST_STATE = { 40001: 'open', 40002: 'withdrawn', 40003: 'closed' };
export const ROW_STATE = { 41001: 'waiting', 41002: 'review', 41003: 'accepted', 41004: 'retake', 41005: 'rejected' };
export const ROW_STATE_ID = Object.fromEntries(Object.entries(ROW_STATE).map(([k, v]) => [v, Number(k)]));
const ROW_CODE = { wait: 'waiting', answered: 'review', accepted: 'accepted', returned: 'retake', rejected: 'rejected' };
function stateCode(raw, byId) {
    if (raw == null)
        return '';
    if (typeof raw === 'string')
        return raw;
    if (typeof raw === 'number')
        return byId[raw] || '';
    return raw.code || byId[raw.id] || '';
}
const idOf = (v) => (v == null ? null : typeof v === 'object' ? (v.id ?? null) : v);
const nameOf = (v) => (v == null ? '' : typeof v === 'object' ? (v.full_name || v.name || '') : String(v));
const listOf = (v) => (Array.isArray(v) ? v : []);
export function normText(v) {
    return String(v ?? '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
}
const isEmpty = (v) => v == null || v === '' || (Array.isArray(v) && v.length === 0);
function keyOf(v) {
    if (isEmpty(v))
        return '';
    if (Array.isArray(v))
        return [...new Set(v.map(keyOf))].sort().join('|');
    if (typeof v === 'object')
        return v.id != null ? `#${v.id}` : normText(v.name ?? JSON.stringify(v));
    if (typeof v === 'number')
        return `#${v}`;
    if (typeof v === 'boolean')
        return v ? 'true' : 'false';
    return /^\d+$/.test(v) ? `#${v}` : normText(v);
}
export const sameValue = (a, b) => keyOf(a) === keyOf(b);
export function displayValue(v, field) {
    if (isEmpty(v))
        return '';
    if (Array.isArray(v))
        return v.map((x) => displayValue(x, field)).filter(Boolean).join(', ');
    if (typeof v === 'boolean')
        return t(v ? 'ic.yes' : 'ic.no');
    if (typeof v === 'object') {
        if (v.name)
            return String(v.name);
        if (v.id != null)
            return displayValue(v.id, field);
        if (v.value != null && v.value !== '')
            return [displayValue(v.value, { type: 'number' }), v.unit].filter(Boolean).join(' ');
        return '';
    }
    if (field?.type === 'number' || field?.type === 'unit_number')
        return Number.isFinite(Number(v)) ? fmtLocale(Number(v), 2) : String(v);
    const opt = field?.options?.find((o) => String(o.id) === String(v));
    return opt ? opt.name : String(v);
}
const COUNTERS = new Set(['TsMileage', 'TsEngineHours']);
const numOf = (v) => {
    const x = v && typeof v === 'object' ? v.value : v;
    return x == null || x === '' || !Number.isFinite(Number(x)) ? null : Number(x);
};
const unitOf = (v) => (v && typeof v === 'object' ? normText(v.unit) : '');
export function counterNote(row) {
    if (!COUNTERS.has(row.code))
        return null;
    const a = numOf(row.cardValue);
    const b = numOf(row.summary);
    if (a == null || b == null || unitOf(row.cardValue) !== unitOf(row.summary) || a === b)
        return null;
    return b > a ? { kind: 'more', n: b - a } : { kind: 'less' };
}
export function fieldsOf(body) {
    const out = new Map();
    const add = (f, section = '') => {
        const code = f.code || f.field;
        if (!code || out.has(code))
            return;
        out.set(code, {
            code, label: f.label || f.name || code, type: f.type || 'text', section: f.section || section,
            options: listOf(f.options).map((o) => ({ id: o.id, name: o.name })), required: !!f.required,
        });
    };
    const walk = (node, section) => {
        if (Array.isArray(node)) {
            node.forEach((x) => walk(x, section));
            return;
        }
        if (!node || typeof node !== 'object')
            return;
        if (node.code || node.field) {
            add(node, section);
            return;
        }
        const sec = node.title || node.section || node.name || section;
        walk(node.fields || node.sections || node.items || [], sec);
    };
    walk(Array.isArray(body) ? body : body?.items || body?.kinds || body?.sections || [], '');
    out.set('note', out.get('note') || { code: 'note', label: t('ic.note'), type: 'text', section: '', options: [], required: false });
    return out;
}
function reviewOf(r) {
    if (!r)
        return null;
    return {
        inspectorId: idOf(r.inspector) ?? r.inspector_id ?? null,
        accepted: !!r.accepted, reason: r.reason || '',
        by: nameOf(r.author || r.by), at: r.created || r.at || '',
    };
}
function visitOf(v) {
    const raw = stateCode(v.state ?? v.state_id, VISIT_STATE);
    return {
        id: v.id ?? v.visit_id, purpose: v.purpose || 'inspect',
        state: VISIT_CODE[raw] || raw,
        inspectorId: idOf(v.inspector) ?? v.inspector_id ?? null, inspectorName: nameOf(v.inspector),
        inspectorPhone: (v.inspector && v.inspector.phone) || '',
        finishedAt: v.finished_at || '', startedAt: v.started_at || '', plannedOn: v.planned_on || '',
        returnedAt: v.returned_at || '',
        incomplete: v.incomplete_reason || v.incomplete_reason_id ? { reason: nameOf(v.incomplete_reason), note: v.incomplete_note || '' } : null,
        outcome: v.outcome ? { reason: nameOf(v.outcome.reason), note: v.outcome.note || '', date: v.outcome.created || v.outcome.date || '' } : null,
    };
}
export function stageOf(item) {
    const whole = item.reviews.find((r) => r.inspectorId == null);
    if (whole?.accepted)
        return 'accepted';
    if (item.confirmation)
        return item.confirmation;
    const returned = item.reviews.filter((r) => !r.accepted);
    const visits = item.visits.filter((v) => v.purpose === 'inspect' && v.state !== 'removed');
    if (returned.length) {
        const last = returned.map((r) => r.at).sort().pop() || '';
        return visits.some((v) => v.state === 'finished' && v.finishedAt > last) ? 'resubmitted' : 'returned';
    }
    if (visits.some((v) => v.state === 'finished'))
        return 'waiting';
    if (visits.length)
        return 'progress';
    return 'none';
}
export function personStage(item, person) {
    const r = item.reviews.find((x) => x.inspectorId != null && String(x.inspectorId) === String(person.id));
    if (r?.accepted)
        return 'accepted';
    const whole = item.reviews.find((x) => x.inspectorId == null && x.accepted);
    if (whole)
        return 'accepted';
    const vs = item.visits.filter((v) => String(v.inspectorId) === String(person.id) && v.state !== 'removed');
    if (r && !vs.some(v => v.state === 'finished' && v.finishedAt > r.at))
        return 'returned';
    return vs.some((v) => v.state === 'finished') ? 'waiting' : 'progress';
}
export function compareState(row) {
    if (row.code === 'note')
        return 'note';
    if (row.conflict && row.pickedId == null)
        return 'pick';
    if (isEmpty(row.summary))
        return 'empty';
    if (row.cardValue === undefined)
        return 'unknown';
    if (isEmpty(row.cardValue))
        return 'new';
    return sameValue(row.cardValue, row.summary) ? 'same' : 'diff';
}
export const CHANGING = new Set(['new', 'diff', 'unknown']);
function valuesOf(it, names) {
    if (it.values && !Array.isArray(it.values) && typeof it.values === 'object') {
        const out = [];
        Object.entries(it.values).forEach(([pid, byCode]) => Object.entries(byCode || {}).forEach(([field, value]) => out.push({ inspectorId: pid, inspectorName: names.get(String(pid)) || '', field, value, picked: false })));
        return out;
    }
    if (Array.isArray(it.values)) {
        return it.values.map((v) => ({
            inspectorId: idOf(v.inspector) ?? v.inspector_id, inspectorName: nameOf(v.inspector),
            field: v.field, value: v.value, picked: !!v.picked,
        }));
    }
    const out = [];
    listOf(it.inspectors || it.people).forEach((p) => {
        const pid = idOf(p.inspector) ?? p.inspector_id ?? p.id;
        const pname = nameOf(p.inspector) || p.full_name || '';
        Object.entries(p.values || {}).forEach(([field, value]) => out.push({ inspectorId: pid, inspectorName: pname, field, value, picked: false }));
    });
    listOf(it.picks).forEach((pk) => out.forEach((v) => {
        if (v.field === pk.field && String(v.inspectorId) === String(pk.inspector_id ?? idOf(pk.inspector)))
            v.picked = true;
    }));
    return out;
}
function cardValueOf(it, code) {
    const src = it.card_values || it.card || null;
    if (src && Object.prototype.hasOwnProperty.call(src, code))
        return src[code] ?? null;
    const f = listOf(it.fields).find((x) => (x.field || x.code) === code);
    if (f && Object.prototype.hasOwnProperty.call(f, 'card_value'))
        return f.card_value ?? null;
    return undefined;
}
function confirmationOf(it, visits, reviews) {
    const kind = (it.kind || it.card_item?.kind)?.code;
    if (reviews.length
        || visits.some((v) => v.purpose === 'inspect' && v.state !== 'removed'))
        return null;
    if (it.inspected_by_admin === true && (kind === 'Movable' || kind === 'MovableList'))
        return 'recovered';
    if (kind !== 'MovableList')
        return null;
    if (it.inspected_from_inventory === true)
        return 'inventory';
    return it.inspected_on_creation === true ? 'creation' : null;
}
function itemOf(it, fields) {
    const ci = it.card_item || {};
    const visits = listOf(it.visits).map(visitOf);
    const reviews = [...listOf(it.reviews), ...(it.review ? [it.review] : [])].map(reviewOf).filter(Boolean);
    const names = new Map(visits.filter((v) => v.inspectorId != null).map((v) => [String(v.inspectorId), v.inspectorName]));
    const values = valuesOf(it, names);
    const serverSummary = it.summary && typeof it.summary === 'object' ? it.summary : null;
    const serverConflicts = Array.isArray(it.conflicts) ? new Set(it.conflicts) : null;
    const people = new Map();
    visits.filter((v) => v.purpose !== 'docs').forEach((v) => {
        if (v.inspectorId == null)
            return;
        const p = people.get(String(v.inspectorId)) || { id: v.inspectorId, name: v.inspectorName, removed: true, finishedAt: '', values: 0 };
        if (v.state !== 'removed')
            p.removed = false;
        if (v.finishedAt > p.finishedAt)
            p.finishedAt = v.finishedAt;
        people.set(String(v.inspectorId), p);
    });
    values.forEach((v) => {
        const p = people.get(String(v.inspectorId)) || { id: v.inspectorId, name: v.inspectorName, removed: false, finishedAt: '', values: 0 };
        if (!p.name)
            p.name = v.inspectorName;
        if (v.field !== 'note' && !isEmpty(v.value))
            p.values += 1;
        people.set(String(v.inspectorId), p);
    });
    const pc = it.photos_count && typeof it.photos_count === 'object' ? it.photos_count : null;
    const photoBy = pc ? pc.by_inspector || {} : it.photos_by_inspector || {};
    const active = [...people.values()].filter((p) => !p.removed).map((p) => ({ ...p, photos: Number(photoBy[p.id] ?? 0) }));
    const activeIds = new Set(active.map((p) => String(p.id)));
    const codes = [...new Set(values.filter((v) => activeIds.has(String(v.inspectorId))).map((v) => v.field))];
    const order = [...fields.keys()];
    codes.sort((a, b) => (order.indexOf(a) < 0 ? 999 : order.indexOf(a)) - (order.indexOf(b) < 0 ? 999 : order.indexOf(b)));
    const rows = codes.map((code) => {
        const field = fields.get(code) || { code, label: code, options: [], section: '' };
        const own = values.filter((v) => v.field === code && activeIds.has(String(v.inspectorId)) && !isEmpty(v.value));
        const distinct = [...new Map(own.map((v) => [keyOf(v.value), v])).values()];
        const conflict = serverConflicts ? serverConflicts.has(code) || (distinct.length > 1 && !serverSummary) : distinct.length > 1;
        const hasServerSummary = !!serverSummary && Object.prototype.hasOwnProperty.call(serverSummary, code);
        const picked = own.find((v) => v.picked || String(v.inspectorId) === String(it.picks?.[code]))
            || (conflict && hasServerSummary && !isEmpty(serverSummary[code]) ? own.find((v) => sameValue(v.value, serverSummary[code])) : null);
        const summary = hasServerSummary ? (serverSummary[code] ?? null)
            : conflict ? (picked ? picked.value : null) : (own[0]?.value ?? null);
        const cardValue = cardValueOf(it, code);
        const choice = it.decisions?.[code];
        const row = {
            decision: choice?.action === 'accept' ? 'accepted' : choice?.action === 'reject' ? 'rejected' : null,
            beforeText: choice ? displayValue(choice.before, field) : '',
            code, label: field.label, section: field.section, field,
            values: own.map((v) => ({ inspectorId: v.inspectorId, inspectorName: v.inspectorName || people.get(String(v.inspectorId))?.name || '', value: v.value, text: displayValue(v.value, field) })),
            conflict, pickedId: picked ? picked.inspectorId : null, summary, summaryText: displayValue(summary, field),
            cardValue, cardText: cardValue === undefined ? null : displayValue(cardValue, field),
        };
        row.state = compareState(row);
        return row;
    });
    const item = {
        id: ci.id ?? it.card_item_id ?? it.id,
        name: ci.name || [it.letter, it.name].filter(Boolean).join(' · '),
        kind: nameOf(ci.kind || it.kind),
        confirmation: confirmationOf(it, visits, reviews),
        visits, reviews, people: active, rows,
        audio: listOf(it.audio).filter(a => a.url).map(a => ({
            id: a.id, inspector: nameOf(a.inspector), at: a.created, url: a.url,
        })),
        photoIds: listOf(pc?.ids).map(String),
        photos: Number(pc ? pc.total : it.photos_count ?? it.photos ?? 0),
        valuesCount: rows.filter((r) => r.code !== 'note').length,
        changes: rows.filter((r) => !r.decision && CHANGING.has(r.state)).length,
        serverCanAccept: it.can_accept_item,
        serverRefusals: listOf(it.accept_refusals || it.refusals || it.reasons).map((x) => (typeof x === 'string' ? x : x.text || x.message || x.code || '')),
    };
    item.stage = stageOf(item);
    item.people.forEach((p) => { p.stage = personStage(item, p); });
    return item;
}
export function itemBlockers(item) {
    if (item.serverRefusals.length)
        return item.serverRefusals;
    const out = [];
    if (item.stage === 'accepted' || item.confirmation)
        return out;
    if (item.stage === 'none')
        out.push(t('ic.drawer.unassigned'));
    if (!item.valuesCount && !item.photos)
        out.push(t('ic.block.empty'));
    const unpicked = item.rows.filter((r) => r.state === 'pick');
    if (unpicked.length)
        out.push(t('ic.block.pick', { list: unpicked.map((r) => r.label).join(', ') }));
    const contributors = item.people.filter(p => p.values || p.photos);
    if (contributors.length > 1) {
        const waiting = contributors.filter(p => p.stage !== 'accepted');
        if (waiting.length)
            out.push(t('ic.block.people', { list: waiting.map((p) => p.name).join(', ') }));
    }
    if (item.stage === 'progress' || item.stage === 'returned' || item.people.some((p) => (p.values || p.photos) && p.stage === 'progress'))
        out.push(t('ic.block.notDone'));
    return out;
}
export const canAcceptItem = (item) => !item.confirmation && (item.serverCanAccept != null ? !!item.serverCanAccept : !itemBlockers(item).length) && item.stage !== 'accepted';
function foundOf(f) {
    const d = f.data || {};
    return {
        id: f.id, kind: f.kind || 'building', state: f.state || 'submitted', reason: f.reason || '',
        title: [d.kind_name || nameOf(d.kind), d.name || d.title, d.model].filter(Boolean).join(' · '),
        meta: [d.letter ? t('ic.found.letter', { v: d.letter }) : '', d.number || d.reg_number || d.plate || d.vin || '', d.address || d.location || '', d.description || d.note || '', nameOf(f.inspector), f.created || f.submitted_at || ''].filter(Boolean),
        photoIds: listOf(d.photo_ids).map(String),
        cardItemId: f.card_item_id ?? null,
    };
}
function earlyOf(e) {
    if (!e || (e.state && e.state !== 'sent'))
        return null;
    return {
        state: e.state || 'sent', itemIds: listOf(e.card_item_ids).map(String), note: e.note || '',
        by: nameOf(e.sent_by || e.author), at: e.created || e.sent_at || '',
    };
}
export function objectOf(o) {
    if (!o || typeof o !== 'object')
        return null;
    const pc = o.photos_count && typeof o.photos_count === 'object' ? o.photos_count : {};
    return {
        notes: listOf(o.notes).filter((n) => n && String(n.text || '').trim()).map((n) => ({ inspector: nameOf(n.inspector), text: String(n.text).trim(), at: n.at || '' })),
        contacts: listOf(o.contacts).map((c) => ({ id: c.id, name: c.full_name || '', role: c.role || '', phone: c.phone || '', addedBy: nameOf(c.added_by) })),
        photoIds: listOf(pc.ids).map(String),
        photos: Number(pc.total) || 0, photosBy: pc.by_inspector || {},
    };
}
export const objectShown = (model, site = []) => {
    const o = model.object;
    return !!o && (o.notes.length > 0 || o.contacts.length > 0 || o.photos > 0 || site.length > 0);
};
export function statusCaption(model) {
    const seen = new Map();
    model.items.forEach((i) => i.visits.forEach((v) => { if (v.purpose === 'inspect' && v.state !== 'removed')
        seen.set(String(v.id), v); }));
    const visits = [...seen.values()];
    if (!visits.length)
        return '';
    if (visits.some((v) => v.returnedAt && !(v.state === 'finished' && v.finishedAt > v.returnedAt)))
        return 'returned';
    if (visits.every((v) => v.state === 'finished'))
        return 'waiting';
    return visits.some((v) => v.state !== 'assigned') ? 'in_work' : 'assigned';
}
export function stripOf(item) {
    if (!item || (!item.people.length && item.stage === 'none'))
        return null;
    const visits = item.visits.filter((v) => v.purpose === 'inspect' && v.state !== 'removed');
    const last = (list) => list.filter(Boolean).sort().pop() || '';
    const whole = item.reviews.find((r) => r.inspectorId == null && r.accepted);
    const back = item.reviews.filter((r) => !r.accepted).sort((a, b) => String(a.at).localeCompare(String(b.at))).pop();
    const conflicts = item.rows.filter((r) => r.conflict).length;
    const contributing = item.people.filter(p => p.values || p.photos);
    const team = contributing.length > 1;
    return {
        id: item.id, people: item.people.map((p) => p.name), stage: item.stage,
        teamAccepted: team && item.stage !== 'accepted' ? { a: contributing.filter((p) => p.stage === 'accepted').length, b: contributing.length } : null,
        finishedAt: last(visits.map((v) => v.finishedAt)), returnedAt: last(visits.map((v) => v.returnedAt)) || (back ? back.at : ''),
        planned: [...new Set(visits.map((v) => v.plannedOn).filter(Boolean))].sort(),
        values: item.valuesCount, changes: item.changes, conflicts, photos: item.photos,
        acceptedAt: whole ? whole.at : '', acceptedBy: whole ? whole.by : '', returnReason: item.stage === 'returned' && back ? back.reason : '',
    };
}
export function inspectionOf(body, fields) {
    const b = body || {};
    const items = listOf(b.items).map((it) => itemOf(b.can_accept_item === false && it.can_accept_item == null ? { ...it, can_accept_item: false } : it, fields));
    return {
        items,
        found: listOf(b.found).map(foundOf).filter((f) => f.state !== 'draft'),
        object: objectOf(b.object),
        early: earlyOf(b.early),
        recovery: b.recovery,
        serverCanAccept: b.can_accept_inspection,
        serverRefusals: listOf(b.accept_refusals || b.refusals || b.reasons).map((x) => (typeof x === 'string' ? x : x.text || x.message || x.code || '')),
        accepted: !!b.accepted || b.state === 'accepted',
    };
}
export function requestsOf(body) {
    return listOf(Array.isArray(body) ? body : body?.items).map((r) => ({
        id: r.id, title: r.title || '', note: r.note || '', dueDate: r.due_date || '',
        state: stateCode(r.state ?? r.state_id, REQUEST_STATE) || 'open',
        by: nameOf(r.author), at: r.created || '',
        to: [...new Set(listOf(r.inspectors).map(nameOf))].join(', '),
        rows: listOf(r.rows).map(rowOf),
    })).sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
function rowState(raw) {
    const code = stateCode(raw, ROW_STATE);
    return ROW_CODE[code] || code || 'waiting';
}
export function rowOf(x) {
    const a = x.answer || {};
    return {
        id: x.id, kind: x.kind || 'doc', source: x.source || (x.doc_request_id ? 'request' : 'site'), title: x.title || '',
        docType: nameOf(x.doc_type), docTypeId: idOf(x.doc_type) ?? x.doc_type_id ?? null,
        pages: listOf(x.pages), number: x.number || '', date: x.doc_date || '', issuer: x.issuer || '', note: x.note || '',
        refDocument: nameOf(x.ref_document), refDocumentId: x.ref_document_id ?? idOf(x.ref_document),
        party: x.party ? nameOf(x.party) || x.party.label || '' : '',
        result: a.result || x.result || '', answerDocumentId: idOf(a.document) ?? idOf(x.answer_document) ?? x.answer_document_id ?? null,
        filesCount: a.document?.files_count || 0, answerName: nameOf(a.document) || nameOf(x.answer_document), files: listOf(x.answer_document?.files || x.files),
        scanDate: a.scan_date || x.scan_date || '', answerNote: a.note || x.answer_note || '',
        answeredBy: nameOf(a.by || x.answered_by), answeredAt: a.at || x.answered_at || '',
        state: rowState(x.state ?? x.state_id), reviewReason: x.review_reason || '',
        retakePages: listOf(x.retake_pages), waitsVisit: !!x.waits_visit, cardItemId: idOf(x.card_item) ?? x.card_item_id ?? null,
        visitId: x.visit_id ?? idOf(x.visit), reviewedAt: x.reviewed?.at || '', reviewedBy: nameOf(x.reviewed?.by),
        card: x.card ? { id: idOf(x.card), eni: x.card.eni || '', title: x.card.title || '', type: nameOf(x.card.type), typeCode: x.card.type?.code || '', ...(x.card.cod ? { cod: nameOf(x.card.cod) } : {}) } : null,
        cardItem: nameOf(x.card_item), inspector: nameOf(x.inspector || a.by || x.answered_by),
        requestDue: x.request?.due_date || '', requestId: x.doc_request_id ?? x.request?.id ?? idOf(x.doc_request), requestTitle: x.request?.title || x.doc_request?.title || '',
    };
}
export const rowTitle = (r) => r.title || r.answerName || r.docType || r.party || '';
export function siteOf(body) {
    return listOf(Array.isArray(body) ? body : body?.items).map(rowOf).filter((r) => r.source === 'site' || r.source === 'inventory');
}
const HISTORY_KINDS = new Set(['answered', 'accepted', 'returned', 'rejected', 'fixed', 'moved']);
export function historyOf(body) {
    return listOf(Array.isArray(body) ? body : body?.items).filter((h) => h && HISTORY_KINDS.has(h.kind))
        .map((h) => ({ kind: h.kind, at: h.at || '', by: nameOf(h.by), reason: h.reason || '', pages: listOf(h.pages) }))
        .sort((a, b) => String(b.at).localeCompare(String(a.at)));
}
export function inspectionBlockers(model, requests, site = []) {
    if (model.serverRefusals.length)
        return model.serverRefusals;
    const out = [];
    const notAccepted = model.items.filter((i) => i.stage !== 'accepted' && !i.confirmation);
    if (notAccepted.length)
        out.push(t('ic.block.items', { list: notAccepted.map((i) => i.name).join(', ') }));
    const found = model.found.filter((f) => f.state === 'submitted');
    if (found.length)
        out.push(t('ic.block.found', { n: found.length }));
    const review = requests.flatMap((r) => r.rows).filter((r) => r.state === 'review');
    if (review.length)
        out.push(t('ic.block.rows', { n: review.length }));
    const siteReview = site.filter((r) => r.state === 'review');
    if (siteReview.length)
        out.push(t('ic.block.site', { n: siteReview.length }));
    return out;
}
export const canAcceptInspection = (model, requests, site = []) => !model.accepted && !!model.items.length && (model.serverCanAccept != null ? !!model.serverCanAccept : !inspectionBlockers(model, requests, site).length);
export function summaryOf(model, requests, site = []) {
    const rows = [...requests.flatMap((r) => r.rows), ...site];
    const people = new Map();
    model.items.forEach((i) => i.people.forEach((p) => people.set(String(p.id), p.name)));
    const finished = model.items.flatMap((i) => i.visits).filter((v) => v.finishedAt).map((v) => v.finishedAt).sort();
    return {
        items: model.items.length,
        accepted: model.items.filter((i) => i.stage === 'accepted' || i.confirmation).length,
        waiting: model.items.filter((i) => i.stage === 'waiting' || i.stage === 'resubmitted').length,
        changes: model.items.reduce((s, i) => s + i.changes, 0),
        photos: model.items.reduce((s, i) => s + i.photos, 0) + (model.object ? model.object.photos : 0),
        found: model.found.filter((f) => f.state === 'submitted').length,
        rowsReview: rows.filter((r) => r.state === 'review').length,
        openRequests: requests.filter((r) => r.state === 'open').length,
        people: [...people.values()],
        lastFinished: finished.pop() || '',
        incomplete: model.items.flatMap((i) => i.visits.filter((v) => v.incomplete).map((v) => ({ item: i.name, ...v.incomplete }))),
        failed: model.items.flatMap((i) => i.visits.filter((v) => v.outcome).map((v) => ({ item: i.name, inspector: v.inspectorName, ...v.outcome }))),
    };
}
export const badgeOf = (s) => s.waiting + s.rowsReview + s.found;
