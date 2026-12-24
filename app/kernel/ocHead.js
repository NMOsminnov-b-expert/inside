import { INSPECTION_TAB, inspectionStepNote } from './inspectionTab.js';
import { esc } from './dom.js';
import { flagBadgesHTML } from './flagBadges.js';
import { statusFlowHTML } from './status/flow.view.js';
import { earlyMiniHTML } from './status/early.js';
import { flowOf } from './status/flow.js';

// Шапка карточки объекта оценки — одна на все типы ОЦ.
//
// Разметка — E-state: плашка со сводкой и действиями, под ней вкладки и шкала статусов.
// data-oc-head: шапка закреплена при прокрутке (kernel/stickyHead.js).
//
// Разное у типов ОЦ передаётся параметрами:
//   meta    — поля сводки, [{ label, value, wide, title }]; title — подсказка
//             (по умолчанию само значение); подпись «Назначение по ТП»
//             у участка своя («Целевое назначение»), значения считает модуль;
//   flags   — признаки записи (kernel/flagBadges.js), у каждого типа свои;
//   menu    — готовая разметка меню «+ Добавить ОИ»: состав видов ОИ у типов
//             разный; у типа без объектов имущества (ТС) меню нет;
//   actions — своя разметка действий вместо «Редактировать» и «Удалить»:
//             карточка ТС правится прямо на месте и сохраняется кнопкой;
//   tabs    — вкладки [{ key, label }]; «Логи» есть не у всех ролей.

const hm = (f) => `<div class="hm ${f.wide ? 'hm-wide' : ''}"><span class="lbl">${esc(f.label)}</span>
  <b title="${esc(f.title || f.value)}">${esc(f.value)}</b></div>`;

export function ocHeadHTML(ctx, { meta = [], flags = [], menu = '', actions = null, tabs = [] } = {}) {
  const rec = ctx.rec;

  const tab = (t) => `<button type="button" class="tab ${ctx.tab === t.key ? 'active' : ''}" role="tab" aria-selected="${ctx.tab === t.key}" data-tab="${esc(t.key)}">${esc(t.label)}</button>`;
  return `<div class="card card-pad t-blue plate" data-edge="blue" data-oc-head><div class="head-meta">
      <span class="pill pill-cat">${esc(rec.category)}</span>
      ${meta.map(hm).join('')}${flagBadgesHTML(flags)}
      <span class="head-actions">
        ${earlyMiniHTML(rec, ctx.manifest.id)}
        ${menu ? `<div class="dd" id="ddAddOi"><button type="button" class="btn btn-ghost" data-dd-toggle>+ Добавить ОИ ▾</button><div class="dd-menu">${menu}</div></div>` : ''}
        ${actions !== null ? actions : `<button type="button" class="btn btn-primary" id="btnEditOc">Редактировать</button>
        <button type="button" class="btn btn-danger" id="btnDelOc">Удалить</button>`}
      </span></div></div>
    <div class="card-nav plate-row plate-row-end"><div class="tabs plate-hang" role="tablist" aria-label="Разделы объекта оценки">${tabs.map(tab).join('')}</div>${statusFlowHTML(rec, ctx.ui, inspectionStepNote(ctx.manifest.id, rec), ctx.manifest.id, flowOf(ctx.manifest))}</div>`;
}

// Вкладки карточки ОЦ одинаковы у всех типов: общие данные, фото, результаты
// осмотра (если по объекту были осмотры, kernel/inspectionTab.js) и логи —
// последние только тем, кому они доступны.
export const ocTabs = (canAudit, withInspection = false) => [
  { key: 'general', label: 'Общие данные' },
  { key: 'photo', label: 'Фото' },
  ...(withInspection ? [INSPECTION_TAB] : []),
  ...(canAudit ? [{ key: 'audit', label: 'Аудит' }] : []),
];
