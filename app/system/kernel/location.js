import { keepDraft } from './formDraft.js';
import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
import { apiGet } from './api.js';
import { loadBatch } from './dictionaries.js';
import { reportLoadFailure } from './failure.js';
import { getNode } from './institutions.js';
import { ocAddressTop, ocAddressBottom } from './address.js';
import { fmtEni, parseEni } from './fmt.js';
import { maxAttr } from './limits.js';
const CODES = ['Region', 'City', 'District'];
const FIELD = {
    Region: 'regionId', District: 'districtId', City: 'cityId',
};
const INPUT = {
    Region: 'fRegion', District: 'fDistrict', City: 'fCity',
};
let values = null;
let pending = null;
let tree = null;
const waiters = new Map();
export function ensureLocation(onReady, key) {
    if (values)
        return Promise.resolve(values);
    if (onReady)
        waiters.set(key == null ? onReady : key, onReady);
    if (pending)
        return pending;
    pending = loadBatch(CODES)
        .then((res) => {
        values = {};
        tree = null;
        CODES.forEach((code) => { values[code] = ((res && res[code]) || {}).values || []; });
        const ready = [...waiters.values()];
        waiters.clear();
        ready.forEach((fn) => fn());
        return values;
    })
        .catch((err) => {
        pending = null;
        waiters.clear();
        reportLoadFailure(translate('cards.locationDictionaries'), err);
        return null;
    });
    return pending;
}
const listOf = (code) => (values && values[code]) || [];
function nodes() {
    if (tree)
        return tree;
    tree = new Map();
    CODES.forEach((code) => listOf(code).forEach((v) => tree.set(String(v.id), {
        id: String(v.id), code, parent: v.parent_id == null ? null : String(v.parent_id),
    })));
    return tree;
}
function chainOf(id) {
    const map = nodes();
    const out = [];
    let node = map.get(String(id));
    while (node && out.length < CODES.length + 1) {
        out.push(node.id);
        node = node.parent ? map.get(node.parent) : null;
    }
    return out;
}
const known = (id) => nodes().has(String(id));
const depthOf = (id) => chainOf(id).length;
const isInside = (id, ancestorId) => chainOf(id).slice(1).includes(String(ancestorId));
function insideOf(code, ancestorId) {
    if (!ancestorId)
        return [];
    return listOf(code).filter((v) => isInside(v.id, ancestorId));
}
export const regions = () => listOf('Region');
export const districts = (parentId) => insideOf('District', parentId);
export const cities = (parentId) => insideOf('City', parentId);
const nameOf = (code, id) => {
    if (!id)
        return '';
    const found = listOf(code).find((v) => String(v.id) === String(id));
    return found ? found.name : '';
};
const cityName = (id) => nameOf('City', id);
const districtName = (id) => nameOf('District', id);
function selectHTML(id, label, list, value, { empty = translate('cards.locationUnselected'), disabled = false } = {}) {
    return `<div class="field">
    <label>${esc(label)}</label>
    <select class="select" id="${id}" ${disabled ? 'disabled' : ''}>
      <option value="">${esc(empty)}</option>
      ${list.map((v) => `<option value="${v.id}" ${String(rec(value)) === String(v.id) ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
    </select>
  </div>`;
}
const rec = (v) => (v == null ? '' : v);
const levelOf = (id) => {
    const node = nodes().get(String(id));
    return node ? CODES.indexOf(node.code) : -1;
};
function nearestTo(id, code, selected) {
    const above = chainOf(id).slice(1);
    const stop = above.findIndex((ancestor) => selected.has(ancestor));
    if (stop < 0)
        return true;
    const rank = CODES.indexOf(code);
    return above.slice(0, stop)
        .every((between) => selected.has(between) || levelOf(between) > rank);
}
function optionsFor(card, code) {
    const own = card[FIELD[code]];
    const others = CODES
        .filter((other) => other !== code)
        .map((other) => card[FIELD[other]])
        .filter((id) => id && known(id) && !(own && isInside(id, own)));
    const selected = new Set(others.map(String));
    const linked = (id) => others.every((other) => isInside(id, other) || isInside(other, id));
    const list = listOf(code).filter((v) => known(v.id) && linked(v.id) && nearestTo(v.id, code, selected));
    if (own && !list.some((v) => String(v.id) === String(own))) {
        const found = listOf(code).find((v) => String(v.id) === String(own));
        if (found)
            return [found, ...list];
    }
    return list;
}
function blockerOf(card, code) {
    const picked = CODES
        .filter((other) => other !== code && card[FIELD[other]] && known(card[FIELD[other]]))
        .map((other) => card[FIELD[other]]);
    const deepest = picked.sort((a, b) => depthOf(b) - depthOf(a))[0];
    if (!deepest)
        return '';
    const node = nodes().get(String(deepest));
    return node ? nameOf(node.code, deepest) : '';
}
function levelHTML(card, code, label) {
    const list = optionsFor(card, code);
    const empty = translate('cards.locationUnselected');
    const blocker = card.regionId ? blockerOf(card, code) : '';
    let closed = translate('cards.regionFirst');
    if (card.regionId) {
        closed = blocker
            ? translate('cards.locationNothingIn', { value1: blocker })
            : translate('cards.locationNothingInside');
    }
    return selectHTML(INPUT[code], label, list, card[FIELD[code]], {
        disabled: !list.length,
        empty: list.length ? empty : closed,
    });
}
function addressPreview(card) {
    const top = ocAddressTop({
        city: cityName(card.cityId), district: districtName(card.districtId), microdistrict: card.microdistrict,
    });
    const bottom = ocAddressBottom(card);
    return [top, bottom].filter(Boolean).join(', ') || translate('cards.locationHint');
}
const BOTTOM = [
    ['fMicrodistrict', 'microdistrict', 'cardStreet'],
    ['fStreet', 'street', 'cardStreet'],
    ['fHouse', 'house', 'cardHouse'],
    ['fFlat', 'flat', 'cardFlat'],
];
function textFieldHTML(id, label, value, limit, placeholder = '') {
    return `<div class="field">
    <label>${esc(label)}</label>
    <input class="input" id="${id}" ${maxAttr(limit)} placeholder="${esc(placeholder)}" value="${esc(value || '')}">
  </div>`;
}
function cadastreHTML(card) {
    const note = card.cadastreNote;
    return `<div class="field sp-all cad-src">
    <span class="cad-src-tag">${translate('cards.cadastrePortal')}</span>
    <div class="inline-row cad-src-row">
      <span class="cad-src-eni" data-cadastre-eni>${card.eni ? esc(fmtEni(card.eni)) : translate('cards.cadastreNoEni')}</span>
      <button type="button" class="btn btn-primary location-source-action" id="btnCadastre" ${card.eni ? '' : 'disabled'}>
        ${translate('cards.cadastreFill')}</button>
      <span data-cadastre-note ${note && note.bad ? 'style="color:var(--danger)"' : 'class="muted"'}>${note ? esc(note.text) : ''}</span>
    </div>
  </div>`;
}
function instPlace(card) {
    const inst = card.institutionId ? getNode(card.institutionId) : null;
    if (!inst || inst.system)
        return null;
    const place = { region: inst.region || null, district: inst.district || null, city: inst.city || null };
    return place.region || place.district || place.city ? place : null;
}
function instMismatchHTML(card) {
    const place = instPlace(card);
    if (!place)
        return '';
    const differs = (ref, own) => ref && String(ref.id) !== String(own == null ? '' : own);
    if (!differs(place.region, card.regionId)
        && !differs(place.district, card.districtId)
        && !differs(place.city, card.cityId))
        return '';
    const where = [place.region, place.district, place.city].filter(Boolean).map((v) => v.name).join(', ');
    return `<div class="field sp-all">
    <span class="field-hint" style="color:var(--warn)" data-inst-place>${esc(translate('cards.locationInstitutionElsewhere', { value1: where }))}</span>
  </div>`;
}
function droppedHTML(card) {
    const dropped = card.placeDropped;
    if (!dropped || !dropped.value)
        return '';
    return `<div class="field sp-all">
    <span class="field-hint" style="color:var(--warn)" data-place-dropped>${esc(translate('cards.locationDropped', { value1: dropped.value, value2: dropped.because }))}</span>
  </div>`;
}
export function locationFieldsHTML(card) {
    const gps = card.gps || {};
    return `<div class="grid g-3 g-roomy">
    ${cadastreHTML(card)}
    ${instMismatchHTML(card)}
    ${droppedHTML(card)}

    ${levelHTML(card, 'Region', translate('cards.region'))}
    ${levelHTML(card, 'City', translate('cards.cityVillage'))}
    ${levelHTML(card, 'District', translate('cards.district'))}

    ${textFieldHTML('fMicrodistrict', translate('cards.microdistrict'), card.microdistrict, 'cardStreet')}
    ${textFieldHTML('fStreet', translate('cards.street'), card.street, 'cardStreet')}
    ${textFieldHTML('fHouse', translate('cards.house'), card.house, 'cardHouse')}
    ${textFieldHTML('fFlat', translate('cards.apartment'), card.flat, 'cardFlat')}

    <div class="field sp-2">
      <label>${translate('cards.recordAddress')}</label>
      <div class="addr-sum" data-addr-sum>${esc(addressPreview(card))}</div>
      <span class="field-hint">${translate('cards.recordAddressHint')}</span>
    </div>

    <div class="field">
      <label>${translate('cards.latitude')}</label>
      <input class="input" id="fLat" type="number" step="0.000001" min="-90" max="90"
        value="${esc(gps.lat == null ? '' : gps.lat)}">
    </div>

    <div class="field">
      <label>${translate('cards.longitude')}</label>
      <input class="input" id="fLon" type="number" step="0.000001" min="-180" max="180"
        value="${esc(gps.lon == null ? '' : gps.lon)}">
    </div>
  </div>`;
}
export function locationValues(s, card = {}) {
    const num = (sel) => {
        const raw = (s.$(sel).value || '').trim();
        if (raw === '')
            return null;
        const value = Number(raw);
        return Number.isFinite(value) ? value : null;
    };
    const lat = num('#fLat');
    const lon = num('#fLon');
    const pick = (sel, own) => {
        const el = s.$(sel);
        if (!el || !values)
            return own == null ? null : own;
        return el.value ? +el.value : null;
    };
    const text = (sel) => {
        const el = s.$(sel);
        return el ? el.value.trim() : '';
    };
    return {
        regionId: pick('#fRegion', card.regionId),
        districtId: pick('#fDistrict', card.districtId),
        cityId: pick('#fCity', card.cityId),
        microdistrict: text('#fMicrodistrict'),
        street: text('#fStreet'),
        house: text('#fHouse'),
        flat: text('#fFlat'),
        addressSource: card.cadastreFill ? 'Cadastre' : 'Manual',
        cadastre: card.cadastreFill || null,
        gps: lat == null || lon == null ? null : { lat, lon },
    };
}
const CASCADE = ['fRegion', 'fCity', 'fDistrict'];
function rerenderKeepingInput(scope, rerender, fresh = []) {
    keepDraft(scope, rerender, { skipIds: [...CASCADE, ...fresh] });
}
function forgetCadastre(card) {
    card.cadastreFill = null;
    card.cadastreNote = null;
}
function bindBottomFields(scope, card) {
    BOTTOM.forEach(([id, field]) => {
        const el = scope.$('#' + id);
        if (!el)
            return;
        el.oninput = () => {
            forgetCadastre(card);
            card[field] = el.value.trim();
            const sum = scope.$('[data-addr-sum]');
            if (sum)
                sum.textContent = addressPreview(card);
            const note = scope.$('[data-cadastre-note]');
            if (note)
                note.textContent = '';
        };
    });
}
const refId = (ref) => (ref ? ref.id : null);
function dropOrphans(card) {
    if (!card.regionId) {
        card.districtId = null;
        card.cityId = null;
        return;
    }
    const picked = CODES.map((code) => ({ code, id: card[FIELD[code]] })).filter((p) => p.id);
    if (!values || picked.some((p) => !known(p.id)))
        return;
    let kept = null;
    picked.sort((a, b) => depthOf(a.id) - depthOf(b.id)).forEach((p) => {
        if (kept && !isInside(p.id, kept)) {
            card[FIELD[p.code]] = null;
            return;
        }
        kept = p.id;
    });
}
function alignTo(card, id) {
    if (!values || !known(id))
        return;
    const adopt = (from) => chainOf(from).forEach((up) => {
        const node = nodes().get(up);
        if (node)
            card[FIELD[node.code]] = +up;
    });
    const chain = new Set(chainOf(id));
    CODES.forEach((code) => {
        const own = card[FIELD[code]];
        if (own && !chain.has(String(own)) && !(known(own) && isInside(own, id))) {
            card[FIELD[code]] = null;
        }
    });
    CODES.forEach((code) => { if (card[FIELD[code]])
        adopt(card[FIELD[code]]); });
    adopt(id);
    fillSingles(card);
}
function fillSingles(card) {
    CODES.forEach((code) => {
        if (card[FIELD[code]])
            return;
        const only = optionsFor(card, code);
        if (only.length === 1)
            card[FIELD[code]] = +only[0].id;
    });
}
async function askCadastre(scope, card, rerender, eni, button) {
    const note = scope.$('[data-cadastre-note]');
    button.disabled = true;
    if (note) {
        note.textContent = translate('cards.cadastreAsking');
        note.style.color = '';
    }
    try {
        const found = await apiGet(`/cadastre/address?eni=${encodeURIComponent(eni)}`);
        card.placeDropped = null;
        card.regionId = refId(found.region);
        card.districtId = refId(found.district);
        card.cityId = refId(found.city);
        dropOrphans(card);
        card.microdistrict = found.microdistrict || '';
        card.street = found.street || '';
        card.house = found.house || '';
        card.flat = found.flat || '';
        card.cadastreFill = { eni: found.eni || eni, address: found.address || '', addressKg: found.address_kg || '' };
        card.cadastreNote = { text: found.address || '' };
        rerenderKeepingInput(scope, rerender, BOTTOM.map(([id]) => id));
    }
    catch (e) {
        card.cadastreNote = { text: e.message, bad: true };
        if (note) {
            note.textContent = e.message;
            note.style.color = 'var(--danger)';
        }
        button.disabled = false;
    }
}
function bindCadastre(scope, card, rerender) {
    const button = scope.$('#btnCadastre');
    if (!button)
        return;
    const field = scope.$('#fEni');
    const eni = () => (field ? parseEni(field.value) : card.eni || '');
    const show = () => {
        const code = eni();
        button.disabled = !code;
        const shown = scope.$('[data-cadastre-eni]');
        if (shown)
            shown.textContent = code ? fmtEni(code) : translate('cards.cadastreNoEni');
    };
    if (field)
        field.addEventListener('input', show);
    queueMicrotask(show);
    button.onclick = () => {
        const code = eni();
        if (code)
            askCadastre(scope, card, rerender, code, button);
    };
}
function droppedNote(card, before, code) {
    const lost = before
        .filter((p) => p.code !== code && p.id && !card[FIELD[p.code]] && known(p.id))
        .map((p) => nameOf(p.code, p.id))
        .filter(Boolean);
    if (!lost.length)
        return null;
    return { value: lost.join(', '), because: nameOf(code, card[FIELD[code]]) };
}
export function bindLocationFields(scope, card, rerender) {
    const set = (field, value) => {
        forgetCadastre(card);
        card[field] = value;
        rerenderKeepingInput(scope, rerender);
    };
    bindBottomFields(scope, card);
    bindCadastre(scope, card, rerender);
    CODES.forEach((code) => {
        const el = scope.$('#' + INPUT[code]);
        if (!el)
            return;
        el.onchange = () => {
            const picked = el.value ? +el.value : null;
            const before = CODES.map((other) => ({ code: other, id: card[FIELD[other]] }));
            card[FIELD[code]] = picked;
            if (picked)
                alignTo(card, picked);
            else
                dropOrphans(card);
            card.placeDropped = picked ? droppedNote(card, before, code) : null;
            set(FIELD[code], card[FIELD[code]]);
        };
    });
}
