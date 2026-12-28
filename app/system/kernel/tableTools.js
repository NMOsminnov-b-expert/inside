import { apiDownload } from './api.js';
import { bindColumnsMenu, columnsButtonHTML, columnsMenuHTML, orderedColumns, saveColumns, resetLayout } from './columns.js';
import { openExportDialog } from './exportDialog.js';
import { showFailure } from './failure.js';
import { openLayer } from './layers.js';
import { t } from '../localization/index.js';
export const exportButton = () => `<button type="button" class="btn btn-ghost btn-sm" data-table-export aria-haspopup="dialog">${t('pages.exp.button')}</button>`;
export const columnButton = () => columnsButtonHTML().replace('data-dd-toggle', 'type="button" data-table-columns aria-expanded="false"');
export const tableTools = () => `<span class="table-tools">${exportButton()}${columnButton()}</span>`;
function showColumns(anchor, { layout, redraw }) {
    const rect = anchor.getBoundingClientRect();
    const toolbar = anchor.closest('.table-tools');
    const menu = document.createElement('div');
    menu.className = 'dd-menu table-columns-pop';
    menu.style.right = Math.max(8, Math.min(innerWidth - 348, innerWidth - rect.right)) + 'px';
    menu.style.top = rect.bottom + 6 + 'px';
    menu.style.maxHeight = Math.min(560, innerHeight - rect.bottom - 14) + 'px';
    document.body.append(menu);
    const events = new AbortController();
    const close = () => {
        events.abort();
        const search = menu.querySelector('[data-colp-q]');
        if (search?.value) {
            search.value = '';
            search.oninput?.();
        }
        release();
        menu.remove();
        anchor.setAttribute('aria-expanded', 'false');
    };
    function apply(order) {
        if (order) {
            layout.order = order;
            saveColumns(layout.key, layout.defs, order, layout.widths);
        }
        else
            resetLayout(layout);
        redraw();
        paint();
    }
    function paint() {
        const $ = (sel) => menu.querySelector(sel);
        const top = $('[data-colp-list]')?.scrollTop || 0;
        const { defs, order } = layout;
        menu.innerHTML = columnsMenuHTML(defs, order);
        bindColumnsMenu({ $, $$: (sel) => menu.querySelectorAll(sel) }, {
            defs, order, onOrder: (next) => apply(next.length ? next : order), onReset: () => apply(null),
        });
        if ($('[data-colp-list]'))
            $('[data-colp-list]').scrollTop = top;
    }
    paint();
    anchor.setAttribute('aria-expanded', 'true');
    const release = openLayer({ root: menu, close, source: anchor, kind: 'columns', initial: false });
    const opts = { signal: events.signal, capture: true };
    document.addEventListener('click', (e) => {
        if (e.composedPath().includes(menu))
            return;
        if (anchor.contains(e.target) || (!toolbar?.isConnected && e.target.closest('[data-table-columns]')))
            e.stopPropagation();
        close();
    }, opts);
    window.addEventListener('resize', close, opts);
    window.addEventListener('hashchange', close, opts);
}
export function cellText(html) {
    const el = document.createElement('template');
    el.innerHTML = html;
    return el.content.textContent.trim().replace(/\s+/g, ' ');
}
export async function collectPages(total, load) {
    const rows = [];
    while (rows.length < total) {
        const page = await load(rows.length, Math.min(200, total - rows.length));
        if (!page.length || rows.length + page.length > total)
            throw new Error(t('pages.exp.changed'));
        rows.push(...page);
    }
    return rows;
}
function showExport(anchor, spec) {
    const { key, title, layout, page, total = page.length, selected, id = (r) => r.id, all, text, toast, numbers = [], categories = [], offset = 0, pageOnly = false, allOnly = false } = spec;
    const columns = layout.defs.filter((c) => c.label && c.exportable !== false).map((c) => ({
        key: c.key, label: cellText(c.label), num: c.num || numbers.includes(c.key), cat: categories.includes(c.key),
    }));
    const screen = orderedColumns(layout.defs, layout.order).map((c) => c.key).filter((k) => columns.some((c) => c.key === k));
    const ids = new Set(selected?.keys());
    const marked = (r) => ids.has(id(r));
    const counts = { all: pageOnly ? undefined : total, page: allOnly ? undefined : page.length, selected: selected ? ids.size : undefined };
    const value = (k, row, i) => String(text(k, row, i) ?? '');
    openExportDialog({
        anchor, storeKey: key, title, columns, screen, counts,
        onError: (err) => showFailure(err, { toast, title: t('pages.export.failed') }),
        sample: () => page, selectedSample: () => page.filter(marked),
        text: (k, row) => value(k, row, page.indexOf(row) + offset),
        onExport: async (req) => {
            const n = counts[req.scope];
            if (n > 20000)
                throw new Error(t('pages.exp.limitRows'));
            let source = page;
            if (req.scope === 'selected')
                source = page.filter(marked);
            if (req.scope !== 'page' && source.length !== n && all) {
                source = await all();
                if (req.scope === 'selected')
                    source = source.filter(marked);
            }
            if (source.length !== n || new Set(source.map(id)).size !== n)
                throw new Error(t('pages.exp.changed'));
            const rows = source.map((row, i) => req.columns.map((c) => value(c.key, row, i + (req.scope === 'page' ? offset : 0))));
            const result = await apiDownload('/tables/export', {
                format: req.format, columns: req.columns, look: req.look, pdf: req.pdf, options: req.options,
                title, rows, numbers: columns.filter((c) => c.num).map((c) => c.key),
            });
            return result.rows ?? n;
        },
    });
}
export function bindPhoneExport(root, ask, spec) {
    const button = root.querySelector('[data-export-open]');
    if (!button)
        return;
    button.onclick = async () => {
        if (button.disabled)
            return;
        button.disabled = true;
        try {
            const { rows, total } = await ask();
            const params = spec(rows, total);
            if (!rows.length)
                showFailure(new Error(t('pages.exp.nothing')), { toast: params.toast });
            else
                showExport(button, { ...params, allOnly: true });
        }
        catch (e) {
            showFailure(e, { title: t('pages.export.failed') });
        }
        finally {
            button.disabled = false;
        }
    };
}
export function bindTools(root, getSpec) {
    const download = root.querySelector('[data-table-export]');
    const choose = root.querySelector('[data-table-columns]');
    if (download)
        download.onclick = () => {
            const spec = getSpec();
            if (!spec.page.length) {
                showFailure(new Error(t('pages.exp.changed')), { toast: spec.toast });
                return;
            }
            showExport(download, spec);
        };
    if (choose)
        choose.onclick = () => showColumns(choose, getSpec());
}
