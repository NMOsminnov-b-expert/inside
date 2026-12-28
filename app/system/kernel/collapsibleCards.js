import { __css } from '../env.js';
import { canonicalLabel } from '../localization/index.js';
import { fold, snapFold } from './motion.js';
await __css(new URL('./collapsibleCards.css', import.meta.url).href);
const KEY = 'inside.cards';
let states = null;
let bound = false;
function load() {
    if (states)
        return states;
    try {
        states = JSON.parse(localStorage.getItem(KEY) || '{}');
    }
    catch {
        states = {};
    }
    return states;
}
function save() {
    try {
        localStorage.setItem(KEY, JSON.stringify(states || {}));
    }
    catch {
    }
}
function cardKey(head) {
    const body = document.body.dataset;
    const screen = body.module || body.page || '';
    const title = (head.querySelector('h3') || {}).textContent || '';
    return `${screen}|${canonicalLabel(title.trim())}`;
}
export function equipCards(root) {
    const saved = load();
    root.querySelectorAll('.card > .card-head').forEach((head) => {
        if (!head.hasAttribute('data-card-toggle'))
            head.setAttribute('data-card-toggle', '');
        if (!head.querySelector(':scope > .chev'))
            head.insertAdjacentHTML('beforeend', '<span class="chev">▾</span>');
        const hint = head.querySelector(':scope > .hint:not([title])');
        if (hint && !hint.childElementCount)
            hint.title = hint.textContent.trim();
        const key = cardKey(head);
        if (key.endsWith('|'))
            return;
        if (saved[key])
            head.closest('.card').classList.add('collapsed');
    });
}
export function bindCardToggle() {
    if (bound)
        return;
    bound = true;
    document.addEventListener('click', (e) => {
        const head = e.target.closest('[data-card-toggle]');
        if (!head)
            return;
        if (e.target.closest('button') || e.target.closest('input')
            || e.target.closest('select') || e.target.closest('.dd'))
            return;
        const card = head.closest('.card');
        if (!card)
            return;
        snapFold(card);
        const collapsed = card.classList.toggle('collapsed');
        fold(card, !collapsed);
        const key = cardKey(head);
        if (key.endsWith('|'))
            return;
        load();
        if (collapsed)
            states[key] = true;
        else
            delete states[key];
        save();
    });
}
