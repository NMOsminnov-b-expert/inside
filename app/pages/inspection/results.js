// Вкладка «Результаты осмотра» карточки ОЦ — разбор и приёмка осмотра у ЦОД.
// Решения пользователя: 30.10.2026 «Вкладка в карточке + срез»; 02.11.2026
// «Снять запрет для вкладки», «Да, рядом с подсветкой» (сравнение с
// карточкой), «Да, разбор здесь», раскладка «Сверка главная», возврат «По ОИ,
// а не целиком», расхождение — «В карточку» по полю, «Принять осмотр» —
// «Когда все ОИ приняты» (запись графа
// priemka-osmotra-cod-vo-vkladke-rezultaty-osmotra-po-oi-vozvrat-po-oi-v).
// Регистрируется в ядре (kernel/inspectionTab.js): модули карточек к экрану
// осмотрщика не ходят.
//
// Раскладка — как у карточки ОЦ (замечание 02.11.2026 «просмотрщик - сбоку.
// Как в ОЦ… По оформлению таблиц подгляди в таблицах карточек ОЦ… Кнопки
// должны быть явными. Столбцы регулируемыми»): сверху сводка; слева —
// просмотрщик снимков выбранного во всю высоту с разделителем (разметка
// .split / .viewer / .vsplit / .grow ядра), лента миниатюр окнами — у литеры
// бывает до 3000 снимков; справа — «Что осмотрено» таблицей и выбранное: сверка
// «Поле | В карточке | На осмотре | Сверка | Действие» с «В карточку»; таблицы —
// в рамке, как в карточке, столбцы тянутся перегородками; внизу закреплён
// подвал решений: «Принять ОИ», «Вернуть на доосмотр» с причиной на месте (без
// окна), «Принять осмотр» — статус «Удостоверен после осмотра». Кнопки нажимаются всегда и
// говорят, чего не хватает (практика panel-podval-deystviy-vybor-strokoy-dannye-chestno).
//
// Просмотр ничего не создаёт (peekResults, reviewOf); пишут только решения.
import { esc } from '../../kernel/dom.js';
import { ensureStyle } from '../../kernel/css.js';
import { allAssignments, isDocsTrip, ASSIGN_STATES, coversOi, logEvent, changed, returnOis, DONE_STATUS, AFTER_STATUS, SENT_STATUS } from '../../kernel/inspections.js';
import { peekResults, reviewOf, setReview, setPersonReview, mergeOf, peekPersonValues, layerPeople, setPick, syncSummary } from '../../kernel/inspectionResults.js';
import { getValue } from '../../kernel/fieldSchema.js';
import { setInspectionTab, focusInspectionOi, takeInspectionFocus } from '../../kernel/inspectionTab.js';
// «Запросить документы» в карточке ОЦ регистрируется при загрузке (kernel/partyDocs.js, setDocRequestCard).
import '../../kernel/docRequests.js';
import { scanKey, scanStateLabel, scanQueue, retakesOf } from '../../kernel/scanQueue.js';
import { getType, newBuildingOi, createVehicleOi } from '../../kernel/registry.js';
import { scheduleSave } from '../../kernel/persist.js';
import { localIso } from '../../kernel/fmt.js';
import { session } from '../../kernel/session.js';
import { STATUS_MAIN } from '../../kernel/status/flow.js';
import { OI_FLOW, stageOf as oiStageOf } from '../../kernel/oiStage.js';
import { colGroupHTML, colLabelHTML, resizeGripHTML, colVar } from '../../kernel/columns.js';
import { completeRichDemo } from '../../kernel/inspectionsDemo.js';
import { sections, setNetsRec } from './form.js';
import { pwaSections } from '../osmotr/params.js';
import { oiLabel, ownOis, mechProgress, oiBrief, objBrief } from './tasks.js';
import { setRecStatus } from '../../kernel/statusStamp.js';
import { EARLY_STATES, EARLY_FROM, earlyOf, markEarlyDone } from '../../kernel/earlyInspection.js';

ensureStyle('./app/pages/inspection/results.css');

export const OBJ = '__obj';
// «Осмотрен» — все сдали осмотр; «Удостоверен после осмотра» — приёмка ЦОД (kernel/inspections.js, 14.12.2026).
const ddmm = (iso) => (iso ? new Date(iso).toLocaleDateString('ru-RU') : '');
const dt = (iso) => (iso ? new Date(iso).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
// Выезд за документами — не осмотр: в приёмку не идёт (kernel/inspections.js isDocsTrip).
export const assignsOf = (typeId, ocId) => allAssignments().filter((a) => a.typeId === typeId && a.ocId === ocId && a.state !== 'removed' && !isDocsTrip(a));
const stateText = (a) => {
  const label = (ASSIGN_STATES.find((s) => s.key === a.state) || {}).label || a.state;
  return a.state === 'done' && a.incomplete ? `${label} · неполный` : label;
};
const statePill = (a) => `<span class="pill ${a.state === 'done' ? (a.incomplete ? 'ir-pill-warn' : 'pill-cat') : 'pill-gray'}">${esc(stateText(a))}</span>`;
const plural = (n, one, few, many) => {
  const m10 = n % 10; const m100 = n % 100;
  return m10 === 1 && m100 !== 11 ? one : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14) ? few : many;
};
const num = (n) => Number(n).toLocaleString('ru-RU');

// Значение поля строкой; составные (место, координаты) — не значения поля.
export function shown(v) {
  if (v == null || v === '') return '';
  if (Array.isArray(v)) return v.filter((x) => x != null && x !== '' && typeof x !== 'object').join(', ');
  if (typeof v === 'boolean') return v ? 'да' : 'нет';
  if (typeof v === 'object') return '';
  return String(v);
}
export const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[\s,.;]+/g, ' ').trim();

// Состояние вкладки по объекту — в памяти страницы.
const views = new Map();
const viewOf = (key) => {
  if (!views.has(key)) views.set(key, { sel: '', only: false, returning: false, reason: '', msg: '', tone: '', colW: {}, who: '', retWho: '' });
  return views.get(key);
};

function hasAny(r) {
  return !!(r && (r.photos.length || (r.found || []).length || r.note || (r.scans || []).length
    || (r.voices || []).length || Object.keys(r.assets || {}).some((k) => Object.keys(r.assets[k] || {}).length)));
}
function has(typeId, ocId) {
  return assignsOf(typeId, ocId).length > 0 || hasAny(peekResults(typeId, ocId));
}

// Сверка по ОИ: поля осмотра, где есть значение осмотра; group — раздел формы
// (у механизмов — единица перечня); path — где поле лежит в карточке (есть у
// полей, взятых из карточки как есть, — их можно перенести «В карточку»).
//
// Поля — по схеме, которой заполняет осмотрщик (pages/osmotr/params.js; аудит этапа 1, 23.11.2026: «А где в результатах
// осмотров посмотреть, собственно а что принимаем? Значения, фото… Земельные участки недоработаны»): прежде сверка
// строилась по схеме прежнего экрана осмотрщика (form.js), и значения, внесённые по новой схеме (тип участка,
// с/х характеристики, санузел, комментарий), во вкладку не попадали. Значение карточки — от поля прежней схемы с тем же
// ключом (там известен путь в карточке) или от одноимённого поля ОИ. Значения, внесённые по прежней схеме и в новой
// не названные, тоже показываются — введённое не теряется.
const ownDoc = (oi, key) => (!String(key).includes('.') && oi && Object.prototype.hasOwnProperty.call(oi, key)
  ? Object.assign((o) => { const v = o && o[key]; return Array.isArray(v) ? v.filter(Boolean).join(', ') : v == null ? '' : String(v); }, { path: key })
  : null);
export function compareSections(typeId, oi, values) {
  const old = sections(typeId, oi);
  const pwa = pwaSections(oi).filter((sec) => !sec.fixed);
  if (!pwa.length) return old;
  const byKey = new Map(old.flatMap((sec) => sec.fields).map((f) => [f.key, f]));
  const out = pwa.map((sec) => ({ title: sec.title, fields: sec.fields.filter((f) => !f.visible || f.visible(values))
    .map((f) => ({ key: f.key, label: f.label, multi: !!f.multi, doc: (byKey.get(f.key) || {}).doc || ownDoc(oi, f.key) })) }));
  const named = new Set(pwa.flatMap((sec) => sec.fields.map((f) => f.key)));
  const rest = old.map((sec) => ({ title: sec.title, fields: sec.fields.filter((f) => !named.has(f.key)) })).filter((sec) => sec.fields.length);
  return [...out, ...rest];
}
export function compareOf(typeId, rec, oi, r, own = null) {
  setNetsRec(rec);
  const values = own || (r && r.assets && r.assets[oi.id]) || {};
  return compareSections(typeId, oi, values).flatMap((s) => s.fields.map((f) => {
    const insp = shown(getValue(values, f.key));
    const card = typeof f.doc === 'function' ? shown(f.doc(oi)) : '';
    const row = { group: s.title || '', label: f.label, insp, card, multi: !!f.multi, path: (f.doc && f.doc.path) || '', diff: !!(insp && card && norm(insp) !== norm(card)) };
    // Счётчики (пробег, моточасы): рост к данным карточки — норма, расходится только уменьшение
    // (решение пользователя 06.11.2026 «Рост — норма, уменьшение — расхождение»).
    const a = counterNum(insp);
    const b = counterNum(card);
    if (COUNTERS.has(String(f.key).split('.').pop()) && a !== null && b !== null) Object.assign(row, { diff: a < b, grew: a > b ? a - b : 0, fell: a < b });
    return row;
  })).filter((x) => x.insp);
}
const COUNTERS = new Set(['mileage', 'engineHours']);
const counterNum = (v) => { const m = String(v || '').replace(/\s/g, '').replace(',', '.').match(/^-?\d+(\.\d+)?/); return m ? Number(m[0]) : null; };

