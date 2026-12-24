import { openReader, viewSpot } from '../../../../kernel/viewerTab.js';
import { bindPhotoDelete } from '../../../../kernel/photoDelete.js';
import { photoCatKeys } from '../../../../kernel/photoFloors.js';
import { letterMoveGroups, openShotLightbox, openPhotoTile } from '../../../../kernel/photoSelect.js';
import { t as translate } from '../../../../localization/index.js';
import { railOff, rememberScreen } from '../../data/store.js';
import { sidebarIn, sidebarOut, whenStill } from '../../../../kernel/viewerMotion.js';
import { docListFor, attachDocs, showDocFile, ensureDocFiles, uploadPhoto, KIND } from '../docs/model.js';
import { docKey, toggleDocExpanded, bindSidebarResize, ARCHIVE_GROUP_KEY, photoGroupKey } from '../../../../kernel/docTree.js';
import { installDropTargets } from '../../../../kernel/dropTargets.js';
import { DOC_ACCEPT, acceptFor, isPdfOnlyKind } from '../../../../kernel/documentsApi.js';
import { PHOTO_ACCEPT } from '../../../../kernel/photoMove.js';
import { apiPatch } from '../../../../kernel/api.js';
import { canAttachPhotos } from '../../../../kernel/phonePhotos.js';
import { PHOTO_CAT } from '../../data/dictionaries.js';
import { openDocumentPickModal, linkExistingDocument, unlinkCardDocument } from '../../../../kernel/documentPick.js';
import { photoPages, movePhotoFile, photoFileAt, addPhotoFile } from '../photos/model.js';
import { photoCell, photoPopHTML } from '../photos/blocks.js';
import { unassignedDropGroup } from '../../../../kernel/unassignedPhotos.js';
import { moveTargets, ownerLabel } from './photo.js';
import { canAttachTo } from './doc.js';
import { isCardReadOnly } from '../../../../kernel/cardReadOnly.js';
import { canAttachToCard } from '../../../../kernel/session.js';
import { editCardDocument, applyDocEdit, patchDocRows, removeDocRows, archiveDocumentFlow, markDocRowsArchived, leftCard, } from '../../../../kernel/documentForm.js';
import { VS, vSt, vPages, vGo, setVZoom, zoomAtPoint, openDocViewer, openPhotoInPlace, photoOi, scopedPhotoPages, syncViewerUrl, cmpLeftDoc, cmpPlace } from './state.js';
import { pinPage, followScroll, cmpSyncOn, setCmpSync, ribbonSpot, scrollToSpot } from '../../../../kernel/viewerState.js';
import { withViewerOpen } from '../../../../kernel/viewerUrl.js';
import { paintPdfCanvases } from './pdf.js';
import { keptViewer } from './shell.js';
import { bindPanZoom, wheelTo, clampZoom, zoomStep, bindZoomField, showZoom } from '../../../../kernel/gesture.js';
import { bindSwipePager, swipePagerOf, peekImageHTML, peekSheetHTML } from '../../../../kernel/swipePager.js';
import { docOrder, viewerSidebarHTML } from './sidebar.js';
import { thumbUrl, previewUrl, sharpen } from '../../../../kernel/photoSize.js';
import { holdScroll } from '../../../../kernel/holdScroll.js';
import { bindHandPan, toggleHand } from '../../../../kernel/handPan.js';
import { showFailure } from '../../../../kernel/failure.js';
function sharpenRibbon(ribbon, zoom) {
    if (ribbon && zoom > 100)
        ribbon.querySelectorAll('img.vimg[data-original]').forEach((img) => sharpen(img, true));
}
function applyRotation(ctx, st) {
    const quarter = st.rot === 90 || st.rot === 270;
    const pages = ctx.scope.$$('[data-vpageinner]');
    if (!pages.length)
        return;
    const ribbon = ctx.scope.$('[data-vribbon]');
    if (ribbon)
        ribbon.style.setProperty('--vzoom', String(VS.zoom / 100));
    pages.forEach((p) => {
        p.style.width = '';
        p.style.maxWidth = '';
        const wrap = p.parentElement;
        if (!wrap)
            return;
        wrap.style.width = '';
        wrap.style.height = '';
        wrap.style.maxWidth = '';
    });
    const size = pages.map((p) => ({ w: p.offsetWidth, h: p.offsetHeight }));
    pages.forEach((p, i) => {
        p.style.transform = `rotate(${st.rot}deg)`;
        const wrap = p.parentElement;
        if (!wrap || !quarter)
            return;
        const { w, h } = rotatedBox(size[i].w, size[i].h, st.rot);
        wrap.style.maxWidth = 'none';
        wrap.style.width = w + 'px';
        wrap.style.height = h + 'px';
        p.style.width = size[i].w + 'px';
        p.style.maxWidth = 'none';
    });
}
const cardDoc = (ctx, id) => [...(ctx.rec.docs || []), ...(ctx.rec.oi || []).flatMap((o) => o.docs || [])]
    .find((x) => String(x.id) === String(id)) || null;
