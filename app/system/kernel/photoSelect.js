import { t } from '../localization/index.js';
import { esc } from './dom.js';
import { apiDelete } from './api.js';
import { openModal, confirmDialog } from './dialog.js';
import { openLightbox } from './lightbox.js';
import { dictValueId, photoCategories } from './fileUpload.js';
import { canManagePhotos } from './phonePhotos.js';
import { movePhotoToCategory, movePhotoToLetter } from './photoMove.js';
import { photoOwner, photoDeleteText, LAND_PHOTO_CAT } from './photoLand.js';
import { photoCatKeys, photoSlot, withFloors, floorBaseOf, floorLabel, FLOOR_SEP } from './photoFloors.js';
import { photoLetters, oiLabel } from './unassignedPhotos.js';
import { undoableDelete } from './undoDelete.js';
import { showFailure } from './failure.js';
import { thumbUrl } from './photoSize.js';
import { DWELL_LETTER_MS } from './dropTargets.js';
import { eachLimit } from './eachLimit.js';
const redraw = (ctx) => (ctx.redrawKeepingInput || ctx.render)();
const oiById = (ctx, id) => ((ctx.rec && ctx.rec.oi) || []).find((o) => String(o.id) === String(id)) || null;
export function orderedShots(oi) {
    const counts = (oi && oi.photos) || {};
    return photoCatKeys(oi, Object.keys(counts))
        .filter((cat) => Number(counts[cat]) > 0)
        .flatMap((cat) => Array.from({ length: Number(counts[cat]) }, (_, i) => ({
        cat, i, file: (((oi.photoFiles || {})[cat]) || [])[i] || null,
    })));
}
const catTitle = (oi, cat) => (floorBaseOf(cat) ? `${floorBaseOf(cat)}${FLOOR_SEP}${floorLabel(oi, cat)}` : cat);
export function openShotLightbox(oi, cat, i, { scope = null } = {}) {
    const shots = orderedShots(oi).filter((s) => s.file && s.file.dataUrl);
    if (!shots.length)
        return null;
    const at = Math.max(0, shots.findIndex((s) => s.cat === cat && s.i === Number(i)));
    const where = oiLabel(oi);
    const frame = (k) => {
        const s = shots[k];
        if (!s || typeof document === 'undefined')
            return null;
        const root = (scope && scope.root) || document;
        const want = `${oi.id}|${s.cat}:${s.i}`;
        const el = [...root.querySelectorAll('[data-open-photo]')].filter((n) => n.dataset.openPhoto === want).find((n) => n.getClientRects().length && n.getBoundingClientRect().width);
        return el ? el.getBoundingClientRect() : null;
    };
    return openLightbox({
        items: shots.map((s) => ({ src: s.file.dataUrl, title: `${catTitle(oi, s.cat)} · ${s.i + 1}`, sub: [where, s.file.name].filter(Boolean).join(' · ') })),
        index: at,
        from: frame,
    });
}
function selState(ctx) {
    const st = ctx.ui.photoSel;
    return st && st.oiId ? st : { oiId: null, ids: [], anchor: null };
}
function selIds(ctx, oi) {
    const st = selState(ctx);
    if (!oi || String(st.oiId) !== String(oi.id))
        return [];
    const have = new Set(orderedShots(oi).map((s) => s.file && s.file.docId).filter(Boolean));
    return st.ids.filter((id) => have.has(id));
}
function setSel(ctx, oi, ids, anchor) {
    ctx.ui.photoSel = { oiId: oi ? oi.id : null, ids: [...new Set(ids)], anchor: anchor === undefined ? selState(ctx).anchor : anchor };
}
export function nextSelection(order, picked, id, { shift = false, anchor = null } = {}) {
    const now = new Set(picked);
    if (shift && anchor && order.includes(anchor)) {
        const [a, b] = [order.indexOf(anchor), order.indexOf(id)].sort((x, y) => x - y);
        order.slice(a, b + 1).forEach((x) => now.add(x));
        return { ids: order.filter((x) => now.has(x)), anchor };
    }
    if (now.has(id))
        now.delete(id);
    else
        now.add(id);
    return { ids: order.filter((x) => now.has(x)), anchor: id };
}
export function photoSelBarHTML(oi) {
    return `<div class="ph-selbar" data-ph-selbar="${esc(oi.id)}" role="group" aria-label="${esc(t('photos.group.label'))}" hidden>
    <span class="ph-selbar-count">${esc(t('photos.group.selected'))} <b data-ph-sel-n>0</b></span>
    <button type="button" class="btn btn-primary btn-sm" data-ph-sel-move>${esc(t('photos.sel.move'))}</button>
    <button type="button" class="btn btn-ghost btn-sm ph-selbar-del" data-ph-sel-delete>${esc(t('photos.sel.delete'))}</button>
    <button type="button" class="btn btn-ghost btn-sm" data-ph-sel-clear>${esc(t('photos.group.clear'))}</button>
  </div>`;
}
const thumbs = new Map();
function preload(oi, ids) {
    if (typeof Image === 'undefined')
        return;
    orderedShots(oi).forEach((x) => {
        const id = x.file && x.file.docId;
        if (!id || !ids.has(id) || thumbs.has(id) || !x.file.dataUrl)
            return;
        const img = new Image();
        img.decoding = 'async';
        img.src = thumbUrl(x.file.dataUrl);
        thumbs.set(id, img);
    });
}
function paint(ctx, oi) {
    const s = ctx.scope;
    const ids = new Set(selIds(ctx, oi));
    preload(oi, ids);
    s.$$('[data-sel-doc]').forEach((el) => {
        const on = ids.has(el.dataset.selDoc);
        el.classList.toggle('is-sel', on);
        el.classList.toggle('ph-selecting', ids.size > 0);
        if (el.classList.contains('ph-tile'))
            el.setAttribute('aria-pressed', on ? 'true' : 'false');
        const box = el.querySelector(':scope > [data-ph-check] .ck-box');
        if (box)
            box.classList.toggle('is-on', on);
    });
    const shots = orderedShots(oi);
    s.$$('[data-ph-sel-all]').forEach((c) => {
        const inCat = shots.filter((x) => x.cat === c.dataset.phSelAll && x.file && x.file.docId);
        const n = inCat.filter((x) => ids.has(x.file.docId)).length;
        c.checked = !!inCat.length && n === inCat.length;
        c.indeterminate = n > 0 && n < inCat.length;
    });
    s.$$('[data-ph-selbar]').forEach((bar) => {
        bar.hidden = !ids.size;
        const n = bar.querySelector('[data-ph-sel-n]');
        if (n)
            n.textContent = String(ids.size);
    });
}
export function openPhotoTile(ctx, el, e, { fallbackOiId = null, fallback = null } = {}) {
    const [oiIdRaw, rest = ''] = el.dataset.openPhoto.split('|');
    const sep = rest.lastIndexOf(':');
    const cat = rest.slice(0, sep);
    const i = Number(rest.slice(sep + 1));
    const oi = oiById(ctx, oiIdRaw || fallbackOiId);
    const doc = el.dataset.selDoc;
    if (oi && doc && canManagePhotos(ctx.rec)) {
        const picked = selIds(ctx, oi);
        const toggle = e && (e.ctrlKey || e.metaKey || e.shiftKey);
        const box = e && e.target && e.target.closest && e.target.closest('[data-ph-check]');
        if (toggle || box || picked.length) {
            const order = orderedShots(oi).map((s) => s.file && s.file.docId).filter(Boolean);
            const st = selState(ctx);
            const next = nextSelection(order, picked, doc, { shift: !!(e && e.shiftKey), anchor: String(st.oiId) === String(oi.id) ? st.anchor : null });
            setSel(ctx, oi, next.ids, next.anchor);
            paint(ctx, oi);
            return 'select';
        }
    }
    if (e && e.detail >= 2 && oi && openShotLightbox(oi, cat, i, { scope: ctx.scope }))
        return 'open';
    if (fallback)
        fallback();
    return 'fallback';
}
function takeShot(oi, docId) {
    for (const cat of Object.keys(oi.photoFiles || {})) {
        const files = oi.photoFiles[cat] || [];
        const at = files.findIndex((f) => f && f.docId === docId);
        if (at < 0)
            continue;
        const [file] = files.splice(at, 1);
        oi.photos[cat] = Math.max(0, (Number(oi.photos[cat]) || 0) - 1);
        if (!oi.photos[cat]) {
            delete oi.photos[cat];
            delete oi.photoFiles[cat];
        }
        return { file, cat, at };
    }
    return null;
}
function putShot(oi, cat, file, at = Infinity) {
    oi.photos = oi.photos || {};
    oi.photoFiles = oi.photoFiles || {};
    const files = (oi.photoFiles[cat] = oi.photoFiles[cat] || []);
    const count = Number(oi.photos[cat]) || 0;
    while (files.length < count)
        files.push(null);
    files.splice(Math.min(at, files.length), 0, file);
    oi.photos[cat] = count + 1;
}
export async function moveShots(ctx, { from, to, key, docIds, kind, resolveCategory, patchCat = movePhotoToCategory, patchLetter = movePhotoToLetter, onChange }) {
    to = photoOwner(ctx.rec, to, key);
    const slot = photoSlot(to, key);
    let categoryId = null;
    try {
        categoryId = await (resolveCategory ? resolveCategory(slot.cat) : dictValueId('PhotoCat', slot.cat, kind));
    }
    catch {
        categoryId = null;
    }
    if (categoryId == null)
        throw new Error(t('cards.photoCategoryMissing', { value1: slot.cat }));
    const taken = [];
    docIds.forEach((id) => {
        const x = takeShot(from, id);
        if (!x)
            return;
        if (from === to && x.cat === key) {
            putShot(from, x.cat, x.file, x.at);
            return;
        }
        taken.push({ docId: id, ...x });
    });
    const sorted = taken.slice().sort((a, b) => a.at - b.at);
    sorted.forEach((x) => putShot(to, key, x.file));
    if (slot.floorId != null)
        to.photoFloorIds = { ...(to.photoFloorIds || {}), [key]: String(slot.floorId) };
    if (onChange)
        onChange();
    const failed = [];
    for (const x of taken) {
        try {
            if (from === to)
                await patchCat(x.docId, categoryId, slot.floorId);
            else
                await patchLetter(x.docId, to.id, categoryId, slot.floorId);
        }
        catch (error) {
            failed.push({ ...x, error });
        }
    }
    failed.sort((a, b) => a.at - b.at).forEach((x) => {
        const back = takeShot(to, x.docId);
        if (back)
            putShot(from, x.cat, back.file, x.at);
    });
    if (failed.length && onChange)
        onChange();
    const bad = new Set(failed.map((x) => x.docId));
    return { moved: taken.filter((x) => !bad.has(x.docId)), failed };
}
export async function runMove(ctx, { from, to, key, ids, kind }) {
    to = photoOwner(ctx.rec, to, key);
    const label = to === from ? catTitle(to, key) : `${oiLabel(to)} · ${catTitle(to, key)}`;
    const openAcc = (o, key) => { ctx.ui.accOpen = ctx.ui.accOpen || {}; ctx.ui.accOpen['ph|' + o.id + '|' + key] = true; };
    let res;
    try {
        res = await moveShots(ctx, { from, to, key, docIds: ids, kind, onChange: () => { openAcc(to, key); redraw(ctx); } });
    }
    catch (error) {
        ctx.toast((error && error.message) || t('photos.move.noReason'), 'warn');
        return null;
    }
    const { moved, failed } = res;
    setSel(ctx, from, failed.map((x) => x.docId), null);
    redraw(ctx);
    if (failed.length) {
        const reason = (failed[0].error && failed[0].error.message) || t('photos.move.noReason');
        ctx.toast(moved.length
            ? t('photos.group.partial', { done: moved.length, total: ids.length, n: failed.length, reason })
            : t('photos.group.failed', { n: failed.length, reason }), 'warn');
    }
    if (!moved.length)
        return res;
    const undo = async () => {
        const groups = new Map();
        moved.forEach((x) => { if (!groups.has(x.cat))
            groups.set(x.cat, []); groups.get(x.cat).push(x.docId); });
        let left = 0;
        for (const [key, docIds] of groups) {
            try {
                const r = await moveShots(ctx, { from: to, to: from, key, docIds, kind, onChange: () => { openAcc(from, key); redraw(ctx); } });
                left += r.failed.length;
            }
            catch {
                left += docIds.length;
            }
        }
        redraw(ctx);
        ctx.toast(left ? t('photos.group.failed', { n: left, reason: t('photos.move.noReason') }) : t('photos.sel.undone'), left ? 'warn' : 'ok');
    };
    if (!failed.length)
        ctx.toast(t('photos.group.moved', { n: moved.length, name: label }), 'ok', { action: { label: t('cards.undo'), run: undo } });
    return res;
}
export function dragBatch(ctx, oi, docId) {
    const picked = selIds(ctx, oi);
    return docId && picked.length > 1 && picked.includes(docId) ? picked : null;
}
export function batchDragImage(dt, oi, ids, root = null) {
    if (!dt || typeof dt.setDragImage !== 'function' || typeof document === 'undefined')
        return;
    const where = (root && root.querySelectorAll ? root : document);
    const ready = (img) => img && img.complete && img.naturalWidth;
    const loaded = (id) => [...where.querySelectorAll('[data-sel-doc] img')]
        .find((img) => img.closest('[data-sel-doc]').dataset.selDoc === id && ready(img))
        || (ready(thumbs.get(id)) ? thumbs.get(id) : null);
    const ghost = document.createElement('div');
    ghost.className = 'ph-ghost';
    ids.slice(0, 3).reverse().forEach((id, k, arr) => {
        const card = document.createElement('canvas');
        card.className = 'ph-ghost-card';
        card.width = 192;
        card.height = 144;
        card.style.setProperty('--i', String(arr.length - 1 - k));
        const img = loaded(id);
        const g = card.getContext && card.getContext('2d');
        if (g && img) {
            const r = Math.max(card.width / img.naturalWidth, card.height / img.naturalHeight);
            const w = img.naturalWidth * r, h = img.naturalHeight * r;
            try {
                g.drawImage(img, (card.width - w) / 2, (card.height - h) / 2, w, h);
            }
            catch { }
        }
        ghost.appendChild(card);
    });
    if (ids.length > 1) {
        const count = document.createElement('span');
        count.className = 'ph-ghost-count';
        count.textContent = String(ids.length);
        ghost.appendChild(count);
    }
    document.body.appendChild(ghost);
    dt.setDragImage(ghost, 30, 24);
    setTimeout(() => ghost.remove(), 0);
}
function categoryGroup(ctx, from, oi, { kind, names, title = '' }) {
    const counts = oi.photos || {};
    const base = (names && names.length ? names : []).concat(Object.keys(counts).filter((c) => !floorBaseOf(c)));
    return {
        id: 'cats:' + oi.id,
        title,
        targets: photoCatKeys(oi, [...new Set(base)]).map((key) => ({
            id: 'mv:' + oi.id + ':' + key,
            icon: 'photo',
            label: catTitle(oi, key),
            sub: counts[key] ? t('attach.targets.photoCount', { n: counts[key] }) : t('attach.targets.photoNew'),
            carry: 'letter',
            onMove: (ids) => {
                ctx.ui.dragPhoto = null;
                return runMove(ctx, { from: oiById(ctx, from.id) || from, to: oiById(ctx, oi.id) || oi, key, ids, kind });
            },
        })),
    };
}
export function letterMoveGroups(ctx, { kind, names = [] } = {}) {
    if (!ctx.rec || !canManagePhotos(ctx.rec))
        return [];
    const d = ctx.ui && ctx.ui.dragPhoto;
    const from = d && oiById(ctx, d.oiId);
    if (!from)
        return [];
    const opts = { kind, names };
    const others = photoLetters(ctx.rec).filter((o) => o.card !== 'land' && String(o.id) !== String(from.id));
    const groups = [categoryGroup(ctx, from, from, { ...opts, title: oiLabel(from) })];
    if (others.length) {
        groups.push({
            id: 'other-letter',
            side: true,
            title: '',
            targets: [{
                    id: 'other-letter',
                    icon: 'into',
                    label: t('attach.targets.otherLetter'),
                    sub: t('attach.targets.otherLetterSub', { n: others.length }),
                    carry: 'letter',
                    onMove: () => null,
                    drill: () => [{
                            id: 'letters',
                            title: t('attach.targets.lettersTitle'),
                            targets: others.map((o) => ({
                                id: 'letter:' + o.id,
                                icon: 'into',
                                label: oiLabel(o),
                                sub: t('attach.targets.photoCount', { n: orderedShots(o).length }),
                                carry: 'letter',
                                onMove: () => null,
                                dwell: DWELL_LETTER_MS,
                                drill: () => [categoryGroup(ctx, from, o, { ...opts, title: oiLabel(o) })],
                            })),
                        }],
                }],
        });
    }
    return groups;
}
async function categoryNames(categories, kind) {
    const list = (categories || []).filter(Boolean);
    return list.length ? list : (await photoCategories(kind)).map((c) => c.name);
}
function askMoveTarget(ctx, oi, count, { names }) {
    const letters = photoLetters(ctx.rec).filter((o) => o.card !== 'land' || o.id === oi.id);
    const optionsFor = (o) => withFloors(o, names).map((c) => `<option value="${esc(c)}">${esc(floorBaseOf(c) ? `${floorBaseOf(c)}${FLOOR_SEP}${floorLabel(o, c)}` : c)}</option>`).join('');
    return new Promise((resolve) => {
        openModal(`<div class="modal-head">${esc(t('photos.sel.moveTitle', { n: count }))}</div>
      <div class="modal-body"><div style="display:flex;flex-direction:column;gap:10px">
        <div class="field"><label>${esc(t('photos.unassigned.letter'))}<span class="req">*</span></label>
          <select class="select" data-ph-to-oi>${letters.map((o) => `<option value="${esc(o.id)}"${o.id === oi.id ? ' selected' : ''}>${esc(oiLabel(o))}</option>`).join('')}</select></div>
        <div class="field"><label>${esc(t('photos.unassigned.category'))}<span class="req">*</span></label>
          <select class="select" data-ph-to-cat><option value="">${esc(t('cards.notSelected'))}</option>${optionsFor(oi)}</select></div>
      </div><div class="modal-err" data-modal-err hidden>${esc(t('cards.required'))}</div></div>
      <div class="modal-foot"><button class="btn btn-ghost" data-modal-cancel>${esc(t('cards.cancel'))}</button>
        <button class="btn btn-ok" data-modal-ok>${esc(t('photos.group.move'))}</button></div>`, {
            dismiss: (close) => { close(); resolve(null); },
            onMount(back, close) {
                const oiSel = back.querySelector('[data-ph-to-oi]');
                const catSel = back.querySelector('[data-ph-to-cat]');
                oiSel.onchange = () => {
                    const o = letters.find((x) => String(x.id) === oiSel.value);
                    const was = catSel.value;
                    catSel.innerHTML = `<option value="">${esc(t('cards.notSelected'))}</option>${o ? optionsFor(o) : ''}`;
                    if ([...catSel.options].some((x) => x.value === was))
                        catSel.value = was;
                };
                back.querySelector('[data-modal-cancel]').onclick = () => { close(); resolve(null); };
                back.querySelector('[data-modal-ok]').onclick = () => {
                    const to = letters.find((x) => String(x.id) === oiSel.value);
                    if (!to || !catSel.value) {
                        back.querySelector('[data-modal-err]').hidden = false;
                        return;
                    }
                    close();
                    resolve({ to, key: catSel.value });
                };
                catSel.focus();
            },
        });
    });
}
export function checkOffset(tileTop, tileBottom, headBottom, base = 2, room = 34) {
    if (headBottom == null || headBottom <= tileTop + base)
        return base;
    if (headBottom + room > tileBottom)
        return base;
    return Math.ceil(headBottom - tileTop + base);
}
function stickyHeadBottom(el) {
    const card = el.closest('.card');
    const head = card && card.querySelector(':scope > .card-head');
    if (!head || getComputedStyle(head).position !== 'sticky')
        return null;
    return head.getBoundingClientRect().bottom;
}
function placeCheck(tile) {
    const check = tile.querySelector(':scope > [data-ph-check]');
    if (!check)
        return;
    const r = tile.getBoundingClientRect();
    const top = checkOffset(r.top, r.bottom, stickyHeadBottom(tile));
    check.style.top = top > 2 ? `${top}px` : '';
}
const watched = new WeakSet();
function keepChecksBelowHeader(root) {
    if (!root || watched.has(root))
        return;
    watched.add(root);
    const onMove = (e) => {
        const tile = e.target && e.target.closest && e.target.closest('[data-sel-doc]');
        if (tile)
            placeCheck(tile);
    };
    root.addEventListener('pointerover', onMove);
    root.addEventListener('pointermove', onMove);
}
export function bindPhotoSelect(ctx, { oi: oiOrId, kind, categories, ask = askMoveTarget, confirm = confirmDialog } = {}) {
    const s = ctx.scope;
    const oiNow = () => oiById(ctx, typeof oiOrId === 'object' && oiOrId ? oiOrId.id : oiOrId);
    const oi = oiNow();
    if (!oi)
        return;
    const can = canManagePhotos(ctx.rec);
    if (!can) {
        s.$$('[data-ph-sel-all]').forEach((b) => { b.hidden = true; });
        s.$$('[data-ph-check]').forEach((c) => c.remove());
        s.$$('[data-sel-doc]').forEach((el) => { delete el.dataset.selDoc; });
        return;
    }
    keepChecksBelowHeader(s.root);
    s.$$('[data-ph-check]').forEach((c) => {
        const tile = c.closest('[data-sel-doc]');
        if (!tile || c.dataset.psBound)
            return;
        c.dataset.psBound = '1';
        c.addEventListener('pointerdown', () => {
            if (tile.getAttribute('draggable') !== 'true')
                return;
            tile.setAttribute('draggable', 'false');
            const back = () => setTimeout(() => tile.setAttribute('draggable', 'true'), 0);
            window.addEventListener('pointerup', back, { capture: true, once: true });
        });
    });
    paint(ctx, oi);
    const clear = () => { setSel(ctx, oiNow(), [], null); paint(ctx, oiNow()); };
    s.$$('[data-ph-sel-all]').forEach((b) => { b.onclick = (e) => e.stopPropagation(); });
    s.$$('.ph-cat-check').forEach((l) => { l.onclick = (e) => e.stopPropagation(); });
    s.$$('[data-ph-sel-all]').forEach((b) => b.onchange = (e) => {
        e.stopPropagation();
        const o = oiNow();
        const cat = b.dataset.phSelAll;
        const inCat = orderedShots(o).filter((x) => x.cat === cat && x.file && x.file.docId).map((x) => x.file.docId);
        const picked = selIds(ctx, o);
        const all = inCat.every((id) => picked.includes(id));
        setSel(ctx, o, all ? picked.filter((id) => !inCat.includes(id)) : [...picked, ...inCat], null);
        paint(ctx, o);
    });
    s.$$('[data-ph-sel-clear]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); clear(); });
    s.$$('[data-ph-sel-move]').forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        const from = oiNow();
        const ids = selIds(ctx, from);
        if (!ids.length)
            return;
        const names = await categoryNames(categories, kind);
        const where = await ask(ctx, from, ids.length, { names });
        if (!where)
            return;
        await runMove(ctx, { from, to: oiById(ctx, where.to.id) || where.to, key: where.key, ids, kind });
    });
    s.$$('[data-ph-sel-delete]').forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        const o = oiNow();
        const ids = selIds(ctx, o);
        if (!ids.length)
            return;
        const land = o.photoFiles?.[LAND_PHOTO_CAT]?.some((f) => ids.includes(String(f?.docId)));
        if (!await confirm({ title: t('cards.phone.deleteTitle', { n: ids.length }), text: photoDeleteText(ctx.rec, o, land ? LAND_PHOTO_CAT : null, oiLabel(o)), okLabel: t('cards.phone.delete'), danger: true }))
            return;
        let taken = [];
        const done = new Set();
        undoableDelete({
            toast: ctx.toast,
            message: t('photos.sel.deleted', { n: ids.length }),
            hide: () => {
                taken = ids.map((id) => ({ docId: id, ...(takeShot(o, id) || {}) })).filter((x) => x.file);
                setSel(ctx, o, [], null);
                redraw(ctx);
            },
            restore: () => {
                taken.filter((x) => !done.has(x.docId)).sort((a, b) => a.at - b.at).forEach((x) => putShot(o, x.cat, x.file, x.at));
                redraw(ctx);
            },
            commit: async () => {
                let error = null;
                await eachLimit(taken, 4, async (x) => {
                    try {
                        await apiDelete(`/documents/${encodeURIComponent(x.docId)}`);
                        done.add(x.docId);
                    }
                    catch (err) {
                        error = error || err;
                    }
                });
                if (error)
                    throw error;
            },
            onFail: (error) => showFailure(error, { toast: ctx.toast, fallback: t('cards.phone.deleteFailed', { n: taken.length - done.size }) }),
        });
    });
}
