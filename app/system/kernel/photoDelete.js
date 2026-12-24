import { photoDeleteText, LAND_PHOTO_CAT } from './photoLand.js';
import { mediaIcons } from './mediaIcons.js';
import { t } from '../localization/index.js';
import { esc } from './dom.js';
import { apiDelete } from './api.js';
import { confirmDialog } from './dialog.js';
import { canManagePhotos } from './phonePhotos.js';
import { showFailure } from './failure.js';
import { undoableDelete, flushPendingDeletes } from './undoDelete.js';
import { eachLimit } from './eachLimit.js';
export function photoDeleteButton(rec, hasPhotos, allowAll = true) {
    if (!canManagePhotos(rec) || !hasPhotos)
        return '';
    const single = `<button type="button" class="tool-btn media-danger" data-viewer-delete-photo title="${esc(t('cards.phone.deleteShot'))}" aria-label="${esc(t('cards.phone.deleteShot'))}">${mediaIcons.trash}</button>`;
    return allowAll ? single + `<button type="button" class="tool-btn media-danger" data-viewer-delete-all-photos title="${esc(t('insp.deleteAllPhotos'))}" aria-label="${esc(t('insp.deleteAllPhotos'))}">${mediaIcons.trashAll}</button>` : single;
}
function takeFile(oi, cat, docId) {
    const files = oi.photoFiles?.[cat] || [];
    const at = files.findIndex(item => item?.docId === docId);
    if (at < 0)
        return -1;
    files.splice(at, 1);
    oi.hiddenIds?.add(String(docId));
    oi.photos[cat] = Math.max(0, (Number(oi.photos[cat]) || 0) - 1);
    if (!oi.photos[cat]) {
        delete oi.photos[cat];
        delete oi.photoFiles[cat];
    }
    return at;
}
function putFileBack(oi, cat, file, at) {
    oi.photoFiles = oi.photoFiles || {};
    oi.photos = oi.photos || {};
    const files = oi.photoFiles[cat] || (oi.photoFiles[cat] = []);
    oi.hiddenIds?.delete(String(file.docId));
    if (files.some(item => item?.docId === file.docId))
        return;
    files.splice(Math.min(Math.max(at, 0), files.length), 0, file);
    oi.photos[cat] = (Number(oi.photos[cat]) || 0) + 1;
}
export function bindPhotoDelete(ctx, current, afterDelete) {
    bindAllPhotoDelete(ctx, current, afterDelete);
    const button = ctx.scope.$('[data-viewer-delete-photo]');
    if (!button)
        return;
    button.onclick = async (event) => {
        event.stopPropagation();
        if (button.disabled || !canManagePhotos(ctx.rec))
            return;
        const { oi, cat, index } = current() || {};
        const file = oi?.photoFiles?.[cat]?.[index];
        if (!file?.docId) {
            ctx.toast(t('cards.phone.deleteFailed', { n: 1 }), 'warn');
            return;
        }
        button.disabled = true;
        let yes = false;
        try {
            yes = await confirmDialog({ title: t('cards.phone.deleteTitle', { n: 1 }), text: photoDeleteText(ctx.rec, oi, cat, file.name || cat), okLabel: t('cards.phone.delete'), danger: true });
        }
        finally {
            button.disabled = false;
        }
        if (!yes)
            return;
        let at = -1;
        undoableDelete({
            toast: ctx.toast,
            message: t('cards.photoDeleted'),
            hide: () => { at = takeFile(oi, cat, file.docId); afterDelete(); },
            restore: () => { if (at >= 0)
                putFileBack(oi, cat, file, at); afterDelete(); },
            commit: () => apiDelete(`/documents/${encodeURIComponent(file.docId)}`),
            onFail: error => showFailure(error, { toast: ctx.toast, fallback: t('cards.phone.deleteFailed', { n: 1 }) }),
        });
    };
}
async function deleteEntries(oi, entries) {
    const failed = [];
    await eachLimit(entries, 4, async (entry) => {
        try {
            if (!entry.file.docId)
                throw new Error('Missing document ID');
            await apiDelete(`/documents/${encodeURIComponent(entry.file.docId)}`);
            takeFile(oi, entry.cat, entry.file.docId);
        }
        catch {
            failed.push(entry);
        }
    });
    return failed;
}
function reportLeft(ctx, oi, entries, removed, afterDelete) {
    if (removed)
        afterDelete();
    if (!entries.length)
        return;
    const retryable = entries.filter(entry => entry.file.docId);
    ctx.toast(t('cards.phone.deleteFailed', { n: entries.length }), 'warn', retryable.length ? {
        action: {
            label: t('cards.retry'),
            run: async () => {
                const left = await deleteEntries(oi, retryable);
                reportLeft(ctx, oi, left, retryable.length - left.length, afterDelete);
            },
        },
    } : undefined);
}
function bindAllPhotoDelete(ctx, current, afterDelete) {
    const button = ctx.scope.$('[data-viewer-delete-all-photos]');
    if (!button)
        return;
    button.onclick = async (event) => {
        event.stopPropagation();
        if (button.disabled || !canManagePhotos(ctx.rec))
            return;
        const { oi } = current() || {};
        const entries = Object.entries(oi?.photoFiles || {}).flatMap(([cat, files]) => files.map(file => ({ cat, file })));
        if (!entries.length)
            return;
        const single = ctx.scope.$('[data-viewer-delete-photo]');
        button.disabled = true;
        if (single)
            single.disabled = true;
        try {
            const label = oi.letter ? `${t('cards.ui.unitShort')} ${oi.letter}` : oi.name || '—';
            if (!await confirmDialog({ title: t('insp.deleteAllTitle', { n: entries.length, label }), text: photoDeleteText(ctx.rec, oi, entries.find((x) => x.cat === LAND_PHOTO_CAT)?.cat, t('insp.deleteAllHint')), okLabel: t('cards.phone.delete'), danger: true }))
                return;
            await flushPendingDeletes();
            const failed = await deleteEntries(oi, entries);
            reportLeft(ctx, oi, failed, entries.length - failed.length, afterDelete);
        }
        finally {
            button.disabled = false;
            if (single)
                single.disabled = false;
        }
    };
}
