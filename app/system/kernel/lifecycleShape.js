const layouts = new WeakMap();
const clamp = value => Math.min(1, Math.max(0, value));
const px = value => `${value}px`;
export function statusProgress(pop) {
    return layouts.get(pop)?.progress ?? Number(pop.classList.contains('open'));
}
export function paintStatus(pop, progress) {
    const layout = layouts.get(pop);
    if (!layout)
        return;
    layout.progress = progress;
    layout.paint(progress);
}
export function layoutStatus({ row, left, right: pop }, w, ph, k, render) {
    const drawer = pop.querySelector('.lc-drawer');
    const box = pop.querySelector('.lc-drawer-box');
    const mini = pop.querySelector('.lc-mini');
    const fold = pop.querySelector('.lc-fold');
    const r = row.getBoundingClientRect();
    const s = pop.getBoundingClientRect();
    const t = left?.getBoundingClientRect();
    const a = t ? (t.right - r.left) / k : 0;
    const start = (s.left - r.left) / k;
    const tabHeight = t ? (t.bottom - r.top) / k : 0;
    const base = Math.max(tabHeight, (s.bottom - r.top) / k);
    const steps = drawer.querySelectorAll('.lc-cell').length;
    const split = t && s.top >= t.bottom - 1;
    const below = t && (split || w - a - 16 < steps * 78 + 16);
    const x = !t ? Math.max(0, w - 624) : below ? 0 : a + 16;
    const top = below ? tabHeight + 1 : 0;
    drawer.style.width = px(w - x);
    drawer.style.top = px(top);
    const wrapped = steps > 5 && w - x < steps * 74 + 16 && window.innerWidth >= 768;
    drawer.classList.toggle('lc-two-rows', wrapped);
    if (wrapped)
        drawer.style.setProperty('--lc-columns', Math.ceil(steps / 2));
    const shortItem = row.classList.contains('st-item-lc') && steps === 4 && w >= 560;
    fold.style.left = px((w + x) / 2 - (shortItem ? 9 : 0));
    drawer.classList.toggle('lc-reserve-fold', wrapped || (steps <= 6 && !shortItem));
    const extra = Math.max(0, top + Math.ceil(box.getBoundingClientRect().height / k) - base);
    const progress = statusProgress(pop);
    function paint(p) {
        const height = base + extra * p;
        const h = ph + height;
        const b = below ? start : start + (x - start) * p;
        const gap = split ? 0 : clamp((b - a - 16) / 38) * (below ? clamp(1 - 2 * p) : 1);
        const bottom = below ? h : ph + base;
        const mid = t ? bottom - base * gap : h - height * gap;
        const bend = Math.min(15, (h - mid) / 2, Math.max(0, b - a));
        const lip = Math.min(15, (bottom - mid) / 2, Math.max(0, b - a - bend));
        let d = `M15 0 H${w - 15} Q${w} 0 ${w} 15 V${h - 15} Q${w} ${h} ${w - 15} ${h}`;
        if (bend > 0) {
            d += ` H${b + bend} Q${b} ${h} ${b} ${h - bend} V${mid + bend} Q${b} ${mid} ${b - bend} ${mid}`;
            if (t && lip > 0)
                d += ` H${a + lip} Q${a} ${mid} ${a} ${mid + lip} V${bottom - lip} Q${a} ${bottom} ${a - lip} ${bottom}`;
        }
        const end = bend > 0 ? (t ? bottom : mid) : h;
        d += ` H15 Q0 ${end} 0 ${end - 15} V15 Q0 0 15 0 Z`;
        render(d, h);
        row.style.paddingBottom = px(extra * p);
        mini.style.opacity = clamp(1 - p / .36);
        mini.style.visibility = p >= .36 ? 'hidden' : 'visible';
        drawer.style.visibility = p <= (below ? .5 : .39) ? 'hidden' : 'visible';
        drawer.style.height = px(Math.max(0, height - top));
        drawer.style.clipPath = `inset(0 0 0 ${below ? 0 : Math.max(0, b - x)}px round 0 0 14px 14px)`;
        box.style.transform = `translateY(${-4 * clamp((.95 - p) / .5)}px)`;
        const opacity = clamp(1 - (1 - p) * Math.max(extra, 3) / 3);
        fold.style.visibility = opacity > 0 ? 'visible' : 'hidden';
        fold.style.opacity = opacity;
    }
    layouts.set(pop, { progress, paint });
    paint(progress);
}
