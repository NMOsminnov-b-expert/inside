// Маршрут дня осмотрщика и нормы осмотра (ТЗ рабочего дня осмотрщика,
// пункты 7.2–7.4).
//
// Маршрут — по кругу от дома (временного жилья, если день в его периоде)
// через объекты и обратно. Объекты дня: назначенные на этот день — всегда;
// к ним система предлагает объекты очереди «К назначению» из области плана
// месяца (или областей осмотрщика), ближайшие по пути, пока весь круг
// укладывается в рабочий день по графику. Предложение — совет: регионал
// снимает лишние и назначает остальные (практики планировщиков выездов:
// рекомендация не решает за человека).
//
// Время дня = дорога + осмотры. Осмотр объекта = основа + площадь × норма
// на 1 м² по виду здания: склад и производственное — быстрее, гражданское
// той же площади — дольше (заметки пользователя 12.10.2026). Норма по факту
// — из истории: от первых снимков до окончания осмотра, медиана по виду.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: дорога — по прямой × 1,3 со средней скоростью; на
// сервере — свой сервер маршрутов на данных OSM (OSRM, Valhalla): реальные
// дороги и время, координаты объектов не уходят наружу. Порядок объектов —
// жадный (ближайший следующий); на сервере — решатель задачи коммивояжёра
// с окнами времени.
import { getType } from '../../kernel/registry.js';
import {
  allAssignments, isLive, eventsOf, profileOf, planOf, workdayOf, activitiesOn, profileNames, deadlineOf, activityKind,
} from '../../kernel/inspections.js';
import { registerPersisted, scheduleSave } from '../../kernel/persist.js';
import { queueBase, regionOf, regionFits, sameZone, areaNames } from './model.js';

// --- нормы осмотра ----------------------------------------------------------

export const NORM_KINDS = [
  { key: 'production', label: 'Производственное, склад', re: /производ|склад/i, base: 20, perM2: 0.012 },
  { key: 'civil', label: 'Гражданское', re: /граждан|нежил/i, base: 25, perM2: 0.03 },
  { key: 'house', label: 'Жилой дом', re: /дом/i, base: 20, perM2: 0.06 },
  { key: 'flat', label: 'Квартира', re: /квартир/i, base: 15, perM2: 0.1 },
  { key: 'land', label: 'Земельный участок', re: /участ|земел/i, base: 10, perM2: 0.002 },
  { key: 'other', label: 'Прочее', re: /.*/, base: 20, perM2: 0.02 },
];
// Вид — по типу ОЦ в сводке (до определения типа здания — по назначению из
// техпаспорта: у нежилого здания тип считает система по площадям литер).
export const normKindOf = (s) => (NORM_KINDS.find((k) => k.re.test(String((s && s.typeLabel) || ''))) || NORM_KINDS[NORM_KINDS.length - 1]).key;

// Правки норм регионалом — поверх значений по умолчанию; запись на вид
// здания (общее сохранение хранит части осмотров списками записей с id).
const normEdits = [];
registerPersisted('inspections.norms', {
  snapshot: () => normEdits,
  restore: (saved) => { if (Array.isArray(saved)) normEdits.splice(0, normEdits.length, ...saved.filter((x) => x && x.id)); },
});
export const normOf = (key) => {
  const k = NORM_KINDS.find((x) => x.key === key) || NORM_KINDS[NORM_KINDS.length - 1];
  const e = normEdits.find((x) => x.id === key) || {};
  return { ...k, ...(e.base !== undefined ? { base: e.base } : {}), ...(e.perM2 !== undefined ? { perM2: e.perM2 } : {}) };
};
export function setNorm(key, patch) {
  let e = normEdits.find((x) => x.id === key);
  if (!e) { e = { id: key }; normEdits.push(e); }
  Object.assign(e, patch);
  scheduleSave();
}
// Действующая норма: по факту, когда истории хватает, иначе — регионала
// (решение пользователя 15.10.2026: «По факту, когда данных хватает»;
// запись графа rekomendacii-naznacheniy-i-marshruta-…). fact — итог
// measuredNorms; без него — норма регионала (сравнение факта с нормой в
// статистике).
export const FACT_MIN = 10;
export function effectiveNorm(key, fact) {
  const n = normOf(key);
  const m = fact && fact[key];
  return m && m.n >= FACT_MIN && Number.isFinite(m.perM2) ? { ...n, perM2: m.perM2, by: 'fact', n: m.n } : { ...n, by: 'norm' };
}
export const inspectMinutes = (s, fact) => {
  const n = effectiveNorm(normKindOf(s), fact);
  const area = (s && s.metrics && s.metrics.area) || 0;
  return Math.round(n.base + area * n.perM2);
};
// Нормы по факту — из всей истории осмотров; пересчёт, только когда она
// изменилась (маршрут считается на каждой перерисовке).
let factCache = { key: '', norms: {} };
export function factNorms(all) {
  const key = allAssignments().length + '|' + eventsOf({}).length;
  if (factCache.key !== key) factCache = { key, norms: measuredNorms(all) };
  return factCache.norms;
}

