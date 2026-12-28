import { pageText } from '../localization/index.js';
import { loadLayout, saveLayout } from './layoutMemory.js';
import { bindSplitHandle } from './splitPane.js';
const MIN = 220;
const MAX = 344;
const clamp = (width, max = MAX) => Math.max(MIN, Math.min(max, Math.round(width)));
const limit = () => clamp(window.innerWidth * 0.34);
export function bindFacetsResize(rail, id) {
    const panel = rail.closest('.reg-facets');
    const wrap = panel?.closest('.reg-facets-wrap');
    if (!wrap || wrap.querySelector(':scope > .reg-facets-grip'))
        return;
    const key = 'filters.width.' + (wrap.id || id);
    const grip = document.createElement('div');
    grip.className = 'reg-facets-grip';
    grip.tabIndex = 0;
    grip.title = pageText('pages.filters.resize');
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'vertical');
    grip.setAttribute('aria-label', pageText('pages.filters'));
    grip.setAttribute('aria-valuemin', MIN);
    wrap.append(grip);
    const saved = loadLayout(key, {}).width;
    let width = typeof saved === 'number' ? clamp(saved) : null;
    const render = () => {
        if (width)
            wrap.style.setProperty('--facets-width', width + 'px');
        else
            wrap.style.removeProperty('--facets-width');
        const max = limit();
        grip.setAttribute('aria-valuemax', max);
        grip.setAttribute('aria-valuenow', clamp(width || panel.offsetWidth, max));
    };
    render();
    grip.onfocus = render;
    const save = () => saveLayout(key, width ? { width } : {});
    const reset = () => {
        width = null;
        render();
        save();
    };
    grip.ondblclick = reset;
    grip.onkeydown = (e) => {
        const step = e.shiftKey ? 32 : 8;
        const max = limit();
        const current = clamp(width || panel.offsetWidth, max);
        const next = { ArrowLeft: current - step, ArrowRight: current + step, Home: MIN, End: max }[e.key];
        if (typeof next !== 'number' && e.key !== 'Enter')
            return;
        e.preventDefault();
        e.stopPropagation();
        if (e.key === 'Enter')
            return reset();
        width = clamp(next, max);
        render();
        save();
    };
    bindSplitHandle(grip, (e) => ({ from: e.clientX - panel.offsetWidth, min: MIN, max: limit() }), (px) => {
        wrap.classList.add('resizing');
        width = clamp(px);
        render();
    }, () => {
        if (!wrap.classList.contains('resizing'))
            return;
        wrap.classList.remove('resizing');
        save();
    });
}
