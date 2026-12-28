import { flagBadgesHTML, activeBadges } from '../../kernel/flagBadges.js';
import { esc } from '../../kernel/dom.js';
import { inspectorsOf } from '../../kernel/inspectors.js';
import { fmtNum, fmtInt, fmtEni } from '../../kernel/fmt.js';
import {
  orderedColumns, cellStyle, columnVarsStyle, headAttrs, resizeGripHTML, colLabelHTML,
} from '../../kernel/columns.js';
import { colDefs, colOrder, colWidths } from './state.js';
import { fmtDate } from '../../kit/kernel/fmt.js';
import { typeIconHTML } from '../../kit/kernel/typeIcons.js';
import { chipHTML, statusTone } from '../../kit/kernel/chip.js';
import { staffStackHTML } from '../../kit/kernel/staffGap.js';
import { columnsMenuHTML as kitColumnsMenuHTML, densityCardsHTML } from '../../kit/kernel/columns.js';

// Статус записи → код статуса E-state: по нему chip.js выбирает цвет.
const STATUS_ID = {
  'В заполнении': 11, 'Удостоверен по документам': 12, 'Направлен на осмотр': 21, Осмотрен: 13, 'Удостоверен после осмотра': 14,
  'Готов к оценке': 16, 'В процессе оценки': 22, 'На проверке': 23, Оценён: 20, 'Не подлежит оценке': 17, 'В архиве': 19,
};
export const statusChipHTML = (status) => chipHTML(status, { ...statusTone(STATUS_ID[status]), dot: true });

// Столбцы, у которых в шапке есть воронка: значения — из фасетов панели «Фильтры».
export const COL_FACET = { typeLabel: 'typeId', status: 'status', institution: 'institution', city: 'city', insp: 'insp', tags: 'flags' };
const FUNNEL = '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><path d="M1.5 2h9L7 6.2V10L5 9V6.2z" fill="currentColor"/></svg>';

// Высота строки: обычная и плотная, как в реестре E-state.
// На телефоне строка — в три линии: адрес, номер, статус (app/shell/phoneShell.css)
export const rowH = (state) => (matchMedia('(max-width: 767px)').matches ? 74 : state.dense ? 36 : 48);

// Пустые графы ответственных — человечком на роль перед адресом.
export const REG_STAFF = ['cod', 'insp', 'appr'];
const STAFF_NAME = { cod: 'оператор ЦОД', insp: 'осмотрщик', appr: 'оценщик' };
function staffCell(s) {
  const resp = s.resp || {};
  const none = REG_STAFF.filter((k) => (k === 'insp' ? !inspectorsOf(s.typeId, s.id, resp).length : !resp[k]));
  return staffStackHTML(none, { cls: 'reg-staff', title: none.length ? `Не назначены: ${none.map((k) => STAFF_NAME[k]).join(', ')}` : '' });
}

// Список значений в одну строку: полностью — в подсказке (Л1.4).
function listCell(list) {
  const arr = (list || []).filter(Boolean);
  if (!arr.length) return '<span class="muted">—</span>';
  return `<span class="ell" title="${esc(arr.join(', '))}">${esc(arr.join(', '))}</span>`;
}

// Теги вынесены в свой столбец (Л1.10). Пока это те же признаки записи, что
// раньше жили значками в столбце адреса; окончательный состав тегов — на
// согласовании (вопрос 2.3 в docs/тз/90-na-soglasovanie.md).
function tagsCell(flags) {
  // Набор и вид значков общие с карточками (kernel/flagBadges.js): держать
  // здесь свою копию значило получить два разных набора при первой же правке.
  return flagBadgesHTML(flags) || '<span class="muted">—</span>';
}

