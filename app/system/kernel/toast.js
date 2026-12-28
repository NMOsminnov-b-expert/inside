import { t as translate } from '../localization/index.js';
import { noteToast, canReport, openReport } from './bugTrail.js';
const LIFETIME = 3400;
const RESUME = 1200;
const EXIT_FALLBACK = 400;
const ICONS = {
    ok: '<path d="M20 6 9 17l-5-5"/>',
    warn: '<path d="M12 5v8M12 18h.01"/>',
    info: '<path d="M12 11v7M12 6h.01"/>',
    err: '<path d="M7 7l10 10M7 17 17 7"/>',
    removed: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
};
function iconHTML(kind) {
    return `<svg class="toast-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[kind] || ICONS.info}</svg>`;
}
function bindToastSwipe(el, close, pause, resume) {
    let start;
    el.addEventListener('pointerdown', (e) => {
        if (e.pointerType === 'mouse' || e.isPrimary === false || e.target.closest('button') || el.classList.contains('toast-out'))
            return;
        start = { x: e.clientX, y: e.clientY, id: e.pointerId, dx: 0 };
        pause?.();
    });
    el.addEventListener('pointermove', (e) => {
        if (!start || e.pointerId !== start.id)
            return;
        const dx = e.clientX - start.x;
        if (!start.dx && (Math.abs(dx) < 8 || Math.abs(dx) <= Math.abs(e.clientY - start.y)))
            return;
        start.dx = dx;
        el.classList.add('toast-drag');
        el.style.translate = `${dx}px`;
    });
    const end = (e) => {
        if (!start || start.id !== e.pointerId)
            return;
        const { dx } = start;
        start = null;
        el.classList.remove('toast-drag');
        if (e.type === 'pointerup' && Math.abs(dx) >= Math.max(54, el.clientWidth * .28)) {
            el.classList.add('toast-swipe');
            el.style.translate = `${Math.sign(dx) * 110}%`;
            close();
        }
        else {
            el.style.translate = '';
            resume?.();
        }
    };
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
        el.addEventListener(name, end);
}
function removeToast(el) {
    const wrap = el.parentElement;
    if (!wrap || !el.animate || !el.nextElementSibling || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        el.remove();
        return;
    }
    const siblings = [...wrap.querySelectorAll('.toast:not(.toast-out, .toast-drag)')];
    const before = siblings.map((node) => node.offsetTop);
    el.remove();
    siblings.forEach((node, i) => {
        const dy = before[i] - node.offsetTop;
        if (dy)
            node.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 255, easing: 'cubic-bezier(.2,.7,.3,1)', composite: 'add' });
    });
}
export function toast(msg, type, opts) {
    const wrap = document.querySelector('#toastWrap');
    if (!wrap)
        return;
    const kind = ['ok', 'warn', 'err', 'removed'].includes(type) ? type : 'info';
    const loud = kind === 'warn' || kind === 'err' || kind === 'removed';
    const simple = !loud && !opts?.key && !opts?.action && !opts?.onClose && !opts?.sticky;
    if (simple) {
        const same = [...wrap.querySelectorAll('.toast-' + kind + ':not(.toast-out)')]
            .find((old) => old.toastRenew && old.querySelector('.toast-msg')?.textContent === msg);
        if (same) {
            same.toastRenew();
            return;
        }
        if (document.querySelector('.mshell')) {
            wrap.querySelectorAll('.toast:not(.toast-out)').forEach((old) => {
                if (old.toastRenew)
                    old.toastClose();
            });
        }
    }
    const el = document.createElement('div');
    el.className = kind === 'removed' ? 'toast toast-err toast-removed' : 'toast toast-' + kind;
    el.setAttribute('role', loud ? 'alert' : 'status');
    el.setAttribute('aria-live', loud ? 'assertive' : 'polite');
    el.setAttribute('aria-atomic', 'true');
    el.innerHTML = `${iconHTML(kind)}<div class="toast-copy"><p class="toast-msg"></p></div>
    <button class="toast-x" type="button" aria-label="${translate('cards.close')}">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>
    </button>`;
    el.querySelector('.toast-msg').textContent = msg;
    const key = opts && opts.key;
    if (key)
        el.dataset.toastKey = key;
    noteToast(msg, kind);
    let acted = false;
    const action = (opts && opts.action) || (kind === 'err' && canReport()
        ? { label: translate('bug.report'), run: () => openReport({ message: msg }) }
        : null);
    if (action && action.label && typeof action.run === 'function') {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'toast-act';
        btn.textContent = action.label;
        btn.addEventListener('click', () => { acted = true; close(); action.run(); });
        el.querySelector('.toast-copy').appendChild(btn);
    }
    let timer = 0;
    const close = () => {
        if (!el.isConnected)
            return;
        clearTimeout(timer);
        timer = 0;
        if (el.classList.contains('toast-out')) {
            removeToast(el);
            return;
        }
        if (!acted && opts && typeof opts.onClose === 'function')
            opts.onClose();
        el.classList.add('toast-out');
        const fallback = setTimeout(() => removeToast(el), EXIT_FALLBACK);
        el.addEventListener('animationend', (e) => {
            if (e.target !== el)
                return;
            clearTimeout(fallback);
            removeToast(el);
        });
    };
    el.toastClose = close;
    el.querySelector('.toast-x').addEventListener('click', close);
    if (key) {
        wrap.querySelectorAll('.toast').forEach((old) => {
            if (old.dataset.toastKey === key && typeof old.toastClose === 'function')
                old.toastClose();
        });
    }
    wrap.appendChild(el);
    if (opts?.sticky)
        return close;
    const mobile = !!document.querySelector('.mshell');
    if (kind === 'err') {
        if (mobile)
            bindToastSwipe(el, close);
        return;
    }
    let left = LIFETIME;
    let started = 0;
    const held = () => (!mobile && el.matches(':hover')) || el.contains(document.activeElement);
    const run = () => {
        if (timer || !el.isConnected)
            return;
        started = Date.now();
        timer = setTimeout(expire, left);
    };
    const expire = () => {
        timer = 0;
        if (held()) {
            left = RESUME;
            return;
        }
        close();
    };
    const pause = () => {
        if (!timer)
            return;
        clearTimeout(timer);
        timer = 0;
        left = Math.max(RESUME, left - (Date.now() - started));
    };
    const resume = () => { if (!held())
        run(); };
    if (simple)
        el.toastRenew = () => { pause(); left = LIFETIME; resume(); };
    if (mobile)
        bindToastSwipe(el, close, pause, resume);
    else {
        el.addEventListener('mouseenter', pause);
        el.addEventListener('mouseleave', resume);
    }
    el.addEventListener('focusin', pause);
    el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget))
        resume(); });
    run();
}
