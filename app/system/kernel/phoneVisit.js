import { t, getFormatLocale } from '../localization/index.js';
import { dateFieldHTML } from './dateField.js';
import { bindDayPickers } from './dayPicker.js';
import { esc } from './dom.js';
import { onSignedIn } from './session.js';
import { photoQueue } from './photoQueue.js';
import { supportsCardContacts } from './ocKinds.js';
import { displayPhone, phoneValid } from './contacts.js';
import { apiGet, apiPost, apiPut } from './api.js';
import { groupHeadHTML, dotHTML, ringHTML, nodeHTML, nowStepHTML, CHEV } from './phoneKit.js';
import { sliderHTML, bindSlider } from './phoneFlow.js';
import { VISIT, MOVE, assignedItems, pinAction, isLive, isReturned, isOverdue, dayOf, dueOf, dateOf, addDays, isoDay, inspections, visitsOn, probeInspections, visitForCard, cardInspection, foundOf, docRequests, emptyOnMissing, docRows, visitScans, docPages, rowWaits, coInspectors, finishDocsNone, visitAction, reasonsFor, listItems, isMissingError, fieldSets, ensureFields, myObjectNote, putObjectNote, setObjectNote, } from './phoneInspections.js';
import { openFieldSheet, visitChecks } from './phoneVisitFields.js';
import { inventoryScope } from './inventoryScope.js';
import { VI, tile, chipHTML, actRow, sheet, sheetHead, optionsHTML, bindOptions } from './phoneVisitKit.js';
import { docRowHTML, requestLabel, rowTitle, rowAsk, openAnswerSheet, openScanSheet } from './phoneVisitDocs.js';
import { foundTitle, openFoundSheet, submitDrafts } from './phoneVisitFound.js';
export { VI, chipHTML, foundTitle };
const kv = (label, value) => (value ? `<div class="ps-r"><span class="ps-l">${esc(label)}</span><span class="ps-v">${esc(value)}</span></div>` : '');
export function dayLabel(iso, { weekday = true } = {}) {
    if (!iso)
        return '';
    const d = dateOf(iso);
    const day = d.toLocaleDateString(getFormatLocale(), { day: '2-digit', month: '2-digit' });
    return weekday ? `${day}, ${d.toLocaleDateString(getFormatLocale(), { weekday: 'short' })}` : day;
}
const acceptedInspection = (v) => v.purpose === 'inspect' && [14, 16, 22, 23, 20].includes(v.card?.status?.id);
export function visitState(v) {
    if (v.state?.id === VISIT.done)
        return { tone: 'teal', label: t(acceptedInspection(v) ? 'visit.st.accepted' : 'visit.st.handed') };
    if (isReturned(v))
        return { tone: 'amber', label: t('visit.st.returned') };
    if (v.state?.id === VISIT.work)
        return { tone: 'blue', label: t('visit.st.work') };
    return { tone: 'violet', label: t('visit.st.assigned') };
}
const cache = new Map();
const ready = new Map();
const visitKey = (cardId, visitId) => `${cardId}/${visitId ?? ''}`;
export function forgetVisitData() {
    ready.clear();
    cache.clear();
}
onSignedIn(forgetVisitData);
function visitShot(visit, shot, itemId = shot.itemId) {
    return visit?.purpose === 'inspect' && String(visit.card.id) === String(shot.cardId)
        && String(visit.inspector.id) === String(shot.owner)
        && (!visit.items?.length || visit.items.some((item) => String(item.id) === String(itemId)));
}
photoQueue().onDone((shot, doc) => {
    for (const data of ready.values()) {
        const visit = data?.visit;
        if (visit?.state?.id !== VISIT.assigned || !visitShot(visit, shot, doc?.card_item_id))
            continue;
        visit.state = { id: VISIT.work };
        inspections.set({ visits: null });
    }
});
export function visitData(cardId, { fresh = false, visitId } = {}) {
    const key = visitKey(cardId, visitId);
    if (!fresh && cache.has(key))
        return cache.get(key);
    if (fresh)
        ready.delete(key);
    const p = visitForCard(cardId, visitId).then(async (visit) => {
        if (!visit)
            return null;
        const [summary, requests, scans, dict, contacts] = await Promise.all([
            cardInspection(cardId),
            docRequests().then((list) => list.filter((r) => String(r.card?.id) === String(cardId))).catch(emptyOnMissing),
            visitScans(visit.id),
            docPages(),
            supportsCardContacts(visit.card?.type) ? apiGet(`/cards/${cardId}/contacts`).then(listItems).catch(() => []) : [],
            ensureFields(),
        ]);
        return { visit, summary, found: foundOf(summary, visit.id), requests, scans, dict, contacts };
    });
    cache.set(key, p);
    p.then((d) => { if (cache.get(key) === p)
        ready.set(key, d); }, () => {
        if (cache.get(key) === p) {
            cache.delete(key);
            ready.set(key, null);
        }
    });
    return p;
}
export const visitNow = (cardId, visitId) => ready.get(visitKey(cardId, visitId));
export const visitUnavailable = () => `<div class="insp-empty"><h2>${esc(t('visit.visitDenied'))}</h2><button type="button" class="btn" data-iv-retry>${esc(t('visit.refresh'))}</button></div>`;
export function pinHTML(visit, today = isoDay()) {
    const action = pinAction(visit, today);
    return action ? `<button type="button" class="btn btn-sm iv-take${action === 'take' ? ' btn-primary' : ''}" data-iv-pin="${esc(visit.id)}" data-iv-pin-action="${action}">${esc(t(action === 'take' ? 'visit.pin' : 'visit.unpin'))}</button>` : '';
}
export async function setToday(visit, button, toast, refresh) {
    if (button.disabled)
        return;
    const today = isoDay();
    const action = pinAction(visit, today);
    if (!action || action !== button.dataset.ivPinAction) {
        refresh();
        return;
    }
    button.disabled = true;
    try {
        await visitAction(visit.id, action, action === 'take' ? { date: today } : {});
        toast?.(t(action === 'take' ? 'visit.taken' : 'visit.unpinned'), 'ok');
        inspections.set({ visits: null });
        refresh();
    }
    catch (err) {
        button.disabled = false;
        toast?.(err.message || t('visit.actionError'), 'warn');
    }
}
const person = (p, role, mail = false) => (p ? `<div class="ps-r"><span class="ps-tx"><b>${esc(p.full_name || '')}</b><small>${esc(role)}</small></span>
  <span class="iv-ics">${p.phone ? `<a class="iv-ic" href="tel:${esc(String(p.phone).replace(/[^\d+]/g, ''))}" aria-label="${esc(t('visit.call', { name: p.full_name || '' }))}">${VI.phone}</a>` : ''}${mail && p.email ? `<a class="iv-ic" href="mailto:${esc(p.email)}" aria-label="${esc(t('visit.mail', { name: p.full_name || '' }))}">${VI.mail}</a>` : ''}</span></div>` : '');
