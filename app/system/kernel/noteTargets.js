import { t, canonicalLabel } from '../localization/index.js';
import { esc } from './dom.js';
const BLOCKS = {
    general: 'cards.generalParameters', areas: 'cards.areasFloors',
    structure: 'cards.bld.structWear', condition: 'cards.condition', annexes: 'cards.bld.annexes',
    parties: 'cards.parties', items: 'cards.itemList',
    'land-general': 'cards.mainParameters', 'land-areas': 'cards.areas',
    'land-lease': 'cards.leasePayment', 'land-agriculture': 'cards.agriculturalProperties',
    'land-networks': 'cards.utilityNetworks', 'land-improvement': 'cards.siteImprovement',
};
const TABS = { unassigned: 'photo', 'photo-list': 'photo' };
export const noteTargetTab = (target) => (target && TABS[target.block]) || 'general';
export const isCostTarget = (target) => !!(target && /^cost-/.test(target.block || ''));
export const isCmpTarget = (target) => !!(target && /^cmp-/.test(target.block || ''));
export function noteKeyHash(text) {
    let h = 0x811c9dc5;
    for (const ch of String(text)) {
        h ^= ch.codePointAt(0);
        h = Math.imul(h, 0x01000193) >>> 0;
    }
    return h.toString(16).padStart(8, '0');
}
const IDS = { 'q-gen': 'general', 'q-areas': 'areas', 'q-struct': 'structure', 'q-cond': 'condition', 'q-annexes': 'annexes', 'q-prod': 'production', 'q-photo': 'photos',
    'q-rent': 'rent', 'q-plans': 'plans', 'q-capclass': 'capclass', 'q-capsum': 'capsum' };
const ATTRS = new Set(['data-area', 'data-height', 'data-condition', 'data-oi-name', 'data-status',
    'data-buildtype', 'data-rights', 'data-rescat', 'data-catclass', 'data-oi-category',
    'data-year-input', 'data-year', 'data-build-year', 'data-year-built', 'data-year-rebuilt', 'data-areas-comment',
    'data-apt-floor', 'data-apt-building-floors', 'data-apt-storeys', 'data-apt-rooms',
    'data-apt-series', 'data-apt-location', 'data-apt-rights', 'data-head-eni',
    'data-land-type', 'data-land-category', 'data-land-purpose', 'data-land-location',
    'data-land-road', 'data-land-corner', 'data-land-distance', 'data-land-rights',
    'data-land-encumbrance', 'data-land-encumbrance-area', 'data-land-encumbrance-note',
    'data-land-form', 'data-land-relief', 'data-land-area', 'data-land-lease-price',
    'data-land-lease-unit', 'data-land-lease-term', 'data-land-lease-note', 'data-land-use',
    'data-land-irrigation', 'data-land-irrigation-type', 'data-land-soil', 'data-land-bonitet',
    'data-land-stoniness', 'data-land-electricity', 'data-land-water', 'data-land-sewerage',
    'data-land-gas', 'data-land-central-heating', 'data-land-railway',
    'data-prod-height', 'data-struct-strength', 'data-prod-frame', 'data-prod-floors', 'data-prod-crane',
    'data-oi-street', 'data-oi-house', 'data-oi-flat', 'data-oi-gps', 'data-land-eni', 'data-land-gps',
    'data-land-location-features', 'data-purpose-fact', 'data-cap-sign', 'data-resp', 'data-inspection-due',
    'data-bal-obj', 'data-areas-note', 'data-floors-n', 'data-land-leased', 'data-land-improve-rank',
    'data-land-improve-note', 'data-aux-valuation']);
export function readNoteTarget(raw) {
    const target = raw.data?.target;
    return target?.block ? { block: target.block, field: target.field || null,
        blockLabel: target.block_label || target.block,
        fieldLabel: target.field_label || target.field || null } : null;
}
export function noteTargetFields(target) {
    return target ? { data: { target: { block: target.block, field: target.field || null,
                block_label: target.blockLabel, field_label: target.fieldLabel || null } } } : {};
}
export const noteTargetPath = (target) => target ? [target.blockLabel || target.block, target.fieldLabel || target.field].filter(Boolean).join(' → ') : '';
const targetKind = (field) => !field ? 'notes.target.block'
    : field.startsWith('photo:') ? 'notes.target.photo' : field.startsWith('stack:') ? 'notes.target.stack' : 'notes.target.field';
