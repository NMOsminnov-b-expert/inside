import { filesLocked, FILE_ACTIONS } from '../stubs.js';
import { t } from '../localization/index.js';
import { motionCalm } from './motion.js';
import { filterPicker, fileTypeHTML } from './viewerPicker.js';
const KEY = 'inside.viewerChrome';
const BAR = 'bar';
export function viewerChrome() {
    try {
        const v = localStorage.getItem(KEY);
        return v === 'hidden' ? v : BAR;
    }
    catch {
        return BAR;
    }
}
function setChrome(next) {
    try {
        localStorage.setItem(KEY, next);
    }
    catch { }
    document.querySelectorAll('.viewer[data-chrome]').forEach((v) => { v.dataset.chrome = next; });
}
const toggle = (stage) => setChrome(viewerChrome() === stage ? BAR : stage);
const svg = (cls, d) => `<svg class="${cls}" viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON_SHEET = svg('vchrome-in', 'M3 7.5V3h4.5M17 7.5V3h-4.5M3 12.5V17h4.5M17 12.5V17h-4.5');
const ICON_BACK = svg('vchrome-out', 'M7.5 3v4.5H3M12.5 3v4.5H17M7.5 17v-4.5H3M12.5 17v-4.5H17');
const ICON_UP = svg('', 'M5 12.5 10 7.5l5 5');
const ICON_DOWN = svg('', 'M5 7.5 10 12.5l5-5');
const ICON_WIDE = svg('vofficefit-wide', 'M3 10h14M6 7l-3 3 3 3M14 7l3 3-3 3');
const ICON_HALF = svg('vofficefit-half', 'M10 3v14M4 10h4M6 8l2 2-2 2M16 10h-4M14 8l-2 2 2 2');
const OFFICE_KEY = 'inside.officeHalf';
function applyOfficeHalf(on) {
    if (on)
        document.body.dataset.officeHalf = '';
    else
        delete document.body.dataset.officeHalf;
}
export function chromeButtonHTML() {
    const sheet = `${t('viewer.chrome.sheet')} (F)`;
    const back = `${t('viewer.chrome.back')} (Esc)`;
    const hide = t('viewer.chrome.hide');
    return `<button type="button" class="tool-btn vchrome" data-vchrome="sheet" data-tip-sheet="${sheet}" data-tip-back="${back}" title="${sheet}" aria-label="${sheet}">${ICON_SHEET}${ICON_BACK}</button>`
        + `<button type="button" class="tool-btn vchrome-up" data-vchrome="hidden" title="${hide}" aria-label="${hide}">${ICON_UP}</button>`
        + `<button type="button" class="vunfold" data-vchrome="bar" title="${back}" aria-label="${back}">${ICON_DOWN}</button>`
        + `<button type="button" class="btn btn-ghost btn-sm vofficefit" data-voffice data-tip-wide="${t('viewer.chrome.tableWide')}" data-tip-half="${t('viewer.chrome.tableHalf')}" title="${t('viewer.chrome.tableHalf')}" aria-label="${t('viewer.chrome.tableHalf')}">${ICON_HALF}<span class="vofficefit-half">${t('viewer.chrome.halfShort')}</span>${ICON_WIDE}<span class="vofficefit-wide">${t('viewer.chrome.wideShort')}</span></button>`;
}
const typing = (e) => {
    const el = e.composedPath?.()[0] || e.target;
    return !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
};
function paintOfficeTips() {
    const half = 'officeHalf' in document.body.dataset;
    document.querySelectorAll('[data-voffice]').forEach((b) => {
        b.title = b.getAttribute(half ? 'data-tip-wide' : 'data-tip-half');
        b.setAttribute('aria-label', b.title);
    });
}
if (typeof document !== 'undefined') {
    try {
        applyOfficeHalf(localStorage.getItem(OFFICE_KEY) === '1');
    }
    catch { }
    document.addEventListener('click', (e) => {
        const office = e.target.closest?.('[data-voffice]');
        if (office) {
            const half = !('officeHalf' in document.body.dataset);
            applyOfficeHalf(half);
            try {
                localStorage.setItem(OFFICE_KEY, half ? '1' : '0');
            }
            catch { }
            paintOfficeTips();
            return;
        }
        const btn = e.target.closest?.('[data-vchrome]');
        if (!btn)
            return;
        toggle(btn.dataset.vchrome);
        document.querySelectorAll('[data-vchrome="sheet"]').forEach((b) => {
            b.title = b.getAttribute(viewerChrome() === 'sheet' ? 'data-tip-back' : 'data-tip-sheet');
            b.setAttribute('aria-label', b.title);
        });
    });
    window.addEventListener('keydown', (e) => {
        if (e.ctrlKey || e.metaKey || e.altKey || typing(e))
            return;
        if (!document.querySelector('.viewer[data-chrome]') || document.querySelector('.modal-back, .pzm'))
            return;
        // В карточке F — «Во всю высоту» (kernel/viewer/keys.js), панель при этом остаётся.
        if (e.code === 'KeyF' && !document.body.dataset.module) {
            e.preventDefault();
            toggle('hidden');
            return;
        }
        if (e.key === 'Escape' && viewerChrome() !== BAR) {
            e.preventDefault();
            e.stopImmediatePropagation();
            setChrome(BAR);
        }
    }, true);
}
const MORE_ICON = '<svg viewBox="0 0 20 20" width="16" height="16" fill="currentColor" aria-hidden="true"><circle cx="4.5" cy="10" r="1.6"/><circle cx="10" cy="10" r="1.6"/><circle cx="15.5" cy="10" r="1.6"/></svg>';
const PAGING = '[data-vprev],[data-vpage],[data-vnext]';
const ZOOM = '[data-vzoom-],[data-zoomlabel],[data-vzoom\\+]';
const SHEET_TOOLS = '[data-vrot],[data-vfit],[data-vhand]';
const desktop = () => typeof matchMedia === 'function' && matchMedia('(min-width: 768px)').matches;
const el = (tag, cls, html = '') => { const n = document.createElement(tag); n.className = cls; n.innerHTML = html; return n; };
const capOf = (b) => String(b.getAttribute('aria-label') || b.getAttribute('title') || '').split(/\s[—–-]\s/)[0].trim();
const SHORT = [['[data-vedit]', 'viewer.tool.edit'], ['[data-vunlink]', 'viewer.tool.unlink'], ['[data-attach-to-open]', 'viewer.tool.attach'], ['[data-varchive]', 'viewer.tool.archive']];
function tile(btn) {
    btn.classList.add('vm-tile');
    const short = SHORT.find(([sel]) => btn.matches(sel));
    btn.dataset.cap = short ? t(short[1]) : capOf(btn);
    return btn;
}
function moreSection(key, title) {
    const sec = el('div', 'vm-sec', `<div class="vm-h">${title}</div><div class="vm-grid"></div>`);
    sec.dataset.sec = key;
    return sec;
}
export function prepareCardViewer(viewer) {
    if (desktop() && viewer.matches('body[data-module] .split > .viewer'))
        pillify(viewer);
}
export function placeFileActions(source, target, before = null) {
    if (!source || !target)
        return;
    const open = source.querySelector('[data-view-window]');
    const save = source.querySelector('a.tool-btn[download]');
    if (open)
        target.insertBefore(open, before);
    if (!save)
        return;
    if (filesLocked()) {
        save.remove();
        return;
    }
    if (!save.title)
        save.title = save.getAttribute('aria-label') || t('pages.download');
    target.insertBefore(save, before);
}
function pillify(viewer) {
    const head = viewer.querySelector(':scope > .vhead');
    if (!head || head.dataset.pills)
        return;
    head.dataset.pills = '1';
    viewer.classList.add('pills');
    const mode = head.querySelector(':scope > .vmode');
    const doc = el('div', 'vp vp-doc');
    const burger = mode && mode.querySelector('.vburger');
    if (burger)
        doc.appendChild(burger);
    const picker = head.querySelector(':scope > .vpk');
    if (picker)
        doc.appendChild(picker);
    // Название снимка или «Два документа рядом» — рядом с кнопкой выбора
    const caption = mode && mode.querySelector('.vtitle');
    if (caption && viewer.querySelector('.photo-page, .cmp-body'))
        doc.appendChild(caption);
    const corner = el('div', 'vp vp-corner');
    placeFileActions(head.querySelector(':scope > .vtoolbar'), corner);
    ['.vofficefit', '.vchrome-up', '.vclose'].forEach((sel) => { const b = mode && mode.querySelector(sel); if (b)
        corner.appendChild(b); });
    const modes = el('div', 'vp vp-modes', '<span class="vp-knob" aria-hidden="true"></span>');
    const mb = mode ? [...mode.querySelectorAll('.vmode-btn')] : [];
    mb.forEach((b) => modes.appendChild(b));
    head.prepend(doc);
    head.appendChild(corner);
    if (mb.length > 1)
        head.appendChild(modes);
    if (modes.isConnected)
        placeKnob(modes, 'resume');
    pillToolbar(viewer, head);
    railify(viewer);
}
function pillToolbar(viewer, head) {
    const bar = head.querySelector(':scope > .vtoolbar');
    if (!bar)
        return;
    const more = el('div', 'tool-group vmore', `<button type="button" class="tool-btn" data-vmore aria-expanded="false" title="${t('pages.more')}" aria-label="${t('pages.more')}">${MORE_ICON}</button><div class="vmore-menu" role="menu"></div>`);
    const menu = more.querySelector('.vmore-menu');
    const zoomSec = moreSection('zoom', t('viewer.more.zoom'));
    const sheetSec = moreSection('sheet', t('viewer.more.sheet'));
    const docSec = moreSection('doc', viewer.querySelector('.photo-page') ? t('cards.photo') : t('viewer.more.doc'));
    zoomSec.hidden = true;
    menu.append(zoomSec, sheetSec, docSec);
    const docGrid = docSec.querySelector('.vm-grid');
    const sheet = el('div', 'tool-group vp-sheet');
    bar.querySelectorAll(SHEET_TOOLS).forEach((b) => sheet.appendChild(b));
    [...bar.querySelectorAll(':scope > .tool-group')].forEach((g) => {
        if (g.querySelector(PAGING) || g.querySelector(ZOOM) || g.classList.contains('ox-tsearch'))
            return;
        g.querySelectorAll('.tool-btn').forEach((b) => { if (filesLocked() && b.matches(FILE_ACTIONS))
            b.remove();
        else
            docGrid.appendChild(tile(b)); });
        g.remove();
    });
    bar.querySelectorAll(':scope > .tool-group').forEach((g) => { if (!g.children.length)
        g.remove(); });
    if (sheet.children.length)
        bar.appendChild(sheet);
    sheetSec.hidden = true;
    if (!docGrid.children.length)
        docSec.hidden = true;
    menu.querySelectorAll('.vm-tile').forEach((b, i) => b.style.setProperty('--i', i));
    bar.appendChild(more);
    if (!bar.querySelector('.tool-group'))
        bar.remove();
}
const mimeOf = (n) => (n && n.dataset.vfmime) || '';
export function docsFilePicker(title, mime, tabBtns) {
    const doc = el('div', 'vp vp-doc');
    const box = el('div', 'vpk');
    const burger = tabBtns.length > 1 ? '<span class="vpk-burger" aria-hidden="true"><svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 6h12M4 10h12M4 14h12"/></svg></span>' : '';
    const meta = tabBtns.length > 1 ? `${tabBtns.findIndex((b) => b.classList.contains('active')) + 1} / ${tabBtns.length}` : '';
    const safe = (x) => String(x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    box.innerHTML = `<button type="button" class="vpk-btn"${tabBtns.length > 1 ? ' data-vp-doc' : ''} title="${safe(title)}">${burger}${fileTypeHTML({ name: title, mime: mime })}<span class="vpk-nm"><b>${safe(title)}</b>${meta ? `<span>${safe(meta)}</span>` : ''}</span></button>`;
    if (tabBtns.length > 1) {
        const pop = el('div', 'vpk-pop', '<div class="vpk-list"></div>');
        const list = pop.querySelector('.vpk-list');
        tabBtns.forEach((b, i) => {
            const name = b.textContent.trim();
            const row = el('div', `vpk-it${b.classList.contains('active') ? ' cur' : ''}`);
            row.style.setProperty('--i', i);
            row.dataset.edge = 'slate';
            const rowLine = el('div', 'vpk-row');
            b.className = 'vpk-open';
            b.innerHTML = `${fileTypeHTML({ name, mime: mimeOf(b) })}<span class="vpk-tx"><b>${safe(name)}</b></span>`;
            rowLine.appendChild(b);
            if (row.classList.contains('cur'))
                rowLine.appendChild(el('span', 'vpk-now', `● ${safe(t('viewer.pick.onScreen'))}`));
            row.appendChild(rowLine);
            list.appendChild(row);
        });
        box.appendChild(pop);
    }
    doc.appendChild(box);
    return doc;
}
export function pillifyDocs(viewer) {
    const heading = viewer.querySelector(':scope > .vdoc-heading');
    if (!heading || viewer.querySelector(':scope > .vhead'))
        return;
    viewer.classList.add('pills');
    const head = el('div', 'vhead');
    head.dataset.pills = '1';
    const titleEl = heading.querySelector('.vtitle');
    const title = (titleEl || {}).textContent || '';
    const tabs = viewer.querySelector(':scope > .vtabs');
    const tabBtns = tabs ? [...tabs.querySelectorAll('[data-vftab]')] : [];
    const doc = docsFilePicker(title, mimeOf(titleEl), tabBtns);
    const corner = el('div', 'vp vp-corner');
    const parts = el('div', 'vmode', chromeButtonHTML());
    placeFileActions(heading, corner);
    corner.appendChild(parts.querySelector('.vchrome-up'));
    const close = heading.querySelector('[data-vdoc-close]');
    if (close)
        corner.appendChild(close);
    [...parts.children].forEach((b) => { if (!b.matches('.vunfold'))
        b.remove(); });
    head.appendChild(parts);
    viewer.dataset.chrome = viewerChrome() === 'hidden' ? 'hidden' : BAR;
    head.appendChild(doc);
    const bar = viewer.querySelector(':scope > .vtoolbar');
    if (bar)
        head.appendChild(bar);
    head.appendChild(corner);
    heading.remove();
    if (tabs)
        tabs.remove();
    viewer.prepend(head);
    pillToolbar(viewer, head);
    const rail = viewer.querySelector(':scope > .vbody > .vrail');
    if (rail && !rail.querySelector('[data-vrail-toggle]')) {
        rail.prepend(el('div', 'vrail-toggle'));
        rail.firstChild.dataset.vrailToggle = '';
        rail.classList.toggle('collapsed', docsRailOff());
    }
    railify(viewer);
}
const DOCS_RAIL_KEY = 'inside.docsRailOff';
function docsRailOff() {
    try {
        return localStorage.getItem(DOCS_RAIL_KEY) === '1';
    }
    catch {
        return false;
    }
}
let railWas = null;
let railClicked = false;
function railify(viewer) {
    const rail = viewer.querySelector(':scope > .vbody > .vrail');
    if (!rail)
        return;
    const toggle = rail.querySelector('[data-vrail-toggle]');
    const total = rail.querySelectorAll('[data-vthumb]').length;
    if (toggle) {
        toggle.innerHTML = `<span class="vr-pg">${t('viewer.rail.page')} <b data-vr-cur>1</b> / ${total}</span><svg class="vr-chev" viewBox="0 0 20 20" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 5l-5 5 5 5"/></svg>`;
        toggle.title = t('viewer.rail.hide');
    }
    syncRailPage(rail);
    const closed = rail.classList.contains('collapsed');
    if (railClicked && railWas !== null && railWas !== closed && !motionCalm() && typeof rail.animate === 'function') {
        const spring = { duration: 520, easing: 'cubic-bezier(.3,1.25,.45,1)' };
        rail.animate(closed
            ? [{ width: '134px', height: `${rail.parentElement.clientHeight - 140}px`, borderRadius: '18px' }, { width: `${rail.offsetWidth}px`, height: `${rail.offsetHeight}px`, borderRadius: '999px' }]
            : [{ width: '132px', height: '38px', borderRadius: '999px', opacity: 0.8 }, { width: `${rail.offsetWidth}px`, height: `${rail.offsetHeight}px`, borderRadius: '18px', opacity: 1 }], spring);
    }
    railWas = closed;
    railClicked = false;
}
function syncRailPage(rail) {
    const cur = rail.querySelector('.vthumb.active');
    const out = rail.querySelector('[data-vr-cur]');
    if (cur && out)
        out.textContent = cur.dataset.vthumb;
}
let lastKnob = null;
export function modeMotion(viewer, mode) {
    if (!viewer || typeof viewer.animate !== 'function' || motionCalm())
        return;
    const spring = { duration: 560, easing: 'cubic-bezier(.3,1.25,.45,1)', fill: 'backwards' };
    if (mode === 'compare') {
        const cols = viewer.querySelectorAll('.cmp-col');
        if (cols[0])
            cols[0].animate([{ transform: 'translateX(28%) scale(.97)', opacity: 0.7 }, { transform: 'none', opacity: 1 }], spring);
        if (cols[1])
            cols[1].animate([{ transform: 'translateX(-45%) scale(.94)', opacity: 0 }, { transform: 'none', opacity: 1 }], { ...spring, delay: 50 });
        return;
    }
    const body = viewer.querySelector(':scope > .vbody .vstage') || viewer.querySelector(':scope > .vbody');
    if (body)
        body.animate([{ transform: 'scale(.92)', opacity: 0.4, transformOrigin: '50% 30%' }, { transform: 'none', opacity: 1, transformOrigin: '50% 30%' }], spring);
}
export function placeKnob(modes, how = 'animate') {
    if (!modes || !modes.isConnected)
        return;
    const knob = modes.querySelector('.vp-knob');
    const on = modes.querySelector('.vmode-btn.active');
    if (!knob)
        return;
    if (!on) {
        knob.style.opacity = '0';
        return;
    }
    const to = { left: on.offsetLeft, width: on.offsetWidth };
    if (how === 'resume') {
        const from = lastKnob || to;
        knob.style.transition = 'none';
        knob.style.left = `${from.left}px`;
        knob.style.width = `${from.width}px`;
        void knob.offsetWidth;
        knob.style.transition = '';
    }
    knob.style.opacity = '1';
    knob.style.left = `${to.left}px`;
    knob.style.width = `${to.width}px`;
    lastKnob = to;
}
function placeBottom(viewer) {
    if (!viewer || !viewer.classList.contains('pills'))
        return;
    const vr = viewer.getBoundingClientRect();
    viewer.style.setProperty('--vp-bottom', `${Math.max(0, Math.round(vr.bottom - innerHeight)) + 16}px`);
    const row = [...viewer.querySelectorAll(':scope > .vhead > .vp-doc, :scope > .vhead > .vtoolbar, :scope > .vhead > .vp-corner')]
        .reduce((m, n) => Math.max(m, n.getBoundingClientRect().bottom), 0);
    if (row)
        viewer.style.setProperty('--vp-row', `${Math.round(row - vr.top)}px`);
    const seen = Math.min(vr.bottom, innerHeight) - vr.top;
    const modes = viewer.querySelector(':scope > .vhead > .vp-modes');
    const reserve = modes ? modes.offsetHeight + 28 : 16;
    viewer.style.setProperty('--vp-room', `${Math.max(160, Math.round(seen - (row ? row - vr.top : 54) - 12 - reserve))}px`);
}
export function fitToolbar(viewer) {
    placeBottom(viewer);
    const head = viewer && viewer.querySelector(':scope > .vhead');
    const bar = head && head.querySelector(':scope > .vtoolbar');
    if (!bar || !viewer.classList.contains('pills') || viewer.dataset.chrome === 'hidden' || !bar.offsetWidth)
        return;
    const more = bar.querySelector(':scope > .vmore');
    if (!more)
        return;
    const zoomSec = more.querySelector('[data-sec="zoom"]');
    const sheetSec = more.querySelector('[data-sec="sheet"]');
    const sheet = bar.querySelector(':scope > .vp-sheet') || (() => { const g = el('div', 'tool-group vp-sheet'); bar.insertBefore(g, more); return g; })();
    zoomSec.querySelectorAll(':scope .vm-grid > .tool-group').forEach((g) => bar.insertBefore(g, sheet));
    sheetSec.querySelectorAll(':scope .vm-grid > *').forEach((b) => { b.classList.remove('vm-tile'); sheet.appendChild(b); });
    zoomSec.hidden = true;
    sheetSec.hidden = true;
    const docSec = more.querySelector('[data-sec="doc"]');
    const doc = head.querySelector(':scope > .vp-doc');
    const corner = head.querySelector(':scope > .vp-corner');
    const left = doc ? doc.getBoundingClientRect().right + 8 : viewer.getBoundingClientRect().left + 8;
    const right = corner ? corner.getBoundingClientRect().left - 8 : viewer.getBoundingClientRect().right - 8;
    head.classList.toggle('vp-compact', head.clientWidth < 510 && !!bar.querySelector('[data-vpage]'));
    const layout = getComputedStyle(head);
    const room = layout.display === 'grid'
        ? head.clientWidth - parseFloat(layout.paddingLeft) - parseFloat(layout.paddingRight) - 2 * parseFloat(layout.columnGap)
            - 2 * Math.max(48, corner?.offsetWidth || 0, viewer.closest('.split') ? doc?.offsetWidth || 0 : 0)
        : right - left;
    const over = () => bar.scrollWidth + 2 > room + 0.5;
    const toSheet = (sel) => {
        const btns = [...sheet.querySelectorAll(sel)];
        btns.forEach((b) => sheetSec.querySelector('.vm-grid').appendChild(tile(b)));
        if (btns.length) {
            sheetSec.hidden = false;
            more.hidden = false;
        }
    };
    sheet.hidden = !sheet.children.length;
    more.hidden = docSec.hidden;
    bar.classList.remove('vp-tight');
    if (over())
        toSheet('[data-vfit],[data-vhand]');
    if (over())
        bar.classList.add('vp-tight');
    if (over()) {
        bar.classList.remove('vp-tight');
        [...bar.querySelectorAll(':scope > .tool-group')].filter((g) => g !== more && g !== sheet && !g.querySelector(PAGING) && !g.classList.contains('ox-tsearch'))
            .forEach((g) => zoomSec.querySelector('.vm-grid').appendChild(g));
        zoomSec.hidden = !zoomSec.querySelector('.vm-grid').children.length;
        if (!zoomSec.hidden)
            more.hidden = false;
    }
    if (over())
        toSheet('[data-vrot]');
    sheet.hidden = !sheet.children.length;
    more.hidden = zoomSec.hidden && sheetSec.hidden && docSec.hidden;
}
const DOCS_VIEWER = ':is(.dd-main, .idoc-view, .icq-view) > .viewer, body[data-page="docs"] .viewer';
const pillViewers = () => (desktop() ? [...document.querySelectorAll(`.split > .viewer, ${DOCS_VIEWER}`)] : []);
const pillOne = (v) => (v.matches(DOCS_VIEWER) ? pillifyDocs(v) : pillify(v));
const fitAll = () => pillViewers().forEach((v) => { pillOne(v); fitToolbar(v); });
let fitQueued = false;
const queueFit = () => { if (fitQueued)
    return; fitQueued = true; setTimeout(() => { fitQueued = false; fitAll(); }, 0); };
