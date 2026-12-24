import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
import { openLayer } from './layers.js';
import { leave, motionCalm } from './motion.js';
import { shapeSVG } from './shapes.js';
const SEARCH_FROM = 12;
const CARET = '<i class="psel-caret" aria-hidden="true">▾</i>';
let open = null;
let dressed = false;
function options(select) {
    return [...select.options].map((o, i) => ({
        i, value: o.value, label: o.textContent, disabled: o.disabled, selected: o.selected,
        desc: o.dataset.desc || '', shape: o.dataset.shape || '',
        group: o.parentElement && o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.label : null,
        edge: o.parentElement && o.parentElement.tagName === 'OPTGROUP' ? o.parentElement.dataset.edge || null : null,
    }));
}
function close() {
    if (!open)
        return;
    const previous = open;
    open = null;
    previous.box.classList.remove('open');
    previous.box.querySelector('button')?.setAttribute('aria-expanded', 'false');
    previous.cleanup?.();
    previous.release?.();
    const drop = previous.drop;
    drop.inert = true;
    if (typeof drop.animate !== 'function' || motionCalm()) {
        drop.remove();
        return;
    }
    const from = parseFloat(getComputedStyle(drop).opacity);
    drop.getAnimations?.().forEach((a) => a.cancel());
    drop.style.animation = 'none';
    drop.style.pointerEvents = 'none';
    leave(drop, [{ opacity: Number.isFinite(from) ? from : 1 }, { opacity: 0 }], { done: () => drop.remove() });
}
function fieldLabel(select) {
    const explicit = select.getAttribute('aria-label');
    if (explicit)
        return explicit.trim();
    const source = select.labels?.[0] || select.closest('.field, .va-field')?.querySelector('label, .va-lbl');
    const label = source?.cloneNode(true);
    label?.querySelectorAll('select, input, button, textarea, .vh-src, .req, [aria-hidden="true"]').forEach((node) => node.remove());
    return label?.textContent?.trim() || '';
}
function paint(box, select) {
    const chosen = select.options[select.selectedIndex];
    const label = chosen ? chosen.textContent : '';
    const value = box.querySelector('.psel-value');
    if (value) {
        value.classList.toggle('psel-empty', !select.value);
        value.innerHTML = `<span class="psel-label">${esc(label)}</span>${CARET}`;
        const field = box.dataset.fieldLabel || fieldLabel(select);
        if (field)
            value.setAttribute('aria-label', `${field}: ${label}`);
    }
}
function rows(select, query) {
    const q = query.trim().toLowerCase();
    return options(select).filter((o) => !q || o.label.toLowerCase().includes(q) || o.desc.toLowerCase().includes(q));
}
function optionBody(o) {
    if (!o.desc)
        return esc(o.label);
    return `${shapeSVG(o.shape)}<span class="psel-nm">${esc(o.label)}</span><span class="psel-ds">${esc(o.desc)}</span>`;
}
function footHTML(select) {
    return select.dataset.foot ? `<div class="psel-foot">${esc(select.dataset.foot)}</div>` : '';
}
function groupHead(o, prev) {
    if (!o.group || (prev && prev.group === o.group))
        return '';
    const dot = o.edge ? `<i class="psel-dot" data-edge="${esc(o.edge)}" aria-hidden="true"></i>` : '';
    return `<div class="dd-group psel-group" role="presentation">${dot}${esc(o.group)}</div>`;
}
function dropHTML(select, query, withSearch, selected = select.selectedIndex) {
    const list = rows(select, query);
    return `${withSearch ? `<div class="psel-search">
      <input class="input" data-psel-q value="${esc(query)}" autocomplete="off" placeholder="${translate('cards.find')}">
    </div>` : ''}
    <div class="psel-list" role="listbox">
      ${list.length ? list.map((o, k) => `${groupHead(o, list[k - 1])}<button type="button" class="psel-opt ${o.i === selected ? 'on' : ''}${o.group && o.edge ? ' psel-in' : ''}${o.desc ? ' rich' : ''}${o.desc && !o.shape ? ' flat' : ''}"
        data-psel-i="${o.i}" role="option" aria-selected="${o.i === selected}" ${o.disabled ? 'disabled' : ''}
        title="${esc(o.label)}">${optionBody(o)}</button>`).join('')
        : `<div class="psel-none">${translate('cards.nothingFound')}</div>`}
    </div>`;
}
const DROP_MAX = 420;
function place(drop, box) {
    if (drop.classList.contains('psel-back'))
        return;
    const r = box.getBoundingClientRect();
    drop.style.width = 'auto';
    const natural = Math.ceil(drop.getBoundingClientRect().width);
    const width = Math.min(Math.max(r.width, natural), DROP_MAX, window.innerWidth - 16);
    drop.style.width = width + 'px';
    drop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) + 'px';
    const below = window.innerHeight - r.bottom;
    const list = drop.querySelector('.psel-list');
    if (list)
        list.style.maxHeight = '';
    let height = drop.offsetHeight;
    const fitsBelow = below > height + 12;
    const fitsAbove = r.top > height + 12;
    if (!fitsBelow && !fitsAbove && list) {
        const room = Math.max(below, r.top) - 16;
        list.style.maxHeight = Math.max(120, list.clientHeight - (height - room)) + 'px';
        height = drop.offsetHeight;
    }
    const down = fitsBelow || (!fitsAbove && below >= r.top);
    drop.style.top = (down ? r.bottom + 4 : r.top - height - 4) + 'px';
}
function openDrop(box, select) {
    close();
    if (window.innerWidth < 768) {
        openSheet(box, select);
        return;
    }
    const withSearch = select.options.length >= SEARCH_FROM;
    const drop = document.createElement('div');
    drop.className = 'psel-drop';
    drop.innerHTML = dropHTML(select, '', withSearch) + footHTML(select);
    document.body.appendChild(drop);
    box.classList.add('open');
    open = { box, select, drop, query: '', withSearch };
    place(drop, box);
    const search = drop.querySelector('[data-psel-q]');
    if (search) {
        search.focus();
        search.oninput = () => {
            open.query = search.value;
            drop.querySelector('.psel-list').outerHTML = dropHTML(select, open.query, false);
            place(drop, box);
        };
    }
    const active = drop.querySelector('.psel-opt.on');
    if (active && active.scrollIntoView)
        active.scrollIntoView({ block: 'nearest' });
}
function openSheet(box, select) {
    const title = box.dataset.fieldLabel || fieldLabel(select) || translate('cards.phone.chooseValue');
    const drop = document.createElement('div');
    const inApp = !!box.closest('.mshell') || (!!box.closest('.modal') && !!document.querySelector('.mshell'));
    const compact = inApp && select.options.length <= 8 && !select.querySelector('optgroup, [data-desc]');
    drop.className = 'psel-drop psel-back' + (inApp ? ' psel-settings' : '');
    drop.innerHTML = `<section class="psel-sheet" role="dialog" aria-modal="true" aria-label="${esc(title.trim())}">
    <div class="psel-handle" aria-hidden="true"></div>
    <header><h2>${esc(title.trim())}</h2><button type="button" class="btn btn-ghost" data-psel-close aria-label="${translate('cards.close')}">×</button></header>
    ${dropHTML(select, '', !compact)}${footHTML(select)}
  </section>`;
    document.body.append(drop);
    box.classList.add('open');
    box.querySelector('button').setAttribute('aria-expanded', 'true');
    const state = { box, select, drop, mobile: true, selected: select.selectedIndex };
    open = state;
    const search = drop.querySelector('[data-psel-q]');
    if (search) {
        search.setAttribute('aria-label', translate('cards.find'));
        search.oninput = () => {
            drop.querySelector('.psel-list').outerHTML = dropHTML(select, search.value, false, state.selected);
        };
    }
    drop.querySelector('[data-psel-close]').onclick = close;
    drop.addEventListener('click', e => { if (e.target === drop)
        close(); });
    const viewport = window.visualViewport;
    const fit = () => {
        drop.style.top = (viewport?.offsetTop || 0) + 'px';
        drop.style.height = (viewport?.height || window.innerHeight) + 'px';
    };
    fit();
    viewport?.addEventListener('resize', fit);
    viewport?.addEventListener('scroll', fit);
    const overflow = document.body.style.overflow;
    const padding = document.body.style.paddingRight;
    const bar = window.innerWidth - document.documentElement.clientWidth;
    if (bar > 0)
        document.body.style.paddingRight = `${(parseFloat(getComputedStyle(document.body).paddingRight) || 0) + bar}px`;
    document.body.style.overflow = 'hidden';
    state.cleanup = () => {
        viewport?.removeEventListener('resize', fit);
        viewport?.removeEventListener('scroll', fit);
        document.body.style.overflow = overflow;
        document.body.style.paddingRight = padding;
    };
    state.release = openLayer({ root: drop, close, modal: true, source: box.querySelector('button'), initial: drop.querySelector('[data-psel-close]') });
    drop.querySelector('.psel-opt.on')?.scrollIntoView?.({ block: 'nearest' });
}
function pick(index) {
    if (!open)
        return;
    const { select } = open;
    if (!select.options[index] || select.options[index].disabled || select.disabled)
        return;
    const changed = select.selectedIndex !== index;
    select.selectedIndex = index;
    close();
    if (!changed)
        return;
    select.dispatchEvent(new Event('change', { bubbles: true }));
}
function skin(select) {
    if (select.multiple || select.dataset.pselSkinned === '1')
        return;
    select.dataset.pselSkinned = '1';
    const box = document.createElement('span');
    box.className = 'psel';
    box.dataset.fieldLabel = fieldLabel(select);
    box.innerHTML = `<button type="button" class="psel-value ${select.className}"
    ${select.disabled ? 'disabled' : ''}></button>`;
    ['flex', 'width', 'maxWidth', 'minWidth'].forEach((prop) => {
        if (select.style[prop])
            box.style[prop] = select.style[prop];
    });
    select.tabIndex = -1;
    select.parentNode.insertBefore(box, select);
    box.appendChild(select);
    paint(box, select);
    box.querySelector('.psel-value').onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (select.disabled)
            return;
        if (open && open.box === box) {
            close();
            return;
        }
        openDrop(box, select);
    };
    select.addEventListener('change', () => paint(box, select));
    const value = box.querySelector('.psel-value');
    new MutationObserver(() => {
        value.disabled = select.disabled;
        if (select.disabled && open && open.box === box)
            close();
        paint(box, select);
    }).observe(select, { attributes: true, attributeFilter: ['disabled'], childList: true, subtree: true });
}
export function skinSelects(root) {
    if (!dressed)
        return;
    root.querySelectorAll('select:not([data-psel-skinned]):not([data-psel-skip])').forEach(skin);
}
export function installSelectSkin(root = document.body) {
    if (root.dataset.pselInstalled === '1')
        return;
    root.dataset.pselInstalled = '1';
    dressed = true;
    const pass = () => {
        if (open && !open.select.isConnected)
            close();
        skinSelects(root);
    };
    pass();
    new MutationObserver(pass).observe(root, { childList: true, subtree: true });
    document.addEventListener('mousedown', (e) => {
        if (!open)
            return;
        if (e.target.closest('.psel-drop'))
            return;
        if (open.box.contains(e.target))
            return;
        close();
    }, true);
    document.addEventListener('click', (e) => {
        const opt = e.target.closest && e.target.closest('[data-psel-i]');
        if (opt) {
            e.preventDefault();
            pick(Number(opt.dataset.pselI));
        }
    }, true);
    document.addEventListener('keydown', (e) => {
        if (!open)
            return;
        if (open.mobile)
            return;
        if (e.key === 'Escape') {
            e.preventDefault();
            close();
        }
    }, true);
    window.addEventListener('hashchange', close);
    ['scroll', 'resize'].forEach((type) => window.addEventListener(type, (e) => {
        if (open && !(e.target instanceof Node && open.drop.contains(e.target)))
            place(open.drop, open.box);
    }, true));
}
