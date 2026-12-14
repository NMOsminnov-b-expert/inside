// Данные панели осмотров: очередь к назначению, действующие назначения,
// осмотрщики и их загрузка. Записи — через kernel/registry.js (страница не
// импортирует модули типов ОЦ), назначения — kernel/inspections.js.
//
// ТЗ — запись графа panel-osmotrov-tz, разделы 3 и 3.1–3.5.
import { sortedTypes, getType } from '../../kernel/registry.js';
import { eniRegion } from '../../kernel/fmt.js';
import {
  allAssignments, assignmentsOf, isLive, isDocsTrip, isDefaultDoc, ASSIGN_STATES, eventsOf, regionsOf,
  workdayOf, absenceOn, profileOf, profileNames, absenceLabel, deadlineOf, stallOf,
  dayReport, reportTime, activitiesOn, activityKind, planOf, allCadRequests, SENT_STATUS,
} from '../../kernel/inspections.js';
import { inspectorsInData, oiLabel, oiBrief, READY_STATUS, inQueueStatus, inQueue, isEarlySent, loadTask } from '../inspection/tasks.js';
import { earlyOf } from '../../kernel/earlyInspection.js';
import { statusSince } from '../../kernel/statusStamp.js';
import { institutionChain } from '../../kernel/contacts.js';
import { inventoriesForRecord, progressOf, allInventories, inventoryById } from '../../kernel/inventories.js';
import { allNodes, regionOf as nodeRegion } from '../../kernel/institutions.js';
import { inventoryHolders, firedOn } from '../../kernel/inspections.js';
import { hasResults, peekResults } from '../../kernel/inspectionResults.js';
import { openDocRequests, openDocRowsOf } from '../../kernel/docRequests.js';

export { READY_STATUS };

const key = (typeId, ocId) => `${typeId}|${ocId}`;
// Подпись состояния; у назначения — с пометкой «неполный осмотр» (осмотр
// завершён при незаполненном — ответ пользователя 30.10.2026).
export const stateLabel = (x) => {
  const k = x && typeof x === 'object' ? x.state : x;
  const label = (ASSIGN_STATES.find((s) => s.key === k) || {}).label || k;
  // Выезд за документами — пометкой у состояния (пользователь 08.12.2026).
  const docs = isDocsTrip(x) ? ' · за документами' : '';
  return x && typeof x === 'object' && x.state === 'done' && x.incomplete ? `${label}${docs} · неполный${x.incompleteReason ? ': ' + x.incompleteReason : ''}` : label + docs;
};

// Сводки всех записей — одним проходом на отрисовку данных: панель смотрит
// во все типы ОЦ сразу, а запрос по id у реестра нет.
export function summaries() {
  const map = new Map();
  sortedTypes().forEach((t) => {
    const res = t.records.queryRecords({ filter: {}, offset: 0, limit: Number.MAX_SAFE_INTEGER });
    res.rows.forEach((s) => map.set(key(t.manifest.id, s.id), { ...s, typeId: t.manifest.id }));
  });
  allInventories().forEach((d) => map.set(key(INV_TYPE, d.id), invSummary(d)));
  return map;
}

// Опись — своя строка экрана регионала (пользователь 04.12.2026: «Я не вижу, где назначить описи», ответ «Все
// описи»): назначается без объекта оценки, выезд «Опись: <учреждение>» (запись графа
// tz-mehanizmy-kartochki-iz-opisi-osmotrschik-gruppiruet-cod-validiruet). Тип INV_TYPE — не тип ОЦ: записей реестра
// у него нет (loadTask и getType дают null), назначение держит опись в a.inventories. Область — по учреждению описи.
export const INV_TYPE = 'inv';
export const isInvRow = (s) => !!s && s.typeId === INV_TYPE;
const instRegion = new Map();
function invRegion(name) {
  if (!instRegion.has(name)) { const n = allNodes().find((x) => x.name === name); instRegion.set(name, n ? nodeRegion(n) : ''); }
  return instRegion.get(name);
}
function invSummary(d) {
  const pr = progressOf(d.id) || { total: d.items.length, seen: 0, missing: 0 };
  const region = invRegion(d.podved || d.institution) || invRegion(d.institution);
  return {
    id: d.id, typeId: INV_TYPE, typeLabel: 'Опись', title: d.title, institution: d.institution, podved: d.podved || '',
    eni: '', city: '', status: '', region, resp: {}, flags: {}, metrics: { area: 0, docs: 0, oiCount: pr.total },
    inv: { total: pr.total, done: pr.seen + pr.missing },
    search: `${d.title} ${d.institution} ${d.podved || ''}`.toLowerCase(),
  };
}
// Покрытие описи — по позициям: осмотрено (отмечено) и выдана ли действующим назначением.
function invCoverage(s) {
  const d = inventoryById(s.id);
  const pr = d ? progressOf(d.id) : null;
  const total = Math.max(pr ? pr.total : 0, 1);
  const done = pr ? pr.seen + pr.missing : 0;
  const held = inventoryHolders(s.id);
  const free = Math.max(total - done, 0);
  return { total, done, live: 0, free, state: done ? 'inspected' : held.length ? 'assigned' : 'none', by: new Map(), held };
}

export const regionOf = (s) => eniRegion(s.eni) || s.region || '';

// Зона подбора осмотрщика: Бишкек и Чуйская область — одна (пользователь 05.12.2026: «Если осмотрщик обитает в
// Бишкеке, то его и в область можно посылать… в выборе чуй и город обьединяем»): в подборе и в выборе областей
// (личная карточка, столбец «Области» таблицы, отбор «Все области»; пользователь 05.12.2026: «В личной карточке
// просил тебя обьединить Бишкек и Чуй») — одна зона «Бишкек и Чуй». В профиле хранятся обе области; план месяца,
// сводки по областям и область объекта — как есть.
const ZONE = { Бишкек: 'Чуй' };
// Подпись области — полным названием (пользователь 07.12.2026: «области называем областями а не именами городов.
// Хотя бы обл. приписывай»): в данных область — коротко, по справочнику ЕНИ (kernel/fmt.js ENI_REGIONS), на экране —
// «Чуйская обл.», «г. Бишкек».
const AREA_NAME = {
  Бишкек: 'г. Бишкек', Чуй: 'Чуйская обл.', Ош: 'Ошская обл.', Талас: 'Таласская обл.', Нарын: 'Нарынская обл.',
  Баткен: 'Баткенская обл.', 'Жалал-Абад': 'Жалал-Абадская обл.', 'Иссык-Куль': 'Иссык-Кульская обл.',
};
export const areaName = (r) => AREA_NAME[r] || r || '';
export const areaNames = (rs) => (rs || []).map(areaName).join(', ');
const ZONE_LABEL = { Чуй: 'г. Бишкек и Чуйская обл.' };
export const zoneOf = (r) => ZONE[r] || r || '';
export const sameZone = (a, b) => !!a && !!b && zoneOf(a) === zoneOf(b);
// Подпись зоны и её области; зоны списка областей — по порядку первой области зоны.
export const zoneLabel = (r) => ZONE_LABEL[zoneOf(r)] || areaName(zoneOf(r));
export const zoneMembers = (z) => [...Object.keys(ZONE).filter((k) => ZONE[k] === zoneOf(z)), zoneOf(z)];
export const zoneNames = (regions) => [...new Set(regions.map(zoneOf))];
// Область объекта подходит осмотрщику: у осмотрщика нет областей или одна из них в той же зоне. Объект без
// области (нет ЕНИ и области) осмотрщику с областями не подходит — как было в подборе на день и в маршруте.
export const regionFits = (regs, r) => !regs || !regs.length || (!!r && regs.some((x) => sameZone(x, r)));

