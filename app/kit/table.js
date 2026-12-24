import { esc } from './kernel/dom.js';
import { gridHeadHTML, pagerHTML, bindListControls, PAGE_SIZES, loadPageSize, savePageSize } from './kernel/dataTable.js';
import { tableLayout, layoutColumns, layoutBoxAttrs, layoutColGroupHTML, bindTableLayout, resetLayout, columnsButtonHTML, columnsMenuHTML, bindColumnsMenu, saveColumns } from './kernel/columns.js';
import { railHTML, connectRail, matchesFields, withoutField } from './kernel/tableFilters.js';

const empty = (v) => v == null || v === '';

function sorted(rows, cols, sort) {
  const col = sort && cols.find((c) => c.key === sort.key);
  if (!col) return rows;
  const dir = sort.dir === 'desc' ? -1 : 1;
  return [...rows].sort((x, y) => {
    const a = x[col.key]; const b = y[col.key];
    if (empty(a) || empty(b)) return empty(a) - empty(b);
    return dir * (typeof a === 'number' && typeof b === 'number' ? a - b : String(a).localeCompare(String(b), 'ru', { numeric: true }));
  });
}

/**
 * Стандартная таблица E-state: сортировка, фильтры, столбцы, страницы 25/50/100.
 * id      — ключ, под которым браузер помнит ширины, порядок и размер страницы
 * cols    — [{ key, label, width, minWidth, num, pinned, filter: 'text'|'list'|'number'|'date', html(row) }]
 *           без width столбец забирает остаток ширины
 * rows    — массив объектов; значение столбца — row[key]
 * title, actions — заголовок со счётчиком и кнопки справа
 * onRow(row) — щелчок по строке; onPaint() — после каждой отрисовки строк
 * group   — (row) => подпись группы: строка-заголовок между группами (журнал по дням)
 * state   — прежний экземпляр таблицы: страница, сортировка и отбор переживут перерисовку
 * top     — false: своя строка с названием и поиском не нужна
 * empty   — [заголовок, пояснение], когда записей нет совсем
 * page    — таблица занимает весь раздел: прокрутка внутри, страницы внизу
 * bar     — разметка перед «Экспорт» и «Столбцы» (срезы, переключатели)
 * word    — [объект, объекта, объектов]; placeholder — подсказка поиска; fields — начальный отбор
 */
