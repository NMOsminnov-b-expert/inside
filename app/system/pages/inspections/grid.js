import { bindLocalFilters, filterRows, localTableHTML } from './localFilters.js';
import { pageText, t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { gridHeadHTML, pagerHTML, PAGE_SIZES, loadPageSize, savePageSize, bindListControls } from '../../kernel/dataTable.js';
import { tableLayout, layoutColumns, layoutBoxAttrs, layoutColGroupHTML, bindTableLayout } from '../../kernel/columns.js';
const sizeKey = (key) => `inside.insp.${key}.size`;
const layoutOf = (key, cols) => tableLayout(`inside.insp.${key}.cols`, cols);
export const gridState = (key, sort = null, size = 25) => ({ key, sort, page: 1, size: loadPageSize(sizeKey(key), size) });
const cmp = (a, b) => {
    if (a == null || a === '')
        return b == null || b === '' ? 0 : 1;
    if (b == null || b === '')
        return -1;
    if (typeof a === 'number' && typeof b === 'number')
        return a - b;
    return String(a).localeCompare(String(b), 'ru', { numeric: true });
};
export function sortRows(rows, cols, sort) {
    const col = sort && cols.find((c) => c.sort === sort.key);
    if (!col || !col.value)
        return rows;
    const dir = sort.dir === 'desc' ? -1 : 1;
    const empty = (v) => v == null || v === '';
    return [...rows].sort((x, y) => {
        const a = col.value(x);
        const b = col.value(y);
        if (empty(a) || empty(b))
            return cmp(a, b);
        return cmp(a, b) * dir;
    });
}
export function pageRows(rows, g) {
    const last = Math.max(1, Math.ceil(rows.length / g.size));
    const page = Math.min(g.page, last);
    return rows.slice((page - 1) * g.size, page * g.size);
}
export const emptyRowHTML = (n, inner) => `<tr class="ins-empty-tr"><td colspan="${n}">${inner}</td></tr>`;
export const notDeployedHTML = () => `<div class="dtbl-empty"><b>${esc(t('insp.absent.part.title'))}</b><span>${esc(t('insp.absent.blockText'))}</span></div>`;
export function gridHTML({ g, cols, rows, total = null, row = null, hint = '', empty = '', lead = '', pager = true, tableClass = '' }) {
    const lay = layoutOf(g.key, cols);
    const shown = layoutColumns(lay);
    const server = total != null;
    const local = !server && ['stats', 'regions', 'totals', 'reports', 'pstats'].includes(g.key);
    if (local) {
        g.source = rows;
        rows = filterRows(g, cols, rows);
        if (!rows.length && g.source.length)
            empty = `<div class="dtbl-empty">${esc(pageText('pages.nothing.found'))}</div>`;
    }
    const list = server ? rows : pageRows(sortRows(rows, cols, g.sort), g);
    const mobileKeys = ['plans', 'pvisits', 'preports'].includes(g.key);
    const label = (c) => mobileKeys ? ` data-field="${esc(c.key)}" data-caption="${esc(c.label || '')}"` : '';
    const body = list.map((r) => {
        const x = row ? row(r) : {};
        return `<tr${x.attrs ? ` ${x.attrs}` : ''}${x.cls ? ` class="${x.cls}"` : ''}>${shown.map((c) => `<td${label(c)} class="${[c.num ? 'num' : '', c.fixed ? 'chk' : ''].filter(Boolean).join(' ')}">${c.cell(r)}</td>`).join('')}</tr>`;
    }).join('');
    const all = server ? total : rows.length;
    const content = !rows.length && empty ? emptyRowHTML(shown.length, empty) : lead + body;
    const table = `<div class="dtbl-plate ins-tbl" data-grid="${esc(g.key)}" ${layoutBoxAttrs(lay)}><table class="itbl dtbl-grid${tableClass ? ' ' + esc(tableClass) : ''}" data-layout>${layoutColGroupHTML(lay)}${gridHeadHTML(shown, g.sort, { resizable: true })}<tbody>${content}</tbody></table></div>
    ${pager || hint ? gridFooter(g, all, hint, pager) : ''}`;
    return local ? localTableHTML(g, table) : table;
}
export function gridFooter(g, total, hint = '', pager = true, legend = '') {
    return `<div class="dtbl-foot" data-grid-foot="${esc(g.key)}">${legend || `<span class="ins-muted">${esc(hint)}</span>`}${pager ? pagerHTML({ page: g.page, pageSize: g.size, total, sizes: PAGE_SIZES }) : ''}</div>`;
}
export function bindGrid(root, g, cols, onChange) {
    const box = root.querySelector(`[data-grid="${g.key}"]`);
    if (box) {
        if (g.source)
            bindLocalFilters(box, g, cols, g.source, onChange);
        bindTableLayout(box, layoutOf(g.key, cols), {
            onOrder: () => onChange('order'),
            preserveWidths: ['plans', 'pvisits', 'preports', 'pstats'].includes(g.key),
        });
        bindListControls(box, { sort: g.sort, onSort: (s) => { g.sort = s; g.page = 1; onChange('sort'); } });
    }
    bindListControls(root.querySelector(`[data-grid-foot="${g.key}"]`), {
        onPage: (n) => { g.page = n; onChange('page'); },
        onSize: (n) => { g.size = n; g.page = 1; savePageSize(sizeKey(g.key), n); onChange('size'); },
    });
}
