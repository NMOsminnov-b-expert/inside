import { esc } from './dom.js';
import { motionCalm } from './motion.js';
export function glassMenu({ anchor, actions, compact = false, lead = false }) {
    return new Promise((resolve) => {
        const r = anchor ? anchor.getBoundingClientRect() : { left: innerWidth - 60, right: innerWidth - 16, top: innerHeight - 90, bottom: innerHeight - 30 };
        const up = r.top > innerHeight / 2;
        const back = document.createElement('div');
        back.className = 'gmenu-back';
        const menu = document.createElement('div');
        menu.className = 'gmenu' + (up ? ' up' : '');
        menu.setAttribute('role', 'menu');
        menu.innerHTML = actions.map((a) => (a.divider ? '<div class="gmenu-sep" role="separator"></div>'
            : `<button type="button" role="menuitem" class="gmenu-item${a.danger ? ' danger' : ''}${a.accent ? ' accent' : ''}" data-key="${esc(a.key)}" ${a.disabled ? 'disabled' : ''}><span>${esc(a.label)}</span>${a.html ? `<span class="gmenu-ic" aria-hidden="true">${a.html}</span>` : a.icon ? `<svg class="gmenu-ic" viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${esc(a.icon)}"/></svg>` : ''}</button>`)).join('');
        if (compact)
            menu.classList.add('gmenu-compact');
        if (lead)
            menu.classList.add('gmenu-lead');
        const right = Math.max(12, innerWidth - r.right);
        menu.style.right = right + 'px';
        if (up)
            menu.style.bottom = (lead ? innerHeight - r.bottom : innerHeight - r.top + 10) + 'px';
        else
            menu.style.top = (lead ? r.top : r.bottom + 10) + 'px';
        menu.style.transformOrigin = `${up ? 'bottom' : 'top'} right`;
        const host = document.fullscreenElement?.contains(anchor) ? document.fullscreenElement : document.body;
        host.append(back, menu);
        if (compact)
            menu.style.right = Math.max(12, Math.min(right, innerWidth - menu.offsetWidth - 12)) + 'px';
        requestAnimationFrame(() => { back.classList.add('on'); menu.classList.add('on'); });
        let done = false;
        const close = (key) => {
            if (done)
                return;
            done = true;
            back.classList.remove('on');
            menu.classList.remove('on');
            document.removeEventListener('keydown', onKey, compact);
            window.removeEventListener('resize', onRoute);
            if (compact) {
                menu.inert = true;
                if (!key && anchor?.isConnected)
                    anchor.focus({ preventScroll: true });
            }
            window.removeEventListener('hashchange', onRoute);
            window.removeEventListener('popstate', onRoute);
            setTimeout(() => { back.remove(); menu.remove(); }, motionCalm() ? 0 : 320);
            resolve(key);
        };
        const onKey = (e) => {
            if (e.key === 'Escape' || (compact && e.key === 'Tab')) {
                if (compact) {
                    e.preventDefault();
                    e.stopPropagation();
                }
                close(null);
            }
            else if (compact && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                e.preventDefault();
                const items = [...menu.querySelectorAll('[data-key]:not([disabled])')];
                const index = items.indexOf(document.activeElement) + (e.key === 'ArrowDown' ? 1 : -1);
                items[(index + items.length) % items.length]?.focus({ preventScroll: true });
            }
        };
        const onRoute = () => close(null);
        document.addEventListener('keydown', onKey, compact);
        if (compact)
            window.addEventListener('resize', onRoute);
        window.addEventListener('hashchange', onRoute);
        window.addEventListener('popstate', onRoute);
        back.addEventListener('click', () => close(null));
        menu.addEventListener('click', (e) => {
            const b = e.target.closest('[data-key]');
            if (b && !b.disabled)
                close(b.dataset.key);
        });
        menu.querySelector('[data-key]:not([disabled])')?.focus({ preventScroll: true });
    });
}
