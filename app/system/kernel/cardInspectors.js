import { esc } from './dom.js';
import { t } from '../localization/index.js';
export function inspectorNames(card) {
    const names = new Map();
    for (const person of card.inspectors || []) {
        if (person?.name)
            names.set(person.id ?? person.name, person.name);
    }
    return [...names.values()].join(', ') || card.responsible?.insp?.name || '';
}
export function inspectorFieldHTML(rec) {
    const names = rec.resp?.insp;
    if (!names)
        return '';
    return `<div class="field"><label>${esc(t('cards.inspector'))}</label>
    <div class="input" style="height:auto;white-space:normal;overflow-wrap:anywhere">${esc(names)}</div></div>`;
}
