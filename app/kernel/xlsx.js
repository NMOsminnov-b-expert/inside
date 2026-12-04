// Выгрузка таблиц в .xlsx прямо из браузера. Правило проекта: табличное —
// в xlsx, и таблицей должно быть удобно пользоваться: закреплённая шапка,
// автофильтр, разумные ширины столбцов.
//
// Оформление (пользователь 04.12.2026: «все отчеты прошу оформить как можно качественнее»; запись графа
// tabel-osmotrschikov-vygruzka-xlsx-na-odin-list-setka-osmotrschik-dni-i): у каждого листа — заголовок, строки
// периода и даты выгрузки, шапка в цвет системы, полосы строк, рамки, итоговые строки, числа — числовым форматом;
// сетка Excel скрыта; печать — по ширине листа, шапка таблицы повторяется на каждой странице, внизу — номер
// страницы. SheetJS Community оформление не пишет — части книги (лист, стили, книга) собираются здесь, SheetJS
// только упаковывает их в zip (CFB) и читает файлы при загрузке.
//
// Два способа описать лист:
//   * таблица — { name, title?, sub?, head, rows, widths?, total? } (tableSheet): заголовок, шапка, строки;
//   * свободный лист — XSheet: ячейки, объединения, ширины и стили задаёт вызывающий (табель осмотрщиков).
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: отчёты на большие периоды собирает сервер теми же частями книги (стили, объединения,
// печать); в макете — в браузере из данных вкладки.

let lib = null;
const load = async () => {
  if (!lib) lib = await import('../vendor/xlsx/xlsx.mjs');
  return lib;
};

// Палитра отчётов — значения токенов ядра (kernel/tokens.css): файл xlsx переменных CSS не читает.
export const XC = {
  ink: '16233A', muted: '526073', dim: '8FA3BA', line: 'C3CFDD', soft: 'DBE4EE', white: 'FFFFFF',
  blue700: '14508C', blue300: '8FB8E0', blue100: 'DCEBF8', blue50: 'EEF6FF', zebra: 'F6F9FD',
  teal700: '0B6B5D', teal50: 'EAFAF6', amber700: '8A5A10', amber50: 'FDF4E3', red600: 'DC2626', red50: 'FEF2F2',
  violet700: '5B2D8E', violet50: 'F6F0FD', slate700: '2C4460', slate50: 'E6EEF6',
};

// Рамки: стороны l, r, t, b — [вид, цвет].
const side = (c, s = 'thin') => [s, c];
export const BD = {
  none: {},
  grid: { l: side(XC.soft), r: side(XC.soft), t: side(XC.soft), b: side(XC.soft) },
  head: { l: side(XC.blue300), r: side(XC.blue300), t: side(XC.blue700), b: side(XC.blue700) },
  total: { l: side(XC.soft), r: side(XC.soft), t: side(XC.blue700, 'medium'), b: side(XC.blue700) },
  band: { t: side(XC.blue700, 'medium'), b: side(XC.blue300) },
};

// Готовые стили. Стиль — { b, i, sz, color, fill, h, v, wrap, fmt: 'int' | 'dec', bd, rot, indent }.
export const XS = {
  title: { b: true, sz: 15, color: XC.blue700, v: 'center' },
  sub: { sz: 9.5, color: XC.muted, v: 'center' },
  note: { i: true, sz: 9, color: XC.muted, v: 'center', wrap: true },
  section: { b: true, sz: 11.5, color: XC.ink, fill: XC.blue100, bd: BD.band, v: 'center', indent: 1 },
  head: { b: true, sz: 9.5, color: XC.white, fill: XC.blue700, bd: BD.head, h: 'center', v: 'center', wrap: true },
  text: { sz: 10, color: XC.ink, bd: BD.grid, v: 'center', indent: 1 },
  num: { sz: 10, color: XC.ink, bd: BD.grid, v: 'center', h: 'right', fmt: 'int', indent: 1 },
  total: { b: true, sz: 10, color: XC.ink, fill: XC.blue50, bd: BD.total, v: 'center', indent: 1 },
  empty: { i: true, sz: 10, color: XC.dim, bd: BD.grid, h: 'center', v: 'center' },
};
export const xs = (...parts) => Object.assign({}, ...parts);

// Буква столбца: 0 → A, 26 → AA.
export const colName = (c) => { let s = ''; for (let n = c + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; };
export const ref = (r, c) => `${colName(c)}${r + 1}`;

// Свободный лист: строки и столбцы — с нуля.
export class XSheet {
  constructor(name) {
    this.name = name;
    this.rows = new Map();
    this.merges = [];
    this.widths = [];
    this.heights = new Map();
    this.freeze = null; // { r, c } — первая незакреплённая ячейка
    this.filter = null; // [r1, c1, r2, c2]
    this.titles = null; // [r1, r2] — строки, повторяемые на каждой печатной странице
    this.landscape = true;
    this.footer = '';
  }
  set(r, c, v, s = null) {
    if (!this.rows.has(r)) this.rows.set(r, new Map());
    this.rows.get(r).set(c, { v, s });
    return this;
  }
  // Объединённая область: значение — в левой верхней, стиль (рамки, заливка) — у всех её ячеек.
  box(r1, c1, r2, c2, v, s = null) {
    // Рамка объединения — только по внешнему краю: внутренние линии Excel рисует поверх текста.
    const edge = (r, c) => {
      if (!s || !s.bd) return s;
      const { l, r: rr, t, b } = s.bd;
      return { ...s, bd: { ...(c === c1 && l ? { l } : {}), ...(c === c2 && rr ? { r: rr } : {}), ...(r === r1 && t ? { t } : {}), ...(r === r2 && b ? { b } : {}) } };
    };
    for (let r = r1; r <= r2; r++) for (let c = c1; c <= c2; c++) this.set(r, c, r === r1 && c === c1 ? v : null, edge(r, c));
    if (r2 > r1 || c2 > c1) this.merges.push([r1, c1, r2, c2]);
    return this;
  }
  width(c, w) { this.widths[c] = w; return this; }
  height(r, h) { this.heights.set(r, h); return this; }
  get lastRow() { return this.rows.size ? Math.max(...this.rows.keys()) : 0; }
  get lastCol() { let m = this.widths.length - 1; this.rows.forEach((row) => row.forEach((x, c) => { if (c > m) m = c; })); return Math.max(0, m); }
}

const pad2 = (n) => String(n).padStart(2, '0');
export const stamp = (d = new Date()) => `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
const isTotal = (row) => /^(итого|итог|всего|медиана)/i.test(String((row && row[0]) ?? '').trim());
const len = (v) => String(v ?? '').split('\n').reduce((m, l) => Math.max(m, l.length), 0);
// Строк при переносе: в ширину столбца (единица — знак шрифта 11) входит около 1,15 знака шрифта 10, минус отступ.
const lines = (v, w) => String(v ?? '').split('\n').reduce((n, l) => n + Math.max(1, Math.ceil(l.length / Math.max(1, w * 1.15 - 3))), 0);

// Таблица на листе: заголовок, строки «sub» и дата выгрузки, шапка, строки, итоговые строки (первая ячейка
// «Итого», «Всего», «Медиана…» или total). Шапка закреплена, у неё автофильтр.
export function tableSheet({ name, title = '', sub = [], head = [], rows = [], widths = [], total = null }, meta = {}) {
  const sh = new XSheet(name);
  const n = Math.max(1, head.length);
  const body = total ? [...rows, total] : rows;
  const numeric = head.map((h, i) => { const vs = body.filter((r) => !isTotal(r)).map((r) => r[i]).filter((v) => v !== '' && v != null); return vs.length > 0 && vs.every((v) => typeof v === 'number'); });
  // Дробный столбец — весь с двумя знаками: «1» и «12,50» в одном столбце читаются вразнобой.
  const dec = head.map((h, i) => body.some((r) => typeof r[i] === 'number' && !Number.isInteger(r[i])));
  const w = head.map((h, i) => widths[i] || Math.min(60, Math.max(8, Math.min(len(h), 18), ...body.map((r) => len(r[i]))) + 2));
  w.forEach((x, i) => sh.width(i, x));
  const heading = title || (meta.title && meta.title !== name ? `${meta.title} — ${name}` : meta.title || name);
  let r = 0;
  sh.box(r, 0, r, n - 1, heading, XS.title).height(r++, 26);
  [...(sub.length ? sub : meta.sub || []), `Выгружено: ${stamp()}`].forEach((line) => { sh.box(r, 0, r, n - 1, line, XS.sub).height(r++, 15); });
  sh.height(r++, 6);
  const hr = r;
  head.forEach((h, i) => sh.set(hr, i, h, XS.head));
  sh.height(hr, Math.max(22, 13 * Math.max(...head.map((h, i) => lines(h, w[i]))) + 7));
  r++;
  if (!body.length) {
    sh.box(r, 0, r, n - 1, 'Нет данных за выбранный период', XS.empty).height(r++, 20);
  }
  let zebra = 0;
  body.forEach((row) => {
    const tot = isTotal(row) || row === total;
    const fill = tot ? null : (zebra++ % 2 ? XC.zebra : null);
    let h = 1;
    head.forEach((x, i) => {
      const v = row[i] ?? '';
      const isNum = typeof v === 'number';
      const wrap = !isNum && len(v) > w[i] * 1.15 - 3;
      if (wrap) h = Math.max(h, Math.min(8, lines(v, w[i])));
      const base = tot ? xs(XS.total, isNum ? { h: 'right' } : {}) : xs(isNum || numeric[i] ? XS.num : XS.text, fill ? { fill } : {});
      sh.set(r, i, v === '' ? null : v, xs(base, isNum ? { fmt: dec[i] ? 'dec' : 'int' } : {}, wrap ? { wrap: true } : {}));
    });
    sh.height(r, h > 1 ? 13.5 * h + 3 : 17);
    r++;
  });
  sh.freeze = { r: hr + 1, c: 0 };
  sh.filter = [hr, 0, Math.max(hr, hr + body.length - (body.length && isTotal(body[body.length - 1]) ? 1 : 0)), n - 1];
  sh.titles = [hr, hr];
  sh.landscape = w.reduce((a, b) => a + b, 0) > 95;
  sh.footer = heading;
  return sh;
}

// --- части книги ---------------------------------------------------------------------------------------------
// Управляющие знаки (кроме табуляции и переводов строки) XML не допускает — убираются.
const clean = (s) => [...String(s)].filter((ch) => { const k = ch.charCodeAt(0); return k >= 32 || k === 9 || k === 10 || k === 13; }).join('');
const xmlEsc = (s) => clean(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
const FMT = { int: 3, dec: 4 };

// Стили книги: одинаковые описания — одна запись cellXfs.
function styleBook() {
  const fonts = ['<font><sz val="10"/><color rgb="FF16233A"/><name val="Calibri"/><family val="2"/></font>'];
  const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
  const borders = ['<border><left/><right/><top/><bottom/><diagonal/></border>'];
  const xfs = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
  const idx = (list, xml) => { let i = list.indexOf(xml); if (i < 0) { list.push(xml); i = list.length - 1; } return i; };
  const byKey = new Map();
  const id = (s) => {
    if (!s) return 0;
    const key = JSON.stringify(s);
    if (byKey.has(key)) return byKey.get(key);
    const font = idx(fonts, `<font>${s.b ? '<b/>' : ''}${s.i ? '<i/>' : ''}<sz val="${s.sz || 10}"/><color rgb="FF${s.color || XC.ink}"/><name val="Calibri"/><family val="2"/></font>`);
    const fill = s.fill ? idx(fills, `<fill><patternFill patternType="solid"><fgColor rgb="FF${s.fill}"/><bgColor indexed="64"/></patternFill></fill>`) : 0;
    const bd = s.bd || {};
    const sideXml = (tag, x) => (x ? `<${tag} style="${x[0]}"><color rgb="FF${x[1]}"/></${tag}>` : `<${tag}/>`);
    const border = idx(borders, `<border>${sideXml('left', bd.l)}${sideXml('right', bd.r)}${sideXml('top', bd.t)}${sideXml('bottom', bd.b)}<diagonal/></border>`);
    const al = [s.h ? `horizontal="${s.h}"` : '', `vertical="${s.v || 'center'}"`, s.wrap ? 'wrapText="1"' : '', s.rot ? `textRotation="${s.rot}"` : '', s.indent ? `indent="${s.indent}"` : ''].filter(Boolean).join(' ');
    xfs.push(`<xf numFmtId="${FMT[s.fmt] || 0}" fontId="${font}" fillId="${fill}" borderId="${border}" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"${s.fmt ? ' applyNumberFormat="1"' : ''}><alignment ${al}/></xf>`);
    byKey.set(key, xfs.length - 1);
    return xfs.length - 1;
  };
  const xml = () => `${HEAD}<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">`
    + `<fonts count="${fonts.length}">${fonts.join('')}</fonts><fills count="${fills.length}">${fills.join('')}</fills>`
    + `<borders count="${borders.length}">${borders.join('')}</borders>`
    + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
    + `<cellXfs count="${xfs.length}">${xfs.join('')}</cellXfs>`
    + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
  return { id, xml };
}

