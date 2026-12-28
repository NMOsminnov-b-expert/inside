import { floorBaseOf, photoCatKeys } from './photoFloors.js';
import { docFormatOf } from './docFormats.js';
export const docKey = (scope, id) => `${scope}|${id}`;
export function isDocExpanded(open, key, isActive) {
    return open && open.has(key) ? !!open.get(key) : !!isActive;
}
export function toggleDocExpanded(open, key, isActive) {
    const next = !isDocExpanded(open, key, isActive);
    open.set(key, next);
    return next;
}
const pathOf = (u) => String(u || '').split('?')[0];
export function loadDocFiles(d, fetchFiles, onReady) {
    if (!d)
        return Promise.resolve(false);
    if (d.filesLoad)
        return d.filesLoad;
    if (d.files || d.filesState)
        return Promise.resolve(false);
    if (!d.file || !/^\d+$/.test(String(d.id))) {
        d.filesState = 'one';
        return Promise.resolve(false);
    }
    d.filesState = 'loading';
    d.filesLoad = Promise.resolve()
        .then(() => fetchFiles(d.id))
        .then((all) => {
        const files = (all || []).filter((f) => f.dataUrl && !f.pending);
        if (files.length < 2) {
            d.filesState = 'one';
            return false;
        }
        const at = files.findIndex((f) => pathOf(f.dataUrl) === pathOf(d.file.dataUrl));
        if (at >= 0) {
            Object.assign(d.file, { id: files[at].id, fileId: files[at].fileId, name: files[at].name });
            files[at] = d.file;
        }
        else {
            d.file = files[0];
            d.pages = null;
        }
        d.files = files;
        d.fileIdx = Math.max(0, at);
        d.filesState = 'many';
        if (onReady)
            onReady();
        return true;
    })
        .catch(() => { d.filesState = 'failed'; return false; })
        .finally(() => { d.filesLoad = null; });
    return d.filesLoad;
}
function fileKind(f) {
    if (f.kind === 'pdf' || f.kind === 'image')
        return f.kind;
    const format = docFormatOf(f.name, f.mime);
    return ['docx', 'xlsx', 'csv', 'doc', 'xls'].includes(format) ? format : 'other';
}
function fileRow(f, index, name, on) {
    const kind = fileKind(f);
    const pages = kind === 'pdf' && f.pageCount ? f.pageCount : null;
    return { index, name: f.name || name || '', kind, pages, on };
}
export function docFileRows(d, isOpen) {
    if (!d)
        return { state: 'empty', rows: [] };
    const cur = d.fileIdx || 0;
    if (d.files && d.files.length) {
        return { state: 'ready', rows: d.files.map((f, i) => fileRow(f, i, d.name, !!isOpen && i === cur)) };
    }
    if (d.filesState === 'loading')
        return { state: 'loading', rows: [] };
    if (d.file)
        return { state: 'ready', rows: [fileRow(d.file, 0, d.name, !!isOpen)] };
    return { state: 'empty', rows: [] };
}
export function needsDocFiles(d) {
    return !!d && !!d.file && !d.files && !d.filesState;
}
export const SIDEBAR_MIN = 260;
export const SIDEBAR_DEFAULT = 290;
const SIDEBAR_MAX_SHARE = 0.6;
const SIDEBAR_KEY = 'inside.viewerSidebarWidth';
export function clampSidebarWidth(w, viewerWidth) {
    const max = viewerWidth > 0 ? Math.max(SIDEBAR_MIN, Math.floor(viewerWidth * SIDEBAR_MAX_SHARE)) : Infinity;
    const n = Number.isFinite(+w) && +w > 0 ? +w : SIDEBAR_DEFAULT;
    return Math.round(Math.min(max, Math.max(SIDEBAR_MIN, n)));
}
export function loadSidebarWidth() {
    try {
        const raw = Number(localStorage.getItem(SIDEBAR_KEY));
        return raw > 0 ? raw : null;
    }
    catch {
        return null;
    }
}
export function saveSidebarWidth(w) {
    try {
        if (w == null)
            localStorage.removeItem(SIDEBAR_KEY);
        else
            localStorage.setItem(SIDEBAR_KEY, String(Math.round(w)));
    }
    catch { }
}
export function sidebarWidthFor(viewerWidth) {
    const saved = loadSidebarWidth();
    return clampSidebarWidth(saved == null ? SIDEBAR_DEFAULT : saved, viewerWidth);
}
export function bindSidebarResize(box, viewerWidth) {
    const grip = box && box.querySelector('[data-vsb-grip]');
    if (!grip)
        return;
    const apply = (w) => {
        const next = clampSidebarWidth(w, viewerWidth());
        box.style.width = next + 'px';
        grip.setAttribute('aria-valuenow', String(next));
        return next;
    };
    apply(parseFloat(box.style.width) || sidebarWidthFor(viewerWidth()));
    grip.onpointerdown = (e) => {
        if (e.button != null && e.button !== 0)
            return;
        e.preventDefault();
        e.stopPropagation();
        if (grip.setPointerCapture)
            grip.setPointerCapture(e.pointerId);
        const from = { x: e.clientX, w: box.getBoundingClientRect().width || parseFloat(box.style.width) || SIDEBAR_DEFAULT };
        let want = from.w;
        let last = from.w;
        let frame = 0;
        box.classList.add('vsb-resizing');
        const move = (ev) => {
            want = from.w + (ev.clientX - from.x);
            if (frame)
                return;
            frame = -1;
            const id = requestAnimationFrame(() => { frame = 0; last = apply(want); });
            if (frame)
                frame = id;
        };
        const up = () => {
            if (frame) {
                if (frame > 0)
                    cancelAnimationFrame(frame);
                frame = 0;
                last = apply(want);
            }
            grip.removeEventListener('pointermove', move);
            grip.removeEventListener('pointerup', up);
            grip.removeEventListener('pointercancel', up);
            grip.removeEventListener('lostpointercapture', up);
            box.classList.remove('vsb-resizing');
            saveSidebarWidth(last);
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', up);
        grip.addEventListener('pointercancel', up);
        grip.addEventListener('lostpointercapture', up);
    };
    grip.ondblclick = (e) => {
        e.stopPropagation();
        saveSidebarWidth(null);
        apply(SIDEBAR_DEFAULT);
    };
    grip.onkeydown = (e) => {
        const step = e.key === 'ArrowRight' ? 16 : e.key === 'ArrowLeft' ? -16 : 0;
        if (e.key === 'Home' || e.key === 'Enter') {
            e.preventDefault();
            saveSidebarWidth(null);
            apply(SIDEBAR_DEFAULT);
            return;
        }
        if (!step)
            return;
        e.preventDefault();
        e.stopPropagation();
        saveSidebarWidth(apply((parseFloat(box.style.width) || SIDEBAR_DEFAULT) + step));
    };
}
export function splitArchived(items, docOf = (x) => x) {
    const live = [];
    const archived = [];
    (items || []).forEach((x) => (docOf(x) && docOf(x).archived ? archived : live).push(x));
    return { live, archived };
}
export const ARCHIVE_GROUP_KEY = 'archive-group';
export const photoGroupKey = (oiId, cat) => `photo|${oiId}|${cat}`;
export function photoCatGroups(oi, catOrder = [], noCat = 'Без категории') {
    const counts = (oi && oi.photos) || {};
    const names = Object.keys(counts).filter((c) => counts[c] > 0);
    const floors = names.filter((c) => floorBaseOf(c));
    const present = (c) => names.includes(c) || floors.some((f) => floorBaseOf(f) === c);
    const known = catOrder.filter(present);
    const rest = names.filter((c) => !catOrder.includes(c) && c !== noCat && !floorBaseOf(c));
    if (names.includes(noCat) && !known.includes(noCat))
        rest.push(noCat);
    const order = floors.length ? photoCatKeys(oi, [...known, ...rest, ...floors]) : [...known, ...rest];
    return order.filter((c) => names.includes(c)).map((cat) => ({
        cat,
        items: Array.from({ length: counts[cat] }, (_, i) => ({ cat, i, file: (((oi.photoFiles || {})[cat]) || [])[i] || null })),
    }));
}
