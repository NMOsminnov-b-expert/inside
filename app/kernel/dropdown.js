// Списки — из набора контролов (app/kit). Здесь связь с перерисовкой экранов макета.
import { installSelectSkin, skinSelects } from '../kit/kernel/selectSkin.js';

// Списки без класса select экран рисует сам. pick-btn — прежний класс кнопки: на нём размеры страниц.
function prepare(root) {
  root.querySelectorAll('select:not(.select):not([data-psel-skip])').forEach((s) => { s.dataset.pselSkip = ''; });
}
const mark = (root) => root.querySelectorAll('.psel-value:not(.pick-btn)').forEach((b) => b.classList.add('pick-btn'));

export function enhanceSelects(root) {
  if (!root || !root.querySelectorAll) return;
  prepare(root);
  skinSelects(root);
  mark(root);
}

// Перед сверкой дерева (kernel/morph.js) список возвращается к виду из шаблона
export function unwrapSelects(root) {
  root.querySelectorAll('.psel > select').forEach((select) => {
    delete select.dataset.pselSkinned;
    select.removeAttribute('tabindex');
    select.parentNode.replaceWith(select);
  });
}

let watching = false;
export function installSelectWatcher() {
  if (watching) return;
  watching = true;
  prepare(document);
  new MutationObserver(() => prepare(document)).observe(document.body, { childList: true, subtree: true });
  installSelectSkin();
  new MutationObserver(() => mark(document)).observe(document.body, { childList: true, subtree: true });
}
