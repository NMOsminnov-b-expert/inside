import { loadLayout, saveLayout } from './layoutMemory.js';
import { readAuth } from '../stubs.js';
import { esc } from './dom.js';
import { pageText } from '../localization/index.js';
export const filterIcon = '<svg class="filter-icon" width="19" height="19" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="M2 6h4m4 0h8M2 14h9m4 0h3"/><circle cx="8" cy="6" r="2"/><circle cx="13" cy="14" r="2"/></svg>';
export function facetsHeadHTML({ resetAttr, disabled = false, disabledTitle = '' }) {
    return `<div class="reg-facets-head"><b>${pageText('pages.filters')}</b>
    <button class="btn btn-ghost btn-sm" ${resetAttr}${disabled ? ` disabled title="${esc(disabledTitle)}"` : ''}>${pageText('pages.reset')}</button></div>`;
}
export function facetOptionHTML({ attr, value, label, title, on = false, count = null }) {
    return `<label class="reg-facet-opt${on ? ' on' : ''}"><input type="checkbox" ${attr}="${esc(value)}" ${on ? 'checked' : ''}>
    <span class="reg-facet-l" title="${esc(title == null ? label : title)}">${esc(label)}</span>
    ${count == null ? '' : `<span class="reg-facet-n">${esc(count)}</span>`}</label>`;
}
export function toggleFacet(button) {
    const section = button.closest('.reg-facet');
    const open = section.classList.toggle('open');
    button.setAttribute('aria-expanded', String(open));
    return open;
}
export function facetSectionHTML({ key, label, open = false, selected = 0, toggleAttr, body }) {
    return `<div class="reg-facet ${open ? 'open' : ''}">
    <button class="reg-facet-h" ${toggleAttr}="${esc(key)}" aria-expanded="${open}">
      <span class="chev">▾</span>${esc(label)}
      ${selected ? `<span class="pill-mini pill-pend">${selected}</span>` : ''}
    </button>
    <div class="reg-facet-body">${body}</div>
  </div>`;
}
export function facetListHTML({ items, isOn, limit, expanded, moreAttr, key, row }) {
    const sorted = items;
    const shown = expanded ? sorted : [...sorted.slice(0, limit), ...sorted.slice(limit).filter(isOn)];
    const rest = sorted.length - shown.length;
    return `${shown.map(row).join('')}
    ${rest > 0 ? `<button class="reg-facet-more" ${moreAttr}="${esc(key)}">${pageText('pages.show.more')} ${rest}</button>` : ''}
    ${expanded && sorted.length > limit ? `<button class="reg-facet-more" ${moreAttr}="${esc(key)}">${pageText('pages.collapse')}</button>` : ''}`;
}
export function createSectionState(id) {
    let owner, saved;
    const automatic = new Set();
    const expanded = new Set();
    function layout() {
        const key = `filters.sections.${readAuth()?.user?.id || 'anon'}.${id}`;
        if (key !== owner) {
            owner = key;
            saved = loadLayout(key, {});
            automatic.clear();
            expanded.clear();
        }
        return saved;
    }
    return {
        isOpen(key, selected = 0, fallback = false) {
            const value = layout()[key];
            if (typeof value === 'boolean')
                return value;
            if (selected)
                automatic.add(key);
            return fallback || automatic.has(key);
        },
        toggle(key, wasOpen) {
            layout();
            saved = { ...loadLayout(owner, saved), [key]: !wasOpen };
            saveLayout(owner, saved);
        },
        isExpanded: (key) => expanded.has(key),
        toggleExpanded: (key) => { if (!expanded.delete(key))
            expanded.add(key); },
    };
}
