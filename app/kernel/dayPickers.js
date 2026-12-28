/* Календарь набора — для всех полей даты макета. Экраны перерисовываются
   целиком, поэтому поле подключается при первом касании, а не при отрисовке. */
import { bindDayPickers } from '../kit/kernel/dayPicker.js';

const bound = new WeakSet();
const typed = new WeakMap();
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 10); };

export function installDayPickers() {
  const wake = (e) => {
    const field = e.target instanceof Element && e.target.closest('[data-date-field]');
    if (!field || bound.has(field) || !field.querySelector('[data-day-picker]')) return;
    bound.add(field);
    bindDayPickers({ querySelectorAll: () => [field.querySelector('[data-day-picker]')] }, today());
  };
  for (const type of ['pointerdown', 'focusin', 'click']) document.addEventListener(type, wake, true);
  /* Календарь шлёт только change, а часть экранов сохраняет по input. */
  const isDate = (el) => el instanceof HTMLInputElement && el.type === 'date' && el.closest('[data-date-field]');
  document.addEventListener('input', (e) => { if (isDate(e.target)) typed.set(e.target, e.target.value); }, true);
  document.addEventListener('change', (e) => {
    if (isDate(e.target) && typed.get(e.target) !== e.target.value) e.target.dispatchEvent(new Event('input', { bubbles: true }));
  }, true);
}
