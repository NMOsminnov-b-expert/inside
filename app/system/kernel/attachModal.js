import { __css } from '../env.js';
import { t as translate } from '../localization/index.js';
await __css(new URL('./attachModal.css', import.meta.url).href);
import { esc } from './dom.js';
import { fmtSize, plural } from './fmt.js';
import { apiPost } from './api.js';
import { closeModal } from './motion.js';
import { modalLayer } from './layers.js';
import { confirmDialog } from './dialog.js';
import { bindDropzone } from './dropzone.js';
import { findDuplicate, findDuplicateAmongFiles } from './fileHash.js';
import { nameFromFile, freeName, takenNames } from './documentName.js';
import { getPdfPageCount, paintPdfCanvases, releasePdf } from './pdfRender.js';
import { pickFile, putFile, fileKindOf, documentTypes, isUploadTooLarge, MAX_UPLOAD_MB, } from './fileUpload.js';
import { DOC_ACCEPT, isAllowedDocFile, kindTakesFiles, attachFile, documentCard, adaptCard, contentTypeOf, docFormatOf, formatsLabel } from './documentsApi.js';
const isoToday = () => new Date().toISOString().slice(0, 10);
const isImageFile = (file) => fileKindOf(file.type || '') === 'image'
    || /\.(jpe?g|png|gif|webp|bmp|tiff?|heic|heif)$/i.test(file.name || '');
