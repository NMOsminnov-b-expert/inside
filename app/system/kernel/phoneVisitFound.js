import { t } from '../localization/index.js';
import { esc } from './dom.js';
import { loadUnassigned, otherCategory } from './unassignedPhotos.js';
import { uploadCardFile } from './fileUpload.js';
import { thumbUrl } from './photoSize.js';
import { confirmDialog } from './dialog.js';
import { VI, sheet, sheetHead } from './phoneVisitKit.js';
import { addFound, saveFound, deleteFound, submitFound, isoDay, sectionsFor, fieldShown, isFilled, isLive } from './phoneInspections.js';
const BUILDING_KIND = 3000;
const CAR_KEYS = ['make', 'model', 'plate', 'vin'];
export function foundTitle(f) {
    const x = f.data || {};
    if (f.kind === 'vehicle')
        return [[x.make, x.model].filter(Boolean).join(' '), x.plate].filter(Boolean).join(' · ') || t('visit.foundCar');
    return [x.letter ? `${t('cards.letter')} ${x.letter}` : '', x.name].filter(Boolean).join(' · ') || t('visit.foundBuilding');
}
const carFields = () => sectionsFor('vehicle').flatMap((s) => s.fields || []).filter((f) => f.code !== 'note');
function fieldHTML(f, value, ro) {
    const dis = ro ? ' disabled' : '';
    const label = `<small>${esc(f.label)}</small>`;
    if (f.type === 'single') {
        return `<label class="iv-in2 iv-lab">${label}<select class="iv-pick" data-iv-ff="${esc(f.code)}"${dis}><option value="">${esc(t('mobile.screen.notSet'))}</option>${(f.options || []).map((o) => `<option value="${esc(o.id)}"${String(o.id) === String(value) ? ' selected' : ''}>${esc(o.name)}</option>`).join('')}</select></label>`;
    }
    if (f.type === 'unit_number') {
        const units = f.units || [];
        const unit = value?.unit ?? units[0]?.id ?? '';
        return `<label class="iv-in2 iv-lab">${label}<span class="iv-pair"><input inputmode="decimal" data-iv-ff="${esc(f.code)}" value="${esc(value?.value ?? '')}" placeholder="${esc(t('mobile.screen.notSet'))}"${dis}>
      ${units.length ? `<select class="iv-pick" data-iv-ff-unit="${esc(f.code)}" aria-label="${esc(t('visit.rep.unit'))}"${dis}>${units.map((u) => `<option value="${esc(u.id)}"${String(u.id) === String(unit) ? ' selected' : ''}>${esc(u.name)}</option>`).join('')}</select>` : ''}</span></label>`;
    }
    return `<label class="iv-in2 iv-lab">${label}<input ${f.type === 'number' ? 'inputmode="decimal"' : 'type="text"'} data-iv-ff="${esc(f.code)}" value="${esc(value ?? '')}" placeholder="${esc(t('mobile.screen.notSet'))}"${dis}></label>`;
}
const numOf = (s) => { const n = Number(String(s).replace(/\s/g, '').replace(',', '.')); return String(s).trim() === '' || !Number.isFinite(n) ? null : n; };
export function readFound(root, kind, fields = [], base = {}) {
    const val = (k) => root.querySelector(`[data-iv-fd="${k}"]`)?.value.trim() || '';
    const note = val('note');
    if (kind !== 'vehicle') {
        return { ...base, item_kind_id: base.item_kind_id ?? BUILDING_KIND, residential: !!root.querySelector('[data-iv-fd="residential"]')?.checked,
            name: val('name') || null, letter: val('letter') || null, note: note || null };
    }
    const out = { ...base, note: note || null };
    CAR_KEYS.forEach((k) => { out[k] = val(k) || null; });
    out.name = [out.make, out.model].filter(Boolean).join(' ') || null;
    const extra = {};
    fields.forEach((f) => {
        const el = root.querySelector(`[data-iv-ff="${f.code}"]`);
        if (!el)
            return;
        const raw = el.value;
        let v = null;
        if (f.type === 'single')
            v = raw === '' ? null : (Number.isFinite(Number(raw)) ? Number(raw) : raw);
        else if (f.type === 'unit_number') {
            const n = numOf(raw);
            v = n == null ? null : { value: n, unit: root.querySelector(`[data-iv-ff-unit="${f.code}"]`)?.value || null };
        }
        else if (f.type === 'number')
            v = numOf(raw);
        else
            v = raw.trim() || null;
        if (isFilled(v))
            extra[f.code] = v;
    });
    out.fields = extra;
    return out;
}
export function openFoundSheet({ visit, photoIds = [], kind, found = null, letter = false, onDone, toast }) {
    const car = kind === 'vehicle';
    const data = found?.data || {};
    const state = found?.state || 'new';
    const ro = !(state === 'new' || state === 'draft') || !isLive(visit);
    const dis = ro ? ' disabled' : '';
    const fields = car ? carFields().filter((f) => fieldShown(f, data.fields || {}) && f.type !== 'multi') : [];
    const input = (key, label, { mode = 'text', max = 120 } = {}) => `<label class="iv-in2 iv-lab"><small>${esc(t(label))}</small><input type="text" inputmode="${mode}" data-iv-fd="${key}" value="${esc(data[key] ?? '')}" maxlength="${max}" autocomplete="off" placeholder="${esc(t('mobile.screen.notSet'))}"${dis}></label>`;
    const stateNote = state === 'new' || state === 'draft' ? t(car ? 'visit.found.carInfo' : 'visit.found.buildingInfo')
        : [t(`visit.found.${state}`), found.reason].filter(Boolean).join(': ');
    const html = `${sheetHead(t(car ? 'visit.found.carTitle' : letter ? 'visit.found.letterTitle' : 'visit.found.buildingTitle'))}
    <div class="modal-body pflow-body">
      <div class="iv-info">${esc(stateNote)}</div>
      ${car ? `<h4 class="pfl-h">${esc(t('visit.found.car'))}</h4>
        <div class="iv-group">${input('make', 'visit.found.make')}${input('model', 'visit.found.model')}${input('plate', 'visit.found.plate', { max: 20 })}${input('vin', 'visit.found.vin', { max: 17 })}</div>
        ${fields.length ? `<h4 class="pfl-h">${esc(t('visit.f.onSite'))}</h4><div class="iv-group">${fields.map((f) => fieldHTML(f, (data.fields || {})[f.code], ro)).join('')}</div>` : ''}`
        : `<div class="iv-group">${input('name', 'visit.found.name')}${input('letter', 'visit.found.letter', { max: 10 })}
        <label class="iv-toggle iv-toggle-in"><span>${esc(t('visit.found.residential'))}</span><input type="checkbox" role="switch" data-iv-fd="residential"${data.residential ? ' checked' : ''}${dis}></label></div>`}
      <h4 class="pfl-h">${esc(t('visit.found.note'))}</h4>
      <label class="iv-in2"><span class="sr-only">${esc(t('visit.found.note'))}</span><textarea rows="2" data-iv-fd="note" placeholder="${esc(t('visit.found.notePh'))}"${dis}>${esc(data.note || '')}</textarea></label>
      <div class="iv-found-images"></div>
      ${ro ? '' : `<label class="iv-in2 iv-lab"><small>${esc(t('visit.found.shots'))}</small>
        <input type="file" accept="image/*" multiple data-iv-images></label><div class="iv-foot${found ? ' iv-foot2' : ''}">${found ? `<button type="button" class="btn btn-danger" data-iv-del>${esc(t('cards.delete'))}</button>` : ''}<button type="button" class="btn btn-primary" data-iv-save>${esc(t('cards.save'))}</button></div>
        ${found ? `<div class="pfl-list"><button type="button" class="pfl-row" data-iv-submit><span class="pfl-ic" data-tone="green">${VI.check}</span><span class="pfl-tx"><b>${esc(t('visit.found.submit'))}</b><small>${esc(t('visit.found.submitHint'))}</small></span><span class="pfl-ch">${VI.arrow}</span></button></div>` : ''}`}
    </div>`;
    sheet(html, (back, close) => {
        const attached = new Set((Array.isArray(data.photo_ids) ? data.photo_ids : []).map(Number));
        const available = new Set((photoIds || []).map(Number));
        const gallery = back.querySelector('.iv-found-images');
        if (available.size && visit.card?.id)
            loadUnassigned(visit.card).then(files => {
                if (!gallery.isConnected)
                    return;
                const photos = files.filter(f => f.dataUrl && available.has(Number(f.docId)) && (!ro || attached.has(Number(f.docId))));
                gallery.innerHTML = photos.map(f => `<label title="${esc(f.name)}">
        <input type="checkbox" value="${esc(f.docId)}" ${attached.has(Number(f.docId)) ? 'checked' : ''}${dis}>
        <img src="${esc(thumbUrl(f.dataUrl))}" alt="${esc(f.name || t('cards.photo'))}"></label>`).join('');
            });
        if (ro)
            return;
        const body = back.querySelector('.modal-body');
        const fail = (err, b) => { if (b)
            b.disabled = false; toast?.(err.message || t('visit.actionError'), 'warn'); };
        const valid = () => {
            const d = readFound(body, kind, fields, data);
            if (car ? !(d.make || d.model || d.plate) : !(d.name || d.letter) || (letter && !d.letter)) {
                toast?.(t(car ? 'visit.found.needCar' : letter ? 'visit.found.needLetter' : 'visit.found.needName'), 'warn');
                return null;
            }
            return d;
        };
        const inputFiles = back.querySelector('[data-iv-images]');
        const uploaded = new Map();
        const store = async (d) => {
            const buttons = back.querySelectorAll('[data-iv-save],[data-iv-submit],[data-iv-del],[data-iv-images]');
            buttons.forEach(b => { b.disabled = true; });
            try {
                gallery.querySelectorAll('input').forEach(c => c.checked ? attached.add(Number(c.value)) : attached.delete(Number(c.value)));
                const files = [...(inputFiles.files || [])];
                if (files.length) {
                    const cat = await otherCategory(visit.card.type?.code);
                    if (!cat)
                        throw new Error(t('cards.photoCategoryMissing', { value1: 'Прочее' }));
                    for (const file of files) {
                        if (!uploaded.has(file)) {
                            const doc = await uploadCardFile(visit.card.id, file, { categoryId: cat.id, docDate: isoDay() });
                            uploaded.set(file, doc.id);
                        }
                        attached.add(uploaded.get(file));
                    }
                }
                if (attached.size || data.photo_ids)
                    d.photo_ids = [...attached];
                return await (found ? saveFound(found.id, d) : addFound(visit.id, { kind: car ? 'vehicle' : 'building', data: d }));
            }
            catch (e) {
                buttons.forEach(b => { b.disabled = false; });
                throw e;
            }
        };
        back.querySelector('[data-iv-save]').onclick = async (e) => {
            const d = valid();
            if (!d)
                return;
            const b = e.currentTarget;
            b.disabled = true;
            try {
                await store(d);
                close();
                toast?.(t('visit.found.saved'), 'ok');
                onDone?.();
            }
            catch (err) {
                fail(err, b);
            }
        };
        back.querySelector('[data-iv-del]')?.addEventListener('click', async (e) => {
            const b = e.currentTarget;
            if (!await confirmDialog({ title: t('visit.found.delTitle'), text: foundTitle(found), okLabel: t('cards.delete'), danger: true }))
                return;
            b.disabled = true;
            try {
                await deleteFound(found.id);
                close();
                onDone?.();
            }
            catch (err) {
                fail(err, b);
            }
        });
        back.querySelector('[data-iv-submit]')?.addEventListener('click', async (e) => {
            const d = valid();
            if (!d)
                return;
            const b = e.currentTarget;
            b.disabled = true;
            try {
                await store(d);
                await submitFound(found.id);
                close();
                toast?.(t('visit.found.sent'), 'ok');
                onDone?.();
            }
            catch (err) {
                back.querySelectorAll('[data-iv-save],[data-iv-del],[data-iv-images]').forEach(el => { el.disabled = false; });
                fail(err, b);
            }
        });
    });
}
export const submitDrafts = (list) => Promise.all((list || []).filter((f) => f.state === 'draft').map((f) => submitFound(f.id)));
