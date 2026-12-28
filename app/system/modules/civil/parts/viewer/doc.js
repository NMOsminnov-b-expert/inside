import { viewTools } from '../../../../kernel/viewerTab.js';
import { mediaIcons } from '../../../../kernel/mediaIcons.js';
import { HAND_ICON, handOn } from '../../../../kernel/handPan.js';
import { saveUrl } from '../../../../kernel/download.js';
import { t as translate } from '../../../../localization/index.js';
import { railOff } from '../../data/store.js';
import { esc } from '../../../../kernel/dom.js';
import { archivedBadgeHTML } from '../../../../kernel/documentForm.js';
import { isCardReadOnly } from '../../../../kernel/cardReadOnly.js';
import { canAttachToCard } from '../../../../kernel/session.js';
import { pdfProgressHTML } from '../../../../kernel/pdfRender.js';
import { thumbUrl } from '../../../../kernel/photoSize.js';
import { officeHostHTML, officeFormatOf, docxPageHTML, officeSearchHTML } from '../../../../kernel/officeView.js';
import { docListFor, scopeLabelOf } from '../docs/model.js';
import { VS } from './state.js';
const ATTACH_ICON = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 11-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/></svg>';
export function canAttachTo(d) {
    return !!d && !d.archived && !d.readOnly && /^\d+$/.test(String(d.id));
}
const docTitle = (d) => `${esc(d.type)} · ${esc(d.name)}${d.archived ? ` ${archivedBadgeHTML()}` : ''}`;
const editBtnHTML = (d) => `<button class="tool-btn" data-vedit="${esc(d.id)}" title="${esc(translate('cards.editDocument'))}" aria-label="${esc(translate('cards.editDocument'))}">${mediaIcons.edit}</button><button class="tool-btn" data-vunlink="${esc(d.id)}" title="${esc(translate('cards.unlinkDocument'))}" aria-label="${esc(translate('cards.unlinkDocument'))}">${mediaIcons.unlink}</button>`;
const canEditIn = (d, rec) => canAttachTo(d) && canAttachToCard(rec);
const archiveBtnHTML = (d) => `<button class="tool-btn media-danger" data-varchive="${esc(d.id)}" title="${esc(translate('cards.archiveDocumentTooltip'))}" aria-label="${esc(translate('cards.archiveDocumentTooltip'))}">${mediaIcons.archive}</button>`;
function fileTabsHTML(d) {
    const files = d.files || [];
    if (files.length < 2)
        return '';
    const cur = d.fileIdx || 0;
    return `<div class="vtabs vfiles" role="tablist" aria-label="${esc(translate('attach.files.label'))}">
    ${files.map((f, i) => `<button class="vtab ${i === cur ? 'active' : ''}" role="tab" aria-selected="${i === cur}" data-vfile="${i}" title="${esc(f.name)}"><span class="vfile-name">${i + 1}. ${esc(f.name)}</span></button>`).join('')}
  </div>`;
}
function pdfPageHTML(d, page) {
    const ratio = (d.file.pageAspects || [])[page.src - 1] || d.file.aspect;
    const aspect = ratio ? `aspect-ratio:${1} / ${ratio};` : '';
    return `<canvas class="vpdf-canvas" style="${aspect}"
    data-pdf-src="${page.src}" data-pdf-url="${d.file.dataUrl}"
    data-pdf-doc="${esc(d.id)}" aria-label="${esc(d.name)} · ${translate('cards.ui.pageNoun')} ${page.src}"></canvas>
    <div class="vpdf-load"><div class="sk-h"></div>${[100, 92, 96, 85].map((w) => `<div class="sk-line" style="width:${w}%"></div>`).join('')}
      ${pdfProgressHTML(d.file.dataUrl)}</div>`;
}
function imagePageHTML(f) {
    return `<img class="vimg" src="${f.dataUrl}" alt="${esc(f.name)}">`;
}
function otherPageHTML(f) {
    const office = officeHostHTML(f);
    if (office)
        return office;
    return `<div class="vempty-box">${translate('cards.previewUnavailableType')} (${esc(f.mime || translate('cards.unknownFormat'))}).</div>
<a class="btn btn-primary btn-sm" href="${saveUrl(f.dataUrl)}" download="${esc(f.name)}" style="margin-top:8px;display:inline-block">${translate('cards.downloadLabel')} «${esc(f.name)}»</a>`;
}
export function docPageHTML(d, n) {
    const page = d.pages[n - 1];
    if (!page)
        return '';
    if (page.kind === 'pdf')
        return pdfPageHTML(d, page);
    if (page.kind === 'docx')
        return docxPageHTML(d.file, page.src);
    if (page.kind === 'image')
        return imagePageHTML(d.file);
    return otherPageHTML(d.file);
}
function docMenuHTML(ctx, list) {
    const byType = new Map();
    list.forEach((x) => {
        const key = x.t.type || 'Прочее';
        if (!byType.has(key))
            byType.set(key, []);
        byType.get(key).push(x);
    });
    return [...byType].map(([type, items]) => `<div class="dd-group">${esc(type)}</div>${items
        .map((x, i) => `<button data-vaddtab="${x.sc}|${x.t.id}">${items.length > 1 ? `${i + 1}. ` : ''}${esc(x.t.name)}<span class="dd-note">${scopeLabelOf(ctx, x.sc)}</span></button>`)
        .join('')}`).join('');
}
export function docTabsBarHTML(ctx, vctx) {
    const { scopes, vd, ld, mode } = vctx;
    const cardRo = isCardReadOnly(ctx.rec);
    const noAdd = cardRo || !canAttachToCard(ctx.rec);
    const addHTML = (html) => (noAdd ? '' : html);
    const all = [];
    scopes.forEach((sc) => {
        (VS.openTabs[sc] || []).forEach((id) => {
            const t = docListFor(ctx, sc).find((x) => x.id === id);
            if (t)
                all.push({ sc, t });
        });
    });
    const remaining = [];
    scopes.forEach((sc) => {
        docListFor(ctx, sc).forEach((t) => {
            if (!(VS.openTabs[sc] || []).includes(t.id))
                remaining.push({ sc, t });
        });
    });
    const addMenu = `${remaining.length ? `${docMenuHTML(ctx, remaining)}${addHTML('<div class="dd-group"></div>')}` : ''}${addHTML(`<button data-attach-default>${translate('cards.attachAnother')}</button>`)}`;
    const halfOf = (x) => {
        if (mode !== 'compare')
            return 0;
        if (ld && String(ld.id) === String(x.t.id))
            return 1;
        if (vd && vd.scope === x.sc && String(vd.id) === String(x.t.id))
            return 2;
        return 0;
    };
    return `<div class="vtabs" data-vtabs>
    ${all.map((x) => {
        const half = halfOf(x);
        const active = vd && vd.scope === x.sc && String(vd.id) === String(x.t.id);
        const tip = esc(x.t.name ? `${x.t.type} · ${x.t.name}` : x.t.type);
        return `<button class="vtab ${active && mode !== 'compare' ? 'active' : ''} ${half ? 'vtab-half' : ''}"
      draggable="true" data-vtab="${x.sc}|${x.t.id}" data-vtabdrag="${x.sc}|${x.t.id}"
      title="${tip} — ${esc(translate('cards.tabDragHint'))}">
      ${half ? `<span class="vtab-half-n">${half === 1 ? '\u2460' : '\u2461'}</span>` : ''}
      <span class="vtab-name">${scopeLabelOf(ctx, x.sc)} · ${esc(x.t.name || x.t.type)}</span>
      ${all.length > 1 ? `<span data-vtabclose="${x.sc}|${x.t.id}">×</span>` : ''}</button>`;
    }).join('')}
    ${addMenu ? `<div class="dd"><button class="btn btn-ghost btn-sm" data-dd-toggle style="margin:0 0 4px 4px">${translate('cards.documentPlus')}</button>
      <div class="dd-menu">${addMenu}</div></div>` : ''}
  </div>`;
}
export function renderDocMode(ctx, vctx) {
    const { scopes, d, dSt } = vctx;
    const cardRo = isCardReadOnly(ctx.rec);
    const noAdd = cardRo || !canAttachToCard(ctx.rec);
    const addHTML = (html) => (noAdd ? '' : html);
    const available = scopes.flatMap((sc) => docListFor(ctx, sc).map((t) => ({ sc, t })));
    if (!d) {
        const toolbar = '';
        if (!available.length) {
            return {
                title: '',
                toolbar,
                body: `<div class="vempty"><div class="vempty-box">${translate('cards.noAttachedDocuments')}</div>${addHTML(`<button class="btn btn-primary" data-attach-default>${translate('cards.attachFile')}</button><button class="btn btn-primary" data-link-existing>${translate('cards.linkExisting')}</button>`)}</div>`,
            };
        }
        return {
            title: '',
            toolbar,
            body: `<div class="vempty">
        <div class="vempty-box">${translate('cards.chooseDocument')}</div>
        <div class="dd">
          <button class="btn btn-primary btn-sm" data-dd-toggle>${translate('cards.openDocument')}</button>
          <div class="dd-menu">${docMenuHTML(ctx, available)}</div>
        </div>
        ${addHTML(`<button class="btn btn-ghost btn-sm" data-attach-default>${translate('cards.attachAnother')}</button>
        <button class="btn btn-ghost btn-sm" data-link-existing>${translate('cards.linkExisting')}</button>`)}
      </div>`,
        };
    }
    const tabsBar = `${docTabsBarHTML(ctx, vctx)}${fileTabsHTML(d)}`;
    const attachable = !noAdd && canAttachTo(d);
    const editable = !cardRo && canEditIn(d, ctx.rec);
    if (!d.pages.length) {
        return {
            title: docTitle(d),
            tabsBar,
            toolbar: editable ? `<div class="vtoolbar"><div class="tool-group right">${editBtnHTML(d)}${archiveBtnHTML(d)}</div></div>` : '',
            body: `<div class="vempty"><div class="vempty-box">${translate('cards.noFile')}</div>${d.archived || noAdd ? '' : `<button class="btn btn-primary" ${attachable ? 'data-attach-to-open' : 'data-attach-default'}>${translate('cards.attachFile')}</button>`}</div>`,
        };
    }
    const fmt = officeFormatOf(d.file);
    const office = !!fmt && fmt !== 'docx';
    const toolbar = `<div class="vtoolbar">
    ${office ? '' : `<div class="tool-group"><button class="tool-btn" data-vprev title="${esc(translate('media.previous'))}" aria-label="${esc(translate('media.previous'))}">${mediaIcons.prev}</button>
      <input class="page-input" data-vpage value="${dSt.page}"><span class="muted">/ ${d.pages.length}</span>
      <button class="tool-btn" data-vnext title="${esc(translate('media.next'))}" aria-label="${esc(translate('media.next'))}">${mediaIcons.next}</button></div>`}
    ${fmt ? '' : `<div class="tool-group"><button class="tool-btn" data-vrot title="${esc(translate('media.rotate'))}" aria-label="${esc(translate('media.rotate'))}">${mediaIcons.rotate}</button></div>`}
    <div class="tool-group">${office ? '' : `<button class="tool-btn" data-vfit title="${esc(translate('mobile.viewer.fit'))}" aria-label="${esc(translate('mobile.viewer.fit'))}">${mediaIcons.fit}</button>`}<button class="tool-btn" data-vzoom- title="${esc(translate('media.zoomOut'))}" aria-label="${esc(translate('media.zoomOut'))}">${mediaIcons.minus}</button><input class="zoom-label" data-zoomlabel inputmode="decimal" aria-label="${esc(translate('media.zoom'))}" title="${esc(translate('media.zoom'))}" value="${Math.round(VS.zoom)}%"><button class="tool-btn" data-vzoom+ title="${esc(translate('media.zoomIn'))}" aria-label="${esc(translate('media.zoomIn'))}">${mediaIcons.plus}</button>
      <button class="tool-btn ${handOn() ? 'active' : ''}" data-vhand aria-pressed="${handOn()}" title="${esc(translate('media.hand'))}" aria-label="${esc(translate('media.hand'))}">${HAND_ICON}</button></div>
    ${viewTools(d.file, d.pages)}
    ${officeSearchHTML(d.file)}
    ${d.file?.dataUrl ? `<div class="tool-group"><a class="tool-btn" href="${esc(saveUrl(d.file.dataUrl))}" download="${esc(d.file.name || d.name)}" aria-label="${esc(translate('pages.download'))}">${mediaIcons.download}</a></div>` : ''}
    ${editable
        ? `<div class="tool-group right">${editBtnHTML(d)}<button class="tool-btn" data-attach-to-open title="${esc(translate('attach.toOpen'))}" aria-label="${esc(translate('attach.toOpen'))}">${ATTACH_ICON}</button>${archiveBtnHTML(d)}</div>`
        : attachable
            ? `<div class="tool-group right"><button class="tool-btn" data-attach-to-open title="${esc(translate('attach.toOpen'))}" aria-label="${esc(translate('attach.toOpen'))}">${ATTACH_ICON}</button></div>`
            : ''}
  </div>`;
    const sel = ctx.ui.pageSel || [];
    const off = ctx.ui.railCollapsed === undefined ? railOff() : ctx.ui.railCollapsed === true;
    const body = `<div class="vbody">${office ? '' : `<div class="vrail ${off ? 'collapsed' : ''}">
    <div class="vrail-toggle" data-vrail-toggle title="${off ? translate('cards.showThumbnails') : translate('cards.hideThumbnails')}">${off ? '»' : translate('cards.thumbnailsBack')}</div>
    <div class="vrail-list" data-vrail-list>
    ${d.pages.map((p, i) => `<div class="vthumb doc ${p.kind === 'pdf' || p.kind === 'docx' || (p.kind === 'image' && d.file.dataUrl) ? 'real' : ''} ${i + 1 === dSt.page ? 'active' : ''} ${sel.includes(i + 1) ? 'sel' : ''}"
      data-vthumb="${i + 1}" draggable="true" title="${translate('cards.ui.pageTitle')} ${i + 1} — ${translate('cards.ui.pageReorderHint')}">
      ${p.kind === 'pdf' ? `<canvas class="vthumb-canvas" data-pdf-src="${p.src}" data-pdf-url="${d.file.dataUrl}" data-pdf-thumb="128"></canvas>` : p.kind === 'docx' ? docxPageHTML(d.file, p.src, 112)
        : p.kind === 'image' && d.file.dataUrl ? `<img class="vthumb-canvas ready" src="${esc(thumbUrl(d.file.dataUrl))}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}
      ${d.archived || d.readOnly || fmt ? '' : `<button class="vthumb-del" data-vdelpage="${i + 1}" aria-label="${translate('cards.delete')} ${translate('cards.ui.pageTitle')} ${i + 1}">×</button>`}<span class="vthumb-num">${i + 1}</span></div>`).join('')}
    </div></div>`}
    <div class="vstage" data-vstage><div class="vribbon" data-vribbon>
      ${d.pages.map((p, i) => `<div class="vpage-wrap" data-vpageblk="${i + 1}"><div class="vpage" data-vpageinner style="transform:rotate(${dSt.rot}deg)">${docPageHTML(d, i + 1)}</div></div>`).join('')}
    </div></div></div>`;
    return { title: docTitle(d), tabsBar, toolbar, body };
}
