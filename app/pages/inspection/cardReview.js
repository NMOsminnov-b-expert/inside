// Приёмка осмотра в карточке ОЦ (пользователь 14.12.2026; запись графа
// tz-osmotrschik-i-priemka-prioritet-poziciy-opisi-snimok-iz-spiska-1-in).
//
// Отдельный экран приёмки (вкладка «Результаты осмотра») у недвижимости и ТС убран: «В карточку добавь закладку
// заметки с осмотров (как с заметками). Туда комментарии и значения как раз выйдет убрать. Тогда и экран уже не нужен
// будет. И история осмотров будет тоже». У механизмов вкладка остаётся («Позиции описи не убираем. Там приемка
// остается такой же»).
//
// Что здесь:
//  - подсветка полей карточки, пришедших с осмотра: щелчок по полю — окно у поля «принять / отклонить», принятое
//    можно отменить (значение карточки до принятия помнится — kernel/inspectionResults.js, setFieldDecision);
//    отклонённое оставляет значение карточки («Вариант А»), предложенное осмотром не теряется;
//  - закладка ящика «С осмотров»: по объекту в целом и по каждому ОИ — значения с решениями, комментарии, голосовые,
//    снимки; выявленное на месте (в состав или отклонить); история осмотров;
//  - кнопки шапки: «Удостоверить после осмотра» — «принять все по сути… принимается все кроме отклоненного», статус
//    «Удостоверен после осмотра»; «Вернуть на доосмотр» — «По ОИ и целиком», с причиной (статус — «Направлен на осмотр»).
//
// Логика приёмки — та же, что во вкладке (pages/inspection/results.js): строки ОИ, сверка, проверки «Принять осмотр»,
// разбор выявленного. Регистрируется в ядре (kernel/inspectionTab.js, setCardReview): модули карточек сюда не ходят.
import { esc } from '../../kernel/dom.js';
import { ensureStyle } from '../../kernel/css.js';
import { openDrawerTab } from '../../shell/shell.js';
import { openAnchorPop, closeAnchorPop } from '../../kernel/anchorPop.js';
import { toast } from '../../kernel/toast.js';
import { getType } from '../../kernel/registry.js';
import { peekResults, setReview, setPersonReview, setPick, fieldDecisionsOf, setFieldDecision } from '../../kernel/inspectionResults.js';
import { returnOis, logEvent, changed, eventsOf, AFTER_STATUS } from '../../kernel/inspections.js';
import { setCardReview, REVIEW_TAB_KEY } from '../../kernel/inspectionTab.js';
import { scheduleSave } from '../../kernel/persist.js';
import { localIso } from '../../kernel/fmt.js';
import { session } from '../../kernel/session.js';
import { STATUS_MAIN } from '../../kernel/status/flow.js';
import { earlyOf, EARLY_FROM } from '../../kernel/earlyInspection.js';
import { completeRichDemo } from '../../kernel/inspectionsDemo.js';
import { assignsOf, itemsOf, toAccept, scansHolding, isEmptyOi, stepOi, OI_DONE, OI_FILLED, confirmFound, decideFound, acceptAll, voicesHTML, shown, norm, OBJ, compareSections } from './results.js';
import { ownOis } from './tasks.js';
import { EVENT_LABELS } from '../inspections/model.js';

ensureStyle('./app/pages/inspection/cardReview.css');

const dt = (iso) => (iso ? new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
const ddmm = (iso) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '');
const recOf = (typeId, ocId) => { const t = getType(typeId); return t ? t.records.loadRecord(ocId) : null; };
const redraw = () => window.dispatchEvent(new CustomEvent('inside:redraw'));

// Состояние закладки по объекту: раскрытые разделы, открытый снимок, форма отклонения выявленного.
const views = new Map();
const viewOf = (key) => {
  if (!views.has(key)) views.set(key, { open: new Set(), big: '', rejecting: '', reason: '' });
  return views.get(key);
};

// --- значения: состояние поля ---------------------------------------------------------------------------------------
// Куда пишется значение: ОИ, у механизмов-ОЦ — сама запись (как applyToCard вкладки).
const targetOf = (rec, oi) => (oi.ocSelf && oi.card === 'mech' ? rec.mech : oi);
const getPath = (o, path) => path.split('.').reduce((x, k) => (x && typeof x === 'object' ? x[k] : undefined), o);
function setPath(o, path, val) {
  const keys = path.split('.');
  const last = keys.pop();
  const box = keys.reduce((x, k) => (x[k] = x[k] && typeof x[k] === 'object' ? x[k] : {}), o);
  if (val === undefined) delete box[last];
  else box[last] = val;
}
const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

// Строки значений ОИ с решениями. state: new — ждёт решения (расходится с карточкой); accepted / rejected — решение
// ЦОД; same — совпадает с карточкой; info — в карточке такого поля нет (комментарий осмотрщика, общее состояние):
// только просмотр. Решение по значению, которое осмотрщик потом поменял (после доосмотра), не действует.
function rowsOf(typeId, rec, x) {
  const dec = fieldDecisionsOf(typeId, rec.id, x.id);
  return x.cmp.map((row) => {
    const d = row.path && dec[row.path];
    const live = d && norm(shown(d.value)) === norm(row.insp) ? d : null;
    const state = !row.path ? 'info' : live ? live.state : norm(row.insp) === norm(row.card) ? 'same' : 'new';
    return { ...row, state, dec: live };
  });
}

