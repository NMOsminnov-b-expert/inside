import { esc } from './dom.js';
import { pageText } from '../localization/index.js';
export const EMPTY = 'none';
export const isEmptyValue = (v) => String(v) === EMPTY;
export const emptyLabel = () => pageText('pages.empty.value');
export const EMPTY_SHORT = '—';
export function emptyMatches(q) {
    const s = String(q || '').trim().toLowerCase();
    if (!s)
        return true;
    const words = [emptyLabel(), EMPTY_SHORT, '-', ...pageText('pages.empty.words').split(/\s*,\s*/)];
    return words.some((w) => w.toLowerCase().includes(s));
}
export function odataAnyOf(path, values, literal = (v) => v) {
    if (!values || !values.length)
        return '';
    return '(' + values.map((v) => (isEmptyValue(v) ? `${path} eq null` : `${path} eq ${literal(v)}`)).join(' or ') + ')';
}
export const shortLabel = (v, label) => (isEmptyValue(v) ? EMPTY_SHORT : label);
export function emptyOptionHTML({ attr, on = false, count = null, sep = true, extraAttrs = '', radio = '' }) {
    const input = radio ? `type="radio" name="${esc(radio)}"` : 'type="checkbox"';
    return `<label class="reg-facet-opt reg-facet-empty${sep ? ' sep' : ''}${on ? ' on' : ''}"><input ${input} ${attr}="${EMPTY}" ${extraAttrs} ${on ? 'checked' : ''}>
    <span class="reg-facet-l" title="${esc(emptyLabel())}"><span class="reg-facet-dash" aria-hidden="true">${EMPTY_SHORT}</span>${esc(pageText('pages.empty.short'))}</span>
    ${count == null ? '' : `<span class="reg-facet-n">${esc(count)}</span>`}</label>`;
}
export function withEmptyFirst(values, { count, selected = [], q = '' } = {}) {
    const on = selected.some(isEmptyValue);
    if (!on && (!count || !emptyMatches(q)))
        return values;
    return [{ value: EMPTY, label: emptyLabel(), n: count ?? 0, empty: true }, ...values];
}
