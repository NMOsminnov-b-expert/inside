import { dictionaryOptionLabel } from './dictionaryLabels.js';
import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
const FROZEN = new Map();
export function msDropBodyHTML({ options, selected, optAttr, value, counts = null, search = true }) {
    const key = `${optAttr}|${value ? value('') : ''}`;
    const pin = isOpen(key) ? FROZEN.get(key) : undefined;
    const picked = new Set(selected.map(String));
    const isPicked = (o) => picked.has(String(o));
    const inSel = (o) => (pin ? pin.has(String(o)) : isPicked(o));
    const known = new Set(options.map(String));
    const missing = (pin ? [...pin] : selected.map(String)).filter((v) => !known.has(v));
    const sel = [...options.filter(inSel), ...missing];
    const rest = options.filter((o) => !inSel(o));
    const row = (v, checked) => `<label class="ms-opt" data-ms-row="${esc(dictionaryOptionLabel(options, v))}" data-ms-val="${esc(v)}">
    <input type="checkbox" data-${optAttr}="${esc(value ? value(v) : v)}" ${checked ? 'checked' : ''}>${esc(dictionaryOptionLabel(options, v))}${counts ? `<span class="ms-n">${esc(String(counts[v] || 0))}</span>` : ''}</label>`;
    return `${search ? `<div class="ms-search-wrap" data-ms-key="${esc(key)}">
    <input class="input ms-search" data-ms-search placeholder="${translate('cards.searchList')}" autocomplete="off">
  </div>` : `<div data-ms-key="${esc(key)}"></div>`}
  <div class="dd-group">${translate('cards.ui.selectedLabel')}${selected.length ? ` (${selected.length})` : ''}</div>
  <div data-ms-sel>${sel.map((o) => row(o, isPicked(o))).join('')}</div>
  <div class="muted" data-ms-sel-none style="padding:4px 9px"${sel.length ? ' hidden' : ''}>${translate('cards.nothingSelected')}</div>
  <div class="dd-group" data-ms-rest-head>${translate('cards.notSelected')}</div>
  <div data-ms-rest>${rest.map((o) => row(o, isPicked(o))).join('')}</div>
  <div class="muted" data-ms-rest-none style="padding:4px 9px"${rest.length ? ' hidden' : ''}>${translate('cards.allSelected')}</div>
  <div class="muted ms-nores" hidden style="padding:4px 9px">${translate('cards.nothingFound')}</div>`;
}
function isOpen(key) {
    if (typeof document === 'undefined')
        return false;
    return [...document.querySelectorAll('.ms-drop:not([hidden]) [data-ms-key]')]
        .some((el) => el.dataset.msKey === key);
}
export function regroupMsDrop(drop) {
    const selBox = drop.querySelector('[data-ms-sel]');
    const restBox = drop.querySelector('[data-ms-rest]');
    if (!selBox || !restBox)
        return;
    const rows = [...drop.querySelectorAll('.ms-opt')];
    const on = rows.filter((l) => l.querySelector('input')?.checked);
    const off = rows.filter((l) => !on.includes(l));
    on.forEach((l) => selBox.appendChild(l));
    off.forEach((l) => restBox.appendChild(l));
    const noneSel = drop.querySelector('[data-ms-sel-none]');
    const noneRest = drop.querySelector('[data-ms-rest-none]');
    if (noneSel)
        noneSel.hidden = on.length > 0;
    if (noneRest)
        noneRest.hidden = off.length > 0;
}
export const MS_EMPTY = 'Не указано';
export function toggleMsValue(list, value) {
    const same = (v) => String(v) === String(value);
    const has = list.some(same);
    if (value === MS_EMPTY)
        return has ? [] : [MS_EMPTY];
    const rest = list.filter((v) => !same(v) && v !== MS_EMPTY);
    return has ? rest : [...rest, value];
}
export function bindMsSearch(dropEl) {
    if (!dropEl)
        return;
    const input = dropEl.querySelector('[data-ms-search]');
    if (!input)
        return;
    input.onclick = (e) => e.stopPropagation();
    input.oninput = () => {
        const q = input.value.trim().toLowerCase();
        const rest = dropEl.querySelector('[data-ms-rest]');
        if (!rest)
            return;
        let shown = 0;
        rest.querySelectorAll('[data-ms-row]').forEach((row) => {
            const hit = !q || row.dataset.msRow.toLowerCase().includes(q);
            row.hidden = !hit;
            if (hit)
                shown++;
        });
        const none = dropEl.querySelector('.ms-nores');
        if (none)
            none.hidden = !q || shown > 0;
    };
}
const FLOAT_IN = '.tbl .ms-drop';
function placeDrop(drop) {
    const ctl = drop.parentElement && drop.parentElement.querySelector('.ms-control');
    if (!ctl)
        return;
    const r = ctl.getBoundingClientRect();
    const width = Math.max(r.width, 260);
    const height = Math.min(drop.scrollHeight || 260, 300);
    const below = window.innerHeight - r.bottom;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8));
    const top = below > height + 12 || r.top < height + 12 ? r.bottom + 4 : r.top - height - 4;
    drop.style.setProperty('transition', 'none', 'important');
    drop.style.position = 'fixed';
    drop.style.right = 'auto';
    drop.style.left = left + 'px';
    drop.style.top = top + 'px';
    drop.style.width = width + 'px';
    drop.style.maxHeight = '300px';
    drop.style.setProperty('transform', 'none', 'important');
    const got = drop.getBoundingClientRect();
    drop.style.removeProperty('transform');
    const k = got.width > 0 ? got.width / width : 1;
    const x0 = got.left - k * left;
    const y0 = got.top - k * top;
    drop.style.left = (left - x0) / k + 'px';
    drop.style.top = (top - y0) / k + 'px';
    drop.style.width = width / k + 'px';
    drop.style.maxHeight = 300 / k + 'px';
}
function releaseDrop(drop) {
    ['position', 'left', 'width', 'right', 'maxHeight', 'top', 'transition'].forEach((p) => { drop.style[p] = ''; });
}
if (typeof document !== 'undefined' && typeof MutationObserver !== 'undefined') {
    const open = () => document.querySelectorAll(FLOAT_IN);
    new MutationObserver((records) => {
        records.forEach((rec) => {
            const el = rec.target;
            if (!(el instanceof HTMLElement) || !el.matches(FLOAT_IN))
                return;
            if (el.hidden) {
                releaseDrop(el);
                return;
            }
            placeDrop(el);
            requestAnimationFrame(() => { if (!el.hidden && el.isConnected)
                placeDrop(el); });
        });
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['hidden'], subtree: true });
    new MutationObserver((records) => {
        records.forEach((rec) => {
            const el = rec.target;
            if (!(el instanceof HTMLElement) || !el.classList.contains('ms-drop'))
                return;
            const wrap = el.querySelector('[data-ms-key]');
            if (!wrap)
                return;
            const key = wrap.dataset.msKey;
            if (el.hidden) {
                FROZEN.delete(key);
                return;
            }
            regroupMsDrop(el);
            FROZEN.set(key, new Set([...el.querySelectorAll('.ms-opt')]
                .filter((l) => l.querySelector('input:checked')).map((l) => l.dataset.msVal)));
        });
    }).observe(document.documentElement, { attributes: true, attributeFilter: ['hidden'], subtree: true });
    const follow = () => open().forEach((d) => { if (!d.hidden)
        placeDrop(d); });
    window.addEventListener('scroll', follow, true);
    window.addEventListener('resize', follow);
}
