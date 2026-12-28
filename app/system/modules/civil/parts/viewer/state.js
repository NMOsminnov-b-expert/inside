import { LAND_PHOTO_CAT, viewerLand } from '../../../../kernel/photoLand.js';
import { docListFor, ensureDocFiles, showDocFile } from '../docs/model.js';
import { photoPages, photoFileAt } from '../photos/model.js';
import { t as translate } from '../../../../localization/index.js';
import { parseViewerOpen, writeViewerOpen, sameViewerOpen, findDoc, findPhoto } from '../../../../kernel/viewerUrl.js';
import { VS, pinPage } from '../../../../kernel/viewerState.js';
import { COD_SCOPE } from '../../../../kernel/codDocs.js';
import { clampZoom, zoomAtPoint, showZoom } from '../../../../kernel/gesture.js';
export { VS };
export { zoomAtPoint };
function openTabOnly(scope, id) {
    VS.openTabs[scope] = VS.openTabs[scope] || [];
    if (!VS.openTabs[scope].includes(id))
        VS.openTabs[scope].push(id);
}
export function openDocViewer(ctx, scope, id) {
    if (!id)
        return;
    openTabOnly(scope, id);
    if (ctx.ui.autoTabs)
        ctx.ui.autoTabs = ctx.ui.autoTabs.filter((x) => x !== String(id));
    ctx.ui.viewerDoc = { scope, id };
    ctx.ui.viewer = { mode: (ctx.ui.viewer && ctx.ui.viewer.mode === 'compare') ? 'compare' : 'doc' };
    ctx.renderViewer();
}
const GOS_AKT = /гос\w*\.?\s*акт/i;
const DEFAULT_DOC = { oc: [/техпаспорт|свидетельство о регистрации (тс|транспорт)/i, GOS_AKT], oi: [GOS_AKT] };
export function openDefaultDoc(ctx) {
    if (!ctx.rec)
        return;
    const onOi = ctx.view === 'oi' && ctx.oi;
    const place = cmpPlace(ctx);
    if (ctx.ui.defaultDocAt === place)
        return;
    const auto = ctx.ui.autoTabs || [];
    const isAuto = (id) => auto.includes(String(id));
    const shown = ctx.ui.viewerDoc;
    if (shown && docListFor(ctx, shown.scope).some((d) => String(d.id) === String(shown.id)))
        return;
    const scopes = ['oc'];
    const opened = scopes.some((sc) => (VS.openTabs[sc] || [])
        .some((id) => !isAuto(id) && docListFor(ctx, sc).some((d) => String(d.id) === String(id))));
    if (opened)
        return;
    if (!scopes.some((sc) => docListFor(ctx, sc).length))
        return;
    ctx.ui.defaultDocAt = place;
    const order = onOi ? DEFAULT_DOC.oi : DEFAULT_DOC.oc;
    for (const sc of scopes) {
        const list = docListFor(ctx, sc);
        const hit = order.map((re) => list.find((d) => re.test(String(d.type || '')))).find(Boolean);
        if (hit) {
            openTabOnly(sc, hit.id);
            ctx.ui.autoTabs = [...auto.filter((x) => x !== String(hit.id)), String(hit.id)];
            ctx.ui.viewerDoc = { scope: sc, id: hit.id };
            ctx.ui.viewerSidebar = false;
            return;
        }
    }
}
export function openPhotoInPlace(ctx, oiId, idx, cat) {
    VS.photos[oiId] = VS.photos[oiId] || { page: 1, rot: 0, scroll: 0 };
    ctx.ui.photoCat = cat || null;
    if (idx) {
        VS.photos[oiId].page = idx;
        VS.photos[oiId].jump = true;
    }
    ctx.ui.viewer = { mode: 'photo' };
    ctx.ui.viewerClosed = false;
    ctx.ui.viewerPhotoOi = ctx.view === 'oi' && ctx.oi && ctx.oi.id === oiId ? null : oiId;
    if (ctx.renderViewer)
        ctx.renderViewer();
    else
        ctx.render();
}
export function photoOi(ctx) {
    const id = ctx.ui.viewerPhotoOi;
    if (ctx.oi) {
        const shared = viewerLand(ctx);
        if (shared && (String(shared.land.id) === String(id) || (!shared.own && ctx.ui.viewer?.mode === 'photo')))
            return shared.land;
        return ctx.oi;
    }
    return id ? (ctx.rec.oi || []).find((o) => o.id === id) || null : null;
}
export function photoCat(ctx) {
    const oi = photoOi(ctx);
    if (oi && oi === ctx.oi?.landPhotos?.land)
        return LAND_PHOTO_CAT;
    const cat = ctx.ui.photoCat;
    return oi && cat && (oi.photos || {})[cat] ? cat : null;
}
export function scopedPhotoPages(ctx) {
    const oi = photoOi(ctx);
    if (!oi)
        return [];
    const cat = photoCat(ctx);
    const pages = photoPages(oi);
    return cat ? pages.filter((p) => p.cat === cat) : pages;
}
export function vSt(ctx) {
    const v = ctx.ui.viewer;
    if (!v)
        return null;
    if (v.mode === 'doc' || v.mode === 'compare') {
        const vd = ctx.ui.viewerDoc;
        const d = vd ? docListFor(ctx, vd.scope).find((x) => x.id === vd.id) : null;
        return d ? (VS.docs[d.id] || (VS.docs[d.id] = { page: 1, rot: 0, scroll: 0 })) : null;
    }
    const oi = photoOi(ctx);
    if (!oi)
        return null;
    return VS.photos[oi.id] || (VS.photos[oi.id] = { page: 1, rot: 0, scroll: 0 });
}
export function vPages(ctx) {
    const v = ctx.ui.viewer;
    if (!v)
        return [];
    if (v.mode === 'doc' || v.mode === 'compare') {
        const vd = ctx.ui.viewerDoc;
        const d = vd ? docListFor(ctx, vd.scope).find((x) => x.id === vd.id) : null;
        return d ? d.pages : [];
    }
    return scopedPhotoPages(ctx);
}
export function vGo(ctx, n) {
    const st = vSt(ctx);
    if (!st)
        return;
    const pages = vPages(ctx);
    pinPage(st, Math.min(pages.length, Math.max(1, n)));
    syncViewerUrl(ctx);
    const blk = ctx.scope.$(`[data-vpageblk="${st.page}"]`);
    const vs = ctx.scope.$('[data-vstage]');
    const num = ctx.scope.$('[data-vpage]');
    if (num)
        num.value = st.page;
    ctx.scope.$$('[data-vthumb]').forEach((t) => t.classList.toggle('active', +t.dataset.vthumb === st.page));
    if (blk && vs) {
        const r = blk.getBoundingClientRect();
        const s = vs.getBoundingClientRect();
        const top = vs.scrollTop + (r.top - s.top) - 10;
        vs.scrollTo({ top, behavior: 'smooth' });
        const was = vs.scrollTop;
        setTimeout(() => {
            if (Math.abs(vs.scrollTop - was) < 1 && Math.abs(vs.scrollTop - top) > 1)
                vs.scrollTop = top;
        }, 120);
    }
    else {
        ctx.render();
    }
}
export function setVZoom(ctx, z) {
    VS.zoom = clampZoom(z);
    const st = vSt(ctx);
    if (st)
        st.zoom = VS.zoom;
    const scale = String(VS.zoom / 100);
    const r = ctx.scope.$('[data-vribbon]');
    if (r)
        r.style.setProperty('--vzoom', scale);
    const c = ctx.scope.$('[data-cmp]');
    if (c)
        c.style.setProperty('--vzoom', scale);
    showZoom(ctx.scope.$('[data-zoomlabel]'), VS.zoom);
}
export function viewerOpenOf(ctx) {
    const v = ctx.ui.viewer;
    if (!v || !ctx.rec)
        return null;
    if (v.mode === 'doc' || v.mode === 'compare') {
        const vd = ctx.ui.viewerDoc;
        const d = vd ? findDoc(docListFor(ctx, vd.scope), vd.id) : null;
        if (!d)
            return null;
        if (d.urlWant)
            return { kind: 'doc', id: d.id, file: d.urlWant.file, page: d.urlWant.page };
        const file = d.files && d.files.length > 1 ? (d.files[d.fileIdx || 0] || {}).id : null;
        const left = v.mode === 'compare' ? cmpLeftDoc(ctx) : null;
        return { kind: 'doc', id: d.id, file, page: (VS.docs[d.id] || {}).page || 1, ...(left ? { cmp: String(left.id) } : {}) };
    }
    const oi = photoOi(ctx);
    const st = oi && VS.photos[oi.id];
    const p = st ? scopedPhotoPages(ctx)[st.page - 1] : null;
    const f = p ? photoFileAt(oi, p.cat, p.i) : null;
    return f && f.docId ? { kind: 'photo', id: f.docId, cat: !!photoCat(ctx) } : null;
}
function findAnyDoc(ctx, id) {
    const scopes = ['oc', ...(ctx.rec.oi || []).map((o) => o.id)];
    for (const scope of scopes) {
        const d = findDoc(docListFor(ctx, scope), id);
        if (d)
            return { scope, d };
    }
    return null;
}
export function cmpPlace(ctx) {
    return `${ctx.view || ''}:${ctx.oi ? ctx.oi.id : ''}`;
}
export function cmpLeftDoc(ctx) {
    const l = ctx.ui.cmpLeftDoc;
    if (!l || (l.at != null && l.at !== cmpPlace(ctx)))
        return null;
    return docListFor(ctx, l.scope).find((x) => String(x.id) === String(l.id)) || null;
}
export function syncViewerUrl(ctx) {
    const route = ctx.route;
    if (!route || !route.query || typeof history === 'undefined')
        return;
    const now = viewerOpenOf(ctx);
    if (sameViewerOpen(now, parseViewerOpen(route.query)) && (!now || route.query.v === ctx.ui.viewer.mode))
        return;
    if (now)
        route.query.v = ctx.ui.viewer.mode;
    writeViewerOpen(route, now);
}
export function restoreViewerFromUrl(ctx) {
    const route = ctx.route;
    const want = route && parseViewerOpen(route.query);
    if (!want || sameViewerOpen(want, viewerOpenOf(ctx)))
        return;
    const fail = () => {
        ctx.toast(translate('cards.viewerItemUnavailable'), 'warn');
        ctx.ui.viewer = null;
        writeViewerOpen(route, null);
    };
    const ui = ctx.ui;
    if (want.kind === 'doc') {
        const scope = findDoc(docListFor(ctx, 'oc'), want.id) ? 'oc' : COD_SCOPE;
        const d = findDoc(docListFor(ctx, scope), want.id);
        if (!d) {
            fail();
            return;
        }
        ui.viewerClosed = false;
        openTabOnly(scope, d.id);
        ui.viewerDoc = { scope, id: d.id };
        ui.viewer = { mode: route.query.v === 'compare' ? 'compare' : 'doc' };
        const left = want.cmp && ui.viewer.mode === 'compare' ? findAnyDoc(ctx, want.cmp) : null;
        ui.cmpLeftDoc = left ? { scope: left.scope, id: left.d.id, at: cmpPlace(ctx) } : null;
        const st = VS.docs[d.id] = { ...(VS.docs[d.id] || { rot: 0 }), page: want.page, scroll: 0, jump: true };
        pinPage(st);
        if (!want.file)
            return;
        d.urlWant = { file: want.file, page: want.page };
        ensureDocFiles(d).then(() => {
            delete d.urlWant;
            const at = (d.files || []).findIndex((f) => String(f.id) === String(want.file));
            if (at >= 0 && at !== (d.fileIdx || 0))
                showDocFile(d, at);
            if (at >= 0)
                Object.assign(VS.docs[d.id], { page: want.page, scroll: 0, jump: true, pinned: true });
            if (ctx.renderViewer)
                ctx.renderViewer();
            else
                ctx.render();
        });
        return;
    }
    const hit = findPhoto(ctx.rec.oi, want.id);
    const shared = hit && hit.cat === LAND_PHOTO_CAT && hit.oi === ctx.oi?.landPhotos?.land;
    if (!hit || (ctx.oi && ctx.oi.id !== hit.oi.id && !shared)) {
        fail();
        return;
    }
    const cat = want.cat || shared ? hit.cat : null;
    const page = cat ? hit.i + 1 : photoPages(hit.oi).findIndex((p) => p.cat === hit.cat && p.i === hit.i) + 1;
    const st = VS.photos[hit.oi.id] = { ...(VS.photos[hit.oi.id] || { rot: 0 }), page, scroll: 0, jump: true };
    pinPage(st);
    ui.photoCat = cat;
    ui.viewer = { mode: 'photo' };
    ui.viewerClosed = false;
    ui.viewerPhotoOi = ctx.oi && !shared ? null : hit.oi.id;
}