// Где ОИ в приёмке: принят, снова сдан после возврата, на доосмотре, ждёт
// приёмки, осмотр идёт, не назначен.
function stageOf(x) {
  const rv = x.review;
  const doneAt = Math.max(0, ...x.by.filter((a) => a.state === 'done').map((a) => Date.parse(a.doneAt) || 0));
  if (rv && rv.state === 'accepted') return { key: 'accepted', label: 'принят', tone: 'ok' };
  if (rv && rv.state === 'returned') {
    return doneAt > (Date.parse(rv.at) || 0) ? { key: 'wait', label: 'снова сдан — ждёт приёмки', tone: 'wait' } : { key: 'returned', label: 'на доосмотре', tone: 'warn' };
  }
  if (x.done) return { key: 'wait', label: 'ждёт приёмки', tone: 'wait' };
  if (x.by.length) return { key: 'progress', label: 'осмотр идёт', tone: 'gray' };
  return { key: 'none', label: 'осмотр не назначен', tone: 'gray' };
}
const stagePill = (st) => `<span class="pill ir-st ir-st-${st.tone}">${esc(st.label)}</span>`;

// Совместный осмотр ОИ (запись графа sovmestnyy-osmotr-odin-oc-ili-literu-naznachayut-neskolkim-osmotrschik): у ОИ
// несколько действующих осмотрщиков. ЦОД видит сводку (kernel/inspectionResults.js, mergeOf), данные каждого и
// принимает или возвращает по осмотрщику. ОИ принят, когда приняты данные всех, кто по нему что-то внёс, и выбраны
// разные значения; осмотрщик, ничего не внёсший по ОИ, приёмку не держит (ответ пользователя 04.12.2026 «Когда оба
// осмотрщика отметили осмотр оконченным, а ЦОД принял у всех осмотрщиков осмотры по литерам. Если осмотрщик не смотрел
// литеру, его не ждем»).
function teamOf(typeId, rec, oi, r, by, photos, voices) {
  const people = [...new Set(by.map((a) => a.person))];
  if (people.length < 2) return null;
  const layered = new Set(layerPeople(typeId, rec.id, oi.id));
  const rv = reviewOf(typeId, rec.id, oi.id);
  return people.map((p) => {
    const mine = by.filter((a) => a.person === p);
    const vals = peekPersonValues(typeId, rec.id, oi.id, p) || {};
    const t = { person: p, assigns: mine, vals, values: compareOf(typeId, rec, oi, r, vals).length,
      photos: photos.filter((x) => x.by === p).length, voices: voices.filter((x) => x.by === p).length,
      done: mine.every((a) => a.state === 'done'), doneAt: Math.max(0, ...mine.map((a) => Date.parse(a.doneAt) || 0)),
      rv: (rv && rv.people && rv.people[p]) || null };
    t.has = layered.has(p) || !!t.photos || !!t.voices;
    // Возвращён и снова сдал — ждёт приёмки, решение «возвращён» уже не действует.
    t.back = !!(t.rv && t.rv.state === 'returned' && !(t.done && t.doneAt > (Date.parse(t.rv.at) || 0)));
    t.ok = !!(t.rv && t.rv.state === 'accepted');
    return t;
  });
}
function coStage(x) {
  if (x.review && x.review.state === 'accepted') return { key: 'accepted', label: 'принят', tone: 'ok' };
  const c = x.team.filter((t) => t.has);
  const back = c.filter((t) => t.back);
  if (back.length) return { key: 'returned', label: `на доосмотре: ${back.map((t) => t.person).join(', ')}`, tone: 'warn' };
  if (c.length && c.every((t) => t.done)) {
    const ok = c.filter((t) => t.ok).length;
    return { key: 'wait', label: ok ? `принят у ${ok} из ${c.length}` : 'ждёт приёмки', tone: 'wait' };
  }
  return { key: 'progress', label: 'осмотр идёт', tone: 'gray' };
}

// Строки: объект в целом, ОИ записи, выявленное.
export function itemsOf(typeId, rec, r, list) {
  const items = [];
  const photosOf = (id) => (r ? r.photos.filter((p) => (p.oiId || '') === id) : []);
  const voicesOf = (id) => (r ? (r.voices || []).filter((x) => (x.oiId || '') === id) : []);
  const free = photosOf('');
  const freeVoices = voicesOf('');
  if (r && (r.note || free.length || (r.scans || []).length || (r.contacts || []).length || freeVoices.length)) {
    const sub = [r.note ? 'заметка' : '', (r.contacts || []).length ? 'контакты' : '', (r.scans || []).length ? 'сканы' : ''].filter(Boolean).join(', ');
    items.push({ id: OBJ, kind: 'obj', label: 'Объект в целом', sub: sub || 'снимки', photos: free, voices: freeVoices, values: 0, diffs: 0 });
  }
  ownOis(rec).forEach((oi) => {
    // Сводка — по текущим осмотрщикам ОИ: ОИ передали или назначение сняли — разные значения пересчитываются.
    if (r && r.people) syncSummary(typeId, rec.id, oi.id);
    const cmp = compareOf(typeId, rec, oi, r);
    // ОИ из подтверждённого выявленного (origin 'found') ни в одно назначение не входил — его осмотр это законченные
    // назначения объекта: иначе он «не назначен», принять его нельзя и «Принять осмотр» не пройдёт никогда.
    const by = oi.origin === 'found' ? list.filter((a) => a.state === 'done') : list.filter((a) => coversOi(a, oi.id));
    // Механизмы — по описи (решение 04.11.2026 «Истина - опись»): осмотрены, когда отмечены все единицы.
    const mech = oi.card === 'mech' ? mechProgress(oi, r && r.assets && r.assets[oi.id]) : null;
    const x = { id: oi.id, kind: 'oi', oi, label: oiLabel(oi), by, cmp, photos: photosOf(oi.id), voices: voicesOf(oi.id), values: cmp.length,
      diffs: cmp.filter((c) => c.diff).length, done: by.some((a) => a.state === 'done') || !!(mech && mech.done), mech, review: reviewOf(typeId, rec.id, oi.id) };
    x.team = teamOf(typeId, rec, oi, r, by, x.photos, x.voices);
    if (x.team) {
      x.conflicts = mergeOf(typeId, rec.id, oi.id).conflicts;
      const c = x.team.filter((t) => t.has);
      x.done = c.length > 0 && c.every((t) => t.done);
    }
    x.stage = x.team ? coStage(x) : stageOf(x);
    items.push(x);
  });
  // Автомобиль, выявленный на месте, но не сохранённый осмотрщиком (tasks.js, addFoundCar), — не показывается.
  ((r && r.found) || []).filter((f) => !f.unsaved).forEach((f) => items.push({ id: f.id, kind: 'found', found: f, label: oiLabel(f), photos: photosOf(f.id), voices: voicesOf(f.id), values: 0, diffs: 0 }));
  // Разобранное (foundDecided): отклонённое и подтверждённый автомобиль — строкой с решением; снимки остаются
  // («Любые фото с осмотров - важная информация»). Подтверждённые здание и ТС — строками ОИ выше.
  ((r && r.foundDecided) || []).filter((f) => !f.decision.oiId).forEach((f) => items.push({ id: f.id, kind: 'found', found: f, decision: f.decision, label: oiLabel(f), photos: photosOf(f.id), voices: voicesOf(f.id), values: 0, diffs: 0 }));
  return items;
}
// ОИ, которые принимаются: все ОИ объекта (решение пользователя 04.12.2026 «На приемке нужны все ОИ» — запись графа
// tz-mehanizmy-kartochki-iz-opisi-osmotrschik-gruppiruet-cod-validiruet). Досрочно направлены выбранные ОИ
// (kernel/earlyInspection.js) — только они: остальные на осмотр не направляли.
export function toAccept(items, rec) {
  const e = rec ? earlyOf(rec) : null;
  const scope = e && e.state === 'sent' && (e.oiIds || []).length ? new Set(e.oiIds) : null;
  return items.filter((x) => x.kind === 'oi' && (!scope || scope.has(x.id)));
}
// Что держит приёмку, кроме ОИ (решение 04.12.2026 «И да, ждем»): сканы объекта без разбора и пересъёмки, которые
// ещё не пришли (kernel/scanQueue.js).
export function scansHolding(typeId, rec) {
  const wait = scanQueue({ state: 'wait' }).filter((x) => x.typeId === typeId && x.ocId === rec.id).length;
  return { wait, retake: retakesOf(typeId, rec.id).length };
}

