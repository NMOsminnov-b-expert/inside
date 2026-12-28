import { t } from '../../localization/index.js';
import { apiGet, listQuery } from '../../kernel/api.js';
import { documentCard, adaptCard } from '../../kernel/documentsApi.js';
import { esc } from '../../kernel/dom.js';
import { placeFileActions } from '../../kernel/viewerChrome.js';
import { viewerHTML, bindViewer } from '../docs/viewer.js';
const FIRST = /(кадастр|поэтаж|технич|техпаспорт|план)/i;
export function rankDocuments(items) {
    const score = (d) => (FIRST.test(`${d.type} ${d.name}`) ? 0 : 1);
    return (items || []).map((d, i) => ({ d, i }))
        .sort((a, b) => score(a.d) - score(b.d) || a.i - b.i)
        .map((x) => x.d);
}
const lists = new Map();
const cards = new Map();
const picked = new Map();
function loadList(cardId, onChange, get) {
    const key = String(cardId);
    if (lists.has(key))
        return lists.get(key);
    const entry = { status: 'loading', items: [], error: null };
    lists.set(key, entry);
    get(`/cards/${encodeURIComponent(cardId)}/documents?${listQuery({ filter: 'is_photo eq false', top: 200 })}`)
        .then((body) => {
        entry.items = rankDocuments(((body && body.items) || []).map((d) => ({
            id: String(d.id),
            name: d.name || '',
            type: (d.kind && d.kind.name) || '',
        })));
        entry.status = 'ready';
    })
        .catch((error) => {
        entry.status = 'failed';
        entry.error = error;
    })
        .finally(onChange);
    return entry;
}
function loadCard(docId, onChange, load) {
    if (cards.has(docId))
        return cards.get(docId);
    const entry = { status: 'loading', doc: null, error: null };
    cards.set(docId, entry);
    load(docId)
        .then((card) => { entry.doc = adaptCard(card); entry.status = 'ready'; })
        .catch((error) => { entry.status = 'failed'; entry.error = error; })
        .finally(onChange);
    return entry;
}
const optionLabel = (d) => [d.type, d.name].filter(Boolean).join(' · ') || t('photos.docs.untitled');
export function mountCardDocs(pane, cardId, { onClose, get = apiGet, load = documentCard } = {}) {
    const key = String(cardId);
    pane.dataset.card = key;
    if (lists.get(key)?.status === 'failed')
        lists.delete(key);
    cards.forEach((entry, id) => { if (entry.status === 'failed')
        cards.delete(id); });
    const scope = {
        root: pane,
        $: (sel) => pane.querySelector(sel),
        $$: (sel) => [...pane.querySelectorAll(sel)],
    };
    function render() {
        if (!pane.isConnected || pane.dataset.card !== key)
            return;
        const list = loadList(cardId, render, get);
        const head = `<div class="pho-docs-head">
      <b>${esc(t('photos.docs.title'))}</b>
      ${list.items.length ? `<select class="select pho-docs-pick" data-pho-doc aria-label="${esc(t('photos.docs.pick'))}">
        ${list.items.map((d) => `<option value="${esc(d.id)}">${esc(optionLabel(d))}</option>`).join('')}
      </select>` : '<span class="pho-docs-fill"></span>'}
      <button class="btn btn-ghost btn-sm" data-pho-docs-off title="${esc(t('photos.docs.hideHint'))}">${esc(t('photos.docs.hide'))}</button>
    </div>`;
        const note = (text, error) => `<div class="pho-docs-note${error ? ' is-error' : ''}">${esc(text)}</div>`;
        let body = '';
        let doc = null;
        let current = picked.get(key) || {};
        if (list.status === 'loading')
            body = note(t('photos.docs.loading'));
        else if (list.status === 'failed')
            body = note(t('photos.docs.failed', { reason: (list.error && list.error.message) || t('photos.move.noReason') }), true);
        else if (!list.items.length)
            body = note(t('photos.docs.empty'));
        else {
            if (!list.items.some((d) => d.id === current.docId))
                current = { docId: list.items[0].id, fileId: null };
            picked.set(key, current);
            const card = loadCard(current.docId, render, load);
            if (card.status === 'loading')
                body = note(t('photos.docs.loadingOne'));
            else if (card.status === 'failed')
                body = note(t('photos.docs.failed', { reason: (card.error && card.error.message) || t('photos.move.noReason') }), true);
            else if (!(card.doc.files || []).length)
                body = note(t('photos.docs.noFiles'));
            else {
                doc = card.doc;
                body = viewerHTML(doc, current.fileId);
            }
        }
        pane.innerHTML = head + `<div class="pho-docs-body">${body}</div>`;
        const pick = scope.$('[data-pho-doc]');
        if (pick) {
            pick.value = current.docId || '';
            pick.onchange = () => { picked.set(key, { docId: pick.value, fileId: null }); render(); };
        }
        const off = scope.$('[data-pho-docs-off]');
        if (off)
            off.onclick = () => onClose && onClose();
        if (doc) {
            bindViewer(scope, {
                doc,
                activeFileId: current.fileId,
                onFileChange: (id) => { picked.set(key, { ...current, fileId: id }); render(); },
                onReady: render,
            });
            placeFileActions(scope.$('.vdoc-heading'), scope.$('.pho-docs-head'), off);
            const close = scope.$('[data-vdoc-close]');
            if (close)
                close.onclick = () => onClose && onClose();
        }
    }
    render();
    return render;
}