// Строки приёмки объекта (results.js, itemsOf) с решениями по полям.
function modelOf(typeId, rec) {
  const r = peekResults(typeId, rec.id);
  // Демо объекта среза: значения и снимки по ОИ дописываются, когда карточка собрана (как было во вкладке).
  if (completeRichDemo(r, rec)) scheduleSave();
  const items = itemsOf(typeId, rec, r, assignsOf(typeId, rec.id));
  items.forEach((x) => { if (x.kind === 'oi') x.rows = rowsOf(typeId, rec, x); });
  return items;
}
const pendingOf = (items) => items.reduce((n, x) => n + (x.rows ? x.rows.filter((r) => r.state === 'new').length : 0), 0)
  + items.filter((x) => x.kind === 'found' && !x.decision).length;

// --- действия по полю -----------------------------------------------------------------------------------------------
function touch(typeId, rec) {
  rec.updatedAt = localIso();
  scheduleSave();
  changed();
}
function acceptField(typeId, rec, x, row) {
  const t = targetOf(rec, x.oi);
  const prev = clone(getPath(t, row.path));
  setPath(t, row.path, Array.isArray(prev) || row.multi ? row.insp.split(/,\s*/).filter(Boolean) : row.insp);
  setFieldDecision(typeId, rec.id, x.id, row.path, { state: 'accepted', value: row.insp, prev, by: session.state.person || '' });
  logEvent('field-accepted', null, { typeId, ocId: rec.id, oiId: x.id, text: `${row.label}: ${row.card || '—'} → ${row.insp}` });
  touch(typeId, rec);
}
function rejectField(typeId, rec, x, row) {
  setFieldDecision(typeId, rec.id, x.id, row.path, { state: 'rejected', value: row.insp, by: session.state.person || '' });
  logEvent('field-rejected', null, { typeId, ocId: rec.id, oiId: x.id, text: `${row.label}: ${row.insp} (в карточке — ${row.card || '—'})` });
  touch(typeId, rec);
}
// Отмена: принятое — вернуть значение карточки до принятия; отклонённое — снова ждёт решения.
function undoField(typeId, rec, x, row) {
  if (row.state === 'accepted') setPath(targetOf(rec, x.oi), row.path, clone(row.dec.prev));
  setFieldDecision(typeId, rec.id, x.id, row.path, null);
  logEvent('field-undone', null, { typeId, ocId: rec.id, oiId: x.id, text: `${row.label}: ${row.state === 'accepted' ? `снова ${shown(row.dec.prev) || '—'}` : 'отклонение снято'}` });
  touch(typeId, rec);
}

// --- приёмка ОИ и объекта -------------------------------------------------------------------------------------------
// Что мешает принять ОИ — словами; пусто — можно.
function oiBlock(x) {
  if (x.stage.key === 'accepted') return '';
  if (x.stage.key === 'none') return 'осмотр не назначен';
  if (x.stage.key === 'returned') return 'на доосмотре';
  if (!x.done) return 'осмотр ещё идёт';
  // Совместный осмотр: пуст, только если никто из осмотрщиков ничего не внёс (разные значения — ещё не в сводке).
  if (x.team ? !x.team.some((t) => t.has) : isEmptyOi(x)) return 'нет ни снимков, ни значений — только вернуть на доосмотр';
  const left = (x.conflicts || []).filter((y) => !y.pick).length;
  if (left) return `разные значения у осмотрщиков — выберите (${left})`;
  return '';
}
// Принять ОИ: значения, ждущие решения, — в карточку; отклонённые остаются отклонёнными.
function acceptOi(typeId, rec, x) {
  x.rows.filter((r) => r.state === 'new').forEach((r) => acceptField(typeId, rec, x, r));
  if (x.team) x.team.filter((t) => t.has && !t.ok).forEach((t) => setPersonReview(typeId, rec.id, x.id, t.person, { state: 'accepted', by: session.state.person }));
  setReview(typeId, rec.id, x.id, { state: 'accepted', by: session.state.person });
  stepOi(x.oi, OI_DONE);
  logEvent('accepted', null, { typeId, ocId: rec.id, oiId: x.id, text: x.label });
  touch(typeId, rec);
}

