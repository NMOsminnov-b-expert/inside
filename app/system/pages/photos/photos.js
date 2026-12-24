import { fieldsFromQuery, hasFields } from '../../kernel/tableFilters.js';
import { photoFields } from './filters.js';
import { t as translateText } from '../../localization/index.js';
import { loadViewMode } from '../../kernel/viewMode.js';
import { MENU_HREF } from '../../kernel/router.js';
import { setCrumbs, setActiveNav } from '../../shell/shellStore.js';
import { loadBatch } from '../../kernel/dictionaries.js';
import { onChange, reset as resetSource } from './source.js';
import { canEditCards, hasRole, ROLE_BITS } from '../../kernel/session.js';
import { createTransition } from './stackReveal.js';
import { isPhone, prefs, state, loadPhoneView } from './model.js';
import { createDecks } from './decks.js';
import { createViews } from './views.js';
import { createGrid } from './grid.js';
import { createGroupOps } from './groupOps.js';
import { createLightbox } from './lightbox.js';
import { createLightboxZoom } from './lightboxZoom.js';
import { createRoute } from './route.js';
import { createBindings } from './bindings.js';
export { photosPlace, photosStep, photosHistory } from './model.js';
export function mountPhotos(host) {
    resetSource();
    state.phoneView = isPhone() ? loadPhoneView() : null;
    state.stacks = isPhone() ? state.phoneView !== 'all' : loadViewMode('photos');
    const scope = host.scope;
    const ctx = { host };
    scope.on('click', '[data-pho-retry]', () => { resetSource(); renderData(); });
    ctx.lastTotal = 0;
    ctx.rows = [];
    ctx.groups = [];
    const motion = createTransition();
    ctx.opening = null;
    ctx.revealBusy = false;
    ctx.gridDirty = false;
    ctx.stackScrollAt = null;
    ctx.light = null;
    ctx.openFrom = null;
    ctx.closing = null;
    ctx.zoom = { s: 1, x: 0, y: 0 };
    ctx.deck = null;
    ctx.deckSig = null;
    const picked = new Map();
    ctx.groupBusy = false;
    const canGroup = () => !isPhone() && (canEditCards() || hasRole(ROLE_BITS.insp));
    setActiveNav('photos');
    applyQuery((host.route && host.route.query) || {});
    setCrumbs([{ label: translateText('pages.home'), to: MENU_HREF }, { label: translateText('pages.photos'), current: true }]);
    function syncStackFilter() {
        state.filter.cardId = state.stack ? state.stack.cardId : null;
    }
    function applyQuery(q) {
        if (typeof q.q === 'string')
            state.filter.q = q.q;
        state.filter.fields = fieldsFromQuery(q.fields, photoFields);
        state.filter.category = '';
        state.filter.noDate = false;
        state.filter.noItem = false;
        if (q.nodate === '1')
            state.filter.noDate = true;
        else if (q.noitem === '1')
            state.filter.noItem = true;
        else if (q.cat)
            state.filter.category = q.cat;
        if (q.mode === 'all')
            state.stacks = false;
        else if (q.mode === 'stacks')
            state.stacks = true;
        if (hasFields(state.filter.fields))
            state.stacks = false;
        if (isPhone()) {
            state.stacks = state.phoneView !== 'all';
            state.stack = null;
            state.filter.cardId = null;
        }
    }
    Object.assign(ctx, { applyQuery, canGroup, host, motion, picked, scope, syncStackFilter });
    for (const part of [
        createDecks,
        createViews,
        createGrid,
        createGroupOps,
        createLightbox,
        createLightboxZoom,
        createRoute,
        createBindings,
    ])
        Object.assign(ctx, part(ctx));
    const { animateOpen, applyRoute, barSectionHTML, bindBar, deckSeen, grouped, hoverTimer, lightPosition, perRow, photoAt, renderData, renderFacets, renderGrid, renderLight, searchTimer, settlePending, shots, tryOpen, unbindGrid, } = ctx;
    let cols = null;
    let phoneLayout = isPhone();
    const onResize = () => {
        const now = perRow();
        if (grouped() && phoneLayout === isPhone())
            return;
        if (now !== cols || phoneLayout !== isPhone()) {
            cols = now;
            phoneLayout = isPhone();
            renderGrid();
        }
    };
    window.addEventListener('resize', onResize);
    const offSource = onChange(() => {
        if (ctx.opening)
            tryOpen();
        if (ctx.pendingStack || ctx.pendingPhoto) {
            settlePending();
            return;
        }
        if (!ctx.deck || ctx.light == null) {
            renderData();
            return;
        }
        const shown = scope.$('[data-light]');
        const p = photoAt(ctx.light);
        if (shown && p && shown.dataset.lightShot === String(p.id)) {
            const pos = shown.querySelector('.pho-light-actions > .pho-light-sub');
            if (pos)
                pos.textContent = lightPosition();
            ctx.refreshStrip();
            const prev = shown.querySelector('[data-light-prev]');
            const next = shown.querySelector('[data-light-next]');
            if (prev)
                prev.disabled = ctx.light === 0;
            if (next)
                next.disabled = ctx.light >= shots().length - 1;
            return;
        }
        renderLight();
        if (!shown)
            animateOpen();
    });
    loadBatch(['PhotoCat'])
        .then((body) => {
        const values = (body && body.PhotoCat && body.PhotoCat.values) || [];
        prefs.categories = values.map((v) => v.name);
        renderFacets();
        const slices = scope.$('[data-region-slices]');
        if (slices) {
            slices.innerHTML = barSectionHTML();
            bindBar();
        }
        if (grouped() && ctx.light == null)
            renderData();
    })
        .catch(() => { });
    cols = perRow();
    ctx.applying = true;
    try {
        renderData();
        applyRoute((host.route && host.route.query) || {});
    }
    finally {
        ctx.applying = false;
    }
    return {
        onRoute(next) {
            ctx.applying = true;
            try {
                applyRoute((next && next.query) || {});
            }
            finally {
                ctx.applying = false;
            }
        },
        destroy() {
            ctx.disposeFilters?.();
            clearTimeout(searchTimer);
            clearTimeout(hoverTimer);
            motion.cancel();
            if (deckSeen)
                deckSeen.disconnect();
            if (unbindGrid)
                unbindGrid();
            window.removeEventListener('resize', onResize);
            offSource();
        },
    };
}
