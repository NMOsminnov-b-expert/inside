import { fieldsFromQuery, hasFields } from '../../kernel/tableFilters.js';
import { photoFields } from './filters.js';
import { scrollBox } from '../../kernel/dom.js';
import { PHOTOS_HREF, parse } from '../../kernel/router.js';
import { isLoading, stacksState } from './source.js';
import { SORTS, isPhone, photosHistory, photosPlace, photosStep, state } from './model.js';
export function createRoute(ctx) {
    const animateOpen = (...a) => ctx.animateOpen(...a);
    const cancelOpening = (...a) => ctx.cancelOpening(...a);
    const captureTiles = (...a) => ctx.captureTiles(...a);
    const closeLight = (...a) => ctx.closeLight(...a);
    const collapseInto = (...a) => ctx.collapseInto(...a);
    const grouped = (...a) => ctx.grouped(...a);
    const openStack = (...a) => ctx.openStack(...a);
    const photoAt = (...a) => ctx.photoAt(...a);
    const renderData = (...a) => ctx.renderData(...a);
    const renderLight = (...a) => ctx.renderLight(...a);
    const shots = (...a) => ctx.shots(...a);
    const stacksSig = (...a) => ctx.stacksSig(...a);
    const scope = ctx.scope;
    const motion = ctx.motion;
    const applyQuery = (...a) => ctx.applyQuery(...a);
    const host = ctx.host;
    ctx.applying = false;
    ctx.pendingPhoto = null;
    ctx.pendingStack = null;
    let routed = photosPlace((host.route && host.route.query) || {});
    function hrefNow() {
        const f = state.filter;
        const parts = [];
        if (hasFields(f.fields))
            parts.push('fields=' + encodeURIComponent(JSON.stringify(f.fields)));
        if (f.q)
            parts.push('q=' + encodeURIComponent(f.q));
        if (f.category)
            parts.push('cat=' + encodeURIComponent(f.category));
        if (f.noDate)
            parts.push('nodate=1');
        if (f.noItem)
            parts.push('noitem=1');
        if (!grouped() && state.page > 1)
            parts.push('page=' + state.page);
        const stack = state.stack ? String(state.stack.cardId) : ctx.pendingStack;
        if (stack)
            parts.push('stack=' + encodeURIComponent(stack));
        const shot = ctx.light != null && !ctx.closing ? photoAt(ctx.light) : null;
        const photo = shot ? { id: shot.id, deck: ctx.deck ? String(ctx.deck.cardId) : null } : ctx.pendingPhoto;
        if (photo) {
            if (photo.deck)
                parts.push('deck=' + encodeURIComponent(photo.deck));
            parts.push('photo=' + encodeURIComponent(photo.id));
        }
        return PHOTOS_HREF + (parts.length ? '?' + parts.join('&') : '');
    }
    function syncHash() {
        if (ctx.filterDraft)
            return;
        const here = parse(location.hash);
        if (here.name !== 'photos')
            return;
        const h = hrefNow();
        if (location.hash === h)
            return;
        if (ctx.applying) {
            history.replaceState(history.state, '', h);
            return;
        }
        photosHistory(h, photosStep(photosPlace(here.query), photosPlace(parse(h).query)));
    }
    function rememberScroll() {
        const vp = scope.$('[data-viewport]');
        if (!vp)
            return;
        ctx.stackScrollAt = { vp: vp.scrollTop, box: scrollBox(vp).scrollTop };
        history.replaceState({ ...(history.state || {}), phoScroll: ctx.stackScrollAt }, '', location.href);
    }
    function restoreScroll() {
        applyScroll(history.state && history.state.phoScroll);
    }
    function applyScroll(at) {
        const vp = scope.$('[data-viewport]');
        if (!at || !vp)
            return;
        const box = scrollBox(vp);
        if (box !== vp)
            box.scrollTop = at.box || 0;
        vp.scrollTop = at.vp || 0;
    }
    function filterKey(f, mode) {
        return JSON.stringify([f.q || '', f.category || '', !!f.noDate, !!f.noItem, f.fields || {}, mode || '']);
    }
    function queryFilterKey(q) {
        const f = { q: typeof q.q === 'string' ? q.q : state.filter.q, category: '', noDate: false, noItem: false };
        f.fields = fieldsFromQuery(q.fields, photoFields);
        if (q.nodate === '1')
            f.noDate = true;
        else if (q.noitem === '1')
            f.noItem = true;
        else if (q.cat)
            f.category = q.cat;
        return filterKey(f, q.mode);
    }
    function findStack(id) {
        return stacksState(state.filter.q).items.find((x) => String(x.cardId) === String(id)) || null;
    }
    function openPhotoById(id, deckCard) {
        ctx.deck = deckCard ? {
            cardId: +deckCard,
            filter: { ...state.filter, cardId: +deckCard },
            sort: state.sort.key === 'eni' ? SORTS[0] : state.sort,
        } : null;
        if (ctx.deck)
            ctx.deckSig = stacksSig();
        const i = shots().findIndex((p) => p && String(p.id) === String(id));
        if (i < 0) {
            if (!isLoading()) {
                ctx.pendingPhoto = null;
                ctx.deck = null;
                return false;
            }
            ctx.pendingPhoto = { id: String(id), deck: deckCard ? String(deckCard) : null };
            return true;
        }
        ctx.pendingPhoto = null;
        const tile = scope.$(`[data-pho-open="${i}"], .dtbl-tr[data-index="${i}"]`);
        ctx.openFrom = tile ? tile.getBoundingClientRect() : null;
        ctx.light = i;
        renderLight();
        animateOpen();
        return true;
    }
    function settlePending() {
        ctx.applying = true;
        try {
            if (ctx.pendingStack) {
                const f = findStack(ctx.pendingStack);
                const entry = stacksState(state.filter.q);
                if (f) {
                    ctx.pendingStack = null;
                    openStack(f.cardId);
                }
                else if (entry.loaded && !entry.loading)
                    ctx.pendingStack = null;
            }
            if (ctx.pendingPhoto && ctx.light != null)
                ctx.pendingPhoto = null;
            if (ctx.pendingPhoto && !ctx.pendingStack)
                openPhotoById(ctx.pendingPhoto.id, ctx.pendingPhoto.deck);
            renderData();
        }
        finally {
            ctx.applying = false;
        }
    }
    function applyRoute(q) {
        const to = photosPlace(q);
        const prev = routed;
        routed = to;
        let dirty = false;
        const page = Math.max(1, Number(q.page) || 1);
        if (page !== state.page) {
            state.page = page;
            dirty = true;
        }
        if (queryFilterKey(q) !== filterKey(state.filter, q.mode)) {
            applyQuery(q);
            dirty = true;
        }
        const want = isPhone() ? null : to.stack;
        const have = state.stack ? String(state.stack.cardId) : null;
        let collapse = null;
        if (want !== have) {
            cancelOpening();
            if (have && !want) {
                collapse = { id: +have, shot: captureTiles() };
                motion.cancel();
            }
            ctx.pendingStack = null;
            if (!want)
                state.stack = null;
            else if (findStack(want))
                openStack(+want);
            else {
                state.stack = null;
                ctx.pendingStack = want;
            }
            dirty = true;
        }
        if (dirty)
            renderData();
        if (prev.stack && !to.stack)
            restoreScroll();
        if (collapse)
            collapseInto(collapse.id, collapse.shot);
        if (to.photo) {
            const shown = ctx.light != null && !ctx.closing ? photoAt(ctx.light) : null;
            if (!shown || String(shown.id) !== to.photo) {
                if (!ctx.pendingStack)
                    openPhotoById(to.photo, to.deck);
                else
                    ctx.pendingPhoto = { id: to.photo, deck: to.deck };
            }
        }
        else {
            ctx.pendingPhoto = null;
            if (ctx.light != null && !ctx.closing)
                closeLight();
        }
        syncHash();
    }
    return {
        hrefNow, syncHash, rememberScroll, restoreScroll, applyScroll, filterKey, queryFilterKey,
        findStack, openPhotoById, settlePending, applyRoute, routed,
    };
}
