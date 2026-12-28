import { releaseModal } from './layers.js';
const calm = typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: true };
const motions = new WeakMap();
function token(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
}
export function timeMs(value, fallback) {
    const v = String(value || '').trim();
    const n = parseFloat(v);
    if (!Number.isFinite(n))
        return fallback;
    return /ms$/i.test(v) ? n : /s$/i.test(v) ? n * 1000 : n;
}
export function exitDuration() {
    return timeMs(token('--dur-exit', '140ms'), 140);
}
function fadeOf(keyframes, entering) {
    const own = keyframes.every((k) => k.opacity != null);
    return own
        ? keyframes.map((k) => ({ opacity: k.opacity }))
        : entering ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 1 }, { opacity: 0 }];
}
function calmTiming() {
    return { duration: timeMs(token('--dur-calm', token('--dur-base', '200ms')), 200), easing: 'ease-out' };
}
function presented(el, frame) {
    const cs = getComputedStyle(el);
    const at = {};
    for (const key of Object.keys(frame)) {
        if (key === 'offset' || key === 'easing' || key === 'composite')
            continue;
        const v = cs[key];
        if (v !== undefined && v !== '')
            at[key] = v;
    }
    return at;
}
export function leave(el, keyframes, { duration = exitDuration(), easing = token('--ease-exit', 'ease-in'), done } = {}) {
    if (!el)
        return null;
    const m = motions.get(el);
    if (m) {
        if (m.out)
            return m.anim;
        if (!m.entry) {
            m.out = true;
            m.done = done;
            m.anim.reverse();
            arm(el, m);
            return m.anim;
        }
        const to = keyframes[keyframes.length - 1];
        keyframes = [presented(el, to), to];
        motions.delete(el);
        m.anim.cancel();
    }
    if (typeof el.animate !== 'function') {
        done?.();
        return null;
    }
    if (calm.matches) {
        const c = calmTiming();
        duration = Math.min(duration, c.duration);
        easing = c.easing;
    }
    const frames = calm.matches ? fadeOf(keyframes, false) : keyframes;
    const anim = el.animate(frames, { duration, easing, fill: 'forwards' });
    const motion = { anim, done, out: true, entry: false, seq: 0 };
    motions.set(el, motion);
    anim.onfinish = () => settle(el, motion, motion.seq);
    arm(el, motion);
    return anim;
}
export function enter(el, keyframes, { duration, easing } = {}) {
    if (!el)
        return null;
    const m = motions.get(el);
    if (m) {
        if (m.out)
            stay(el);
        return m.anim;
    }
    if (typeof el.animate !== 'function')
        return null;
    const spring = panelSpring();
    const timing = calm.matches ? calmTiming() : { duration: duration ?? spring.duration, easing: easing ?? spring.easing };
    const anim = el.animate(calm.matches ? fadeOf(keyframes, true) : keyframes, { ...timing, fill: 'backwards' });
    const motion = { anim, done: undefined, out: false, entry: true, seq: 0 };
    motions.set(el, motion);
    anim.onfinish = () => settle(el, motion, motion.seq);
    arm(el, motion);
    return anim;
}
export function sheetSpring() {
    return {
        easing: token('--spring-sheet', 'ease-out'),
        duration: timeMs(token('--dur-spring-sheet', '410ms'), 410),
    };
}
const SHEET_IN = [{ transform: 'translateY(100%)' }, { transform: 'none' }];
const FADE_IN = [{ opacity: 0 }, { opacity: 1 }];
export function sheetEnter(sheet, back) {
    sheet.style.animation = 'none';
    back.style.animation = 'none';
    const o = sheetSpring();
    enter(sheet, SHEET_IN, o);
    enter(back, FADE_IN, o);
}
export function stay(el) {
    const m = el && motions.get(el);
    if (!m || !m.out)
        return false;
    m.out = false;
    m.anim.reverse();
    arm(el, m);
    return true;
}
export function halt(el) {
    const m = el && motions.get(el);
    if (!m)
        return false;
    motions.delete(el);
    m.anim.cancel();
    return m.out;
}
export function isLeaving(el) {
    const m = el && motions.get(el);
    return !!(m && m.out);
}
function arm(el, m) {
    const seq = ++m.seq;
    const total = Number(m.anim.effect.getTiming().duration) || 0;
    const at = Number(m.anim.currentTime) || 0;
    const left = (m.anim.playbackRate ?? 1) < 0 ? at : total - at;
    setTimeout(() => settle(el, m, seq), Math.max(0, left) + 50);
}
function settle(el, m, seq) {
    if (motions.get(el) !== m || (seq !== m.seq && m.anim.playState !== 'finished'))
        return;
    motions.delete(el);
    if (m.out)
        m.done?.();
    m.anim.cancel();
}
function sheetLike() {
    return typeof window.matchMedia === 'function' && window.matchMedia('(max-width:767px)').matches;
}
const CARD_IN = [{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }];
export function openModal(back) {
    if (!back)
        return;
    const box = back.querySelector('.modal');
    const sheet = sheetLike();
    const o = sheet ? sheetSpring() : panelSpring();
    enter(back, FADE_IN, o);
    if (box)
        enter(box, sheet ? SHEET_IN : CARD_IN, o);
}
export function closeModal(back) {
    if (!back || isLeaving(back))
        return;
    back.classList.add('is-leaving');
    releaseModal(back);
    const box = back.querySelector('.modal');
    if (box) {
        leave(box, sheetLike()
            ? [{ transform: 'none' }, { transform: 'translateY(100%)' }]
            : [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(6px)' }]);
    }
    leave(back, [{ opacity: 1 }, { opacity: 0 }], { done: () => back.remove() });
}
function originAtToggle(dd, menu) {
    const btn = dd.querySelector(':scope > button, :scope > [data-dd-toggle]') || dd.firstElementChild;
    if (!btn || btn === menu)
        return;
    const b = btn.getBoundingClientRect();
    const m = menu.getBoundingClientRect();
    if (!m.width)
        return;
    const x = Math.max(0, Math.min(m.width, b.left + b.width / 2 - m.left));
    menu.style.transformOrigin = `${Math.round(x)}px ${Math.round(b.top + b.height / 2 - m.top)}px`;
}
const MENU_IN = [{ opacity: 0, transform: 'translateY(-4px) scale(.98)' }, { opacity: 1, transform: 'none' }];
const MENU_OUT = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-4px) scale(.98)' }];
const BODY_OUT = [{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-4px)' }];
function toggled(el, r) {
    const isMenu = el.classList.contains('dd');
    const kind = isMenu ? null : foldKind(el);
    const open = isMenu ? el.classList.contains('open') : foldOpen(el, kind);
    const wasOpen = isMenu ? /(^|\s)open(\s|$)/.test(r.oldValue || '') : foldOpen(el, kind, r);
    if (open === wasOpen)
        return;
    const isAcc = el.classList.contains('acc');
    if (!isMenu && !isAcc && !pendingFold.has(el))
        atOld(el, r, () => snapFold(el));
    if (!isMenu && fold(el, open))
        return;
    if (!isMenu && el.hasAttribute('data-acc-grow')) {
        growAcc(el, open);
        return;
    }
    const part = el.querySelector(isMenu ? ':scope > .dd-menu' : ':scope > .acc-body');
    if (!part || (!isMenu && !isAcc))
        return;
    const hold = isMenu ? 'dd-leaving' : 'acc-leaving';
    const grow = isMenu && part.querySelector(':scope > .colp');
    if (open) {
        if (stay(part))
            el.classList.remove(hold);
        if (grow) {
            growPlate(el, part);
            return;
        }
        if (isMenu) {
            originAtToggle(el, part);
            enter(part, MENU_IN);
        }
        return;
    }
    el.classList.add(hold);
    if (grow) {
        leave(part, [{ clipPath: plateClip(part, true), opacity: 1 }, { clipPath: plateClip(part, false), opacity: 0 }], { duration: 260, easing: 'cubic-bezier(.5,0,.75,0)', done: () => el.classList.remove(hold) });
        return;
    }
    leave(part, isMenu ? MENU_OUT : BODY_OUT, { done: () => el.classList.remove(hold) });
}
function plateClip(part, full) {
    const r = getComputedStyle(part).borderRadius || '18px';
    if (full)
        return `inset(0px 0px 0px 0px round ${r})`;
    const dd = part.parentElement;
    const btn = dd && dd.querySelector(':scope > button, :scope > [data-dd-toggle]');
    const m = part.getBoundingClientRect();
    if (!btn || !m.width)
        return `inset(0px 0px 100% 0px round ${r})`;
    const b = btn.getBoundingClientRect();
    const left = Math.max(0, Math.round(b.left - m.left));
    const right = Math.max(0, Math.round(m.right - b.right));
    return `inset(0px ${right}px ${Math.max(0, Math.round(m.height - 8))}px ${left}px round 11px)`;
}
const PLATE_STAGGER = 16;
function growPlate(dd, part) {
    originAtToggle(dd, part);
    enter(part, [
        { clipPath: plateClip(part, false), opacity: 0, transform: 'translateY(-4px)' },
        { clipPath: plateClip(part, true), opacity: 1, transform: 'none' },
    ], { duration: 560 });
    if (calm.matches || typeof part.animate !== 'function')
        return;
    const rows = [...part.querySelectorAll('.colp-cap, .colp-dens > button, .colp-search, .colp-grp, .colp-item:not([hidden])')].slice(0, PLATE_STAGGER);
    const easing = token('--ease-out', 'ease-out');
    rows.forEach((row, i) => row.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 420, delay: 70 + i * 22, easing, fill: 'backwards' }));
}
const grows = new WeakMap();
const STAGGER_ROWS = 6;
const STAGGER_MS = 20;
const FADE_ROWS = 24;
function boxOf(body) {
    const cs = getComputedStyle(body);
    return { h: parseFloat(cs.height) || 0, pt: parseFloat(cs.paddingTop) || 0, pb: parseFloat(cs.paddingBottom) || 0 };
}
const frame = (b) => ({ height: `${b.h}px`, paddingTop: `${b.pt}px`, paddingBottom: `${b.pb}px` });
function growAcc(acc, open) {
    const body = acc.querySelector(':scope > .acc-body');
    if (!body)
        return;
    const run = grows.get(body);
    if (calm.matches || typeof body.animate !== 'function') {
        if (run)
            endGrow(acc, body, run);
        return;
    }
    acc.classList.add('acc-growing');
    const zero = { h: 0, pt: 0, pb: 0 };
    const from = run ? boxOf(body) : (open ? zero : boxOf(body));
    if (run) {
        run.anim.cancel();
        clearTimeout(run.timer);
    }
    const to = open ? boxOf(body) : zero;
    const timing = open
        ? panelSpring()
        : { duration: exitDuration(), easing: token('--ease-exit', 'ease-in') };
    const anim = body.animate([frame(from), frame(to)], { ...timing, fill: 'forwards' });
    const next = { anim, timer: 0 };
    grows.set(body, next);
    anim.onfinish = () => endGrow(acc, body, next);
    next.timer = setTimeout(() => endGrow(acc, body, next), timing.duration + 50);
    const rows = acc.getAttribute('data-acc-grow');
    if (open && !run && rows) {
        [...body.querySelectorAll(rows)].slice(0, FADE_ROWS).forEach((row, i) => {
            row.animate([{ opacity: 0, transform: 'translateY(-4px)' }, { opacity: 1, transform: 'none' }], { ...panelSpring(), delay: Math.min(i, STAGGER_ROWS - 1) * STAGGER_MS, fill: 'backwards' });
        });
    }
}
function endGrow(acc, body, run) {
    if (grows.get(body) !== run)
        return;
    grows.delete(body);
    clearTimeout(run.timer);
    run.anim.cancel();
    acc.classList.remove('acc-growing');
}
const REFLOW_LIMIT = 6000;
const reflows = new WeakMap();
export function panelSpring() {
    return {
        easing: token('--spring-ui', 'ease-out'),
        duration: timeMs(token('--dur-spring-ui', '410ms'), 410),
    };
}
let held = false;
export function holdMotion(on) {
    held = !!on;
}
export function motionCalm() {
    return calm.matches || held;
}
export function measure(roots) {
    if (calm.matches || held || typeof Element === 'undefined')
        return null;
    const list = (Array.isArray(roots) ? roots : [roots]).filter(Boolean);
    if (!list.length)
        return null;
    const rects = new Map();
    let left = REFLOW_LIMIT;
    for (const root of list) {
        const walk = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, {
            acceptNode: (n) => (n.parentElement instanceof SVGElement || n.hasAttribute('data-no-glide')
                ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
        });
        for (let n = walk.currentNode; n && left > 0; n = walk.nextNode(), left--) {
            rects.set(n, n.getBoundingClientRect());
        }
    }
    return { roots: list, rects };
}
export function glideFrom(snap, { clip = [], timing = null } = {}) {
    if (!snap || calm.matches)
        return;
    const { easing, duration } = timing || panelSpring();
    for (const root of snap.roots) {
        const run = reflows.get(root);
        if (!run)
            continue;
        run.anims.forEach((a) => a.cancel());
        clearTimeout(run.timer);
        run.unclip();
        reflows.delete(root);
    }
    const vw = window.innerWidth, vh = window.innerHeight;
    const seen = (r) => r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh;
    const moved = new Map();
    const plan = [];
    const pinned = new Set();
    snap.rects.forEach((_, el) => {
        if (!el.isConnected)
            return;
        if (getComputedStyle(el).position !== 'fixed')
            return;
        for (let p = el.parentElement; p; p = p.parentElement)
            pinned.add(p);
    });
    snap.rects.forEach((was, el) => {
        if (!el.isConnected)
            return;
        const now = el.getBoundingClientRect();
        let inherited = { x: 0, y: 0 };
        for (let p = el.parentElement; p; p = p.parentElement) {
            const m = moved.get(p);
            if (m) {
                inherited = m;
                break;
            }
        }
        const dx = was.left - now.left, dy = was.top - now.top;
        const own = { x: dx - inherited.x, y: dy - inherited.y };
        const shift = Math.abs(own.x) >= 0.5 || Math.abs(own.y) >= 0.5;
        const born = !was.width && !was.height;
        if (!shift || born || !now.width || pinned.has(el) || !(seen(was) || seen(now))) {
            if (inherited.x || inherited.y)
                moved.set(el, inherited);
            return;
        }
        if (getComputedStyle(el).display === 'inline') {
            if (inherited.x || inherited.y)
                moved.set(el, inherited);
            return;
        }
        moved.set(el, { x: dx, y: dy });
        plan.push([el, own]);
    });
    if (!plan.length)
        return;
    const clipped = [];
    for (const c of clip) {
        if (!c)
            continue;
        const scrolls = getComputedStyle(c).overflowX !== 'visible';
        if (scrolls && c.scrollWidth > c.clientWidth + 1)
            continue;
        clipped.push([c, c.style.overflowX]);
        c.style.overflowX = scrolls ? 'hidden' : 'clip';
    }
    const unclip = () => clipped.forEach(([c, v]) => { c.style.overflowX = v; });
    const anims = plan.map(([el, d]) => el.animate([{ transform: `translate(${d.x}px, ${d.y}px)` }, { transform: 'translate(0, 0)' }], { duration, easing, composite: 'add' }));
    const run = { anims, unclip, timer: 0 };
    run.timer = setTimeout(() => {
        unclip();
        snap.roots.forEach((r) => { if (reflows.get(r) === run)
            reflows.delete(r); });
    }, duration + 50);
    snap.roots.forEach((r) => reflows.set(r, run));
}
export function glideRows(items, shiftOf, elapsed = 0) {
    if (!items.length || motionCalm())
        return 0;
    const shifts = items.map(shiftOf);
    if (shifts.every((d) => d == null))
        return 0;
    const s = panelSpring();
    const timing = { easing: s.easing, duration: Math.round(s.duration * 0.8) };
    items.forEach((el, i) => {
        const dy = shifts[i];
        const anim = dy == null
            ? el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], timing)
            : Math.abs(dy) >= 1 ? el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], timing) : null;
        if (anim && elapsed)
            anim.currentTime = elapsed;
    });
    return timing.duration;
}
export function reflow(roots, change, options) {
    const snap = measure(roots);
    change();
    glideFrom(snap, options);
}
export function slideIn(el, dir, { from } = {}) {
    if (!el || calm.matches || held || typeof el.animate !== 'function')
        return null;
    const off = from != null ? from : dir * panelOffset(el, dir);
    return el.animate([{ transform: `translateX(${off}px)` }, { transform: 'none' }], panelSpring());
}
export function slideOut(el, dir, done) {
    if (!el)
        return null;
    const off = dir * panelOffset(el, dir);
    return leave(el, [{ transform: 'none' }, { transform: `translateX(${off}px)` }], { ...panelSpring(), done });
}
function panelOffset(el, dir) {
    const r = el.getBoundingClientRect();
    let box = el.parentElement;
    while (box && box !== document.body) {
        const o = getComputedStyle(box).overflowX;
        if (o !== 'visible' && o !== 'clip')
            break;
        box = box.parentElement;
    }
    const b = box && box !== document.body ? box.getBoundingClientRect() : { left: 0, right: window.innerWidth };
    return dir < 0 ? Math.max(0, r.right - b.left) + 16 : Math.max(0, b.right - r.left) + 16;
}
const pendingFold = new WeakMap();
const folds = new WeakMap();
const FOLD_KINDS = [
    { cls: 'card', body: ':scope > .card-body, :scope > .card-pad, :scope > .card-body-wrap', shut: 'collapsed', own: true },
    { cls: 'acc', body: ':scope > .acc-body' },
    { cls: 'reg-section', body: ':scope > .reg-section-body', grow: true },
    { cls: 'ft-zone', body: ':scope > .ft-zone-body', shut: 'collapsed', grow: true },
    { cls: 'ft-inline-section', body: ':scope > .ft-inline', grow: true, own: true },
    { cls: 'reg-facet', body: ':scope > .reg-facet-body', grow: true },
    { cls: 'dd-sec', body: ':scope > .dd-sec-body', shut: 'collapsed' },
    { cls: 'nt-group', body: ':scope > .nt-group-body', shut: 'folded', own: true },
    { cls: 'nt-grp', body: ':scope > .nt-group-body', shut: 'folded', own: true },
];
const SELF = { self: true };
function foldKind(el) {
    if (!el || !el.classList)
        return null;
    if (el.hasAttribute('data-fold-self'))
        return SELF;
    if (el.hasAttribute('data-fold'))
        return { body: el.getAttribute('data-fold') || ':scope > :not(summary)' };
    return FOLD_KINDS.find((k) => el.classList.contains(k.cls)) || null;
}
function foldBodies(el) {
    const kind = foldKind(el);
    if (!kind)
        return [];
    return kind.self ? [el] : [...el.querySelectorAll(kind.body)];
}
function foldOpen(el, kind, r) {
    if (kind.self)
        return r ? r.oldValue === null : !el.hasAttribute('hidden');
    const cls = r ? r.oldValue || '' : el.getAttribute('class') || '';
    const has = (c) => new RegExp(`(^|\\s)${c}(\\s|$)`).test(cls);
    return kind.shut ? !has(kind.shut) : has('open');
}
const foldBox = (el) => (foldKind(el) === SELF ? el.parentElement : el) || el;
function foldFollowers(el) {
    const list = [];
    const stop = el.closest('#content') || document.body;
    for (let n = el; n && n !== stop; n = n.parentElement) {
        for (let s = n.nextElementSibling; s; s = s.nextElementSibling)
            list.push(s);
    }
    return list;
}
export function snapFold(el) {
    if (motionCalm())
        return;
    const bodies = foldBodies(el);
    const scroll = scrollHost(el);
    if (scroll)
        holdAnchor(scroll.box, panelSpring().duration + 100);
    const ocSection = el.matches('.grow .card') && el.closest('.screen-slot')?.querySelector('[data-oc-head]');
    const grow = foldKind(el)?.grow || ocSection;
    pendingFold.set(el, {
        snap: grow ? null : measure(foldFollowers(el)),
        rects: bodies.map((b) => b.getBoundingClientRect()),
        shows: bodies.map((b) => getComputedStyle(b).display),
        scroll,
    });
}
function scrollHost(el) {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
        if (n.scrollHeight > n.clientHeight && /auto|scroll/.test(getComputedStyle(n).overflowY))
            return { box: n, top: n.scrollTop };
    }
    const box = document.scrollingElement;
    return box ? { box, top: box.scrollTop } : null;
}
export function atOld(el, r, fn) {
    const name = r.attributeName;
    const now = el.getAttribute(name);
    const set = (v) => (v === null ? el.removeAttribute(name) : el.setAttribute(name, v));
    set(r.oldValue);
    try {
        fn();
    }
    finally {
        set(now);
    }
}
export function groundOf(el) {
    for (let n = el; n && n !== document.body; n = n.parentElement) {
        const c = getComputedStyle(n).backgroundColor;
        if (c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c))
            return c;
    }
    return '';
}
const PIN_PROPS = ['display', 'position', 'top', 'left', 'width', 'margin', 'pointer-events', 'z-index',
    'background', 'border-bottom-left-radius', 'border-bottom-right-radius', 'box-sizing', 'overflow'];
