import { esc } from './dom.js';
import { MASKS, emptyMask, maskActive } from './colMask.js';
import { bindMask, maskHTML } from './colFilter.js';
import { pageText, t } from '../localization/index.js';
function modes(form, options, mode, update) {
    const strip = document.createElement('div');
    strip.className = 'ft-modes';
    for (const [key, label] of options) {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = label;
        button.dataset.mode = key;
        button.onclick = () => update(key);
        strip.append(button);
    }
    form.prepend(strip);
    function select(current) {
        for (const b of strip.children)
            b.setAttribute('aria-pressed', String(b.dataset.mode === current));
    }
    select(mode);
    return select;
}
export function textEditor(form, def, value, update) {
    let mode = def.containsOnly || typeof value === 'string' ? 'contains' : value?.mode || 'eq';
    form.innerHTML = '<input type="search" autocomplete="off" class="input" aria-label="' + esc(def.title) + '">';
    const input = form.querySelector('input');
    input.value = typeof value === 'string' ? value : value?.q || '';
    const labels = [
        ['eq', t('pages.ft.eq')],
        ['contains', t('pages.ft.contains')],
        ['starts', t('pages.ft.starts')],
    ];
    const select = !def.containsOnly && modes(form, labels, mode, (key) => {
        mode = key;
        select(mode);
        sync();
        input.focus();
    });
    function sync() {
        const q = input.value.trim();
        input.placeholder = t(mode === 'eq' ? 'pages.ft.exact' : mode === 'starts' ? 'pages.colf.placeholderStarts' : 'pages.colf.placeholder');
        const error = q && mode !== 'eq' && q.length < def.min ? t('pages.ft.min', { n: def.min }) : '';
        update(q ? { q, mode } : null, error);
    }
    input.oninput = sync;
    sync();
}
export function numberEditor(form, def, value, update) {
    let exact = !value || !!value.exact;
    form.innerHTML =
        '<div class="ft-range"><label><span></span><input class="input" type="number" step="any"></label>' +
            '<label>' + pageText('pages.ft.to') + '<input class="input" type="number" step="any"></label></div>';
    const [a, b] = form.querySelectorAll('input');
    a.value = value?.from ?? '';
    a.setAttribute('aria-label', def.title);
    b.value = exact ? '' : (value?.to ?? '');
    const select = modes(form, [
        ['eq', t('pages.ft.eq')],
        ['range', t('pages.ft.range')],
    ], exact ? 'eq' : 'range', (key) => {
        exact = key === 'eq';
        select(key);
        sync();
        a.focus();
    });
    function sync() {
        b.parentNode.hidden = exact;
        b.disabled = exact;
        a.parentNode.querySelector('span').textContent = exact ? '' : t('pages.ft.from');
        a.placeholder = exact ? t('pages.ft.exact') : '';
        a.setAttribute('aria-label', (exact ? '' : t('pages.ft.from') + ' · ') + def.title);
        const from = a.value, to = exact ? from : b.value;
        const bad = a.validity.badInput || (!exact && (b.validity.badInput || a.valueAsNumber > b.valueAsNumber));
        update(from || to ? { from, to, ...(exact ? { exact: true } : {}) } : null, bad ? t('pages.ft.badRange') : '');
    }
    form.oninput = sync;
    sync();
}
export function maskEditor(form, def, value, update) {
    const mask = MASKS[def.mask];
    const f = typeof value === 'string'
        ? { ...emptyMask(mask), free: true, q: value }
        : structuredClone(value || emptyMask(mask));
    form.innerHTML = maskHTML(def, f);
    const select = modes(form, [
        ['tpl', t('pages.ft.tpl')],
        ['free', t('pages.ft.free')],
    ], f.free ? 'free' : 'tpl', (key) => {
        toggle(key === 'free');
    });
    const sync = () => {
        select(f.free ? 'free' : 'tpl');
        for (const el of form.querySelectorAll('.colf-swap'))
            el.inert = !el.classList.contains('on');
        update(maskActive(f) ? f : null, f.free && f.q.trim() && !mask.norm(f.q) ? t('pages.ft.badChars') : '');
    };
    const toggle = bindMask(form, def, f, sync);
    sync();
}
