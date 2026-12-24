import { photoOwner } from '../../../../kernel/photoLand.js';
import { mediaIcons } from '../../../../kernel/mediaIcons.js';
import { photoDeleteButton } from '../../../../kernel/photoDelete.js';
import { t as translate } from '../../../../localization/index.js';
import { esc } from '../../../../kernel/dom.js';
import { VS } from './state.js';
import { photoFileAt } from '../photos/model.js';
import { thumbUrl, previewUrl } from '../../../../kernel/photoSize.js';
export function moveTargets(ctx, oi, cat) {
    if (ctx.cardPhotos)
        return [];
    const owners = ctx.rec.oi.filter((o) => o.card !== 'land' && o.id !== oi?.id)
        .map((o) => photoOwner(ctx.rec, o, cat));
    return [...new Set(owners)].filter((o) => o.id !== oi?.id);
}
export const ownerLabel = (o) => (o.card === 'land'
    ? 'Земельный участок'
    : `${translate('cards.ui.unitShort')} ${o.letter || '—'} · ${o.name || ''}`);
export function renderPhotoMode(ctx, vctx) {
    const { groups, pages, curPhoto, oi, cat } = vctx;
    const allGroups = vctx.allGroups || groups;
    const pSt = vctx.pSt || { page: 1, rot: 0 };
    const owners = (ctx.rec.oi || []).filter((o) => Object.keys(o.photos || {}).length);
    const ownerSelect = (!vctx.inOi && owners.length > 1)
        ? `<div class="tool-group"><select class="select vcat" data-vowner title="${translate('cards.whosePhotos')}">
        ${owners.map((o) => `<option value="${esc(o.id)}"${oi && o.id === oi.id ? ' selected' : ''}>${esc(ownerLabel(o))}</option>`).join('')}
      </select></div>`
        : '';
    const targets = moveTargets(ctx, oi, curPhoto?.cat);
    const moveBtn = targets.length
        ? `<button class="tool-btn" data-move-photo title="${translate('cards.movePhotoTooltip')}">${mediaIcons.move}</button>`
        : '';
    const toolbar = `<div class="vtoolbar">
    <div class="tool-group"><button class="tool-btn" data-vprev title="${esc(translate('media.previous'))}" aria-label="${esc(translate('media.previous'))}">${mediaIcons.prev}</button>
    <input class="page-input" data-vpage value="${Math.min(pSt.page, pages.length || 1)}"><span class="muted">/ ${pages.length}</span>
    <button class="tool-btn" data-vnext title="${esc(translate('media.next'))}" aria-label="${esc(translate('media.next'))}">${mediaIcons.next}</button></div>
    ${ownerSelect}
    ${vctx.onLand ? '' : `<div class="tool-group"><select class="select vcat" data-vjump title="${translate('cards.photoRibbonFilter')}">
    <option value=""${cat ? '' : ' selected'}>${translate('cards.ui.allUnitPhotos')} · ${(vctx.allPages || pages).length}</option>
    ${allGroups.map((g) => `<option value="${esc(g.cat)}"${g.cat === cat ? ' selected' : ''}>${esc(g.cat)} · ${g.items.length}</option>`).join('')}
    </select></div>`}
    <div class="tool-group media-actions">${moveBtn}${photoDeleteButton(ctx.rec, pages.length > 0, !vctx.onLand)}</div>
    <div class="tool-group"><button class="tool-btn" data-vexpand title="${esc(translate('media.expand'))}" aria-label="${esc(translate('media.expand'))}"${curPhoto ? '' : ' disabled'}>${mediaIcons.expand}</button></div>
    <div class="tool-group"><button class="tool-btn" data-vrot title="${esc(translate('media.rotate'))}" aria-label="${esc(translate('media.rotate'))}">${mediaIcons.rotate}</button></div>
    <div class="tool-group"><button class="tool-btn" data-vzoom- title="${esc(translate('media.zoomOut'))}" aria-label="${esc(translate('media.zoomOut'))}">${mediaIcons.minus}</button><input class="zoom-label" data-zoomlabel inputmode="decimal" aria-label="${esc(translate('media.zoom'))}" title="${esc(translate('media.zoom'))}" value="${Math.round(VS.zoom)}%"><button class="tool-btn" data-vzoom+ title="${esc(translate('media.zoomIn'))}" aria-label="${esc(translate('media.zoomIn'))}">${mediaIcons.plus}</button></div>
  </div>`;
    let gi = 0;
    const ribbon = groups.map((g) => {
        const inner = g.items.map((it) => {
            gi++;
            const f = photoFileAt(oi, it.cat, it.i);
            return `<div class="vpage-wrap" data-vpageblk="${gi}"><div class="vpage photo-page" data-vpageinner style="transform:rotate(${pSt.rot}deg)">
      ${f ? `<img class="vimg" src="${previewUrl(f.dataUrl)}" data-original="${f.dataUrl}" loading="lazy" decoding="async" alt="${esc(f.name)}">`
                : `<div class="photo-fill">${esc(it.cat)} · ${translate('cards.ui.photoNoun')} ${it.i + 1}</div>`}</div></div>`;
        }).join('');
        return `<div class="vgroup-h">${esc(g.cat)} · ${g.items.length}</div>${inner}`;
    }).join('') || `<div class="vpage photo-page"><div class="photo-fill">${translate('cards.noPhotosLoaded')}</div></div>`;
    const rail = allGroups.map((g) => {
        const open = !cat || g.cat === cat;
        const head = `<div class="rail-cat ${open ? 'open' : ''}" data-vstack="${esc(g.cat)}"
      title="${esc(g.cat)} · ${g.items.length}">${esc(g.cat)}<span class="rail-cat-n">${g.items.length}</span></div>`;
        if (!open)
            return head;
        return head + g.items.map((it) => {
            const idx = pages.findIndex((p) => p.cat === it.cat && p.i === it.i) + 1;
            const f = photoFileAt(oi, it.cat, it.i);
            return `<div class="vthumb pho ${f ? 'real' : ''} ${idx === pSt.page ? 'active' : ''}" data-vthumb="${idx}" title="${esc(it.cat)} ${it.i + 1}">${f ? `<img class="vthumb-img" src="${thumbUrl(f.dataUrl)}" loading="lazy" decoding="async" alt="">` : ''}<span class="vthumb-num">${idx}</span></div>`;
        }).join('');
    }).join('');
    const railOff = ctx.ui.railCollapsed === true;
    const body = `<div class="vbody"><div class="vrail ${railOff ? 'collapsed' : ''}">
    <div class="vrail-toggle" data-vrail-toggle title="${railOff ? translate('cards.showThumbnails') : translate('cards.hideThumbnails')}">${railOff ? '»' : translate('cards.thumbnailsBack')}</div>
    <div class="vrail-list">${rail}</div></div>
  <div class="vstage" data-vstage><div class="vribbon" data-vribbon>${ribbon}</div></div></div>`;
    const where = oi ? (oi.letter ? `${translate('cards.ui.unitShort')} ${esc(oi.letter)}` : esc(oi.name || '')) : '';
    const what = esc(cat || (curPhoto ? curPhoto.cat : '—'));
    return { title: translate('cards.photoLabel', { value1: where ? where + ' · ' : '', value2: what }), toolbar, body };
}
