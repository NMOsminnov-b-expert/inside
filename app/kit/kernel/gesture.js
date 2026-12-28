import { timeMs, motionCalm } from './motion.js';
const DECEL = 0.998;
export const SLOP = 10;
export function project(v, rate = DECEL) {
    return (v / 1000) * rate / (1 - rate);
}
export function rubber(over, dim, c = 0.55) {
    if (!dim)
        return 0;
    return (over * dim * c) / (dim + c * Math.abs(over));
}
function frame(fn) {
    if (typeof document !== 'undefined' && document.hidden) {
        const id = setTimeout(() => fn(performance.now()), 16);
        return () => clearTimeout(id);
    }
    const id = requestAnimationFrame(fn);
    return () => cancelAnimationFrame(id);
}
export function tracker() {
    let pts = [];
    return {
        add(x, y, t = performance.now()) {
            pts.push({ x, y, t });
            while (pts.length > 2 && t - pts[0].t > 100)
                pts.shift();
        },
        reset() { pts = []; },
        velocity() {
            if (pts.length < 2)
                return { x: 0, y: 0 };
            const a = pts[0], b = pts[pts.length - 1];
            if (performance.now() - b.t > 80)
                return { x: 0, y: 0 };
            const dt = Math.max(1, b.t - a.t) / 1000;
            return { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt };
        },
    };
}
export function glide(vx, vy, step, rate = DECEL) {
    let stop = null;
    let last = performance.now();
    const tick = (now) => {
        const dt = Math.max(0, Math.min(64, now - last));
        last = now;
        if (!dt) {
            stop = frame(tick);
            return;
        }
        const k = Math.pow(rate, dt);
        vx *= k;
        vy *= k;
        if (Math.hypot(vx, vy) < 20) {
            stop = null;
            return;
        }
        const r = step(vx * dt / 1000, vy * dt / 1000, vx, vy);
        if (r === false) {
            stop = null;
            return;
        }
        if (r && r.x === false)
            vx = 0;
        if (r && r.y === false)
            vy = 0;
        stop = frame(tick);
    };
    stop = frame(tick);
    return () => { if (stop)
        stop(); stop = null; };
}
function wheelZoom(e) {
    const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1;
    const dy = Math.max(-20, Math.min(20, e.deltaY * unit));
    return Math.exp(-dy * 0.01);
}
const ZOOM_MIN = 40;
const ZOOM_MAX = 500;
export function clampZoom(z) {
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
}
export function zoomStep(z, dir) {
    return clampZoom(dir > 0 ? Math.floor(z / 10) * 10 + 10 : Math.ceil(z / 10) * 10 - 10);
}
export function wheelTo(z, e) {
    const n = z * wheelZoom(e);
    return (z < 100 && n > 100) || (z > 100 && n < 100) ? 100 : n;
}
export function showZoom(el, z) {
    if (!el)
        return;
    const text = Math.round(z) + '%';
    if (el.tagName === 'INPUT') {
        if (document.activeElement !== el)
            el.value = text;
    }
    else
        el.textContent = text;
}
export function bindZoomField(el, get, set) {
    if (!el || el.tagName !== 'INPUT')
        return;
    el.onfocus = () => el.select();
    const apply = () => {
        const n = parseFloat(String(el.value).replace(',', '.'));
        if (Number.isFinite(n) && Math.round(n) !== Math.round(get()))
            set(clampZoom(n));
        el.value = Math.round(get()) + '%';
    };
    el.onkeydown = (e) => {
        e.stopPropagation();
        if (e.key === 'Enter') {
            e.preventDefault();
            apply();
            el.blur();
        }
        if (e.key === 'Escape') {
            el.value = Math.round(get()) + '%';
            el.blur();
        }
    };
    el.onblur = apply;
}
export function zoomAtPoint(stage, apply, point, anchor) {
    if (!stage) {
        apply();
        return;
    }
    const r = stage.getBoundingClientRect();
    const a = anchor && anchor.isConnected ? anchor.getBoundingClientRect() : null;
    const top = a && Math.max(a.top, r.top), bottom = a && Math.min(a.bottom, r.bottom);
    const left = a && Math.max(a.left, r.left), right = a && Math.min(a.right, r.right);
    if (a && bottom > top && right > left) {
        const x = point ? Math.min(right, Math.max(left, point.x)) : (left + right) / 2;
        const y = point ? Math.min(bottom, Math.max(top, point.y)) : (a.top >= r.top ? a.top : (top + bottom) / 2);
        const ax = (x - a.left) / (a.width || 1), ay = (y - a.top) / (a.height || 1);
        apply();
        const b = anchor.getBoundingClientRect();
        stage.scrollLeft += b.left + ax * b.width - x;
        stage.scrollTop += b.top + ay * b.height - y;
        return;
    }
    const px = point ? point.x - r.left : r.width / 2;
    const py = point ? point.y - r.top : r.height / 2;
    const fx = (stage.scrollLeft + px) / (stage.scrollWidth || 1);
    const fy = (stage.scrollTop + py) / (stage.scrollHeight || 1);
    apply();
    stage.scrollLeft = fx * stage.scrollWidth - px;
    stage.scrollTop = fy * stage.scrollHeight - py;
}
function token(name, fallback) {
    const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
    return v || fallback;
}
export function spring(kind = 'ui') {
    return {
        easing: token(`--spring-${kind}`, 'ease-out'),
        duration: timeMs(token(`--dur-spring-${kind}`, '340ms'), 340),
    };
}
const SETTLE = 0.005;
const STEP_MS = 1000 / 60;
const MAX_MS = 2000;
export function springSolve(from, to, v = 0, { damping = 1, response = 0.35 } = {}) {
    const w0 = (2 * Math.PI) / response;
    const z = damping;
    const x0 = from - to;
    if (z < 1) {
        const wd = w0 * Math.sqrt(1 - z * z);
        const b = (v + z * w0 * x0) / wd;
        return (t) => to + Math.exp(-z * w0 * t) * (x0 * Math.cos(wd * t) + b * Math.sin(wd * t));
    }
    if (z === 1)
        return (t) => to + (x0 + (v + w0 * x0) * t) * Math.exp(-w0 * t);
    const q = w0 * Math.sqrt(z * z - 1);
    const r1 = -z * w0 + q, r2 = -z * w0 - q;
    const c2 = (v - r1 * x0) / (r2 - r1), c1 = x0 - c2;
    return (t) => to + c1 * Math.exp(r1 * t) + c2 * Math.exp(r2 * t);
}
export function springKeyframes(from, to, v = 0, opts = {}) {
    const at = springSolve(from, to, v, opts);
    const w0 = (2 * Math.PI) / (opts.response ?? 0.35);
    const span = Math.max(Math.abs(from - to), Math.abs(v) / w0, 1);
    const values = [from];
    let t = 0;
    let prev = from;
    while (t < MAX_MS) {
        t += STEP_MS;
        const x = at(t / 1000);
        const speed = Math.abs(x - prev) / (STEP_MS / 1000);
        prev = x;
        if (Math.abs(x - to) < SETTLE * span && speed < SETTLE * span * w0)
            break;
        values.push(x);
    }
    values.push(to);
    return { values, duration: Math.round((values.length - 1) * STEP_MS) };
}
const MOMENTUM = 300;
export const BOUNCE = 150;
export function releaseDamping(v) {
    return Math.abs(v) > MOMENTUM ? 0.8 : 1;
}
export function springAnimation(axes, fmt, opts = {}) {
    const runs = axes.map(([a, b, v]) => springKeyframes(a, b, v, opts));
    const n = Math.max(...runs.map((r) => r.values.length));
    const keyframes = [];
    for (let i = 0; i < n; i++)
        keyframes.push(fmt(...runs.map((r) => r.values[Math.min(i, r.values.length - 1)])));
    return { keyframes, duration: Math.max(...runs.map((r) => r.duration)), easing: 'linear' };
}
let linearSupport = null;
function linearOk() {
    if (linearSupport === null) {
        linearSupport = typeof CSS !== 'undefined' && typeof CSS.supports === 'function'
            && CSS.supports('animation-timing-function', 'linear(0, 1)');
    }
    return linearSupport;
}
export function springEasing(from, to, v = 0, opts = {}) {
    const { values, duration } = springKeyframes(from, to, v, opts);
    if (from === to || values.length < 3)
        return { easing: 'linear', duration: Math.max(duration, 1) };
    if (!linearOk())
        return { easing: 'cubic-bezier(.2,.8,.2,1)', duration };
    const p = values.map((x) => +((x - from) / (to - from)).toFixed(4));
    return { easing: `linear(${p.join(', ')})`, duration };
}
export function shownTranslate(el) {
    const m = el && getComputedStyle(el).transform;
    if (!m || m === 'none' || typeof DOMMatrix !== 'function')
        return { x: 0, y: 0 };
    const d = new DOMMatrix(m);
    return { x: d.m41, y: d.m42 };
}
function chainParent(el) {
    for (let n = el.parentElement; n && n !== document.body; n = n.parentElement) {
        const s = getComputedStyle(n);
        if (s.position === 'sticky' || s.position === 'fixed')
            return null;
        if (/(auto|scroll)/.test(s.overflowY) && n.scrollHeight > n.clientHeight)
            return n;
    }
    return null;
}
export function bindPanZoom(stage, o) {
    if (!stage || stage.dataset.panZoom)
        return;
    stage.dataset.panZoom = '1';
    stage.style.touchAction = 'none';
    const touches = new Map();
    const vel = tracker();
    let pan = null;
    let pinch = null;
    let stopGlide = null;
    let over = { x: 0, y: 0 };
    const content = () => stage.firstElementChild;
    const setOver = (x, y) => {
        over = { x, y };
        const c = content();
        if (c)
            c.style.transform = x || y ? `translate(${x}px, ${y}px)` : '';
    };
    let settleAnim = null;
    const springOver = (from, v) => {
        const c = content();
        settleAnim?.cancel();
        settleAnim = null;
        setOver(0, 0);
        if (!c || motionCalm() || typeof c.animate !== 'function')
            return;
        if (!from.x && !from.y && !v.x && !v.y)
            return;
        const a = springAnimation([[from.x, 0, v.x], [from.y, 0, v.y]], (x, y) => ({ transform: `translate(${x}px, ${y}px)` }));
        settleAnim = c.animate(a.keyframes, a);
    };
    const catchOver = () => {
        if (!settleAnim)
            return;
        const now = shownTranslate(content());
        settleAnim.cancel();
        settleAnim = null;
        setOver(now.x, now.y);
    };
    const release = (v) => {
        if (!over.x && !over.y)
            return;
        springOver({ ...over }, { x: over.x ? -v.x * 0.5 : 0, y: over.y ? -v.y * 0.5 : 0 });
    };
    const mid = () => {
        const [a, b] = [...touches.values()];
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
    };
    const startPan = (p, live = false) => {
        pan = { x: p.x, y: p.y, sl: stage.scrollLeft, st: stage.scrollTop, live, ox: over.x, oy: over.y };
        vel.reset();
        vel.add(p.x, p.y);
    };
    const down = (e) => {
        if (e.pointerType === 'mouse')
            return;
        if (stopGlide) {
            stopGlide();
            stopGlide = null;
        }
        catchOver();
        touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
        stage.setPointerCapture?.(e.pointerId);
        if (touches.size === 1) {
            pan = null;
            startPan({ x: e.clientX, y: e.clientY });
        }
        if (touches.size === 2) {
            const m = mid();
            pinch = { d: m.d, z: o.zoom(), cx: m.x, cy: m.y };
            pan = null;
        }
    };
    const move = (e) => {
        const t = touches.get(e.pointerId);
        if (!t)
            return;
        t.x = e.clientX;
        t.y = e.clientY;
        if (pinch && touches.size >= 2) {
            const m = mid();
            o.setZoom(pinch.z * (m.d / pinch.d), { x: m.x, y: m.y });
            stage.scrollLeft -= m.x - pinch.cx;
            stage.scrollTop -= m.y - pinch.cy;
            pinch.cx = m.x;
            pinch.cy = m.y;
            e.preventDefault();
            return;
        }
        if (!pan)
            return;
        const dx = t.x - pan.x, dy = t.y - pan.y;
        if (!pan.live && Math.hypot(dx, dy) < SLOP)
            return;
        if (!pan.live) {
            pan.live = true;
            pan.lag = { x: dx, y: dy };
        }
        vel.add(t.x, t.y);
        if (pan.lag) {
            pan.lag = { x: pan.lag.x * 0.6, y: pan.lag.y * 0.6 };
            if (Math.hypot(pan.lag.x, pan.lag.y) < 0.5)
                pan.lag = null;
        }
        const lx = pan.lag ? pan.lag.x : 0, ly = pan.lag ? pan.lag.y : 0;
        const maxL = stage.scrollWidth - stage.clientWidth;
        const maxT = stage.scrollHeight - stage.clientHeight;
        const back = (o, dim) => (o ? (o * dim) / (0.55 * Math.max(1, dim - Math.abs(o))) : 0);
        const wantL = pan.sl - back(pan.ox, stage.clientWidth) - (dx - lx), wantT = pan.st - back(pan.oy, stage.clientHeight) - (dy - ly);
        const l = Math.max(0, Math.min(maxL, wantL));
        const tp = Math.max(0, Math.min(maxT, wantT));
        stage.scrollLeft = l;
        stage.scrollTop = tp;
        let restT = wantT - tp;
        if (restT && pan.chain === undefined)
            pan.chain = chainParent(stage);
        if (restT && pan.chain) {
            const was = pan.chain.scrollTop;
            pan.chain.scrollTop = was + restT - (pan.handed || 0);
            pan.handed = (pan.handed || 0) + (pan.chain.scrollTop - was);
            restT -= pan.handed;
        }
        else if (!restT)
            pan.handed = 0;
        const restL = !maxL && Math.abs(dx) <= Math.abs(dy) ? 0 : wantL - l;
        setOver(-rubber(restL, stage.clientWidth), -rubber(restT, stage.clientHeight));
        e.preventDefault();
    };
    const up = (e) => {
        if (!touches.delete(e.pointerId))
            return;
        const cancelled = e.type !== 'pointerup';
        if (pinch) {
            if (touches.size < 2) {
                pinch = null;
                o.settle?.();
            }
            if (touches.size === 1)
                startPan([...touches.values()][0], true);
            return;
        }
        if (touches.size)
            return;
        const was = pan;
        pan = null;
        if (!was || !was.live)
            return;
        const v = vel.velocity();
        const vx = over.x || stage.scrollWidth <= stage.clientWidth ? 0 : -v.x;
        const vy = over.y || stage.scrollHeight <= stage.clientHeight ? 0 : -v.y;
        release(cancelled ? { x: 0, y: 0 } : v);
        if (cancelled || (!vx && !vy))
            return;
        let x = stage.scrollLeft, y = stage.scrollTop;
        stopGlide = glide(vx, vy, (sx, sy, gx, gy) => {
            if ((sx && Math.abs(stage.scrollLeft - x) > 1) || (sy && Math.abs(stage.scrollTop - y) > 1))
                return false;
            if (sx) {
                x += sx;
                stage.scrollLeft = x;
            }
            if (sy) {
                y += sy;
                stage.scrollTop = y;
            }
            const hitX = sx && Math.abs(stage.scrollLeft - x) > 1;
            const hitY = sy && Math.abs(stage.scrollTop - y) > 1;
            const bounceX = hitX && Math.abs(gx) > BOUNCE;
            const bounceY = hitY && Math.abs(gy) > BOUNCE;
            if (bounceX || bounceY)
                springOver({ ...over }, { x: bounceX ? -gx * 0.5 : 0, y: bounceY ? -gy * 0.5 : 0 });
            return { x: !hitX, y: !hitY };
        });
    };
    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move);
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('lostpointercapture', up);
}
