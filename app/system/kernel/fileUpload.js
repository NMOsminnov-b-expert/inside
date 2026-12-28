import { t as translate } from '../localization/index.js';
import { getPdfPageCount, getPdfPageAspects, releasePdf } from './pdfRender.js';
import { apiPost } from './api.js';
import { loadBatch } from './dictionaries.js';
import { reportLoadFailure } from './failure.js';
export const PICK_SETTLE_MS = 1000;
export const PICK_CAMERA_SETTLE_MS = 4000;
let pending = null;
function hasTouchCamera() {
    if (typeof window === 'undefined')
        return false;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches)
        return true;
    return typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0
        && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent || '');
}
function openPicker(accept, camera, multiple) {
    let abandon = () => { };
    const promise = new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        if (accept)
            input.accept = accept;
        if (camera && hasTouchCamera())
            input.setAttribute('capture', 'environment');
        if (multiple)
            input.multiple = true;
        input.tabIndex = -1;
        input.setAttribute('aria-hidden', 'true');
        input.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
        let settleTimer = 0;
        const finish = () => {
            if (!input.isConnected)
                return;
            clearTimeout(settleTimer);
            window.removeEventListener('focus', onReturn);
            document.removeEventListener('visibilitychange', onVisible);
            input.remove();
            resolve(input.files ? [...input.files] : []);
        };
        const onReturn = () => {
            clearTimeout(settleTimer);
            settleTimer = setTimeout(() => {
                if (typeof document.hasFocus === 'function' && !document.hasFocus())
                    return;
                finish();
            }, camera ? PICK_CAMERA_SETTLE_MS : PICK_SETTLE_MS);
        };
        const onVisible = () => { if (document.visibilityState === 'visible')
            onReturn(); };
        input.addEventListener('change', finish);
        input.addEventListener('cancel', finish);
        window.addEventListener('focus', onReturn);
        document.addEventListener('visibilitychange', onVisible);
        abandon = finish;
        document.body.appendChild(input);
        input.click();
    });
    return { promise, abandon: () => abandon(), at: Date.now() };
}
export function pickFile(accept, { camera = false, multiple = false, exclusive = false } = {}) {
    if (pending && Date.now() - pending.at > PICK_SETTLE_MS
        && typeof document.hasFocus === 'function' && document.hasFocus()) {
        pending.abandon();
        pending = null;
    }
    if (pending && (exclusive || pending.exclusive))
        return Promise.resolve(multiple ? [] : null);
    if (!pending) {
        const entry = openPicker(accept, camera, multiple);
        entry.exclusive = exclusive;
        entry.promise.finally(() => { if (pending === entry)
            pending = null; });
        pending = entry;
    }
    return pending.promise.then((files) => (multiple ? files : (files[0] || null)));
}
export const MAX_DOC_FILE_MB = 15;
export function isFileTooLarge(file) {
    return file.size > MAX_DOC_FILE_MB * 1024 * 1024;
}
export function fileKindOf(mime) {
    if ((mime || '').startsWith('image/'))
        return 'image';
    if (mime === 'application/pdf')
        return 'pdf';
    return 'other';
}
const released = new Set();
async function fillPageAspects(dataUrl, target) {
    const aspects = await getPdfPageAspects(dataUrl);
    if (released.has(dataUrl))
        return;
    target.push(...aspects);
}
export async function attachedFileFrom(file) {
    const dataUrl = URL.createObjectURL(file);
    const kind = fileKindOf(file.type);
    const f = { name: file.name, mime: file.type || '', kind, dataUrl, size: file.size };
    if (kind === 'pdf') {
        f.pageCount = await getPdfPageCount(dataUrl);
        f.pageAspects = [];
        f.aspect = null;
        fillPageAspects(dataUrl, f.pageAspects);
    }
    return f;
}
export function ensureFilePages(f) {
    if (f.pages)
        return;
    if (f.kind === 'pdf') {
        const n = Math.max(1, f.pageCount || 1);
        f.pages = Array.from({ length: n }, (_, i) => ({ kind: 'pdf', src: i + 1 }));
    }
    else if (/\.docx$/i.test(f.name || '') || f.mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const n = Math.max(1, f.pageCount || 1);
        f.pages = Array.from({ length: n }, (_, i) => ({ kind: 'docx', src: i + 1 }));
    }
    else if (f.kind === 'image') {
        f.pages = [{ kind: 'image' }];
    }
    else {
        f.pages = [{ kind: 'other' }];
    }
}
export function releaseAttachedFile(file) {
    if (!file || !file.dataUrl || !file.dataUrl.startsWith('blob:'))
        return;
    if (file.kind === 'pdf') {
        released.add(file.dataUrl);
        releasePdf(file.dataUrl);
    }
    URL.revokeObjectURL(file.dataUrl);
}
const dictCache = new Map();
function dictValues(kind) {
    const key = kind || '';
    if (!dictCache.has(key)) {
        dictCache.set(key, loadBatch(['DocTypes', 'PhotoCat'], kind || undefined)
            .catch((e) => { reportLoadFailure(translate('cards.documentPhotoTypes'), e); return null; }));
    }
    return dictCache.get(key);
}
export async function photoCategories(kind) {
    const body = await dictValues(kind);
    return ((body && body.PhotoCat && body.PhotoCat.values) || []).map((v) => ({ id: v.id, name: v.name }));
}
export async function dictValueId(code, name, kind) {
    const body = await dictValues(kind);
    const values = (body && body[code] && body[code].values) || [];
    const hit = values.find((v) => v.name === name);
    return hit ? hit.id : null;
}
export const MAX_UPLOAD_MB = 100;
export function isUploadTooLarge(file) {
    return file.size > MAX_UPLOAD_MB * 1024 * 1024;
}
function progressBar(label) {
    const wrap = document.getElementById('toastWrap');
    if (!wrap)
        return { set() { }, close() { } };
    const el = document.createElement('div');
    el.className = 'toast toast-info';
    el.setAttribute('role', 'status');
    el.innerHTML = `<p class="toast-msg" style="flex:1 1 auto;min-width:0">
      <span data-up-label style="display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>
      <span style="display:block;margin-top:6px;height:3px;border-radius:2px;background:var(--line-soft)">
        <span data-up-fill style="display:block;height:100%;width:0;border-radius:2px;
          background:var(--blue-600);transition:width .12s linear"></span>
      </span>
    </p>`;
    el.querySelector('[data-up-label]').textContent = translate('cards.uploadPrefix') + " " + label;
    wrap.appendChild(el);
    const fill = el.querySelector('[data-up-fill]');
    return {
        set(fraction) { fill.style.width = Math.round(Math.max(0, Math.min(1, fraction)) * 100) + '%'; },
        close() { el.remove(); },
    };
}
export function putFile(url, file, onProgress) {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', url);
        if (file.type)
            xhr.setRequestHeader('Content-Type', file.type);
        xhr.upload.onprogress = (e) => {
            if (e.lengthComputable && onProgress)
                onProgress(e.loaded / e.total);
        };
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve();
                return;
            }
            const e = new Error(xhr.status === 413
                ? translate('cards.fileTooLarge', { mb: MAX_UPLOAD_MB })
                : translate('cards.fileRejected', { value1: xhr.status }));
            e.status = xhr.status;
            reject(e);
        };
        xhr.onerror = () => reject(new Error(translate('cards.storageUnavailable')));
        xhr.onabort = () => reject(new Error(translate('cards.uploadInterrupted')));
        xhr.send(file);
    });
}
async function shrinkIfPhoto(file, opts) {
    if (opts.categoryId == null || !String(file.type || '').startsWith('image/'))
        return file;
    try {
        const { shrinkPhoto } = await import('./imageShrink.js');
        const s = await shrinkPhoto(file, { thumbSide: 0 });
        if (!s.shrunk || !s.blob || s.blob.size >= file.size)
            return file;
        return new File([s.blob], s.name, { type: s.type, lastModified: file.lastModified });
    }
    catch {
        return file;
    }
}
export async function uploadCardFile(cardId, file, opts = {}) {
    const bar = progressBar(file.name);
    try {
        const ready = await shrinkIfPhoto(file, opts);
        if (ready !== file)
            file = ready;
        const slot = await apiPost(`/cards/${cardId}/documents`, {
            card_item_id: opts.cardItemId != null ? Number(opts.cardItemId) : null,
            kind_id: opts.kindId != null ? opts.kindId : null,
            category_id: opts.categoryId != null ? opts.categoryId : null,
            floor_id: opts.floorId != null ? Number(opts.floorId) : null,
            name: opts.name || file.name,
            file_name: file.name,
            doc_date: opts.docDate || null,
            content_type: file.type || 'application/octet-stream',
        });
        await putFile(slot.upload_url, file, (f) => bar.set(f));
        bar.set(1);
        return await apiPost(`/documents/${slot.id}/confirm`, {});
    }
    finally {
        bar.close();
    }
}
export function serverFileOf(d) {
    const mime = d.content_type || '';
    return {
        name: d.file_name || d.name || '',
        mime,
        kind: fileKindOf(mime),
        dataUrl: d.url || '',
        size: d.size || 0,
    };
}
export async function documentTypes(kind) {
    const body = await dictValues(kind);
    return ((body && body.DocTypes && body.DocTypes.values) || []).map((v) => ({ id: v.id, name: v.name }));
}
