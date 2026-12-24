import { t, getFormatLocale } from '../localization/index.js';
import { esc } from './dom.js';
import { openModal } from './dialog.js';
import { groupHeadHTML, ringHTML, CHEV } from './phoneKit.js';
import { queueValue, dropValue, waitingFor, isTransient } from './valueQueue.js';
import { sectionsFor, itemOf, myValues, myReview, myPhotos, fieldShown, fieldProgress, valueLabel, isFilled, putValues, isLive, VISIT, inspections } from './phoneInspections.js';
import { VI, coHTML } from './phoneVisit.js';
import { voiceNotesHTML, bindVoiceNotes } from '../pages/inspector/voiceNotes.js';
const NOTE = 'note';
const tile = (tone, text) => `<span class="ps-sq ps-num" style="--c:var(--tone-${tone})">${esc(text)}</span>`;
const fmt = (field, value) => valueLabel(field, value, { yes: t('visit.f.yes'), no: t('visit.f.no'), locale: getFormatLocale() });
export function itemKind(item, oi, typeId = '') {
    const code = String(item?.kind?.code || '').toLowerCase();
    const type = String(typeId || '').toLowerCase();
    if (['building', 'land', 'vehicle', 'equipment'].includes(code))
        return code;
    if (type === 'vehicle' || type === 'vehicles' || /vehicle|ts\b/.test(code))
        return 'vehicle';
    if (type === 'mechanisms' || /equip|mechan/.test(code))
        return 'equipment';
    if (oi?.card === 'land' || /land|участ/.test(code))
        return 'land';
    return 'building';
}
export function itemState(d, oi, typeId) {
    const item = itemOf(d?.summary, oi.id);
    const sections = sectionsFor(itemKind(item, oi, typeId)).map((s) => ({ ...s, fields: (s.fields || []).filter((f) => f.code !== NOTE) })).filter((s) => s.fields.length);
    const values = { ...myValues(item), ...waitingFor(d?.visit?.id, oi.id), ...(d?.pending?.[oi.id] || {}) };
    return { item, sections, values, progress: fieldProgress(sections, values) };
}
export function visitChecks(d, items) {
    return items.flatMap((oi) => {
        const { progress } = itemState(d, oi, d.visit?.card?.type?.code || '');
        const title = [oi.letter, oi.name].filter(Boolean).join(' · ') || '#' + oi.id;
        return progress.req ? [{ title, sub: t('visit.f.reqLeft', { n: progress.req }) }] : [];
    });
}
const sectionSub = (sec, values) => sec.fields.filter((f) => fieldShown(f, values) && isFilled(values[f.code])).map((f) => fmt(f, values[f.code])).join(', ');
export function itemReady(d, oi, photos = 0, typeId = d?.visit?.card?.type?.code || '') {
    const { item, progress } = itemState(d, oi, typeId);
    const review = myReview(item);
    if (review && review.accepted === false)
        return false;
    return Math.max(photos, myPhotos(item)) > 0 && !progress.req;
}
export function oiFieldsHTML(d, oi, typeId, kindLabel = '') {
    const { item, sections, values, progress } = itemState(d, oi, typeId);
    if (!sections.length)
        return `<p class="ps-note">${esc(t('visit.f.noFields'))}</p>${noteHTML(d, oi, values)}`;
    const tone = progress.req ? 'amber' : progress.n >= progress.m ? 'green' : 'blue';
    const review = myReview(item);
    const returned = review && review.accepted === false && review.reason
        ? `<div class="iv-warn"><b>${esc(t('visit.st.returned'))}</b> — ${esc(t('visit.codSays', { reason: review.reason }))}</div>` : '';
    return `${kindLabel ? `<div class="iv-plate"><small>${esc(t('visit.f.kindFixed'))}</small><b>${esc(kindLabel)}</b></div>` : ''}
    <div class="iv-prog">${ringHTML(progress.n, progress.m, tone)}<span>${esc(t('visit.f.filled', { n: progress.n, m: progress.m }))}${progress.req ? ` · <b class="iv-amber-t">${esc(t('visit.f.reqLeft', { n: progress.req }))}</b>` : ''}</span></div>
    ${returned}${coHTML(d, oi.id)}
    <div class="ps-gl">${sections.map((sec, i) => {
        const p = fieldProgress([sec], values);
        const sub = sectionSub(sec, values);
        return `<button type="button" class="ps-r" data-iv-sec="${i}">${tile(p.m && p.n >= p.m ? 'green' : 'blue', String(i + 1).padStart(2, '0'))}
        <span class="ps-tx"><b>${esc(sec.title)}</b><small>${esc(sub || t('visit.f.notFilled'))}</small>${p.req ? `<small class="iv-amber">${esc(t('visit.f.reqLeft', { n: p.req }))}</small>` : ''}</span>
        ${p.m && p.n >= p.m ? `<span class="iv-ok">${VI.check}</span>` : ''}${CHEV}</button>`;
    }).join('')}</div>
    ${noteHTML(d, oi, values)}`;
}
function noteHTML(d, oi, values) {
    const live = isLive(d.visit);
    const note = values[NOTE];
    return `${groupHeadHTML(t('visit.f.note'))}<div class="ps-gl"><button type="button" class="ps-r iv-note"${live ? ' data-iv-note-edit' : ' disabled'}>
    <span class="ps-tx">${note ? `<b class="iv-note-t">${esc(note)}</b>` : `<small>${esc(t(live ? 'visit.f.noteEmpty' : 'visit.f.noteNone'))}</small>`}</span></button></div>${voiceNotesHTML(d, oi)}`;
}
export function sectionScreenHTML(d, oi, typeId, idx, place) {
    const { sections, values } = itemState(d, oi, typeId);
    const sec = sections[idx];
    if (!sec)
        return '';
    const live = isLive(d.visit);
    return `<h1 class="ps-big">${esc(sec.title)}</h1><p class="ps-sub">${esc([place, t(live ? 'visit.f.savedAtOnce' : 'visit.f.readOnly')].filter(Boolean).join(' · '))}</p>
    <div class="ps-gl flat">${sec.fields.filter((f) => fieldShown(f, values)).map((f) => {
        const v = values[f.code];
        return `<button type="button" class="ps-r"${live ? ` data-iv-field="${esc(f.code)}"` : ' disabled'}><span class="ps-l">${esc(f.label)}${f.required ? ' <span class="iv-req">*</span>' : ''}</span>
        <span class="ps-v${isFilled(v) ? '' : ' w'}">${esc(isFilled(v) ? fmt(f, v) : t('mobile.screen.notSet'))}</span></button>`;
    }).join('')}</div>
    ${sec.fields.some((f) => f.required) ? `<p class="ps-note">${esc(t('visit.f.reqNote'))}</p>` : ''}`;
}
const TICK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
function sheetBodyHTML(f, value) {
    const head = `<div class="pel-head"><button type="button" data-pel-cancel>${esc(t('cards.cancel'))}</button><b>${esc(f.label)}</b><button type="button" data-pel-close>${esc(t('cards.phone.done'))}</button></div>`;
    const foot = `<div class="pel-foot"><button type="button" class="btn" data-pel-clear>${esc(t('visit.f.clear'))}</button></div>`;
    if (f.type === 'single' || f.type === 'multi' || f.type === 'bool') {
        const opts = f.type === 'bool' ? [{ id: true, name: t('visit.f.yes') }, { id: false, name: t('visit.f.no') }] : f.options || [];
        const on = (id) => (f.type === 'multi' ? [].concat(value ?? []).map(String).includes(String(id)) : String(value) === String(id) && isFilled(value));
        return `${head}<div class="pel-opts" role="group" aria-label="${esc(f.label)}">${opts.map((o) => `<button type="button" data-pel-opt="${esc(String(o.id))}" aria-pressed="${on(o.id)}">${esc(o.name)}${TICK}</button>`).join('')}</div>${foot}`;
    }
    if (f.type === 'unit_number') {
        const units = f.units || [];
        const unit = value?.unit ?? units[0]?.id ?? '';
        return `${head}<div class="iv-sheet-in"><div class="iv-in"><input inputmode="decimal" data-pel-num value="${esc(value?.value ?? '')}" aria-label="${esc(f.label)}"></div>
      <div class="insp-segs iv-seg${Math.min(units.length, 3) || 2}" role="radiogroup">${units.map((u) => `<button type="button" role="radio" class="insp-seg" data-pel-unit="${esc(String(u.id))}" aria-checked="${String(u.id) === String(unit)}" aria-selected="${String(u.id) === String(unit)}">${esc(u.name)}</button>`).join('')}</div></div>${foot}`;
    }
    const num = f.type === 'number';
    return `${head}<div class="iv-sheet-in"><div class="iv-in${num ? '' : ' iv-in-text'}">${num
        ? `<input inputmode="decimal" data-pel-num value="${esc(value ?? '')}" aria-label="${esc(f.label)}">`
        : `<textarea rows="4" data-pel-text aria-label="${esc(f.label)}">${esc(value ?? '')}</textarea>`}</div></div>${foot}`;
}
export function openFieldSheet(f, value, onSave) {
    let next = value;
    const parse = (s) => { const n = Number(String(s).replace(/\s/g, '').replace(',', '.')); return String(s).trim() === '' ? null : Number.isFinite(n) ? n : NaN; };
    openModal(sheetBodyHTML(f, value), {
        dismiss: (close) => close(),
        history: true,
        onMount(back, close) {
            const modal = back.querySelector('.modal');
            modal.classList.add('modal-sheet', 'pel', 'iv-pel');
            const done = () => {
                const num = modal.querySelector('[data-pel-num]');
                const text = modal.querySelector('[data-pel-text]');
                if (num) {
                    const n = parse(num.value);
                    if (Number.isNaN(n)) {
                        num.setAttribute('aria-invalid', 'true');
                        num.focus();
                        return;
                    }
                    next = f.type === 'unit_number' ? (n == null ? null : { value: n, unit: modal.querySelector('[data-pel-unit][aria-checked=true]')?.dataset.pelUnit ?? null }) : n;
                }
                if (text)
                    next = text.value.trim() || null;
                close();
                if (JSON.stringify(next ?? null) !== JSON.stringify(value ?? null))
                    onSave(next);
            };
            modal.addEventListener('click', (e) => {
                const b = e.target.closest?.('button');
                if (!b || !modal.contains(b))
                    return;
                if (b.hasAttribute('data-pel-cancel'))
                    close();
                else if (b.hasAttribute('data-pel-close'))
                    done();
                else if (b.hasAttribute('data-pel-clear')) {
                    close();
                    if (isFilled(value))
                        onSave(null);
                }
                else if (b.dataset.pelUnit != null)
                    modal.querySelectorAll('[data-pel-unit]').forEach((u) => { const on = u === b; u.setAttribute('aria-checked', String(on)); u.setAttribute('aria-selected', String(on)); });
                else if (b.dataset.pelOpt != null) {
                    const raw = b.dataset.pelOpt;
                    const id = f.type === 'bool' ? raw === 'true' : Number.isFinite(Number(raw)) ? Number(raw) : raw;
                    if (f.type === 'multi') {
                        const list = [].concat(next ?? []);
                        const at = list.findIndex((x) => String(x) === String(id));
                        if (at >= 0)
                            list.splice(at, 1);
                        else
                            list.push(id);
                        next = list.length ? list : null;
                        b.setAttribute('aria-pressed', String(at < 0));
                    }
                    else {
                        next = id;
                        done();
                    }
                }
            });
            modal.querySelector('[data-pel-num], [data-pel-text]')?.focus();
        },
    });
}
export async function saveValue(d, oi, code, value, { render, toast, onVisitChange }) {
    d.pending ||= {};
    d.pending[oi.id] = { ...(d.pending[oi.id] || {}), [code]: value };
    render();
    const accept = (row) => {
        if (d.visit.state?.id === VISIT.assigned) {
            d.visit.state = { id: VISIT.work };
            inspections.set({ visits: null });
            onVisitChange?.();
        }
        if (row && d.summary) {
            const items = d.summary.items || (d.summary.items = []);
            const at = items.findIndex((x) => String(x.card_item_id) === String(oi.id));
            if (at >= 0)
                items[at] = row;
            else
                items.push(row);
        }
    };
    try {
        accept(await putValues(d.visit.id, oi.id, { [code]: value }));
        if (d.pending[oi.id])
            delete d.pending[oi.id][code];
        dropValue(d.visit.id, oi.id, code);
        render();
    }
    catch (e) {
        if (d.pending[oi.id])
            delete d.pending[oi.id][code];
        if (isTransient(e)) {
            queueValue(d.visit.id, oi.id, code, value, (row) => { accept(row); render(); });
            render();
            toast?.(t('visit.f.kept'), 'info');
            return;
        }
        render();
        toast?.(e.message || t('visit.actionError'), 'warn');
    }
}
export const NOTE_FIELD = () => ({ code: NOTE, label: t('visit.f.note'), type: 'text' });
export function inlineFieldsHTML(d, oi, typeId) {
    const { sections, values, progress } = itemState(d, oi, typeId);
    if (!sections.length)
        return noteHTML(d, oi, values);
    const live = isLive(d.visit);
    return `<div class="iv-prog">${ringHTML(progress.n, progress.m, progress.req ? 'amber' : 'blue')}<span>${esc(t('visit.f.filled', { n: progress.n, m: progress.m }))}</span></div>
    ${groupHeadHTML(t('visit.f.onSite'))}
    <div class="ps-gl flat">${sections.flatMap((s) => s.fields).filter((f) => fieldShown(f, values)).map((f) => {
        const v = values[f.code];
        return `<button type="button" class="ps-r"${live ? ` data-iv-field="${esc(f.code)}" data-iv-oi="${esc(oi.id)}"` : ' disabled'}><span class="ps-l">${esc(f.label)}${f.required ? ' <span class="iv-req">*</span>' : ''}</span>
        <span class="ps-v${isFilled(v) ? '' : ' w'}">${esc(isFilled(v) ? fmt(f, v) : t('mobile.screen.notSet'))}</span></button>`;
    }).join('')}</div>
    ${noteHTML(d, oi, values)}`;
}
export const findField = (d, oi, typeId, code) => (code === NOTE ? NOTE_FIELD() : itemState(d, oi, typeId).sections.flatMap((s) => s.fields).find((f) => f.code === code) || null);
export function bindVisitFields(ctx, root, d, { go, toast }) {
    const oi = ctx.oi;
    if (!d || !oi)
        return;
    const typeId = d.visit?.card?.type?.code || '';
    const callbacks = { render: () => ctx.render(), toast, onVisitChange: ctx.onVisitChange };
    bindVoiceNotes(root, d, oi, callbacks);
    root.querySelectorAll('[data-iv-sec]').forEach((b) => b.addEventListener('click', () => go({ vsec: b.dataset.ivSec })));
    root.querySelectorAll('[data-iv-field]').forEach((b) => b.addEventListener('click', () => {
        const f = findField(d, oi, typeId, b.dataset.ivField);
        if (!f)
            return;
        const { values } = itemState(d, oi, typeId);
        openFieldSheet(f, values[f.code], (v) => saveValue(d, oi, f.code, v, callbacks));
    }));
    root.querySelector('[data-iv-note-edit]')?.addEventListener('click', () => {
        const f = NOTE_FIELD();
        openFieldSheet(f, itemState(d, oi, typeId).values[NOTE], (v) => saveValue(d, oi, NOTE, v, callbacks));
    });
}
