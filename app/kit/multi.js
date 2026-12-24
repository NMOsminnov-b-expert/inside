import { esc } from './kernel/dom.js';
import { msDropBodyHTML, bindMsSearch, regroupMsDrop } from './kernel/multiSelect.js';

const summary = (values) => (values.length ? values.join(', ') : 'Не выбрано');

/** Мультивыбор: поле со списком флажков и поиском. */
export const multiSelectHTML = ({ key, options, selected = [], label = '' }) =>
  `<div class="ms" data-kit-ms="${esc(key)}"><button type="button" class="input ms-control" aria-expanded="false" aria-label="${esc(label)}"><span class="ms-summary">${esc(summary(selected))}</span><span class="ms-count">${selected.length || ''}</span></button>
  <div class="ms-drop" hidden>${msDropBodyHTML({ options, selected, optAttr: 'kit-opt' })}</div></div>`;

/** onChange(key, values) — после каждого флажка. */
export function bindMultiSelects(root, onChange = () => {}) {
  root.querySelectorAll('[data-kit-ms]').forEach((box) => {
    const btn = box.querySelector('.ms-control');
    const drop = box.querySelector('.ms-drop');
    const show = (open) => {
      if (open) regroupMsDrop(drop);
      drop.hidden = !open;
      btn.setAttribute('aria-expanded', String(open));
      if (open) drop.querySelector('[data-ms-search]')?.focus();
    };
    bindMsSearch(drop);
    btn.onclick = () => show(drop.hidden);
    box.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drop.hidden) { e.stopPropagation(); show(false); btn.focus(); } });
    box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) show(false); });
    document.addEventListener('mousedown', (e) => { if (!drop.hidden && !box.contains(e.target)) show(false); });
    drop.addEventListener('change', () => {
      const values = [...drop.querySelectorAll('[data-kit-opt]:checked')].map((i) => i.dataset.kitOpt);
      btn.querySelector('.ms-summary').textContent = summary(values);
      btn.querySelector('.ms-count').textContent = values.length || '';
      onChange(box.dataset.kitMs, values);
    });
  });
}