// --- очередь «К назначению» -----------------------------------------------------

// Покрытие ОИ объекта осмотрами — по каждому ОИ: осмотрен (законченное
// назначение), назначен (действующее) или свободен. Назначение «объект
// целиком» (oiIds пуст) покрывает все ОИ. Слова пользователя 12.10.2026:
// «А где частично осмотренные?» — объект не пропадает из очереди, пока у
// него есть свободные ОИ.
//   cov.state: none — ни один ОИ не назначен и не осмотрен;
//              assigned — часть назначена, осмотренных нет;
//              inspected — часть осмотрена (остальные свободны или назначены);
//              full — свободных ОИ нет (в очередь не попадает).
// Досрочно направлены выбранные ОИ, а по статусу объект в очередь ещё не идёт — регионалу направлены только они:
// в покрытии, в отметках окна назначения и при назначении пачкой и с маршрута — только они. null — весь объект.
export function earlyScope(rec) {
  const e = earlyOf(rec);
  return e && e.state === 'sent' && e.oiIds.length && !inQueueStatus(rec.status) ? e.oiIds.slice() : null;
}
export function earlyScopeOf(typeId, ocId) {
  const t = getType(typeId);
  const rec = t && t.records.loadRecord(ocId);
  return rec ? earlyScope(rec) : null;
}
// Свободные ОИ для назначения: [] — объект целиком (ничего не занято и нет ограничения досрочным направлением).
export function freeOiIds(typeId, ocId) {
  const t = getType(typeId);
  const rec = t && t.records.loadRecord(ocId);
  if (!rec) return [];
  const cov = coverageOf(typeId, ocId);
  const scope = earlyScope(rec);
  const ids = (scope || (rec.oi || []).map((o) => o.id)).filter((id) => !cov.by.has(id));
  return !scope && ids.length === (rec.oi || []).length ? [] : ids;
}

export function coverageOf(typeId, ocId) {
  const t = getType(typeId);
  const rec = t && t.records.loadRecord(ocId);
  const scope = rec ? (earlyScope(rec) ? new Set(earlyScope(rec)) : null) : null;
  const ids = rec ? (rec.oi || []).map((o) => o.id).filter((id) => !scope || scope.has(id)) : [];
  const total = Math.max(ids.length, 1);
  const by = new Map();       // ОИ → { kind: 'done' | 'live', a }
  allAssignments().forEach((a) => {
    // Выезд за документами ОИ не покрывает: объект остаётся к назначению на осмотр.
    if (a.typeId !== typeId || a.ocId !== ocId || isDocsTrip(a)) return;
    const kind = a.state === 'done' ? 'done' : isLive(a) ? 'live' : '';
    if (!kind) return;
    const cover = a.oiIds && a.oiIds.length ? a.oiIds : (ids.length ? ids : ['']);
    cover.forEach((id) => {
      const was = by.get(id);
      if (!was || (was.kind === 'live' && kind === 'done')) by.set(id, { kind, a });
    });
  });
  const list = ids.length ? ids : [''];
  const done = list.filter((id) => by.has(id) && by.get(id).kind === 'done').length;
  const live = list.filter((id) => by.has(id) && by.get(id).kind === 'live').length;
  const free = total - done - live;
  const state = free === 0 ? 'full' : done ? 'inspected' : live ? 'assigned' : 'none';
  return { total, done, live, free, state, by };
}

export const COVERAGE = [
  { key: '', label: 'Любое покрытие' },
  { key: 'none', label: 'Не назначены' },
  { key: 'assigned', label: 'Частично назначены' },
  { key: 'inspected', label: 'Частично осмотрены' },
];



// --- «Назначено» -----------------------------------------------------------------

export function assignedRows(all, f) {
  const q = (f.q || '').trim().toLowerCase();
  return allAssignments()
    .filter((a) => isLive(a) && (!f.person || a.person === f.person))
    .map((a) => ({ a, s: all.get(key(a.typeId, a.ocId)) }))
    .filter(({ a, s }) => s && (!q || `${s.eniAll || s.eni} ${s.title} ${a.person}`.toLowerCase().includes(q)))
    .sort((x, y) => String(x.a.plannedAt || '9999').localeCompare(String(y.a.plannedAt || '9999'))
      || String(y.a.at).localeCompare(String(x.a.at)));
}

// Дата — местная, а не по UTC: сутки считаются по местной полуночи
// (практика panel-podval-deystviy-vybor-strokoy-dannye-chestno).
export function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export const isOverdue = (a) => !!a.plannedAt && a.plannedAt < todayIso() && isLive(a);

// --- осмотрщики ---------------------------------------------------------------------

// Все осмотрщики с загрузкой: в работе (действующие назначения), из них
// просрочено, закончено за 30 дней.
// all — сводки записей (summaries): нужны для области по коду ЕНИ.
// Числа — объекты, а не назначения (пользователь 04.12.2026: «Считаем обьекты»): объект, разделённый на два
// назначения одного человека, — один, как в приложении «Осмотр».
export function inspectorRows(all) {
  const live = new Map();
  const late = new Map();
  const done = new Map();
  const add = (m, a) => { if (!m.has(a.person)) m.set(a.person, new Set()); m.get(a.person).add(key(a.typeId, a.ocId)); };
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  allAssignments().forEach((a) => {
    if (isLive(a)) {
      add(live, a);
      if (isOverdue(a)) add(late, a);
    } else if (a.state === 'done' && a.doneAt >= since) {
      add(done, a);
    }
  });
  // Справочник: профили, люди из записей и из назначений — любых, не только
  // действующих: осмотрщик, чьи назначения все переданы другому, остаётся в
  // справочнике со своей историей (прежде пропадал после перезагрузки).
  const names = new Set([...profileNames(), ...inspectorsInData().map((x) => x.name), ...allAssignments().map((a) => a.person).filter(Boolean)]);
  const today = todayIso();
  return [...names].map((name) => ({
    name,
    live: (live.get(name) || new Set()).size,
    late: (late.get(name) || new Set()).size,
    done: (done.get(name) || new Set()).size,
    // Свободных рабочих дней на две недели — кому можно дать задачи.
    free: freeDays(name, 10),
    // Отсутствие сегодня (отпуск, больничный…) и увольнение — в списке и
    // в выборе осмотрщика при назначении.
    away: (() => { const ab = absenceOn(name, today); return ab ? { label: absenceLabel(ab.kind), to: ab.to } : null; })(),
    // Уволен на сегодня; увольнение в будущем — до его даты человек работает (пользователь 07.12.2026).
    fired: firedOn(name, today),
    firedDate: profileOf(name).fired ? profileOf(name).firedDate || '' : '',
    firedSoon: profileOf(name).fired && !firedOn(name, today),
    ...regionsOf(name, (typeId, ocId) => { const s = all && all.get(typeId + '|' + ocId); return s ? s.eni : ''; }),
  })).sort((a, b) => a.name.localeCompare(b.name, 'ru'));
}

// --- состав объекта для окна назначения ------------------------------------------

// Описи — документы-перечни оборудования и механизмов (запись графа
// opis-oborudovaniya-i-mehanizmov). В карточке они лежат документами вида
// «Инвентаризационный список» или «Опись».

