import { esc } from '../dom.js';
import { OC_FLOW, nextOf, stepOf } from './flow.js';
import { EARLY_STEP, earlyStepHTML } from './early.js';
import { lifecycleScaleHTML, lifecycleOpen } from '../../kit/kernel/lifecycleBar.js';
import { statusTone } from '../../kit/kernel/chip.js';

// Шкала статусов — компонент E-state (kit/kernel/lifecycleBar.js): строка справа от вкладок,
// щелчок раскрывает дерево с переходами. Здесь — только модель шагов макета.
const TONE_ID = { 'В заполнении': 11, 'Удостоверен по документам': 12, 'Направлен на осмотр': 21, 'Осмотрен': 13, 'Удостоверен после осмотра': 14,
  'Готов к оценке': 16, 'В процессе оценки': 22, 'На проверке': 23, 'Оценён': 20, 'Не подлежит оценке': 17, 'В архиве': 19,
  'Создано': 11, 'Заполнено': 12, 'Осмотрено': 13 };

// o: flow — шаги и ветки; title — чей статус; key — приставка атрибутов: две шкалы на одном экране
// не перехватывают нажатия друг друга; aside — своя отметка под шагом { step, html }.
export function flowHTML(status, o) {
  const { flow, key } = o;
  const model = {
    line: flow.main.map((name) => ({ id: name, label: name })),
    forks: Object.entries(flow.branch).map(([after, name]) => ({ id: name, after, label: name, tone: name === 'В архиве' ? 'muted' : 'danger' })),
    current: status, low: [], key: `${key}Drawer`, openKey: `ns.lifecycle.${key}`,
    priorLabel: stepOf(status, flow) < 0 ? status || 'Статус не задан' : null,
    transitions: nextOf(status, flow).map((id) => ({ id, roleAllowed: true, allowed: true })),
    attr: (id) => `data-${key}-go="${esc(id)}"`,
    tone: statusTone(TONE_ID[status] || 11).tone,
    stepExtra: (id) => (o.aside && o.aside.step === id ? o.aside.html : ''),
    ...(o.popClass === undefined ? {} : { popClass: o.popClass }),
  };
  const html = lifecycleScaleHTML({ id: key }, lifecycleOpen(model.openKey), model);
  return o.note ? html.replace('<span class="lc-mini-dots"', `<span class="ict-lc-cap">${esc(o.note)}</span><span class="lc-mini-dots"`) : html;
}

// typeId — тип ОЦ: под шагом «Направлен на осмотр» — отметка досрочного осмотра (kernel/status/early.js).
// flow — шкала типа (flow.js flowOf); у шкалы без этого шага отметки нет.
export function statusFlowHTML(rec, ui, note = '', typeId = '', flow = OC_FLOW) {
  const early = typeId && flow.main.includes(EARLY_STEP) ? earlyStepHTML(rec, typeId) : '';
  return flowHTML(rec.status || '', {
    flow, key: 'status', title: 'Статус объекта оценки', note,
    aside: early ? { step: EARLY_STEP, html: early } : null,
  });
}
