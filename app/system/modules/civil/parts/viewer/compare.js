import { t as translate } from '../../../../localization/index.js';
import { esc } from '../../../../kernel/dom.js';
import { VS } from './state.js';
import { docPageHTML, docTabsBarHTML } from './doc.js';
import { docListFor, scopeLabelOf } from '../docs/model.js';
import { photoFileAt } from '../photos/model.js';
import { previewUrl } from '../../../../kernel/photoSize.js';
import { cmpSyncOn } from '../../../../kernel/viewerState.js';
const SYNC_ICON = '<svg viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 3v14m0 0-3-3m3 3 3-3M14 17V3m0 0-3 3m3-3 3 3"/></svg>';
export function renderCompareMode(ctx, vctx) {
    const { d, dSt, groups, ld } = vctx;
    const pSt = vctx.pSt || { page: 1, rot: 0 };
    const toolbar = '';
    const zoomCtl = (which) => `<div class="tool-group cmp-zoom">
    <button class="tool-btn" data-cmp-zoom="${which}|-" title="${esc(translate('media.zoomOut'))}" aria-label="${esc(translate('media.zoomOut'))}">−</button>
    <input class="zoom-label" data-cmp-zoomlabel="${which}" inputmode="decimal" aria-label="${esc(translate('media.zoom'))}" value="${Math.round(VS.cmpZoom[which])}%">
    <button class="tool-btn" data-cmp-zoom="${which}|+" title="${esc(translate('media.zoomIn'))}" aria-label="${esc(translate('media.zoomIn'))}">+</button>
  </div>`;
    const shownGroups = vctx.cmpCat ? groups.filter((g) => g.cat === vctx.cmpCat) : groups;
    let gi = 0;
    const photoRibbon = shownGroups.map((g) => {
        const inner = g.items.map((it) => {
            gi++;
            const f = photoFileAt(vctx.oi, it.cat, it.i);
            return `<div class="vpage-wrap" data-cmp-phblk="${gi}"><div class="vpage photo-page">
        ${f ? `<img class="vimg" src="${previewUrl(f.dataUrl)}" data-original="${f.dataUrl}" loading="lazy" decoding="async" alt="${esc(f.name)}">`
                : `<div class="photo-fill">${esc(it.cat)} · ${translate('cards.ui.photoNoun')} ${it.i + 1}</div>`}</div></div>`;
        }).join('');
        return `<div class="vgroup-h">${esc(g.cat)} · ${g.items.length}</div>${inner}`;
    }).join('') || `<div class="vpage photo-page"><div class="photo-fill">${vctx.oi ? translate('cards.noPhotosLoaded') : translate('cards.cmpPickLeft')}</div></div>`;
    const ribbonOf = (doc, blkAttr) => (doc.pages.length
        ? doc.pages.map((p, i) => `<div class="vpage-wrap" ${blkAttr}="${i + 1}"><div class="vpage">${docPageHTML(doc, i + 1)}</div></div>`).join('')
        : `<div class="muted" style="padding:12px">${translate('cards.noFile')}</div>`);
    const docRibbon = !d
        ? `<div class="muted" style="padding:12px">${translate('cards.openDocumentTab')}</div>`
        : ribbonOf(d, 'data-cmp-dcblk');
    const leftRibbon = ld ? ribbonOf(ld, 'data-cmp-phblk') : photoRibbon;
    const hidden = ctx.ui.cmpHidden || null;
    const chevron = (dir) => `<svg class="cmp-fold-ico" viewBox="0 0 20 20" width="13" height="13"
    fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"
    aria-hidden="true"><path d="${dir === 'left' ? 'M12.5 4.5 7 10l5.5 5.5' : 'M7.5 4.5 13 10l-5.5 5.5'}"/></svg>`;
    const fold = (side, title) => `<button class="cmp-fold" data-cmp-fold="${side}" title="${title}" aria-label="${title}">${chevron(side === 'photo' ? 'left' : 'right')}</button>`;
    const docs = vctx.scopes.flatMap((sc) => docListFor(ctx, sc).map((t) => ({ sc, t })));
    const byType = new Map();
    docs.filter((x) => !ld || String(x.t.id) !== String(ld.id)).forEach((x) => {
        const key = x.t.type || 'Прочее';
        if (!byType.has(key))
            byType.set(key, []);
        byType.get(key).push(x);
    });
    const leftDocs = docs.filter((x) => !d || String(x.t.id) !== String(d.id));
    const docValue = (x) => `doc:${x.sc}|${x.t.id}`;
    const leftValue = ld ? `doc:${ctx.ui.cmpLeftDoc.scope}|${ld.id}` : (vctx.cmpCat || '');
    const leftPick = `<select class="select cmp-pick" data-cmp-pick="left" title="${translate('cards.cmpLeftPick')}">
      ${vctx.oi ? `<optgroup label="${translate('cards.ui.photosTitle')}">
        <option value="" ${leftValue === '' ? 'selected' : ''}>${translate('cards.allCategories')}</option>
        ${groups.map((g) => `<option value="${esc(g.cat)}" ${leftValue === g.cat ? 'selected' : ''}>${esc(g.cat)} · ${g.items.length}</option>`).join('')}
      </optgroup>` : `<option value="" ${leftValue === '' ? 'selected' : ''}>${translate('cards.cmpPickLeft')}</option>`}
      ${leftDocs.length ? `<optgroup label="${translate('cards.documents')}">
        ${leftDocs.map((x) => `<option value="${esc(docValue(x))}" ${leftValue === docValue(x) ? 'selected' : ''}>${esc(x.t.type || '')} · ${esc(x.t.name)} · ${esc(scopeLabelOf(ctx, x.sc))}</option>`).join('')}
      </optgroup>` : ''}
    </select>`;
    const syncOn = cmpSyncOn();
    const syncTip = `${translate('cards.cmpSync')} — ${translate('cards.cmpSyncHint')}`;
    const syncBtn = ld && d
        ? `<button class="tool-btn cmp-sync ${syncOn ? 'active' : ''}" data-cmp-sync aria-pressed="${syncOn}" title="${syncTip}" aria-label="${translate('cards.cmpSync')}">${SYNC_ICON}</button>`
        : '';
    const docPick = docs.length
        ? `<select class="select cmp-pick" data-cmp-pick="doc" title="${translate('cards.comparisonDocument')}">
        ${[...byType].map(([type, list]) => `<optgroup label="${esc(type)}">
          ${list.map((x, i) => `<option value="${x.sc}|${x.t.id}" ${d && d.id === x.t.id ? 'selected' : ''}>${list.length > 1 ? `${i + 1}. ` : ''}${esc(x.t.name)} · ${esc(scopeLabelOf(ctx, x.sc))}</option>`).join('')}
        </optgroup>`).join('')}
      </select>`
        : '';
    const shownCount = shownGroups.reduce((n, g) => n + g.items.length, 0);
    const lSt = ld ? (VS.cmpLeft[ld.id] || (VS.cmpLeft[ld.id] = { page: 1 })) : null;
    const leftCount = ld
        ? (ld.pages.length ? `${Math.min(lSt.page, ld.pages.length)}/${ld.pages.length}` : '')
        : `${shownCount ? Math.min(pSt.page, shownCount) : 0}/${shownCount}`;
    const leftTitle = ld ? esc(ld.type) : translate('cards.cmpPhotoTitle');
    const body = `<div class="cmp ${hidden ? 'cmp-folded-' + hidden : ''}" data-cmp
    style="--cmp-photo:${ctx.ui.cmpSplit || 50}%">
    <div class="cmp-col" data-cmp-side="photo">
      <div class="cmp-h">${fold('photo', translate('cards.collapseLeft'))}<span class="cmp-title">${leftTitle}</span><span class="cmp-num" data-cmp-phnum>${leftCount}</span>${leftPick}${zoomCtl('photo')}</div>
      <div class="cmp-body" data-cmp-stage="photo"><div class="cmp-ribbon" data-cmp-ribbon="photo" style="--vzoom:${VS.cmpZoom.photo / 100}">${leftRibbon}</div></div>
    </div>
    <div class="cmp-split" data-cmp-split title="${translate('cards.resizeHint')}"></div>
    <div class="cmp-col" data-cmp-side="doc">
      <div class="cmp-h">${fold('doc', translate('cards.collapseDocument'))}<span class="cmp-title">${d ? esc(d.type) : translate('cards.noDocument')}</span><span class="cmp-num" data-cmp-dcnum>${d && d.pages.length ? dSt.page + '/' + d.pages.length : ''}</span>${docPick}${syncBtn}${d ? zoomCtl('doc') : ''}</div>
      <div class="cmp-body" data-cmp-stage="doc"><div class="cmp-ribbon" data-cmp-ribbon="doc" style="--vzoom:${VS.cmpZoom.doc / 100}">${docRibbon}</div></div>
    </div>
  </div>`;
    return { title: ld ? translate('cards.cmpTwoDocs') : translate('cards.photoDocument'),
        tabsBar: docTabsBarHTML(ctx, vctx), toolbar, body };
}
