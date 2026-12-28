import { t as translate } from '../localization/index.js';
const MIN_W = 46;
const FLEX_BASIS = 240;
const flexBasis = (col) => Math.max(FLEX_BASIS, (col && col.minWidth) || 0);
const FLEX_MIN = 190;
export const colVar = (key) => '--cw-' + String(key).replace(/[^\w-]/g, '_');
export function orderedColumns(defs, order) {
    const byKey = new Map(defs.map((c) => [c.key, c]));
    const first = defs.findIndex((c) => !c.fixed);
    const last = defs.length - 1 - [...defs].reverse().findIndex((c) => !c.fixed);
    const lead = first < 0 ? defs.filter((c) => c.fixed) : defs.slice(0, first).filter((c) => c.fixed);
    const tail = first < 0 ? [] : defs.slice(last + 1).filter((c) => c.fixed);
    const moving = (order || []).map((k) => byKey.get(k)).filter((c) => c && !c.fixed);
    return [...lead, ...moving, ...tail];
}
const movableKeys = (defs) => defs.filter((c) => !c.fixed).map((c) => c.key);
const rigid = (c) => !!(c.fixed || c.tool);
function readJson(key) {
    try {
        const v = JSON.parse(localStorage.getItem(key) || 'null');
        return v && typeof v === 'object' ? v : null;
    }
    catch {
        return null;
    }
}
export function loadColumns(key, defs, defaults) {
    const saved = readJson(key);
    const movable = movableKeys(defs);
    if (!saved)
        return { order: normalizeOrder(defs, null, defaults), widths: {} };
    const known = Array.isArray(saved.known) ? saved.known : [];
    const order = normalizeOrder(defs, saved.order, defaults);
    for (const col of defs) {
        if (col.fixed || known.includes(col.key) || order.includes(col.key))
            continue;
        const at = order.indexOf(col.insertBefore);
        order.splice(at < 0 ? order.length : at, 0, col.key);
    }
    const widths = {};
    if (saved.widths && typeof saved.widths === 'object') {
        movable.forEach((k) => { if (typeof saved.widths[k] === 'number')
            widths[k] = saved.widths[k]; });
    }
    return { order, widths };
}
export function saveColumns(key, defs, order, widths) {
    try {
        localStorage.setItem(key, JSON.stringify({
            v: 1, order, widths: widths || {}, known: movableKeys(defs),
        }));
    }
    catch { }
}
export function clearColumns(key) {
    try {
        localStorage.removeItem(key);
    }
    catch { }
}
export function normalizeOrder(defs, order, defaults) {
    const known = new Set(movableKeys(defs));
    const kept = (order || []).filter((k) => known.has(k));
    if (!kept.length)
        return (defaults || movableKeys(defs)).filter((k) => known.has(k));
    return kept;
}
function toggleColumn(defs, order, key, on) {
    if (!on)
        return order.filter((k) => k !== key);
    if (order.includes(key))
        return order.slice();
    const all = movableKeys(defs);
    const target = all.indexOf(key);
    const out = order.slice();
    let at = out.length;
    for (let i = 0; i < out.length; i++) {
        if (all.indexOf(out[i]) > target) {
            at = i;
            break;
        }
    }
    out.splice(at, 0, key);
    return out;
}
function moveColumn(order, key, before) {
    const out = order.filter((k) => k !== key);
    const at = before == null ? out.length : out.indexOf(before);
    out.splice(at < 0 ? out.length : at, 0, key);
    return out;
}
export function columnWidth(col, widths) {
    const w = widths && widths[col.key];
    return w == null ? (col.width || 0) : w;
}
export function columnVarsStyle(cols, widths) {
    return cols
        .map((c) => [c, columnWidth(c, widths)])
        .filter(([, w]) => w > 0)
        .map(([c, w]) => `${colVar(c.key)}:${w}px`)
        .join(';');
}
export function cellStyle(col, widths) {
    const v = `var(${colVar(col.key)}, ${columnWidth(col, widths) || flexBasis(col)}px)`;
    return `width:${v};flex:0 0 ${v}`;
}
function touchScreen() {
    try {
        return typeof matchMedia === 'function' && matchMedia('(any-pointer:coarse)').matches;
    }
    catch {
        return false;
    }
}
export function fitWidths(cols, widths, avail, { keepDefaults = touchScreen() } = {}) {
    const movable = cols.filter((c) => !rigid(c));
    if (!movable.length || avail <= 0)
        return {};
    const locked = cols.filter(rigid)
        .reduce((a, c) => a + (columnWidth(c, widths) || c.width || 0), 0);
    avail -= locked;
    if (avail <= 0)
        return {};
    const w = movable.map((c) => columnWidth(c, widths) || c.width || flexBasis(c));
    const floor = (c) => c.minWidth || (keepDefaults ? c.width || FLEX_MIN : ((c.width || 0) ? MIN_W : FLEX_MIN));
    const mins = movable.map((c, i) => Math.min(floor(c), w[i]));
    const rubber = movable.findIndex((c) => !(c.width || 0) && !(widths && widths[c.key] != null));
    const diff = Math.round(avail - w.reduce((a, x) => a + x, 0));
    if (rubber >= 0 && diff > 0) {
        w[rubber] += diff;
    }
    else if (diff < 0) {
        const slack = w.map((x, i) => Math.max(0, x - mins[i]));
        const room = slack.reduce((a, x) => a + x, 0);
        let need = Math.min(-diff, room);
        if (need > 0) {
            const share = need;
            slack.forEach((sl, i) => {
                if (sl <= 0 || need <= 0)
                    return;
                const take = Math.min(need, Math.round((share * sl) / room));
                w[i] -= take;
                need -= take;
            });
            for (let i = 0; need > 0 && i < w.length; i += 1) {
                const take = Math.min(need, w[i] - mins[i]);
                if (take > 0) {
                    w[i] -= take;
                    need -= take;
                }
            }
        }
    }
    const out = {};
    movable.forEach((c, i) => { out[c.key] = w[i]; });
    return out;
}
export function applyFit(box, cols, widths, reserve = 0) {
    const viewport = box.querySelector('.dtbl-viewport');
    const gutter = viewport ? viewport.offsetWidth - viewport.clientWidth : 0;
    const fit = fitWidths(cols, widths, box.clientWidth - reserve - gutter);
    Object.entries(fit).forEach(([k, v]) => box.style.setProperty(colVar(k), v + 'px'));
    const total = cols.reduce((a, c) => a + (fit[c.key] ?? (columnWidth(c, widths) || c.width || flexBasis(c))), reserve);
    box.style.setProperty('--table-min', Math.round(total) + 'px');
    return fit;
}
export function colGroupHTML(cols, widths) {
    const cells = cols.map((c) => {
        const w = columnWidth(c, widths) || c.width || 0;
        return w > 0 ? `<col style="width:var(${colVar(c.key)}, ${w}px)">` : '<col>';
    });
    return `<colgroup>${cells.join('')}</colgroup>`;
}
export function headAttrs(col) {
    return `data-col="${col.key}"${col.fixed || col.pinned ? '' : ' draggable="true"'}`;
}
export const colLabelHTML = (col) => `<span class="col-label">${col.label}</span>`;
export const resizeGripHTML = (col, isLast) => {
    void isLast;
    return rigid(col) ? '' : `<span class="col-grip" data-col-grip="${col.key}" title="${translate('cards.resizeWidth')}"></span>`;
};
export function bindColumnResize(scope, opts) {
    const { rootSel, cols, onCommit } = opts;
    scope.$$('[data-col-grip]').forEach((grip) => {
        grip.addEventListener('pointerdown', (e) => {
            e.preventDefault();
            e.stopPropagation();
            const box = scope.$(rootSel);
            const th = grip.closest('[data-col]');
            if (!box || !th)
                return;
            const byKey = new Map(cols.map((c) => [c.key, c]));
            const keyL = th.dataset.col;
            const minOf = (key, shown) => Math.min((byKey.get(key) || {}).minWidth || MIN_W, shown);
            const wL = Math.round(th.getBoundingClientRect().width);
            const minL = minOf(keyL, wL);
            const total0 = parseFloat(box.style.getPropertyValue('--table-min')) || 0;
            const x0 = e.clientX;
            let d = 0;
            const draggable = th.getAttribute('draggable');
            th.setAttribute('draggable', 'false');
            try {
                grip.setPointerCapture(e.pointerId);
            }
            catch { }
            box.classList.add('col-resizing');
            grip.classList.add('active');
            let frame = 0;
            const paint = () => {
                frame = 0;
                box.style.setProperty(colVar(keyL), (wL + d) + 'px');
                if (total0)
                    box.style.setProperty('--table-min', (total0 + d) + 'px');
            };
            const move = (ev) => {
                d = Math.max(minL - wL, Math.round(ev.clientX - x0));
                if (!frame)
                    frame = requestAnimationFrame(paint);
            };
            let done = false;
            const up = () => {
                if (done)
                    return;
                done = true;
                if (frame) {
                    cancelAnimationFrame(frame);
                    paint();
                }
                try {
                    grip.releasePointerCapture(e.pointerId);
                }
                catch { }
                grip.removeEventListener('pointermove', move);
                grip.removeEventListener('pointerup', up);
                grip.removeEventListener('pointercancel', up);
                grip.removeEventListener('lostpointercapture', up);
                if (draggable == null)
                    th.removeAttribute('draggable');
                else
                    th.setAttribute('draggable', draggable);
                box.classList.remove('col-resizing');
                grip.classList.remove('active');
                if (!d)
                    return;
                const patch = {};
                th.parentElement.querySelectorAll('[data-col]').forEach((cell) => {
                    const k = cell.dataset.col;
                    patch[k] = k === keyL ? wL + d : Math.round(cell.getBoundingClientRect().width);
                });
                onCommit(patch);
                const swallow = (ev) => { ev.preventDefault(); ev.stopPropagation(); };
                th.addEventListener('click', swallow, { capture: true, once: true });
                setTimeout(() => th.removeEventListener('click', swallow, { capture: true }), 400);
            };
            grip.addEventListener('pointermove', move);
            grip.addEventListener('pointerup', up);
            grip.addEventListener('pointercancel', up);
            grip.addEventListener('lostpointercapture', up);
        });
    });
}
export function bindColumnReorder(scope, opts) {
    const { headSel, order, onCommit } = opts;
    let dragKey = null;
    scope.$$(`${headSel} [data-col][draggable="true"]`).forEach((th) => {
        const key = th.dataset.col;
        th.addEventListener('dragstart', (e) => {
            if (e.target.closest('[data-col-grip]')) {
                e.preventDefault();
                return;
            }
            dragKey = key;
            e.dataTransfer.setData('text/plain', key);
            e.dataTransfer.effectAllowed = 'move';
            th.classList.add('col-dragging');
        });
        th.addEventListener('dragend', () => {
            dragKey = null;
            th.classList.remove('col-dragging');
            scope.$$('[data-col]').forEach((x) => x.classList.remove('col-drop'));
        });
        th.addEventListener('dragover', (e) => {
            if (!dragKey || dragKey === key)
                return;
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            th.classList.add('col-drop');
        });
        th.addEventListener('dragleave', () => th.classList.remove('col-drop'));
        th.addEventListener('drop', (e) => {
            if (!dragKey)
                return;
            e.preventDefault();
            e.stopPropagation();
            th.classList.remove('col-drop');
            const from = e.dataTransfer.getData('text/plain') || dragKey;
            if (!from || from === key)
                return;
            onCommit(moveColumn(order, from, key));
        });
    });
}
export function columnsButtonHTML(title = translate('cards.columnsOrder')) {
    return `<button class="cols-btn" data-dd-toggle title="${title}"
    aria-label="${translate('cards.columns')}">⋮⋮</button>`;
}
const colpState = { q: '', flip: null };
const plain = (s) => String(s ?? '').replace(/<[^>]*>/g, '');
const attr = (s) => plain(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const SEARCH_FROM = 8;
export function densityCardsHTML({ value, title, options }) {
    return `<div class="colp-cap"><span>${title}</span></div>
    <div class="colp-dens" role="radiogroup" aria-label="${attr(title)}">${options.map((o) => `<button type="button" role="radio" data-density="${o.key}"
      aria-checked="${o.key === value}"><i style="--h:${o.h}px;--g:${o.gap}px" aria-hidden="true"><b></b><b></b><b></b></i><span>${o.label}</span>${o.sub ? `<small>${o.sub}</small>` : ''}</button>`).join('')}</div>
    <div class="colp-hr"></div>`;
}
export function columnsMenuHTML(defs, order, opts = {}) {
    const title = opts.title || translate('cards.columns');
    const shown = orderedColumns(defs, order).filter((c) => !rigid(c));
    const hidden = defs.filter((c) => !rigid(c) && !order.includes(c.key));
    const q = defs.length >= SEARCH_FROM ? colpState.q.trim().toLowerCase() : '';
    const miss = (c) => !!q && !plain(c.label).toLowerCase().includes(q);
    const row = (c, on) => `<div class="col-opt colp-item ${on ? '' : 'off'}" data-colp-item="${c.key}" ${miss(c) ? 'hidden' : ''}>
    <span class="colp-grip" ${on ? 'data-colp-grip' : ''} aria-hidden="true"></span>
    <span class="colp-l ell" title="${attr(c.label)}">${c.label}</span>
    <label class="colp-sw"><input type="checkbox" role="switch" data-column="${c.key}" ${on ? 'checked' : ''} aria-label="${attr(c.label)}"><i></i></label>
  </div>`;
    return `<div class="colp" data-colp>
    ${opts.densityHTML || ''}
    <div class="colp-cap"><span>${title}</span>
      <button type="button" class="col-reset" data-col-reset title="${translate('cards.resetColumns')}">${translate('cards.resetLower')}</button></div>
    ${defs.length >= SEARCH_FROM ? `<label class="colp-search"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
      <input type="search" data-colp-q value="${attr(colpState.q)}" placeholder="${translate('cards.columnsSearch')}" aria-label="${translate('cards.columnsSearch')}" autocomplete="off"></label>` : ''}
    <div class="colp-list" data-colp-list>
      <div class="colp-grp">${translate('cards.columnsShown', { n: shown.length })}</div>
      ${shown.map((c) => row(c, true)).join('')}
      ${hidden.length ? `<div class="colp-grp">${translate('cards.hiddenLower')} · ${hidden.length}</div>` : ''}
      ${hidden.map((c) => row(c, false)).join('')}
    </div>
    <div class="colp-hint">${translate('cards.columnsDragHint')}</div>
  </div>`;
}
function snapRows(root) {
    const at = new Map();
    root.querySelectorAll('[data-colp-item]').forEach((el) => at.set(el.dataset.colpItem, el.getBoundingClientRect().top));
    return at;
}
function playFlip(root, before, ms = 420) {
    if (!before || typeof Element.prototype.animate !== 'function')
        return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        return;
    root.querySelectorAll('[data-colp-item]').forEach((el) => {
        const was = before.get(el.dataset.colpItem);
        if (was == null || el.hidden || el.classList.contains('lifted'))
            return;
        const dy = was - el.getBoundingClientRect().top;
        if (Math.abs(dy) > 1)
            el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: ms, easing: 'cubic-bezier(.2,.9,.25,1.08)' });
    });
}
const drag = { active: false, colp: null, onOrder: null, order: [], raf: 0 };
function headSnap() {
    const at = new Map();
    document.querySelectorAll('[data-col]').forEach((el) => { const r = el.getBoundingClientRect(); if (r.width)
        at.set(el.dataset.col, r.left); });
    return at;
}
function headFlip(before) {
    if (typeof Element.prototype.animate !== 'function')
        return;
    if (typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)
        return;
    document.querySelectorAll('[data-col]').forEach((el) => {
        const was = before.get(el.dataset.col);
        const now = el.getBoundingClientRect();
        if (was == null || !now.width)
            return;
        const dx = was - now.left;
        if (Math.abs(dx) > 1)
            el.animate([{ transform: `translateX(${dx}px)` }, { transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2,.9,.25,1)' });
    });
}
const shownOrder = (list) => {
    const shownKeys = [...list.querySelectorAll('[data-colp-item]:not(.off)')].map((el) => el.dataset.colpItem);
    const next = [...shownKeys];
    drag.order.forEach((k, i) => {
        if (shownKeys.includes(k))
            return;
        const prev = drag.order.slice(0, i).reverse().find((p) => next.includes(p));
        next.splice(prev == null ? 0 : next.indexOf(prev) + 1, 0, k);
    });
    return next;
};
function commitLive(list) {
    drag.raf = 0;
    const next = shownOrder(list);
    if (next.join() === drag.order.join())
        return;
    const before = headSnap();
    drag.order = next;
    drag.onOrder(next);
    headFlip(before);
}
function bindListDrag(list) {
    list.onpointerdown = (e) => {
        if (e.button > 0 || drag.active)
            return;
        const item = e.target.closest('[data-colp-item]:not(.off)');
        if (!item || e.target.closest('.colp-sw'))
            return;
        const onGrip = !!e.target.closest('[data-colp-grip]');
        if (!onGrip && e.pointerType !== 'mouse')
            return;
        e.preventDefault();
        const startY = e.clientY;
        let started = false;
        let grab = 0;
        const inList = (y) => y - list.getBoundingClientRect().top + list.scrollTop;
        const follow = (y) => { item.style.transform = `translateY(${inList(y) - grab - item.offsetTop}px)`; };
        const move = (ev) => {
            if (!started) {
                if (Math.abs(ev.clientY - startY) < 4)
                    return;
                started = true;
                drag.active = true;
                drag.colp = list.closest('.colp');
                grab = inList(startY) - item.offsetTop;
                item.classList.add('lifted');
                document.documentElement.classList.add('colp-dragging');
            }
            ev.preventDefault();
            const y = inList(ev.clientY) - grab + item.offsetHeight / 2;
            const peers = [...list.querySelectorAll('[data-colp-item]:not(.off):not([hidden])')].filter((p) => p !== item);
            const next = peers.find((p) => y < p.offsetTop + p.offsetHeight / 2) || null;
            const anchor = next || (peers.length ? peers[peers.length - 1].nextElementSibling : null);
            if (item.nextElementSibling !== anchor && anchor !== item) {
                const before = snapRows(list);
                if (next)
                    next.before(item);
                else if (peers.length)
                    peers[peers.length - 1].after(item);
                playFlip(list, before, 240);
                if (!drag.raf)
                    drag.raf = setTimeout(() => commitLive(list), 40);
            }
            follow(ev.clientY);
        };
        const up = () => {
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', up);
            window.removeEventListener('pointercancel', up);
            if (!started)
                return;
            document.documentElement.classList.remove('colp-dragging');
            if (drag.raf) {
                clearTimeout(drag.raf);
                drag.raf = 0;
                commitLive(list);
            }
            const from = item.style.transform;
            item.style.transform = '';
            item.classList.remove('lifted');
            if (from && typeof item.animate === 'function')
                item.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.9,.25,1.08)' });
            drag.active = false;
            drag.colp = null;
            setTimeout(() => drag.onOrder(drag.order.slice()), 270);
        };
        window.addEventListener('pointermove', move, { passive: false });
        window.addEventListener('pointerup', up);
        window.addEventListener('pointercancel', up);
    };
}
export function bindColumnsMenu(scope, opts) {
    const { defs, order, onOrder, onReset } = opts;
    drag.onOrder = onOrder;
    if (!drag.active)
        drag.order = order.slice();
    const fresh = scope.$('[data-colp]');
    if (drag.active && drag.colp && fresh && fresh !== drag.colp) {
        fresh.replaceWith(drag.colp);
        return;
    }
    const list = scope.$('[data-colp-list]');
    if (list && colpState.flip) {
        playFlip(list, colpState.flip);
        colpState.flip = null;
    }
    scope.$$('[data-column]').forEach((cb) => cb.onchange = (e) => {
        e.stopPropagation();
        if (list)
            colpState.flip = snapRows(list);
        onOrder(toggleColumn(defs, order, cb.dataset.column, cb.checked));
    });
    const q = scope.$('[data-colp-q]');
    if (q && list)
        q.oninput = () => {
            colpState.q = q.value;
            const needle = q.value.trim().toLowerCase();
            list.querySelectorAll('[data-colp-item]').forEach((el) => {
                el.hidden = !!needle && !el.querySelector('.colp-l').textContent.toLowerCase().includes(needle);
            });
        };
    if (list)
        bindListDrag(list);
    const reset = scope.$('[data-col-reset]');
    if (reset)
        reset.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            colpState.q = '';
            if (list)
                colpState.flip = snapRows(list);
            onReset();
        };
}
export function bindColumns(scope, opts) {
    bindColumnResize(scope, opts);
    bindColumnReorder(scope, opts);
    bindColumnsMenu(scope, opts);
}
const layouts = new Map();
export function tableLayout(key, defs, { selectable = false } = {}) {
    let l = layouts.get(key);
    if (!l) {
        const saved = loadColumns(key, defs);
        l = { key, order: saved.order, widths: saved.widths, observer: null };
        layouts.set(key, l);
    }
    l.defs = defs;
    let order = normalizeOrder(defs, l.order);
    if (!selectable)
        movableKeys(defs).forEach((k) => { if (!order.includes(k))
            order = toggleColumn(defs, order, k, true); });
    l.order = order;
    return l;
}
export const layoutColumns = (l) => orderedColumns(l.defs, l.order);
function saveLayout(l) {
    saveColumns(l.key, l.defs, l.order, l.widths);
}
export function resetLayout(l) {
    clearColumns(l.key);
    l.order = movableKeys(l.defs);
    l.widths = {};
}
export const forgetLayouts = () => layouts.clear();
export function layoutBoxAttrs(l) {
    const cols = layoutColumns(l);
    const min = cols.reduce((sum, c) => sum + (columnWidth(c, l.widths) || c.width || flexBasis(c)), 0);
    const vars = columnVarsStyle(cols, l.widths);
    return `data-col-box style="${vars ? `${vars};` : ''}--table-min:${Math.round(min)}px"`;
}
export function layoutColGroupHTML(l) {
    return `<colgroup>${layoutColumns(l).map((c) => {
        const w = columnWidth(c, l.widths) || c.width || 0;
        return `<col style="width:var(${colVar(c.key)}${w > 0 ? `, ${w}px` : ''})">`;
    }).join('')}</colgroup>`;
}
export function bindTableLayout(box, l, { onOrder = null, preserveWidths = false } = {}) {
    if (!box || !l)
        return;
    if (!box.hasAttribute('data-col-box'))
        box.setAttribute('data-col-box', '');
    const cols = layoutColumns(l);
    const scope = { root: box, $: (q) => (box.matches(q) ? box : box.querySelector(q)), $$: (q) => [...box.querySelectorAll(q)] };
    let lastW = 0;
    let frame = 0;
    const fit = () => {
        frame = 0;
        const w = box.clientWidth;
        if (w <= 0 || w === lastW || box.classList.contains('col-resizing'))
            return;
        lastW = w;
        const fitCols = preserveWidths ? cols.map((c) => l.widths[c.key] ? { ...c, minWidth: l.widths[c.key] } : c) : cols;
        applyFit(box, fitCols, l.widths);
    };
    fit();
    if (l.observer)
        l.observer.disconnect();
    l.observer = null;
    if (typeof ResizeObserver === 'function') {
        l.observer = new ResizeObserver(() => {
            if (!box.isConnected) {
                if (l.observer)
                    l.observer.disconnect();
                return;
            }
            if (!frame)
                frame = requestAnimationFrame(fit);
        });
        l.observer.observe(box);
    }
    bindColumnResize(scope, {
        rootSel: '[data-col-box]',
        cols,
        onCommit(patch) {
            cols.filter(rigid).forEach((c) => { delete patch[c.key]; });
            Object.assign(l.widths, patch);
            saveLayout(l);
        },
    });
    if (!onOrder)
        return;
    bindColumnReorder(scope, {
        headSel: box.querySelector('.dtbl-thead') ? '.dtbl-thead' : 'thead',
        order: l.order,
        onCommit(order) {
            l.order = normalizeOrder(l.defs, order);
            saveLayout(l);
            onOrder(l.order);
        },
    });
}
