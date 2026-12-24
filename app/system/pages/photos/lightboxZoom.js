import { leave } from '../../kernel/motion.js';
import { SLOP, project, rubber, spring, tracker, glide } from '../../kernel/gesture.js';
import { swipeOffset, swipeStep, FLICK } from '../../kernel/swipePager.js';
import { sharpen } from '../../kernel/photoSize.js';
import { markDecoded } from './stackReveal.js';
export function createLightboxZoom(ctx) {
    const closeLight = (...a) => ctx.closeLight(...a);
    const moveLight = (...a) => ctx.moveLight(...a);
    const shots = (...a) => ctx.shots(...a);
    const scope = ctx.scope;
    const ZOOM_MAX = 4;
    const DOUBLE_ZOOM = 2.5;
    const touchesL = new Map();
    const velL = tracker();
    let g = null;
    let pinchL = null;
    let lastTap = null;
    ctx.swallow = false;
    let stopGlideL = null;
    const lightImg = () => scope.$('[data-light-img]');
    const lightStage = () => scope.$('.pho-light-stage');
    const setFade = (k) => {
        const layer = scope.$('[data-light]');
        if (layer)
            layer.style.setProperty('--light-fade', String(Math.max(0, Math.min(1, k))));
    };
    const paint = (img, z) => {
        img.style.transform = z.s === 1 && !z.x && !z.y ? '' : `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
        sharpen(img, z.s > 1);
    };
    const bounds = (img, s) => {
        const st = lightStage().getBoundingClientRect();
        return {
            x: Math.max(0, (img.offsetWidth * s - st.width) / 2),
            y: Math.max(0, (img.offsetHeight * s - st.height) / 2),
        };
    };
    const clampZoom = (img, z) => {
        const s = Math.max(1, Math.min(ZOOM_MAX, z.s));
        const b = bounds(img, s);
        return { s, x: Math.max(-b.x, Math.min(b.x, z.x)), y: Math.max(-b.y, Math.min(b.y, z.y)) };
    };
    const animateTo = (img, to, kind = 'ui') => {
        const from = img.style.transform || 'none';
        ctx.zoom = to;
        paint(img, to);
        img.animate([{ transform: from }, { transform: img.style.transform || 'none' }], spring(kind));
    };
    const local = (img, p) => {
        const r = img.getBoundingClientRect();
        const cx = r.left + r.width / 2 - ctx.zoom.x, cy = r.top + r.height / 2 - ctx.zoom.y;
        return { x: p.x - cx, y: p.y - cy };
    };
    function lightDown(e) {
        ctx.swallow = false;
        const box = e.target.closest('[data-region-light]');
        const img = lightImg();
        if (!box || ctx.light == null || ctx.closing || !img || e.button > 0)
            return;
        if (e.target.closest('button, .pho-light-head, .pho-docs'))
            return;
        if (stopGlideL) {
            stopGlideL();
            stopGlideL = null;
        }
        touchesL.set(e.pointerId, { x: e.clientX, y: e.clientY });
        box.setPointerCapture?.(e.pointerId);
        if (touchesL.size === 2) {
            const [a, b] = [...touchesL.values()];
            const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const l = local(img, c);
            pinchL = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: ctx.zoom.s, u: { x: (l.x - ctx.zoom.x) / ctx.zoom.s, y: (l.y - ctx.zoom.y) / ctx.zoom.s } };
            g = null;
            return;
        }
        img.getAnimations().forEach((a) => a.cancel());
        const m = getComputedStyle(img).transform;
        const now = m && m !== 'none' ? new DOMMatrix(m) : null;
        g = { x: e.clientX, y: e.clientY, mode: null, id: e.pointerId, ox: now ? now.m41 : 0, oy: now ? now.m42 : 0 };
        if (ctx.zoom.s > 1)
            g.base = { ...ctx.zoom };
        velL.reset();
        velL.add(e.clientX, e.clientY);
    }
    function lightMove(e) {
        const p = touchesL.get(e.pointerId);
        const img = lightImg();
        if (!p || !img)
            return;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pinchL && touchesL.size >= 2) {
            const [a, b] = [...touchesL.values()];
            const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const raw = pinchL.s * (Math.hypot(a.x - b.x, a.y - b.y) / pinchL.d);
            const s = raw < 1 ? 1 - rubber(1 - raw, 1) : raw > ZOOM_MAX ? ZOOM_MAX + rubber(raw - ZOOM_MAX, ZOOM_MAX) : raw;
            const r = img.getBoundingClientRect();
            const cx = r.left + r.width / 2 - ctx.zoom.x, cy = r.top + r.height / 2 - ctx.zoom.y;
            ctx.zoom = { s, x: c.x - cx - s * pinchL.u.x, y: c.y - cy - s * pinchL.u.y };
            paint(img, ctx.zoom);
            ctx.swallow = true;
            return;
        }
        if (!g || e.pointerId !== g.id)
            return;
        const dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (!g.mode) {
            if (Math.hypot(dx, dy) < SLOP)
                return;
            g.mode = ctx.zoom.s > 1 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'page' : 'dismiss';
            g.x = e.clientX;
            g.y = e.clientY;
            ctx.swallow = true;
            return;
        }
        velL.add(e.clientX, e.clientY);
        if (g.mode === 'pan') {
            const want = { s: ctx.zoom.s, x: g.base.x + dx, y: g.base.y + dy };
            const b = bounds(img, ctx.zoom.s);
            const edge = (v, lim, dim) => v > lim ? lim + rubber(v - lim, dim) : v < -lim ? -lim + rubber(v + lim, dim) : v;
            const st = lightStage().getBoundingClientRect();
            ctx.zoom = { s: ctx.zoom.s, x: edge(want.x, b.x, st.width), y: edge(want.y, b.y, st.height) };
            paint(img, ctx.zoom);
        }
        else if (g.mode === 'page') {
            const x = g.ox + swipeOffset(dx, lightStage().clientWidth, { atStart: ctx.light === 0, atEnd: ctx.light >= shots().length - 1 });
            img.style.transform = `translateX(${x}px)`;
            g.last = x;
        }
        else {
            const x = g.ox + dx, y = g.oy + dy;
            img.style.transform = `translate(${x}px, ${y}px)`;
            g.last = y;
            setFade(1 - Math.abs(y) / (window.innerHeight / 2));
        }
    }
    function lightUp(e) {
        if (!touchesL.delete(e.pointerId))
            return;
        const img = lightImg();
        const cancelled = e.type !== 'pointerup';
        if (!img) {
            g = null;
            pinchL = null;
            return;
        }
        if (pinchL) {
            if (touchesL.size < 2) {
                pinchL = null;
                animateTo(img, clampZoom(img, ctx.zoom));
            }
            if (touchesL.size === 1) {
                const [id, p] = [...touchesL.entries()][0];
                g = { x: p.x, y: p.y, mode: ctx.zoom.s > 1 ? 'pan' : null, id, ox: 0, oy: 0, base: { ...ctx.zoom } };
                velL.reset();
            }
            return;
        }
        if (touchesL.size)
            return;
        const was = g;
        g = null;
        if (!was)
            return;
        if (!was.mode) {
            if (cancelled)
                return;
            const now = performance.now();
            const tap = { x: e.clientX, y: e.clientY, t: now };
            if (lastTap && now - lastTap.t < 300 && Math.hypot(tap.x - lastTap.x, tap.y - lastTap.y) < 30) {
                lastTap = null;
                ctx.swallow = true;
                if (ctx.zoom.s > 1) {
                    animateTo(img, { s: 1, x: 0, y: 0 });
                    return;
                }
                const u = local(img, tap);
                animateTo(img, clampZoom(img, { s: DOUBLE_ZOOM, x: u.x * (1 - DOUBLE_ZOOM), y: u.y * (1 - DOUBLE_ZOOM) }));
                return;
            }
            lastTap = tap;
            return;
        }
        const v = cancelled ? { x: 0, y: 0 } : velL.velocity();
        if (was.mode === 'pan') {
            const inside = clampZoom(img, ctx.zoom);
            if (inside.x !== ctx.zoom.x || inside.y !== ctx.zoom.y || cancelled) {
                animateTo(img, inside);
                return;
            }
            stopGlideL = glide(v.x, v.y, (sx, sy) => {
                const next = clampZoom(img, { s: ctx.zoom.s, x: ctx.zoom.x + sx, y: ctx.zoom.y + sy });
                const moved = next.x !== ctx.zoom.x || next.y !== ctx.zoom.y;
                ctx.zoom = next;
                paint(img, ctx.zoom);
                return moved;
            });
            return;
        }
        if (was.mode === 'page') {
            const w = lightStage().clientWidth || window.innerWidth;
            const x = was.last || 0;
            const step = cancelled ? 0 : swipeStep(x, v.x, w, { atStart: ctx.light === 0, atEnd: ctx.light >= shots().length - 1 });
            if (!step) {
                img.animate([{ transform: img.style.transform || 'none' }, { transform: 'none' }], spring('ui'));
                img.style.transform = '';
                return;
            }
            const left = w - Math.abs(x);
            const duration = Math.max(90, Math.min(220, (left / Math.max(Math.abs(v.x), 1)) * 1000));
            img.style.transform = '';
            leave(img, [{ transform: `translateX(${x}px)` }, { transform: `translateX(${-step * w}px)` }], { duration, easing: 'linear', done: () => {
                    moveLight(step);
                    const fresh = lightImg();
                    if (fresh)
                        fresh.animate([{ transform: `translateX(${step * w * 0.35}px)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], spring('ui'));
                } });
            return;
        }
        const h = window.innerHeight;
        const y = was.last || 0;
        if (!cancelled && (Math.abs(y + project(v.y)) > h / 4 || Math.abs(v.y) > FLICK)) {
            closeLight();
            return;
        }
        const layer = scope.$('[data-light]');
        const fade = layer ? layer.style.getPropertyValue('--light-fade') || '1' : '1';
        img.animate([{ transform: img.style.transform || 'none' }, { transform: 'none' }], spring('ui'));
        img.style.transform = '';
        setFade(1);
        if (layer)
            layer.animate([{ '--light-fade': fade }, { '--light-fade': '1' }], spring('ui'));
    }
    const tileImgIn = (e) => {
        const img = e.target;
        if (!(img instanceof HTMLImageElement) || !scope.$('[data-rows]')?.contains(img))
            return;
        if (!img.matches('.is-grouped .stack-face > img, .stack-card > img'))
            return;
        if (e.type === 'load')
            markDecoded(img.getAttribute('src'));
        img.classList.add('is-in');
    };
    return {
        ZOOM_MAX, DOUBLE_ZOOM, touchesL, velL, g, pinchL, lastTap, stopGlideL, lightImg, lightStage,
        setFade, paint, bounds, clampZoom, animateTo, local, lightDown, lightMove, lightUp, tileImgIn,
    };
}
