import { motionCalm, panelSpring, leave, stay, halt, isLeaving } from './motion.js';
export function viewerSubject({ mode = 'doc', doc = null, oiId = null, cat = null } = {}) {
    if (mode === 'photo')
        return `photo:${oiId ?? ''}|${cat ?? ''}`;
    const d = doc ? `${doc.scope}|${doc.id}` : '';
    return `${mode}:${d}`;
}
export function subjectChanged(was, now) {
    return !!was && !!now && was !== now;
}
export function contentPath(width, caught = null) {
    const w = Math.max(0, Math.round(width || 0));
    const from = Number.isFinite(caught) ? caught : 0;
    return { enterFrom: -w, leaveFrom: from, leaveTo: w };
}
function shiftOf(el) {
    const t = getComputedStyle(el).transform;
    if (!t || t === 'none')
        return 0;
    if (typeof DOMMatrixReadOnly === 'function')
        return new DOMMatrixReadOnly(t).m41 || 0;
    const m = /matrix\(([^)]+)\)/.exec(t);
    return m ? Number(m[1].split(',')[4]) || 0 : 0;
}
const isChrome = (el) => el.classList.contains('vhead') || el.classList.contains('vtabs')
    || el.hasAttribute('data-vsb') || el.hasAttribute('data-vleave');
