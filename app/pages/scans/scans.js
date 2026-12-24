// «Сканы с осмотров» — очередь разбора (этап В, пункт В3; запись графа
// osmotr-opisey-i-skany-ustroystvo-etapov-b-v, решение пользователя
// 27.10.2026): документы, снятые осмотрщиками на месте, и ответы кадастра не
// становятся документами записи, пока их не разберёт ЦОД или регионал.
//
// Раскладка — как «К назначению» в панели регионала: перечень и панель
// выбранного рядом, без модальных окон. Данные и действия — kernel/scanQueue.js;
// страница только показывает и вызывает acceptScan / returnScan / rejectScan.
//
// Вкладка, отборы и выбранный элемент живут в адресе (?state=&src=&who=&key=),
// чтобы «Назад» из карточки объекта возвращал на тот же скан.
//
// «Мне» (решение пользователя 06.11.2026 «Сканы его осмотрщиков»): у регионала — сканы
// осмотрщиков, закреплённых за ним; у ЦОД — сканы его записей, и у ЦОД это вид по умолчанию.
// Принятый скан правится (вид, название, к чему относится), ждущий — переносится к другому
// объекту; возврат называет страницы к пересъёмке; история разбора видна в панели.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: право разбора на сервере — по роли и региону, с журналом решений.
import { esc } from '../../kernel/dom.js';
import { session } from '../../kernel/session.js';
import { go, build } from '../../kernel/router.js';
import { getType, sortedTypes } from '../../kernel/registry.js';
import { optionsFor } from '../../kernel/dicts.js';
import { toast } from '../../kernel/toast.js';
import {
  scanQueue, scanCounts, acceptScan, returnScan, rejectScan, editAccepted, moveScan, SCAN_SOURCES, SCAN_STATES, scanStateLabel, docHolderOis, isDocHolderOi } from '../../kernel/scanQueue.js';
import { oiLabel } from '../inspection/tasks.js';
import { fmtEni } from '../../kernel/fmt.js';
import { pageViewerHTML, bindPageViewer, bindPageViewerKeys } from '../../kernel/viewer/pageViewer.js';
import { persistSizes } from '../../kernel/viewState.js';
import { scheduleSave } from '../../kernel/persist.js';
import { openDocNext } from '../../kernel/inspectionTab.js';
import { chipHTML } from '../../kit/kernel/chip.js';
import { docSection, toggleDocSection } from '../../kit/kernel/docSection.js';
import { icon, docIcon } from '../../kit/kernel/docIcons.js';
import { createTable } from '../../kit/table.js';

// Площади страницы (указание пользователя 06.11.2026: «главное — сам документ… выделив большую часть
// площади под него» и «регулирование размеров площадей тоже добавляем»): ширина перечня в % и ширина
// колонки полей разбора в px — перетаскиванием разделителей, стрелками, двойной щелчок — по умолчанию.
// Запоминаются, как ширины на других страницах (kernel/viewState.js).
const SIZE0 = { list: 21, side: 380 };
const LIST_MIN = 14;
const LIST_MAX = 60;
const SIDE_MIN = 260;
const SIDE_MAX = 560;
const sizes = { ...SIZE0 };
persistSizes('scans-sizes', () => ({ ...sizes }), (s) => {
  if (Number.isFinite(s.list)) sizes.list = Math.min(LIST_MAX, Math.max(LIST_MIN, s.list));
  if (Number.isFinite(s.side)) sizes.side = Math.min(SIDE_MAX, Math.max(SIDE_MIN, s.side));
});
const splitHTML = (kind) => `<div class="dd-vsplit icq-split" role="separator" aria-orientation="vertical" tabindex="0"
  data-sc-split="${kind}" data-icq-split="${kind === 'list' ? 'left' : 'right'}" aria-label="${kind === 'list' ? 'Ширина очереди' : 'Ширина решения'}"
  aria-valuenow="${Math.round(sizes[kind])}" title="Перетащите, чтобы изменить ширину; двойной щелчок — как было"></div>`;

const SRC_LABEL = { 'осмотр': 'Осмотр', 'опись': 'Опись', 'кадастр': 'Кадастр' };
// Перечень видов документов, если справочник типа ОЦ ещё не заведён.
const DOC_TYPES_FALLBACK = ['Техпаспорт', 'ПУД', 'Гос. акт на землю', 'Акт осмотра', 'Фото', 'Прочее'];
const WHO = [['me', 'Мне'], ['all', 'Все']];
const TONE = { wait: 'amber', returned: 'rose', accepted: 'green', rejected: 'slate' };
const narrow = () => window.matchMedia('(max-width:767px)').matches;
const eniOf = (it) => (it.eni ? fmtEni(it.eni) || it.eni : '');
const SRC = [['', 'Все'], ...SCAN_SOURCES.map((s) => [s.key, s.label])];

