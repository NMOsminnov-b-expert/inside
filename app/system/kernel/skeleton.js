import { esc } from './dom.js';
import { t } from '../localization/index.js';
export const SKELETON_DELAY = 300;
export const SKELETON_SLOW = 10000;
const clocks = new Map();
const sel = (key) => `[data-skel="${String(key).replace(/["\\]/g, '')}"]`;
const present = (key) => typeof document !== 'undefined'
    && !!document.querySelector(sel(key));
function stage(since) {
    const spent = Date.now() - since;
    if (spent >= SKELETON_SLOW)
        return 'slow';
    return spent >= SKELETON_DELAY ? 'shown' : 'wait';
}
function apply(key) {
    const clock = clocks.get(key);
    if (!clock)
        return;
    const els = document.querySelectorAll(sel(key));
    if (!els.length) {
        stop(key);
        return;
    }
    const now = stage(clock.since);
    if (now !== 'wait') {
        clock.host = els[0].parentElement;
        watch();
    }
    els.forEach((el) => {
        el.dataset.skelStage = now;
        const slow = el.querySelector('[data-skel-slow]');
        if (slow && now === 'slow' && !slow.textContent)
            slow.textContent = t('common.loadingSlow');
    });
}
let observer = null;
function watch() {
    if (observer || typeof MutationObserver === 'undefined' || !document.body)
        return;
    observer = new MutationObserver(() => {
        for (const [key, clock] of clocks) {
            const host = clock.host;
            if (!host || host.querySelector(sel(key)))
                continue;
            stop(key);
            if (!host.isConnected)
                continue;
            host.classList.add('skel-reveal');
            setTimeout(() => host.classList.remove('skel-reveal'), 400);
        }
        if (![...clocks.values()].some((c) => c.host)) {
            observer.disconnect();
            observer = null;
        }
    });
    observer.observe(document.body, { childList: true, subtree: true });
}
function stop(key) {
    const clock = clocks.get(key);
    if (clock)
        clock.timers.forEach(clearTimeout);
    clocks.delete(key);
}
function clockFor(key) {
    const clock = clocks.get(key);
    if (clock && present(key))
        return clock;
    stop(key);
    const fresh = { since: Date.now(), timers: [] };
    fresh.timers.push(setTimeout(() => apply(key), SKELETON_DELAY));
    fresh.timers.push(setTimeout(() => apply(key), SKELETON_SLOW));
    clocks.set(key, fresh);
    return fresh;
}
export function skeletonHTML({ key, cols = 4, rows = 8, lines = false, label = '', className = '' } = {}) {
    const clock = clockFor(key);
    const now = stage(clock.since);
    const cells = Array.isArray(cols) ? cols : Array.from({ length: Math.max(1, cols) }, () => '');
    const row = lines
        ? '<div class="skel-line"><i class="sk-cell"></i><i class="sk-cell skel-short"></i></div>'
        : `<div class="sk-row">${cells.map((style, i) => `<span class="sk-td"${style ? ` style="${esc(style)}"` : ''}><i class="sk-cell" style="animation-delay:${i * 60}ms"></i></span>`).join('')}</div>`;
    const slow = now === 'slow' ? esc(t('common.loadingSlow')) : '';
    return `<div class="skel ${esc(className)}" data-skel="${esc(key)}" data-skel-stage="${now}" aria-busy="true" aria-label="${esc(label || t('common.loading'))}">
    <div class="skel-rows" aria-hidden="true">${row.repeat(rows)}</div>
    <p class="skel-slow" data-skel-slow role="status" aria-live="polite">${slow}</p>
  </div>`;
}
export function loadErrorHTML(error, { retryAttr = 'data-retry', className = '' } = {}) {
    const details = [
        error?.status ? `HTTP ${error.status}` : '',
        error?.code ? String(error.code) : '',
        error?.message || (typeof error === 'string' ? error : ''),
    ].filter(Boolean).join(' · ');
    return `<div class="load-error ${esc(className)}" role="alert">
    <b>${esc(t('common.loadFailed'))}</b>
    <span>${esc(t('common.loadFailedHint'))}</span>
    ${details ? `<details class="load-error-details"><summary>${esc(t('common.details'))}</summary><code>${esc(details)}</code></details>` : ''}
    <button type="button" class="btn btn-ghost btn-sm" ${retryAttr}>${esc(t('common.retry'))}</button>
  </div>`;
}
export function resetSkeletons() {
    [...clocks.keys()].forEach(stop);
    observer?.disconnect();
    observer = null;
}
