import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
import { instIconHTML } from './typeIcons.js';
import { branchedMenu } from './branchedMenu.js';
import { allNodes, getNode, childrenOf, pathOf, ensureNodes } from './institutions.js';
export { ensureNodes as ensureInstitutions };
function roleIcon(node, kids) {
    if (kids.length)
        return instIconHTML(true, esc(translate('cards.instHead')));
    return instIconHTML(false, esc(translate(node.superiorId ? 'cards.instSub' : 'cards.instOne')));
}
const numHTML = (node) => `<span class="ipick-num">${node.code ? `<span class="ipick-code">${esc(node.code)}</span>` : ''}</span>`;
const leafMemo = new Map();
function leafCount(id) {
    if (leafMemo.has(id))
        return leafMemo.get(id);
    const n = childrenOf(id).reduce((sum, k) => sum + (childrenOf(k.id).length ? leafCount(k.id) : 1), 0);
    leafMemo.set(id, n);
    return n;
}
export function matchesInstitution(node, q) {
    const v = String(q || '').trim().toLowerCase();
    if (!v)
        return true;
    if (/^\d[\d.]*$/.test(v) && node.code && node.code.startsWith(v)) {
        const rest = node.code.slice(v.length);
        if (!rest || rest.startsWith('.') || v.endsWith('.'))
            return true;
    }
    return node.name.toLowerCase().includes(v);
}
const open = {};
const skip = {};
const reset = {};
const query = {};
const expanded = {};
function expandTo(name, id) {
    const box = expanded[name] || (expanded[name] = {});
    pathOf(id).slice(0, -1).forEach((p) => { box[p.id] = true; });
}
export function institutionValue(name) {
    const picked = open[name] && open[name].value;
    return picked === undefined ? null : picked;
}
export function institutionSuperiorName(name, value) {
    const picked = institutionValue(name);
    const id = picked === null ? value : picked;
    const node = id ? getNode(id) : null;
    const superior = node && node.superiorId ? getNode(node.superiorId) : null;
    return superior ? superior.name : '';
}
export function institutionFieldHTML(name, value, { placeholder = translate('cards.institutionSelect'), exclude = [], clearLabel = '', owner } = {}) {
    skip[name] = new Set(exclude.map((i) => String(i)));
    reset[name] = clearLabel;
    if (owner !== undefined && open[name] && open[name].owner !== owner)
        resetInstitutionField(name);
    const box = open[name] || (open[name] = { on: false, value, owner });
    if (value !== undefined && !box.touched)
        box.value = value;
    if (box.value && box.expandedFor !== box.value && getNode(box.value)) {
        expandTo(name, box.value);
        box.expandedFor = box.value;
    }
    const node = box.value ? getNode(box.value) : null;
    const path = node ? pathOf(node.id) : [];
    return `<div class="ipick ${box.on ? 'open' : ''}" data-ipick="${esc(name)}">
    <button type="button" class="ipick-value" data-ipick-open="${esc(name)}">
      ${node
        ? `<span class="ipick-name">${esc(node.name)}</span>
           ${path.length > 1
            ? `<span class="ipick-path">${esc(path.slice(0, -1).map((p) => p.name).join(' / '))}</span>`
            : ''}`
        : `<span class="ipick-empty">${esc(placeholder)}</span>`}
      <i class="ipick-caret">▾</i>
    </button>

    ${box.on ? `<div class="ipick-drop">
      <div class="ipick-search">
        <input class="input" data-ipick-q="${esc(name)}" value="${esc(query[name] || '')}"
          autocomplete="off" placeholder="${translate('cards.searchNameOrCode')}">
      </div>
      <div class="ipick-list" style="--ipick-num-ch:${numCh()}">${listHTML(name, box)}</div>
    </div>` : ''}
  </div>`;
}
function listHTML(name, box) {
    const q = (query[name] || '').trim().toLowerCase();
    leafMemo.clear();
    const hidden = skip[name] || new Set();
    const clear = reset[name]
        ? `<button type="button" class="ipick-item ${box.value ? '' : 'on'}"
        data-ipick-set="${esc(name)}|"><span class="ipick-item-name">${esc(reset[name])}</span></button>`
        : '';
    if (q) {
        const hit = new Set(allNodes().filter((n) => !hidden.has(String(n.id)) && matchesInstitution(n, q)).map((n) => n.id));
        if (!hit.size)
            return `<div class="ipick-none">${translate('cards.nothingFound')}</div>`;
        const show = new Set();
        hit.forEach((id) => pathOf(id).forEach((p) => show.add(p.id)));
        const found = { hit, show };
        const roots = allNodes().filter((n) => (!n.superiorId || !getNode(n.superiorId)) && show.has(n.id));
        return clear + roots.map((r) => nodeHTML(name, box, r, found)).join('');
    }
    const roots = allNodes().filter((n) => (!n.superiorId || !getNode(n.superiorId)) && !hidden.has(String(n.id)));
    return clear + (roots.map((r) => nodeHTML(name, box, r)).join('') || `<div class="ipick-none">${translate('cards.noInstitutions')}</div>`);
}
const kidsOf = (name, id) => childrenOf(id).filter((k) => !(skip[name] || new Set()).has(String(k.id)));
function nodeHTML(name, box, node, found = null) {
    const kids = kidsOf(name, node.id).filter((k) => !found || found.show.has(k.id));
    const on = found ? kids.length > 0 : !!(expanded[name] || {})[node.id];
    const leaves = childrenOf(node.id).length ? leafCount(node.id) : 0;
    const row = (cls) => `<div class="ipick-row ${cls} ${box.value === node.id ? 'on' : ''} ${found && found.hit.has(node.id) ? 'hit' : ''}" data-bm-id="${node.id}">
      ${kids.length
        ? `<button type="button" class="ipick-chev ${on ? 'open' : ''}"
             data-ipick-toggle="${esc(name)}|${node.id}"
             title="${on ? translate('cards.collapse') : translate('cards.expand')}" aria-label="${on ? translate('cards.collapse') : translate('cards.expand')}">›</button>`
        : ''}
      <button type="button" class="ipick-pick" data-ipick-set="${esc(name)}|${node.id}">
        ${numHTML(node)}<span class="ipick-ico">${roleIcon(node, childrenOf(node.id))}</span>
        <span class="ipick-item-name">${esc(node.name)}</span>
        <span class="ipick-item-n" title="${esc(translate('cards.instLeaves'))}">${leaves || ''}</span>
      </button>
    </div>`;
    if (!kids.length)
        return row('ipick-leaf');
    const inner = !on ? '' : found ? kids.map((k) => nodeHTML(name, box, k, found)).join('') : kidsHTML(name, box, node.id);
    return `<div class="ipick-branch ${on ? 'open' : ''}" data-bm-id="${node.id}">${row('')}<div class="ipick-kids" role="group">${inner}</div></div>`;
}
const kidsHTML = (name, box, id) => kidsOf(name, id).map((k) => nodeHTML(name, box, k)).join('');
const numCh = () => Math.max(1, ...allNodes().map((n) => (n.code || '').length));
const DROP_GAP = 4;
function placeDrop(scope, name) {
    const field = scope.$(`[data-ipick="${name}"]`);
    const drop = field && field.querySelector('.ipick-drop');
    const button = field && field.querySelector('.ipick-value');
    if (!drop || !button)
        return;
    const box = button.getBoundingClientRect();
    drop.style.setProperty('transition', 'none', 'important');
    drop.style.position = 'fixed';
    drop.style.bottom = 'auto';
    drop.style.width = 'max-content';
    drop.style.minWidth = Math.round(box.width) + 'px';
    drop.style.maxWidth = Math.round(Math.min(560, window.innerWidth - 16)) + 'px';
    const width = drop.getBoundingClientRect().width;
    drop.style.left = Math.round(Math.max(8, Math.min(box.left, window.innerWidth - width - 8))) + 'px';
    const height = drop.getBoundingClientRect().height;
    const below = window.innerHeight - box.bottom - DROP_GAP;
    drop.style.top = (below >= height || box.top < height
        ? Math.round(box.bottom + DROP_GAP)
        : Math.round(box.top - height - DROP_GAP)) + 'px';
    const want = { left: parseFloat(drop.style.left), top: parseFloat(drop.style.top) };
    drop.style.setProperty('transform', 'none', 'important');
    drop.style.width = width + 'px';
    const got = drop.getBoundingClientRect();
    drop.style.removeProperty('transform');
    const k = got.width > 0 ? got.width / width : 1;
    drop.style.left = (want.left - (got.left - k * want.left)) / k + 'px';
    drop.style.top = (want.top - (got.top - k * want.top)) / k + 'px';
    drop.style.width = width / k + 'px';
    drop.style.minWidth = parseFloat(drop.style.minWidth) / k + 'px';
    drop.style.maxWidth = parseFloat(drop.style.maxWidth) / k + 'px';
}
const outsideBound = new WeakMap();
export function bindInstitutionField(scope, name, onPick, rerender) {
    const box = open[name] || (open[name] = { on: false, value: null });
    box.rerender = rerender;
    if (box.on) {
        const closeOutside = (e) => {
            if (!box.on || e.target.closest(`[data-ipick="${name}"]`))
                return;
            box.on = false;
            query[name] = '';
            box.rerender();
        };
        if (typeof scope.onDocument === 'function') {
            const names = outsideBound.get(scope) || new Set();
            if (!names.has(name)) {
                names.add(name);
                outsideBound.set(scope, names);
                scope.onDocument('mousedown', closeOutside);
            }
        }
        else {
            const once = (e) => {
                document.removeEventListener('mousedown', once);
                closeOutside(e);
            };
            document.addEventListener('mousedown', once);
        }
    }
    if (box.on)
        placeDrop(scope, name);
    const toggle = scope.$(`[data-ipick-open="${name}"]`);
    if (toggle)
        toggle.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            box.on = !box.on;
            if (!box.on)
                query[name] = '';
            box.focusQuery = box.on;
            rerender();
        };
    const q = scope.$(`[data-ipick-q="${name}"]`);
    if (q) {
        q.oninput = () => { query[name] = q.value; redrawList(scope, name, box, onPick); };
        q.onkeydown = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                box.on = false;
                query[name] = '';
                rerender();
                focusValue(scope, name);
            }
            else if (e.key === 'ArrowDown') {
                e.preventDefault();
                picks(scope, name)[0]?.focus();
            }
            else if (e.key === 'Enter') {
                e.preventDefault();
                (scope.$(`[data-ipick="${name}"] .ipick-row.hit .ipick-pick`) || picks(scope, name)[0])?.click();
            }
        };
        if (box.focusQuery) {
            box.focusQuery = false;
            q.focus();
            q.setSelectionRange(q.value.length, q.value.length);
        }
    }
    bindList(scope, name, box, onPick);
}
function redrawList(scope, name, box, onPick) {
    const list = scope.$(`[data-ipick="${name}"] .ipick-list`);
    if (!list) {
        box.rerender();
        return;
    }
    list.innerHTML = listHTML(name, box);
    bindList(scope, name, box, onPick);
    placeDrop(scope, name);
}
const picks = (scope, name) => scope.$$(`[data-ipick="${name}"] .ipick-list .ipick-pick`)
    .filter((b) => !b.closest('.ipick-branch:not(.open) > .ipick-kids'));
