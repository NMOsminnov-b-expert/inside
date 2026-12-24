import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
import { closeModal } from './motion.js';
import { modalLayer } from './layers.js';
import { apiGet, listQuery } from './api.js';
import { pagerHTML, PAGE_SIZES as LM_SIZES } from './dataTable.js';
import { selectDialog, noticeDialog, promptDialog } from './dialog.js';
import { nameFromFile, freeName, takenNames } from './documentName.js';
import { findDuplicate } from './fileHash.js';
import { refreshCardMetadata } from './cardWrite.js';
import { attachFile, linkDocument, unlinkDocument, documentCard, adaptCard, isAllowedDocFile } from './documentsApi.js';
import { uploadCardFile, dictValueId, serverFileOf } from './fileUpload.js';
import { openAttachModal } from './attachModal.js';
const isoToday = () => new Date().toISOString().slice(0, 10);
const ruToday = () => ruDate(isoToday());
function ruDate(iso) {
    const [y, m, d] = String(iso || '').slice(0, 10).split('-');
    return y && m && d ? `${d}.${m}.${y}` : '';
}
function documentsOfKind(list, typeName) {
    const want = String(typeName || '').trim().toLowerCase();
    if (!want)
        return [];
    return (list || []).filter((d) => String(d.type || '').trim().toLowerCase() === want);
}
function attachLabelOf(doc) {
    const name = doc.name || doc.type || '';
    return doc.date
        ? translate('cards.attachToDocument', { value1: name, value2: doc.date })
        : translate('cards.attachToDocumentNoDate', { value1: name });
}
async function askWhereToAttach(docs, typeName) {
    const separate = translate('cards.documentSeparate');
    const seen = new Map();
    const labels = docs.map((d) => {
        const base = attachLabelOf(d);
        const n = (seen.get(base) || 0) + 1;
        seen.set(base, n);
        return n > 1 ? `${base} · ${n}` : base;
    });
    const choice = await selectDialog({
        title: translate(docs.length > 1 ? 'cards.documentKindTakenMany' : 'cards.documentKindTaken', { value1: typeName }),
        options: [...labels, separate],
        value: labels[0],
    });
    if (!choice)
        return null;
    const i = labels.indexOf(choice);
    return i >= 0 ? docs[i] : 'new';
}
function listRecord(card, file) {
    return {
        id: String(card.serverId),
        type: card.type,
        name: card.name,
        date: ruDate(card.date) || ruToday(),
        file: file ? { name: file.name, mime: file.mime, kind: file.kind, dataUrl: file.dataUrl, size: file.size } : null,
        pages: null,
    };
}
export async function uploadCardDocument({ ctx, file, typeName, kind, list }) {
    const cardId = ctx.rec && ctx.rec.id;
    if (!cardId || !/^\d+$/.test(String(cardId)))
        throw new Error(translate('cards.saveBeforeFile'));
    if (!isAllowedDocFile(file))
        throw new Error(translate('attach.pdfOnly'));
    const kindId = await dictValueId('DocTypes', typeName, kind);
    if (kindId == null)
        throw new Error(translate('cards.documentTypeMissing', { value1: typeName }));
    const twin = await findDuplicate(file, list);
    if (twin)
        throw new Error(translate('cards.documentDuplicate', { value1: twin.name }));
    const sameKind = documentsOfKind(list, typeName);
    if (sameKind.length) {
        const picked = await askWhereToAttach(sameKind, typeName);
        if (!picked)
            return null;
        if (picked !== 'new')
            return attachToDocument(ctx, picked.id, file);
    }
    const base = nameFromFile(file.name) || typeName;
    let name = freeName(base, await takenNames(base));
    let hint = '';
    let d = null;
    for (;;) {
        const answer = await askDocumentName(name, hint);
        if (answer == null)
            return null;
        name = answer;
        try {
            d = await uploadCardFile(cardId, file, {
                cardItemId: null, kindId, docDate: isoToday(), name,
            });
            break;
        }
        catch (e) {
            if (!e || e.status !== 409)
                throw e;
            hint = translate('cards.documentNameTaken');
        }
    }
    if (!await refreshCardMetadata(ctx.rec)) {
        noticeDialog({
            title: translate('cards.documentUploaded'),
            text: translate('cards.fileAttachedReloadError'),
        });
    }
    return {
        id: String(d.id),
        type: typeName,
        name: d.name || name,
        date: ruToday(),
        file: serverFileOf(d),
        pages: null,
    };
}
export async function attachCardDocuments({ ctx, kind, list, target = null, files = [] }) {
    const cardId = ctx.rec && ctx.rec.id;
    if (!cardId || !/^\d+$/.test(String(cardId)))
        throw new Error(translate('cards.saveBeforeFile'));
    const result = await openAttachModal({
        cardId,
        kind,
        documents: list || [],
        targetDocument: target,
        files,
    });
    if (!result)
        return null;
    if (!await refreshCardMetadata(ctx.rec)) {
        noticeDialog({
            title: translate('cards.documentUploaded'),
            text: translate('cards.fileAttachedReloadError'),
        });
    }
    const docs = result.documents || [result];
    const records = docs.map((d) => recordOfResult(d, list));
    return { records, record: records[0], result };
}
function recordOfResult(doc, list) {
    const known = (list || []).find((d) => String(d.id) === String(doc.documentId)) || null;
    const card = doc.card;
    if (!card) {
        return known || {
            id: String(doc.documentId), type: '', name: '', date: ruToday(), file: null, pages: null,
        };
    }
    const files = card.files.filter((f) => f.dataUrl && !f.pending);
    const at = Math.max(0, files.length - doc.files.length);
    const rec = listRecord(card, files[at] || null);
    rec.files = files;
    rec.fileIdx = at;
    if (rec.file)
        rec.file = files[at];
    if (known && !card.date)
        rec.date = known.date;
    return rec;
}
async function askDocumentName(value, hint) {
    const answer = await promptDialog({
        title: translate('cards.documentNameTitle'),
        label: hint || translate('cards.documentNameLabel'),
        value,
        okLabel: translate('cards.documentNameOk'),
    });
    return answer == null ? null : (answer.trim() || value);
}
async function attachToDocument(ctx, docId, file) {
    const card = adaptCard(await attachFile(docId, file));
    await refreshCardMetadata(ctx.rec);
    const shown = card.files.find((f) => f.name === file.name) || card.files[card.files.length - 1];
    return listRecord(card, shown);
}
export async function linkExistingDocument(ctx, docId) {
    const cardId = ctx.rec && ctx.rec.id;
    if (!cardId || !/^\d+$/.test(String(cardId)))
        throw new Error(translate('cards.saveBeforeFile'));
    await linkDocument(docId, { cardId: Number(cardId) });
    const card = adaptCard(await documentCard(docId));
    await refreshCardMetadata(ctx.rec);
    return listRecord(card, card.files[0] || null);
}
export async function unlinkCardDocument(ctx, docId) {
    const cardId = ctx.rec && ctx.rec.id;
    const card = adaptCard(await documentCard(docId));
    const link = card.links.find((l) => String(l.cardId) === String(cardId));
    if (link) {
        try {
            await unlinkDocument(docId, link.id);
        }
        catch (e) {
            if (!(e && e.status === 404 && String(e.code) === '2010'))
                throw e;
        }
    }
    await refreshCardMetadata(ctx.rec);
}
export function openDocumentPickModal({ linkedIds = [], onPick }) {
    const taken = new Set((linkedIds || []).map(String));
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal lm-modal" role="dialog" aria-modal="true">
    <div class="modal-head">${translate('cards.linkExistingDocument')}</div>
    <div class="modal-body">
      <div class="field">
        <label>${translate('cards.name')}</label>
        <input class="input" data-lm-q placeholder="${translate('cards.documentSearchHint')}" autofocus>
      </div>

      <div class="lm-box">
        <div class="lm-head"><span>${translate('cards.type')}</span><span>${translate('cards.name')}</span></div>
        <div class="lm-list" data-lm-list><div class="muted lm-note">${translate('cards.loading')}</div></div>
      </div>
      <div class="dtbl-foot lm-foot" data-lm-foot hidden></div>

      <div class="modal-err lm-err" data-lm-err hidden></div>
    </div>
    <div class="modal-foot">
      <button class="btn btn-ghost" data-modal-cancel>${translate('cards.cancel')}</button>
      <button class="btn btn-ok" data-lm-add>${translate('cards.add')}</button>
    </div>
  </div>`;
    document.body.appendChild(back);
    const close = () => closeModal(back);
    back.querySelector('[data-modal-cancel]').onclick = close;
    modalLayer(back, close);
    const list = back.querySelector('[data-lm-list]');
    const foot = back.querySelector('[data-lm-foot]');
    const input = back.querySelector('[data-lm-q]');
    const addBtn = back.querySelector('[data-lm-add]');
    const err = back.querySelector('[data-lm-err]');
    const state = { q: '', page: 1, size: LM_SIZES[0], total: 0, doc: null, rows: [] };
    let timer = null;
    let seq = 0;
    function filterOf(q) {
        const parts = ['is_photo eq false', 'archived eq false'];
        if (q) {
            const v = q.toLowerCase().replace(/'/g, "''");
            parts.push(`(contains(tolower(name),'${v}') or contains(tolower(kind/name),'${v}') or contains(tolower(number),'${v}'))`);
        }
        return parts.join(' and ');
    }
    function fail(text) {
        err.textContent = text;
        err.hidden = !text;
        list.classList.toggle('bad', !!text && !state.doc);
    }
    function paintFoot() {
        const many = state.total > state.size;
        foot.hidden = !many;
        if (!many) {
            foot.innerHTML = '';
            return;
        }
        foot.innerHTML = pagerHTML({
            page: state.page, pageSize: state.size, total: state.total, sizes: LM_SIZES,
        });
        foot.querySelectorAll('[data-page-to]').forEach((b) => b.onclick = () => {
            state.page = Number(b.dataset.pageTo);
            load();
        });
        const size = foot.querySelector('[data-page-size]');
        if (size)
            size.onchange = () => { state.size = Number(size.value); state.page = 1; load(); };
    }
    function paint() {
        const rows = state.rows;
        list.innerHTML = rows.length
            ? rows.map((r) => {
                const on = state.doc && state.doc.id === r.id;
                return `<button type="button" class="lm-opt ${on ? 'on' : ''}" ${r.linked ? 'disabled' : ''}
          data-lm-doc="${r.id}">
          <b class="ell">${esc(r.type || '—')}</b><span class="ell">${esc(r.name)}${r.linked ? ` · ${translate('cards.alreadyLinked')}` : ''}</span>
        </button>`;
            }).join('')
            : `<div class="muted lm-note">${state.q ? translate('cards.nothingFound') : translate('cards.noDocuments')}</div>`;
        list.querySelectorAll('[data-lm-doc]').forEach((b) => b.onclick = () => {
            state.doc = rows.find((r) => String(r.id) === b.dataset.lmDoc && !r.linked) || null;
            paint();
            if (state.doc)
                fail('');
        });
        paintFoot();
    }
    function load() {
        const mine = ++seq;
        list.innerHTML = `<div class="muted lm-note">${translate('cards.loading')}</div>`;
        apiGet('/documents?' + listQuery({
            filter: filterOf(state.q), orderBy: 'name asc', top: state.size, skip: (state.page - 1) * state.size,
        }))
            .then((body) => {
            if (mine !== seq)
                return;
            const items = body.items || [];
            state.total = (((body || {}).metadata || {}).pagination || {}).total_count ?? items.length;
            state.rows = items.map((d) => ({
                id: d.id,
                name: d.name || '',
                type: (d.kind || {}).name || '',
                linked: taken.has(String(d.id)),
            }));
            paint();
        })
            .catch(() => {
            if (mine !== seq)
                return;
            list.innerHTML = `<div class="muted lm-note">${translate('cards.loadError')}</div>`;
            foot.hidden = true;
        });
    }
    input.oninput = () => {
        state.q = input.value.trim();
        state.page = 1;
        clearTimeout(timer);
        timer = setTimeout(load, 250);
    };
    addBtn.onclick = () => {
        if (!state.doc) {
            fail(translate('cards.chooseDocumentFromList'));
            return;
        }
        close();
        if (onPick)
            onPick(state.doc);
    };
    load();
}