// «Удостоверить после осмотра»: всё, что мешает, — одним сообщением до каких-либо записей; затем принимаются ОИ,
// ждущие приёмки, и осмотр целиком (results.js, acceptAll: статус «Удостоверен после осмотра» или флаг досрочного).
function certify(typeId, rec) {
  const items = modelOf(typeId, rec);
  const need = toAccept(items, rec);
  if (!need.length) return { tone: 'warn', msg: 'Принимать нечего: у объекта нет ОИ.' };
  const block = need.map((x) => [x, oiBlock(x)]).filter(([, b]) => b);
  if (block.length) return { tone: 'warn', msg: `Удостоверить нельзя: ${block.map(([x, b]) => `${x.label} — ${b}`).join('; ')}.` };
  const found = items.filter((x) => x.kind === 'found' && !x.decision);
  if (found.length) return { tone: 'warn', msg: `Сначала разберите выявленное на осмотре: ${found.map((x) => x.label).join('; ')}.` };
  const sc = scansHolding(typeId, rec);
  if (sc.wait || sc.retake) return { tone: 'warn', msg: `Сначала разберите сканы с осмотра: ${[sc.wait ? `ждут разбора ${sc.wait}` : '', sc.retake ? `ждут пересъёмки ${sc.retake}` : ''].filter(Boolean).join(', ')}.` };
  const rejected = need.reduce((n, x) => n + x.rows.filter((r) => r.state === 'rejected').length, 0);
  need.filter((x) => x.stage.key !== 'accepted').forEach((x) => acceptOi(typeId, rec, x));
  const v = {};
  acceptAll({ typeId, rec, v, items: modelOf(typeId, rec) });
  return { tone: v.tone || 'ok', msg: `${v.msg || ''}${rejected && v.tone === 'ok' ? ` Отклонённых значений: ${rejected} — в карточке прежние.` : ''}`.trim() };
}

// Вернуть на доосмотр выбранные ОИ (одним ОИ или целиком) с причиной: назначения — снова в работе, ОИ — «на
// доосмотре», шкала ОИ — «Заполнено», статус объекта — «Направлен на осмотр» (kernel/inspections.js, returnOis).
function returnTo(typeId, rec, list, reason) {
  const hit = [];
  list.forEach((x) => {
    const to = x.team ? x.team.filter((t) => t.has && t.done).map((t) => t.person) : [''];
    to.forEach((p) => hit.push(...returnOis(typeId, rec.id, [x.id], reason, { person: p })));
    if (x.team) to.forEach((p) => setPersonReview(typeId, rec.id, x.id, p, { state: 'returned', reason, by: session.state.person }));
    setReview(typeId, rec.id, x.id, { state: 'returned', reason, by: session.state.person });
    stepOi(x.oi, OI_FILLED);
  });
  touch(typeId, rec);
  return [...new Set(hit.map((a) => a.person))];
}
// Что можно вернуть: ОИ, у которых осмотр сдан (ждёт приёмки или принят).
const returnable = (items) => items.filter((x) => x.kind === 'oi' && x.done && x.stage.key !== 'returned');

