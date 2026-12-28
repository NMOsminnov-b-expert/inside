import { __css } from '../env.js';
await __css(new URL('./unassignedPhotos.css', import.meta.url).href);
import { t } from '../localization/index.js';
import { apiGet } from './api.js';
import { esc } from './dom.js';
import { plural } from './fmt.js';
import { loadBatch } from './dictionaries.js';
import { dictionaryLabel } from './dictionaryLabels.js';
import { uploadCardFile, serverFileOf, dictValueId, photoCategories } from './fileUpload.js';
import { findDuplicate } from './fileHash.js';
import { canAttachPhotos, canManagePhotos } from './phonePhotos.js';
import { selectDialog, formDialog } from './dialog.js';
import { openLightbox } from './lightbox.js';
import { thumbUrl } from './photoSize.js';
import { photoOwner } from './photoLand.js';
import { PHOTO_ACCEPT, movePhotoToLetter, uploadPhotoFiles, uploadPhotos } from './photoMove.js';
import { photoSlot, withFloors } from './photoFloors.js';
import { CARRY_TYPE, carryItems } from './dropTargets.js';
const OTHER_CATEGORY = 'Прочее';
const FILTER = 'is_photo eq true and card_item_id eq null';
const isoToday = () => new Date().toISOString().slice(0, 10);
const savedId = (id) => /^\d+$/.test(String(id ?? ''));
const states = new WeakMap();
function stateOf(rec) {
    let st = states.get(rec);
    if (!st) {
        st = { status: '', list: [] };
        states.set(rec, st);
    }
    return st;
}
function photoOf(d) {
    return {
        ...serverFileOf(d),
        docId: String(d.id),
        cat: (d.category && d.category.name) || '',
    };
}
export function unassignedList(rec) {
    return rec ? stateOf(rec).list : [];
}
const primed = new Map();
const PRIME_MS = 4000;
const photosPath = (id) => `/cards/${encodeURIComponent(id)}/documents?$filter=${encodeURIComponent(FILTER)}`;
export function primeUnassigned(id, { get = apiGet } = {}) {
    const key = String(id ?? '');
    if (!savedId(key))
        return;
    const was = primed.get(key);
    if (was && performance.now() - was.at <= PRIME_MS)
        return;
    const promise = get(photosPath(key));
    promise.catch(() => { });
    primed.set(key, { promise, at: performance.now() });
}
function takePrimed(id) {
    const key = String(id);
    const was = primed.get(key);
    primed.delete(key);
    return was && performance.now() - was.at <= PRIME_MS ? was.promise : null;
}
export function loadUnassigned(rec, { get = apiGet } = {}) {
    if (!rec || !savedId(rec.id))
        return Promise.resolve([]);
    const st = stateOf(rec);
    if (st.promise)
        return st.promise;
    st.status = 'loading';
    st.promise = Promise.resolve()
        .then(() => takePrimed(rec.id) || get(photosPath(rec.id)))
        .then((body) => {
        const have = new Set(st.list.map((p) => p.docId));
        ((body && body.items) || []).map(photoOf).forEach((p) => { if (!have.has(p.docId))
            st.list.push(p); });
        st.status = 'ready';
        return st.list;
    })
        .catch(() => {
        st.status = 'failed';
        return st.list;
    });
    return st.promise;
}
function ensureUnassigned(ctx, opts) {
    const rec = ctx.rec;
    if (!rec || !savedId(rec.id) || stateOf(rec).promise)
        return;
    loadUnassigned(rec, opts).then((list) => {
        if (list.length && ctx.rec === rec && ctx.view === 'oc')
            ctx.render();
    });
}
const otherCache = new Map();
export function otherCategory(kind, { load = loadBatch } = {}) {
    const key = kind || '';
    if (!otherCache.has(key)) {
        otherCache.set(key, Promise.resolve()
            .then(() => load(['PhotoCat'], kind || undefined))
            .then((body) => {
            const values = (body && body.PhotoCat && body.PhotoCat.values) || [];
            const hit = values.find((v) => (v.original_name ?? v.name) === OTHER_CATEGORY)
                || values.find((v) => v.name === OTHER_CATEGORY);
            return hit ? { id: hit.id, name: hit.name } : null;
        })
            .catch((e) => { otherCache.delete(key); throw e; }));
    }
    return otherCache.get(key);
}
export function photoLetters(rec) {
    return ((rec && rec.oi) || []).filter((o) => o && savedId(o.id) && !o.deleted);
}
export function oiLabel(oi) {
    if (oi.card === 'land' || !oi.letter)
        return oi.name || t('cards.land');
    return `${t('cards.letter')} ${oi.letter}${oi.name ? ` · ${oi.name}` : ''}`;
}
const photoCount = (oi) => Object.values(oi.photos || {}).reduce((n, v) => n + (Number(v) || 0), 0);
async function categoriesOf(categories, kind, oi = null) {
    const list = (categories || []).filter(Boolean);
    const names = list.length ? list : (await photoCategories(kind)).map((c) => c.name);
    return oi ? withFloors(oi, names) : names;
}
function takeFromLetter(oi, cat, docId) {
    const files = ((oi.photoFiles || {})[cat]) || [];
    const at = files.findIndex((f) => f && f.docId === docId);
    if (at < 0)
        return;
    files.splice(at, 1);
    oi.photos[cat] = Math.max(0, (Number(oi.photos[cat]) || 0) - 1);
    if (!oi.photos[cat]) {
        delete oi.photos[cat];
        delete oi.photoFiles[cat];
    }
}
const fileOf = ({ docId, name, mime, kind, dataUrl, size }) => ({ name, mime, kind, dataUrl, size, docId });
async function uploadUnassigned(ctx, files, { kind, rejected = [], upload = uploadCardFile } = {}) {
    const rec = ctx.rec;
    if (!rec || !savedId(rec.id)) {
        ctx.toast(t('photos.unassigned.notSaved'), 'warn');
        return null;
    }
    let other = null;
    try {
        other = await otherCategory(kind);
    }
    catch {
        other = null;
    }
    if (!other) {
        ctx.toast(t('cards.photoCategoryMissing', { value1: OTHER_CATEGORY }), 'warn');
        return null;
    }
    const st = stateOf(rec);
    const candidates = () => st.list.map((f, i) => ({ name: `${t('cards.ui.snapshotNoun')} ${i + 1}`, file: f }));
    return uploadPhotoFiles(ctx, files, {
        upload: async (file) => {
            const shot = await findDuplicate(file, candidates());
            if (shot)
                throw new Error(t('photos.unassigned.duplicate', { name: shot.name }));
            return upload(rec.id, file, { categoryId: other.id, docDate: isoToday() });
        },
        add: (d) => {
            const p = photoOf(d);
            if (!p.cat)
                p.cat = other.name;
            if (!st.list.some((x) => x.docId === p.docId))
                st.list.push(p);
            if (ctx.rec === rec)
                ctx.render();
        },
        candidates,
        rejected,
    });
}
async function uploadToLetter(ctx, oiId, files, { kind, categories, kit, rejected = [], ask = selectDialog } = {}) {
    const oi = photoLetters(ctx.rec).find((o) => o.id === oiId);
    if (!oi)
        return null;
    const options = await categoriesOf(categories, kind, oi);
    const cat = await ask({ title: t('photos.unassigned.askCategory', { name: oiLabel(oi) }), options });
    if (!cat)
        return null;
    const fresh = photoLetters(ctx.rec).find((o) => o.id === oiId) || oi;
    return uploadPhotos(ctx, fresh, cat, files, kit, rejected);
}
export function unassignedDropGroup(ctx, { kind, categories, kit, ask, upload } = {}) {
    const rec = ctx.rec;
    if (!rec || !savedId(rec.id) || !canAttachPhotos(rec))
        return null;
    const letters = photoLetters(rec);
    const waiting = unassignedList(rec).length;
    const targets = letters.map((oi) => {
        const n = photoCount(oi);
        return {
            id: 'oi:' + oi.id,
            icon: 'photo',
            label: oiLabel(oi),
            sub: n ? t('attach.targets.photoCount', { n }) : t('photos.unassigned.tileLetterSub'),
            accept: PHOTO_ACCEPT,
            onFiles: (accepted, rejected) => uploadToLetter(ctx, oi.id, accepted, { kind, categories, kit, rejected, ask }),
            onMove: (ids) => moveToLetter(ctx, oi.id, ids, { kind, categories, add: kit && kit.add, ask }),
        };
    });
    targets.push({
        id: 'unassigned',
        icon: 'into',
        label: t('photos.unassigned.title'),
        sub: waiting
            ? t('photos.unassigned.tileSubCount', { n: waiting })
            : t('photos.unassigned.tileSub', { cat: dictionaryLabel('PhotoCat', OTHER_CATEGORY) || OTHER_CATEGORY }),
        accept: PHOTO_ACCEPT,
        onFiles: (accepted, rejected) => uploadUnassigned(ctx, accepted, { kind, rejected, upload }),
    });
    return {
        id: 'photos',
        title: t('attach.targets.photos'),
        note: letters.length ? t('photos.unassigned.groupNote') : t('photos.unassigned.noLetters'),
        moveNote: t('photos.unassigned.groupMoveNote'),
        targets,
    };
}
export async function assignPhotos(ctx, docIds, { oiId, cat, kind, add, resolveCategory, patch = movePhotoToLetter } = {}) {
    const rec = ctx.rec;
    const st = stateOf(rec);
    const oi = photoOwner(rec, photoLetters(rec).find((o) => o.id === oiId), cat);
    if (!oi || !cat)
        return { moved: 0, failed: 0 };
    const slot = photoSlot(oi, cat);
    let categoryId = null;
    try {
        categoryId = await (resolveCategory ? resolveCategory(slot.cat) : dictValueId('PhotoCat', slot.cat, kind));
    }
    catch {
        categoryId = null;
    }
    if (categoryId == null) {
        ctx.toast(t('cards.photoCategoryMissing', { value1: slot.cat }), 'warn');
        return { moved: 0, failed: 0 };
    }
    const before = st.list.slice();
    const want = new Set((docIds || []).map(String));
    const taken = before.map((p, at) => ({ p, at })).filter((x) => want.has(x.p.docId));
    st.list.splice(0, st.list.length, ...before.filter((p) => !want.has(p.docId)));
    taken.forEach((x) => add(oi, cat, fileOf(x.p)));
    if (slot.floorId != null)
        oi.photoFloorIds = { ...(oi.photoFloorIds || {}), [cat]: String(slot.floorId) };
    if (!taken.length)
        return { moved: 0, failed: 0 };
    const sel = new Set(taken.map((x) => x.p.docId));
    ctx.ui.unassignedSel = (ctx.ui.unassignedSel || []).filter((id) => !sel.has(id));
    ctx.ui.accOpen = ctx.ui.accOpen || {};
    ctx.ui.accOpen['ph|' + oi.id + '|' + cat] = true;
    ctx.render();
    const failed = [];
    for (const x of taken) {
        try {
            await patch(x.p.docId, oi.id, categoryId, slot.floorId);
        }
        catch (error) {
            failed.push({ ...x, error });
        }
    }
    if (failed.length) {
        failed.sort((a, b) => a.at - b.at).forEach((x) => {
            takeFromLetter(oi, cat, x.p.docId);
            st.list.splice(Math.min(x.at, st.list.length), 0, x.p);
        });
        ctx.ui.unassignedSel = [...new Set([...(ctx.ui.unassignedSel || []), ...failed.map((x) => x.p.docId)])];
        if (ctx.rec === rec)
            ctx.render();
        const reason = (failed[0].error && failed[0].error.message) || t('photos.move.noReason');
        const moved = taken.length - failed.length;
        ctx.toast(moved
            ? t('photos.unassigned.assignPartial', { moved, total: taken.length, n: failed.length, reason })
            : t('photos.unassigned.assignFailed', { n: failed.length, reason }), 'warn');
    }
    else {
        ctx.toast(t('photos.unassigned.assigned', { n: taken.length, name: oiLabel(oi), cat }), 'ok');
    }
    return { moved: taken.length - failed.length, failed: failed.length };
}
async function moveToLetter(ctx, oiId, ids, { kind, categories, add, value = '', ask = selectDialog } = {}) {
    const oi = photoLetters(ctx.rec).find((o) => o.id === oiId);
    if (!oi || !ids || !ids.length)
        return null;
    const options = await categoriesOf(categories, kind, oi);
    const cat = await ask({ title: t('photos.unassigned.askCategory', { name: oiLabel(oi) }), options, value });
    if (!cat)
        return null;
    return assignPhotos(ctx, ids, { oiId, cat, kind, add });
}
async function askAssign(ctx, count, { kind, categories, oiId = '', form = formDialog } = {}) {
    const letters = photoLetters(ctx.rec);
    if (!letters.length) {
        ctx.toast(t('photos.unassigned.noLetters'), 'warn');
        return null;
    }
    const options = await categoriesOf(categories, kind);
    const values = await form({
        title: t('photos.unassigned.assignTitle', { n: count, noun: photoNoun(count) }),
        okLabel: t('photos.unassigned.assignOk'),
        fields: [
            { key: 'oi', label: t('photos.unassigned.letter'), required: true, value: oiId,
                options: letters.map((o) => ({ value: o.id, label: oiLabel(o) })) },
            { key: 'cat', label: t('photos.unassigned.category'), required: true, value: '',
                options: options.map((c) => ({ value: c, label: c })) },
        ],
    });
    return values ? { oiId: values.oi, cat: values.cat } : null;
}
const photoNoun = (n) => plural(n, t('photos.unassigned.nounOne'), t('photos.unassigned.nounFew'), t('photos.unassigned.nounMany'));
export function unassignedBlockHTML(ctx, { place = '', compact = false, album = false } = {}) {
    const rec = ctx.rec;
    const list = unassignedList(rec);
    if (!list.length)
        return '';
    const can = canManagePhotos(rec);
    const sel = new Set((ctx.ui.unassignedSel || []).filter((id) => list.some((p) => p.docId === id)));
    const letters = photoLetters(rec).length;
    const items = list.map((p, i) => {
        const on = sel.has(p.docId);
        const cap = p.name || `${t('cards.ui.snapshotNoun')} ${i + 1}`;
        const note = savedId(p.docId) ? ` data-note-field="photo:${p.docId}" data-note-label="${esc(cap)}"` : '';
        return `<div class="up-item${on ? ' is-sel' : ''}"${note}>
      <button type="button" class="up-thumb" data-up-open="${i}"${can ? ` data-up-drag="${esc(p.docId)}"` : ''}
        title="${esc(cap)}" aria-label="${esc(t('photos.unassigned.open', { name: cap }))}"
        ${p.dataUrl ? `style="background-image:url('${esc(thumbUrl(p.dataUrl))}')"` : ''}>${p.dataUrl ? '' : `<span>${esc(cap)}</span>`}</button>
      ${can ? `<label class="up-check" title="${esc(t('photos.unassigned.select'))}">
        <input type="checkbox" data-up-check="${esc(p.docId)}" ${on ? 'checked' : ''} aria-label="${esc(t('photos.unassigned.selectOne', { name: cap }))}">
      </label>` : ''}
      ${note ? '<span class="note-anchor" data-note-anchor></span>' : ''}
    </div>`;
    }).join('');
    const all = sel.size === list.length;
    const actions = can ? `<span class="up-actions">
      <label class="up-all"><input type="checkbox" data-up-all ${all ? 'checked' : ''}>${esc(t('photos.unassigned.selectAll'))}</label>
      <button type="button" class="btn btn-primary btn-sm" data-up-assign ${letters ? '' : 'disabled'}
        title="${esc(letters ? t('photos.unassigned.assignHint') : t('photos.unassigned.noLetters'))}">${esc(sel.size
        ? t('photos.unassigned.assignSome', { n: sel.size })
        : t('photos.unassigned.assign'))}</button>
    </span>` : '';
    if (compact) {
        return `<details class="card up-block up-disclosure" data-unassigned data-note-block="unassigned"
        data-note-label="${esc(t('photos.unassigned.title'))}" ${ctx.ui.unassignedOpenFor === rec.id ? 'open' : ''}>
      <summary class="up-summary" data-note-heading>
        <strong>${esc(t('photos.unassigned.heading', { n: list.length }))}</strong>
      </summary>
      ${actions}
      <div class="card-pad"><div class="up-grid">${items}</div></div>
    </details>`;
    }
    return `<div class="card t-amber up-block${album ? ' album-loose' : ''}" data-unassigned data-note-block="unassigned" data-note-label="${esc(t('photos.unassigned.title'))}" style="${place === 'top' ? 'margin-bottom:12px' : 'margin-top:12px'}">
    <div class="card-head up-head">
      ${album ? `<h3 title="${esc(t(can ? 'photos.unassigned.hint' : 'photos.unassigned.hintRead'))}">${esc(t('photos.stack.noLetter'))}</h3><span class="album-count">${list.length}</span>`
        : `<h3>${esc(t('photos.unassigned.heading', { n: list.length }))}</h3>
        <span class="hint">${esc(can ? t('photos.unassigned.hint') : t('photos.unassigned.hintRead'))}</span>`}
      ${actions}
    </div>
    <div class="card-pad"><div class="up-grid">${items}</div></div>
  </div>`;
}
function finePointer() {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function')
        return true;
    return !window.matchMedia('(pointer: coarse)').matches;
}
const TARGET = '[data-oi-cols-box] tr[data-open-oi], [data-oi-cols-box] .oi-node-head, #photoSections [data-deck]';
function letterOfTarget(el) {
    if (el.matches('tr[data-open-oi]'))
        return { oiId: el.dataset.openOi, cat: '' };
    const tile = el.querySelector('[data-tile-photo]');
    if (tile)
        return { oiId: tile.dataset.tilePhoto.split('|')[0], cat: tile.dataset.tileCat || '' };
    const open = el.querySelector('[data-open-oi]');
    return { oiId: open ? open.dataset.openOi : '', cat: '' };
}
function dragBadge(dt, el, n) {
    if (typeof dt.setDragImage !== 'function')
        return;
    const ghost = document.createElement('div');
    ghost.className = 'up-ghost';
    ghost.style.backgroundImage = el.style.backgroundImage;
    const badge = document.createElement('span');
    badge.className = 'up-ghost-count';
    badge.textContent = t('photos.unassigned.dragCount', { n, noun: photoNoun(n) });
    ghost.appendChild(badge);
    document.body.appendChild(ghost);
    dt.setDragImage(ghost, 24, 18);
    setTimeout(() => ghost.remove(), 0);
}
export function bindUnassignedPhotos(ctx, { kind, categories, kit, ask = selectDialog, form = formDialog } = {}) {
    const s = ctx.scope;
    const rec = ctx.rec;
    ensureUnassigned(ctx);
    const pane = s.$('[data-pc="oc"] .pc-pane');
    const seg = pane && pane.closest('[data-seg]') ? pane.closest('[data-seg]').dataset.seg : '';
    if (pane && (seg === 'general' || seg === 'photo') && !s.$('[data-unassigned]')) {
        pane.insertAdjacentHTML(seg === 'general' ? 'beforeend' : 'afterbegin', unassignedBlockHTML(ctx, { place: 'top', compact: seg === 'photo' }));
        const disclosure = pane.querySelector('.up-disclosure');
        if (disclosure)
            disclosure.ontoggle = () => { ctx.ui.unassignedOpenFor = disclosure.open ? rec.id : null; };
    }
    const list = unassignedList(rec);
    const can = canManagePhotos(rec);
    const add = kit && kit.add;
    const assign = (ids, where) => assignPhotos(ctx, ids, { ...where, kind, add });
    s.$$('[data-up-open]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const shots = unassignedList(ctx.rec);
        const thumbs = s.$$('[data-up-open]');
        openLightbox({
            items: shots.map((p) => ({ src: p.dataUrl, title: p.name, sub: `${t('photos.unassigned.title')} · ${p.cat || OTHER_CATEGORY}` })),
            index: Number(b.dataset.upOpen) || 0,
            from: (i) => (thumbs[i] ? thumbs[i].getBoundingClientRect() : null),
        });
    });
    if (!can || !list.length)
        return;
    const selected = () => (ctx.ui.unassignedSel || []).filter((id) => list.some((p) => p.docId === id));
    const btn = s.$('[data-up-assign]');
    const allBox = s.$('[data-up-all]');
    const paintSelection = () => {
        const now = new Set(selected());
        s.$$('[data-up-check]').forEach((c) => {
            c.checked = now.has(c.dataset.upCheck);
            const item = c.closest('.up-item');
            if (item)
                item.classList.toggle('is-sel', c.checked);
        });
        if (allBox)
            allBox.checked = now.size === list.length;
        if (btn)
            btn.textContent = now.size ? t('photos.unassigned.assignSome', { n: now.size }) : t('photos.unassigned.assign');
    };
    s.$$('[data-up-check]').forEach((c) => c.onchange = () => {
        const id = c.dataset.upCheck;
        const now = new Set(selected());
        if (c.checked)
            now.add(id);
        else
            now.delete(id);
        ctx.ui.unassignedSel = [...now];
        paintSelection();
    });
    if (allBox)
        allBox.onchange = () => {
            ctx.ui.unassignedSel = allBox.checked ? list.map((p) => p.docId) : [];
            paintSelection();
        };
    if (btn)
        btn.onclick = async (e) => {
            e.stopPropagation();
            const ids = selected().length ? selected() : list.map((p) => p.docId);
            const where = await askAssign(ctx, ids.length, { kind, categories, form });
            if (where)
                await assign(ids, where);
        };
    if (!finePointer()) {
        s.$$('[data-up-drag]').forEach((el) => { el.draggable = false; });
        return;
    }
    const targetAt = (node) => {
        const el = node && node.closest ? node.closest(TARGET) : null;
        return el && savedId(letterOfTarget(el).oiId) ? el : null;
    };
    const clear = () => {
        s.$$('.up-over').forEach((n) => n.classList.remove('up-over'));
        s.$$('[data-up-drag]').forEach((n) => { n.style.opacity = ''; });
        s.$$('[data-oi-cols-box], #photoSections').forEach((box) => box.classList.remove('up-dragging'));
    };
    s.$$('[data-up-drag]').forEach((el) => {
        el.draggable = true;
        if (el.dataset.upBound)
            return;
        el.dataset.upBound = '1';
        el.addEventListener('dragstart', (e) => {
            const id = el.dataset.upDrag;
            const sel = selected();
            const ids = sel.includes(id) ? sel : [id];
            ctx.ui.dragUnassigned = ids;
            if (e.dataTransfer) {
                e.dataTransfer.setData(CARRY_TYPE, ids.join(','));
                e.dataTransfer.effectAllowed = 'move';
                if (ids.length > 1)
                    dragBadge(e.dataTransfer, el, ids.length);
            }
            carryItems(ids);
            s.$$('[data-up-drag]').forEach((n) => { if (ids.includes(n.dataset.upDrag))
                n.style.opacity = '.45'; });
            s.$$('[data-oi-cols-box], #photoSections').forEach((box) => box.classList.add('up-dragging'));
        });
        el.addEventListener('dragend', () => { ctx.ui.dragUnassigned = null; carryItems(null); clear(); });
    });
    s.$$('[data-oi-cols-box], #photoSections').forEach((box) => {
        if (box.dataset.upBound)
            return;
        box.dataset.upBound = '1';
        box.addEventListener('dragover', (e) => {
            if (!ctx.ui.dragUnassigned)
                return;
            const el = targetAt(e.target);
            s.$$('.up-over').forEach((n) => { if (n !== el)
                n.classList.remove('up-over'); });
            if (!el)
                return;
            e.preventDefault();
            if (e.dataTransfer)
                e.dataTransfer.dropEffect = 'move';
            el.classList.add('up-over');
        });
        box.addEventListener('dragleave', (e) => {
            if (box.contains(e.relatedTarget))
                return;
            box.querySelectorAll('.up-over').forEach((n) => n.classList.remove('up-over'));
        });
        box.addEventListener('drop', async (e) => {
            const ids = ctx.ui.dragUnassigned;
            const el = ids && targetAt(e.target);
            if (!el)
                return;
            e.preventDefault();
            e.stopPropagation();
            ctx.ui.dragUnassigned = null;
            carryItems(null);
            clear();
            const { oiId, cat } = letterOfTarget(el);
            await moveToLetter(ctx, oiId, ids, { kind, categories, add, value: cat, ask });
        }, true);
    });
}
