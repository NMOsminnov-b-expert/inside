import { promote } from './photoSize.js';
import { installDeckSwipe } from './deckSwipe.js';
export const DECK_FAN = 4;
const THUMB_SIDE = 320;
const clampDeckPos = (pos, count) => Math.max(0, Math.min(count - 1, pos));
function applyDeckPos(deck, pos) {
    const cards = [...deck.querySelectorAll('[data-deck-card]')];
    if (!cards.length)
        return 0;
    const at = clampDeckPos(pos, cards.length);
    deck.dataset.deckPos = String(at);
    cards.forEach((c, idx) => {
        const i = idx - at;
        const off = i < 0 || i >= DECK_FAN;
        c.style.setProperty('--i', String(Math.max(-1, Math.min(DECK_FAN, i))));
        c.toggleAttribute('data-deck-off', off);
        c.tabIndex = i === 0 ? 0 : -1;
        c.setAttribute('aria-hidden', String(off));
    });
    const top = cards[at];
    const label = deck.querySelector('[data-deck-at]');
    if (label)
        label.textContent = cards.length > 1 ? `${at + 1} / ${cards.length}` : '1';
    const prev = deck.querySelector('[data-deck-step="-1"]');
    const next = deck.querySelector('[data-deck-step="1"]');
    if (prev)
        prev.disabled = at === 0;
    if (next)
        next.disabled = at === cards.length - 1;
    const cap = deck.querySelector('[data-deck-cap]');
    if (cap && top.dataset.openPhoto)
        cap.dataset.openPhoto = top.dataset.openPhoto;
    sharpenTop(top);
    return at;
}
const stepDeck = (deck, dir) => applyDeckPos(deck, Number(deck.dataset.deckPos || 0) + dir);
function sharpenTop(card) {
    const img = card && card.querySelector('img');
    if (!img)
        return;
    const w = card.getBoundingClientRect().width * (window.devicePixelRatio || 1);
    if (w > THUMB_SIDE)
        promote(img, img.getAttribute('src'));
}
export function installDeckPaging() {
    const root = document.documentElement;
    if (root.dataset.deckPagingInstalled === '1')
        return;
    root.dataset.deckPagingInstalled = '1';
    installDeckSwipe();
    document.addEventListener('click', (e) => {
        const btn = e.target.closest && e.target.closest('[data-deck-step]');
        const deck = btn && btn.closest('[data-deck-pager]');
        if (!deck)
            return;
        e.preventDefault();
        e.stopPropagation();
        stepDeck(deck, Number(btn.dataset.deckStep));
    }, true);
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')
            return;
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey)
            return;
        const deck = e.target.closest && e.target.closest('[data-deck-pager]');
        if (!deck)
            return;
        e.preventDefault();
        const at = stepDeck(deck, e.key === 'ArrowRight' ? 1 : -1);
        if (e.target.matches('[data-deck-card]'))
            deck.querySelectorAll('[data-deck-card]')[at].focus({ preventScroll: true });
    });
    document.addEventListener('pointerover', (e) => {
        const card = e.target.closest && e.target.closest('[data-deck-pager] [data-deck-card]');
        if (card && !card.hasAttribute('data-deck-off'))
            sharpenTop(card);
    });
}