// ОИ записи и документы — сгруппированные по владельцу: сначала объект
// оценки, затем каждый ОИ (ТЗ 3.3).
export function objectContents(typeId, ocId) {
  // Опись без объекта (INV_TYPE): состав — сама опись; ОИ и документов нет.
  if (typeId === INV_TYPE) {
    const d = inventoryById(ocId);
    if (!d) return null;
    const pr = progressOf(d.id);
    return {
      inv: true,
      rec: { id: d.id, title: d.title, institution: d.institution, podved: d.podved || '', oi: [], docs: [] },
      oi: [], groups: [],
      inventories: [{ id: d.id, type: 'Опись', name: d.title, date: `${pr.total} поз.${pr.seen || pr.missing ? ` · осмотрено ${pr.seen + pr.missing}` : ''}` }],
      taken: assignmentsOf(typeId, ocId),
      cov: invCoverage({ id: d.id }),
    };
  }
  const t = getType(typeId);
  const rec = t && t.records.loadRecord(ocId);
  if (!rec) return null;
  const doc = (d, owner) => ({ id: d.id, type: d.type || '', name: d.name || '', date: d.date || '', owner, def: isDefaultDoc(d.type || d.name) });
  const groups = [{ id: '', label: 'Объект оценки', docs: (rec.docs || []).map((d) => doc(d, '')) }];
  (rec.oi || []).forEach((o) => groups.push({ id: o.id, label: oiLabel(o), docs: (o.docs || []).map((d) => doc(d, o.id)) }));
  return {
    rec,
    // card — вид ОИ: у ТС в назначении есть «Передать другому осмотрщику».
    // brief — опознавательные сведения ОИ (ЕНИ, этажность, площадь, год, госномер…; аудит 24.11.2026).
    // early — ОИ, направленные досрочно (пометка в списке; назначать можно и остальные — ответ пользователя 24.11.2026
    // «Может»).
    oi: (rec.oi || []).map((o) => ({ id: o.id, label: oiLabel(o), card: o.card || '', brief: oiBrief(o),
      early: !!(earlyOf(rec) && earlyOf(rec).state === 'sent' && earlyOf(rec).oiIds.includes(o.id)) })),
    groups,
    // Описи — из базы описей учреждения записи (этап Б2; kernel/inventories.js),
    // а не документы карточки: отметки позиций живут у описи, счёт общий.
    inventories: inventoriesForRecord(rec).map((d) => {
      const pr = progressOf(d.id);
      return { id: d.id, type: 'Опись', name: d.title, date: `${pr.total} поз.${pr.seen || pr.missing ? ` · осмотрено ${pr.seen}` : ''}` };
    }),
    taken: assignmentsOf(typeId, ocId),
    cov: coverageOf(typeId, ocId),
  };
}

// --- графики и история (ТЗ раздел 4, 3.6) ------------------------------------------
// Сутки — местные (isoDay); выходные в графиках не показываются: осмотров по
// выходным нет, а пустые столбцы через каждые пять отнимали бы место.

const isoDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayOf = (iso) => (iso ? isoDay(new Date(iso)) : '');

function workdays(from, count, dir) {
  const out = [];
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + from);
  while (out.length < count) {
    if (d.getDay() !== 0 && d.getDay() !== 6) out.push(isoDay(d));
    d.setDate(d.getDate() + dir);
  }
  return dir < 0 ? out.reverse() : out;
}






export const EVENT_LABELS = {
  assigned: 'назначен на осмотр', updated: 'назначение изменено', progress: 'начал осмотр',
  earlySent: 'досрочно направил на осмотр', earlyEdited: 'изменил досрочное направление', earlyCancelled: 'отозвал досрочное направление',
  done: 'закончил осмотр', removed: 'назначение снято', restored: 'снятие назначения отменено', moved: 'перенесена дата',
  photos: 'загрузил снимки', note: 'внёс заметку', found: 'отметил выявленное',
  transferred: 'ОИ передан другому осмотрщику', received: 'ОИ передан от другого осмотрщика',
  // Приёмка ЦОД во вкладке «Результаты осмотра» (решение 02.11.2026).
  returned: 'ЦОД вернул ОИ на доосмотр', accepted: 'ЦОД принял ОИ', applied: 'значение осмотра перенесено в карточку',
  'inspection-accepted': 'ЦОД принял осмотр',
  // Приёмка в карточке (14.12.2026): решение по значению осмотра у поля.
  'field-accepted': 'ЦОД принял значение осмотра', 'field-rejected': 'ЦОД отклонил значение осмотра', 'field-undone': 'ЦОД отменил решение по значению',
  // Совместный осмотр (04.12.2026): выбор ЦОД из разных значений осмотрщиков.
  picked: 'ЦОД выбрал значение осмотрщика',
  // Исход из приложения «Осмотр» (решение 03.11.2026): не на месте, нет доступа, объект закрыт, другое ТС.
  outcome: 'осмотр не состоялся',
  // Перенос выезда осмотрщиком с подтверждением регионала (решение 06.11.2026).
  moveRequested: 'запросил перенос выезда', moveAllowed: 'перенос разрешён', moveRefused: 'перенос отклонён',
  moveUndone: 'решение о переносе отменено',
  // День осмотрщика в приложении «Осмотр» (аудит 24.11.2026: в «Журнале» выводились ключом и не отбирались).
  // Смена статуса ОЦ — «было → стало» (аудит жизненного цикла 08.12.2026).
  status: 'статус изменён',
  skipped: 'снял с дня', unskipped: 'вернул на день', taken: 'взял на день', carried: 'остаток перенесён',
};

// История: события новыми сверху; фильтр — осмотрщик, вид, день, поиск.
// Досрочное направление (этап 1, kernel/earlyInspection.js): ЦОД может менять состав ОИ и после назначения —
// added — ОИ направления, не вошедшие в назначения; removed — ОИ в досрочных назначениях, которых в направлении
// больше нет (аудит 24.11.2026: регионал этого не видел). null — расхождения нет.
export function earlyDrift(typeId, ocId) {
  const t = getType(typeId);
  const rec = t && t.records.loadRecord(ocId);
  const e = rec && earlyOf(rec);
  if (!e || e.state !== 'sent') return null;
  const live = assignmentsOf(typeId, ocId).filter((a) => a.early && isLive(a));
  if (!live.length) return null;
  const all = (rec.oi || []).map((o) => o.id);
  const scope = new Set(e.oiIds.length ? e.oiIds : all);
  const covered = new Set(live.some((a) => !(a.oiIds || []).length) ? all : live.flatMap((a) => a.oiIds || []));
  const added = [...scope].filter((id) => !covered.has(id));
  const removed = [...covered].filter((id) => !scope.has(id));
  if (!added.length && !removed.length) return null;
  const name = (id) => { const o = (rec.oi || []).find((x) => x.id === id); return o ? oiLabel(o) : id; };
  return { added, removed, addedNames: added.map(name), removedNames: removed.map(name), at: ((e.log || []).filter((x) => x.kind === 'edited').pop() || {}).at || '' };
}

// События досрочного направления (направлено, изменено, отозвано) — в «Журнал» вместе с событиями назначений:
// журнал записи (rec.early.log и прежние rec.earlyLog), автор — сотрудник ЦОД.
const EARLY_KINDS = { sent: 'earlySent', edited: 'earlyEdited', cancelled: 'earlyCancelled' };
function earlyEvents(all) {
  const out = [];
  all.forEach((s) => {
    const fl = s.flags || {};
    if (!fl.earlySent && !fl.earlyCancelledAt) return;
    const t = getType(s.typeId);
    const rec = t && t.records.loadRecord(s.id);
    if (!rec) return;
    [...(rec.earlyLog || []), ...((rec.early && rec.early.log) || [])].forEach((x) => {
      if (EARLY_KINDS[x.kind]) out.push({ kind: EARLY_KINDS[x.kind], at: x.at, person: x.by || 'ЦОД', who: x.by || '', typeId: s.typeId, ocId: s.id, assignId: '', text: x.text || '' });
    });
  });
  return out;
}

