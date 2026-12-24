import { createSectionState } from '../../kernel/facetsPanel.js';
import { t as translateText, pageText } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
const SECTIONS = [
    { key: 'category', label: translateText('pages.photo.category') },
    { key: 'flags', label: translateText('pages.attributes') },
];
const { isOpen, toggle: toggleSection } = createSectionState('photo');
export { toggleSection };
function radioRow(value, label, selected) {
    return `<label class="reg-facet-opt ${selected ? 'on' : ''}">
    <input type="radio" name="pho-category" data-pho-facet="category"
      value="${esc(value)}" ${selected ? 'checked' : ''}>
    <span class="reg-facet-l" title="${esc(label)}">${esc(label)}</span>
  </label>`;
}
function checkRow(key, label, hint, on) {
    return `<label class="reg-facet-opt ${on ? 'on' : ''}" title="${esc(hint)}">
    <input type="checkbox" data-pho-flag="${esc(key)}" ${on ? 'checked' : ''}>
    <span class="reg-facet-l">${esc(label)}</span>
  </label>`;
}
function bodyHTML(section, filter, categories) {
    if (section.key === 'flags') {
        return checkRow('noDate', translateText('pages.no.date'), translateText('pages.no.property.state.to.compare.this.photo.with'), filter.noDate)
            + checkRow('noItem', translateText('pages.no.building.unit'), translateText('pages.photo.is.attached.to.the.card.not.to.a.property.item'), filter.noItem);
    }
    return radioRow('', translateText('pages.all'), !filter.category)
        + categories.map((c) => radioRow(c, c, filter.category === c)).join('');
}
export function filtersHTML(filter, categories) {
    const chosen = (key) => (key === 'flags' ? (filter.noDate || filter.noItem) : filter[key]);
    return `<div class="reg-facets-head">
      <b>${pageText('pages.filters')}</b>
      <button class="btn btn-ghost btn-sm" data-pho-reset>${pageText('pages.reset')}</button>
    </div>
    ${SECTIONS.map((s) => `<div class="reg-facet ${isOpen(s.key, !!chosen(s.key)) ? 'open' : ''}">
      <button class="reg-facet-h" data-pho-facet-toggle="${esc(s.key)}">
        <span class="chev">▾</span>${esc(s.label)}
        ${chosen(s.key) ? '<span class="pill-mini pill-pend">1</span>' : ''}
      </button>
      <div class="reg-facet-body">${bodyHTML(s, filter, categories)}</div>
    </div>`).join('')}`;
}
export const photoFields = {
    file: { path: 'name' }, eni: { kind: 'mask', mask: 'eni', path: 'card_eni' }, title: { path: 'card_title' }, institution: { path: 'card_institution/name' },
    date: { kind: 'date', path: 'doc_date', nullable: true }, added: { kind: 'date', path: 'confirmed_at', clock: true, title: translateText('pages.ft.added') },
    size: { kind: 'number', path: 'size', scale: 1024 },
};
