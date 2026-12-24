import { layoutStatus } from './lifecycleShape.js';
const SVG_NS = 'http://www.w3.org/2000/svg';
const R = 16;
const F = 20;
const RB = 14;
const shaped = new Set();
let ro = null;
let frame = 0;
let clipSeq = 0;
export function platePath({ w, ph, left, right }) {
    const p = [`M ${R} 0`, `H ${w - R}`, `Q ${w} 0 ${w} ${R}`];
    if (left && right && right.x <= left.x + 2 * 4 && right.bottom > left.bottom + 4) {
        const x = right.x;
        const rb = Math.min(RB, (right.bottom - ph) / 2);
        const f = Math.min(F, (right.bottom - left.bottom) / 2, x / 2);
        const lb = Math.min(RB, (left.bottom - ph) / 2);
        p.push(`V ${right.bottom - rb}`, `Q ${w} ${right.bottom} ${w - rb} ${right.bottom}`, `H ${x + rb}`, `Q ${x} ${right.bottom} ${x} ${right.bottom - rb}`, `V ${left.bottom + f}`, `Q ${x} ${left.bottom} ${x - f} ${left.bottom}`, `H ${lb}`, `Q 0 ${left.bottom} 0 ${left.bottom - lb}`, `V ${R}`, `Q 0 0 ${R} 0`, 'Z');
        return p.join(' ');
    }
    if (right) {
        const { x, bottom } = right;
        const f = Math.max(4, Math.min(F, (bottom - ph) / 2, left ? (x - left.x) / 2 : F));
        const rb = Math.min(RB, (bottom - ph) / 2);
        p.push(`V ${bottom - rb}`, `Q ${w} ${bottom} ${w - rb} ${bottom}`, `H ${x + rb}`, `Q ${x} ${bottom} ${x} ${bottom - rb}`, `V ${ph + f}`, `Q ${x} ${ph} ${x - f} ${ph}`);
    }
    else {
        p.push(`V ${ph - R}`, `Q ${w} ${ph} ${w - R} ${ph}`);
    }
    if (left) {
        const { x, bottom } = left;
        const f = Math.max(4, Math.min(F, (bottom - ph) / 2, right ? (right.x - x) / 2 : F));
        const rb = Math.min(RB, (bottom - ph) / 2);
        p.push(`H ${x + f}`, `Q ${x} ${ph} ${x} ${ph + f}`, `V ${bottom - rb}`, `Q ${x} ${bottom} ${x - rb} ${bottom}`, `H ${rb}`, `Q 0 ${bottom} 0 ${bottom - rb}`);
    }
    else {
        p.push(`H ${R}`, `Q 0 ${ph} 0 ${ph - R}`);
    }
    p.push(`V ${R}`, `Q 0 0 ${R} 0`, 'Z');
    return p.join(' ');
}
function hangsOf(plate) {
    const row = plate.nextElementSibling;
    if (!row || !row.classList.contains('plate-row'))
        return null;
    const left = row.querySelector(':scope > .plate-hang:not(.plate-hang-end)');
    const right = row.querySelector(':scope > .plate-hang-end');
    if (!left && !right)
        return null;
    return { row, left, right };
}
const zOf = (el) => { const z = getComputedStyle(el).zIndex; return z === 'auto' ? 0 : Number(z) || 0; };
const setAttr = (el, name, value) => { if (el.getAttribute(name) !== value)
    el.setAttribute(name, value); };
const setStyle = (el, prop, value) => { if (el.style[prop] !== value)
    el.style[prop] = value; };
const setClass = (el, name, on) => { if (el.classList.contains(name) !== on)
    el.classList.toggle(name, on); };
