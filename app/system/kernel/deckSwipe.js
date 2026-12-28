const DECKS = '[data-deck-pager], [data-pho-deck], [data-docs-deck]';
const STEP = { 1: '[data-deck-step="1"], [data-pho-deck-turn="1"], [data-docs-turn="1"]', [-1]: '[data-deck-step="-1"], [data-pho-deck-turn="-1"], [data-docs-turn="-1"]' };
const MIN = 36;
let installed = false;
export function installDeckSwipe() {
    if (installed || typeof document === 'undefined')
        return;
    installed = true;
    let at = null;
    const reset = () => {
        if (!at)
            return;
        const { el } = at;
        el.style.transition = 'transform 220ms cubic-bezier(.2,.8,.2,1)';
        el.style.transform = '';
        setTimeout(() => { el.style.transition = ''; }, 240);
        at = null;
    };
    document.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || !(e.target instanceof Element))
            return;
        const deck = e.target.closest(DECKS);
        if (!deck || e.target.closest('[data-pho-deck-turn], [data-deck-step], [data-docs-turn], input, a'))
            return;
        at = { deck, el: deck.querySelector('.stack') || deck, x: e.clientX, y: e.clientY, dx: 0, horiz: null, id: e.pointerId };
    }, true);
    document.addEventListener('pointermove', (e) => {
        if (!at || e.pointerId !== at.id)
            return;
        const dx = e.clientX - at.x;
        const dy = e.clientY - at.y;
        if (at.horiz == null && Math.hypot(dx, dy) > 8)
            at.horiz = Math.abs(dx) > Math.abs(dy) * 1.3;
        if (at.horiz === false) {
            reset();
            return;
        }
        if (!at.horiz)
            return;
        at.dx = dx;
        at.el.style.transition = 'none';
        at.el.style.transform = `translateX(${dx * 0.35}px)`;
    }, true);
    const end = (e) => {
        if (!at || e.pointerId !== at.id)
            return;
        const { deck, dx, horiz } = at;
        reset();
        if (!horiz || Math.abs(dx) < MIN)
            return;
        const btn = deck.querySelector(STEP[dx < 0 ? 1 : -1]);
        if (btn && !btn.disabled)
            btn.click();
        const swallow = (c) => { c.stopPropagation(); c.preventDefault(); };
        document.addEventListener('click', swallow, { capture: true, once: true });
        setTimeout(() => document.removeEventListener('click', swallow, true), 350);
    };
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', (e) => { if (at && e.pointerId === at.id)
        reset(); }, true);
}