const PIN = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4 13.4 20.6a2 2 0 0 1-2.8 0L3 13V3h10l7.6 7.6a2 2 0 0 1 0 2.8Z"/><circle cx="7.5" cy="7.5" r="1.3"/></svg>';
export function noteTargetHTML(scope, note, reply = false) {
    if (reply || !note.target)
        return '';
    const path = noteTargetPath(note.target);
    const kind = t(targetKind(note.target.field));
    return `<button type="button" class="note-target-link" data-note-jump="${esc(scope + '|' + note.id)}" title="${esc(`${kind}: ${path}. ${t('notes.target.go')}`)}" aria-label="${esc(`${kind}: ${path}`)}">${PIN}<span class="note-target-path">${esc(path)}</span></button>`;
}
function blockKey(block) {
    if (block.dataset.noteBlock)
        return block.dataset.noteBlock;
    if (IDS[block.id])
        return IDS[block.id];
    const title = block.querySelector(':scope > .card-head h3')?.textContent.trim();
    if (!title)
        return null;
    return Object.keys(BLOCKS).find(key => canonicalLabel(t(BLOCKS[key])) === canonicalLabel(title)) || null;
}
function labelText(label) {
    const copy = label?.cloneNode(true);
    copy?.querySelectorAll('button, .req, [data-note-target-add]').forEach(x => x.remove());
    return copy?.textContent.trim().replace(/\s+/g, ' ') || '';
}
function fieldKey(field) {
    const explicit = field.dataset.noteField;
    if (explicit)
        return explicit;
    if (field.closest('tr, [data-ax-host], .note-row'))
        return null;
    for (const input of field.querySelectorAll('input, select, textarea')) {
        if (input.closest('.field') !== field)
            continue;
        for (const attr of input.attributes) {
            if (!ATTRS.has(attr.name) || !/^[a-zA-Z0-9_-]*$/.test(attr.value))
                continue;
            return attr.name.slice(5) + (attr.value ? ':' + attr.value.toLowerCase() : '');
        }
    }
    return null;
}
export function collectNoteTargets(root) {
    const result = [];
    const blocks = [...root.querySelectorAll('.card, [data-note-block]')].map(element => ({ element, key: blockKey(element) })).filter(x => x.key);
    for (const { element: block, key } of blocks) {
        if (blocks.filter(x => x.key === key).length !== 1)
            continue;
        const head = block.querySelector(':scope > .card-head, :scope > [data-note-heading]');
        if (!head)
            continue;
        const blockLabel = block.dataset.noteLabel || labelText(head.querySelector('h3, h2'));
        if (!blockLabel)
            continue;
        const base = { block: key, blockLabel, field: null, fieldLabel: null };
        result.push({ element: block, label: head.querySelector(':scope > [data-note-anchor]') || head, target: base });
        const fields = [...block.querySelectorAll('.field, [data-note-field][data-note-label]')].filter(x => x.closest('.card, [data-note-block]') === block && !x.hidden)
            .map(element => ({ element, key: fieldKey(element) })).filter(x => x.key);
        for (const { element, key: field } of fields) {
            if (fields.filter(x => x.key === field).length !== 1)
                continue;
            const own = element.dataset.noteLabel;
            const label = own ? element.querySelector('[data-note-anchor]') || element : element.querySelector(':scope > label, :scope > .lbl');
            const fieldLabel = own || labelText(label);
            if (fieldLabel)
                result.push({ element, label, target: { ...base, field, fieldLabel } });
        }
    }
    return result;
}
export function resolveNoteTarget(root, target) {
    if (!target)
        return null;
    return collectNoteTargets(root).find(x => x.target.block === target.block && x.target.field === (target.field || null))?.element || null;
}
export function revealNoteTarget(root, target, { quiet = false } = {}) {
    const element = resolveNoteTarget(root, target);
    root.querySelectorAll('.note-target-active, .note-target-pulse').forEach(x => { if (!quiet || x !== element)
        x.classList.remove('note-target-active', 'note-target-pulse'); });
    if (!element)
        return false;
    for (let node = element; node && node !== root; node = node.parentElement) {
        node.classList.remove('collapsed');
        if (node.classList.contains('acc'))
            node.classList.add('open');
        if (node.tagName === 'DETAILS')
            node.open = true;
    }
    if (!quiet || !inView(element))
        element.scrollIntoView?.({ block: 'center', behavior: 'instant' });
    if (quiet && element.classList.contains('note-target-active'))
        return true;
    element.classList.add('note-target-active');
    if (quiet)
        return true;
    void element.offsetWidth;
    element.classList.add('note-target-pulse');
    return true;
}
function inView(element) {
    const r = element.getBoundingClientRect();
    return r.height > 0 && r.bottom > 0 && r.top < (window.innerHeight || document.documentElement.clientHeight);
}