// Пустой ОИ — ни снимка, ни голосовой, ни значения, ни отметки по описи: принять нельзя
// (решение пользователя 06.11.2026 «Запрещать»), только вернуть на доосмотр.
export const isEmptyOi = (x) => !x.photos.length && !(x.voices || []).length && !x.values && !(x.mech && (x.mech.seen + x.mech.missing));

// Шкала ОИ от приёмки ЦОД (решение 06.11.2026 «Шаг — по приёмке ЦОД»): принят — «Осмотрено»,
// возвращён на доосмотр — снова «Заполнено». Только с этих шагов: «Оценено» не трогаем.
// ОИ-сама запись (ТС, механизмы — ocSelf) своей шкалы не имеет: у неё шкала ОЦ.
export const OI_DONE = OI_FLOW.main[2];
export const OI_FILLED = OI_FLOW.main[1];
export function stepOi(oi, to) {
  if (!oi || oi.ocSelf) return;
  const cur = oiStageOf(oi);
  if (to === OI_DONE ? OI_FLOW.main.indexOf(cur) < OI_FLOW.main.indexOf(OI_DONE) : cur === OI_DONE) oi.stage = to;
}

function summaryHTML(rec, list, items, r) {
  const ois = toAccept(items, rec);
  const accepted = ois.filter((x) => x.stage.key === 'accepted').length;
  const diffs = items.reduce((s, x) => s + (x.diffs || 0), 0);
  const photos = r ? r.photos.length : 0;
  const scans = (r && r.scans) || [];
  const waitScans = scans.filter((s) => !(s.review && s.review.state)).length;
  const found = ((r && r.found) || []).filter((f) => !f.unsaved).length; // неразобранное: разобранное — в foundDecided
  // Удалено осмотрщиком на телефоне после отправки — в системе остаётся с пометкой (решение 03.11.2026: «Система копит всё»).
  const deleted = r ? [...(r.photos || []), ...(r.voices || []), ...(r.scans || [])].filter((x) => x.deletedByInspector).length : 0;
  const outcome = r && r.outcome;
  const stat = (n, label, warn = false) => `<span class="ir-stat ${warn && n && n !== '0' ? 'warn' : ''}"><b>${n}</b> ${esc(label)}</span>`;
  const people = [...new Set(list.map((a) => a.person))];
  return `<div class="card t-blue ir-sum">
    <div class="ir-sum-who">${people.length ? `<span class="ir-sum-a">Осматривал${people.length > 1 ? 'и' : ''}: <b>${esc(people.join(', '))}</b></span>`
      : '<span class="ir-muted">Назначений на осмотр нет — внесено без назначения</span>'}
      <span class="ir-sum-a">Статус объекта: <b>${esc(rec.status || '—')}</b></span></div>
    <div class="ir-sum-stats">
      ${stat(`${accepted} из ${ois.length}`, 'ОИ принято')}
      ${stat(diffs, plural(diffs, 'расхождение', 'расхождения', 'расхождений'), true)}
      ${stat(num(photos), plural(photos, 'снимок', 'снимка', 'снимков'))}
      ${scans.length ? stat(`${waitScans} из ${scans.length}`, 'сканов ждут разбора', waitScans > 0) : ''}
      ${found ? stat(found, 'выявлено на осмотре', true) : ''}
      ${deleted ? stat(deleted, 'удалено осмотрщиком на телефоне', true) : ''}
    </div>
    ${outcome ? `<div class="ir-sum-who"><span class="ir-sum-a">Осмотр не состоялся: <b>${esc(outcome.reason)}</b>${outcome.note ? ` — ${esc(outcome.note)}` : ''}</span>
      <span class="ir-muted">${esc(outcome.by)} · ${esc(ddmm(outcome.at))}</span></div>` : ''}
  </div>`;
}

// --- таблицы: оформление и перегородки столбцов — как в таблицах карточки ОЦ ---
// Рамка-обёртка .ir-frame (как .cs-scroll карточки), общая .tbl ядра,
// перегородки — kernel/columns.js (colGroupHTML, resizeGripHTML); ширины держит
// состояние вкладки (v.colW[таблица]), во время перетаскивания — переменные
// --cw-* на рамке.
const NAV_COLS = [
  { key: 'n-obj', label: 'Объект', width: 180 },
  { key: 'n-st', label: 'Приёмка', width: 132 },
  { key: 'n-val', label: 'Знач.', width: 58, num: true, title: 'Значений осмотра' },
  { key: 'n-ph', label: 'Снимк.', width: 62, num: true, title: 'Снимков' },
  { key: 'n-vo', label: 'Голос.', width: 58, num: true, title: 'Голосовые заметки' },
  { key: 'n-diff', label: 'Расх.', width: 56, num: true, title: 'Расхождений с карточкой' },
];
// Четыре столбца в ширину правой панели (аудит этапа 1, 23.11.2026: «На осмотре» обрезалось, «В карточку» уходило за
// край): решение — в столбце «Сверка» под пометкой.
const CMP_COLS = [
  { key: 'c-f', label: 'Поле', width: 170 },
  { key: 'c-card', label: 'В карточке', width: 150 },
  { key: 'c-insp', label: 'На осмотре', width: 150 },
  { key: 'c-chk', label: 'Сверка', width: 124 },
];
const headHTML = (cols) => `<thead><tr>${cols.map((c, i) => `<th data-col="${c.key}" class="${c.num ? 'num' : ''}"${c.title ? ` title="${esc(c.title)}"` : ''}>${colLabelHTML(c)}${resizeGripHTML(c, i === cols.length - 1)}</th>`).join('')}</tr></thead>`;

// «Что осмотрено» — таблица, строка выбирает (кнопка в первой ячейке — для
// клавиатуры, щелчок по строке — для мыши).
// ОИ без назначения и без внесённого — скрыты, пока не попросят («Все ОИ»): иначе у объекта с десятком литер список
// вытеснял сверку выбранного за край экрана (аудит этапа 1, 23.11.2026). Выбранный виден всегда.
const untouched = (x) => x.kind === 'oi' && !x.by.length && !x.values && !x.photos.length && !(x.voices || []).length;
function navHTML(all, sel, v) {
  const quiet = all.filter((x) => untouched(x) && x.id !== sel).length;
  const items = v.allOi ? all : all.filter((x) => !untouched(x) || x.id === sel);
  return `<section class="card t-blue ir-nav" aria-label="Что осмотрено">
    <div class="card-head"><h3>Что осмотрено</h3><span class="hint">${items.length}</span>
      ${quiet ? `<button type="button" class="btn btn-ghost btn-sm ir-all" data-ir-all aria-pressed="${!!v.allOi}">${v.allOi ? 'Только осмотренные' : `Все ОИ · ещё ${quiet} без осмотра`}</button>` : ''}</div>
    <div class="card-pad"><div class="ir-frame" data-ir-tbl="nav"><table class="tbl ir-tbl ir-nav-tbl">${colGroupHTML(NAV_COLS, v.colW.nav)}${headHTML(NAV_COLS)}
      <tbody>${items.map((x) => {
    const st = x.kind === 'oi' ? stagePill(x.stage) + (x.mech && x.mech.total ? `<span class="ir-muted ir-mech">по описи: осмотрено ${x.mech.seen + x.mech.missing} из ${x.mech.total}${x.mech.missing ? ` · не найдено ${x.mech.missing}` : ''}${x.mech.broken ? ` · нерабочих ${x.mech.broken}` : ''}${x.mech.repair ? ` · в ремонте ${x.mech.repair}` : ''}</span>` : '') : x.kind === 'found' ? (x.decision ? `<span class="pill ir-st ir-st-${x.decision.state === 'rejected' ? 'gray' : 'ok'}">${x.decision.state === 'rejected' ? 'отклонено' : 'подтверждено'}</span>` : '<span class="pill ir-st ir-st-warn">выявлено</span>') : `<span class="ir-muted">${esc(x.sub)}</span>`;
    const n = (k) => (k ? num(k) : '<span class="ir-muted">—</span>');
    return `<tr class="${x.id === sel ? 'on' : ''}" data-ir-row="${esc(x.id)}">
        <td class="ir-f"><button type="button" class="ir-rowbtn" data-ir-sel="${esc(x.id)}" aria-current="${x.id === sel}">${esc(x.label)}</button></td>
        <td>${st}</td><td class="num">${n(x.values)}</td><td class="num">${n(x.photos.length)}</td><td class="num">${n(x.voices.length)}</td>
        <td class="num">${x.diffs ? `<b class="ir-diff-n">${x.diffs}</b>` : n(0)}</td></tr>`;
  }).join('')}</tbody></table></div></div></section>`;
}

