import { flagBadgesHTML, activeBadges } from '../../kernel/flagBadges.js';
import { esc } from '../../kernel/dom.js';
import { inspectorsOf } from '../../kernel/inspectors.js';
import { fmtNum, fmtInt, fmtEni } from '../../kernel/fmt.js';
import {
  orderedColumns, cellStyle, columnVarsStyle, headAttrs, resizeGripHTML,
  colLabelHTML, columnsMenuHTML as kernelColumnsMenuHTML,
} from '../../kernel/columns.js';
import { colDefs, colOrder, colWidths } from './state.js';
import { typeIconHTML } from './legend.js';

// Порядок статусов для реестра — общий на все типы ОЦ. В гражданском с
// 21.09.2026 шкала как в рабочей системе (девять шагов и две ветки), у
// остальных модулей пока прежние пять статусов с юридической экспертизой;
// здесь перечислены и те и другие, в порядке конвейера.
const STAGE_INDEX = new Map([
  'В заполнении',
  'Удостоверен по документам',
  'Направлен на осмотр',
  'Осмотрен',
  'Удостоверен после осмотра',
  'Готов к оценке',
  'В процессе оценки',
  'На проверке',
  'Оценён',
  'Не подлежит оценке',
  'В архиве',
].map((s, i) => [s, i]));

// Виртуализированная таблица: в DOM живут только видимые строки,
// запрос идёт ровно за тот срез, который сейчас на экране.
// Две высоты строки: обычная — «Объект» в две строки (адрес и под ним тип ·
// учреждение), плотная — в одну (выбор в меню «⋯», канва главной 01.10.2026).
export const rowH = (state) => (state.dense ? 36 : 48);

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
    // Объект: первая строка — адрес (у движимого — наименование), вторая —
    // тип и учреждение; признаки — значками во второй строке.
    case 'title': {
      const sub = [s.kindLabel || (s.landKind ? `${s.typeLabel} · ${s.landKind}` : s.typeLabel), s.institution].filter(Boolean).join(' · ');
      // Значок вида ОЦ у адреса — как в рабочей системе (обозначения — в легенде под таблицей, legend.js).
      return `<span class="reg-obj">
        <span class="reg-obj-t"><span class="ell" title="${esc(s.title)}">${typeIconHTML(s.typeId)}${esc(s.title || '—')}</span>${flagBadgesHTML(s.flags)}</span>
        <span class="reg-obj-s"><span class="ell" title="${esc(sub)}">${esc(sub)}</span></span>
      </span>`;
    }
    case 'status': return `<span class="reg-status st-${STAGE_INDEX.get(s.status) ?? 'x'}" title="${esc(s.status)}"><i></i><span class="ell">${esc(s.status)}</span></span>`;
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
      // Приписка стоит отдельной частью ячейки и не сжимается: названия типов
      // длинные, и в общей строке она первой уходила бы под многоточие —
      // а ради неё столбец и читают.
      return `<span class="reg-type" title="${esc(full)}">
        <span class="ell">${esc(s.typeLabel)}</span>
        ${s.landKind ? `<i class="reg-sub">${esc(s.landKind)}</i>` : ''}
      </span>`;
    }
    case 'institution': return `<span class="ell" title="${esc(s.institution || '')}">${esc(s.institution || '—')}</span>`;
    case 'city': return `<span class="ell" title="${esc(s.city || '')}">${esc(s.city || '—')}</span>`;
    case 'updatedAt': return `<span class="ell" title="${esc(s.updatedAt || '')}">${esc(s.updatedAt || '—')}</span>`;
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

  return `<div class="reg-thead">
    <div class="reg-th check"><input type="checkbox" data-select-page title="Выбрать все в выборке" aria-label="Выбрать все в выборке" ${allSelected ? 'checked' : ''}></div>
    ${cols.map((c, i) => `<div class="reg-th ${c.align === 'right' ? 'right' : ''} ${c.sort ? 'sortable' : ''}"
      style="${cellStyle(c, colWidths(state))}" ${headAttrs(c)}
      ${c.sort ? `data-sort="${esc(c.sort)}"` : ''}
      title="${esc(c.hint || c.label)}${c.sort ? ' — клик сортирует' : ''}; перетащите, чтобы переставить">
      ${colLabelHTML(c)}
      ${state.sort.key === c.sort ? `<span class="reg-sort">${state.sort.dir === 'asc' ? '▲' : '▼'}</span>` : ''}
      ${resizeGripHTML(c, i === cols.length - 1)}
    </div>`).join('')}
  </div>`;
}

export function rowsHTML(state, rows, startIndex) {
  const cols = activeColumns(state);

  return rows.map((s, i) => `<div class="reg-tr ${state.selected.has(s.id) ? 'sel' : ''} ${state.previewId === s.id ? 'peek' : ''}"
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
  return kernelColumnsMenuHTML(colDefs(state), colOrder(state));
}
