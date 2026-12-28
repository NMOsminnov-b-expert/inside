import { __css } from '../env.js';
import { mediaIcons } from './mediaIcons.js';
import { t, getFormatLocale } from '../localization/index.js';
import { openBurst, SHOT_LIMIT } from './photoBurst.js';
import { itemColors, itemMark } from './phoneKit.js';
import { holdSheetHistory } from '../shell/sheetHistory.js';
import { esc } from './dom.js';
import { pickFile, isUploadTooLarge, MAX_UPLOAD_MB, photoCategories, fileKindOf } from './fileUpload.js';
import { shrinkPhoto } from './imageShrink.js';
import { photoQueue, HOLD, QUEUED, SENDING, FAILED } from './photoQueue.js';
import { actionSheet, openModal } from './dialog.js';
import { openLightbox } from './lightbox.js';
import { thumbUrl } from './photoSize.js';
import { setLeaveGuard } from './leaveGuard.js';
import { apiDelete, apiPatch } from './api.js';
import { LAND_PHOTO_CAT, photoOwner, sharedLandPhoto } from './photoLand.js';
import { floorsAfterBase, FLOOR_SEP } from './photoFloors.js';
import { undoableDelete, flushPendingDeletes } from './undoDelete.js';
import { canAttachToCard, hasRole, isOperatorOnly, ROLE_BITS, session } from './session.js';
import { isCardReadOnly } from './cardReadOnly.js';
import { dictionaryLabel } from './dictionaryLabels.js';
import { getType } from './registry.js';
await __css(new URL('./phonePhotos.css', import.meta.url).href);
const LONG_PRESS = 450;
const OTHER_PHOTO = 15005;
const catLabel = (name) => (name ? dictionaryLabel('PhotoCat', name) : t('cards.phone.noCategory'));
export const INSPECTION_ASSIGNED = 21;
export function canAttachPhotos(rec) {
    return canAttachToCard(rec) && !isCardReadOnly(rec) && !isOperatorOnly();
}
export const canManagePhotos = canAttachPhotos;
export function photosClosedForInspector(rec) {
    return !canAttachPhotos(rec) && hasRole(ROLE_BITS.insp);
}
function addShot(oi, cat, file) {
    oi.photos = oi.photos || {};
    oi.photoFiles = oi.photoFiles || {};
    const arr = (oi.photoFiles[cat] = oi.photoFiles[cat] || []);
    const count = oi.photos[cat] || 0;
    while (arr.length < count)
        arr.push(null);
    arr.push(file);
    oi.photos[cat] = count + 1;
}
function takeShot(oi, cat, i) {
    const arr = ((oi.photoFiles || {})[cat]) || [];
    const file = arr[i] || null;
    if (arr.length > i)
        arr.splice(i, 1);
    if (oi.photos && oi.photos[cat] != null) {
        oi.photos[cat] -= 1;
        if (oi.photos[cat] <= 0) {
            delete oi.photos[cat];
            delete oi.photoFiles[cat];
        }
    }
    return file;
}
function serverFile(doc) {
    const mime = doc.content_type || '';
    return { name: doc.name || '', mime, kind: fileKindOf(mime), dataUrl: doc.url || '', size: doc.size || 0, docId: String(doc.id) };
}
const thumbs = new Map();
function thumbOf(r) {
    if (!thumbs.has(r.id))
        thumbs.set(r.id, URL.createObjectURL(r.thumb || r.blob));
    return thumbs.get(r.id);
}
function dropThumb(id) {
    const u = thumbs.get(id);
    if (u) {
        URL.revokeObjectURL(u);
        thumbs.delete(id);
    }
}
const panes = new Set();
let folding = false;
function foldDone() {
    if (folding)
        return;
    folding = true;
    photoQueue().onDone((r, doc) => {
        const rec = r.typeId ? getType(r.typeId)?.records.loadRecord(r.cardId) : null;
        const owners = rec?.photoItems || rec?.oi || [];
        const oi = doc?.card_item_id != null
            ? owners.find((o) => String(o.id) === String(doc.card_item_id)) || rec?.oi?.find((o) => String(o.id) === String(doc.card_item_id))
            : photoOwner(rec, owners.find((o) => String(o.id) === String(r.itemId)), r.cat);
        const url = thumbs.get(r.id);
        thumbs.delete(r.id);
        if (oi && doc)
            addShot(oi, (doc.category && doc.category.name) || r.cat, { ...serverFile(doc), thumbUrl: url || '', localKey: 'q:' + r.id });
        else if (url)
            URL.revokeObjectURL(url);
        panes.forEach((p) => p.paint());
    });
}
const VIEW_KEY = 'inside.ppView';
const VIEWS = ['grid', 'stacks', 'feed'];
const PV = (() => {
    const base = { view: 'grid', group: 'item', cat: '', waiting: false, empty: true };
    try {
        return { ...base, ...JSON.parse(localStorage.getItem(VIEW_KEY) || '{}') };
    }
    catch {
        return base;
    }
})();
const saveView = () => { try {
    localStorage.setItem(VIEW_KEY, JSON.stringify(PV));
}
catch { } };
const VIEW_ICON = {
    grid: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="5" height="5" rx="1"/><rect x="9.5" y="3" width="5" height="5" rx="1"/><rect x="16" y="3" width="5" height="5" rx="1"/><rect x="3" y="9.5" width="5" height="5" rx="1"/><rect x="9.5" y="9.5" width="5" height="5" rx="1"/><rect x="16" y="9.5" width="5" height="5" rx="1"/><rect x="3" y="16" width="5" height="5" rx="1"/><rect x="9.5" y="16" width="5" height="5" rx="1"/></svg>',
    stacks: '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="6" y="6" width="13" height="13" rx="2.5" transform="rotate(8 12 12)"/><rect x="4" y="4" width="13" height="13" rx="2.5" transform="rotate(-8 10 10)"/></svg>',
    feed: '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" aria-hidden="true"><rect x="3" y="3" width="18" height="8" rx="1.5"/><rect x="3" y="13" width="18" height="8" rx="1.5"/></svg>',
};
export function phonePhotosHTML(ctx, mode) {
    return `<section class="pp" data-pp="${mode}" aria-label="${esc(t('cards.photo'))}"></section>`;
}
export function photoDockHTML(ctx, moreHTML = '') {
    if (!canAttachPhotos(ctx.rec)) {
        const why = photosClosedForInspector(ctx.rec) ? `<p class="pp-closed muted" data-pp-closed>${esc(t('insp.photosClosed'))}</p>` : '';
        return moreHTML || why ? `<div class="pc-dock" data-pc-dock>${why}${moreHTML}</div>` : '';
    }
    void moreHTML;
    return `<div class="pc-dock pp-dock pp-dock-c" data-pc-dock data-pp-dock>
    <div class="pp-con">
      <div class="pp-con-top">
        <button type="button" class="pp-last" data-pp-recent disabled><img data-pp-last alt="" hidden><b data-pp-n>0</b></button>
        <button type="button" class="pp-to" data-pp-to aria-haspopup="dialog"><b data-pp-to-letter></b><span class="pp-destination"><small>${esc(t('cards.phone.shootTarget'))}<svg aria-hidden="true" width="10" height="7" viewBox="0 0 10 7"><path d="M1 1.5 5 5.5 9 1.5" fill="none" stroke="currentColor" stroke-width="1.6"/></svg></small><strong data-pp-to-label></strong></span></button>
        <button type="button" class="pp-pick" data-pp-pick aria-label="${esc(t('cards.phone.gallery'))}" title="${esc(t('cards.phone.gallery'))}">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="1.8"/><path d="m4 18 5-5 4 4 3-3 4 4"/></svg></button>
        <button type="button" hidden id="pp-shoot" data-pp-shoot aria-label="${esc(t('cards.phone.shoot'))}"></button>
      </div>
      <div class="pp-cats" data-pp-cats role="radiogroup" aria-label="${esc(t('cards.category'))}"></div>
    </div>
  </div>`;
}
const itemTitle = (kit, oi) => {
    const meta = kit.cardMeta(oi);
    return meta.hasLetter && oi.letter ? `${t('cards.letter')} ${oi.letter} · ${oi.name}` : (oi.name || meta.headLabel);
};
let paneGuard = null;
export function bindPhonePhotos(ctx, kit, root) {
    const pane = root.querySelector('[data-pp]');
    if (!pane)
        return;
    const mode = pane.dataset.pp;
    const rec = ctx.rec;
    const q = photoQueue();
    const can = canAttachPhotos(rec);
    const color = itemColors(rec);
    let releaseSelection;
    function selectionHistory() {
        if (ui.selecting && !releaseSelection) {
            releaseSelection = holdSheetHistory(() => {
                releaseSelection = null;
                ui.selecting = false;
                ui.sel.clear();
                paint();
                const select = root.querySelector('[data-ps-fwd="[data-pp-select]"]') || pane.querySelector('[data-pp-select]');
                select?.focus({ preventScroll: true });
            });
        }
        else if (!ui.selecting && releaseSelection) {
            releaseSelection();
            releaseSelection = null;
        }
    }
    const byCard = (ctx.ui.pp = ctx.ui.pp || {});
    const ui = (byCard[rec.id] = byCard[rec.id] || { sel: new Set(), target: {} });
    const dock = root.querySelector('[data-pp-dock]');
    let cats = [];
    let busy = 0;
    const tiles = new Map();
    foldDone();
    const items = () => (mode === 'oi' ? [ctx.oi].filter(Boolean) : (rec.photoItems || rec.oi || []));
    const me = () => session.state.userId;
    const local = () => q.list().filter((r) => String(r.cardId) === String(rec.id)
        && (r.owner == null || me() == null || String(r.owner) === String(me())));
    const target = ui.target;
    if (mode === 'oi')
        target.itemId = String(ctx.oi.id);
    function model() {
        const base = baseModel();
        const pass = (x) => (!PV.cat || (PV.cat === '-' ? x.cat == null : x.cat === PV.cat)) && (!PV.waiting || x.kind === 'q');
        let secs;
        if (mode === 'oi' || PV.group === 'item') {
            secs = base.map((s) => ({ ...s, tiles: s.tiles.filter(pass) })).filter((s) => s.tiles.length);
        }
        else {
            const groups = new Map();
            base.forEach((s) => s.tiles.filter(pass).forEach((x) => {
                const day = PV.group === 'date' ? String((x.file && (x.file.created || x.file.date)) || (x.r && x.r.created) || '').slice(0, 10) : '';
                const key = PV.group === 'cat' ? `g:${x.cat || '-'}` : `d:${day || '-'}`;
                if (!groups.has(key))
                    groups.set(key, { key, title: PV.group === 'cat' ? catLabel(x.cat) : (day ? new Date(day).toLocaleDateString(getFormatLocale(), { day: 'numeric', month: 'long', year: 'numeric' }) : t('cards.phone.noDate')), tiles: [] });
                groups.get(key).tiles.push({ ...x, caption: true });
            }));
            secs = [...groups.values()];
        }
        if (ui.focus)
            secs = secs.filter((s) => s.key === ui.focus);
        return secs;
    }
    function baseModel() {
        const list = local();
        const sections = [];
        const catOrder = (names) => {
            const known = cats.map((c) => c.name);
            return floorsAfterBase([...new Set([...known.filter((n) => names.includes(n)), ...names])]);
        };
        items().forEach((oi) => {
            const mineHere = list.filter((r) => String(r.itemId) === String(oi.id));
            const server = [];
            const collect = (owner, cat) => {
                for (let i = 0; i < (owner.photos?.[cat] || 0); i++) {
                    const f = owner.photoFiles?.[cat]?.[i] || null;
                    server.push({ key: f && f.localKey ? f.localKey : `s:${owner.id}|${cat}|${i}`, kind: 's', oi: owner, cat, i, file: f,
                        src: f ? (f.thumbUrl || thumbUrl(f.dataUrl)) : '', full: f ? f.dataUrl : '' });
                }
            };
            Object.keys(oi.photos || {}).forEach((cat) => collect(oi, cat));
            const land = photoOwner(rec, oi, LAND_PHOTO_CAT);
            if (mode === 'oi' && land !== oi)
                collect(land, LAND_PHOTO_CAT);
            const queued = mineHere.map((r) => ({ key: `q:${r.id}`, kind: 'q', oi, cat: r.catId != null ? r.cat : null, r, src: thumbOf(r) }));
            if (mode === 'oi') {
                const held = queued.filter((x) => x.cat == null);
                if (held.length)
                    sections.push({ key: 'hold', title: t('cards.phone.noCategory'), hold: true, tiles: held });
                const names = catOrder([...new Set([...server.map((x) => x.cat), ...queued.filter((x) => x.cat).map((x) => x.cat)])]);
                names.forEach((cat) => sections.push({ key: `c:${cat}`, title: catLabel(cat),
                    tiles: [...server.filter((x) => x.cat === cat), ...queued.filter((x) => x.cat === cat)] }));
            }
            else {
                const all = [...queued.filter((x) => x.cat == null), ...server, ...queued.filter((x) => x.cat != null)];
                const meta = kit.cardMeta(oi);
                if (all.length)
                    sections.push({ key: `i:${oi.id}`, title: itemTitle(kit, oi), badge: itemMark(oi), color: color(oi), name: oi.name || meta.headLabel, tiles: all, caption: true });
            }
        });
        return sections;
    }
    function stateOf(x) {
        if (x.kind !== 'q')
            return null;
        const r = x.r;
        if (r.state === HOLD)
            return { k: 'hold', label: t('cards.phone.noCategory') };
        if (r.state === SENDING)
            return { k: 'sending', label: `${Math.round((r.progress || 0) * 100)}%`, p: r.progress || 0 };
        if (r.state === FAILED)
            return { k: 'failed', label: t('cards.phone.failed') };
        if (r.state === QUEUED && r.attempts > 0)
            return { k: 'retry', label: t('cards.phone.retrying') };
        return { k: 'queued', label: t('cards.phone.queued') };
    }
    function tileEl(x) {
        let el = tiles.get(x.key);
        if (!el) {
            el = document.createElement('div');
            el.className = 'pp-tile';
            el.dataset.ppKey = x.key;
            el.innerHTML = `<button type="button" class="pp-open" data-pp-open><img alt="" loading="lazy" decoding="async" draggable="false"></button>
        <span class="pp-cap" data-pp-cap></span>
        <span class="pp-st" data-pp-st></span>
        <span class="pp-check" aria-hidden="true"></span>
        ${can ? `<button type="button" class="pp-del" data-pp-del aria-label="${esc(t('cards.phone.deleteShot'))}">
          ${mediaIcons.trash}</button>` : ''}`;
            tiles.set(x.key, el);
        }
        const img = el.querySelector('img');
        if (x.src && img.getAttribute('src') !== x.src)
            img.src = x.src;
        el.classList.toggle('pp-empty', !x.src);
        const st = stateOf(x);
        el.dataset.state = st ? st.k : 'sent';
        el.style.setProperty('--pp-p', st && st.p != null ? String(st.p) : '0');
        const stEl = el.querySelector('[data-pp-st]');
        stEl.textContent = st && st.k !== 'hold' ? st.label : '';
        stEl.hidden = !st || st.k === 'hold';
        stEl.setAttribute('role', st && st.k === 'failed' ? 'button' : 'status');
        const cap = el.querySelector('[data-pp-cap]');
        cap.textContent = x.caption ? catLabel(x.cat) : '';
        cap.hidden = !x.caption;
        el.classList.toggle('pp-nocat', x.cat == null);
        const on = ui.sel.has(x.key);
        el.classList.toggle('on', on);
        const open = el.querySelector('[data-pp-open]');
        if (ui.selecting)
            open.setAttribute('aria-pressed', String(on));
        else
            open.removeAttribute('aria-pressed');
        const where = mode === 'oc' ? `${itemTitle(kit, x.oi)} · ` : '';
        open.setAttribute('aria-label', `${where}${catLabel(x.cat)}${st ? ' · ' + st.label : ''}`);
        return el;
    }
    function toolbarHTML(sections) {
        const count = sections.reduce((n, s) => n + s.tiles.length, 0);
        const held = local().filter((r) => r.state === HOLD && (mode === 'oc' || String(r.itemId) === String(ctx.oi.id))).length;
        const failed = local().filter((r) => r.state === FAILED).length;
        const waiting = local().filter((r) => r.state === QUEUED || r.state === SENDING).length;
        const selecting = !!ui.selecting;
        const base = mode === 'oc' && PV.group === 'item' ? items() : [];
        const focused = base.find((oi) => ui.focus === `i:${oi.id}`);
        const here = focused && can && String(focused.id) !== String(target.itemId);
        const title = focused ? itemTitle(kit, focused) : t('cards.phone.allItems');
        const chips = selecting ? `<div class="pp-pills">
      <button type="button" class="pp-pill pp-view-item" data-pp-all>
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="m7.5 12 3 3 6-6"/></svg>
        <b>${esc(t(count && ui.sel.size === count ? 'pages.clear.selection' : 'pages.select.all'))}</b>
      </button></div>` : `<div class="pp-pills" role="toolbar">
        <button type="button" class="pp-pill pp-vw" data-pp-view aria-haspopup="dialog">${VIEW_ICON[PV.view]}${esc(t(`cards.phone.view.${PV.view}`))} ▾</button>
        ${base.length > 1 ? `<button type="button" class="pp-pill pp-view-item" data-pp-browse aria-haspopup="dialog">
          <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" stroke="currentColor" stroke-linejoin="round" stroke-width="1.7" fill="none"><path d="m2 8 10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5"/></svg>
          <b><small>${esc(t('mobile.ui.gallery'))} · </small>${esc(title)}</b><svg aria-hidden="true" width="12" height="16" viewBox="0 0 12 16"><path d="m2 6 4-4 4 4m-8 4 4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linejoin="round"/></svg>
        </button>` : ''}
        ${PV.cat || PV.waiting ? `<button type="button" class="pp-pill on" data-pp-view>${esc(PV.waiting ? t('cards.phone.onlyWaiting') : catLabel(PV.cat === '-' ? null : PV.cat))} ✕</button>` : ''}
      </div>`;
        return `${chips}
      ${here && !selecting ? `<button type="button" class="pp-use-target" data-pp-use="${esc(String(focused.id))}"><span data-item-color="${color(focused)}">${esc(itemMark(focused))}</span><span>${esc(t('cards.phone.shootHere'))} · ${esc(focused.name || title)}</span></button>` : ''}
      ${waiting || failed || held ? `<div class="pp-queue" role="status"><b>${esc(t('cards.phone.waiting', { n: waiting + failed + held }))}</b><span>${esc(t('cards.phone.queueWarning'))}</span></div>` : ''}
      <div class="pp-bar">
        <span class="pp-count">${selecting ? esc(t('cards.phone.selected', { n: ui.sel.size })) : esc(t('cards.phone.photos', { n: count }) + (waiting ? ` · ${t('cards.phone.waiting', { n: waiting })}` : ''))}</span>
        ${busy ? `<span class="pp-busy" role="status">${esc(t('cards.phone.preparing', { n: busy }))}</span>` : ''}
        ${can && count ? `<button type="button" class="pp-link" data-pp-select>${esc(selecting ? t('cards.phone.done') : t('cards.phone.select'))}</button>` : ''}
      </div>
      ${!can ? `<p class="pp-read-only">${esc(t('mobile.card.viewOnly'))}</p>` : ''}
      ${held && !selecting ? `<p class="pp-note" role="status">${esc(t('cards.phone.holdNote', { n: held }))}</p>` : ''}
      ${failed && !selecting ? `<p class="pp-note pp-note-bad" role="status">${esc(t('cards.phone.failedNote', { n: failed }))}
        <button type="button" class="pp-link" data-pp-retry-all>${esc(t('cards.phone.retryAll'))}</button></p>` : ''}`;
    }
    const blankHTML = () => `<div class="pc-blank pp-placeholder">
    <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true">
      <path d="M3 7h4l2-3h6l2 3h4v13H3z"/><circle cx="12" cy="13" r="4"/></svg><b>${esc(t('cards.phone.noShots'))}</b>
    <span class="pp-blank-hint">${esc(t(can ? 'cards.phone.noShotsHint' : 'mobile.ui.emptyPhotos'))}</span></div>`;
    let head = null;
    let headHTML = '';
    let visibleCount = 0;
    let body = null;
    function paint() {
        if (!pane.isConnected) {
            panes.delete(api);
            off();
            return;
        }
        ensureItem();
        const sections = model();
        const mosaic = PV.view === 'grid' && !ui.focus && sections.length > 1
            && sections.every((s) => s.badge && s.tiles.length === 1);
        const keys = new Set(sections.flatMap((s) => s.tiles.map((x) => x.key)));
        visibleCount = keys.size;
        [...ui.sel].forEach((k) => { if (!keys.has(k))
            ui.sel.delete(k); });
        if (!head) {
            pane.innerHTML = '<div class="pp-head" data-pp-head></div><div class="pp-body" data-pp-body></div>';
            head = pane.querySelector('[data-pp-head]');
            body = pane.querySelector('[data-pp-body]');
        }
        body.classList.toggle('pp-mosaic', mosaic);
        const toolbar = toolbarHTML(sections);
        if (toolbar !== headHTML) {
            head.innerHTML = toolbar;
            headHTML = toolbar;
        }
        selectionHistory();
        pane.classList.toggle('pp-selecting', !!ui.selecting);
        pane.dataset.ppView = PV.view;
        if (PV.view === 'stacks' && !ui.focus && !ui.selecting) {
            const shown = new Set(sections.map((s) => s.key));
            const empties = mode === 'oc' && PV.group === 'item' && PV.empty && !PV.cat && !PV.waiting
                ? items().filter((oi) => !shown.has(`i:${oi.id}`)) : [];
            const sig = JSON.stringify([sections.map((s) => [s.key, s.tiles.slice(0, 3).map((x) => x.src), s.tiles.length]), empties.map((oi) => oi.id)]);
            if (body.dataset.sig !== sig) {
                body.dataset.sig = sig;
                tiles.clear();
                const label = (s) => s.badge ? `<em class="pp-stk-lb" data-item-color="${s.color}">${esc(s.badge)}</em>${esc(String(s.name || '').replace(/\s*\(.*\)\s*$/, ''))}` : esc(s.title);
                body.innerHTML = sections.map((s) => {
                    const cats3 = [...new Set(s.tiles.map((x) => catLabel(x.cat)))].slice(0, 3).join(', ');
                    return `<button type="button" class="pp-stk" data-pp-stack="${esc(s.key)}">
            <span class="pp-fan">${s.tiles.slice(0, 3).reverse().map((x) => `<i>${x.src ? `<img src="${esc(x.src)}" alt="" loading="lazy" decoding="async">` : ''}</i>`).join('')}</span>
            <span class="pp-stk-tx"><b>${label(s)}</b><small>${esc(t('cards.phone.photos', { n: s.tiles.length }))}${cats3 && cats3 !== String(s.title || '') ? ` · ${esc(cats3)}` : ''}</small></span>
            <span class="pp-stk-ch" aria-hidden="true">›</span></button>`;
                }).join('') + empties.map((oi) => {
                    const it = shortItem(oi);
                    return `<button type="button" class="pp-stk empty" data-pp-empty-shoot="${esc(String(oi.id))}">
            <span class="pp-fan"><i></i></span>
            <span class="pp-stk-tx"><b>${it.letter ? `<em class="pp-stk-lb" data-item-color="${color(oi)}">${esc(it.letter)}</em>` : ''}${esc(String(oi.name || it.name).replace(/\s*\(.*\)\s*$/, ''))}</b><small>${esc(t('cards.phone.notShot'))}</small></span>
            <span class="pp-stk-ch shoot" aria-hidden="true">◎</span></button>`;
                }).join('') || blankHTML();
            }
            paintDock();
            return;
        }
        if (body.dataset.sig) {
            body.dataset.sig = '';
            body.innerHTML = '';
        }
        if (!sections.length) {
            body.innerHTML = blankHTML();
        }
        else {
            body.querySelector('.pc-blank')?.remove();
            const seen = new Set();
            sections.forEach((s, si) => {
                let sec = body.querySelector(`[data-pp-sec="${CSS.escape(s.key)}"]`);
                if (!sec) {
                    sec = document.createElement('section');
                    sec.className = 'pp-sec';
                    sec.dataset.ppSec = s.key;
                    sec.innerHTML = '<h3 class="pp-sec-h"></h3><div class="pp-grid" role="list"></div>';
                }
                if (body.children[si] !== sec)
                    body.insertBefore(sec, body.children[si] || null);
                seen.add(sec);
                sec.classList.toggle('pp-sec-hold', !!s.hold);
                const single = !ui.focus && s.badge && s.tiles.length === 1 && PV.view === 'grid' && (!ui.selecting || mosaic);
                sec.classList.toggle('pp-single', !!single);
                sec.classList.toggle('pp-detail', !!ui.focus && !!s.badge && PV.view === 'grid' && s.tiles.length === 1);
                sec.querySelector('.pp-sec-h').innerHTML = s.badge
                    ? `<i class="pp-sec-lb" data-item-color="${s.color}">${esc(s.badge)}</i><b>${esc(s.name)}${single ? `<small>${esc(catLabel(s.tiles[0].cat))}</small>` : ''}</b><span>${s.tiles.length}</span>`
                    : `${esc(s.title)} <span>${s.tiles.length}</span>`;
                sec.querySelector('.pp-sec-h').classList.toggle('pp-sec-hb', !!s.badge);
                if (s.badge)
                    sec.querySelector('.pp-sec-h').setAttribute('aria-label', s.title);
                if (single && !ui.selecting) {
                    const title = sec.querySelector('.pp-sec-h');
                    const button = document.createElement('button');
                    button.type = 'button';
                    button.className = 'pp-single-title';
                    button.innerHTML = title.innerHTML;
                    title.replaceChildren(button);
                }
                const grid = sec.querySelector('.pp-grid');
                s.tiles.forEach((x, i) => {
                    const el = tileEl({ ...x, caption: s.caption });
                    el.setAttribute('role', 'listitem');
                    if (grid.children[i] !== el)
                        grid.insertBefore(el, grid.children[i] || null);
                });
                while (grid.children.length > s.tiles.length)
                    grid.lastElementChild.remove();
            });
            [...body.children].forEach((c) => { if (!seen.has(c))
                c.remove(); });
        }
        [...tiles.keys()].forEach((k) => {
            if (keys.has(k))
                return;
            tiles.delete(k);
            if (k.startsWith('q:') && !q.get(k.slice(2)))
                dropThumb(k.slice(2));
        });
        paintDock();
    }
    const shortItem = (oi) => {
        const meta = kit.cardMeta(oi);
        const name = String(oi.name || meta.headLabel || '').split(/[—(,]/)[0].trim();
        return { letter: meta.hasLetter && oi.letter ? oi.letter : '', name: name.length > 18 ? name.slice(0, 17) + '…' : name };
    };
    function ensureItem() {
        if (target.itemId && items().some((o) => String(o.id) === String(target.itemId)))
            return;
        const first = items()[0];
        target.itemId = first ? String(first.id) : null;
    }
    const listTarget = (id) => kit.photoLists?.has(String(id));
    const categories = (list) => kit.photoLists?.size ? cats.filter((c) => (c.id === OTHER_PHOTO) === list) : cats;
    function paintTo() {
        const to = dock && dock.querySelector('[data-pp-to]');
        if (!to)
            return;
        ensureItem();
        const oi = items().find((o) => String(o.id) === String(target.itemId));
        const choices = categories(listTarget(target.itemId));
        if (target.catId !== null && choices.length && !choices.some((c) => c.id === target.catId)) {
            target.catId = choices[0].id;
            target.cat = choices[0].name;
        }
        const mark = to.querySelector('[data-pp-to-letter]');
        mark.textContent = oi ? itemMark(oi) : '';
        mark.dataset.itemColor = color(oi);
        mark.hidden = !oi || !!rec.movable;
        to.querySelector('[data-pp-to-label]').textContent = (oi && String(oi.name || kit.cardMeta(oi).headLabel || rec.title || '').replace(/\s*\(.*\)\s*$/, '')) || t('cards.phone.whereTitle');
        to.setAttribute('aria-label', [t('cards.phone.whereTitle'), oi ? itemTitle(kit, oi) : '', target.catId == null ? t('cards.phone.noCategory') : catLabel(target.cat)].filter(Boolean).join(' · '));
        to.disabled = items().length < 2;
    }
    const targetTiles = () => baseModel().flatMap((s) => s.tiles).filter((x) => String(x.oi.id) === String(target.itemId) || (mode === 'oi' && x.oi === ctx.oi?.landPhotos?.land));
    function askView() {
        const all = baseModel().flatMap((s) => s.tiles);
        const byCat = new Map();
        all.forEach((x) => { const k = x.cat == null ? '-' : x.cat; byCat.set(k, (byCat.get(k) || 0) + 1); });
        const groups = mode === 'oc' ? ['item', 'cat', 'date'] : ['cat', 'date'];
        if (!groups.includes(PV.group))
            PV.group = groups[0];
        const html = () => `<div class="modal-head pp-where-head"><button type="button" class="pda-cancel" data-v-reset>${esc(t('cards.phone.reset'))}</button><b>${esc(t('cards.phone.viewTitle'))}</b><button type="button" class="pp-where-done" data-modal-cancel>${esc(t('cards.phone.done'))}</button></div>
      <div class="modal-body pp-where">
        <div class="pp-where-h">${esc(t('cards.phone.viewKind'))}</div>
        <div class="pp-vpick">${VIEWS.map((v) => `<button type="button" class="${PV.view === v ? 'on' : ''}" data-v-view="${v}">${VIEW_ICON[v].replace(/width="15" height="15"/, 'width="30" height="30"')}<span>${esc(t(`cards.phone.view.${v}`))}</span></button>`).join('')}</div>
        <div class="pp-where-h">${esc(t('cards.phone.groupBy'))}</div>
        <div class="pp-vseg">${groups.map((g) => `<button type="button" class="${PV.group === g ? 'on' : ''}" data-v-group="${g}">${esc(t(`cards.phone.group.${g}`))}</button>`).join('')}</div>
        <div class="pp-where-h">${esc(t('cards.phone.show'))}</div>
        <div class="pp-where-cats"><button type="button" class="pp-cat${PV.cat ? '' : ' on'}" data-v-cat="">${esc(t('mobile.registry.all'))} · ${all.length}</button>${[...byCat].map(([k, n]) => `<button type="button" class="pp-cat${PV.cat === k ? ' on' : ''}" data-v-cat="${esc(k)}">${esc(catLabel(k === '-' ? null : k))} · ${n}</button>`).join('')}</div>
        <label class="pp-vtog"><span>${esc(t('cards.phone.onlyWaiting'))}</span><input type="checkbox" data-v-waiting ${PV.waiting ? 'checked' : ''}></label>
        ${mode === 'oc' ? `<label class="pp-vtog"><span>${esc(t('cards.phone.emptyItems'))}<small>${esc(t('cards.phone.emptyItemsHint'))}</small></span><input type="checkbox" data-v-empty ${PV.empty ? 'checked' : ''}></label>` : ''}
      </div>`;
        openModal(html(), {
            history: true, drag: true,
            dismiss: (close) => close(),
            onMount(back, close) {
                const modal = back.querySelector('.modal');
                modal.classList.add('modal-sheet', 'pp-where-sheet', 'pp-modes');
                const sync = () => {
                    for (const attr of ['view', 'group', 'cat']) {
                        modal.querySelectorAll(`[data-v-${attr}]`).forEach((b) => {
                            const active = b.getAttribute(`data-v-${attr}`) === PV[attr];
                            b.classList.toggle('on', active);
                            b.setAttribute('aria-pressed', String(active));
                        });
                    }
                    modal.querySelector('[data-v-waiting]').checked = PV.waiting;
                    const empty = modal.querySelector('[data-v-empty]');
                    if (empty)
                        empty.checked = PV.empty;
                };
                sync();
                const apply = () => { saveView(); ui.focus = null; paint(); sync(); };
                const wire = () => {
                    back.querySelector('[data-modal-cancel]').onclick = () => close();
                    back.querySelector('[data-v-reset]').onclick = () => { Object.assign(PV, { view: 'grid', group: groups[0], cat: '', waiting: false, empty: true }); apply(); };
                    back.querySelectorAll('[data-v-view]').forEach((b) => b.onclick = () => { PV.view = b.dataset.vView; apply(); });
                    back.querySelectorAll('[data-v-group]').forEach((b) => b.onclick = () => { PV.group = b.dataset.vGroup; apply(); });
                    back.querySelectorAll('[data-v-cat]').forEach((b) => b.onclick = () => { PV.cat = b.dataset.vCat; apply(); });
                    const w = back.querySelector('[data-v-waiting]');
                    if (w)
                        w.onchange = () => { PV.waiting = w.checked; apply(); };
                    const em = back.querySelector('[data-v-empty]');
                    if (em)
                        em.onchange = () => { PV.empty = em.checked; apply(); };
                };
                wire();
            },
        });
    }
    function askWhere(browse = false) {
        const current = browse ? (ui.focus?.slice(2) || '') : target.itemId;
        const sections = new Map(baseModel().map((s) => [s.key, s.tiles]));
        const heading = t(browse ? 'cards.phone.viewTarget' : 'cards.phone.whereTitle');
        const rows = items().map((oi) => {
            const { letter } = shortItem(oi);
            const name = String(oi.name || kit.cardMeta(oi).headLabel || rec.title || '').trim();
            return { id: String(oi.id), letter, name, mark: itemMark(oi), tone: color(oi), tiles: sections.get(`i:${oi.id}`) || [] };
        });
        if (browse)
            rows.unshift({ id: '', letter: '', name: t('cards.phone.allItems'), tiles: [...sections.values()].flat() });
        const option = ({ id, letter, name, mark, tone, tiles }) => {
            const selected = current === id;
            const detail = name.match(/^(.*?)\s*\((.+)\)\s*$/);
            const label = id ? mark : '▦';
            return `<button type="button" class="pp-where-it" data-where-item="${esc(id)}" aria-pressed="${selected}"
          data-where-text="${esc(`${letter} ${name}`.toLocaleLowerCase())}">
        <span class="pp-place-icon" data-item-color="${tone || 'other'}"><b>${esc(label)}</b></span>
        <span class="pp-where-tx"><b>${esc(detail ? detail[1] : name)}</b>
          ${detail ? `<small>${esc(detail[2])}</small>` : ''}${selected ? `<small class="pp-current">${esc(t('mobile.ui.chosen'))}</small>` : ''}</span>
        <span class="pp-where-n">${esc(t('cards.phone.photos', { n: tiles.length }))}</span>
        <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18"><path d="m2 9 4.5 4.5L16 4" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>
      </button>`;
        };
        openModal(`<div class="modal-head pp-where-head">
        <b>${esc(heading)}</b><button type="button" data-modal-cancel aria-label="${esc(t('cards.close'))}">×</button>
      </div>
      ${rows.length > 4 ? `<label class="pp-place-search">
        <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg>
        <input type="search" data-where-q placeholder="${esc(t('cards.phone.whereSearch'))}" aria-label="${esc(t('cards.phone.whereSearch'))}"></label>` : ''}
      <div class="modal-body pp-where">
        <div class="pp-where-list">${rows.map(option).join('')}</div>
        <p role="status" class="muted" hidden data-where-empty>${esc(t('cards.phone.noMatch'))}</p>
      </div>`, {
            history: true, drag: true,
            dismiss: (close) => close(),
            onMount(back, close) {
                const sheet = back.querySelector('.modal');
                sheet.classList.add('modal-sheet', 'pp-where-sheet', 'pp-place');
                sheet.setAttribute('aria-label', heading);
                back.querySelector('[data-modal-cancel]').onclick = () => close();
                const choices = [...sheet.querySelectorAll('[data-where-item]')];
                const scroll = sheet.querySelector('.pp-where');
                const active = choices.find((b) => b.getAttribute('aria-pressed') === 'true');
                if (active && active.offsetTop + active.offsetHeight > scroll.clientHeight)
                    scroll.scrollTop = active.offsetTop - (scroll.clientHeight - active.offsetHeight) / 2;
                const q = sheet.querySelector('[data-where-q]');
                if (q)
                    q.oninput = () => {
                        const term = q.value.trim().toLocaleLowerCase();
                        choices.forEach((b) => { b.hidden = !b.dataset.whereText.includes(term); });
                        sheet.querySelector('[data-where-empty]').hidden = choices.some((b) => !b.hidden);
                        scroll.scrollTop = 0;
                    };
                choices.forEach((b) => b.onclick = () => {
                    const id = b.dataset.whereItem;
                    if (browse)
                        ui.focus = id ? `i:${id}` : null;
                    else
                        target.itemId = id;
                    close();
                    paint();
                });
            },
        });
    }
    let catsSig = '';
    let catsOn = null;
    function paintCats() {
        paintTo();
        const box = dock.querySelector('[data-pp-cats]');
        if (!box)
            return;
        const on = target.catId == null ? '' : String(target.catId);
        const mine = targetTiles();
        const shot = (name) => mine.filter((x) => (name == null ? x.cat == null : x.cat === name || String(x.cat || '').startsWith(name + FLOOR_SEP))).length;
        const list = [...categories(listTarget(target.itemId)).map((c) => ({ id: String(c.id), label: catLabel(c.name), n: shot(c.name) })),
            { id: '', label: t('cards.phone.noCategory'), n: shot(null), none: true }];
        const sig = list.map((c) => `${c.id}:${c.label}:${c.n}`).join('|');
        if (sig !== catsSig) {
            catsSig = sig;
            box.innerHTML = list.map((c) => `<button type="button" role="radio" class="pp-cat${c.none ? ' pp-cat-none' : ''}" data-pp-catpick="${esc(c.id)}">${esc(c.label)}${c.none && !c.n ? '' : `<em${c.n ? '' : ' class="zero"'}>${c.n}</em>`}</button>`).join('');
        }
        let cur = null;
        box.querySelectorAll('[data-pp-catpick]').forEach((b) => {
            const sel = b.dataset.ppCatpick === on;
            b.classList.toggle('on', sel);
            b.setAttribute('aria-checked', String(sel));
            if (sel)
                cur = b;
        });
        if (cur && catsOn !== on) {
            const offset = cur.getBoundingClientRect().left - box.getBoundingClientRect().left;
            box.scrollLeft += offset - (box.clientWidth - cur.offsetWidth) / 2;
        }
        catsOn = on;
        const shutter = dock.querySelector('[data-pp-shoot]');
        const destination = dock.querySelector('[data-pp-to]')?.getAttribute('aria-label');
        if (shutter && destination)
            shutter.setAttribute('aria-label', t('cards.phone.shoot') + ' · ' + destination);
    }
    let recent = null;
    function paintDock() {
        if (!dock)
            return;
        paintCats();
        const mine = targetTiles();
        const last = [...mine].reverse().find((x) => x.kind === 'q' && x.src) || mine.find((x) => x.src);
        recent = last ? last.key : null;
        const btn = dock.querySelector('[data-pp-recent]');
        if (btn) {
            const img = btn.querySelector('[data-pp-last]');
            if (last && img.getAttribute('src') !== last.src)
                img.src = last.src;
            img.hidden = !last;
            btn.querySelector('[data-pp-n]').textContent = String(mine.length);
            btn.disabled = !last;
            btn.setAttribute('aria-label', t('cards.phone.photos', { n: mine.length }));
        }
        dock.classList.toggle('pp-dock-sel', !!ui.selecting);
        let sel = dock.querySelector('[data-pp-selbar]');
        if (ui.selecting) {
            if (!sel) {
                sel = document.createElement('div');
                sel.className = 'pp-selbar';
                sel.dataset.ppSelbar = '';
                sel.innerHTML = `<button type="button" class="pp-sel-del" data-pp-sel-del aria-label="${esc(t('cards.phone.delete'))}">${mediaIcons.trash}</button>
          <button type="button" class="pp-sel-cat" data-pp-sel-cat><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M3 3h9l9 9-9 9-9-9z"/><circle cx="8" cy="8" r="1.3"/></svg>${esc(t('cards.phone.setCategory'))}</button>`;
                dock.appendChild(sel);
                sel.querySelector('[data-pp-sel-del]').onclick = () => removeShots([...ui.sel]);
                sel.querySelector('[data-pp-sel-cat]').onclick = () => categorize([...ui.sel]);
            }
            sel.querySelectorAll('button').forEach((b) => { b.disabled = ui.sel.size === 0; });
        }
        else if (sel)
            sel.remove();
    }
    function picked(keys) {
        const all = new Map(model().flatMap((sec) => sec.tiles).map((x) => [x.key, x]));
        const list = keys.map((k) => all.get(k)).filter(Boolean);
        return {
            queued: list.filter((x) => x.kind === 'q').map((x) => x.r.id),
            server: list.filter((x) => x.kind === 's').sort((a, b) => b.i - a.i),
        };
    }
    async function loadCats() {
        try {
            cats = await photoCategories(kit.photoKind);
        }
        catch {
            cats = [];
        }
        if (kit.photoCats)
            cats = cats.filter((c) => kit.photoCats.includes(c.name) || (kit.photoLists?.size && c.id === OTHER_PHOTO));
        if (target.catId === undefined && cats.length) {
            target.catId = cats[0].id;
            target.cat = cats[0].name;
        }
        paint();
    }
    async function askCategory(title, list) {
        if (!cats.length)
            await loadCats();
        const key = await actionSheet({
            title,
            actions: categories(list).map((c) => ({ key: String(c.id), label: catLabel(c.name) })),
        });
        return key == null ? null : cats.find((c) => String(c.id) === key) || null;
    }
    async function askItem() {
        const list = items();
        if (list.length === 1)
            return String(list[0].id);
        const key = await actionSheet({
            title: t('cards.phone.pickItem'), selectedKey: target.itemId,
            actions: list.map((oi) => ({ key: String(oi.id), label: itemTitle(kit, oi) })),
        });
        return key;
    }
    let stopCamera;
    async function shoot(camera) {
        if (navigator.onLine === false) {
            ctx.toast(t('api.network'), 'warn');
            return;
        }
        ensureItem();
        if (!target.itemId || !items().some((o) => String(o.id) === String(target.itemId))) {
            const id = await askItem();
            if (!id)
                return;
            target.itemId = id;
        }
        const { itemId, catId, cat } = target;
        const count = () => baseModel().flatMap(s => s.tiles).filter(x => String(x.oi.id) === String(itemId)).length;
        const add = async (files) => {
            const left = Math.max(0, SHOT_LIMIT - count());
            if (files.length > left)
                ctx.toast(t('cards.phone.photoLimit', { n: SHOT_LIMIT }), 'warn');
            if (left && files.length)
                await ingest(files.slice(0, left), { itemId, catId, cat });
        };
        if (count() >= SHOT_LIMIT)
            return ctx.toast(t('cards.phone.photoLimit', { n: SHOT_LIMIT }), 'warn');
        const native = async () => {
            const got = await pickFile('image/*', { camera, multiple: !camera, exclusive: true });
            await add((Array.isArray(got) ? got : [got]).filter(Boolean));
        };
        if (!camera || !window.isSecureContext || !navigator.mediaDevices?.getUserMedia)
            return native();
        const item = items().find(x => String(x.id) === String(itemId));
        stopCamera = openBurst({
            label: [item && itemTitle(kit, item), catId == null ? t('cards.phone.noCategory') : catLabel(cat)].filter(Boolean).join(' · '),
            count, enqueue: file => add([file]), fallback: native, fail: e => ctx.toast(e.message || t('cards.loadPhoto'), 'warn'),
        });
    }
    async function ingest(files, { itemId, catId, cat }) {
        busy += files.length;
        paint();
        let skipped = 0;
        for (const file of files) {
            try {
                if (isUploadTooLarge(file)) {
                    skipped += 1;
                    continue;
                }
                const s = await shrinkPhoto(file);
                await q.add([{
                        cardId: rec.id, itemId, typeId: rec.typeId, kind: kit.photoKind,
                        catId: catId ?? null, cat: catId != null ? cat : null,
                        blob: s.blob, thumb: s.thumb, name: s.name, type: s.type,
                        shotDate: (s.exif && s.exif.takenOn) || new Date().toISOString().slice(0, 10),
                        gps: (s.exif && s.exif.gps) || null, width: s.width, height: s.height, origBytes: file.size,
                    }]);
            }
            catch (e) {
                ctx.toast(e.message || t('cards.loadPhoto'), 'warn');
            }
            finally {
                busy -= 1;
                paint();
            }
        }
        if (skipped)
            ctx.toast(t('cards.fileSizeError', { value1: MAX_UPLOAD_MB }), 'warn');
    }
    async function categorize(keys) {
        const { queued, server } = picked(keys);
        const list = server.some((x) => listTarget(x.oi.id)) || queued.some((id) => listTarget(q.get(id)?.itemId));
        const cat = await askCategory(t('cards.phone.pickCategory'), list);
        if (!cat)
            return;
        try {
            await q.categorize(queued, cat.id, cat.name);
        }
        catch (error) {
            ctx.toast(error.message || t('api.network'), 'warn');
            return;
        }
        let failed = 0;
        for (const x of server.filter((y) => y.cat !== cat.name)) {
            if (!x.file || !x.file.docId) {
                failed += 1;
                continue;
            }
            try {
                const dst = photoOwner(rec, mode === 'oi' ? ctx.oi : x.oi, cat.name);
                await apiPatch(`/documents/${encodeURIComponent(x.file.docId)}`, [
                    ...(dst === x.oi ? [] : [{ op: 'replace', path: '/card_item_id', value: Number(dst.id) }]),
                    { op: 'replace', path: '/category_id', value: cat.id },
                    { op: 'replace', path: '/floor_id', value: null },
                ]);
                const f = takeShot(x.oi, x.cat, x.i);
                addShot(dst, cat.name, f);
            }
            catch {
                failed += 1;
            }
        }
        if (failed)
            ctx.toast(t('cards.phone.recatFailed', { n: failed }), 'warn');
        target.catId = cat.id;
        target.cat = cat.name;
        ui.selecting = false;
        ui.sel.clear();
        paint();
    }
    async function removeShots(keys) {
        if (!keys.length)
            return;
        const shared = picked(keys).server.some((x) => sharedLandPhoto(rec, x.oi, x.cat));
        const pick = await actionSheet({
            title: t('cards.phone.deleteTitle', { n: keys.length }),
            actions: [{ key: 'del', label: t('cards.phone.delete'), danger: true, hint: t(shared ? 'cards.landPhotoDelete' : 'cards.phone.deleteHint') }],
        });
        if (pick !== 'del')
            return;
        const { queued, server } = picked(keys);
        if (!queued.length && server.length === 1 && server[0].file?.docId) {
            removeOneUndoable(server[0]);
            return;
        }
        await flushPendingDeletes();
        await q.remove(queued);
        let failed = 0;
        for (const x of server) {
            if (!x.file || !x.file.docId) {
                failed += 1;
                continue;
            }
            try {
                await apiDelete(`/documents/${encodeURIComponent(x.file.docId)}`);
                takeShot(x.oi, x.cat, x.i);
            }
            catch {
                failed += 1;
            }
        }
        if (failed)
            ctx.toast(t('cards.phone.deleteFailed', { n: failed }), 'warn');
        ui.sel.clear();
        if (!model().length)
            ui.selecting = false;
        paint();
    }
    function removeOneUndoable(x) {
        const { oi, cat, file } = x;
        let at = -1;
        const afterChange = () => {
            ui.sel.clear();
            if (!model().length)
                ui.selecting = false;
            paint();
        };
        undoableDelete({
            toast: ctx.toast,
            message: t('cards.photoDeleted'),
            hide: () => {
                at = (oi.photoFiles?.[cat] || []).findIndex((f) => f?.docId === file.docId);
                if (at >= 0)
                    takeShot(oi, cat, at);
                afterChange();
            },
            restore: () => {
                if (at < 0)
                    return;
                oi.photoFiles = oi.photoFiles || {};
                oi.photos = oi.photos || {};
                const arr = oi.photoFiles[cat] || (oi.photoFiles[cat] = []);
                if (!arr.some((f) => f?.docId === file.docId)) {
                    arr.splice(Math.min(at, arr.length), 0, file);
                    oi.photos[cat] = (Number(oi.photos[cat]) || 0) + 1;
                }
                afterChange();
            },
            commit: () => apiDelete(`/documents/${encodeURIComponent(file.docId)}`),
            onFail: () => ctx.toast(t('cards.phone.deleteFailed', { n: 1 }), 'warn'),
        });
    }
    function open(key, all = model().flatMap((s) => s.tiles)) {
        const shown = all.filter((x) => x.kind === 'q' || x.full);
        const at = shown.findIndex((x) => x.key === key);
        if (at < 0)
            return;
        const urls = [];
        const list = shown.map((x) => {
            let src = x.full;
            if (x.kind === 'q') {
                src = URL.createObjectURL(x.r.blob);
                urls.push(src);
            }
            const st = stateOf(x);
            return { src, title: catLabel(x.cat), sub: [mode === 'oc' ? itemTitle(kit, x.oi) : '', st ? st.label : ''].filter(Boolean).join(' · ') };
        });
        openLightbox({
            items: list, index: at,
            onDelete: can ? (i) => removeShots([shown[i].key]) : undefined,
            from: (i) => tiles.get(shown[i].key)?.getBoundingClientRect() || null,
            onClose: () => urls.forEach((u) => URL.revokeObjectURL(u)),
        });
    }
    function toggle(key) {
        const tile = tiles.get(key);
        if (!tile)
            return;
        const on = !ui.sel.has(key);
        if (on)
            ui.sel.add(key);
        else
            ui.sel.delete(key);
        tile.classList.toggle('on', on);
        tile.querySelector('[data-pp-open]').setAttribute('aria-pressed', String(on));
        head.querySelector('.pp-count').textContent = t('cards.phone.selected', { n: ui.sel.size });
        head.querySelector('[data-pp-all] b').textContent = t(ui.sel.size === visibleCount ? 'pages.clear.selection' : 'pages.select.all');
        headHTML = '';
        dock?.querySelectorAll('[data-pp-selbar] button').forEach((b) => { b.disabled = ui.sel.size === 0; });
    }
    let press = null;
    pane.onpointerdown = (e) => {
        const tile = e.target.closest('.pp-tile');
        if (!tile || !can || e.target.closest('[data-pp-del]'))
            return;
        const at = { x: e.clientX, y: e.clientY };
        press = { key: tile.dataset.ppKey, at, fired: false, timer: setTimeout(() => {
                press.fired = true;
                ui.selecting = true;
                ui.sel.add(tile.dataset.ppKey);
                navigator.vibrate?.(8);
                paint();
            }, LONG_PRESS) };
    };
    const unpress = (e) => {
        if (!press)
            return;
        if (e.type === 'pointermove' && Math.hypot(e.clientX - press.at.x, e.clientY - press.at.y) < 10)
            return;
        clearTimeout(press.timer);
        if (e.type !== 'pointerup')
            press = press.fired ? press : null;
    };
    pane.onpointermove = unpress;
    pane.onpointerup = unpress;
    pane.onpointercancel = unpress;
    pane.oncontextmenu = (e) => { if (e.target.closest('.pp-tile'))
        e.preventDefault(); };
    pane.onclick = (e) => {
        const longPressed = press && press.fired;
        press = null;
        const tile = e.target.closest('.pp-tile');
        if (ui.selecting && e.target.closest('[data-pp-all]')) {
            const visible = model().flatMap((s) => s.tiles);
            if (ui.sel.size === visible.length)
                ui.sel.clear();
            else
                visible.forEach((x) => ui.sel.add(x.key));
            paint();
            pane.querySelector('[data-pp-all]')?.focus({ preventScroll: true });
            return;
        }
        if (e.target.closest('[data-pp-select]')) {
            ui.selecting = !ui.selecting;
            ui.sel.clear();
            paint();
            return;
        }
        if (e.target.closest('[data-pp-item]')) {
            askItem().then((id) => { if (id) {
                target.itemId = id;
                paint();
            } });
            return;
        }
        const vw = e.target.closest('button[data-pp-view]');
        if (vw) {
            askView();
            return;
        }
        if (e.target.closest('[data-pp-browse]')) {
            askWhere(true);
            return;
        }
        const use = e.target.closest('[data-pp-use]');
        if (use) {
            target.itemId = use.dataset.ppUse;
            paint();
            return;
        }
        const single = e.target.closest('.pp-single .pp-sec-h');
        if (single && ui.selecting) {
            toggle(single.parentElement.querySelector('[data-pp-key]').dataset.ppKey);
            return;
        }
        if (single) {
            ui.focus = single.parentElement.dataset.ppSec;
            paint();
            pane.querySelector('[data-pp-browse]')?.focus({ preventScroll: true });
            window.scrollTo({ top: 0, behavior: 'instant' });
            return;
        }
        const stk = e.target.closest('[data-pp-stack]');
        if (stk) {
            ui.focus = stk.dataset.ppStack;
            paint();
            window.scrollTo({ top: 0, behavior: 'instant' });
            return;
        }
        const es = e.target.closest('[data-pp-empty-shoot]');
        if (es) {
            target.itemId = es.dataset.ppEmptyShoot;
            paintDock();
            shoot(true);
            return;
        }
        if (e.target.closest('[data-pp-retry-all]')) {
            q.retry(local().filter((r) => r.state === FAILED).map((r) => r.id)).catch((error) => ctx.toast(error.message, 'warn'));
            return;
        }
        if (!tile)
            return;
        const key = tile.dataset.ppKey;
        if (longPressed)
            return;
        if (e.target.closest('[data-pp-del]')) {
            removeShots([key]);
            return;
        }
        if (ui.selecting) {
            toggle(key);
            return;
        }
        if (tile.dataset.state === 'failed' && e.target.closest('[data-pp-st]')) {
            q.retry(picked([key]).queued).catch((error) => ctx.toast(error.message, 'warn'));
            return;
        }
        open(key);
    };
    if (dock) {
        dock.querySelector('[data-pp-cats]')?.addEventListener('click', (e) => {
            const b = e.target.closest('[data-pp-catpick]');
            if (!b)
                return;
            const c = cats.find((x) => String(x.id) === b.dataset.ppCatpick);
            target.catId = c ? c.id : null;
            target.cat = c ? c.name : null;
            paintCats();
        });
        dock.querySelector('[data-pp-to]')?.addEventListener('click', () => askWhere());
        if (ctx.ui.startPhotoTarget != null && ctx.ui.startPhotoTarget === rec.id) {
            delete ctx.ui.startPhotoTarget;
            requestAnimationFrame(() => { if (pane.isConnected && !ui.selecting)
                askWhere(); });
        }
        dock.querySelector('[data-pp-recent]')?.addEventListener('click', () => { if (recent)
            open(recent, targetTiles()); });
        dock.querySelector('[data-pp-shoot]')?.addEventListener('click', () => shoot(true));
        dock.querySelector('[data-pp-pick]')?.addEventListener('click', () => shoot(false));
    }
    const cardOf = (hash) => hash.split('?')[0].split('/').slice(0, 4).join('/');
    const home = cardOf(location.hash);
    paneGuard?.();
    const releaseGuard = setLeaveGuard({
        dirty: () => pane.isConnected && cardOf(location.hash) !== home && local().some((r) => r.state === HOLD),
        ask: async () => {
            const n = local().filter((r) => r.state === HOLD).length;
            const pick = await actionSheet({
                title: t('cards.phone.holdTitle', { n }),
                actions: [
                    { key: 'stay', label: t('cards.phone.holdStay') },
                    { key: 'leave', label: t('cards.phone.holdLeave'), hint: t('cards.phone.holdLeaveHint') },
                ],
            });
            return pick === 'leave';
        },
    });
    let frame = 0;
    const off = q.subscribe(() => {
        if (frame)
            return;
        frame = requestAnimationFrame(() => { frame = 0; paint(); });
    });
    const api = { paint };
    paneGuard = () => {
        stopCamera?.();
        cancelAnimationFrame(frame);
        off();
        panes.delete(api);
        releaseGuard();
        releaseSelection?.();
        releaseSelection = null;
        ui.selecting = false;
        ui.sel.clear();
    };
    panes.add(api);
    paint();
    loadCats();
}
export function releasePhonePhotos() {
    paneGuard?.();
    paneGuard = null;
}
