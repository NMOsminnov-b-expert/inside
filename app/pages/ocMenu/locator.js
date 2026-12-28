import { esc } from '../../kernel/dom.js';
import { locateAll } from './query.js';

// Локатор: строка, которая распознаёт формат ввода и ведёт прямо в карточку.
// Результат виден сразу в таблице реестра — отдельного списка совпадений
// над ней больше нет (он перекрывал таблицу и дублировал её).
export function locatorHTML(state) {
  return `<div class="reg-locator">
    <input class="input reg-locator-input" data-locator data-slash
      value="${esc(state.filter.q)}"
      placeholder="${state.tab === 'vehicle' ? 'Марка, рег. номер, VIN, учреждение' : state.tab === 'mech' ? 'Название, инв. номер, название списка, учреждение' : 'ЕНИ, адрес, учреждение, «лит А»'}"
      aria-label="Поиск по вкладке" title="Enter открывает запись, если найдена одна"
      autocomplete="off">
    <button class="reg-locator-clear ${state.filter.q ? '' : 'hidden'}" data-locator-clear title="Очистить" aria-label="Очистить поиск">×</button>
  </div>`;
}

export function locatorSingle(query, kind) {
  const res = locateAll(query, kind);
  const all = [...res.eni, ...res.address, ...res.institution, ...res.letter];
  return all.length === 1 ? all[0] : null;
}