function cell(col, s) {
  switch (col.key) {
    // Коды записи и её объектов имущества — одной строкой, свёрнутые по общему
    // началу. Что не влезло, сокращается многоточием, полное значение в
    // подсказке (решение пользователя 05.09.2026).
    case 'eni': {
      const codes = s.eniAll || fmtEni(s.eni);
      return codes ? `<span class="mono ell" title="${esc(codes)}">${esc(codes)}</span>` : '<span class="muted">—</span>';
    }
    // Объект: первая строка — адрес (у движимого — наименование), вторая, при обычной высоте строк, — тип и учреждение.
    case 'title': {
      const sub = [s.kindLabel || (s.landKind ? `${s.typeLabel} · ${s.landKind}` : s.typeLabel), s.institution].filter(Boolean).join(' · ');
      return `<span class="reg-cell-title">
      ${typeIconHTML(s.typeId, { title: esc(s.kindLabel || s.typeLabel) }).replace('reg-ico', 'reg-ico reg-ti')}
      ${staffCell(s)}
      <span class="reg-obj"><span class="ell" title="${esc(s.title)}">${esc(s.title || '—')}</span><span class="reg-obj-s"><span class="ell" title="${esc(sub)}">${esc(sub)}</span></span></span>
      ${flagBadgesHTML(s.flags)}
    </span>`;
    }
    case 'status': return statusChipHTML(s.status);
    case 'regNo': return s.regNo ? `<span class="ell" title="${esc(s.regNo)}">${esc(s.regNo)}</span>` : '<span class="muted">—</span>';
    case 'positions': return fmtInt((s.metrics || {}).positions || 0);
    case 'qty': return fmtInt((s.metrics || {}).qty || 0);
    case 'cost': return (s.metrics || {}).cost ? fmtNum(s.metrics.cost) : '<span class="muted">—</span>';
    case 'area': return s.metrics.area ? fmtNum(s.metrics.area) : '—';
    case 'oiCount': return s.metrics.oiCount ? fmtInt(s.metrics.oiCount) : '<span class="muted">—</span>';
    case 'photos': return fmtInt(s.metrics.photos);
    case 'docs': return fmtInt(s.metrics.docs);
    case 'notes': return s.metrics.pendingNotes
      ? `<span class="pill-mini pill-pend">${s.metrics.pendingNotes}</span>`
      : '<span class="muted">—</span>';
    // Все осмотрщики объекта (объект бывает разбит по ОИ между несколькими), а не только resp.insp.
    case 'insp': { const who = inspectorsOf(s.typeId, s.id, s.resp).join(', ');
      return `<span class="ell" title="${esc(who)}">${esc(who || '—')}</span>`; }
    case 'appr': return `<span class="ell" title="${esc(s.resp.appr || '')}">${esc(s.resp.appr || '—')}</span>`;
    // К типу ОЦ приписывается тип земель записи: «Земельный участок · с/х»
    // (заметка Даниила, уточнение пользователя 05.09.2026 — приписка идёт в
    // самом типе, отдельного столбца нет). Считается по участкам записи.
    case 'typeLabel': {
      const full = s.landKind ? `${s.typeLabel} · ${s.landKind}` : s.typeLabel;
      return `<span class="ell" title="${esc(full)}">${esc(full)}</span>`;
    }
    case 'institution': return `<span class="ell" title="${esc(s.institution || '')}">${esc(s.institution || '—')}</span>`;
    case 'city': return `<span class="ell" title="${esc(s.city || '')}">${esc(s.city || '—')}</span>`;
    case 'updatedAt': { const d = fmtDate(s.updatedAt) || '—'; return `<span class="ell" title="${esc(d)}">${esc(d)}</span>`; }
    case 'podved': return `<span class="ell" title="${esc(s.podved || '')}">${esc(s.podved || '—')}</span>`;
    case 'landArea': return s.metrics.landArea ? fmtNum(s.metrics.landArea) : '—';
    case 'owners': return listCell(s.owners);
    case 'users': return listCell(s.users);
    case 'tags': return tagsCell(s.flags);
    default: return '';
  }
}

// Порядок показа задаёт state.columns, а не порядок описаний в COLUMNS —
// иначе перетаскивание столбцов не имело бы смысла (kernel/columns.js).
export function activeColumns(state) {
  return orderedColumns(colDefs(state), colOrder(state));
}

// Ширины объявляются переменными на контейнере таблицы: при растягивании
// мышью меняется одно свойство, и строки его подхватывают без перерисовки —
// на 20 000 записей это принципиально (см. kernel/columns.js).
export function tableVarsStyle(state) {
  return columnVarsStyle(activeColumns(state), colWidths(state));
}

// allSelected — выбрана вся выборка (флажок в шапке отмечен).
export function tableHeadHTML(state, allSelected = false) {
  const cols = activeColumns(state);

  return `<div class="reg-thead" role="row">
    <div class="reg-th check" role="columnheader"><input type="checkbox" data-select-page title="Выбрать всю выборку" aria-label="Выбрать всю выборку" ${allSelected ? 'checked' : ''}></div>
    ${cols.map((c, i) => {
    const fk = COL_FACET[c.key];
    const on = !!fk && (state.filter[fk] || []).length > 0;
    return `<div role="columnheader" class="reg-th ${c.align === 'right' ? 'right' : ''} ${c.sort ? 'sortable' : ''} ${on ? 'filtered' : ''}"
      style="${cellStyle(c, colWidths(state))}" ${headAttrs(c)}
      ${c.sort ? `data-sort="${esc(c.sort)}"` : ''}
      title="${esc(c.hint || c.label)}${c.sort ? ' — клик сортирует' : ''}; перетащите, чтобы переставить">
      ${colLabelHTML(c)}
      ${state.sort.key === c.sort ? `<span class="reg-sort">${state.sort.dir === 'asc' ? '▲' : '▼'}</span>` : ''}
      ${fk ? `<button type="button" class="reg-th-fun ${on ? 'on' : ''}" data-col-filter="${fk}" title="Фильтр столбца" aria-label="Фильтр столбца">${FUNNEL}</button>` : ''}
      ${resizeGripHTML(c, i === cols.length - 1)}
    </div>`;
  }).join('')}
  </div>`;
}

