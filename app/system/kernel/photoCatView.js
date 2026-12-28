import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
import { thumbUrl } from './photoSize.js';
import { photoDeckHTML } from './photoLayout.js';
const fileAt = (owner, cat, i) => ((((owner && owner.photoFiles) || {})[cat]) || [])[i] || null;
function phTile(owner, cat, i, extra = '') {
    const f = fileAt(owner, cat, i);
    const cap = `${esc(cat)} · ${i + 1}`;
    const check = extra.includes('data-sel-doc') ? `<span class="ph-check photo-check" data-ph-check title="${esc(translate('photos.sel.toggle'))}" aria-hidden="true"><span class="ck-box"></span></span>` : '';
    return `<button type="button" class="ph-tile" data-open-photo="${owner.id}|${esc(cat)}:${i}" title="${f ? esc(f.name) : cap}" aria-label="${cap}"${extra}>
    ${check}<span class="ph-tile-img">${f ? `<img src="${thumbUrl(f.dataUrl)}" loading="lazy" decoding="async" alt="" draggable="false">` : ''}</span>
    <span class="ph-tile-cap"><span class="ph-tile-cat">${esc(cat)} · </span>${i + 1}</span>
  </button>`;
}
export function catPhotos(owner, cat, count, title, drag = () => '', sub = '') {
    const tiles = Array.from({ length: count }, (_, i) => phTile(owner, cat, i, drag(i))).join('');
    const files = Array.from({ length: count }, (_, i) => {
        const f = fileAt(owner, cat, i);
        return { open: `${owner.id}|${esc(cat)}:${i}`, url: f && f.dataUrl, drag: drag(i) };
    });
    return {
        deck: photoDeckHTML({ title, count, files, sub }),
        strip: `<div class="ph-strip" data-ph-strip>
      <button type="button" class="ph-strip-nav prev" data-ph-scroll="-1" tabindex="-1" aria-label="${translate('cards.previousPhoto')}">‹</button>
      <div class="ph-grid" data-ph-scroller>${tiles}</div>
      <button type="button" class="ph-strip-nav next" data-ph-scroll="1" tabindex="-1" aria-label="${translate('cards.nextPhoto')}">›</button>
    </div>`,
    };
}
