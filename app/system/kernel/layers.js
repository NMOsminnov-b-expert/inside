import { fitDropdown } from './ddFit.js';
import { openModal } from './motion.js';
import { holdSheetHistory } from '../shell/sheetHistory.js';
const stack = [];
let seq = 0;
const FOCUSABLE = 'button, input, select, textarea, a[href], [tabindex]';
function rootOf(layer) {
    return typeof layer.root === 'function' ? layer.root() : layer.root;
}
function focusables(root) {
    if (!root)
        return [];
    return [...root.querySelectorAll(FOCUSABLE)].filter((el) => !el.disabled && el.tabIndex >= 0
        && !el.closest('[hidden], [inert]')
        && (typeof el.checkVisibility !== 'function' || el.checkVisibility()));
}
const AUTO_ID = /^(?:modal-title|dd-menu|acc-body)-\d+$/;
function uid(prefix) {
    return `${prefix}-${++seq}`;
}
export function isAutoId(id) {
    return AUTO_ID.test(id);
}
export function openLayer({ root, close, modal = false, kind = 'layer', source = document.activeElement, initial, history: own = false }) {
    const layer = { root, close, modal, kind, source, released: false };
    stack.push(layer);
    const unhold = own ? holdSheetHistory(() => { if (!layer.released)
        close?.(); }) : null;
    const el = rootOf(layer);
    if (el && initial !== false && (initial || !el.contains(document.activeElement))) {
        const target = initial || focusables(el)[0] || el;
        if (target === el && !el.hasAttribute('tabindex'))
            el.tabIndex = -1;
        target.focus({ preventScroll: true });
    }
    const release = ({ restore = true } = {}) => {
        if (layer.released)
            return;
        layer.released = true;
        unhold?.();
        const i = stack.indexOf(layer);
        if (i >= 0)
            stack.splice(i, 1);
        if (!restore)
            return;
        const active = document.activeElement;
        const box = rootOf(layer);
        const lost = !active || active === document.body || !active.isConnected || (box && box.contains(active));
        const from = sourceOf(layer.source);
        const target = (from?.matches?.('[data-m-filters]') && document.querySelector('[data-shell-filters]')) || from;
        if (lost && target?.isConnected && target !== document.body)
            target.focus({ preventScroll: true });
    };
    layer.release = release;
    return release;
}
function sourceOf(el) {
    const dd = el?.closest?.('.dd');
    if (!dd || dd.classList.contains('open') || el === menuParts(dd).toggle)
        return el;
    return menuParts(dd).toggle || el;
}
export function topLayer() {
    prune();
    return stack.at(-1) || null;
}
function prune() {
    for (let i = stack.length - 1; i >= 0; i--) {
        const el = rootOf(stack[i]);
        if (!el || !el.isConnected)
            stack[i].release({ restore: false });
    }
}
function isField(el) {
    return !!el?.closest?.('input, textarea, select, [contenteditable]:not([contenteditable="false"])');
}
function onKey(e) {
    if (e.defaultPrevented)
        return;
    const top = topLayer();
    if (!top)
        return;
    const root = rootOf(top);
    if (!root.contains(e.target) && isField(e.target))
        return;
    if (e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        top.close();
        return;
    }
    if (e.key === 'Tab') {
        if (top.kind === 'menu') {
            top.close({ restore: false });
            return;
        }
        if (!top.modal)
            return;
        const items = focusables(root);
        const first = items[0], last = items.at(-1);
        if (!first) {
            e.preventDefault();
            return;
        }
        const inside = root.contains(document.activeElement);
        if (e.shiftKey && (document.activeElement === first || !inside)) {
            e.preventDefault();
            last.focus();
        }
        else if (!e.shiftKey && (document.activeElement === last || !inside)) {
            e.preventDefault();
            first.focus();
        }
        return;
    }
    if (top.kind === 'menu' && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        const items = focusables(root.querySelector('.dd-menu')).filter((el) => el.getAttribute('role') === 'menuitem');
        if (!items.length)
            return;
        const at = items.indexOf(document.activeElement);
        const next = e.key === 'Home' ? 0
            : e.key === 'End' ? items.length - 1
                : e.key === 'ArrowDown' ? (at + 1) % items.length
                    : (at <= 0 ? items.length - 1 : at - 1);
        e.preventDefault();
        e.stopImmediatePropagation();
        items[next].focus();
    }
}
if (typeof document !== 'undefined')
    document.addEventListener('keydown', onKey);