export function historyRows(all, f) {
  const q = (f.q || '').trim().toLowerCase();
  return [...eventsOf({ person: f.person || '' }), ...(f.person ? [] : earlyEvents(all))]
    // Период «с — по» (пользователь 07.12.2026: «В журнале нужна фильтрация по датам»); одна граница — открытый период.
    .filter((e) => (!f.kind || e.kind === f.kind) && (!f.from || dayOf(e.at) >= f.from) && (!f.to || dayOf(e.at) <= f.to))
    .map((e) => ({ e, s: all.get(e.typeId + '|' + e.ocId) }))
    .filter(({ e, s }) => s && (!q || `${s.eniAll || s.eni} ${s.title} ${e.person} ${e.text || ''}`.toLowerCase().includes(q)))
    .sort((x, y) => String(y.e.at).localeCompare(String(x.e.at)));
}

// --- календарь выездов, свободные дни, ряды для uPlot ------------------------------
// Выезд — объект в день: законченный осмотр (по событию «закончил осмотр»)
// или плановая дата действующего назначения. Несколько ОИ одного объекта в
// один день — один выезд (просьба пользователя 12.10.2026: «график выездов,
// аля календарь, при наведении на дату информация за этот день»).

export function tripsMonth(all, person, year, month) {
  const first = new Date(year, month, 1);
  const start = new Date(first);
  start.setDate(1 - ((first.getDay() + 6) % 7));     // понедельник недели 1-го числа
  const byDay = new Map();
  const put = (day, k, kind, a, extra) => {
    if (!byDay.has(day)) byDay.set(day, new Map());
    const m = byDay.get(day);
    const s = all.get(k);
    if (!m.has(k + kind)) m.set(k + kind, { kind, key: k, title: s ? s.title : '—', type: s ? s.typeLabel : '', oi: 0, photos: 0 });
    const t = m.get(k + kind);
    t.oi += (a && a.oiIds && a.oiIds.length) || 1;
    t.photos += (extra && extra.photos) || 0;
  };
  const photosOf = new Map();
  eventsOf({ person }).forEach((e) => { if (e.kind === 'photos') photosOf.set(e.assignId, (photosOf.get(e.assignId) || 0) + (e.count || 0)); });
  allAssignments().forEach((a) => {
    if (person && a.person !== person) return;
    const k = a.typeId + '|' + a.ocId;
    if (a.state === 'done' && a.doneAt) put(dayOf(a.doneAt), k, 'done', a, { photos: photosOf.get(a.id) });
    else if (isLive(a) && a.plannedAt) put(a.plannedAt, k, isOverdue(a) ? 'late' : 'plan', a);
  });
  const today = todayIso();
  const weeks = [];
  const d = new Date(start);
  for (let w = 0; w < 6; w++) {
    const week = [];
    for (let i = 0; i < 7; i++) {
      const iso = isoDay(d);
      const trips = byDay.has(iso) ? [...byDay.get(iso).values()] : [];
      // Нерабочий день человека: отпуск, больничный, выходной по графику.
      const wd = person ? workdayOf(person, iso) : { ok: true };
      week.push({ day: iso, n: d.getDate(), inMonth: d.getMonth() === month, weekend: i >= 5, today: iso === today, past: iso < today, trips,
        off: wd.ok ? '' : wd.reason, absence: wd.absence || null, acts: person ? activitiesOn(person, iso) : [], plan: person ? planOf(person, iso) : null });
      d.setDate(d.getDate() + 1);
    }
    weeks.push(week);
    if (d.getMonth() !== month && w >= 3) break;
  }
  return weeks;
}

// Свободные дни на ближайшие n рабочих дней (пн–пт): день свободен, если
// человек по графику работает, не в отпуске и плановых осмотров нет.
export function freeDays(person, n = 10) {
  const span = workdays(0, n, 1);
  const busy = new Set(allAssignments().filter((a) => isLive(a) && a.person === person && a.plannedAt).map((a) => a.plannedAt));
  // Работа вне выездов (раздел 4 ТЗ рабочего дня) — день не свободный.
  return span.filter((d) => !busy.has(d) && workdayOf(person, d).ok && !activitiesOn(person, d).length).length;
}

// Ряды для uPlot — по неделям: дневные линии рваные (выходные — ноль, дни
// без выездов — провал), по ним не видно, кто как работает; дневная
// детализация — в календаре выездов. x — понедельник недели (секунды,
// местная полночь), последние weeks законченных недель: текущая неделя только
// началась, и её неполный итог читался бы как провал в конце линии.
export function weeklySeries(names, weeks = 8) {
  const mon = new Date();
  mon.setHours(0, 0, 0, 0);
  mon.setDate(mon.getDate() - ((mon.getDay() + 6) % 7) - weeks * 7);
  const xs = [];
  const starts = [];
  for (let i = 0; i < weeks; i++) {
    const d = new Date(mon); d.setDate(d.getDate() + i * 7);
    xs.push(d.getTime() / 1000); starts.push(isoDay(d));
  }
  const end = new Date(mon); end.setDate(end.getDate() + weeks * 7);
  const endDay = isoDay(end);
  const weekOf = (day) => { if (day >= endDay) return -1; for (let i = weeks - 1; i >= 0; i--) if (day >= starts[i]) return i; return -1; };
  const oi = names.map(() => new Array(weeks).fill(0));
  const photos = names.map(() => new Array(weeks).fill(0));
  const pos = new Map(names.map((n, i) => [n, i]));
  const byId = new Map(allAssignments().map((a) => [a.id, a]));
  eventsOf({}).forEach((e) => {
    const p = pos.get(e.person);
    if (p === undefined) return;
    const i = weekOf(dayOf(e.at));
    if (i < 0) return;
    if (e.kind === 'done') { const a = byId.get(e.assignId); oi[p][i] += (a && a.oiIds && a.oiIds.length) || 1; }
    if (e.kind === 'photos') photos[p][i] += e.count || 0;
  });
  return { xs, oi, photos };
}

// Выезды дня по назначениям — для панели подробностей: кто, куда (объект,
// ОИ), зачем (комментарий менеджера, назначенные документы) и что вышло
// (снимки, заметки, расхождения, выявленное). person пуст — все осмотрщики.
export function tripsOfDay(all, person, day) {
  const evs = eventsOf({ person });
  const out = [];
  allAssignments().forEach((a) => {
    if (person && a.person !== person) return;
    let kind = '';
    if (a.state === 'done' && a.doneAt && dayOf(a.doneAt) === day) kind = 'done';
    else if (isLive(a) && a.plannedAt === day) kind = isOverdue(a) ? 'late' : 'plan';
    if (!kind) return;
    const s = all.get(a.typeId + '|' + a.ocId);
    const c = objectContents(a.typeId, a.ocId);
    const mine = evs.filter((e) => e.assignId === a.id);
    out.push({
      a, s, kind,
      oi: a.oiIds && a.oiIds.length && c ? c.oi.filter((o) => a.oiIds.includes(o.id)).map((o) => o.label) : [],
      photos: mine.filter((e) => e.kind === 'photos').reduce((n, e) => n + (e.count || 0), 0),
      notes: mine.filter((e) => e.kind === 'note').map((e) => e.text),
      // Выявленные на месте ОИ этого осмотрщика по объекту (ответ пользователя 14.12.2026), а не события.
      found: (() => { const r = peekResults(a.typeId, a.ocId); return [...((r && r.found) || []).filter((f) => !f.unsaved), ...((r && r.foundDecided) || [])]
        .filter((f) => f.foundBy === a.person).map((f) => f.name || f.letter || ''); })(),
    });
  });
  return out.sort((x, y) => x.a.person.localeCompare(y.a.person, 'ru'));
}