function sheetXml(sh, st) {
  const lastR = sh.lastRow;
  const lastC = sh.lastCol;
  const rowsXml = [];
  for (let r = 0; r <= lastR; r++) {
    const row = sh.rows.get(r);
    const ht = sh.heights.get(r);
    if (!row && ht === undefined) continue;
    const cells = row ? [...row.entries()].sort((a, b) => a[0] - b[0]).map(([c, { v, s }]) => {
      const sid = st.id(s);
      const at = `r="${ref(r, c)}"${sid ? ` s="${sid}"` : ''}`;
      if (v === null || v === undefined || v === '') return `<c ${at}/>`;
      if (typeof v === 'number' && Number.isFinite(v)) return `<c ${at}><v>${v}</v></c>`;
      return `<c ${at} t="inlineStr"><is><t xml:space="preserve">${xmlEsc(typeof v === 'boolean' ? (v ? 'да' : 'нет') : v)}</t></is></c>`;
    }).join('') : '';
    rowsXml.push(`<row r="${r + 1}"${ht !== undefined ? ` ht="${ht}" customHeight="1"` : ''}>${cells}</row>`);
  }
  let pane = '';
  if (sh.freeze && (sh.freeze.r || sh.freeze.c)) {
    const { r, c } = sh.freeze;
    const ap = r && c ? 'bottomRight' : r ? 'bottomLeft' : 'topRight';
    pane = `<pane${c ? ` xSplit="${c}"` : ''}${r ? ` ySplit="${r}"` : ''} topLeftCell="${ref(r, c)}" activePane="${ap}" state="frozen"/><selection pane="${ap}" activeCell="${ref(r, c)}" sqref="${ref(r, c)}"/>`;
  }
  const cols = Array.from({ length: lastC + 1 }, (x, c) => `<col min="${c + 1}" max="${c + 1}" width="${sh.widths[c] || 9}" customWidth="1"/>`).join('');
  const f = sh.filter;
  const footer = `&amp;L&amp;8${xmlEsc(String(sh.footer || sh.name).replace(/&/g, '&&'))}&amp;R&amp;8Стр. &amp;P из &amp;N`;
  return `${HEAD}<worksheet ${NS}><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>`
    + `<dimension ref="A1:${ref(lastR, lastC)}"/>`
    + `<sheetViews><sheetView showGridLines="0" workbookViewId="0">${pane}</sheetView></sheetViews>`
    + `<sheetFormatPr defaultRowHeight="15"/><cols>${cols}</cols><sheetData>${rowsXml.join('')}</sheetData>`
    + (f ? `<autoFilter ref="${ref(f[0], f[1])}:${ref(f[2], f[3])}"/>` : '')
    + (sh.merges.length ? `<mergeCells count="${sh.merges.length}">${sh.merges.map((m) => `<mergeCell ref="${ref(m[0], m[1])}:${ref(m[2], m[3])}"/>`).join('')}</mergeCells>` : '')
    + '<printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.5" bottom="0.6" header="0.25" footer="0.3"/>'
    + `<pageSetup paperSize="9" orientation="${sh.landscape ? 'landscape' : 'portrait'}" fitToWidth="1" fitToHeight="0"/>`
    + `<headerFooter><oddFooter>${footer}</oddFooter></headerFooter></worksheet>`;
}