export function visitBannerHTML(d) {
    const v = d.visit;
    const st = visitState(v);
    const back = isReturned(v) && v.returned?.reason ? `<div class="iv-warn"><b>${esc(t('visit.st.returned'))}</b> — ${esc(t('visit.codSays', { reason: v.returned.reason }))}</div>` : '';
    let handed = '';
    if (v.state?.id === VISIT.done) {
        const at = v.finished_at && new Date(v.finished_at).toLocaleString(getFormatLocale(), { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
        const text = at ? t(acceptedInspection(v) ? 'visit.accepted' : 'visit.handedAt', { at }) : st.label;
        handed = `<div class="iv-info">${esc(text)}</div>`;
    }
    return `${back}${handed}${isDocsVisit(d) && isLive(v) ? `<div class="iv-info">${esc(t('visit.docsInfo'))}</div>` : ''}`;
}
export function visitTaskHTML(d, { brief = false, tail = '' } = {}) {
    const v = d.visit;
    const due = dueOf(v);
    const docs = isDocsVisit(d);
    const inst = brief ? '' : v.card?.institution?.name || '';
    const purpose = v.purpose === 'inventory' ? t('visit.inv.name') : t(docs ? 'visit.purpose.docs' : 'visit.purpose.inspect');
    return `${groupHeadHTML(t(brief ? 'visit.trip' : 'visit.task'))}
    <div class="ps-gl flat pc-task-kv" data-iv-state="${esc(visitState(v).label)}">
      ${brief && v.purpose === 'inspect' ? '' : kv(t('visit.purpose'), purpose)}
      ${brief && ![44001, 44002].includes(v.priority?.id) ? '' : kv(t('visit.priority'), v.priority?.name)}
      <div class="ps-r iv-day"><span class="ps-l">${esc(t('visit.day'))}</span><span class="ps-v">${esc(dayOf(v) ? dayLabel(dayOf(v)) : t('visit.undated'))}</span>${pinHTML(v)}</div>
      ${due ? `<div class="ps-r"><span class="ps-l">${esc(t('visit.due'))}</span><span class="ps-v${isOverdue(v) ? ' iv-late' : ''}">${esc(dayLabel(due, { weekday: false }))}</span></div>` : ''}
      ${inst ? `<div class="ps-r ps-stack"><small>${esc(t('cards.institution'))}</small><b>${esc(inst)}</b></div>` : ''}
      ${v.note ? `<div class="ps-r ps-stack"><small>${esc(t('visit.task'))}</small><b>${esc(v.note)}</b></div>` : ''}
      ${historyRowsHTML(v)}${tail}
    </div>
    ${v.inventory ? `<details class="ps-gl" data-iv-inventory><summary class="ps-r"><b>${esc(t('visit.inv.block'))} · ${esc(inventoryScope(v.inventory_scope))}</b>${CHEV}</summary><div data-iv-lines></div></details>` : ''}`;
}
const leadersHTML = (v) => `${person(v.assigned_by, t('visit.assignedBy'))}
  ${person(v.cod, [t('visit.codOperator'), v.cod?.phone ? displayPhone(v.cod.phone) : ''].filter(Boolean).join(' · '), true)}`;
export function visitPeopleHTML(d) {
    const v = d.visit;
    const contacts = supportsCardContacts(v.card?.type) ? contactRowsHTML(d) : '';
    const rows = `${v.assigned_by || v.cod ? leadersHTML(v) : ''}${contacts}`;
    return `${rows ? `${groupHeadHTML(t('visit.people'))}<div class="ps-gl">${rows}</div>` : ''}${isDocsVisit(d) ? '' : coHTML(d)}`;
}
export function visitHeadHTML(d, { afterTask = '' } = {}) {
    const v = d.visit;
    const docs = isDocsVisit(d);
    return `${visitBannerHTML(d)}
    ${visitTaskHTML(d)}
    ${afterTask}
    ${docs ? `${requestsHTML(d)}${siteDocsHTML(d)}` : ''}
    ${v.assigned_by || v.cod ? `${groupHeadHTML(t('visit.who'))}<div class="ps-gl">${leadersHTML(v)}</div>` : ''}
    ${docs ? '' : coHTML(d)}
    ${supportsCardContacts(v.card?.type) ? contactsHTML(d) : ''}
    ${docs ? '' : objectNoteHTML(d)}`;
}
export function objectNoteHTML(d, { title = t('visit.objNote'), tail = '' } = {}) {
    const alone = tail ? `${groupHeadHTML(t('cards.notes'))}<div class="ps-gl">${tail}</div>` : '';
    if (!d.summary || !Object.hasOwn(d.summary, 'object'))
        return alone;
    const live = isLive(d.visit);
    const note = myObjectNote(d.summary, d.visit.id);
    if (!live && !note)
        return alone;
    return `${groupHeadHTML(title)}<div class="ps-gl"><button type="button" class="ps-r iv-note"${live ? ' data-iv-objnote' : ' disabled'}>
    <span class="ps-tx">${note ? `<b class="iv-note-t">${esc(note)}</b>` : `<small>${esc(t('visit.objNoteEmpty'))}</small>`}</span></button>${tail}</div>
    <p class="ps-note">${esc(t('visit.objNoteHint'))}</p>`;
}
export const isDocsVisit = (d) => d?.visit?.purpose === 'docs';
export const visitRows = (d) => [...docRows(d.requests || []), ...(d.scans || [])];
export const waitingRows = (d) => docRows(d.requests || []).filter(rowWaits);
const coItems = (p) => p.items.map((x) => [x.letter ? `${t('cards.letter').toLocaleLowerCase()} ${x.letter}` : '', x.letter ? '' : x.name].filter(Boolean).join('')).filter(Boolean).join(', ');
export function coHTML(d, itemId = null) {
    const list = coInspectors(d.summary, itemId);
    if (!list.length)
        return '';
    const role = (p) => (itemId == null ? [t('visit.co.role'), coItems(p)].filter(Boolean).join(' · ')
        : p.items[0]?.letter ? t('visit.co.alsoLetter', { letter: p.items[0].letter }) : t('visit.co.alsoHere'));
    return `${groupHeadHTML(t(itemId == null ? 'visit.co.title' : 'visit.co.titleItem'), itemId == null ? list.length : '')}<div class="ps-gl">${list.map((p) => person(p, role(p))).join('')}</div>
    <p class="ps-note">${esc(t('visit.co.note'))}${itemId == null ? '' : ` ${esc(t('visit.co.noteMine'))}`}</p>`;
}
export function coLabel(d, itemId) {
    const list = coInspectors(d?.summary, itemId);
    if (!list.length)
        return '';
    const short = (name) => { const [last, ...rest] = String(name).trim().split(/\s+/); return [last, ...rest.slice(0, 1).map((w) => `${w[0]}.`)].join(' '); };
    return t(list.length > 1 ? 'visit.co.many' : 'visit.co.two', { names: list.map((p) => short(p.full_name)).join(', ') });
}
export function requestsHTML(d) {
    const list = d.requests || [];
    const rows = docRows(list);
    if (!rows.length)
        return '';
    const docs = isDocsVisit(d);
    return `<div data-iv-requests>${groupHeadHTML(t(docs ? 'visit.docsAsked' : 'visit.docsToGet'), rows.length)}<div class="ps-gl">${list.map((r) => `${docs || list.length > 1 || r.note
        ? `<div class="ps-r ps-stack"><small>${esc([requestLabel(r), r.author?.full_name].filter(Boolean).join(' · '))}</small>${r.note ? `<b>${esc(r.note)}</b>` : ''}</div>` : ''}
    ${(r.rows || []).map((row) => docRowHTML({ ...row, request: r }, { dict: d.dict })).join('')}`).join('')}</div></div>`;
}
export function visitDocumentsHTML(d) {
    if (!d?.visit)
        return '';
    const live = isLive(d.visit);
    if (!live && !d.scans?.length)
        return '';
    return `<div class="pc-task iv-doc-tools">
    ${live ? `<button type="button" class="btn btn-primary" data-iv-scan-add>${VI.camera}${esc(t('visit.scanDoc'))}</button>` : ''}
    ${d.scans?.length ? siteDocsHTML(d, false) : ''}
  </div>`;
}
function siteDocsHTML(d, showAdd = true) {
    const live = isLive(d.visit);
    const list = d.scans || [];
    if (!live && !list.length)
        return '';
    return `${groupHeadHTML(t('visit.siteDocs'), list.length || '')}<div class="ps-gl">
    ${list.length ? list.map((row) => docRowHTML(row, { dict: d.dict })).join('')
        : `<div class="ps-r iv-doc"><span class="ps-tx"><b>${esc(t('visit.siteDocsNone'))}</b><small>${esc(t('visit.siteDocsNoneHint'))}</small></span></div>`}
    ${showAdd && live ? actRow('data-iv-scan-add', t('visit.scanDoc'), VI.camera) : ''}</div>`;
}
const MOVE_TONE = { [MOVE.waiting]: 'amber', [MOVE.allowed]: 'green', [MOVE.refused]: 'rose', [MOVE.undone]: 'slate' };
const MOVE_KEY = { [MOVE.waiting]: 'waiting', [MOVE.allowed]: 'allowed', [MOVE.refused]: 'refused', [MOVE.undone]: 'undone' };
const day = (iso) => (iso ? dayLabel(String(iso).slice(0, 10), { weekday: false }) : '');
const why = (x) => [x?.reason?.name, x?.note].filter(Boolean).join(' · ');
const stackRow = (title, sub, chip = '') => `<div class="ps-r ps-stack iv-hist"><b>${esc(title)}${chip}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</div>`;
export function historyRowsHTML(v) {
    const out = [];
    if (v.outcome) {
        out.push(stackRow(t('visit.outcome.title', { day: day(v.outcome.at) }), [why(v.outcome), v.outcome.date ? t('visit.outcome.moveTo', { day: day(v.outcome.date) }) : ''].filter(Boolean).join(' · ')));
    }
    if (v.incomplete)
        out.push(stackRow(t('visit.incomplete.title'), why(v.incomplete)));
    const m = v.move_request;
    if (m) {
        const id = m.state?.id;
        const label = m.state?.name || (MOVE_KEY[id] ? t(`visit.move.st.${MOVE_KEY[id]}`) : '');
        const chip = label ? ` ${chipHTML(MOVE_TONE[id] || 'slate', label)}` : '';
        const refused = id === MOVE.refused && m.decision_note ? t('visit.move.refusedWhy', { reason: m.decision_note }) : '';
        out.push(stackRow(t('visit.move.title', { from: day(m.from_date), to: day(m.to_date) }), [why(m), refused].filter(Boolean).join(' · '), chip));
    }
    return out.join('');
}
function contactRowsHTML(d) {
    const live = isLive(d.visit);
    const row = (c) => person({ full_name: c.name || t('cards.contacts.noName'), phone: c.phone }, [c.position, c.institution ? t('visit.fromInst') : ''].filter(Boolean).join(' · ') || (c.phone ? displayPhone(c.phone) : ''));
    return `${(d.contacts || []).map(row).join('')}
    ${live ? `<button type="button" class="ps-r iv-act" data-iv-add-contact><span class="ps-sq" aria-hidden="true">${VI.plus}</span><span class="ps-tx"><b>${esc(t('visit.addContact'))}</b></span></button>` : ''}`;
}
function contactsHTML(d) {
    const n = (d.contacts || []).length;
    return n || isLive(d.visit) ? `${groupHeadHTML(t('visit.contacts'), n || '')}<div class="ps-gl">${contactRowsHTML(d)}</div>` : '';
}
function openContactSheet({ cardId, onDone, toast }) {
    const field = (name, label, type = 'text', mode = 'text') => `<label class="iv-in2 iv-lab"><small>${esc(t(label))}</small><input type="${type}" inputmode="${mode}" data-iv-c="${name}" autocomplete="off" placeholder="${esc(t('mobile.screen.notSet'))}"></label>`;
    const html = `${sheetHead(t('cards.contacts.newTitle'))}
    <div class="modal-body pflow-body">
      <div class="iv-group">${field('name', 'cards.contacts.f.name')}${field('position', 'cards.contacts.f.position')}${field('phone', 'cards.contacts.f.phone', 'tel', 'tel')}</div>
      <p class="iv-hint" data-iv-c-err hidden>${esc(t('cards.contacts.phoneInvalid'))}</p>
      <div class="iv-foot"><button type="button" class="btn btn-primary" data-iv-c-save disabled>${esc(t('cards.contacts.done'))}</button></div>
    </div>`;
    sheet(html, (back, close) => {
        const val = (k) => back.querySelector(`[data-iv-c="${k}"]`).value.trim();
        const save = back.querySelector('[data-iv-c-save]');
        back.addEventListener('input', () => { save.disabled = !val('name') && !val('phone'); });
        save.onclick = async () => {
            const phone = val('phone');
            const bad = phone && !phoneValid(phone);
            back.querySelector('[data-iv-c-err]').hidden = !bad;
            if (bad)
                return;
            save.disabled = true;
            try {
                await apiPost(`/cards/${cardId}/contacts`, { name: val('name'), position: val('position'), phone, email: '', note: '' });
                close();
                onDone?.();
            }
            catch (e) {
                save.disabled = false;
                toast?.(e.message || t('visit.actionError'), 'warn');
            }
        };
    });
}
export function visitFootHTML(d, { finish = true } = {}) {
    const v = d.visit;
    const found = d.found || [];
    const live = isLive(v);
    const buildings = found.filter((f) => f.kind !== 'vehicle');
    const cars = found.filter((f) => f.kind === 'vehicle');
    const blocks = isDocsVisit(d) ? '' : `${requestsHTML(d)}${siteDocsHTML(d)}
    ${live || buildings.length ? `${groupHeadHTML(t('visit.foundBuildings'), buildings.length || '')}<div class="ps-gl">${buildings.map(foundRowHTML).join('')}${live ? `${actRow('data-iv-add-found="building"', t('visit.addBuilding'))}${actRow('data-iv-add-found="letter"', t('visit.addLetter'))}` : ''}</div>` : ''}
    ${live || cars.length ? `${groupHeadHTML(t('visit.foundCars'), cars.length || '')}<div class="ps-gl">${cars.map(foundRowHTML).join('')}${live ? actRow('data-iv-add-found="vehicle"', t('visit.addCar')) : ''}</div>` : ''}`;
    return `${blocks}${finish ? visitFinishHTML(d) : ''}`;
}
const foundRowHTML = (f) => `<button type="button" class="ps-r" data-iv-found="${esc(f.id)}">${tile(f.kind === 'vehicle' ? 'violet' : 'slate', f.kind === 'vehicle' ? VI.car : VI.house)}
    <span class="ps-tx"><b>${esc(foundTitle(f))}</b><small>${esc([t(`visit.found.${f.state || 'draft'}`), f.state === 'rejected' ? f.reason : ''].filter(Boolean).join(': '))}</small></span>${CHEV}</button>`;
export function visitFoundHTML(d) {
    const live = isLive(d.visit);
    const rows = `${(d.scans || []).map((row) => docRowHTML(row, { dict: d.dict })).join('')}${(d.found || []).map(foundRowHTML).join('')}`;
    if (!rows && !live)
        return '';
    const add = live ? `${actRow('data-iv-scan-add', t('visit.scanDoc'), VI.camera)}${actRow('data-iv-add-found="building"', t('visit.addBuilding'))}${actRow('data-iv-add-found="letter"', t('visit.addLetter'))}${actRow('data-iv-add-found="vehicle"', t('visit.addCar'))}` : '';
    return `${groupHeadHTML(t('visit.foundOnSite'))}<div class="ps-gl">${rows}${add}</div>`;
}
export function visitFinishHTML(d) {
    const v = d.visit;
    return isLive(v)
        ? `<button type="button" class="btn btn-primary iv-wide" data-iv-finish>${esc(t(isDocsVisit(d) ? 'visit.finishDocs' : 'visit.finish'))}</button>
       ${v.move_request?.state?.id === MOVE.waiting ? '' : `<button type="button" class="btn iv-wide iv-wide2" data-iv-move>${esc(t('visit.moveAsk'))}</button>`}
       <button type="button" class="btn iv-wide iv-wide2" data-iv-fail>${esc(t('visit.fail'))}</button>`
        : v.state?.id === VISIT.done && !acceptedInspection(v) && d.summary?.can_reopen !== false
            && !d.summary?.items?.some(item => (isDocsVisit(d)
                ? !v.items?.length || v.items.some((oi) => String(oi.id) === String(item.card_item_id))
                : (item.visits || []).some(row => String(row.visit_id) === String(v.id)))
                && item.reviews?.some(r => r.accepted && (r.inspector_id == null || r.inspector_id === v.inspector?.id)))
            ? `<button type="button" class="btn iv-wide" data-iv-reopen>${esc(t('visit.reopen'))}</button><p class="ps-note">${esc(t(isDocsVisit(d) ? 'visit.docsFin.hintOk' : 'visit.reopenHint'))}</p>` : '';
}
export const visitFinishStepHTML = (d, left) => (left
    ? `<button type="button" class="ps-r" data-iv-finish>${nodeHTML(VI.flag)}<span class="ps-tx"><b>${esc(t('visit.finish'))}</b></span>${CHEV}</button>`
    : nowStepHTML(VI.flag, `<button type="button" class="btn btn-primary iv-wide" data-iv-finish>${esc(t('visit.finish'))}</button>`));
export const visitFailRowsHTML = (d) => `${groupHeadHTML(t('visit.otherActions'))}<div class="ps-gl">
  ${d.visit.move_request?.state?.id === MOVE.waiting ? '' : `<button type="button" class="ps-r" data-iv-move>${tile('amber', VI.clock)}<span class="ps-tx"><b>${esc(t('visit.moveAsk'))}</b></span>${CHEV}</button>`}
  <button type="button" class="ps-r" data-iv-fail>${tile('rose', VI.cross)}<span class="ps-tx"><b>${esc(t('visit.fail'))}</b></span>${CHEV}</button></div>`;
const reasonsHTML = (list, name) => optionsHTML(list, name);
const bindReasons = (back, onPick) => bindOptions(back, (id) => onPick(Number(id)));
const otherFailHTML = () => `<h4 class="pfl-h">${esc(t('visit.otherActions'))}</h4>
  <div class="pfl-list"><button type="button" class="pfl-row" data-iv-to-fail><span class="pfl-ic" data-tone="slate" aria-hidden="true">⤳</span><span class="pfl-tx"><b>${esc(t('visit.fail'))}</b><small>${esc(t('visit.failHint'))}</small></span><span class="pfl-ch">${VI.arrow}</span></button></div>`;
export function openFinishSheet({ visit, missing = [], checks = [], summaryRows = [], before, onDone, onMissing, onFail, toast }) {
    const ok = !missing.length;
    const gaps = ok ? checks : missing;
    let reasonId = null;
    const html = `${sheetHead(t('visit.finish'))}
    <div class="modal-body pflow-body" data-iv-view="main">
      <div class="pfl-now" data-tone="${gaps.length ? 'amber' : 'blue'}"><small>${esc(t(gaps.length ? 'visit.notAllFilled' : 'visit.beforeHand'))}</small><b>${esc(t(!ok ? 'visit.partly' : gaps.length ? 'visit.checkItems' : 'visit.serverCheck'))}</b></div>
      ${gaps.length ? `<ul class="iv-miss">${gaps.map((m) => `<li><i aria-hidden="true">${m.ask ? '?' : '!'}</i><span>${esc(m.title)}<small>${esc(m.sub || '')}</small></span></li>`).join('')}</ul>
        <div class="iv-foot"><button type="button" class="btn btn-primary" data-modal-cancel-2>${esc(t('visit.fillIn'))}</button></div>` : ''}
      ${ok ? `${summaryRows.length ? `<h4 class="pfl-h">${esc(t('visit.goesToCod'))}</h4><ul class="pfl-chk2">${summaryRows.map((r) => `<li class="${r.ok ? 'ok' : 'no'}"><i aria-hidden="true">${r.ok ? '✓' : '!'}</i><b>${esc(r.label)}</b><span>${esc(r.value)}</span></li>`).join('')}</ul>` : ''}
        <div class="iv-slide">${sliderHTML(t('visit.slideHand'))}</div>
        <p class="iv-hint">${esc(t('visit.codAccepts'))}</p>
        ${onFail ? otherFailHTML() : ''}`
        : `<h4 class="pfl-h">${esc(t('visit.orHandAsIs'))}</h4>
        <div class="pfl-list"><button type="button" class="pfl-row" data-iv-open="partial"><span class="pfl-ic" data-tone="amber">!</span><span class="pfl-tx"><b>${esc(t('visit.handWithReason'))}</b><small>${esc(t('visit.handWithReasonHint'))}</small></span><span class="pfl-ch">${VI.arrow}</span></button></div>`}
    </div>
    <div class="modal-body pflow-body" data-iv-view="partial" hidden>
      <h4 class="pfl-h">${esc(t('visit.reason'))}</h4><div data-iv-reasons><div class="iv-wait" aria-busy="true"></div></div>
      <label class="iv-in2"><span class="sr-only">${esc(t('visit.note'))}</span><textarea rows="2" data-iv-note placeholder="${esc(t('visit.notePh'))}"></textarea></label>
      <div class="iv-foot"><button type="button" class="btn btn-primary" data-iv-partial disabled>${esc(t('visit.handPartly'))}</button></div>
    </div>`;
    sheet(html, (back, close) => {
        const run = async (body, button) => {
            if (button)
                button.disabled = true;
            try {
                await before?.();
                await visitAction(visit.id, 'finish', body);
                close();
                toast?.(t('visit.handed'), 'ok');
                onDone?.();
            }
            catch (e) {
                if (button)
                    button.disabled = false;
                if (isMissingError(e) && onMissing) {
                    close();
                    onMissing(e);
                    return;
                }
                toast?.(e.message || t('visit.actionError'), 'warn');
            }
        };
        back.querySelector('[data-modal-cancel-2]')?.addEventListener('click', () => close());
        back.querySelector('[data-iv-to-fail]')?.addEventListener('click', () => { close(); onFail(); });
        const track = back.querySelector('.pslide-track');
        if (track)
            bindSlider(track, () => run({}));
        back.querySelector('[data-iv-open="partial"]')?.addEventListener('click', () => {
            back.querySelector('[data-iv-view="main"]').hidden = true;
            back.querySelector('[data-iv-view="partial"]').hidden = false;
            reasonsFor('incomplete').then((list) => {
                const box = back.querySelector('[data-iv-reasons]');
                if (!box)
                    return;
                box.innerHTML = list.length ? reasonsHTML(list, 'inc') : `<p class="iv-hint">${esc(t('visit.noReasons'))}</p>`;
                bindReasons(back, (id) => { reasonId = id; back.querySelector('[data-iv-partial]').disabled = false; });
            });
        });
        back.querySelector('[data-iv-partial]')?.addEventListener('click', (e) => run({ incomplete: true, reason_id: reasonId, note: back.querySelector('[data-iv-note]').value.trim() }, e.currentTarget));
    });
}
export function missingFromError(error, items = []) {
    let list = [];
    try {
        list = JSON.parse(error?.description || '[]');
    }
    catch {
        list = [];
    }
    if (!Array.isArray(list))
        list = [];
    const label = (code) => fieldSets().flatMap((x) => x.sections || []).flatMap((x) => x.fields || []).find((f) => f.code === code)?.label || code;
    const nameOf = (id) => {
        const oi = items.find((x) => String(x.id) === String(id));
        return oi ? [oi.letter, oi.name].filter(Boolean).join(' · ') : '';
    };
    return [].concat(list).map((m) => ({
        title: nameOf(m.card_item_id) || m.title || t('visit.wholeCard'),
        sub: [m.fields?.length ? t('visit.notFilled', { fields: m.fields.map((f) => f.name || label(f)).join(', ') }) : '', m.no_photos ? t('visit.noPhotos') : ''].filter(Boolean).join(' · '),
    }));
}
export function openDocsFinishSheet({ d, onDone, onAttach, onFail, toast }) {
    const rows = docRows(d.requests || []);
    const waits = rows.filter(rowWaits);
    const scans = rows.filter((r) => r.answer?.document).length;
    const first = (d.requests || [])[0];
    const html = `${sheetHead(t('visit.finishDocs'))}
    <div class="modal-body pflow-body">
      ${waits.length ? `<div class="pfl-now" data-tone="amber"><small>${esc([(d.requests || []).length === 1 && first ? requestLabel(first) : '', t('visit.docsFin.left', { n: waits.length, m: rows.length })].filter(Boolean).join(' · '))}</small><b class="iv-now-t">${esc(t('visit.docsFin.ask'))}</b></div>
        <ul class="iv-miss">${waits.map((r) => `<li><i aria-hidden="true">?</i><span>${esc(rowTitle(r, d.dict))}<small>${esc(rowAsk(r, d.dict))}</small></span></li>`).join('')}</ul>
        <div class="iv-foot"><button type="button" class="btn btn-primary" data-iv-attach>${esc(t('visit.docsFin.attach'))}</button><button type="button" class="btn" data-iv-none>${esc(t('visit.docsFin.none'))}</button></div>
        <p class="iv-hint">${esc(t('visit.docsFin.hint'))}</p>`
        : `<div class="pfl-now" data-tone="green"><small>${esc(t(rows.length ? 'visit.docsFin.allAnswered' : 'visit.docsFin.noRows'))}</small><b class="iv-now-t">${esc(t('visit.docsFin.confirm'))}</b></div>
        <h4 class="pfl-h">${esc(t('visit.goesToCod'))}</h4>
        <ul class="pfl-chk2"><li class="ok"><i aria-hidden="true">✓</i><b>${esc(t('visit.docsFin.answers'))}</b><span>${esc(t('mobile.pdv.ofN', { n: rows.length, m: rows.length }))}</span></li>
          <li class="ok"><i aria-hidden="true">✓</i><b>${esc(t('visit.docsFin.scans'))}</b><span>${esc(scans ? String(scans) : '—')}</span></li>
          <li class="ok"><i aria-hidden="true">✓</i><b>${esc(t('visit.siteDocs'))}</b><span>${esc((d.scans || []).length ? String(d.scans.length) : '—')}</span></li></ul>
        <div class="iv-slide">${sliderHTML(t('visit.docsFin.slide'))}</div>
        <p class="iv-hint">${esc(t('visit.docsFin.hintOk'))}</p>
        ${otherFailHTML()}`}
    </div>`;
    sheet(html, (back, close) => {
        const run = async (send, button) => {
            if (button)
                button.disabled = true;
            try {
                await send();
                close();
                toast?.(t('visit.docsFin.done'), 'ok');
                onDone?.();
            }
            catch (e) {
                if (button)
                    button.disabled = false;
                toast?.(e.message || t('visit.actionError'), 'warn');
            }
        };
        back.querySelector('[data-iv-attach]')?.addEventListener('click', () => { close(); onAttach?.(); });
        back.querySelector('[data-iv-none]')?.addEventListener('click', (e) => run(() => finishDocsNone(d.visit.id), e.currentTarget));
        back.querySelector('[data-iv-to-fail]')?.addEventListener('click', () => { close(); onFail?.(); });
        const track = back.querySelector('.pslide-track');
        if (track)
            bindSlider(track, () => run(() => visitAction(d.visit.id, 'finish', {})));
    });
}
export function openFailSheet({ visit, onDone, toast, move = false }) {
    let reasonId = null;
    const min = addDays(isoDay(), 1);
    const html = `${sheetHead(t(move ? 'visit.moveAsk' : 'visit.fail'))}
    <div class="modal-body pflow-body">
      <h4 class="pfl-h">${esc(t('visit.reason'))}</h4><div data-iv-reasons><div class="iv-wait" aria-busy="true"></div></div>
      <label class="iv-in2"><span class="sr-only">${esc(t('visit.note'))}</span><textarea rows="2" data-iv-note placeholder="${esc(t('visit.notePh'))}"></textarea></label>
      <h4 class="pfl-h">${esc(t('visit.moveTo'))}</h4>
      ${dateFieldHTML({ calendar: true, required: move, label: t('visit.moveTo'), attrs: `data-iv-date min="${min}" ${move ? 'required' : ''}` })}
      ${move ? '' : `<p class="iv-hint">${esc(t('visit.moveHint'))}</p>`}
      <div class="iv-foot"><button type="button" class="btn btn-primary" data-iv-send disabled>${esc(t('visit.sendRegional'))}</button></div>
    </div>`;
    sheet(html, (back, close) => {
        const dateInput = back.querySelector('[data-iv-date]');
        const send = back.querySelector('[data-iv-send]');
        const validate = () => { send.disabled = !reasonId || !dateInput.validity.valid; };
        bindDayPickers(back, isoDay(), () => { send.disabled = true; });
        dateInput.addEventListener('change', validate);
        reasonsFor(move ? 'move' : 'fail').then((list) => {
            const box = back.querySelector('[data-iv-reasons]');
            if (!box)
                return;
            box.innerHTML = list.length ? reasonsHTML(list, 'fail') : `<p class="iv-hint">${esc(t('visit.noReasons'))}</p>`;
            bindReasons(back, (id) => { reasonId = id; validate(); });
        });
        back.querySelector('[data-iv-send]').onclick = async (e) => {
            if (!dateInput.validity.valid || !reasonId)
                return;
            const date = dateInput.value;
            const button = e.currentTarget;
            button.disabled = true;
            try {
                await visitAction(visit.id, move ? 'move-requests' : 'outcome', {
                    reason_id: reasonId, note: back.querySelector('[data-iv-note]').value.trim(), ...(move ? { to_date: date } : date ? { date } : {}),
                });
                close();
                toast?.(t('visit.failSent'), 'ok');
                onDone?.();
            }
            catch (err) {
                button.disabled = false;
                toast?.(err.message || t('visit.actionError'), 'warn');
            }
        };
    });
}
export function bindVisit(ctx, root, view = root.dataset.pc) {
    if (view !== 'oc' && view !== 'oi')
        return;
    const cardId = ctx.rec.id;
    const again = () => { if (root.isConnected)
        ctx.render(); };
    if (!visitsOn()) {
        if (inspections.state.on == null)
            probeInspections().then((on) => { if (on)
                again(); });
        return;
    }
    const visitId = ctx.route?.query?.visit;
    const d = visitNow(cardId, visitId);
    if (d === undefined) {
        visitData(cardId, { visitId }).then(again, again);
        return;
    }
    const refresh = () => {
        inspections.set({ visits: null });
        visitData(cardId, { fresh: true, visitId }).then(again, again);
        ctx.onVisitChange?.();
    };
    root.querySelector('[data-iv-retry]')?.addEventListener('click', refresh);
    if (!d || view !== 'oc')
        return;
    const toast = (msg, tone) => ctx.toast?.(msg, tone);
    const checkText = (on) => t(on ? 'visit.inv.checked' : 'visit.inv.unchecked');
    const inventory = root.querySelector('[data-iv-inventory]');
    if (inventory) {
        const target = inventory.querySelector('[data-iv-lines]');
        const load = async (skip) => {
            target.setAttribute('aria-busy', 'true');
            try {
                const lines = await apiGet(`/inspections/visits/${d.visit.id}/inventory?skip=${skip}`);
                target.innerHTML = lines.slice(0, 25).map(r => `<div class="ps-r ps-stack"><label><input type="checkbox" data-iv-check="${r.id}" ${r.checked ? 'checked' : ''} ${r.editable ? '' : 'disabled'}> ${r.position} · <span>${esc(checkText(r.checked))}</span></label><b>${esc(r.name || '—')}</b><small>№ ${esc(r.number || '—')} · ${esc(t('visit.inv.quantity'))} ${esc(r.quantity || '—')}</small></div>`).join('') || `<div class="ps-r">${esc(t('visit.inv.empty'))}</div>`;
                if (skip || lines.length > 25) {
                    target.insertAdjacentHTML('beforeend', `<div class="ps-r"><button class="btn" data-prev ${skip ? '' : 'disabled'}>${esc(t('insp.previous'))}</button><span>${skip + 1}–${skip + Math.min(25, lines.length)}</span><button class="btn" data-next ${lines.length > 25 ? '' : 'disabled'}>${esc(t('insp.next'))}</button></div>`);
                    target.querySelector('[data-prev]').onclick = () => load(skip - 25);
                    target.querySelector('[data-next]').onclick = () => load(skip + 25);
                    inventory.scrollIntoView({ block: 'start' });
                }
            }
            catch {
                target.innerHTML = `<button class="btn" type="button">${esc(t('visit.inv.retry'))}</button>`;
                target.querySelector('button').onclick = () => load(skip);
            }
            finally {
                target.removeAttribute('aria-busy');
            }
        };
        target.onchange = async (e) => {
            const check = e.target.closest('[data-iv-check]');
            if (!check || check.disabled)
                return;
            check.disabled = true;
            try {
                await apiPut(`/inspections/visits/${d.visit.id}/inventory/${check.dataset.ivCheck}`, check.checked);
            }
            catch {
                check.checked = !check.checked;
                toast(t('visit.inv.saveFailed'), 'warn');
            }
            finally {
                check.closest('label').querySelector('span').textContent = checkText(check.checked);
                check.disabled = false;
            }
        };
        inventory.ontoggle = () => { if (inventory.open && !target.childElementCount && !target.hasAttribute('aria-busy'))
            load(0); };
    }
    const fail = () => openFailSheet({ visit: d.visit, onDone: refresh, toast });
    const docsDone = () => { inspections.set({ docWaits: null }); refresh(); };
    root.querySelector('[data-iv-add-contact]')?.addEventListener('click', () => openContactSheet({ cardId, toast, onDone: refresh }));
    root.querySelector('[data-iv-jump="requests"]')?.addEventListener('click', () => root.querySelector('[data-iv-requests]')?.scrollIntoView?.({ block: 'start' }));
    root.querySelector('[data-iv-fail]')?.addEventListener('click', fail);
    root.querySelector('[data-iv-pin]')?.addEventListener('click', (e) => setToday(d.visit, e.currentTarget, toast, refresh));
    root.querySelector('[data-iv-move]')?.addEventListener('click', () => openFailSheet({ visit: d.visit, move: true, onDone: refresh, toast }));
    root.querySelector('[data-iv-objnote]')?.addEventListener('click', () => {
        const prev = myObjectNote(d.summary, d.visit.id);
        openFieldSheet({ code: 'object_note', label: t('visit.objNote'), type: 'text' }, prev || null, async (text) => {
            setObjectNote(d.summary, d.visit.id, text || '');
            again();
            try {
                await putObjectNote(d.visit.id, text || '');
            }
            catch (e) {
                setObjectNote(d.summary, d.visit.id, prev);
                again();
                toast(e.message || t('visit.actionError'), 'warn');
            }
        });
    });
    root.querySelectorAll('[data-iv-row]').forEach((b) => b.addEventListener('click', () => {
        const row = visitRows(d).find((r) => String(r.id) === b.dataset.ivRow);
        if (row)
            openAnswerSheet({ row, dict: d.dict, toast, onDone: docsDone });
    }));
    root.querySelector('[data-iv-scan-add]')?.addEventListener('click', () => openScanSheet({
        visit: d.visit, toast, onDone: refresh,
        items: assignedItems(d.visit, ctx.rec.oi).map((oi) => ({ id: oi.id, label: [oi.letter, oi.name].filter(Boolean).join(' · ') })).filter((x) => x.label),
    }));
    root.querySelectorAll('[data-iv-found]').forEach((b) => b.addEventListener('click', () => {
        const found = (d.found || []).find((f) => String(f.id) === b.dataset.ivFound);
        if (found)
            openFoundSheet({ visit: d.visit, photoIds: d.summary?.object?.photos_count?.ids, kind: found.kind, found, toast, onDone: refresh });
    }));
    root.querySelectorAll('[data-iv-add-found]').forEach((b) => b.addEventListener('click', () => {
        const what = b.dataset.ivAddFound;
        openFoundSheet({ visit: d.visit, photoIds: d.summary?.object?.photos_count?.ids, kind: what === 'vehicle' ? 'vehicle' : 'building', letter: what === 'letter', toast, onDone: refresh });
    }));
    root.querySelector('[data-iv-reopen]')?.addEventListener('click', async (e) => {
        const button = e.currentTarget;
        button.disabled = true;
        try {
            await visitAction(d.visit.id, 'reopen');
            refresh();
        }
        catch (err) {
            button.disabled = false;
            toast(err.message || t('visit.actionError'), 'warn');
        }
    });
    root.querySelector('[data-iv-finish]')?.addEventListener('click', async (e) => {
        if (isDocsVisit(d)) {
            openDocsFinishSheet({ d, toast, onDone: docsDone, onFail: fail, onAttach: () => root.querySelector('[data-iv-requests]')?.scrollIntoView?.({ block: 'start' }) });
            return;
        }
        const pending = photoQueue().list().filter((shot) => visitShot(d.visit, shot)).length;
        if (pending) {
            toast(t('shell.photosPending', { n: pending }), 'warn');
            return;
        }
        const button = e.currentTarget;
        button.disabled = true;
        try {
            const visit = await visitForCard(cardId, d.visit.id);
            if (!button.isConnected || visitNow(cardId, visitId) !== d)
                return;
            if (!isLive(visit)) {
                refresh();
                return;
            }
            d.visit = visit;
        }
        catch (err) {
            toast(err.message || t('visit.actionError'), 'warn');
            return;
        }
        finally {
            button.disabled = false;
        }
        const items = assignedItems(d.visit, ctx.rec.oi);
        const photos = Number(d.visit.photos_count?.total ?? d.visit.photos_count) || 0;
        const found = (d.found || []).filter((f) => f.state === 'draft' || f.state === 'submitted');
        const checks = visitChecks(d, items);
        const summaryRows = [
            ...(items.length ? [{ ok: !checks.length, label: t('visit.sumItems'), value: String(items.length) }] : []),
            { ok: photos > 0, label: t('cards.photo'), value: String(photos) },
            ...((d.scans || []).length ? [{ ok: true, label: t('visit.siteDocs'), value: String(d.scans.length) }] : []),
            ...(found.length ? [{ ok: true, label: t('visit.sumFound'), value: String(found.length) }] : []),
        ];
        const before = () => submitDrafts(d.found);
        const asks = () => waitingRows(d).map((r) => ({ ask: true, title: rowTitle(r, d.dict), sub: t('visit.docNoAnswer') }));
        if (checks.length) {
            openFinishSheet({ visit: d.visit, missing: [...checks, ...asks()], before, toast, onDone: refresh });
            return;
        }
        openFinishSheet({ visit: d.visit, checks, summaryRows, before, toast, onDone: refresh, onFail: fail,
            onMissing: (error) => openFinishSheet({ visit: d.visit, missing: [...missingFromError(error, items), ...asks()], before, toast, onDone: refresh }) });
    });
}
export const progressRowHTML = (label, n, m, attr = '') => `<button type="button" class="ps-r" ${attr}>${dotHTML(m > 0 && n >= m)}<span class="ps-tx"><b>${esc(label)}</b></span><span class="ps-v">${esc(t('mobile.pdv.ofN', { n, m }))}</span>${ringHTML(n, m, n >= m ? 'green' : 'blue')}</button>`;
export { listItems };