// --- закладка «С осмотров» ------------------------------------------------------------------------------------------
const STATE_LABEL = { new: 'ждёт решения', accepted: 'принято', rejected: 'отклонено', same: 'совпадает', info: '' };
function rowHTML(key, x, row, i) {
  const id = `${key}|${x.id}|${i}`;
  const acts = row.state === 'new' ? `<button type="button" class="btn btn-primary btn-sm" data-cr-accept="${esc(id)}">Принять</button>
      <button type="button" class="btn btn-ghost btn-sm" data-cr-reject="${esc(id)}">Отклонить</button>`
    : row.state === 'accepted' || row.state === 'rejected' ? `<button type="button" class="btn btn-ghost btn-sm" data-cr-undo="${esc(id)}">Отменить</button>` : '';
  const was = row.state === 'accepted' ? `<span class="cr-was">было: ${esc(shown(row.dec.prev) || '—')}</span>`
    : row.state === 'rejected' ? `<span class="cr-was">в карточке: ${esc(row.card || '—')}</span>` : '';
  // Счётчики (пробег, моточасы): рост к карточке — норма, уменьшение — расхождение (решение 06.11.2026, results.js compareOf).
  const meter = row.fell ? '<span class="pill ir-pill-warn" title="Меньше, чем в карточке: счётчик не может уменьшиться">меньше</span>'
    : row.grew ? `<span class="cr-was">+${row.grew.toLocaleString('ru-RU')} с данных карточки</span>` : '';
  return `<li class="cr-row cr-${row.state}" data-cr-row="${esc(id)}">
    <div class="cr-row-l">${esc(row.label)}</div>
    <div class="cr-row-v">${row.state === 'new' ? `<span class="cr-card">${esc(row.card || '—')}</span><span class="cr-arrow" aria-hidden="true">→</span>` : ''}<b>${esc(row.insp)}</b></div>
    ${row.state !== 'info' ? `<div class="cr-row-s"><span class="cr-st cr-st-${row.state}">${STATE_LABEL[row.state]}</span>${meter}${was}${acts}</div>` : ''}
  </li>`;
}
function photosHTML(key, list, v) {
  if (!list.length) return '';
  const big = list.find((p) => p.id === v.big);
  return `<p class="cr-sub">Снимки <b>${list.length}</b></p>
    ${big ? `<figure class="cr-big"><img src="${esc(big.dataUrl || '')}" alt="${esc(big.cat || 'Снимок осмотра')}">
      <figcaption>${esc([big.cat, big.by, dt(big.at)].filter(Boolean).join(' · '))}<button type="button" class="btn btn-ghost btn-sm" data-cr-big="${esc(key)}|">Свернуть</button></figcaption></figure>` : ''}
    <div class="cr-thumbs">${list.map((p) => `<button type="button" class="cr-thumb${p.id === v.big ? ' on' : ''}" data-cr-big="${esc(key)}|${esc(p.id)}" title="${esc([p.cat, p.by, dt(p.at)].filter(Boolean).join(' · '))}">
      ${p.dataUrl ? `<img src="${esc(p.dataUrl)}" alt="" loading="lazy">` : '<span>нет файла</span>'}</button>`).join('')}</div>`;
}
function oiHTML(key, typeId, rec, x, v, here) {
  const open = here || v.open.has(x.id);
  const n = x.rows.filter((r) => r.state === 'new').length;
  const rv = x.review;
  const who = x.by.map((a) => `${esc(a.person)}${a.doneAt ? ` · ${esc(ddmm(a.doneAt))}` : ''}`).join(', ');
  const block = oiBlock(x);
  const head = `<button type="button" class="cr-sec-h" data-cr-open="${esc(key)}|${esc(x.id)}" aria-expanded="${open}">
      <span class="chev">${open ? '▾' : '▸'}</span><span class="cr-sec-t">${esc(x.label)}</span>
      <span class="pill ir-st ir-st-${x.stage.tone}">${esc(x.stage.label)}</span>${n ? `<span class="pill-mini pill-pend" title="Значений ждут решения">${n}</span>` : ''}</button>`;
  if (!open) return `<section class="cr-sec">${head}</section>`;
  const team = x.team ? x.team.filter((t) => t.has) : [];
  const conflicts = x.conflicts || [];
  const r = peekResults(typeId, rec.id);
  const names = conflicts.length ? new Map(compareSections(typeId, x.oi, (r && r.assets && r.assets[x.id]) || {}).flatMap((s) => s.fields).map((f) => [f.key, f.label])) : null;
  return `<section class="cr-sec open">${head}<div class="cr-sec-b">
    ${who ? `<p class="cr-who">Осматривал: ${who}</p>` : '<p class="cr-who">Осмотр не назначен.</p>'}
    ${rv && rv.state === 'returned' ? `<p class="ir-ret">На доосмотре с ${esc(dt(rv.at))}: ${esc(rv.reason || '')}</p>` : ''}
    ${rv && rv.state === 'accepted' ? `<p class="ir-acc">Принят ${esc(dt(rv.at))}${rv.by ? ` · ${esc(rv.by)}` : ''}</p>` : ''}
    ${conflicts.length ? `<p class="cr-sub">Разные значения у осмотрщиков</p><ul class="cr-rows">${conflicts.map((c, i) => `<li class="cr-row ${c.pick ? '' : 'cr-new'}">
      <div class="cr-row-l">${esc(names.get(c.path) || c.path)}</div><div class="cr-row-s">${team.filter((t) => t.person in c.by).map((t) => `<button type="button" class="btn btn-sm ${c.pick === t.person ? 'btn-primary' : 'btn-ghost'}"
        data-cr-pick="${esc(key)}|${esc(x.id)}|${i}|${esc(t.person)}" aria-pressed="${c.pick === t.person}" title="${esc(t.person)}">${esc(shown(c.by[t.person]) || '—')}</button>`).join('')}</div></li>`).join('')}</ul>` : ''}
    ${x.rows.length ? `<p class="cr-sub">Значения <b>${x.rows.length}</b></p><ul class="cr-rows">${x.rows.map((r, i) => rowHTML(key, x, r, i)).join('')}</ul>` : '<p class="ir-muted">Значений осмотра нет.</p>'}
    ${voicesHTML(x.voices)}
    ${photosHTML(key, x.photos, v)}
    <div class="cr-acts">${x.stage.key === 'accepted' ? '' : `<button type="button" class="btn btn-primary btn-sm" data-cr-oi-accept="${esc(key)}|${esc(x.id)}" ${block ? `title="${esc(block)}"` : ''}>Принять ОИ</button>`}
      ${x.done && x.stage.key !== 'returned' ? `<button type="button" class="btn btn-ghost btn-sm ir-btn-warn" data-cr-return="${esc(key)}|${esc(x.id)}">Вернуть на доосмотр…</button>` : ''}</div>
  </div></section>`;
}
function objHTML(key, typeId, rec, x, v) {
  const r = peekResults(typeId, rec.id);
  const open = v.open.has(OBJ);
  const head = `<button type="button" class="cr-sec-h" data-cr-open="${esc(key)}|${OBJ}" aria-expanded="${open}"><span class="chev">${open ? '▾' : '▸'}</span>
    <span class="cr-sec-t">Объект в целом</span><span class="ir-muted">${esc(x.sub)}</span></button>`;
  if (!open) return `<section class="cr-sec">${head}</section>`;
  return `<section class="cr-sec open">${head}<div class="cr-sec-b">
    ${r && r.note ? `<p class="cr-sub">Заметка осмотрщика</p><p class="ir-note">${esc(r.note)}</p>` : ''}
    ${r && (r.contacts || []).length ? `<p class="cr-sub">Контакты с осмотра</p><ul class="ir-plain">${r.contacts.map((c) => `<li>${esc([c.name, c.role, c.phone].filter(Boolean).join(' · '))}</li>`).join('')}</ul>` : ''}
    ${voicesHTML(x.voices)}${photosHTML(key, x.photos, v)}
    ${r && (r.scans || []).length ? `<p class="cr-sub">Сканы документов <b>${r.scans.length}</b></p><p><a class="btn btn-ghost btn-sm" href="#/scans">Сканы с осмотров →</a></p>` : ''}
  </div></section>`;
}
function foundHTML(key, x, v) {
  const f = x.found;
  const d = x.decision;
  const id = `${key}|${x.id}`;
  return `<section class="cr-sec open cr-found"><div class="cr-sec-h cr-static"><span class="cr-sec-t">${esc(x.label)}</span>
      <span class="pill ir-st ${d ? (d.state === 'rejected' ? 'ir-st-gray' : 'ir-st-ok') : 'ir-st-warn'}">${d ? (d.state === 'rejected' ? 'отклонено' : 'подтверждено') : 'выявлено на осмотре'}</span></div>
    <div class="cr-sec-b"><dl class="ir-kv">${[['Где', f.where], ['Кто выявил', f.foundBy], ['Когда', f.foundAt], ['Описание', f.note]]
      .filter(([, t]) => t).map(([l, t]) => `<div><dt>${esc(l)}</dt><dd>${esc(t)}</dd></div>`).join('')}</dl>
    ${d && d.reason ? `<p class="ir-ret">${esc(d.reason)}</p>` : ''}
    ${voicesHTML(x.voices)}${photosHTML(key, x.photos, v)}
    ${d ? '' : v.rejecting === x.id ? `<div class="cr-form"><label class="cr-sub" for="cr-why">Причина отклонения</label>
        <textarea id="cr-why" class="input" rows="2" maxlength="500" data-cr-why="${esc(key)}" placeholder="Например: повтор литеры Б, временный навес">${esc(v.reason)}</textarea>
        <div class="cr-acts"><button type="button" class="btn btn-primary btn-sm" data-cr-found-no-go="${esc(id)}">Отклонить</button>
        <button type="button" class="btn btn-ghost btn-sm" data-cr-found-cancel="${esc(key)}">Отмена</button></div></div>`
      : `<div class="cr-acts"><button type="button" class="btn btn-primary btn-sm" data-cr-found-ok="${esc(id)}">${f.car ? 'Подтвердить' : 'Подтвердить — в состав'}</button>
        <button type="button" class="btn btn-ghost btn-sm ir-btn-warn" data-cr-found-no="${esc(id)}">Отклонить…</button></div>`}
    </div></section>`;
}
function historyHTML(typeId, rec, items) {
  const label = new Map(items.map((x) => [x.id, x.label]));
  const list = eventsOf({ typeId, ocId: rec.id }).slice().sort((a, b) => String(b.at).localeCompare(String(a.at)));
  if (!list.length) return '';
  return `<section class="cr-sec cr-hist"><p class="cr-sub">История осмотров <b>${list.length}</b></p><ol class="cr-hist-l">${list.map((e) => `<li>
    <span class="cr-hist-at">${esc(dt(e.at))}</span><span><b>${esc(e.who || e.person || '')}</b> ${esc(EVENT_LABELS[e.kind] || e.kind)}${e.oiId && label.has(e.oiId) ? ` · ${esc(label.get(e.oiId))}` : ''}${e.text ? `<span class="cr-hist-t">${esc(e.text)}</span>` : ''}</span></li>`).join('')}</ol></section>`;
}

