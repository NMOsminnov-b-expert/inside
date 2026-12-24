import { __css } from '../env.js';
await __css(new URL('./dropTargets.css', import.meta.url).href);
import { acceptsFile, filesFromDataTransfer } from './dropzone.js';
import { selectDialog } from './dialog.js';
import { esc } from './dom.js';
import { archivedOnScreen } from './cardReadOnly.js';
import { plural } from './fmt.js';
import { toast } from './toast.js';
import { t } from '../localization/index.js';
const EXT_BY_MIME = {
    'application/pdf': 'pdf',
    'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp',
    'image/bmp': 'bmp', 'image/tiff': 'tif', 'image/heic': 'heic', 'image/heif': 'heif',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document': 'docx',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': 'xlsx',
    'application/msword': 'doc', 'application/vnd.ms-excel': 'xls', 'text/csv': 'csv',
};
const ICONS = {
    new: '<path d="M12 5v14M5 12h14"/>',
    into: '<path d="M5 12h12M13 6l6 6-6 6"/>',
    photo: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
};
const carriesFiles = (dt) => !!dt && !!dt.types && Array.from(dt.types).includes('Files');
export const CARRY_TYPE = 'application/x-inside-photos';
const carriesItems = (dt) => !!carried && !!dt && !!dt.types && Array.from(dt.types).includes(CARRY_TYPE);
export function carryItems(ids, tag = 'unassigned', { hold = '' } = {}) {
    carried = ids && ids.length ? { ids: [...ids], tag, hold } : null;
}
const holding = (e) => !!(carried && carried.hold && e && e.target && e.target.closest && e.target.closest(carried.hold));
function peek(dt) {
    const items = dt && dt.items ? Array.from(dt.items).filter((it) => it && it.kind === 'file') : [];
    return { count: items.length, types: items.map((it) => String(it.type || '').toLowerCase()) };
}
function fitOf(types, accept) {
    if (!accept || !types.length)
        return 'unknown';
    let unknown = false;
    for (const type of types) {
        if (!type) {
            unknown = true;
            continue;
        }
        const ext = EXT_BY_MIME[type];
        if (acceptsFile({ name: ext ? 'f.' + ext : '', type }, accept))
            return 'yes';
    }
    return unknown ? 'unknown' : 'no';
}
const entries = new Map();
let listening = false;
let declined = false;
let declinedNote = '';
let internalDrag = false;
let carried = null;
let panel = null;
let lastOver = 0;
let quietTimer = 0;
const QUIET_MS = 2500;
const POINTER_TRUST_MS = 1000;
const now = () => Date.now();
function armQuiet(delay = QUIET_MS) {
    clearTimeout(quietTimer);
    quietTimer = setTimeout(() => {
        const left = QUIET_MS - (now() - lastOver);
        if (left > 0)
            armQuiet(left);
        else
            hide();
    }, delay);
}
function activeGetter() {
    let found = null;
    for (const [root, get] of entries) {
        if (root.isConnected)
            found = get;
        else
            entries.delete(root);
    }
    if (!entries.size)
        unlisten();
    return found;
}
function modalOpen() {
    return !!document.querySelector('.modal-back:not(.is-leaving), [aria-modal="true"]');
}
function titleText(count, move) {
    if (move) {
        return plural(count, t('attach.targets.moveOne', { n: count }), t('attach.targets.moveFew', { n: count }), t('attach.targets.moveMany', { n: count }));
    }
    if (!count)
        return t('attach.targets.titleAny');
    return plural(count, t('attach.targets.titleOne', { n: count }), t('attach.targets.titleFew', { n: count }), t('attach.targets.titleMany', { n: count }));
}
function iconHTML(name) {
    const body = ICONS[name];
    return body
        ? `<svg class="dt-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`
        : '';
}
function tileHTML(gi, target, ti) {
    const off = target.off ? ` is-off" aria-disabled="true" title="${esc(target.why)}` : '';
    const sub = target.off ? target.why : target.sub;
    return `<div class="dt-tile${off}" role="button" tabindex="0" data-dt-tile="${gi}:${ti}">
    ${iconHTML(target.icon)}
    <span class="dt-text">
      <span class="dt-label">${esc(target.label)}</span>
      ${sub ? `<span class="dt-sub">${esc(sub)}</span>` : ''}
    </span>
  </div>`;
}
export const DWELL_MS = 350;
export const DWELL_LETTER_MS = 600;
export const ARM_PX = 16;
function groupHTML(g, gi) {
    return `<section class="dt-group" aria-label="${esc(g.title || '')}">
    ${g.title ? `<h3 class="dt-group-title">${esc(g.title)}${g.note ? ` <span class="dt-note">${esc(g.note)}</span>` : ''}</h3>` : ''}
    <div class="dt-tiles${g.targets.length > 3 ? ' dt-tiles-grid' : ''}">${g.targets.map((x, ti) => tileHTML(gi, x, ti)).join('')}</div>
  </section>`;
}
function levelHTML(groups, depth) {
    const main = groups.map((g, gi) => (g.side ? '' : groupHTML(g, gi))).join('');
    const side = groups.map((g, gi) => (g.side ? groupHTML(g, gi) : '')).join('');
    const back = depth ? `<div class="dt-tile dt-back-tile" role="button" tabindex="0" data-dt-back>
      <svg class="dt-ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M19 12H7M11 6l-6 6 6 6"/></svg>
      <span class="dt-text"><span class="dt-label">${esc(t('attach.targets.back'))}</span></span>
    </div>` : '';
    return `<div class="dt-stage">${back}<div class="dt-groups">${main}</div></div>${side ? `<aside class="dt-side">${side}</aside>` : ''}`;
}
function paintLevel(dir = 0) {
    const body = panel.el.querySelector('[data-dt-body]');
    const level = panel.levels[panel.levels.length - 1];
    if (dir && !body.style.minHeight)
        body.style.minHeight = `${body.offsetHeight}px`;
    panel.groups = level;
    if (dir) {
        panel.armed = false;
        panel.armAt = panel.xy;
    }
    body.innerHTML = levelHTML(level, panel.levels.length - 1);
    body.classList.toggle('has-side', !!body.querySelector('.dt-side'));
    const stage = body.querySelector('.dt-stage');
    if (dir && stage)
        stage.classList.add(dir > 0 ? 'dt-in-fwd' : 'dt-in-back');
    const hint = panel.el.querySelector('[data-dt-hint]');
    if (hint)
        hint.textContent = panel.picking ? t('attach.targets.pickHint') : t('attach.targets.hint');
}
function show(groups, dt, move = null) {
    const count = move ? move.ids.length : peek(dt).count;
    const el = document.createElement('div');
    el.className = move ? 'dt-back dt-move' : 'dt-back';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-labelledby', 'dt-title');
    el.innerHTML = `<div class="dt-panel">
    <div class="dt-head"><h2 class="dt-title" id="dt-title">${esc(titleText(count, !!move))}</h2>
      <button type="button" class="dt-close" data-dt-close aria-label="${esc(t('cards.close'))}" hidden>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg></button></div>
    <div class="dt-body" data-dt-body></div>
    <p class="dt-hint" data-dt-hint></p>
  </div>`;
    el.addEventListener('dragover', onPanelOver);
    el.addEventListener('drop', onPanelDrop);
    el.addEventListener('click', onPanelClick);
    document.body.appendChild(el);
    panel = { el, groups, levels: [groups], picking: false, ids: move ? move.ids : null, dwell: null, armed: true, armAt: null, xy: null };
    paintLevel();
}
function drill(target) {
    if (!panel || typeof target.drill !== 'function')
        return;
    const next = (target.drill() || []).filter((g) => g && g.targets && g.targets.length);
    if (!next.length)
        return;
    clearDwell();
    panel.levels.push(next);
    paintLevel(1);
}
function back() {
    if (!panel || panel.levels.length < 2)
        return;
    clearDwell();
    panel.levels.pop();
    paintLevel(-1);
}
function clearDwell() {
    if (!panel || !panel.dwell)
        return;
    clearTimeout(panel.dwell.timer);
    panel.dwell.tile.classList.remove('is-dwell');
    panel.dwell = null;
}
function startPicking() {
    panel.picking = true;
    panel.el.classList.add('is-picking');
    const hint = panel.el.querySelector('[data-dt-hint]');
    if (hint)
        hint.textContent = t('attach.targets.pickHint');
    const close = panel.el.querySelector('[data-dt-close]');
    if (close) {
        close.hidden = false;
        close.focus({ preventScroll: true });
    }
}
function onPanelClick(e) {
    if (!panel || !panel.picking)
        return;
    if (e.target === panel.el || e.target.closest('[data-dt-close]')) {
        hide(true);
        return;
    }
    if (e.target.closest('[data-dt-back]')) {
        back();
        return;
    }
    const hit = tileOf(e);
    if (!hit)
        return;
    if (hit.target.drill) {
        drill(hit.target);
        return;
    }
    const ids = panel.ids;
    hide(true);
    if (ids && hit.target.onMove)
        hit.target.onMove(ids);
}
function hide(force = false) {
    if (panel && panel.picking && !force)
        return;
    clearTimeout(quietTimer);
    quietTimer = 0;
    declined = false;
    declinedNote = '';
    if (!panel)
        return;
    clearDwell();
    panel.el.remove();
    panel = null;
}
function tileOf(e) {
    const tile = e.target && e.target.closest ? e.target.closest('[data-dt-tile]') : null;
    if (!tile || !panel)
        return null;
    const [gi, ti] = tile.dataset.dtTile.split(':').map(Number);
    const target = panel.groups[gi] && panel.groups[gi].targets[ti];
    return target && !target.off ? { tile, target } : null;
}
function onPanelOver(e) {
    e.preventDefault();
    if (!panel)
        return;
    if (e.clientX != null)
        panel.xy = { x: e.clientX, y: e.clientY };
    if (!panel.armed) {
        const a = panel.armAt;
        const p = panel.xy;
        if (!a || !p || Math.hypot(p.x - a.x, p.y - a.y) >= ARM_PX)
            panel.armed = true;
        else {
            if (e.dataTransfer)
                e.dataTransfer.dropEffect = carriesItems(e.dataTransfer) ? 'move' : 'copy';
            return;
        }
    }
    const backTile = e.target && e.target.closest ? e.target.closest('[data-dt-back]') : null;
    const hit = backTile ? { tile: backTile, target: { back: true } } : tileOf(e);
    panel.el.querySelectorAll('.dt-tile.is-over').forEach((n) => { if (!hit || n !== hit.tile)
        n.classList.remove('is-over'); });
    const takes = !!hit;
    if (takes)
        hit.tile.classList.add('is-over');
    const opens = hit && (hit.target.back || typeof hit.target.drill === 'function');
    if (!opens)
        clearDwell();
    else if (!panel.dwell || panel.dwell.tile !== hit.tile) {
        clearDwell();
        const target = hit.target;
        const ms = target.dwell || DWELL_MS;
        hit.tile.style.setProperty('--dwell', `${ms}ms`);
        hit.tile.classList.add('is-dwell');
        panel.dwell = { tile: hit.tile, timer: setTimeout(() => (target.back ? back() : drill(target)), ms) };
    }
    if (e.dataTransfer)
        e.dataTransfer.dropEffect = takes ? (carriesItems(e.dataTransfer) ? 'move' : 'copy') : 'none';
}
function onPanelDrop(e) {
    e.preventDefault();
    e.stopPropagation();
    const backTile = e.target && e.target.closest ? e.target.closest('[data-dt-back]') : null;
    const hit = tileOf(e);
    const groups = panel ? panel.groups : [];
    const move = carriesItems(e.dataTransfer) ? carried : null;
    if (move && panel && (backTile || (hit && hit.target.drill))) {
        carried = null;
        if (backTile)
            back();
        else
            drill(hit.target);
        startPicking();
        return;
    }
    hide();
    if (!hit)
        return;
    if (move) {
        carried = null;
        hit.target.onMove(move.ids);
        return;
    }
    routeDrop(groups, hit.target, filesFromDataTransfer(e.dataTransfer, hit.target.accept));
}
const countText = (n, key) => plural(n, t(`${key}.one`, { n }), t(`${key}.few`, { n }), t(`${key}.many`, { n }));
function filesText(files) {
    const n = files.length;
    if (files.every((f) => acceptsFile(f, '.pdf,application/pdf')))
        return t('attach.split.pdf', { n });
    if (files.every((f) => acceptsFile(f, 'image/*')))
        return countText(n, 'attach.split.image');
    return countText(n, 'attach.split.file');
}
function choiceLabels(cands) {
    const seen = new Map();
    cands.forEach(({ target }) => seen.set(target.label, (seen.get(target.label) || 0) + 1));
    return cands.map(({ target, group }) => (seen.get(target.label) > 1 ? `${group.title} · ${target.label}` : target.label));
}
export async function routeDrop(groups, target, { accepted = [], rejected = [] } = {}, { ask = selectDialog } = {}) {
    const home = groups.find((g) => g.targets.includes(target)) || null;
    const others = groups.filter((g) => g !== home)
        .flatMap((group) => group.targets.map((x) => ({ group, target: x })));
    const bySet = new Map();
    const unfit = [];
    rejected.forEach((file) => {
        const cands = file.size || file.type ? others.filter((c) => c.target.accept && acceptsFile(file, c.target.accept)) : [];
        if (!cands.length) {
            unfit.push(file);
            return;
        }
        const key = cands.map((c) => others.indexOf(c)).join(',');
        if (!bySet.has(key))
            bySet.set(key, { cands, files: [] });
        bySet.get(key).files.push(file);
    });
    const routed = [];
    const dropped = [];
    for (const { cands, files } of bySet.values()) {
        if (cands.length === 1) {
            routed.push({ target: cands[0].target, files });
            continue;
        }
        const labels = choiceLabels(cands);
        const picked = await ask({ title: t('attach.split.ask', { files: filesText(files) }), options: labels });
        const at = labels.indexOf(picked);
        if (at < 0)
            dropped.push(...files);
        else
            routed.push({ target: cands[at].target, files });
    }
    if (accepted.length)
        target.onFiles(accepted, unfit);
    routed.forEach((r) => r.target.onFiles(r.files, []));
    if (!routed.length && !dropped.length) {
        if (!accepted.length && unfit.length) {
            toast(t('attach.targets.rejected', { target: target.label, names: unfit.map((f) => f.name).join(', ') }), 'warn');
        }
        return;
    }
    const parts = [];
    if (accepted.length)
        parts.push(t('attach.split.part', { files: filesText(accepted), target: target.label }));
    routed.forEach((r) => parts.push(t('attach.split.part', { files: filesText(r.files), target: r.target.label })));
    if (dropped.length)
        parts.push(t('attach.split.canceled', { files: filesText(dropped) }));
    if (unfit.length && !accepted.length) {
        parts.push(plural(unfit.length, t('attach.split.unfit.one', { files: filesText(unfit), names: unfit.map((f) => f.name).join(', ') }), t('attach.split.unfit.few', { files: filesText(unfit), names: unfit.map((f) => f.name).join(', ') }), t('attach.split.unfit.many', { files: filesText(unfit), names: unfit.map((f) => f.name).join(', ') })));
    }
    toast(parts.join('; '), dropped.length || (unfit.length && !accepted.length) ? 'warn' : 'ok');
}
const ours = (e) => carriesItems(e.dataTransfer) || (!internalDrag && carriesFiles(e.dataTransfer));
function maybeShow(e) {
    if (!ours(e) || holding(e))
        return;
    const get = activeGetter();
    if (!get)
        return;
    lastOver = now();
    if (panel || declined)
        return;
    armQuiet();
    if (modalOpen()) {
        declined = true;
        return;
    }
    const move = carriesItems(e.dataTransfer) ? carried : null;
    const { types } = peek(e.dataTransfer);
    const fits = (x) => (move ? typeof x.onMove === 'function' && (x.carry || 'unassigned') === move.tag : fitOf(types, x.accept) !== 'no');
    const all = (get() || []).filter((g) => g && Array.isArray(g.targets));
    const shown = (x) => fits(x) || (!move && !!x.why);
    const groups = all
        .map((g) => ({ ...g, note: move && g.moveNote != null ? g.moveNote : g.note,
        targets: g.targets.filter(shown).map((x) => (fits(x) ? x : { ...x, off: true })) }))
        .filter((g) => g.targets.length);
    if (!groups.some((g) => g.targets.some((x) => !x.off))) {
        declined = true;
        const say = move ? null : all.map((g) => g.notice).find((n) => n && fitOf(types, n.accept) === 'yes');
        declinedNote = say ? say.text : '';
        return;
    }
    show(groups, e.dataTransfer, move);
}
function leftWindow(e) {
    if (e.relatedTarget)
        return false;
    const x = e.clientX;
    const y = e.clientY;
    if (x == null || y == null)
        return true;
    if (!x && !y)
        return true;
    return x <= 0 || y <= 0 || x >= window.innerWidth || y >= window.innerHeight;
}
function onLeave(e) {
    if (!ours(e))
        return;
    if ((panel || declined) && leftWindow(e))
        hide();
}
function onAnyOver(e) {
    if (!ours(e))
        return;
    if (panel && panel.picking)
        return;
    if (!panel && !declined) {
        maybeShow(e);
        return;
    }
    lastOver = now();
    if (!quietTimer)
        armQuiet();
}
function onOver(e) {
    if (!ours(e) || e.defaultPrevented || !activeGetter())
        return;
    e.preventDefault();
    if (e.dataTransfer)
        e.dataTransfer.dropEffect = 'none';
}
function onDrop(e) {
    if (!ours(e))
        return;
    const handled = e.defaultPrevented;
    const note = declinedNote;
    const active = !!activeGetter();
    hide();
    if (active && note)
        toast(note, 'warn');
    if (handled || !active)
        return;
    e.preventDefault();
}
function onKey(e) {
    if (e.key === 'Escape' && panel) {
        e.stopPropagation();
        hide(true);
    }
}
const onDragStart = () => { internalDrag = true; };
const onDragEnd = () => { internalDrag = false; carried = null; hide(); };
const onAnyDrop = () => { setTimeout(() => { internalDrag = false; }, 0); };
const onPointer = () => {
    internalDrag = false;
    if ((panel || declined) && now() - lastOver > POINTER_TRUST_MS)
        hide();
};
const LISTENERS = [
    [() => document, 'dragstart', onDragStart, true],
    [() => document, 'dragend', onDragEnd, true],
    [() => document, 'drop', onAnyDrop, true],
    [() => document, 'pointermove', onPointer, true],
    [() => document, 'dragenter', maybeShow, true],
    [() => document, 'dragleave', onLeave, true],
    [() => window, 'dragover', onAnyOver, true],
    [() => window, 'dragover', onOver, false],
    [() => window, 'drop', onDrop, false],
    [() => document, 'keydown', onKey, true],
];
function listen() {
    if (listening || typeof document === 'undefined')
        return;
    listening = true;
    LISTENERS.forEach(([at, type, fn, capture]) => at().addEventListener(type, fn, capture));
}
function unlisten() {
    if (!listening)
        return;
    listening = false;
    LISTENERS.forEach(([at, type, fn, capture]) => at().removeEventListener(type, fn, capture));
    hide(true);
    internalDrag = false;
    carried = null;
}
export function installDropTargets(root, getTargets) {
    if (!root || typeof getTargets !== 'function')
        return () => { };
    entries.set(root, () => (archivedOnScreen() ? [] : getTargets()));
    listen();
    return () => {
        entries.delete(root);
        if (!entries.size)
            unlisten();
    };
}
