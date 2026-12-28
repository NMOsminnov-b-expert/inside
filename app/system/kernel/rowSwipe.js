import { esc } from './dom.js';
const W = 72;
const SLOP = 10;
const rules = [];
let installed = false;
let open = null;
let drag = null;
export function registerRowSwipe(selector, actions) {
    const rule = { selector, actions };
    rules.push(rule);
    install();
    return () => { const i = rules.indexOf(rule); if (i >= 0)
        rules.splice(i, 1); };
}
const phone = () => window.matchMedia?.('(max-width: 767px)').matches;
function actsHTML(list, side) {
    return `<div class="rsw-acts ${side}" aria-hidden="true">${list.map((a, i) => `<button type="button" class="rsw-a" data-tone="${esc(a.tone || 'gray')}" data-rsw="${i}" tabindex="-1">
    ${a.icon ? `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${esc(a.icon)}"/></svg>` : ''}
    <span>${esc(a.label)}</span></button>`).join('')}</div>`;
}
function setX(row, x, animate) {
    row.style.setProperty('--rsw-x', `${x}px`);
    row.style.setProperty('--rsw-r', `${x < 0 ? -x : 0}px`);
    row.style.setProperty('--rsw-l', `${x > 0 ? x : 0}px`);
    row.classList.toggle('rsw-anim', !!animate);
}
function close(animate = true) {
    if (!open)
        return;
    const { row } = open;
    open = null;
    setX(row, 0, animate);
    setTimeout(() => {
        if (open && open.row === row)
            return;
        row.classList.remove('rsw-on', 'rsw-anim');
        row.querySelectorAll(':scope > .rsw-acts').forEach((a) => a.remove());
    }, animate ? 260 : 0);
}
function swallowClick() {
    const swallow = (c) => { c.stopPropagation(); c.preventDefault(); };
    document.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => document.removeEventListener('click', swallow, true), 350);
}
function install() {
    if (installed || typeof document === 'undefined')
        return;
    installed = true;
    document.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !(e.target instanceof Element) || !phone())
            return;
        if (e.target.closest('.rsw-a'))
            return;
        const rule = rules.find((r) => e.target.closest(r.selector));
        const row = rule && e.target.closest(rule.selector);
        if (open && open.row !== row) {
            close();
            swallowClick();
        }
        if (!row || e.target.closest('input, select, textarea, a'))
            return;
        const base = open && open.row === row ? (open.side === 'right' ? -open.width : open.width) : 0;
        drag = { row, rule, x0: e.clientX, y0: e.clientY, base, dx: 0, horiz: null, id: e.pointerId, sets: null };
    }, true);
    document.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id)
            return;
        const dx = e.clientX - drag.x0;
        const dy = e.clientY - drag.y0;
        if (drag.horiz == null) {
            if (Math.hypot(dx, dy) < SLOP)
                return;
            drag.horiz = Math.abs(dx) > Math.abs(dy) * 1.2;
            if (!drag.horiz) {
                drag = null;
                return;
            }
            drag.sets = drag.rule.actions(drag.row) || {};
            const row = drag.row;
            row.querySelectorAll(':scope > .rsw-acts').forEach((a) => a.remove());
            if ((drag.sets.right || []).length)
                row.insertAdjacentHTML('beforeend', actsHTML(drag.sets.right, 'right'));
            if ((drag.sets.left || []).length)
                row.insertAdjacentHTML('beforeend', actsHTML(drag.sets.left, 'left'));
            row.classList.add('rsw-on');
        }
        const r = (drag.sets.right || []).length * W;
        const l = (drag.sets.left || []).length * W;
        let x = drag.base + dx;
        if (x < 0 && !r)
            x = Math.max(x * 0.15, -24);
        if (x > 0 && !l)
            x = Math.min(x * 0.15, 24);
        if (x < -r && r)
            x = -r + (x + r) * 0.6;
        if (x > l && l)
            x = l + (x - l) * 0.6;
        drag.dx = x;
        setX(drag.row, x, false);
    }, true);
    const end = (e) => {
        if (!drag || e.pointerId !== drag.id)
            return;
        const d = drag;
        drag = null;
        if (!d.horiz)
            return;
        swallowClick();
        const right = d.sets.right || [];
        const left = d.sets.left || [];
        const r = right.length * W;
        const l = left.length * W;
        const x = d.dx;
        const long = (side, width) => width && Math.abs(x) > width + 90 && Math.abs(x) > d.row.clientWidth * 0.6;
        if (x < 0 && long('right', r)) {
            close();
            right[0].run(d.row);
            return;
        }
        if (x > 0 && long('left', l)) {
            close();
            left[0].run(d.row);
            return;
        }
        if (x < 0 && r && -x > r / 2) {
            open = { row: d.row, side: 'right', width: r, acts: right };
            setX(d.row, -r, true);
            return;
        }
        if (x > 0 && l && x > l / 2) {
            open = { row: d.row, side: 'left', width: l, acts: left };
            setX(d.row, l, true);
            return;
        }
        open = { row: d.row };
        close();
    };
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', (e) => {
        if (!drag || e.pointerId !== drag.id)
            return;
        const d = drag;
        drag = null;
        if (d.horiz) {
            open = { row: d.row };
            close();
        }
    }, true);
    document.addEventListener('click', (e) => {
        const b = e.target instanceof Element ? e.target.closest('.rsw-a') : null;
        if (!b || !open || !open.acts)
            return;
        e.preventDefault();
        e.stopPropagation();
        const a = open.acts[Number(b.dataset.rsw)];
        const row = open.row;
        close();
        if (a)
            a.run(row);
    }, true);
    window.addEventListener('scroll', () => close(), { passive: true, capture: true });
    window.addEventListener('hashchange', () => close(false));
}
