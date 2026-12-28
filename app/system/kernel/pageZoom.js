import { __css } from '../env.js';
import { t } from '../localization/index.js';
import { leave, motionCalm } from './motion.js';
import { paintOne } from './pdfRender.js';
await __css(new URL('./pageZoom.css', import.meta.url).href);
const css = (name, fallback) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;
const dur = (name, fallback) => {
    const v = css(name, '');
    const n = parseFloat(v);
    return !Number.isFinite(n) ? fallback : /ms$/i.test(v) ? n : /s$/i.test(v) ? n * 1000 : n;
};
function rotationOf(src) {
    const m = /rotate\((-?\d+)deg\)/.exec(src.closest('[data-vpageinner]')?.style.transform || '');
    return m ? ((+m[1] % 360) + 360) % 360 : 0;
}
function frameOf(from, to) {
    const dx = (from.left + from.width / 2) - (to.left + to.width / 2);
    const dy = (from.top + from.height / 2) - (to.top + to.height / 2);
    return `translate(${dx}px, ${dy}px) scale(${from.width / to.width})`;
}
export function zoomPage(src) {
    const from = src.getBoundingClientRect();
    if (!from.width || !from.height || document.querySelector('.pzm'))
        return;
    const deg = rotationOf(src);
    const quarter = deg % 180 !== 0;
    const ratio = src.offsetWidth / src.offsetHeight || from.width / from.height;
    const room = { w: innerWidth - 96, h: innerHeight - 72 };
    const w = Math.round(quarter ? Math.min(room.h, room.w * ratio) : Math.min(room.w, room.h * ratio));
    const h = Math.round(w / ratio);
    const box = document.createElement('div');
    box.className = 'pzm';
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.tabIndex = -1;
    const close = t('common.close');
    box.innerHTML = `<button type="button" class="pzm-close" data-pzm-close aria-label="${close}" title="${close} (Esc)"><svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m4 4 10 10M14 4 4 14"/></svg></button>
    <div class="pzm-page" style="width:${w}px;height:${h}px;transform:rotate(${deg}deg)"></div>`;
    const page = box.querySelector('.pzm-page');
    let big;
    if (src.tagName === 'CANVAS') {
        big = document.createElement('canvas');
        big.className = 'pzm-canvas';
        big.dataset.pdfUrl = src.dataset.pdfUrl || '';
        big.dataset.pdfSrc = src.dataset.pdfSrc || '';
        const dpr = Math.min(globalThis.devicePixelRatio || 1, 2);
        big.width = Math.round(w * dpr);
        big.height = Math.round(h * dpr);
        try {
            big.getContext('2d')?.drawImage(src, 0, 0, big.width, big.height);
        }
        catch { }
    }
    else {
        big = document.createElement('img');
        big.className = 'pzm-img';
        big.src = src.currentSrc || src.src;
        big.alt = src.alt || '';
    }
    page.appendChild(big);
    const back = document.activeElement;
    document.body.appendChild(box);
    src.style.visibility = 'hidden';
    box.focus({ preventScroll: true });
    if (big.tagName === 'CANVAS' && big.dataset.pdfUrl)
        paintOne(big, 100).catch(() => { });
    const target = () => {
        const r = page.getBoundingClientRect();
        return frameOf(from, r);
    };
    if (!motionCalm()) {
        box.animate([{ '--pzm-fade': 0 }, { '--pzm-fade': 1 }], { duration: dur('--dur-base', 200), easing: css('--ease-out', 'ease-out') });
        page.animate([{ transform: `${target()} rotate(${deg}deg)` }, { transform: `rotate(${deg}deg)` }], { duration: dur('--dur-spring-sheet', 410), easing: css('--spring-sheet', 'ease-out') });
    }
    let closing = false;
    function shut() {
        if (closing)
            return;
        closing = true;
        window.removeEventListener('keydown', onKey, true);
        const done = () => { box.remove(); src.style.visibility = ''; back?.focus?.({ preventScroll: true }); };
        if (motionCalm() || !src.isConnected) {
            done();
            return;
        }
        const to = src.getBoundingClientRect();
        const fly = { duration: dur('--dur-spring-ui', 490) * 0.6, easing: css('--ease-in-out', 'ease-in-out') };
        page.style.transform = `rotate(${deg}deg)`;
        const land = frameOf(to, page.getBoundingClientRect());
        leave(page, [{ transform: `rotate(${deg}deg)` }, { transform: `${land} rotate(${deg}deg)` }], fly);
        leave(box, [{ '--pzm-fade': 1 }, { '--pzm-fade': 0 }], { ...fly, done });
    }
    function onKey(e) {
        if (e.key !== 'Escape')
            return;
        e.preventDefault();
        e.stopImmediatePropagation();
        shut();
    }
    window.addEventListener('keydown', onKey, true);
    box.addEventListener('click', (e) => { if (!e.target.closest('.pzm-page') || e.target.closest('[data-pzm-close]'))
        shut(); });
    page.addEventListener('dblclick', shut);
}
const pageAt = (e) => {
    const host = e.target.closest?.('.viewer [data-vpageblk]');
    return host ? host.querySelector('canvas.vpdf-canvas, img.vimg') : null;
};
let last = null;
if (typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (e) => {
        if (e.button !== 0 || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) {
            last = null;
            return;
        }
        const src = pageAt(e);
        if (!src) {
            last = null;
            return;
        }
        const blk = src.closest('[data-vpageblk]').dataset.vpageblk;
        const now = performance.now();
        if (last && last.blk === blk && now - last.at < 400 && Math.hypot(e.clientX - last.x, e.clientY - last.y) < 8) {
            last = null;
            e.preventDefault();
            getSelection?.()?.removeAllRanges?.();
            const host = src.closest('[data-vstage]');
            setTimeout(() => {
                const sel = `[data-vpageblk="${blk}"] canvas.vpdf-canvas, [data-vpageblk="${blk}"] img.vimg`;
                const now2 = src.isConnected ? src : (host && host.isConnected ? host.querySelector(sel) : document.querySelector(`.viewer ${sel}`));
                if (now2)
                    zoomPage(now2);
            }, 0);
            return;
        }
        last = { blk, at: now, x: e.clientX, y: e.clientY };
    }, true);
}