function extOf(name) {
    const m = /\.([^./\\]+)$/.exec(name || '');
    return m ? m[1].toUpperCase() : '';
}
function rejectReason(file) {
    if (!file || !file.size)
        return translate('attach.reason.empty');
    if (!isAllowedDocFile(file))
        return translate(isImageFile(file) ? 'attach.reason.photo' : 'attach.reason.type');
    if (isUploadTooLarge(file))
        return translate('attach.reason.size', { mb: MAX_UPLOAD_MB });
    return '';
}
function sizeOf(bytes) {
    return fmtSize(bytes, translate('pages.kb'), translate('pages.mb'));
}
const countOf = (n, key) => plural(n, translate(`${key}.one`, { n }), translate(`${key}.few`, { n }), translate(`${key}.many`, { n }));
function whereLabel(doc) {
    const name = doc.name || doc.type || '';
    return doc.date
        ? translate('attach.where.into', { name, date: doc.date })
        : translate('attach.where.intoNoDate', { name });
}
function sameKindOf(list, typeName) {
    const want = String(typeName || '').trim().toLowerCase();
    if (!want)
        return [];
    return (list || []).filter((d) => String(d.type || '').trim().toLowerCase() === want && d.id != null
        && /^\d+$/.test(String(d.id)));
}
const normName = (s) => String(s || '').trim().toLowerCase();
const CLIP_ICON = '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m21 11-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l8.6-8.6a3.7 3.7 0 0 1 5.2 5.2l-8.6 8.6a1.8 1.8 0 0 1-2.6-2.6l7.9-7.9"/></svg>';
let seq = 0;
export function openAttachModal({ cardId, kind, documents = [], targetDocument = null, files = [], typeName = '', types = null, } = {}) {
    return new Promise((resolve) => {
        const target = targetDocument && targetDocument.id != null ? targetDocument : null;
        const uid = ++seq;
        function newGroup(init = {}) {
            return {
                key: ++seq, typeName: '', name: '', nameTouched: false, suffixed: false, nameErr: '', err: '',
                where: 'new', documentId: null, created: false, lastCard: null, items: [], ...init,
            };
        }
        const state = {
            groups: [target ? newGroup({ documentId: String(target.id) }) : newGroup({ typeName: typeName || '' })],
            rejected: [],
            types: types || null,
            typesFailed: false,
            err: '',
            busy: false,
            cancelled: false,
            preview: null,
            closed: false,
            settled: false,
        };
        const allItems = () => state.groups.flatMap((g) => g.items);
        const many = () => state.groups.length > 1;
        const back = document.createElement('div');
        back.className = 'modal-back';
        back.innerHTML = `<div class="modal am-modal" role="dialog" aria-modal="true">
      <div class="modal-head"><span class="am-ell">${esc(target
            ? translate('attach.title.target', { name: target.name || target.type || '' })
            : translate('attach.title.new'))}</span></div>
      <div class="modal-body am-body">
        <div class="am-main" data-am-main>
          <div class="am-drop" data-am-drop>
            <span class="am-drop-icon">${CLIP_ICON}</span>
            <span class="am-drop-text">
              <b><span class="am-drop-idle">${esc(translate('attach.drop.hint'))}</span><span class="am-drop-over">${esc(translate('attach.drop.here'))}</span></b>
              <span class="muted">${esc(translate('attach.drop.formats', { mb: MAX_UPLOAD_MB }))}</span>
            </span>
            <button type="button" class="btn btn-primary btn-sm" data-am-pick>${esc(translate('attach.pick'))}</button>
          </div>
          <div class="am-rejected" data-am-rejected-box hidden></div>
          <div class="am-groups" data-am-groups></div>
          ${target ? '' : `<div class="am-tools" data-am-tools>
            <button type="button" class="btn btn-ghost btn-sm" data-am-add-group>${esc(translate('attach.groups.add'))}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-am-split>${esc(translate('attach.groups.split'))}</button>
          </div>`}
        </div>
        <div class="am-preview" data-am-preview hidden></div>
        <div class="modal-err" data-am-err hidden></div>
      </div>
      <div class="modal-foot">
        <button type="button" class="btn btn-ghost" data-am-cancel>${esc(translate('attach.cancel'))}</button>
        <button type="button" class="btn btn-ok" data-am-submit></button>
      </div>
    </div>`;
        document.body.appendChild(back);
        const box = back.querySelector('.am-modal');
        const mainEl = back.querySelector('[data-am-main]');
        const groupsEl = back.querySelector('[data-am-groups]');
        const rejectedEl = back.querySelector('[data-am-rejected-box]');
        const previewEl = back.querySelector('[data-am-preview]');
        const errEl = back.querySelector('[data-am-err]');
        const submitBtn = back.querySelector('[data-am-submit]');
        const cancelBtn = back.querySelector('[data-am-cancel]');
        const addGroupBtn = back.querySelector('[data-am-add-group]');
        const splitBtn = back.querySelector('[data-am-split]');
        function result() {
            const docs = state.groups
                .filter((g) => g.documentId && g.items.some((i) => i.status === 'done'))
                .map((g) => ({
                documentId: g.documentId,
                created: g.created,
                card: g.lastCard,
                files: g.items.filter((i) => i.status === 'done').map((i) => ({ name: i.file.name })),
                failed: g.items.filter((i) => i.status === 'error').length,
            }));
            if (!docs.length)
                return null;
            const lost = allItems().filter((i) => i.status !== 'done' && i.status !== 'dup').length;
            return { ...docs[0], documents: docs, lost };
        }
        function releaseItem(it) {
            if (!it.url)
                return;
            if (it.kind === 'pdf')
                releasePdf(it.url);
            URL.revokeObjectURL(it.url);
            it.url = '';
        }
        function closeUi() {
            if (state.closed)
                return;
            state.closed = true;
            offDrop();
            closeModal(back);
        }
        async function settle() {
            if (state.settled)
                return;
            state.settled = true;
            closeUi();
            allItems().forEach(releaseItem);
            const out = result();
            if (out) {
                await Promise.all(out.documents.map(async (d) => {
                    if (d.card)
                        return;
                    try {
                        d.card = adaptCard(await documentCard(d.documentId));
                    }
                    catch {
                        d.card = null;
                    }
                }));
                out.card = out.documents[0].card;
            }
            resolve(out);
        }
        async function requestClose() {
            if (state.closed)
                return;
            if (state.preview) {
                closePreview();
                return;
            }
            if (state.busy) {
                const ok = await confirmDialog({
                    title: translate('attach.leave.title'),
                    text: translate('attach.leave.text'),
                    okLabel: translate('attach.leave.ok'),
                    danger: true,
                });
                if (!ok || !state.busy)
                    return;
                state.cancelled = true;
                closeUi();
                return;
            }
            settle();
        }
        cancelBtn.onclick = () => requestClose();
        modalLayer(back, () => requestClose(), { dirty: () => allItems().length > 0 || state.busy });
        const groupTitle = (g) => translate('attach.groups.title', { n: state.groups.indexOf(g) + 1 });
        const locked = (g) => state.busy || (!!g.documentId && !target);
        const groupEls = new Map();
        const groupOf = (key) => state.groups.find((g) => String(g.key) === String(key)) || null;
        const remote = new Map();
        const baseOf = (g) => (g.items[0] ? nameFromFile(g.items[0].file.name) : '');
        function remoteTaken(base) {
            if (!remote.has(base)) {
                remote.set(base, []);
                takenNames(base).then((list) => {
                    remote.set(base, [...remote.get(base), ...list]);
                    if (!state.closed)
                        syncNames();
                });
            }
            return remote.get(base);
        }
        function suggest(g) {
            if (g.nameTouched || g.documentId)
                return;
            const base = baseOf(g);
            const i = state.groups.indexOf(g);
            const near = state.groups
                .filter((x, j) => x !== g && !x.documentId && x.where === 'new' && (j < i || x.nameTouched))
                .map((x) => x.name);
            g.name = base ? freeName(base, [...near, ...remoteTaken(base)]) : '';
            g.suffixed = !!base && g.name !== base;
        }
        const suggestNames = () => state.groups.forEach(suggest);
        function hintOf(g) {
            if (g.nameErr)
                return g.nameErr;
            return translate(g.suffixed ? 'attach.name.suffixed' : 'attach.name.hint');
        }
        function syncNames() {
            suggestNames();
            state.groups.forEach((g) => {
                const sec = groupEls.get(g);
                if (!sec)
                    return;
                const nm = sec.querySelector('[data-am-name]');
                if (nm && !g.nameTouched && nm.value !== g.name)
                    nm.value = g.name;
                const hint = sec.querySelector('[data-am-name-hint]');
                if (hint) {
                    hint.textContent = hintOf(g);
                    hint.className = `am-hint ${g.nameErr ? 'bad' : 'muted'}`;
                }
            });
        }
        function typeOptionHTML(ty, g) {
            const off = !kindTakesFiles(ty.id, ty.name, g.items.map((it) => it.file));
            const why = translate('attach.pdfOnlyKind');
            return `<option value="${esc(ty.name)}" ${ty.name === g.typeName ? 'selected' : ''}${off ? ` disabled title="${esc(why)}"` : ''}>${esc(ty.name)}${off ? ' — ' + esc(why) : ''}</option>`;
        }
        function fieldsHTML(g) {
            const id = `${uid}-${g.key}`;
            const typesList = state.types || [];
            const kin = sameKindOf(documents, g.typeName);
            if (g.where !== 'new' && !kin.some((d) => String(d.id) === g.where))
                g.where = 'new';
            const intoExisting = g.where !== 'new';
            const off = locked(g) ? 'disabled' : '';
            const typeField = state.types
                ? `<select class="select" data-am-type id="am-type-${id}" ${off}
            ${g.err ? `aria-invalid="true" aria-describedby="am-gerr-${id}"` : ''}>
            <option value="">${esc(translate('attach.type.placeholder'))}</option>
            ${typesList.map((ty) => typeOptionHTML(ty, g)).join('')}
          </select>`
                : `<div class="muted am-note">${esc(translate(state.typesFailed ? 'attach.type.failed' : 'attach.type.loading'))}</div>`;
            const whereField = kin.length ? `<fieldset class="am-where" ${off}>
          <legend>${esc(translate(kin.length > 1 ? 'attach.where.many' : 'attach.where.one', { type: g.typeName }))}</legend>
          ${kin.map((d) => `<label class="am-opt"><input type="radio" name="am-where-${id}" value="${esc(String(d.id))}" ${g.where === String(d.id) ? 'checked' : ''}><span class="am-ell">${esc(whereLabel(d))}</span></label>`).join('')}
          <label class="am-opt"><input type="radio" name="am-where-${id}" value="new" ${g.where === 'new' ? 'checked' : ''}><span>${esc(translate('attach.where.separate'))}</span></label>
        </fieldset>` : '';
            const nameField = `<div class="field am-name" data-am-name-field ${intoExisting ? 'hidden' : ''}>
          <label for="am-name-${id}">${esc(translate('attach.name.label'))}</label>
          <input class="input" id="am-name-${id}" data-am-name value="${esc(g.name)}" ${off}
            aria-describedby="am-name-hint-${id}" ${g.nameErr ? 'aria-invalid="true"' : ''}>
          <div class="am-hint ${g.nameErr ? 'bad' : 'muted'}" id="am-name-hint-${id}" data-am-name-hint>${esc(hintOf(g))}</div>
        </div>`;
            return `<div class="am-fields" data-am-fields>
          <div class="field am-type"><label for="am-type-${id}">${esc(translate('attach.type.label'))}</label>${typeField}</div>${whereField}${nameField}
        </div>`;
        }
        function groupHTML(g) {
            const id = `${uid}-${g.key}`;
            const title = groupTitle(g);
            return `<div class="am-group-head" data-am-group-head>
          <span class="am-group-title" id="am-gt-${id}">${esc(title)}</span>
          <span class="am-group-count muted" data-am-group-count></span>
          <button type="button" class="am-rm" data-am-group-remove hidden></button>
        </div>
        ${target ? '' : fieldsHTML(g)}
        <div class="am-group-err" id="am-gerr-${id}" data-am-group-err role="alert" ${g.err ? '' : 'hidden'}>${esc(g.err)}</div>
        <ul class="am-list" data-am-list aria-labelledby="am-gt-${id}"></ul>
        <div class="am-group-empty muted" data-am-group-empty hidden>${esc(translate('attach.groups.empty'))}</div>`;
        }
        function bindGroup(sec, g) {
            const sel = sec.querySelector('[data-am-type]');
            if (sel)
                sel.onchange = () => {
                    g.typeName = sel.value;
                    g.where = 'new';
                    g.err = '';
                    state.err = '';
                    paintGroups();
                    paintErr();
                    paintFoot();
                    const again = groupEls.get(g) && groupEls.get(g).querySelector('[data-am-type]');
                    if (again)
                        again.focus({ preventScroll: true });
                };
            sec.querySelectorAll(`input[name="am-where-${uid}-${g.key}"]`).forEach((r) => r.onchange = () => {
                g.where = r.value;
                const nf = sec.querySelector('[data-am-name-field]');
                if (nf)
                    nf.hidden = g.where !== 'new';
                paintFoot();
            });
            const nm = sec.querySelector('[data-am-name]');
            if (nm)
                nm.oninput = () => {
                    g.name = nm.value;
                    g.nameTouched = true;
                    g.suffixed = false;
                    const hadErr = !!g.nameErr;
                    g.nameErr = '';
                    nm.removeAttribute('aria-invalid');
                    const hint = sec.querySelector('[data-am-name-hint]');
                    if (hint) {
                        hint.textContent = hintOf(g);
                        hint.className = 'am-hint muted';
                    }
                    if (hadErr) {
                        paintGroupMeta(g);
                        paintErr();
                    }
                };
            sec.querySelector('[data-am-group-remove]').onclick = () => removeGroup(g);
            sec.addEventListener('dragover', (e) => {
                if (!dragging)
                    return;
                e.preventDefault();
                if (e.dataTransfer)
                    e.dataTransfer.dropEffect = 'move';
                const li = e.target && e.target.closest ? e.target.closest('[data-am-item]') : null;
                const over = li ? allItems().find((x) => x.el === li) : null;
                if (over === dragging)
                    return;
                if (over && over.group === g) {
                    const r = li.getBoundingClientRect();
                    place(dragging, g, over, e.clientY > r.top + r.height / 2);
                }
                else if (dragging.group !== g) {
                    place(dragging, g);
                }
                markInto(g);
            });
            sec.addEventListener('drop', (e) => { if (dragging)
                e.preventDefault(); });
        }
        function markInto(g) {
            groupEls.forEach((el, x) => el.classList.toggle('am-into', x === g && many()));
        }
        function paintGroupMeta(g) {
            const sec = groupEls.get(g);
            if (!sec)
                return;
            const n = g.items.length;
            const isMany = many();
            sec.querySelector('[data-am-group-head]').hidden = !isMany;
            sec.querySelector('.am-group-title').textContent = groupTitle(g);
            sec.querySelector('[data-am-group-count]').textContent = n ? countOf(n, 'attach.groups.count') : '';
            sec.querySelector('[data-am-group-empty]').hidden = !(isMany && !n);
            sec.toggleAttribute('data-bad', !!(g.err || g.nameErr));
            const err = sec.querySelector('[data-am-group-err]');
            err.textContent = g.err;
            err.hidden = !g.err || !isMany;
            const rm = sec.querySelector('[data-am-group-remove]');
            const into = state.groups[state.groups.indexOf(g) - 1] || state.groups[state.groups.indexOf(g) + 1];
            rm.hidden = !isMany || !!g.documentId || state.busy || !into;
            if (!rm.hidden) {
                const label = n
                    ? translate('attach.groups.removeInto', { title: groupTitle(g), to: groupTitle(into) })
                    : translate('attach.groups.remove', { title: groupTitle(g) });
                rm.setAttribute('aria-label', label);
                rm.title = label;
                rm.textContent = '×';
            }
        }
        function paintGroups() {
            suggestNames();
            groupEls.clear();
            groupsEl.classList.toggle('am-many', many());
            groupsEl.replaceChildren(...state.groups.map((g) => {
                const sec = document.createElement('section');
                sec.className = 'am-group';
                sec.dataset.amGroup = String(g.key);
                sec.setAttribute('aria-labelledby', `am-gt-${uid}-${g.key}`);
                sec.innerHTML = groupHTML(g);
                groupEls.set(g, sec);
                bindGroup(sec, g);
                sec.querySelector('[data-am-list]').replaceChildren(...g.items.map((i) => i.el));
                paintGroupMeta(g);
                return sec;
            }));
            allItems().forEach(paintRow);
            paintTools();
        }
        function paintList(g) {
            const sec = groupEls.get(g);
            if (sec)
                sec.querySelector('[data-am-list]').replaceChildren(...g.items.map((i) => i.el));
        }
        function place(it, g, anchor = null, after = false) {
            const from = it.group;
            from.items.splice(from.items.indexOf(it), 1);
            const to = anchor ? g.items.indexOf(anchor) + (after ? 1 : 0) : g.items.length;
            g.items.splice(to, 0, it);
            it.group = g;
            if (from !== g) {
                from.emptied = !from.items.length;
                g.emptied = false;
            }
            paintList(from);
            if (from !== g) {
                paintList(g);
                [from, g].forEach((x) => { x.err = ''; paintGroupMeta(x); });
            }
            syncNames();
        }
        function dropEmptied() {
            let changed = false;
            state.groups.slice().forEach((g) => {
                if (!g.emptied || g.items.length || g.documentId || state.groups.length < 2)
                    return;
                state.groups.splice(state.groups.indexOf(g), 1);
                groupEls.delete(g);
                changed = true;
            });
            return changed;
        }
        function focusGroup(g, it = null) {
            const mv = it && it.el && it.el.querySelector('[data-am-move-box]:not([hidden]) [data-am-move]');
            const sec = groupEls.get(g);
            const to = mv || (sec && (sec.querySelector('[data-am-type]:not([disabled])') || sec));
            if (!to || !to.focus)
                return;
            if (to === sec && !sec.hasAttribute('tabindex'))
                sec.tabIndex = -1;
            to.focus({ preventScroll: true });
        }
        function addGroup() {
            if (state.busy || target)
                return;
            const g = newGroup();
            state.groups.push(g);
            paintGroups();
            paintFoot();
            const sel = groupEls.get(g).querySelector('[data-am-type]');
            (sel || groupEls.get(g)).scrollIntoView?.({ block: 'nearest' });
            if (sel)
                sel.focus({ preventScroll: true });
        }
        function removeGroup(g) {
            const i = state.groups.indexOf(g);
            if (state.busy || i < 0 || g.documentId || !many())
                return;
            const into = state.groups[i - 1] || state.groups[i + 1];
            g.items.forEach((it) => { it.group = into; into.items.push(it); });
            g.items = [];
            state.groups.splice(i, 1);
            paintGroups();
            paintErr();
            paintFoot();
            const focusTo = groupEls.get(into) && (groupEls.get(into).querySelector('[data-am-type]') || groupEls.get(into));
            if (focusTo && focusTo.focus)
                focusTo.focus({ preventScroll: true });
        }
        const splittable = (it) => it.status !== 'done' && it.status !== 'uploading' && it.status !== 'dup';
        function splitEach() {
            if (state.busy || target)
                return;
            const out = [];
            const fresh = [];
            state.groups.forEach((g) => {
                const movable = g.items.filter(splittable);
                const keep = g.documentId ? null : movable[0];
                out.push(g);
                movable.forEach((it) => {
                    if (it === keep)
                        return;
                    const ng = newGroup({ typeName: g.typeName });
                    g.items.splice(g.items.indexOf(it), 1);
                    ng.items.push(it);
                    it.group = ng;
                    out.push(ng);
                    fresh.push(ng);
                });
            });
            const kept = out.filter((g) => g.items.length || g.documentId);
            state.groups = kept.length ? kept : [out[0]];
            state.err = '';
            paintGroups();
            paintErr();
            paintFoot();
        }
        function paintTools() {
            if (!addGroupBtn)
                return;
            addGroupBtn.disabled = state.busy;
            const willSplit = state.groups.some((g) => g.items.filter(splittable).length > (g.documentId ? 0 : 1));
            splitBtn.hidden = !willSplit;
            splitBtn.disabled = state.busy;
        }
        if (!target) {
            if (!state.types) {
                documentTypes(kind)
                    .then((list) => {
                    state.types = list || [];
                    state.typesFailed = !list || !list.length;
                    if (state.typesFailed)
                        state.types = null;
                })
                    .catch(() => { state.typesFailed = true; })
                    .finally(() => { if (!state.closed) {
                    paintGroups();
                    paintFoot();
                } });
            }
        }
        paintGroups();
        function rowHTML(it) {
            let thumb;
            if (it.kind === 'pdf') {
                thumb = `<canvas class="am-thumb-canvas" data-pdf-src="1" data-pdf-url="${esc(it.url)}" data-pdf-thumb="96"></canvas>`;
            }
            else {
                thumb = '';
            }
            return `<button type="button" class="am-thumb" data-am-open aria-label="${esc(translate('attach.preview.open', { name: it.file.name }))}">
          ${thumb}<span class="am-ext" ${thumb ? 'hidden' : ''}>${esc(extOf(it.file.name) || '?')}</span>
        </button>
        <div class="am-meta">
          <button type="button" class="am-name-btn am-ell" data-am-open title="${esc(it.file.name)}">${esc(it.file.name)}</button>
          <span class="am-sub muted" data-am-sub></span>
          <span class="am-state" data-am-state role="status"></span>
          <span class="am-bar" data-am-bar hidden><span data-am-fill></span></span>
        </div>
        <div class="am-acts">
          <span class="am-move-box" data-am-move-box hidden><select class="select am-move" data-am-move aria-label="${esc(translate('attach.groups.moveTo', { name: it.file.name }))}"></select></span>
          <button type="button" class="btn btn-ghost btn-sm" data-am-retry hidden>${esc(translate('attach.retry'))}</button>
          <button type="button" class="am-rm" data-am-remove aria-label="${esc(translate('attach.remove'))}" title="${esc(translate('attach.remove'))}">×</button>
        </div>`;
        }
        function stateText(it) {
            switch (it.status) {
                case 'checking':
                    return it.check && it.check.total
                        ? translate('attach.state.checkingOf', { done: it.check.done, total: it.check.total })
                        : translate('attach.state.checking');
                case 'dup': return it.dup;
                case 'queued': return translate('attach.state.waiting');
                case 'uploading': return translate('attach.state.uploading', { pct: Math.round((it.progress || 0) * 100) });
                case 'done': return translate('attach.state.done');
                case 'error': return translate('attach.state.error', { reason: it.error || translate('attach.err.upload') });
                default: return translate('attach.state.ready');
            }
        }
        const movable = (it) => !state.busy && it.status !== 'done' && it.status !== 'uploading';
        function paintMove(it) {
            const box = it.el.querySelector('[data-am-move-box]');
            const sel = box.querySelector('[data-am-move]');
            const show = many() && movable(it);
            box.hidden = !show;
            if (!show)
                return;
            const sig = state.groups.map((g) => `${g.key}:${g.typeName}`).join('|') + '#' + it.group.key;
            if (it.moveSig === sig)
                return;
            it.moveSig = sig;
            sel.innerHTML = state.groups.map((g) => {
                const title = groupTitle(g);
                const label = g.typeName ? `${title} · ${g.typeName}` : title;
                return `<option value="${g.key}" ${g === it.group ? 'selected' : ''}>${esc(label)}</option>`;
            }).join('');
            sel.dispatchEvent(new Event('change'));
        }
        function paintRow(it) {
            const el = it.el;
            if (!el)
                return;
            el.dataset.status = it.status;
            const sub = el.querySelector('[data-am-sub]');
            sub.textContent = [sizeOf(it.file.size), it.pages ? translate('attach.pages', { n: it.pages }) : '']
                .filter(Boolean).join(' · ');
            el.querySelector('[data-am-state]').textContent = stateText(it);
            const bar = el.querySelector('[data-am-bar]');
            bar.hidden = it.status !== 'uploading';
            el.querySelector('[data-am-fill]').style.width = Math.round((it.progress || 0) * 100) + '%';
            el.querySelector('[data-am-retry]').hidden = it.status !== 'error' || state.busy;
            el.querySelector('[data-am-remove]').hidden = it.status === 'done' || it.status === 'uploading';
            paintMove(it);
            el.draggable = movable(it) && (allItems().length > 1 || many());
            el.title = el.draggable ? translate(many() ? 'attach.groups.drag' : 'attach.reorder') : '';
        }
        function makeRow(it) {
            const li = document.createElement('li');
            li.className = 'am-item';
            li.dataset.amItem = String(it.key);
            li.innerHTML = rowHTML(it);
            it.el = li;
            li.querySelectorAll('[data-am-open]').forEach((b) => b.onclick = () => openPreview(it));
            li.querySelector('[data-am-remove]').onclick = () => removeItem(it);
            li.querySelector('[data-am-retry]').onclick = () => retry(it);
            const mv = li.querySelector('[data-am-move]');
            mv.onchange = () => {
                const g = groupOf(mv.value);
                if (!g || g === it.group || !movable(it))
                    return;
                place(it, g);
                dropEmptied();
                paintGroups();
                paintErr();
                paintFoot();
                focusGroup(g, it);
            };
            li.addEventListener('pdfpagefail', () => {
                const c = li.querySelector('canvas');
                if (c)
                    c.remove();
                li.querySelector('.am-ext').hidden = false;
                it.broken = true;
            });
            bindDrag(li, it);
        }
        let dragging = null;
        function bindDrag(li, it) {
            li.addEventListener('dragstart', (e) => {
                if (!li.draggable) {
                    e.preventDefault();
                    return;
                }
                dragging = it;
                li.classList.add('dragging');
                if (e.dataTransfer) {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(it.key));
                }
            });
            li.addEventListener('dragend', () => {
                dragging = null;
                li.classList.remove('dragging');
                markInto(null);
                const gone = dropEmptied();
                if (gone)
                    paintGroups();
                else
                    syncNames();
                allItems().forEach(paintRow);
                state.groups.forEach(paintGroupMeta);
                paintTools();
                paintErr();
                paintFoot();
                if (gone)
                    focusGroup(it.group, it);
            });
        }
        function removeItem(it) {
            const g = it.group;
            const i = g.items.indexOf(it);
            if (i < 0 || it.status === 'uploading' || it.status === 'done')
                return;
            g.items.splice(i, 1);
            it.removed = true;
            releaseItem(it);
            if (it.el)
                it.el.remove();
            if (state.preview === it)
                closePreview();
            allItems().forEach(paintRow);
            paintGroupMeta(g);
            syncNames();
            paintTools();
            state.err = '';
            paintErr();
            paintFoot();
        }
        let checks = Promise.resolve();
        function candidates() {
            const list = [];
            if (target && Array.isArray(target.files)) {
                target.files.forEach((f) => list.push({ name: f.name, file: f }));
            }
            else if (target && target.file) {
                list.push({ name: target.name, file: target.file });
            }
            (documents || []).forEach((d) => { if (d && d.file)
                list.push(d); });
            return list;
        }
        function checkItem(it) {
            checks = checks.then(async () => {
                if (it.removed)
                    return;
                try {
                    const twin = await findDuplicate(it.file, candidates(), {
                        onProgress: (p) => { it.check = p; paintRow(it); },
                    });
                    if (it.removed)
                        return;
                    if (twin) {
                        it.status = 'dup';
                        it.dup = translate('attach.state.dupCard', { name: twin.name || '' });
                    }
                    else {
                        const all = allItems();
                        const earlier = all.slice(0, all.indexOf(it))
                            .filter((x) => x.status !== 'dup').map((x) => x.file);
                        const again = await findDuplicateAmongFiles(it.file, earlier);
                        if (it.removed)
                            return;
                        it.status = again ? 'dup' : 'ready';
                        if (again)
                            it.dup = translate('attach.state.dupList');
                    }
                }
                catch {
                    it.status = 'ready';
                }
                paintRow(it);
                paintTools();
                paintFoot();
            });
            return checks;
        }
        function landingGroup() {
            return state.groups.find((g) => !g.items.length && !g.documentId)
                || state.groups[state.groups.length - 1];
        }
        function addFiles(list) {
            if (state.closed)
                return;
            const incoming = Array.from(list || []).filter(Boolean);
            if (!incoming.length)
                return;
            const g = landingGroup();
            g.emptied = false;
            const added = [];
            state.rejected = [];
            incoming.forEach((file) => {
                const reason = rejectReason(file);
                if (reason) {
                    state.rejected.push({ name: file.name || '—', reason });
                    return;
                }
                const kind = docFormatOf(file.name, file.type) === 'pdf' ? 'pdf' : 'other';
                const it = {
                    key: ++seq, file, kind, url: URL.createObjectURL(file),
                    status: 'checking', progress: 0, pages: null, group: g,
                };
                g.items.push(it);
                makeRow(it);
                added.push(it);
                if (kind === 'pdf')
                    getPdfPageCount(it.url).then((n) => { it.pages = n || null; paintRow(it); }).catch(() => { });
                checkItem(it);
            });
            paintRejected();
            paintList(g);
            syncNames();
            allItems().forEach(paintRow);
            state.groups.forEach(paintGroupMeta);
            paintTools();
            added.forEach((it) => paintPdfCanvases(it.el, 100));
            state.err = '';
            paintErr();
            paintFoot();
        }
        function paintRejected() {
            const r = state.rejected;
            rejectedEl.hidden = !r.length;
            rejectedEl.innerHTML = r.length
                ? `<b>${esc(translate('attach.rejected.title'))}</b><ul>${r.map((x) => `<li data-am-rejected><span class="am-ell">${esc(x.name)}</span> — ${esc(x.reason)}</li>`).join('')}</ul>`
                : '';
        }
        function openPreview(it) {
            state.preview = it;
            state.previewPage = 1;
            paintPreview();
        }
        function closePreview() {
            const was = state.preview;
            state.preview = null;
            previewEl.hidden = true;
            previewEl.innerHTML = '';
            mainEl.hidden = false;
            const btn = was && was.el && was.el.querySelector('[data-am-open]');
            if (btn && btn.isConnected)
                btn.focus({ preventScroll: true });
        }
        previewEl.addEventListener('pdfpagefail', () => {
            if (!state.preview)
                return;
            state.preview.broken = true;
            paintPreview();
        });
        function paintPreview() {
            const it = state.preview;
            if (!it)
                return;
            const total = it.pages || 1;
            const n = Math.min(Math.max(1, state.previewPage), total);
            state.previewPage = n;
            let stage;
            if (it.kind === 'pdf' && !it.broken) {
                stage = `<canvas class="am-big-canvas" data-pdf-src="${n}" data-pdf-url="${esc(it.url)}"
          aria-label="${esc(it.file.name)} · ${esc(translate('attach.preview.page', { n, total }))}"></canvas>`;
            }
            else {
                stage = `<div class="am-big-none muted">${esc(translate('attach.preview.none'))}</div>`;
            }
            const nav = it.kind === 'pdf' && !it.broken && total > 1 ? `<div class="am-pv-nav">
          <button type="button" class="btn btn-ghost btn-sm" data-am-pv-prev ${n <= 1 ? 'disabled' : ''} aria-label="${esc(translate('attach.preview.prev'))}">‹</button>
          <span class="muted">${esc(translate('attach.preview.page', { n, total }))}</span>
          <button type="button" class="btn btn-ghost btn-sm" data-am-pv-next ${n >= total ? 'disabled' : ''} aria-label="${esc(translate('attach.preview.next'))}">›</button>
        </div>` : '';
            previewEl.innerHTML = `<div class="am-pv-head">
          <button type="button" class="btn btn-ghost btn-sm" data-am-pv-back>‹ ${esc(translate('attach.preview.back'))}</button>
          <span class="am-pv-name am-ell" title="${esc(it.file.name)}">${esc(it.file.name)}</span>
        </div>
        <div class="am-pv-stage">${stage}</div>${nav}`;
            mainEl.hidden = true;
            previewEl.hidden = false;
            previewEl.querySelector('[data-am-pv-back]').onclick = closePreview;
            const prev = previewEl.querySelector('[data-am-pv-prev]');
            if (prev)
                prev.onclick = () => { state.previewPage -= 1; paintPreview(); };
            const next = previewEl.querySelector('[data-am-pv-next]');
            if (next)
                next.onclick = () => { state.previewPage += 1; paintPreview(); };
            previewEl.querySelector('[data-am-pv-back]').focus({ preventScroll: true });
            paintPdfCanvases(previewEl, 100);
        }
        function paintErr() {
            const pending = allItems().filter((i) => i.status === 'error').length;
            const bad = state.groups.filter((g) => g.err);
            let text = state.err;
            if (!text && bad.length)
                text = many() ? translate('attach.groups.errCheck') : bad[0].err;
            if (!text && many() && state.groups.some((g) => g.nameErr))
                text = translate('attach.groups.errName');
            if (!text && !state.busy && pending && state.groups.some((g) => g.documentId)) {
                text = translate('attach.err.some', { n: pending });
            }
            errEl.textContent = text;
            errEl.hidden = !text;
        }
        const uploadable = () => allItems().filter((i) => i.status === 'ready');
        function submitLabel(ready) {
            const touched = state.groups.filter((g) => g.items.some((i) => i.status === 'ready'));
            if (touched.length > 1) {
                return translate('attach.groups.submit', {
                    files: countOf(ready, 'attach.groups.submitFiles'),
                    docs: countOf(touched.length, 'attach.groups.submitDocs'),
                });
            }
            const g = touched[0] || state.groups[0];
            return translate(target || g.where !== 'new' || g.documentId ? 'attach.submit.target' : 'attach.submit.n', { n: ready });
        }
        function paintFoot() {
            const checking = allItems().some((i) => i.status === 'checking');
            const ready = uploadable().length;
            const anyDone = allItems().some((i) => i.status === 'done');
            cancelBtn.hidden = anyDone && !state.busy;
            if (state.busy) {
                submitBtn.textContent = translate('attach.submit.busy');
                submitBtn.disabled = true;
            }
            else if (anyDone && !ready) {
                submitBtn.textContent = translate('attach.done');
                submitBtn.disabled = false;
            }
            else if (checking) {
                submitBtn.textContent = translate('attach.submit.checking');
                submitBtn.disabled = true;
            }
            else {
                submitBtn.textContent = ready ? submitLabel(ready) : translate('attach.submit');
                submitBtn.disabled = false;
            }
            back.querySelector('[data-am-pick]').disabled = state.busy;
            allItems().forEach(paintRow);
        }
        async function createWithFirst(it, fields) {
            const slot = await apiPost(`/cards/${cardId}/documents`, {
                card_item_id: null,
                kind_id: fields.kindId,
                category_id: null,
                name: fields.name,
                file_name: it.file.name,
                doc_date: isoToday(),
                content_type: contentTypeOf(it.file),
            });
            await putFile(slot.upload_url, it.file, (p) => { it.progress = p; paintRow(it); });
            const d = await apiPost(`/documents/${slot.id}/confirm`, {});
            return String(d.id != null ? d.id : slot.id);
        }
        async function uploadOne(it, g, fields) {
            it.status = 'uploading';
            it.progress = 0;
            paintRow(it);
            try {
                if (!g.documentId) {
                    g.documentId = await createWithFirst(it, fields);
                    g.created = true;
                }
                else {
                    const card = await attachFile(g.documentId, it.file, (p) => { it.progress = p; paintRow(it); });
                    if (card)
                        g.lastCard = adaptCard(card);
                }
                it.status = 'done';
                it.progress = 1;
            }
            catch (e) {
                if (!g.documentId && e && e.status === 409) {
                    it.status = 'ready';
                    if (!g.nameTouched && baseOf(g)) {
                        remoteTaken(baseOf(g)).push(fields.name);
                        suggest(g);
                        g.nameErr = translate('attach.name.takenNext', { name: fields.name });
                    }
                    else {
                        g.nameErr = translate('cards.documentNameTaken');
                    }
                    paintRow(it);
                    return 'name';
                }
                it.status = 'error';
                it.error = (e && e.message) || translate('attach.err.upload');
            }
            paintRow(it);
            return it.status;
        }
        function fieldsOf(g) {
            if (target || g.documentId)
                return {};
            const ty = (state.types || []).find((x) => x.name === g.typeName);
            if (!ty) {
                g.err = translate('attach.err.noType');
                return null;
            }
            const wrong = g.items.find((it) => !isAllowedDocFile(it.file, ty.id, ty.name));
            if (wrong) {
                g.err = translate('attach.err.format', { name: wrong.file.name, type: ty.name, formats: formatsLabel(ty.id, ty.name) });
                return null;
            }
            if (g.where !== 'new')
                return { into: g.where };
            const name = (g.name || '').trim() || baseOf(g);
            if (!name) {
                g.err = translate('attach.err.noName');
                return null;
            }
            return { kindId: ty.id, name };
        }
        function twinNames(plan, fieldsBy) {
            const seen = new Map();
            let bad = false;
            plan.forEach(({ g }) => {
                const f = fieldsBy.get(g);
                if (!f || !f.name)
                    return;
                const k = normName(f.name);
                if (seen.has(k)) {
                    g.nameErr = translate('attach.groups.nameTwin', { title: groupTitle(seen.get(k)) });
                    bad = true;
                }
                else {
                    seen.set(k, g);
                }
            });
            return bad;
        }
        function focusFirstBad() {
            const g = state.groups.find((x) => x.err || x.nameErr);
            const sec = g && groupEls.get(g);
            if (!sec)
                return;
            const el = g.nameErr ? sec.querySelector('[data-am-name]') : sec.querySelector('[data-am-type]');
            if (sec.scrollIntoView)
                sec.scrollIntoView({ block: 'nearest' });
            if (el && !el.disabled) {
                el.focus();
                if (g.nameErr && el.select)
                    el.select();
            }
        }
        function dropEmptyGroups() {
            if (target)
                return;
            const kept = state.groups.filter((g) => g.items.length || g.documentId);
            if (kept.length && kept.length !== state.groups.length)
                state.groups = kept;
        }
        async function run(queue) {
            state.groups.forEach((g) => { g.err = ''; });
            const plan = state.groups
                .map((g) => ({ g, items: g.items.filter((i) => queue.includes(i)) }))
                .filter((p) => p.items.length);
            const fieldsBy = new Map();
            let bad = false;
            plan.forEach(({ g }) => {
                const f = fieldsOf(g);
                if (f)
                    fieldsBy.set(g, f);
                else
                    bad = true;
            });
            if (!bad)
                bad = twinNames(plan, fieldsBy);
            if (bad) {
                paintGroups();
                paintErr();
                paintFoot();
                focusFirstBad();
                return;
            }
            plan.forEach(({ g }) => { const f = fieldsBy.get(g); if (f.into)
                g.documentId = f.into; });
            state.busy = true;
            state.err = '';
            queue.forEach((it) => { it.status = 'queued'; });
            paintGroups();
            paintErr();
            paintFoot();
            const conflicts = [];
            for (const { g, items } of plan) {
                const fields = fieldsBy.get(g);
                let stop = false;
                for (const it of items) {
                    if (state.cancelled || it.removed || stop) {
                        if (it.status === 'queued')
                            it.status = 'ready';
                        paintRow(it);
                        continue;
                    }
                    const outcome = await uploadOne(it, g, fields);
                    if (outcome === 'name') {
                        stop = true;
                        conflicts.push(g);
                    }
                }
                if (fields.into && !g.items.some((i) => i.status === 'done'))
                    g.documentId = null;
            }
            state.busy = false;
            if (state.cancelled) {
                settle();
                return;
            }
            if (state.settled)
                return;
            paintGroups();
            paintErr();
            paintFoot();
            if (conflicts.length) {
                focusFirstBad();
                return;
            }
            const left = allItems().some((i) => i.status === 'error' || i.status === 'ready');
            if (!left)
                settle();
        }
        submitBtn.onclick = () => {
            if (state.busy)
                return;
            const ready = uploadable();
            if (!ready.length) {
                if (allItems().some((i) => i.status === 'done')) {
                    settle();
                    return;
                }
                state.err = translate('attach.err.noFiles');
                paintErr();
                return;
            }
            dropEmptyGroups();
            run(ready);
        };
        function retry(it) {
            if (state.busy || it.status !== 'error')
                return;
            it.status = 'ready';
            it.error = '';
            run([it]);
        }
        back.querySelector('[data-am-pick]').onclick = async () => {
            const picked = await pickFile(DOC_ACCEPT, { multiple: true });
            if (picked && picked.length)
                addFiles(picked);
        };
        if (addGroupBtn)
            addGroupBtn.onclick = addGroup;
        if (splitBtn)
            splitBtn.onclick = splitEach;
        const offDrop = bindDropzone(box, {
            activeClass: 'am-over',
            disabled: () => state.busy || state.closed,
            onFiles: (accepted, rejected) => addFiles([...accepted, ...rejected]),
        });
        paintFoot();
        addFiles(files);
        const first = groupsEl.querySelector('[data-am-type]')
            || (allItems().length ? submitBtn : back.querySelector('[data-am-pick]'));
        first.focus({ preventScroll: true });
    });
}
