import { __css } from '../env.js';
import { SLOP, project, releaseDamping, rubber, shownTranslate, springKeyframes, tracker } from './gesture.js';
import { motionCalm } from './motion.js';
import { esc } from './dom.js';
await __css(new URL('./swipePager.css', import.meta.url).href);
export const FLICK = 1000;
const WHEEL_IDLE = 140;
export function swipeOffset(dx, width, { atStart = false, atEnd = false } = {}) {
    const blocked = (dx > 0 && atStart) || (dx < 0 && atEnd);
    return blocked ? rubber(dx, width) : dx;
}
export function swipeStep(x, v, width, { atStart = false, atEnd = false } = {}) {
    const end = x + project(v);
    let step = 0;
    if (end < -width / 2 || v < -FLICK)
        step = 1;
    else if (end > width / 2 || v > FLICK)
        step = -1;
    if ((step === 1 && (atEnd || x > 0)) || (step === -1 && (atStart || x < 0)))
        return 0;
    return step;
}
export function peekImageHTML(src, alt = '') {
    return `<img class="swp-img" src="${esc(src)}" alt="${esc(alt)}" draggable="false">`;
}
export function peekSheetHTML(title, sub = '') {
    return `<div class="swp-sheet"><b>${esc(title || '')}</b>${sub ? `<span>${esc(sub)}</span>` : ''}
    <i></i><i></i><i></i><i></i></div>`;
}
const pagers = new WeakMap();
export function swipePagerOf(stage) {
    return (stage && pagers.get(stage)) || null;
}
export function bindSwipePager(stage, o) {
    if (!stage || pagers.has(stage))
        return pagers.get(stage) || null;
    if (stage.style.touchAction !== 'none')
        stage.style.touchAction = 'pan-y pinch-zoom';
    const vel = tracker();
    const pointers = new Set();
    let g = null;
    let wh = null;
    let peek = null;
    let settling = false;
    let flight = null;
    const count = () => Math.max(0, o.count() | 0);
    const index = () => o.index() | 0;
    const ends = () => ({ atStart: index() <= 0, atEnd: index() >= count() - 1 });
    const on = () => count() > 1 && index() >= 0 && (!o.enabled || o.enabled());
    const host = () => stage.parentElement;
    function canPage(dx) {
        const max = stage.scrollWidth - stage.clientWidth;
        if (max <= 1)
            return true;
        return dx > 0 ? stage.scrollLeft <= 0 : stage.scrollLeft >= max - 1;
    }
    function ensurePeek(dir) {
        if (peek && peek.dir === dir)
            return peek.el;
        dropPeek();
        const i = index() + dir;
        if (i < 0 || i >= count())
            return null;
        const h = host();
        if (!h)
            return null;
        h.classList.add('swp-host');
        const el = document.createElement('div');
        el.className = 'swp-peek';
        el.setAttribute('aria-hidden', 'true');
        Object.assign(el.style, {
            left: stage.offsetLeft + 'px', top: stage.offsetTop + 'px',
            width: stage.offsetWidth + 'px', height: stage.offsetHeight + 'px',
        });
        el.innerHTML = (o.peek && o.peek(i)) || '';
        h.appendChild(el);
        peek = { el, dir };
        return el;
    }
    function dropPeek() {
        if (peek)
            peek.el.remove();
        peek = null;
    }
    function paint(x, w) {
        stage.style.transform = x ? `translateX(${x}px)` : '';
        const dir = x < 0 ? 1 : -1;
        const el = x ? ensurePeek(dir) : null;
        if (!el) {
            if (!x)
                dropPeek();
            return;
        }
        el.style.transform = `translateX(${x + dir * w}px)`;
    }
    function cleanup() {
        stopFlight();
        stage.getAnimations().forEach((a) => a.cancel());
        stage.style.transform = '';
        dropPeek();
        host()?.classList.remove('swp-host');
        settling = false;
    }
    function stopFlight() {
        if (!flight)
            return;
        clearTimeout(flight.timer);
        flight.anims.forEach((a) => a.cancel());
        flight = null;
    }
    function run(from, to, dir, w, v, step, done) {
        const { values, duration } = springKeyframes(from, to, v, { damping: step ? 1 : releaseDamping(v) });
        const timing = { duration: Math.max(1, duration), easing: 'linear', fill: 'forwards' };
        const frames = (shift) => values.map((x) => ({ transform: `translateX(${x + shift}px)` }));
        settling = true;
        stage.style.transform = '';
        const anims = [stage.animate(frames(0), timing)];
        const el = ensurePeek(dir);
        if (el) {
            el.style.transform = '';
            anims.push(el.animate(frames(dir * w), timing));
        }
        const me = { anims, timer: 0, step, w };
        flight = me;
        const end = () => {
            if (flight !== me)
                return;
            clearTimeout(me.timer);
            flight = null;
            done();
        };
        anims[0].finished?.then(end, () => { });
        me.timer = setTimeout(end, timing.duration + 80);
    }
    function catchFlight() {
        if (!flight)
            return null;
        const { w, step } = flight;
        const x = shownTranslate(stage).x;
        stopFlight();
        settling = false;
        paint(x, w);
        return { x, w, step };
    }
    function settle(step, x, v, w) {
        if (!step) {
            if (!x || motionCalm()) {
                cleanup();
                return;
            }
            run(x, 0, x < 0 ? 1 : -1, w, v, 0, cleanup);
            return;
        }
        const commit = () => {
            o.go(step);
            if (!o.replaces) {
                cleanup();
                return;
            }
            settling = false;
            setTimeout(() => { if (stage.isConnected)
                cleanup(); }, 1500);
        };
        if (motionCalm()) {
            commit();
            return;
        }
        run(x, -step * w, step, w, v, step, commit);
    }
    function claim() {
        const f = stage.closest('[tabindex]');
        if (f && !f.contains(document.activeElement))
            f.focus({ preventScroll: true });
    }
    function down(e) {
        if (e.pointerType === 'mouse')
            return;
        pointers.add(e.pointerId);
        if (pointers.size > 1) {
            if (g && g.mode === 'page') {
                const w = g.w;
                const x = g.last || 0;
                g = { mode: 'skip' };
                settle(0, x, 0, w);
            }
            else
                g = { mode: 'skip' };
            return;
        }
        const caught = settling ? catchFlight() : null;
        if (caught) {
            g = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: 'page', last: caught.x, base: caught.x, w: caught.w };
            vel.reset();
            vel.add(e.clientX, 0);
            claim();
            return;
        }
        if (settling || !on()) {
            g = { mode: 'skip' };
            return;
        }
        g = { id: e.pointerId, x: e.clientX, y: e.clientY, mode: null, last: 0, base: 0, w: 0 };
        vel.reset();
        vel.add(e.clientX, 0);
    }
    function move(e) {
        if (!g || g.mode === 'skip' || e.pointerId !== g.id)
            return;
        const dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (!g.mode) {
            if (Math.hypot(dx, dy) < SLOP)
                return;
            if (Math.abs(dx) <= Math.abs(dy) || !canPage(dx)) {
                g.mode = 'skip';
                return;
            }
            g.mode = 'page';
            g.w = stage.clientWidth || window.innerWidth;
            g.lag = dx;
            claim();
        }
        e.stopImmediatePropagation();
        e.preventDefault();
        vel.add(e.clientX, 0);
        if (g.lag) {
            g.lag *= 0.6;
            if (Math.abs(g.lag) < 0.5)
                g.lag = 0;
        }
        g.last = g.base + swipeOffset(e.clientX - g.x - (g.lag || 0), g.w, ends());
        paint(g.last, g.w);
    }
    function up(e) {
        pointers.delete(e.pointerId);
        if (!g || e.pointerId !== g.id) {
            if (!pointers.size)
                g = null;
            return;
        }
        const was = g;
        g = null;
        if (was.mode !== 'page')
            return;
        const cancelled = e.type !== 'pointerup';
        const v = cancelled ? 0 : vel.velocity().x;
        settle(cancelled ? 0 : swipeStep(was.last, v, was.w, ends()), was.last, v, was.w);
    }
    stage.addEventListener('pointerdown', down, true);
    stage.addEventListener('pointermove', move, true);
    stage.addEventListener('pointerup', up, true);
    stage.addEventListener('pointercancel', up, true);
    stage.addEventListener('lostpointercapture', up, true);
    function wheelEnd() {
        const was = wh;
        wh = null;
        if (!was || was.mode !== 'page')
            return;
        const v = Math.abs(was.v) > FLICK ? was.v : 0;
        settle(swipeStep(was.last, v, was.w, ends()), was.last, v, was.w);
    }
    stage.addEventListener('wheel', (e) => {
        if (e.ctrlKey)
            return;
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
        const ddx = e.deltaX * unit, ddy = e.deltaY * unit;
        if (!wh) {
            const horizontal = Math.abs(ddx) > Math.abs(ddy);
            wh = horizontal && !settling && on() && canPage(-ddx)
                ? { mode: 'page', raw: 0, last: 0, v: 0, w: stage.clientWidth || window.innerWidth }
                : { mode: 'skip' };
            if (wh.mode === 'page') {
                vel.reset();
                claim();
            }
        }
        clearTimeout(wh.timer);
        wh.timer = setTimeout(wheelEnd, WHEEL_IDLE);
        if (wh.mode === 'skip')
            return;
        e.preventDefault();
        if (wh.mode === 'done')
            return;
        wh.raw -= ddx;
        vel.add(wh.raw, 0);
        wh.v = vel.velocity().x;
        wh.last = swipeOffset(wh.raw, wh.w, ends());
        paint(wh.last, wh.w);
        if (Math.abs(wh.raw) > wh.w / 2) {
            const step = swipeStep(wh.last, wh.v, wh.w, ends());
            if (step) {
                wh.mode = 'done';
                settle(step, wh.last, wh.v, wh.w);
            }
        }
    }, { passive: false });
    const api = {
        turn(step) {
            if (g || !on())
                return false;
            if (settling && flight) {
                const target = flight.step + step;
                if (target === flight.step || Math.abs(target) > 1)
                    return false;
                if (target && (index() + target < 0 || index() + target >= count()))
                    return false;
                const c = catchFlight();
                settle(target, c.x, 0, c.w);
                return true;
            }
            const next = index() + step;
            if (settling || next < 0 || next >= count())
                return false;
            settle(step, 0, 0, stage.clientWidth || window.innerWidth);
            return true;
        },
    };
    pagers.set(stage, api);
    return api;
}
