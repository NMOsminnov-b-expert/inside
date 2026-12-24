import { halt, leave, stay, motionCalm } from './motion.js';
import { SLOP, project, releaseDamping, rubber, springAnimation, springEasing, tracker } from './gesture.js';
const FLICK = 1000;
function shownOffset(el) {
    const m = getComputedStyle(el).transform;
    return m && m !== 'none' && typeof DOMMatrix === 'function' ? new DOMMatrix(m).m42 : 0;
}
function scrollerOf(target, sheet) {
    for (let el = target; el; el = el.parentElement) {
        const oy = getComputedStyle(el).overflowY;
        if ((oy === 'auto' || oy === 'scroll') && el.scrollHeight > el.clientHeight)
            return el;
        if (el === sheet)
            break;
    }
    return null;
}
export function sheetStay(sheet, back) {
    stay(sheet);
    stay(back);
    back.classList.remove('is-leaving');
}
export function sheetLeave(sheet, back, done) {
    back.classList.add('is-leaving');
    leave(sheet, [{ transform: `translateY(${shownOffset(sheet)}px)` }, { transform: 'translateY(100%)' }]);
    leave(back, [{ opacity: getComputedStyle(back).opacity }, { opacity: 0 }], { done });
}
export function bindSheetDrag({ sheet, back, head = '.msheet-heading', onDismiss, onReopen, onGone }) {
    let drag = null;
    let settling = [];
    const onTouch = (e) => {
        const d = drag;
        if (!d)
            return;
        const p = e.touches[0];
        const dy = p ? p.clientY - d.y : 0, dx = p ? p.clientX - d.x : 0;
        if (d.live || (dy > 0 && dy > Math.abs(dx)))
            e.preventDefault();
    };
    const place = (offset) => {
        sheet.style.transform = offset ? `translateY(${offset}px)` : '';
        const h = sheet.offsetHeight || 1;
        back.style.opacity = String(Math.max(0, Math.min(1, 1 - offset / h)));
    };
    const grab = (e) => {
        if (e.button > 0)
            return;
        const onHead = !!e.target.closest(head);
        const scroller = onHead ? null : scrollerOf(e.target, sheet);
        if (scroller && scroller.scrollTop > 0)
            return;
        const base = shownOffset(sheet);
        const fade = getComputedStyle(back).opacity;
        settling.forEach((a) => a.cancel());
        settling = [];
        const wasLeaving = halt(sheet);
        halt(back);
        sheet.style.animation = 'none';
        back.style.animation = 'none';
        sheet.style.transform = base ? `translateY(${base}px)` : '';
        back.style.opacity = fade;
        if (wasLeaving) {
            back.classList.remove('is-leaving');
            onReopen?.();
        }
        drag = { id: e.pointerId, x: e.clientX, y: e.clientY, base, head: onHead, live: false, offset: base, vel: tracker() };
        drag.vel.add(e.clientX, e.clientY);
        if (base > 0) {
            drag.live = true;
            sheet.setPointerCapture?.(e.pointerId);
        }
    };
    const follow = (e) => {
        const d = drag;
        if (!d || e.pointerId !== d.id)
            return;
        const dx = e.clientX - d.x, dy = e.clientY - d.y;
        if (!d.live) {
            if (Math.hypot(dx, dy) < SLOP)
                return;
            if (Math.abs(dx) > Math.abs(dy) || (!d.head && dy < 0)) {
                drag = null;
                return;
            }
            d.live = true;
            d.lag = dy;
            sheet.setPointerCapture?.(e.pointerId);
        }
        d.vel.add(e.clientX, e.clientY);
        if (d.lag) {
            d.lag *= 0.6;
            if (Math.abs(d.lag) < 0.5)
                d.lag = 0;
        }
        const raw = d.base + (e.clientY - d.y) - (d.lag || 0);
        d.offset = raw < 0 ? rubber(raw, sheet.offsetHeight) : raw;
        place(d.offset);
    };
    const springBack = (from, v = 0) => {
        place(0);
        if ((!from && !v) || motionCalm())
            return;
        const h = sheet.offsetHeight || 1;
        const a = springAnimation([[from, 0, v]], (y) => ({ transform: `translateY(${y}px)` }), { damping: releaseDamping(v), response: 0.4 });
        const fades = a.keyframes.map((k) => ({ opacity: Math.max(0, Math.min(1, 1 - parseFloat(k.transform.slice(11)) / h)) }));
        settling = [sheet.animate(a.keyframes, a), back.animate(fades, a)];
    };
    const letGo = (e) => {
        const d = drag;
        if (!d || e.pointerId !== d.id)
            return;
        if (e.type === 'lostpointercapture' && e.target !== sheet && sheet.hasPointerCapture?.(e.pointerId))
            return;
        drag = null;
        if (!d.live)
            return;
        if (sheet.hasPointerCapture?.(e.pointerId))
            sheet.releasePointerCapture(e.pointerId);
        const v = e.type === 'pointerup' ? d.vel.velocity().y : 0;
        const h = sheet.offsetHeight || 1;
        const away = d.offset > 0 && (d.offset + project(v) > h / 2 || v > FLICK);
        if (!away) {
            springBack(d.offset, v);
            return;
        }
        const fade = back.style.opacity || '1';
        const exit = springEasing(d.offset, h, Math.max(v, 0));
        sheet.style.transform = '';
        back.style.opacity = '';
        back.classList.add('is-leaving');
        leave(sheet, [{ transform: `translateY(${d.offset}px)` }, { transform: 'translateY(100%)' }], exit);
        leave(back, [{ opacity: fade }, { opacity: 0 }], { ...exit, done: onGone });
        onDismiss();
    };
    const events = [['pointerdown', grab], ['pointermove', follow], ['pointerup', letGo],
        ['pointercancel', letGo], ['lostpointercapture', letGo]];
    events.forEach(([type, fn]) => sheet.addEventListener(type, fn));
    sheet.addEventListener('touchmove', onTouch, { passive: false });
    return () => {
        events.forEach(([type, fn]) => sheet.removeEventListener(type, fn));
        sheet.removeEventListener('touchmove', onTouch);
    };
}
