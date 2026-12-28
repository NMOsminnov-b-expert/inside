const TEXTUAL = /^(text|search|tel|url|email|password|number|)$/;
const cssEsc = (v) => (typeof CSS !== 'undefined' && CSS.escape ? CSS.escape(v) : String(v).replace(/["\\]/g, '\\$&'));
function keyOf(el) {
    if (el.id)
        return '#' + cssEsc(el.id);
    const tag = el.tagName.toLowerCase();
    const name = el.getAttribute('name');
    if (name)
        return `${tag}[name="${cssEsc(name)}"]`;
    const attr = Array.from(el.attributes).find((a) => a.name.startsWith('data-'));
    if (attr)
        return `${tag}[${attr.name}${attr.value ? `="${cssEsc(attr.value)}"` : ''}]`;
    return null;
}
export function captureFocus(root) {
    const el = typeof document !== 'undefined' ? document.activeElement : null;
    if (!el || el === document.body || !el.matches || !el.matches('input, textarea, select, [contenteditable]'))
        return null;
    if (root && !root.contains(el))
        return null;
    const sel = keyOf(el);
    if (!sel)
        return null;
    const textual = el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && TEXTUAL.test(el.type || ''));
    const ev = typeof window !== 'undefined' ? window.event : null;
    if (textual && ev && ev.type === 'change' && ev.target === el)
        return null;
    const snap = { sel, el, value: 'value' in el ? el.value : null, start: null, end: null, dir: null };
    if (textual) {
        try {
            snap.start = el.selectionStart;
            snap.end = el.selectionEnd;
            snap.dir = el.selectionDirection;
        }
        catch { }
    }
    return snap;
}
export function restoreFocus(snap, root, { keepValue = false } = {}) {
    if (!snap)
        return;
    if (snap.el.isConnected && document.activeElement === snap.el)
        return;
    const scopeEl = root || document;
    const again = scopeEl.querySelector(snap.sel);
    if (!again || again.disabled || typeof again.focus !== 'function')
        return;
    if (keepValue && snap.value != null && 'value' in again && again.value !== snap.value && again.tagName !== 'SELECT') {
        again.value = snap.value;
    }
    again.focus({ preventScroll: true });
    if (snap.start == null || typeof again.setSelectionRange !== 'function')
        return;
    const len = (again.value || '').length;
    try {
        again.setSelectionRange(Math.min(snap.start, len), Math.min(snap.end, len), snap.dir || 'none');
    }
    catch { }
}
export function withFocus(root, render, opts) {
    const snap = captureFocus(root);
    const out = render();
    if (out && typeof out.then === 'function') {
        return out.then((v) => { restoreFocus(snap, root, opts); return v; });
    }
    restoreFocus(snap, root, opts);
    return out;
}