// =====================================================================================
// Планирование (этап 2 решения upravlenie-osmotrschikami-instrumenty): место
// выезда, сроки, «кого назначить», доступность, контакты на месте, отборы.
// =====================================================================================

// Место выезда — город и район из адреса: объекты одного района — один выезд
// (ответ пользователя 12.10.2026 «Выезды по месту»). Район берётся из адреса
// («Октябрьский р-н»), город — из записи.
export function placeOf(s) {
  const t = String(s.title || '');
  const m = t.match(/([А-ЯЁA-Z][\wА-Яа-яЁё-]*\s+р-н)/);
  const city = s.city || (t.match(/(?:г\.|с\.|пгт\.?)\s*[А-ЯЁ][\wА-Яа-яЁё-]*/) || [''])[0];
  // У земельных участков район уже стоит в «городе» — второй раз не пишем.
  const district = m && !String(city).includes(m[1]) ? m[1] : '';
  return [city, district].filter(Boolean).join(', ') || 'Место не указано';
}

const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDay(d); };

// Срочность по сроку: hot — срок прошёл или через 3 дня и раньше; week — в
// ближайшие 7 дней; later — позже; none — срока нет.
export const DUE = [
  { key: 'hot', label: 'Горящие' },
  { key: 'week', label: 'На неделе' },
  { key: 'later', label: 'Позже' },
  { key: 'none', label: 'Без срока' },
];
export function dueOf(date) {
  if (!date) return 'none';
  const today = todayIso();
  if (date <= addDays(today, 3)) return 'hot';
  if (date <= addDays(today, 7)) return 'week';
  return 'later';
}

// Строки очереди с местом, сроком и покрытием — до фильтров (для счётчиков).
// Когда объект направлен на осмотр: досрочно — дата направления; обычный — когда стал «Удостоверен по документам»
// (с него объект в очереди) или «Направлен на осмотр» (kernel/statusStamp.js). У засева времени смены нет — ''.
function sentAtOf(s) {
  const rec = loadTask(s.typeId, s.id);
  const e = rec && earlyOf(rec);
  if (e && e.state === 'sent' && e.at) return String(e.at).slice(0, 10);
  return String(statusSince(rec, READY_STATUS) || statusSince(rec, SENT_STATUS) || '').slice(0, 10);
}
export function queueBase(all) {
  const out = [];
  all.forEach((s) => {
    // Описи — все, и осмотренные, и выданные (ответ пользователя 04.12.2026 «Все описи»): пометка в строке.
    if (isInvRow(s)) {
      out.push({ ...s, cov: invCoverage(s), deadline: '', due: 'none', place: s.region || 'Место не указано', early: false, sentAt: '', partial: false });
      return;
    }
    if (!inQueue(s)) return;
    const cov = coverageOf(s.typeId, s.id);
    if (cov.state === 'full') return;
    // Срока и приоритета у объекта в очереди нет (ставятся в назначении — 14.12.2026; ЦОД присылает без них).
    const deadline = '';
    // partial — осмотр начат и снят (переназначение — «Передать новому», ответ пользователя 30.10.2026): введённое ждёт
    // нового осмотрщика; метка «осмотр начат ранее» (до 24.11.2026 метку ставила только неиспользуемая queueRows).
    out.push({ ...s, cov, deadline, due: dueOf(deadline), place: placeOf(s), early: isEarlySent(s), sentAt: sentAtOf(s), partial: hasResults(s.typeId, s.id) });
  });
  return out;
}

// Отбор «Документы» (пользователь 08.12.2026: «Добавь фильтр документы в назначения. При выборе отображаются ВСЕ
// карточки в любых статусах, где есть запросы»): карточки с открытым запросом документов ЦОД — без отбора по статусу
// и покрытию ОИ; dq — строк без ответа, insp — осмотрщики, которые уже поедут на объект (запрос у них).
export function docsBase(all) {
  const out = [];
  const seen = new Set();
  openDocRequests().forEach((r) => {
    const k = key(r.typeId, r.ocId);
    const s = all.get(k);
    if (!s || seen.has(k)) return;
    seen.add(k);
    const deadline = '';
    const insp = [...new Set(assignmentsOf(s.typeId, s.id, { docs: true }).map((a) => a.person))];
    out.push({ ...s, cov: coverageOf(s.typeId, s.id), deadline, due: dueOf(deadline), place: placeOf(s), early: isEarlySent(s), sentAt: sentAtOf(s),
      partial: hasResults(s.typeId, s.id), dq: openDocRowsOf(s.typeId, s.id), insp });
  });
  return out;
}

// --- гибкие отборы (решение пользователя 13.10.2026: «Несколько значений в
// отборе, срок — период дат и площадь, район и населённый пункт,
// сохранённые наборы отборов») ------------------------------------------------
//
// Отбор — { facets: { ключ: [значения] }, ranges: { ключ: [с, по] } } и
// строка поиска. Внутри фасета значения — «или», между фасетами — «и»
// (практика фасетного поиска Baymard: несколько значений в фасете; запись
// графа gibkie-otbory-fasety-diapazony-nabory). Счётчик значения считается
// без своего фасета — видно, сколько прибавит отметка.

// Район — из адреса («Октябрьский р-н»), населённый пункт — из записи или
// адреса («г. Бишкек», «с. Таш-Тюбе»).
export function districtOf(s) {
  const m = String(s.title || '').match(/([А-ЯЁA-Z][\wА-Яа-яЁё-]*\s+р-н)/);
  return m ? m[1] : '';
}
// У земельных участков в «городе» бывает «Чуйская обл., Аламудунский р-н» —
// это область и район, а не населённый пункт: берётся только часть с
// «г.», «с.», «пгт».
const SETTLEMENT = /(?:^|[\s,])((?:г\.|с\.|пгт\.?)\s*[А-ЯЁ][\wА-Яа-яЁё-]*)/;
export function settlementOf(s) {
  const m = String(s.city || '').match(SETTLEMENT) || String(s.title || '').match(SETTLEMENT);
  return m ? m[1] : '';
}