// Имя листа Excel: без []:*?/\, до 31 знака, без повторов.
function sheetNames(list) {
  const seen = new Set();
  return list.map((s) => {
    const base = String(s.name || 'Лист').replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Лист';
    let nm = base;
    for (let i = 2; seen.has(nm.toLowerCase()); i++) nm = `${base.slice(0, 31 - String(i).length - 1)} ${i}`;
    seen.add(nm.toLowerCase());
    return nm;
  });
}

// sheets: XSheet или { name, title?, sub?, head, rows, widths?, total? }; meta: { title, sub } — общие для листов.
export async function xlsxBytes(sheets, meta = {}) {
  const X = await load();
  const list = sheets.map((s) => (s instanceof XSheet ? s : tableSheet(s, meta)));
  const names = sheetNames(list);
  const st = styleBook();
  const parts = list.map((sh) => sheetXml(sh, st));
  const q = (nm) => `'${nm.replace(/'/g, "''")}'`;
  const abs = (r, c) => `$${colName(c)}$${r + 1}`;
  const defined = list.flatMap((sh, i) => [
    sh.filter ? `<definedName name="_xlnm._FilterDatabase" localSheetId="${i}" hidden="1">${xmlEsc(q(names[i]))}!${abs(sh.filter[0], sh.filter[1])}:${abs(sh.filter[2], sh.filter[3])}</definedName>` : '',
    sh.titles ? `<definedName name="_xlnm.Print_Titles" localSheetId="${i}">${xmlEsc(q(names[i]))}!$${sh.titles[0] + 1}:$${sh.titles[1] + 1}</definedName>` : '',
  ]).filter(Boolean).join('');
  const files = [
    ['[Content_Types].xml', `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">`
      + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
      + '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'
      + list.map((x, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')
      + '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
    ['_rels/.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ['xl/workbook.xml', `${HEAD}<workbook ${NS}><bookViews><workbookView/></bookViews><sheets>`
      + names.map((nm, i) => `<sheet name="${xmlEsc(nm)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')
      + `</sheets>${defined ? `<definedNames>${defined}</definedNames>` : ''}</workbook>`],
    ['xl/_rels/workbook.xml.rels', `${HEAD}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">`
      + list.map((x, i) => `<Relationship Id="rId${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')
      + `<Relationship Id="rId${list.length + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`],
    ...parts.map((xml, i) => [`xl/worksheets/sheet${i + 1}.xml`, xml]),
    ['xl/styles.xml', st.xml()],
  ];
  const enc = new TextEncoder();
  const zip = X.CFB.utils.cfb_new();
  files.forEach(([p, s]) => X.CFB.utils.cfb_add(zip, p, enc.encode(s)));
  return X.CFB.write(zip, { fileType: 'zip', type: 'array', compression: true });
}

export async function downloadXlsx(fileName, sheets, meta = {}) {
  const bytes = await xlsxBytes(sheets, meta);
  const blob = new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// Чтение .xlsx: листы → строки (массивы значений). Даты Excel — в ISO
// (ГГГГ-ММ-ДД), числа — строкой: разбор значений по столбцам делает
// страница (kernel/grid.js — parseCell).
export async function readXlsx(file) {
  const X = await load();
  const wb = X.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', cellDates: true });
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  return wb.SheetNames.map((name) => ({
    name,
    rows: X.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' })
      .map((r) => r.map((v) => (v instanceof Date ? iso(v) : v === null || v === undefined ? '' : String(v)))),
  }));
}

// Строки первого листа книги — массивами значений (чтение). Прежний вызов — импорт контактов из архива приложения
// «Осмотр» — убран 23.11.2026 вместе с архивом; сейчас функцию никто не вызывает.
export async function xlsxRows(buf) {
  const X = await load();
  const wb = X.read(buf, { type: 'array' });
  const ws = wb.Sheets[wb.SheetNames[0]];
  return ws ? X.utils.sheet_to_json(ws, { header: 1, defval: '', raw: false }) : [];
}
