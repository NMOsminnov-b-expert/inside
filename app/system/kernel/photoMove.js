import { t } from '../localization/index.js';
import { apiPatch } from './api.js';
import { dictValueId, isUploadTooLarge, MAX_UPLOAD_MB } from './fileUpload.js';
import { findDuplicate } from './fileHash.js';
import { canManagePhotos } from './phonePhotos.js';
import { photoOwner } from './photoLand.js';
import { LAND_GROUP, setPhotoGroupCollapsed } from './photoLayout.js';
import { photoSlot } from './photoFloors.js';
import { dragBatch, batchDragImage, runMove } from './photoSelect.js';
import { CARRY_TYPE, carryItems } from './dropTargets.js';
const redrawKeepingInput = (ctx) => (ctx.redrawKeepingInput || ctx.render)();
export const PHOTO_ACCEPT = 'image/*,.heic,.heif,.webp';
export function movePhotoToCategory(documentId, categoryId, floorId = null) {
    return apiPatch(`/documents/${encodeURIComponent(documentId)}`, [
        { op: 'replace', path: '/category_id', value: categoryId },
        { op: 'replace', path: '/floor_id', value: floorId != null ? Number(floorId) : null },
    ]);
}
export function movePhotoToLetter(documentId, cardItemId, categoryId, floorId = null) {
    return apiPatch(`/documents/${encodeURIComponent(documentId)}`, [
        { op: 'replace', path: '/card_item_id', value: Number(cardItemId) },
        { op: 'replace', path: '/category_id', value: categoryId },
        { op: 'replace', path: '/floor_id', value: floorId != null ? Number(floorId) : null },
    ]);
}
function dropFrom(oi, cat, at) {
    const files = oi.photoFiles[cat];
    files.splice(at, 1);
    oi.photos[cat] = Math.max(0, (Number(oi.photos[cat]) || 0) - 1);
    if (!oi.photos[cat]) {
        delete oi.photos[cat];
        delete oi.photoFiles[cat];
    }
}
function putInto(oi, cat, file, at = Infinity) {
    oi.photos = oi.photos || {};
    oi.photoFiles = oi.photoFiles || {};
    const files = (oi.photoFiles[cat] = oi.photoFiles[cat] || []);
    const count = Number(oi.photos[cat]) || 0;
    while (files.length < count)
        files.push(null);
    files.splice(Math.min(at, files.length), 0, file);
    oi.photos[cat] = count + 1;
}
function keepOrder(obj, order) {
    if (!obj)
        return;
    const keys = Object.keys(obj);
    const rank = (k) => { const i = order.indexOf(k); return i < 0 ? order.length + keys.indexOf(k) : i; };
    const copy = { ...obj };
    keys.forEach((k) => { delete obj[k]; });
    [...keys].sort((a, b) => rank(a) - rank(b)).forEach((k) => { obj[k] = copy[k]; });
}
export function relocatePhoto(oi, fromCat, index, toCat) {
    if (!oi || !oi.photos || fromCat === toCat)
        return null;
    const file = ((oi.photoFiles || {})[fromCat] || [])[index];
    if (!file || !file.docId)
        return null;
    const order = Object.keys(oi.photos);
    dropFrom(oi, fromCat, index);
    putInto(oi, toCat, file);
    return { file, fromCat, index, toCat, order };
}
export function undoRelocate(oi, move) {
    const files = ((oi && oi.photoFiles) || {})[move.toCat] || [];
    const at = files.findIndex((f) => f && f.docId === move.file.docId);
    if (at < 0)
        return false;
    dropFrom(oi, move.toCat, at);
    putInto(oi, move.fromCat, move.file, move.index);
    keepOrder(oi.photos, move.order);
    keepOrder(oi.photoFiles, move.order);
    return true;
}
export async function movePhotoWithRollback({ oi, fromCat, index, toCat, resolveCategory, patch = movePhotoToCategory, onChange }) {
    const slot = photoSlot(oi, toCat);
    const move = relocatePhoto(oi, fromCat, index, toCat);
    if (!move)
        return { ok: false, move: null, error: null };
    if (slot.floorId != null) {
        oi.photoFloorIds = oi.photoFloorIds || {};
        oi.photoFloorIds[toCat] = String(slot.floorId);
    }
    if (onChange)
        onChange();
    try {
        const categoryId = await resolveCategory(slot.cat);
        if (categoryId == null)
            throw new Error(t('cards.photoCategoryMissing', { value1: slot.cat }));
        await patch(move.file.docId, categoryId, slot.floorId);
        return { ok: true, move, error: null };
    }
    catch (error) {
        undoRelocate(oi, move);
        if (onChange)
            onChange();
        return { ok: false, move, error };
    }
}
export async function uploadPhotoBatch(files, { upload, onUploaded, isDuplicate, tooLarge = isUploadTooLarge, onProgress } = {}) {
    const list = (files || []).filter(Boolean);
    const res = { total: list.length, uploaded: [], duplicates: [], tooLarge: [], failed: [] };
    for (let i = 0; i < list.length; i++) {
        const file = list[i];
        if (tooLarge(file)) {
            res.tooLarge.push(file);
        }
        else {
            let doc;
            let error = null;
            try {
                doc = await upload(file);
            }
            catch (e) {
                error = e || new Error('');
            }
            if (!error) {
                res.uploaded.push(file);
                if (onUploaded)
                    onUploaded(doc, file);
            }
            else {
                let dup = false;
                try {
                    dup = !!(isDuplicate && await isDuplicate(file));
                }
                catch {
                    dup = false;
                }
                (dup ? res.duplicates : res.failed).push({ file, reason: error.message || '' });
            }
        }
        if (onProgress)
            onProgress(i + 1, list.length);
    }
    return res;
}
export function photoBatchSummary(res) {
    const clean = res.uploaded.length === res.total;
    const lines = [];
    if (res.duplicates.length)
        lines.push(t('photos.batch.duplicates', { n: res.duplicates.length }));
    if (res.tooLarge.length)
        lines.push(t('photos.batch.tooLarge', { n: res.tooLarge.length, mb: MAX_UPLOAD_MB }));
    if (res.failed.length) {
        lines.push(t('photos.batch.failed', { n: res.failed.length }));
        const reason = res.failed.map((f) => f.reason).find(Boolean);
        if (reason)
            lines.push(t('photos.batch.reason', { reason }));
    }
    return {
        tone: clean ? 'ok' : 'warn',
        title: clean
            ? t('photos.batch.done', { n: res.total })
            : t('photos.batch.partial', { done: res.uploaded.length, total: res.total }),
        lines,
        retry: res.failed.map((f) => f.file),
    };
}
function batchPanel(total) {
    const wrap = document.getElementById('toastWrap');
    if (!wrap)
        return null;
    const el = document.createElement('div');
    el.className = 'toast toast-info';
    el.setAttribute('role', 'status');
    el.setAttribute('aria-live', 'polite');
    el.innerHTML = `<div class="toast-msg" style="min-width:0">
      <span data-pb-title style="display:block"></span>
      <span data-pb-track style="display:block;margin-top:6px;height:3px;border-radius:2px;background:var(--line-soft)">
        <span data-pb-fill style="display:block;height:100%;width:0;border-radius:2px;background:var(--blue-600);transition:width .12s linear"></span>
      </span>
      <span data-pb-lines style="display:block;margin-top:4px;font-size:var(--t-body);color:var(--ink-body)" hidden></span>
      <button type="button" class="btn btn-ghost btn-sm" data-pb-retry style="margin-top:8px" hidden></button>
    </div>
    <button class="toast-x" type="button" data-pb-close aria-label="${t('cards.close')}" hidden>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
    </button>`;
    const $ = (sel) => el.querySelector(sel);
    const close = () => el.remove();
    $('[data-pb-close]').addEventListener('click', close);
    wrap.appendChild(el);
    const progress = (done) => {
        $('[data-pb-title]').textContent = t('photos.batch.progress', { done, total });
        $('[data-pb-fill]').style.width = Math.round((done / total) * 100) + '%';
    };
    progress(0);
    return {
        progress,
        close,
        finish(summary, onRetry) {
            el.className = `toast toast-${summary.tone}`;
            el.setAttribute('role', summary.tone === 'warn' ? 'alert' : 'status');
            $('[data-pb-title]').textContent = summary.title;
            $('[data-pb-track]').hidden = true;
            const lines = $('[data-pb-lines]');
            lines.textContent = summary.lines.join('\n');
            lines.style.whiteSpace = 'pre-line';
            lines.hidden = !summary.lines.length;
            $('[data-pb-close]').hidden = false;
            const retry = $('[data-pb-retry]');
            if (summary.retry.length && onRetry) {
                retry.textContent = t('photos.batch.retry', { n: summary.retry.length });
                retry.hidden = false;
                retry.addEventListener('click', () => { close(); onRetry(summary.retry); });
            }
        },
    };
}
export async function uploadPhotoFiles(ctx, files, { upload, add, candidates = () => [], rejected = [], onDone }) {
    if (rejected.length) {
        ctx.toast(t('photos.notImages', { names: rejected.map((f) => f.name).join(', ') }), 'warn');
    }
    const list = (Array.isArray(files) ? files : [files]).filter(Boolean);
    if (!list.length)
        return null;
    const panel = list.length > 1 ? batchPanel(list.length) : null;
    const res = await uploadPhotoBatch(list, {
        upload,
        onUploaded: (doc, file) => add(doc, file),
        isDuplicate: (file) => findDuplicate(file, candidates()),
        onProgress: (done) => { if (panel)
            panel.progress(done); },
    });
    if (onDone)
        onDone(res);
    if (list.length === 1) {
        const [file] = list;
        if (res.uploaded.length)
            ctx.toast(`${t('cards.photosUploaded')} ${file.name}`, 'ok', { key: 'photos.batch' });
        else if (res.tooLarge.length)
            ctx.toast(t('cards.fileSizeError', { value1: MAX_UPLOAD_MB }), 'warn');
        else
            ctx.toast(((res.duplicates[0] || res.failed[0]) || {}).reason || t('cards.loadPhoto'), 'warn');
        return res;
    }
    const summary = photoBatchSummary(res);
    if (!panel) {
        ctx.toast([summary.title, ...summary.lines].join('. '), summary.tone, { key: 'photos.batch' });
    }
    else if (summary.tone === 'ok') {
        panel.close();
        ctx.toast(summary.title, 'ok', { key: 'photos.batch' });
    }
    else {
        panel.finish(summary, (again) => uploadPhotoFiles(ctx, again, { upload, add, candidates, onDone }));
    }
    return res;
}
export async function uploadPhotos(ctx, oi, cat, files, kit, rejected = []) {
    if (!oi) {
        if (rejected.length)
            ctx.toast(t('photos.notImages', { names: rejected.map((f) => f.name).join(', ') }), 'warn');
        return null;
    }
    const source = oi;
    oi = photoOwner(ctx.rec, source, cat);
    const candidates = () => (((oi.photoFiles || {})[cat]) || [])
        .filter(Boolean)
        .map((f, i) => ({ name: `${t('cards.ui.snapshotNoun')} ${i + 1}`, file: f }));
    let added = false;
    return uploadPhotoFiles(ctx, files, {
        upload: (file) => kit.upload(oi, cat, file),
        add: (doc) => {
            kit.add(oi, cat, doc);
            if (source !== oi)
                setPhotoGroupCollapsed(LAND_GROUP, false);
            const slot = photoSlot(oi, cat);
            if (slot.floorId != null)
                oi.photoFloorIds = { ...(oi.photoFloorIds || {}), [cat]: String(slot.floorId) };
            ctx.ui.accOpen = ctx.ui.accOpen || {};
            ctx.ui.accOpen['ph|' + oi.id + '|' + cat] = true;
            added = true;
        },
        onDone: () => { if (added) {
            added = false;
            redrawKeepingInput(ctx);
        } },
        candidates,
        rejected,
    });
}
function finePointer() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
        return true;
    return !window.matchMedia('(pointer: coarse)').matches;
}
let pageDrag = false;
let guarded = false;
function guardMissedDrops() {
    if (guarded || typeof document === 'undefined')
        return;
    guarded = true;
    const done = () => { pageDrag = false; };
    document.addEventListener('dragstart', () => { pageDrag = true; }, true);
    document.addEventListener('dragend', done, true);
    document.addEventListener('drop', () => { setTimeout(done, 0); }, true);
    document.addEventListener('pointermove', done, true);
    const miss = (e) => {
        if (pageDrag || e.defaultPrevented || !document.querySelector('[data-photo-cat]'))
            return;
        const types = e.dataTransfer ? Array.from(e.dataTransfer.types || []) : [];
        if (!types.includes('Files'))
            return;
        e.preventDefault();
        if (e.dataTransfer)
            e.dataTransfer.dropEffect = 'none';
    };
    document.addEventListener('dragover', miss);
    document.addEventListener('drop', miss);
}
const LIGHT = ['dz-active', 'is-over'];
export function bindPhotoMove(ctx, { kind }) {
    const s = ctx.scope;
    guardMissedDrops();
    const allowed = canManagePhotos(ctx.rec) && finePointer();
    const oiOf = (id) => ((ctx.rec && ctx.rec.oi) || []).find((o) => o.id === id) || null;
    s.$$('[data-photo-hint]').forEach((el) => { el.hidden = !allowed; });
    const clear = () => {
        s.$$('[data-photo-cat]').forEach((n) => n.classList.remove(...LIGHT));
        s.$$('[data-photo-drag]').forEach((n) => { n.style.opacity = ''; });
    };
    s.$$('[data-photo-drag]').forEach((el) => {
        if (!allowed) {
            el.draggable = false;
            return;
        }
        if (el.dataset.pmBound)
            return;
        el.dataset.pmBound = '1';
        el.addEventListener('dragstart', (e) => {
            const ids = dragBatch(ctx, oiOf(el.dataset.dragOi), el.dataset.selDoc);
            ctx.ui.dragPhoto = { oiId: el.dataset.dragOi, cat: el.dataset.dragCat, index: Number(el.dataset.photoDrag), ids };
            if (e.dataTransfer) {
                e.dataTransfer.setData('application/x-inside-photo', el.dataset.photoDrag);
                e.dataTransfer.effectAllowed = 'move';
                const pic = ids || (el.dataset.selDoc ? [el.dataset.selDoc] : null);
                if (pic)
                    batchDragImage(e.dataTransfer, oiOf(el.dataset.dragOi), pic, s.root);
                const carry = ids || (el.dataset.selDoc ? [el.dataset.selDoc] : null);
                if (carry) {
                    e.dataTransfer.setData(CARRY_TYPE, carry.join(','));
                    carryItems(carry, 'letter', { hold: '.ph-cats' });
                }
            }
            s.$$('[data-photo-drag]').forEach((n) => { if (n === el || (ids && ids.includes(n.dataset.selDoc)))
                n.style.opacity = '.45'; });
        });
        el.addEventListener('dragend', () => { ctx.ui.dragPhoto = null; carryItems(null); clear(); });
    });
    if (!allowed)
        return;
    s.$$('[data-photo-cat]').forEach((box) => {
        if (box.dataset.pmBound)
            return;
        box.dataset.pmBound = '1';
        const cat = box.dataset.photoCat;
        const mine = () => {
            const d = ctx.ui.dragPhoto;
            return d && d.oiId === box.dataset.photoCatOi && (d.ids || d.cat !== cat) ? d : null;
        };
        box.addEventListener('dragover', (e) => {
            if (!mine())
                return;
            e.preventDefault();
            if (e.dataTransfer)
                e.dataTransfer.dropEffect = 'move';
            box.classList.add(...LIGHT);
        });
        box.addEventListener('dragleave', (e) => {
            if (box.contains(e.relatedTarget))
                return;
            box.classList.remove(...LIGHT);
        });
        box.addEventListener('drop', async (e) => {
            const d = mine();
            if (!d)
                return;
            e.preventDefault();
            e.stopPropagation();
            ctx.ui.dragPhoto = null;
            clear();
            const oi = oiOf(d.oiId);
            if (!oi)
                return;
            if (d.ids || photoOwner(ctx.rec, oi, cat) !== oi) {
                const id = oi.photoFiles?.[d.cat]?.[d.index]?.docId;
                if (d.ids || id)
                    await runMove(ctx, { from: oi, to: oi, key: cat, ids: d.ids || [String(id)], kind });
                return;
            }
            ctx.ui.accOpen = ctx.ui.accOpen || {};
            const { ok, move, error } = await movePhotoWithRollback({
                oi, fromCat: d.cat, index: d.index, toCat: cat,
                resolveCategory: (name) => dictValueId('PhotoCat', name, kind),
                onChange: () => {
                    ctx.ui.accOpen['ph|' + oi.id + '|' + cat] = true;
                    redrawKeepingInput(ctx);
                },
            });
            if (!move)
                return;
            if (ok)
                ctx.toast(t('photos.move.done', { cat }), 'ok');
            else
                ctx.toast(t('photos.move.failed', { reason: (error && error.message) || t('photos.move.noReason') }), 'warn');
        });
    });
}
