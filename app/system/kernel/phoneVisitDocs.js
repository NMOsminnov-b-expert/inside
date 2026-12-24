import { t, getFormatLocale } from '../localization/index.js';
import { esc } from './dom.js';
import { fmtEni } from './fmt.js';
import { pickFile } from './fileUpload.js';
import { CHEV } from './phoneKit.js';
import { VI, tile, sheet, sheetHead, optionsHTML, bindOptions } from './phoneVisitKit.js';
import { answerRow, dropAnswer, addScan, uploadScan, scanFiles, rowState, rowOpen } from './phoneInspections.js';
export const RESULTS = ['got', 'none', 'refused', 'missing'];
const TONE = { wait: 'blue', returned: 'amber', answered: 'violet', accepted: 'green' };
const dateShort = (iso) => { const [y, m, d] = String(iso || '').slice(0, 10).split('-'); return d ? `${d}.${m}.${y}` : ''; };
const whenShort = (iso) => (iso ? new Date(iso).toLocaleString(getFormatLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '');
export function pageNames(row, dict = []) {
    const keys = row.pages || [];
    if (!keys.length)
        return [];
    const type = dict.find((d) => d.doc_type?.id != null && String(d.doc_type.id) === String(row.doc_type?.id));
    return keys.map((k) => type?.pages?.find((p) => p.key === k)?.name || k);
}
export function rowTitle(row, dict = []) {
    const name = row.title || row.doc_type?.name || row.party?.name || row.request?.title || t('visit.doc.untitled');
    const pages = pageNames(row, dict);
    return pages.length === 1 ? `${name} — «${pages[0]}»` : name;
}
export function rowAsk(row, dict = []) {
    const pages = pageNames(row, dict);
    const num = [row.number ? `№ ${row.number}` : '', row.doc_date ? t('visit.doc.of', { date: dateShort(row.doc_date) }) : ''].filter(Boolean).join(' ');
    const due = dateShort(row.request?.due_date);
    const title = row.request?.title;
    return [due ? t('visit.doc.due', { date: due }) : '', title && title !== rowTitle(row, dict) ? title : '', pages.length > 1 ? t('visit.doc.pages', { list: pages.join(', ') }) : '', num, row.issuer, row.note].filter(Boolean).join(' · ');
}
export function rowStatus(row) {
    const st = rowState(row);
    const pages = (row.retake_pages || []).join(', ');
    if (st === 'returned')
        return { tone: TONE.returned, text: pages ? t('visit.doc.st.returnedPages', { pages }) : t('visit.doc.st.returned') };
    if (st === 'answered') {
        if (row.source === 'site' || row.source === 'inventory') {
            return { tone: TONE.answered, text: [t('visit.doc.st.answered'), whenShort(row.answer?.at)].filter(Boolean).join(' · ') };
        }
        const a = row.answer || {};
        const what = a.result ? t(`visit.doc.res.${RESULTS.includes(a.result) ? a.result : 'got'}`).toLocaleLowerCase() : '';
        return { tone: TONE.answered, text: [t('visit.doc.st.answered'), what, a.at ? t('visit.doc.answeredAt', { at: whenShort(a.at) }) : ''].filter(Boolean).join(' · ') };
    }
    if (st === 'accepted')
        return { tone: TONE.accepted, text: t('visit.doc.st.accepted') };
    if (st === 'rejected')
        return { tone: '', text: [t('visit.doc.st.rejected'), row.review_reason].filter(Boolean).join(': ') };
    return { tone: TONE.wait, text: t('visit.doc.st.wait') };
}
export function docRowHTML(row, { dict = [], where = false } = {}) {
    const st = rowStatus(row);
    const site = row.source === 'site' || row.source === 'inventory';
    const ask = rowAsk(row, dict);
    const card = row.card || {};
    return `<button type="button" class="ps-r iv-doc" data-iv-row="${esc(row.id)}">${tile(site ? 'blue' : 'violet', VI.doc)}
    <span class="ps-tx"><b>${esc(rowTitle(row, dict))}</b>${where && card.title ? `<small>${esc(card.title)}</small>` : ''}${where && card.eni ? `<small class="ps-id">${esc(fmtEni(card.eni))}</small>` : ''}
      ${row.source === 'inventory' ? `<small>${esc(t('visit.doc.inventoryScan'))}</small>` : ''}${ask ? `<small>${esc(ask)}</small>` : ''}<small${st.tone ? ` class="iv-${st.tone}"` : ''}>${esc(st.text)}</small></span>${CHEV}</button>`;
}
export const requestLabel = (r) => t('visit.doc.request', { n: r?.id ?? '' });
const pagesHTML = (pages, retake = []) => `<div class="iv-pages">${pages.map((p, i) => {
    const re = retake.includes(i + 1) && !p.file;
    return `<button type="button" class="iv-pg${re ? ' re' : ''}${p.file ? ' new' : ''}" data-iv-pg="${i}" aria-label="${esc(t(re ? 'visit.doc.pageRetake' : 'visit.doc.pageN', { n: i + 1 }))}">${i + 1}${re ? `<small>${esc(t('visit.doc.retake'))}</small>` : ''}</button>`;
}).join('')}</div>
  <div class="iv-sources">
    <button type="button" class="btn" data-iv-pg-add>${VI.camera}${esc(t('visit.doc.camera'))}</button>
    <button type="button" class="btn" data-iv-gallery>${VI.gallery}${esc(t('visit.doc.gallery'))}</button>
  </div>`;
async function addGallery(box, append) {
    const files = await pickFile('image/*', { multiple: true, exclusive: true });
    if (box.isConnected && files.length)
        append(files.map(file => ({ file })));
}
export async function collectFiles(pages, load = (url) => fetch(url).then((r) => { if (!r.ok)
    throw new Error(String(r.status)); return r.blob(); })) {
    const out = [];
    for (const [i, p] of pages.entries()) {
        if (p.file) {
            out.push(p.file);
            continue;
        }
        const blob = await load(p.url);
        out.push(new File([blob], p.name || `${i + 1}.jpg`, { type: p.type || blob.type || 'image/jpeg' }));
    }
    return out;
}
const PLURAL = new Intl.PluralRules('ru');
export const pagesWord = (n) => t('visit.doc.scanN', { n, word: t(`visit.doc.pagesWord.${PLURAL.select(n)}`) });
export function openAnswerSheet({ row, dict = [], onDone, toast }) {
    const st = rowState(row);
    const open = rowOpen(row);
    const site = row.source === 'site' || row.source === 'inventory';
    const prev = row.answer || null;
    const retake = st === 'returned' ? (row.retake_pages || []).map(Number) : [];
    let result = site ? 'got' : (prev?.result && RESULTS.includes(prev.result) ? prev.result : 'got');
    let pages = [];
    let changed = !prev?.document?.id;
    let loading = !!prev?.document?.id;
    const req = row.request;
    const ask = rowAsk(row, dict);
    const card = row.card || req?.card || {};
    const kicker = [site ? t(row.source === 'inventory' ? 'visit.doc.inventoryScan' : 'visit.doc.siteScan') : req ? requestLabel(req) : '', ask ? t('visit.doc.inRequest', { ask }) : ''].filter(Boolean).join(' · ');
    const who = row.reviewed?.by?.full_name || '';
    const back0 = st === 'returned'
        ? `<ul class="iv-miss"><li><i aria-hidden="true">!</i><span>${esc(retake.length ? t('visit.doc.st.returnedPages', { pages: retake.join(', ') }) : t('visit.doc.st.returned'))}
        <small>${esc([row.review_reason ? t('visit.doc.reason', { reason: row.review_reason }) : '', who, whenShort(row.reviewed?.at)].filter(Boolean).join(' · '))}</small></span></li></ul>` : '';
    const closed = !open ? `<div class="iv-info">${esc(rowStatus(row).text)}</div>` : '';
    const html = `${sheetHead(t(site ? 'visit.doc.scanTitle' : 'visit.doc.answerTitle'))}
    <div class="modal-body pflow-body">
      <div class="pfl-now" data-tone="${st === 'returned' ? 'amber' : 'violet'}"><small>${esc(kicker)}</small><b class="iv-now-t">${esc(rowTitle(row, dict))}</b></div>
      ${card.title || card.eni ? `<p class="iv-hint">${esc([card.title, card.eni ? fmtEni(card.eni) : ''].filter(Boolean).join(' · '))}</p>` : ''}
      ${req?.note ? `<p class="iv-hint">${esc(req.note)}</p>` : ''}
      ${back0}${closed}
      ${site ? '' : `<h4 class="pfl-h">${esc(t('visit.doc.result'))}</h4>${optionsHTML(RESULTS.map((id) => ({ id, name: t(`visit.doc.res.${id}`) })), 'res', result)}`}
      <div data-iv-scan></div>
      <div data-iv-datebox><h4 class="pfl-h">${esc(t('visit.doc.date'))}</h4>
        <label class="iv-in2"><span class="sr-only">${esc(t('visit.doc.date'))}</span><input type="date" data-iv-date value="${esc(String(prev?.scan_date || '').slice(0, 10))}"${open ? '' : ' disabled'}></label></div>
      <h4 class="pfl-h">${esc(t('visit.note'))}</h4>
      <label class="iv-in2"><span class="sr-only">${esc(t('visit.note'))}</span><textarea rows="2" data-iv-note placeholder="${esc(t('visit.doc.notePh'))}"${open ? '' : ' disabled'}>${esc(prev?.note || '')}</textarea></label>
      ${open ? `<div class="iv-foot"><button type="button" class="btn btn-primary" data-iv-send>${esc(t('visit.doc.send'))}</button></div>
      <p class="iv-hint" data-iv-tail></p>` : ''}
    </div>`;
    sheet(html, (back, close) => {
        const box = back.querySelector('[data-iv-scan]');
        const send = back.querySelector('[data-iv-send]');
        const body = back.querySelector('.pflow-body');
        const paint = () => {
            const got = result === 'got';
            back.querySelector('[data-iv-datebox]').hidden = !got;
            box.hidden = !got;
            if (got) {
                const acts = open && (pages.length || prev?.document?.id) ? `<div class="pfl-list">
          <button type="button" class="pfl-row" data-iv-rescan><span class="pfl-ic" data-tone="blue">${VI.camera}</span><span class="pfl-tx"><b>${esc(t('visit.doc.replace'))}</b><small>${esc(t('visit.doc.replaceHint'))}</small></span><span class="pfl-ch">${VI.arrow}</span></button>
          ${prev?.document?.id && !site ? `<button type="button" class="pfl-row red" data-iv-detach><span class="pfl-ic" data-tone="rose">${VI.close}</span><span class="pfl-tx"><b>${esc(t('visit.doc.detach'))}</b><small>${esc(t('visit.doc.detachHint'))}</small></span></button>` : ''}</div>` : '';
                box.innerHTML = `<h4 class="pfl-h">${esc(loading ? t('visit.doc.scan') : pages.length ? pagesWord(pages.length) : t('visit.doc.scan'))}</h4>
          ${loading ? '<div class="iv-wait iv-wait-sm" aria-busy="true"></div>' : open ? pagesHTML(pages, retake) : `<p class="iv-hint">${esc(pagesWord(pages.length))}</p>`}${acts}`;
            }
            if (send)
                send.disabled = got && (loading || !pages.length);
            const tail = back.querySelector('[data-iv-tail]');
            if (tail)
                tail.textContent = t(!got ? 'visit.doc.hintNone' : retake.length ? 'visit.doc.hintRetake' : 'visit.doc.hintGot');
        };
        const shoot = (apply) => pickFile('image/*', { camera: true }).then((file) => { if (!file || !back.isConnected)
            return; apply(file); changed = true; paint(); });
        bindOptions(back, (id) => { if (!open)
            return; result = id; paint(); });
        box.addEventListener('click', (e) => {
            const b = e.target.closest?.('button');
            if (!b || !open)
                return;
            if (b.hasAttribute('data-iv-gallery'))
                addGallery(box, (batch) => { pages.push(...batch); changed = true; paint(); });
            else if (b.hasAttribute('data-iv-pg-add'))
                shoot((file) => pages.push({ file }));
            else if (b.dataset.ivPg != null)
                shoot((file) => { pages[Number(b.dataset.ivPg)] = { file }; });
            else if (b.hasAttribute('data-iv-rescan'))
                shoot((file) => { pages = [{ file }]; });
            else if (b.hasAttribute('data-iv-detach')) {
                b.disabled = true;
                dropAnswer(row.id).then(() => { close(); toast?.(t('visit.doc.detached'), 'ok'); onDone?.(); })
                    .catch((err) => { b.disabled = false; toast?.(err.message || t('visit.actionError'), 'warn'); });
            }
        });
        if (send)
            send.onclick = async () => {
                const note = back.querySelector('[data-iv-note]').value.trim();
                const date = back.querySelector('[data-iv-date]').value || null;
                const label = send.textContent;
                send.disabled = true;
                body.inert = true;
                try {
                    let body = { result, note: note || null };
                    if (result === 'got') {
                        const documentId = changed
                            ? await uploadScan({ name: rowTitle(row, dict), kindId: row.doc_type?.id ?? null, docDate: date, files: await collectFiles(pages), onPage: (n, m) => { send.textContent = t('visit.doc.sending', { n, m }); } })
                            : prev.document.id;
                        body = { ...body, scan_date: date, document_id: documentId };
                    }
                    await answerRow(row.id, body);
                    close();
                    toast?.(t('visit.doc.sent'), 'ok');
                    onDone?.();
                }
                catch (err) {
                    body.inert = false;
                    send.textContent = label;
                    send.disabled = false;
                    toast?.(err.message || t('visit.actionError'), 'warn');
                }
            };
        paint();
        if (loading)
            scanFiles(prev.document.id).then((files) => { pages = files.map((f) => ({ id: f.id, url: f.url, name: f.name, type: f.content_type })); })
                .catch(() => { pages = []; changed = true; })
                .finally(() => { loading = false; if (back.isConnected)
                paint(); });
    });
}
export function openScanSheet({ visit, items = [], onDone, toast }) {
    let pages = [];
    const html = `${sheetHead(t('visit.scanDoc'))}
    <div class="modal-body pflow-body">
      <label class="iv-in2 iv-lab"><small>${esc(t('visit.doc.name'))}</small><input type="text" data-iv-title autocomplete="off" maxlength="200"></label>
      ${items.length ? `<h4 class="pfl-h">${esc(t('visit.doc.forItem'))}</h4><select class="iv-select iv-select-wide" data-iv-item aria-label="${esc(t('visit.doc.forItem'))}"><option value="">${esc(t('visit.wholeCard'))}</option>${items.map((x) => `<option value="${esc(x.id)}">${esc(x.label)}</option>`).join('')}</select>` : ''}
      <div data-iv-scan></div>
      <div class="iv-foot"><button type="button" class="btn btn-primary" data-iv-send disabled>${esc(t('visit.doc.sendCod'))}</button></div>
      <p class="iv-hint">${esc(t('visit.doc.hintSite'))}</p>
    </div>`;
    sheet(html, (back, close) => {
        const box = back.querySelector('[data-iv-scan]');
        const send = back.querySelector('[data-iv-send]');
        const body = back.querySelector('.pflow-body');
        const title = back.querySelector('[data-iv-title]');
        const updateSend = () => { send.disabled = !pages.length || !title.value.trim(); };
        const paint = () => {
            box.innerHTML = `<h4 class="pfl-h">${esc(pages.length ? pagesWord(pages.length) : t('visit.doc.scan'))}</h4>${pagesHTML(pages)}`;
            updateSend();
        };
        const shoot = (apply) => pickFile('image/*', { camera: true }).then((file) => { if (!file || !back.isConnected)
            return; apply(file); paint(); });
        title.addEventListener('input', updateSend);
        box.addEventListener('click', (e) => {
            const b = e.target.closest?.('button');
            if (!b)
                return;
            if (b.hasAttribute('data-iv-gallery'))
                addGallery(box, (batch) => { pages.push(...batch); paint(); });
            else if (b.hasAttribute('data-iv-pg-add'))
                shoot((file) => pages.push({ file }));
            else if (b.dataset.ivPg != null)
                shoot((file) => { pages[Number(b.dataset.ivPg)] = { file }; });
        });
        send.onclick = async () => {
            const label = send.textContent;
            const name = title.value.trim();
            send.disabled = true;
            body.inert = true;
            try {
                const documentId = await uploadScan({ name, files: pages.map((p) => p.file), onPage: (n, m) => { send.textContent = t('visit.doc.sending', { n, m }); } });
                await addScan(visit.id, { title: name, card_item_id: Number(back.querySelector('[data-iv-item]')?.value) || null, document_id: documentId });
                close();
                toast?.(t('visit.doc.sentCod'), 'ok');
                onDone?.();
            }
            catch (err) {
                body.inert = false;
                send.textContent = label;
                send.disabled = false;
                toast?.(err.message || t('visit.actionError'), 'warn');
            }
        };
        paint();
    });
}