export function rowsHTML(state, rows, startIndex) {
  const cols = activeColumns(state);

  return rows.map((s, i) => `<div class="reg-tr ${(startIndex + i) % 2 ? 'odd' : ''} ${state.selected.has(s.id) ? 'sel' : ''} ${state.previewId === s.id ? 'peek' : ''}"
    data-row="${esc(s.typeId)}|${esc(s.id)}" data-index="${startIndex + i}" tabindex="-1">
    <div class="reg-td check"><input type="checkbox" data-select="${esc(s.id)}" ${state.selected.has(s.id) ? 'checked' : ''}></div>
    ${cols.map((c) => `<div class="reg-td ${c.align === 'right' ? 'right' : ''} ${c.mono ? 'mono' : ''}"
      style="${cellStyle(c, colWidths(state))}">${cell(c, s)}</div>`).join('')}
  </div>`).join('');
}

// Значение ячейки в виде простого текста — для выгрузки в Excel.
// Без разделителей разрядов: с ними Excel не разберёт число.
function plain(col, s) {
  switch (col.key) {
    case 'eni': return s.eni;
    case 'title': return s.title;
    case 'regNo': return s.regNo || '';
    case 'positions': return String((s.metrics || {}).positions || 0);
    case 'qty': return String((s.metrics || {}).qty || 0);
    case 'cost': return (s.metrics || {}).cost ? String(s.metrics.cost).replace('.', ',') : '';
    case 'typeLabel': return s.landKind ? `${s.typeLabel} · ${s.landKind}` : s.typeLabel;
    case 'status': return s.status;
    case 'institution': return s.institution;
    case 'city': return s.city;
    case 'podved': return s.podved || '';
    case 'landArea': return s.metrics.landArea ? String(s.metrics.landArea).replace('.', ',') : '';
    case 'owners': return (s.owners || []).join(', ');
    case 'users': return (s.users || []).join(', ');
    case 'tags': return activeBadges(s.flags).map((f) => f.title).join(', ');
    case 'area': return s.metrics.area ? String(s.metrics.area).replace('.', ',') : '';
    case 'oiCount': return String(s.metrics.oiCount);
    case 'photos': return String(s.metrics.photos);
    case 'docs': return String(s.metrics.docs);
    case 'notes': return String(s.metrics.pendingNotes);
    case 'insp': return inspectorsOf(s.typeId, s.id, s.resp).join(', ');
    case 'appr': return s.resp.appr || '';
    case 'updatedAt': return s.updatedAt || '';
    default: return '';
  }
}

// CSV с «;» и BOM — так Excel в русской локали открывает файл без импорта.
// Столбцы и их порядок — те, что на экране: выгружается то, что видно.
export function csvOf(state, rows) {
  const cols = activeColumns(state);
  // Значение, начинающееся с = + - @, Excel выполняет как формулу — спереди
  // апостроф, и ячейка остаётся текстом (практика OWASP «CSV Injection»).
  // Отрицательные числа не трогаем (код-ревью 09.10.2026).
  const safe = (v) => {
    const t = String(v ?? '');
    return /^[=+\-@\t\r]/.test(t) && !/^-?\d+([.,]\d+)?$/.test(t) ? "'" + t : t;
  };
  const cell = (v) => { const t = safe(v); return /[";\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };

  const head = cols.map((c) => cell(c.label)).join(';');
  const body = rows.map((s) => cols.map((c) => cell(plain(c, s))).join(';'));

  return [head, ...body].join('\r\n');
}

export function columnsMenuHTML(state) {
  const density = densityCardsHTML({
    value: state.dense ? 'compact' : 'normal', title: 'Строки',
    options: [{ key: 'normal', label: 'Обычные', sub: '48 px', h: 6, gap: 3 }, { key: 'compact', label: 'Плотные', sub: '36 px', h: 4, gap: 2 }],
  });
  return kitColumnsMenuHTML(colDefs(state), colOrder(state), { densityHTML: density });
}