// Фасеты и диапазоны очереди. val — значение строки (строка или список);
// order — порядок значений, если он задан смыслом, а не числом.
// Направление — обычное или досрочное (фильтр регионала, пользователь 23.11.2026: «У регионала в экране встраиваем
// фильтр»).
const EARLY_ORDER = [{ key: 'early', label: 'Досрочно' }, { key: 'usual', label: 'Обычное' }];
export const QUEUE_FACETS = [
  // Тип — первым (пользователь 04.12.2026: «надо настроить фильтрацию… В том числе по типам»); пилюли типов над
  // списком — тот же отбор.
  { key: 'type', title: 'Тип ОЦ', val: (s) => s.typeId, label: (s) => s.typeLabel },
  { key: 'early', title: 'Направление', val: (s) => (s.early ? 'early' : 'usual'), order: EARLY_ORDER },
  // Отбора «Срок» («Горящие», «На неделе»…) нет — см. QUEUE_RANGES (пользователь 07.12.2026: «Горящие убираем»).
  // Статус карточки — отбор по признакам вместо приоритета досрочных (ответ пользователя 24.11.2026: «фильтр
  // сделать по признакам. По статусам например»).
  { key: 'status', title: 'Статус ОЦ', val: (s) => s.status || '' },
  { key: 'cov', title: 'Покрытие ОИ', val: (s) => s.cov.state, order: COVERAGE.filter((c) => c.key) },
  { key: 'region', title: 'Область', val: (s) => regionOf(s) },
  { key: 'district', title: 'Район', val: districtOf },
  { key: 'settlement', title: 'Населённый пункт', val: settlementOf },
  { key: 'inst', title: 'Учреждение', val: (s) => s.institution },
  // Состав (замечание пользователя 17.11.2026: «ТС — отдельные карточки… Я не вижу ТС к назначению»):
  // отдельные карточки ТС и механизмов и ОЦ, у которых ТС или механизмы — среди ещё не назначенных ОИ.
  { key: 'kit', title: 'Состав', val: queueKitOf, order: [{ key: 'vehicle', label: 'С ТС' }, { key: 'mech', label: 'С оборудованием' }] },
];
function queueKitOf(s) {
  const rec = loadTask(s.typeId, s.id);
  const by = (s.cov && s.cov.by) || new Map();
  const cards = new Set(((rec && rec.oi) || []).filter((o) => !by.has(o.id)).map((o) => o.card));
  const out = [];
  if (s.typeId === 'vehicle' || cards.has('vehicle')) out.push('vehicle');
  if (s.typeId === 'mechanisms' || cards.has('mech')) out.push('mech');
  return out;
}
// Отборов по датам в очереди нет — ни по сроку, ни по дате направления (пользователь 07.12.2026: «Фильтрация по
// датам в к назначению у меня и ранее вызывала вопросы. Убираем.»); порядок «по сроку» и «направлены позже/раньше» — остался.
export const QUEUE_RANGES = [
  { key: 'area', title: 'Площадь, м²', kind: 'number', val: (s) => (s.metrics && s.metrics.area) || 0 },
  { key: 'free', title: 'Свободных ОИ', kind: 'number', val: (s) => s.cov.free },
];
const ASSIGN_STATE_ORDER = [{ key: 'assigned', label: 'Назначено' }, { key: 'progress', label: 'В работе' },
  { key: 'late', label: 'Просрочено' }, { key: 'returned', label: 'Возвращено на доосмотр' }];
// Значения отбора «Срок» в «Назначено» — см. assignedDueOf ниже.
const ASSIGNED_DUE = [
  { key: 'past', label: 'Срок прошёл' },
  { key: 'week', label: 'На неделе' },
  { key: 'later', label: 'Позже' },
  { key: 'none', label: 'Без срока' },
];
// «Назначено» — строки { a, s }.
export const ASSIGNED_FACETS = [
  { key: 'early', title: 'Направление', val: ({ a }) => (a.early ? 'early' : 'usual'), order: EARLY_ORDER },
  { key: 'pick', title: 'Отбор', val: ({ a }) => [...assignedPickOf(a)], order: ASSIGNED_PICKS_ORDER() },
  { key: 'person', title: 'Осмотрщик', val: ({ a }) => a.person },
  { key: 'region', title: 'Область', val: ({ s }) => regionOf(s) },
  { key: 'district', title: 'Район', val: ({ s }) => districtOf(s) },
  { key: 'type', title: 'Тип ОЦ', val: ({ s }) => s.typeId, label: ({ s }) => s.typeLabel },
  // Для большого штата (решение пользователя 05.11.2026 на вопрос «Какие отборы нужны регионалу в
  // «Назначено»»): состояние, учреждение, состав (с ТС, с оборудованием), срок объекта.
  { key: 'state', title: 'Состояние', val: assignStateOf, order: ASSIGN_STATE_ORDER },
  { key: 'inst', title: 'Учреждение', val: ({ s }) => s.institution },
  { key: 'kit', title: 'Состав', val: assignKitOf, order: [{ key: 'vehicle', label: 'С ТС' }, { key: 'mech', label: 'С оборудованием' }] },
  { key: 'due', title: 'Срок', val: ({ a }) => assignedDueOf(deadlineOf(a.typeId, a.ocId)), order: ASSIGNED_DUE },
];
// Срок назначенного — крайний срок осмотра, поставленный при назначении. «Горящих» нет (пользователь 07.12.2026:
// «Горящие убираем»): прошедший — «Срок прошёл», как раздел «Дел на сегодня»; ближайшие дни — «На неделе».
function assignedDueOf(date) {
  if (!date) return 'none';
  const today = todayIso();
  if (date < today) return 'past';
  return date <= addDays(today, 7) ? 'week' : 'later';
}
// Состояние назначения для отбора: назначено или в работе; просрочено и возвращено — дополнительно.
function assignStateOf({ a }) {
  const out = [a.state];
  if (isOverdue(a)) out.push('late');
  if ((a.returned || []).length) out.push('returned');
  return out;
}
// Есть ли среди назначенных ОИ транспортное средство или механизмы (опись, единицы механизмов).
function assignKitOf({ a }) {
  const rec = loadTask(a.typeId, a.ocId);
  const ids = a.oiIds && a.oiIds.length ? new Set(a.oiIds) : null;
  const cards = new Set(((rec && rec.oi) || []).filter((o) => !ids || ids.has(o.id)).map((o) => o.card));
  const out = [];
  if (a.typeId === 'vehicle' || cards.has('vehicle')) out.push('vehicle');
  if (a.typeId === 'mechanisms' || cards.has('mech') || (a.inventories || []).length) out.push('mech');
  return out;
}
export const ASSIGNED_RANGES = [
  { key: 'planned', title: 'Плановая дата', kind: 'date', val: ({ a }) => a.plannedAt },
];
function ASSIGNED_PICKS_ORDER() {
  return [{ key: 'late', label: 'Просрочено' }, { key: 'stall', label: 'Зависли' }, { key: 'today', label: 'Сегодня' },
    { key: 'week', label: 'На неделе' }, { key: 'away', label: 'План на отсутствие' }];
}

const asList = (v) => (Array.isArray(v) ? v : v ? [v] : []);
export const emptyFilter = () => ({ facets: {}, ranges: {} });
export function filterActive(f) {
  return Object.values(f.facets || {}).some((v) => v && v.length) || Object.values(f.ranges || {}).some((r) => r && (r[0] || r[1]));
}

// Отбор строк. skip — фасет, который не применять (для его счётчиков).
export function applyFilter(rows, facets, ranges, f, text, skip = '') {
  const q = (text || '').trim().toLowerCase();
  const fs = facets.filter((d) => d.key !== skip && (f.facets[d.key] || []).length);
  const rs = ranges.filter((d) => f.ranges[d.key] && (f.ranges[d.key][0] || f.ranges[d.key][1]));
  return rows.filter((r) => fs.every((d) => asList(d.val(r)).some((v) => f.facets[d.key].includes(v)))
    && rs.every((d) => {
      const [from, to] = f.ranges[d.key];
      const v = d.val(r);
      if (v === '' || v == null) return false;
      if (d.kind === 'number') return (from === '' || from == null || +v >= +from) && (to === '' || to == null || +v <= +to);
      return (!from || v >= from) && (!to || v <= to);
    })
    && (!q || textOf(r).toLowerCase().includes(q)));
}
// Строка поиска списка: ЕНИ (и одними цифрами), адрес, учреждение, город, состав (литеры и ОИ — у ТС в названии
// марка и госномер; у отдельной карточки ТС — госномер и VIN в сводке), у назначения — осмотрщик (аудит 24.11.2026:
// подсказка обещала меньше, чем искалось, а госномер не находился).
function textOf(r) {
  const s = r.s || r;
  const eni = `${s.eniAll || s.eni || ''}`;
  return `${eni} ${eni.replace(/\D/g, '')} ${s.title} ${s.institution} ${s.city || ''} ${s.search || ''} ${r.a ? r.a.person : ''}`;
}

