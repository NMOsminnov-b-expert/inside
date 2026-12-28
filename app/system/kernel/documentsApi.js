import { t } from '../localization/index.js';
import { apiGet, apiPost, apiDelete, apiPatch } from './api.js';
import { historyQuery } from './historyFeed.js';
import { putFile, fileKindOf } from './fileUpload.js';
import { contentTypeOf } from './docFormats.js';
export { allowedFormatsFor, acceptFor, formatsLabel, docFormatOf, isAllowedDocFile, contentTypeOf, DOC_ACCEPT, isPdfOnlyKind, kindTakesFiles, } from './docFormats.js';
export function createDocument(fields) {
    return apiPost('/documents', {
        name: fields.name || '',
        kind_id: fields.kindId != null ? fields.kindId : null,
        number: fields.number || null,
        doc_date: fields.date || null,
        status_id: fields.statusId != null ? fields.statusId : null,
        institution_id: fields.institutionId != null ? fields.institutionId : null,
        owner_name: fields.owner || null,
        reg_authority: fields.authority || null,
        reg_date: fields.regDate || null,
        affiliation: fields.affiliation || null,
    });
}
export function documentPatchOps(fields) {
    const ops = [];
    const patch = {};
    const text = (key, path, field) => {
        if (!(key in fields))
            return;
        const value = (fields[key] || '').trim() || null;
        ops.push({ op: 'replace', path, value });
        patch[field || key] = value || '';
    };
    text('name', '/name');
    text('number', '/number');
    text('owner', '/owner_name', 'owner');
    text('authority', '/reg_authority', 'authority');
    text('affiliation', '/affiliation');
    const ref = (key, path) => {
        if (!(key in fields))
            return;
        ops.push({ op: 'replace', path, value: fields[key] ?? null });
        patch[key] = fields[key] ?? null;
    };
    ref('statusId', '/status_id');
    ref('institutionId', '/institution_id');
    if ('regDate' in fields) {
        ops.push({ op: 'replace', path: '/reg_date', value: fields.regDate || null });
        patch.regDate = fields.regDate || '';
    }
    if ('kindId' in fields) {
        ops.push({ op: 'replace', path: '/kind_id', value: fields.kindId });
        patch.kindId = fields.kindId;
        patch.type = fields.typeName || t('pages.other');
    }
    if ('date' in fields) {
        ops.push({ op: 'replace', path: '/doc_date', value: fields.date || null });
        patch.date = fields.date || '';
    }
    return { ops, patch };
}
export async function patchDocument(id, fields) {
    const { ops } = documentPatchOps(fields);
    if (!ops.length)
        return null;
    await apiPatch(`/documents/${encodeURIComponent(id)}`, ops);
    return adaptCard(await documentCard(id));
}
export function documentCard(id) {
    return apiGet(`/documents/${encodeURIComponent(id)}/card`);
}
export function documentHistory(id, { skip = 0, top = 50, actorId, from, to, text, where } = {}, signal) {
    const query = historyQuery({ skip, top, actorId, from, to, text, where });
    return apiGet(`/documents/${encodeURIComponent(id)}/history?${query}`, signal ? { signal } : undefined);
}
export function documentHistoryActors(id) {
    return apiGet(`/documents/${encodeURIComponent(id)}/history/actors`);
}
export async function attachFile(id, file, onProgress) {
    const slot = await apiPost(`/documents/${encodeURIComponent(id)}/files`, {
        name: file.name,
        content_type: contentTypeOf(file),
    });
    await putFile(slot.upload_url, file, onProgress);
    return apiPost(`/documents/${encodeURIComponent(id)}/files/${slot.id}/confirm`, {});
}
export function detachFile(id, fileId) {
    return apiDelete(`/documents/${encodeURIComponent(id)}/files/${encodeURIComponent(fileId)}`);
}
export function linkDocument(id, { cardId }) {
    return apiPost(`/documents/${encodeURIComponent(id)}/links`, {
        card_id: cardId != null ? Number(cardId) : null,
    });
}
export function archiveDocument(id) {
    return apiPost(`/documents/${encodeURIComponent(id)}/archive`, {});
}
export function unlinkDocument(id, linkId) {
    return apiDelete(`/documents/${encodeURIComponent(id)}/links/${encodeURIComponent(linkId)}`);
}
export function adaptCard(card) {
    return {
        serverId: card.id,
        canEdit: card.can_edit === true,
        kindId: card.kind ? card.kind.id : null,
        type: (card.kind && card.kind.name) || 'Прочее',
        name: card.name || '',
        number: card.number || '',
        date: (card.doc_date || '').slice(0, 10),
        status: (card.status && card.status.name) || '',
        statusId: card.status ? card.status.id : null,
        institution: (card.institution && card.institution.name) || '',
        institutionId: card.institution ? card.institution.id : null,
        regDate: (card.reg_date || '').slice(0, 10),
        affiliation: card.affiliation || '',
        owner: card.owner_name || '',
        authority: card.reg_authority || '',
        archived: !!card.archived,
        addedAt: (card.confirmed_at || '').slice(0, 10),
        archivedAt: card.archived_at || '',
        archivedBy: (card.archived_by && card.archived_by.name) || '',
        files: (card.files || []).map((f) => ({
            id: 'f' + f.id,
            fileId: f.id,
            name: f.name || '',
            mime: f.content_type || '',
            kind: fileKindOf(f.content_type || ''),
            dataUrl: f.url || '',
            size: f.size || 0,
            pending: !!f.pending,
        })),
        links: (card.links || []).map((l) => ({
            id: l.id,
            cardId: l.card_id || null,
            eni: l.card_eni || '',
            title: l.card_title || '',
            typeCode: l.card_type ? l.card_type.code || '' : '',
            cardType: l.card_type ? l.card_type.name || '' : '',
            label: l.card_label || '',
            movable: !!l.movable,
        })),
        codLinks: (card.cod_links || []).map((l) => ({ id: l.id, nodeId: l.node_id, key: l.key || '', name: l.name || '', kind: l.kind || '' })),
    };
}
