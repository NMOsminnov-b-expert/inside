import { openLayer } from './layers.js';
import { bindVirtual } from './virtualList.js';
import { isMobilePaging, MOBILE_PAGE_SIZES, mobilePageSize, saveMobilePageSize, pageSizeOk } from './mobilePaging.js';
import { t as translate, getFormatLocale } from '../localization/index.js';
import { esc, scrollHost, scrollEvents } from './dom.js';
import { cellStyle, headAttrs, colLabelHTML, resizeGripHTML } from './columns.js';
export const ROW_H = 38;
export function headHTML({ cols, widths, sort = null, selectable = false }) {
    const check = selectable
        ? `<div class="dtbl-th check" role="columnheader"><input type="checkbox" data-select-page title="${translate('cards.choosePage')}" aria-label="${translate('cards.choosePage')}"></div>`
        : '';
    return `<div class="dtbl-thead" role="row">${check}${cols.map((c, i) => `<div
    class="dtbl-th ${c.align === 'right' ? 'right' : ''} ${c.sort ? 'sortable' : ''}" role="columnheader"
    style="${cellStyle(c, widths)}" ${headAttrs(c)}
    ${c.sort ? `data-sort="${esc(c.sort)}"` : ''}
    title="${esc(c.label)}${c.sort ? " " + translate('cards.clickSort') : ''}; ${translate('cards.dragReorder')}">
    ${colLabelHTML(c)}
    ${sort && sort.key === c.sort ? `<span class="dtbl-sort">${sort.dir === 'asc' ? '▲' : '▼'}</span>` : ''}
    ${resizeGripHTML(c, i === cols.length - 1)}
  </div>`).join('')}</div>`;
}
export function rowsHTML({ cols, widths, rows, startIndex = 0, cell, rowKey, selected = null, selectable = false, currentIndex = -1, }) {
    return rows.map((row, i) => {
        const key = String(rowKey(row));
        const on = selected ? selected.has(key) : false;
        const check = selectable
            ? `<div class="dtbl-td check" role="gridcell"><input type="checkbox" data-select="${esc(key)}" ${on ? 'checked' : ''}
          aria-label="${esc(translate('common.selectRow', { n: startIndex + i + 1 }))}"></div>`
            : '';
        return `<div class="dtbl-tr ${(startIndex + i) % 2 ? 'odd' : ''} ${on ? 'sel' : ''} ${startIndex + i === currentIndex ? 'cur' : ''}"
      role="row" ${selectable ? `aria-selected="${on}"` : ''}
      data-row="${esc(key)}" data-index="${startIndex + i}" tabindex="${i === 0 ? 0 : -1}">${check}${cols.map((c) => `<div
        role="gridcell" class="dtbl-td ${c.align === 'right' ? 'right' : ''} ${c.mono ? 'mono' : ''}"
        style="${cellStyle(c, widths)}">${cell(c, row, startIndex + i + 1)}</div>`).join('')}</div>`;
    }).join('');
}
export function pageNumbers(cur, last, compact = false) {
    const numbers = compact && cur > 1 && cur < last ? [cur] : [cur - 1, cur, cur + 1];
    const near = numbers.filter((n) => n > 1 && n < last);
    const out = [1, ...near, ...(last > 1 ? [last] : [])];
    const res = [];
    out.forEach((n) => {
        if (res.length && n - res[res.length - 1] > 1)
            res.push(null);
        res.push(n);
    });
    return res;
}
export function pageCountOf(total, pageSize) {
    return Math.max(1, Math.ceil(total / pageSize));
}
export function pagerHTML({ page, pageSize, total, sizes }) {
    const mobile = isMobilePaging();
    if (mobile)
        sizes = MOBILE_PAGE_SIZES;
    const sizeLabel = esc(translate('cards.rowsPerPage'));
    const options = sizes.map((n) => `<option value="${n}" ${pageSize === n ? 'selected' : ''}>${n}</option>`).join('');
    const last = pageCountOf(total, pageSize);
    const cur = Math.min(page, last);
    const from = total ? (cur - 1) * pageSize + 1 : 0;
    const to = Math.min(cur * pageSize, total);
    const pages = mobile ? [] : pageNumbers(cur, last);
    const choose = esc(translate('cards.choosePage'));
    const count = `${cur} / ${last}`;
    const compact = last === 1
        ? `<span class="dtbl-pg-current" aria-current="page">${count}</span>`
        : `<button type="button" class="dtbl-pg-gap dtbl-pg-current" aria-current="page" aria-haspopup="dialog"
        aria-expanded="false" aria-label="${choose} · ${count}">${count}</button>`;
    const nums = mobile ? compact : pages.map((n) => (n === null
        ? `<button type="button" class="dtbl-pg-gap" aria-haspopup="dialog" aria-expanded="false" aria-label="${choose}" title="${choose}">…</button>`
        : `<button type="button" class="btn btn-ghost btn-sm dtbl-pg-num${n === cur ? ' cur' : ''}" data-page-to="${n}"${n === cur ? ' aria-current="page"' : ''}>${n}</button>`)).join('');
    return `<nav class="dtbl-pg" data-current="${cur}" aria-label="${translate('cards.listPages')}">
    <span class="muted dtbl-pg-of">${translate('cards.pageRange', { from: from.toLocaleString('ru'), to: to.toLocaleString('ru'), total: total.toLocaleString('ru') })}</span>
    <div class="dtbl-pg-controls">
      <button type="button" class="btn btn-ghost btn-sm dtbl-pg-prev" data-page-to="${cur - 1}" ${cur <= 1 ? 'disabled' : ''} aria-label="${translate('cards.previousPage')}" title="${translate('cards.previousPage')}">◀</button>
      ${nums}
      <button type="button" class="btn btn-ghost btn-sm dtbl-pg-next" data-page-to="${cur + 1}" ${cur >= last ? 'disabled' : ''} aria-label="${translate('cards.nextPage')}" title="${translate('cards.nextPage')}">▶</button>
      ${(mobile ? last > 1 : pages.includes(null)) ? `<button type="button" hidden data-pg-jump data-page-to="${cur}" data-last="${last}"></button>` : ''}
      <span class="dtbl-pg-size">
        <select class="select" aria-label="${sizeLabel}" data-page-size${sizes.length < 2 ? ' disabled' : ''}>
          ${mobile ? options : `<optgroup label="${sizeLabel}">${options}</optgroup>`}
        </select>
      </span>
    </div>
  </nav>`;
}
let activePagePicker;
function openPagePicker(button) {
    const nav = button.closest('.dtbl-pg');
    const jump = nav.querySelector('[data-pg-jump]');
    const cur = Number(nav.dataset.current);
    const last = Number(jump.dataset.last);
    const cols = last <= 9 ? 3 : isMobilePaging() && last > 9999 ? 4 : 5;
    const height = isMobilePaging() ? 46 : 36;
    const panel = document.createElement('form');
    panel.className = 'dtbl-pg-picker';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', translate('cards.choosePage'));
    panel.innerHTML = `<div class="dtbl-pg-title"><b>${translate('cards.ui.pageTitle')}</b><span class="muted">${cur} / ${last}</span></div>
    <div class="dtbl-pg-grid"><div><div class="dtbl-pg-cells"></div></div></div>
    <div class="dtbl-pg-entry">
      <input class="input" type="text" inputmode="numeric" autocomplete="off"
        placeholder="${esc(translate('cards.pageNumber'))}" aria-label="${esc(translate('cards.pageNumber'))}">
      <button type="submit" class="btn btn-primary" disabled aria-label="${translate('pages.goToPage')}">→</button>
    </div>`;
    document.body.append(panel);
    const input = panel.querySelector('input');
    const submit = panel.querySelector('[type=submit]');
    const viewport = panel.querySelector('.dtbl-pg-grid');
    const rows = panel.querySelector('.dtbl-pg-cells');
    rows.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
    rows.style.gridAutoRows = height + 'px';
    const unbind = bindVirtual({
        viewport, spacer: rows.parentElement, rows, rowHeight: height, total: Math.ceil(last / cols),
        paint(start, count) {
            const first = start * cols + 1;
            return Array.from({ length: Math.min(count * cols, last - first + 1) }, (_, i) => {
                const n = first + i;
                return `<button type="button" data-pg-number="${n}"${n === cur ? ' aria-current="page"' : ''}>${n}</button>`;
            }).join('');
        },
    });
    viewport.scrollTop = Math.floor((cur - 1) / cols) * height - (viewport.clientHeight - height) / 2;
    function place() {
        const r = button.getBoundingClientRect();
        const visible = isMobilePaging() && window.visualViewport;
        if (visible) {
            const frame = panel.offsetHeight - viewport.offsetHeight;
            viewport.style.maxHeight = Math.max(height, Math.min(216, visible.height - frame - 16)) + 'px';
        }
        const { offsetWidth: w, offsetHeight: h } = panel;
        const x = r.left + r.width / 2 - w / 2;
        const y = r.top >= h + 14 ? r.top - h - 6 : r.bottom + 6;
        const top = visible ? visible.offsetTop : 0;
        const bottom = top + (visible ? visible.height : window.innerHeight);
        panel.style.left = Math.max(8, Math.min(x, window.innerWidth - w - 8)) + 'px';
        panel.style.top = Math.max(top + 8, Math.min(y, bottom - h - 8)) + 'px';
    }
    place();
    button.setAttribute('aria-expanded', 'true');
    panel.tabIndex = -1;
    const release = openLayer({ root: panel, source: button, initial: isMobilePaging() ? panel : input, close, kind: 'popup' });
    const listeners = new AbortController();
    const outside = (e) => {
        if (!panel.contains(e.target) && !button.contains(e.target))
            close({ restore: false });
    };
    const observer = new MutationObserver(() => { if (!button.isConnected)
        close({ restore: false }); });
    observer.observe(document.body, { childList: true, subtree: true });
    const opts = { capture: true, signal: listeners.signal };
    document.addEventListener('pointerdown', outside, opts);
    document.addEventListener('focusin', outside, opts);
    window.addEventListener('resize', place, opts);
    if (isMobilePaging()) {
        window.visualViewport?.addEventListener('resize', place, opts);
        window.visualViewport?.addEventListener('scroll', place, opts);
    }
    document.addEventListener('scroll', (e) => { if (!panel.contains(e.target))
        place(); }, opts);
    function close(options) {
        activePagePicker = null;
        observer.disconnect();
        listeners.abort();
        unbind();
        button.setAttribute('aria-expanded', 'false');
        panel.remove();
        release(options);
    }
    function go(n) {
        close();
        if (n === cur || !jump.isConnected)
            return;
        jump.dataset.pageTo = String(n);
        jump.click();
    }
    panel.onclick = (e) => {
        const cell = e.target.closest('[data-pg-number]');
        if (cell)
            go(Number(cell.dataset.pgNumber));
    };
    input.oninput = () => {
        const valid = /^\d+$/.test(input.value) && +input.value >= 1 && +input.value <= last;
        input.setAttribute('aria-invalid', String(!!input.value && !valid));
        submit.disabled = !valid;
    };
    panel.onsubmit = (e) => {
        e.preventDefault();
        if (!submit.disabled)
            go(Number(input.value));
    };
    activePagePicker = { button, close };
}
if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
        const button = e.target.closest?.('.dtbl-pg-gap');
        if (!button)
            return;
        const same = activePagePicker?.button === button;
        activePagePicker?.close();
        if (!same)
            openPagePicker(button);
    }, true);
}
export const PAGE_SIZES = [25, 50, 100];
export const DEFAULT_PAGE_SIZE = 50;
export function loadPageSize(key, fallback = DEFAULT_PAGE_SIZE) {
    if (isMobilePaging())
        return mobilePageSize();
    try {
        const v = +localStorage.getItem(key);
        return PAGE_SIZES.includes(v) ? v : fallback;
    }
    catch {
        return fallback;
    }
}
export function savePageSize(key, size) {
    if (isMobilePaging())
        return saveMobilePageSize(size);
    try {
        localStorage.setItem(key, String(size));
    }
    catch { }
}
function nextSort(sort, key) {
    return sort && sort.key === key ? { key, dir: sort.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' };
}
export const orderByOf = (sort) => (sort ? `${sort.key} ${sort.dir}` : undefined);
export function countHTML(total, word, actions = '') {
    return `<div class="dtbl-bar"><div class="dtbl-count"><b>${Number(total || 0).toLocaleString(getFormatLocale())}</b><span>${esc(word)}</span></div>${actions ? `<div class="dtbl-acts">${actions}</div>` : ''}</div>`;
}
export function gridHeadHTML(cols, sort = null, { resizable = false } = {}) {
    return `<thead><tr>${cols.map((c) => {
        const on = sort && c.sort && sort.key === c.sort;
        const cls = [c.num ? 'num' : '', c.sort ? 'sortable' : '', c.cls || ''].filter(Boolean).join(' ');
        const label = c.html ?? esc(c.label);
        const arrow = on ? `<span class="dtbl-sort">${sort.dir === 'asc' ? '▲' : '▼'}</span>` : '';
        const aria = on ? ` aria-sort="${sort.dir === 'asc' ? 'ascending' : 'descending'}"` : '';
        const sortAttr = c.sort ? ` data-sort="${esc(c.sort)}"` : '';
        if (!resizable) {
            return `<th${cls ? ` class="${cls}"` : ''}${c.sort ? `${sortAttr} title="${esc(c.label)} ${translate('cards.clickSort')}"` : ''}${aria}>${label}${arrow}</th>`;
        }
        const moves = !c.fixed && !c.pinned;
        const hint = [c.sort ? translate('cards.clickSort') : '', moves ? translate('cards.dragReorder') : ''].filter(Boolean).join('; ');
        const title = c.label ? ` title="${esc(c.label)}${hint ? ` ${hint}` : ''}"` : '';
        return `<th${cls ? ` class="${cls}"` : ''} ${headAttrs(c)}${sortAttr}${title}${aria}>${c.label || c.html ? colLabelHTML({ label: label + arrow }) : ''}${resizeGripHTML(c)}</th>`;
    }).join('')}</tr></thead>`;
}
export function bindListControls(root, { sort = null, onSort, onPage, onSize } = {}) {
    if (!root)
        return;
    root.querySelectorAll('[data-page-to]').forEach((b) => { b.onclick = () => onPage && onPage(Math.max(1, +b.dataset.pageTo)); });
    const size = root.querySelector('[data-page-size]');
    if (size && onSize)
        size.onchange = () => { if (pageSizeOk(+size.value, PAGE_SIZES))
            onSize(+size.value); };
    if (onSort) {
        root.querySelectorAll('[data-sort]').forEach((th) => {
            th.onclick = (e) => { if (!e.target.closest('.col-grip'))
                onSort(nextSort(sort, th.dataset.sort)); };
        });
    }
}
export function selectPageState(keys, selected) {
    const n = keys.filter((k) => selected.has(String(k))).length;
    return { checked: keys.length > 0 && n === keys.length, indeterminate: n > 0 && n < keys.length };
}
export function applySelectPage(box, keys, selected) {
    if (!box)
        return;
    const st = selectPageState(keys, selected);
    box.checked = st.checked;
    box.indeterminate = st.indeterminate;
}
const ROW = '.dtbl-tr[role="row"]';
const rowSel = (i) => `${ROW}[data-index="${i}"]`;
function gridOf(row) {
    return row.closest('[role="grid"]') || row.parentElement;
}
function rove(row) {
    const grid = gridOf(row);
    grid.querySelectorAll(`${ROW}[tabindex="0"]`).forEach((r) => { if (r !== row)
        r.tabIndex = -1; });
    row.tabIndex = 0;
}
function reach(row, target, toEnd) {
    const grid = gridOf(row);
    let next = toEnd ? null : grid.querySelector(rowSel(target));
    if (!next) {
        const viewport = row.closest('[data-viewport], .dtbl-viewport') || row.parentElement;
        const box = scrollHost(viewport) || viewport;
        const h = row.offsetHeight || ROW_H;
        if (toEnd)
            box.scrollTop = box.scrollHeight;
        else
            box.scrollTop += (target - Number(row.dataset.index)) * h;
        scrollEvents(box).dispatchEvent(new Event('scroll'));
        const all = [...grid.querySelectorAll(`${ROW}[data-index]`)];
        next = toEnd
            ? all.reduce((m, r) => (!m || Number(r.dataset.index) > Number(m.dataset.index) ? r : m), null)
            : grid.querySelector(rowSel(target));
    }
    return next;
}
function onRowKey(e) {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey)
        return;
    const row = e.target instanceof Element ? e.target.closest(ROW) : null;
    if (!row || e.target !== row)
        return;
    const i = Number(row.dataset.index);
    let next = null;
    if (e.key === 'ArrowDown')
        next = reach(row, i + 1);
    else if (e.key === 'ArrowUp')
        next = i > 0 ? reach(row, i - 1) : null;
    else if (e.key === 'Home')
        next = reach(row, 0);
    else if (e.key === 'End')
        next = reach(row, 0, true);
    else if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        row.click();
        return;
    }
    else
        return;
    e.preventDefault();
    if (!next || next === row)
        return;
    rove(next);
    next.focus();
    next.scrollIntoView?.({ block: 'nearest' });
}
function onRowFocus(e) {
    const row = e.target instanceof Element ? e.target.closest(ROW) : null;
    if (row)
        rove(row);
}
export function installRowKeys(doc = document) {
    doc.addEventListener('keydown', onRowKey);
    doc.addEventListener('focusin', onRowFocus);
    return () => {
        doc.removeEventListener('keydown', onRowKey);
        doc.removeEventListener('focusin', onRowFocus);
    };
}
