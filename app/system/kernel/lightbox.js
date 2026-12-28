import { __css } from '../env.js';
import { photoFrame, takePhotoFrame } from './photoFrame.js';
import { mediaIcons } from './mediaIcons.js';
import { t } from '../localization/index.js';
import { esc } from './dom.js';
import { openLayer, announce } from './layers.js';
import { tracker, glide, project, rubber, releaseDamping, springAnimation, springKeyframes, BOUNCE, SLOP } from './gesture.js';
import { leave, motionCalm } from './motion.js';
import { holdSheetHistory } from '../shell/sheetHistory.js';
import { swipeOffset, swipeStep, FLICK } from './swipePager.js';
import { thumbUrl, promote, sharpen } from './photoSize.js';
await __css(new URL('./lightbox.css', import.meta.url).href);
const ZOOM_MAX = 4;
const DOUBLE_ZOOM = 2.5;
export function openLightbox({ items, index = 0, from = () => null, onClose, onDelete } = {}) {
    let at = Math.max(0, Math.min(items.length - 1, index));
    let zoom = { s: 1, x: 0, y: 0 };
    let closing = false;
    let deleteIndex = null;
    const box = document.createElement('div');
    box.className = 'lbx';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'lbx-title');
    box.tabIndex = -1;
    document.body.appendChild(box);
    const position = () => t('cards.phone.photoOf', { n: at + 1, total: items.length });
    function paintBox() {
        const it = items[at];
        box.innerHTML = `<div class="lbx-head">
        <div class="lbx-titles"><b id="lbx-title">${esc(it.title || '')}</b>${it.sub ? `<span>${esc(it.sub)}</span>` : ''}</div>
        <span class="lbx-pos">${esc(position())}</span>
        ${onDelete ? `<button type="button" class="lbx-close lbx-delete" data-lbx-delete aria-label="${esc(t('cards.phone.delete'))}" title="${esc(t('cards.phone.delete'))}">${mediaIcons.trash}</button>` : ''}
        <button type="button" class="lbx-close" data-lbx-close aria-label="${esc(t('common.close'))}">
          <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m4 4 10 10M14 4 4 14"/></svg></button>
      </div>
      <div class="lbx-stage" data-lbx-stage>
        <button type="button" class="lbx-nav prev" data-lbx-step="-1" aria-label="${esc(t('cards.previousPhoto'))}" ${at === 0 ? 'disabled' : ''}>‹</button>
        <img src="${esc(thumbUrl(it.src))}" alt="${esc(it.title || '')}" data-lbx-img draggable="false">
        <button type="button" class="lbx-nav next" data-lbx-step="1" aria-label="${esc(t('cards.nextPhoto'))}" ${at >= items.length - 1 ? 'disabled' : ''}>›</button>
      </div>`;
        zoom = { s: 1, x: 0, y: 0 };
        promote(box.querySelector('[data-lbx-img]'), it.src, { hold: true });
        box.querySelector('[data-lbx-close]').onclick = () => close();
        const remove = box.querySelector('[data-lbx-delete]');
        if (remove)
            remove.onclick = () => {
                if (closing)
                    return;
                deleteIndex = at;
                close();
            };
        box.querySelectorAll('[data-lbx-step]').forEach((b) => b.onclick = () => move(+b.dataset.lbxStep));
        if (release && !box.contains(document.activeElement))
            box.focus({ preventScroll: true });
    }
    const img = () => box.querySelector('[data-lbx-img]');
    const stage = () => box.querySelector('[data-lbx-stage]');
    const setFade = (k) => box.style.setProperty('--lbx-fade', String(Math.max(0, Math.min(1, k))));
    function tileFrame(el) {
        return photoFrame(from(at), el.getBoundingClientRect());
    }
    const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
    const dur = (name, fallback) => {
        const v = css(name, '');
        const n = parseFloat(v);
        return !Number.isFinite(n) ? fallback : /ms$/i.test(v) ? n : /s$/i.test(v) ? n * 1000 : n;
    };
    function animateOpen() {
        const el = img();
        if (!el || motionCalm())
            return;
        box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: dur('--dur-base', 200), easing: css('--ease-out', 'ease-out') });
        const fly = () => {
            if (closing || el !== img() || !el.isConnected)
                return;
            const f = tileFrame(el);
            if (f)
                el.animate([f, { transform: 'none', clipPath: 'inset(0px)' }], { duration: 310, easing: css('--ease-out', 'ease-out') });
        };
        if (el.complete && el.naturalWidth) {
            fly();
            return;
        }
        el.style.opacity = '0';
        el.addEventListener('load', () => { el.style.opacity = ''; fly(); }, { once: true });
        el.addEventListener('error', () => { el.style.opacity = ''; }, { once: true });
    }
    function move(step) {
        const next = at + step;
        if (closing || next < 0 || next >= items.length)
            return;
        at = next;
        paintBox();
        announce(position());
    }
    let release = null;
    const unhold = holdSheetHistory(() => { if (box.isConnected)
        close(); });
    function close() {
        if (closing)
            return;
        closing = true;
        unhold();
        release?.();
        box.classList.add('is-leaving');
        const el = img();
        stopGlide?.();
        const held = el && takePhotoFrame(el);
        const to = el && !motionCalm() && tileFrame(el);
        const fly = { duration: dur('--dur-spring-ui', 490) * 0.6, easing: css('--ease-in-out', 'ease-in-out') };
        if (to)
            leave(el, [{ ...held, opacity: 1 }, { opacity: 1, offset: 0.85 }, { ...to, opacity: 0 }], fly);
        else if (el)
            leave(el, [{ ...held, opacity: 1 }, { ...held, opacity: 0 }], fly);
        const faded = parseFloat(getComputedStyle(box).getPropertyValue('--lbx-fade'));
        leave(box, [{ '--lbx-fade': Number.isFinite(faded) ? faded : 1 }, { '--lbx-fade': 0 }], { ...fly, done: () => {
                box.remove();
                onClose?.(at);
                if (deleteIndex !== null)
                    onDelete?.(deleteIndex);
            } });
    }
    const touches = new Map();
    const vel = tracker();
    let g = null;
    let pinch = null;
    let lastTap = null;
    let stopGlide = null;
    const shown = (el) => {
        const m = getComputedStyle(el).transform;
        return m && m !== 'none' && typeof DOMMatrix === 'function' ? new DOMMatrix(m) : null;
    };
    const paint = (el, z) => {
        el.style.transform = z.s === 1 && !z.x && !z.y ? '' : `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
        sharpen(el, z.s > 1);
    };
    const bounds = (el, s) => {
        const st = stage().getBoundingClientRect();
        return { x: Math.max(0, (el.offsetWidth * s - st.width) / 2), y: Math.max(0, (el.offsetHeight * s - st.height) / 2) };
    };
    const clampZoom = (el, z) => {
        const s = Math.max(1, Math.min(ZOOM_MAX, z.s));
        const b = bounds(el, s);
        return { s, x: Math.max(-b.x, Math.min(b.x, z.x)), y: Math.max(-b.y, Math.min(b.y, z.y)) };
    };
    const zoomFrame = (x, y, s) => ({ transform: `translate(${x}px, ${y}px) scale(${s})` });
    const animateTo = (el, to, v = { x: 0, y: 0 }) => {
        const now = el.getAnimations().length ? shown(el) : null;
        const was = now ? { s: now.a, x: now.m41, y: now.m42 } : zoom;
        el.getAnimations().forEach((a) => a.cancel());
        zoom = to;
        paint(el, to);
        if (motionCalm() || typeof el.animate !== 'function')
            return;
        const a = springAnimation([[was.x, to.x, v.x], [was.y, to.y, v.y], [was.s, to.s, 0]], zoomFrame, { damping: releaseDamping(Math.hypot(v.x, v.y)) });
        el.animate(a.keyframes, a);
    };
    const local = (el, p) => {
        const r = el.getBoundingClientRect();
        return { x: p.x - (r.left + r.width / 2 - zoom.x), y: p.y - (r.top + r.height / 2 - zoom.y) };
    };
    const snapBack = (el, v = { x: 0, y: 0 }) => {
        const m = shown(el);
        el.style.transform = '';
        if (motionCalm() || typeof el.animate !== 'function' || !m)
            return;
        const a = springAnimation([[m.m41, 0, v.x], [m.m42, 0, v.y]], (x, y) => ({ transform: `translate(${x}px, ${y}px)` }), { damping: releaseDamping(Math.hypot(v.x, v.y)) });
        el.animate(a.keyframes, a);
    };
    box.addEventListener('pointerdown', (e) => {
        const el = img();
        if (closing || !el || e.button > 0 || e.target.closest('button, .lbx-head'))
            return;
        if (stopGlide) {
            stopGlide();
            stopGlide = null;
        }
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        try {
            box.setPointerCapture?.(e.pointerId);
        }
        catch { }
        if (touches.size === 2) {
            const flying = shown(el);
            if (el.getAnimations().length && flying) {
                el.getAnimations().forEach((x) => x.cancel());
                zoom = { s: flying.a, x: flying.m41, y: flying.m42 };
                paint(el, zoom);
            }
            const [a, b] = [...touches.values()];
            const l = local(el, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
            pinch = { d: Math.hypot(a.x - b.x, a.y - b.y) || 1, s: zoom.s, u: { x: (l.x - zoom.x) / zoom.s, y: (l.y - zoom.y) / zoom.s } };
            g = null;
            return;
        }
        const now = shown(el);
        const flying = el.getAnimations().length > 0;
        el.getAnimations().forEach((a) => a.cancel());
        if (flying && now && (zoom.s > 1 || now.a > 1.001)) {
            zoom = { s: now.a, x: now.m41, y: now.m42 };
            paint(el, zoom);
        }
        g = { x: e.clientX, y: e.clientY, mode: null, id: e.pointerId, ox: now ? now.m41 : 0, oy: now ? now.m42 : 0 };
        if (zoom.s > 1)
            g.base = { ...zoom };
        vel.reset();
        vel.add(e.clientX, e.clientY);
    });
    box.addEventListener('pointermove', (e) => {
        const p = touches.get(e.pointerId);
        const el = img();
        if (!p || !el)
            return;
        p.x = e.clientX;
        p.y = e.clientY;
        if (pinch && touches.size >= 2) {
            const [a, b] = [...touches.values()];
            const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
            const raw = pinch.s * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.d);
            const s = raw < 1 ? 1 - rubber(1 - raw, 1) : raw > ZOOM_MAX ? ZOOM_MAX + rubber(raw - ZOOM_MAX, ZOOM_MAX) : raw;
            const r = el.getBoundingClientRect();
            const cx = r.left + r.width / 2 - zoom.x, cy = r.top + r.height / 2 - zoom.y;
            zoom = { s, x: c.x - cx - s * pinch.u.x, y: c.y - cy - s * pinch.u.y };
            paint(el, zoom);
            return;
        }
        if (!g || e.pointerId !== g.id)
            return;
        const dx = e.clientX - g.x, dy = e.clientY - g.y;
        if (!g.mode) {
            if (Math.hypot(dx, dy) < SLOP)
                return;
            g.mode = zoom.s > 1 ? 'pan' : Math.abs(dx) > Math.abs(dy) ? 'page' : 'dismiss';
            g.x = e.clientX;
            g.y = e.clientY;
            return;
        }
        vel.add(e.clientX, e.clientY);
        if (g.mode === 'pan') {
            const b = bounds(el, zoom.s);
            const st = stage().getBoundingClientRect();
            const edge = (v, lim, dim) => (v > lim ? lim + rubber(v - lim, dim) : v < -lim ? -lim + rubber(v + lim, dim) : v);
            zoom = { s: zoom.s, x: edge(g.base.x + dx, b.x, st.width), y: edge(g.base.y + dy, b.y, st.height) };
            paint(el, zoom);
        }
        else if (g.mode === 'page') {
            const x = g.ox + swipeOffset(dx, stage().clientWidth, { atStart: at === 0, atEnd: at >= items.length - 1 });
            el.style.transform = `translateX(${x}px)`;
            g.last = x;
        }
        else {
            const y = g.oy + dy;
            el.style.transform = `translate(${g.ox + dx}px, ${y}px)`;
            g.last = y;
            setFade(1 - Math.abs(y) / (window.innerHeight / 2));
        }
    });
    function up(e) {
        if (!touches.delete(e.pointerId))
            return;
        const el = img();
        const cancelled = e.type !== 'pointerup';
        if (!el) {
            g = null;
            pinch = null;
            return;
        }
        if (pinch) {
            if (touches.size < 2) {
                pinch = null;
                animateTo(el, clampZoom(el, zoom));
            }
            if (touches.size === 1) {
                const [id, p] = [...touches.entries()][0];
                g = { x: p.x, y: p.y, mode: zoom.s > 1 ? 'pan' : null, id, ox: 0, oy: 0, base: { ...zoom } };
                vel.reset();
            }
            return;
        }
        if (touches.size)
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
                if (zoom.s > 1) {
                    animateTo(el, { s: 1, x: 0, y: 0 });
                    return;
                }
                const u = local(el, tap);
                animateTo(el, clampZoom(el, { s: DOUBLE_ZOOM, x: u.x * (1 - DOUBLE_ZOOM), y: u.y * (1 - DOUBLE_ZOOM) }));
                return;
            }
            lastTap = tap;
            return;
        }
        const v = cancelled ? { x: 0, y: 0 } : vel.velocity();
        if (was.mode === 'pan') {
            const inside = clampZoom(el, zoom);
            if (inside.x !== zoom.x || inside.y !== zoom.y || cancelled) {
                animateTo(el, inside, v);
                return;
            }
            stopGlide = glide(v.x, v.y, (sx, sy, gx, gy) => {
                const want = { x: zoom.x + sx, y: zoom.y + sy };
                const next = clampZoom(el, { s: zoom.s, ...want });
                const moved = next.x !== zoom.x || next.y !== zoom.y;
                zoom = next;
                paint(el, zoom);
                const hitX = Math.abs(gx) > BOUNCE && next.x !== want.x;
                const hitY = Math.abs(gy) > BOUNCE && next.y !== want.y;
                if (hitX || hitY) {
                    stopGlide = null;
                    animateTo(el, next, { x: hitX ? gx * 0.5 : 0, y: hitY ? gy * 0.5 : 0 });
                    return false;
                }
                return moved;
            });
            return;
        }
        if (was.mode === 'page') {
            const w = stage().clientWidth || window.innerWidth;
            const x = was.last || 0;
            const step = cancelled ? 0 : swipeStep(x, v.x, w, { atStart: at === 0, atEnd: at >= items.length - 1 });
            if (!step) {
                snapBack(el, { x: v.x, y: 0 });
                return;
            }
            const out = -step * w;
            const path = springKeyframes(x, out * 1.2, v.x, { response: 0.3 }).values;
            const gone = path.findIndex((p) => Math.abs(p) >= w);
            const frames = (gone > 0 ? path.slice(0, gone) : path).concat(out).map((p) => ({ transform: `translateX(${p}px)` }));
            el.style.transform = '';
            leave(el, frames, { duration: Math.max(60, Math.round((frames.length - 1) * 1000 / 60)), easing: 'linear', done: () => {
                    move(step);
                    const next = img();
                    if (!next || typeof next.animate !== 'function')
                        return;
                    if (motionCalm()) {
                        next.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 150, easing: 'ease-out' });
                        return;
                    }
                    const a = springAnimation([[step * w * 0.35, 0, 0], [0.4, 1, 0]], (tx, o) => ({ transform: `translateX(${tx}px)`, opacity: o }));
                    next.animate(a.keyframes, a);
                } });
            return;
        }
        const y = was.last || 0;
        if (!cancelled && (Math.abs(y + project(v.y)) > window.innerHeight / 4 || Math.abs(v.y) > FLICK)) {
            close();
            return;
        }
        snapBack(el, v);
        const fade = box.style.getPropertyValue('--lbx-fade') || '1';
        setFade(1);
        if (!motionCalm())
            box.animate([{ '--lbx-fade': fade }, { '--lbx-fade': 1 }], { duration: 180, easing: 'ease-out' });
    }
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', up);
    box.addEventListener('lostpointercapture', up);
    box.addEventListener('wheel', (e) => {
        const el = img();
        if (closing || !el || e.target.closest('.lbx-head'))
            return;
        e.preventDefault();
        el.getAnimations().forEach((a) => a.cancel());
        const s = Math.max(1, Math.min(ZOOM_MAX, zoom.s * Math.exp(-e.deltaY * 0.0015)));
        const p = local(el, { x: e.clientX, y: e.clientY });
        const u = { x: (p.x - zoom.x) / zoom.s, y: (p.y - zoom.y) / zoom.s };
        zoom = s === 1 ? { s: 1, x: 0, y: 0 } : clampZoom(el, { s, x: p.x - u.x * s, y: p.y - u.y * s });
        paint(el, zoom);
    }, { passive: false });
    box.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowRight') {
            e.preventDefault();
            move(1);
        }
        if (e.key === 'ArrowLeft') {
            e.preventDefault();
            move(-1);
        }
    });
    paintBox();
    release = openLayer({ root: box, modal: true, kind: 'lightbox', close, initial: box.querySelector('[data-lbx-close]') });
    animateOpen();
    return close;
}
