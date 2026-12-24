import { equipCards, bindCardToggle } from './collapsibleCards.js';
import { equipSearch, bindSearchClear } from './searchClear.js';
import { installUnfold } from './unfold.js';
const SHOWN_BODIES = '.card:not(.collapsed) > .card-body-wrap, .acc.open .acc-body';
const seen = new WeakSet();
function calmBodies(root) {
    root.querySelectorAll(SHOWN_BODIES).forEach((b) => b.setAttribute('data-acc-seen', ''));
    if (seen.has(root) || typeof MutationObserver === 'undefined')
        return;
    seen.add(root);
    new MutationObserver((list) => list.forEach(({ target: el }) => {
        const shut = (el.classList.contains('acc') && !el.classList.contains('open'))
            || (el.classList.contains('card') && el.classList.contains('collapsed'));
        if (!shut)
            return;
        el.querySelectorAll('[data-acc-seen]').forEach((b) => {
            if (b.parentElement.closest('.acc, .card') === el)
                b.removeAttribute('data-acc-seen');
        });
    })).observe(root, { subtree: true, attributes: true, attributeFilter: ['class'] });
}
function placeAround(root, html, keep) {
    const host = keep && keep.parentElement;
    if (!host || host.parentElement !== root || root.children.length !== 1)
        return false;
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    const next = tpl.content.firstElementChild;
    const mark = next && tpl.content.children.length === 1 ? next.querySelector(':scope > [data-keep]') : null;
    if (!mark || next.tagName !== host.tagName)
        return false;
    host.className = next.className;
    [...host.childNodes].forEach((c) => { if (c !== keep)
        c.remove(); });
    const before = [];
    let n = next.firstChild;
    while (n && n !== mark) {
        before.push(n);
        n = n.nextSibling;
    }
    keep.before(...before);
    keep.after(...[...next.childNodes].slice(before.length + 1));
    return true;
}
export function createScope(root) {
    const off = [];
    let drawn = false;
    const scope = {
        root,
        $: (sel) => root.querySelector(sel),
        $$: (sel) => Array.from(root.querySelectorAll(sel)),
        setHTML(html, keep) {
            const again = drawn;
            drawn = true;
            if (!placeAround(root, html, keep))
                root.innerHTML = html;
            if (again)
                calmBodies(root);
            bindCardToggle();
            equipCards(root);
            installUnfold();
            bindSearchClear();
            equipSearch(root);
        },
        on(type, selector, handler) {
            const listener = (e) => {
                const target = e.target.closest(selector);
                if (target && root.contains(target))
                    handler(e, target);
            };
            root.addEventListener(type, listener);
            off.push(() => root.removeEventListener(type, listener));
            return scope;
        },
        onRoot(type, handler) {
            root.addEventListener(type, handler);
            off.push(() => root.removeEventListener(type, handler));
            return scope;
        },
        onDocument(type, handler, opts) {
            document.addEventListener(type, handler, opts);
            off.push(() => document.removeEventListener(type, handler, opts));
            return scope;
        },
        destroy() {
            off.splice(0).forEach((fn) => fn());
            root.innerHTML = '';
        },
    };
    return scope;
}
