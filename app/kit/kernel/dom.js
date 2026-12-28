export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export function isPhone() {
    return typeof window !== 'undefined'
        && typeof window.matchMedia === 'function'
        && window.matchMedia('(max-width: 767px) and (pointer: coarse)').matches;
}
export function scrollBox(el) {
    if (el && el.closest && el.closest('.mshell'))
        return document.scrollingElement || document.documentElement;
    return (el && el.closest && el.closest('.content')) || el;
}
export function scrollHost(el) {
    if (!el)
        return null;
    const oy = typeof getComputedStyle === 'function' ? getComputedStyle(el).overflowY : '';
    return oy === 'auto' || oy === 'scroll' ? el : scrollBox(el);
}
export function scrolledPast(el, box) {
    if (!el || !box)
        return 0;
    if (box === el)
        return Math.max(0, el.scrollTop);
    return Math.max(0, scrollBoxTop(box) - el.getBoundingClientRect().top);
}
export function scrollEvents(box) {
    return box === document.scrollingElement || box === document.documentElement ? window : box;
}
export function scrollBoxTop(box) {
    return box === document.scrollingElement || box === document.documentElement ? 0 : box.getBoundingClientRect().top;
}
