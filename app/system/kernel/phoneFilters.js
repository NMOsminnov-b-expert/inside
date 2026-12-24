import { plural } from './fmt.js';
import { esc } from './dom.js';
import { pageText, t } from '../localization/index.js';
import { phoneIcon, phoneTile } from './phoneIcons.js';
export function filterSnapshot(state) {
    const { filter, sort, page, selected } = state;
    return { filter: JSON.parse(JSON.stringify(filter)), sort: { ...sort }, page, selected: new Map(selected) };
}
export function filterHeadHTML({ close = '', reset = '', disabled = false } = {}) {
    return `<div class="reg-mobile-filter-head filter-head">
    <button type="button" class="fs-circ" data-filter-cancel ${close} aria-label="${pageText('pages.cancel')}">${phoneIcon('close', 2.4)}</button>
    <b>${pageText('pages.filters')}<span data-filter-sheet-count hidden></span></b>
    <button type="button" data-reset-filters ${reset}${disabled ? ' disabled' : ''}>${pageText('cards.phone.reset')}</button>
  </div>`;
}
export function filterApplyHTML(result = '', action = 'data-facets-close') {
    return `<div class="filter-apply"><button type="button" ${action}>
    ${pageText('pages.showResults')} <span aria-live="polite" data-region-facets-foot>${result}</span>
  </button></div>`;
}
export function filterResult(count, unit) {
    if (!Number.isFinite(count))
        return '';
    const key = 'mobile.card.n.' + unit;
    return esc(count + ' ' + plural(count, t(key + '.one'), t(key + '.few'), t(key + '.many')));
}
export function quickFiltersHTML({ title, icon = 'tune', lead = '', fields, count, unit, reset, show, disabled }) {
    return `<div class="reg-facets fs" role="dialog" aria-label="${pageText('pages.filters')}">
    ${filterHeadHTML({ reset, disabled })}
    <div class="ft-inner">${lead}<section class="ft-zone">
      <div class="ft-zone-head">${phoneTile('blue', icon)}<b>${title}</b></div>
      <div class="ft-zone-body quick-filter-fields">${fields}</div>
    </section></div>
    ${filterApplyHTML(filterResult(count, unit), show)}
  </div>`;
}
export function bindPhoneFilterActions(rail) {
    const panel = rail.closest('.mshell .reg-facets');
    const head = panel?.querySelector(':scope > .reg-mobile-filter-head');
    if (!head || (head.matches('.filter-head') && !head.hasAttribute('data-rail-actions')))
        return;
    const close = head.querySelector('button');
    if (!close)
        return;
    if (!head.hasAttribute('data-rail-actions')) {
        head.setAttribute('data-rail-actions', '');
        head.classList.add('filter-head');
        close.setAttribute('data-filter-cancel', '');
        close.classList.remove('btn', 'btn-ghost');
        close.classList.add('fs-circ');
        close.setAttribute('aria-label', close.textContent.trim() || t('pages.cancel'));
        close.innerHTML = phoneIcon('close', 2.4);
        head.prepend(close);
        head.querySelector('b')?.insertAdjacentHTML('beforeend', '<span data-filter-sheet-count hidden></span>');
    }
    const reset = rail.querySelector('.reg-facets-head button');
    if (reset) {
        head.querySelector('[data-reset-filters]')?.remove();
        reset.classList.remove('btn', 'btn-sm', 'btn-ghost');
        reset.setAttribute('data-reset-filters', '');
        reset.textContent = pageText('cards.phone.reset');
        reset.parentElement.hidden = true;
        head.append(reset);
    }
    if (!panel.querySelector(':scope > .filter-apply')) {
        panel.insertAdjacentHTML('beforeend', filterApplyHTML('', 'data-rail-show'));
        panel.querySelector('[data-rail-show]').onclick = () => close.click();
    }
}
