import { __css } from '../env.js';
import { t, pageText } from '../localization/index.js';
await __css(new URL('./documentForm.css', import.meta.url).href);
import { bindPhoneDates } from './phoneDate.js';
import { saveHotkeyAttrs } from './saveHotkey.js';
import { esc } from './dom.js';
import { ensureInstitutions, institutionFieldHTML, bindInstitutionField, setInstitutionValue, } from './institutionPicker.js';
import { getNode, pathOf, onChange as onInstitutionsChange } from './institutions.js';
import { apiGet, listQuery } from './api.js';
import { fmtEni } from './fmt.js';
import { allDictionaries, ensureValues, liveValues, onChange as onDictChange, } from './dictionaries.js';
import { closeModal } from './motion.js';
import { modalLayer } from './layers.js';
import { canAttachToCard, canEditDocuments } from './session.js';
import { documentCard, adaptCard, patchDocument, archiveDocument, linkDocument, unlinkDocument } from './documentsApi.js';
function dictValues(code) {
    const dict = allDictionaries().find((d) => d.code === code);
    if (!dict)
        return [];
    ensureValues(dict);
    return liveValues(dict);
}
function selectFieldHTML({ label, code, attr, id, name, required = false, empty = t('pages.not.selected') }) {
    const values = dictValues(code);
    const orphan = name && !values.some((v) => v.id === id);
    return `<div class="field"><label>${esc(label)}${required ? '<span class="req">*</span>' : ''}</label>
    <select class="select" ${attr}>
      <option value="">${esc(empty)}</option>
      ${orphan ? `<option value="${esc(String(id || ''))}" selected>${esc(name)}</option>` : ''}
      ${values.map((v) => `<option value="${v.id}" ${v.id === id ? 'selected' : ''}>${esc(v.name)}</option>`).join('')}
    </select>
    ${values.length ? '' : `<span class="muted" style="font-size:var(--t-micro)">${pageText('pages.dictionary.is.still.loading')}</span>`}
  </div>`;
}
export function draftFrom(doc) {
    if (!doc) {
        return {
            type: '', typeId: null, date: '', number: '', status: '', statusId: null, files: [],
            owner: '', institution: '', institutionId: null, authority: '', regDate: '',
            affiliation: '', linkedObjects: [], name: '', nameTouched: false, _err: '',
        };
    }
    return {
        type: doc.type, typeId: doc.kindId || null,
        date: doc.date || '', number: doc.number || '',
        status: doc.status || '', statusId: doc.statusId || null,
        files: (doc.files || []).slice(),
        owner: doc.owner || '', institution: doc.institution || '', institutionId: doc.institutionId || null,
        authority: doc.authority || '', regDate: doc.regDate || '', affiliation: doc.affiliation || '',
        linkedObjects: (doc.linkedObjects || []).slice(),
        name: doc.name || '', nameTouched: true,
        _err: '',
    };
}
function nameFieldHTML(draft, hint) {
    return `<div class="field" style="margin-top:10px">
    <label>${pageText('pages.name')}<span class="req">*</span></label>
    <input class="input" data-df-name value="${esc(draft.name || '')}"
      placeholder="${pageText('pages.document.name.placeholder')}">
    ${hint ? `<span class="muted" style="font-size:var(--t-micro)" data-df-name-hint>${esc(hint)}</span>` : ''}
  </div>`;
}
export function fieldsHTML(draft, { editing = false, nameHint = '', institutionRequired = true } = {}) {
    return `${nameFieldHTML(draft, nameHint)}
  <div class="grid g-3" style="margin-top:10px">
    ${selectFieldHTML({
        label: t('pages.document.type'), code: 'DocTypes', attr: 'data-df-type',
        id: draft.typeId, name: draft.type,
    })}
    <div class="field"><label>${pageText('pages.document.date')}</label>
      <input class="input" type="date" data-df-date value="${esc(draft.date || '')}">
    </div>
    <div class="field"><label>${pageText('pages.document.no')}</label>
      <input class="input" data-df-number value="${esc(draft.number || '')}">
    </div>
  </div>
  <div class="grid g-3" style="margin-top:10px">
    ${selectFieldHTML({
        label: t('pages.status'), code: 'DocStatuses', attr: 'data-df-status',
        id: draft.statusId, name: draft.status, empty: t(editing ? 'pages.no.status' : 'pages.uploaded'),
    })}
    <div class="field"><label>${pageText('pages.owner')}</label>
      <input class="input" data-df-owner value="${esc(draft.owner || '')}">
    </div>
    <div class="field"><label>${pageText('pages.institution.subordinate.institution')}${institutionRequired ? '<span class="req">*</span>' : ''}</label>
      ${institutionFieldHTML('docInstitution', draft.institutionId, {
        placeholder: t('pages.select.an.institution'),
        clearLabel: t('pages.not.selected.3'),
    })}
    </div>
  </div>
  <div class="grid g-3" style="margin-top:10px">
    <div class="field"><label>${pageText('pages.registration.authority')}</label>
      <input class="input" data-df-authority value="${esc(draft.authority || '')}">
    </div>
    <div class="field"><label>${pageText('pages.registration.date')}</label>
      <input class="input" type="date" data-df-regdate value="${esc(draft.regDate || '')}">
    </div>
    <div class="field"><label>${pageText('pages.affiliation')}</label>
      <input class="input" data-df-affiliation value="${esc(draft.affiliation || '')}">
    </div>
  </div>`;
}
export function bindFields(body, draft, rerender) {
    const on = (sel, ev, fn) => { const el = body.querySelector(sel); if (el)
        el[ev] = () => fn(el); };
    on('[data-df-type]', 'onchange', (el) => {
        draft.typeId = +el.value || null;
        draft.type = draft.typeId ? el.selectedOptions[0].text : '';
    });
    on('[data-df-name]', 'oninput', (el) => {
        draft.name = el.value;
        draft.nameTouched = true;
        draft.suffixed = false;
        const hint = body.querySelector('[data-df-name-hint]');
        if (hint)
            hint.textContent = t('pages.document.name.hint');
    });
    on('[data-df-date]', 'onchange', (el) => { draft.date = el.value; });
    on('[data-df-number]', 'onchange', (el) => { draft.number = el.value; });
    on('[data-df-owner]', 'onchange', (el) => { draft.owner = el.value; });
    on('[data-df-status]', 'onchange', (el) => {
        draft.statusId = +el.value || null;
        draft.status = draft.statusId ? el.selectedOptions[0].text : '';
    });
    on('[data-df-authority]', 'onchange', (el) => { draft.authority = el.value; });
    on('[data-df-regdate]', 'onchange', (el) => { draft.regDate = el.value; });
    on('[data-df-affiliation]', 'onchange', (el) => { draft.affiliation = el.value; });
    bindInstitutionField({ $: (sel) => body.querySelector(sel), $$: (sel) => [...body.querySelectorAll(sel)] }, 'docInstitution', (id) => {
        draft.institutionId = id;
        const node = id ? getNode(id) : null;
        draft.institution = node ? node.name : '';
    }, () => rerender());
}
export function fieldsOf(draft) {
    return {
        name: (draft.name || '').trim(),
        kindId: draft.typeId,
        typeName: draft.type,
        date: draft.date,
        number: draft.number,
        statusId: draft.statusId,
        institutionId: draft.institutionId,
        owner: draft.owner,
        authority: draft.authority,
        regDate: draft.regDate,
        affiliation: draft.affiliation,
    };
}
const same = (a, b) => String(a ?? '').trim() === String(b ?? '').trim();
function changedFields(draft, base) {
    const now = fieldsOf(draft);
    const was = fieldsOf(base);
    const out = {};
    Object.keys(now).forEach((k) => {
        if (k === 'typeName')
            return;
        if (!same(now[k], was[k]))
            out[k] = now[k];
    });
    if ('kindId' in out)
        out.typeName = now.typeName;
    return out;
}
const ruDay = (iso) => {
    const [y, m, d] = String(iso || '').slice(0, 10).split('-');
    return y && m && d ? `${d}.${m}.${y}` : '';
};
function summaryHTML(draft, links) {
    const chip = (text) => (text ? `<span class="dfe-chip">${esc(text)}</span>` : '');
    const eni = links.filter((l) => !l.drop && l.eni).map((l) => fmtEni(l.eni));
    return `${chip(draft.type)}${chip(ruDay(draft.date))}${eni.map((e) => chip(`${t('pages.eni')} ${e}`)).join('')}`;
}
function editColumnsHTML(draft, links, search, cardInfo, { institutionRequired, phone }) {
    const field = (label, html, cls = '') => `<div class="field ${cls}"><label>${label}</label>${html}</div>`;
    const input = (attr, value, type = 'text') => {
        if (phone && type === 'date') {
            const label = attr === 'data-df-date' ? 'pages.document.date' : 'pages.registration.date';
            return `<span class="ps-calendar"><span aria-hidden="true"></span><input class="ps-date" type="date" ${attr} aria-label="${esc(t(label))}" value="${esc(value || '')}"></span>`;
        }
        if (phone && attr === 'data-df-name') {
            return `<textarea class="input" rows="2" ${attr} aria-label="${esc(t('pages.name'))}">${esc(value || '')}</textarea>`;
        }
        const placeholder = phone ? ` placeholder="${esc(t('mobile.screen.notSet'))}"` : '';
        return `<input class="input" type="${type}" ${attr}${placeholder} value="${esc(value || '')}">`;
    };
    const moving = links.some((l) => l.drop) && links.some((l) => l.add);
    const kept = links.filter((l) => !l.add);
    const live = links.filter((l) => !l.drop);
    const instOf = (l) => (cardInfo.get(String(l.cardId)) || {}).institution || '';
    const linkRow = (l) => `<div class="dfe-link ${l.drop ? 'drop' : ''} ${l.add ? 'add' : ''}">
      <div class="dfe-link-top"><b class="mono">${esc(fmtEni(l.eni) || l.label || '—')}</b>
        ${l.drop ? `<span class="dfe-note">${pageText('pages.docEdit.willUnlink')}</span>` : l.add ? `<span class="dfe-note ok">${pageText('pages.docEdit.willLink')}</span>` : ''}
        <span class="dfe-sp"></span>
        ${l.add
        ? `<button type="button" class="btn btn-ghost btn-sm" data-dfe-cancel="${esc(String(l.cardId))}">${pageText('pages.cancel')}</button>`
        : `<button type="button" class="btn btn-ghost btn-sm" data-dfe-drop="${esc(String(l.cardId))}">${l.drop ? t('cards.restore') : t('cards.unlinkVerb')}</button>`}
      </div>
      ${l.title || l.cardType ? `<div class="dfe-link-sub">${esc([l.cardType, l.title].filter(Boolean).join(' · '))}</div>` : ''}
      ${instOf(l) ? `<div class="dfe-link-sub">🏛 ${esc(instOf(l))}</div>` : ''}
    </div>`;
    const options = search.rows.map((r) => `<button type="button" class="dfe-opt" data-dfe-pick="${r.id}">
      <b class="mono">${esc(fmtEni(r.eni) || '—')}</b><span class="dfe-opt-sub">${esc([r.title, r.institution].filter(Boolean).join(' · '))}</span></button>`).join('');
    const instNames = [...new Set(live.map(instOf).filter(Boolean))];
    const loaded = live.every((l) => cardInfo.has(String(l.cardId)));
    const instText = instNames.length ? esc(instNames.join(', '))
        : !loaded ? `<span class="muted">${pageText('pages.searching')}</span>`
            : draft.institution ? esc(draft.institution) : `<span class="muted">${pageText('pages.docEdit.noInstitution')}</span>`;
    const institution = live.length
        ? `<div class="dfe-ro">${instText}<span class="dfe-ro-note">${pageText('pages.docEdit.institutionByCard')}</span></div>`
        : institutionFieldHTML('docInstitution', draft.institutionId, { placeholder: t('pages.select.an.institution'), clearLabel: t('pages.not.selected.3') });
    const path = !live.length && draft.institutionId ? pathOf(draft.institutionId).slice(0, -1).map((n) => n.name) : [];
    return `<div class="dfe-cols">
    <div class="dfe-col">
      <div class="dfe-sec">${pageText('pages.docEdit.document')}</div>
      <div class="dfe-grid">
        <div class="field full"><label>${pageText('pages.name')}<span class="req">*</span></label>${input('data-df-name', draft.name)}</div>
        ${selectFieldHTML({ label: t('pages.document.type'), code: 'DocTypes', attr: 'data-df-type', id: draft.typeId, name: draft.type })}
        ${selectFieldHTML({ label: t('pages.status'), code: 'DocStatuses', attr: 'data-df-status', id: draft.statusId, name: draft.status, empty: t('pages.no.status') })}
        ${field(pageText('pages.document.date'), input('data-df-date', draft.date, 'date'))}
        ${field(pageText('pages.document.no'), input('data-df-number', draft.number))}
      </div>
      <div class="dfe-sec">${pageText('pages.docEdit.registration')}</div>
      <div class="dfe-grid">
        ${field(pageText('pages.registration.authority'), input('data-df-authority', draft.authority), 'full')}
        ${field(pageText('pages.registration.date'), input('data-df-regdate', draft.regDate, 'date'))}
        ${field(pageText('pages.affiliation'), input('data-df-affiliation', draft.affiliation))}
        ${field(pageText('pages.owner'), input('data-df-owner', draft.owner), 'full')}
      </div>
    </div>
    <div class="dfe-col">
      <div class="dfe-sec">${pageText('pages.docEdit.links')}</div>
      ${links.length ? links.map(linkRow).join('') : `<div class="muted dfe-empty">${pageText('pages.docEdit.noLinks')}</div>`}
      <div class="field dfe-combo">
        <label>${pageText(kept.length === 1 && !links.some((l) => l.add) ? 'pages.docEdit.relink' : 'pages.docEdit.addLink')}</label>
        <input class="input" data-dfe-q data-no-unsaved value="${esc(search.q)}" placeholder="${pageText('pages.search.by.eni.or.address')}" autocomplete="off">
        ${search.open ? `<div class="dfe-list">${search.busy ? `<div class="muted dfe-empty">${pageText('pages.searching')}</div>` : options || `<div class="muted dfe-empty">${search.failed ? pageText('pages.search.failed') : esc(t('pages.docEdit.notFound', { value1: search.q }))}</div>`}</div>` : ''}
      </div>
      ${moving ? `<div class="dfe-warn">${esc(t('pages.docEdit.moveNote', { value1: links.filter((l) => l.drop).map((l) => fmtEni(l.eni) || l.label).join(', ') }))}</div>` : ''}
      <div class="dfe-sec">${pageText('pages.docEdit.institution')}${!live.length && institutionRequired ? '<span class="req">*</span>' : ''}</div>
      ${institution}
      ${path.length ? `<div class="dfe-path">${esc(path.join(' › '))}</div>` : ''}
    </div>
  </div>`;
}
function cardFilter(q) {
    const digits = q.replace(/\D/g, '');
    if (/^[\d\s-]+$/.test(q))
        return `startswith(eni,'${digits}')`;
    const text = q.replace(/'/g, "''").toLowerCase();
    return `contains(tolower(title),'${text}')`;
}
async function saveLinks(docId, links) {
    for (const l of links.filter((x) => x.add))
        await linkDocument(docId, { cardId: l.cardId });
    for (const l of links.filter((x) => x.drop && x.id != null)) {
        try {
            await unlinkDocument(docId, l.id);
        }
        catch (e) {
            if (!(e && e.status === 404 && String(e.code) === '2010'))
                throw e;
        }
    }
}
export function openDocumentEditModal({ doc, save, onSaved, toast }) {
    const draft = draftFrom(doc);
    const base = draftFrom(doc);
    const pristine = JSON.stringify(draft);
    ensureInstitutions();
    setInstitutionValue('docInstitution', draft.institutionId);
    const links = (doc.links || []).map((l) => ({ ...l, drop: false, add: false }));
    const search = { q: '', rows: [], open: false, busy: false };
    const cardInfo = new Map();
    let seq = 0;
    let timer = null;
    const phone = !!document.querySelector('.mshell');
    const back = document.createElement('div');
    back.className = 'modal-back';
    back.innerHTML = `<div class="modal docs-modal dfe-modal" role="dialog" aria-modal="true" data-doc-edit>
    <div class="modal-head dfe-head"><div class="dfe-head-l"><div class="dfe-title">${esc((!phone && doc.name) || pageText('pages.edit.document'))}</div><div class="dfe-sum" data-dfe-sum></div></div>
      ${doc.addedAt ? `<div class="dfe-added">${pageText('pages.docEdit.added')}<b>${esc(ruDay(doc.addedAt))}</b></div>` : ''}</div>
    <div class="modal-body" data-df-body></div>
    <div class="modal-foot">
      <button class="btn btn-ghost" data-modal-cancel>${pageText('pages.cancel')}</button>
      <button class="btn btn-ok" data-modal-ok ${saveHotkeyAttrs(pageText('pages.save'))}>${pageText('pages.save')}</button>
    </div>
  </div>`;
    document.body.appendChild(back);
    const body = back.querySelector('[data-df-body]');
    const sum = back.querySelector('[data-dfe-sum]');
    function rerender() {
        const active = document.activeElement;
        const focusQ = active?.matches('[data-dfe-q]');
        const typing = phone && body.contains(active) && active.matches('input[type=text],textarea')
            ? active.getAttributeNames().find((name) => name.startsWith('data-df-')) : null;
        body.innerHTML = `${editColumnsHTML(draft, links, search, cardInfo, { institutionRequired: !!base.institutionId, phone })}
      <div class="modal-err" data-df-err ${draft._err ? '' : 'hidden'}>${esc(draft._err || '')}</div>`;
        if (typing)
            body.querySelector(`[${typing}]`)?.replaceWith(active);
        sum.innerHTML = summaryHTML(draft, links);
        bindFields(body, draft, rerender);
        if (typing && active.isConnected)
            active.focus({ preventScroll: true });
        if (phone) {
            bindPhoneDates(body);
            body.querySelectorAll('.field > label').forEach((label) => {
                const control = label.parentElement.querySelector('input, textarea, select');
                if (control && !control.hasAttribute('aria-label'))
                    control.setAttribute('aria-label', label.textContent.trim());
            });
        }
        bindLinks();
        if (focusQ) {
            const q = body.querySelector('[data-dfe-q]');
            q.focus({ preventScroll: true });
            q.setSelectionRange(q.value.length, q.value.length);
        }
    }
    function find() {
        const mine = ++seq;
        search.busy = true;
        search.open = true;
        rerender();
        apiGet('/cards?' + listQuery({ filter: cardFilter(search.q), orderBy: 'eni', top: 10 }))
            .then((res) => {
            if (mine !== seq || !back.isConnected)
                return;
            search.rows = (res.items || []).map((c) => ({ id: c.id, eni: c.eni, title: c.title, cardType: (c.type && c.type.name) || '', institution: (c.institution && c.institution.name) || '' }));
            search.rows.forEach((r) => cardInfo.set(String(r.id), { institution: r.institution }));
            search.busy = false;
            search.failed = false;
            rerender();
        })
            .catch(() => { if (mine === seq && back.isConnected) {
            search.rows = [];
            search.busy = false;
            search.failed = true;
            rerender();
        } });
    }
    const ids = links.map((l) => l.cardId).filter((x) => x != null);
    if (ids.length) {
        apiGet('/cards?' + listQuery({ filter: ids.map((id) => `id eq ${Number(id)}`).join(' or '), top: ids.length }))
            .then((res) => {
            (res.items || []).forEach((c) => cardInfo.set(String(c.id), { institution: (c.institution && c.institution.name) || '' }));
            ids.forEach((id) => { if (!cardInfo.has(String(id)))
                cardInfo.set(String(id), { institution: '' }); });
            if (back.isConnected)
                rerender();
        })
            .catch(() => { ids.forEach((id) => cardInfo.set(String(id), { institution: '' })); if (back.isConnected)
            rerender(); });
    }
    body.addEventListener('change', () => { sum.innerHTML = summaryHTML(draft, links); });
    function bindLinks() {
        const q = body.querySelector('[data-dfe-q]');
        q.oninput = () => {
            search.q = q.value.trim();
            clearTimeout(timer);
            if (!search.q.replace(/[\s-]/g, '')) {
                search.open = false;
                search.rows = [];
                seq += 1;
                rerender();
                return;
            }
            timer = setTimeout(find, 250);
        };
        q.onkeydown = (e) => { if (e.key === 'Escape' && search.open) {
            e.stopPropagation();
            search.open = false;
            rerender();
        } };
        body.querySelectorAll('[data-dfe-pick]').forEach((b) => b.onclick = () => {
            const r = search.rows.find((x) => String(x.id) === b.dataset.dfePick);
            if (!r)
                return;
            if (!links.some((l) => String(l.cardId) === String(r.id))) {
                const kept = links.filter((l) => !l.add && !l.drop);
                if (kept.length === 1 && !links.some((l) => l.add))
                    kept[0].drop = true;
                links.push({ id: null, cardId: r.id, eni: r.eni, title: r.title, cardType: r.cardType, add: true, drop: false });
            }
            search.q = '';
            search.rows = [];
            search.open = false;
            rerender();
        });
        body.querySelectorAll('[data-dfe-drop]').forEach((b) => b.onclick = () => {
            const l = links.find((x) => String(x.cardId) === b.dataset.dfeDrop && !x.add);
            if (l) {
                l.drop = !l.drop;
                rerender();
            }
        });
        body.querySelectorAll('[data-dfe-cancel]').forEach((b) => b.onclick = () => {
            const i = links.findIndex((x) => String(x.cardId) === b.dataset.dfeCancel && x.add);
            if (i >= 0)
                links.splice(i, 1);
            if (!links.some((l) => l.add))
                links.forEach((l) => { l.drop = false; });
            rerender();
        });
    }
    rerender();
    const offDict = onDictChange(() => { if (back.isConnected)
        rerender(); });
    const offInstitutions = onInstitutionsChange(() => { if (back.isConnected)
        rerender(); });
    const close = () => { offDict(); offInstitutions(); closeModal(back); };
    back.querySelector('[data-modal-cancel]').onclick = () => close();
    const linksChanged = () => links.some((l) => l.add || l.drop);
    const source = document.activeElement;
    if (phone) {
        const heading = back.querySelector('.dfe-title');
        heading.tabIndex = -1;
        heading.focus({ preventScroll: true });
    }
    modalLayer(back, close, { source, dirty: () => JSON.stringify(draft) !== pristine || linksChanged() });
    const okBtn = back.querySelector('[data-modal-ok]');
    const fail = (text) => { draft._err = text; rerender(); };
    okBtn.onclick = async () => {
        if (!(draft.name || '').trim()) {
            fail(t('pages.document.name.required'));
            return;
        }
        if (!draft.institutionId && base.institutionId) {
            fail(t('pages.select.an.institution.or.subordinate.institution'));
            return;
        }
        const fields = changedFields(draft, base);
        if (!Object.keys(fields).length && !linksChanged()) {
            close();
            return;
        }
        okBtn.disabled = true;
        try {
            let saved = Object.keys(fields).length ? await save(fields) : doc;
            if (linksChanged()) {
                await saveLinks(doc.serverId, links);
                const now = links.filter((l) => !l.drop).map((l) => ({ ...l, add: false }));
                saved = { ...saved, links: now, relinked: true };
                links.splice(0, links.length, ...now);
            }
            close();
            if (toast)
                toast(t('pages.document.saved'), 'ok');
            if (onSaved)
                onSaved(saved, fields);
        }
        catch (e) {
            okBtn.disabled = false;
            fail(e && e.status === 409
                ? t('pages.document.name.taken')
                : ((e && e.message) || t('pages.could.not.save.document')));
        }
    };
    const first = body.querySelector('[data-df-name]');
    if (!phone && first)
        first.focus({ preventScroll: true });
    return back;
}
export { canEditDocuments };
export function canEditDocument(d, rec = null) {
    if (!d || d.archived)
        return false;
    if (rec)
        return canAttachToCard(rec);
    return d.canEdit !== undefined ? d.canEdit === true : canEditDocuments();
}
export function archivedBadgeHTML() {
    const label = t('cards.archivedBadge');
    return `<span class="doc-archived-tag" title="${esc(t('cards.archivedBadgeHint'))}">${esc(label)}</span>`;
}
export async function archiveDocumentFlow({ id, confirm, toast }) {
    const ok = await confirm({
        title: t('cards.archiveDocumentQuestion'),
        text: t('cards.archiveDocumentHint'),
        okLabel: t('cards.toArchive'),
        danger: true,
    });
    if (!ok)
        return null;
    try {
        return adaptCard(await archiveDocument(id));
    }
    catch (e) {
        if (toast)
            toast((e && e.message) || t('cards.archiveDocumentError'), 'warn');
        return null;
    }
}
export async function editCardDocument({ id, toast, onSaved }) {
    let doc;
    try {
        doc = adaptCard(await documentCard(id));
    }
    catch (e) {
        if (toast)
            toast((e && e.message) || t('pages.could.not.save.document'), 'warn');
        return null;
    }
    if (doc.archived) {
        if (toast)
            toast(t('cards.documentIsArchived'), 'warn');
        return null;
    }
    return openDocumentEditModal({
        doc, toast, onSaved,
        save: async (fields) => (await patchDocument(doc.serverId, fields)) || doc,
    });
}
export function leftCard(card, cardId) {
    return !!card && card.relinked === true && Array.isArray(card.links) && cardId != null
        && !card.links.some((l) => String(l.cardId) === String(cardId));
}
const ruDate = (iso) => {
    const [y, m, d] = String(iso || '').slice(0, 10).split('-');
    return y && m && d ? `${d}.${m}.${y}` : '';
};
export function applyDocEdit(record, card) {
    if (!record || !card)
        return;
    record.name = card.name;
    record.type = card.type;
    record.date = ruDate(card.date);
}
export function removeDocRows(root, id) {
    if (!root)
        return;
    root.querySelectorAll('[data-open-doc], [data-open-movdoc]').forEach((tr) => {
        const own = tr.dataset.openDoc != null ? tr.dataset.openDoc : String(tr.dataset.openMovdoc || '').split('|').pop();
        if (own !== String(id))
            return;
        const body = tr.parentElement;
        tr.remove();
        if (body && !body.querySelector('tr')) {
            body.innerHTML = `<tr><td colspan="4" class="muted">${esc(t('cards.noDocuments'))}</td></tr>`;
        }
    });
    const split = root.querySelector('.split[data-vcount]');
    if (split)
        split.dataset.vcount = String(Math.max(0, (+split.dataset.vcount || 0) - 1));
}
export function patchDocRows(root, record) {
    if (!root || !record)
        return;
    const id = String(record.id);
    root.querySelectorAll('[data-open-doc], [data-open-movdoc]').forEach((tr) => {
        const own = tr.dataset.openDoc != null ? tr.dataset.openDoc : String(tr.dataset.openMovdoc || '').split('|').pop();
        if (own !== id)
            return;
        const [type, name, date] = tr.cells;
        const tag = type && type.querySelector('.tag-mini');
        if (tag)
            tag.textContent = record.type || '';
        if (name)
            name.textContent = record.name || '';
        if (date)
            date.textContent = record.date || '';
    });
}
export function markDocRowsArchived(root, id) {
    if (!root)
        return;
    root.querySelectorAll('[data-open-doc], [data-open-movdoc]').forEach((tr) => {
        const own = tr.dataset.openDoc != null ? tr.dataset.openDoc : String(tr.dataset.openMovdoc || '').split('|').pop();
        if (own !== String(id))
            return;
        tr.classList.add('doc-archived-row');
        tr.querySelectorAll('[data-doc-del]').forEach((b) => b.remove());
        const name = tr.cells[1];
        if (name && !name.querySelector('.doc-archived-tag'))
            name.insertAdjacentHTML('beforeend', ` ${archivedBadgeHTML()}`);
    });
}