export function createTable(host, { id, cols, rows, title = '', actions = '', sort = null, size = 25, onRow = null, page = false, bar = '', word = ['запись', 'записи', 'записей'], placeholder = 'Поиск', fields = {}, empty: none = null, onPaint = null, group = null, top = true, state = null }) {
  const key = `mockup.table.${id}`;
  const s = { sort, page: 1, size: loadPageSize(`${key}.size`, size), fields: { ...fields }, railOpen: false, q: '', ...state?.state };
  const defs = cols.map(({ html, ...c }) => ({ ...c, sort: c.key, cell: html }));
  const filters = Object.fromEntries(cols.filter((c) => c.filter).map((c) => [c.key, { kind: c.filter, title: c.label, path: c.key, read: (r) => r[c.key] }]));
  const found = (fields = s.fields) => rows.filter((r) => matchesFields(filters, fields, r)
    && (!s.q || cols.some((c) => String(r[c.key] ?? '').toLowerCase().includes(s.q))));
  const lay = () => tableLayout(`${key}.cols`, defs, { selectable: true });

  host.setAttribute('data-kit', '');
  host.classList.add('kit-table');
  host.classList.toggle('kit-page', page);
  host.innerHTML = `<div class="page-topline kit-table-top" ${top ? '' : 'hidden'}><h2>${esc(title)}</h2>
    <input class="input kit-search" type="search" placeholder="${esc(placeholder)}" aria-label="Поиск по таблице" autocomplete="off" data-slash data-q>
    <div class="kit-count" data-count></div><span class="kit-gap"></span>${bar}
    <div class="dd" data-cols>${columnsButtonHTML()}<div class="dd-menu reg-cols" data-cols-menu></div></div>${actions}</div>
    <div class="kit-table-row" data-row-box>${Object.keys(filters).length ? railHTML(s) : ''}<div class="kit-table-main" data-main></div></div>`;
  const $ = (q) => host.querySelector(q);

  function paint() {
    const l = lay(); const shown = layoutColumns(l);
    const list = found();
    const last = Math.max(1, Math.ceil(list.length / s.size));
    s.page = Math.min(s.page, last);
    const shownRows = sorted(list, cols, s.sort).slice((s.page - 1) * s.size, s.page * s.size);
    const n = list.length;
    const form = n % 10 === 1 && n % 100 !== 11 ? 0 : n % 10 > 1 && n % 10 < 5 && (n % 100 < 12 || n % 100 > 14) ? 1 : 2;
    $('[data-count]').innerHTML = `<b>${n.toLocaleString('ru')}</b><span>${esc(word[form])}</span>`;
    $('[data-main]').innerHTML = `<div class="dtbl-plate" data-box ${layoutBoxAttrs(l)}><table class="dtbl-grid" data-layout>${layoutColGroupHTML(l)}${gridHeadHTML(shown, s.sort, { resizable: true })}
      <tbody>${shownRows.map((r, i) => `${group && (!i || group(r) !== group(shownRows[i - 1])) ? `<tr class="kit-group"><td colspan="${shown.length}">${esc(group(r))}</td></tr>` : ''}<tr data-i="${i}" class="${r.on ? 'on' : ''}">${shown.map((c) => `<td class="${c.num ? 'num right' : ''}">${c.cell ? c.cell(r) : esc(empty(r[c.key]) ? '—' : String(r[c.key]))}</td>`).join('')}</tr>`).join('')
      || `<tr><td colspan="${shown.length}"><div class="dtbl-empty"><b>${esc(rows.length || !none ? 'Ничего не найдено' : none[0])}</b><span>${esc(rows.length || !none ? 'Измените поиск или сбросьте фильтры' : none[1])}</span></div></td></tr>`}</tbody></table></div>
      <div class="dtbl-foot">${pagerHTML({ page: s.page, pageSize: s.size, total: list.length, sizes: PAGE_SIZES })}</div>`;
    const box = $('[data-box]');
    bindTableLayout(box, l, { onOrder: paint });
    bindListControls($('[data-main]'), {
      sort: s.sort,
      onSort: (next) => { s.sort = next; s.page = 1; paint(); },
      onPage: (n) => { s.page = n; paint(); },
      onSize: (n) => { s.size = n; s.page = 1; savePageSize(`${key}.size`, n); paint(); },
    });
    if (onRow) box.querySelectorAll('tr[data-i]').forEach((tr) => { tr.classList.add('kit-click'); tr.onclick = () => onRow(shownRows[tr.dataset.i]); });
    if (Object.keys(filters).length) {
      connectRail($('[data-row-box]'), s, {
        id: key, defs: filters, cols: shown, groups: [['Поля', Object.keys(filters).join(' ')]],
        load: async (k) => found(withoutField(s.fields, k)),
        count: (k, value) => found(withoutField(s.fields, k, value)).length,
        change(fields) { s.fields = fields; s.page = 1; paint(); },
      });
    }
    onPaint?.();
    const menu = $('[data-cols-menu]');
    menu.innerHTML = columnsMenuHTML(defs, l.order);
    bindColumnsMenu({ $: (q) => menu.querySelector(q), $$: (q) => [...menu.querySelectorAll(q)] }, {
      defs, order: l.order,
      onOrder(order) { l.order = order; saveColumns(l.key, defs, order, l.widths); paint(); },
      onReset() { resetLayout(l); paint(); },
    });
  }
  // На телефоне фильтры — лист снизу: закрывается щелчком мимо и Escape
  const closeSheet = () => { if (s.railOpen && matchMedia('(max-width:767px)').matches) { $('[data-ft-toggle]').click(); $('[data-ft-toggle]').focus(); return true; } return false; };
  $('[data-ft-wrap]')?.addEventListener('click', (e) => { if (e.target === e.currentTarget) closeSheet(); });
  host.addEventListener('keydown', (e) => { if (e.key === 'Escape' && closeSheet()) e.stopPropagation(); });
  $('[data-q]').oninput = (e) => { s.q = e.target.value.trim().toLowerCase(); s.page = 1; paint(); };
  paint();
  return { state: s, paint, setRows(next) { rows = next; paint(); } };
}