const focusValue = (scope, name) => setTimeout(() => scope.$(`[data-ipick-open="${name}"]`)?.focus(), 0);
function bindKeys(scope, name, box) {
    const list = scope.$(`[data-ipick="${name}"] .ipick-list`);
    if (!list || list.dataset.keys)
        return;
    list.dataset.keys = '1';
    list.addEventListener('keydown', (e) => {
        const cur = e.target.closest('.ipick-pick');
        if (!cur)
            return;
        const all = picks(scope, name);
        const at = all.indexOf(cur);
        const row = cur.closest('.ipick-row');
        const br = row && row.parentElement.classList.contains('ipick-branch') ? row.parentElement : null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const next = all[at + (e.key === 'ArrowDown' ? 1 : -1)];
            if (next)
                next.focus();
            else if (e.key === 'ArrowUp')
                scope.$(`[data-ipick-q="${name}"]`)?.focus();
        }
        else if (e.key === 'ArrowRight' && br && !br.classList.contains('open')) {
            e.preventDefault();
            row.querySelector('.ipick-chev')?.click();
        }
        else if (e.key === 'ArrowLeft') {
            e.preventDefault();
            if (br && br.classList.contains('open'))
                row.querySelector('.ipick-chev')?.click();
            else
                cur.closest('.ipick-kids')?.parentElement.querySelector(':scope > .ipick-row .ipick-pick')?.focus();
        }
        else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            box.on = false;
            query[name] = '';
            box.rerender();
            focusValue(scope, name);
        }
    });
}
function bindList(scope, name, box, onPick) {
    bindKeys(scope, name, box);
    const list = scope.$(`[data-ipick="${name}"] .ipick-list`);
    branchedMenu(list, { branch: 'ipick-branch', leaf: 'ipick-leaf', row: 'ipick-row', kids: 'ipick-kids', key: `ipick:${name}` });
    scope.$$(`[data-ipick-toggle^="${name}|"]`).forEach((b) => b.onclick = (e) => {
        e.preventDefault();
        e.stopPropagation();
        const id = +b.dataset.ipickToggle.split('|')[1];
        const box2 = expanded[name] || (expanded[name] = {});
        box2[id] = !box2[id];
        const br = b.closest('.ipick-branch');
        const kids = br && br.querySelector(':scope > .ipick-kids');
        if (!kids) {
            redrawList(scope, name, box, onPick);
            return;
        }
        if (box2[id] && !kids.childElementCount) {
            kids.innerHTML = kidsHTML(name, box, id);
            bindList(scope, name, box, onPick);
            void kids.offsetHeight;
        }
        br.classList.toggle('open', !!box2[id]);
        b.classList.toggle('open', !!box2[id]);
        const label = box2[id] ? translate('cards.collapse') : translate('cards.expand');
        b.title = label;
        b.setAttribute('aria-label', label);
    });
    scope.$$(`[data-ipick-set^="${name}|"]`).forEach((b) => b.onclick = (e) => {
        e.preventDefault();
        const raw = b.dataset.ipickSet.split('|')[1];
        const id = raw === '' ? null : +raw;
        box.value = id;
        box.touched = true;
        box.on = false;
        query[name] = '';
        if (onPick)
            onPick(id);
        box.rerender();
    });
}
export function setInstitutionValue(name, id) {
    const box = open[name] || (open[name] = { on: false, value: null });
    box.value = id;
    box.touched = true;
}
export function resetInstitutionField(name) {
    delete open[name];
    delete query[name];
    delete expanded[name];
}
