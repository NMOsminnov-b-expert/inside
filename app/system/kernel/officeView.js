import { __css } from '../env.js';
import { esc } from './dom.js';
import { officeState } from './officeState.js';
import { mountOfficePanel, rowDetails, bindReading, csvOptions, copyControl, copyValue } from './officePanel.js';
import { docFormatOf } from './docFormats.js';
import { t, getFormatLocale } from '../localization/index.js';
await __css(new URL('./officeView.css', import.meta.url).href);
export function officeFormatOf(f) {
    const format = f ? docFormatOf(f.name, f.mime) : null;
    return format === 'docx' || format === 'xlsx' || format === 'csv' ? format : null;
}
async function inflateRaw(data) {
    const stream = new ReadableStream({ start(c) { c.enqueue(data); c.close(); } })
        .pipeThrough(new DecompressionStream('deflate-raw'));
    const reader = stream.getReader();
    const parts = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done)
            break;
        parts.push(value);
        size += value.length;
    }
    const out = new Uint8Array(size);
    let at = 0;
    parts.forEach((p) => { out.set(p, at); at += p.length; });
    return out;
}
export function readZip(buffer) {
    const u8 = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
    const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let end = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) {
        if (dv.getUint32(i, true) === 0x06054b50) {
            end = i;
            break;
        }
    }
    if (end < 0)
        throw new Error('not a zip');
    const count = dv.getUint16(end + 10, true);
    let p = dv.getUint32(end + 16, true);
    const entries = new Map();
    const utf8 = new TextDecoder();
    for (let n = 0; n < count; n++) {
        if (dv.getUint32(p, true) !== 0x02014b50)
            throw new Error('broken zip directory');
        const method = dv.getUint16(p + 10, true);
        const csize = dv.getUint32(p + 20, true);
        const nameLen = dv.getUint16(p + 28, true);
        const extraLen = dv.getUint16(p + 30, true);
        const commentLen = dv.getUint16(p + 32, true);
        const offset = dv.getUint32(p + 42, true);
        const name = utf8.decode(u8.subarray(p + 46, p + 46 + nameLen));
        entries.set(name, { method, csize, offset });
        p += 46 + nameLen + extraLen + commentLen;
    }
    async function bytes(name) {
        const e = entries.get(name);
        if (!e)
            return null;
        const start = e.offset + 30 + dv.getUint16(e.offset + 26, true) + dv.getUint16(e.offset + 28, true);
        const data = u8.subarray(start, start + e.csize);
        if (e.method === 0)
            return data;
        if (e.method === 8)
            return inflateRaw(data);
        throw new Error(`zip method ${e.method}`);
    }
    return {
        names: [...entries.keys()],
        has: (name) => entries.has(name),
        bytes,
        async text(name) {
            const b = await bytes(name);
            return b ? utf8.decode(b) : null;
        },
    };
}
function parseXml(text) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length)
        throw new Error('broken xml');
    return doc;
}
const kids = (el, name) => (el ? [...el.children].filter((c) => c.localName === name) : []);
const kid = (el, name) => kids(el, name)[0] || null;
const all = (el, name) => (el ? [...el.getElementsByTagNameNS('*', name)] : []);
const attr = (el, name) => {
    if (!el)
        return null;
    for (const a of el.attributes)
        if (a.localName === name)
            return a.value;
    return null;
};
function resolvePart(from, target) {
    if (target.startsWith('/'))
        return target.slice(1);
    const parts = from.split('/').slice(0, -1);
    target.split('/').forEach((s) => {
        if (s === '..')
            parts.pop();
        else if (s && s !== '.')
            parts.push(s);
    });
    return parts.join('/');
}
async function relsOf(zip, part) {
    const dir = part.split('/').slice(0, -1).join('/');
    const file = `${dir ? dir + '/' : ''}_rels/${part.split('/').pop()}.rels`;
    const text = await zip.text(file);
    const map = new Map();
    if (!text)
        return map;
    all(parseXml(text), 'Relationship').forEach((r) => {
        if (attr(r, 'TargetMode') === 'External')
            return;
        map.set(attr(r, 'Id'), resolvePart(part, attr(r, 'Target') || ''));
    });
    return map;
}
const BUILTIN_FORMATS = {
    1: '0', 2: '0.00', 3: '#,##0', 4: '#,##0.00', 9: '0%', 10: '0.00%', 11: '0.00E+00',
    14: 'dd.mm.yyyy', 15: 'd-mmm-yy', 16: 'd-mmm', 17: 'mmm-yy', 18: 'h:mm AM/PM', 19: 'h:mm:ss AM/PM',
    20: 'h:mm', 21: 'h:mm:ss', 22: 'dd.mm.yyyy h:mm', 45: 'mm:ss', 46: '[h]:mm:ss', 47: 'mm:ss.0', 49: '@',
};
const pad = (n) => String(n).padStart(2, '0');
export function formatNumber(value, code, { date1904 = false, locale = 'ru-RU' } = {}) {
    const n = Number(value);
    if (!Number.isFinite(n))
        return String(value);
    const section = String(code || 'General').split(';')[0];
    const bare = section.replace(/"[^"]*"/g, '').replace(/\[[^\]]*\]/g, '').replace(/\\./g, '');
    if (bare === '@')
        return String(value);
    if (/[dy]/i.test(bare) || /[hs]/i.test(bare)) {
        const ms = Math.round((n - 25569 + (date1904 ? 1462 : 0)) * 86400000);
        const d = new Date(ms);
        const date = `${pad(d.getUTCDate())}.${pad(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}`;
        const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}${/s/i.test(bare) ? `:${pad(d.getUTCSeconds())}` : ''}`;
        const hasDate = /[dy]/i.test(bare);
        const hasTime = /h/i.test(bare) || /s/i.test(bare);
        return hasDate && hasTime ? `${date} ${time}` : hasDate ? date : time;
    }
    if (/E\+/i.test(bare))
        return n.toExponential(((/\.(0+)/.exec(bare) || [])[1] || '').length).replace('.', ',');
    const percent = bare.includes('%');
    const general = /general/i.test(bare) || !/[0#?]/.test(bare);
    const v = percent ? n * 100 : n;
    const decimals = general ? null : ((/\.([0#?]+)/.exec(bare) || [])[1] || '').length;
    const text = new Intl.NumberFormat(locale, general
        ? { maximumFractionDigits: 10, useGrouping: false }
        : { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: /[0#?],[0#?]/.test(bare) }).format(v);
    return percent ? `${text}%` : text;
}
const colIndex = (letters) => [...letters].reduce((s, ch) => s * 26 + ch.charCodeAt(0) - 64, 0) - 1;
export const colName = (i) => {
    let s = '';
    for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26))
        s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
    return s;
};
function cellRef(ref) {
    const m = /^([A-Z]+)(\d+)$/.exec(ref || '');
    return m ? { c: colIndex(m[1]), r: Number(m[2]) - 1 } : null;
}
function sheetModel(name) {
    return { name, rows: new Map(), maxRow: -1, maxCol: -1, merges: [], widths: new Map(), frozen: 0 };
}
function putCell(sheet, r, c, text, num) {
    if (text === '' || text == null)
        return;
    if (!sheet.rows.has(r))
        sheet.rows.set(r, new Map());
    sheet.rows.get(r).set(c, { text, num });
    if (r > sheet.maxRow)
        sheet.maxRow = r;
    if (c > sheet.maxCol)
        sheet.maxCol = c;
}
function autoWidths(sheet) {
    const longest = new Map();
    [...sheet.rows.keys()].sort((a, b) => a - b).slice(0, 300).forEach((r) => {
        sheet.rows.get(r).forEach((cell, c) => {
            const n = Math.max(...String(cell.text).split('\n').map((l) => l.length));
            if (n > (longest.get(c) || 0))
                longest.set(c, n);
        });
    });
    longest.forEach((n, c) => { if (!sheet.widths.has(c))
        sheet.widths.set(c, Math.min(40, Math.max(6, n + 1))); });
}
const richText = (si) => kids(si, 't').map((x) => x.textContent).join('')
    + kids(si, 'r').map((r) => kids(r, 't').map((x) => x.textContent).join('')).join('');
export async function parseXlsx(buffer, { locale } = {}) {
    const zip = readZip(buffer);
    const loc = locale || getFormatLocale();
    const wbPart = 'xl/workbook.xml';
    const wb = parseXml(await zip.text(wbPart));
    const date1904 = ['1', 'true'].includes(attr(all(wb, 'workbookPr')[0], 'date1904'));
    const rels = await relsOf(zip, wbPart);
    const shared = [];
    const ss = await zip.text('xl/sharedStrings.xml');
    if (ss)
        kids(parseXml(ss).documentElement, 'si').forEach((si) => shared.push(richText(si)));
    const codes = { ...BUILTIN_FORMATS };
    const xfFormat = [];
    const st = await zip.text('xl/styles.xml');
    if (st) {
        const sd = parseXml(st);
        all(sd, 'numFmt').forEach((f) => { codes[attr(f, 'numFmtId')] = attr(f, 'formatCode'); });
        kids(all(sd, 'cellXfs')[0], 'xf').forEach((xf) => xfFormat.push(Number(attr(xf, 'numFmtId') || 0)));
    }
    const sheets = [];
    for (const s of all(wb, 'sheet')) {
        if (attr(s, 'state') === 'hidden' || attr(s, 'state') === 'veryHidden')
            continue;
        const part = rels.get(attr(s, 'id'));
        const text = part ? await zip.text(part) : null;
        const sheet = sheetModel(attr(s, 'name') || `${sheets.length + 1}`);
        sheets.push(sheet);
        if (!text)
            continue;
        const doc = parseXml(text);
        const pane = all(doc, 'pane')[0];
        if (pane && ['frozen', 'frozenSplit'].includes(attr(pane, 'state')))
            sheet.frozen = Number(attr(pane, 'ySplit') || 0);
        all(doc, 'col').forEach((col) => {
            const w = Number(attr(col, 'width'));
            if (!w)
                return;
            for (let i = Number(attr(col, 'min')) - 1; i < Number(attr(col, 'max')) && i < 300; i++)
                sheet.widths.set(i, w);
        });
        let rowIdx = -1;
        all(doc, 'row').forEach((row) => {
            rowIdx = attr(row, 'r') ? Number(attr(row, 'r')) - 1 : rowIdx + 1;
            let colIdx = -1;
            kids(row, 'c').forEach((c) => {
                const ref = cellRef(attr(c, 'r'));
                colIdx = ref ? ref.c : colIdx + 1;
                const type = attr(c, 't');
                const v = kid(c, 'v');
                const raw = v ? v.textContent : '';
                let text = '';
                let num = false;
                if (type === 's')
                    text = shared[Number(raw)] ?? '';
                else if (type === 'inlineStr')
                    text = richText(kid(c, 'is'));
                else if (type === 'b')
                    text = raw === '1' ? 'ИСТИНА' : 'ЛОЖЬ';
                else if (type === 'str' || type === 'e')
                    text = raw;
                else if (raw !== '') {
                    const fmt = xfFormat[Number(attr(c, 's') || 0)] || 0;
                    text = formatNumber(raw, codes[fmt] || 'General', { date1904, locale: loc });
                    num = true;
                }
                const formula = kid(c, 'f');
                if (raw === '' && formula && !text) {
                    text = [formula.textContent && '=' + formula.textContent, t('office.formula')].filter(Boolean).join(' · ');
                }
                putCell(sheet, rowIdx, colIdx, text, num);
            });
        });
        all(doc, 'mergeCell').forEach((m) => {
            const [a, b] = (attr(m, 'ref') || '').split(':').map(cellRef);
            if (!a || !b)
                return;
            sheet.merges.push({ r0: a.r, c0: a.c, r1: b.r, c1: b.c });
            if (b.r > sheet.maxRow)
                sheet.maxRow = b.r;
            if (b.c > sheet.maxCol)
                sheet.maxCol = b.c;
        });
        autoWidths(sheet);
    }
    return { sheets };
}
function readCsv(bytes, encoding) {
    if (encoding)
        return { encoding, text: new TextDecoder(encoding).decode(bytes) };
    try {
        return { encoding: 'utf-8', text: new TextDecoder('utf-8', { fatal: true }).decode(bytes) };
    }
    catch {
        return readCsv(bytes, 'windows-1251');
    }
}
export function decodeCsv(bytes) {
    return readCsv(bytes).text;
}
export function detectDelimiter(text) {
    let best = ',';
    let bestScore = 0;
    for (const d of [';', '\t', ',']) {
        const widths = new Map();
        for (const row of parseCsvText(text.slice(0, 65536), d, 25)) {
            if (row.length < 2)
                continue;
            widths.set(row.length, (widths.get(row.length) || 0) + 1);
        }
        for (const [width, count] of widths) {
            const score = count * 100 + Math.min(width, 99);
            if (score > bestScore) {
                best = d;
                bestScore = score;
            }
        }
    }
    return best;
}
export function parseCsvText(text, delimiter = detectDelimiter(text), limit = Infinity) {
    const rows = [];
    let row = [];
    let field = '';
    let q = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i];
        if (q) {
            if (ch === '"') {
                if (text[i + 1] === '"') {
                    field += '"';
                    i++;
                }
                else
                    q = false;
            }
            else
                field += ch;
        }
        else if (ch === '"')
            q = true;
        else if (ch === delimiter) {
            row.push(field);
            field = '';
        }
        else if (ch === '\n' || ch === '\r') {
            if (ch === '\r' && text[i + 1] === '\n')
                i++;
            row.push(field);
            rows.push(row);
            if (rows.length === limit)
                return rows;
            row = [];
            field = '';
        }
        else
            field += ch;
    }
    if (field !== '' || row.length) {
        row.push(field);
        rows.push(row);
    }
    return rows;
}
const NUMERIC = /^-?[\d\s ]+([.,]\d+)?%?$/;
export function parseCsv(bytes, name = 'CSV', options = {}) {
    const { text, encoding } = readCsv(bytes, options.encoding);
    const delimiter = options.delimiter || detectDelimiter(text);
    const sheet = sheetModel(name);
    parseCsvText(text, delimiter).forEach((cells, r) => cells.forEach((v, c) => putCell(sheet, r, c, v, NUMERIC.test(v.trim()))));
    const header = headerRow(sheet);
    if (header >= 0 && header < 3 && [...sheet.rows.get(header).values()].every(cell => !cell.num))
        sheet.csvHeader = header + 1;
    autoWidths(sheet);
    return { sheets: [sheet], bytes, encoding, delimiter };
}
const IMAGE_TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', bmp: 'image/bmp', webp: 'image/webp', svg: 'image/svg+xml' };
export async function parseDocx(buffer) {
    const zip = readZip(buffer);
    const part = 'word/document.xml';
    const doc = parseXml(await zip.text(part));
    const rels = await relsOf(zip, part);
    const styleNames = new Map();
    const st = await zip.text('word/styles.xml');
    if (st)
        all(parseXml(st), 'style').forEach((s) => styleNames.set(attr(s, 'styleId'), (attr(kid(s, 'name'), 'val') || '').toLowerCase()));
    const listKinds = new Map();
    const nt = await zip.text('word/numbering.xml');
    if (nt) {
        const nd = parseXml(nt);
        const abstract = new Map();
        all(nd, 'abstractNum').forEach((a) => {
            abstract.set(attr(a, 'abstractNumId'), kids(a, 'lvl').map((l) => attr(kid(l, 'numFmt'), 'val') || 'decimal'));
        });
        kids(nd.documentElement, 'num').forEach((n) => listKinds.set(attr(n, 'numId'), abstract.get(attr(kid(n, 'abstractNumId'), 'val')) || []));
    }
    const urls = [];
    const images = new Map();
    async function imageUrl(id) {
        if (images.has(id))
            return images.get(id);
        const target = rels.get(id);
        const bytes = target ? await zip.bytes(target) : null;
        let url = '';
        if (bytes && typeof URL.createObjectURL === 'function') {
            const ext = target.split('.').pop().toLowerCase();
            url = URL.createObjectURL(new Blob([bytes], { type: IMAGE_TYPES[ext] || 'application/octet-stream' }));
            urls.push(url);
        }
        images.set(id, url);
        return url;
    }
    const counters = new Map();
    const breakHTML = () => `<div class="od-break" role="separator"><span>${esc(t('office.pageBreak'))}</span></div>`;
    async function runsHTML(el, state) {
        let out = '';
        for (const node of el.children) {
            const name = node.localName;
            if (name === 'r') {
                const pr = kid(node, 'rPr');
                const on = (tag) => { const x = kid(pr, tag); return !!x && !['0', 'false', 'none'].includes(attr(x, 'val')); };
                let html = '';
                for (const x of node.children) {
                    if (x.localName === 't')
                        html += esc(x.textContent);
                    else if (x.localName === 'tab')
                        html += '<span class="od-tab"></span>';
                    else if (x.localName === 'br') {
                        if (attr(x, 'type') === 'page')
                            state.pageBreak = true;
                        else
                            html += '<br>';
                    }
                    else if (x.localName === 'drawing' || x.localName === 'pict') {
                        for (const blip of [...all(x, 'blip'), ...all(x, 'imagedata')]) {
                            const src = await imageUrl(attr(blip, 'embed') || attr(blip, 'id'));
                            const ext = all(x, 'extent')[0];
                            const w = ext ? Math.round(Number(attr(ext, 'cx')) / 9525) : 0;
                            if (src)
                                html += `<img class="od-img" src="${src}" alt=""${w ? ` style="width:${w}px"` : ''}>`;
                        }
                    }
                }
                if (!html)
                    continue;
                if (on('b'))
                    html = `<b>${html}</b>`;
                if (on('i'))
                    html = `<i>${html}</i>`;
                if (on('u'))
                    html = `<u>${html}</u>`;
                if (on('strike'))
                    html = `<s>${html}</s>`;
                out += html;
            }
            else if (['hyperlink', 'ins', 'smartTag', 'fldSimple', 'sdt', 'sdtContent', 'customXml'].includes(name)) {
                out += await runsHTML(node, state);
            }
        }
        return out;
    }
    async function paragraphHTML(p) {
        const pr = kid(p, 'pPr');
        const state = { pageBreak: false };
        const before = !!kid(pr, 'pageBreakBefore');
        const inner = await runsHTML(p, state);
        const styleId = attr(kid(pr, 'pStyle'), 'val') || '';
        const styleName = styleNames.get(styleId) || styleId.toLowerCase();
        const align = { center: 'center', right: 'right', end: 'right', both: 'justify' }[attr(kid(pr, 'jc'), 'val')] || '';
        const style = align ? ` style="text-align:${align}"` : '';
        let html;
        const heading = /^heading\s*(\d)/.exec(styleName) || /^заголовок\s*(\d)/.exec(styleName);
        const numPr = kid(pr, 'numPr');
        if (styleName === 'title')
            html = `<h1 class="od-title"${style}>${inner}</h1>`;
        else if (heading) {
            const level = Math.min(6, Math.max(1, Number(heading[1])));
            html = `<h${level}${style}>${inner}</h${level}>`;
        }
        else if (numPr && attr(kid(numPr, 'numId'), 'val') !== '0') {
            const numId = attr(kid(numPr, 'numId'), 'val');
            const level = Number(attr(kid(numPr, 'ilvl'), 'val') || 0);
            const kind = (listKinds.get(numId) || [])[level] || 'bullet';
            const c = counters.get(numId) || [];
            c[level] = (c[level] || 0) + 1;
            c.length = level + 1;
            counters.set(numId, c);
            const mark = kind === 'bullet' ? '•' : `${c.join('.')}.`;
            html = `<div class="od-li" style="--od-level:${level}"><span class="od-mark">${esc(mark)}</span><span>${inner || '&nbsp;'}</span></div>`;
        }
        else
            html = `<p${style}>${inner || '&nbsp;'}</p>`;
        return `${before ? breakHTML() : ''}${html}${state.pageBreak ? breakHTML() : ''}`;
    }
    async function tableHTML(tbl) {
        const rows = kids(tbl, 'tr');
        const grid = rows.map(() => []);
        const open = new Map();
        for (let r = 0; r < rows.length; r++) {
            let col = 0;
            for (const tc of kids(rows[r], 'tc')) {
                const pr = kid(tc, 'tcPr');
                const span = Number(attr(kid(pr, 'gridSpan'), 'val') || 1);
                const vm = kid(pr, 'vMerge');
                const merge = vm ? attr(vm, 'val') || 'continue' : null;
                if (merge === 'continue' && open.has(col))
                    open.get(col).rowspan++;
                else {
                    const cell = { html: await blocksHTML(tc), colspan: span, rowspan: 1 };
                    grid[r].push(cell);
                    if (merge === 'restart')
                        open.set(col, cell);
                    else
                        open.delete(col);
                }
                col += span;
            }
        }
        return `<table class="od-table"><tbody>${grid.map((cells) => `<tr>${cells.map((c) => `<td${c.colspan > 1 ? ` colspan="${c.colspan}"` : ''}${c.rowspan > 1 ? ` rowspan="${c.rowspan}"` : ''}>${c.html}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
    }
    async function blocksHTML(el) {
        let out = '';
        for (const node of el.children) {
            if (node.localName === 'p')
                out += await paragraphHTML(node);
            else if (node.localName === 'tbl')
                out += await tableHTML(node);
            else if (node.localName === 'sdt' || node.localName === 'sdtContent' || node.localName === 'customXml')
                out += await blocksHTML(node);
        }
        return out;
    }
    const body = all(doc, 'body')[0];
    const blocks = [];
    const BREAK = breakHTML();
    for (const node of body ? body.children : []) {
        if (node.localName === 'tbl')
            blocks.push({ kind: 'table', html: await tableHTML(node) });
        else if (['p', 'sdt', 'customXml'].includes(node.localName)) {
            const html = node.localName === 'p' ? await paragraphHTML(node) : await blocksHTML(node);
            html.split(BREAK).forEach((part, i) => {
                if (i > 0)
                    blocks.push('break');
                if (part)
                    blocks.push({ kind: 'p', html: part });
            });
        }
    }
    return { html: blocks.map((b) => (b === 'break' ? BREAK : b.html)).join(''), blocks, page: pageOf(body), urls };
}
const A4 = { w: 794, h: 1123, t: 76, r: 76, b: 76, l: 76 };
function pageOf(body) {
    const sect = body ? [...body.children].reverse().find((x) => x.localName === 'sectPr') : null;
    const sz = kid(sect, 'pgSz');
    const mar = kid(sect, 'pgMar');
    const px = (el, name, fallback) => {
        const v = Number(attr(el, name));
        return v > 0 ? Math.round(v / 15) : fallback;
    };
    return {
        w: px(sz, 'w', A4.w), h: px(sz, 'h', A4.h),
        t: px(mar, 'top', A4.t), r: px(mar, 'right', A4.r), b: px(mar, 'bottom', A4.b), l: px(mar, 'left', A4.l),
    };
}
export async function paginateDocx(model) {
    const pg = model.page || A4;
    const width = pg.w - pg.l - pg.r;
    const height = pg.h - pg.t - pg.b;
    if (typeof document === 'undefined')
        return [model.html];
    const box = document.createElement('div');
    box.className = 'od-flow';
    box.style.cssText = `position:absolute;left:-30000px;top:0;width:${width}px;visibility:hidden;pointer-events:none`;
    document.body.append(box);
    const settle = () => Promise.all([...box.querySelectorAll('img')].map((i) => (i.decode ? i.decode().catch(() => { }) : null)));
    const measure = async (html) => {
        box.innerHTML = `<div style="display:flow-root">${html}</div>`;
        await settle();
        return box.firstChild.getBoundingClientRect().height;
    };
    const pages = [];
    let cur = [];
    let used = 0;
    const flush = () => { pages.push(cur.join('')); cur = []; used = 0; };
    try {
        for (const b of model.blocks || []) {
            if (b === 'break') {
                if (cur.length)
                    flush();
                continue;
            }
            const h = await measure(b.html);
            if (used + h <= height) {
                cur.push(b.html);
                used += h;
                continue;
            }
            if (b.kind !== 'table') {
                if (used > 0)
                    flush();
                cur.push(b.html);
                used += h;
                continue;
            }
            const table = box.querySelector('table');
            const rows = [...table.rows];
            const top = table.getBoundingClientRect().top;
            const margin = h - table.getBoundingClientRect().height;
            const edge = rows.map((r) => ({ top: r.getBoundingClientRect().top - top, bottom: r.getBoundingClientRect().bottom - top }));
            const reach = [];
            rows.forEach((r, i) => {
                const far = Math.max(i, ...[...r.cells].map((c) => i + (c.rowSpan || 1) - 1));
                reach[i] = Math.max(far, i ? reach[i - 1] : 0);
            });
            const head = rows.length > 1 ? rows[0].outerHTML : '';
            const headH = rows.length > 1 ? edge[0].bottom - edge[0].top : 0;
            let i = 0;
            let part = 0;
            while (i < rows.length) {
                const extra = part > 0 ? headH : 0;
                const avail = height - used - margin - extra;
                let j = -1;
                for (let k = i; k < rows.length; k++) {
                    if (edge[k].bottom - edge[i].top > avail)
                        break;
                    if (reach[k] <= k)
                        j = k;
                }
                if (j < i) {
                    if (used > 0) {
                        flush();
                        continue;
                    }
                    j = i;
                    while (reach[j] > j && j < rows.length - 1)
                        j++;
                }
                const body = rows.slice(i, j + 1).map((r) => r.outerHTML).join('');
                cur.push(`<table class="od-table"><tbody>${part > 0 ? head : ''}${body}</tbody></table>`);
                used += extra + edge[j].bottom - edge[i].top + margin;
                i = j + 1;
                part++;
                if (i < rows.length)
                    flush();
            }
        }
    }
    finally {
        box.remove();
    }
    if (cur.length || !pages.length)
        flush();
    return pages;
}
function sheetHTML(page, content, scale = '') {
    const pg = page || A4;
    return `<div class="od-sheet" style="width:${pg.w}px;height:${pg.h}px;padding:${pg.t}px ${pg.r}px ${pg.b}px ${pg.l}px${scale ? `;zoom:${scale}` : ''}"><div class="od-flow">${content}</div></div>`;
}
const PAGE_ROWS = 200;
const MAX_COLS = 200;
const models = new Map();
function release(url) {
    const m = models.get(url);
    if (m && m.value && m.value.urls)
        m.value.urls.forEach((u) => URL.revokeObjectURL(u));
    models.delete(url);
}
function modelFor(url, format, name) {
    if (models.has(url))
        return models.get(url).promise;
    const promise = fetch(url).then((r) => {
        if (!r.ok)
            throw new Error(`HTTP ${r.status}`);
        return r.arrayBuffer();
    }).then((buf) => (format === 'docx' ? parseDocx(buf) : format === 'xlsx' ? parseXlsx(buf) : parseCsv(buf, name)));
    const entry = { promise };
    models.set(url, entry);
    promise.then((v) => { entry.value = v; }, () => models.delete(url));
    if (models.size > 6)
        release(models.keys().next().value);
    return promise;
}
const paged = new Map();
function pagesFor(url) {
    if (!paged.has(url)) {
        const p = modelFor(url, 'docx').then(async (model) => ({ model, pages: await paginateDocx(model) }));
        paged.set(url, p);
        p.catch(() => paged.delete(url));
    }
    return paged.get(url);
}
export async function resolveDocxMeta(file) {
    if (officeFormatOf(file) !== 'docx' || !file.dataUrl || file.pageCount || file.metaPending)
        return false;
    file.metaPending = true;
    try {
        file.pageCount = (await pagesFor(file.dataUrl)).pages.length;
        knownDocxPages.set(String(file.dataUrl).split('?')[0], file.pageCount);
    }
    catch {
        file.pageCount = 1;
    }
    file.metaPending = false;
    return true;
}
const knownDocxPages = new Map();
export function applyKnownDocxMeta(file) {
    if (!file || file.pageCount || !file.dataUrl || officeFormatOf(file) !== 'docx')
        return;
    const n = knownDocxPages.get(String(file.dataUrl).split('?')[0]);
    if (n)
        file.pageCount = n;
}
export function docxPageHTML(f, n, thumb = 0) {
    return `<div class="voffice vdocx${thumb ? ' vdocx-thumb' : ''}" data-office-url="${esc(f.dataUrl)}" data-office-format="docx" data-office-page="${n}"${thumb ? ` data-office-thumb="${thumb}"` : ''}></div>`;
}
export function officeHostHTML(f) {
    const format = officeFormatOf(f);
    if (!format || !f.dataUrl)
        return '';
    return `<div class="voffice" data-office-url="${esc(f.dataUrl)}" data-office-format="${format}" data-office-name="${esc(f.name || '')}">
    <div class="vpdf-load"><div class="sk-h"></div>${[100, 92, 96, 85].map((w) => `<div class="sk-line" style="width:${w}%"></div>`).join('')}</div></div>`;
}
const viewOf = (host) => officeState(host, host.dataset.officeUrl);
export function sheetMatches(sheet, query) {
    const q = query.trim().toLowerCase();
    if (!q)
        return [];
    const out = [];
    [...sheet.rows.keys()].sort((a, b) => a - b).forEach((r) => {
        const row = sheet.rows.get(r);
        [...row.keys()].sort((a, b) => a - b).forEach((c) => { if (row.get(c).text.toLowerCase().includes(q))
            out.push([r, c]); });
    });
    return out;
}
const MAX_COL_CHARS = 36;
function headerRow(sheet) {
    if (sheet.frozen)
        return sheet.frozen - 1;
    const rows = [...sheet.rows.keys()].sort((a, b) => a - b);
    return rows.find((r) => sheet.rows.get(r).size > 1) ?? -1;
}
function frozenRows(sheet) {
    return Math.min(sheet.frozen || (sheet.csvHeader ?? 0), sheet.maxRow + 1, 20);
}
function sortable(sheet) {
    return !sheet.merges.length && frozenRows(sheet) > 0 && sheet.maxRow >= frozenRows(sheet)
        && sheet.rows.size === sheet.maxRow + 1;
}
function orderRows(sheet, v) {
    if (!v.detail || v.sort == null || !sortable(sheet))
        return null;
    const rows = [...sheet.rows.keys()].filter(r => r >= frozenRows(sheet));
    const collator = new Intl.Collator(getFormatLocale(), { numeric: true, sensitivity: 'base' });
    const values = new Map(rows.map(r => {
        const cell = sheet.rows.get(r).get(v.sort);
        const text = cell?.text || '';
        const number = cell?.num ? Number(text.replace(/\s/g, '').replace(',', '.')) : NaN;
        return [r, Number.isFinite(number) ? number : text];
    }));
    return rows.sort((a, b) => {
        const x = values.get(a), y = values.get(b);
        if (x === '' || y === '')
            return Number(x === '') - Number(y === '');
        return v.dir * (typeof x === 'number' && typeof y === 'number' ? x - y : collator.compare(x, y));
    });
}
function rowPage(host, sheet, row) {
    const pos = host._oxOrder ? host._oxOrder.indexOf(row) : row - frozenRows(sheet);
    return Math.max(0, Math.floor(pos / PAGE_ROWS));
}
function sheetTableHTML(sheet, v, hits, tabs, order) {
    const start = v.start;
    const cols = Math.min(sheet.maxCol + 1, start + MAX_COLS);
    const frozen = frozenRows(sheet);
    const total = sheet.maxRow + 1;
    const pages = Math.max(1, Math.ceil(Math.max(0, total - frozen) / PAGE_ROWS));
    v.page = Math.min(v.page, pages - 1);
    const from = frozen + v.page * PAGE_ROWS;
    const to = Math.min(total - 1, from + PAGE_ROWS - 1);
    const anchors = new Map();
    const covered = new Set();
    const clip = (r0, r1, lo, hi) => [Math.max(r0, lo), Math.min(r1, hi)];
    const place = (lo, hi) => sheet.merges.forEach((m) => {
        const [a, b] = clip(m.r0, m.r1, lo, hi);
        if (a > b || m.c0 >= cols || m.c1 < start)
            return;
        const first = Math.max(m.c0, start);
        anchors.set(`${a},${first}`, { rs: b - a + 1, cs: Math.min(m.c1, cols - 1) - first + 1, src: m });
        for (let r = a; r <= b; r++)
            for (let c = first; c <= Math.min(m.c1, cols - 1); c++)
                if (r !== a || c !== first)
                    covered.add(`${r},${c}`);
    });
    place(0, frozen - 1);
    place(from, to);
    const hitSet = new Set(hits.map(([r, c]) => `${r},${c}`));
    const cur = hits[v.hit] ? `${hits[v.hit][0]},${hits[v.hit][1]}` : '';
    const canSort = v.detail && sortable(sheet);
    const rowHTML = (r, tag) => {
        const row = sheet.rows.get(r);
        let html = `<tr data-ox-r="${r}"><th class="ox-rn" scope="row">${r + 1}</th>`;
        for (let c = start; c < cols; c++) {
            const key = `${r},${c}`;
            if (covered.has(key))
                continue;
            const a = anchors.get(key);
            const cell = (a ? (sheet.rows.get(a.src.r0) || new Map()).get(a.src.c0) : null) || (row && row.get(c));
            const cls = [c === 0 && !a ? 'ox-first' : '', cell && cell.num ? 'num' : '', hitSet.has(key) ? 'hit' : '', key === cur ? 'cur' : ''].filter(Boolean).join(' ');
            const sort = canSort && r === frozen - 1 && cell
                ? `<button type="button" data-ox-sort="${c}" aria-label="${esc(t('office.sort'))} ${esc(cell.text)}">${v.sort === c ? (v.dir > 0 ? '↑' : '↓') : '↕'}</button>` : '';
            html += `<${tag}${cls ? ` class="${cls}"` : ''}${a && a.rs > 1 ? ` rowspan="${a.rs}"` : ''}${a && a.cs > 1 ? ` colspan="${a.cs}"` : ''} data-ox-cell="${a ? a.src.r0 + ',' + a.src.c0 : key}">${sort}${cell ? esc(cell.text) : ''}</${tag}>`;
        }
        return `${html}</tr>`;
    };
    const widths = Array.from({ length: cols - start }, (_, c) => `<col style="width:calc(${Math.round(Math.min(MAX_COL_CHARS, sheet.widths.get(start + c) || 12) * 7 + 10)}px * var(--ozoom, 1))">`).join('');
    let body = '';
    for (let r = from; r <= to; r++)
        body += rowHTML(order?.[r - frozen] ?? r, 'td');
    let head = '';
    for (let r = 0; r < frozen; r++)
        head += rowHTML(r, 'td');
    const columns = sheet.maxCol < MAX_COLS ? '' : `<div class="ox-pager">
      <button type="button" class="btn btn-ghost btn-sm" data-ox-cols="-1" ${start ? '' : 'disabled'} aria-label="${esc(t('office.prevCol'))}">‹</button>
      <span>${colName(start)}–${colName(cols - 1)}</span>
      <button type="button" class="btn btn-ghost btn-sm" data-ox-cols="1" ${cols > sheet.maxCol ? 'disabled' : ''} aria-label="${esc(t('office.nextCol'))}">›</button></div>`;
    const pager = pages > 1 ? `<div class="ox-pager">
      <button type="button" class="btn btn-ghost btn-sm" data-ox-page="-1" ${v.page <= 0 ? 'disabled' : ''} aria-label="${esc(t('office.prevRows'))}">‹</button>
      <span class="muted">${esc(t('office.rows', { from: from + 1, to: to + 1, total }))}</span>
      ${Array.from({ length: Math.min(3, pages) }, (_, i) => {
        const page = Math.max(0, Math.min(v.page - 1, pages - 3)) + i;
        return `<button type="button" class="ox-tab ${v.page === page ? 'on' : ''}" data-ox-to="${page}">${page + 1}</button>`;
    }).join('')}
      <button type="button" class="btn btn-ghost btn-sm" data-ox-page="1" ${v.page >= pages - 1 ? 'disabled' : ''} aria-label="${esc(t('office.nextRows'))}">›</button></div>` : '';
    if (total <= 0 || cols <= 0)
        return `${tabs}<div class="ox-empty muted">${esc(t('office.emptySheet'))}</div>`;
    return `<div class="ox-scroll" data-ox-scroll><table class="ox-table"><colgroup><col class="ox-rn-col">${widths}</colgroup>
    <thead><tr><th class="ox-corner"></th>${Array.from({ length: cols - start }, (_, c) => `<th${start + c === 0 ? ' class="ox-first"' : ''}>${colName(start + c)}</th>`).join('')}</tr>${head}</thead>
    <tbody>${body}</tbody></table></div>
    <div class="ox-footer">${tabs}${columns}${pager || `<small>${esc(t('office.rows', { from: 1, to: total, total }))}</small>`}</div>`;
}
const SEARCH_ICON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 4.5 4.5"/></svg>';
const UP_ICON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 12.5 5-5 5 5"/></svg>';
const DOWN_ICON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m5 7.5 5 5 5-5"/></svg>';
function searchHTML(v, count) {
    return `<div class="ox-search">
    <input type="search" class="input ox-q" data-ox-q value="${esc(v.query)}" placeholder="${esc(t('office.search'))}" aria-label="${esc(t('office.search'))}">
    <span class="muted ox-count" data-ox-count data-total="${count}" role="status">${v.query.trim() ? esc(count ? t('office.matches', { n: v.hit + 1, total: count }) : t('office.noMatches')) : ''}</span>
    <button type="button" class="btn btn-ghost btn-sm" data-ox-hit="-1" ${count ? '' : 'disabled'} aria-label="${esc(t('office.prevMatch'))}">↑</button>
    <button type="button" class="btn btn-ghost btn-sm" data-ox-hit="1" ${count ? '' : 'disabled'} aria-label="${esc(t('office.nextMatch'))}">↓</button>
  </div>`;
}
export function officeSearchHTML(f) {
    if (!officeFormatOf(f))
        return '';
    const label = esc(t('office.search'));
    const reading = officeFormatOf(f) === 'docx' ? `<button type="button" class="tool-btn ox-read" data-ox-read aria-pressed="false" title="${esc(t('office.read'))}" aria-label="${esc(t('office.read'))}"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M12 6Q6 3 2 5v14q5-2 10 0 5-2 10 0V5Q17 3 12 6v13"/></svg></button>` : '';
    return `<div class="tool-group ox-tsearch" data-ox-search>${reading}
    <button type="button" class="tool-btn ox-toggle" data-ox-toggle aria-expanded="false" title="${label}" aria-label="${label}">${SEARCH_ICON}</button>
    <div class="ox-tfield"><input type="search" class="input ox-q" data-ox-q placeholder="${label}" aria-label="${label}">
    <span class="muted ox-count" data-ox-count data-total="0" role="status"></span>
    <button type="button" class="tool-btn" data-ox-hit="-1" disabled title="${esc(t('office.prevMatch'))}" aria-label="${esc(t('office.prevMatch'))}">${UP_ICON}</button>
    <button type="button" class="tool-btn" data-ox-hit="1" disabled title="${esc(t('office.nextMatch'))}" aria-label="${esc(t('office.nextMatch'))}">${DOWN_ICON}</button></div>
  </div>`;
}
const toolbarSearch = (host) => host.closest('.viewer')?.querySelector('[data-ox-search]') || null;
const searchBox = (host) => toolbarSearch(host) || host.querySelector('.ox-search');
function showCount(box, v, total) {
    if (!box)
        return;
    const count = box.querySelector('[data-ox-count]');
    if (count) {
        count.dataset.total = String(total);
        count.textContent = v.query.trim() ? (total ? t('office.matches', { n: v.hit + 1, total }) : t('office.noMatches')) : '';
    }
    box.querySelectorAll('[data-ox-hit]').forEach((b) => { b.disabled = !total; });
}
function wireSearch(host, ctl) {
    const box = searchBox(host);
    if (!box)
        return;
    const v = viewOf(host);
    const q = box.querySelector('[data-ox-q]');
    const toggle = box.querySelector('[data-ox-toggle]');
    if (!q)
        return;
    if (q.value !== v.query && document.activeElement !== q)
        q.value = v.query;
    let timer = 0;
    q.oninput = () => {
        clearTimeout(timer);
        timer = setTimeout(() => { v.query = q.value; v.hit = 0; ctl.run(); }, 200);
    };
    q.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Escape' && toggle) {
            box.classList.remove('open');
            toggle.setAttribute('aria-expanded', 'false');
            return;
        }
        if (e.key !== 'Enter')
            return;
        e.preventDefault();
        clearTimeout(timer);
        if (v.query !== q.value) {
            v.query = q.value;
            v.hit = 0;
            ctl.run();
        }
        else
            ctl.step(e.shiftKey ? -1 : 1);
    };
    box.querySelectorAll('[data-ox-hit]').forEach((b) => { b.onclick = () => ctl.step(Number(b.dataset.oxHit)); });
    if (toggle)
        toggle.onclick = () => {
            const open = box.classList.toggle('open');
            toggle.setAttribute('aria-expanded', String(open));
            if (open)
                q.focus();
        };
    host._oxCtl = ctl;
    if (host.dataset.officePage === '1')
        bindReading(host, v);
}
function focusCell(host, sheet, v, reveal = false) {
    host.querySelectorAll('.ox-selected,.ox-active').forEach(el => el.classList.remove('ox-selected', 'ox-active'));
    const td = host.querySelector(`[data-ox-cell="${v.row},${v.col}"]`);
    td?.classList.add('ox-selected');
    td?.closest('tr')?.classList.add('ox-active');
    td?.closest('table')?.tHead?.rows[0].cells[v.col - v.start + 1]?.classList.add('ox-active');
    const value = sheet.rows.get(v.row)?.get(v.col)?.text || '';
    host.querySelector('.ox-ref').textContent = td ? colName(v.col) + (v.row + 1) : '—';
    host.querySelector('.ox-value').textContent = value;
    const copy = host.querySelector('[data-ox-copy]');
    if (copy)
        copy.disabled = !value;
    host.querySelector('[data-ox-detail]').setAttribute('aria-pressed', String(!!v.detail));
    if (!v.detail || v.row == null)
        mountOfficePanel(host, '');
    else {
        const rows = host._oxOrder || (sheet._rows ??= [...sheet.rows.keys()].sort((a, b) => a - b));
        const at = rows.indexOf(v.row);
        const prev = rows[at - 1];
        const next = rows[at + 1];
        const panel = mountOfficePanel(host, rowDetails(sheet, v.row, headerRow(sheet), colName, prev, next));
        if (panel)
            panel.onclick = e => {
                const move = e.target.closest('[data-ox-row]');
                if (move) {
                    const row = move.dataset.oxRow === '1' ? next : prev;
                    if (row == null)
                        return;
                    v.row = row;
                    if (!sheet.rows.get(row).has(v.col))
                        v.col = sheet.rows.get(row).keys().next().value;
                    v.page = rowPage(host, sheet, row);
                    v.start = Math.floor(v.col / MAX_COLS) * MAX_COLS;
                    if (!host.querySelector(`[data-ox-cell="${row},${v.col}"]`)) {
                        host._oxRepaint();
                        return;
                    }
                    focusCell(host, sheet, v, true);
                }
                if (e.target.closest('[data-ox-close]'))
                    host.querySelector('[data-ox-detail]').click();
            };
    }
    if (reveal)
        td?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
}
function paintBook(host, book, v) {
    if (!book.sheets.length) {
        host.textContent = t('office.emptySheet');
        return;
    }
    v.sheet = Math.min(v.sheet, book.sheets.length - 1);
    const sheet = book.sheets[v.sheet];
    host._oxOrder = orderRows(sheet, v);
    const hits = sheetMatches(sheet, v.query);
    if (v.hit >= hits.length)
        v.hit = 0;
    if (hits[v.hit] && v.seek) {
        [v.row, v.col] = hits[v.hit];
        v.start = Math.floor(v.col / MAX_COLS) * MAX_COLS;
        v.page = rowPage(host, sheet, v.row);
    }
    v.seek = false;
    if (v.row == null) {
        const from = frozenRows(sheet) + v.page * PAGE_ROWS;
        v.row = host._oxOrder?.[v.page * PAGE_ROWS] ?? (sheet.rows.size ? Math.min(from, sheet.maxRow) : null);
        v.col = v.start;
    }
    const tabs = book.sheets.length > 1 ? `<div class="ox-tabs" role="tablist" aria-label="${esc(t('office.sheets'))}">${book.sheets.map((s, i) => `<button type="button" role="tab" class="ox-tab ${i === v.sheet ? 'on' : ''}" aria-selected="${i === v.sheet}" data-ox-sheet="${i}">${esc(s.name)}</button>`).join('')}</div>` : '';
    const inline = toolbarSearch(host) ? '' : searchHTML(v, hits.length);
    host.innerHTML = `<div class="ox-bar">${inline}${csvOptions(book)}
    <div class="ox-line"><b class="ox-ref"></b><span class="ox-value" aria-label="${esc(t('office.cell'))}"></span>${copyControl()}
    <button type="button" class="ox-tab" data-ox-detail ${sheet.rows.size ? '' : 'disabled'}>${esc(t('office.row'))}</button></div></div>${sheetTableHTML(sheet, v, hits, tabs, host._oxOrder)}`;
    showCount(searchBox(host), v, hits.length);
    focusCell(host, sheet, v, true);
    const active = host.querySelector('.ox-tabs .on');
    if (active)
        active.parentElement.scrollLeft = active.offsetLeft - active.parentElement.offsetLeft;
}
function markText(root, query) {
    const q = query.trim().toLowerCase();
    if (!q)
        return [];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    for (let n = walker.nextNode(); n; n = walker.nextNode())
        nodes.push(n);
    const marks = [];
    nodes.forEach((node) => {
        const text = node.nodeValue;
        const low = text.toLowerCase();
        let at = low.indexOf(q);
        if (at < 0)
            return;
        const frag = document.createDocumentFragment();
        let last = 0;
        while (at >= 0) {
            frag.append(text.slice(last, at));
            const m = document.createElement('mark');
            m.className = 'od-hit';
            m.textContent = text.slice(at, at + q.length);
            frag.append(m);
            marks.push(m);
            last = at + q.length;
            at = low.indexOf(q, last);
        }
        frag.append(text.slice(last));
        node.replaceWith(frag);
    });
    return marks;
}
function paintDoc(host, model, v) {
    host.innerHTML = `${toolbarSearch(host) ? '' : `<div class="ox-bar">${searchHTML(v, 0)}</div>`}<article class="od-page" data-od-body>${model.html || `<p class="muted">${esc(t('office.emptyDoc'))}</p>`}</article>`;
    const marks = markText(host.querySelector('[data-od-body]'), v.query);
    if (v.hit >= marks.length)
        v.hit = 0;
    showCount(searchBox(host), v, marks.length);
    if (marks[v.hit]) {
        marks[v.hit].classList.add('cur');
        if (marks[v.hit].scrollIntoView)
            marks[v.hit].scrollIntoView({ block: 'center' });
    }
}
function paint(host, model) {
    const v = viewOf(host);
    if (host.dataset.officeFormat === 'docx')
        paintDoc(host, model, v);
    else
        paintBook(host, model, v);
}
function bind(host, model) {
    const v = viewOf(host);
    const total = () => Number(searchBox(host)?.querySelector('[data-ox-count]')?.dataset.total || 0);
    const repaint = (focus) => {
        const inline = !toolbarSearch(host);
        paint(host, model);
        if (inline)
            wireSearch(host, ctl);
        if (inline && focus) {
            const q = host.querySelector('[data-ox-q]');
            if (q) {
                q.focus();
                q.setSelectionRange(q.value.length, q.value.length);
            }
        }
        fitChrome(host);
    };
    const ctl = {
        run: () => { v.seek = true; repaint(true); },
        step: (d) => { const n = total(); if (n) {
            v.hit = (v.hit + d + n) % n;
            v.seek = true;
            repaint(true);
        } },
    };
    wireSearch(host, ctl);
    host._oxRepaint = repaint;
    host.addEventListener('change', e => {
        const key = e.target.dataset.oxParam;
        if (key !== 'encoding' && key !== 'delimiter')
            return;
        v[key] = e.target.value;
        model = parseCsv(model.bytes, host.dataset.officeName, v);
        Object.assign(v, { page: 0, row: null, start: 0, sort: null, hit: 0, seek: true });
        repaint();
    });
    const select = e => {
        const td = e.target.closest('td[data-ox-cell]');
        if (!td || !model.sheets)
            return;
        [v.row, v.col] = td.dataset.oxCell.split(',').map(Number);
        if (e.type === 'dblclick' && !v.detail) {
            v.detail = true;
            repaint();
            return;
        }
        focusCell(host, model.sheets[v.sheet], v, e.type === 'dblclick');
    };
    host.addEventListener('dblclick', select);
    host.addEventListener('click', e => {
        if (!model.sheets?.length)
            return;
        const sheet = model.sheets[v.sheet];
        if (e.target.closest('[data-ox-copy]'))
            return copyValue(sheet.rows.get(v.row)?.get(v.col)?.text);
        if (e.target.closest('[data-ox-detail]')) {
            v.detail = !v.detail;
            v.sort = null;
            host._oxOrder = null;
            v.page = rowPage(host, sheet, v.row);
            repaint();
            return;
        }
        const sort = e.target.closest('[data-ox-sort]');
        if (sort) {
            const col = Number(sort.dataset.oxSort);
            v.dir = v.sort === col ? -v.dir : 1;
            v.sort = col;
            v.page = 0;
            v.row = null;
            repaint();
            return;
        }
        const tab = e.target.closest('[data-ox-sheet]');
        const page = e.target.closest('[data-ox-page]');
        const to = e.target.closest('[data-ox-to]');
        const cols = e.target.closest('[data-ox-cols]');
        if (!tab && !page && !cols && !to) {
            select(e);
            return;
        }
        if (tab)
            Object.assign(v, { sheet: Number(tab.dataset.oxSheet), page: 0, start: 0, sort: null, hit: 0, seek: true });
        if (to)
            v.page = Number(to.dataset.oxTo);
        if (page)
            v.page = Math.max(0, v.page + Number(page.dataset.oxPage));
        if (cols)
            v.start = Math.max(0, v.start + Number(cols.dataset.oxCols) * MAX_COLS);
        v.row = null;
        host.closest('[data-vstage], [data-cmp-stage]')?.scrollTo?.(0, 0);
        repaint();
    });
}
const PAD_COL = 80;
function fillGrid(host) {
    for (let i = 0; i < 3 && fillGridOnce(host); i++)
        ;
}
function fillGridOnce(host) {
    const table = host.querySelector('.ox-table');
    const stage = host.closest('[data-vstage], [data-cmp-stage]');
    if (!table || !stage)
        return false;
    const corner = table.querySelector('.ox-corner');
    const z = corner ? corner.getBoundingClientRect().width / 46 : 1;
    if (!(z > 0))
        return false;
    const pads = [...table.querySelectorAll('.ox-pad')];
    const padW = pads.filter((el) => el.tagName === 'COL').length;
    const padRows = table.querySelectorAll('tbody tr.ox-pad').length;
    const st = stage.getBoundingClientRect();
    const tb = table.getBoundingClientRect();
    const colW = PAD_COL * z;
    const dataW = tb.width - padW * colW;
    const sample = table.querySelector('tbody tr.ox-pad') || table.querySelector('tbody tr:last-child');
    const rowH = (sample ? sample.getBoundingClientRect().height : 0) || 24 * z;
    const dataBottom = tb.bottom - padRows * rowH;
    const lastPage = !host.querySelector('[data-ox-page="1"]:not([disabled])');
    const cs = getComputedStyle(stage);
    const left0 = st.left + stage.clientLeft - stage.scrollLeft;
    const top0 = st.top + stage.clientTop - stage.scrollTop;
    const roomW = stage.clientWidth - (parseFloat(cs.paddingRight) || 0) - (tb.left + dataW - left0);
    const roomH = stage.clientHeight - (host.querySelector('.ox-footer')?.offsetHeight || 0) - (parseFloat(cs.paddingBottom) || 0) - (dataBottom - top0);
    const wantCols = Math.max(0, Math.floor(roomW / colW - 0.02));
    const wantRows = lastPage ? Math.max(0, Math.floor(roomH / rowH - 0.02)) : 0;
    if (wantCols === padW && wantRows === padRows)
        return false;
    pads.forEach((el) => el.remove());
    const dataCols = table.querySelectorAll('colgroup col:not(.ox-rn-col)').length;
    const colgroup = table.querySelector('colgroup');
    for (let i = 0; i < wantCols; i++)
        colgroup.insertAdjacentHTML('beforeend', `<col class="ox-pad" style="width:calc(${PAD_COL}px * var(--ozoom, 1))">`);
    const empty = '<td class="ox-pad"></td>'.repeat(wantCols);
    table.querySelectorAll('tr').forEach((tr, i) => {
        if (i === 0)
            for (let c = 0; c < wantCols; c++)
                tr.insertAdjacentHTML('beforeend', `<th class="ox-pad">${colName(viewOf(host).start + dataCols + c)}</th>`);
        else
            tr.insertAdjacentHTML('beforeend', empty);
    });
    const nums = [...table.querySelectorAll('tbody .ox-rn, thead .ox-rn')].map((th) => Number(th.textContent) || 0);
    let n = nums.length ? Math.max(...nums) : 0;
    const tbody = table.querySelector('tbody');
    const allCols = dataCols + wantCols;
    for (let r = 0; r < wantRows; r++)
        tbody.insertAdjacentHTML('beforeend', `<tr class="ox-pad"><th class="ox-rn" scope="row">${++n}</th>${'<td></td>'.repeat(allCols)}</tr>`);
    return true;
}
function watchGrid(host) {
    if (host._oxGrid || typeof ResizeObserver === 'undefined')
        return;
    const stage = host.closest('[data-vstage], [data-cmp-stage]');
    if (!stage)
        return;
    let raf = 0;
    const ro = new ResizeObserver(() => {
        if (!host.isConnected) {
            ro.disconnect();
            return;
        }
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => fitChrome(host));
    });
    ro.observe(stage);
    host._oxGrid = ro;
    host._oxGridTable = null;
    const sync = () => {
        const table = host.querySelector('.ox-table');
        if (table && table !== host._oxGridTable) {
            if (host._oxGridTable)
                ro.unobserve(host._oxGridTable);
            host._oxGridTable = table;
            ro.observe(table);
        }
    };
    host._oxGridSync = sync;
    sync();
}
function fitChrome(host) {
    const stage = host.closest('[data-vstage], [data-cmp-stage]');
    if (stage) {
        const style = getComputedStyle(stage);
        const pad = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight) || 0;
        host.style.setProperty('--ox-stage-w', `${Math.max(0, stage.clientWidth - pad)}px`);
        host.style.setProperty('--ox-stick-l', `${-(parseFloat(getComputedStyle(stage).paddingLeft) || 0)}px`);
        host.style.setProperty('--ox-bar-w', `${Math.max(0, stage.clientWidth - pad)}px`);
        host.style.setProperty('--ox-stick-t', `${-(parseFloat(getComputedStyle(stage).paddingTop) || 0)}px`);
    }
    const bar = host.querySelector('.ox-bar');
    const head = host.querySelector('.ox-table thead');
    const first = host.querySelector('td.ox-first');
    if (first)
        host.style.setProperty('--ox-pin', (first.offsetWidth + (host.querySelector('.ox-corner')?.offsetWidth || 0)) + 'px');
    if (bar && host._oxGrid && host._oxObservedBar !== bar) {
        if (host._oxObservedBar)
            host._oxGrid.unobserve(host._oxObservedBar);
        host._oxObservedBar = bar;
        host._oxGrid.observe(bar);
    }
    if (head)
        host.style.setProperty('--ox-head-h', head.offsetHeight + 'px');
    host.style.setProperty('--ox-bar-h', `${bar ? bar.offsetHeight : 0}px`);
    if (host.dataset.officeState === 'ready') {
        watchGrid(host);
        host._oxGridSync?.();
        fillGrid(host);
    }
}
function bindPaged(host) {
    const v = viewOf(host);
    const ribbon = () => host.closest('[data-vribbon], [data-cmp-ribbon]') || host.parentElement;
    const sheets = () => [...ribbon().querySelectorAll('.vdocx:not(.vdocx-thumb) .od-sheet')];
    let marks = [];
    const clear = () => sheets().forEach((sh) => sh.querySelectorAll('mark.od-hit').forEach((m) => m.replaceWith(m.textContent)));
    const show = () => {
        showCount(searchBox(host), v, marks.length);
        marks.forEach((m, i) => m.classList.toggle('cur', i === v.hit));
        if (marks[v.hit] && marks[v.hit].scrollIntoView)
            marks[v.hit].scrollIntoView({ block: 'center', inline: 'nearest' });
    };
    const run = () => {
        clear();
        marks = sheets().flatMap((sh) => markText(sh, v.query));
        if (v.hit >= marks.length)
            v.hit = 0;
        show();
    };
    wireSearch(host, { run, step: (d) => { if (marks.length) {
            v.hit = (v.hit + d + marks.length) % marks.length;
            show();
        } } });
    if (v.query.trim())
        setTimeout(run, 0);
}
export function paintOfficeViews(root) {
    if (!root || !root.querySelectorAll)
        return;
    root.querySelectorAll('[data-office-page]').forEach((host) => {
        if (host._oxCtl)
            wireSearch(host, host._oxCtl);
        if (host.dataset.officeState)
            return;
        host.dataset.officeState = 'loading';
        const n = Number(host.dataset.officePage) || 1;
        const thumb = Number(host.dataset.officeThumb) || 0;
        pagesFor(host.dataset.officeUrl).then(({ model, pages }) => {
            host.dataset.officeState = 'ready';
            const scale = thumb ? (thumb / (model.page || A4).w).toFixed(4) : '';
            host.innerHTML = `${n === 1 && !thumb && !toolbarSearch(host) ? `<div class="ox-bar od-bar">${searchHTML(viewOf(host), 0)}</div>` : ''}${sheetHTML(model.page, pages[n - 1] || '', scale)}`;
            if (n === 1 && !thumb)
                bindPaged(host);
        }).catch(() => {
            host.dataset.officeState = 'failed';
            host.innerHTML = `<div class="vempty-box">${esc(t('office.failed'))}</div>`;
        });
    });
    root.querySelectorAll('[data-office-url]:not([data-office-page])').forEach((host) => {
        fitChrome(host);
        if (host._oxCtl)
            wireSearch(host, host._oxCtl);
        if (host.dataset.officeState)
            return;
        host.dataset.officeState = 'loading';
        const { officeUrl: url, officeFormat: format, officeName: name } = host.dataset;
        modelFor(url, format, name).then((model) => {
            host.dataset.officeState = 'ready';
            const v = viewOf(host);
            if (model.bytes && (v.encoding || v.delimiter))
                model = parseCsv(model.bytes, name, v);
            paint(host, model);
            fitChrome(host);
            bind(host, model);
        }).catch(() => {
            host.dataset.officeState = 'failed';
            host.innerHTML = `<div class="vempty-box">${esc(t('office.failed'))}</div>`;
        });
    });
}
export function formatBadgeHTML(name, mime) {
    const format = docFormatOf(name, mime);
    const label = { docx: 'W', doc: 'W', xlsx: 'X', xls: 'X', csv: 'CSV' }[format];
    return label ? `<span class="ofmt" data-fmt="${format}" aria-label="${esc(t(`cards.tree.kind.${format}`))}">${label}</span>` : '';
}
