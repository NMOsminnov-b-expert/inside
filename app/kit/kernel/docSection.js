import { esc } from './dom.js';
import { icon } from './docIcons.js';
export function docSection(folds, key, label, summary, content, { closedByDefault = false, glyph = key } = {}) {
    const closed = folds?.get(key) ?? closedByDefault;
    const hint = typeof summary === 'number' ? `<span class="dd-sec-count">${summary}</span>`
        : summary ? `<small class="ell" title="${esc(summary)}">${esc(summary)}</small>` : '';
    return `<div class="dd-sec ${closed ? 'collapsed' : ''}" data-dd-section="${key}">
    <button type="button" class="dd-sec-head" data-dd-toggle aria-expanded="${!closed}" aria-controls="dd-${key}">
      <span class="dd-mark">${icon(glyph, 16)}</span>${esc(label)}${hint}<span class="dd-arrow">${icon('right', 16)}</span>
    </button>
    <div class="dd-fold" id="dd-${key}" ${closed ? 'inert' : ''}><div><div class="dd-sec-body">${content}</div></div></div>
  </div>`;
}
export function toggleDocSection(h, folds) {
    const sec = h.closest('.dd-sec');
    const collapsed = sec.classList.toggle('collapsed');
    h.setAttribute('aria-expanded', String(!collapsed));
    sec.querySelector('.dd-fold').inert = collapsed;
    folds?.set(sec.dataset.ddSection, collapsed);
}
