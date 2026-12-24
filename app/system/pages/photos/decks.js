import { t as translateText } from '../../localization/index.js';
import { thumbUrl } from '../../kernel/photoSize.js';
import { stacksState, queryAll } from './source.js';
import { groupByCategory, flatten } from './groups.js';
import { REVEAL_EASE, REVEAL_MS, DECODE_WAIT, MAX_ANIMATED, staggerDelay, visibleCount, onScreen, flipFrom, fanFrom, settleWithin, preload, markDeckShown, batchDelays, createBatchQueue, waitDeck, } from './stackReveal.js';
import { SORTS, prefs, rowHeightFor, state } from './model.js';
export function createDecks(ctx) {
    const ensureLetters = (...a) => ctx.ensureLetters(...a);
    const findStack = (...a) => ctx.findStack(...a);
    const grouped = (...a) => ctx.grouped(...a);
    const inStacks = (...a) => ctx.inStacks(...a);
    const openStack = (...a) => ctx.openStack(...a);
    const perRow = (...a) => ctx.perRow(...a);
    const renderData = (...a) => ctx.renderData(...a);
    const renderGrid = (...a) => ctx.renderGrid(...a);
    const tileWidth = (...a) => ctx.tileWidth(...a);
    const scope = ctx.scope;
    const motion = ctx.motion;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)');
    const foldDecks = typeof IntersectionObserver === 'function';
    const deckQueue = createBatchQueue(unfoldDecks);
    const deckSeen = foldDecks ? new IntersectionObserver((entries) => {
        entries.forEach((e) => {
            if (!e.isIntersecting)
                return;
            deckSeen.unobserve(e.target);
            const el = e.target;
            if (!el.isConnected)
                return;
            const images = [...el.querySelectorAll('img[data-src]')];
            waitDeck(images).then(() => { if (el.isConnected)
                deckQueue.push(el); });
        });
    }, { rootMargin: '96px 0px' }) : null;
    function armDecks() {
        if (!deckSeen)
            return;
        scope.$$('.stack.is-folded[data-deck-wait]').forEach((el) => {
            el.removeAttribute('data-deck-wait');
            deckSeen.observe(el);
        });
    }
    function unfoldDecks(list) {
        const els = list.filter((el) => el.isConnected && el.classList.contains('is-folded'))
            .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
        const delays = batchDelays(els.length);
        els.forEach((el, k) => {
            markDeckShown(el.dataset.phoDeck);
            el.classList.remove('is-folded');
            el.querySelectorAll('.stack-card > img:not(.is-in)').forEach((img) => {
                if (img.complete && img.naturalWidth)
                    img.classList.add('is-in');
            });
            if (calm.matches)
                return;
            const cards = [...el.querySelectorAll('.stack-card:not([data-top])')];
            const top = el.querySelector('.stack-card[data-top]');
            cards.forEach((c) => {
                c.style.willChange = 'transform, opacity';
                const a = c.animate([{ transform: 'translate3d(0px, 0px, 0px) scale(.97)', opacity: 0 }, { opacity: 1, offset: 0.25 }, {}], { duration: REVEAL_MS - 40, delay: delays[k], easing: REVEAL_EASE, fill: 'backwards' });
                a.finished.then(() => { c.style.willChange = ''; }, () => { c.style.willChange = ''; });
            });
            if (top)
                top.animate([{ transform: 'scale(.985)' }, {}], { duration: 300, delay: delays[k], easing: 'ease-out' });
        });
        performance.mark('decks-unfold');
    }
    const stackFilterFor = (id) => ({ ...state.filter, cardId: id });
    const stackSortNow = () => (state.sort.key === 'eni' ? SORTS[0] : state.sort);
    const stackRows = (id) => queryAll({ filter: stackFilterFor(id), sort: stackSortNow() });
    function prefetchStack(id) {
        if (ctx.light != null || !inStacks())
            return;
        stackRows(id);
        ensureLetters(id);
        const f = findStack(id);
        ((f && f.shots) || []).slice(0, 12).forEach((u) => { preload(thumbUrl(u)).catch(() => { }); });
    }
    function markOpening() {
        if (!ctx.opening)
            return;
        const el = scope.$(`[data-pho-deck="${ctx.opening.id}"]`);
        if (el)
            el.classList.add('is-opening');
    }
    function cancelOpening() {
        if (!ctx.opening)
            return;
        ctx.opening = null;
        motion.cancel();
    }
    function beginOpen(id) {
        const t = motion.start();
        ctx.opening = { id, t, started: performance.now(), decoding: false };
        performance.mark('stack-open-click');
        markOpening();
        motion.add(() => scope.$$('.stack.is-opening').forEach((el) => el.classList.remove('is-opening')));
        tryOpen();
    }
    function tryOpen() {
        const o = ctx.opening;
        if (!o || o.decoding)
            return;
        const all = stackRows(o.id);
        const waited = performance.now() - o.started;
        if (!all.ready || (!all.complete && waited < 8000))
            return;
        o.decoding = true;
        const list = flatten(groupByCategory(all.rows, prefs.categories, translateText('pages.no.category')));
        const vp = scope.$('[data-viewport]');
        const n = visibleCount({
            cols: perRow(),
            viewportH: vp ? Math.min(vp.clientHeight || innerHeight, innerHeight) : innerHeight,
            tileH: rowHeightFor(tileWidth(perRow())),
        });
        const wait = list.slice(0, n).filter((p) => p.url).map((p) => preload(thumbUrl(p.url)));
        const lettersReady = ensureLetters(o.id);
        if (lettersReady)
            wait.push(lettersReady);
        settleWithin(wait, Math.max(300, DECODE_WAIT - waited)).then(({ timedOut }) => {
            if (ctx.opening !== o || !motion.alive(o.t))
                return;
            commitOpen(o, timedOut);
        });
    }
    function commitOpen(o) {
        const vh = innerHeight;
        const vw = innerWidth;
        const deckEl = scope.$(`[data-pho-deck="${o.id}"]`);
        const faceEl = deckEl && deckEl.querySelector('.stack-face');
        const face = faceEl ? faceEl.getBoundingClientRect() : null;
        const cards = new Map();
        if (deckEl) {
            deckEl.querySelectorAll('.stack-card[data-pho-shot]').forEach((c) => {
                const img = c.querySelector('img');
                const r = c.getBoundingClientRect();
                if (img && onScreen(r, vh, vw) && !cards.has(img.getAttribute('src')))
                    cards.set(img.getAttribute('src'), r);
            });
        }
        ctx.opening = null;
        if (deckEl)
            deckEl.classList.remove('is-opening');
        if (!openStack(o.id))
            return;
        renderData();
        performance.mark('stack-reveal-start');
        reveal(o.t, face && onScreen(face, vh, vw) ? { face, cards } : null);
    }
    function reveal(t, from) {
        const rowsEl = scope.$('[data-rows]');
        const fades = [scope.$('[data-region-crumb]'), scope.$('[data-region-sel]'), ...scope.$$('.pho-group-h')].filter(Boolean);
        const done = () => { performance.mark('stack-reveal-end'); };
        if (calm.matches || !from || !rowsEl) {
            const a = rowsEl && rowsEl.animate
                ? rowsEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' }) : null;
            if (!a) {
                done();
                return;
            }
            motion.add(() => a.cancel());
            a.finished.then(() => { done(); motion.finish(t); }, () => { });
            return;
        }
        const vh = innerHeight;
        const vw = innerWidth;
        const plan = [];
        for (const el of scope.$$('.pho-group-grid .pho-tile')) {
            const r = el.getBoundingClientRect();
            if (r.top > vh)
                break;
            if (!onScreen(r, vh, vw, 0))
                continue;
            const img = el.querySelector('.stack-face > img');
            plan.push({ el, r, src: img ? img.getAttribute('src') : null });
            if (plan.length >= MAX_ANIMATED)
                break;
        }
        ctx.revealBusy = true;
        const anims = [];
        let order = 0;
        plan.forEach((p, k) => {
            const card = p.src ? from.cards.get(p.src) : null;
            if (card)
                from.cards.delete(p.src);
            const s = p.el.style;
            s.willChange = 'transform, opacity';
            s.transformOrigin = card ? '0 0' : '50% 50%';
            if (card)
                s.zIndex = '3';
            anims.push(p.el.animate([
                { transform: card ? flipFrom(card, p.r) : fanFrom(from.face, p.r, k), opacity: card ? 1 : 0 },
                { opacity: 1, offset: 0.3 },
                { transform: 'none', opacity: 1 },
            ], { duration: REVEAL_MS, delay: card ? 0 : staggerDelay(order++), easing: REVEAL_EASE, fill: 'backwards' }));
        });
        fades.forEach((el) => anims.push(el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: 90, easing: 'ease-out', fill: 'backwards' })));
        motion.add(() => {
            anims.forEach((a) => a.cancel());
            plan.forEach((p) => { p.el.style.willChange = ''; p.el.style.transformOrigin = ''; p.el.style.zIndex = ''; });
            ctx.revealBusy = false;
            ctx.gridDirty = false;
        });
        Promise.all(anims.map((a) => a.finished)).then(() => {
            if (!motion.alive(t))
                return;
            done();
            const dirty = ctx.gridDirty;
            motion.finish(t);
            if (dirty && grouped())
                renderGrid();
        }, () => { });
    }
    function captureTiles() {
        const vh = innerHeight;
        const vw = innerWidth;
        const out = [];
        for (const el of scope.$$('.pho-group-grid .pho-tile')) {
            const face = el.querySelector('.stack-face');
            const r = (face || el).getBoundingClientRect();
            if (r.top > vh)
                break;
            if (!onScreen(r, vh, vw, 0))
                continue;
            const img = face && face.querySelector('img');
            out.push({ r, src: img && img.classList.contains('is-in') ? img.getAttribute('src') : null, img: img ? img.getAttribute('src') : null });
            if (out.length >= MAX_ANIMATED)
                break;
        }
        out.heads = [scope.$('.pho-crumb'), ...scope.$$('.pho-group-h')].filter(Boolean)
            .map((el) => ({ el: el.cloneNode(true), r: el.getBoundingClientRect() }))
            .filter((h) => onScreen(h.r, vh, vw, 0));
        return out;
    }
    function deckInView(id) {
        const vp = scope.$('[data-viewport]');
        const el = scope.$(`[data-pho-deck="${id}"]`);
        const r = el && el.getBoundingClientRect();
        const vr = vp && vp.getBoundingClientRect();
        if (r && vr && r.top >= vr.top - 4 && r.bottom <= Math.min(vr.bottom, innerHeight) + 4)
            return el;
        if (!vp)
            return el;
        const items = stacksState(state.filter.q).items;
        const at = items.findIndex((x) => String(x.cardId) === String(id));
        if (at < 0)
            return el;
        const rowH = rowHeightFor(tileWidth(perRow()));
        vp.scrollTop = Math.max(0, Math.floor(at / perRow()) * rowH - Math.max(0, (vp.clientHeight - rowH) / 2));
        return null;
    }
    function collapseInto(id, shot) {
        const t = motion.start();
        const rowsEl = scope.$('[data-rows]');
        performance.mark('stack-collapse-start');
        if (calm.matches || !shot.length) {
            const a = rowsEl && rowsEl.animate ? rowsEl.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: 'ease-out' }) : null;
            if (a) {
                motion.add(() => a.cancel());
                a.finished.then(() => { if (motion.alive(t))
                    performance.mark('stack-collapse-end'); }, () => { });
            }
            return;
        }
        const layer = document.createElement('div');
        layer.className = 'pho-collapse-layer';
        layer.setAttribute('aria-hidden', 'true');
        const place = (el, r) => { el.style.cssText += `;position:absolute;margin:0;left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`; };
        const heads = (shot.heads || []).map((h) => { place(h.el, h.r); layer.appendChild(h.el); return h.el; });
        const ghosts = shot.map((g) => {
            const el = document.createElement('div');
            el.className = 'pho-ghost';
            place(el, g.r);
            if (g.src) {
                const img = document.createElement('img');
                img.src = g.src;
                img.alt = '';
                el.appendChild(img);
            }
            layer.appendChild(el);
            return el;
        });
        document.body.appendChild(layer);
        const hide = rowsEl ? rowsEl.animate([{ opacity: 0 }, { opacity: 0 }], { duration: 1e6 }) : null;
        const headFades = heads.map((el) => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: 'ease-out', fill: 'forwards' }));
        motion.add(() => { headFades.forEach((a) => a.cancel()); layer.remove(); if (hide)
            hide.cancel(); });
        let tries = 0;
        const fly = () => {
            if (!motion.alive(t))
                return;
            const deckEl = deckInView(id);
            if (!deckEl && tries++ < 2) {
                requestAnimationFrame(() => requestAnimationFrame(fly));
                return;
            }
            const vh = innerHeight;
            const vw = innerWidth;
            const faceEl = deckEl && deckEl.querySelector('.stack-face');
            const face = faceEl ? faceEl.getBoundingClientRect() : null;
            const target = face && onScreen(face, vh, vw) ? face : null;
            const cards = new Map();
            if (target) {
                deckEl.querySelectorAll('.stack-card[data-pho-shot]').forEach((c) => {
                    const img = c.querySelector('img');
                    if (img && !cards.has(img.getAttribute('src')))
                        cards.set(img.getAttribute('src'), c.getBoundingClientRect());
                });
            }
            const others = scope.$$('[data-pho-deck]').filter((el) => el !== deckEl && onScreen(el.getBoundingClientRect(), vh, vw, 0));
            if (hide)
                hide.cancel();
            const anims = [];
            const n = shot.length;
            shot.forEach((g, k) => {
                const el = ghosts[k];
                const card = g.img ? cards.get(g.img) : null;
                if (card)
                    cards.delete(g.img);
                el.style.transformOrigin = card ? '0 0' : '50% 50%';
                el.style.zIndex = card ? '2' : '1';
                const to = card ? flipFrom(card, g.r) : target ? fanFrom(target, g.r, k) : 'translateY(12px) scale(.94)';
                anims.push(el.animate([
                    { transform: 'none', opacity: 1 },
                    { opacity: 1, offset: card ? 0.85 : 0.5 },
                    { transform: to, opacity: card ? 0.6 : 0 },
                ], { duration: REVEAL_MS - 40, delay: staggerDelay(n - 1 - k), easing: REVEAL_EASE, fill: 'forwards' }));
            });
            if (deckEl && target) {
                anims.push(deckEl.animate([{ opacity: 0 }, { opacity: 0, offset: 0.75 }, { opacity: 1 }], { duration: REVEAL_MS + 20, easing: 'ease-out' }));
            }
            others.forEach((el) => {
                anims.push(el.animate([{ opacity: 0, transform: 'translateY(10px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 380, delay: 80, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'backwards' }));
            });
            motion.add(() => anims.forEach((a) => a.cancel()));
            Promise.all(anims.map((a) => a.finished)).then(() => {
                if (motion.alive(t)) {
                    performance.mark('stack-collapse-end');
                    motion.finish(t);
                }
            }, () => { });
        };
        requestAnimationFrame(fly);
    }
    return {
        calm, foldDecks, deckQueue, deckSeen, armDecks, unfoldDecks, stackFilterFor, stackSortNow,
        stackRows, prefetchStack, markOpening, cancelOpening, beginOpen, tryOpen, commitOpen, reveal,
        captureTiles, deckInView, collapseInto,
    };
}
