const KEY = 'viewer.hand';
export const HAND_ICON = `<svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor"
  stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M7 9.5V4.2a1.2 1.2 0 0 1 2.4 0V9m0-.5V3.2a1.2 1.2 0 0 1 2.4 0V9m0-.2V4.4a1.2 1.2 0 0 1 2.4 0v5.4m0-2.3a1.2 1.2 0 0 1 2.4 0v4.3a5.9 5.9 0 0 1-5.9 5.9h-.6a5 5 0 0 1-3.9-1.9L3.4 11.6a1.3 1.3 0 0 1 1.9-1.7L7 11.4"/></svg>`;
let on = null;
let space = false;
let hovered = null;
const stages = new Set();
let listening = false;
export function handOn() {
    if (on === null) {
        try {
            on = localStorage.getItem(KEY) === '1';
        }
        catch {
            on = false;
        }
    }
    return on;
}
function sync() {
    stages.forEach((s) => {
        if (!s.isConnected) {
            stages.delete(s);
            return;
        }
        s.classList.toggle('hand', handOn() || (space && s === hovered));
    });
    document.querySelectorAll('[data-vhand]').forEach((b) => {
        b.classList.toggle('active', handOn());
        b.setAttribute('aria-pressed', String(handOn()));
    });
}
export function toggleHand() {
    on = !handOn();
    try {
        localStorage.setItem(KEY, on ? '1' : '0');
    }
    catch { }
    sync();
}
function listenSpace() {
    if (listening)
        return;
    listening = true;
    const typing = (t) => t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]');
    document.addEventListener('keydown', (e) => {
        if (e.code !== 'Space' || !hovered || !hovered.isConnected || typing(e.target))
            return;
        e.preventDefault();
        if (space)
            return;
        space = true;
        sync();
    });
    const up = () => { if (space) {
        space = false;
        sync();
    } };
    document.addEventListener('keyup', (e) => { if (e.code === 'Space')
        up(); });
    window.addEventListener('blur', up);
}
export function bindHandPan(stage) {
    if (!stage || stage.dataset.hand)
        return;
    stage.dataset.hand = '1';
    stages.add(stage);
    listenSpace();
    stage.addEventListener('pointerenter', () => { hovered = stage; sync(); });
    stage.addEventListener('pointerleave', () => { if (hovered === stage)
        hovered = null; sync(); });
    let drag = null;
    stage.addEventListener('pointerdown', (e) => {
        if (e.pointerType !== 'mouse' || e.button !== 0 || !stage.classList.contains('hand'))
            return;
        if (e.target.closest?.('button, a[href], input, select, textarea, [role="tab"]'))
            return;
        drag = { x: e.clientX, y: e.clientY, l: stage.scrollLeft, t: stage.scrollTop, id: e.pointerId };
        stage.setPointerCapture?.(e.pointerId);
        stage.classList.add('grabbing');
        e.preventDefault();
    });
    stage.addEventListener('pointermove', (e) => {
        if (!drag || e.pointerId !== drag.id)
            return;
        stage.scrollLeft = drag.l - (e.clientX - drag.x);
        stage.scrollTop = drag.t - (e.clientY - drag.y);
    });
    const end = (e) => {
        if (!drag || e.pointerId !== drag.id)
            return;
        drag = null;
        stage.classList.remove('grabbing');
    };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
    stage.addEventListener('lostpointercapture', end);
    sync();
}