// Нормы по факту: длительность осмотра — от первых снимков до окончания;
// норма на 1 м² = (длительность − основа) / площадь; медиана по виду.
export function measuredNorms(all) {
  const first = new Map();
  eventsOf({}).forEach((e) => { if (e.kind === 'photos' && (!first.has(e.assignId) || e.at < first.get(e.assignId))) first.set(e.assignId, e.at); });
  const by = new Map();
  allAssignments().forEach((a) => {
    if (a.state !== 'done' || !a.doneAt || !first.has(a.id)) return;
    const s = all.get(a.typeId + '|' + a.ocId);
    const area = s && s.metrics && s.metrics.area;
    if (!area) return;
    const min = (new Date(a.doneAt) - new Date(first.get(a.id))) / 60000;
    if (min <= 0 || min > 600) return;
    const k = normKindOf(s);
    if (!by.has(k)) by.set(k, []);
    by.get(k).push({ min, area });
  });
  const out = {};
  by.forEach((list, k) => {
    const base = normOf(k).base;
    const per = list.map((x) => Math.max(0, (x.min - base) / x.area)).sort((p, q) => p - q);
    out[k] = { n: list.length, perM2: per[Math.floor(per.length / 2)], minutes: list.map((x) => x.min).sort((p, q) => p - q)[Math.floor(list.length / 2)] };
  });
  return out;
}

// --- расстояния ----------------------------------------------------------------

export const parseGps = (v) => {
  const m = /(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)/.exec(String(v || ''));
  return m ? [+m[1], +m[2]] : null;
};
const toRad = (x) => (x * Math.PI) / 180;
// Км по дорогам ≈ по прямой × 1,3 (средний коэффициент извилистости).
// Пробег дня по дорогам — сервис маршрутов OSRM по картам OSM (решение пользователя 06.11.2026: «Можно во
// внешний (OSRM/OSM)», затем «Используем OSM»): дом → осмотренные за день объекты → дом, длина маршрута в км.
// Наружу уходят только координаты точек — без имён, адресов и ЕНИ. Ответы запоминаются на вкладку.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: расчёт — на сервере (свой OSRM или договорной сервис), без обращения браузера
// к внешнему адресу; публичный сервер OSRM — только для макета (ограничение частоты запросов).
const OSRM = 'https://router.project-osrm.org/route/v1/driving/';
const osrmMemo = new Map();
export async function osrmKm(points) {
  const pts = points.filter(Boolean);
  if (pts.length < 2) return 0;
  const path = pts.map(([lat, lon]) => `${lon.toFixed(6)},${lat.toFixed(6)}`).join(';');
  if (osrmMemo.has(path)) return osrmMemo.get(path);
  const p = fetch(`${OSRM}${path}?overview=false`).then((r) => (r.ok ? r.json() : null))
    .then((j) => (j && j.code === 'Ok' && j.routes && j.routes[0] ? Math.round(j.routes[0].distance / 100) / 10 : null))
    .catch(() => null);
  osrmMemo.set(path, p);
  const km = await p;
  if (km === null) osrmMemo.delete(path);
  return km;
}
// Точки дня осмотрщика: дом (или временное жильё), объекты с законченным осмотром или выездом на этот день по
// времени окончания, дом. null — нет дома или объектов с местом.
export function dayPoints(person, date) {
  const home = homeOf(person, date).gps;
  if (!home) return null;
  const objs = allAssignments().filter((a) => a.person === person && a.plannedAt === date && a.state !== 'removed')
    .sort((x, y) => String(x.doneAt || '9').localeCompare(String(y.doneAt || '9')))
    .map((a) => gpsOfObject(a.typeId, a.ocId)).filter(Boolean);
  return objs.length ? [home, ...objs, home] : null;
}

