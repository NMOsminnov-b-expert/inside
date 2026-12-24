const CONTENT = /\/files\/\d+\/content(?:\?|$)/;
const THUMB_SIDE = 320;
const PREVIEW_SIDE = 1600;
export function sizedUrl(url, size) {
    if (!url || !CONTENT.test(url))
        return url || '';
    const [path, query = ''] = url.split('?');
    const params = query.split('&').filter((p) => p && !p.startsWith('size='));
    if (size)
        params.push(`size=${size}`);
    return params.length ? `${path}?${params.join('&')}` : path;
}
export const thumbUrl = (url) => sizedUrl(url, 'thumb');
export const previewUrl = (url) => sizedUrl(url, 'preview');
export const originalUrl = (url) => sizedUrl(url, null);
function swap(img, src, done) {
    const next = new Image();
    next.decoding = 'async';
    next.src = src;
    const apply = () => {
        if (!img.isConnected || img.dataset.want !== src)
            return;
        img.src = src;
        done?.();
    };
    (next.decode ? next.decode() : new Promise((ok, fail) => { next.onload = ok; next.onerror = fail; }))
        .then(apply, () => { });
}
function holdBox(img, cap) {
    const nw = img.naturalWidth, nh = img.naturalHeight, parent = img.parentElement;
    if (!nw || !nh || !parent)
        return;
    const cs = getComputedStyle(parent);
    const w = parent.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const h = parent.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    if (w <= 0 || h <= 0)
        return;
    const k = Math.min(w / nw, h / nh, cap);
    img.style.width = `${Math.round(nw * k)}px`;
    img.style.height = `${Math.round(nh * k)}px`;
}
export function promote(img, url, { hold = false } = {}) {
    if (!img || !url || !CONTENT.test(url))
        return;
    img.dataset.original = originalUrl(url);
    const preview = previewUrl(url);
    if (img.getAttribute('src') === preview)
        return;
    img.dataset.want = preview;
    const go = () => {
        const small = Math.max(img.naturalWidth, img.naturalHeight) < THUMB_SIDE;
        if (hold)
            holdBox(img, small ? 1 : PREVIEW_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
        swap(img, preview, hold ? () => holdBox(img, 1) : undefined);
    };
    if (img.complete && img.naturalWidth)
        go();
    else
        img.addEventListener('load', go, { once: true });
}
export function sharpen(img, zoomed) {
    if (!zoomed || !img || img.dataset.sharp || !img.naturalWidth)
        return;
    const original = img.dataset.original;
    if (!original || img.getAttribute('src') !== previewUrl(original))
        return;
    const shown = img.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    if (shown <= img.naturalWidth * 1.1)
        return;
    img.dataset.sharp = '1';
    img.dataset.want = original;
    swap(img, original);
}