// Снимки выбранного — для просмотрщика карточки (kernel/inspectionTab.js,
// inspectionViewerCtx): держатель того же вида, что у ОИ, — photos
// {категория: число} и photoFiles {категория: [снимок]}; пометка
// inspectionPhotos — читать его ядру самому и не давать переносить к литере.
function holder(typeId, rec) {
  const v = viewOf(typeId + '|' + rec.id);
  const r = peekResults(typeId, rec.id);
  // Модуль рисует просмотрщик раньше вкладки — демо дописывается и здесь.
  if (completeRichDemo(r, rec)) scheduleSave();
  const items = itemsOf(typeId, rec, r, assignsOf(typeId, rec.id));
  const item = items.find((x) => x.id === v.sel) || items.find((x) => x.kind === 'oi' && x.stage.key === 'wait') || items[0];
  const h = { id: `insp:${typeId}|${rec.id}|${item ? item.id : ''}`, name: item ? `Снимки осмотра · ${item.label}` : 'Снимки осмотра',
    letter: '', inspectionPhotos: true, photos: {}, photoFiles: {}, docs: [] };
  (item ? item.photos : []).filter((p) => !(item.team && v.who) || p.by === v.who).forEach((p) => {
    const c = p.cat || 'Прочее';
    h.photos[c] = (h.photos[c] || 0) + 1;
    (h.photoFiles[c] = h.photoFiles[c] || []).push({ id: p.id, name: p.name || c, dataUrl: p.dataUrl || '', at: p.at, by: p.by, turn: p.turn || 0 });
  });
  return h;
}

function compareHTML(cmp, v) {
  if (!cmp.length) return '<p class="ir-muted">Значений осмотра нет.</p>';
  const diffs = cmp.filter((x) => x.diff).length;
  const rows = (v.only ? cmp.map((x, i) => [x, i]).filter(([x]) => x.diff) : cmp.map((x, i) => [x, i]));
  const grouped = new Set(cmp.map((x) => x.group)).size > 1;
  const chk = (x) => (x.fell ? '<span class="pill ir-pill-warn" title="Меньше, чем в карточке: счётчик не может уменьшиться">меньше</span>' : x.diff ? '<span class="pill ir-pill-warn">расходится</span>'
    : x.grew ? `<span class="ir-muted">+${x.grew.toLocaleString('ru-RU')} с данных карточки</span>` : x.card ? '<span class="ir-ok">совпадает</span>' : '<span class="ir-muted">в карточке нет</span>');
  const act = (x, i) => (x.path && norm(x.insp) !== norm(x.card)
    ? `<button type="button" class="btn btn-ghost btn-sm ir-apply" data-ir-apply="${i}" title="Записать «${esc(x.insp)}» в карточку">В карточку</button>` : '');
  return `<div class="ir-cmp-head"><p class="ir-sub">Сверка <b>${cmp.length}</b>${diffs ? ` · <span class="ir-diff-n">расхождений ${diffs}</span>` : ''}</p>
      <label class="ir-only"><input type="checkbox" data-ir-only ${v.only ? 'checked' : ''} ${diffs ? '' : 'disabled'}> только расхождения</label></div>
    <div class="ir-frame" data-ir-tbl="cmp"><table class="tbl ir-tbl ir-cmp">${colGroupHTML(CMP_COLS, v.colW.cmp)}${headHTML(CMP_COLS)}
      <tbody>${rows.map(([x, i], k) => `${grouped && (k === 0 || rows[k - 1][0].group !== x.group) ? `<tr class="ir-grp"><th colspan="4" scope="colgroup">${esc(x.group)}</th></tr>` : ''}<tr class="${x.diff ? 'diff' : ''}">
        <td class="ir-f" data-l="Поле">${esc(x.label)}</td><td data-l="В карточке">${x.card ? esc(x.card) : '<span class="ir-muted">—</span>'}</td><td data-l="На осмотре"><b>${esc(x.insp)}</b></td>
        <td data-l="Сверка"><div class="ir-chk">${chk(x)}${act(x, i)}</div></td></tr>`).join('') || '<tr><td colspan="4" class="ir-muted">Расхождений нет.</td></tr>'}</tbody>
    </table></div>`;
}

// Голосовые заметки осмотрщика (решение 16.10.2026 «Голосовые заметки тоже»;
// 02.11.2026 «Нужно уметь их слушать»): плеер браузера на месте, кто и когда
// записал, длительность. Файл недоступен (запись не пережила перезагрузку в
// макете) — так и сказано, а не пустой плеер.
const durText = (sec) => (sec > 0 ? `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}` : '');
export function voicesHTML(list) {
  if (!list || !list.length) return '';
  return `<p class="ir-sub">Голосовые заметки <b>${list.length}</b></p>
    <ul class="ir-voices">${list.map((x, i) => `<li class="ir-voice">
      <span class="ir-voice-n">${i + 1}</span>
      ${x.dataUrl ? `<audio controls preload="metadata" src="${esc(x.dataUrl)}" aria-label="Голосовая заметка ${i + 1}"></audio>` : '<span class="ir-muted">файл записи недоступен</span>'}
      <span class="ir-voice-m">${esc([x.by, dt(x.at), durText(x.dur)].filter(Boolean).join(' · '))}</span></li>`).join('')}</ul>`;
}

function objectHTML(typeId, ocId, r) {
  const scans = (r && r.scans) || [];
  const state = (s) => (s.review && s.review.state) || 'wait';
  return [
    r && r.note ? `<p class="ir-sub">Заметка осмотрщика</p><p class="ir-note">${esc(r.note)}</p>` : '',
    r && (r.contacts || []).length ? `<p class="ir-sub">Контакты с осмотра</p><ul class="ir-plain">${r.contacts.map((c) => `<li>${esc([c.name, c.role, c.phone].filter(Boolean).join(' · '))}</li>`).join('')}</ul>` : '',
    voicesHTML(((r && r.voices) || []).filter((x) => !x.oiId)),
    scans.length ? `<p class="ir-sub">Сканы документов <b>${scans.length}</b></p>
      <ul class="ir-plain">${scans.map((s) => `<li><a class="btn btn-ghost btn-sm" href="#/scans?${state(s) !== 'wait' ? `state=${esc(state(s))}&` : ''}key=${encodeURIComponent(scanKey(typeId, ocId, s.id))}">${esc(s.title || 'Документ с осмотра')} →</a>
        <span class="pill pill-gray">${esc(scanStateLabel(state(s)))}</span> <span class="ir-muted">${esc(ddmm(s.at))}</span></li>`).join('')}</ul>` : '',
  ].join('') || '<p class="ir-muted">Кроме снимков, по объекту в целом ничего не внесено.</p>';
}

