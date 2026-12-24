import { LAND_PHOTO_CAT, viewerLand } from '../../../../kernel/photoLand.js';
import { t as translate } from '../../../../localization/index.js';
import { docListFor, ensureDocPages, scopeLabelOf } from '../docs/model.js';
import { docPickerHTML, photoPickerHTML } from '../../../../kernel/viewerPicker.js';
import { PHOTO_CAT } from '../../data/dictionaries.js';
import { isCardReadOnly } from '../../../../kernel/cardReadOnly.js';
import { canAttachToCard } from '../../../../kernel/session.js';
import { photoPages, photoGroups } from '../photos/model.js';
import { photoOi, photoCat, cmpLeftDoc, cmpPlace, openDefaultDoc, VS } from './state.js';
import { renderDocMode } from './doc.js';
import { renderPhotoMode } from './photo.js';
import { renderCompareMode } from './compare.js';
import { viewerSidebarHTML } from './sidebar.js';
import { bindSplitHandle } from '../../../../kernel/splitPane.js';
import { saveLayout } from '../../../../kernel/layoutMemory.js';
import { measure, glideFrom, slideIn, slideOut, halt, panelSpring } from '../../../../kernel/motion.js';
import { viewerSubject, subjectChanged, takeContent, glideContent, continueContent, sidebarOut, afterMotion, markBusy, moveBusy, decodeOffFrame } from '../../../../kernel/viewerMotion.js';
import { COD_SCOPE, codDocsOf } from '../../../../kernel/codDocs.js';
import { docTone } from '../../../../kernel/docTone.js';
import { docFileRows, photoCatGroups } from '../../../../kernel/docTree.js';
import { canEditDocument } from '../../../../kernel/documentForm.js';
import { DOC_TYPES } from '../../data/dictionaries.js';
import { canAttachTo } from './doc.js';
import { viewerChrome, chromeButtonHTML, modeMotion, prepareCardViewer } from '../../../../kernel/viewerChrome.js';
const DEFAULT_ZOOM = 100;
function buildViewerContext(ctx) {
    const mode = ctx.ui.viewer.mode;
    const inOi = ctx.view === 'oi' || !!ctx.cardPhotos;
    const oi = photoOi(ctx);
    const scopes = [
        ...(inOi && oi && (oi.docs || []).length ? [oi.id] : []),
        ...((ctx.rec.docs || []).length ? ['oc'] : []),
        ...(ctx.rec.oi || []).filter((o) => o !== oi && (o.docs || []).length).map((o) => o.id),
        ...(docListFor(ctx, COD_SCOPE).length ? [COD_SCOPE] : []),
    ];
    if (mode !== 'photo') {
        let vd = ctx.ui.viewerDoc;
        const all = [];
        scopes.forEach((sc) => {
            const here = docListFor(ctx, sc);
            (VS.openTabs[sc] || []).forEach((id) => {
                if (here.some((x) => String(x.id) === String(id)))
                    all.push({ scope: sc, id });
            });
        });
        if (!vd || !all.some((x) => x.scope === vd.scope && x.id === vd.id)) {
            vd = all.length ? all[all.length - 1] : null;
            ctx.ui.viewerDoc = vd;
        }
        openDefaultDoc(ctx);
    }
    const vd = ctx.ui.viewerDoc;
    const d = vd ? docListFor(ctx, vd.scope).find((x) => x.id === vd.id) : null;
    const repaint = () => {
        if (!ctx.renderViewer) {
            ctx.render();
            return;
        }
        afterMotion(ctx.scope.$('.split > .viewer:not([data-leaving])'), () => ctx.renderViewer(), 'repaint');
    };
    if (d)
        ensureDocPages(d, repaint);
    let ld = mode === 'compare' ? cmpLeftDoc(ctx) : null;
    if (ld && d && String(ld.id) === String(d.id)) {
        ctx.ui.cmpLeftDoc = null;
        ld = null;
    }
    if (mode === 'compare' && !ld && d && vd && ctx.ui.cmpLeftManual !== cmpPlace(ctx)) {
        const tabs = [];
        scopes.forEach((sc) => (VS.openTabs[sc] || []).forEach((id) => tabs.push({ scope: sc, id })));
        const other = tabs.filter((x) => !(x.scope === vd.scope && String(x.id) === String(vd.id))).pop();
        if (other) {
            ctx.ui.cmpLeftDoc = { scope: other.scope, id: other.id, at: cmpPlace(ctx) };
            ld = cmpLeftDoc(ctx);
        }
    }
    if (ld)
        ensureDocPages(ld, repaint);
    const dSt = d ? (VS.docs[d.id] || (VS.docs[d.id] = { page: 1, rot: 0, scroll: 0 })) : null;
    const cat = photoCat(ctx);
    const shared = viewerLand(ctx);
    const onLand = shared && oi === shared.land;
    const allGroups = photoGroups(oi).filter((g) => !onLand || g.cat === LAND_PHOTO_CAT);
    const groups = cat ? allGroups.filter((g) => g.cat === cat) : allGroups;
    const pages = groups.reduce((a, g) => a.concat(g.items), []);
    const allPages = onLand ? pages : photoPages(oi);
    const pSt = oi ? (VS.photos[oi.id] || (VS.photos[oi.id] = { page: 1, rot: 0, scroll: 0 })) : null;
    const curPhoto = pages[pSt ? Math.min(pSt.page, pages.length) - 1 : 0];
    const zSt = mode === 'photo' ? pSt : dSt;
    if (zSt)
        VS.zoom = zSt.zoom != null ? zSt.zoom : (zSt.zoom = DEFAULT_ZOOM);
    return { mode, inOi, oi, shared, onLand, scopes, vd, d, dSt, pages, allPages, groups, allGroups, cat, pSt, curPhoto, cmpCat: ctx.ui.cmpCat || null, ld };
}
function pickItems(ctx, vctx) {
    const rec = ctx.rec || {};
    const out = [];
    const seen = new Set();
    const order = (type) => { const i = DOC_TYPES.indexOf(type); return i < 0 ? 999 : i; };
    const add = (sc, d, section, sectionLabel) => {
        const key = `${sc}|${d.id}`;
        if (seen.has(key))
            return;
        seen.add(key);
        const current = !!(vctx.vd && vctx.vd.scope === sc && String(vctx.vd.id) === String(d.id));
        const rows = current ? docFileRows(d, true).rows : [];
        out.push({
            key, name: d.name, type: d.type, date: d.date, file: d.file, tone: docTone(d.kindId, d.type), archived: !!d.archived,
            pages: (d.pages || []).length || (d.file && d.file.pageCount) || 0,
            section, sectionLabel,
            open: (VS.openTabs[sc] || []).some((x) => String(x) === String(d.id)),
            current, files: rows.length > 1 ? rows : [],
            editable: sc !== COD_SCOPE && !d.archived && !isCardReadOnly(rec) && canAttachTo(d) && canEditDocument(d, rec),
        });
    };
    const card = [];
    (rec.docs || []).forEach((d) => card.push(['oc', d]));
    card.sort((a, b) => order(a[1].type) - order(b[1].type)).forEach(([sc, d]) => add(sc, d, 'card', translate('viewer.pick.card')));
    (rec.oi || []).forEach((oi) => [...(oi.docs || [])].sort((a, b) => order(a.type) - order(b.type))
        .forEach((d) => add(oi.id, d, `lit-${oi.id}`, oi.letter ? `${translate('cards.ui.unitShort')} ${oi.letter}` : (oi.name || 'ОИ'))));
    codDocsOf(rec).forEach((d) => add(COD_SCOPE, d, 'cod', scopeLabelOf(ctx, COD_SCOPE)));
    return out;
}
function photoPick(ctx, vctx) {
    const unit = translate('cards.ui.unitShort');
    const label = (oi) => (oi.letter ? `${unit} ${oi.letter}` : (oi.name || 'ОИ'));
    const cur = vctx.curPhoto && vctx.oi ? { oiId: String(vctx.oi.id), cat: vctx.curPhoto.cat, i: vctx.curPhoto.i } : null;
    const list = vctx.shared ? [ctx.oi, vctx.shared.land]
        : (ctx.rec.oi || []).filter((oi) => !vctx.inOi || !vctx.oi || oi === vctx.oi || ctx.cardPhotos);
    const owners = list.map((oi) => ({
        id: String(oi.id), label: label(oi),
        cats: photoCatGroups(oi, PHOTO_CAT, translate('cards.phone.noCategory'))
            .filter((g) => oi !== vctx.shared?.land || g.cat === LAND_PHOTO_CAT).map((g) => ({
            cat: g.cat,
            items: g.items.map((x) => ({ i: x.i, file: x.file, on: !!cur && cur.oiId === String(oi.id) && cur.cat === g.cat && cur.i === x.i })),
        })),
    })).filter((o) => o.cats.length);
    const current = cur ? {
        ...cur, file: (((vctx.oi.photoFiles || {})[cur.cat]) || [])[cur.i] || null,
        owner: owners.length > 1 ? label(vctx.oi) : '', n: vctx.pSt ? vctx.pSt.page : 1, total: vctx.pages.length,
    } : null;
    return photoPickerHTML({ owners, current, movable: !!ctx.cardPhotos });
}
export function viewerHTML(ctx) {
    if (!ctx.ui.viewer)
        return '';
    const vctx = buildViewerContext(ctx);
    const burger = `<button class="vburger ${ctx.ui.viewerSidebar ? 'on' : ''}" data-vsb-toggle title="${translate('cards.chooseDocumentPhoto')}"><span></span><span></span><span></span></button>`;
    let parts;
    if (vctx.mode === 'photo')
        parts = renderPhotoMode(ctx, vctx);
    else if (vctx.mode === 'doc')
        parts = renderDocMode(ctx, vctx);
    else
        parts = renderCompareMode(ctx, vctx);
    const modeBar = `<div class="vmode">
    ${burger}
    ${vctx.inOi ? `<button class="vmode-btn ${vctx.mode === 'photo' ? 'active' : ''}" data-vmode="photo">${translate('cards.ui.photosTitle')} · ${vctx.shared?.total ?? (vctx.allPages || vctx.pages).length}</button>` : ''}
    ${vctx.inOi || ctx.view === 'oc' ? `<button class="vmode-btn ${vctx.mode === 'doc' ? 'active' : ''}" data-vmode="doc">${translate('cards.documents')}</button>
    <button class="vmode-btn ${vctx.mode === 'compare' ? 'active' : ''}" data-vmode="compare">${translate('cards.comparison')}</button>` : ''}
    <span class="vtitle">${parts.title || ''}</span>
    ${chromeButtonHTML()}
    <button class="tool-btn vclose" data-vclose title="${translate('cards.closeViewer')}" aria-label="${translate('cards.closeViewer')}">×</button>
  </div>`;
    const subject = viewerSubject({ mode: vctx.mode, doc: vctx.mode === 'compare' ? null : vctx.vd, oiId: vctx.oi && vctx.oi.id, cat: vctx.cat });
    const picker = vctx.mode === 'photo' ? photoPick(ctx, vctx) : docPickerHTML({
        items: pickItems(ctx, vctx), canAdd: !isCardReadOnly(ctx.rec) && canAttachToCard(ctx.rec), compare: vctx.mode === 'compare',
    });
    return `<div class="viewer" tabindex="-1" data-chrome="${viewerChrome()}" data-vsubject="${subject.replace(/"/g, '&quot;')}"><div class="vhead">${picker}${modeBar}${parts.tabsBar || ''}${parts.toolbar}</div>${parts.body}${viewerSidebarHTML(ctx, vctx.mode)}</div>`;
}
export function docsCount(rec) {
    if (!rec)
        return 0;
    const own = (rec.docs || []).length;
    return (rec.oi || []).reduce((n, o) => n + (o.docs || []).length, own);
}
function viewerTabHTML(count = 0, label = 'Документы') {
    const tip = label === 'Документы' ? translate('cards.assessmentDocuments') : translate('cards.assessmentPhotos');
    return `<button class="vopen-tab" data-vopen title="${tip}" aria-label="${tip}"><span class="vopen-label">${label === 'Документы' ? translate('cards.documents') : label === 'Фото' ? translate('cards.photo') : label}</span>${count ? `<span class="vopen-count">${count}</span>` : ''}</button>`;
}
const VSPLIT_HTML = `<div class="vsplit" data-vsplit title="${translate('cards.resizeHint')}"></div>`;
export function splitWrap(viewerInner, growInner, count = 0, label = 'Документы') {
    const marks = `data-vcount="${count}" data-vlabel="${label}"`;
    if (!viewerInner) {
        return `<div class="split split-closed" style="--vw:0%" ${marks}>
      ${viewerTabHTML(count, label)}
      <div class="grow">${growInner}</div>
    </div>`;
    }
    return `<div class="split" ${marks}>${viewerInner}${VSPLIT_HTML}<div class="grow">${growInner}</div></div>`;
}
export function keepViewerPages(root, change) {
    const cur = root.querySelector('.split > .viewer:not([data-leaving])');
    const scrolls = cur ? scrollsOf(cur) : [];
    const width = cur?.parentElement.style.getPropertyValue('--vw');
    const height = cur?.style.getPropertyValue('--viewer-h');
    change();
    const next = root.querySelector('.split > .viewer:not([data-leaving])');
    if (!next || cur === next)
        return;
    if (width)
        next.parentElement.style.setProperty('--vw', width);
    if (cur && built.get(cur) === fingerprint(next)) {
        const focused = cur.contains(document.activeElement);
        next.replaceWith(cur);
        scrolls.forEach(([el, top, left]) => { el.scrollTop = top; el.scrollLeft = left; });
        kept.add(cur);
        if (focused)
            cur.focus({ preventScroll: true });
        return;
    }
    remember(next);
    if (!cur)
        return;
    if (height)
        next.style.setProperty('--viewer-h', height);
    prepareCardViewer(next);
    carryPaintedPages(cur, next);
    moveBusy(cur, next);
    continueContent(cur, next);
    restoreScrolls(scrolls, next);
}
function restoreScrolls(scrolls, next) {
    const pairs = scrolls.map(([, top, left, pick]) => [pick(next), top, left]).filter(([el]) => el);
    const apply = () => pairs.forEach(([el, top, left]) => { el.scrollTop = top; el.scrollLeft = left; });
    apply();
    requestAnimationFrame(apply);
}
const built = new WeakMap();
const fingerprint = (el) => el.outerHTML
    .replace(/([?&]t=)[^"&\s]*/g, '$1')
    .replace(/class="vpdf-prog[^"]*"/g, 'class="vpdf-prog"');
function remember(el) { if (el)
    built.set(el, fingerprint(el)); }
const kept = new WeakSet();
export function keptViewer(el) {
    if (!el || !kept.has(el))
        return false;
    kept.delete(el);
    return true;
}
function scrollsOf(root) {
    return [root, ...root.querySelectorAll('*')]
        .filter((el) => el.scrollTop || el.scrollLeft)
        .map((el) => {
        const like = (box) => [box, ...box.querySelectorAll(el.tagName)].filter((x) => x.tagName === el.tagName && x.className === el.className);
        const at = like(root).indexOf(el);
        return [el, el.scrollTop, el.scrollLeft, (next) => like(next)[at] || null];
    });
}
function carryPaintedPages(oldRoot, newRoot) {
    const keyOf = (c) => {
        const url = c.dataset.pdfUrl || '';
        const path = url.includes('?') ? url.slice(0, url.indexOf('?')) : url;
        const side = (c.closest('[data-cmp-ribbon]') || { dataset: {} }).dataset.cmpRibbon || '';
        return `${path}|${c.dataset.pdfSrc}|${c.dataset.pdfThumb || ''}|${side}`;
    };
    const done = new Map();
    oldRoot.querySelectorAll('canvas[data-painted]').forEach((c) => {
        done.set(keyOf(c), c);
    });
    if (!done.size)
        return;
    newRoot.querySelectorAll('canvas[data-pdf-url]').forEach((fresh) => {
        const key = keyOf(fresh);
        const ready = done.get(key);
        if (!ready || ready === fresh)
            return;
        ready.className = fresh.className;
        ready.classList.add('ready');
        ready.style.cssText = fresh.style.cssText;
        Object.entries(fresh.dataset).forEach(([k, v]) => { ready.dataset[k] = v; });
        fresh.replaceWith(ready);
        done.delete(key);
    });
}
function keepSidebar(cur, next) {
    const was = cur.querySelector(':scope > [data-vsb]');
    if (!was)
        return null;
    const fresh = next.querySelector(':scope > [data-vsb]');
    if (!fresh) {
        next.appendChild(was);
        return () => sidebarOut(next, was);
    }
    if (was.hasAttribute('data-vsb-leaving'))
        return null;
    const body = was.querySelector('.vsb-body');
    const top = body ? body.scrollTop : 0;
    was.innerHTML = fresh.innerHTML;
    [...fresh.attributes].forEach((x) => was.setAttribute(x.name, x.value));
    fresh.replaceWith(was);
    return () => {
        const nb = was.querySelector('.vsb-body');
        if (nb)
            nb.scrollTop = top;
    };
}
const closed = new WeakMap();
export function repaintViewer(ctx, bind) {
    const split = ctx.scope.$('.split');
    if (!split)
        return false;
    const grow = split.querySelector(':scope > .grow');
    if (!grow)
        return false;
    const leaving = split.querySelector(':scope > .viewer[data-leaving]');
    const cur = split.querySelector(':scope > .viewer:not([data-leaving])');
    const want = ctx.ui.viewer ? viewerHTML(ctx) : null;
    if (!want && !cur)
        return false;
    const snap = want && cur ? null : measure(grow);
    const column = split.closest('.content');
    let from = null;
    let carry = null;
    if (want && cur) {
        const box = document.createElement('div');
        box.innerHTML = want;
        const next = box.firstElementChild;
        if (next) {
            remember(next);
            const focused = cur.contains(document.activeElement);
            carryPaintedPages(cur, next);
            const modeOf = (v) => String(v || '').split(':')[0];
            const was = modeOf(cur.dataset.vsubject), now = modeOf(next.dataset.vsubject);
            const modeSwitch = was !== now && ['doc', 'compare'].includes(was) && ['doc', 'compare'].includes(now);
            if (!modeSwitch && subjectChanged(cur.dataset.vsubject, next.dataset.vsubject))
                carry = takeContent(cur);
            const sidebar = keepSidebar(cur, next);
            cur.replaceWith(next);
            moveBusy(cur, next);
            if (!carry)
                continueContent(cur, next);
            if (sidebar)
                sidebar();
            if (modeSwitch)
                modeMotion(next, now);
            if (focused)
                next.focus({ preventScroll: true });
        }
        else {
            cur.outerHTML = want;
        }
    }
    else if (want) {
        if (leaving) {
            const t = new DOMMatrixReadOnly(getComputedStyle(leaving).transform);
            from = t.m41;
            halt(leaving);
            leaving.remove();
        }
        const tab = split.querySelector(':scope > .vopen-tab');
        if (tab)
            tab.remove();
        split.classList.remove('split-closed');
        split.style.removeProperty('--vw');
        grow.insertAdjacentHTML('beforebegin', want + VSPLIT_HTML);
        const was = closed.get(split);
        closed.delete(split);
        const fresh = split.querySelector(':scope > .viewer:not([data-leaving])');
        remember(fresh);
        if (was && fresh)
            carryPaintedPages(was, fresh);
    }
    else {
        const wasFull = getComputedStyle(grow).display === 'none';
        cur.getAnimations().forEach((a) => a.cancel());
        const r = cur.getBoundingClientRect();
        const s = split.getBoundingClientRect();
        Object.assign(cur.style, {
            position: 'absolute', left: (r.left - s.left) + 'px', top: (r.top - s.top) + 'px',
            width: r.width + 'px', height: r.height + 'px', minWidth: '0', minHeight: '0', margin: '0',
            zIndex: '1', pointerEvents: 'none',
        });
        cur.dataset.leaving = '';
        const sp = split.querySelector(':scope > .vsplit');
        if (sp)
            sp.remove();
        split.classList.add('split-closed');
        split.style.setProperty('--vw', '0%');
        grow.insertAdjacentHTML('beforebegin', viewerTabHTML(+split.dataset.vcount || 0, split.dataset.vlabel || 'Документы'));
        closed.set(split, cur);
        slideOut(cur, -1, () => cur.remove());
        if (wasFull)
            slideIn(grow, 1);
    }
    const shown = split.querySelector(':scope > .viewer:not([data-leaving])');
    decodeOffFrame(shown);
    bind();
    if (want) {
        applySplitForMode(ctx);
        ctx.scope.syncStickyHead?.();
    }
    if (carry)
        glideContent(shown, carry);
    if (snap) {
        glideFrom(snap, { clip: [column] });
        if (want && slideIn(shown, -1, { from }))
            markBusy(shown, panelSpring().duration);
    }
    return true;
}
function sharedVW(ctx) {
    const v = ctx.ui.splitVW || {};
    return v.all ?? v.doc ?? v.photo ?? v.compare ?? null;
}
function applySplitForMode(ctx) {
    const split = ctx.scope.$('.split');
    if (!split)
        return;
    const vw = sharedVW(ctx);
    if (vw == null)
        split.style.removeProperty('--vw');
    else
        split.style.setProperty('--vw', vw + '%');
}
export function bindSplitPanes(ctx) {
    ctx.scope.$$('[data-vsplit]').forEach((sp) => {
        bindSplitHandle(sp, () => {
            const split = sp.parentElement;
            const rect = split.getBoundingClientRect();
            return {
                split,
                width: rect.width,
                from: rect.left,
                min: rect.width * 0.25,
                max: Math.min(rect.width * 0.7, rect.width - 620),
            };
        }, (px, m) => {
            const vw = (px / m.width) * 100;
            m.split.style.setProperty('--vw', vw + '%');
            ctx.ui.splitVW = ctx.ui.splitVW || {};
            ctx.ui.splitVW.all = vw;
            saveLayout('viewer.split', ctx.ui.splitVW);
        });
    });
    applySplitForMode(ctx);
}
