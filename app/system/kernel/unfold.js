import { measure, glideFrom, panelSpring, motionCalm, atOld, groundOf, sheetSpring, exitDuration } from './motion.js';
import { topLayer, isAutoId } from './layers.js';
import { skinSelects } from './selectSkin.js';
let installed = false;
export function installUnfold(root = document.body) {
    if (installed || typeof MutationObserver === 'undefined')
        return;
    installed = true;
    const observer = new MutationObserver((records) => {
        const first = new Map();
        for (const r of records) {
            const el = r.target;
            if (!first.has(el) && el.matches && el.matches(RAILS))
                first.set(el, r);
        }
        first.forEach((r, el) => {
            const was = /(^|\s)closed(\s|$)/.test(r.oldValue || '');
            const now = el.classList.contains('closed');
            if (was !== now && el.isConnected)
                sweepRail(el, !now, r);
        });
        observer.takeRecords();
    });
    observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    root.addEventListener('click', (e) => {
        const t = e.target instanceof Element && e.target.closest(REBUILDS);
        if (t)
            snapRebuild(t);
    }, true);
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || e.defaultPrevented || topLayer())
            return;
        if (e.target instanceof Element && e.target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])'))
            return;
        const wrap = [...document.querySelectorAll('.reg-facets-wrap:not(.closed)')]
            .find((w) => w.offsetParent && getComputedStyle(w).position !== 'fixed');
        if (!wrap)
            return;
        let tab = null;
        for (let s = wrap.previousElementSibling; s && !tab; s = s.previousElementSibling) {
            tab = s.matches('.reg-facets-tab') ? s : s.querySelector('.reg-facets-tab');
        }
        if (!tab)
            return;
        e.preventDefault();
        tab.click();
        tab.focus({ preventScroll: true });
    });
}
const RAILS = '.reg-facets-wrap, .dd-reg-wrap';
const sweeps = new WeakMap();
const ARROW = '.reg-facets-tab-arrow';
function sweepRail(wrap, open, r) {
    const panel = wrap.firstElementChild;
    const row = wrap.parentElement;
    if (!panel || !row || typeof panel.animate !== 'function')
        return;
    if (getComputedStyle(wrap).position === 'fixed' || wrap.style.display === 'flex') {
        sheetRail(wrap, panel, open);
        return;
    }
    if (motionCalm())
        return;
    if (wrap.matches('.reg-facets-wrap'))
        return;
    const prev = sweeps.get(wrap);
    const caught = prev ? new DOMMatrixReadOnly(getComputedStyle(panel).transform).m41 : null;
    const followers = [];
    for (let s = wrap.nextElementSibling; s; s = s.nextElementSibling)
        followers.push(s);
    let snap = null, wasW = 0;
    atOld(wrap, r, () => { snap = measure(followers); wasW = wrap.getBoundingClientRect().width; });
    if (prev)
        endSweep(wrap, prev);
    const nowW = wrap.getBoundingClientRect().width;
    if (Math.abs(nowW - wasW) < 1)
        return;
    const width = Math.max(nowW, wasW);
    const tabs = [];
    for (let s = wrap.previousElementSibling; s; s = s.previousElementSibling)
        tabs.push(s);
    const rw = row.getBoundingClientRect();
    const left = wrap.getBoundingClientRect().left;
    const far = -(left + width - rw.left);
    const from = caught != null && Number.isFinite(caught) ? caught : open ? far : 0;
    const to = open ? 0 : far;
    const run = { anims: [], timer: 0, tabs, row, panel };
    panel.style.width = `${width}px`;
    wrap.style.setProperty('overflow', 'visible', 'important');
    wrap.style.minWidth = '0';
    wrap.style.position = 'relative';
    wrap.style.zIndex = '1';
    tabs.forEach((t) => { if (getComputedStyle(t).position === 'static')
        t.style.position = 'relative'; t.style.zIndex = '2'; });
    row.style.overflowX = 'clip';
    const spring = { ...panelSpring(), fill: 'forwards' };
    const shift = (x) => ({ transform: `translateX(${x}px)` });
    run.anims.push(panel.animate([shift(from), shift(to)], spring));
    const arrow = tabs.map((t) => t.querySelector(ARROW)).find(Boolean);
    if (arrow && far) {
        const turn = (x) => ({ transform: `rotate(${180 * (x / far)}deg)` });
        run.anims.push(arrow.animate([turn(from), turn(to)], spring));
    }
    glideFrom(snap);
    sweeps.set(wrap, run);
    run.timer = setTimeout(() => { if (sweeps.get(wrap) === run)
        endSweep(wrap, run); }, spring.duration + 50);
}
const sheets = new WeakMap();
function sheetRail(wrap, panel, open) {
    const prev = sheets.get(wrap);
    const calm = motionCalm();
    const y = prev ? new DOMMatrixReadOnly(getComputedStyle(panel).transform).m42 : null;
    const fade = prev ? parseFloat(getComputedStyle(wrap).opacity) : null;
    if (prev) {
        clearTimeout(prev.timer);
        prev.anims.forEach((a) => a.cancel());
    }
    panel.style.animation = 'none';
    const h = panel.getBoundingClientRect().height || window.innerHeight;
    const from = {
        y: Number.isFinite(y) ? y : open ? h : 0,
        o: Number.isFinite(fade) ? fade : open ? 0 : 1,
    };
    if (open)
        wrap.style.removeProperty('display');
    else
        wrap.style.display = 'flex';
    const timing = open
        ? sheetSpring()
        : { duration: exitDuration(), easing: getComputedStyle(document.documentElement).getPropertyValue('--ease-exit').trim() || 'ease-in' };
    const opts = { ...timing, fill: 'forwards' };
    const anims = [wrap.animate([{ opacity: from.o }, { opacity: open ? 1 : 0 }], opts)];
    if (!calm)
        anims.push(panel.animate([{ transform: `translateY(${from.y}px)` }, { transform: open ? 'none' : 'translateY(100%)' }], opts));
    else if (prev)
        panel.style.transform = '';
    const run = { anims, timer: 0 };
    sheets.set(wrap, run);
    run.timer = setTimeout(() => {
        if (sheets.get(wrap) !== run)
            return;
        sheets.delete(wrap);
        anims.forEach((a) => a.cancel());
        if (!open)
            wrap.style.removeProperty('display');
    }, timing.duration + 50);
}
function endSweep(wrap, run) {
    sweeps.delete(wrap);
    clearTimeout(run.timer);
    run.anims.forEach((a) => a.cancel());
    run.panel.style.removeProperty('width');
    ['overflow', 'min-width', 'position', 'z-index'].forEach((p) => wrap.style.removeProperty(p));
    run.tabs.forEach((t) => { t.style.removeProperty('position'); t.style.removeProperty('z-index'); });
    run.row.style.removeProperty('overflow-x');
}
const REBUILDS = [
    '[data-facet-more]',
    '[data-ipick-toggle]',
    '[data-target-toggle]',
    '[data-vrail-toggle]',
    '[data-vsb-toggle]', '[data-vsb-close]',
    '[data-vsb-tree]',
].join(',');
const TURNS = '.chev, .ipick-chev, .reg-facets-tab-arrow';
const KEY_LIMIT = 6000;
const FADE_LIMIT = 60;
const LIFT = '0 -8px';
const fading = new WeakSet();
let pending = null;
function walkKeys(root, fn) {
    let left = KEY_LIMIT;
    const seen = new Map();
    const visit = (parent, base, inRow) => {
        const counts = new Map();
        for (let n = parent.firstElementChild; n && left > 0; n = n.nextElementSibling) {
            if (n.hasAttribute('data-no-glide'))
                continue;
            const sig = `${n.tagName}.${n.classList[0] || ''}`;
            const i = counts.get(sig) || 0;
            counts.set(sig, i + 1);
            const row = n.getAttribute('data-glide-key');
            let key = row != null ? `[row=${row}]` : (!inRow && anchorOf(n)) || `${base}/${sig}:${i}`;
            const dup = seen.get(key) || 0;
            seen.set(key, dup + 1);
            if (dup)
                key += `~${dup}`;
            left--;
            fn(n, key);
            if (!(n instanceof SVGElement))
                visit(n, key, inRow || row != null);
        }
    };
    visit(root, '', false);
}
const NOT_ANCHORS = new Set(['data-no-glide', 'data-relayout']);
function anchorOf(n) {
    if (n.id && !isAutoId(n.id))
        return `#${n.id}`;
    for (const a of n.attributes)
        if (a.name.startsWith('data-') && !NOT_ANCHORS.has(a.name))
            return `[${a.name}=${a.value}]`;
    return '';
}
function snapshot(root) {
    const items = new Map();
    walkKeys(root, (el, key) => {
        const rect = el.getBoundingClientRect();
        const seen = rect.width || rect.height;
        items.set(key, {
            el, rect,
            show: seen ? getComputedStyle(el).display : 'none',
            turn: seen && el.matches(TURNS) ? getComputedStyle(el).transform : null,
            live: fading.has(el) ? parseFloat(getComputedStyle(el).opacity) : null,
        });
    });
    const keys = new Map();
    items.forEach((v, k) => keys.set(v.el, k));
    return { root, items, keys };
}
export function relayout(trigger, change) {
    const root = trigger && trigger.isConnected ? trigger.closest('#content') || document.body : null;
    const snap = root && !motionCalm() ? snapshot(root) : null;
    const out = change();
    if (!snap)
        return out;
    if (out && typeof out.then === 'function') {
        return out.then((v) => { play(snap); return v; }, (e) => { throw e; });
    }
    play(snap);
    return out;
}
function snapRebuild(trigger) {
    if (motionCalm())
        return;
    const snap = snapshot(trigger.closest('#content') || document.body);
    const { root } = snap;
    if (pending)
        pending.stop();
    const observer = new MutationObserver(() => { stop(); play(snap); });
    const timer = setTimeout(() => stop(), 1000);
    const stop = () => { observer.disconnect(); clearTimeout(timer); if (pending === snap)
        pending = null; };
    snap.stop = stop;
    pending = snap;
    observer.observe(root, { subtree: true, childList: true });
}
function play(snap) {
    const { root, items, keys } = snap;
    if (!root.isConnected || motionCalm())
        return;
    skinSelects(root);
    const now = new Map();
    walkKeys(root, (el, key) => now.set(key, el));
    const stayed = new Set();
    now.forEach((el, key) => { const was = items.get(key); if (was && (was.rect.width || was.rect.height))
        stayed.add(el); });
    if (typeof CSSAnimation !== 'undefined') {
        document.getAnimations().forEach((a) => {
            if (a instanceof CSSAnimation && a.animationName === 'accIn' && stayed.has(a.effect?.target)
                && a.effect.getTiming().iterations !== Infinity)
                a.cancel();
        });
    }
    const vw = window.innerWidth, vh = window.innerHeight;
    const onScreen = (r) => (r.width || r.height) && r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
    const rects = new Map();
    const born = [];
    const turns = [];
    const shown = new Set();
    now.forEach((el, key) => {
        const was = items.get(key);
        const rect = el.getBoundingClientRect();
        if (rect.width || rect.height)
            shown.add(key);
        if (!was || !(was.rect.width || was.rect.height)) {
            if (onScreen(rect) && !born.some((b) => b.contains(el)))
                born.push(el);
            if (!was)
                return;
        }
        rects.set(el, was.rect);
        if (was.turn != null)
            turns.push([el, was.turn]);
    });
    const gone = [];
    const goneEls = new Set();
    items.forEach((was, key) => {
        if (shown.has(key) || !onScreen(was.rect))
            return;
        let p = was.el.parentElement;
        while (p && !goneEls.has(p))
            p = p.parentElement;
        goneEls.add(was.el);
        if (!p)
            gone.push([key, was]);
    });
    glideFrom({ roots: [root], rects }, { clip: [root.closest('#content') || root] });
    const spring = { ...panelSpring(), fill: 'forwards' };
    turns.forEach(([el, from]) => {
        const to = getComputedStyle(el).transform;
        if (to !== from)
            el.animate([{ transform: from }, { transform: to }], panelSpring());
    });
    born.slice(0, FADE_LIMIT).forEach((el) => {
        fading.add(el);
        const full = getComputedStyle(el).opacity;
        const a = el.animate([{ opacity: 0, translate: LIFT }, { opacity: full, translate: '0 0' }], spring);
        setTimeout(() => { fading.delete(el); a.cancel(); }, spring.duration + 50);
    });
    gone.slice(0, FADE_LIMIT).forEach(([key, was]) => ghost(key, was, keys, now, spring));
}
function ghost(key, was, keys, now, spring) {
    let host = null;
    for (let p = was.el.parentElement; p && !host; p = p.parentElement) {
        const k = keys.get(p);
        if (k && now.has(k))
            host = now.get(k);
    }
    if (!host || !host.isConnected)
        return;
    const el = was.el;
    if (el.isConnected)
        return;
    el.setAttribute('data-no-glide', '');
    el.setAttribute('aria-hidden', 'true');
    el.inert = true;
    const s = el.style;
    s.setProperty('display', was.show && was.show !== 'none' ? was.show : 'block', 'important');
    s.setProperty('position', 'absolute', 'important');
    s.margin = '0';
    s.boxSizing = 'border-box';
    s.width = `${was.rect.width}px`;
    s.height = `${was.rect.height}px`;
    s.pointerEvents = 'none';
    s.zIndex = '0';
    host.appendChild(el);
    const op = el.offsetParent;
    if (!op) {
        el.remove();
        return;
    }
    const o = op.getBoundingClientRect();
    const cs = getComputedStyle(op);
    s.top = `${was.rect.top - o.top - (parseFloat(cs.borderTopWidth) || 0) + op.scrollTop}px`;
    s.left = `${was.rect.left - o.left - (parseFloat(cs.borderLeftWidth) || 0) + op.scrollLeft}px`;
    const ground = groundOf(host);
    if (ground && getComputedStyle(el).backgroundColor.match(/rgba\([^)]*,\s*0\)$|transparent/))
        s.background = ground;
    fading.add(el);
    const a = el.animate([{ opacity: was.live != null ? was.live : 1, translate: '0 0' }, { opacity: 0, translate: LIFT }], spring);
    setTimeout(() => { fading.delete(el); a.cancel(); el.remove(); }, spring.duration + 50);
}