function detailHTML(typeId, rec, r, item, v, anyDone) {
  if (!item) return '<div class="card ir-det"><div class="card-pad ir-muted">Выберите в таблице выше, что смотреть.</div></div>';
  if (item.kind === 'obj') {
    return `<div class="card t-slate ir-det"><div class="card-head"><h3>Объект в целом</h3></div><div class="card-pad">${objectHTML(typeId, rec.id, r)}</div></div>`;
  }
  if (item.kind === 'found') {
    const f = item.found;
    return `<div class="card t-amber ir-det" data-found="${esc(item.id)}"><div class="card-head"><h3>${esc(item.label)}</h3><span class="hint">выявлено на осмотре</span></div>
      <div class="card-pad">${anyDone ? foundDecisionHTML(item, v) : ''}${anyDone ? `<dl class="ir-kv">
        ${[['Где', f.where], ['Кто выявил', f.foundBy], ['Когда', f.foundAt], ['Источник', f.source && f.source.label], ['Описание', f.note]]
          .filter(([, x]) => x).map(([l, x]) => `<div><dt>${esc(l)}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>${voicesHTML(item.voices)}`
        : '<p class="ir-muted">Выявленное показывается после завершения осмотра.</p>'}</div></div>`;
  }
  const by = item.by.length ? item.by.map((a) => `<span class="ir-sum-a"><b>${esc(a.person)}</b> ${statePill(a)}${a.doneAt ? ` <span class="ir-muted">${esc(ddmm(a.doneAt))}</span>` : ''}</span>`).join('')
    : '<span class="ir-muted">на этот ОИ осмотр не назначен</span>';
  const rv = item.review;
  const note = rv && rv.state === 'returned' ? `<p class="ir-ret">Возвращён на доосмотр ${esc(dt(rv.at))}${rv.by ? ` · ${esc(rv.by)}` : ''}: ${esc(rv.reason || '')}</p>`
    : rv && rv.state === 'accepted' ? `<p class="ir-acc">Принят ${esc(dt(rv.at))}${rv.by ? ` · ${esc(rv.by)}` : ''}</p>` : '';
  if (item.team) {
    const who = item.team.find((t) => t.person === v.who);
    const cmp = who ? compareOf(typeId, rec, item.oi, r, who.vals) : item.cmp;
    const voices = who ? item.voices.filter((x) => x.by === who.person) : item.voices;
    return `<div class="card t-teal ir-det" data-oi="${esc(item.id)}"><div class="card-head"><h3>${esc(item.label)}</h3>${stagePill(item.stage)}</div>
      <div class="card-pad">${note}${teamHTML(item, v)}${conflictsHTML(typeId, rec, item, r)}
        <div class="ir-who" role="group" aria-label="Чьи данные">${[['', 'Сводка'], ...item.team.filter((t) => t.has).map((t) => [t.person, t.person])]
          .map(([k, l]) => `<button type="button" class="btn btn-sm ${v.who === k ? 'btn-primary' : 'btn-ghost'}" data-ir-who="${esc(k)}" aria-pressed="${v.who === k}">${esc(l)}</button>`).join('')}</div>
        ${voicesHTML(voices)}${compareHTML(cmp, v)}</div></div>`;
  }
  return `<div class="card t-teal ir-det" data-oi="${esc(item.id)}"><div class="card-head"><h3>${esc(item.label)}</h3>${stagePill(item.stage)}<span class="ir-det-by">${by}</span></div>
    <div class="card-pad">${note}${voicesHTML(item.voices)}${compareHTML(item.cmp, v)}</div></div>`;
}

// Осмотрщики ОИ: ход осмотра, что внёс, решение ЦОД по его данным — принять или вернуть ему.
function teamHTML(item, v) {
  const n = (k) => (k ? num(k) : '<span class="ir-muted">—</span>');
  const decision = (t) => {
    if (!t.has) return '<span class="ir-muted" title="По ОИ ничего не внесено — приёмку не держит">не вносил</span>';
    const pill = t.back ? `<span class="pill ir-st ir-st-warn" title="${esc(t.rv.reason || '')}">на доосмотре</span>`
      : t.ok ? '<span class="pill ir-st ir-st-ok">принят</span>' : '';
    const acts = item.review && item.review.state === 'accepted' ? ''
      : `${t.ok ? '' : `<button type="button" class="btn btn-ghost btn-sm" data-ir-p-accept="${esc(t.person)}">Принять</button>`}
        ${t.back ? '' : `<button type="button" class="btn btn-ghost btn-sm ir-btn-warn" data-ir-p-return="${esc(t.person)}">Вернуть…</button>`}`;
    return `<div class="ir-chk">${pill}${acts}</div>`;
  };
  return `<p class="ir-sub">Осмотрщики <b>${item.team.length}</b></p>
    <div class="ir-frame"><table class="tbl ir-tbl ir-team">
      <thead><tr><th>Осмотрщик</th><th>Осмотр</th><th class="num" title="Значений осмотра">Знач.</th><th class="num" title="Снимков">Снимк.</th><th>Решение</th></tr></thead>
      <tbody>${item.team.map((t) => `<tr data-ir-person="${esc(t.person)}"><td class="ir-f">${esc(t.person)}</td>
        <td>${t.assigns.map(statePill).join(' ')}</td><td class="num">${n(t.values)}</td><td class="num">${n(t.photos)}</td><td>${decision(t)}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

// Разные значения у осмотрщиков: поле, значение каждого; ЦОД выбирает, чьё идёт в сводку.
function conflictsHTML(typeId, rec, item, r) {
  const list = item.conflicts || [];
  if (!list.length) return '';
  const labels = new Map(compareSections(typeId, item.oi, (r && r.assets && r.assets[item.oi.id]) || {}).flatMap((s) => s.fields).map((f) => [f.key, f.label]));
  const people = item.team.filter((t) => t.has).map((t) => t.person);
  const left = list.filter((x) => !x.pick).length;
  return `<p class="ir-sub">Разные значения <b>${list.length}</b>${left ? ` · <span class="ir-diff-n">не выбрано ${left}</span>` : ''}</p>
    <div class="ir-frame"><table class="tbl ir-tbl ir-conf">
      <thead><tr><th>Поле</th>${people.map((p) => `<th>${esc(p)}</th>`).join('')}</tr></thead>
      <tbody>${list.map((x, i) => `<tr class="${x.pick ? '' : 'diff'}"><td class="ir-f">${esc(labels.get(x.path) || x.path)}</td>
        ${people.map((p) => (p in x.by ? `<td><button type="button" class="btn btn-sm ${x.pick === p ? 'btn-primary' : 'btn-ghost'}" data-ir-pick="${i}|${esc(p)}" aria-pressed="${x.pick === p}"
          title="${x.pick === p ? 'Выбрано в сводку' : 'Взять в сводку'}">${esc(shown(x.by[p]) || '—')}</button></td>` : '<td><span class="ir-muted">—</span></td>')).join('')}</tr>`).join('')}</tbody>
    </table></div>`;
}

// Подвал решений: по выбранному ОИ и по осмотру целиком. Кнопки — явные:
// главное залито, остальное в рамке (btn-primary / btn-ghost ядра).
function footHTML(rec, items, item, v) {
  const oi = item && item.kind === 'oi' ? item : null;
  const msg = v.msg ? `<p class="ir-msg ${v.tone === 'ok' ? 'ok' : 'warn'}" role="status">${esc(v.msg)}</p>` : '';
  const ret = oi && v.returning ? `<div class="ir-ret-form">
      <label class="ir-ret-l" for="ir-reason">Причина возврата «${esc(oi.label)}»${v.retWho ? ` — ${esc(v.retWho)}` : oi.team ? ` — ${esc(oi.team.filter((t) => t.has).map((t) => t.person).join(', '))}` : ''}</label>
      <textarea id="ir-reason" class="input" rows="2" maxlength="500" data-ir-reason placeholder="Что доснять или проверить на месте">${esc(v.reason)}</textarea>
      <div class="ir-foot-row"><button type="button" class="btn btn-primary" data-ir-return-go>Вернуть осмотрщику</button>
        <button type="button" class="btn btn-ghost" data-ir-return-cancel>Отмена</button></div></div>` : '';
  const accepted = oi && oi.stage.key === 'accepted';
  const left = oi && !v.returning ? `<div class="ir-foot-row">
      <button type="button" class="btn ${accepted ? 'btn-ghost' : 'btn-primary'}" data-ir-accept>${accepted ? '✓ Принят' : 'Принять ОИ'}</button>
      <button type="button" class="btn btn-ghost ir-btn-warn" data-ir-return>Вернуть на доосмотр…</button></div>` : '';
  const ois = toAccept(items, rec);
  const done = ois.filter((x) => x.stage.key === 'accepted').length;
  return `<div class="ir-foot" role="region" aria-label="Решения по осмотру">
    ${msg}${ret}
    <div class="ir-foot-bar">${left}
      <div class="ir-foot-row ir-foot-all"><span class="ir-muted">Принято ОИ: <b>${done} из ${ois.length}</b></span>
        <button type="button" class="btn btn-primary" data-ir-accept-all>Принять осмотр</button></div>
    </div>
  </div>`;
}

function render(typeId, rec) {
  const key = typeId + '|' + rec.id;
  const v = viewOf(key);
  const list = assignsOf(typeId, rec.id);
  const r = peekResults(typeId, rec.id);
  // Демо объекта среза: значения и снимки по ОИ — когда карточка собрана.
  if (completeRichDemo(r, rec)) scheduleSave();
  const items = itemsOf(typeId, rec, r, list);
  // Пришли из карточки ОИ («Результаты осмотра» в строке осмотра) — выбран этот ОИ.
  const focus = takeInspectionFocus(key);
  if (focus && items.some((x) => x.id === focus)) Object.assign(v, { sel: focus, returning: false, reason: '', msg: '' });
  if (!items.some((x) => x.id === v.sel)) {
    v.sel = (items.find((x) => x.kind === 'oi' && x.stage.key === 'wait') || items.find((x) => x.kind === 'oi' && (x.values || x.photos.length)) || items[0] || {}).id || '';
  }
  const item = items.find((x) => x.id === v.sel);
  const anyDone = list.some((a) => a.state === 'done') || !!(r && r.done);
  return `<div class="ir" data-ir-key="${esc(key)}">
    ${summaryHTML(rec, list, items, r)}
    ${items.length ? `<div class="ir-grow">${navHTML(items, v.sel, v)}${detailHTML(typeId, rec, r, item, v, anyDone)}${footHTML(rec, items, item, v)}</div>`
      : `<div class="empty ir-empty">${list.length ? 'Осмотр назначен, на осмотре пока ничего не внесено.' : 'По объекту осмотров не было.'}</div>`}
  </div>`;
}

// --- действия ---------------------------------------------------------------
function ctxOf(el) {
  const [typeId, ocId] = el.dataset.irKey.split('|');
  const t = getType(typeId);
  const rec = t && t.records.loadRecord(ocId);
  if (!rec) return null;
  const v = viewOf(el.dataset.irKey);
  const items = itemsOf(typeId, rec, peekResults(typeId, ocId), assignsOf(typeId, ocId));
  return { typeId, rec, v, items, item: items.find((x) => x.id === v.sel) };
}
// Перерисовка — всей карточки (kernel/boot.js, inside:redraw): просмотрщик
// слева рисует модуль, и снимки выбранного должны смениться и там. Фокус
// возвращается на ту же кнопку.
function rerender(el) {
  const focus = document.activeElement && el.contains(document.activeElement) ? focusKey(document.activeElement) : '';
  window.dispatchEvent(new CustomEvent('inside:redraw'));
  if (!focus) return;
  requestAnimationFrame(() => setTimeout(() => {
    const back = document.querySelector(`.ir ${focus}`);
    if (back) back.focus();
  }, 0));
}
const FOCUS_ATTRS = ['data-ir-sel', 'data-ir-only', 'data-ir-reason', 'data-ir-accept', 'data-ir-return', 'data-ir-apply', 'data-ir-who', 'data-ir-pick', 'data-ir-p-accept', 'data-ir-p-return'];
const focusKey = (n) => FOCUS_ATTRS.filter((a) => n.hasAttribute(a))
  .map((a) => `[${a}${n.getAttribute(a) ? `="${CSS.escape(n.getAttribute(a))}"` : ''}]`)[0] || '';

const say = (v, msg, tone = 'warn') => Object.assign(v, { msg, tone });

// Записать значение осмотра в поле карточки (ответ «В карточку» по полю).
// Механизмы-ОЦ: ОИ «mech» — копия rec.mech (tasks.js, selfMech), пишем в саму
// запись. Журнал правок карточки ловит изменение сам (снимок модуля), событие
// осмотра говорит, откуда значение.
export function applyToCard(c, row) {
  const oi = c.item.oi;
  const target = oi.ocSelf && oi.card === 'mech' ? c.rec.mech : oi;
  const keys = row.path.split('.');
  const last = keys.pop();
  const box = keys.reduce((o, k) => (o[k] = o[k] && typeof o[k] === 'object' ? o[k] : {}), target);
  box[last] = Array.isArray(box[last]) || row.multi ? row.insp.split(/,\s*/).filter(Boolean) : row.insp;
  c.rec.updatedAt = localIso();
  scheduleSave();
  logEvent('applied', null, { typeId: c.typeId, ocId: c.rec.id, oiId: oi.id, text: `${row.label}: ${row.card || '—'} → ${row.insp}` });
  changed();
}

// --- Разбор выявленного (запись графа vyyavlennye-na-osmotre-zdaniya-neutverzhdennaya-litera-razbor-v-kartoc;
// пользователь 04.12.2026 на вопрос «Должна ли приёмка ждать, пока разберут выявленное и проверят сканы?» — «И да,
// ждем»). ЦОД подтверждает: здание — ОИ «Здание» состава объекта без буквы литеры («Выявленное называем по факту»),
// ТС — ОИ «Транспортное средство»; id — тот же, что у черновика: снимки, голосовые и значения осмотра остаются при
// нём, ЦОД дополняет сведения («В карточку») и принимает ОИ как обычный. Автомобиль, выявленный на месте, получает
// только отметку: станет ли он карточкой ТС — решение серверной версии (osmotr.js, «Автомобили, выявленные на
// месте»). Отклоняет — с причиной; снимки остаются. Разобранное уходит из черновиков (r.found) в r.foundDecided —
// у осмотрщика оно больше не черновик.
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: подтверждение — одна транзакция (ОИ в записи и решение в результатах осмотра), с журналом;
// объединение повторов (одно здание выявили дважды) — вручную, как решено 15.10.2026.
function foundDecisionHTML(item, v) {
  const d = item.decision;
  if (d) {
    return d.state === 'rejected'
      ? `<p class="ir-ret">Отклонено ${esc(dt(d.at))}${d.by ? ` · ${esc(d.by)}` : ''}: ${esc(d.reason || '')}</p>`
      : `<p class="ir-acc">Подтверждено ${esc(dt(d.at))}${d.by ? ` · ${esc(d.by)}` : ''}</p>`;
  }
  if (v.rejecting) {
    return `<div class="ir-ret-form ir-found-form">
      <label class="ir-ret-l" for="ir-reason">Причина отклонения «${esc(item.label)}»</label>
      <textarea id="ir-reason" class="input" rows="2" maxlength="500" data-ir-reason placeholder="Например: повтор литеры Б, временный навес">${esc(v.reason)}</textarea>
      <div class="ir-foot-row"><button type="button" class="btn btn-primary" data-ir-found-no-go>Отклонить</button>
        <button type="button" class="btn btn-ghost" data-ir-found-no-cancel>Отмена</button></div></div>`;
  }
  const what = item.found.car ? 'Подтвердить' : 'Подтвердить — в состав';
  return `<div class="ir-foot-row ir-found-acts">
      <button type="button" class="btn btn-primary" data-ir-found-ok>${what}</button>
      <button type="button" class="btn btn-ghost ir-btn-warn" data-ir-found-no>Отклонить…</button></div>`;
}

export function decideFound(c, f, patch) {
  const r = peekResults(c.typeId, c.rec.id);
  const i = r.found.indexOf(f);
  if (i >= 0) r.found.splice(i, 1);
  if (!Array.isArray(r.foundDecided)) r.foundDecided = [];
  r.foundDecided.push({ ...f, decision: { ...patch, by: session.state.person || '', at: new Date().toISOString() } });
  scheduleSave();
  logEvent('found-' + patch.state, null, { typeId: c.typeId, ocId: c.rec.id, oiId: f.id, text: oiLabel(f) + (patch.reason ? ': ' + patch.reason : '') });
  changed();
}

export function confirmFound(c, f) {
  let oi = null;
  if (f.card === 'building') {
    oi = newBuildingOi(c.rec, { label: f.name || 'Здание', card: 'building', residential: !!f.residential, litKind: f.litKind || '' }, { nextId: () => f.id, letter: '' });
    if (f.name) oi.name = f.name;
    if (f.landId) oi.landId = f.landId;
  } else if (f.card === 'vehicle' && !f.car) {
    oi = createVehicleOi({ id: f.id, flags: { entered: false, matched: false } });
    oi.vehicle = { ...oi.vehicle, ...JSON.parse(JSON.stringify(f.vehicle || {})) };
    if (f.name) oi.name = f.name;
  }
  if (oi) {
    Object.assign(oi, { origin: 'found', foundBy: f.foundBy || '', foundAt: f.foundAt || '' });
    c.rec.oi = [...(c.rec.oi || []), oi];
    c.rec.updatedAt = localIso();
  }
  decideFound(c, f, { state: 'confirmed', oiId: oi ? oi.id : '' });
  return oi;
}

// Совместный осмотр: приняты данные всех, кто по ОИ что-то внёс, и выбраны разные значения — ОИ принят.
function refresh(c) {
  const items = itemsOf(c.typeId, c.rec, peekResults(c.typeId, c.rec.id), assignsOf(c.typeId, c.rec.id));
  return { ...c, items, item: items.find((x) => x.id === c.v.sel) };
}
function coDone(c) {
  const x = refresh(c).item;
  if (!x || !x.team) return false;
  if (x.review && x.review.state === 'accepted') return true;
  const team = x.team.filter((t) => t.has);
  if (!team.length || !team.every((t) => t.ok) || (x.conflicts || []).some((y) => !y.pick)) return false;
  setReview(c.typeId, c.rec.id, x.id, { state: 'accepted', by: session.state.person });
  stepOi(x.oi, OI_DONE);
  c.rec.updatedAt = localIso();
  scheduleSave();
  logEvent('accepted', null, { typeId: c.typeId, ocId: c.rec.id, oiId: x.id, text: x.label });
  changed();
  return true;
}
function coLeft(x) {
  const wait = x.team.filter((t) => t.has && !t.ok).map((t) => t.person);
  const left = (x.conflicts || []).filter((y) => !y.pick).length;
  return [wait.length ? `Ждут приёмки: ${wait.join(', ')}.` : '', left ? `Выберите разные значения: ${left}.` : ''].filter(Boolean).join(' ');
}

export function acceptAll(c) {
  const need = toAccept(c.items, c.rec);
  const pending = need.filter((x) => x.stage.key !== 'accepted');
  if (!need.length) return say(c.v, 'Принимать нечего: у объекта нет ОИ.');
  if (pending.length) return say(c.v, `Осмотр принимается, когда приняты все ОИ. Не приняты: ${pending.map((x) => `${x.label} (${x.stage.label})`).join('; ')}.`);
  const wait = c.items.filter((x) => x.kind === 'found' && !x.decision);
  if (wait.length) return say(c.v, `Осмотр принимается после разбора выявленного. Не разобрано: ${wait.map((x) => x.label).join('; ')}.`);
  const sc = scansHolding(c.typeId, c.rec);
  if (sc.wait || sc.retake) {
    return say(c.v, `Осмотр принимается после разбора сканов. ${[sc.wait ? `Ждут разбора: ${sc.wait}` : '', sc.retake ? `ждут пересъёмки: ${sc.retake}` : ''].filter(Boolean).join(', ')}.`);
  }
  // Досрочно направленный объект: статус не ставится — флаг «Осмотр проведён досрочно» (kernel/earlyInspection.js).
  if (markEarlyDone(c.rec)) {
    scheduleSave();
    logEvent('inspection-accepted', null, { typeId: c.typeId, ocId: c.rec.id });
    changed();
    say(c.v, `Осмотр принят: «${EARLY_STATES.done.label}». Статус объекта не меняется — «${c.rec.status}».`, 'ok');
    window.dispatchEvent(new CustomEvent('inside:redraw'));
    return null;
  }
  // Принятый досрочно — «Осмотрен» только после обычного направления на осмотр (ТЗ 23.11.2026: «После повторного
  // направления на осмотр… сразу перевести в статус осмотрен»); до того статус не трогается.
  if ((earlyOf(c.rec) || {}).state === 'done' && EARLY_FROM.includes(c.rec.status || '')) {
    return say(c.v, `Осмотр уже принят: «${EARLY_STATES.done.label}». Статус «${DONE_STATUS}» — после направления на осмотр.`, 'ok');
  }
  const at = STATUS_MAIN.indexOf(c.rec.status);
  // Приёмка ЦОД — «Удостоверен после осмотра» (14.12.2026: «У нас перевод идет в осмотрен. Хотя есть статус удостоверен
  // после осмотра»); «Осмотрен» ставится раньше — когда осмотрщики сдали осмотр (kernel/inspections.js syncResp).
  const to = STATUS_MAIN.indexOf(AFTER_STATUS);
  if (at >= to) return say(c.v, `Все ОИ приняты. Статус уже «${c.rec.status}» — дальше по шкале, менять не нужно.`, 'ok');
  setRecStatus(c.rec, AFTER_STATUS);
  c.rec.updatedAt = localIso();
  scheduleSave();
  logEvent('inspection-accepted', null, { typeId: c.typeId, ocId: c.rec.id });
  changed();
  say(c.v, `Осмотр принят. Статус объекта: «${AFTER_STATUS}».`, 'ok');
  // Шапка карточки со шкалой статусов — перерисовка всей страницы.
  window.dispatchEvent(new CustomEvent('inside:redraw'));
  return null;
}

document.addEventListener('click', (e) => {
  const el = e.target.closest('.ir[data-ir-key]');
  if (!el) return;
  const c = ctxOf(el);
  if (!c) return;
  const { v } = c;
  const hit = (s) => e.target.closest(s);
  let n;
  if ((n = hit('[data-ir-sel]') || (!hit('button, a, input, select, textarea') && hit('[data-ir-row]')))) {
    Object.assign(v, { sel: n.dataset.irSel || n.dataset.irRow, returning: false, rejecting: false, reason: '', msg: '', who: '', retWho: '' });
  } else if (hit('[data-ir-all]')) {
    v.allOi = !v.allOi;
  } else if ((n = hit('[data-ir-apply]'))) {
    const row = c.item && c.item.cmp[+n.dataset.irApply];
    if (!row) return;
    applyToCard(c, row);
    say(v, `«${row.label}» в карточке: ${row.insp}.`, 'ok');
  } else if ((n = hit('[data-ir-who]'))) {
    v.who = n.dataset.irWho;
  } else if ((n = hit('[data-ir-pick]'))) {
    const [i, p] = [Number(n.dataset.irPick.split('|')[0]), n.dataset.irPick.split('|').slice(1).join('|')];
    const x = c.item && (c.item.conflicts || [])[i];
    if (!x) return;
    setPick(c.typeId, c.rec.id, c.item.id, x.path, p);
    logEvent('picked', null, { typeId: c.typeId, ocId: c.rec.id, oiId: c.item.id, text: `${x.path}: ${p} — ${shown(x.by[p])}` });
    changed();
    const fin = coDone(c);
    say(v, `В сводку — значение ${p}: ${shown(x.by[p])}. ${fin ? `«${c.item.label}» принят.` : coLeft(refresh(c).item)}`.trim(), 'ok');
  } else if ((n = hit('[data-ir-p-accept]'))) {
    const t = c.item && c.item.team && c.item.team.find((y) => y.person === n.dataset.irPAccept);
    if (!t) return;
    if (!t.done) say(v, `${t.person}: осмотр ещё идёт — принять можно, когда закончит.`);
    else if (!t.has) say(v, `${t.person}: по «${c.item.label}» ничего не внесено — принимать нечего.`);
    else {
      setPersonReview(c.typeId, c.rec.id, c.item.id, t.person, { state: 'accepted', by: session.state.person });
      logEvent('accepted', null, { typeId: c.typeId, ocId: c.rec.id, oiId: c.item.id, text: `${c.item.label} — ${t.person}` });
      changed();
      say(v, coDone(c) ? `Приняты данные: ${t.person}. «${c.item.label}» принят.` : `Приняты данные: ${t.person}. ${coLeft(refresh(c).item)}`, 'ok');
    }
  } else if ((n = hit('[data-ir-p-return]'))) {
    const t = c.item && c.item.team && c.item.team.find((y) => y.person === n.dataset.irPReturn);
    if (!t) return;
    if (!t.done) say(v, `${t.person}: осмотр ещё идёт — вернуть можно законченный осмотр.`);
    else Object.assign(v, { returning: true, retWho: t.person, msg: '' });
  } else if (hit('[data-ir-accept]') && c.item && c.item.team) {
    const x = c.item;
    const team = x.team.filter((t) => t.has);
    if (x.stage.key === 'accepted') say(v, `«${x.label}» уже принят.`, 'ok');
    else if (!team.length) say(v, `«${x.label}»: нет ни снимков, ни значений — принять нельзя. Верните на доосмотр с причиной.`);
    else if (!x.done) say(v, `«${x.label}»: осмотр ещё идёт у ${team.filter((t) => !t.done).map((t) => t.person).join(', ')} — принять можно, когда закончат.`);
    else {
      team.filter((t) => !t.ok).forEach((t) => setPersonReview(c.typeId, c.rec.id, x.id, t.person, { state: 'accepted', by: session.state.person }));
      logEvent('accepted', null, { typeId: c.typeId, ocId: c.rec.id, oiId: x.id, text: `${x.label} — ${team.map((t) => t.person).join(', ')}` });
      changed();
      const fin = coDone(c);
      say(v, fin ? `«${x.label}» принят.` : `Данные осмотрщиков приняты. ${coLeft(refresh(c).item)}`, fin ? 'ok' : 'warn');
    }
  } else if (hit('[data-ir-accept]')) {
    const x = c.item;
    if (x.stage.key === 'accepted') say(v, `«${x.label}» уже принят.`, 'ok');
    else if (!x.done) say(v, `«${x.label}»: ${x.by.length ? 'осмотр ещё идёт — принять можно, когда осмотрщик закончит' : 'осмотр не назначен — принимать нечего'}.`);
    else if (isEmptyOi(x)) say(v, `«${x.label}»: нет ни снимков, ни значений — принять нельзя. Верните на доосмотр с причиной.`);
    else {
      setReview(c.typeId, c.rec.id, x.id, { state: 'accepted', by: session.state.person });
      stepOi(x.oi, OI_DONE);
      c.rec.updatedAt = localIso();
      scheduleSave();
      logEvent('accepted', null, { typeId: c.typeId, ocId: c.rec.id, oiId: x.id, text: x.label });
      changed();
      say(v, `«${x.label}» принят.`, 'ok');
    }
  } else if (hit('[data-ir-return]')) {
    const x = c.item;
    if (!x.done) say(v, `«${x.label}»: ${x.by.length ? 'осмотр ещё идёт — вернуть можно законченный осмотр' : 'осмотр не назначен — возвращать некому'}.`);
    else Object.assign(v, { returning: true, msg: '' });
  } else if (hit('[data-ir-return-cancel]')) Object.assign(v, { returning: false, retWho: '', msg: '' });
  else if (hit('[data-ir-return-go]')) {
    const reason = v.reason.trim();
    if (!reason) {
      say(v, 'Укажите причину возврата — её увидят осмотрщик и регионал.');
      rerender(el);
      const f = document.querySelector('.ir [data-ir-reason]');
      if (f) f.focus();
      return;
    }
    const x = c.item;
    // Совместный осмотр: одному осмотрщику (кнопка в его строке) или всем, кто по ОИ что-то внёс.
    const to = x.team ? (v.retWho ? [v.retWho] : x.team.filter((t) => t.has && t.done).map((t) => t.person)) : [''];
    const hitA = to.flatMap((p) => returnOis(c.typeId, c.rec.id, [x.id], reason, { person: p }));
    if (x.team) to.forEach((p) => setPersonReview(c.typeId, c.rec.id, x.id, p, { state: 'returned', reason, by: session.state.person }));
    setReview(c.typeId, c.rec.id, x.id, { state: 'returned', reason, by: session.state.person });
    v.retWho = '';
    stepOi(x.oi, OI_FILLED);
    c.rec.updatedAt = localIso();
    scheduleSave();
    Object.assign(v, { returning: false, reason: '' });
    // Статус ОЦ мог вернуться к «Направлен на осмотр» (kernel/inspections.js, returnOis) — шапка карточки.
    window.dispatchEvent(new CustomEvent('inside:redraw'));
    say(v, `«${x.label}» возвращён на доосмотр: ${[...new Set(hitA.map((a) => a.person))].join(', ') || 'осмотрщику'}.`, 'ok');
  } else if (hit('[data-ir-accept-all]')) acceptAll(c);
  else if (hit('[data-ir-found-ok]') && c.item && c.item.kind === 'found' && !c.item.decision) {
    const oi = confirmFound(c, c.item.found);
    if (oi) v.sel = oi.id;
    say(v, oi ? `«${c.item.label}» подтверждено — в составе объекта. Дополните сведения и примите ОИ.` : `«${c.item.label}» подтверждено.`, 'ok');
  } else if (hit('[data-ir-found-no]')) Object.assign(v, { rejecting: true, msg: '' });
  else if (hit('[data-ir-found-no-cancel]')) Object.assign(v, { rejecting: false, msg: '' });
  else if (hit('[data-ir-found-no-go]') && c.item && c.item.kind === 'found' && !c.item.decision) {
    const reason = v.reason.trim();
    if (!reason) {
      say(v, 'Укажите причину — почему выявленное отклонено.');
      rerender(el);
      const f = document.querySelector('.ir [data-ir-reason]');
      if (f) f.focus();
      return;
    }
    decideFound(c, c.item.found, { state: 'rejected', reason });
    Object.assign(v, { rejecting: false, reason: '' });
    say(v, `«${c.item.label}» отклонено. Снимки остаются в результатах осмотра.`, 'ok');
  } else return;
  rerender(el);
});
document.addEventListener('input', (e) => {
  if (!e.target.matches('[data-ir-reason]')) return;
  const el = e.target.closest('.ir[data-ir-key]');
  if (el) viewOf(el.dataset.irKey).reason = e.target.value;
});
document.addEventListener('change', (e) => {
  const el = e.target.closest('.ir[data-ir-key]');
  if (!el) return;
  const v = viewOf(el.dataset.irKey);
  if (e.target.matches('[data-ir-only]')) v.only = e.target.checked;
  else return;
  rerender(el);
});
// Перегородки столбцов таблиц — как bindColumnResize ядра: меняются два
// соседних столбца. Вкладка перерисовывается вместе с карточкой, поэтому
// обработчик — на документе, а не на элементах.
document.addEventListener('pointerdown', (e) => {
  const grip = e.target.closest('.ir [data-col-grip]');
  if (!grip) return;
  // Карточка вешает свои обработчики на все перегородки страницы и гасит
  // событие (kernel/columns.js, bindColumnResize) — перехват при погружении.
  e.stopPropagation();
  const el = e.target.closest('.ir[data-ir-key]');
  const v = viewOf(el.dataset.irKey);
  e.preventDefault();
  const target = grip;
  target.setPointerCapture(e.pointerId);
  let move;
  let up;
  {
    const th = grip.closest('[data-col]');
    const next = th && th.nextElementSibling;
    const box = th && th.closest('[data-ir-tbl]');
    if (!next || !box) return;
    const wL = Math.round(th.getBoundingClientRect().width);
    const wR = Math.round(next.getBoundingClientRect().width);
    const x0 = e.clientX;
    let d = 0;
    box.classList.add('col-resizing');
    grip.classList.add('active');
    move = (ev) => {
      d = Math.max(60 - wL, Math.min(wR - 60, Math.round(ev.clientX - x0)));
      box.style.setProperty(colVar(th.dataset.col), (wL + d) + 'px');
      box.style.setProperty(colVar(next.dataset.col), (wR - d) + 'px');
    };
    up = () => {
      box.classList.remove('col-resizing');
      grip.classList.remove('active');
      if (!d) return;
      const w = {};
      th.parentElement.querySelectorAll('[data-col]').forEach((cell) => {
        w[cell.dataset.col] = cell === th ? wL + d : cell === next ? wR - d : Math.round(cell.getBoundingClientRect().width);
      });
      v.colW[box.dataset.irTbl] = w;
    };
  }
  const stop = () => {
    target.releasePointerCapture(e.pointerId);
    target.removeEventListener('pointermove', move);
    target.removeEventListener('pointerup', stop);
    up();
  };
  target.addEventListener('pointermove', move);
  target.addEventListener('pointerup', stop);
}, true);

// Подпись под шагом «Направлен на осмотр»: назначен → в работе → ждёт приёмки (осмотр закончен); возвращённое — на доосмотре.
function stepNote(typeId, rec) {
  if (rec && rec.status === DONE_STATUS) return 'ждёт приёмки';
  if (!rec || rec.status !== SENT_STATUS) return '';
  const list = assignsOf(typeId, rec.id);
  if (!list.length) return '';
  if (list.some((a) => a.state !== 'done' && (a.returned || []).length)) return 'на доосмотре';
  if (list.every((a) => a.state === 'done')) return 'ждёт приёмки';
  return list.some((a) => a.state === 'progress' || a.state === 'done') ? 'в работе' : 'назначен';
}

// Осмотрщики объекта по назначениям: «Айдай — Литер А, Навес» или «Айдай — весь объект».
function inspectors(rec) {
  if (!rec) return [];
  const list = allAssignments().filter((a) => a.ocId === rec.id && a.state !== 'removed' && !a.demo && !isDocsTrip(a));
  const by = new Map();
  list.forEach((a) => {
    const ois = a.oiIds && a.oiIds.length ? a.oiIds.map((id) => { const o = (rec.oi || []).find((x) => x.id === id); return o ? oiLabel(o) : id; }) : ['весь объект'];
    by.set(a.person, [...new Set([...(by.get(a.person) || []), ...ois])]);
  });
  return [...by].map(([p, ois]) => `${p} — ${ois.join(', ')}`);
}

// Строка осмотра в шапке карточки ОИ (kernel/inspectionTab.js, inspectionOiStripHTML). «С осмотров» — закладка ящика
// карточки (pages/inspection/cardReview.js): вкладки «Результаты осмотра» у карточек с ОИ больше нет (14.12.2026).
function oiStrip(typeId, rec, oi) {
  const r = peekResults(typeId, rec.id);
  const x = itemsOf(typeId, rec, r, assignsOf(typeId, rec.id)).find((it) => it.kind === 'oi' && it.id === oi.id);
  if (!x || untouched(x)) return '';
  const who = x.by.map((a) => `<b>${esc(a.person)}</b> ${statePill(a)}${a.doneAt ? ` <span class="ir-muted">${esc(ddmm(a.doneAt))}</span>` : ''}`).join(' ');
  const facts = [x.values ? `значений <b>${num(x.values)}</b>` : '', x.diffs ? `<span class="ir-diff-n">расхождений ${num(x.diffs)}</span>` : '',
    x.photos.length ? `снимков <b>${num(x.photos.length)}</b>` : '', (x.voices || []).length ? `голосовых <b>${num(x.voices.length)}</b>` : ''].filter(Boolean).join(' · ');
  return `<div class="ir-oistrip" role="group" aria-label="Осмотр ОИ">
    <span class="ir-oistrip-h">Осмотр</span>${who || '<span class="ir-muted">не назначен</span>'} ${stagePill(x.stage)}
    ${facts ? `<span class="ir-oistrip-f">${facts}</span>` : ''}
    <button type="button" class="btn btn-ghost btn-sm ir-oistrip-go" data-cr-drawer>С осмотров</button></div>`;
}
document.addEventListener('click', (e) => {
  const a = e.target.closest('[data-ir-goto]');
  if (!a) return;
  const [typeId, ocId, oiId] = a.dataset.irGoto.split('|');
  focusInspectionOi(typeId, ocId, oiId);
});

setInspectionTab({ has, render, holder, stepNote, inspectors, oiStrip, oiBrief, objBrief });