// Значения фасетов со счётчиками: [{ key, title, items: [[значение, подпись, число]] }].
export function facetValues(rows, facets, ranges, f, text) {
  return facets.map((d) => {
    const m = new Map();
    const labels = new Map();
    applyFilter(rows, facets, ranges, f, text, d.key).forEach((r) => asList(d.val(r)).forEach((v) => {
      if (!v) return;
      m.set(v, (m.get(v) || 0) + 1);
      if (d.label) labels.set(v, d.label(r));
    }));
    // Отмеченное, но сейчас не встречающееся, остаётся в списке с нулём —
    // иначе снять отметку было бы нечем.
    (f.facets[d.key] || []).forEach((v) => { if (!m.has(v)) m.set(v, 0); });
    const lab = (v) => (d.order ? (d.order.find((o) => o.key === v) || {}).label || v : labels.get(v) || v);
    // Значения с порядком по смыслу (срок, покрытие, отбор) — все, и с нулём:
    // список не прыгает от отбора к отбору.
    const items = d.order
      ? d.order.map((o) => [o.key, o.label, m.get(o.key) || 0])
      : [...m.entries()].sort((a, b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), 'ru')).map(([v, n]) => [v, lab(v), n]);
    return { key: d.key, title: d.title, items };
  });
}

// Подписи применённых отборов — для строки «чипов».
export function filterChips(f, facets, ranges, labelOf) {
  const out = [];
  facets.forEach((d) => (f.facets[d.key] || []).forEach((v) => out.push({ kind: 'facet', key: d.key, value: v, text: `${d.title}: ${labelOf(d, v)}` })));
  ranges.forEach((d) => {
    const r = f.ranges[d.key];
    if (!r || !(r[0] || r[1])) return;
    const date = d.kind === 'date';
    const fmt = (x) => (date ? String(x).split('-').reverse().join('.') : String(x));
    const [a, b] = r;
    const text = a && b ? `${fmt(a)} – ${fmt(b)}` : a ? `${date ? 'с' : 'от'} ${fmt(a)}` : `${date ? 'по' : 'до'} ${fmt(b)}`;
    out.push({ kind: 'range', key: d.key, text: `${d.title}: ${text}` });
  });
  return out;
}



// Группы «выезд по месту»: горящие сверху (ближайший срок), затем по числу
// свободных ОИ. Внутри — по сроку.
export function tripGroups(rows) {
  const by = new Map();
  rows.forEach((s) => { if (!by.has(s.place)) by.set(s.place, []); by.get(s.place).push(s); });
  const minDue = (list) => list.map((s) => s.deadline).filter(Boolean).sort()[0] || '9999';
  return [...by.entries()].map(([place, list]) => ({
    place,
    rows: list.sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999') || String(b.updatedAt).localeCompare(String(a.updatedAt))),
    // Описи (isInvRow) — не ОИ: свободные ОИ — только по объектам, описи — отдельным числом.
    free: list.reduce((n, s) => n + (isInvRow(s) ? 0 : s.cov.free), 0),
    invs: list.filter(isInvRow).length,
    nearest: minDue(list),
  })).sort((a, b) => a.nearest.localeCompare(b.nearest) || b.free - a.free || a.place.localeCompare(b.place, 'ru'));
}

// Назначения по адресу здания (указание пользователя 15.10.2026: «В
// назначениях нет группировки по адресам… И визуально отмечать это дело.
// Иначе можно запутать человека»). Один объект назначают частями ОИ на разные
// дни, в одном доме бывает несколько квартир — без группы это выглядит как
// разные объекты. Ключ — адрес без квартиры; внутри — по плановой дате,
// группы — по ближайшей дате. Остаток адреса («кв. 12») — подпись строки.
const FLAT_TAIL = /\s*[—–-]\s*кв\.?\s*\S+\s*$/i;
export const addrKey = (s) => String((s && s.title) || '').replace(FLAT_TAIL, '').trim() || String((s && s.id) || '');
export const addrRest = (s) => String((s && s.title) || '').slice(addrKey(s).length).replace(/^\s*[—–-]\s*/, '').trim();

export function addrGroups(rows) {
  const by = new Map();
  rows.forEach((r) => { const k = addrKey(r.s); if (!by.has(k)) by.set(k, []); by.get(k).push(r); });
  const plan = (r) => String(r.a.plannedAt || '9999');
  return [...by.entries()].map(([addr, list]) => {
    list.sort((x, y) => plan(x).localeCompare(plan(y)));
    const days = [...new Set(list.map((r) => r.a.plannedAt).filter(Boolean))].sort();
    return { addr, rows: list, days, persons: [...new Set(list.map((r) => r.a.person))], first: plan(list[0]) };
  }).sort((x, y) => x.first.localeCompare(y.first) || x.addr.localeCompare(y.addr, 'ru'));
}

// Доступность человека на ближайшие n рабочих дней: занятость планом и
// нерабочие дни (отпуск, график).
export function availability(person, n = 10) {
  const span = workdays(0, n, 1);
  const load = new Map();
  allAssignments().forEach((a) => { if (isLive(a) && a.person === person && a.plannedAt) load.set(a.plannedAt, (load.get(a.plannedAt) || 0) + 1); });
  return span.map((day) => {
    const w = workdayOf(person, day);
    const act = activitiesOn(person, day).map((a) => activityKind(a.kind).label + (a.region ? `: ${a.region}` : '')).join(', ');
    return { day, load: load.get(day) || 0, off: w.ok ? '' : w.reason, act };
  });
}

// «Кого назначить» — подбор «кому и когда» по настоящим данным: route.js,
// recommendAssign (15.10.2026).

// Контакты на месте: свои контакты объекта и контакты учреждения по цепочке
// (решение пользователя 12.10.2026 «Контакты на месте тоже добавляем»).
export function onSiteContacts(typeId, ocId) {
  const t = getType(typeId);
  const rec = t && t.records.loadRecord(ocId);
  if (!rec) return [];
  const own = (rec.contacts || []).map((c) => ({ ...c, from: 'объект' }));
  const chain = institutionChain(rec.institution, rec.podved).flatMap((x) => (x.contacts || []).map((c) => ({ ...c, from: x.node ? x.node.name : (x.name || 'учреждение') })));
  return [...own, ...chain].filter((c) => c && (c.name || c.phone));
}

export function assignedPickOf(a) {
  const out = new Set();
  const today = todayIso();
  if (isOverdue(a)) out.add('late');
  if (stallOf(a)) out.add('stall');
  if (a.plannedAt === today) out.add('today');
  if (a.plannedAt && a.plannedAt >= today && a.plannedAt <= addDays(today, 7)) out.add('week');
  if (a.plannedAt && !workdayOf(a.person, a.plannedAt).ok) out.add('away');
  return out;
}

// --- отчёты за день (ТЗ рабочего дня осмотрщика, раздел 3) -------------------

// Строка дня осмотрщика: отчёты, план и осмотрено по отчёту.
function reportRow(name, date) {
  const d = dayReport(name, date);
  const planned = allAssignments().filter((a) => a.person === name && a.plannedAt === date && a.state !== 'removed');
  return { name, date, d, planned: planned.length, inspected: d.evening ? (d.evening.done || []).length : null };
}

