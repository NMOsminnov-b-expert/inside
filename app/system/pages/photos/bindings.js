import { toggleFacet } from '../../kernel/facetsPanel.js';
import { pageSizeOk } from '../../kernel/mobilePaging.js';
import { saveLayout } from '../../kernel/layoutMemory.js';
import { t as translateText } from '../../localization/index.js';
import { filtersHTML, toggleSection as togglePhotoSection } from './filters.js';
import { saveViewMode } from '../../kernel/viewMode.js';
import { scrollBox } from '../../kernel/dom.js';
import { go } from '../../kernel/router.js';
import { glassMenu } from '../../kernel/glassMenu.js';
import { installDeckSwipe } from '../../kernel/deckSwipe.js';
import { pageCountOf } from '../../kernel/dataTable.js';
import { stacksState, setStacksPage, setStacksPageSize, PAGE_SIZES, applyPageSize } from './source.js';
import { SORTS, isPhone, prefs, state, savePhoneView } from './model.js';
import { openLayer } from '../../kernel/layers.js';
import { bindSheetDrag, sheetLeave, sheetStay } from '../../kernel/sheetDrag.js';
export function createBindings(ctx) {
    installDeckSwipe();
    const animateOpen = (...a) => ctx.animateOpen(...a);
    const applyScroll = (...a) => ctx.applyScroll(...a);
    const beginOpen = (...a) => ctx.beginOpen(...a);
    const captureTiles = (...a) => ctx.captureTiles(...a);
    const changeCategory = (...a) => ctx.changeCategory(...a);
    const closeLight = (...a) => ctx.closeLight(...a);
    const collapseInto = (...a) => ctx.collapseInto(...a);
    const findStack = (...a) => ctx.findStack(...a);
    const inStacks = (...a) => ctx.inStacks(...a);
    const sortHTML = () => ctx.sortHTML();
    const lightDown = (...a) => ctx.lightDown(...a);
    const lightMove = (...a) => ctx.lightMove(...a);
    const lightUp = (...a) => ctx.lightUp(...a);
    const moveLight = (...a) => ctx.moveLight(...a);
    const moveToLetter = (...a) => ctx.moveToLetter(...a);
    const pageOffset = (...a) => ctx.pageOffset(...a);
    const paintPicked = (...a) => ctx.paintPicked(...a);
    const photoAt = (...a) => ctx.photoAt(...a);
    const prefetchStack = (...a) => ctx.prefetchStack(...a);
    const rememberScroll = (...a) => ctx.rememberScroll(...a);
    const renderData = (...a) => ctx.renderData(...a);
    const renderLight = (...a) => ctx.renderLight(...a);
    const setDocsMode = (...a) => ctx.setDocsMode(...a);
    const shellHTML = (...a) => ctx.shellHTML(...a);
    const sliceKeyOf = (...a) => ctx.sliceKeyOf(...a);
    const stacksSig = (...a) => ctx.stacksSig(...a);
    const syncHash = (...a) => ctx.syncHash(...a);
    const tileImgIn = (...a) => ctx.tileImgIn(...a);
    const turnDeck = (...a) => ctx.turnDeck(...a);
    const scope = ctx.scope;
    const motion = ctx.motion;
    const picked = ctx.picked;
    let searchTimer = null;
    let hoverTimer = null;
    let hoverDeck = null;
    scope.onDocument('load', tileImgIn, true);
    scope.onDocument('error', tileImgIn, true);
    scope.onRoot('pointerdown', lightDown);
    scope.onRoot('pointermove', lightMove);
    scope.onRoot('pointerup', lightUp);
    scope.onRoot('pointercancel', lightUp);
    scope.onRoot('lostpointercapture', lightUp);
    scope.onRoot('click', (e) => {
        if (!ctx.swallow)
            return;
        ctx.swallow = false;
        if (e.target.closest('[data-region-light]')) {
            e.stopImmediatePropagation();
            e.preventDefault();
        }
    });
    function resetFilter() {
        state.filter = { q: '', category: '', noDate: false, noItem: false, cardId: null };
        const input = scope.$('[data-pho-q]');
        if (input)
            input.value = '';
        renderData();
        renderFacets();
    }
    function toTop() {
        const vp = scope.$('[data-viewport]');
        if (!vp)
            return;
        vp.scrollTop = 0;
        if (vp.closest('.mshell'))
            scrollBox(vp).scrollTop = 0;
    }
    function bindBar() {
        const toggle = scope.$('[data-region-slices] [data-dd-toggle]');
        if (!toggle)
            return;
        toggle.onclick = (e) => {
            e.stopPropagation();
            const dd = toggle.closest('.dd');
            const wasOpen = dd.classList.contains('open');
            document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
            if (!wasOpen)
                dd.classList.add('open');
        };
    }
    function renderFacets() {
        const box = scope.$('[data-region-facets]');
        if (box)
            box.innerHTML = sortHTML() + filtersHTML(state.filter, prefs.categories);
        bindFacets();
    }
    function bindFacets() {
        ctx.connectFilters?.();
        scope.$$('[data-pho-facet]').forEach((el) => el.onchange = () => {
            state.filter.category = el.value;
            state.stack = null;
            renderData();
            renderFacets();
        });
        scope.$$('[data-pho-flag]').forEach((el) => el.onchange = () => {
            state.filter[el.dataset.phoFlag] = el.checked;
            if (state.filter.noDate && state.filter.fields)
                delete state.filter.fields.date;
            state.stack = null;
            renderData();
            renderFacets();
        });
        scope.$$('[data-pho-facet-toggle]').forEach((b) => b.onclick = () => {
            togglePhotoSection(b.dataset.phoFacetToggle, !toggleFacet(b));
        });
    }
    if (isPhone())
        state.facetsOpen = false;
    scope.setHTML(shellHTML());
    bindBar();
    bindFacets();
    {
        const tab = scope.$('[data-pho-facets-toggle]');
        const wrap = scope.$('[data-pho-facets-wrap]');
        let releaseFilters = null;
        const sheet = wrap?.querySelector('.reg-facets');
        const settle = () => {
            if (state.facetsOpen || !sheet)
                return;
            wrap.classList.add('closed');
            wrap.classList.remove('is-leaving');
            for (const el of [sheet, wrap]) {
                el.style.animation = '';
                el.style.transform = '';
                el.style.opacity = '';
            }
        };
        const setFacets = (open, apply = false, swiped = false) => {
            if (isPhone() && open && sheet && !ctx.filterDraft) {
                const order = sheet.querySelector('[data-pho-sort]');
                if (order)
                    order.disabled = inStacks();
                if (wrap.classList.contains('closed'))
                    wrap.classList.remove('closed');
                else if (!swiped)
                    sheetStay(sheet, wrap);
                releaseFilters = openLayer({
                    root: sheet, modal: true, history: true, kind: 'sheet',
                    initial: sheet.querySelector('[data-filter-cancel]'), close: () => setFacets(false),
                });
                ctx.filterDraft = {
                    filter: structuredClone(state.filter), sort: state.sort, stack: state.stack, stacks: state.stacks,
                    page: state.page, picked: new Map(picked), scroll: wrap.querySelector('.reg-facets').scrollTop,
                };
            }
            if (!open && ctx.filterDraft) {
                const draft = ctx.filterDraft;
                ctx.filterDraft = null;
                if (apply) {
                    syncHash();
                }
                else {
                    const { picked: old, scroll, ...saved } = draft;
                    Object.assign(state, saved);
                    ctx.restoreSelection = { page: draft.page, picked: old };
                    const input = scope.$('[data-pho-q]');
                    if (input)
                        input.value = state.filter.q;
                    renderData();
                    renderFacets();
                    wrap.querySelector('.reg-facets').scrollTop = scroll;
                }
                releaseFilters?.();
                releaseFilters = null;
            }
            state.facetsOpen = open;
            if (!isPhone()) {
                saveLayout('photos.filters', open);
                wrap?.classList.toggle('closed', !open);
            }
            else if (!open && sheet && !swiped)
                sheetLeave(sheet, wrap, settle);
            if (!tab)
                return;
            tab.setAttribute('aria-expanded', String(open));
            tab.title = open ? translateText('pages.hide.filters') : translateText('pages.show.filters');
            const arrow = tab.querySelector('.reg-facets-tab-arrow');
            if (arrow)
                arrow.classList.toggle('closed', !open);
        };
        if (tab)
            tab.onclick = () => setFacets(!state.facetsOpen);
        const apply = wrap?.querySelector('[data-facets-close]');
        if (apply)
            apply.onclick = () => setFacets(false, true);
        const cancel = wrap?.querySelector('[data-filter-cancel]');
        if (cancel)
            cancel.onclick = () => setFacets(false);
        const reset = wrap?.querySelector('[data-reset-filters]');
        if (reset)
            reset.onclick = resetFilter;
        const unbind = isPhone() && sheet ? bindSheetDrag({
            sheet, back: wrap, head: '.reg-mobile-filter-head',
            onDismiss: () => setFacets(false, false, true),
            onReopen: () => setFacets(true, false, true),
            onGone: settle,
        }) : null;
        ctx.disposeFilters = () => {
            unbind?.();
            releaseFilters?.({ restore: false });
            if (ctx.filterDraft) {
                const { filter, sort, stack, stacks, page } = ctx.filterDraft;
                Object.assign(state, { filter, sort, stack, stacks, page, facetsOpen: false });
                ctx.filterDraft = null;
            }
        };
        if (wrap)
            wrap.onclick = (e) => { if (e.target === wrap && isPhone())
                setFacets(false); };
    }
    scope.on('input', '[data-pho-q]', (e, el) => {
        clearTimeout(searchTimer);
        searchTimer = setTimeout(() => { state.filter.q = el.value; toTop(); renderData(); }, 300);
    });
    scope.on('click', '[data-pho-slice]', (e, el) => {
        const key = el.dataset.phoSlice;
        const was = sliceKeyOf(state.filter);
        state.filter.category = '';
        state.filter.noDate = false;
        state.filter.noItem = false;
        if (key !== 'all' && key !== was) {
            if (key === 'nodate') {
                state.filter.noDate = true;
                if (state.filter.fields)
                    delete state.filter.fields.date;
            }
            else if (key === 'noitem')
                state.filter.noItem = true;
            else
                state.filter.category = key.slice(4);
        }
        if (inStacks() && key !== 'all')
            state.stacks = false;
        toTop();
        renderData();
    });
    scope.on('click', '[data-pho-reset]', () => { resetFilter(); toTop(); });
    scope.on('change', '[data-pho-sort]', (e, el) => {
        state.sort = SORTS[+el.value] || SORTS[0];
        toTop();
        renderData();
    });
    scope.on('click', '[data-page-to]', (e, btn) => {
        const to = Number(btn.dataset.pageTo);
        if (!Number.isFinite(to))
            return;
        if (inStacks()) {
            setStacksPage(state.filter.q, to);
            toTop();
            return;
        }
        const next = Math.max(1, Math.min(pageCountOf(ctx.lastTotal, state.pageSize), to));
        if (next === state.page)
            return;
        state.page = next;
        ctx.light = null;
        toTop();
        renderData();
        syncHash();
    });
    scope.on('change', '[data-page-size]', (e, sel) => {
        const size = Number(sel.value);
        if (!pageSizeOk(size, PAGE_SIZES)) {
            sel.value = String(inStacks() ? stacksState(state.filter.q).pageSize : state.pageSize);
            return;
        }
        if (inStacks()) {
            state.pageSize = size;
            state.page = 1;
            setStacksPageSize(state.filter.q, size);
            toTop();
            return;
        }
        const anchor = pageOffset();
        state.pageSize = size;
        state.page = Math.floor(anchor / size) + 1;
        applyPageSize(size);
        ctx.light = null;
        toTop();
        renderData();
    });
    scope.on('click', '[data-pho-pview]', (e, btn) => {
        const v = btn.dataset.phoPview;
        if (v === state.phoneView && !state.stack)
            return;
        state.phoneView = v;
        state.stacks = v !== 'all';
        state.stack = null;
        savePhoneView(v);
        toTop();
        renderData();
    });
    scope.on('click', '[data-pho-mode]', (e, btn) => {
        const stacks = btn.dataset.phoMode === 'stacks';
        if (stacks === state.stacks && !state.stack)
            return;
        state.stacks = stacks;
        state.stack = null;
        saveViewMode('photos', stacks);
        toTop();
        renderData();
    });
    function openStack(id) {
        const f = stacksState(state.filter.q).items.find((x) => x.cardId === id);
        if (!f)
            return null;
        state.stack = f;
        state.stacks = true;
        if (state.sort.key === 'eni')
            state.sort = SORTS[0];
        toTop();
        return f;
    }
    scope.on('click', '[data-pho-stack]', (e, el) => {
        const id = +el.dataset.phoStack;
        if (!findStack(id))
            return;
        if (ctx.opening && ctx.opening.id === id)
            return;
        rememberScroll();
        beginOpen(id);
    });
    scope.on('pointerover', '[data-pho-deck]', (e, el) => {
        if (hoverDeck === el)
            return;
        hoverDeck = el;
        clearTimeout(hoverTimer);
        hoverTimer = setTimeout(() => { if (hoverDeck === el && !ctx.opening)
            prefetchStack(+el.dataset.phoDeck); }, 120);
    });
    scope.on('pointerout', '[data-pho-deck]', (e, el) => {
        if (e.relatedTarget instanceof Node && el.contains(e.relatedTarget))
            return;
        if (hoverDeck === el) {
            hoverDeck = null;
            clearTimeout(hoverTimer);
        }
    });
    scope.on('click', '[data-pho-deck-turn]', (e, el) => {
        const deck = el.closest('[data-pho-deck]');
        if (deck)
            turnDeck(deck, +el.dataset.phoDeckTurn);
    });
    scope.on('click', '[data-pho-shot]', (e, el) => {
        const [id, i] = el.dataset.phoShot.split('|');
        const f = stacksState(state.filter.q).items.find((x) => x.cardId === +id);
        if (!f)
            return;
        ctx.deck = {
            cardId: f.cardId,
            filter: { ...state.filter, cardId: f.cardId },
            sort: state.sort.key === 'eni' ? SORTS[0] : state.sort,
        };
        ctx.deckSig = stacksSig();
        ctx.openFrom = el.getBoundingClientRect();
        ctx.light = +i;
        renderLight();
        animateOpen();
        syncHash();
    });
    scope.on('click', '[data-pho-up]', () => {
        const f = state.stack;
        const shot = captureTiles();
        motion.cancel();
        state.stack = null;
        renderData();
        if (ctx.stackScrollAt)
            applyScroll(ctx.stackScrollAt);
        else
            toTop();
        if (f)
            collapseInto(f.cardId, shot);
    });
    scope.on('click', '[data-pho-card]', () => {
        const f = state.stack;
        if (f && f.typeId)
            go(`#/oc/${encodeURIComponent(f.typeId)}/${encodeURIComponent(f.cardId)}`);
    });
    scope.on('click', '.dtbl-tr[data-index]', (e, el) => {
        if (e.target.closest('.check'))
            return;
        const thumb = [...el.querySelectorAll('.pho-td-thumb, .pho-mobile-preview img')].find((i) => i.getBoundingClientRect().width);
        ctx.openFrom = (thumb || el).getBoundingClientRect();
        ctx.light = Number(el.dataset.index);
        ctx.deck = null;
        renderLight();
        animateOpen();
        syncHash();
    });
    scope.on('click', '[data-pho-open]', (e, el) => {
        ctx.openFrom = el.getBoundingClientRect();
        ctx.light = +el.dataset.phoOpen;
        ctx.deck = null;
        renderLight();
        animateOpen();
        syncHash();
    });
    scope.on('click', '[data-light-docs]', () => setDocsMode(!prefs.docsMode));
    scope.on('change', '[data-select]', (e, el) => {
        const row = ctx.rows.find((p) => p.id === el.dataset.select);
        if (el.checked && row)
            picked.set(row.id, row);
        else
            picked.delete(el.dataset.select);
        paintPicked();
    });
    scope.on('change', '[data-select-page]', (e, el) => {
        ctx.rows.forEach((p) => { if (el.checked)
            picked.set(p.id, p);
        else
            picked.delete(p.id); });
        paintPicked();
    });
    scope.on('change', '[data-select-group]', (e, el) => {
        const g = ctx.groups[+el.dataset.selectGroup];
        if (!g)
            return;
        g.items.forEach((p) => { if (el.checked)
            picked.set(p.id, p);
        else
            picked.delete(p.id); });
        paintPicked();
    });
    scope.on('click', '[data-pho-sel-clear]', () => { picked.clear(); paintPicked(); });
    scope.on('click', '[data-pho-sel-letter]', () => { if (!ctx.groupBusy && picked.size)
        moveToLetter(); });
    scope.on('click', '[data-pho-sel-cat]', () => { if (!ctx.groupBusy && picked.size)
        changeCategory(); });
    scope.on('click', '[data-light-close]', () => closeLight());
    scope.on('click', '[data-light-go]', (e, el) => {
        if (ctx.light != null)
            moveLight(+el.dataset.lightGo - ctx.light);
    });
    scope.on('click', '[data-light-more]', async (e, el) => {
        const key = await glassMenu({ anchor: el, actions: ctx.lightMenuActions() });
        if (key === 'close')
            closeLight();
        else if (key === 'card')
            scope.$('[data-light-card]')?.click();
    });
    scope.on('click', '[data-light-prev]', () => moveLight(-1));
    scope.on('click', '[data-light-next]', () => moveLight(1));
    scope.on('click', '[data-light-card]', () => {
        const p = photoAt(ctx.light);
        if (p && p.cardId && p.typeId)
            go(`#/oc/${encodeURIComponent(p.typeId)}/${encodeURIComponent(p.cardId)}`);
    });
    scope.on('click', '[data-light]', (e, el) => { if (e.target === el)
        closeLight(); });
    scope.onDocument('keydown', (e) => {
        if (ctx.light == null || ctx.closing)
            return;
        if (e.target && e.target.closest && e.target.closest('.pho-docs'))
            return;
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            moveLight(-1);
        }
        else if (e.key === 'ArrowRight') {
            e.preventDefault();
            moveLight(1);
        }
    });
    return {
        resetFilter, toTop, bindBar, renderFacets, bindFacets, openStack, searchTimer, hoverTimer,
        hoverDeck,
    };
}
