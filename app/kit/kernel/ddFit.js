const GAP = 8;
export function fitDropdown(dd) {
    const menu = dd && dd.querySelector('.dd-menu');
    if (!menu)
        return;
    menu.style.removeProperty('--dd-shift');
    menu.style.removeProperty('max-height');
    dd.classList.remove('dd-up');
    const box = menu.getBoundingClientRect();
    const limit = clipper(menu);
    const left = Math.max(limit.left + GAP, 0);
    const right = Math.min(limit.right - GAP, window.innerWidth - GAP);
    const shift = box.left < left ? left - box.left
        : box.right > right ? right - box.right : 0;
    if (shift)
        menu.style.setProperty('--dd-shift', Math.round(shift) + 'px');
    const bottom = limit.bottom - GAP;
    if (box.bottom > bottom) {
        const btn = dd.getBoundingClientRect();
        const below = bottom - box.top;
        const above = btn.top - 6 - (limit.top + GAP);
        if (above > below)
            dd.classList.add('dd-up');
        const room = Math.floor(Math.max(above, below));
        if (room < box.height)
            menu.style.maxHeight = Math.max(room, 120) + 'px';
    }
    const placed = menu.getBoundingClientRect();
    if (placed.bottom > window.innerHeight || placed.top < 0)
        menu.scrollIntoView?.({ block: 'nearest' });
}
function clipper(el) {
    let e = el.parentElement;
    while (e && e !== document.body) {
        const s = getComputedStyle(e);
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible')
            return e.getBoundingClientRect();
        e = e.parentElement;
    }
    return { left: 0, right: window.innerWidth, top: 0, bottom: window.innerHeight };
}
