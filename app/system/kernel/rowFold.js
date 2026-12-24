const DURATION = 200;
const EASE = 'cubic-bezier(.2,.7,.2,1)';
const MAX_ROWS = 40;
const fallbackMs = () => (typeof document !== 'undefined' && document.hidden ? 0 : DURATION * 8);
const reducedMotion = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
let pending = [];
const held = (a) => { a.pause(); pending.push(a); return a; };
function foldRow(row, open) {
    if (row.tagName !== 'TR') {
        const h = `${row.offsetHeight}px`;
        const frames = [{ height: '0px', minHeight: '0px', opacity: 0, overflow: 'hidden' }, { height: h, minHeight: '0px', opacity: 1, overflow: 'hidden' }];
        const a = held(row.animate(open ? frames : frames.reverse(), { duration: DURATION, easing: EASE, fill: open ? 'none' : 'forwards' }));
        if (!open)
            row.style.pointerEvents = 'none';
        const timer = new Promise((done) => setTimeout(() => { try {
            a.finish();
        }
        catch { } done(); }, fallbackMs()));
        return Promise.race([a.finished, timer]).catch(() => { });
    }
    return foldRowsTR([row], open);
}
function foldRowsTR(rows, open) {
    const cells = rows.flatMap((row) => [...row.children]);
    const read = cells.map((cell) => { const cs = getComputedStyle(cell); return { pad: [cs.paddingTop, cs.paddingBottom], h: cs.height }; });
    const wraps = cells.map((cell) => {
        const wrap = document.createElement('div');
        wrap.className = 'row-fold';
        wrap.style.overflow = 'hidden';
        while (cell.firstChild)
            wrap.appendChild(cell.firstChild);
        cell.appendChild(wrap);
        return wrap;
    });
    const heights = wraps.map((w) => `${w.scrollHeight}px`);
    const runs = cells.map((cell, i) => {
        const wrap = wraps[i];
        const h = heights[i];
        const { pad, h: cellH } = read[i];
        const frames = open ? [{ height: '0px', opacity: 0 }, { height: h, opacity: 1 }] : [{ height: h, opacity: 1 }, { height: '0px', opacity: 0 }];
        const full = { paddingTop: pad[0], paddingBottom: pad[1], height: cellH };
        const none = { paddingTop: '0px', paddingBottom: '0px', height: '0px' };
        const padFrames = open ? [none, full] : [full, none];
        const opts = { duration: DURATION, easing: EASE, fill: 'forwards' };
        const a = held(wrap.animate(frames, opts));
        const p = held(cell.animate(padFrames, opts));
        const timer = new Promise((done) => setTimeout(() => { try {
            a.finish();
            p.finish();
        }
        catch { } done(); }, fallbackMs()));
        return Promise.race([Promise.all([a.finished, p.finished]), timer]).catch(() => { }).then(() => {
            if (!open)
                return;
            a.cancel();
            p.cancel();
            while (wrap.firstChild)
                cell.insertBefore(wrap.firstChild, wrap);
            wrap.remove();
        });
    });
    if (!open)
        rows.forEach((row) => { row.style.pointerEvents = 'none'; });
    return Promise.all(runs);
}
export function foldRows(rows, keyAttr, change) {
    if (reducedMotion() || typeof Element === 'undefined' || !Element.prototype.animate) {
        change();
        return Promise.resolve();
    }
    const before = new Map(rows().map((r) => [r.dataset[keyAttr], r]));
    const order = [...before.keys()];
    change();
    const now = new Map(rows().map((r) => [r.dataset[keyAttr], r]));
    const work = [];
    const added = [...now].filter(([k]) => !before.has(k)).map(([, r]) => r);
    const gone = order.filter((k) => !now.has(k));
    if (added.length + gone.length > MAX_ROWS)
        return Promise.resolve();
    const trs = added.filter((r) => r.tagName === 'TR');
    if (trs.length)
        work.push(foldRowsTR(trs, true));
    added.filter((r) => r.tagName !== 'TR').forEach((r) => work.push(foldRow(r, true)));
    let anchor = null;
    const back = [];
    order.forEach((k) => {
        if (now.has(k)) {
            anchor = now.get(k);
            return;
        }
        if (!anchor || !anchor.isConnected)
            return;
        const old = before.get(k);
        anchor.after(old);
        anchor = old;
        back.push(old);
    });
    const backTR = back.filter((r) => r.tagName === 'TR');
    if (backTR.length)
        work.push(foldRowsTR(backTR, false).then(() => backTR.forEach((r) => r.remove())));
    back.filter((r) => r.tagName !== 'TR').forEach((old) => work.push(foldRow(old, false).then(() => old.remove())));
    const go = pending;
    pending = [];
    let t0 = null;
    const step = () => {
        if (t0 == null)
            t0 = performance.now();
        const t = Math.min(DURATION, performance.now() - t0);
        go.forEach((x) => { if (x.playState !== 'finished' && x.playState !== 'idle')
            x.currentTime = t; });
        if (t < DURATION)
            requestAnimationFrame(step);
        else
            go.forEach((x) => { try {
                x.finish();
            }
            catch { } });
    };
    requestAnimationFrame(step);
    return Promise.all(work);
}
export function turnCarets(carets, wasOpen, cls = 'open') {
    if (reducedMotion())
        return;
    carets.forEach((c) => {
        const before = wasOpen(c);
        const now = c.classList.contains(cls);
        if (before === undefined || before === now)
            return;
        c.classList.toggle(cls, before);
        void c.offsetWidth;
        c.classList.toggle(cls, now);
    });
}