function tabHTML(typeId, rec, oi) {
  const key = `${typeId}|${rec.id}`;
  const v = viewOf(key);
  const items = modelOf(typeId, rec);
  const here = oi ? items.find((x) => x.id === oi.id) : null;
  const ois = items.filter((x) => x.kind === 'oi' && x !== here && !(x.stage.key === 'none' && !x.values && !x.photos.length));
  const obj = items.find((x) => x.kind === 'obj');
  const found = items.filter((x) => x.kind === 'found');
  // Карточка ОЦ без ОИ на экране — раскрыт первый ОИ, ждущий решения (или первый вообще).
  if (!here && !v.open.size) { const first = ois.find((x) => x.rows.some((r) => r.state === 'new')) || ois[0]; if (first) v.open.add(first.id); }
  return `<div class="cr" data-cr-key="${esc(key)}">
    <h3 class="cr-title">С осмотров</h3>
    ${here ? oiHTML(key, typeId, rec, here, v, true) : ''}
    ${obj ? objHTML(key, typeId, rec, obj, v) : ''}
    ${ois.map((x) => oiHTML(key, typeId, rec, x, v, false)).join('')}
    ${found.map((x) => foundHTML(key, x, v)).join('')}
    ${historyHTML(typeId, rec, items)}
  </div>`;
}

