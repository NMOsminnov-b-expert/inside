import { esc } from './dom.js';
import { loadLayout, saveLayout } from './layoutMemory.js';
import { branchedMenu } from './branchedMenu.js';
const LONG_BRANCH = 360;
import { t } from '../localization/index.js';
const CHEVRON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m6 3 5 5-5 5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
const FOLD_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="m10 3-5 5 5 5" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
const KEY_STEP = 16;
const KEY_STEP_BIG = 64;
const REACH = 48;
const attr = (s) => esc(String(s));
export function rubberBand(w, min, max) {
    const give = (d) => REACH * (1 - 1 / (d * 0.55 / REACH + 1));
    if (w < min)
        return min - give(min - w);
    if (w > max)
        return max + give(w - max);
    return w;
}
export function nodePath(nodes, id) {
    const walk = (list, trail) => {
        for (const n of list || []) {
            if (n.group != null || n.note != null || n.noteHtml != null)
                continue;
            const here = [...trail, n.label];
            if (String(n.id) === String(id))
                return here;
            const deeper = walk(typeof n.children === 'function' ? n.children() : n.children, here);
            if (deeper)
                return deeper;
        }
        return null;
    };
    return walk(nodes, []) || [];
}
export function pathHTML(parts) {
    if (!parts.length)
        return '';
    return `<div class="tp-path">${parts.map((p) => `<span>${esc(p)}</span>`).join('<span aria-hidden="true">/</span>')}</div>`;
}
export function createTreePane(o) {
    const key = o.key;
    const width0 = o.width || 320;
    const min = o.min || 240;
    const pane = {
        open: loadLayout(`${key}.tree`, {}),
        width: Math.max(min, loadLayout(`${key}.widths`, { tree: width0 }).tree),
        collapsed: o.collapsible === false ? false : loadLayout(`${key}.collapsed`, o.collapsedDefault ?? false),
        scroll: 0,
    };
    let last = { index: new Map(), selected: null, q: '' };
    let keyFocus = null;
    let caret = null;
    let shownSel = null;
    let root = null;
    const isOpen = (n) => !!last.q || (pane.open[n.id] ?? !!n.open);
    function nodeHTML(n, depth) {
        if (n.group != null)
            return `<div class="tp-group" role="presentation">${esc(n.group)}</div>`;
        if (n.noteHtml != null)
            return `<div class="tp-note">${n.noteHtml}</div>`;
        if (n.note != null)
            return `<div class="tp-note">${esc(String(n.note))}</div>`;
        const id = String(n.id);
        last.index.set(id, { node: n, depth });
        const on = last.selected != null && id === String(last.selected);
        const branch = n.children != null || n.lazy;
        const inner = `${n.icon || ''}<span class="tp-label">${n.lead != null ? `<span class="tp-lead">${esc(n.lead)}</span>` : ''}${esc(n.label)}</span>${n.mark || ''}${n.count != null ? `<b class="tp-count"${n.countTitle ? ` title="${attr(n.countTitle)}"` : ''}>${esc(String(n.count))}</b>` : ''}`;
        const common = `role="treeitem" aria-level="${depth + 1}" data-tp-id="${attr(id)}" tabindex="-1" title="${attr(n.title || n.label)}"`;
        if (!branch) {
            return `<button type="button" class="tp-row tp-leaf ${n.cls || ''} ${on ? 'on' : ''}" ${common}
        aria-selected="${on}" data-tp-pick>${inner}</button>`;
        }
        const open = isOpen(n);
        return `<div class="tp-branch ${open ? 'open' : ''}" data-tp-branch="${attr(id)}">
      <div class="tp-row ${n.cls || ''} ${on ? 'on' : ''}" ${common} aria-expanded="${open}"
        ${n.pick ? `aria-selected="${on}" data-tp-pick` : ''}><span class="tp-chev" data-tp-toggle>${CHEVRON}</span>${inner}</div>
      <div class="tp-kids" role="group">${open ? kidsHTML(n, depth) : ''}</div>
    </div>`;
    }
    const kidsOf = (n) => (typeof n.children === 'function' ? n.children() : n.children) || [];
    const kidsHTML = (n, depth) => kidsOf(n).map((k) => nodeHTML(k, depth + 1)).join('');
    function treeHTML(v) {
        last = { index: new Map(), selected: v.selected ?? null, q: (v.q || '').trim() };
        const rows = (v.nodes || []).map((n) => nodeHTML(n, 0)).join('');
        return (rows || (v.empty != null ? `<div class="tp-note tp-empty">${v.empty}</div>` : '')) + (v.tail || '');
    }
    function html(v) {
        const collapsible = o.collapsible !== false;
        const title = esc(typeof o.title === 'function' ? o.title() : o.title);
        const count = v.count != null && v.count !== '' ? esc(String(v.count)) : '';
        const search = typeof o.search === 'function' ? o.search() : o.search;
        const tree = treeHTML(v);
        return `<aside class="tpane ${v.cls || ''} ${collapsible && pane.collapsed ? 'collapsed' : ''}" data-tpane="${attr(key)}"
      style="--tp-w:${Math.round(pane.width)}px" aria-label="${title}">
      ${collapsible ? `<button type="button" class="tpane-strip" data-tp-fold aria-expanded="false" title="${esc(t('pages.expand'))}">
        <span class="tpane-vertical"><span>${title}</span>${count ? `<b>${count}</b>` : ''}</span></button>` : ''}
      <div class="tpane-main">
      <div class="tpane-head"><span class="tpane-title">${title}</span>${count ? `<b class="tpane-num"${v.countTitle ? ` title="${attr(v.countTitle)}"` : ''}>${count}</b>` : ''}${v.headExtra || ''}
        ${collapsible ? `<button type="button" class="tpane-fold" data-tp-fold aria-expanded="true"
          title="${esc(t('pages.collapse'))}" aria-label="${esc(t('pages.collapse'))}">${FOLD_ICON}</button>` : ''}</div>
      ${v.top || ''}
      ${search ? `<div class="tpane-search"><input class="input" type="search" data-search data-tp-q value="${attr(v.q || '')}"
        autocomplete="off" placeholder="${attr(search)}" aria-label="${attr(search)}"></div>` : ''}
      ${v.filters || ''}
      <div class="tpane-body" data-tp-body role="tree" aria-label="${title}">${tree}</div>
      ${v.foot || ''}
      </div>
      <div class="tpane-grip" data-tp-grip role="separator" aria-orientation="vertical" tabindex="0"
        aria-label="${esc(t('pages.drag.to.resize'))}" title="${esc(t('pages.drag.to.resize'))}"
        aria-valuemin="${min}" aria-valuenow="${Math.round(pane.width)}"></div>
    </aside>`;
    }
    function limits(el) {
        const row = el.parentElement ? el.parentElement.getBoundingClientRect().width : 0;
        let max = o.max || Infinity;
        if (row)
            max = Math.min(max, row * (o.share || 1), row - (o.reserve ?? 360));
        return { min, max: Math.max(min, max) };
    }
    function setWidth(el, w, settle = false) {
        pane.width = w;
        if (settle) {
            el.classList.add('tp-settle');
            clearTimeout(el._tpSettle);
            el._tpSettle = setTimeout(() => el.classList.remove('tp-settle'), 600);
        }
        el.style.setProperty('--tp-w', `${Math.round(w)}px`);
        const grip = el.querySelector('[data-tp-grip]');
        if (grip) {
            grip.setAttribute('aria-valuenow', String(Math.round(w)));
            const m = limits(el);
            if (Number.isFinite(m.max))
                grip.setAttribute('aria-valuemax', String(Math.round(m.max)));
        }
    }
    function commitWidth(el, w, settle) {
        const m = limits(el);
        setWidth(el, Math.min(m.max, Math.max(m.min, w)), settle);
        saveLayout(`${key}.widths`, { tree: Math.round(pane.width) });
    }
    function bindGrip(el, grip) {
        let finish = null;
        grip.ondragstart = (e) => e.preventDefault();
        grip.onpointerdown = (e) => {
            if (e.button !== 0)
                return;
            e.preventDefault();
            finish?.();
            getSelection()?.removeAllRanges();
            const id = e.pointerId;
            try {
                grip.setPointerCapture(id);
            }
            catch { }
            const x0 = e.clientX;
            const w0 = pane.width;
            const m = limits(el);
            let raw = w0;
            const move = (ev) => {
                if (ev.pointerId !== id)
                    return;
                raw = w0 + (ev.clientX - x0);
                setWidth(el, rubberBand(raw, m.min, m.max));
            };
            const userSelect = document.body.style.userSelect;
            const done = () => {
                if (finish !== done)
                    return;
                finish = null;
                grip.removeEventListener('pointermove', move);
                grip.removeEventListener('pointerup', end);
                grip.removeEventListener('pointercancel', end);
                grip.removeEventListener('lostpointercapture', end);
                window.removeEventListener('blur', done);
                document.body.style.userSelect = userSelect;
                el.classList.remove('tp-dragging');
                try {
                    if (grip.hasPointerCapture?.(id))
                        grip.releasePointerCapture(id);
                }
                catch { }
                commitWidth(el, raw, raw < m.min || raw > m.max);
            };
            const end = (ev) => { if (ev?.pointerId == null || ev.pointerId === id)
                done(); };
            finish = done;
            document.body.style.userSelect = 'none';
            el.classList.add('tp-dragging');
            grip.addEventListener('pointermove', move);
            grip.addEventListener('pointerup', end);
            grip.addEventListener('pointercancel', end);
            grip.addEventListener('lostpointercapture', end);
            window.addEventListener('blur', done);
        };
        grip.ondblclick = () => commitWidth(el, width0, true);
        grip.onkeydown = (e) => {
            const m = limits(el);
            const step = e.shiftKey ? KEY_STEP_BIG : KEY_STEP;
            const to = { ArrowLeft: pane.width - step, ArrowRight: pane.width + step, Home: m.min, End: m.max }[e.key];
            if (to == null || !Number.isFinite(to))
                return;
            e.preventDefault();
            commitWidth(el, to);
        };
    }
    const rowsOf = (body) => [...body.querySelectorAll('.tp-row')]
        .filter((r) => !r.parentElement.closest('.tp-branch:not(.open) > .tp-kids'));
    function focusRow(body, row) {
        if (!row)
            return;
        body.querySelectorAll('.tp-row[tabindex="0"]').forEach((r) => r.setAttribute('tabindex', '-1'));
        row.setAttribute('tabindex', '0');
        row.focus({ preventScroll: false });
    }
    function toggle(branch, want, h) {
        const id = branch.dataset.tpBranch;
        const open = want ?? !branch.classList.contains('open');
        if (open === branch.classList.contains('open'))
            return;
        const kids = branch.querySelector(':scope > .tp-kids');
        const at = last.index.get(id);
        if (open && kids && !kids.firstElementChild && at)
            kids.innerHTML = kidsHTML(at.node, at.depth);
        const long = kids && kids.scrollHeight > LONG_BRANCH;
        branch.classList.toggle('tp-long', Boolean(long));
        if (long && open) {
            kids.classList.remove('tp-reveal');
            void kids.offsetWidth;
            kids.classList.add('tp-reveal');
        }
        branch.classList.toggle('open', open);
        branch.querySelector(':scope > .tp-row')?.setAttribute('aria-expanded', String(open));
        if (!last.q) {
            pane.open[id] = open;
            saveLayout(`${key}.tree`, pane.open);
        }
        h.onToggle?.(id, open);
    }
    function pick(id, h, byKey) {
        keyFocus = byKey ? id : null;
        remember(id);
        h.onSelect?.(id);
    }
    function bind(scopeRoot, h = {}) {
        const el = [...scopeRoot.querySelectorAll('[data-tpane]')].find((x) => x.dataset.tpane === key);
        root = el;
        if (!el)
            return;
        const body = el.querySelector('[data-tp-body]');
        branchedMenu(body);
        el.querySelectorAll('[data-tp-fold]').forEach((b) => b.onclick = () => {
            pane.collapsed = !pane.collapsed;
            saveLayout(`${key}.collapsed`, pane.collapsed);
            const main = el.querySelector('.tpane-main');
            if (main && pane.collapsed)
                main.style.width = `${main.getBoundingClientRect().width}px`;
            const before = el.getBoundingClientRect().width;
            const row = getComputedStyle(el.parentElement).flexDirection === 'row';
            const side = !row ? [] : [...el.parentElement.children].filter((n) => n !== el && !n.matches('.tpane-grip') && getComputedStyle(n).flexGrow !== '0');
            const sideW = side.map((n) => n.getBoundingClientRect().width);
            el.classList.add('tp-settle', pane.collapsed ? 'tp-folding' : 'tp-unfolding');
            clearTimeout(el._tpSettle);
            el.classList.toggle('collapsed', pane.collapsed);
            const delta = before - (pane.collapsed ? 26 : pane.width);
            side.forEach((n, i) => { n.style.flex = `0 0 ${pane.collapsed ? sideW[i] + delta : sideW[i]}px`; n.style.minWidth = '0'; });
            el._tpSettle = setTimeout(() => {
                el.classList.remove('tp-settle', 'tp-folding', 'tp-unfolding');
                if (main)
                    main.style.width = '';
                side.forEach((n) => { n.style.flex = ''; n.style.minWidth = ''; });
            }, 600);
            el.querySelector(pane.collapsed ? '.tpane-strip' : '.tpane-fold')?.focus();
        });
        const grip = el.querySelector('[data-tp-grip]');
        if (grip)
            bindGrip(el, grip);
        const q = el.querySelector('[data-tp-q]');
        if (q) {
            q.oninput = () => { caret = q.selectionStart; h.onSearch?.(q.value); };
            if (caret != null && document.activeElement !== q) {
                q.focus();
                try {
                    q.setSelectionRange(caret, caret);
                }
                catch { }
            }
            q.onblur = () => { caret = null; };
        }
        if (!body)
            return;
        body.scrollTop = pane.scroll;
        body.onscroll = () => { pane.scroll = body.scrollTop; };
        body.onclick = (e) => {
            const row = e.target.closest('.tp-row');
            if (!row || !body.contains(row))
                return;
            const branch = row.parentElement.classList.contains('tp-branch') ? row.parentElement : null;
            if (branch && (!row.hasAttribute('data-tp-pick') || e.target.closest('[data-tp-toggle]'))) {
                toggle(branch, undefined, h);
                return;
            }
            if (row.hasAttribute('data-tp-pick'))
                pick(row.dataset.tpId, h, false);
        };
        body.onkeydown = (e) => {
            const row = e.target.closest && e.target.closest('.tp-row');
            if (!row)
                return;
            const rows = rowsOf(body);
            const i = rows.indexOf(row);
            const branch = row.parentElement.classList.contains('tp-branch') ? row.parentElement : null;
            const open = branch && branch.classList.contains('open');
            let next = null;
            switch (e.key) {
                case 'ArrowDown':
                    next = rows[i + 1];
                    break;
                case 'ArrowUp':
                    next = rows[i - 1];
                    break;
                case 'Home':
                    next = rows[0];
                    break;
                case 'End':
                    next = rows[rows.length - 1];
                    break;
                case 'ArrowRight':
                    if (branch && !open)
                        toggle(branch, true, h);
                    else if (branch)
                        next = branch.querySelector(':scope > .tp-kids .tp-row');
                    break;
                case 'ArrowLeft':
                    if (branch && open)
                        toggle(branch, false, h);
                    else
                        next = row.closest('.tp-kids')?.parentElement?.querySelector(':scope > .tp-row');
                    break;
                case 'Enter':
                case ' ':
                    if (row.hasAttribute('data-tp-pick'))
                        pick(row.dataset.tpId, h, true);
                    else if (branch)
                        toggle(branch, undefined, h);
                    break;
                default: return;
            }
            e.preventDefault();
            if (next)
                focusRow(body, next);
        };
        body.onkeyup = (e) => { if (e.key === ' ' && e.target.closest && e.target.closest('.tp-row'))
            e.preventDefault(); };
        const rows = rowsOf(body);
        const on = body.querySelector('.tp-row.on');
        const entry = on && rows.includes(on) ? on : rows[0];
        if (entry)
            entry.setAttribute('tabindex', '0');
        if (keyFocus) {
            const back = [...body.querySelectorAll('.tp-row')].find((r) => r.dataset.tpId === keyFocus);
            keyFocus = null;
            if (back)
                focusRow(body, back);
        }
        reveal(body);
    }
    function reveal(body) {
        const on = body.querySelector('.tp-row.on');
        if (!on || last.selected === shownSel)
            return;
        shownSel = last.selected;
        if (on.scrollIntoView)
            requestAnimationFrame(() => on.isConnected && on.scrollIntoView({ block: 'nearest' }));
    }
    function refresh(v) {
        const body = root && root.isConnected ? root.querySelector('[data-tp-body]') : null;
        if (!body)
            return false;
        body.innerHTML = treeHTML(v);
        const rows = rowsOf(body);
        const on = body.querySelector('.tp-row.on');
        const entry = on && rows.includes(on) ? on : rows[0];
        if (entry)
            entry.setAttribute('tabindex', '0');
        reveal(body);
        return true;
    }
    const rowOf = (el, id) => [...el.querySelectorAll('.tp-row[data-tp-id]')].find((r) => r.dataset.tpId === String(id));
    function canSelect(el, id) {
        return !!el && el === root && (id == null || !!rowOf(el, id));
    }
    function select(id) {
        const body = root && root.querySelector('[data-tp-body]');
        if (!body)
            return;
        pane.scroll = body.scrollTop;
        const sel = id == null ? null : String(id);
        body.querySelectorAll('.tp-row.on').forEach((r) => {
            if (r.dataset.tpId === sel)
                return;
            r.classList.remove('on');
            if (r.hasAttribute('aria-selected'))
                r.setAttribute('aria-selected', 'false');
        });
        last.selected = sel;
        const row = sel != null ? rowOf(body, sel) : null;
        if (!row)
            return;
        row.classList.add('on');
        if (row.hasAttribute('aria-selected'))
            row.setAttribute('aria-selected', 'true');
        for (let b = row.closest('.tp-kids')?.parentElement; b && body.contains(b); b = b.parentElement?.closest('.tp-kids')?.parentElement) {
            if (b.classList.contains('tp-branch') && !b.classList.contains('open')) {
                b.classList.add('open');
                b.querySelector(':scope > .tp-row')?.setAttribute('aria-expanded', 'true');
            }
        }
    }
    function expand(ids) {
        ids.forEach((id) => { pane.open[String(id)] = true; });
        saveLayout(`${key}.tree`, pane.open);
    }
    const SELECTED = `inside.layout.${key}.selected`;
    function remember(id) {
        try {
            if (id == null)
                localStorage.removeItem(SELECTED);
            else
                localStorage.setItem(SELECTED, String(id));
        }
        catch { }
    }
    function remembered() {
        try {
            return localStorage.getItem(SELECTED);
        }
        catch {
            return null;
        }
    }
    return {
        html, bind, refresh, expand, remember, remembered, canSelect, select,
        isOpen: (id) => pane.open[String(id)],
        setOpen(id, open) { pane.open[String(id)] = open; saveLayout(`${key}.tree`, pane.open); },
        get width() { return pane.width; },
        get collapsed() { return pane.collapsed; },
    };
}
export function canRestoreSelection() {
    try {
        return !window.matchMedia || window.matchMedia('(min-width: 768px)').matches;
    }
    catch {
        return false;
    }
}