function fieldsDirty(root) {
    return [...root.querySelectorAll('input, textarea, select')].some((el) => {
        if (el.type === 'checkbox' || el.type === 'radio')
            return el.checked !== el.defaultChecked;
        if (el.tagName === 'SELECT')
            return [...el.options].some((o) => o.selected !== o.defaultSelected);
        return el.value !== el.defaultValue;
    });
}
function nudge(box) {
    const calm = typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!box || calm || typeof box.animate !== 'function')
        return;
    box.animate([{ translate: '0' }, { translate: '6px' }, { translate: '-4px' }, { translate: '0' }], { duration: 240, easing: 'ease-out' });
}
const modals = new WeakMap();
export function modalLayer(back, dismiss, { dirty, canClose = () => true, source = document.activeElement } = {}) {
    const box = back.querySelector('.modal') || back;
    const head = box.querySelector('.modal-head');
    if (head && !box.hasAttribute('aria-labelledby')) {
        head.id ||= uid('modal-title');
        box.setAttribute('aria-labelledby', head.id);
    }
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    back.addEventListener('mousedown', (e) => {
        if (e.target !== back || !canClose())
            return;
        if ((dirty ? dirty() : fieldsDirty(box))) {
            nudge(box);
            return;
        }
        dismiss();
    });
    const release = openLayer({ root: back, modal: true, kind: 'modal', source, close: () => { if (canClose())
            dismiss(); } });
    modals.set(back, release);
    openModal(back);
    return release;
}
export function releaseModal(back) {
    const release = back && modals.get(back);
    if (release) {
        modals.delete(back);
        release();
    }
}
function menuParts(dd) {
    const menu = dd.querySelector(':scope > .dd-menu');
    const toggle = dd.querySelector(':scope > [data-dd-toggle], :scope > button');
    return { menu, toggle: toggle && toggle !== menu ? toggle : null };
}
function decorateMenu(dd) {
    const { menu, toggle } = menuParts(dd);
    if (!menu || menu.hidden)
        return;
    const isMenu = !menu.querySelector('input, select, textarea');
    menu.id ||= uid('dd-menu');
    if (isMenu) {
        menu.setAttribute('role', 'menu');
        menu.querySelectorAll('button').forEach((b) => b.setAttribute('role', 'menuitem'));
        menu.querySelectorAll('.dd-group').forEach((g) => g.setAttribute('role', 'presentation'));
    }
    else {
        menu.setAttribute('role', 'dialog');
        if (toggle && !menu.hasAttribute('aria-label')) {
            const label = toggle.getAttribute('aria-label') || toggle.title || toggle.textContent.trim();
            if (label)
                menu.setAttribute('aria-label', label);
        }
    }
    if (toggle) {
        toggle.setAttribute('aria-haspopup', isMenu ? 'menu' : 'dialog');
        toggle.setAttribute('aria-controls', menu.id);
        toggle.setAttribute('aria-expanded', String(dd.classList.contains('open')));
    }
}
const menuLayers = new WeakMap();
function menuToggled(dd) {
    decorateMenu(dd);
    const open = dd.classList.contains('open');
    const had = menuLayers.get(dd);
    if (open && !had) {
        const { menu, toggle } = menuParts(dd);
        if (!menu)
            return;
        fitDropdown(dd);
        const kind = menu.getAttribute('role') === 'menu' ? 'menu' : 'popup';
        const first = kind === 'menu'
            ? focusables(menu).find((el) => el.getAttribute('role') === 'menuitem')
            : focusables(menu)[0];
        const release = openLayer({
            root: dd, kind, source: toggle || document.activeElement, initial: first || false,
            close: ({ restore = true } = {}) => {
                menuLayers.delete(dd);
                release({ restore });
                dd.classList.remove('open');
            },
        });
        menuLayers.set(dd, release);
    }
    else if (!open && had) {
        menuLayers.delete(dd);
        had();
    }
}
function decorateAcc(btn) {
    const acc = btn.closest('.acc');
    const body = acc && acc.querySelector(':scope > .acc-body');
    if (!acc)
        return;
    if (body) {
        body.id ||= uid('acc-body');
        btn.setAttribute('aria-controls', body.id);
    }
    btn.setAttribute('aria-expanded', String(acc.classList.contains('open')));
}
function decorate(node) {
    if (node.nodeType !== 1)
        return;
    if (node.matches('.dd'))
        menuToggled(node);
    node.querySelectorAll('.dd').forEach(menuToggled);
    if (node.matches('[data-acc-btn]'))
        decorateAcc(node);
    node.querySelectorAll('[data-acc-btn]').forEach(decorateAcc);
}
function onAccButton(e) {
    const btn = e.target.closest?.('[data-acc-btn]');
    const head = btn && btn.closest('[data-acc-toggle]');
    if (head)
        head.click();
}
export function installLayers(root = document.body) {
    decorate(root);
    document.addEventListener('click', onAccButton, true);
    const observer = new MutationObserver((records) => {
        for (const r of records) {
            if (r.type === 'attributes') {
                const el = r.target;
                if (el.classList.contains('dd'))
                    menuToggled(el);
                else if (el.classList.contains('acc')) {
                    el.querySelectorAll(':scope > .acc-head [data-acc-btn]').forEach(decorateAcc);
                }
            }
            else {
                r.addedNodes.forEach(decorate);
            }
        }
        prune();
    });
    observer.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    return () => { observer.disconnect(); document.removeEventListener('click', onAccButton, true); };
}
let live = null;
export function announce(text) {
    if (!live || !live.isConnected) {
        live = document.createElement('div');
        live.className = 'sr-only';
        live.setAttribute('aria-live', 'polite');
        live.setAttribute('aria-atomic', 'true');
        document.body.appendChild(live);
    }
    live.textContent = '';
    requestAnimationFrame(() => { live.textContent = text; });
}
