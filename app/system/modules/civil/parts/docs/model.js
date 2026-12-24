import { t as translate } from '../../../../localization/index.js';
import { findDuplicate } from '../../../../kernel/fileHash.js';
import { resolvePdfMeta } from '../viewer/pdf.js';
import { applyKnownPdfMeta } from '../../../../kernel/pdfRender.js';
import { officeFormatOf, resolveDocxMeta, applyKnownDocxMeta } from '../../../../kernel/officeView.js';
import { documentCard, adaptCard } from '../../../../kernel/documentsApi.js';
import { loadDocFiles } from '../../../../kernel/docTree.js';
import { COD_SCOPE, codDocsOf } from '../../../../kernel/codDocs.js';
export function ensureDocPages(d, onReady) {
    ensureDocFiles(d, onReady);
    applyKnownPdfMeta(d.file);
    applyKnownDocxMeta(d.file);
    if (d.file && d.file.kind === 'pdf' && !d.file.pageCount && !d.file.metaPending) {
        resolvePdfMeta(d.file).then((known) => {
            if (!known)
                return;
            d.pages = null;
            if (onReady)
                onReady();
        });
    }
    if (d.file && !d.file.pageCount && !d.file.metaPending && officeFormatOf(d.file) === 'docx') {
        resolveDocxMeta(d.file).then((known) => {
            if (!known)
                return;
            d.pages = null;
            if (onReady)
                onReady();
        });
    }
    if (d.pages)
        return;
    if (d.file && d.file.kind === 'pdf') {
        const n = Math.max(1, d.file.pageCount || 1);
        d.pages = Array.from({ length: n }, (_, i) => ({ kind: 'pdf', src: i + 1 }));
    }
    else if (d.file && officeFormatOf(d.file) === 'docx') {
        const n = Math.max(1, d.file.pageCount || 1);
        d.pages = Array.from({ length: n }, (_, i) => ({ kind: 'docx', src: i + 1 }));
    }
    else if (d.file && d.file.kind === 'image') {
        d.pages = [{ kind: 'image' }];
    }
    else if (d.file) {
        d.pages = [{ kind: 'other' }];
    }
    else {
        d.pages = [];
    }
}
const fetchDocFiles = (id) => documentCard(id).then((card) => adaptCard(card).files);
export function ensureDocFiles(d, onReady) {
    return loadDocFiles(d, fetchDocFiles, onReady);
}
export function showDocFile(d, i) {
    if (!d || !d.files || !d.files[i])
        return;
    d.fileIdx = i;
    d.file = d.files[i];
    d.pages = null;
}
export { pickFile } from '../../../../kernel/fileUpload.js';
export { attachedFileFrom, isFileTooLarge, MAX_DOC_FILE_MB, } from '../../../../kernel/fileUpload.js';
export function docListFor(ctx, scope) {
    if (scope === COD_SCOPE)
        return codDocsOf(ctx.rec);
    ctx.rec.docs = ctx.rec.docs || [];
    return ctx.rec.docs;
}
function scopeLabel() {
    return 'ОЦ';
}
export function scopeLabelOf(ctx, scope) {
    if (scope === COD_SCOPE)
        return translate('cards.cod.pill');
    return (ctx && ctx.rec && ctx.rec.scopeLabel) || scopeLabel();
}
export { releaseAttachedFile } from '../../../../kernel/fileUpload.js';
import { uploadCardFile, dictValueId, serverFileOf, isUploadTooLarge, MAX_UPLOAD_MB } from '../../../../kernel/fileUpload.js';
import { photoSlot } from '../../../../kernel/photoFloors.js';
import { attachCardDocuments } from '../../../../kernel/documentPick.js';
export { isUploadTooLarge, MAX_UPLOAD_MB };
export const KIND = 'Civil';
const isoToday = () => new Date().toISOString().slice(0, 10);
function uploadTargetOf(ctx, oiId) {
    const cardId = ctx.rec && ctx.rec.id;
    if (!cardId || !/^\d+$/.test(String(cardId)))
        return null;
    if (!/^\d+$/.test(String(oiId)))
        return null;
    return { cardId, cardItemId: Number(oiId) };
}
export function attachDocs(ctx, scope, { target = null, files = [] } = {}) {
    return attachCardDocuments({ ctx, kind: ctx.docKind || KIND, list: docListFor(ctx, scope), target, files });
}
export async function uploadPhoto(ctx, oiId, cat, file) {
    const target = uploadTargetOf(ctx, oiId);
    if (!target || target.cardItemId == null) {
        throw new Error(translate('cards.saveBeforePhoto'));
    }
    const oi = (ctx.rec.oi || []).find((o) => o.id === oiId);
    const slot = photoSlot(oi, cat);
    const categoryId = await dictValueId('PhotoCat', slot.cat, KIND);
    if (categoryId == null)
        throw new Error(translate('cards.photoCategoryMissing', { value1: slot.cat }));
    const shot = await findDuplicate(file, (((oi || {}).photoFiles || {})[cat] || [])
        .map((f, i) => ({ name: `${translate('cards.ui.snapshotNoun')} ${i + 1}`, file: f })));
    if (shot)
        throw new Error(translate('cards.photoDuplicate', { value1: cat, value2: shot.name }));
    const d = await uploadCardFile(target.cardId, file, {
        cardItemId: target.cardItemId,
        categoryId,
        floorId: slot.floorId,
        docDate: isoToday(),
    });
    return { ...serverFileOf(d), docId: String(d.id) };
}