const lifted = new WeakSet();
function unpinFold(el, bodies) {
    bodies.forEach((b) => {
        PIN_PROPS.forEach((p) => b.style.removeProperty(p));
        b.querySelector(':scope > [data-fold-ground]')?.remove();
    });
    const box = foldBox(el);
    if (lifted.has(box)) {
        lifted.delete(box);
        box.style.removeProperty('position');
    }
}
function keepShown(b, show) {
    b.style.setProperty('display', show && show !== 'none' ? show : 'block', 'important');
}
export function fold(el, open, { done } = {}) {
    const pre = pendingFold.get(el);
    pendingFold.delete(el);
    const bodies = foldBodies(el);
    const run = folds.get(el);
    if (!pre && !run)
        return false;
    const live = run ? parseFloat(getComputedStyle(bodies[0] || el).opacity) : null;
    const kid0 = bodies[0] && bodies[0].firstElementChild;
    const caught = run && kid0 ? new DOMMatrixReadOnly(getComputedStyle(kid0).transform).m42 : null;
    if (run) {
        clearTimeout(run.timer);
        run.anims.forEach((a) => a.cancel());
        folds.delete(el);
    }
    unpinFold(el, bodies);
    if (motionCalm() || !bodies.length || typeof el.animate !== 'function') {
        done?.();
        return true;
    }
    const vh = window.innerHeight;
    const below = pre && pre.snap && [...pre.snap.rects.values()].some((r) => r.height && r.top < vh && r.bottom > 0);
    const sc = !open && pre && pre.scroll;
    const sunk = sc && sc.box.scrollTop < sc.top;
    if (!below || sunk) {
        const ok = growBodies(el, bodies, open, pre, live, !!run, done);
        if (sunk)
            sc.box.scrollTop = sc.top;
        return ok;
    }
    const timing = { ...panelSpring(), fill: 'forwards' };
    const anims = [];
    if (!open && pre) {
        const host = foldBox(el);
        const box = host.getBoundingClientRect();
        const cs = getComputedStyle(host);
        if (cs.position === 'static') {
            host.style.position = 'relative';
            lifted.add(host);
        }
        const ground = groundOf(el);
        const isCard = el.classList.contains('card');
        bodies.forEach((b, i) => {
            const r = pre.rects[i];
            if (!r || !r.height)
                return;
            keepShown(b, pre.shows[i]);
            b.style.setProperty('position', 'absolute', 'important');
            b.style.top = `${r.top - box.top - (parseFloat(cs.borderTopWidth) || 0) + host.scrollTop}px`;
            b.style.left = `${r.left - box.left - (parseFloat(cs.borderLeftWidth) || 0) + host.scrollLeft}px`;
            b.style.width = `${r.width}px`;
            b.style.margin = '0';
            b.style.pointerEvents = 'none';
            b.style.zIndex = '0';
            if (ground) {
                const g = document.createElement('div');
                g.setAttribute('data-fold-ground', '');
                g.style.cssText = `position:absolute;inset:0;z-index:-1;pointer-events:none;background:${ground}`;
                if (isCard && i === bodies.length - 1) {
                    g.style.borderBottomLeftRadius = cs.borderBottomLeftRadius;
                    g.style.borderBottomRightRadius = cs.borderBottomRightRadius;
                }
                b.prepend(g);
            }
        });
    }
    if (pre)
        glideFrom(pre.snap, { clip: [el.closest('#content')] });
    bodies.forEach((b, i) => {
        const h = open ? b.getBoundingClientRect().height : ((pre && pre.rects[i] && pre.rects[i].height) || b.getBoundingClientRect().height);
        b.style.setProperty('overflow', 'clip', 'important');
        const from = caught != null && Number.isFinite(caught) ? caught : open ? -h : 0;
        const to = open ? 0 : -h;
        [...b.children].forEach((k) => anims.push(k.animate([{ transform: `translateY(${from}px)` }, { transform: `translateY(${to}px)` }], timing)));
    });
    return track(el, bodies, anims, timing.duration, done);
}
const anchorHolds = new WeakMap();
function holdAnchor(box, ms) {
    clearTimeout(anchorHolds.get(box));
    box.style.overflowAnchor = 'none';
    anchorHolds.set(box, setTimeout(() => { anchorHolds.delete(box); box.style.removeProperty('overflow-anchor'); }, ms));
}
function track(el, bodies, anims, duration, done) {
    const current = { anims, timer: 0 };
    folds.set(el, current);
    current.timer = setTimeout(() => {
        if (folds.get(el) !== current)
            return;
        folds.delete(el);
        anims.forEach((a) => a.cancel());
        unpinFold(el, bodies);
        done?.();
    }, duration + 50);
    return true;
}
function growBodies(el, bodies, open, pre, live, turning, done) {
    const timing = { ...panelSpring(), fill: 'forwards' };
    const anims = [];
    bodies.forEach((b, i) => {
        const was = (pre && pre.rects[i] && pre.rects[i].height) || 0;
        if (!open) {
            keepShown(b, pre && pre.shows[i]);
            b.style.pointerEvents = 'none';
        }
        b.style.overflow = 'hidden';
        b.style.boxSizing = 'content-box';
        const cs = getComputedStyle(b);
        const pt = parseFloat(cs.paddingTop) || 0, pb = parseFloat(cs.paddingBottom) || 0;
        const full = Math.max(0, (open ? b.getBoundingClientRect().height : was) - pt - pb);
        const shut = { height: '0px', paddingTop: '0px', paddingBottom: '0px' };
        const shown = { height: `${full}px`, paddingTop: `${pt}px`, paddingBottom: `${pb}px` };
        const from = open && turning && was ? { height: `${Math.max(0, Math.min(was, full + pt + pb) - pt - pb)}px`, paddingTop: `${pt}px`, paddingBottom: `${pb}px` } : shut;
        anims.push(b.animate(open ? [from, shown] : [shown, shut], timing));
    });
    return track(el, bodies, anims, timing.duration, done);
}
function toggleDetails(det) {
    const shut = det.open && !det.hasAttribute('data-shut');
    snapFold(det);
    if (shut)
        det.setAttribute('data-shut', '');
    else {
        det.removeAttribute('data-shut');
        det.open = true;
    }
    fold(det, !shut, {
        done: () => {
            if (!det.hasAttribute('data-shut'))
                return;
            det.removeAttribute('data-shut');
            det.open = false;
        },
    });
}
export function installLayerMotion(root = document.body) {
    root.addEventListener('click', (e) => {
        if (!(e.target instanceof Element))
            return;
        const head = !e.target.closest('[data-acc-btn]') && e.target.closest('[data-acc-toggle]');
        const acc = head && head.closest('.acc');
        if (acc)
            snapFold(acc);
        const sum = e.target.closest('summary');
        const det = sum && sum.parentElement;
        if (det && det.tagName === 'DETAILS' && det.hasAttribute('data-fold') && !motionCalm()) {
            e.preventDefault();
            toggleDetails(det);
        }
    }, true);
    const observer = new MutationObserver((records) => {
        const first = new Map();
        for (const r of records) {
            if (r.type !== 'attributes')
                continue;
            const el = r.target;
            if (first.has(el) || !el.classList)
                continue;
            const kind = r.attributeName === 'class' && !el.classList.contains('dd') ? foldKind(el) : null;
            if (r.attributeName === 'hidden' ? !el.hasAttribute('data-fold-self') : !el.classList.contains('dd') && (!kind || kind.own))
                continue;
            first.set(el, r);
        }
        if (!first.size)
            return;
        const born = [];
        records.forEach((r) => r.addedNodes && r.addedNodes.forEach((n) => { if (n.nodeType === 1)
            born.push(n); }));
        first.forEach((r, el) => {
            if (el.isConnected && !born.some((n) => n.contains(el)))
                toggled(el, r);
        });
        observer.takeRecords();
    });
    observer.observe(root, {
        subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'hidden'], attributeOldValue: true,
    });
    return () => observer.disconnect();
}
