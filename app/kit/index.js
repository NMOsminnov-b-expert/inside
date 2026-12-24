// Контролы E-state для макета. Подключать отсюда: import { createTable, confirmDialog } from '../../kit/index.js';
// Примеры всех контролов — kit.html в корне макета.
import { installSelectSkin } from './kernel/selectSkin.js';
import { installLayers } from './kernel/layers.js';
import { installLayerMotion } from './kernel/motion.js';
import { installDropLayer } from './kernel/dropLayer.js';
import { installRowGlide } from './kernel/rowGlide.js';
import { installRowKeys } from './kernel/dataTable.js';

export { esc } from './kernel/dom.js';
export { openModal, confirmDialog, choiceDialog, noticeDialog, promptDialog, selectDialog, formDialog, actionSheet } from './kernel/dialog.js';
export { toast } from './kernel/toast.js';
export { chipHTML, statusTone, cardStatusShort, cardStatusLabel } from './kernel/chip.js';
export { tabsHTML, tabMenuHTML } from './kernel/tabs.js';
export { viewSwitchHTML } from './kernel/viewSwitch.js';
export { glassMenu } from './kernel/glassMenu.js';
export { createTreePane } from './kernel/treePane.js';
export { equipCards, bindCardToggle } from './kernel/collapsibleCards.js';
export { skeletonHTML, loadErrorHTML } from './kernel/skeleton.js';
export { yearFieldHTML, bindYearField } from './kernel/yearField.js';
export { dateFieldHTML } from './kernel/dateField.js';
export { bindDayPickers } from './kernel/dayPicker.js';
export { skinSelects } from './kernel/selectSkin.js';
export { createTable } from './table.js';
export { multiSelectHTML, bindMultiSelects } from './multi.js';
export { switchHTML, segHTML } from './small.js';

let ready = false;
/** Общие механизмы: списки, слои, Escape, движение меню. Один раз на страницу. */
export function installKit({ selects = true } = {}) {
  if (ready) return;
  ready = true;
  if (selects) installSelectSkin();
  installLayerMotion();
  installLayers();
  installDropLayer();
  installRowKeys();
  installRowGlide();
  // Кнопка меню [data-dd-toggle] внутри .dd: открыть, закрыть, щелчок мимо
  document.addEventListener('click', (e) => {
    const btn = e.target.closest?.('[data-kit] [data-dd-toggle]');
    const own = btn?.closest('.dd');
    document.querySelectorAll('[data-kit] .dd.open').forEach((dd) => {
      if (dd !== own && !dd.contains(e.target)) dd.classList.remove('open');
    });
    if (own) own.classList.toggle('open');
  });
}
