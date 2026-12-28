import { esc } from './kernel/dom.js';

/** Переключатель «да/нет». attrs — свои data-атрибуты поля. */
export const switchHTML = ({ label, on = false, attrs = '', disabled = false }) =>
  `<label class="kit-sw"><span class="colp-sw"><input type="checkbox" role="switch" ${attrs} ${on ? 'checked' : ''} ${disabled ? 'disabled' : ''}><i></i></span>${esc(label)}</label>`;

/** Выбор одного из двух-четырёх значений. items — [{ key, label }]. */
export const segHTML = ({ items, active, attr = 'data-seg', label = '' }) =>
  `<div class="seg" role="group" aria-label="${esc(label)}">${items.map((it) =>
    `<button type="button" ${attr}="${esc(it.key)}" class="seg-btn${it.key === active ? ' on' : ''}" aria-pressed="${it.key === active}">${esc(it.label)}</button>`).join('')}</div>`;