const addClass = (el, name) => setClass(el, name, true);
function clear(plate, row) {
    plate.querySelector(':scope > .plate-svg')?.remove();
    row?.querySelector(':scope > .plate-svg')?.remove();
    setClass(plate, 'plate-shaped', false);
    if (row)
        setClass(row, 'plate-row-shaped', false);
    row?.querySelectorAll(':scope > .plate-hang-shaped').forEach((el) => el.classList.remove('plate-hang-shaped'));
}
function draw(plate) {
    const h = hangsOf(plate);
    if (!h || !plate.isConnected || !plate.getClientRects().length) {
        clear(plate, plate.nextElementSibling);
        return;
    }
    const status = h.right?.classList.contains('lc-pop');
    setClass(h.row, 'lc-shaped', !!status);
    const pr = plate.getBoundingClientRect();
    const k = pr.width / plate.offsetWidth || 1;
    const w = plate.offsetWidth;
    const ph = plate.offsetHeight;
    const geo = (el) => {
        if (!el || !el.getClientRects().length)
            return null;
        const r = el.getBoundingClientRect();
        if (r.top - pr.bottom > 2)
            return null;
        return { x: (el.classList.contains('plate-hang-end') ? r.left - pr.left : r.right - pr.left) / k, bottom: (r.bottom - pr.top) / k };
    };
    const left = geo(h.left);
    const right = geo(h.right);
    if (!status && !left && !right) {
        clear(plate, h.row);
        return;
    }
    const host = zOf(plate) <= zOf(h.row) ? plate : h.row;
    const other = host === plate ? h.row : plate;
    other.querySelector(':scope > .plate-svg')?.remove();
    let svg = host.querySelector(':scope > .plate-svg');
    if (!svg) {
        svg = document.createElementNS(SVG_NS, 'svg');
        svg.setAttribute('class', 'plate-svg');
        svg.setAttribute('aria-hidden', 'true');
        const id = `plate-clip-${++clipSeq}`;
        svg.innerHTML = `<defs><clipPath id="${id}"><path class="plate-svg-clip"/></clipPath></defs>`
            + `<path class="plate-svg-fill"/><path class="plate-svg-line"/><path class="plate-svg-edge" clip-path="url(#${id})"/>`;
        host.prepend(svg);
    }
    const hr = host.getBoundingClientRect();
    const hb = parseFloat(getComputedStyle(host).borderLeftWidth) || 0;
    const ht = parseFloat(getComputedStyle(host).borderTopWidth) || 0;
    setStyle(svg, 'left', `${(pr.left - hr.left) / k - hb}px`);
    setStyle(svg, 'top', `${(pr.top - hr.top) / k - ht}px`);
    setAttr(svg, 'width', String(w));
    const fill = svg.querySelector('.plate-svg-fill');
    const line = svg.querySelector('.plate-svg-line');
    const render = (path, height) => {
        setAttr(svg, 'height', String(height));
        setAttr(svg, 'viewBox', `0 0 ${w} ${height}`);
        setAttr(fill, 'd', path);
        setAttr(line, 'd', path);
    };
    setClass(svg, 'plate-status', !!status);
    if (!status) {
        const bottom = Math.max(ph, left ? left.bottom : 0, right ? right.bottom : 0);
        const d = platePath({ w, ph, left, right });
        const eb = left ? left.bottom : ph;
        const er = left ? Math.min(RB, (left.bottom - ph) / 2) : R;
        const edge = `M ${R} 0 Q 0 0 0 ${R} V ${eb - er} Q 0 ${eb} ${er} ${eb}`;
        render(d, bottom);
        setAttr(svg.querySelector('.plate-svg-clip'), 'd', d);
        setAttr(svg.querySelector('.plate-svg-edge'), 'd', edge);
    }
    addClass(plate, 'plate-shaped');
    addClass(h.row, 'plate-row-shaped');
    if (h.left)
        setClass(h.left, 'plate-hang-shaped', !!left);
    if (h.right)
        setClass(h.right, 'plate-hang-shaped', status || !!right);
    if (status)
        layoutStatus(h, w, ph, k, render);
    if (!shaped.has(plate)) {
        shaped.add(plate);
        ro?.observe(plate);
        [h.left, h.right, h.right?.querySelector('.lc-drawer-box')].forEach((el) => el && ro?.observe(el));
    }
}
function sweep() {
    frame = 0;
    shaped.forEach((p) => { if (!p.isConnected) {
        shaped.delete(p);
        ro?.unobserve(p);
    } });
    document.querySelectorAll('.app .plate').forEach(draw);
}
function schedule() {
    if (!frame)
        frame = requestAnimationFrame(sweep);
}
export function redrawPlates() {
    if (frame) {
        cancelAnimationFrame(frame);
        frame = 0;
    }
    sweep();
}
export function installPlateShape(root = document.body) {
    if (typeof ResizeObserver === 'function')
        ro = new ResizeObserver(schedule);
    const mo = new MutationObserver((records) => {
        if (records.every((r) => r.target instanceof Element && r.target.closest('.plate-svg')))
            return;
        schedule();
    });
    mo.observe(root, { subtree: true, childList: true });
    window.addEventListener('resize', schedule);
    schedule();
    return () => { mo.disconnect(); ro?.disconnect(); window.removeEventListener('resize', schedule); };
}