export function rotatedBox(w, h, rot) {
    const quarter = ((rot % 360) + 360) % 360;
    return quarter === 90 || quarter === 270 ? { w: h, h: w } : { w, h };
}
function rotateViewer(ctx) {
    const st = vSt(ctx);
    if (!st)
        return;
    const page = st.page;
    st.rot = (st.rot + 90) % 360;
    applyRotation(ctx, st);
    keepPageAfterReflow(ctx, st, page);
}
function keepPageAfterReflow(ctx, st, page) {
    st.page = page;
    const vs = ctx.scope.$('[data-vstage]');
    const blk = ctx.scope.$(`[data-vpageblk="${page}"]`);
    if (vs && blk) {
        vs.scrollTop = Math.max(0, vs.scrollTop + (blk.getBoundingClientRect().top - vs.getBoundingClientRect().top) - 10);
        st.scroll = vs.scrollTop;
    }
    const num = ctx.scope.$('[data-vpage]');
    if (num)
        num.value = page;
    ctx.scope.$$('[data-vthumb]').forEach((t) => t.classList.toggle('active', +t.dataset.vthumb === page));
}
function reflowRotation(ctx) {
    const st = vSt(ctx);
    if (st && st.rot)
        applyRotation(ctx, st);
}
function pinAnchor(ctx) {
    const st = vSt(ctx);
    if (!st)
        return null;
    st.pinned = true;
    return ctx.scope.$(`[data-vpageblk="${st.page}"]`);
}
function zoomViewer(ctx, value, point) {
    zoomAtPoint(ctx.scope.$('[data-vstage]'), () => { setVZoom(ctx, value); reflowRotation(ctx); }, point, pinAnchor(ctx));
    paintPdfCanvases(ctx, VS.zoom, ctx.scope.$('[data-vribbon]') || undefined);
    sharpenRibbon(ctx.scope.$('[data-vribbon]'), VS.zoom);
}
const scrollTimers = new WeakMap();
export function paintSoon(ctx, zoom, ribbon) {
    if (!ribbon)
        return;
    clearTimeout(scrollTimers.get(ribbon));
    scrollTimers.set(ribbon, setTimeout(() => {
        if (ribbon.isConnected)
            paintPdfCanvases(ctx, typeof zoom === 'function' ? zoom() : zoom, ribbon);
    }, 150));
}
export function paintViewer(ctx) {
    const ribbons = ctx.ui.viewer && ctx.ui.viewer.mode === 'compare' ? ctx.scope.$$('[data-cmp-ribbon]') : [];
    if (!ribbons.length) {
        paintPdfCanvases(ctx, VS.zoom);
        return;
    }
    ribbons.forEach((r) => paintPdfCanvases(ctx, VS.cmpZoom[r.dataset.cmpRibbon], r));
}
let paintTimer = 0;
function zoomLive(ctx, value, point) {
    zoomAtPoint(ctx.scope.$('[data-vstage]'), () => { setVZoom(ctx, value); reflowRotation(ctx); }, point, pinAnchor(ctx));
    clearTimeout(paintTimer);
    paintTimer = setTimeout(() => {
        paintPdfCanvases(ctx, VS.zoom, ctx.scope.$('[data-vribbon]') || undefined);
        sharpenRibbon(ctx.scope.$('[data-vribbon]'), VS.zoom);
    }, 150);
}
function bindSidebar(ctx, box) {
    if (!box)
        return;
    const $$ = (sel) => [...box.querySelectorAll(sel)];
    $$('[data-vsb-doc]').forEach((b) => b.onclick = () => {
        const [scope, id] = b.dataset.vsbDoc.split('|');
        ctx.ui.viewerSidebar = false;
        ctx.ui.viewer = { mode: ctx.ui.viewer && ctx.ui.viewer.mode === 'compare' ? 'compare' : 'doc' };
        openDocViewer(ctx, scope, id);
    });
    $$('[data-vsb-tree]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const key = b.dataset.vsbTree;
        const vd = ctx.ui.viewerDoc;
        ctx.ui.vsbOpen = ctx.ui.vsbOpen || new Map();
        const active = key === ARCHIVE_GROUP_KEY
            ? !!vd && !!(sidebarDoc(ctx, vd.scope, vd.id) || {}).archived
            : !!vd && docKey(vd.scope, vd.id) === key;
        toggleDocExpanded(ctx.ui.vsbOpen, key, active);
        repaintSidebar(ctx, key);
    });
    $$('[data-vsb-edit]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const [scope, id] = b.dataset.vsbEdit.split('|');
        const d = sidebarDoc(ctx, scope, id);
        if (!d)
            return;
        editCardDocument({
            id: d.id,
            toast: ctx.toast,
            onSaved: (card) => {
                if (leftCard(card, ctx.rec && ctx.rec.id)) {
                    dropMovedDoc(ctx, scope, d);
                    return;
                }
                applyDocEdit(d, card);
                patchDocRows(ctx.scope.root, d);
                const vd = ctx.ui.viewerDoc;
                if (vd && vd.scope === scope && String(vd.id) === id)
                    ctx.renderViewer();
                else
                    repaintSidebar(ctx);
            },
        });
    });
    bindSidebarResize(box, () => {
        const viewer = box.parentElement;
        return viewer ? viewer.getBoundingClientRect().width : 0;
    });
    $$('[data-vsb-file]').forEach((b) => b.onclick = () => {
        const [scope, id, at] = b.dataset.vsbFile.split('|');
        const d = sidebarDoc(ctx, scope, id);
        if (!d)
            return;
        const i = +at;
        const vd = ctx.ui.viewerDoc;
        const isOpen = !!vd && vd.scope === scope && String(vd.id) === id;
        if (d.files && d.files[i] && !(isOpen && (d.fileIdx || 0) === i)) {
            showDocFile(d, i);
            VS.docs[d.id] = { page: 1, rot: 0, scroll: 0 };
        }
        ctx.ui.viewerSidebar = false;
        ctx.ui.viewer = { mode: ctx.ui.viewer && ctx.ui.viewer.mode === 'compare' ? 'compare' : 'doc' };
        openDocViewer(ctx, scope, id);
    });
    $$('[data-vsb-pcat]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        ctx.ui.vsbOpen = ctx.ui.vsbOpen || new Map();
        toggleDocExpanded(ctx.ui.vsbOpen, b.dataset.vsbPcat, true);
        repaintSidebar(ctx, b.dataset.vsbPcat);
    });
    if (!box.hasAttribute('data-vsb-seen')) {
        box.setAttribute('data-vsb-seen', '');
        const key = ctx.ui.viewer && ctx.ui.viewer.mode === 'photo' ? activePhotoKey(ctx) : null;
        if (key && ctx.ui.vsbOpen && ctx.ui.vsbOpen.get(key) === false) {
            ctx.ui.vsbOpen.delete(key);
            repaintSidebar(ctx);
        }
        const cur = box.querySelector('.vsb-photo.on');
        const body = box.querySelector('.vsb-body');
        if (cur && body)
            body.scrollTop = Math.max(0, cur.offsetTop - body.offsetTop - body.clientHeight / 2 + cur.offsetHeight / 2);
    }
    $$('[data-vsb-photo]').forEach((b) => b.onclick = () => {
        const [oiId, rest] = b.dataset.vsbPhoto.split('|');
        const [cat, i] = rest.split(':');
        ctx.ui.viewerSidebar = false;
        openPhotoInPlace(ctx, oiId, +i + 1, cat);
    });
    $$('[data-vsb-load]').forEach((el) => {
        const key = el.dataset.vsbLoad;
        const [scope, id] = key.split('|');
        const d = sidebarDoc(ctx, scope, id);
        if (!d)
            return;
        ensureDocFiles(d).then((changed) => {
            const live = ctx.scope.$('[data-vsb]');
            if (!live || !live.isConnected)
                return;
            const vd = ctx.ui.viewerDoc;
            if (changed && vd && vd.scope === scope && String(vd.id) === id && !ctx.scope.$('[data-vfile]'))
                ctx.renderViewer();
            else
                repaintSidebar(ctx);
        });
    });
}
function toggleSidebar(ctx, open) {
    const viewer = ctx.scope.$('.split > .viewer:not([data-leaving])') || ctx.scope.$('.viewer');
    const live = viewer && viewer.querySelector(':scope > [data-vsb]');
    ctx.ui.viewerSidebar = open;
    rememberScreen();
    if (!viewer) {
        ctx.renderViewer();
        return;
    }
    const burger = viewer.querySelector('[data-vsb-toggle]');
    if (burger)
        burger.classList.toggle('on', open);
    if (!open) {
        if (!live)
            return;
        if (live.contains(document.activeElement) && burger)
            burger.focus({ preventScroll: true });
        sidebarOut(viewer, live);
        return;
    }
    if (live && live.hasAttribute('data-vsb-leaving')) {
        sidebarIn(viewer, live);
        repaintSidebar(ctx);
        return;
    }
    if (live)
        return;
    const mode = (ctx.ui.viewer && ctx.ui.viewer.mode) || 'doc';
    viewer.insertAdjacentHTML('beforeend', viewerSidebarHTML(ctx, mode));
    const box = viewer.querySelector(':scope > [data-vsb]');
    if (!box)
        return;
    bindSidebar(ctx, box);
    const sbClose = box.querySelector('[data-vsb-close]');
    if (sbClose)
        sbClose.onclick = () => toggleSidebar(ctx, false);
    sidebarIn(viewer, box);
}
export function closeViewerSidebar(ctx) {
    if (!ctx.ui.viewerSidebar)
        return;
    if (!ctx.scope.$('.viewer')) {
        ctx.ui.viewerSidebar = false;
        rememberScreen();
        return;
    }
    toggleSidebar(ctx, false);
}
function activePhotoKey(ctx) {
    const oi = photoOi(ctx);
    const p = oi && scopedPhotoPages(ctx)[((VS.photos[oi.id] || {}).page || 1) - 1];
    return p ? photoGroupKey(oi.id, p.cat) : null;
}
function sidebarDoc(ctx, scope, id) {
    return docListFor(ctx, scope).find((x) => String(x.id) === String(id)) || null;
}
function repaintSidebar(ctx, focusKey = null) {
    const box = ctx.scope.$('[data-vsb]');
    const body = box && box.querySelector('.vsb-body');
    if (!body || !ctx.ui.viewerSidebar)
        return;
    const tmp = document.createElement('div');
    tmp.innerHTML = viewerSidebarHTML(ctx, box.dataset.vsbMode);
    const next = tmp.querySelector('.vsb-body');
    if (!next)
        return;
    const top = body.scrollTop;
    const active = document.activeElement;
    const refocus = focusKey || (box.contains(active) && active.dataset && (active.dataset.vsbTree || active.dataset.vsbPcat)) || null;
    body.innerHTML = next.innerHTML;
    body.scrollTop = top;
    bindSidebar(ctx, box);
    if (refocus) {
        const b = [...box.querySelectorAll('[data-vsb-tree],[data-vsb-pcat]')].find((x) => (x.dataset.vsbTree || x.dataset.vsbPcat) === refocus);
        if (b)
            b.focus({ preventScroll: true });
    }
}
export function bindViewerHotkeys(ctx) {
    ctx.scope.onDocument('keydown', (e) => {
        if (!ctx.ui.viewer)
            return;
        const t = e.target;
        if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"], .modal'))
            return;
        if (document.querySelector('.modal'))
            return;
        const st = vSt(ctx);
        const pageCount = vPages(ctx).length;
        if ((e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.ctrlKey && !e.altKey && !e.metaKey
            && t && t.closest && t.closest('.viewer')) {
            const pager = swipePagerOf(ctx.scope.$('[data-vstage]'));
            if (pager) {
                e.preventDefault();
                pager.turn(e.key === 'ArrowRight' ? 1 : -1);
                return;
            }
        }
        if (e.ctrlKey && e.altKey && e.code === 'KeyR') {
            e.preventDefault();
            rotateViewer(ctx);
            return;
        }
        if (e.ctrlKey || e.altKey || e.metaKey)
            return;
        switch (e.key) {
            case 'ArrowRight':
            case 'PageDown':
                if (st) {
                    e.preventDefault();
                    vGo(ctx, st.page + 1);
                }
                break;
            case 'ArrowLeft':
            case 'PageUp':
                if (st) {
                    e.preventDefault();
                    vGo(ctx, st.page - 1);
                }
                break;
            case 'Home':
                if (st) {
                    e.preventDefault();
                    vGo(ctx, 1);
                }
                break;
            case 'End':
                if (st && pageCount) {
                    e.preventDefault();
                    vGo(ctx, pageCount);
                }
                break;
            case '+':
            case '=':
                e.preventDefault();
                zoomViewer(ctx, zoomStep(VS.zoom, 1));
                break;
            case '-':
                e.preventDefault();
                zoomViewer(ctx, zoomStep(VS.zoom, -1));
                break;
            case '0':
                e.preventDefault();
                zoomViewer(ctx, 100);
                break;
            case 'Escape':
                e.preventDefault();
                ctx.ui.viewer = null;
                ctx.renderViewer();
                break;
            default: break;
        }
    });
}
function bindTabsDrag(ctx) {
    const s = ctx.scope;
    let dragged = null;
    const place = (side, sc, id) => {
        if (side === 'photo') {
            const right = ctx.ui.viewerDoc;
            if (right && right.scope === sc && String(right.id) === String(id)) {
                const left = ctx.ui.cmpLeftDoc;
                ctx.ui.viewerDoc = left ? { scope: left.scope, id: left.id } : null;
            }
            ctx.ui.cmpLeftDoc = { scope: sc, id, at: cmpPlace(ctx) };
            ctx.ui.cmpLeftManual = null;
        }
        else {
            const left = ctx.ui.cmpLeftDoc;
            if (left && left.scope === sc && String(left.id) === String(id)) {
                const right = ctx.ui.viewerDoc;
                ctx.ui.cmpLeftDoc = right ? { scope: right.scope, id: right.id, at: cmpPlace(ctx) } : null;
            }
            ctx.ui.viewerDoc = { scope: sc, id };
        }
        ctx.renderViewer();
    };
    s.$$('[data-vtabdrag]').forEach((tab) => {
        tab.addEventListener('dragstart', (e) => {
            dragged = tab.dataset.vtabdrag;
            e.dataTransfer.setData('text/plain', dragged);
            e.dataTransfer.effectAllowed = 'move';
            tab.classList.add('vtab-dragging');
        });
        tab.addEventListener('dragend', () => { dragged = null; tab.classList.remove('vtab-dragging'); s.$$('.vtab-over').forEach((x) => x.classList.remove('vtab-over')); });
        tab.addEventListener('dragover', (e) => {
            if (!dragged || dragged === tab.dataset.vtabdrag)
                return;
            e.preventDefault();
            tab.classList.add('vtab-over');
        });
        tab.addEventListener('dragleave', () => tab.classList.remove('vtab-over'));
        tab.addEventListener('drop', (e) => {
            e.preventDefault();
            tab.classList.remove('vtab-over');
            if (!dragged)
                return;
            const [sc, id] = dragged.split('|');
            const [scTo, idTo] = tab.dataset.vtabdrag.split('|');
            dragged = null;
            if (sc !== scTo || id === idTo)
                return;
            const list = (VS.openTabs[sc] || []).filter((x) => String(x) !== String(id));
            const at = list.findIndex((x) => String(x) === String(idTo));
            list.splice(at < 0 ? list.length : at, 0, id);
            VS.openTabs[sc] = list;
            ctx.renderViewer();
        });
    });
    s.$$('[data-cmp-side]').forEach((col) => {
        col.addEventListener('dragover', (e) => {
            if (!dragged)
                return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            col.classList.add('cmp-drop');
        });
        col.addEventListener('dragleave', (e) => { if (!col.contains(e.relatedTarget))
            col.classList.remove('cmp-drop'); });
        col.addEventListener('drop', (e) => {
            col.classList.remove('cmp-drop');
            if (!dragged)
                return;
            e.preventDefault();
            const [sc, id] = dragged.split('|');
            dragged = null;
            place(col.dataset.cmpSide, sc, id);
        });
    });
}
export function photosChanged(ctx) {
    const s = ctx.scope;
    const hostOk = !ctx.renderViewer ? false
        : ctx.refreshPhotos ? ctx.refreshPhotos() !== false
            : !(ctx.cardPhotos || s.$('#q-photo') || s.$('[data-ts-block="photos"]'));
    if (!hostOk || !patchPhotoCells(ctx)) {
        ctx.render();
        return;
    }
    patchPhotoPop(ctx);
    ctx.renderViewer();
    const search = s.$('#photoSearch');
    if (search && s.$('#photoSections'))
        search.dispatchEvent(new Event('input'));
    const split = s.$('.split');
    if (split && split.dataset.vlabel === 'Фото') {
        const shots = (ctx.rec.oi || []).reduce((n, o) => n + photoPages(o).length, 0);
        split.dataset.vcount = String(shots);
    }
}
function patchPhotoCells(ctx) {
    const s = ctx.scope;
    const head = s.$('[data-oi-sort="photos"]');
    if (!head)
        return true;
    const th = head.closest('th');
    const col = th ? [...th.parentElement.children].indexOf(th) : -1;
    for (const oi of ctx.rec.oi || []) {
        const pages = photoPages(oi);
        const cell = s.$(`[data-photo-pop="${oi.id}"]`);
        if (!cell) {
            if (!pages.length)
                continue;
            const row = s.$(`tr[data-open-oi="${oi.id}"]`);
            if (!row)
                continue;
            const td = row.children[col];
            if (!td)
                return false;
            td.innerHTML = photoCell(oi);
            bindPhotoCell(ctx, td.querySelector('[data-photo-pop]'));
            continue;
        }
        if (!pages.length) {
            cell.outerHTML = '<span class="muted">—</span>';
            continue;
        }
        const first = photoFileAt(oi, pages[0].cat, pages[0].i);
        cell.title = `${pages.length} ${translate('cards.ui.photosOpenList')}`;
        cell.style.backgroundImage = first ? `url('${thumbUrl(first.dataUrl)}')` : '';
        const n = cell.querySelector('.ph-cell-n');
        if (n)
            n.textContent = String(pages.length);
    }
    return true;
}
function bindPhotoCell(ctx, btn) {
    if (!btn)
        return;
    btn.onclick = (e) => {
        e.stopPropagation();
        const id = btn.dataset.photoPop;
        ctx.ui.photoPop = ctx.ui.photoPop === id ? null : id;
        ctx.render();
    };
}
function patchPhotoPop(ctx) {
    const s = ctx.scope;
    const box = s.$('[data-photo-pop-box]');
    if (!box)
        return;
    const oi = (ctx.rec.oi || []).find((o) => o.id === ctx.ui.photoPop);
    if (!oi || !photoPages(oi).length) {
        ctx.ui.photoPop = null;
        box.remove();
        return;
    }
    const tmp = document.createElement('div');
    tmp.innerHTML = photoPopHTML(oi);
    box.innerHTML = tmp.firstElementChild.innerHTML;
    const close = box.querySelector('[data-photo-pop-close]');
    if (close)
        close.onclick = (e) => {
            e.stopPropagation();
            ctx.ui.photoPop = null;
            box.remove();
        };
    box.querySelectorAll('[data-open-photo]').forEach((p) => p.onclick = (e) => {
        e.stopPropagation();
        if (openPhotoTile(ctx, p, e, { fallbackOiId: null }) !== 'fallback')
            return;
        const [oiId, rest] = p.dataset.openPhoto.split('|');
        const [cat, i] = rest.split(':');
        openPhotoInPlace(ctx, oiId, +i + 1, cat);
    });
}
export function bindViewer(ctx) {
    const s = ctx.scope;
    syncViewerUrl(ctx);
    if (keptViewer(s.$('.split > .viewer:not([data-leaving])')))
        return;
    bindPhotoDelete(ctx, () => {
        const page = vPages(ctx)[Math.max(0, (vSt(ctx)?.page || 1) - 1)];
        return page ? { oi: photoOi(ctx), cat: page.cat, index: page.i } : null;
    }, () => {
        const state = vSt(ctx);
        if (state) {
            state.page = Math.max(1, Math.min(state.page, vPages(ctx).length));
            state.jump = true;
        }
        photosChanged(ctx);
    });
    const pop = s.$('[data-view-window]');
    if (pop)
        pop.onclick = () => {
            const d = currentDoc(ctx);
            const st = vSt(ctx);
            if (!d?.file || !st)
                return;
            openReader(pop, d.file, d.pages, viewSpot(s.$('[data-vstage]'), st.page), VS.zoom, st.rot, {
                doc: d, siblings: docListFor(ctx, ctx.ui.viewerDoc.scope),
            });
        };
    s.$$('[data-vmode]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const mode = b.dataset.vmode;
        const cur = ctx.oi;
        const pickFirstDoc = () => {
            const sc = (ctx.view === 'oi' && cur && (cur.docs || []).length) ? cur.id : 'oc';
            const list = docListFor(ctx, sc);
            if (list.length)
                ctx.ui.viewerDoc = { scope: sc, id: list[0].id };
        };
        if (mode === 'photo')
            ctx.ui.viewer = { mode: 'photo' };
        else if (mode === 'doc') {
            ctx.ui.viewer = { mode: 'doc' };
            if (!ctx.ui.viewerDoc)
                pickFirstDoc();
        }
        else {
            ctx.ui.viewer = { mode: 'compare' };
            if (!ctx.ui.viewerDoc)
                pickFirstDoc();
        }
        ctx.navigate({ rest: ctx.route.rest, query: { ...withViewerOpen(ctx.route.query, null), v: mode }, replace: true });
    });
    const vp = s.$('[data-vpage]');
    if (vp)
        vp.onchange = () => vGo(ctx, +vp.value || 1);
    const vpr = s.$('[data-vprev]');
    if (vpr)
        vpr.onclick = () => { const st = vSt(ctx); if (st)
            vGo(ctx, st.page - 1); };
    const vn = s.$('[data-vnext]');
    if (vn)
        vn.onclick = () => { const st = vSt(ctx); if (st)
            vGo(ctx, st.page + 1); };
    const vx = s.$('[data-vexpand]');
    if (vx)
        vx.onclick = () => {
            const oi = photoOi(ctx);
            const p = vPages(ctx)[((vSt(ctx) || {}).page || 1) - 1];
            if (oi && p)
                openShotLightbox(oi, p.cat, p.i, { scope: ctx.scope });
        };
    const vr = s.$('[data-vrot]');
    if (vr)
        vr.onclick = () => rotateViewer(ctx);
    const fit = s.$('[data-vfit]');
    if (fit)
        fit.onclick = () => zoomViewer(ctx, 100);
    const zm = s.$('[data-vzoom-]');
    if (zm)
        zm.onclick = () => zoomViewer(ctx, zoomStep(VS.zoom, -1));
    const zp = s.$('[data-vzoom\\+]');
    if (zp)
        zp.onclick = () => zoomViewer(ctx, zoomStep(VS.zoom, 1));
    bindZoomField(s.$('[data-zoomlabel]'), () => VS.zoom, (z) => zoomViewer(ctx, z));
    const hand = s.$('[data-vhand]');
    if (hand)
        hand.onclick = () => toggleHand();
    const railBtn = s.$('[data-vrail-toggle]');
    if (railBtn)
        railBtn.onclick = () => {
            const off = ctx.ui.railCollapsed === undefined ? railOff() : ctx.ui.railCollapsed === true;
            ctx.ui.railCollapsed = !off;
            ctx.renderViewer();
        };
    const sbToggle = s.$('[data-vsb-toggle]');
    if (sbToggle)
        sbToggle.onclick = (e) => {
            e.stopPropagation();
            toggleSidebar(ctx, !ctx.ui.viewerSidebar);
        };
    const sbClose = s.$('[data-vsb-close]');
    if (sbClose)
        sbClose.onclick = () => toggleSidebar(ctx, false);
    bindSidebar(ctx, s.$('[data-vsb]'));
    const vc = s.$('[data-vclose]');
    if (vc)
        vc.onclick = () => {
            ctx.ui.viewer = null;
            ctx.ui.viewerClosed = true;
            ctx.renderViewer();
        };
    const va = s.$('[data-varchive]');
    if (va)
        va.onclick = async () => {
            const vd = ctx.ui.viewerDoc;
            const d = (vd ? docListFor(ctx, vd.scope).find((x) => String(x.id) === va.dataset.varchive) : null)
                || cardDoc(ctx, va.dataset.varchive);
            if (!d)
                return;
            va.disabled = true;
            const card = await archiveDocumentFlow({ id: d.id, confirm: ctx.host.confirm, toast: ctx.toast });
            if (!card || !card.archived) {
                va.disabled = false;
                return;
            }
            [...(ctx.rec.docs || []), ...(ctx.rec.oi || []).flatMap((o) => o.docs || [])]
                .filter((x) => String(x.id) === String(d.id))
                .forEach((x) => { x.archived = true; });
            markDocRowsArchived(ctx.scope.root, d.id);
            ctx.renderViewer();
            ctx.toast(`${translate('cards.documentArchivedPrefix')} ${d.name || d.type}`, 'ok');
        };
    const vo = s.$('[data-vopen]');
    if (vo) {
        const saved = docsTabTop();
        if (saved != null)
            vo.style.top = saved + 'px';
        let drag = null;
        vo.onpointerdown = (e) => {
            drag = { y: e.clientY, top: vo.getBoundingClientRect().top, moved: false, last: 0 };
            vo.setPointerCapture(e.pointerId);
        };
        vo.onpointermove = (e) => {
            if (!drag)
                return;
            const dy = e.clientY - drag.y;
            if (!drag.moved && Math.abs(dy) < 4)
                return;
            drag.moved = true;
            const limit = window.innerHeight - vo.offsetHeight - 10;
            drag.last = Math.max(10, Math.min(limit, drag.top + dy));
            vo.style.top = drag.last + 'px';
        };
        requestAnimationFrame(() => {
            const src = document.querySelector('.notes-tab');
            if (!src)
                return;
            const from = src.getAnimations({ subtree: true })[0];
            const to = vo.getAnimations({ subtree: true })[0];
            if (from && to && from.currentTime != null)
                to.currentTime = from.currentTime;
        });
        vo.onpointercancel = vo.onlostpointercapture = () => {
            const d = drag;
            drag = null;
            if (d && d.moved)
                vo.style.top = d.top + 'px';
        };
        vo.onpointerup = (e) => {
            const d = drag;
            drag = null;
            vo.releasePointerCapture(e.pointerId);
            if (d && d.moved) {
                saveDocsTabTop(d.last);
                return;
            }
            ctx.ui.viewerClosed = false;
            if (ctx.tab === 'photo') {
                const owner = photoOi(ctx)
                    || (ctx.rec.oi || []).find((o) => Object.keys(o.photos || {}).length);
                if (owner) {
                    openPhotoInPlace(ctx, owner.id, (VS.photos[owner.id] || {}).page || 1, ctx.ui.photoCat);
                    return;
                }
            }
            ctx.ui.viewer = { mode: 'doc' };
            ctx.renderViewer();
        };
    }
    const rotSt = vSt(ctx);
    if (rotSt && rotSt.rot)
        applyRotation(ctx, rotSt);
    s.$$('[data-vthumb]').forEach((t) => t.onclick = (e) => {
        if (e.target.closest('[data-vdelpage]'))
            return;
        vGo(ctx, +t.dataset.vthumb);
    });
    s.$$('[data-vdelpage]').forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        const vd = ctx.ui.viewerDoc;
        if (!vd)
            return;
        const d = docListFor(ctx, vd.scope).find((x) => x.id === vd.id);
        if (!d || d.pages.length <= 1) {
            ctx.toast(translate('cards.onlyPage'), 'warn');
            return;
        }
        const pageNumber = +b.dataset.vdelpage;
        d.pages.splice(pageNumber - 1, 1);
        const st = vSt(ctx);
        if (st)
            st.page = Math.min(st.page, d.pages.length);
        ctx.renderViewer();
    });
    s.$$('[data-vtab]').forEach((b) => b.onclick = (e) => {
        if (e.target.closest('[data-vtabclose]'))
            return;
        const [sc, id] = b.dataset.vtab.split('|');
        const compare = ctx.ui.viewer && ctx.ui.viewer.mode === 'compare';
        if (compare && ctx.ui.cmpLeftDoc && String(ctx.ui.cmpLeftDoc.id) === String(id)) {
            const right = ctx.ui.viewerDoc;
            ctx.ui.cmpLeftDoc = right ? { scope: right.scope, id: right.id, at: cmpPlace(ctx) } : null;
        }
        ctx.ui.viewerDoc = { scope: sc, id };
        if (ctx.ui.autoTabs)
            ctx.ui.autoTabs = ctx.ui.autoTabs.filter((x) => x !== String(id));
        if (!compare)
            ctx.ui.viewer = { mode: 'doc' };
        ctx.renderViewer();
    });
    bindTabsDrag(ctx);
    s.$$('[data-vtabclose]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const [sc, id] = b.dataset.vtabclose.split('|');
        VS.openTabs[sc] = (VS.openTabs[sc] || []).filter((x) => x !== id);
        if (ctx.ui.viewerDoc && ctx.ui.viewerDoc.scope === sc && ctx.ui.viewerDoc.id === id) {
            const rest = VS.openTabs[sc] || [];
            ctx.ui.viewerDoc = rest.length ? { scope: sc, id: rest[rest.length - 1] } : null;
        }
        ctx.renderViewer();
    });
    s.$$('[data-vaddtab]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const [sc, id] = b.dataset.vaddtab.split('|');
        openDocViewer(ctx, sc, id);
    });
    s.$$('[data-vpick-edit]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const [scope, id] = b.dataset.vpickEdit.split('|');
        const d = sidebarDoc(ctx, scope, id);
        if (!d)
            return;
        editCardDocument({
            id: d.id,
            toast: ctx.toast,
            onSaved: (card) => {
                if (leftCard(card, ctx.rec && ctx.rec.id)) {
                    dropMovedDoc(ctx, scope, d);
                    return;
                }
                applyDocEdit(d, card);
                patchDocRows(ctx.scope.root, d);
                ctx.renderViewer();
            },
        });
    });
    s.$$('[data-vpick-photo]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const [oiId, rest] = b.dataset.vpickPhoto.split('|');
        if (rest === '*') {
            openPhotoInPlace(ctx, oiId, 1, null);
            return;
        }
        const [cat, i] = rest.split(':');
        openPhotoInPlace(ctx, oiId, +i + 1, cat);
    });
    s.$$('[data-vpick-cmp]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const [sc, id] = b.dataset.vpickCmp.split('|');
        ctx.ui.cmpLeftDoc = { scope: sc, id, at: cmpPlace(ctx) };
        ctx.ui.cmpLeftManual = null;
        if (ctx.ui.viewer && ctx.ui.viewer.mode === 'compare') {
            ctx.renderViewer();
            return;
        }
        ctx.ui.viewer = { mode: 'compare' };
        ctx.navigate({ rest: ctx.route.rest, query: { ...ctx.route.query, v: 'compare' }, replace: true });
    });
    const vj = s.$('[data-vjump]');
    if (vj)
        vj.onchange = () => {
            const oi = photoOi(ctx);
            if (!oi)
                return;
            openPhotoInPlace(ctx, oi.id, 1, vj.value || null);
        };
    s.$$('[data-vstack]').forEach((h) => h.onclick = () => {
        const oi = photoOi(ctx);
        if (!oi)
            return;
        openPhotoInPlace(ctx, oi.id, 1, h.dataset.vstack);
    });
    const vOwner = s.$('[data-vowner]');
    if (vOwner)
        vOwner.onchange = () => openPhotoInPlace(ctx, vOwner.value, 1, null);
    const mv = s.$('[data-move-photo]');
    if (mv)
        mv.onclick = async () => {
            const src = photoOi(ctx);
            if (!src)
                return;
            const st = VS.photos[src.id];
            const pages = vPages(ctx);
            const cur = pages[Math.min(st ? st.page : 1, pages.length) - 1];
            if (!cur)
                return;
            const targets = moveTargets(ctx, src, cur.cat);
            if (!targets.length)
                return;
            const picked = await ctx.host.select({
                title: translate('cards.movePhoto'),
                options: targets.map(ownerLabel),
            });
            if (!picked)
                return;
            const dst = targets.find((t) => ownerLabel(t) === picked);
            if (!dst)
                return;
            const ok = await ctx.host.confirm({
                title: translate('cards.movePhotoQuestion'),
                text: translate('cards.photoMoveHint', { value1: ownerLabel(dst) }),
                okLabel: translate('cards.move'),
            });
            if (!ok)
                return;
            const file = photoFileAt(src, cur.cat, cur.i);
            if (!file || !file.docId)
                return;
            try {
                await apiPatch(`/documents/${encodeURIComponent(file.docId)}`, [
                    { op: 'replace', path: '/card_item_id', value: Number(dst.id) },
                ]);
            }
            catch (err) {
                showFailure(err, { toast: ctx.toast, fallback: translate('photos.move.noReason') });
                return;
            }
            src.photos[cur.cat] = (src.photos[cur.cat] || 0) - 1;
            if (src.photos[cur.cat] <= 0)
                delete src.photos[cur.cat];
            dst.photos = dst.photos || {};
            dst.photos[cur.cat] = (dst.photos[cur.cat] || 0) + 1;
            movePhotoFile(src, dst, cur.cat, cur.i);
            if (st)
                st.page = Math.max(1, Math.min(st.page, vPages(ctx).length || 1));
            const dstPages = photoPages(dst);
            let lastIdx = dstPages.length - 1;
            dstPages.forEach((p, i) => { if (p.cat === cur.cat)
                lastIdx = i; });
            const dstSt = VS.photos[dst.id] || (VS.photos[dst.id] = { page: 1, rot: 0, scroll: 0 });
            dstSt.page = lastIdx + 1;
            photosChanged(ctx);
            ctx.toast(translate('cards.photoMovedToast', { value1: cur.cat, value2: dst.letter }), 'ok');
        };
    if (ctx.view === 'oi') {
        s.$$('[data-attach-default], [data-attach-to-open], [data-link-existing]').forEach((b) => b.remove());
    }
    s.$$('[data-attach-default]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const dd = b.closest('.dd');
        if (dd)
            dd.classList.remove('open');
        attachDocuments(ctx, { scope: 'oc' });
    });
    s.$$('[data-attach-to-open]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const open = openAttachable(ctx);
        if (open)
            attachDocuments(ctx, { scope: open.scope, target: open.d });
    });
    s.$$('[data-vedit]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const vd = ctx.ui.viewerDoc;
        const d = (vd ? docListFor(ctx, vd.scope).find((x) => String(x.id) === b.dataset.vedit) : null) || cardDoc(ctx, b.dataset.vedit);
        if (!d)
            return;
        editCardDocument({
            id: d.id,
            toast: ctx.toast,
            onSaved: (card) => {
                if (leftCard(card, ctx.rec && ctx.rec.id)) {
                    dropMovedDoc(ctx, vd.scope, d);
                    return;
                }
                applyDocEdit(d, card);
                patchDocRows(ctx.scope.root, d);
                ctx.renderViewer();
            },
        });
    });
    s.$$('[data-vunlink]').forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        const vd = ctx.ui.viewerDoc;
        const list = vd ? docListFor(ctx, vd.scope) : [];
        const d = list.find((x) => String(x.id) === b.dataset.vunlink) || cardDoc(ctx, b.dataset.vunlink);
        if (!d)
            return;
        const ok = await ctx.host.confirm({
            title: translate('cards.unlinkDocumentQuestion'),
            text: translate('cards.unlinkDocumentHint', { value1: d.name || d.type }),
            okLabel: translate('cards.unlinkVerb'),
            danger: true,
        });
        if (!ok)
            return;
        b.disabled = true;
        try {
            await unlinkCardDocument(ctx, d.id);
        }
        catch (err) {
            b.disabled = false;
            showFailure(err, { toast: ctx.toast, fallback: translate('cards.unlinkDocumentError') });
            return;
        }
        list.splice(list.indexOf(d), 1);
        delete VS.docs[d.id];
        const tabs = (VS.openTabs[vd.scope] || []).filter((x) => x !== d.id);
        VS.openTabs[vd.scope] = tabs;
        ctx.ui.viewerDoc = tabs.length ? { scope: vd.scope, id: tabs[tabs.length - 1] } : null;
        removeDocRows(ctx.scope.root, d.id);
        ctx.renderViewer();
        ctx.toast(translate('cards.documentUnlinked', { value1: d.name || d.type }), 'ok');
    });
    s.$$('[data-vfile]').forEach((b) => b.onclick = () => {
        const vd = ctx.ui.viewerDoc;
        const d = vd ? docListFor(ctx, vd.scope).find((x) => x.id === vd.id) : null;
        if (!d)
            return;
        showDocFile(d, +b.dataset.vfile);
        VS.docs[d.id] = { page: 1, rot: 0, scroll: 0 };
        ctx.renderViewer();
    });
    const view = ctx.view;
    if (view !== 'oc' && view !== 'oi') {
        installDropTargets(s.root, () => (ctx.view === view ? cardDropGroups(ctx) : []));
    }
    s.$$('[data-link-existing]').forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        openDocumentPickModal({
            linkedIds: (ctx.rec.docs || []).map((d) => d.id),
            onPick: async (picked) => {
                let doc;
                try {
                    doc = await linkExistingDocument(ctx, picked.id);
                }
                catch (err) {
                    showFailure(err, { toast: ctx.toast, fallback: translate('cards.loadDocument') });
                    return;
                }
                const docs = docListFor(ctx, 'oc');
                const at = docs.findIndex((x) => x.id === doc.id);
                if (at >= 0)
                    docs[at] = doc;
                else
                    docs.push(doc);
                openDocViewer(ctx, 'oc', doc.id);
                ctx.toast(translate('cards.documentLinked'), 'ok');
            },
        });
    });
    bindCompareColumns(ctx);
    bindCompareSplit(ctx);
    const vstageEl = s.$('[data-vstage]');
    if (vstageEl && ctx.ui.viewer && ctx.ui.viewer.mode !== 'compare') {
        const st = vSt(ctx);
        if (st) {
            const ribbonEl = s.$('[data-vribbon]');
            if (ribbonEl)
                ribbonEl.style.setProperty('--vzoom', String(VS.zoom / 100));
            sharpenRibbon(ribbonEl, VS.zoom);
            const blk = st.jump ? s.$(`[data-vpageblk="${st.page}"]`) : null;
            let hold = null;
            if (blk) {
                const top = vstageEl.scrollTop
                    + (blk.getBoundingClientRect().top - vstageEl.getBoundingClientRect().top) - 10;
                vstageEl.scrollTop = Math.max(0, top);
                st.scroll = vstageEl.scrollTop;
                pinPage(st);
                const thumb = s.$('[data-vthumb].active');
                const list = thumb && thumb.closest('.vrail-list');
                if (list)
                    list.scrollTop += thumb.getBoundingClientRect().top - list.getBoundingClientRect().top - 40;
            }
            else {
                hold = holdScroll(vstageEl, st.scroll || 0, undefined, st.scrollX || 0);
            }
            if (blk || st.page <= vPages(ctx).length)
                st.jump = false;
            const release = () => { st.pinned = false; };
            ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach((type) => vstageEl.addEventListener(type, (e) => { if (!(type === 'wheel' && e.ctrlKey))
                release(); }, { passive: true }));
            let frame = 0;
            vstageEl.addEventListener('scroll', () => {
                if (hold && hold.restoring())
                    return;
                st.scroll = vstageEl.scrollTop;
                st.scrollX = vstageEl.scrollLeft;
                if (!frame)
                    frame = requestAnimationFrame(() => { frame = 0; if (vstageEl.isConnected)
                        trackPage(); });
            }, { passive: true });
            const trackPage = () => {
                const top = vstageEl.getBoundingClientRect().top;
                let cur = 1;
                if (ribbonEl) {
                    ribbonEl.querySelectorAll('[data-vpageblk]').forEach((bl) => {
                        if (bl.getBoundingClientRect().top - top <= 60)
                            cur = +bl.dataset.vpageblk;
                    });
                    const atBottom = vstageEl.scrollTop + vstageEl.clientHeight >= vstageEl.scrollHeight - 2;
                    if (atBottom) {
                        const blocks = ribbonEl.querySelectorAll('[data-vpageblk]');
                        if (blocks.length)
                            cur = +blocks[blocks.length - 1].dataset.vpageblk;
                    }
                }
                if (followScroll(st, cur)) {
                    const inp = s.$('[data-vpage]');
                    if (inp)
                        inp.value = cur;
                    s.$$('[data-vthumb]').forEach((t) => t.classList.toggle('active', +t.dataset.vthumb === cur));
                    syncViewerUrl(ctx);
                }
            };
            vstageEl.addEventListener('wheel', (e) => {
                if (!e.ctrlKey)
                    return;
                e.preventDefault();
                zoomLive(ctx, wheelTo(VS.zoom, e), { x: e.clientX, y: e.clientY });
            }, { passive: false });
            bindPanZoom(vstageEl, {
                zoom: () => VS.zoom,
                setZoom: (z, point) => zoomLive(ctx, z, point),
            });
            bindHandPan(vstageEl);
            vstageEl.addEventListener('scroll', () => paintSoon(ctx, VS.zoom, ribbonEl), { passive: true });
            bindViewerSwipe(ctx, vstageEl);
        }
    }
    bindThumbReorder(ctx);
    whenStill(() => s.$('.split > .viewer:not([data-leaving])'), () => paintViewer(ctx), 'paint');
}
function openAttachable(ctx) {
    if (isCardReadOnly(ctx.rec) || !canAttachToCard(ctx.rec))
        return null;
    const v = ctx.ui.viewer;
    const vd = ctx.ui.viewerDoc;
    if (!v || v.mode !== 'doc' || !vd)
        return null;
    const d = docListFor(ctx, vd.scope).find((x) => x.id === vd.id);
    return canAttachTo(d) ? { scope: vd.scope, d } : null;
}
async function attachDocuments(ctx, { scope, target = null, files = [] }) {
    let out;
    try {
        out = await attachDocs(ctx, scope, { target, files });
    }
    catch (err) {
        showFailure(err, { toast: ctx.toast, fallback: translate('cards.loadDocument') });
        return;
    }
    if (!out)
        return;
    const { records, result } = out;
    const docs = result.documents || [result];
    const list = docListFor(ctx, scope);
    records.forEach((record) => {
        const at = list.findIndex((x) => x.id === record.id);
        if (at >= 0)
            list[at] = record;
        else
            list.push(record);
        VS.docs[record.id] = { page: 1, rot: 0, scroll: 0 };
    });
    const firstNew = docs.findIndex((d) => d.created);
    openDocViewer(ctx, scope, records[firstNew >= 0 ? firstNew : 0].id);
    const done = docs.reduce((n, d) => n + d.files.length, 0);
    const lost = result.lost != null ? result.lost : result.failed;
    const created = docs.filter((d) => d.created).length;
    const added = docs.length - created;
    if (lost) {
        ctx.toast(translate('attach.toast.partial', { done, total: done + lost }), 'warn');
    }
    else if (docs.length === 1 && created) {
        ctx.toast(translate('attach.toast.created', { name: records[0].name || records[0].type }), 'ok');
    }
    else if (docs.length === 1) {
        ctx.toast(translate('attach.toast.added', { n: done }), 'ok');
    }
    else if (created && added) {
        ctx.toast(translate('attach.groups.toast.mixed', { created, added }), 'ok');
    }
    else {
        ctx.toast(translate(created ? 'attach.groups.toast.created' : 'attach.groups.toast.added', { n: docs.length }), 'ok');
    }
}
export function cardDropGroups(ctx, photos = null) {
    const rec = ctx.rec;
    const groups = [];
    if (ctx.view === 'oi') {
        groups.push({
            id: 'docs',
            targets: [],
            notice: { accept: DOC_ACCEPT, text: translate('attach.targets.docsToCard') },
        });
    }
    if (ctx.view !== 'oi' && rec && /^\d+$/.test(String(rec.id)) && !isCardReadOnly(rec) && canAttachToCard(rec)) {
        const targets = [{
                id: 'new',
                icon: 'new',
                label: translate('attach.targets.newDoc'),
                sub: translate('attach.targets.newDocSub'),
                accept: DOC_ACCEPT,
                onFiles: (accepted, rejected) => attachDocuments(ctx, { scope: 'oc', files: [...accepted, ...rejected] }),
            }];
        const open = openAttachable(ctx);
        const scope = 'oc';
        const existing = docListFor(ctx, scope)
            .filter((d) => canAttachTo(d) && !(open && open.d === d))
            .map((d) => ({ scope, d }));
        const into = (open ? [open, ...existing] : existing).map(({ scope: sc, d }) => ({
            id: 'doc:' + d.id,
            icon: 'into',
            label: translate('attach.targets.intoOpen', { name: d.name || d.type }),
            sub: open && open.d === d ? translate('attach.targets.intoOpenSub') : (d.type || ''),
            ...(isPdfOnlyKind(d.kindId, d.type)
                ? { accept: acceptFor(d.kindId, d.type), why: translate('attach.pdfOnlyKind') }
                : { accept: DOC_ACCEPT }),
            onFiles: (accepted, rejected) => attachDocuments(ctx, { scope: sc, target: d, files: [...accepted, ...rejected] }),
        }));
        targets.unshift(...into);
        groups.push({ id: 'docs', title: translate('attach.targets.docs'), targets });
    }
    if (!photos && ctx.view === 'oc' && !ctx.cardPhotos) {
        const unassigned = unassignedDropGroup(ctx, {
            kind: KIND,
            categories: PHOTO_CAT,
            kit: { upload: (item, cat, file) => uploadPhoto(ctx, item.id, cat, file), add: addPhotoFile },
        });
        if (unassigned)
            groups.push(unassigned);
    }
    groups.push(...letterMoveGroups(ctx, { kind: KIND, names: PHOTO_CAT }));
    const oi = photos && photos.oi;
    if (oi && canAttachPhotos(rec)) {
        const counts = oi.photos || {};
        const cats = photoCatKeys(oi, [...Object.keys(counts), ...PHOTO_CAT.filter((c) => !Object.hasOwn(counts, c))]);
        groups.push({
            id: 'photos',
            title: translate('attach.targets.photos'),
            note: oi.letter ? `${translate('cards.letter')} ${oi.letter}` : (oi.name || ''),
            targets: cats.map((cat) => ({
                id: 'cat:' + cat,
                icon: 'photo',
                label: cat,
                sub: counts[cat] ? translate('attach.targets.photoCount', { n: counts[cat] }) : translate('attach.targets.photoNew'),
                accept: PHOTO_ACCEPT,
                onFiles: (accepted, rejected) => photos.upload(cat, accepted, rejected),
            })),
        });
    }
    return groups;
}
function bindViewerSwipe(ctx, stage) {
    const mode = ctx.ui.viewer && ctx.ui.viewer.mode;
    if (mode === 'photo') {
        const oi = photoOi(ctx);
        if (!oi)
            return;
        bindSwipePager(stage, {
            count: () => vPages(ctx).length,
            index: () => ((vSt(ctx) || {}).page || 1) - 1,
            peek: (i) => {
                const p = vPages(ctx)[i];
                const f = p && photoFileAt(oi, p.cat, p.i);
                return f ? peekImageHTML(previewUrl(f.dataUrl), f.name) : peekSheetHTML(p ? `${p.cat} · ${p.i + 1}` : '');
            },
            go: (step) => stepPhoto(ctx, step),
        });
        return;
    }
    if (mode !== 'doc')
        return;
    const list = () => docOrder(ctx.rec);
    const at = () => {
        const vd = ctx.ui.viewerDoc;
        return vd ? list().findIndex((x) => x.scope === vd.scope && x.id === vd.id) : -1;
    };
    bindSwipePager(stage, {
        count: () => list().length,
        index: at,
        enabled: () => !stage.querySelector('[data-office-url]'),
        replaces: true,
        peek: (i) => {
            const x = list()[i];
            if (!x)
                return '';
            const f = x.doc.file;
            return f && f.kind === 'image' && f.dataUrl ? peekImageHTML(f.dataUrl, x.doc.name) : peekSheetHTML(x.doc.name, x.doc.type);
        },
        go: (step) => {
            const x = list()[at() + step];
            if (x)
                openDocViewer(ctx, x.scope, x.id);
        },
    });
}
function stepPhoto(ctx, step) {
    const st = vSt(ctx);
    if (!st)
        return;
    const n = st.page + step;
    const blk = ctx.scope.$(`[data-vpageblk="${n}"]`);
    const vs = ctx.scope.$('[data-vstage]');
    if (blk && vs)
        vs.scrollTop += blk.getBoundingClientRect().top - vs.getBoundingClientRect().top - 10;
    vGo(ctx, n);
}
export function bindCompareColumns(ctx) {
    const s = ctx.scope;
    const timers = {};
    const ld = cmpLeftDoc(ctx);
    const other = (which) => (which === 'photo' ? 'doc' : 'photo');
    const linked = () => !!ld && cmpSyncOn() && !!s.$('[data-cmp-dcblk]');
    const setZoom = (which, value, point, mirrored) => {
        const ribbon = s.$(`[data-cmp-ribbon="${which}"]`);
        zoomAtPoint(s.$(`[data-cmp-stage="${which}"]`), () => {
            VS.cmpZoom[which] = clampZoom(value);
            if (ribbon)
                ribbon.style.setProperty('--vzoom', String(VS.cmpZoom[which] / 100));
            sharpenRibbon(ribbon, VS.cmpZoom[which]);
            showZoom(s.$(`[data-cmp-zoomlabel="${which}"]`), VS.cmpZoom[which]);
        }, point);
        clearTimeout(timers[which]);
        timers[which] = setTimeout(() => { if (ribbon)
            paintPdfCanvases(ctx, VS.cmpZoom[which], ribbon); }, 150);
        if (!mirrored && linked())
            setZoom(other(which), VS.cmpZoom[which], null, true);
    };
    s.$$('[data-cmp-zoom]').forEach((b) => b.onclick = () => {
        const [which, sign] = b.dataset.cmpZoom.split('|');
        setZoom(which, zoomStep(VS.cmpZoom[which], sign === '+' ? 1 : -1));
    });
    ['photo', 'doc'].forEach((which) => bindZoomField(s.$(`[data-cmp-zoomlabel="${which}"]`), () => VS.cmpZoom[which], (z) => setZoom(which, z)));
    const stageKey = (which) => {
        if (which === 'doc') {
            const vd = ctx.ui.viewerDoc;
            return vd ? `doc:${vd.scope}:${vd.id}` : null;
        }
        if (ld)
            return `ldoc:${ctx.ui.cmpLeftDoc.scope}:${ld.id}`;
        const oi = photoOi(ctx);
        return oi ? `photo:${oi.id}:${ctx.ui.cmpCat || ''}` : null;
    };
    const lead = { stage: null };
    const syncBtn = s.$('[data-cmp-sync]');
    if (syncBtn)
        syncBtn.onclick = () => {
            setCmpSync(!cmpSyncOn());
            syncBtn.classList.toggle('active', cmpSyncOn());
            syncBtn.setAttribute('aria-pressed', String(cmpSyncOn()));
            if (!linked())
                return;
            setZoom('photo', VS.cmpZoom.doc, null, true);
            const left = s.$('[data-cmp-stage="photo"]');
            const right = s.$('[data-cmp-stage="doc"]');
            const spot = right && ribbonSpot(right, 'data-cmp-dcblk');
            if (left && spot)
                scrollToSpot(left, 'data-cmp-phblk', spot);
        };
    s.$$('[data-cmp-stage]').forEach((stage) => {
        const which = stage.dataset.cmpStage;
        const blkAttr = which === 'photo' ? 'data-cmp-phblk' : 'data-cmp-dcblk';
        const numEl = s.$(which === 'photo' ? '[data-cmp-phnum]' : '[data-cmp-dcnum]');
        const phOi = photoOi(ctx);
        const st = which === 'photo'
            ? (ld ? (VS.cmpLeft[ld.id] || (VS.cmpLeft[ld.id] = { page: 1 })) : (phOi ? VS.photos[phOi.id] : null))
            : vSt(ctx);
        const total = stage.querySelectorAll(`[${blkAttr}]`).length;
        bindHandPan(stage);
        if (which === 'doc' || ld) {
            const ribbon = s.$(`[data-cmp-ribbon="${which}"]`);
            stage.addEventListener('scroll', () => paintSoon(ctx, () => VS.cmpZoom[which], ribbon), { passive: true });
        }
        ['wheel', 'pointerdown', 'touchstart', 'keydown'].forEach((type) => stage.addEventListener(type, () => { lead.stage = stage; }, { passive: true }));
        let follow = 0;
        stage.addEventListener('scroll', () => {
            if (follow || lead.stage !== stage || !linked())
                return;
            follow = requestAnimationFrame(() => {
                follow = 0;
                if (!stage.isConnected || lead.stage !== stage || !linked())
                    return;
                const peer = s.$(`[data-cmp-stage="${other(which)}"]`);
                const spot = ribbonSpot(stage, blkAttr);
                if (peer && spot)
                    scrollToSpot(peer, other(which) === 'photo' ? 'data-cmp-phblk' : 'data-cmp-dcblk', spot);
            });
        }, { passive: true });
        const key = stageKey(which);
        if (key) {
            const { top, left } = VS.cmpScroll[key] || { top: 0, left: 0 };
            const hold = holdScroll(stage, top, undefined, left);
            stage.addEventListener('scroll', () => {
                if (hold.restoring())
                    return;
                VS.cmpScroll[key] = { top: stage.scrollTop, left: stage.scrollLeft };
            }, { passive: true });
        }
        stage.addEventListener('wheel', (e) => {
            if (!e.ctrlKey)
                return;
            e.preventDefault();
            setZoom(which, wheelTo(VS.cmpZoom[which], e), { x: e.clientX, y: e.clientY });
        }, { passive: false });
        bindPanZoom(stage, {
            zoom: () => VS.cmpZoom[which],
            setZoom: (z, point) => setZoom(which, z, point),
        });
        if (!st)
            return;
        stage.addEventListener('scroll', () => {
            const top = stage.getBoundingClientRect().top;
            let cur = 1;
            stage.querySelectorAll(`[${blkAttr}]`).forEach((bl) => {
                if (bl.getBoundingClientRect().top - top <= 60)
                    cur = +bl.getAttribute(blkAttr);
            });
            if (stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 2) {
                const blocks = stage.querySelectorAll(`[${blkAttr}]`);
                if (blocks.length)
                    cur = +blocks[blocks.length - 1].getAttribute(blkAttr);
            }
            if (cur !== st.page) {
                st.page = cur;
                if (numEl)
                    numEl.textContent = `${cur}/${total}`;
            }
        });
    });
}
function currentDoc(ctx) {
    const vd = ctx.ui.viewerDoc;
    return vd ? docListFor(ctx, vd.scope).find((x) => x.id === vd.id) : null;
}
function reorderPages(d, fromIdxs, toIdx) {
    const moving = fromIdxs.map((i) => d.pages[i - 1]);
    const rest = d.pages.filter((_, i) => !fromIdxs.includes(i + 1));
    const removedBefore = fromIdxs.filter((i) => i < toIdx).length;
    const insertAt = Math.max(0, (toIdx - 1) - removedBefore);
    rest.splice(insertAt, 0, ...moving);
    d.pages = rest;
}
function bindThumbReorder(ctx) {
    const s = ctx.scope;
    const sel = () => (ctx.ui.pageSel || (ctx.ui.pageSel = []));
    const rail = s.$('.vrail');
    const scroller = rail && (rail.querySelector('.vrail-list') || rail);
    if (scroller && !scroller.dataset.dragScrollBound) {
        scroller.dataset.dragScrollBound = '1';
        const EDGE = 46;
        const STEP = 18;
        scroller.addEventListener('dragover', (e) => {
            const r = scroller.getBoundingClientRect();
            if (e.clientY < r.top + EDGE)
                scroller.scrollTop -= STEP;
            else if (e.clientY > r.bottom - EDGE)
                scroller.scrollTop += STEP;
        });
    }
    s.$$('[data-vthumb][draggable]').forEach((el) => {
        const idx = +el.dataset.vthumb;
        el.addEventListener('click', (e) => {
            if (!e.ctrlKey && !e.metaKey)
                return;
            e.preventDefault();
            e.stopPropagation();
            const arr = sel();
            const at = arr.indexOf(idx);
            if (at >= 0)
                arr.splice(at, 1);
            else
                arr.push(idx);
            el.classList.toggle('sel', arr.includes(idx));
        });
        el.addEventListener('dragstart', (e) => {
            const arr = sel();
            const dragged = arr.includes(idx) ? arr.slice().sort((a, b) => a - b) : [idx];
            e.dataTransfer.setData('text/plain', dragged.join(','));
            e.dataTransfer.effectAllowed = 'move';
            el.classList.add('dragging');
        });
        el.addEventListener('dragend', () => {
            el.classList.remove('dragging');
            s.$$('[data-vthumb]').forEach((t) => t.classList.remove('drop-before', 'drop-after'));
        });
        el.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            const r = el.getBoundingClientRect();
            const after = (e.clientY - r.top) > r.height / 2;
            el.classList.toggle('drop-after', after);
            el.classList.toggle('drop-before', !after);
        });
        el.addEventListener('dragleave', () => el.classList.remove('drop-before', 'drop-after'));
        el.addEventListener('drop', (e) => {
            e.preventDefault();
            const raw = e.dataTransfer.getData('text/plain');
            const fromIdxs = raw.split(',').map(Number).filter((n) => n > 0);
            if (!fromIdxs.length)
                return;
            const d = currentDoc(ctx);
            if (!d)
                return;
            const r = el.getBoundingClientRect();
            const after = (e.clientY - r.top) > r.height / 2;
            const toIdx = after ? idx + 1 : idx;
            if (fromIdxs.length === 1 && (toIdx === fromIdxs[0] || toIdx === fromIdxs[0] + 1))
                return;
            reorderPages(d, fromIdxs, toIdx);
            ctx.ui.pageSel = [];
            ctx.renderViewer();
            ctx.toast(fromIdxs.length > 1 ? translate('cards.pagesReorderedCount', { value1: fromIdxs.length }) : translate('cards.pagesReordered'), 'ok');
        });
    });
}
export function bindCompareSplit(ctx) {
    const s = ctx.scope;
    s.$$('[data-cmp-pick]').forEach((sel) => sel.onchange = () => {
        if (sel.dataset.cmpPick === 'left') {
            const m = /^doc:([^|]+)\|(.+)$/.exec(sel.value);
            ctx.ui.cmpLeftDoc = m ? { scope: m[1], id: m[2], at: cmpPlace(ctx) } : null;
            ctx.ui.cmpLeftManual = m ? null : cmpPlace(ctx);
            if (!m)
                ctx.ui.cmpCat = sel.value || null;
            ctx.renderViewer();
            return;
        }
        const [scope, id] = sel.value.split('|');
        openDocViewer(ctx, scope, id);
    });
    s.$$('[data-cmp-fold]').forEach((b) => b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const side = b.dataset.cmpFold;
        ctx.ui.cmpHidden = ctx.ui.cmpHidden === side ? null : side;
        ctx.renderViewer();
    });
    const sp = s.$('[data-cmp-split]');
    if (!sp)
        return;
    sp.onpointerdown = (e) => {
        e.preventDefault();
        sp.setPointerCapture(e.pointerId);
        const cmp = sp.parentElement;
        const rect = cmp.getBoundingClientRect();
        cmp.classList.add('cmp-resizing');
        let pct = ctx.ui.cmpSplit || 50;
        const move = (ev) => {
            pct = Math.min(80, Math.max(20, ((ev.clientX - rect.left) / rect.width) * 100));
            cmp.style.setProperty('--cmp-photo', pct + '%');
        };
        const up = () => {
            if (sp.hasPointerCapture(e.pointerId))
                sp.releasePointerCapture(e.pointerId);
            sp.removeEventListener('pointermove', move);
            sp.removeEventListener('pointerup', up);
            sp.removeEventListener('pointercancel', up);
            sp.removeEventListener('lostpointercapture', up);
            cmp.classList.remove('cmp-resizing');
            ctx.ui.cmpSplit = Math.round(pct);
        };
        sp.addEventListener('pointermove', move);
        sp.addEventListener('pointerup', up);
        sp.addEventListener('pointercancel', up);
        sp.addEventListener('lostpointercapture', up);
    };
}
const DOCS_TAB_KEY = 'inside.docsTabTop';
function docsTabTop() {
    try {
        const raw = localStorage.getItem(DOCS_TAB_KEY);
        return raw == null ? null : Number(raw) || null;
    }
    catch {
        return null;
    }
}
function saveDocsTabTop(top) {
    try {
        localStorage.setItem(DOCS_TAB_KEY, String(Math.round(top)));
    }
    catch { }
}
function dropMovedDoc(ctx, scope, d) {
    const list = docListFor(ctx, scope);
    const i = list.indexOf(d);
    if (i >= 0)
        list.splice(i, 1);
    delete VS.docs[d.id];
    const tabs = (VS.openTabs[scope] || []).filter((x) => x !== d.id);
    VS.openTabs[scope] = tabs;
    const vd = ctx.ui.viewerDoc;
    if (vd && vd.scope === scope && String(vd.id) === String(d.id)) {
        ctx.ui.viewerDoc = tabs.length ? { scope, id: tabs[tabs.length - 1] } : null;
    }
    removeDocRows(ctx.scope.root, d.id);
    ctx.renderViewer();
    ctx.toast(translate('cards.documentUnlinked', { value1: d.name || d.type }), 'ok');
}
