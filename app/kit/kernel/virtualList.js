import { scrollBoxTop, scrollEvents, scrollHost } from './dom.js';
export function windowOf({ scrollTop = 0, viewportH = 0, rowHeight, total, overscan = 6 }) {
    const h = Number(rowHeight) || 1;
    const n = Math.max(0, Number(total) || 0);
    if (!n)
        return { start: 0, count: 0, offset: 0, height: 0 };
    const visible = Math.ceil(Math.max(0, viewportH) / h) + overscan * 2;
    const start = Math.max(0, Math.min(n - 1, Math.floor(Math.max(0, scrollTop) / h) - overscan));
    const count = Math.max(0, Math.min(visible, n - start));
    return { start, count, offset: start * h, height: n * h };
}
export function bindVirtual({ viewport, spacer, rows, rowHeight, total, overscan, paint }) {
    let last = null;
    const box = scrollHost(viewport);
    const page = box !== viewport;
    const events = scrollEvents(box);
    const sync = () => {
        const win = windowOf({
            scrollTop: page ? Math.max(0, scrollBoxTop(box) - spacer.getBoundingClientRect().top) : viewport.scrollTop,
            viewportH: page ? box.clientHeight : viewport.clientHeight,
            rowHeight, total, overscan,
        });
        spacer.style.height = win.height + 'px';
        const key = win.start + ':' + win.count;
        if (key !== last) {
            last = key;
            rows.innerHTML = paint(win.start, win.count);
        }
        rows.style.transform = `translateY(${win.offset}px)`;
    };
    events.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    sync();
    return () => {
        events.removeEventListener('scroll', sync);
        window.removeEventListener('resize', sync);
    };
}