// --- подсветка полей в карточке -------------------------------------------------------------------------------------
// Поле карточки находится по подписи (.field > label): общего атрибута пути у полей карточек нет. Не нашлось (раздел
// свёрнут, поле на другом экране) — значение есть в закладке «С осмотров».
const labelNorm = (s) => String(s || '').replace(/\s+/g, ' ').trim().toLowerCase();
const CHIP = { new: 'С осмотра', accepted: 'Принято с осмотра', rejected: 'Отклонено' };
function mark(root, typeId, rec, oi) {
  root.querySelectorAll('.cr-chip, .cr-head-chip').forEach((n) => n.remove());
  root.querySelectorAll('.cr-mark').forEach((n) => n.classList.remove('cr-mark', 'cr-mark-new', 'cr-mark-accepted', 'cr-mark-rejected'));
  const list = oi ? [oi] : ownOis(rec).filter((o) => o.ocSelf);
  if (!list.length || !peekResults(typeId, rec.id)) return;
  const items = modelOf(typeId, rec);
  const labels = [...root.querySelectorAll('.field > label')].filter((l) => !l.closest('.notes-drawer, .apop'));
  // Раздел карточки бывает свёрнут (сети) — метка в его заголовке: сколько полей с осмотра ждут решения.
  const heads = new Map();
  list.forEach((o) => {
    const x = items.find((it) => it.kind === 'oi' && it.id === o.id);
    if (!x) return;
    x.rows.forEach((row, i) => {
      if (!CHIP[row.state]) return;
      const l = labels.find((n) => labelNorm(n.textContent) === labelNorm(row.label));
      if (!l) return;
      const field = l.parentElement;
      field.classList.add('cr-mark', `cr-mark-${row.state}`);
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `cr-chip cr-chip-${row.state}`;
      b.dataset.crField = `${typeId}|${rec.id}|${x.id}|${i}`;
      b.title = row.state === 'new' ? `На осмотре: ${row.insp}` : row.state === 'accepted' ? `Было: ${shown(row.dec.prev) || '—'}` : `Предлагалось: ${row.insp}`;
      b.textContent = CHIP[row.state];
      field.appendChild(b);
      const head = field.closest('.card') && field.closest('.card').querySelector(':scope > .card-head');
      if (head) heads.set(head, (heads.get(head) || 0) + (row.state === 'new' ? 1 : 0));
    });
  });
  heads.forEach((n, head) => {
    const t = document.createElement('span');
    t.className = `cr-head-chip${n ? '' : ' cr-head-chip-done'}`;
    t.textContent = n ? `С осмотра · ${n}` : 'С осмотра';
    t.title = n ? `Значений осмотра ждут решения: ${n}` : 'Решения по значениям осмотра приняты';
    head.appendChild(t);
  });
}

// Окно у поля: что было, что предложено, решение.
function fieldPop(anchor, typeId, ocId, oiId, i) {
  const draw = (el) => {
    const rec = recOf(typeId, ocId);
    const x = rec && modelOf(typeId, rec).find((it) => it.id === oiId);
    const row = x && x.rows[i];
    if (!row) { el.innerHTML = '<div class="apop-b">Значение осмотра не найдено.</div>'; return; }
    const id = `${typeId}|${ocId}|${oiId}|${i}`;
    el.innerHTML = `<div class="apop-h">С осмотра · ${esc(row.label)}</div>
      <div class="apop-b"><dl class="cr-pop-kv">
        <div><dt>${row.state === 'accepted' ? 'Было в карточке' : 'В карточке'}</dt><dd>${esc((row.state === 'accepted' ? shown(row.dec.prev) : row.card) || '—')}</dd></div>
        <div><dt>На осмотре</dt><dd><b>${esc(row.insp)}</b>${x.by.length ? ` <span class="ir-muted">${esc(x.by.map((a) => a.person).join(', '))}</span>` : ''}</dd></div>
        ${row.dec ? `<div><dt>Решение</dt><dd>${STATE_LABEL[row.state]} · ${esc([row.dec.by, dt(row.dec.at)].filter(Boolean).join(', '))}</dd></div>` : ''}</dl></div>
      <div class="apop-f"><button type="button" class="btn btn-ghost btn-sm cr-pop-all" data-cr-drawer>Все с осмотров</button>
        ${row.state === 'new' ? `<button type="button" class="btn btn-ghost btn-sm" data-cr-reject="${esc(id)}">Отклонить</button>
          <button type="button" class="btn btn-primary btn-sm" data-cr-accept="${esc(id)}">Принять</button>`
        : `<button type="button" class="btn btn-ghost btn-sm" data-cr-undo="${esc(id)}">Отменить ${row.state === 'accepted' ? 'принятие' : 'отклонение'}</button>`}</div>`;
  };
  openAnchorPop(anchor, { label: 'Значение с осмотра', width: 360, className: 'cr-pop', draw });
}