// Все осмотрщики за день — «Отчёты за вчера» регионала (ТЗ 3.6).
export function reportDayRows(people, date) {
  return people.filter((p) => !p.fired).map((p) => reportRow(p.name, date));
}

// Итоги набора строк: сдано, поздно, пропуски, пробег и литры.
export function reportTotals(rows) {
  const t = { due: 0, morning: 0, evening: 0, late: 0, missing: 0, km: 0, litres: 0, inspected: 0, planned: 0 };
  rows.forEach(({ d, planned, inspected }) => {
    if (d.work && d.trips) t.due++;
    if (d.morning) t.morning++;
    if (d.evening) t.evening++;
    if (d.late) t.late++;
    if (d.missingMorning) t.missing++;
    if (d.missingEvening) t.missing++;
    if (d.km !== null) t.km += d.km;
    if (d.litres !== null) t.litres += d.litres;
    t.planned += planned;
    t.inspected += inspected || 0;
  });
  t.litres = Math.round(t.litres * 100) / 100;
  return t;
}

const datesBetween = (from, to) => {
  const out = [];
  const d = new Date(from + 'T00:00:00');
  for (let iso = from; iso <= to; d.setDate(d.getDate() + 1), iso = isoDay(d)) out.push(iso);
  return out;
};

// Дни осмотрщика за период: рабочие и те, где есть отчёт.
export function reportDays(name, from, to) {
  const today = isoDay(new Date());
  return datesBetween(from, to < today ? to : today).reverse()
    .map((date) => reportRow(name, date))
    .filter((r) => r.d.work || r.d.morning || r.d.evening);
}

// Отчёт для бухгалтерии (ТЗ 3.4): по осмотрщику и дню — пробег, литры, вид
// топлива, авто, показания одометра или маршрут адресами; цены нет.
export function accountingSheets(names, from, to) {
  const ddmm = (iso) => iso.split('-').reverse().join('.');
  const rows = [];
  const total = [];
  names.forEach((name) => {
    const p = profileOf(name);
    const t = { days: 0, km: 0, litres: 0, noEvening: 0 };
    reportDays(name, from, to).reverse().forEach(({ date, d }) => {
      if (d.missingEvening) t.noEvening++;
      if (!d.morning && !d.evening) return;
      if (d.km !== null) { t.days++; t.km += d.km; }
      if (d.litres !== null) t.litres += d.litres;
      rows.push([
        name, ddmm(date), p.car.make, p.car.plate, p.car.fuel, d.consumption ?? '',
        // Передвижение — цепочкой отрезков: «авто → такси → авто»; у каждого авто — одометр от и до с единицей.
        d.legs.map((l) => (l.mode === 'taxi' ? 'такси' : 'авто')).join(' → '), d.taxiReason,
        d.morning && d.morning.odometer ? +d.morning.odometer : '', d.evening && d.evening.odometer ? +d.evening.odometer : '',
        [...new Set(d.legs.filter((l) => l.mode === 'car' && !l.noOdo).map((l) => l.unit))].join(', '),
        d.transfers || '',
        d.legs.length > 1 ? d.legs.map((l) => (l.mode === 'taxi' ? 'такси' : l.noOdo ? 'авто без одометра' : `авто ${l.from ?? '—'}–${l.to ?? '—'} ${l.unit}`)).join('; ') : '',
        d.km ?? '', d.hours ?? '', d.kmBy === 'odometer' ? 'по одометру' : d.kmBy === 'route' ? 'по маршруту' : d.kmBy === 'taxi' ? 'такси, по маршруту' : '',
        d.evening && d.evening.route && d.evening.route.length ? d.evening.route.join(' → ') : '',
        d.litres ?? '',
        d.morning ? reportTime(d.morning.at) : 'нет', d.evening ? `${d.eveningLate ? ddmm(dayOf(d.evening.at)) + ' ' : ''}${reportTime(d.evening.at)}` : 'нет',
        // Снимки одометра: утро, по два на пересадку, вечер.
        d.legs.reduce((n, l) => n + (l.fromPhoto ? 1 : 0) + (l.toPhoto ? 1 : 0), 0) || 'нет',
      ]);
    });
    total.push([name, [p.car.make, p.car.plate].filter(Boolean).join(' · '), p.car.fuel, t.days, t.km, Math.round(t.litres * 100) / 100, t.noEvening]);
  });
  return [
    { name: 'По дням', rows,
      head: ['Осмотрщик', 'Дата', 'Авто', 'Госномер', 'Топливо', 'Расход, л/100 км', 'Передвижение', 'Причина такси', 'Одометр утром', 'Одометр вечером',
        'Единицы одометра', 'Пересадок', 'Отрезки дня', 'Пробег, км', 'Моточасы', 'Пробег посчитан', 'Маршрут', 'Литры', 'Утренний отчёт', 'Вечерний отчёт', 'Снимков одометра'],
      widths: [34, 11, 24, 14, 9, 10, 12, 24, 12, 12, 12, 10, 30, 10, 10, 18, 50, 9, 10, 16, 12] },
    { name: 'Итог', rows: total,
      head: ['Осмотрщик', 'Авто', 'Топливо', 'Дней с пробегом', 'Пробег, км', 'Литры', 'Дней без вечернего отчёта'],
      widths: [34, 34, 9, 12, 11, 9, 14] },
  ];
}

// --- итоги по сотрудникам за период (ТЗ рабочего дня осмотрщика, раздел 9) ---
//
// По осмотрщику: дни с выездами, объекты и ОИ, снимки, пробег и литры,
// отчёты вовремя / поздно / пропущены, пропущенные выезды, кадастровые
// строки получено / нет / отказ. Всё — из тех же данных, что разделы панели.
export function employeeSummary(all, names, from, to) {
  const inRange = (iso) => !!iso && iso.slice(0, 10) >= from && iso.slice(0, 10) <= to;
  const today = isoDay(new Date());
  return names.map((name) => {
    const days = reportDays(name, from, to);
    const t = reportTotals(days);
    const done = allAssignments().filter((a) => a.person === name && a.state === 'done' && inRange(dayOf(a.doneAt)));
    const objects = new Set(done.map((a) => a.typeId + '|' + a.ocId)).size;
    const oi = done.reduce((n, a) => n + ((a.oiIds && a.oiIds.length) || 1), 0);
    const photos = eventsOf({ person: name }).filter((e) => e.kind === 'photos' && inRange(dayOf(e.at))).reduce((n, e) => n + (e.count || 0), 0);
    const tripDays = days.filter((r) => r.d.trips > 0).length;
    let onTime = 0;
    let late = 0;
    days.forEach(({ d }) => {
      if (d.morning) { if (d.late) late++; else onTime++; }
      if (d.evening) { if (d.eveningLate) late++; else onTime++; }
    });
    // Просрочено — крайний срок в периоде прошёл, осмотр не закончен (пользователь 14.12.2026: «просрочено - после
    // крайнего срока»; не осмотренный в закреплённый день объект пропуском не считается).
    const missedTrips = allAssignments().filter((a) => { if (a.person !== name || !isLive(a)) return false; const dl = deadlineOf(a.typeId, a.ocId); return dl && dl < today && inRange(dl); }).length;
    const cad = { got: 0, none: 0, refused: 0 };
    allCadRequests().forEach((r) => r.rows.forEach((x) => { if (x.result && (x.answeredBy || r.person) === name && inRange(x.answeredAt)) cad[x.result]++; }));
    return { name, tripDays, objects, oi, photos, km: t.km, litres: t.litres, onTime, late, missedReports: t.missing, missedTrips, cad, days };
  });
}