const isContent = (el) => !isChrome(el);
const runs = new WeakMap();
export function takeContent(viewer) {
    if (!viewer || motionCalm())
        return null;
    const box = viewer.getBoundingClientRect();
    const nodes = [...viewer.children].filter(isContent);
    if (!nodes.length || !box.width)
        return null;
    const first = nodes[0].getBoundingClientRect();
    const caught = shiftOf(nodes[0]);
    const cs = getComputedStyle(viewer);
    const bl = parseFloat(cs.borderLeftWidth) || 0, bt = parseFloat(cs.borderTopWidth) || 0;
    const run = runs.get(viewer);
    if (run)
        finish(viewer, run);
    return {
        nodes,
        caught,
        left: first.left - box.left - bl - caught,
        top: first.top - box.top - bt,
        width: box.width - bl * 2,
        height: box.bottom - first.top - bt,
    };
}
export function glideContent(viewer, carry) {
    if (!viewer || !carry || motionCalm() || typeof viewer.animate !== 'function')
        return null;
    const incoming = [...viewer.children].filter(isContent);
    if (!incoming.length)
        return null;
    const { enterFrom, leaveFrom, leaveTo } = contentPath(carry.width, carry.caught);
    const vb = viewer.getBoundingClientRect();
    const bt = parseFloat(getComputedStyle(viewer).borderTopWidth) || 0;
    const cut = Math.round(incoming[0].getBoundingClientRect().top - vb.top - bt - carry.top);
    const layer = document.createElement('div');
    layer.setAttribute('data-vleave', '');
    layer.setAttribute('aria-hidden', 'true');
    Object.assign(layer.style, {
        position: 'absolute', left: `${carry.left}px`, top: `${carry.top}px`,
        width: `${carry.width}px`, height: `${carry.height}px`,
        display: 'flex', flexDirection: 'column', pointerEvents: 'none', zIndex: '0',
    });
    if (cut > 0)
        layer.style.clipPath = `inset(${cut}px 0px 0px 0px)`;
    carry.nodes.forEach((n) => { n.style.transform = ''; layer.appendChild(n); });
    viewer.appendChild(layer);
    const unclip = holdClip(viewer);
    const timing = { ...panelSpring(), fill: 'backwards' };
    const shift = (x) => ({ transform: `translateX(${x}px)` });
    const anims = [
        ...incoming.map((n) => n.animate([shift(enterFrom), shift(0)], timing)),
        layer.animate([shift(leaveFrom), shift(leaveTo)], { ...timing, fill: 'forwards' }),
    ];
    markBusy(viewer, timing.duration);
    const run = { anims, layer, unclip, timer: 0, timing, keys: [shift(enterFrom), shift(0)], layerKeys: [shift(leaveFrom), shift(leaveTo)] };
    runs.set(viewer, run);
    run.timer = setTimeout(() => finish(viewer, run), timing.duration + 50);
    return run;
}
function finish(viewer, run) {
    if (runs.get(viewer) !== run)
        return;
    runs.delete(viewer);
    clearTimeout(run.timer);
    run.anims.forEach((a) => a.cancel());
    run.layer.remove();
    run.unclip();
}
export function continueContent(was, next) {
    const run = was && runs.get(was);
    if (!run || !next || was === next)
        return false;
    runs.delete(was);
    clearTimeout(run.timer);
    const at = Number(run.anims[0].currentTime) || 0;
    run.anims.forEach((a) => a.cancel());
    run.unclip();
    const incoming = [...next.children].filter(isContent);
    const left = Math.max(0, run.timing.duration - at);
    if (!incoming.length || !left || motionCalm()) {
        run.layer.remove();
        return false;
    }
    next.appendChild(run.layer);
    const anims = incoming.map((n) => n.animate(run.keys, run.timing));
    const out = run.layer.animate(run.layerKeys, { ...run.timing, fill: 'forwards' });
    [...anims, out].forEach((a) => { a.currentTime = at; });
    const moved = { ...run, anims: [...anims, out], unclip: holdClip(next), timer: 0 };
    runs.set(next, moved);
    moved.timer = setTimeout(() => finish(next, moved), left + 50);
    return true;
}
export function decodeOffFrame(root) {
    if (!root)
        return;
    root.querySelectorAll('img').forEach((img) => { img.decoding = 'async'; });
}
const busy = new WeakMap();
export function markBusy(viewer, ms) {
    if (!viewer || !(ms > 0))
        return;
    const b = busy.get(viewer) || { until: 0, fns: new Map(), timer: 0 };
    b.until = Math.max(b.until, now() + ms);
    busy.set(viewer, b);
    if (b.fns.size)
        arm(viewer, b);
}
export function moveBusy(was, next) {
    const b = was && busy.get(was);
    if (!b || !next || was === next)
        return false;
    busy.delete(was);
    clearTimeout(b.timer);
    const moved = busy.get(next) || { until: 0, fns: new Map(), timer: 0 };
    moved.until = Math.max(moved.until, b.until);
    b.fns.forEach((fn, key) => { if (!moved.fns.has(key))
        moved.fns.set(key, fn); });
    busy.set(next, moved);
    if (moved.fns.size)
        arm(next, moved);
    return true;
}
export function busyLeft(viewer, at = now()) {
    const b = viewer && busy.get(viewer);
    return b ? Math.max(0, b.until - at) : 0;
}
export function afterMotion(viewer, fn, key = 'fn') {
    if (!busyLeft(viewer)) {
        fn();
        return;
    }
    const b = busy.get(viewer);
    b.fns.delete(key);
    b.fns.set(key, fn);
    arm(viewer, b);
}
export function whenStill(viewerOf, fn, key = 'fn') {
    queueMicrotask(() => afterMotion(viewerOf(), fn, key));
}
function arm(viewer, b) {
    clearTimeout(b.timer);
    b.timer = setTimeout(() => {
        if (busyLeft(viewer) > 0) {
            arm(viewer, b);
            return;
        }
        busy.delete(viewer);
        const fns = [...b.fns.values()];
        b.fns.clear();
        fns.forEach((fn) => { if (viewer.isConnected)
            fn(); });
    }, busyLeft(viewer) + 16);
}
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const clips = new WeakMap();
export function holdClip(el) {
    if (!el)
        return () => { };
    const c = clips.get(el) || { n: 0, prev: el.style.overflow };
    if (!c.n)
        c.prev = el.style.overflow;
    c.n++;
    clips.set(el, c);
    el.style.overflow = 'clip';
    let done = false;
    return () => {
        if (done)
            return;
        done = true;
        c.n--;
        if (!c.n) {
            el.style.overflow = c.prev;
            clips.delete(el);
        }
    };
}
const sbRuns = new WeakMap();
const sbOut = new WeakMap();
export function sidebarOffset(sidebarRect, viewerRect) {
    return -(Math.max(0, sidebarRect.right - viewerRect.left) + 16);
}
const offsetIn = (el, viewer) => sidebarOffset(el.getBoundingClientRect(), viewer.getBoundingClientRect());
const nowX = (el) => shiftOf(el);
export function sidebarIn(viewer, el) {
    if (!viewer || !el)
        return null;
    el.removeAttribute('data-vsb-leaving');
    if (stay(el)) {
        const out = sbOut.get(el);
        sbOut.delete(el);
        if (out)
            setTimeout(out, panelSpring().duration + 50);
        return null;
    }
    if (motionCalm() || typeof el.animate !== 'function')
        return null;
    const timing = panelSpring();
    const unclip = holdClip(viewer);
    const anim = el.animate([{ transform: `translateX(${offsetIn(el, viewer)}px)` }, { transform: 'none' }], timing);
    const run = { anim, unclip };
    sbRuns.set(el, run);
    setTimeout(() => { if (sbRuns.get(el) === run)
        sbRuns.delete(el); unclip(); }, timing.duration + 50);
    return anim;
}
export function sidebarOut(viewer, el) {
    if (!el)
        return;
    if (isLeaving(el))
        return;
    el.setAttribute('data-vsb-leaving', '');
    const run = sbRuns.get(el);
    const from = run ? nowX(el) : 0;
    if (run) {
        sbRuns.delete(el);
        run.anim.cancel();
        run.unclip();
    }
    halt(el);
    const unclip = viewer ? holdClip(viewer) : () => { };
    sbOut.set(el, unclip);
    const off = viewer ? offsetIn(el, viewer) : -300;
    leave(el, [{ transform: `translateX(${from}px)` }, { transform: `translateX(${off}px)` }], {
        ...panelSpring(),
        done: () => { sbOut.delete(el); unclip(); el.remove(); },
    });
}
