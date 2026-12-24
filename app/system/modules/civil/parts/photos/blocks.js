import { t as translate } from '../../../../localization/index.js';
import { esc } from '../../../../kernel/dom.js';
import { PHOTO_CAT } from '../../data/dictionaries.js';
import { photoPages, photoFileAt } from './model.js';
import { LAND_PHOTO_CAT } from '../../../../kernel/cardRecord.js';
import { thumbUrl } from '../../../../kernel/photoSize.js';
import { photoGroupKey, isPhotoGroupCollapsed, LAND_GROUP } from '../../../../kernel/photoLayout.js';
import { catPhotos } from '../../../../kernel/photoCatView.js';
import { photoCatKeys, floorBaseOf, floorLabel, floorSections, withFloors, FLOOR_SEP } from '../../../../kernel/photoFloors.js';
import { photoSelBarHTML } from '../../../../kernel/photoSelect.js';
function dragAttrs(oi, cat, i, withAdd) {
    const f = photoFileAt(oi, cat, i);
    return withAdd && f && f.docId
        ? ` draggable="true" data-photo-drag="${i}" data-drag-cat="${esc(cat)}" data-drag-oi="${oi.id}" data-sel-doc="${esc(f.docId)}"`
        : '';
}
export function miniThumbs(oi) {
    const pages = photoPages(oi);
    if (!pages.length)
        return '<span class="muted">—</span>';
    return `<div class="inline-row" style="gap:4px">${pages.slice(0, 3).map((p) => {
        const f = photoFileAt(oi, p.cat, p.i);
        return `<div class="ph-mini" data-open-photo="${oi.id}|${p.cat}:${p.i}" title="${esc(p.cat)} ${p.i + 1}"${f ? ` style="background-image:url('${thumbUrl(f.dataUrl)}');background-size:cover;background-position:center"` : ''}></div>`;
    }).join('')}<span class="tag-mini">${pages.length}</span></div>`;
}
export function photoAccordions(ui, oi, withAdd) {
    const cats = photoCatKeys(oi, Object.keys(oi.photos || {}));
    const addCats = withFloors(oi, PHOTO_CAT);
    const shared = landAccordion(ui, oi);
    if (!cats.length) {
        const sharedHtml = shared ? `<div class="ph-land"><div class="ph-land-h">${esc(translate('cards.landPhotosSection'))}
      <span class="muted">${esc(translate('cards.landPhotosShared'))}</span></div>
      <div class="ph-cats">${shared}</div></div>` : '';
        if (!withAdd)
            return sharedHtml || `<span class="muted">${translate('cards.noPhotosLoaded')}</span>`;
        return `${sharedHtml}<div class="dd">
      <button class="btn btn-ghost btn-sm" type="button" data-cat-wheel="${translate('cards.photoCategory')}">${translate('cards.addPhotoPlus')}</button>
      <div class="dd-menu" data-cat-source hidden>${addCats.map((c) => `<button data-add-photo="${esc(c)}" data-photo-oi="${oi.id}">${esc(c)}</button>`).join('')}</div>
    </div>
    <div class="muted" style="font-size:10.5px;margin-top:6px">${translate('cards.choosePhotoCategory')}</div>`;
    }
    const accordionsHtml = cats.map((cat) => {
        const key = 'ph|' + oi.id + '|' + cat;
        const group = photoGroupKey(oi, cat);
        const isOpen = !isPhotoGroupCollapsed(group);
        const count = Number(oi.photos[cat]) || 0;
        const base = floorBaseOf(cat);
        const name = base ? floorLabel(oi, cat) : cat;
        const sub = base ? `${base}${FLOOR_SEP}` : '';
        const loose = !base && floorSections(oi, cat).length ? ` · ${translate('photos.floors.withoutFloor')}` : '';
        const view = catPhotos(oi, cat, count, base ? `${base}${FLOOR_SEP}${name}` : cat, (i) => dragAttrs(oi, cat, i, withAdd));
        const empty = count ? '' : `<div class="muted ph-floor-empty">${esc(translate(withAdd ? 'photos.floors.emptyDrop' : 'photos.floors.empty'))}</div>`;
        const drop = withAdd ? ` data-photo-cat="${esc(cat)}" data-photo-cat-oi="${oi.id}"` : '';
        return `<div class="acc ph-cat${base ? ' ph-floor' : ''} ${isOpen ? 'open' : ''}" data-ph-group="${esc(group)}"${drop}>
      ${view.deck}
      <div class="acc-head" data-acc-toggle="${key}">${withAdd && count ? `<label class="ph-cat-check" title="${esc(translate('photos.unassigned.selectAll'))}"><input type="checkbox" data-ph-sel-all="${esc(cat)}" aria-label="${esc(translate('photos.unassigned.selectAll'))} · ${esc(name)}"></label>` : ''}<button type="button" class="acc-btn" data-acc-btn><span class="chev">▾</span><span class="ph-cat-title"><b>${esc(name)}</b><span>${esc(sub)}${count} ${translate('cards.ui.photoNoun')}${esc(loose)}</span></span></button></div>
      <div class="acc-body">
        ${count ? view.strip : empty}
        ${withAdd ? `<div class="ph-actions"><button class="btn btn-ghost btn-sm" data-add-photo="${esc(cat)}" data-photo-oi="${oi.id}">${translate('cards.uploadPlus')}</button></div>` : ''}
      </div>
    </div>`;
    }).join('');
    const landBlock = shared ? `<div class="ph-land"><div class="ph-land-h">${esc(translate('cards.landPhotosSection'))}
    <span class="muted">${esc(translate('cards.landPhotosShared'))}</span></div>
    <div class="ph-cats">${shared}</div></div>` : '';
    const catsHtml = `<div class="ph-cats">${accordionsHtml}</div>${landBlock}`;
    if (!withAdd)
        return catsHtml;
    const addCategoryMenu = `<div class="dd" style="margin-top:8px">
    <button class="btn btn-ghost btn-sm" type="button" data-cat-wheel="${translate('cards.photoCategory')}">${translate('cards.addCategory')}</button>
    <div class="dd-menu" data-cat-source hidden>${addCats.map((c) => `<button data-add-photo="${esc(c)}" data-photo-oi="${oi.id}">${esc(c)}</button>`).join('')}</div>
  </div>`;
    const hint = `<div class="muted" data-photo-hint style="font-size:10.5px;margin-top:6px" hidden>${translate('photos.hint')}</div>`;
    return catsHtml + photoSelBarHTML(oi) + addCategoryMenu + hint;
}
function landAccordion(ui, oi) {
    const shared = oi.landPhotos;
    if (!shared)
        return '';
    const { land, count } = shared;
    const cat = LAND_PHOTO_CAT;
    const key = 'ph|' + oi.id + '|land';
    const from = land.letter ? `${translate('cards.ui.unitName')} ${land.letter}` : (land.eni || (land.name !== cat && land.name) || '');
    const source = from ? translate('cards.landPhotosFrom', { from }) : translate('cards.landPhotosSection');
    const view = catPhotos(land, cat, count, cat, () => '', source);
    return `<div class="acc ph-cat ${isPhotoGroupCollapsed(LAND_GROUP) ? '' : 'open'}" data-ph-group="${LAND_GROUP}" data-land-photos="${land.id}">
    ${view.deck}
    <div class="acc-head" data-acc-toggle="${key}"><button type="button" class="acc-btn" data-acc-btn><span class="chev">▾</span><span class="ph-cat-title"><b>${esc(cat)}</b><span>${count} ${translate('cards.ui.photoNoun')}${from ? ' · ' + esc(source) : ''}</span></span></button></div>
    <div class="acc-body">${view.strip}</div>
  </div>`;
}
export function photoCell(oi) {
    const pages = photoPages(oi);
    if (!pages.length)
        return '<span class="muted">—</span>';
    const first = pages[0];
    const f = photoFileAt(oi, first.cat, first.i);
    return `<button class="ph-cell" data-photo-pop="${oi.id}"
      title="${pages.length} ${translate('cards.ui.photosOpenList')}"${f ? ` style="background-image:url('${thumbUrl(f.dataUrl)}')"` : ''}>
    <span class="ph-cell-n">${pages.length}</span>
  </button>`;
}
export function photoPopHTML(oi) {
    const pages = photoPages(oi);
    const label = oi.letter ? `${translate('cards.ui.unitName')} ${esc(oi.letter)} · ${esc(oi.name)}` : esc(oi.name || translate('cards.itemAbbreviation'));
    return `<div class="ph-pop" data-photo-pop-box>
    <div class="ph-pop-head">${label}<span class="muted">${pages.length} ${translate('cards.ui.photoNoun')}</span>
      <button class="tool-btn" data-photo-pop-close title="${translate('cards.close')}" aria-label="${translate('cards.close')}">×</button></div>
    <div class="ph-pop-body">
      ${pages.map((p) => {
        const f = photoFileAt(oi, p.cat, p.i);
        return `<button class="ph-pop-item" data-open-photo="${oi.id}|${esc(p.cat)}:${p.i}"
            title="${esc(p.cat)} · ${translate('cards.ui.photoNoun')} ${p.i + 1}">
          <span class="ph-pop-img"${f ? ` style="background-image:url('${thumbUrl(f.dataUrl)}')"` : ''}></span>
          <span class="ph-pop-cap">${esc(p.cat)} · ${p.i + 1}</span>
        </button>`;
    }).join('')}
    </div>
  </div>`;
}