// Окно «Вернуть на доосмотр»: какие ОИ (по ОИ или целиком) и причина.
function returnPop(anchor, typeId, ocId, only) {
  const rec = recOf(typeId, ocId);
  if (!rec) return;
  const list = returnable(modelOf(typeId, rec));
  if (!list.length) { toast('Вернуть нечего: сданного осмотра по объекту нет.', 'warn'); return; }
  const pick = new Set(only ? [only] : list.map((x) => x.id));
  openAnchorPop(anchor, {
    label: 'Вернуть на доосмотр', width: 420, className: 'cr-pop cr-ret-pop', draggable: true,
    draw: (el) => {
      el.innerHTML = `<div class="apop-h">Вернуть на доосмотр<button type="button" class="apop-x" data-apop-close aria-label="Закрыть" title="Закрыть">×</button></div>
        <div class="apop-b"><fieldset class="cr-ret-ois"><legend class="cr-sub">ОИ</legend>${list.map((x) => `<label class="cr-ret-oi">
          <input type="checkbox" data-cr-ret-oi="${esc(x.id)}" ${pick.has(x.id) ? 'checked' : ''}> ${esc(x.label)} <span class="ir-muted">${esc(x.by.map((a) => a.person).join(', '))}</span></label>`).join('')}</fieldset>
          <label class="cr-sub" for="cr-ret-why">Причина</label>
          <textarea id="cr-ret-why" class="input" rows="3" maxlength="500" placeholder="Что доснять или проверить на месте"></textarea>
          <p class="cr-pop-msg" role="status"></p></div>
        <div class="apop-f"><button type="button" class="btn btn-ghost btn-sm" data-apop-close>Отмена</button>
          <button type="button" class="btn btn-primary btn-sm" data-cr-ret-go>Вернуть осмотрщику</button></div>`;
    },
    onOpen: (el, pop) => {
      setTimeout(() => el.querySelector('#cr-ret-why').focus(), 0);
      el.addEventListener('click', (e) => {
        if (!e.target.closest('[data-cr-ret-go]')) return;
        const reason = el.querySelector('#cr-ret-why').value.trim();
        const ids = [...el.querySelectorAll('[data-cr-ret-oi]:checked')].map((n) => n.dataset.crRetOi);
        const msg = el.querySelector('.cr-pop-msg');
        if (!ids.length) { msg.textContent = 'Отметьте, какие ОИ вернуть.'; return; }
        if (!reason) { msg.textContent = 'Укажите причину — её увидят осмотрщик и регионал.'; el.querySelector('#cr-ret-why').focus(); return; }
        const r2 = recOf(typeId, ocId);
        const people = returnTo(typeId, r2, returnable(modelOf(typeId, r2)).filter((x) => ids.includes(x.id)), reason);
        pop.close();
        toast(`${ids.length === list.length && list.length > 1 ? 'Осмотр возвращён' : `Возвращено ОИ: ${ids.length}`} на доосмотр${people.length ? ` — ${people.join(', ')}` : ''}.`, 'ok');
        redraw();
      });
    },
  });
}