// Дата и время — «ДД.ММ ЧЧ:ММ» по местному времени.
function fmtAt(iso) {
  const d = new Date(iso);
  if (!iso || Number.isNaN(d.getTime())) return '—';
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
const fmtFull = (iso) => {
  const d = new Date(iso);
  return !iso || Number.isNaN(d.getTime()) ? '—' : `${fmtAt(iso).slice(0, 5)}.${d.getFullYear()} ${fmtAt(iso).slice(6)}`;
};

export function mountScans(host) {
  const { scope } = host;
  let route = host.route;
  // Черновик панели выбранного: переживает перерисовку, пока выбран тот же скан.
  let draft = { key: '', docType: '', oiId: '', title: '', reason: '', pages: [] };
  // Перенос к другому объекту: строка поиска, выбранная запись и ОИ.
  let move = { key: '', q: '', pick: null, oiId: '' };
  // Черновики панели — по каждому скану: причина и выбор не теряются при переходе на соседний.
  const drafts = new Map();
  // Открытая страница скана в просмотрщике — по ключу скана.
  const viewFile = new Map();
  let err = '';
  let table = false;
  const folds = new Map();

  // --- состояние из адреса ---------------------------------------------------
  const q = () => (route && route.query) || {};
  const stateKey = () => (SCAN_STATES.some((s) => s.key === q().state) ? q().state : 'wait');
  const srcKey = () => (SCAN_SOURCES.some((s) => s.key === q().src) ? q().src : '');
  // У ЦОД по умолчанию — «Мне», у остальных — «Все».
  const whoDefault = () => (session.state.role === 'cod' ? 'me' : 'all');
  const whoKey = () => (q().who === 'me' || q().who === 'all' ? q().who : whoDefault());
  const hrefOf = (patch) => {
    const cur = { state: stateKey(), src: srcKey(), who: whoKey(), key: q().key || '', ...patch };
    const parts = [];
    if (cur.state !== 'wait') parts.push('state=' + encodeURIComponent(cur.state));
    if (cur.src) parts.push('src=' + encodeURIComponent(cur.src));
    if (cur.who !== whoDefault()) parts.push('who=' + cur.who);
    if (cur.key) parts.push('key=' + encodeURIComponent(cur.key));
    return '#/scans' + (parts.length ? '?' + parts.join('&') : '');
  };
  // Адрес меняем на месте (replace): выбор строки и отборы — не шаги истории,
  // а «Назад» должен уводить со страницы, а не перебирать выбранные строки.
  const nav = (patch) => go(hrefOf(patch), { replace: true });

  const filter = () => ({
    state: stateKey(), source: srcKey(),
    role: whoKey() === 'me' ? (session.state.role === 'rm' ? 'rm' : 'cod') : 'all', person: session.state.person,
  });
  const itemsNow = () => scanQueue(filter());

  // --- пункты ----------------------------------------------------------------
  const recOf = (it) => {
    const t = getType(it.typeId);
    return t && t.records.loadRecord ? t.records.loadRecord(it.ocId) : null;
  };
  const docTypesFor = (it) => {
    const list = (optionsFor(it.typeId, 'oc', 'docType') || DOC_TYPES_FALLBACK).slice();
    if (it.source === 'кадастр' && it.title && !list.includes(it.title)) list.unshift(it.title);
    return list;
  };
  // Вид — предложенный осмотрщиком, затем совпавший с названием; иначе не выбран — ЦОД выбирает сам
  // (находка аудита 30.10: «Принять» одним щелчком клало вид «Прочее»).
  const defaultDocType = (it, types) => (it.docType && types.includes(it.docType) ? it.docType
    : types.includes(it.title) ? it.title : '');

  // ОИ по умолчанию — только ТС или механизм; прежний выбор литеры или участка становится «Объект оценки в целом».
  function holderOf(it, oiId = it.oiId) {
    const rec = oiId ? recOf(it) : null;
    return rec && isDocHolderOi((rec.oi || []).find((o) => o.id === oiId)) ? oiId : '';
  }

  function ensureDraft(it) {
    if (draft.key === it.key) return;
    if (draft.key) drafts.set(draft.key, draft);
    if (drafts.has(it.key)) { draft = drafts.get(it.key); err = ''; return; }
    const types = docTypesFor(it);
    draft = it.doc ? { key: it.key, docType: it.doc.type, oiId: holderOf(it, it.doc.oiId), title: it.doc.name, reason: '', pages: [] }
      : { key: it.key, docType: defaultDocType(it, types), oiId: holderOf(it), title: it.title, reason: '', pages: [] };
    move = { key: it.key, q: '', pick: null, oiId: '' };
    err = '';
  }

  // --- разметка --------------------------------------------------------------
  const section = (key, label, glyph, content, closed = false, summary = '') =>
    docSection(folds, key, label, summary, content, { closedByDefault: closed, glyph });

  function toolsHTML() {
    const c = scanCounts({ role: filter().role, person: filter().person, source: srcKey() });
    return `<div class="icq-tools"><div class="tabs" role="tablist">${SCAN_STATES.map((s) =>
      `<button type="button" class="tab ${stateKey() === s.key ? 'active' : ''}" role="tab" data-sc-state="${s.key}" aria-selected="${stateKey() === s.key}">${esc(s.label)}${c[s.key] ? ` <span class="tab-n">${c[s.key]}</span>` : ''}</button>`).join('')}</div>
      <div class="icq-filters"><div class="icq-scope" role="group" aria-label="Чьи">${WHO.map(([k, t]) =>
      `<button type="button" class="btn btn-sm" data-sc-who="${k}" aria-pressed="${whoKey() === k}">${t}</button>`).join('')}</div>
        <select class="select icq-filter" data-sc-src aria-label="Источник">${SRC.map(([k, t]) =>
      `<option value="${esc(k)}" ${srcKey() === k ? 'selected' : ''}>Источник: ${esc(k ? t : 'все')}</option>`).join('')}</select>
        <button type="button" class="btn btn-ghost icq-mode" data-sc-mode>${icon(table ? 'files' : 'meta', 16)}${table ? 'Разбор' : 'Таблица'}</button></div></div>`;
  }

  const placeOf = (it) => (it.inv ? [it.inv.invTitle, it.inv.item].filter(Boolean).join(' · ') : it.place || '');
  function stepsHTML(items, it) {
    const at = items.indexOf(it);
    return `<div class="icq-steps">${[[-1, 'Предыдущий скан', at <= 0, 'left'], [1, 'Следующий скан', at >= items.length - 1, 'right']].map(([d, title, off, i]) =>
      `<button type="button" class="icq-step" data-sc-step="${d}" aria-label="${title}" title="${title}" ${off ? 'disabled' : ''}>${icon(i, 16)}</button>`).join('')}</div>`;
  }
  function queueHTML(items, it) {
    return `<section class="icq-list"><div class="icq-queue-h">${icon('files', 18)}<b>Очередь</b><span class="icq-count">${items.length}</span>${stepsHTML(items, it)}</div>
      <div class="icq-tickets">${items.map((x) => `<button type="button" class="icq-ticket" data-sc-row="${esc(x.key)}" aria-pressed="${x === it}">
        <span class="icq-meta"><span class="icq-origin ${x.source === 'кадастр' ? '' : 'site'}">${esc(SRC_LABEL[x.source])}</span><small>${esc(fmtFull(x.at))}</small></span>
        <span class="icq-ticket-name"><span class="icq-file-icon">${icon(docIcon(x.title), 18)}</span><b title="${esc(x.title)}">${esc(x.title)}</b></span>
        ${placeOf(x) ? `<span class="icq-address" title="${esc(placeOf(x))}">${esc(placeOf(x))}</span>` : ''}
        <span class="icq-by">${icon('user', 14)}<span class="icq-ell">${esc(x.by || '—')}</span></span></button>`).join('')}</div></section>`;
  }

  // Страницы скана — просмотрщиком ядра (масштаб, поворот, во весь экран, листание): решать «смазано,
  // не видна печать» по миниатюре нельзя (находка аудита 30.10). Страница скана — файл просмотрщика.
  const kindOf = (t) => ((t || '').startsWith('image/') ? 'image' : t === 'application/pdf' ? 'pdf' : 'other');
  // Скан — один документ: страницы-картинки — листами одного файла, PDF — сам файл.
  const viewDoc = (it) => {
    const pages = it.pages.filter((p) => p && p.dataUrl);
    if (!pages.length) return { id: 'scan:' + it.key, type: it.title, files: [] };
    const first = pages[0];
    const file = { id: it.key + '#f', name: it.title, type: first.type || '', mime: first.type || '', kind: kindOf(first.type), dataUrl: first.dataUrl, size: first.size || 0 };
    if (pages.length > 1) file.scanPages = pages.map((p) => ({ name: p.name, type: p.type || '', dataUrl: p.dataUrl }));
    return { id: 'scan:' + it.key, type: it.title, files: [file] };
  };
  function viewerHTML(it) {
    if (!it.pages.length) return '<div class="icq-pick muted">В скане нет страниц.</div>';
    const doc = viewDoc(it);
    if (!doc.files.length) return '<div class="icq-pick muted">Файлы страниц недоступны — они не сохранились после перезагрузки.</div>';
    // Миниатюры — если страниц больше одной (пользователь 06.11.2026).
    return pageViewerHTML(doc, { activeFileId: viewFile.get(it.key), rail: true });
  }

  function infoHTML(it, rec) {
    const oi = it.oiId && rec ? (rec.oi || []).find((o) => o.id === it.oiId) : null;
    const rows = [
      ...(it.inv ? [['Опись', esc(it.inv.invTitle)], [(it.inv.itemIds || []).length > 1 ? 'Позиции описи' : 'Позиция описи', esc(it.inv.item)]]
        : [['Объект оценки', `<a href="${esc(build({ typeId: it.typeId, ocId: it.ocId }))}">${esc(it.place || 'Карточка объекта')}</a>`],
          ['ЕНИ', `<span class="mono">${esc(eniOf(it) || '—')}</span>`]]),
      ['Объект имущества', oi ? esc(oiLabel(oi)) : ''], ['Источник', esc(SRC_LABEL[it.source])], ['Запрос', esc(it.request || '')],
      ['Прислал', esc([it.by, fmtFull(it.at)].filter(Boolean).join(' · '))],
      ['Дата сканирования', it.scanDate ? esc(it.scanDate.split('-').reverse().join('.')) : ''], ['Ответ', esc(it.answer || '')],
      ...(it.state === 'wait' ? [] : [[scanStateLabel(it.state), esc([it.decidedBy, fmtFull(it.decidedAt)].filter(Boolean).join(' · '))], ['Причина', it.reason ? `«${esc(it.reason)}»` : '']]),
    ];
    return section('scan', 'Документ', 'file', `<h3>${esc(it.title)}</h3><dl class="icq-kv">${rows.filter(([, v]) => v).map(([k, v]) => `<dt>${esc(k)}</dt><dd>${v}</dd>`).join('')}</dl>`, false, it.title);
  }

  // История разбора: возвраты (с названными страницами), отклонения, правки, переносы.
  const HIST_KIND = { returned: 'Возвращено', rejected: 'Отклонено', edited: 'Исправлено', moved: 'Перенесено' };
  function historyHTML(it) {
    const list = it.returns || [];
    if (!list.length) return '';
    return section('history', 'История разбора', 'meta', `<ol class="icq-events">${list.slice().reverse().map((h) => `<li><b>${esc(HIST_KIND[h.kind] || h.kind)}</b>${h.reason ? ` · «${esc(h.reason)}»` : ''}${(h.pages || []).length ? ` · стр. ${esc(h.pages.join(', '))}` : ''}
      <small>${esc([h.by, fmtFull(h.at)].filter(Boolean).join(' · '))}</small></li>`).join('')}</ol>`, it.state === 'wait', list.length);
  }

  function formHTML(it, rec, fix = false) {
    ensureDraft(it);
    const types = docTypesFor(it);
    if (draft.docType && !types.includes(draft.docType)) types.unshift(draft.docType);
    // Из ОИ — только ТС и механизмы: документ недвижимости — у ОЦ (kernel/scanQueue.js, docHolderOis).
    const ois = docHolderOis(rec);
    return `<div class="ict-review"><div class="ict-grid"><b class="full">${fix ? 'Исправить принятое' : 'Принять как'}</b>
      <label><span>Вид документа</span><select class="select" data-sc-f-type><option value="">— выберите вид —</option>${types.map((t) => `<option ${draft.docType === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select></label>
      <label><span>К чему относится</span>${it.inv ? `<input class="input" value="${esc(it.inv.item)}" readonly>` : `<select class="select" data-sc-f-oi><option value="">Объект оценки в целом</option>
        ${ois.map((o) => `<option value="${esc(o.id)}" ${draft.oiId === o.id ? 'selected' : ''}>${esc(oiLabel(o))}</option>`).join('')}</select>`}</label>
      <label class="full"><span>Название</span><textarea class="textarea" rows="2" data-sc-f-title>${esc(draft.title)}</textarea></label>
      <p class="ict-hint ict-hint-tight full">Название дал осмотрщик — поправьте при приёмке.</p>
      <p class="ict-hint full sc-err" data-sc-err ${err ? '' : 'hidden'}>${esc(err)}</p>
      <div class="ict-acts full">${fix ? '<button type="button" class="btn btn-primary btn-sm" data-sc-edit>Сохранить правку</button>' : '<button type="button" class="btn btn-ok btn-sm" data-sc-accept>Принять</button>'}
        <button type="button" class="btn btn-ghost btn-sm" data-sc-cancel>Отмена</button></div></div></div>`;
  }

  function reworkHTML(it) {
    const empty = !draft.reason.trim();
    return `<div class="ict-review"><div class="ict-grid ict-rework">
      ${it.pages.length > 1 && it.source !== 'кадастр' ? `<label class="full"><span>Страницы к пересъёмке</span></label><div class="icq-pages full" role="group" aria-label="Страницы к пересъёмке">
        ${it.pages.map((p, i) => `<button type="button" class="btn btn-sm" data-sc-retake-page="${i + 1}" aria-pressed="${draft.pages.includes(i + 1)}">${i + 1}</button>`).join('')}</div>
        <p class="ict-hint ict-hint-tight full">Не отмечены — переснять весь документ.</p>` : ''}
      <label class="full"><span>Причина</span><textarea class="textarea" rows="2" data-sc-f-reason placeholder="Например: страница смазана, не видна печать">${esc(draft.reason)}</textarea></label>
      <p class="ict-hint ict-hint-tight full" data-sc-need ${empty ? '' : 'hidden'}>Чтобы вернуть или отклонить, укажите причину.</p>
      <div class="ict-acts full"><button type="button" class="btn btn-ghost btn-sm" data-ic-rv="return" data-sc-return ${empty ? 'disabled' : ''}>Вернуть на пересъёмку</button>
        <button type="button" class="btn btn-danger btn-sm" data-ic-rv="reject" data-sc-reject ${empty ? 'disabled' : ''}>Отклонить</button></div></div></div>`;
  }

  // Перенос к другому объекту: поиск по ЕНИ или адресу, выбор записи и ОИ.
  function findRecs(text) {
    const s = text.trim().toLowerCase();
    if (s.length < 2) return [];
    const out = [];
    for (const t of sortedTypes()) {
      if (!t.records.queryRecords) continue;
      out.push(...t.records.queryRecords({ filter: { q: s }, offset: 0, limit: 6 }).rows.map((r) => ({ ...r, typeId: t.manifest.id })));
      if (out.length >= 6) break;
    }
    return out.slice(0, 6);
  }
  function moveHitsHTML(it) {
    if (move.q.trim().length < 2) return '<p class="ict-hint ict-hint-tight">Наберите ЕНИ или часть адреса — от двух знаков.</p>';
    const hits = findRecs(move.q).filter((r) => !(r.typeId === it.typeId && r.id === it.ocId));
    if (!hits.length) return '<p class="ict-hint ict-hint-tight">Не найдено. Проверьте ЕНИ или наберите улицу без номера дома.</p>';
    return `<div class="ict-pick icq-mv-list">${hits.map((r) => {
      const k = r.typeId + '|' + r.id;
      return `<label class="${move.pick === k ? 'on' : ''}"><input type="radio" name="sc-mv" data-sc-move-pick="${esc(k)}" ${move.pick === k ? 'checked' : ''}>
        <span class="icq-mv-hit">${esc(r.title || r.address || r.id)} <small class="mono">${esc(r.eni || '')}</small></span></label>`;
    }).join('')}</div>`;
  }
  function moveHTML(it) {
    const [ty, oc] = move.pick ? move.pick.split('|') : ['', ''];
    const prec = move.pick ? (getType(ty) || { records: { loadRecord: () => null } }).records.loadRecord(oc) : null;
    return `<div class="ict-compose icq-mv"><p class="ict-hint ict-hint-tight">Скан снят не у того объекта — найдите нужный.</p>
      <label class="full"><span>ЕНИ или адрес</span><input class="input" data-sc-move-q value="${esc(move.q)}" autocomplete="off" placeholder="Например: 1-01-01 или Чуй"></label>
      <div class="icq-mv-body"><div data-sc-move-hits>${moveHitsHTML(it)}</div>
      ${prec ? `<label><span>К чему относится</span><select class="select" data-sc-move-oi><option value="">Объект оценки в целом</option>
        ${docHolderOis(prec).map((o) => `<option value="${esc(o.id)}" ${move.oiId === o.id ? 'selected' : ''}>${esc(oiLabel(o))}</option>`).join('')}</select></label>` : ''}
      <div class="ict-acts"><span class="ict-grow"></span><button type="button" class="btn btn-ghost btn-sm" data-sc-move-go ${prec ? '' : 'disabled'}>Перенести</button></div></div></div>`;
  }

  function sideHTML(it, items) {
    const rec = recOf(it);
    const wait = it.state === 'wait';
    const docOi = it.doc && it.doc.oiId;
    const open = it.state === 'accepted' && it.docId && !it.inv
      ? `<div class="ict-acts"><a class="btn btn-ghost btn-sm" data-sc-open-doc href="${esc(build({ typeId: it.typeId, ocId: it.ocId, rest: docOi ? ['oi', docOi] : [] }))}">Открыть карточку</a></div>` : '';
    return `<div class="icq-side-h">${chipHTML(scanStateLabel(it.state), { tone: TONE[it.state], dot: true })}<span class="muted">${items.indexOf(it) + 1} из ${items.length}</span></div>
      ${infoHTML(it, rec)}${wait ? section('decision', 'Решение ЦОД', 'act', formHTML(it, rec)) + section('return', 'Возврат и отклонение', 'back', reworkHTML(it), !draft.reason) : ''}
      ${open ? section('decision', 'Решение ЦОД', 'act', formHTML(it, rec, true) + open) : ''}
      ${wait && it.source === 'осмотр' ? section('move', 'Перенести к другому объекту', 'link', moveHTML(it), !move.q) : ''}${historyHTML(it)}`;
  }

  // Пустое «Мне» — сколько их у всех и переход на «Все».
  function emptyMine() {
    if (whoKey() !== 'me') return '';
    const n = scanQueue({ ...filter(), role: 'all' }).length;
    return n ? `<span class="muted">${whoDefault() === 'me' ? 'Среди ваших' : 'У вас'} их нет; у всех — ${n}. <button type="button" class="btn btn-ghost btn-sm" data-sc-who="all">Показать все</button></span>` : '';
  }

  // --- отрисовка -------------------------------------------------------------
  const TABLE = [
    { key: 'title', label: 'Документ', width: 260, filter: 'text' }, { key: 'object', label: 'Объект', width: 280, filter: 'text' },
    { key: 'source', label: 'Источник', width: 130, filter: 'list', html: (r) => chipHTML(r.source, { tone: { Осмотр: 'slate', Опись: 'teal' }[r.source] || 'blue' }) },
    { key: 'by', label: 'Прислал', width: 180, filter: 'list' }, { key: 'at', label: 'Получено', width: 150 },
    { key: 'pages', label: 'Страниц', width: 100, num: true, filter: 'number' },
    { key: 'state', label: 'Состояние', width: 150, html: (r) => chipHTML(r.state, { tone: TONE[r.it.state], dot: true }) },
  ];

  function render() {
    const items = itemsNow();
    const urlKey = q().key || '';
    const hasUrl = items.some((x) => x.key === urlKey);
    const it = items.find((x) => x.key === urlKey) || items[0] || null;
    host.setCrumbs([{ label: 'Главная', to: '#/' }, { label: 'Сканы с осмотров', current: true }]);
    const keep = ['.icq-tickets', '.icq-side'].map((s) => [s, scope.$(s) ? scope.$(s).scrollTop : 0]);
    const keepKey = scope.$('.icq-view') ? scope.$('.icq-view').dataset.scKey : '';
    const phone = narrow();
    const detail = phone && hasUrl;
    const view = it && !table && (!phone || detail);
    const none = `<section class="icq-list"><div class="icq-empty"><b>${stateKey() === 'wait' ? 'Сканов, ждущих разбора, нет' : `Сканов в состоянии «${esc(scanStateLabel(stateKey()))}» нет`}</b>${emptyMine()}</div></section>`;
    scope.setHTML(`<div class="reg icq-screen" style="--icq-left:${sizes.list}%;--icq-right:${sizes.side}px"><h2 class="sr-only">Сканы с осмотров</h2>
      ${detail ? `<div class="icq-navigation"><button type="button" class="btn btn-ghost" data-sc-back>${icon('left', 16)}Очередь</button>${stepsHTML(items, it)}</div>` : toolsHTML()}
      <div class="icq-main ${!view || phone ? 'wide' : ''}">${!items.length ? none : table ? '<div data-sc-table></div>' : detail ? '' : queueHTML(items, it)}
        ${view ? `${phone ? '' : splitHTML('list')}<section class="icq-view dd-main sc-view" data-sc-key="${esc(it.key)}">${viewerHTML(it)}</section>${phone ? '' : splitHTML('side')}
        <aside class="icq-side dd-side">${sideHTML(it, items)}</aside>` : ''}</div></div>`);
    if (table && items.length) {
      createTable(scope.$('[data-sc-table]'), {
        id: 'scans', page: true, title: 'Сканы', cols: TABLE, word: ['скан', 'скана', 'сканов'],
        rows: items.map((x) => ({ it: x, title: x.title, object: [placeOf(x), eniOf(x)].filter(Boolean).join(' · '), source: SRC_LABEL[x.source], by: x.by || '—', at: fmtFull(x.at), pages: x.pages.length, state: scanStateLabel(x.state) })),
        onRow: (r) => { table = false; nav({ key: r.it.key }); render(); },
      });
    }
    keep.forEach(([s, y]) => { const el = scope.$(s); if (el && ((it && keepKey === it.key) || s === '.icq-tickets')) el.scrollTop = y; });
    scope.$('[data-sc-row][aria-pressed=true]')?.scrollIntoView?.({ block: 'nearest' });
    if (view) {
      const doc = viewDoc(it);
      if (doc.files.length) bindPageViewer(scope, doc, { within: '.sc-view', rail: true, onChange: (id) => { if (id) viewFile.set(it.key, id); render(); } });
    }
  }

  // Следующий по списку после разобранного: на то же место, а если разобранный
  // был последним — на предыдущий (практика очередей проверки, auto-advance).
  function afterAction(prevIdx) {
    const items = itemsNow();
    const next = items[Math.min(prevIdx, items.length - 1)];
    draft = { key: '', docType: '', oiId: '', title: '', reason: '', pages: [] };
    nav({ key: next ? next.key : '' });
  }

  function act(kind) {
    const items = itemsNow();
    const urlKey = q().key || '';
    const idx = Math.max(0, items.findIndex((x) => x.key === urlKey));
    const it = items[idx];
    if (!it) return;
    try {
      if (kind === 'accept') {
        if (!draft.docType && !it.inv) throw new Error('Выберите вид документа');
        acceptScan(it.key, { docType: draft.docType, oiId: draft.oiId, title: draft.title });
        toast('Принято, документ у объекта', 'ok');
      } else if (kind === 'edit') {
        editAccepted(it.key, { docType: draft.docType, oiId: draft.oiId, title: draft.title });
        toast('Правка сохранена', 'ok');
        err = '';
        render();
        return;
      } else if (kind === 'move') {
        const [ty, oc] = move.pick.split('|');
        const nk = moveScan(it.key, { typeId: ty, ocId: oc, oiId: move.oiId });
        toast('Скан перенесён к другому объекту', 'ok');
        err = '';
        draft = { key: '', docType: '', oiId: '', title: '', reason: '', pages: [] };
        nav({ key: nk });
        return;
      } else if (kind === 'return') {
        returnScan(it.key, draft.reason, { pages: draft.pages });
        toast('Возвращено осмотрщику', 'ok');
      } else {
        rejectScan(it.key, draft.reason);
        toast('Отклонено', 'ok');
      }
    } catch (e) {
      err = e.message || 'Не удалось выполнить';
      const box = scope.$('[data-sc-err]');
      if (box) { box.textContent = err; box.hidden = false; }
      return;
    }
    err = '';
    afterAction(idx);
  }

  // --- события ---------------------------------------------------------------
  scope.on('click', '[data-sc-state]', (e, b) => nav({ state: b.dataset.scState, key: '' }));
  scope.on('change', '[data-sc-src]', (e, el) => nav({ src: el.value, key: '' }));
  scope.on('click', '[data-sc-mode]', () => { table = !table; render(); });
  scope.on('click', '[data-dd-toggle]', (e, b) => toggleDocSection(b, folds));
  scope.on('click', '[data-sc-cancel]', () => { drafts.delete(draft.key); draft = { key: '', docType: '', oiId: '', title: '', reason: '', pages: [] }; err = ''; render(); });
  scope.on('click', '[data-sc-who]', (e, b) => nav({ who: b.dataset.scWho, key: '' }));
  scope.on('click', '[data-sc-row]', (e, tr) => { if (!e.target.closest('a')) nav({ key: tr.dataset.scRow }); });
  scope.on('click', '[data-sc-back]', () => nav({ key: '' }));
  scope.on('click', '[data-sc-step]', (e, b) => {
    const items = itemsNow();
    const at = items.findIndex((x) => x.key === (q().key || ''));
    const next = items[Math.max(0, Math.min(items.length - 1, (at < 0 ? 0 : at) + Number(b.dataset.scStep)))];
    if (next) nav({ key: next.key });
  });
  scope.on('click', '[data-sc-accept]', () => act('accept'));
  scope.on('click', '[data-sc-edit]', () => act('edit'));
  // «Открыть …» у принятого — карточка откроется сразу на этом документе.
  scope.on('click', '[data-sc-open-doc]', () => {
    const it = itemsNow().find((x) => x.key === (q().key || ''));
    if (it && it.docId) openDocNext((it.doc && it.doc.oiId) || 'oc', it.docId);
  });
  scope.on('click', '[data-sc-move-go]', () => { if (move.pick) act('move'); });
  scope.on('click', '[data-sc-retake-page]', (e, b) => {
    const n = Number(b.dataset.scRetakePage);
    draft.pages = draft.pages.includes(n) ? draft.pages.filter((x) => x !== n) : [...draft.pages, n].sort((x, y) => x - y);
    render();
  });
  // Поиск переноса: подсказки по мере ввода, без перерисовки панели — поле не теряет фокус.
  scope.on('input', '[data-sc-move-q]', (e, el) => {
    move.q = el.value;
    const it = itemsNow().find((x) => x.key === (q().key || '')) || itemsNow()[0];
    const box = scope.$('[data-sc-move-hits]');
    if (box && it) box.innerHTML = moveHitsHTML(it);
  });
  scope.on('change', '[data-sc-move-pick]', (e, b) => { move.pick = b.dataset.scMovePick; move.oiId = ''; render(); });
  scope.on('change', '[data-sc-move-oi]', (e, el) => { move.oiId = el.value; });
  scope.on('click', '[data-sc-return]', (e, b) => { if (!b.disabled) act('return'); });
  scope.on('click', '[data-sc-reject]', (e, b) => { if (!b.disabled) act('reject'); });
  scope.on('change', '[data-sc-f-type]', (e, el) => { draft.docType = el.value; });
  scope.on('change', '[data-sc-f-oi]', (e, el) => { draft.oiId = el.value; });
  scope.on('input', '[data-sc-f-title]', (e, el) => { draft.title = el.value; });
  // Причина: кнопки включаются на лету, без перерисовки — иначе поле теряет фокус.
  scope.on('input', '[data-sc-f-reason]', (e, el) => {
    draft.reason = el.value;
    const empty = !draft.reason.trim();
    scope.$('[data-sc-return]').disabled = empty;
    scope.$('[data-sc-reject]').disabled = empty;
    scope.$('[data-sc-need]').hidden = !empty;
  });
  // ↑↓ — соседняя строка перечня, если фокус не в поле ввода.
  scope.onDocument('keydown', (e) => {
    if ((e.key !== 'ArrowDown' && e.key !== 'ArrowUp') || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.target.closest && e.target.closest('input, select, textarea, [contenteditable], .dd')) return;
    const items = itemsNow();
    if (!items.length) return;
    const urlKey = q().key || '';
    const at = items.findIndex((x) => x.key === urlKey);
    const next = items[Math.max(0, Math.min(items.length - 1, (at < 0 ? 0 : at) + (e.key === 'ArrowDown' ? 1 : -1)))];
    if (next && next.key !== urlKey) { e.preventDefault(); nav({ key: next.key }); }
  });
  bindPageViewerKeys(scope);
  // Разделители площадей: перетаскивание (pointer), стрелки — шаг, Home — как было, двойной щелчок — как было.
  const applySizes = () => {
    const el = scope.$('.icq-screen');
    if (el) { el.style.setProperty('--icq-left', sizes.list + '%'); el.style.setProperty('--icq-right', sizes.side + 'px'); }
    scope.$$('[data-sc-split]').forEach((x) => x.setAttribute('aria-valuenow', String(Math.round(sizes[x.dataset.scSplit]))));
  };
  const setSize = (kind, v) => {
    if (kind === 'list') sizes.list = Math.min(LIST_MAX, Math.max(LIST_MIN, v));
    else sizes.side = Math.min(SIDE_MAX, Math.max(SIDE_MIN, v));
    applySizes();
  };
  scope.on('pointerdown', '[data-sc-split]', (e, el) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const kind = el.dataset.scSplit;
    const box = scope.$('.icq-main').getBoundingClientRect();
    el.classList.add('on');
    el.setPointerCapture(e.pointerId);
    const move = (ev) => setSize(kind, kind === 'list' ? ((ev.clientX - box.left) / box.width) * 100 : box.right - ev.clientX);
    const up = () => {
      el.classList.remove('on');
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      scheduleSave();
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  });
  scope.on('keydown', '[data-sc-split]', (e, el) => {
    const kind = el.dataset.scSplit;
    const step = kind === 'list' ? 2 : 20;
    // Разделитель полей — у правого края: стрелка влево расширяет поля, вправо — сужает.
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (dir) { e.preventDefault(); setSize(kind, kind === 'list' ? sizes.list + dir * step : sizes.side - dir * step); scheduleSave(); }
    if (e.key === 'Home') { e.preventDefault(); setSize(kind, SIZE0[kind]); scheduleSave(); }
  });
  scope.on('dblclick', '[data-sc-split]', (e, el) => { setSize(el.dataset.scSplit, SIZE0[el.dataset.scSplit]); scheduleSave(); });
  const off = session.subscribe(() => { if (scope.root.isConnected) render(); });

  render();
  return {
    onRoute(next) { route = next; render(); },
    destroy() { off(); },
  };
}
