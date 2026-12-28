import { t } from '../localization/index.js';
import { esc } from './dom.js';
import { openModal } from './dialog.js';
const ICON = (d, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
export const VI = {
    phone: ICON('M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2'),
    mail: ICON('M3 6h18v12H3zM3 7l9 6 9-6'),
    camera: ICON('M4 8h3l2-3h6l2 3h3v11H4zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8z'),
    gallery: ICON('M3 4h18v16H3zM3 16l5-5 4 4 4-5 5 6M13 8a1 1 0 1 1-2 0 1 1 0 1 1 2 0'),
    plus: ICON('M12 5v14M5 12h14'),
    doc: ICON('M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6'),
    house: ICON('M4 21V8l8-5 8 5v13M9 21v-6h6v6'),
    car: ICON('M3 7h11v9H3zM14 10h4l3 3v3h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z'),
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    flag: ICON('M6 21V4M6 5h11l-2 4 2 4H6'),
    clock: ICON('M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3 2'),
    cross: ICON('M6 6l12 12M18 6 6 18'),
    close: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    arrow: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>',
};
export const tile = (tone, icon) => `<span class="ps-sq ps-num" style="--c:var(--tone-${tone})">${icon}</span>`;
export const chipHTML = (tone, text) => `<span class="chip chip-${tone}"><i></i><span class="chip-txt">${esc(text)}</span></span>`;
export const actRow = (attr, label, icon = VI.plus) => `<button type="button" class="ps-r iv-act" ${attr}><span class="ps-sq" aria-hidden="true">${icon}</span><span class="ps-tx"><b>${esc(label)}</b></span></button>`;
export function sheetHead(title) {
    return `<div class="modal-head pfl-head pms-head"><span class="pfl-x" aria-hidden="true"></span><b>${esc(title)}</b>
    <button type="button" class="pfl-x" data-modal-cancel aria-label="${esc(t('common.close'))}">${VI.close}</button></div>`;
}
export function sheet(html, onMount) {
    return openModal(html, {
        dismiss: (close) => close(),
        history: true,
        drag: true,
        onMount(back, close) {
            back.querySelector('.modal').classList.add('modal-sheet', 'pflow', 'iv-sheet');
            back.querySelector('[data-modal-cancel]').onclick = () => close();
            onMount(back, close);
        },
    });
}
export const optionsHTML = (list, name, on = null) => `<div class="iv-reasons" role="radiogroup">${list.map((r) => `<button type="button" role="radio" aria-checked="${String(r.id) === String(on)}" data-iv-reason="${esc(r.id)}" data-iv-group="${name}"><span>${esc(r.name)}</span>${VI.check}</button>`).join('')}</div>`;
export function bindOptions(back, onPick) {
    back.querySelectorAll('[data-iv-reason]').forEach((b) => b.onclick = () => {
        back.querySelectorAll(`[data-iv-group="${b.dataset.ivGroup}"]`).forEach((x) => x.setAttribute('aria-checked', String(x === b)));
        onPick(b.dataset.ivReason, b.dataset.ivGroup);
    });
}