// --- обработчики ----------------------------------------------------------------------------------------------------
function rowAt(id) {
  const [typeId, ocId, oiId, i] = id.split('|');
  const rec = recOf(typeId, ocId);
  const x = rec && modelOf(typeId, rec).find((it) => it.id === oiId);
  return x && x.rows[+i] ? { typeId, rec, x, row: x.rows[+i] } : null;
}
document.addEventListener('click', (e) => {
  const hit = (s) => e.target.closest(s);
  let n;
  if ((n = hit('[data-cr-field]'))) {
    e.preventDefault();
    const [typeId, ocId, oiId, i] = n.dataset.crField.split('|');
    fieldPop(n, typeId, ocId, oiId, +i);
  } else if ((n = hit('[data-cr-accept], [data-cr-reject], [data-cr-undo]'))) {
    const c = rowAt(n.dataset.crAccept || n.dataset.crReject || n.dataset.crUndo);
    if (!c) return;
    if (n.dataset.crAccept) acceptField(c.typeId, c.rec, c.x, c.row);
    else if (n.dataset.crReject) rejectField(c.typeId, c.rec, c.x, c.row);
    else undoField(c.typeId, c.rec, c.x, c.row);
    closeAnchorPop();
    toast(n.dataset.crAccept ? `«${c.row.label}» в карточке: ${c.row.insp}.` : n.dataset.crReject ? `«${c.row.label}»: значение осмотра отклонено, в карточке прежнее.`
      : `«${c.row.label}»: решение отменено.`, 'ok');
    redraw();
  } else if (hit('[data-cr-drawer]')) {
    closeAnchorPop();
    openDrawerTab(REVIEW_TAB_KEY);
  } else if ((n = hit('[data-cr-certify]'))) {
    const [typeId, ocId] = n.dataset.crCertify.split('|');
    const rec = recOf(typeId, ocId);
    if (!rec) return;
    const res = certify(typeId, rec);
    toast(res.msg, res.tone === 'ok' ? 'ok' : 'warn');
    if (res.tone === 'ok') redraw();
  } else if ((n = hit('[data-cr-return-all]'))) {
    const [typeId, ocId] = n.dataset.crReturnAll.split('|');
    returnPop(n, typeId, ocId, '');
  } else if ((n = hit('[data-cr-return]'))) {
    const [typeId, ocId, oiId] = n.dataset.crReturn.split('|');
    returnPop(n, typeId, ocId, oiId);
  } else if ((n = hit('[data-cr-open]'))) {
    const [typeId, ocId, id] = n.dataset.crOpen.split('|');
    const v = viewOf(`${typeId}|${ocId}`);
    if (v.open.has(id)) v.open.delete(id); else v.open.add(id);
    redraw();
  } else if ((n = hit('[data-cr-big]'))) {
    const [typeId, ocId, id] = n.dataset.crBig.split('|');
    viewOf(`${typeId}|${ocId}`).big = id;
    redraw();
  } else if ((n = hit('[data-cr-pick]'))) {
    const [typeId, ocId, oiId, i, person] = n.dataset.crPick.split('|');
    const rec = recOf(typeId, ocId);
    const x = rec && modelOf(typeId, rec).find((it) => it.id === oiId);
    const c = x && (x.conflicts || [])[+i];
    if (!c) return;
    setPick(typeId, ocId, oiId, c.path, person);
    logEvent('picked', null, { typeId, ocId, oiId, text: `${c.path}: ${person} — ${shown(c.by[person])}` });
    changed();
    redraw();
  } else if ((n = hit('[data-cr-oi-accept]'))) {
    const [typeId, ocId, oiId] = n.dataset.crOiAccept.split('|');
    const rec = recOf(typeId, ocId);
    const x = rec && modelOf(typeId, rec).find((it) => it.id === oiId);
    if (!x) return;
    const block = oiBlock(x);
    if (block) { toast(`«${x.label}»: ${block}.`, 'warn'); return; }
    acceptOi(typeId, rec, x);
    toast(`«${x.label}» принят.`, 'ok');
    redraw();
  } else if ((n = hit('[data-cr-found-ok]'))) {
    const [typeId, ocId, id] = n.dataset.crFoundOk.split('|');
    const rec = recOf(typeId, ocId);
    const x = rec && modelOf(typeId, rec).find((it) => it.kind === 'found' && it.id === id && !it.decision);
    if (!x) return;
    const oi = confirmFound({ typeId, rec }, x.found);
    if (oi) scheduleSave();
    toast(oi ? `«${x.label}» подтверждено — в составе объекта.` : `«${x.label}» подтверждено.`, 'ok');
    redraw();
  } else if ((n = hit('[data-cr-found-no]'))) {
    const [typeId, ocId, id] = n.dataset.crFoundNo.split('|');
    Object.assign(viewOf(`${typeId}|${ocId}`), { rejecting: id, reason: '' });
    redraw();
  } else if ((n = hit('[data-cr-found-cancel]'))) {
    Object.assign(viewOf(n.dataset.crFoundCancel), { rejecting: '', reason: '' });
    redraw();
  } else if ((n = hit('[data-cr-found-no-go]'))) {
    const [typeId, ocId, id] = n.dataset.crFoundNoGo.split('|');
    const v = viewOf(`${typeId}|${ocId}`);
    const reason = v.reason.trim();
    if (!reason) { toast('Укажите причину — почему выявленное отклонено.', 'warn'); return; }
    const rec = recOf(typeId, ocId);
    const x = rec && modelOf(typeId, rec).find((it) => it.kind === 'found' && it.id === id && !it.decision);
    if (!x) return;
    decideFound({ typeId, rec }, x.found, { state: 'rejected', reason });
    Object.assign(v, { rejecting: '', reason: '' });
    toast(`«${x.label}» отклонено. Снимки остаются в результатах осмотра.`, 'ok');
    redraw();
  }
});
document.addEventListener('input', (e) => {
  if (e.target.matches('[data-cr-why]')) viewOf(e.target.dataset.crWhy).reason = e.target.value;
});

// --- регистрация в ядре ---------------------------------------------------------------------------------------------
const hasAny = (typeId, rec) => assignsOf(typeId, rec.id).length > 0 || !!peekResults(typeId, rec.id);
// Кнопки шапки — пока осмотр не удостоверен: есть сданный осмотр или возвращённое. Досрочно принятый — без кнопок, пока
// объект не направлен на осмотр обычным порядком (после направления осмотр засчитывается сразу — results.js, acceptAll).
function headActions(typeId, rec) {
  if (!hasAny(typeId, rec)) return '';
  const at = STATUS_MAIN.indexOf(rec.status || '');
  if (at >= STATUS_MAIN.indexOf(AFTER_STATUS)) return '';
  if ((earlyOf(rec) || {}).state === 'done' && EARLY_FROM.includes(rec.status || '')) return '';
  const items = modelOf(typeId, rec);
  if (!items.some((x) => x.kind === 'oi' && (x.done || x.stage.key === 'returned'))) return '';
  const key = esc(`${typeId}|${rec.id}`);
  return `<button type="button" class="btn btn-ghost ir-btn-warn" data-cr-return-all="${key}">Вернуть на доосмотр…</button>
    <button type="button" class="btn btn-primary cr-certify" data-cr-certify="${key}">Удостоверить после осмотра</button>`;
}
setCardReview({
  has: hasAny,
  tab: (typeId, rec, oi) => ({ label: 'С осмотров', tone: 'teal', count: () => { const r = recOf(typeId, rec.id) || rec; return pendingOf(modelOf(typeId, r)); }, html: () => tabHTML(typeId, recOf(typeId, rec.id) || rec, oi) }),
  mark,
  headActions,
});
