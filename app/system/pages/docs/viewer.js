import { holdScroll } from '../../kernel/holdScroll.js';
import { bindHandPan, toggleHand, handOn, HAND_ICON } from '../../kernel/handPan.js';
import { mediaIcons } from '../../kernel/mediaIcons.js';
import { saveUrl } from '../../kernel/download.js';
import { t as translateText, pageText } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { ensureFilePages } from '../../kernel/fileUpload.js';
import { paintPdfCanvases, resolvePdfMeta, releasePdf, pdfProgressHTML } from '../../kernel/pdfRender.js';
import { officeHostHTML, officeFormatOf, docxPageHTML, resolveDocxMeta, officeSearchHTML } from '../../kernel/officeView.js';
import { bindPanZoom, wheelTo, clampZoom, zoomAtPoint, zoomStep, showZoom, bindZoomField } from '../../kernel/gesture.js';
import { bindSwipePager } from '../../kernel/swipePager.js';
import { thumbUrl } from '../../kernel/photoSize.js';
import { docsFilePicker, pillifyDocs } from '../../kernel/viewerChrome.js';
import { openReader, viewSpot, fileActionsHTML } from '../../kernel/viewerTab.js';
import { scrollToSpot } from '../../kernel/viewerState.js';
const fileState = Object.create(null);
function stFor(f) {
    return fileState[f.id] || (fileState[f.id] = { page: 1, rot: 0, scroll: 0, scrollX: 0, zoom: 100 });
}
function failBoxHTML() {
    return `<div class="vpage-fail" data-vfail hidden>
    <b>${pageText('pages.could.not.open.file')}</b>
    <span>${pageText('pages.the.file.could.not.be.retrieved.the.link.may.have.expired.or.the.file.may.be.una')}</span>
    <button class="btn btn-ghost btn-sm" data-vretry>${pageText('pages.retry')}</button>
  </div>`;
}
function pdfPageHTML(f, page) {
    const ratio = (f.pageAspects || [])[page.src - 1] || f.aspect;
    const aspect = ratio ? `aspect-ratio:1 / ${ratio};` : '';
    return `<canvas class="vpdf-canvas" style="${aspect}"
    data-pdf-src="${page.src}" data-pdf-url="${f.dataUrl}" aria-label="${esc(f.name)} ${pageText('pages.page')} ${page.src}"></canvas>
    <div class="vpdf-load"><div class="sk-h"></div>${[100, 92, 96, 85].map((w) => `<div class="sk-line" style="width:${w}%"></div>`).join('')}
      ${pdfProgressHTML(f.dataUrl)}</div>
    ${failBoxHTML()}`;
}
function imagePageHTML(f) {
    return `<img class="vimg" data-vimg src="${f.dataUrl}" alt="${esc(f.name)}">${failBoxHTML()}`;
}
function otherPageHTML(f) {
    const office = officeHostHTML(f);
    if (office)
        return office;
    return `<div class="vempty-box">${pageText('pages.preview.is.unavailable.for.this.file.type')}${esc(f.mime || translateText('pages.unknown.format'))}).</div>
<a class="btn btn-primary btn-sm" href="${saveUrl(f.dataUrl)}" download="${esc(f.name)}" style="margin-top:8px;display:inline-block">${pageText('pages.download.2')}${esc(f.name)}»</a>`;
}
function pageHTML(f, n) {
    const page = f.pages[n - 1];
    if (!page)
        return '';
    if (page.kind === 'pdf')
        return pdfPageHTML(f, page);
    if (page.kind === 'docx')
        return docxPageHTML(f, page.src);
    if (page.kind === 'image')
        return imagePageHTML(f);
    return otherPageHTML(f);
}
function fileTabsHTML(files, f) {
    return files.length > 1 ? `<div class="vtabs">
    ${files.map((x) => `<button class="vtab ${x.id === f.id ? 'active' : ''}" data-vftab="${esc(x.id)}" data-vfmime="${esc(x.mime || '')}">${esc(x.name)}</button>`).join('')}
  </div>` : '';
}
export function refreshFileTabs(viewer, files, file) {
    const tabs = document.createElement('template');
    tabs.innerHTML = fileTabsHTML(files, file);
    const picker = viewer.querySelector('.vp-doc');
    if (picker) {
        picker.replaceWith(docsFilePicker(file.name, file.mime, [...tabs.content.querySelectorAll('[data-vftab]')]));
    }
    else {
        viewer.querySelector('.vtabs')?.remove();
        viewer.querySelector('.vdoc-heading')?.after(tabs.content);
    }
}
export function viewerHTML(doc, activeFileId, state, { fullscreenLabel, allowReader = true } = {}) {
    const files = doc.files || [];
    if (!files.length)
        return '';
    const f = files.find((x) => x.id === activeFileId) || files[0];
    ensureFilePages(f);
    const st = state || stFor(f);
    st.page = Math.min(Math.max(1, st.page), f.pages.length);
    const tabsBar = fileTabsHTML(files, f);
    const fmt = officeFormatOf(f);
    const office = !!fmt && fmt !== 'docx';
    const toolbar = `<div class="vtoolbar">
    ${office ? '' : `<div class="tool-group"><button class="tool-btn" data-vprev ${st.page <= 1 ? 'disabled' : ''} title="${esc(translateText('media.previous'))}" aria-label="${esc(translateText('media.previous'))}">${mediaIcons.prev}</button>
      <input class="page-input" inputmode="numeric" aria-label="${esc(translateText('pages.page'))}" data-vpage value="${st.page}"><span class="muted">/ ${f.pages.length}</span>
      <button class="tool-btn" data-vnext title="${esc(translateText('media.next'))}" aria-label="${esc(translateText('media.next'))}" ${st.page >= f.pages.length ? 'disabled' : ''}>${mediaIcons.next}</button></div>`}
    ${fmt ? '' : `<div class="tool-group"><button class="tool-btn" data-vrot title="${esc(translateText('media.rotate'))}" aria-label="${esc(translateText('media.rotate'))}">${mediaIcons.rotate}</button></div>`}
    <div class="tool-group">${office ? '' : `<button class="tool-btn" data-vfit title="${esc(translateText('mobile.viewer.fit'))}" aria-label="${esc(translateText('mobile.viewer.fit'))}">${mediaIcons.fit}</button>`}<button class="tool-btn" data-vzoom- title="${esc(translateText('media.zoomOut'))}" aria-label="${esc(translateText('media.zoomOut'))}">${mediaIcons.minus}</button><input class="zoom-label" data-zoomlabel inputmode="decimal" aria-label="${esc(translateText('media.zoom'))}" title="${esc(translateText('media.zoom'))}" value="${Math.round(st.zoom)}%"><button class="tool-btn" data-vzoom+ title="${esc(translateText('media.zoomIn'))}" aria-label="${esc(translateText('media.zoomIn'))}">${mediaIcons.plus}</button>
      <button class="tool-btn ${handOn() ? 'active' : ''}" data-vhand aria-pressed="${handOn()}" title="${esc(translateText('media.hand'))}" aria-label="${esc(translateText('media.hand'))}">${HAND_ICON}</button></div>
    ${officeSearchHTML(f)}
    ${office ? '' : `<button class="tool-btn mreader-pages" data-reader-pages aria-label="${esc(translateText('pages.page'))}" aria-expanded="false">▦</button>`}
  </div>`;
    const body = `<div class="vbody">${office ? '' : `<div class="vrail"><div class="vrail-list">
    ${f.pages.map((p, i) => `<div class="vthumb doc ${p.kind === 'pdf' || p.kind === 'docx' || (p.kind === 'image' && f.dataUrl) ? 'real' : ''} ${i + 1 === st.page ? 'active' : ''}"
      data-vthumb="${i + 1}" title="Страница ${i + 1}">
      ${p.kind === 'pdf' ? `<canvas class="vthumb-canvas" data-pdf-src="${p.src}" data-pdf-url="${f.dataUrl}" data-pdf-thumb="128"></canvas>` : p.kind === 'docx' ? docxPageHTML(f, p.src, 112)
        : p.kind === 'image' && f.dataUrl ? `<img class="vthumb-canvas ready" src="${esc(thumbUrl(f.dataUrl))}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}
      <span class="vthumb-num">${i + 1}</span></div>`).join('')}
    </div></div>`}
    <div class="vstage" data-vstage><div class="vribbon" data-vribbon style="--vzoom:${st.zoom / 100}">
      ${f.pages.map((p, i) => `<div class="vpage-wrap" data-vpageblk="${i + 1}"><div class="vpage" data-vpageinner style="transform:rotate(${st.rot}deg)">${pageHTML(f, i + 1)}</div></div>`).join('')}
    </div></div></div>`;
    const action = fullscreenLabel || translateText('pages.back.to.documents.2');
    return `<div class="viewer" tabindex="-1"><div class="vdoc-heading"><span class="vtitle" title="${esc(f.name)}" data-vfmime="${esc(f.mime || '')}">${esc(f.name)}</span>${fileActionsHTML(f, allowReader)}<button class="tool-btn vclose" data-vdoc-close title="${esc(action)}" aria-label="${esc(action)}">${fullscreenLabel ? mediaIcons.expand : '×'}</button></div>${tabsBar}${toolbar}${body}</div>`;
}
const pendingPages = new WeakMap();
function loadPages(file) {
    if (pendingPages.has(file))
        return pendingPages.get(file);
    if (file.pageCount || !file.dataUrl)
        return;
    const resolve = file.kind === 'pdf' ? resolvePdfMeta
        : officeFormatOf(file) === 'docx' ? resolveDocxMeta : null;
    if (!resolve)
        return;
    const pending = resolve(file).then((known) => {
        if (known)
            file.pages = null;
        return known;
    }).finally(() => pendingPages.delete(file));
    pendingPages.set(file, pending);
    return pending;
}
export function bindViewer(scope, { doc, getDoc, activeFileId, onFileChange, onReady, swipe, state, spot, onClose, onFullscreen }) {
    const viewer = scope.$('.viewer');
    if (viewer && state && document.body.dataset.page === 'docs' && window.matchMedia?.('(min-width: 768px)').matches)
        pillifyDocs(viewer);
    const close = scope.$('[data-vdoc-close]');
    if (close) {
        close.onclick = onFullscreen || onClose || (() => scope.$('[data-reader-back]')?.click());
        if (onClose) {
            close.title = translateText('viewer.pick.close');
            close.setAttribute('aria-label', close.title);
        }
    }
    const pagesButton = scope.$('[data-reader-pages]');
    if (pagesButton)
        pagesButton.onclick = () => {
            const open = pagesButton.closest('.viewer').classList.toggle('reader-pages-open');
            pagesButton.setAttribute('aria-expanded', String(open));
        };
    const files = doc.files || [];
    const f = files.find((x) => x.id === activeFileId) || files[0];
    if (!f)
        return;
    loadPages(f)?.then((known) => {
        if (known && viewer && scope.$('.viewer') === viewer)
            onReady?.();
    });
    const st = state || stFor(f);
    let explicitPage = !!spot;
    const stage = scope.$('[data-vstage]');
    const pop = scope.$('[data-view-window]');
    if (pop)
        pop.onclick = () => openReader(pop, f, f.pages, viewSpot(stage, st.page), st.zoom, st.rot, { doc: getDoc ? getDoc() : doc });
    function updateToolbar() {
        const inp = scope.$('[data-vpage]');
        if (inp)
            inp.value = st.page;
        if (pagesButton && pagesButton.closest('.mshell')) {
            pagesButton.textContent = `${st.page} / ${f.pages.length}`;
            pagesButton.setAttribute('aria-label', `${translateText('mobile.viewer.pages')} ${pagesButton.textContent}`);
        }
        scope.$$('[data-vthumb]').forEach((t) => t.classList.toggle('active', +t.dataset.vthumb === st.page));
        const vpr = scope.$('[data-vprev]');
        if (vpr)
            vpr.disabled = st.page <= 1;
        const vn = scope.$('[data-vnext]');
        if (vn)
            vn.disabled = st.page >= f.pages.length;
    }
    function go(n) {
        explicitPage = true;
        st.page = Math.min(f.pages.length, Math.max(1, n));
        updateToolbar();
        const blk = scope.$(`[data-vpageblk="${st.page}"]`);
        const vs = scope.$('[data-vstage]');
        if (blk && vs) {
            const r = blk.getBoundingClientRect();
            const s = vs.getBoundingClientRect();
            const inset = vs.closest('.reader-window') && vs.closest('.pills') ? 56 : 10;
            vs.scrollTo({ top: vs.scrollTop + (r.top - s.top) - inset, behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
        }
    }
    const vp = scope.$('[data-vpage]');
    if (vp) {
        vp.onchange = () => go(Math.floor(+vp.value) || 1);
        vp.onkeydown = (e) => { if (e.key === 'Enter')
            vp.blur(); };
    }
    const vpr = scope.$('[data-vprev]');
    if (vpr)
        vpr.onclick = () => go(st.page - 1);
    const vn = scope.$('[data-vnext]');
    if (vn)
        vn.onclick = () => go(st.page + 1);
    function applyRotation() {
        const swapped = st.rot % 180 !== 0;
        scope.$$('[data-vpageblk]').forEach((blk) => {
            const inner = blk.querySelector('[data-vpageinner]');
            if (!inner)
                return;
            inner.style.transform = `rotate(${st.rot}deg)`;
            blk.style.height = swapped ? inner.offsetWidth + 'px' : '';
        });
    }
    const vr = scope.$('[data-vrot]');
    if (vr)
        vr.onclick = () => {
            st.rot = (st.rot + 90) % 360;
            applyRotation();
        };
    let paintTimer = 0;
    const paintNow = () => {
        clearTimeout(paintTimer);
        if (viewer && scope.$('.viewer') === viewer)
            paintPdfCanvases(viewer.querySelector('[data-vribbon]') || viewer, st.zoom);
    };
    const paintSoon = () => {
        clearTimeout(paintTimer);
        paintTimer = setTimeout(paintNow, 150);
    };
    function setZoom(z, point, live = false) {
        explicitPage = true;
        zoomAtPoint(scope.$('[data-vstage]'), () => {
            st.zoom = clampZoom(z);
            const r = scope.$('[data-vribbon]');
            if (r)
                r.style.setProperty('--vzoom', String(st.zoom / 100));
            showZoom(scope.$('[data-zoomlabel]'), st.zoom);
            if (st.rot % 180)
                applyRotation();
        }, point, scope.$(`[data-vpageblk="${st.page}"]`));
        if (live)
            paintSoon();
        else
            paintNow();
    }
    const fit = scope.$('[data-vfit]');
    if (fit)
        fit.onclick = () => setZoom(100);
    const hand = scope.$('[data-vhand]');
    if (hand)
        hand.onclick = () => toggleHand();
    const zm = scope.$('[data-vzoom-]');
    if (zm)
        zm.onclick = () => setZoom(zoomStep(st.zoom, -1));
    const zp = scope.$('[data-vzoom\\+]');
    if (zp)
        zp.onclick = () => setZoom(zoomStep(st.zoom, 1));
    bindZoomField(scope.$('[data-zoomlabel]'), () => st.zoom, (z) => setZoom(z));
    scope.$$('[data-vthumb]').forEach((t) => t.onclick = () => { go(+t.dataset.vthumb); t.closest('.viewer')?.classList.remove('reader-pages-open'); pagesButton?.setAttribute('aria-expanded', 'false'); });
    viewer?.addEventListener('click', (e) => {
        const button = e.target.closest('[data-vftab]');
        if (button && button.dataset.vftab !== f.id)
            onFileChange?.(button.dataset.vftab);
    });
    const showFail = (el) => {
        const box = el.closest('.vpage') && el.closest('.vpage').querySelector('[data-vfail]');
        if (!box)
            return;
        if (el.matches('[data-vimg]') && scope.$('[data-reader-back]') && window.matchMedia?.('(max-width: 767px)').matches) {
            el.closest('.vpage').classList.add('missing-image');
            box.setAttribute('role', 'alert');
            box.querySelector('b').textContent = translateText('mobile.fileUnavailable');
            if (!box.querySelector('[data-error-back]')) {
                box.insertAdjacentHTML('beforeend', `<button type="button" class="btn btn-ghost" data-error-back>${pageText('pages.back.to.documents')}</button>`);
                box.querySelector('[data-error-back]').onclick = () => scope.$('[data-reader-back]').click();
            }
        }
        box.hidden = false;
    };
    scope.$$('[data-vimg]').forEach((img) => {
        img.onerror = () => showFail(img);
        if (img.complete && !img.naturalWidth)
            showFail(img);
    });
    scope.$$('[data-vretry]').forEach((b) => b.onclick = () => {
        const page = b.closest('.vpage');
        const box = b.closest('[data-vfail]');
        if (box)
            box.hidden = true;
        const img = page && page.querySelector('[data-vimg]');
        page?.classList.remove('missing-image');
        if (img) {
            const src = img.src;
            img.onerror = null;
            img.removeAttribute('src');
            img.onerror = () => showFail(img);
            img.src = src;
            return;
        }
        releasePdf(f.dataUrl);
        scope.$$('canvas[data-pdf-src]').forEach((c) => c.classList.remove('failed'));
        paintPdfCanvases(scope.root, st.zoom);
    });
    applyRotation();
    const vstageEl = scope.$('[data-vstage]');
    if (vstageEl) {
        vstageEl.addEventListener('pdfpagefail', (e) => showFail(e.target));
        if (spot) {
            placeSheet(vstageEl, spot);
            st.scroll = vstageEl.scrollTop;
            st.scrollX = vstageEl.scrollLeft;
        }
        const hold = holdScroll(vstageEl, st.scroll, undefined, st.scrollX);
        const manualScroll = (e) => { if (!(e.type === 'wheel' && e.ctrlKey))
            explicitPage = false; };
        for (const event of ['wheel', 'pointerdown', 'touchstart', 'keydown']) {
            vstageEl.addEventListener(event, manualScroll, { passive: true });
        }
        vstageEl.addEventListener('scroll', () => {
            if (f.kind === 'pdf')
                paintSoon();
            if (hold.restoring())
                return;
            st.scroll = vstageEl.scrollTop;
            st.scrollX = vstageEl.scrollLeft;
            if (explicitPage)
                return;
            const top = vstageEl.getBoundingClientRect().top;
            let cur = 1;
            const blocks = vstageEl.querySelectorAll('[data-vpageblk]');
            blocks.forEach((bl) => { if (bl.getBoundingClientRect().top - top <= 60)
                cur = +bl.dataset.vpageblk; });
            const atBottom = vstageEl.scrollTop + vstageEl.clientHeight >= vstageEl.scrollHeight - 2;
            if (atBottom && blocks.length)
                cur = +blocks[blocks.length - 1].dataset.vpageblk;
            if (cur !== st.page) {
                st.page = cur;
                updateToolbar();
            }
        });
        vstageEl.addEventListener('wheel', (e) => {
            if (!e.ctrlKey)
                return;
            e.preventDefault();
            setZoom(wheelTo(st.zoom, e), { x: e.clientX, y: e.clientY }, true);
        }, { passive: false });
        bindHandPan(vstageEl);
        bindPanZoom(vstageEl, {
            zoom: () => st.zoom,
            setZoom: (z, point) => setZoom(z, point, true),
            settle: paintNow,
        });
        if (swipe)
            bindSwipePager(vstageEl, { ...swipe, enabled: () => !officeFormatOf(f) && (!swipe.enabled || swipe.enabled()) });
    }
    paintPdfCanvases(scope.root, st.zoom);
}
export function placeSheet(stage, spot) {
    scrollToSpot(stage, 'data-vpageblk', spot);
    if (!spot.frac && stage.closest('.pills'))
        stage.scrollTop -= 56;
}
