import { esc } from './dom.js';
export function tabsHTML({ items, active, attr = 'data-tab', label = '', className = '' }) {
    const tab = (it) => {
        const on = it.key === active;
        return `<button class="tab${on ? ' active' : ''}" role="tab" aria-selected="${on}"
      ${esc(attr)}="${esc(it.key)}"${it.hint ? ` title="${esc(it.hint)}"` : ''}>${esc(it.label)}${it.badge == null ? '' : `<span class="tab-n">${esc(String(it.badge))}</span>`}</button>`;
    };
    return `<div class="tabs${className ? ` ${esc(className)}` : ''}" role="tablist"${label ? ` aria-label="${esc(label)}"` : ''}>${items.map(tab).join('')}</div>`;
}
export function tabMenuHTML({ key, label, items, active = null, attr = 'data-tab' }) {
    const current = items.find((it) => it.key === active);
    const on = !!current;
    const extra = (attrs = {}) => Object.entries(attrs).map(([k, v]) => ` ${esc(k)}="${esc(v)}"`).join('');
    const item = (it) => `<button type="button" role="menuitem" ${esc(attr)}="${esc(key)}"${extra(it.attrs)}${it.key === active ? ' aria-current="true" class="tab-dd-on"' : ''}${it.hint ? ` title="${esc(it.hint)}"` : ''}>${esc(it.label)}</button>`;
    return `<div class="dd tab-dd"><button type="button" class="tab${on ? ' active' : ''}" role="tab" aria-selected="${on}"
    data-dd-toggle aria-haspopup="menu" aria-expanded="false">${esc(label)}${on ? `<span class="tab-dd-cur">· ${esc(current.label.toLocaleLowerCase())}</span>` : ''}<span class="tab-dd-chev" aria-hidden="true">▾</span></button><div class="dd-menu" role="menu">${items.map(item).join('')}</div></div>`;
}
function onTabMenuKey(e) {
    if (e.defaultPrevented || (e.key !== 'ArrowDown' && e.key !== 'ArrowUp'))
        return;
    const btn = e.target instanceof Element ? e.target.closest('.tab-dd > [data-dd-toggle]') : null;
    if (!btn || btn.closest('.dd').classList.contains('open'))
        return;
    e.preventDefault();
    btn.click();
}
if (typeof document !== 'undefined')
    document.addEventListener('keydown', onTabMenuKey);