export function roadKm(a, b) {
  const dLat = toRad(b[0] - a[0]);
  const dLon = toRad(b[1] - a[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[0])) * Math.cos(toRad(b[0])) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.3;
}
// Средняя скорость: по городу (до 15 км) — 30 км/ч, дальше — 60 км/ч.
export const driveMinutes = (km) => Math.round(km < 15 ? (km / 30) * 60 : 30 + ((km - 15) / 60) * 60);

export const loadOcRecord = (typeId, ocId) => {
  const t = getType(typeId);
  return t && t.records.loadRecord ? t.records.loadRecord(ocId) : null;
};
// Точка объекта: поле GPS карточки, а если пусто — центр рамки участка из
// Кадастра (rec.geo, 13.10.2026: координаты по ЕНИ и адресу).
export const gpsOfObject = (typeId, ocId) => {
  const rec = loadOcRecord(typeId, ocId);
  if (!rec) return null;
  const g = parseGps(rec.gps);
  if (g) return g;
  const e = rec.geo && rec.geo.extent;
  return e ? [(e[1] + e[3]) / 2, (e[0] + e[2]) / 2] : null;
};
const hm = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(Math.round(min % 60)).padStart(2, '0')}`;
const minOf = (t) => { const [h, m] = String(t || '09:00').split(':').map(Number); return h * 60 + (m || 0); };

// Дом на этот день: временное жильё, если день в его периоде (командировка),
// иначе — постоянное.
export function homeOf(person, date) {
  const p = profileOf(person);
  const trip = activitiesOn(person, date).find((a) => a.kind === 'trip' && a.homeGps);
  if (trip) return { gps: parseGps(trip.homeGps), label: 'временное жильё' };
  if (p.tempGps && p.tempFrom && p.tempFrom <= date && (!p.tempTo || p.tempTo >= date)) return { gps: parseGps(p.tempGps), label: 'временное жильё' };
  return { gps: parseGps(p.homeGps), label: 'дом' };
}

// --- маршрут дня ------------------------------------------------------------------

// skip — ключи предложенных объектов, которые регионал снял.
// propose — дополнять ли день предложениями из очереди (на «Маршруте» у
// регионала по умолчанию скрыты, пользователь 29.10.2026 «По умолчанию
// пускай будет скрыто»): без них пробег и время — только по назначенному.
// extra — объекты, отмеченные регионалом в очереди назначения ({ typeId, ocId }): встают в круг вслед за
// назначенными, ближайший следующий (пользователь 07.12.2026: «Маршрут на карте осмотрщика как будто стоит с
// назначением интегрировать»; итог — км и время).
export function dayRoute(all, person, date, skip = new Set(), { propose = true, extra = [] } = {}) {
  const p = profileOf(person);
  const home = homeOf(person, date);
  const w = workdayOf(person, date);
  const start = minOf(p.schedule.from);
  const end = minOf(p.schedule.to);
  const plan = planOf(person, date);
  const regions = new Set(plan && plan.region ? [plan.region] : (p.regions || []));
  const fact = factNorms(all);

  // Назначенные на день — по объекту, ОИ вместе.
  const fixed = new Map();
  allAssignments().forEach((a) => {
    if (a.person !== person || a.plannedAt !== date || !(isLive(a) || a.state === 'done')) return;
    const k = a.typeId + '|' + a.ocId;
    const s = all.get(k);
    if (!s || fixed.has(k)) return;
    fixed.set(k, { key: k, s, gps: gpsOfObject(a.typeId, a.ocId), fixed: true, assignId: a.id, done: a.state === 'done' });
  });
  const picked = [];
  extra.forEach((t) => {
    const k = t.typeId + '|' + t.ocId;
    const s = all.get(k);
    if (!s || fixed.has(k) || picked.some((x) => x.key === k)) return;
    picked.push({ key: k, s, gps: gpsOfObject(t.typeId, t.ocId), fixed: false, picked: true });
  });
  const noGps = [...fixed.values(), ...picked].filter((x) => !x.gps);

  // Кандидаты — очередь «К назначению» с координатами, в области плана.
  const cand = (propose ? queueBase(all) : [])
    .filter((s) => !fixed.has(s.typeId + '|' + s.id) && !skip.has(s.typeId + '|' + s.id) && !picked.some((x) => x.key === s.typeId + '|' + s.id))
    .filter((s) => regionFits([...regions], regionOf(s)))
    .map((s) => ({ key: s.typeId + '|' + s.id, s, gps: gpsOfObject(s.typeId, s.id), fixed: false, cov: s.cov }))
    .filter((x) => x.gps);

  const stops = [];
  let at = home.gps;
  let t = start;
  let km = 0;
  const leg = (to) => { const d = at ? roadKm(at, to) : 0; return { km: d, min: at ? driveMinutes(d) : 0 }; };
  const take = (x) => {
    const l = leg(x.gps);
    const arrive = t + l.min;
    const insp = inspectMinutes(x.s, fact);
    stops.push({ ...x, km: l.km, drive: l.min, arrive: hm(arrive), inspect: insp, leave: hm(arrive + insp) });
    t = arrive + insp;
    km += l.km;
    at = x.gps;
  };
  // Назначенные — в порядке, который задал осмотрщик (план дня, order —
  // указание пользователя 14.10.2026 «нужна возможность перетаскиванием
  // менять порядок для поездки»), остальные — ближайший следующий.
  let rest = [...fixed.values()].filter((x) => x.gps);
  ((plan && plan.order) || []).forEach((k) => {
    const x = rest.find((y) => y.key === k);
    if (!x) return;
    rest = rest.filter((y) => y !== x);
    take(x);
  });
  rest = rest.concat(picked.filter((x) => x.gps));
  while (rest.length) {
    rest.sort((a, b) => roadKm(at || a.gps, a.gps) - roadKm(at || b.gps, b.gps));
    take(rest.shift());
  }
  // Предложенные — пока круг с возвращением укладывается в день.
  const proposed = [];
  if (home.gps && w.ok) {
    let pool = cand.slice();
    while (pool.length) {
      pool.sort((a, b) => roadKm(at, a.gps) - roadKm(at, b.gps));
      const x = pool.shift();
      const l = leg(x.gps);
      const finish = t + l.min + inspectMinutes(x.s, fact) + driveMinutes(roadKm(x.gps, home.gps));
      if (finish > end) { if (l.km > 60) break; continue; }
      take(x);
      proposed.push(x.key);
      pool = pool.filter((y) => y.key !== x.key);
    }
  }
  // Дальняя область: объекты в области плана есть, но ни один не
  // укладывается в день с возвращением — словами, сколько ехать, и кто
  // живёт ближе (его свободные дни до конца месяца). Решение пользователя
  // 15.10.2026: «Просто указываем, кто есть ближе и какие окна у него на этот
  // месяц. Нет - значит предупреждаем».
  let far = null;
  if (home.gps && w.ok && cand.length && !proposed.length) {
    const near = cand.map((x) => ({ x, km: roadKm(home.gps, x.gps) })).sort((a, b) => a.km - b.km)[0];
    const one = driveMinutes(near.km);
    if (start + 2 * one + inspectMinutes(near.x.s, fact) > end) {
      far = { regions: [...regions], km: Math.round(near.km), min: one, closer: closerPeople(person, date, cand, fact) };
    }
  }
  const back = at && home.gps ? { km: roadKm(at, home.gps), min: driveMinutes(roadKm(at, home.gps)) } : { km: 0, min: 0 };
  const finish = t + back.min;
  return {
    person, date, home, work: w, regions: [...regions], start: hm(start), end: hm(end),
    stops, proposed, noGps, far, back: { ...back, arrive: hm(finish) }, ordered: !!(plan && plan.order && plan.order.length),
    km: Math.round(km + back.km), driveMin: stops.reduce((n, x) => n + x.drive, 0) + back.min,
    inspectMin: stops.reduce((n, x) => n + x.inspect, 0), over: finish > end ? Math.round(finish - end) : 0,
  };
}

// Кто живёт ближе к объектам дальней области: круг «дом — ближайший объект —
// дом» с осмотром укладывается в его рабочий день; свободные дни — рабочие,
// без отсутствий, работы вне выездов и назначений, от даты до конца месяца.
function closerPeople(person, date, cand, fact) {
  const last = new Date(date + 'T00:00:00');
  last.setMonth(last.getMonth() + 1, 0);
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const busy = new Set(allAssignments().filter(isLive).map((a) => a.person + '|' + a.plannedAt));
  return profileNames().filter((n) => n !== person).map((name) => {
    const h = homeOf(name, date).gps;
    if (!h) return null;
    const near = cand.map((x) => ({ x, km: roadKm(h, x.gps) })).sort((a, b) => a.km - b.km)[0];
    const p = profileOf(name);
    const s = minOf(p.schedule.from);
    const e = minOf(p.schedule.to);
    if (s + 2 * driveMinutes(near.km) + inspectMinutes(near.x.s, fact) > e) return null;
    const days = [];
    for (const d = new Date(date + 'T00:00:00'); d <= last && days.length < 6; d.setDate(d.getDate() + 1)) {
      const k = iso(d);
      if (workdayOf(name, k).ok && !activitiesOn(name, k).length && !busy.has(name + '|' + k)) days.push(k);
    }
    return { name, km: Math.round(near.km), days };
  }).filter(Boolean).sort((a, b) => a.km - b.km).slice(0, 3);
}

// --- кому и когда назначить -----------------------------------------------------
//
// Решения пользователя 15.10.2026 (запись графа rekomendacii-naznacheniy-i-
// marshruta-…): рекомендовать регионалу осмотрщика и день; при споре
// соображений — сначала равномерная загрузка, затем срок и дорога. С 05.12.2026 загрузка в подборе не участвует
// (пользователь: «Процент их загрузки мы не можем рассчитывать») — сначала срок, затем дорога.
//
// Время дня — по настоящим данным: дорога от дома (временного жилья) через
// назначенные объекты и обратно плюс осмотры по действующим нормам (по факту,
// когда истории хватает). Загрузка — доля рабочего времени ближайших рабочих
// дней, уже занятая выездами. Лучший день осмотрщика — где объект добавляет
// меньше всего дороги и день после вставки укладывается в график; дни с
// отсутствием или работой вне выездов (кроме командировки) не берутся; к сроку
// — если можно.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: перебор «человек × день» — на сервере, по
// маршрутизатору (OSRM, Valhalla) и с решателем задачи коммивояжёра; здесь —
// прямая × 1,3 и ближайший следующий.
export function dayLoad(all, person, date, extra = [], fact = factNorms(all)) {
  const p = profileOf(person);
  const home = homeOf(person, date).gps;
  const stops = [];
  const add = (typeId, ocId) => {
    const k = typeId + '|' + ocId;
    const s = all.get(k);
    if (!s || stops.some((x) => x.key === k)) return;
    stops.push({ key: k, s, gps: gpsOfObject(typeId, ocId) });
  };
  allAssignments().forEach((a) => { if (a.person === person && a.plannedAt === date && isLive(a)) add(a.typeId, a.ocId); });
  extra.forEach((t) => add(t.typeId, t.ocId));
  let at = home;
  let drive = 0;
  let rest = stops.filter((x) => x.gps);
  while (rest.length) {
    rest.sort((a, b) => roadKm(at || a.gps, a.gps) - roadKm(at || b.gps, b.gps));
    const x = rest.shift();
    if (at) drive += driveMinutes(roadKm(at, x.gps));
    at = x.gps;
  }
  if (at && home) drive += driveMinutes(roadKm(at, home));
  const inspect = stops.reduce((n, x) => n + inspectMinutes(x.s, fact), 0);
  return { drive, inspect, total: drive + inspect, avail: minOf(p.schedule.to) - minOf(p.schedule.from), n: stops.length };
}

const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const ddmm = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;

// Раскладка пачки объектов по дням осмотрщика (решение пользователя 05.11.2026 «Раскладка с правкой»):
// рабочие дни подряд от from (сегодня), в день — пока объекты с дорогой от дома и уже назначенным
// помещаются в рабочее время (dayLoad); раньше — с более ранним сроком, объекты одного населённого
// пункта — рядом, чтобы ложились в один день. Возвращает Map «тип|запись» → день ('' — не поместилось).
export function layoutBatch(all, person, targets, { from = '', days = 30 } = {}) {
  const fact = factNorms(all);
  const out = new Map();
  const place = (t) => String((all.get(t.typeId + '|' + t.ocId) || {}).city || '');
  const order = targets.slice().sort((a, b) => String(deadlineOf(a.typeId, a.ocId) || '9999').localeCompare(String(deadlineOf(b.typeId, b.ocId) || '9999'))
    || place(a).localeCompare(place(b), 'ru'));
  const start = new Date((from || isoOf(new Date())) + 'T00:00:00');
  let rest = order;
  for (let i = 0, d = new Date(start); rest.length && i < days * 3; i++, d.setDate(d.getDate() + 1)) {
    const day = isoOf(d);
    if (!workdayOf(person, day).ok) continue;
    // День, уже занятый назначениями до предела, пропускается.
    const base = dayLoad(all, person, day, [], fact);
    if (base.n && base.total >= base.avail) continue;
    const put = [];
    // Сначала — объекты того же места, что первый оставшийся: маршрут дня короче. Первый объект дня
    // ложится всегда — дальний выезд занимает день целиком; дальше — пока помещается в рабочее время.
    const first = place(rest[0]);
    const tryOrder = [...rest.filter((t) => place(t) === first), ...rest.filter((t) => place(t) !== first)];
    tryOrder.forEach((t) => {
      if (!put.length) { put.push(t); return; }
      const l = dayLoad(all, person, day, [...put, t], fact);
      if (l.total <= l.avail) put.push(t);
    });
    put.forEach((t) => out.set(t.typeId + '|' + t.ocId, day));
    rest = rest.filter((t) => !put.includes(t));
  }
  rest.forEach((t) => out.set(t.typeId + '|' + t.ocId, ''));
  return out;
}

// people — строки осмотрщиков ({ name, live, fired }), targets — объекты
// ({ typeId, ocId }), date — плановая дата, если её уже выбрали.
export function recommendAssign(all, people, targets, date = '', { days = 10 } = {}) {
  const keys = new Set(targets.map((t) => t.typeId + '|' + t.ocId));
  const insts = new Set(targets.map((t) => (all.get(t.typeId + '|' + t.ocId) || {}).institution).filter(Boolean));
  const deadline = targets.map((t) => deadlineOf(t.typeId, t.ocId)).filter(Boolean).sort()[0] || '';
  const today = isoOf(new Date());
  // Области объектов — для доводов «другая область» и «командировка: …» (были в подборе до 52c011ab, возвращены
  // 24.11.2026: регионал видит словами, почему человек дальше).
  const regions = new Set(targets.map((t) => all.get(t.typeId + '|' + t.ocId)).filter(Boolean).map(regionOf).filter(Boolean));
  return people.filter((p) => !p.fired).map((p) => {
    const window = [];
    for (const d = new Date(today + 'T00:00:00'); window.length < days; d.setDate(d.getDate() + 1)) {
      const k = isoOf(d);
      if (workdayOf(p.name, k).ok) window.push(k);
      if (d - new Date(today + 'T00:00:00') > 60 * 864e5) break;
    }
    const free = (k) => !activitiesOn(p.name, k).some((a) => a.kind !== 'trip');
    // День — ближайший рабочий без отпуска, обучения и т. п., лучше в срок. Поместится ли объект по времени дня,
    // не считается (пользователь 07.12.2026: модель времени дня «пока что убираем» вслед за загрузкой).
    const tries = (date ? [date] : window).filter((k) => workdayOf(p.name, k).ok && free(k))
      .map((k) => ({ day: k, meets: !deadline || k <= deadline }));
    tries.sort((a, b) => (b.meets - a.meets) || a.day.localeCompare(b.day));
    const best = tries[0] || null;
    const mine = allAssignments().filter((a) => a.person === p.name);
    const beenHere = mine.some((a) => keys.has(a.typeId + '|' + a.ocId));
    const beenInst = !beenHere && mine.some((a) => insts.has((all.get(a.typeId + '|' + a.ocId) || {}).institution));
    // Процент загрузки и минуты дороги не показываются и подбор по ним не упорядочивается (пользователь 05.12.2026:
    // «Процент их загрузки мы не можем рассчитывать. Схема ломается. Так же вырезаем что связано с kpi»).
    const reasons = [];
    // Расстояние от дома до ближайшего из объектов — видно, что объект в другой области.
    const home = homeOf(p.name, date || today).gps;
    const pts = targets.map((t) => gpsOfObject(t.typeId, t.ocId)).filter(Boolean);
    const km = home && pts.length ? Math.round(Math.min(...pts.map((g) => roadKm(home, g)))) : null;
    // Выбранная дата занята не выездами — причиной словами, как раньше
    // («Кого назначить»): отпуск, работа дома, обучение.
    const off = date ? workdayOf(p.name, date) : { ok: true };
    const busyAct = date ? activitiesOn(p.name, date).filter((a) => a.kind !== 'trip') : [];
    if (!off.ok) reasons.push({ ok: false, text: off.reason });
    else if (busyAct.length) reasons.push({ ok: false, text: busyAct.map((a) => activityKind(a.kind).short + (a.region ? ` (${a.region})` : '')).join(', ') });
    else if (best) reasons.push({ ok: true, text: date ? 'в этот день' : `день ${ddmm(best.day)}` });
    else reasons.push({ ok: false, text: 'нет свободного дня', tip: `в ближайшие ${window.length} раб. дн.` });
    if (km !== null) reasons.push({ ok: km <= 45, text: `от дома ${km} км` });
    // Область: командировка туда на выбранный день — плюс; область профиля не та — «другая область».
    // Бишкек и Чуйская область — одна зона подбора (model.js zoneOf).
    const tripHere = date && activitiesOn(p.name, date).some((a) => a.kind === 'trip' && [...regions].some((r) => sameZone(r, a.region)));
    const regionOk = !regions.size || [...regions].some((r) => regionFits(p.regions, r));
    if (tripHere) reasons.push({ ok: true, text: `командировка: ${[...regions].join(', ')}` });
    else if (!regionOk) reasons.push({ ok: false, text: 'другая область', tip: `области осмотрщика: ${areaNames(p.regions)}` });
    // Уже назначено на этот день — сколько.
    const sameDay = date ? mine.filter((a) => isLive(a) && a.plannedAt === date).length : 0;
    if (sameDay) reasons.push({ ok: true, text: `уже ${sameDay} на ${ddmm(date)}` });
    if (deadline && deadline < today) reasons.push({ ok: false, text: `срок ${ddmm(deadline)} прошёл` });
    // «Не успевает к сроку» при «нет свободного дня» — повтор: не пишется.
    else if (deadline && best) reasons.push({ ok: best.meets, text: best.meets ? `успевает к ${ddmm(deadline)}` : `не успевает к ${ddmm(deadline)}` });
    if (beenHere) reasons.push({ ok: true, text: 'был на объекте' });
    else if (beenInst) reasons.push({ ok: true, text: 'был в учреждении' });
    return { ...p, reasons, best, bestDay: best ? best.day : '', regionOk: regionOk || !!tripHere };
  }).sort((a, b) => (!!b.best - !!a.best)
    || ((b.best && b.best.meets) - (a.best && a.best.meets))
    || (a.bestDay || '9').localeCompare(b.bestDay || '9')
    || a.name.localeCompare(b.name, 'ru'));
}
