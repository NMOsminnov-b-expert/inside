import { apiGet, listQuery } from '../../kernel/api.js';
import { bindTools, collectPages } from '../../kernel/tableTools.js';
import { countLabel } from '../../kernel/phoneKit.js';
import { bindTableFilters, filterTotal, filterRows, withoutField } from '../../kernel/tableFilters.js';
import { photoFields } from './filters.js';
import { odataFilter, orderBy, adapt } from './source.js';
import { applyFit, bindColumnResize, tableLayout, layoutColumns, saveColumns } from '../../kernel/columns.js';
import { saveLayout } from '../../kernel/layoutMemory.js';
import { dictionaryLabel } from '../../kernel/dictionaryLabels.js';
import { getFormatLocale, t as translateText, pageText } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtEni } from '../../kernel/fmt.js';
import { bindVirtual } from '../../kernel/virtualList.js';
import { pagerHTML, pageCountOf, applySelectPage } from '../../kernel/dataTable.js';
import { headHTML, rowsHTML, ROW_H } from '../../kernel/dataTable.js';
import { thumbUrl } from '../../kernel/photoSize.js';
import { queryPage, total as countAll, isLoading, stacksState, PAGE_SIZES, ensureShots, queryAll, } from './source.js';
import { groupByCategory, flatten } from './groups.js';
import { COLUMNS, MOBILE_PHOTO_ROW_H, RIBBON_H, isPhone, prefs, rowHeightFor, state } from './model.js';
export function createGrid(ctx) {
    const armDecks = (...a) => ctx.armDecks(...a);
    const barHTML = (...a) => ctx.barHTML(...a);
    const barSectionHTML = (...a) => ctx.barSectionHTML(...a);
    const bindBar = (...a) => ctx.bindBar(...a);
    const cancelOpening = (...a) => ctx.cancelOpening(...a);
    const cell = (...a) => ctx.cell(...a);
    const crumbHTML = (...a) => ctx.crumbHTML(...a);
    const emptyHTML = (...a) => ctx.emptyHTML(...a);
    const ensureLetters = (...a) => ctx.ensureLetters(...a);
    const foldDecks = ctx.foldDecks;
    const grouped = (...a) => ctx.grouped(...a);
    const groupsHTML = (...a) => ctx.groupsHTML(...a);
    const inStacks = (...a) => ctx.inStacks(...a);
    const markOpening = (...a) => ctx.markOpening(...a);
    const pageOffset = (...a) => ctx.pageOffset(...a);
    const perRow = (...a) => ctx.perRow(...a);
    const renderLight = (...a) => ctx.renderLight(...a);
    const rowOpen = (...a) => ctx.rowOpen(...a);
    const stackHTML = (...a) => ctx.stackHTML(...a);
    const syncHash = (...a) => ctx.syncHash(...a);
    const tileHTML = (...a) => ctx.tileHTML(...a);
    const tileWidth = (...a) => ctx.tileWidth(...a);
    const scope = ctx.scope;
    const layout = tableLayout('inside.photos.columns', COLUMNS, { selectable: true });
    layout.widths = state.colWidths;
    const picked = ctx.picked;
    const canGroup = (...a) => ctx.canGroup(...a);
    const syncStackFilter = (...a) => ctx.syncStackFilter(...a);
    let unbindGrid = null;
    let lastSig = null;
    let lastGroupedSig = null;
    let lastDeckGrid = null;
    function paintTableRows(startRow, count) {
        const items = ctx.rows.slice(startRow, startRow + count);
        if (isPhone())
            return items.map((p, i) => `<button type="button" class="dtbl-tr pho-mobile-row"
      data-index="${startRow + i}" data-row="${esc(p.id)}">
      <span class="pho-mobile-preview">${p.url ? `<img src="${esc(thumbUrl(p.url))}" alt="" loading="lazy" decoding="async">` : ''}</span>
      <span class="pho-mobile-copy"><strong>${esc(fmtEni(p.eni) || p.fileName || '—')}</strong>
        <span class="pho-mobile-address">${esc(p.title || p.fileName || '—')}</span>
        <span class="pho-mobile-meta">${esc(dictionaryLabel('PhotoCat', p.category))}${p.date ? ' · ' + esc(p.date.split('-').reverse().join('.')) : ''}</span>
      </span><span class="pho-mobile-chevron" aria-hidden="true">›</span>
    </button>`).join('');
        return rowsHTML({
            cols: layoutColumns(layout), widths: state.colWidths, rows: items, startIndex: startRow, cell,
            rowKey: (p) => p.id, selectable: canGroup(), selected: picked,
        });
    }
    function paintPhotoRows(startRow, count, cols) {
        const out = [];
        for (let r = startRow; r < startRow + count; r++) {
            const from = r * cols;
            out.push(rowOpen(cols)
                + ctx.rows.slice(from, from + cols).map((p, k) => tileHTML(p, from + k)).join('')
                + '</div>');
        }
        return out.join('');
    }
    function paintStackRows(startRow, count, cols) {
        const entry = stacksState(state.filter.q);
        const out = [];
        for (let r = startRow; r < startRow + count; r++) {
            const from = r * cols;
            out.push(rowOpen(cols) + entry.items.slice(from, from + cols).map(stackHTML).join('') + '</div>');
        }
        ensureShots(entry.items);
        if (foldDecks)
            queueMicrotask(armDecks);
        return out.join('');
    }
    function renderPager() {
        const box = scope.$('[data-region-pager]');
        if (!box)
            return;
        if (inStacks()) {
            const f = stacksState(state.filter.q);
            box.innerHTML = f.total ? pagerHTML({
                page: f.page, pageSize: f.pageSize, total: f.total, sizes: PAGE_SIZES,
            }) : '';
            return;
        }
        box.innerHTML = ctx.lastTotal && !grouped() ? pagerHTML({
            page: state.page, pageSize: state.pageSize, total: ctx.lastTotal, sizes: PAGE_SIZES,
        }) : '';
    }
    ctx.connectFilters = () => {
        const f = state.filter;
        const values = { ...f.fields };
        if (f.category)
            values.category = [f.category];
        if (f.noDate)
            values.date = { nil: true };
        bindTableFilters(scope.root, {
            id: 'photo', badge: { item: f.noItem && 'Без объекта инвентаризации' }, rail: scope.$('[data-region-facets]'), cols: COLUMNS, values,
            defs: { ...photoFields, category: { kind: 'list', single: true, options: prefs.categories.map(value => ({ value, label: value })) } },
            groups: [[translateText('pages.ft.g.photo'), 'category date added', 'photo'], [translateText('pages.ft.g.link'), 'eni title institution flags', 'link'], [translateText('cards.file'), 'file size', 'doc']],
            count: (key, v, signal) => filterTotal('/photos', odataFilter(key === 'category' ? { ...f, category: v[0] || '' } : { ...f, fields: withoutField(f.fields, key, v) }), signal),
            load: (key, signal) => filterRows('/photos', odataFilter({ ...f, fields: withoutField(f.fields, key), noDate: key !== 'date' && f.noDate }), signal),
            change: (_, key, value) => {
                if (key === 'category')
                    f.category = value?.[0] || '';
                else {
                    if (key === 'date')
                        f.noDate = !!value?.nil;
                    f.fields = withoutField(f.fields, key, value?.nil ? null : value);
                }
                if (inStacks())
                    state.stacks = false;
                renderData();
                ctx.renderFacets();
            },
        });
    };
    function renderGrid() {
        const vp = scope.$('[data-viewport]');
        const spacer = scope.$('[data-spacer]');
        const rowsEl = scope.$('[data-rows]');
        if (!vp || !spacer || !rowsEl)
            return;
        if (unbindGrid) {
            unbindGrid();
            unbindGrid = null;
        }
        const cols = perRow();
        const inStack = inStacks();
        const table = !state.stacks && !isPhone();
        const count = inStack ? stacksState(state.filter.q).items.length : ctx.rows.length;
        const deckGrid = inStack && count && !isPhone() ? cols + ':' + stacksSig() : null;
        if (deckGrid && deckGrid === lastDeckGrid && rowsEl.querySelector('[data-pho-deck]'))
            return;
        lastDeckGrid = deckGrid;
        ctx.deckSeen?.disconnect();
        const head = scope.$('[data-region-thead]');
        const selectable = table && canGroup();
        if (head)
            head.innerHTML = table && !isPhone() && count ? headHTML({ cols: layoutColumns(layout), widths: state.colWidths, sort: null, selectable }) : '';
        ctx.connectFilters();
        vp.classList.toggle('as-table', table);
        vp.classList.toggle('is-grouped', grouped());
        if (table && !isPhone()) {
            applyFit(scope.$('.pho-table-box'), layoutColumns(layout), state.colWidths, selectable ? 34 : 0);
            bindColumnResize(scope, {
                rootSel: '.pho-table-box', cols: layoutColumns(layout), widths: state.colWidths,
                onCommit(patch) {
                    Object.assign(state.colWidths, patch);
                    saveLayout('photos.widths', state.colWidths);
                    saveColumns(layout.key, layout.defs, layout.order, layout.widths);
                },
            });
        }
        if (!count) {
            spacer.style.height = '0px';
            rowsEl.style.transform = 'translateY(0)';
            rowsEl.classList.add('is-flow');
            rowsEl.innerHTML = emptyHTML();
            return;
        }
        if (grouped()) {
            if (ctx.revealBusy) {
                ctx.gridDirty = true;
                return;
            }
            spacer.style.height = '0px';
            rowsEl.style.transform = '';
            rowsEl.classList.add('is-flow');
            rowsEl.innerHTML = groupsHTML();
            rowsEl.querySelectorAll('.stack-face > img:not(.is-in)').forEach((img) => {
                if (img.complete && img.naturalWidth)
                    img.classList.add('is-in');
            });
            paintPicked();
            return;
        }
        if (ctx.opening)
            queueMicrotask(markOpening);
        if (deckGrid) {
            spacer.style.height = '0px';
            rowsEl.style.transform = '';
            rowsEl.classList.add('is-flow');
            rowsEl.innerHTML = paintStackRows(0, Math.ceil(count / cols), cols);
            return;
        }
        rowsEl.classList.remove('is-flow');
        unbindGrid = bindVirtual({
            viewport: vp, spacer, rows: rowsEl,
            rowHeight: table ? (isPhone() ? MOBILE_PHOTO_ROW_H : ROW_H) : inStack && isPhone() && state.phoneView === 'list' ? 104
                : inStack && isPhone() && state.phoneView === 'ribbons' ? RIBBON_H : rowHeightFor(tileWidth(cols)),
            total: table ? count : Math.ceil(count / cols),
            overscan: table ? 6 : 2,
            paint: (start, n) => (table ? paintTableRows(start, n)
                : inStack ? paintStackRows(start, n, cols) : paintPhotoRows(start, n, cols)),
        });
        paintPicked();
    }
    function selHTML() {
        if (!picked.size || !canGroup())
            return '';
        const n = picked.size;
        return `<div class="pho-sel" role="group" aria-label="${pageText('photos.group.label')}">
      <span class="pho-sel-count">${pageText('photos.group.selected')} <b>${n.toLocaleString(getFormatLocale())}</b></span>
      <button class="btn btn-primary btn-sm" data-pho-sel-letter ${ctx.groupBusy ? 'disabled' : ''}
        title="${pageText('photos.group.toLetterHint')}">${pageText('photos.group.toLetter')}</button>
      <button class="btn btn-ghost btn-sm" data-pho-sel-cat ${ctx.groupBusy ? 'disabled' : ''}>${pageText('photos.group.toCategory')}</button>
      <button class="btn btn-ghost btn-sm" data-pho-sel-clear ${ctx.groupBusy ? 'disabled' : ''}>${pageText('photos.group.clear')}</button>
      ${ctx.groupBusy ? `<span class="pho-busy" role="status">${pageText('photos.group.saving')}</span>` : ''}
    </div>`;
    }
    function renderSel() {
        const box = scope.$('[data-region-sel]');
        if (box)
            box.innerHTML = selHTML();
    }
    function paintPicked() {
        scope.$$('[data-select]').forEach((c) => {
            const on = picked.has(c.dataset.select);
            c.checked = on;
            const holder = c.closest('.dtbl-tr, .pho-tile');
            if (holder)
                holder.classList.toggle(holder.classList.contains('dtbl-tr') ? 'sel' : 'is-picked', on);
        });
        applySelectPage(scope.$('[data-select-page]'), ctx.rows.map((p) => p.id), picked);
        scope.$$('[data-select-group]').forEach((box) => {
            const g = ctx.groups[+box.dataset.selectGroup];
            if (g)
                applySelectPage(box, g.items.map((p) => p.id), picked);
        });
        renderSel();
    }
    function renderData() {
        if (ctx.opening && !inStacks())
            cancelOpening();
        syncStackFilter();
        const sig = JSON.stringify([state.filter, state.sort]);
        if (lastSig !== null && sig !== lastSig) {
            state.page = 1;
            picked.clear();
        }
        if (ctx.restoreSelection) {
            state.page = ctx.restoreSelection.page;
            picked.clear();
            ctx.restoreSelection.picked.forEach((v, k) => picked.set(k, v));
            ctx.restoreSelection = null;
        }
        lastSig = sig;
        if (inStacks()) {
            ctx.lastTotal = 0;
            ctx.rows = [];
            ctx.groups = [];
        }
        else if (grouped()) {
            ensureLetters(state.stack.cardId);
            const all = queryAll({ filter: state.filter, sort: state.sort });
            const keep = !all.ready && ctx.groups.length && sig === lastGroupedSig;
            if (!keep) {
                ctx.groups = groupByCategory(all.rows, prefs.categories, translateText('pages.no.category'));
                ctx.rows = flatten(ctx.groups);
                ctx.lastTotal = all.ready ? all.total : 0;
            }
            lastGroupedSig = sig;
        }
        else {
            ctx.groups = [];
            ctx.lastTotal = countAll(state.filter, state.sort, state.pageSize);
            const last = pageCountOf(ctx.lastTotal, state.pageSize);
            if (!isLoading() && ctx.lastTotal && state.page > last)
                state.page = last;
            ctx.rows = queryPage({
                filter: state.filter, sort: state.sort, page: state.page, size: state.pageSize,
            }).rows;
        }
        const slices = scope.$('[data-region-slices]');
        if (slices) {
            slices.innerHTML = barSectionHTML();
            bindBar();
        }
        const bar = scope.$('[data-region-bar]');
        if (bar)
            bar.innerHTML = barHTML();
        bindTools(scope.root, () => {
            const filter = odataFilter(state.filter);
            const sort = orderBy(state.sort);
            const total = ctx.lastTotal;
            return {
                key: 'photos', title: translateText('pages.photos'), layout, toast: ctx.host?.toast,
                redraw: () => {
                    state.colWidths = layout.widths;
                    saveLayout('photos.widths', state.colWidths);
                    renderGrid();
                },
                page: ctx.rows, total, selected: picked, numbers: ['size'], categories: ['category', 'institution'],
                all: () => collectPages(total, async (skip, top) => (await apiGet('/photos?' + listQuery({ filter, orderBy: sort, top, skip }))).items.map(adapt)),
                text: (key, p) => {
                    if (key === 'file')
                        return p.fileName;
                    if (key === 'category')
                        return dictionaryLabel('PhotoCat', p.category);
                    if (key === 'eni')
                        return fmtEni(p.eni);
                    if (key === 'size')
                        return p.size ? Math.round(p.size / 1024) : '';
                    if (key === 'date')
                        return p.date.split('-').reverse().join('.');
                    return p[key];
                },
            };
        });
        const crumb = scope.$('[data-region-crumb]');
        if (crumb)
            crumb.innerHTML = crumbHTML();
        renderSel();
        renderGrid();
        renderPager();
        renderLight();
        const result = scope.$('[data-region-facets-foot]');
        if (result) {
            const stacks = inStacks();
            const n = stacks ? stacksState(state.filter.q).total : ctx.lastTotal;
            result.textContent = n == null || (!n && isLoading()) ? '…' : `${n} ${countLabel(stacks ? 'object' : 'shot', n)}`;
        }
        syncHash();
    }
    const deckQuery = () => ({ filter: ctx.deck.filter, sort: ctx.deck.sort, page: 1, size: state.pageSize });
    const shots = () => (ctx.deck ? queryPage(deckQuery()).rows : ctx.rows);
    const shotsTotal = () => (ctx.deck ? countAll(ctx.deck.filter, ctx.deck.sort, state.pageSize) : ctx.lastTotal);
    const shotsOffset = () => (ctx.deck || grouped() ? 0 : pageOffset());
    const stacksSig = () => {
        const f = stacksState(state.filter.q);
        return JSON.stringify([f.loaded, f.loading, !!f.error, f.items.map((x) => [x.cardId, x.shots, x.count, x.eni, x.title, x.cardType])]);
    };
    function photoAt(i) {
        const list = shots();
        if (i == null || i < 0 || i >= list.length)
            return null;
        return list[i] || null;
    }
    return {
        paintTableRows, paintPhotoRows, paintStackRows, renderPager, renderGrid, selHTML, renderSel,
        paintPicked, renderData, deckQuery, shots, shotsTotal, shotsOffset, stacksSig, photoAt,
        unbindGrid, lastSig, lastGroupedSig,
    };
}
