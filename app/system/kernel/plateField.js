import { t } from '../localization/index.js';
const latin = (v) => String(v ?? '').toUpperCase().replace(/[А-ЯЁ]/g, (c) => LOOKALIKE[c] ?? c);
const LOOKALIKE = { Г: 'G', А: 'A', В: 'B', Е: 'E', К: 'K', М: 'M', Н: 'H', О: 'O', Р: 'P', С: 'C', Т: 'T', У: 'Y', Х: 'X' };
export const PLATE_REGION = { '01': 'bishkek', '02': 'osh', '03': 'batken', '04': 'jalalabad', '05': 'naryn', '06': 'oshRegion',
    '07': 'talas', '08': 'chui', '09': 'issykkul', '10': 'legalized', '11': 'r11' };
export const PLATE_OLD_REGION = { B: 'bishkek', A: 'batken', D: 'jalalabad', N: 'naryn', O: 'osh', T: 'talas', C: 'chui', S: 'chui', I: 'issykkul' };
const FORMATS = [
    { kind: 'new', re: /^(\d{2})KG(\d{3})([A-Z]{2,3})$/, view: (m) => `${m[1]} KG ${m[2]} ${m[3]}`, region: (m) => PLATE_REGION[m[1]] },
    { kind: 'diplomatic', re: /^(\d{2})KG(\d{4,5})([A-Z]{1,2})$/, view: (m) => `${m[1]} KG ${m[2]} ${m[3]}`, region: (m) => PLATE_REGION[m[1]] },
    { kind: 'old', re: /^([ABDNOTCSI])(\d{4})([A-Z]{2,3})$/, view: (m) => `${m[1]} ${m[2]} ${m[3]}`, region: (m) => PLATE_OLD_REGION[m[1]] },
    { kind: 'oldShort', re: /^(\d{4})([A-Z]{2,3})$/, view: (m) => `${m[1]} ${m[2]}`, region: () => null },
];
export const plateLatin = (value) => latin(value);
export function plateCompact(value) {
    return latin(value).replace(/[^A-Z0-9А-ЯЁ]/g, '');
}
export function parsePlate(value) {
    const compact = plateCompact(value);
    for (const f of FORMATS) {
        const m = f.re.exec(compact);
        if (m)
            return { compact, view: f.view(m), kind: f.kind, region: f.region(m) || null };
    }
    return { compact, view: compact, kind: null, region: null };
}
export function plateHint(value) {
    const p = parsePlate(value);
    if (!p.compact)
        return '';
    if (!p.kind)
        return t('pages.plate.unknown');
    return [t(`pages.plate.kind.${p.kind}`), p.region ? t(`pages.plate.region.${p.region}`) : ''].filter(Boolean).join(' · ');
}
export const plateFree = (value) => String(value ?? '').toUpperCase().replace(/\s+/g, ' ').trim();
export function plateValue(input) {
    if (!input)
        return '';
    return input.dataset.plateRaw === '1' ? plateFree(input.value) : plateCompact(input.value);
}
function hintText(input) {
    if (input.dataset.plateRaw === '1')
        return { text: '', warn: false };
    const p = parsePlate(input.value);
    return { text: plateHint(input.value), warn: !!p.compact && !p.kind };
}
export const plateFreeHTML = (key, on = false) => `<label class="plate-free"><input type="checkbox" data-plate-free="${key}" ${on ? 'checked' : ''}>${t('pages.plate.freeLabel')}</label>`;
export function maskPlateInput(input, { free = false } = {}) {
    if (!input)
        return;
    input.setAttribute('autocapitalize', 'characters');
    input.setAttribute('spellcheck', 'false');
    input.setAttribute('maxlength', '20');
    input.dataset.plateRaw = free ? '1' : '0';
    const holder = input.closest('.field') || input.parentElement;
    let hint = holder && holder.querySelector('[data-plate-hint]');
    if (!hint && holder) {
        hint = document.createElement('div');
        hint.className = 'plate-hint';
        hint.dataset.plateHint = '';
        holder.appendChild(hint);
    }
    let box = holder && holder.querySelector('[data-plate-free]');
    if (!box && holder) {
        holder.insertAdjacentHTML('beforeend', plateFreeHTML('', free));
        box = holder.querySelector('[data-plate-free]');
    }
    const show = () => {
        if (!hint)
            return;
        const h = hintText(input);
        hint.textContent = h.text;
        hint.classList.toggle('warn', h.warn);
    };
    if (box)
        box.addEventListener('change', () => {
            input.dataset.plateRaw = box.checked ? '1' : '0';
            if (!box.checked) {
                const p = parsePlate(input.value);
                if (p.kind)
                    input.value = p.view;
            }
            show();
            input.focus();
        });
    input.addEventListener('input', () => {
        if (input.dataset.plateRaw === '1') {
            show();
            return;
        }
        const at = input.selectionStart ?? input.value.length;
        const next = latin(input.value);
        if (next !== input.value) {
            input.value = next;
            try {
                input.setSelectionRange(at, at);
            }
            catch { }
        }
        show();
    });
    input.addEventListener('blur', () => {
        if (input.dataset.plateRaw !== '1') {
            const p = parsePlate(input.value);
            if (p.kind)
                input.value = p.view;
        }
        show();
    });
    show();
}
