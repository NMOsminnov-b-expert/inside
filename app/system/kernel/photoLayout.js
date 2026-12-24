import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
import { thumbUrl, promote } from './photoSize.js';
import { DECK_FAN, installDeckPaging } from './deckPaging.js';
export const PHOTO_LAYOUTS = ['strip', 'grid', 'stacks'];
const KEY = 'inside.photoLayout';
const DEFAULT = 'strip';
export function readPhotoLayout() {
    try {
        const v = localStorage.getItem(KEY);
        return PHOTO_LAYOUTS.includes(v) ? v : DEFAULT;
    }
    catch {
        return DEFAULT;
    }
}
export function setPhotoLayout(v) {
    const layout = PHOTO_LAYOUTS.includes(v) ? v : DEFAULT;
    try {
        localStorage.setItem(KEY, layout);
    }
    catch { }
    document.documentElement.dataset.phLayout = layout;
    document.querySelectorAll('[data-photo-layout]').forEach((b) => {
        const on = b.dataset.photoLayout === layout;
        b.classList.toggle('on', on);
        b.setAttribute('aria-pressed', String(on));
    });
    nextFrame(refreshStrips);
    return layout;
}
const GROUPS_KEY = 'inside.photoGroups';
export const LAND_GROUP = 'land';
export const photoGroupKey = (oi, cat) => {
    const id = ((oi && oi.photoCatIds) || {})[cat];
    return id != null ? String(id) : 'name:' + cat;
};
function readCollapsed() {
    try {
        const v = JSON.parse(localStorage.getItem(GROUPS_KEY) || 'null');
        return Array.isArray(v && v.collapsed) ? v.collapsed.map(String) : [];
    }
    catch {
        return [];
    }
}
export const isPhotoGroupCollapsed = (key) => readCollapsed().includes(String(key));
export function setPhotoGroupCollapsed(key, collapsed) {
    const k = String(key);
    const rest = readCollapsed().filter((x) => x !== k);
    const next = collapsed ? [...rest, k] : rest;
    try {
        localStorage.setItem(GROUPS_KEY, JSON.stringify({ collapsed: next.map((x) => (/^\d+$/.test(x) ? Number(x) : x)) }));
    }
    catch { }
}
const ICONS = {
    strip: `<svg viewBox="0 0 16 16" aria-hidden="true">
    <rect x="1" y="3" width="2.6" height="10" rx="1"/><rect x="4.6" y="3" width="6.8" height="10" rx="1.2"/>
    <rect x="12.4" y="3" width="2.6" height="10" rx="1"/></svg>`,
    grid: `<svg viewBox="0 0 16 16" aria-hidden="true">
    <rect x="1.5" y="1.5" width="5.5" height="5.5" rx="1.4"/><rect x="9" y="1.5" width="5.5" height="5.5" rx="1.4"/>
    <rect x="1.5" y="9" width="5.5" height="5.5" rx="1.4"/><rect x="9" y="9" width="5.5" height="5.5" rx="1.4"/></svg>`,
    stacks: `<svg viewBox="0 0 16 16" aria-hidden="true">
    <rect x="5.5" y="2" width="9" height="10" rx="1.4" opacity=".45"/><rect x="3.5" y="3" width="9" height="10" rx="1.4" opacity=".7"/>
    <rect x="1.5" y="4" width="9" height="10" rx="1.4"/></svg>`,
};
export function photoLayoutSwitchHTML() {
    const cur = readPhotoLayout();
    const btns = PHOTO_LAYOUTS.map((k) => {
        const hint = esc(translate('photos.layout.' + k));
        const on = k === cur;
        return `<button type="button" class="vsw-btn ${on ? 'on' : ''}" data-photo-layout="${k}" aria-pressed="${on}" title="${hint}" aria-label="${hint}">${ICONS[k]}</button>`;
    }).join('');
    return `<span class="vsw ph-layout-sw" role="group" aria-label="${esc(translate('photos.layout.label'))}">${btns}</span>`;
}
export function photoDeckHTML({ title, count, files, sub = '' }) {
    const cards = files.map((f, i) => {
        const off = i >= DECK_FAN;
        return `<button type="button" class="stack-card" data-deck-card style="--i:${Math.min(i, DECK_FAN)}"${off ? ' data-deck-off aria-hidden="true"' : ''}
      tabindex="${i === 0 ? 0 : -1}" data-open-photo="${f.open}" aria-label="${esc(title)} · ${i + 1}"${f.drag || ''}>
      ${(f.drag || '').includes('data-sel-doc') ? '<span class="ph-check photo-check" data-ph-check aria-hidden="true"><span class="ck-box"></span></span>' : ''}${f.url ? `<img src="${thumbUrl(f.url)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}
    </button>`;
    }).join('');
    const nav = files.length > 1
        ? `<button type="button" class="stack-nav prev" data-deck-step="-1" tabindex="-1" disabled aria-label="${translate('cards.previousPhoto')}">‹</button>
      <button type="button" class="stack-nav next" data-deck-step="1" tabindex="-1" aria-label="${translate('cards.nextPhoto')}">›</button>`
        : '';
    return `<div class="stack-tile stack ph-deck" data-deck-pager data-deck-pos="0" role="group" aria-label="${esc(title)}">
    <div class="stack-face">${cards}${nav}<span class="stack-badge" data-deck-at>${files.length > 1 ? `1 / ${count}` : count}</span></div>
    <button type="button" class="stack-cap stack-cap-btn" data-deck-cap${files[0] ? ` data-open-photo="${files[0].open}"` : ''}>
      <b>${esc(title)}</b><span>${count} ${translate('cards.ui.photoNoun')}${sub ? ` · ${esc(sub)}` : ''}</span>
    </button>
  </div>`;
}
function refreshStrip(wrap) {
    const sc = wrap.querySelector('[data-ph-scroller]');
    if (!sc)
        return;
    const strip = document.documentElement.dataset.phLayout === 'strip';
    const max = sc.scrollWidth - sc.clientWidth;
    wrap.toggleAttribute('data-can-prev', strip && sc.scrollLeft > 1);
    wrap.toggleAttribute('data-can-next', strip && sc.scrollLeft < max - 1);
}
export function refreshStrips() {
    document.querySelectorAll('[data-ph-strip]').forEach(refreshStrip);
}
const inStrip = (el) => document.documentElement.dataset.phLayout === 'strip'
    && el && el.closest ? el.closest('[data-ph-scroller]') : null;
const reduced = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const HOVER_INTENT = 120;
const STRIP_LEAVE = 200;
const alive = () => typeof document !== 'undefined' && !!document.documentElement;
const nextFrame = (f) => {
    const run = () => { if (alive())
        f(); };
    return typeof requestAnimationFrame === 'function' ? requestAnimationFrame(run) : setTimeout(run, 0);
};
function sharpenTile(tile) {
    const img = tile.querySelector('img');
    if (img)
        promote(img, img.getAttribute('src'));
}
function openTile(tile) {
    const sc = tile.closest('[data-ph-scroller]');
    if (sc)
        sc.querySelectorAll('.ph-open').forEach((t) => t !== tile && t.classList.remove('ph-open'));
    tile.classList.add('ph-open');
    sharpenTile(tile);
}
function revealLater(tile) {
    setTimeout(() => {
        if (alive() && tile.isConnected)
            tile.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }, reduced() ? 0 : 220);
}
export function stripWheelDelta(e, sc) {
    if (e.ctrlKey || e.shiftKey || e.deltaX !== 0 || !e.deltaY)
        return 0;
    if (!(e.target && e.target.closest && e.target.closest('.ph-tile')))
        return 0;
    const max = sc.scrollWidth - sc.clientWidth;
    if (max <= 1)
        return 0;
    const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? sc.clientWidth : 1);
    if (dy > 0 && sc.scrollLeft >= max - 1)
        return 0;
    if (dy < 0 && sc.scrollLeft <= 1)
        return 0;
    return dy;
}
let dispose = null;
export function installPhotoLayout() {
    const root = document.documentElement;
    if (root.dataset.phlInstalled === '1' && dispose)
        return dispose;
    root.dataset.phlInstalled = '1';
    const ctl = new AbortController();
    const signal = ctl.signal;
    const timers = new Set();
    const later = (f, ms) => {
        const id = setTimeout(() => { timers.delete(id); if (alive())
            f(); }, ms);
        timers.add(id);
        return id;
    };
    root.dataset.phLayout = readPhotoLayout();
    installDeckPaging();
    let pointer = 'mouse';
    let drag = null;
    let swallowClick = false;
    document.addEventListener('pointerdown', (e) => {
        pointer = e.pointerType || 'mouse';
        swallowClick = false;
        const sc = inStrip(e.target);
        if (!sc || pointer !== 'mouse' || e.button !== 0 || e.target.closest('[draggable="true"]'))
            return;
        drag = { sc, x: e.clientX, left: sc.scrollLeft, moved: false };
    }, { capture: true, signal });
    document.addEventListener('pointermove', (e) => {
        if (!drag)
            return;
        const dx = e.clientX - drag.x;
        if (!drag.moved && Math.abs(dx) < 5)
            return;
        drag.moved = true;
        drag.sc.scrollLeft = drag.left - dx;
    }, { signal });
    document.addEventListener('pointerup', () => {
        if (drag && drag.moved)
            swallowClick = true;
        drag = null;
    }, { capture: true, signal });
    document.addEventListener('click', (e) => {
        if (swallowClick) {
            swallowClick = false;
            if (inStrip(e.target)) {
                e.preventDefault();
                e.stopImmediatePropagation();
                return;
            }
        }
        const group = e.target.closest && e.target.closest('[data-acc-toggle]');
        const panel = group && group.closest('.ph-cat[data-ph-group]');
        if (panel && root.dataset.phLayout === 'stacks') {
            e.stopImmediatePropagation();
            return;
        }
        if (panel)
            later(() => setPhotoGroupCollapsed(panel.dataset.phGroup, !panel.classList.contains('open')));
        const sw = e.target.closest && e.target.closest('[data-photo-layout]');
        if (sw) {
            e.stopPropagation();
            setPhotoLayout(sw.dataset.photoLayout);
            return;
        }
        const nav = e.target.closest && e.target.closest('[data-ph-scroll]');
        if (nav) {
            e.stopPropagation();
            const sc = nav.closest('[data-ph-strip]').querySelector('[data-ph-scroller]');
            sc.scrollBy({ left: Number(nav.dataset.phScroll) * sc.clientWidth * 0.8, behavior: reduced() ? 'auto' : 'smooth' });
            return;
        }
        const sc = inStrip(e.target);
        const tile = sc && e.target.closest('.ph-tile');
        const picking = tile && (e.target.closest('[data-ph-check]') || tile.classList.contains('ph-selecting'));
        if (tile && !picking && pointer === 'touch' && !tile.classList.contains('ph-open') && e.detail !== 0) {
            e.preventDefault();
            e.stopImmediatePropagation();
            openTile(tile);
            revealLater(tile);
        }
    }, { capture: true, signal });
    const wheeled = new WeakSet();
    const onStripWheel = (e) => {
        const sc = inStrip(e.target);
        if (!sc)
            return;
        const dy = stripWheelDelta(e, sc);
        if (!dy)
            return;
        e.preventDefault();
        sc.scrollLeft += dy;
    };
    document.addEventListener('pointerover', (e) => {
        const sc = e.target && e.target.closest ? e.target.closest('[data-ph-scroller]') : null;
        if (!sc || wheeled.has(sc))
            return;
        wheeled.add(sc);
        sc.addEventListener('wheel', onStripWheel, { passive: false, signal });
    }, { passive: true, signal });
    let intent = null;
    let hovered = null;
    const leaving = new WeakMap();
    document.addEventListener('pointerover', (e) => {
        if (e.pointerType !== 'mouse')
            return;
        const wrap = inStrip(e.target) && e.target.closest('[data-ph-strip]');
        if (!wrap)
            return;
        clearTimeout(leaving.get(wrap));
        const tile = e.target.closest('.ph-tile');
        hovered = tile;
        if (!tile || tile.classList.contains('ph-open') || drag)
            return;
        clearTimeout(intent);
        intent = later(() => {
            if (hovered === tile && tile.isConnected)
                openTile(tile);
        }, HOVER_INTENT);
    }, { signal });
    document.addEventListener('pointerout', (e) => {
        if (e.pointerType !== 'mouse')
            return;
        const tile = e.target.closest && e.target.closest('.ph-tile');
        if (tile && !tile.contains(e.relatedTarget) && hovered === tile)
            hovered = null;
        const wrap = e.target.closest && e.target.closest('[data-ph-strip]');
        if (!wrap || wrap.contains(e.relatedTarget))
            return;
        clearTimeout(intent);
        clearTimeout(leaving.get(wrap));
        leaving.set(wrap, later(() => {
            if (!inStrip(wrap.querySelector('[data-ph-scroller]')))
                return;
            wrap.querySelectorAll('.ph-open').forEach((t) => t.classList.remove('ph-open'));
        }, STRIP_LEAVE));
    }, { signal });
    document.addEventListener('focusin', (e) => {
        const tile = inStrip(e.target) && e.target.closest('.ph-tile');
        if (!tile)
            return;
        sharpenTile(tile);
        if (pointer !== 'mouse')
            revealLater(tile);
    }, { signal });
    document.addEventListener('scroll', (e) => {
        const wrap = e.target.closest && e.target.closest('[data-ph-strip]');
        if (wrap)
            refreshStrip(wrap);
    }, { capture: true, signal });
    document.addEventListener('transitionend', (e) => {
        const wrap = e.target.closest && e.target.closest('[data-ph-strip]');
        if (wrap)
            refreshStrip(wrap);
    }, { signal });
    window.addEventListener('resize', refreshStrips, { signal });
    let queued = false;
    const observer = new MutationObserver(() => {
        if (queued || signal.aborted)
            return;
        queued = true;
        nextFrame(() => { queued = false; if (!signal.aborted)
            refreshStrips(); });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    dispose = () => {
        ctl.abort();
        observer.disconnect();
        timers.forEach(clearTimeout);
        timers.clear();
        dispose = null;
        if (alive())
            delete document.documentElement.dataset.phlInstalled;
    };
    return dispose;
}
