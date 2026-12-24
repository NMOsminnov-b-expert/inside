const UP = 2;
let tip = null;
let shownFor = null;
function box() {
    if (tip)
        return tip;
    tip = document.createElement('div');
    tip.className = 'ov-tip';
    tip.hidden = true;
    document.body.appendChild(tip);
    return tip;
}
function textOf(el) {
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')
        return el.value;
    return (el.innerText || el.textContent || '').trim();
}
function isClipped(el) {
    if (el.scrollWidth <= el.clientWidth + 1)
        return false;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')
        return true;
    const ov = getComputedStyle(el).overflowX;
    return ov === 'hidden' || ov === 'clip' || ov === 'auto' || ov === 'scroll';
}
const MAX_H = 64;
const MAX_LEN = 300;
const MAX_KIDS = 4;
function isValueLike(el) {
    if (el.matches('input[type=checkbox],input[type=radio],input[type=hidden],input[type=password],input[type=file]'))
        return false;
    if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA')
        return true;
    if (el.clientHeight > MAX_H)
        return false;
    if (el.children.length > MAX_KIDS)
        return false;
    return textOf(el).length <= MAX_LEN;
}
function clippedFrom(target) {
    let el = target;
    for (let i = 0; el && el !== document.body && i < UP; i++, el = el.parentElement) {
        if (el.nodeType !== 1)
            continue;
        if (!isValueLike(el))
            return null;
        if (isClipped(el) && textOf(el))
            return el;
    }
    return null;
}
function hide() {
    if (!tip || tip.hidden)
        return;
    tip.hidden = true;
    if (shownFor && shownFor.dataset.ovTitle != null) {
        shownFor.setAttribute('title', shownFor.dataset.ovTitle);
        delete shownFor.dataset.ovTitle;
    }
    shownFor = null;
}
function show(el) {
    const text = textOf(el);
    if (!text)
        return;
    const t = box();
    t.textContent = text;
    t.hidden = false;
    if (el.hasAttribute('title')) {
        el.dataset.ovTitle = el.getAttribute('title');
        el.removeAttribute('title');
    }
    shownFor = el;
    const r = el.getBoundingClientRect();
    const w = t.offsetWidth;
    const h = t.offsetHeight;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    const below = r.bottom + 6;
    const top = below + h <= window.innerHeight - 8 ? below : Math.max(8, r.top - h - 6);
    t.style.left = left + 'px';
    t.style.top = top + 'px';
}
export function installOverflowTip() {
    if (document.body.dataset.ovTipBound)
        return;
    document.body.dataset.ovTipBound = '1';
    document.addEventListener('mouseover', (e) => {
        if (e.sourceCapabilities?.firesTouchEvents || window.matchMedia?.('(hover: none)').matches)
            return;
        const el = e.target.nodeType === 1 ? clippedFrom(e.target) : null;
        if (el === shownFor)
            return;
        hide();
        if (!el)
            return;
        if (document.activeElement === el)
            return;
        show(el);
    }, true);
    document.addEventListener('mouseout', (e) => {
        if (shownFor && !shownFor.contains(e.relatedTarget))
            hide();
    }, true);
    document.addEventListener('scroll', hide, true);
    document.addEventListener('focusin', hide, true);
    window.addEventListener('resize', hide);
}