if (typeof document !== 'undefined' && typeof MutationObserver === 'function') {
    const watched = new WeakSet();
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(queueFit) : null;
    new MutationObserver((records) => {
        const added = records.some((r) => [...r.addedNodes].some((n) => n.nodeType === 1 && (n.matches?.('.viewer, .vhead, .vtoolbar, .vdoc-heading') || n.querySelector?.('.vhead, .vdoc-heading'))));
        records.forEach((r) => { if (r.type === 'attributes' && r.target.classList?.contains('vthumb')) {
            const rail = r.target.closest('.vrail');
            if (rail)
                syncRailPage(rail);
        } });
        if (!added)
            return;
        pillViewers().forEach((v) => {
            pillOne(v);
            if (ro && !watched.has(v)) {
                watched.add(v);
                ro.observe(v);
            }
        });
        queueFit();
    }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', queueFit);
    document.addEventListener('click', (e) => { if (e.target.closest?.('[data-vrail-toggle]'))
        railClicked = true; }, true);
    document.addEventListener('click', (e) => {
        const btn = e.target.closest?.(`${DOCS_VIEWER} [data-vrail-toggle]`);
        if (!btn)
            return;
        const rail = btn.closest('.vrail');
        const off = rail.classList.toggle('collapsed');
        try {
            localStorage.setItem(DOCS_RAIL_KEY, off ? '1' : '0');
        }
        catch { }
        btn.title = t(off ? 'cards.showThumbnails' : 'viewer.rail.hide');
        railWas = !off;
        railify(btn.closest('.viewer'));
        pillViewers().forEach(fitToolbar);
    });
    document.addEventListener('scroll', () => pillViewers().forEach(placeBottom), { capture: true, passive: true });
    const closeMenus = (except) => {
        document.querySelectorAll('.vmore.open, .vp-doc.open').forEach((m) => {
            if (except && m.contains(except))
                return;
            m.classList.remove('open');
            m.querySelector('[data-vmore]')?.setAttribute('aria-expanded', 'false');
        });
    };
    document.addEventListener('click', (e) => {
        const docBtn = e.target.closest?.('[data-vp-doc]');
        const moreBtn = e.target.closest?.('[data-vmore]');
        const chip = e.target.closest?.('[data-vpk-chip]');
        if (chip) {
            const box = chip.closest('.vpk');
            box.querySelectorAll('[data-vpk-chip]').forEach((c) => c.classList.toggle('on', c === chip));
            filterPicker(box);
            return;
        }
        const inPicker = e.target.closest?.('.vpk-pop');
        if (inPicker && !e.target.closest('button, a'))
            return;
        if (!docBtn && !moreBtn)
            closeMenus();
        if (docBtn) {
            const box = docBtn.closest('.vp-doc');
            const open = !box.classList.contains('open');
            closeMenus(box);
            box.classList.toggle('open', open);
            if (open)
                setTimeout(() => box.querySelector('[data-vpk-q]')?.focus({ preventScroll: true }), 60);
            return;
        }
        if (!moreBtn)
            return;
        const more = moreBtn.closest('.vmore');
        const open = !more.classList.contains('open');
        closeMenus(more);
        more.classList.toggle('open', open);
        moreBtn.setAttribute('aria-expanded', String(open));
    });
    document.addEventListener('input', (e) => {
        if (e.target.matches?.('[data-vpk-q]'))
            filterPicker(e.target.closest('.vpk'));
    });
    document.addEventListener('keydown', (e) => {
        if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey && !typing(e)) {
            const box = document.querySelector('.split > .viewer.pills .vp-doc');
            if (box && box.querySelector('[data-vpk-q]')) {
                e.preventDefault();
                closeMenus(box);
                box.classList.add('open');
                setTimeout(() => box.querySelector('[data-vpk-q]').focus({ preventScroll: true }), 60);
                return;
            }
        }
        if (e.key !== 'Escape')
            return;
        const open = document.querySelector('.vmore.open, .vp-doc.open');
        if (!open)
            return;
        e.preventDefault();
        e.stopImmediatePropagation();
        closeMenus();
    }, true);
}
