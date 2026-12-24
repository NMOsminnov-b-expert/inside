export const REVEAL_EASE = 'cubic-bezier(.22,.8,.28,1)';
export const REVEAL_MS = 480;
const STAGGER_STEP = 6;
export const STAGGER_CAP = 150;
export const DECODE_WAIT = 1200;
export const MAX_ANIMATED = 60;
export function staggerDelay(order, step = STAGGER_STEP, cap = STAGGER_CAP) {
    return Math.max(0, Math.min(order * step, cap));
}
export function visibleCount({ cols, viewportH, tileH, max = MAX_ANIMATED }) {
    if (!cols || !tileH || !viewportH)
        return 0;
    return Math.min(max, cols * (Math.ceil(viewportH / tileH) + 1));
}
export function onScreen(r, vh, vw, pad = 40) {
    return r.width > 0 && r.bottom > -pad && r.top < vh + pad && r.right > -pad && r.left < vw + pad;
}
export function flipFrom(from, to) {
    const sx = to.width ? from.width / to.width : 1;
    const sy = to.height ? from.height / to.height : 1;
    const x = from.left - to.left;
    const y = from.top - to.top;
    return `translate(${round(x)}px, ${round(y)}px) scale(${round(sx, 3)}, ${round(sy, 3)})`;
}
export function fanFrom(deck, to, k) {
    const cx = deck.left + deck.width / 2;
    const cy = deck.top + deck.height / 2;
    const x = cx - (to.left + to.width / 2);
    const y = cy - (to.top + to.height / 2);
    const s = to.width ? Math.min(1, (deck.width * 0.6) / to.width) : 0.6;
    const rot = ((k % 5) - 2) * 3;
    return `translate(${round(x)}px, ${round(y)}px) scale(${round(s, 3)}) rotate(${rot}deg)`;
}
const round = (v, d = 1) => { const m = 10 ** d; return Math.round(v * m) / m; };
export function settleWithin(promises, ms) {
    let timer;
    const all = Promise.allSettled(promises).then(() => ({ timedOut: false }));
    const late = new Promise((res) => { timer = setTimeout(() => res({ timedOut: true }), ms); });
    return Promise.race([all, late]).finally(() => clearTimeout(timer));
}
export function createTransition() {
    let token = 0;
    let cleanups = [];
    const cancel = () => {
        token += 1;
        const list = cleanups;
        cleanups = [];
        list.forEach((fn) => { try {
            fn();
        }
        catch { } });
    };
    return {
        start() { cancel(); return token; },
        alive: (t) => t === token,
        add(fn) { cleanups.push(fn); },
        cancel,
        finish(t) {
            if (t !== token)
                return;
            const list = cleanups;
            cleanups = [];
            list.forEach((fn) => { try {
                fn();
            }
            catch { } });
        },
    };
}
const decoded = new Set();
export const isDecoded = (src) => decoded.has(src);
export function preload(src) {
    if (!src || typeof Image === 'undefined')
        return Promise.resolve();
    if (decoded.has(src))
        return Promise.resolve();
    const img = new Image();
    img.decoding = 'async';
    img.src = src;
    const done = typeof img.decode === 'function'
        ? img.decode()
        : new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
    return done.then(() => { decoded.add(src); });
}
export function markDecoded(src) { if (src)
    decoded.add(src); }
const DECK_STEP = 20;
const DECK_CAP = 200;
const decksShown = new Set();
export const markDeckShown = (id) => { decksShown.add(String(id)); };
export function deckFolded(id, srcs) {
    if (decksShown.has(String(id)))
        return false;
    if (srcs && srcs.length && srcs.every(isDecoded)) {
        decksShown.add(String(id));
        return false;
    }
    return true;
}
export function batchDelays(n, step = DECK_STEP, cap = DECK_CAP) {
    return Array.from({ length: n }, (_, k) => staggerDelay(k, step, cap));
}
export function createBatchQueue(run, frame = (fn) => requestAnimationFrame(fn)) {
    let items = [];
    let armed = false;
    return {
        push(item) {
            items.push(item);
            if (armed)
                return;
            armed = true;
            frame(() => { armed = false; const list = items; items = []; if (list.length)
                run(list); });
        },
        get size() { return items.length; },
    };
}
export function waitDeck(images, ms = DECODE_WAIT) {
    return settleWithin(images.map((img) => {
        img.loading = 'eager';
        img.src = img.dataset.src;
        return img.decode?.();
    }), ms);
}
