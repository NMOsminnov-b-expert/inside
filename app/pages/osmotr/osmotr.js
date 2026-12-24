// Страница осмотрщиков — веб-страница осмотрщика (перенос приложения «Осмотр»
// в веб, решение пользователя 16.11.2026: «перенести из PWA все в веб. За
// референс возьмем веб версию базы… возьмешь стили, разметку. будем
// адаптировать тот интерфейс под логику»). Образец вида — мобильный вид
// стенда E•state (снимки docs/источники/система/estate-мобильный-вид/), логика
// и поля — приложения «Осмотр» (osmotr/). Граф: решение
// osmotrschik-vidit-tolko-nuzhnoe-dlya-vyezda-…
//
// Что видит осмотрщик (16.11.2026: «Осмотрщик видит СЛИШКОМ много… как
// доехать, где опознать + поэтажка с генпланом»): адрес, участок на карте и
// маршрут, контакт на месте, ЕНИ, документы для выезда, состав объекта.
// Данные карточки ЦОД (класс, площади по документам, конструктив, износ,
// состояние) осмотрщику не показываются и не правятся. Отдельных разделов
// «как доехать» и «где опознать» нет — сведения встроены в экраны.
//
// Экраны — адресом #/osmotr?v=…: today (главная «Мои объекты»), trips («Выезды»,
// &f — отбор по типам: real, vehicle, inv; &s — open, done, all, back, late; &i — подведомственные «учреждение · подведомственная» через «|»; &q — поиск, прежний v=search ведёт сюда же), menu, notes, obj (&id —
// «typeId|ocId», &tab — task, docs), doc (&id, &doc — документ), oi (&id, &oi — объект имущества: разделы
// осмотра раскрываемыми блоками), sec (&id, &oi, &s — тот же экран ОИ с раскрытым разделом), app —
// приложение «Осмотр» в рамке (пока перенос не закончен), car (&id, &car — автомобиль, выявленный на месте), stats (&u — week, month, quarter; &o — шагов назад) — своя
// статистика.
//
// Прежний экран осмотрщика (#/insp, pages/inspector) убран 16.11.2026; его
// адреса открывают эту страницу. Общее для осмотров — в pages/inspection.
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: назначения, документы, участок — API сервера
// (сейчас — data.js поверх данных браузера).

import { setCrumbs, setActiveNav } from '../../shell/shell.js';
import { esc } from '../../kernel/dom.js';
import { foldSearch, fmtEni } from '../../kernel/fmt.js';
import { session, roleLabel } from '../../kernel/session.js';
import { loadMapLibre, createMap, ownParcelsGL } from '../../kernel/mapgl.js';
import { resultsOf, personValuesOf, peekPersonValues, coPeopleOf, saveResults, addResultPhoto } from '../../kernel/inspectionResults.js';
import { ODO_UNITS, dayLegs, legsTotals, carryOver, nextWorkday, handReasons, takeForDay, planOf, absenceOn, absenceLabel, startWork, myAssignsOn, finishWork, requestMove, logEvent, eventsOf, changed, isLive, assignmentsOfPerson, reportOf, saveReport, lateWorkdays, LATE_REPORT_WORKDAYS, workdayOf, offBySchedule, allCadRequests, cadOfPerson, cadBranch, cadKindLabel, cadResultLabel, answerCadRow, detachCadFile, cadFileAccepted } from '../../kernel/inspections.js';
import { osrmKm, dayPoints } from '../inspections/route.js';
import { periodOf, statsFor, fmtMetric, accountsFor, ACCOUNTS } from '../inspections/statsData.js';
import { markItem, markOf, addItemPhoto, removeItemPhoto, extrasOf, addExtra } from '../../kernel/inventories.js';
import { getValue, setValue, isFilled } from '../../kernel/fieldSchema.js';
import { addScan, removeScan, replaceScan } from '../inspection/tasks.js';
import { isDocHolderOi } from '../../kernel/scanQueue.js';
import { loadTask, ownOis, photoCatsOf, addPhoto, removePhoto, movePhoto, foundOi, addFoundOi, removeFoundOi, foundCat, addFoundCar, setFoundCar, saveFoundCar, foundCarEmpty } from '../inspection/tasks.js';
import { myObjects, docsOf, findObject, fillGeo, onGeoDone, isoDay, inventoryOf, titleOf, tsLine, INV_TYPE } from './data.js';
import { notesOf, markRead } from './feed.js';
import { icon, CHEV, topHTML, backTopHTML, stripHTML, tabBarHTML, shutterHTML, sheetHTML, sheetItems, headHTML, groupHTML, tileHTML, numTileHTML,
  rowHTML, pairHTML, actRowHTML, ringHTML, nodeHTML, nowStepHTML, letterHTML, segsHTML, countsHTML, emptyHTML, splitAddress } from '../../kit/phone.js';
import { pwaSections, pwaDefaults, OBJ_KIND } from './params.js';
import { instrIndex, instrDoc, instrUrl, sectionsOf, searchInstr, allDocs, instrForItem, instrForPlace } from './instructions.js';

const HREF = '#/osmotr';

// Типы объектов к осмотру — отбор в «Выездах» и пункты меню (16.11.2026: «у нас
// еще и описи есть»; «Фильтры должны быть только там, где видны сами обьекты.
// На экране сегодня их по идее не будет»). Оборудование — описи и механизмы, в том числе внутри недвижимости.
const KINDS = [
  { key: 'real', label: 'Недвижимое', test: (o) => o.entity === 'real' },
  { key: 'vehicle', label: 'Транспорт', test: (o) => o.entity === 'vehicle' },
  { key: 'inv', label: 'Оборудование', test: (o) => o.entity === 'inventory' || (o.inventories || []).length > 0 },
];
// Несколько типов сразу (пользователь 18.11.2026: «тип имущества тоже должен чекбоксом выделяться, вдруг я захочу
// посмотреть тс и недвижку у определённых учреждений»): &f — ключи через «|», объект подходит под любой из них.
const kindSel = (f) => String(f || '').split('|').filter((k) => KINDS.some((x) => x.key === k));
const byKind = (list, f) => {
  const ks = KINDS.filter((x) => kindSel(f).includes(x.key));
  return ks.length ? list.filter((o) => ks.some((k) => k.test(o))) : list;
};

// Состояние словом — как в приложении (EstateUi.kt, estateState).
function stateOf(o) {
  if (o.car && o.car.unsaved) return { word: 'Не сохранён', tone: 'amber' };
  if (o.removed) return { word: 'Снято регионалом', tone: 'slate' };
  if (o.state === 'done') return { word: 'Закончен', tone: 'green' };
  if ((o.returned || []).length) return { word: 'На доосмотр', tone: 'amber' };
  if (o.state === 'progress') return { word: 'В работе', tone: 'blue' };
  return { word: 'Назначено', tone: 'violet' };
}
const shortDate = (iso) => (iso && iso.length >= 10 ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}` : iso || '');
const WEEKDAYS = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
const MONTHS = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
const href = (q) => HREF + '?' + Object.entries(q).filter(([, v]) => v !== '' && v != null).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
// Маршрут — одной кнопкой, выбор навигатора — системе телефона (пользователь 17.11.2026: «эту ссылку в идеале
// передавать системе, что бы там человек сам из выпадающего списка системы выбирал приложение»). Практика
// (OSM wiki «Geo URI scheme»; Oracle Field Service, действие Navigate): Android — geo:-ссылка, система
// предлагает установленные навигаторы (2ГИС, Google, Яндекс…); iPhone — своего выбора нет, maps:// открывает
// Apple Карты; компьютер — Google Карты в браузере. По точке, без неё — по адресу.
export function routeHref(p, ua = typeof navigator !== 'undefined' ? navigator.userAgent : '') {
  const pt = p.lat != null && p.lon != null;
  const a = encodeURIComponent(p.address || '');
  if (!pt && !a) return '';
  const at = pt ? `${p.lat},${p.lon}` : '';
  if (/Android/i.test(ua)) return pt ? `geo:${at}?q=${at}(${encodeURIComponent(p.name || p.title || '')})` : `geo:0,0?q=${a}`;
  if (/iPhone|iPad|iPod/i.test(ua)) return `maps://?daddr=${pt ? at : a}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${pt ? at : a}`;
}

// --- значки (контур 24×24, как у стенда) --------------------------------------------------------
const I = {
  today: '<path d="M8 3v3M16 3v3M4 8h16M5 5h14v15H5zM9 13h2v2H9z"/>',
  trips: '<path d="m3 11 9-7 9 7M6 9.5V20h12V9.5M10 20v-5h4v5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m20 20-4.2-4.2"/>',
  menu: '<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  task: '<path d="M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h4"/>',
  docs: '<path d="M7 3h7l5 5v13H7zM14 3v5h5M10 13h6M10 17h4"/>',
  back: '<path d="m15 6-6 6 6 6"/>',
  chev: '<path d="m9 6 6 6-6 6"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  check: '<path d="m5 12 5 5 9-10"/>',
  real: '<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6"/>',
  vehicle: '<path d="M3 16V8h11v8M14 11h4l3 3v2h-7M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>',
  inv: '<path d="M12 8.5a3.5 3.5 0 1 0 0 7 3.5 3.5 0 0 0 0-7zM12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1"/>',
  phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>',
  mail: '<path d="M3 6h18v12H3zM3 7l9 6 9-6"/>',
  book: '<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6M20 4v14h-6"/>',
  clip: '<path d="M21 11.5 12.5 20a5 5 0 0 1-7-7L14 4.5a3.3 3.3 0 0 1 4.7 4.7l-8.5 8.5a1.7 1.7 0 0 1-2.4-2.4L15.5 7.6"/>',
  route: '<path d="M6 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 15V9a4 4 0 0 1 4-4h4M18 9v6a4 4 0 0 1-4 4h-4"/>',
  copy: '<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 13l9 5 9-5"/>',
  alert: '<path d="M12 4 2 20h20zM12 10v4M12 17h.01"/>',
  app: '<path d="M7 2h10v20H7zM11 18h2"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  camera: '<path d="M4 7h3l2-3h6l2 3h3v13H4z"/><circle cx="12" cy="13" r="4"/>',
  photo: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/>',
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
  stats: '<path d="M4 4v16h16M8 16v-4M12 16V8M16 16v-6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
};
const ico = (k, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${I[k] || ''}</svg>`;
// Значок — по типу ОЦ, как в приложении (EstateUi.kt, typeIcon): участок — слои карты.
const kindName = (o) => (o.entity === 'vehicle' ? 'vehicle' : o.entity === 'inventory' ? 'mech' : o.typeId === 'land-plot' ? 'land' : 'estate');
const kindTone = (o) => ({ vehicle: 'violet', mech: 'amber', land: 'green' }[kindName(o)] || 'blue');

// --- части экранов ------------------------------------------------------------------------------
const chip = (o) => { const st = stateOf(o); return `<button type="button" class="pc-stpill" data-tone="${st.tone}" tabindex="-1"><i aria-hidden="true"></i>${esc(st.word)}</button>`; };
// Шапка раздела с полосой «Выезды · Календарь · Ещё» — общая у списков; render() выносит её над содержимым.
const head = (html) => `<!--head-->${html}<!--/head-->`;
const STRIP = [['trips', 'Выезды', href({ v: 'trips' })], ['plans', 'Календарь', href({ v: 'plans' })]];
const STRIP_MORE = [...STRIP, ['cad', 'Запросы документов', href({ v: 'cad' })], ['report', 'Отчёт дня', href({ v: 'report' })], ['stats', 'Статистика', href({ v: 'stats' })]];
const listTop = (title, at, unread) => head(`${topHTML({ title, more: true, inbox: href({ v: 'notes' }), unread })}${stripHTML(STRIP, at, !STRIP.some(([k]) => k === at))}`);
const back = (to, label, right = '') => backTopHTML({ to, label, right });







// Строка выезда: улица, город и вид, учреждение, отметки; справа день.
const weekday = (iso) => ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][new Date(iso + 'T00:00:00').getDay()];
const tripDate = (iso) => (iso ? `${shortDate(iso)}, ${weekday(iso)}` : 'День не выбран');
// Улица — заголовком, город — подписью; у техники заголовок — марка и номер, адрес — подписью.
function tripText(o) {
  if (o.entity === 'real') { const a = splitAddress(o.title); return { title: a.street || o.title, where: [a.place, o.typeLabel].filter(Boolean).join(' · ') }; }
  return { title: o.ts || o.title, where: [o.ts && o.ts !== o.title ? o.title : '', o.typeLabel].filter(Boolean).join(' · ') };
}
const objHref = (o, x = {}) => (o.car ? href({ v: 'car', id: o.id, car: o.car.id }) : href({ v: 'obj', id: o.id, ...x }));
function objRow(o) {
  const st = stateOf(o);
  const ask = o.state !== 'done' && !o.car ? askCount(o) : 0;
  const live = o.state !== 'done' && !o.removed;
  const f = tripText(o);
  const marks = [o.early ? '<span class="iv-rank" data-priority="p2">Досрочно</span>' : '',
    st.word === 'Назначено' ? '' : `<span class="iv-st" style="--c:var(--tone-${st.tone})">${esc(st.word)}</span>`,
    o.deadline && live ? `<span class="${o.deadline < isoDay() ? 'iv-late' : ''}">срок ${esc(shortDate(o.deadline))}</span>` : '',
    ask ? `<span class="iv-st" style="--c:var(--tone-violet)">Запросить документы: ${ask}</span>` : ''].join('');
  return `<a class="ps-r ps-trip iv-visit" href="${objHref(o)}" data-priority="normal">
    <span class="ps-tx"><b>${esc(f.title)}</b><small>${esc(f.where)}</small>${o.institution ? `<small>${esc(o.institution)}</small>` : ''}${marks ? `<small class="iv-marks">${marks}</small>` : ''}</span>
    <span class="ps-day">${esc(tripDate(o.plannedAt))}</span>${CHEV}</a>`;
}

// --- экраны -------------------------------------------------------------------------------------
// --- планы: 28 дней вперёд (как в приложении «Осмотр», EstateDay.kt, PlansScreen) ------------------------------
// Не сделано раньше; по дням — область из плана месяца, отсутствие, выезды; нерабочий день — бледно. Внизу — задачи
// без даты с «Взять на день»: на любой из ближайших 28 дней, не только на сегодня (автор приложения, 06.11.2026).
const PLAN_DAYS = 28;
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoDay(d); };
function dayHead(iso, today) {
  const d = new Date(iso + 'T00:00:00');
  const rel = iso === today ? 'Сегодня' : iso === addDays(today, 1) ? 'Завтра' : WEEKDAYS[d.getDay()];
  return `${rel}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
const chipDay = (iso) => { const d = new Date(iso + 'T00:00:00'); return `${['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'][d.getDay()]} ${shortDate(iso)}`; };
function planRow(o, sub = '', take = null) {
  const subs = [sub, o.moveReq ? 'запрошен перенос на ' + shortDate(o.moveReq.date) : ''].filter(Boolean).join(' · ');
  const open = take && take.open === o.id;
  const late = o.plannedAt && o.plannedAt < isoDay();
  const row = rowHTML({ tile: tileHTML(kindName(o), late ? 'rose' : kindTone(o)), title: tripText(o).title, subs: [subs], href: href({ v: 'obj', id: o.id })});
  if (!take) return row;
  return `${row}<div class="om-take-line"><button type="button" class="btn om-take-btn" data-take="${esc(o.id)}" aria-expanded="${open}">Взять на день</button></div>
    ${open ? `<form class="om-take" data-take-form="${esc(o.id)}">
      <div class="iv-chips om-line" role="radiogroup" aria-label="День">${Array.from({ length: PLAN_DAYS }, (_, i) => addDays(take.today, i)).map((d) => `<label class="dc-chip" aria-pressed="${d === take.day}"><input type="radio" name="day" value="${d}"${d === take.day ? ' checked' : ''} hidden>${chipDay(d)}</label>`).join('')}</div>
      <button class="btn btn-primary iv-wide" type="submit">Взять на ${esc(chipDay(take.day))}</button>
    </form>` : ''}`;
}
function viewPlans(all, ui, q, unread) {
  const person = session.state.person;
  const today = isoDay();
  const live = all.filter((o) => o.state !== 'done' && !o.removed);
  const overdue = live.filter((o) => o.plannedAt && o.plannedAt < today);
  const noDate = live.filter((o) => !o.plannedAt);
  const take = { open: ui.take, day: ui.takeDay || today, today };
  const info = (d) => {
    const plan = planOf(person, d);
    const ab = absenceOn(person, d);
    // Нерабочий — по графику человека (находка аудита 17.11.2026: выходными считались суббота и воскресенье).
    const w = workdayOf(person, d);
    return { d, items: live.filter((o) => o.plannedAt === d), region: plan ? [plan.region, plan.district, plan.institutions].filter(Boolean).join(' · ') : '',
      absence: ab ? [absenceLabel(ab.kind), ab.note].filter(Boolean).join(' — ') : '', off: ab ? offBySchedule(person, d) : !w.ok };
  };
  const mode = ['grid', 'list'].includes(q.m) ? q.m : 'week';
  const last = addDays(today, PLAN_DAYS - 1);
  const at = q.d >= today && q.d <= last ? q.d : today;
  const monday = (iso) => addDays(iso, -((new Date(iso + 'T00:00:00').getDay() + 6) % 7));
  const from = mode === 'grid' ? monday(today) : monday(at);
  const cells = Array.from({ length: mode === 'grid' ? 35 : 7 }, (_, i) => addDays(from, i)).filter((d) => mode !== 'grid' || d <= addDays(monday(last), 6));
  const to = (d) => href({ v: 'plans', m: mode === 'week' ? '' : mode, d });
  const dayNo = (iso) => Number(iso.slice(8, 10));
  const cell = (d) => {
    const x = info(d);
    const dots = [d < today && x.items.length ? 'rose' : '', d >= today && x.items.length ? 'blue' : '', x.region ? 'amber' : ''].filter(Boolean);
    const inner = `<b>${dayNo(d)}</b><span aria-hidden="true">${dots.map((t) => `<i style="--c:var(--tone-${t})"></i>`).join('')}</span>`;
    return d < today || d > last ? `<button type="button" disabled>${inner}</button>`
      : `<button type="button" data-ps-go="${to(d)}" aria-pressed="${d === at}"${d === today ? ' aria-current="date"' : ''} aria-label="${esc(dayHead(d, today))}: выездов ${x.items.length}">${inner}</button>`;
  };
  const shift = (n) => { const d = addDays(monday(at), n * 7); const t = d < today ? today : d; return n < 0 && monday(at) <= today ? '' : t > last ? '' : t; };
  const pager = (n, label, turn) => { const t = shift(n); return t && mode === 'week' ? `<a class="btn btn-ghost" href="${to(t)}" aria-label="${label}">${turn}</a>` : `<button type="button" class="btn btn-ghost" aria-label="${label}" disabled>${turn}</button>`; };
  const end = cells[cells.length - 1] > last ? last : cells[cells.length - 1];
  const start = cells[0] < today ? today : cells[0];
  const span = start.slice(5, 7) === end.slice(5, 7) ? `${dayNo(start)}–${dayNo(end)} ${MONTHS[+end.slice(5, 7) - 1].slice(0, 3)}.` : `${dayNo(start)} ${MONTHS[+start.slice(5, 7) - 1].slice(0, 3)}. – ${dayNo(end)} ${MONTHS[+end.slice(5, 7) - 1].slice(0, 3)}.`;
  const day = (d) => {
    const x = info(d);
    return `<h3 class="ps-h">${esc(dayHead(d, today))}${x.off ? '<b>нерабочий</b>' : x.items.length ? `<b>${x.items.length}</b>` : ''}</h3>
      <div class="ps-gl" data-day="${d}">${x.region ? `<div class="ps-r om-region"><span class="ps-tx"><small>${esc(x.region)}</small></span></div>` : ''}
      ${x.absence ? `<div class="ps-r"><span class="ps-tx"><b class="iv-amber">${esc(x.absence)}</b></span></div>` : ''}
      ${x.items.map((o) => planRow(o)).join('') || (x.absence ? '' : '<div class="ps-r"><span class="ps-tx"><b>Выездов нет</b></span></div>')}</div>`;
  };
  const board = `<div class="phc-board"><div class="phc-head">${pager(-1, 'Предыдущая неделя', icon('back', 18))}<strong aria-live="polite">${esc(span)}</strong>${pager(1, 'Следующая неделя', icon('chev', 18))}<a class="btn btn-ghost" href="${to(today)}">Сегодня</a></div>
    <div class="phc-grid">${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((x) => `<small aria-hidden="true">${x}</small>`).join('')}${cells.map(cell).join('')}</div>
    <div class="iv-key"><span><i style="--c:var(--tone-blue)"></i>Назначено</span><span><i style="--c:var(--tone-amber)"></i>План района</span></div></div>`;
  const list = Array.from({ length: PLAN_DAYS }, (_, i) => addDays(today, i)).filter((d) => { const x = info(d); return x.items.length || x.region || x.absence; });
  return `${listTop('Календарь', 'plans', unread)}<section class="iv-page iv-phone-plan">
    <div class="insp-segs phc-modes" role="group" aria-label="Календарь">${[['', 'Неделя'], ['grid', '28 дней'], ['list', 'Расписание']].map(([k, l]) => `<a class="insp-seg${(q.m || '') === k ? ' on' : ''}" role="button" aria-pressed="${(q.m || '') === k}" href="${href({ v: 'plans', m: k, d: q.d })}">${l}</a>`).join('')}</div>
    ${mode === 'list' ? list.map(day).join('') || emptyHTML('На 28 дней выездов нет') : board + day(at)}
    ${overdue.length ? `${headHTML('Не сделано раньше', overdue.length)}<div class="ps-gl">${overdue.map((o) => planRow(o, ['с ' + shortDate(o.plannedAt), o.deadline ? 'срок ' + shortDate(o.deadline) : ''].filter(Boolean).join(' · '))).join('')}</div>` : ''}
    ${noDate.length ? `<h3 class="ps-h" id="om-nodate">Без даты<b>${noDate.length}</b></h3><div class="ps-gl">${noDate.map((o) => planRow(o, o.deadline ? 'срок ' + shortDate(o.deadline) : '', take)).join('')}</div>` : ''}</section>`;
}

// --- инструкции по осмотрам (как в приложении «Осмотр»: InstructionsScreen.kt) --------------------------------
// Список по группам и поиск по тексту всех инструкций; документ — полоса разделов, текст с жирным и курсивом,
// фото (касание — во всю вкладку), страницы бланка, файл для организации. Данные — pages/osmotr/instructions.js.
const runsHTML = (runs) => (runs || []).map(([t, st]) => { let h = esc(t); if (st & 2) h = `<i>${h}</i>`; if (st & 1) h = `<b>${h}</b>`; return h; }).join('');
function imgHTML(id, im) {
  return `<figure class="om-ifig"><a href="${esc(instrUrl(id, im.f))}" target="_blank" rel="noopener"><img src="${esc(instrUrl(id, im.f))}" width="${im.w}" height="${im.h}" alt="${esc((im.cap || []).map((r) => r[0]).join('') || 'Фото к инструкции')}" loading="lazy"></a>${(im.cap || []).length ? `<figcaption>${runsHTML(im.cap)}</figcaption>` : ''}</figure>`;
}
function blockHTML(id, b, i) {
  const at = `id="om-ib-${i}"`;
  if (b.k === 'h') return b.lvl === 1 ? '' : `<h2 class="om-ih" ${at}>${runsHTML(b.runs)}</h2>`;
  if (b.k === 'li') return `<p class="om-ili" ${at} style="--lvl:${Math.max(0, (b.lvl || 1) - 1)}"><span class="om-ili-m">${esc(b.m || '•')}</span><span>${runsHTML(b.runs)}</span></p>`;
  if (b.k === 'img') return `<div class="om-iimgs" ${at}>${(b.items || []).map((im) => imgHTML(id, im)).join('')}${(b.cap || []).length ? `<p class="ps-note">${runsHTML(b.cap)}</p>` : ''}</div>`;
  return `<p class="om-ip" ${at}>${runsHTML(b.runs)}</p>`;
}
const instrRow = (e, sub = '', to = null) => rowHTML({ tile: tileHTML('book', 'violet'), title: e.title, subs: [sub], href: to || href({ v: 'instr', id: e.id }) });
function viewInstr(q, rerender) {
  const list = instrIndex(rerender);
  const named = (title, to = href({ v: 'menu' }), label = 'Меню') => `${back(to, label)}<h1 class="ps-big">${esc(title)}</h1>`;
  if (list === null) return `${named('Инструкции')}${emptyHTML('Загрузка…')}`;
  if (list === false) return `${named('Инструкции')}${emptyHTML('Инструкций на этом устройстве нет', '<small>документы компании в git не кладутся: python tools/osmotr/instructions.py</small>')}`;
  if (q.id) {
    const e = list.find((x) => x.id === q.id);
    const d = e ? instrDoc(e.id, rerender) : false;
    const to = href({ v: 'instr', q: q.q || '' });
    if (d === null) return `${named(e.title, to, 'Инструкции')}${emptyHTML('Загрузка…')}`;
    if (!d) return `${named('Инструкция', to, 'Инструкции')}${emptyHTML('Инструкции нет')}`;
    const secs = sectionsOf(d);
    return `${back(to, 'Инструкции')}
      <h1 class="ps-big">${esc(d.title)}</h1><p class="ps-sub">${esc(e.group)}</p>
      ${secs.length ? `<nav class="iv-chips om-line" aria-label="Разделы инструкции">${secs.map((x) => `<button type="button" class="dc-chip" data-instr-go="${x.block}">${esc(x.title)}</button>`).join('')}</nav>` : ''}
      <article class="ps-gl om-instr">
        ${d.memo ? `<div class="om-iimgs">${imgHTML(e.id, d.memo)}</div>` : ''}
        ${(d.pages || []).map((pg) => `<div class="om-iimgs">${imgHTML(e.id, pg)}</div>`).join('')}
        ${d.pdf ? `<a class="btn" href="${esc(instrUrl(e.id, d.pdf))}" target="_blank" rel="noopener" download>${icon('doc')}Файл для организации · ${esc(d.pdf)}</a>` : ''}
        ${(d.blocks || []).map((b, i) => blockHTML(e.id, b, i)).join('')}
      </article>`;
  }
  const needle = (q.q || '').trim();
  let body;
  if (needle) {
    const all = allDocs(rerender);
    if (all === null) body = emptyHTML('Поиск…');
    else {
      const hits = searchInstr(all, needle);
      body = hits.length ? `<p class="ps-note">Найдено: ${hits.length}</p><div class="ps-gl">${hits.slice(0, 60).map((h) => instrRow(h.doc, [h.section, h.snippet].filter(Boolean).join(' · '), href({ v: 'instr', id: h.doc.id, q: needle, b: h.block >= 0 ? h.block : '' }))).join('')}</div>`
        : emptyHTML('Ничего не найдено');
    }
  } else {
    const groups = [...new Set(list.map((x) => x.group))];
    body = groups.map((g) => `${headHTML(g)}<div class="ps-gl">${list.filter((x) => x.group === g).map((x) => instrRow(x)).join('')}</div>`).join('');
  }
  return `${named('Инструкции')}
    <label class="mlx-search om-find">${icon('search', 17)}<input id="om-instr-q" data-invq type="search" value="${esc(needle)}" placeholder="Поиск по инструкциям" aria-label="Поиск по тексту всех инструкций"></label>
    ${body}`;
}
// Ссылка на инструкцию к месту (ОИ, позиция описи): ids — подходящие, первая — главная.
function instrHint(ids) {
  const list = instrIndex();
  if (!list || !ids.length) return '';
  const found = ids.map((id) => list.find((x) => x.id === id)).filter(Boolean);
  return found.length ? groupHTML(found.map((x) => rowHTML({ tile: tileHTML('book', 'violet'), title: 'Как осматривать', subs: [x.title], href: href({ v: 'instr', id: x.id }) })).join('')) : '';
}



// --- статистика осмотрщика ---------------------------------------------------------------------
// Пользователь 18.11.2026: «добавь статистику в мои задачи» — строка в «Моих задачах», касание открывает экран.
// Показатели — объём, отчёты дня, дорога; период — день (18.11.2026: «за сегодня тоже сделай»), неделя, месяц,
// квартал с шагом назад и вперёд; без сравнения
// с командой (медиана и «хуже медианы» — только у регионального менеджера). Счёт — тот же, что на экране
// «Статистика» регионального менеджера (pages/inspections/statsData.js), — одни и те же числа в обоих местах.
// Подписи — как там же (METRICS и таблица осмотрщика).
const STAT_UNITS = [['day', 'День'], ['week', 'Неделя'], ['month', 'Месяц'], ['quarter', 'Квартал']];
const STAT_GROUPS = [
  ['Объём', [['objects', 'Объектов', 'int'], ['oi', 'Осмотрено ОИ', 'int'], ['workdays', 'Рабочих дней в периоде', 'int'], ['oiPerDay', 'ОИ на рабочий день', 'dec']]],
  ['Отчёты дня', [['repOnTime', 'Сдано вовремя', 'int'], ['repLate', 'Сдано поздно', 'int'], ['repMissed', 'Не сдано', 'int'], ['repShare', 'Отчёты дня вовремя', 'pct']]],
  ['Дорога', [['km', 'Пробег, км', 'dec'], ['litres', 'Бензин, л', 'dec'], ['kmPerObj', 'Пробег на объект, км', 'dec'], ['lPerObj', 'Бензин на объект, л', 'dec']]],
];
// За один день рабочие дни и выработка на рабочий день ничего не говорят — не показываются.
const DAY_SKIP = ['workdays', 'oiPerDay'];
// Сводки записей (первый аргумент statsFor) нужны только показателю «Факт к норме осмотра» — его здесь нет,
// поэтому реестр целиком не поднимается.
const myStats = (person, period) => statsFor(new Map(), [person], period).rows[0];
function statPeriod(q) {
  const unit = STAT_UNITS.some(([k]) => k === q.u) ? q.u : 'month';
  const offset = Math.max(0, parseInt(q.o, 10) || 0);
  if (unit !== 'day') return periodOf(unit, offset);
  // День — свой: у общего выбора периода (statsData.periodOf) дня нет, а считать его можно тем же statsFor.
  const today = isoDay();
  const d = addDays(today, -offset);
  return { unit, offset, from: d, to: d, upto: d, label: dayHead(d, today), current: offset === 0 };
}
const dayNav = (label, prev, next, what) => `<div class="iv-daynav"><a class="micon" href="${prev}" aria-label="Предыдущий ${what}">${icon('chev', 16)}</a><b aria-live="polite">${esc(label)}</b>${next
  ? `<a class="micon" href="${next}" aria-label="Следующий ${what}">${icon('chev', 16)}</a>` : `<button type="button" class="micon" aria-label="Следующий ${what}" disabled>${icon('chev', 16)}</button>`}</div>`;
function barsHTML(person, p) {
  if (p.unit === 'day') return '';
  const days = [];
  for (let d = p.from; d <= p.upto; d = addDays(d, 1)) days.push(d);
  if (days.length < 2) return '';
  const n = Math.min(7, days.length);
  const pts = [...new Set(Array.from({ length: n }, (_, i) => days[Math.round((i * (days.length - 1)) / (n - 1))]))]
    .map((d) => [d, myStats(person, { ...p, to: d, upto: d }).objects || 0]);
  const max = Math.max(1, ...pts.map(([, v]) => v));
  const no = (d) => (p.unit === 'quarter' ? shortDate(d) : String(Number(d.slice(8, 10))));
  const span = p.from.slice(0, 7) === p.upto.slice(0, 7) ? `${Number(p.from.slice(8, 10))}–${Number(p.upto.slice(8, 10))} ${MONTHS[+p.upto.slice(5, 7) - 1]}` : `${shortDate(p.from)}–${shortDate(p.upto)}`;
  return `<div class="iv-volume"><div class="iv-volume-head"><b>Объектов</b><span>Σ · ${span}</span></div><div class="iv-bars">${pts.map(([d, v], i) => `<button type="button" tabindex="-1" aria-label="по ${shortDate(d)} · объектов ${v}"${i === pts.length - 1 ? ' aria-current="true"' : ''}><b>${v}</b><i style="height:${Math.round((v / max) * 72)}px"></i><span>${no(d)}</span></button>`).join('')}</div></div>`;
}
function viewStats(q, unread) {
  const p = statPeriod(q);
  const me = myStats(session.state.person, p);
  const to = (o) => href({ v: 'stats', u: p.unit, o: o || '' });
  const acc = accountsFor(session.state.person, p);
  return `${listTop('Статистика', 'stats', unread)}<section class="iv-page">
    ${segsHTML(STAT_UNITS.map(([k, l]) => [k, l, href({ v: 'stats', u: k })]), p.unit, 'Период')}
    ${dayNav(p.label, to(p.offset + 1), p.offset ? to(p.offset - 1) : '', 'период')}
    ${p.current && p.unit !== 'day' ? '<p class="ps-sub iv-sub">Текущий период — по сегодня</p>' : ''}
    ${barsHTML(session.state.person, p)}
    ${STAT_GROUPS.map(([title, rows], i) => `${i ? headHTML(title) : ''}<div class="ps-gl flat">${rows.filter(([k]) => !(p.unit === 'day' && DAY_SKIP.includes(k))).map(([k, label, fmt]) => `<div class="ps-r"><span class="ps-l">${esc(label)}</span><span class="ps-v iv-num">${fmtMetric(me[k], fmt)}</span></div>`).join('')}</div>`).join('')}
    ${headHTML('Осмотрено по счетам, ед.')}<div class="ps-gl flat">${ACCOUNTS.map(([k, label]) => `<div class="ps-r"><span class="ps-tx"><b>${esc(label)}</b><small>${k}</small></span><span class="ps-v iv-num">${acc[k]}</span></div>`).join('')}</div></section>`;
}


// Главная осмотрщика — «Мои объекты» (пользователь 18.11.2026: вкладку «Сегодня» переименовать в «Мои объекты»,
// заголовок — «Объекты к осмотру», дата под ним остаётся; вместо плитки «осмотреть сегодня» и «Следующий» —
// список объектов в работе). В работе — только начатые: «В работе» и «На доосмотр» (пользователь 18.11.2026),
// назначенные, но не начатые, — в «Выездах». Строки «Все мои объекты» в «Моих задачах» нет — это вкладка «Выезды» → «Все»
// (пользователь 20.11.2026: «зачем оно тут если ниже есть вкладка выезд»).
const inWork = (o) => !o.removed && o.state !== 'done' && (o.state === 'progress' || (o.returned || []).length > 0);
const initials = () => String(session.state.person || '').split(/\s+/).map((w) => w[0] || '').join('').slice(0, 2).toUpperCase();
function heroHTML(o) {
  const st = stateOf(o);
  const f = tripText(o);
  const back2 = (o.returned || [])[0];
  const tone = back2 ? 'amber' : o.state === 'progress' ? 'teal' : 'blue';
  const when = back2 ? 'Вернули на доосмотр' : o.state === 'progress' ? 'Выезд в работе' : o.plannedAt === isoDay() ? 'Выезд сегодня' : 'Следующий выезд';
  const note = (back2 && back2.reason) || o.note;
  const route = routeHref(o);
  return `<div class="mk-hero" style="--visit-tone:var(--tone-${tone})" data-state="${esc(st.word)}">
    <a class="mk-hero-open" href="${objHref(o)}"><small><span class="iv-hero-state">${when}</span>${o.plannedAt ? esc(tripDate(o.plannedAt)) : ''}${CHEV}</small><b>${esc(f.title)}</b>
      ${o.eni ? `<span class="mk-hero-id">${esc(fmtEni(o.eni) || o.eni)}</span>` : ''}
      <span class="mk-hero-sub">${esc([f.where, o.institution, o.deadline ? 'срок ' + shortDate(o.deadline) : ''].filter(Boolean).join(' · '))}</span>
      ${note ? `<span class="iv-hero-note">${esc(note)}</span>` : ''}</a>
    <div class="mk-hero-acts">${route ? `<a class="btn" href="${esc(route)}"${route.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}>${icon('route')}Маршрут</a>` : ''}
      ${o.car || !(o.ois || []).length ? '' : `<a class="btn btn-primary" href="${objHref(o, { tab: 'photo' })}">${icon('camera')}Снять</a>`}</div></div>`;
}
function viewToday(all, q, unread) {
  const person = session.state.person;
  const today = isoDay();
  const open = all.filter((o) => o.state !== 'done' && !o.removed);
  const back2 = open.filter((o) => (o.returned || []).length);
  const late = open.filter((o) => o.plannedAt && o.plannedAt < today);
  const day = open.filter((o) => o.plannedAt === today);
  const hero = back2[0] || open.find((o) => o.state === 'progress') || day[0] || late[0] || [...open].sort((a, b) => String(a.plannedAt || '9').localeCompare(String(b.plannedAt || '9')))[0];
  const work = open.filter((o) => inWork(o) && o !== hero && o.plannedAt !== today);
  const ahead = day.filter((o) => o !== hero);
  const morning = reportOf(person, today, 'morning');
  const evening = reportOf(person, today, 'evening');
  const cad = waitingCad(person);
  const noDate = open.filter((o) => !o.plannedAt).length;
  const d = new Date();
  const step = (node, state, title, sub, to) => `<a class="ps-r${state === 'ok' ? ' past' : ''}" href="${to}">${nodeHTML(node, state)}<span class="ps-tx"><b>${esc(title)}</b>${sub ? `<small class="${sub.cls || ''}">${esc(sub.text || sub)}</small>` : ''}</span>${CHEV}</a>`;
  const report = href({ v: 'report' });
  const pin = [
    back2.length ? rowHTML({ tile: tileHTML('alert', 'amber'), title: 'На доосмотр', value: back2.length, tone: 'amber', href: href({ v: 'trips', s: 'back' }) }) : '',
    late.length ? rowHTML({ tile: tileHTML('clock', 'rose'), title: 'Просрочено', value: late.length, tone: 'rose', href: href({ v: 'trips', s: 'late' }) }) : '',
    rowHTML({ tile: tileHTML('doc', 'violet'), title: 'Запросы документов', subs: [cad ? 'ждут вашего ответа' : ''], value: cad || '', href: href({ v: 'cad' }) }),
    noDate ? rowHTML({ tile: tileHTML('cal', 'slate'), title: 'Без даты', subs: ['взять на день'], value: noDate, href: href({ v: 'plans', at: 'nodate' }) }) : '',
  ].join('');
  return `${head(topHTML({ title: 'Обзор', avatar: initials(), inbox: href({ v: 'notes' }), unread }))}<section class="mwork iv-overview">
    <p class="mtoday-date">${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}<a class="iv-open-calendar" href="${href({ v: 'plans' })}">${icon('cal')}Календарь</a></p>
    <div class="ps-line">
      ${step(icon('report'), morning ? 'ok' : '', 'Утро', morning ? '' : { text: 'день не начат', cls: 'iv-amber' }, report)}
      ${hero ? nowStepHTML('1', heroHTML(hero)) : ''}
      ${ahead.map((o, i) => step(String(i + 2), '', tripText(o).title, tripText(o).where, objHref(o))).join('')}
      ${step(icon('clock'), evening ? 'ok' : '', 'Вечер', morning && !evening ? { text: 'отчёт не сдан', cls: 'iv-amber' } : '', report)}
    </div>
    ${countsHTML([['Сегодня', day.length, href({ v: 'trips', q: 'сегодня' })], ['Активные', open.length, href({ v: 'trips' })], ['Сданы', all.filter((o) => o.state === 'done').length, href({ v: 'trips', s: 'done' })]])}
    ${work.length ? `${headHTML('В работе', work.length)}<div class="ps-gl">${work.map(objRow).join('')}</div>` : ''}
    ${headHTML('На сегодня')}<div class="ps-gl">${pin}</div></section>`;
}

const TRIP_TABS = [
  { key: 'open', label: 'Активные', test: (o) => o.state !== 'done' && !o.removed },
  { key: 'done', label: 'Сданы', test: (o) => o.state === 'done' },
  { key: 'all', label: 'Все', test: () => true },
];
const EXTRA = { back: { label: 'На доосмотр', test: (o) => (o.returned || []).length && o.state !== 'done' },
  late: { label: 'Просрочено', test: (o) => o.plannedAt && o.plannedAt < isoDay() && o.state !== 'done' && !o.removed } };

// Отбор по подведомственным (пользователь 18.11.2026: «добавить фильтры по учреждениям где можно будет выбрать
// несколько учреждений через чекбоксы, а также одновременно фильтровать по типу имущества»; уточнение — «по
// подведкам делай»): отметка — подведомственная организация, под заголовком своего головного учреждения; объекты
// самого учреждения без подведомственной — отметка «Само учреждение». Несколько сразу; вместе с типом и вкладкой
// состояния. Панель — как фильтры описи: кнопка со счётчиком, свёрнута.
const NO_HEAD = 'Без учреждения';
const headOf = (o) => o.head || NO_HEAD;
// Ключ отметки — «учреждение · подведомственная» (подведомственные с одним именем у разных учреждений не путаются).
const orgOf = (o) => (o.podved ? headOf(o) + ' · ' + o.podved : headOf(o));
const orgSel = (q) => String(q.i || '').split('|').filter(Boolean);
const byOrg = (list, sel) => (sel.length ? list.filter((o) => sel.includes(orgOf(o))) : list);
// Вид (пользователь 18.11.2026: «красивее сделай» — длинная панель, кнопки типов, строка выбранного). Практики:
// Baymard «How to design applied filters» и Shopify «Storefront filtering UX» — выбранное плашками с крестиком над
// списком и «Сбросить всё»; Baymard «Ecommerce filter UI» — длинный перечень сворачиваемыми группами, внизу кнопка
// с числом результатов. Здесь: кнопка фильтров — в шапке рядом с входящими, типы — строкой с прокруткой, учреждения
// свёрнуты (раскрыто то, где что-то отмечено), «Показать N» сворачивает панель. Список обновляется сразу — отдельного
// шага «применить» нет: панель не окно поверх экрана, список под ней.
function orgFilters(all, q, ui, shownN) {
  const sel = orgSel(q);
  const kinds = kindSel(q.f);
  const kinded = byKind(all, q.f);
  const pool = byOrg(all, sel);
  const heads = [...new Set(all.map(headOf))].sort((a, b) => (a === NO_HEAD) - (b === NO_HEAD) || a.localeCompare(b, 'ru'));
  const nOf = (key) => kinded.filter((o) => orgOf(o) === key).length;
  const opt = (attr, key, label, on, n) => `<label class="reg-facet-opt"><input type="checkbox" ${attr} value="${esc(key)}"${on ? ' checked' : ''}><span>${esc(label)}</span><b class="reg-facet-n">${n}</b></label>`;
  const box = (key, label) => opt('data-org', key, label, sel.includes(key), nOf(key));
  const group = (h) => {
    const mine = all.filter((o) => headOf(o) === h);
    const pods = [...new Set(mine.map((o) => o.podved).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
    // Учреждение без подведомственных — одна отметка, без раскрытия.
    if (!pods.length) return box(h, h);
    const keys = [...(mine.some((o) => !o.podved) ? [h] : []), ...pods.map((x) => h + ' · ' + x)];
    const on = keys.filter((k) => sel.includes(k)).length;
    const opened = ui.heads.has(h) ? ui.heads.get(h) : on > 0;
    return `<div class="om-fgrp${opened ? ' open' : ''}"><button type="button" class="om-fhead" data-head-toggle="${esc(h)}" aria-expanded="${opened}">${icon('down', 16)}<span>${esc(h)}</span><b class="reg-facet-n">${on ? `${on} из ` : ''}${keys.length}</b></button>
      ${opened ? `<div class="om-fbody">${keys.map((k) => box(k, k === h ? 'Само учреждение' : k.slice(h.length + 3))).join('')}</div>` : ''}</div>`;
  };
  const nOn = sel.length + kinds.length;
  const btn = `<button class="btn iv-refine${nOn ? ' on' : ''}" type="button" data-trip-filters aria-label="Фильтры${nOn ? ': выбрано ' + nOn : ''}" aria-expanded="${!!ui.tripFilters}">${icon('filter', 20)}${nOn ? `<span>${nOn}</span>` : ''}</button>`;
  const reset = href({ v: 'trips', s: q.s, q: q.q || undefined });
  const zone = (n, title, body, tone = 'blue') => `<section class="ft-zone ft-zone-${tone}"><div class="ft-zone-head"><span class="ft-zone-index">${n}</span><b>${title}</b></div><div class="ft-zone-body">${body}</div></section>`;
  const panel = ui.tripFilters ? `<div class="msheet-back" data-ps-back><div class="msheet om-fsheet" role="dialog" aria-modal="true" aria-label="Фильтры" id="om-trip-filters">
      <div class="msheet-heading"><h2>Фильтры</h2>${nOn ? `<a class="btn om-reset" href="${reset}">Сбросить</a>` : ''}<button type="button" class="msheet-close micon" data-trip-filters aria-label="Закрыть">${icon('x', 22)}</button></div>
      <div class="msheet-body">${zone(1, 'Вид имущества', KINDS.map((k) => opt('data-kind', k.key, k.label, kinds.includes(k.key), byKind(pool, k.key).length)).join(''))}
        ${zone(2, 'Учреждения', heads.map(group).join(''), 'teal')}</div>
      <div class="om-fapply"><button type="button" class="btn btn-primary iv-wide" data-trip-filters>Показать: ${shownN}</button></div></div></div>` : '';
  // Выбранное — плашками с крестиком. Одно и то же имя подведомственной бывает у разных учреждений — тогда с учреждением.
  const podCount = {};
  all.forEach((o) => { if (o.podved) (podCount[o.podved] = podCount[o.podved] || new Set()).add(headOf(o)); });
  const short = (k) => { const o = all.find((x) => orgOf(x) === k); if (!o || !o.podved) return k; return podCount[o.podved].size > 1 ? k : o.podved; };
  const applied = nOn ? `<div class="iv-chips om-applied" aria-label="Выбранные фильтры">
      ${kinds.map((k) => `<a class="dc-chip" aria-pressed="true" href="${href({ ...q, v: 'trips', f: kinds.filter((x) => x !== k).join('|') })}">${esc(KINDS.find((x) => x.key === k).label)}${icon('x', 14)}</a>`).join('')}
      ${sel.map((k) => `<button type="button" class="dc-chip" aria-pressed="true" data-org-off="${esc(k)}" title="${esc(k)} — снять"><span>${esc(short(k))}</span>${icon('x', 14)}</button>`).join('')}</div>` : '';
  return { btn, panel, applied, sel };
}

// Поиск — строкой в шапке «Выездов», а не отдельной вкладкой (пользователь 20.11.2026: «вкладку поиск нужно перенести в
// выезд и переработать»): ищет по всем словам сразу — адрес, ЕНИ (с дефисами и без), учреждение и подведомственная,
// тип, марка, модель, госномер, VIN, состав объекта; работает вместе с типом, подведомственными и вкладками состояния —
// числа во вкладках считаются по найденному, а если в открытой вкладке ничего нет, видно, в какой есть.
const tripHay = (o) => foldSearch([o.title, o.address, o.eni, fmtEni(o.eni), o.institution, o.head, o.podved, o.typeLabel, o.ts,
  ...(o.facts || []).map((f) => f.value), ...(o.ois || []).flatMap((x) => [x.label, x.eni, fmtEni(x.eni)])].join(' '));
// Дата в запросе — объекты с выездом на этот день (пользователь 20.11.2026: «сделай так чтобы можно было ввести в поиск
// дату, и мне отображались все объекты которые есть на эту дату»): «20.11», «20.11.2026», «20/11/26», «2026-11-20»,
// «сегодня», «завтра», «вчера». Без года — этот день любого года. Дата и слова вместе: «20.11 бишкек».
const DAY_WORDS = { 'сегодня': 0, 'завтра': 1, 'вчера': -1 };
function tripDay(tok) {
  const w = foldSearch(tok);
  if (w in DAY_WORDS) { const d = new Date(); d.setDate(d.getDate() + DAY_WORDS[w]); return { iso: isoDay(d) }; }
  const iso = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(tok);
  const dm = iso ? null : /^(\d{1,2})[./](\d{1,2})(?:[./](\d{2}|\d{4}))?\.?$/.exec(tok);
  const [y, mo, d] = iso ? [iso[1], iso[2], iso[3]] : dm ? [dm[3], dm[2], dm[1]] : [];
  if (!mo || +mo < 1 || +mo > 12 || +d < 1 || +d > 31) return null;
  const md = `${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  if (!y) return { md };
  return { iso: `${y.length === 2 ? '20' + y : y}-${md}` };
}
function tripQuery(q) {
  const toks = String(q.q || '').trim().split(/\s+/).filter(Boolean);
  const days = toks.map(tripDay);
  return { day: days.find(Boolean) || null, words: toks.filter((t, i) => !days[i]).map(foldSearch).filter(Boolean) };
}
const onDay = (o, day) => !!o.plannedAt && (day.iso ? o.plannedAt === day.iso : o.plannedAt.slice(5) === day.md);
const dayLabel = (day) => (day.iso ? day.iso.split('-').reverse().join('.') : day.md.split('-').reverse().join('.'));
const byWords = (list, { words, day }) => list.filter((o) => {
  if (day && !onDay(o, day)) return false;
  if (!words.length) return true;
  const h = tripHay(o);
  return words.every((w) => h.includes(w));
});

function viewTrips(all, q, unread, ui) {
  const tq = tripQuery(q);
  const words = [...tq.words, ...(tq.day ? ['day'] : [])];
  const pool = byOrg(byWords(all, tq), orgSel(q));
  const list = byKind(pool, q.f);
  // По дате — сразу все объекты дня, и к осмотру, и осмотренные (вкладку можно сменить).
  const s = q.s || (tq.day ? 'all' : 'open');
  const extra = EXTRA[s];
  const shown = list.filter(extra ? extra.test : (TRIP_TABS.find((t) => t.key === s) || TRIP_TABS[0]).test);
  const hf = orgFilters(all, q, ui, shown.length);
  ui.overlay = hf.panel;
  const keep = { q: q.q || undefined };
  // В открытой вкладке ничего не найдено, а в другой есть — ссылкой на неё.
  const elsewhere = words.length && !shown.length ? TRIP_TABS.filter((t) => t.key !== s && list.some(t.test)) : [];
  const today = isoDay();
  const rest = new Set(shown);
  const take = (test) => { const r = [...rest].filter(test); r.forEach((o) => rest.delete(o)); return r; };
  const byDate = (a, b) => String(a.plannedAt || '9').localeCompare(String(b.plannedAt || '9'));
  const live = (o) => o.state !== 'done' && !o.removed;
  const groups = [
    ['На доосмотр', take((o) => live(o) && (o.returned || []).length)],
    ['Просрочено', take((o) => live(o) && o.plannedAt && o.plannedAt < today)],
    ['Сегодня', take((o) => live(o) && o.plannedAt === today)],
    ['Не закончены', take((o) => live(o) && o.state === 'progress')],
    ['Позже', take((o) => live(o) && o.plannedAt)],
    ['Без даты', take(live)],
    ['Сданы', [...rest]],
  ].filter(([, l]) => l.length);
  const search = ui.search || q.q;
  return `${listTop('Выезды', 'trips', unread)}<section class="insp-work iv-trips">
    ${search ? `<form class="mlx-search om-find" data-search role="search">${icon('search', 17)}<input type="search" name="q" value="${esc(q.q || '')}" enterkeyhint="search" placeholder="Адрес, ЕНИ, госномер, дата" aria-label="Поиск по выездам: адрес, ЕНИ, учреждение, марка, госномер, VIN или дата выезда" autocomplete="off"></form>` : ''}
    <div class="iv-line"><div>${segsHTML(TRIP_TABS.map((t) => [t.key, t.label, href({ v: 'trips', f: q.f, s: t.key, i: q.i, ...keep }), list.filter(t.test).length]), s, 'Состояние')}</div>${hf.btn}</div>
    ${hf.applied}
    ${extra ? `<p class="ps-note">${esc(extra.label)}: ${shown.length} · <a href="${href({ v: 'trips', f: q.f, i: q.i, ...keep })}">показать все активные</a></p>` : ''}
    ${words.length && shown.length ? `<p class="ps-note">${tq.day ? `Выезд на ${esc(dayLabel(tq.day))} · ` : ''}Найдено: ${shown.length} · <a href="${href({ ...q, v: 'trips', q: '' })}">очистить поиск</a></p>` : ''}
    ${groups.map(([l, items]) => `${headHTML(l, items.length)}<div class="ps-gl">${items.sort(byDate).map(objRow).join('')}</div>`).join('')
      || emptyHTML(words.length ? 'Ничего не найдено' : 'Выездов нет', elsewhere.length ? `<small>Есть в другой вкладке: ${elsewhere.map((t) => `<a href="${href({ v: 'trips', f: q.f, s: t.key, i: q.i, ...keep })}">${esc(t.label)} ${list.filter(t.test).length}</a>`).join(', ')}</small>` : '')}</section>`;
}

function viewMenu(all, unread) {
  const p = session.state.person || '';
  let i = 0;
  const chev = '<svg class="mlx-chev" width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m1 1 6 6-6 6"/></svg>';
  const row = (to, name, label, tone, n = '') => `<a class="mlx-row" href="${esc(to)}" style="--i:${i += 1}"><span class="mlx-icon sm" data-tone="${tone}">${icon(name)}</span><span class="mlx-row-label">${esc(label)}</span>${n ? `<span class="mlx-count">${n > 99 ? '99+' : n}</span>` : ''}${chev}</a>`;
  const group = (title, tone, rows) => `<section class="mlx-group"><h3 class="mlx-h">${title}</h3><div class="mlx-panel mlx-list" data-tone="${tone}">${rows.join('')}</div></section>`;
  const left = (k) => byKind(all, k).filter((o) => o.state !== 'done' && !o.removed).length;
  return `<div class="mlx" aria-label="Основные разделы"><div class="mlx-back"></div><div class="mlx-body"><header class="mlx-head"><h2>Меню</h2></header>
    <form class="mlx-search" role="search" data-search>${icon('search', 17)}<input type="search" name="q" enterkeyhint="search" placeholder="Адрес, ЕНИ, госномер, дата" aria-label="Поиск по выездам" autocomplete="off"></form>
    <div class="mlx-panel mlx-list"><button type="button" class="mlx-row mlx-me" data-ps-sheet="more" style="--i:0"><span class="mlx-avatar" aria-hidden="true">${esc(initials())}</span><span class="mlx-me-txt"><b>${esc(p)}</b><small>${esc(roleLabel('insp'))}</small></span>${chev}</button>
      ${row(href({ v: 'notes' }), 'bell', 'Входящие', 'blue', unread)}</div>
    ${group('Имущество', 'blue', [row(href({ v: 'trips', f: 'real' }), 'home', 'Недвижимое', 'blue', left('real')), row(href({ v: 'trips', f: 'vehicle' }), 'vehicle', 'Транспорт', 'indigo', left('vehicle')), row(href({ v: 'trips', f: 'inv' }), 'mech', 'Оборудование', 'orange', left('inv'))])}
    ${group('Работа', 'green', [row(href({ v: 'report' }), 'report', 'Отчёт дня', 'green'), row(href({ v: 'cad' }), 'doc', 'Запросы документов', 'amber', waitingCad(p)), row(href({ v: 'stats' }), 'stats', 'Статистика', 'blue'), row(href({ v: 'instr' }), 'book', 'Инструкции', 'indigo')])}
    <div class="mlx-version">E-state · макет</div></div></div>`;
}
// «Заметки» — раздел системы; в макете осмотров своих заметок по карточкам нет.
const viewRemarks = (unread) => `${head(topHTML({ title: 'Заметки', more: true, inbox: href({ v: 'notes' }), unread }))}<section class="mwork">${emptyHTML('Невыполненных заметок нет', '<small>всё разобрано</small>')}</section>`;

function viewNotes(items) {
  return `${back(href({ v: 'menu' }), 'Меню')}<h1 class="ps-big">Входящие</h1>
    ${items.length ? groupHTML(items.map((n) => `<a class="ps-r om-note${n.unread ? ' new' : ''}" href="${n.objectId ? href({ v: 'obj', id: n.objectId }) : href({ v: 'notes' })}"><span class="ps-tx"><b>${esc(n.label)}</b><small>${esc(n.text)}</small></span><span class="ps-day">${esc(shortDate(String(n.at).slice(0, 10)))}</span></a>`).join('')) : emptyHTML('Уведомлений за две недели нет')}`;
}

// Объект: шапка, назначение, место (карта, маршрут, контакт), документы для выезда, состав.
const cardTabs = (items, at, label) => tabBarHTML(items, at, { card: true, label });
const MORE_TAB = { key: 'more', label: 'Ещё', icon: 'more', sheet: 'card' };
const pc = (body, seg, kind = 'oc') => `<div class="pc pc-${kind} inspector-card" data-pc="${kind}" data-seg="${seg}">${body}</div>`;
// Доля осмотра объекта: заполненные поля всех ОИ.
function objProgress(o) {
  return [...(o.ois || []).map((x) => x.id), ...compOi(o).map((f) => f.id)].map((id) => { const c = oiCtx(o, id); return c ? progressOf(c) : null; }).filter(Boolean)
    .reduce((a, p) => ({ total: a.total + p.total, filled: a.filled + p.filled }), { total: 0, filled: 0 });
}
function viewObj(o, q, ui) {
  if (!o) return `${back(href({ v: 'trips' }), 'Выезды')}${emptyHTML('Объект не назначен или снят')}`;
  const tab = ['docs', 'photo'].includes(q.tab) ? q.tab : 'task';
  const rec = loadTask(o.typeId, o.ocId) || {};
  const f = tripText(o);
  const to = (k) => href({ v: 'obj', id: o.id, tab: k, f: q.f });
  const shots = (resultsOf(o.typeId, o.ocId).photos || []).filter((p) => !p.deleted && p.dataUrl).length;
  const photo = photoState(o, q);
  ui.tabs = cardTabs([{ key: 'task', label: 'Задача', icon: 'task', href: to('') },
    ...((o.ois || []).length ? [{ key: 'photo', label: 'Фото', icon: 'photo', href: to('photo'), html: tab === 'photo' && photo.can ? shutterHTML(photo.input('capture="environment"')) : '' }] : []),
    { key: 'docs', label: 'Документы', icon: 'doc', href: to('docs') }, MORE_TAB], tab, 'Разделы объекта');
  if (tab === 'docs') return pc(`${back(to(''), 'Задача')}<h1 class="ps-big">Документы</h1><p class="ps-sub">${esc(o.title)}</p><div class="pc-pane"><div class="pc-task iv-doc-tools">${scanBlock(o, '', ui)}${askBlock(o)}${docsBlock(o)}</div></div>`, 'docs');
  if (tab === 'photo') return pc(`${back(to(''), 'Задача')}<h1 class="ps-big">Фото</h1><p class="ps-sub">${shots} фото · ${esc(o.title)}</p><div class="pc-pane">${photoGrid(o, photo.items)}</div>${photo.dock((x) => href({ ...q, ...x }))}`, 'photo');
  const p = objProgress(o);
  const part = p.total ? p.filled / p.total : 0;
  return pc(`${back(href({ v: 'trips', f: q.f }), 'Выезды')}
    <header class="pc-sum pc-hero pc-hero2"><div class="pc-kicker">${esc(o.typeLabel)}</div>
      <div class="pc-titlerow"><h2 class="pc-title">${esc(f.title)}</h2>${p.total ? `<span class="ps-stage pc-stage" role="img" aria-label="Заполнено ${p.filled} из ${p.total}" style="--ring:var(--tone-${stateOf(o).tone})">${ringHTML(p.filled, p.total)}<b>${Math.round(part * 100)}%</b></span>` : ''}</div>
      <div class="pc-idrow pc-ref">${o.eni ? `<button type="button" class="pc-eni-line" data-copy="${esc(o.eni)}" title="Скопировать ЕНИ">${esc(fmtEni(o.eni) || o.eni)}${icon('copy', 14)}</button>` : ''}<span>${esc(o.entity === 'real' ? splitAddress(o.title).place : o.address || '')}</span></div>
      <div class="pc-idrow">${chip(o)}</div></header>
    <div class="pc-pane"><div class="pc-task">${taskBlock(o, rec, ui)}</div></div>`, 'general');
}

// Оператор ЦОД карточки ОЦ — в сведениях выезда, под «Назначил»: ФИО, телефон и почта из профиля сотрудника, касание —
// звонок или письмо (пользователь 19.11.2026: «В карточках ОЦ должны быть ФИО и контактная информация оператора ЦОД»;
// 20.11.2026: «контакты сотрудника цод сюда вынеси, а контакты учреждений на место верни»).

// Карточки «Документы для выезда» на вкладке «Задача» нет — документы открываются вкладкой «Документы» внизу экрана
// (пользователь 20.11.2026: «вот это зачем тут если оно ниже дублируется»).
function taskBlock(o, rec, ui = {}) {
  const ro = o.state === 'done' || o.removed;
  const returned = (o.returned || []).map((r) => `<p class="om-warn"><b>На доосмотр</b>${r.reason ? ' — ' + esc(r.reason) : ''}</p>`).join('');
  const facade = facadeOf(o);
  const route = routeHref(o);
  const shots = (resultsOf(o.typeId, o.ocId).photos || []).filter((p) => !p.deleted && p.dataUrl).length;
  const comp = compBlock(o, facade, ui);
  const place = (rec.geo && rec.geo.extent) || o.lat != null;
  const facts = [o.early ? pairHTML('Направление', 'Досрочно') : '', o.plannedAt ? pairHTML('Выезд', tripDate(o.plannedAt)) : pairHTML('Выезд', 'день не выбран'), o.deadline ? pairHTML('Срок', shortDate(o.deadline)) : '',
    ...(o.facts || []).map((f) => pairHTML(f.label, f.value, String(f.value).length > 24))].filter(Boolean);
  return `${returned}
    ${headHTML(ro ? 'Состав' : 'Осталось снять')}
    <div class="ps-line">${comp.rows}
      ${(o.ois || []).length ? `<a class="ps-r" href="${href({ v: 'obj', id: o.id, tab: 'photo' })}">${nodeHTML(icon('camera'), shots ? 'ok' : '')}<span class="ps-tx"><b>Фото</b><small>фасад и общий вид с улицы</small></span><span class="ps-v">${shots || ''}</span>${CHEV}</a>` : ''}
      ${ro ? '' : `<button type="button" class="ps-r" data-finish-ask>${nodeHTML(icon('flag'))}<span class="ps-tx"><b>Сдать осмотр</b></span>${CHEV}</button>`}</div>
    ${comp.form}
    ${finishAsk(o, ui)}
    ${(o.inventories || []).length ? `${headHTML('Описи', o.inventories.length)}<div class="ps-gl">${o.inventories.map((x) => invRow(o, x)).join('')}</div>` : ''}
    ${headHTML('Выезд')}<div class="ps-gl flat pc-task-kv" data-iv-state="${esc(stateOf(o).word)}">${facts.join('')}${o.note ? pairHTML('Задание', o.note, true) : ''}
      ${route ? `<a class="ps-r pc-route" href="${esc(route)}"${route.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}><span class="ps-tx"><b>Маршрут</b></span>${CHEV}</a>` : ''}</div>
    ${o.typeId === INV_TYPE ? '' : `${headHTML('Участок')}<div class="ps-gl om-place">${place || o.eni
    // Есть ЕНИ — место под карту сразу: участок подтягивается по ЕНИ позже, экран не сдвигается.
    ? `<div class="om-map" data-map>${place ? '' : '<span class="om-map-wait">Участок подтягивается по ЕНИ…</span>'}</div>` : '<div class="ps-r"><span class="ps-tx"><b>Места на карте нет</b><small>у объекта нет ЕНИ участка и координат</small></span></div>'}${parcelBlock(o)}</div>`}
    ${contactsBlock(o, ui)}
    ${askBlock(o)}
    ${foundBlock(o, ui)}
    ${o.institution ? `<details class="ps-gl pc-objf"><summary class="ps-r"><span class="ps-tx"><b>Объект</b></span>${CHEV}</summary>${o.head ? pairHTML('Учреждение', o.institution, true) : pairHTML('Учреждение', o.institution, true)}${o.address && o.address !== o.title ? pairHTML('Адрес', o.address, true) : ''}</details>` : ''}
    ${finishBlock(o, ui)}`;
}

// --- «Запросить документы» (до 23.11.2026 — «Спросить на месте»; название из заметок 18.11.2026): запросы документов
// по ЕНИ объекта и запросы ЦОД «Документы на месте» (kernel/docRequests.js) -----------------------------------------------------
// Пользователь 19.11.2026: «нужно добавить связку запросов кадастра и организаций в которые едет осмотрщик, например у
// него в кадастре нужно запросить тех паспорт по коду 7-08-19-1001-5447 и он едет в организацию с этим же кодом, то ему
// будет высвечиваться что ему нужно спросить этот документ на месте». Ответы: запросы любые (чьи бы ни были), строки —
// все, кроме полученных («ждёт», «нет в кадастре», «отказ», возвращённые ЦОД), осмотрщик отвечает на месте — скан или
// снимок документа закрывает строку ответом «Получен» (answerCadRow, onSite). Совпадение — по ЕНИ записи и её ОИ (цифры
// без дефисов) или по самому объекту строки. Полученные на месте остаются в блоке отметкой «Получен на месте».
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: подбор строк по ЕНИ — запрос к серверу по объектам выезда; владельцу запроса — уведомление,
// что строку закрыл другой осмотрщик.
const eniDigits = (s) => String(s || '').replace(/\D/g, '');
const cadGot = (x) => x.result === 'got' && !(x.review && x.review.state === 'returned');
function askOnSite(o) {
  if (!o || o.entity === 'inventory') return [];
  const rec = loadTask(o.typeId, o.ocId);
  const enis = new Set([eniDigits(rec && rec.eni), ...(o.ois || []).map((x) => eniDigits(x.eni))].filter(Boolean));
  return allCadRequests().filter((r) => !r.closedAt).flatMap((r) => r.rows
    .filter((x) => (!cadGot(x) || x.onSite) && ((x.typeId === o.typeId && x.ocId === o.ocId) || enis.has(eniDigits(x.eni))))
    .map((x) => ({ r, x })));
}
// «Нет на месте» — осмотрщик уже ответил: в счёт не идёт (23.11.2026).
const askCount = (o) => askOnSite(o).filter(({ x }) => !cadGot(x) && x.result !== 'missing').length;
// В строке — документ и ЕНИ; вид и номер запроса и чей он не показываются (пользователь 20.11.2026: «здесь убери
// запрос кадастра, и имя, оставь только ЕНИ код»).
function askBlock(o) {
  const list = askOnSite(o);
  if (!list.length) return '';
  const ro = o.state === 'done' || o.removed;
  const wait = list.filter(({ x }) => !cadGot(x) && x.result !== 'missing').length;
  return `<section id="om-site">${headHTML('Запросить документы', wait || '')}<div class="ps-gl">${list.map(({ r, x }) => {
    const got = cadGot(x);
    const state = got ? ['Получен на месте', 'green'] : x.review && x.review.state === 'returned' ? ['Возвращён ЦОД', 'amber'] : x.result ? [cadResultLabel(x.result), 'amber'] : ['Ждёт ответа', 'blue'];
    const can = !got && !ro;
    const inner = `${tileHTML('doc', 'violet')}<span class="ps-tx"><b>${esc(x.doc || 'Документ')}</b>${x.eni ? `<small class="ps-id">${esc(fmtEni(x.eni) || x.eni)}</small>` : ''}${x.answer && !got ? `<small>${esc(x.answer)}</small>` : ''}<small class="iv-${state[1]}">${esc(state[0])}</small></span>`;
    return can ? `<label class="ps-r iv-doc" data-ask-row="${esc(x.id)}">${inner}<span class="om-snap">${icon('camera', 20)}</span><input type="file" accept="image/*,application/pdf" capture="environment" class="om-file-in" aria-label="Получен — скан или фото: ${esc(x.doc || 'документ')}" data-ask-file="${esc(r.id)}|${esc(x.id)}"></label>`
      : `<div class="ps-r iv-doc" data-ask-row="${esc(x.id)}">${inner}</div>`;
  }).join('')}</div>${ro ? '' : '<p class="ps-note">Нашли документ — нажмите на строку и снимите его</p>'}</section>`;
}

// --- «Документы на месте»: скан, который осмотрщик сделал сам, без запроса ------------------------------------------
// Пользователь 23.11.2026: «осмотрщик вне зависимости от наличия запроса может сам отсканировать документ  отправить
// его»; «скан может быть как самостоятельный, так и по запросу» (по запросу — блок «Запросить документы» выше).
// К чему крепится (запись графа naydennye-na-meste-dokumenty-nedvizhimost-k-oc-ts-i-mehanizmy-k-samomu): недвижимость —
// к ОЦ, ТС и механизм, заведённые как ОИ, — к своему ОИ (блок на экране ОИ), заведённые как ОЦ — к ОЦ. Кто и когда
// отсканировал — в скане (by, at), кто и когда принял — в документе карточки (kernel/scanQueue.js, acceptScan).
const pad2 = (n) => String(n).padStart(2, '0');
function whenOf(iso) {
  const d = iso ? new Date(iso) : null;
  return d && !isNaN(d) ? `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}` : '';
}
function scanState(sc) {
  const r = sc.review || {};
  if (sc.retake) return ['Переснять', 'amber', sc.retake.reason || ''];
  if (r.state === 'accepted') return ['Принят ЦОД', 'green', [r.by, whenOf(r.at)].filter(Boolean).join(', ')];
  if (r.state === 'rejected') return ['Отклонён ЦОД', 'red', r.reason || ''];
  return ['Ждёт ЦОД', 'blue', ''];
}
function scanBlock(o, oiId = '', ui = {}, tail = '') {
  if (!o || o.entity === 'inventory') return tail ? groupHTML(tail) : '';
  const ro = o.state === 'done' || !!o.removed;
  const label = (id) => { const x = id ? (o.ois || []).find((y) => y.id === id) : null; return x ? oiName(x) : ''; };
  const list = (resultsOf(o.typeId, o.ocId).scans || []).filter((sc) => !sc.inv && !sc.deletedByInspector && (!oiId || sc.oiId === oiId));
  if (ro && !list.length && !tail) return '';
  const me = session.state.person;
  const rows = list.map((sc) => {
    const [st, tone, why] = scanState(sc);
    const mine = (sc.by || '') === me && st === 'Ждёт ЦОД' && !ro;
    const sub = [`${sc.pages.length} стр.`, [sc.by, whenOf(sc.at)].filter(Boolean).join(', '), !oiId ? label(sc.oiId) : ''].filter(Boolean).join(' · ');
    const del = ui.scanDel === sc.id;
    return `<div class="ps-r iv-doc" data-scan-row="${esc(sc.id)}">${tileHTML('doc', 'blue')}
      <span class="ps-tx">${mine ? `<input class="om-inline" data-scan-title="${esc(sc.id)}" value="${esc(sc.title === 'Документ с осмотра' ? '' : sc.title || '')}" placeholder="Документ с осмотра" maxlength="120" aria-label="Название документа">`
    : `<b>${esc(sc.title || 'Документ с осмотра')}</b>`}<small>${esc(sub)}</small>${why ? `<small>${esc(why)}</small>` : ''}<small class="iv-${tone === 'red' ? 'rose' : tone}">${esc(st)}</small></span>
      ${sc.retake && !ro ? `<label class="om-snap" aria-label="Переснять">${icon('camera', 20)}<input type="file" accept="image/*,application/pdf" capture="environment" multiple class="om-file-in" aria-label="Переснять: ${esc(sc.title || 'документ')}" data-scan-retake="${esc(sc.id)}"></label>` : ''}
      ${mine && !del ? `<button type="button" class="om-snap" data-scan-del="${esc(sc.id)}" aria-label="Убрать скан">${icon('trash', 20)}</button>` : ''}</div>
      ${mine && del ? `<div class="om-acts"><button type="button" class="btn om-danger" data-scan-del-yes="${esc(sc.id)}">Убрать скан</button><button type="button" class="btn" data-scan-del-no>Оставить</button></div>` : ''}`;
  }).join('');
  const shot = `<input type="file" accept="image/*,application/pdf" capture="environment" multiple class="om-file-in" aria-label="Отсканировать документ" data-scan-add="${esc(oiId)}">`;
  if (!tail && !oiId) return `<section id="om-scans" aria-label="Документы на месте">${ro ? '' : `<label class="btn btn-primary">${icon('camera')}Отсканировать документ${shot}</label>`}${rows ? `${headHTML('Документы на месте', list.length)}<div class="ps-gl">${rows}</div>` : ''}</section>`;
  return `<section id="om-scans" aria-label="Документы на месте">${headHTML(tail ? 'Нашли на месте' : 'Документы на месте', list.length || '')}<div class="ps-gl">${rows}
    ${ro ? '' : actRowHTML({ name: 'camera', title: 'Отсканировать документ', input: `<input type="file" accept="image/*,application/pdf" capture="environment" multiple class="om-file-in" aria-label="Отсканировать документ" data-scan-add="${esc(oiId)}">` })}${tail}</div></section>`;
}

// Контакты на месте: из учреждения и объекта (заранее) и добавленные осмотрщиком на месте (как в приложении
// «Осмотр», ContactsScreen.kt: ФИО, должность, телефон, почта, заметка; человек — из телефонной книги, если
// браузер это умеет). Касание телефона — звонок.
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: добавленные лежат в «Результатах осмотра» объекта (resultsOf().contacts) с автором и
// временем; в контакты учреждения или объекта их переносит тот, кто разбирает осмотр.
const telOf = (ph) => String(ph || '').replace(/[^\d+]/g, '');
function contactLine(c, del = '') {
  return `<div class="ps-r"><span class="ps-tx"><b>${esc(c.name || 'Контакт')}</b>${c.role || c.from ? `<small>${esc([c.role, c.from].filter(Boolean).join(' · '))}</small>` : ''}${c.note ? `<small>${esc(c.note)}</small>` : ''}</span>
    <span class="iv-ics">${c.email ? `<a class="iv-ic" href="mailto:${esc(c.email)}" aria-label="Письмо: ${esc(c.email)}" title="${esc(c.email)}">${icon('mail')}</a>` : ''}
    ${c.phone ? `<a class="iv-ic" href="tel:${esc(telOf(c.phone))}" aria-label="Позвонить: ${esc(c.phone)}" title="${esc(c.phone)}">${icon('phone')}</a>` : ''}
    ${del ? `<button type="button" class="iv-ic" data-ct-del="${esc(del)}" aria-label="Убрать контакт ${esc(c.name || c.phone)}" title="Убрать">${icon('trash')}</button>` : ''}</span></div>`;
}
const myContacts = (o) => (resultsOf(o.typeId, o.ocId).contacts || []).filter((c) => !c.deleted);
const inField = (id, label, attrs, req = false) => `<div class="iv-field"><label for="${id}">${esc(label)}${req ? ' <span class="iv-req">*</span>' : ''}</label><div class="iv-in"><input id="${id}" ${attrs}></div></div>`;
function contactsBlock(o, ui = {}) {
  const pre = o.contacts || [];
  const mine = myContacts(o);
  const ro = !!o.removed || (o.state === 'done' && !(o.returned || []).length);
  const pick = typeof navigator !== 'undefined' && navigator.contacts && navigator.contacts.select;
  const people = [o.by ? contactLine({ name: o.by, role: 'назначил · регионал' }) : '', o.cod ? contactLine({ ...o.cod, role: 'оператор ЦОД' }) : ''].join('');
  return `${headHTML('Люди')}<div class="ps-gl">${people}
    ${pre.slice(0, 4).map((c) => contactLine(c)).join('')}
    ${pre.length > 4 ? `<details class="om-more"><summary class="ps-r"><span class="ps-tx"><b>Ещё ${pre.length - 4}</b></span>${CHEV}</summary>${pre.slice(4).map((c) => contactLine(c)).join('')}</details>` : ''}
    ${mine.map((c) => contactLine({ ...c, role: [c.role, 'добавлен на месте'].filter(Boolean).join(' · ') }, ro ? '' : c.id)).join('')}
    ${!people && !pre.length && !mine.length && ro ? '<div class="ps-r"><span class="ps-tx"><b>Контактов нет</b></span></div>' : ''}
    ${ro ? '' : `<details class="om-more om-ct-add"${ui.contactOpen ? ' open' : ''}><summary class="ps-r iv-act"><span class="ps-sq" aria-hidden="true">${icon('plus')}</span><span class="ps-tx"><b>Добавить контакт</b></span></summary>
      <form data-ct-add novalidate>
        ${pick ? '<div class="om-acts"><button type="button" class="btn" data-ct-pick>Из телефонной книги</button></div>' : ''}
        ${inField('om-ct-name', 'ФИО', 'name="name" autocomplete="off" maxlength="120"')}
        ${inField('om-ct-role', 'Должность', 'name="role" autocomplete="off" maxlength="120"')}
        ${inField('om-ct-phone', 'Телефон', 'name="phone" type="tel" inputmode="tel" autocomplete="off" maxlength="40"')}
        ${inField('om-ct-email', 'Почта', 'name="email" type="email" autocomplete="off" maxlength="120"')}
        ${inField('om-ct-note', 'Заметка', 'name="note" autocomplete="off" maxlength="200"')}
        <p class="om-warn" data-ct-err hidden></p>
        <div class="om-acts"><button class="btn btn-primary" type="submit">Сохранить контакт</button></div>
      </form></details>`}</div>`;
}

// Сведения участка по Кадастру — свёрнутым блоком: строка на месте сразу, сведения
// приходят позже (подтягиваются по ЕНИ) и раскрываются внутри, не сдвигая экран.
function parcelBlock(o) {
  // Строки — { label, value } (kernel/cadastreTip.js, parcelRows), пустые уже отброшены.
  const rows = (o.parcel || []).filter((r) => r && r.value);
  if (!rows.length && !o.eni) return '';
  return `<details class="om-parcel om-more"><summary class="ps-r"><span class="ps-tx"><b>Участок по Кадастру</b>${rows.length ? '' : '<small>сведений пока нет</small>'}</span>${CHEV}</summary>
    ${rows.map((r) => pairHTML(r.label, r.value, String(r.value).length > 24)).join('')}</details>`;
}

// Подпись ОИ без повтора («Квартира · Квартира» — вид и наименование совпали);
// буква литеры — в квадрате (как на стенде), у участка и прочих — значок.
const oiName = (x0) => [...new Set(String(x0.label || '').split(' · '))].join(' · ');
function oiHead(x0, size = '') {
  const label = oiName(x0);
  const m = /^Литера\s+(\S+)/.exec(label);
  const kind = x0.kind === 'land' ? 'land' : x0.kind === 'vehicle' ? 'vehicle' : 'estate';
  const cls = size ? 'pc-lhero-lb' : 'ps-lb';
  return {
    sq: m ? letterHTML(m[1], cls) : `<span class="${cls}" data-item-color="${kind === 'land' ? 'land' : kind === 'vehicle' ? 'vehicle' : 'other'}">${icon(kind, size ? 28 : 18)}</span>`,
    name: m ? (label.replace(/^Литера\s+\S+\s*·?\s*/, '') || label) : label,
    letter: m ? m[1] : '',
    sub: [x0.oiType && !label.startsWith(x0.oiType) ? x0.oiType : '', x0.eni ? fmtEni(x0.eni) || x0.eni : ''].filter(Boolean).join(' · '),
  };
}

// Строка состава — вход в осмотр ОИ: сколько полей заполнено, сколько обязательных осталось.
function oiRow(o, x, photo) {
  const h = oiHead(x);
  const ctx = oiCtx(o, x.id);
  const p = ctx ? progressOf(ctx) : null;
  const facts = [ctx && ctx.photos ? `${ctx.photos} фото` : '<i>нет фото</i>', p && p.total ? `заполнено ${p.filled} из ${p.total}` : '', p && p.requiredLeft ? `<i>обязательных: ${p.requiredLeft}</i>` : ''].filter(Boolean).join(' · ');
  const ring = p && p.total ? ringHTML(p.filled, p.total, p.requiredLeft ? 'amber' : p.filled === p.total ? 'green' : 'blue') : '';
  return `<a class="ps-r" data-pc-oi="${esc(x.id)}" href="${href({ v: 'oi', id: o.id, oi: x.id })}">${h.sq}<span class="ps-tx"><b>${esc(h.name)}</b><small>${facts}</small>${h.sub ? `<small>${esc(h.sub)}</small>` : ''}${x.review === 'returned' ? `<small class="iv-amber">на доосмотр${x.reason ? ': ' + esc(x.reason) : ''}</small>` : ''}</span>
    ${photo ? `<img class="om-facade" src="${esc(photo.dataUrl)}" alt="Фасад с прошлого осмотра" title="Фасад с прошлого осмотра${photo.at ? ', ' + esc(String(photo.at).slice(0, 10)) : ''}" loading="lazy">` : ring}${CHEV}</a>`;
}

// --- осмотр ОИ: разделы и поля -------------------------------------------------------------------------
// Поля — приложения «Осмотр» (params.js, перенос Params.kt; пользователь 16.11.2026: «Сверь поля с файлом Поля
// осмотров PWA»), не схема прежнего экрана осмотрщика. Значения — в «Результаты осмотра»
// (kernel/inspectionResults.js, personValuesOf — личный слой осмотрщика, сводка — assets) — туда же, куда их кладёт приложение «Осмотр» через мост.
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: каждое поле сохраняется сразу, без кнопки; на сервере — запись осмотра ОИ с автором и
// временем правки поля (и разбор, если правят двое: осмотрщик на месте и ЦОД).
// Выявленное на месте строение — строкой состава (решение 15.10.2026: здание, которого нет в составе, —
// черновик ОИ «Выявлено на месте» со своей формой осмотра; разбирает ЦОД).
const foundName = (f) => f.name || (f.card === 'vehicle' ? 'Транспортное средство' : f.comp && !f.cat ? '' : foundCat(f.cat).label);
// Литера, добавленная в состав (f.comp), — строкой «Литера Б · Склад», буква — в квадрате, как у литер записи.
const foundRow = (f) => ({ id: f.id, kind: f.card === 'vehicle' ? 'vehicle' : 'building',
  label: f.comp ? [`Литера ${f.letter}`, foundName(f)].filter(Boolean).join(' · ') : foundName(f),
  oiType: f.comp ? ['добавлена на месте', f.cat ? foundCat(f.cat).label : ''].filter(Boolean).join(' · ') : 'выявлено на месте', found: true, comp: !!f.comp, car: !!f.car, review: '' });
// Литеры, добавленные осмотрщиком в состав объекта.
const compOi = (o) => (o.entity === 'real' ? foundOi(o.typeId, o.ocId).filter((f) => f.comp) : []);
// Буквы литер состава — записи и добавленных; сравниваются без регистра.
const letterOf = (x) => (/^Литера\s+(\S+)/.exec(String(x.label || '')) || [])[1] || '';
const lettersOf = (o) => [...(o.ois || []).map(letterOf), ...compOi(o).map((f) => f.letter)].filter(Boolean).map((l) => l.toUpperCase());
// Совместный осмотр (запись графа sovmestnyy-osmotr-odin-oc-ili-literu-naznachayut-neskolkim-osmotrschik): значения —
// личным слоем осмотрщика (kernel/inspectionResults.js, personValuesOf). У ОИ есть другие действующие осмотрщики —
// осмотрщик видит только своё: свои значения и свои снимки (ответ пользователя 04.12.2026 «Только своё»); один — сводку
// ОИ, как прежде (в ней и введённое до него).
const coWith = (o, oiId) => coPeopleOf(o.typeId, o.ocId, oiId).some((p) => p !== session.state.person);
const ownVals = (o, oiId) => (coWith(o, oiId) ? peekPersonValues(o.typeId, o.ocId, oiId, session.state.person) || {}
  : (resultsOf(o.typeId, o.ocId).assets || {})[oiId] || {});
const minePhoto = (o, oiId) => { const co = coWith(o, oiId); return (p) => !co || p.by === session.state.person; };
function oiCtx(o, oiId) {
  const rec = loadTask(o.typeId, o.ocId);
  const f = rec && foundOi(o.typeId, o.ocId).find((x) => x.id === oiId);
  const oi = f || (rec && ownOis(rec).find((x) => x.id === oiId));
  const row = f ? foundRow(f) : (o.ois || []).find((x) => x.id === oiId);
  if (!oi || !row) return null;
  // Значения ОИ читаются без создания (assets[oiId]) — пустой набор создаёт первая правка (saveField).
  // На экране — со значениями по умолчанию (тип ОИ, госномер), в счёт заполненного — только введённое.
  const r = resultsOf(o.typeId, o.ocId);
  const own = ownVals(o, oiId);
  const def = pwaDefaults(oi);
  // Тип ОИ — всегда из состава (раздел fixed), даже если в результатах осталось прежнее значение.
  const values = { ...def, ...own, ...(def[OBJ_KIND] ? { [OBJ_KIND]: def[OBJ_KIND] } : {}), ...(def.f || own.f ? { f: { ...(def.f || {}), ...(own.f || {}) } } : {}) };
  const photos = (r.photos || []).filter((p) => p.oiId === oiId && !p.deleted).filter(minePhoto(o, oiId)).length;
  // Закончен — только просмотр; ОИ, возвращённый на доосмотр, снова правится.
  const ro = !!o.removed || (o.state === 'done' && row.review !== 'returned');
  // Выявленное на месте строение — только комментарий и снимки (пользователь 18.11.2026: «внутри карточки созданной
  // выявлено на месте должно быть только комментарий осмотрщика и фото»); литера, добавленная в состав, — форма здания.
  const onlyNote = f && !f.comp && f.card !== 'vehicle';
  const secs = onlyNote ? pwaSections(oi).filter((s) => s.key === 'comments') : pwaSections(oi);
  return { rec, oi, row, values, own, photos, ro, secs };
}
const visibleFields = (s, values) => s.fields.filter((f) => !f.visible || f.visible(values));
// Инженерные сети участка — и в литеру, если литера на участке одна (пользователь 17.11.2026: «Если у нас на участке
// всего 1 литера, то инженерку из земельного участка копируем и в литеру»). Поля сетей у участка и литеры одни и те же
// (params.js, раздел nets). Литеры — здания и вспомогательные постройки записи и выявленные на месте строения.
// В литере значение не перезаписывается, если его там поменяли вручную (оно не пусто и не равно прежнему значению участка).
const NET_KEYS = ['electricity', 'centralWater', 'sewerage', 'gasification', 'centralHeating'];
function soleLiter(o, rec) {
  const own = ownOis(rec).filter((x) => x.card === 'building' || x.card === 'aux');
  const found = foundOi(o.typeId, o.ocId).filter((x) => x.card !== 'vehicle');
  const all = [...own.map((x) => x.id), ...found.map((x) => x.id)];
  return all.length === 1 ? all[0] : '';
}
// «Заполнено N из M» — как в приложении: видимые поля, кроме комментария; обязательное закрыто любым значением.
function secProgress(s, ctx) {
  const fields = visibleFields(s, ctx.values).filter((f) => f.counted !== false);
  return {
    total: fields.length,
    filled: fields.filter((f) => isFilled(getValue(ctx.own, f.key))).length,
    requiredLeft: fields.filter((f) => f.req && f.req(ctx.values) && !isFilled(getValue(ctx.values, f.key))).length,
  };
}
function progressOf(ctx) {
  return ctx.secs.map((s) => secProgress(s, ctx))
    .reduce((a, p) => ({ total: a.total + p.total, filled: a.filled + p.filled, requiredLeft: a.requiredLeft + p.requiredLeft }), { total: 0, filled: 0, requiredLeft: 0 });
}
const progressText = (p) => `заполнено ${p.filled} из ${p.total}${p.requiredLeft ? ` · обязательных осталось ${p.requiredLeft}` : ''}`;
const shown = (v) => (Array.isArray(v) ? v.filter(Boolean).join(', ') : String(v == null ? '' : v).trim());

// Разделы — раскрываемыми блоками прямо на экране ОИ, без перехода внутрь (пользователь 16.11.2026: «эти
// категории лучше раскрываемыми делать. Иначе выходит слишком много усложнений»). У ТС полей мало — без
// разделов, одним списком («В ТС ты зря закинул в категории пункты. Там их мало»). Комментарий — полем под
// разделами («В комментарии не обязательно проваливаться»). Все разделы — одинаковыми нумерованными строками,
// и из одного поля тоже (пользователь 16.11.2026 о полях вперемешку со строками: «В литерах каша. Надо бы это
// причесать»); значение раздела — подписью строки. Подпись поля — над полем: длинные значения не обрезаются.
function viewOi(o, q, savedAt, ui = {}) {
  const ctx = o && oiCtx(o, q.oi);
  if (!ctx) return `${back(o ? href({ v: 'obj', id: o.id }) : href({ v: 'trips' }), o ? o.title : 'Выезды')}${emptyHTML('Объект имущества не назначен')}`;
  const h = oiHead(ctx.row, 'lg');
  const p = progressOf(ctx);
  const own = (x = {}) => href({ v: 'oi', id: o.id, oi: ctx.row.id, ...x });
  const note = ctx.secs.find((x) => x.key === 'comments');
  const secs = ctx.secs.filter((x) => x !== note && !x.fixed && visibleFields(x, ctx.values).length);
  const sec = q.s && secs.find((x) => x.key === q.s);
  const photo = photoState(o, { ...q, oi: ctx.row.id }, ctx);
  const onPhoto = q.tab === 'photo';
  ui.tabs = cardTabs([{ key: 'info', label: 'Сведения', icon: 'task', href: own() },
    { key: 'photo', label: 'Фото', icon: 'photo', href: own({ tab: 'photo' }), html: onPhoto && photo.can ? shutterHTML(photo.input('capture="environment"')) : '' }, MORE_TAB], onPhoto ? 'photo' : 'info', 'Разделы объекта имущества');
  const saved = `<span class="om-saved" role="status" aria-live="polite">${savedAt ? 'Сохранено ' + esc(savedAt) : 'сохраняется сразу'}</span>`;
  const place = [h.letter ? 'Литера ' + h.letter : '', h.name].filter(Boolean).join(' · ');
  if (sec) {
    const req = visibleFields(sec, ctx.values).some((f) => f.req && f.req(ctx.values));
    return pc(`${back(own(), place)}<h1 class="ps-big">${esc(sec.title)}</h1><p class="ps-sub">${esc(place)} · ${ctx.ro ? 'только просмотр' : saved}</p>
      ${sec.key === 'nets' && ctx.oi.card === 'land' && soleLiter(o, ctx.rec) ? '<p class="ps-note">Литера на участке одна — значения переносятся и в неё</p>' : ''}
      <div class="ps-gl flat">${visibleFields(sec, ctx.values).map((f) => fieldHTML(f, ctx)).join('')}</div>${req ? '<p class="ps-note">* — обязательно для сдачи осмотра</p>' : ''}`, 'general', 'oi pc-screen');
  }
  const returned = (o.returned || []).filter((r) => r.oiIds.includes(ctx.row.id))
    .map((r) => `<p class="om-warn"><b>На доосмотр</b>${r.reason ? ' — ' + esc(r.reason) : ''}</p>`).join('');
  // Неизменяемые разделы (тип ОИ из состава) — плашкой под шапкой: строкой его не замечали (18.11.2026).
  const facts = ctx.secs.filter((x) => x.fixed).flatMap((x) => visibleFields(x, ctx.values))
    .map((f) => [f.label, shown(getValue(ctx.values, f.path || f.key))]).filter(([, v]) => v);
  const flat = ctx.oi.card === 'vehicle';
  // Номер — два состояния: раздел заполнен (зелёный) или нет (синий); нехватка обязательных — текстом.
  const form = flat ? (secs.length ? `<div class="ps-gl flat">${secs.flatMap((x) => visibleFields(x, ctx.values)).map((f) => fieldHTML(f, ctx)).join('')}</div>` : '')
    : secs.length ? groupHTML(secs.map((x, i) => {
      const sp = secProgress(x, ctx);
      const vals = visibleFields(x, ctx.values).map((f) => shown(getValue(ctx.values, f.path || f.key))).filter(Boolean);
      return rowHTML({ tile: numTileHTML(String(i + 1).padStart(2, '0'), sp.total && sp.filled === sp.total && !sp.requiredLeft ? 'green' : 'blue'), title: x.title, subs: [vals.join(', ') || 'не заполнено', sp.requiredLeft ? { text: `обязательных: ${sp.requiredLeft}`, cls: 'iv-amber' } : ''], href: own({ s: x.key }), data: `data-sec="${esc(x.key)}"` });
    }).join('')) : note ? '' : emptyHTML('Полей осмотра у этого объекта нет', '<small>только снимки</small>');
  if (onPhoto) return pc(`${back(own(), place)}<h1 class="ps-big">Фото</h1><p class="ps-sub">${ctx.photos} фото · ${esc(place)}</p><div class="pc-pane">${photoGrid(o, [ctx])}</div>${photo.dock((x) => href({ ...q, ...x }))}`, 'photo', 'oi');
  return pc(`${back(href({ v: 'obj', id: o.id }), o.title)}
    <header class="pc-sum pc-lhero">${h.sq}<div class="pc-lhero-tx"><h2 class="pc-title">${esc(h.name)}</h2><p class="pc-sub">${ctx.photos ? `${ctx.photos} фото` : 'нет фото'}</p></div></header>
    ${h.sub ? `<div class="pc-idrow pc-lids">${ctx.row.eni ? `<span class="pc-eni-chip">${esc(fmtEni(ctx.row.eni) || ctx.row.eni)}</span>` : `<span class="ps-sub">${esc(h.sub)}</span>`}</div>` : ''}
    <div class="iv-oi">${facts.map(([l, v]) => `<div class="iv-plate"><small>${esc(l)}</small><b>${esc(v)}</b></div>`).join('')}
      ${p.total ? `<div class="iv-prog">${ringHTML(p.filled, p.total, p.requiredLeft ? 'amber' : 'green')}<span>Заполнено ${p.filled} из ${p.total}${p.requiredLeft ? ` · <b class="iv-amber-t">обязательных: ${p.requiredLeft}</b>` : ''}</span></div>` : ''}
      ${ctx.ro ? '<p class="ps-note">Осмотр закончен — только просмотр</p>' : ''}${returned}
      ${instrHint(instrForPlace(ctx.oi.card === 'land' || ctx.oi.card === 'vehicle' ? ctx.oi.card : 'building', { objKind: getValue(ctx.values, 'objKind'), buildType: getValue(ctx.values, 'buildType') }, (o.ois || []).some((x) => x.id !== ctx.row.id && /жил/i.test(x.oiType || ''))))}
      ${form}
      ${note ? `${headHTML('Комментарий осмотрщика')}<div class="ps-gl">${note.fields.map((f) => fieldHTML({ ...f, bare: true, placeholder: f.placeholder || 'Что увидели на месте — коротко' }, ctx)).join('')}</div>` : ''}
      ${isDocHolderOi(ctx.oi) && !ctx.row.found ? scanBlock(o, ctx.row.id, ui) : ''}
      ${ctx.row.found && !ctx.ro ? `${headHTML('Другие действия')}<div class="ps-gl">${rowHTML({ tile: tileHTML('trash', 'rose'), title: ctx.row.comp ? 'Убрать литеру' : 'Убрать выявленное строение', attr: `data-found-del="${esc(ctx.row.id)}"` })}</div>` : ''}
      ${flat ? `<p class="ps-note">${saved}</p>` : ''}</div>`, 'general', 'oi pc-oi-view');
}

// «Выявлено на месте»: строения, которых нет в составе, — списком и строкой добавления (вид и название).
// «Состав объекта» — ОИ записи и литеры, добавленные осмотрщиком; внизу — «Добавить литеру» (пользователь 18.11.2026:
// «в состав объекта внутри карточек зданий добавить кнопку добавить литер»; «выявлено на месте тоже оставь, литера
// попадает в состав объекта, внутри те же поля что и сейчас у зданий»; при добавлении — буква и название; вида
// нет — пользователь 19.11.2026: «при добавлении литеры убрать поле Вид», тип выбирают в карточке литеры).
// У квартиры литер нет — кнопки нет.
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: добавленная литера лежит в «Результатах осмотра» (found, comp) и в карточку ОЦ не пишется;
// станет ли она ОИ карточки сама или после проверки ЦОД — решение серверной версии (как и у «выявленного»).
function compBlock(o, facade, ui = {}) {
  const rows = [...(o.ois || []).map((x) => oiRow(o, x, facade[x.id])), ...compOi(o).map((f) => oiRow(o, foundRow(f), null))].join('');
  const form = ui.literOpen ? `${headHTML('Новая литера')}<form class="ps-gl" data-liter>
      ${inField('om-liter-letter', 'Буква', `name="letter" maxlength="6" required autocomplete="off" placeholder="Б" value="${esc(ui.literDraft.letter || '')}"`, true)}
      ${inField('om-liter-name', 'Название', `name="name" maxlength="80" placeholder="Например, склад" value="${esc(ui.literDraft.name || '')}"`)}
      ${ui.literErr ? `<p class="om-warn" role="alert">${esc(ui.literErr)}</p>` : ''}
      <div class="om-acts"><button class="btn btn-primary" type="submit">Добавить</button><button class="btn" type="button" data-liter-cancel>Отмена</button></div></form>` : '';
  return { rows, form };
}

function foundBlock(o, ui = {}) {
  const real = o.entity === 'real';
  const ro = !!o.removed || o.state === 'done';
  const list = real ? foundOi(o.typeId, o.ocId).filter((f) => !f.comp && !f.car) : [];
  const cars = carsOf(o);
  // Поездка по описи без объекта — не недвижимость и не ТС: автомобиль не добавляется.
  const canCar = !ro && o.typeId !== INV_TYPE && o.entity !== 'inventory';
  const tail = `${list.map((f) => { const r = foundRow(f); return rowHTML({ tile: tileHTML('estate', 'teal'), title: oiHead(r).name, subs: ['строение, выявлено на месте'], href: href({ v: 'oi', id: o.id, oi: r.id }) }); }).join('')}
    ${cars.map((f) => rowHTML({ tile: tileHTML('vehicle', 'violet'), title: carTitle(f), subs: ['автомобиль, выявлен на месте', f.unsaved ? { text: 'не сохранён', cls: 'iv-amber' } : ''], href: href({ v: 'car', id: o.id, car: f.id }) })).join('')}
    ${real && !ro && o.typeId !== 'apartment' ? actRowHTML({ title: 'Добавить литеру', attr: 'data-liter-open' }) : ''}
    ${real && !ro ? `<details class="om-more"><summary class="ps-r iv-act"><span class="ps-sq" aria-hidden="true">${icon('plus')}</span><span class="ps-tx"><b>Добавить строение</b></span></summary><form data-found>
      ${inField('om-found-name', 'Строение, которого нет в составе', 'name="name" maxlength="80" required autocomplete="off" placeholder="Например, склад во дворе"')}
      <div class="om-acts"><button class="btn btn-primary" type="submit">Добавить строение</button></div></form></details>` : ''}
    ${canCar ? actRowHTML({ title: 'Добавить автомобиль', attr: 'data-car-add' }) : ''}`.trim();
  return scanBlock(o, '', ui, tail);
}

// --- «Автомобили, выявленные на месте» ------------------------------------------------------------------------
// Пользователь 19.11.2026: «добавить в недвижимое и движимое кнопку автомобили выявленные на месте, при нажатии на
// кнопку будет создаваться карточка во вкладке выезды, некоторые поля типа адреса, организации, даты осмотра
// копируются, в этой карточке будут поля марка модель и номер, при выходе с этой страницы будет выбор сохранить или
// удалить». Ответы: у недвижимости и ТС; черновик при объекте, где нашли (закрывается вместе с ним, разбирает ЦОД);
// поля — марка, модель, госномер, VIN и все поля ТС этой страницы со снимками (пользователь 19.11.2026: «лучше все
// поля из тс добавь»; значения — в «Результатах осмотра» по id автомобиля, как у ОИ); выбор при уходе — только у этих
// карточек, пока автомобиль не сохранён.
// Во «Выездах» — строкой под своим объектом (тип «Транспорт»), состояние — объекта; не сохранён — «Не сохранён».
// Уход с несохранённой карточки (ссылка или «Назад» браузера) останавливается выбором у места действия — под шапкой.
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: автомобиль лежит в «Результатах осмотра» объекта (found, car); станет ли он своей карточкой ТС
// в реестре — решение серверной версии после разбора ЦОД (как у выявленного ТС). Закрытая вкладка оставляет
// несохранённый черновик — он виден осмотрщику с отметкой «Не сохранён», ЦОД — нет.
const carsOf = (o) => (o.entity === 'real' || o.entity === 'vehicle' ? (resultsOf(o.typeId, o.ocId).found || []).filter((f) => f.car) : []);
const carTitle = (f) => tsLine((f.vehicle || {}).f) || 'Автомобиль';
const fullDate = (iso) => (iso && iso.length >= 10 ? `${iso.slice(8, 10)}.${iso.slice(5, 7)}.${iso.slice(0, 4)}` : '');

// Строки «Выездов»: за объектом — его автомобили.
const withCars = (all) => all.flatMap((o) => [o, ...carsOf(o).map((f) => {
  const c = f.copy || {};
  return { ...o, car: f, entity: 'vehicle', typeLabel: 'Автомобиль, выявленный на месте', title: carTitle(f), ts: c.address || '', eni: '',
    address: c.address || '', institution: c.institution || '', plannedAt: c.date || o.plannedAt, deadline: '', docs: [], ois: [], inventories: [], returned: [] };
})]);
function viewCar(o, q, ui) {
  const f = o && carsOf(o).find((x) => x.id === q.car);
  const ctx = f && oiCtx(o, f.id);
  if (!ctx) return `${back(o ? href({ v: 'obj', id: o.id }) : href({ v: 'trips' }), o ? o.title : 'Выезды')}${emptyHTML('Автомобиля нет — удалён')}`;
  const c = f.copy || {};
  const v = (f.vehicle || {}).f || {};
  const ro = ctx.ro;
  const own = (x = {}) => href({ v: 'car', id: o.id, car: f.id, ...x });
  const onPhoto = q.tab === 'photo';
  const photo = photoState(o, { ...q, oi: f.id }, ctx);
  ui.tabs = cardTabs([{ key: 'info', label: 'Сведения', icon: 'task', href: own() },
    { key: 'photo', label: 'Фото', icon: 'photo', href: own({ tab: 'photo' }), html: onPhoto && photo.can ? shutterHTML(photo.input('capture="environment"')) : '' }, MORE_TAB], onPhoto ? 'photo' : 'info', 'Разделы автомобиля');
  const facts = [['Адрес', c.address], ['Учреждение', c.institution], ['Дата осмотра', fullDate(c.date)]].filter(([, x]) => x);
  const err = ui.carErr ? `<p class="om-warn" role="alert">${esc(ui.carErr)}</p>` : '';
  const acts = '<button class="btn btn-primary" type="button" data-car-save>Сохранить</button><button class="btn om-danger" type="button" data-car-del>Удалить</button>';
  const leave = ui.carLeave ? `<section class="ps-gl om-leave" role="alertdialog" aria-labelledby="om-leave-h" id="om-leave"><div class="ps-r"><span class="ps-tx"><b id="om-leave-h">Автомобиль не сохранён</b></span></div>${err}
      <div class="om-acts">${acts}<button class="btn" type="button" data-car-stay>Остаться</button></div></section>` : '';
  const field = (k, label) => inField(`om-car-${k}`, label, `type="text" data-car-f="${k}" value="${esc(v[k] || '')}" maxlength="${k === 'vin' ? 17 : 40}" autocomplete="off"${ro ? ' disabled' : ''}`);
  // Поля ТС — те же, что у ТС на этой странице (params.js, vehicle): одним списком, комментарий — отдельной карточкой.
  const note = ctx.secs.find((x) => x.key === 'comments');
  const tsFields = ctx.secs.filter((x) => x !== note && !x.fixed).flatMap((x) => visibleFields(x, ctx.values));
  const p = progressOf(ctx);
  if (onPhoto) return pc(`${back(own(), carTitle(f))}<h1 class="ps-big">Фото</h1><p class="ps-sub">${ctx.photos} фото · ${esc(carTitle(f))}</p>${leave}<div class="pc-pane">${photoGrid(o, [ctx])}</div>${photo.dock((x) => href({ ...q, ...x }))}`, 'photo', 'oi');
  return pc(`${back(href({ v: 'obj', id: o.id }), o.title)}
    <header class="pc-sum pc-lhero"><span class="pc-lhero-lb" data-item-color="vehicle">${icon('vehicle', 28)}</span><div class="pc-lhero-tx"><h2 class="pc-title om-title">${esc(carTitle(f))}</h2><p class="pc-sub">автомобиль, выявлен на месте · ${f.unsaved ? '<span class="iv-amber-t">не сохранён</span>' : 'сохранён'}</p></div></header>
    <div class="iv-oi">${p.total ? `<div class="iv-prog">${ringHTML(p.filled, p.total)}<span>Заполнено ${p.filled} из ${p.total}</span></div>` : ''}${ro ? '<p class="ps-note">Осмотр закончен — только просмотр</p>' : ''}
    ${leave}
    ${facts.length ? `<div class="ps-gl flat">${facts.map(([l, x]) => pairHTML(l, x, String(x).length > 24)).join('')}</div>` : ''}
    <div class="ps-gl flat">${field('make', 'Марка')}${field('model', 'Модель')}${field('plate', 'Госномер')}${field('vin', 'VIN')}${tsFields.map((x) => fieldHTML(x, ctx)).join('')}</div>
    ${note ? `${headHTML('Комментарий осмотрщика')}<div class="ps-gl">${note.fields.map((x) => fieldHTML({ ...x, bare: true }, ctx)).join('')}</div>` : ''}
    <p class="ps-note"><span class="om-saved" role="status" aria-live="polite"></span></p>
    ${f.unsaved ? `${ui.carLeave ? '' : err}<div class="om-acts om-out">${acts}</div>`
    : ro ? '' : `<div class="ps-gl">${rowHTML({ tile: tileHTML('trash', 'rose'), title: 'Удалить автомобиль', attr: 'data-car-del' })}</div>`}</div>`, 'general', 'oi pc-oi-view');
}

// --- описи: как в приложении «Осмотр» (Inventory.kt, InventoryScreen.kt, BrowserScreen.kt) ---------------------
// Пользователь 16.11.2026: «Осмотрщик на месте заполняет только если нерабочее. найдено/не найдено смотрится на
// основе описи… Система рекомендаций оттуда нужна, нужно так же иметь возможность самому несколько инвентарников
// в 1 категорию собирать и потом к ним всем фото прикреплять. В таком случае эти инвентарники попадают в 1
// карточку». Осмотрено — есть снимки позиции (своей карточки) или отметка «осмотрено ранее»; «Нерабочее» — только
// после снимков. Карточка — несколько позиций с общими снимками и комментарием; рекомендация «Такие же в описи» —
// то же наименование (слова в любом порядке) и цена за штуку в пределах 1 % (Inventory.isLike). Для опознания —
// инв. номер, модель, тип имущества, место, МОЛ, отдел (16.11.2026: «МОЛ, Модель средства, Тип имущества»).
// У описи учреждения — отметки описи (kernel/inventories.js, markItem: state 'seen', cond, group, earlier); у
// механизмов-ОИ — значения единиц в «Результатах осмотра» (u.<единица>.found / state / group / earlier).
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: опись в тысячи позиций — постраничная выдача с поиском на сервере; здесь — первые 200.
const INV_LIMIT = 200;
const BROKEN = 'Нерабочее';
const OUT_OF_SCOPE = /^вне\s*тз$/i;
function rawMark(o, inv, it) {
  if (inv.kind === 'mech') {
    const u = ((ownVals(o, inv.oiId).u) || {})[it.id] || {};
    return { state: u.found === 'Найдено' ? 'seen' : '', cond: u.state === BROKEN ? BROKEN : '', group: u.group || '', earlier: !!u.earlier, off: !!u.off, comment: u.comment || '' };
  }
  const m = markOf(inv.id, it.id) || {};
  return { state: m.state || '', cond: m.cond || '', group: m.group || '', earlier: !!m.earlier, off: !!m.off, comment: m.comment || '', photos: m.photos || [] };
}
// Позиции карточки: общая группа или одна позиция.
function cardOf(o, inv, it) {
  const g = rawMark(o, inv, it).group;
  return g ? inv.items.filter((x) => rawMark(o, inv, x).group === g) : [it];
}
function photosOfCard(o, inv, members) {
  if (inv.kind === 'mech') {
    const ids = new Set(members.map((x) => x.id));
    const names = new Set(members.map((x) => x.name));
    const mine = minePhoto(o, inv.oiId);
    return (resultsOf(o.typeId, o.ocId).photos || []).filter((p) => p.oiId === inv.oiId && !p.deleted && p.dataUrl && mine(p)
      && ((p.units || []).some((id) => ids.has(id)) || (!p.units && names.has(p.cat))));
  }
  return members.flatMap((x) => ((markOf(inv.id, x.id) || {}).photos || []).map((p) => ({ ...p, itemId: x.id }))).filter((p) => p.dataUrl && !p.deleted);
}
// Состояние позиции, как в приложении: снято / осмотрено ранее / не осмотрено; нерабочее — отдельно.
// Списано — позиция в описи есть, но уже списана, на месте её нет: ставится без снимков и засчитывается осмотром
// (пользователь 19.11.2026: «внутри карточки отдельного механизма должна быть кнопка списано… и можно было
// отфильтровать по ним»; ответы — «уже списано, на месте нет», отдельная вкладка).
function statusOf(o, inv, it) {
  const m = rawMark(o, inv, it);
  const members = m.group ? cardOf(o, inv, it) : [it];
  const shot = photosOfCard(o, inv, members).length > 0;
  return { shot, off: m.off, earlier: !shot && (m.earlier || m.state === 'seen'), inspected: shot || m.off || m.earlier || m.state === 'seen', broken: shot && m.cond === BROKEN, group: m.group, size: members.length, comment: m.comment };
}
function markSet(o, inv, it, patch) {
  const person = session.state.person;
  startWork(person, o.typeId, o.ocId);
  if (inv.kind === 'mech') {
    const v = personValuesOf(o.typeId, o.ocId, inv.oiId, person);
    if ('state' in patch) setValue(v, `u.${it.id}.found`, patch.state === 'seen' ? 'Найдено' : '');
    if ('cond' in patch) setValue(v, `u.${it.id}.state`, patch.cond);
    ['group', 'earlier', 'off', 'comment'].forEach((k) => { if (k in patch) setValue(v, `u.${it.id}.${k}`, patch[k]); });
    saveResults();
    return;
  }
  const a = myAssignsOn(person, o.typeId, o.ocId)[0];
  markItem(inv.id, it.id, patch, { by: person, assignId: a ? a.id : '' });
}
const nameKey = (it) => foldSearch(String(it.name || '')).split(/[^0-9a-zа-яё]+/i).filter(Boolean).sort().join(' ');
const unitPrice = (it) => { const c = Number(it.cost) || 0; const q = Number(it.qty) || 1; return c ? c / q : null; };
const pricesClose = (a, b) => (a == null || b == null ? a == null && b == null : Math.abs(a - b) <= Math.max(Math.abs(a), Math.abs(b)) * 0.01 + 0.005);
// «Такие же в описи» — ещё не осмотренные, не в этой карточке, свои.
function similarOf(o, inv, members) {
  const ids = new Set(members.map((x) => x.id));
  return inv.items.filter((x) => !ids.has(x.id) && x.own !== false && !OUT_OF_SCOPE.test(x.list || '') && !statusOf(o, inv, x).inspected
    && members.some((h) => nameKey(h) === nameKey(x) && pricesClose(unitPrice(h), unitPrice(x))));
}
function addToCard(o, inv, lead, items) {
  const g = rawMark(o, inv, lead).group || 'g-' + lead.id;
  [lead, ...items].forEach((x) => markSet(o, inv, x, { group: g }));
}
const statusOfRow = (x) => (x.off ? ['Списано', 'slate'] : x.broken ? [BROKEN, 'rose'] : x.shot ? ['Снято', 'green'] : x.earlier ? ['Осмотрено ранее', 'teal'] : null);
const statusLine = (x) => { const st = statusOfRow(x); return st ? `<small class="iv-marks"><span class="iv-st" style="--c:var(--tone-${st[1]})">${st[0]}</span></small>` : ''; };

function invRow(o, x) {
  const inv = inventoryOf(session.state.person, o.id, x.id);
  const own = inv ? inv.items.filter((it) => it.own !== false && !OUT_OF_SCOPE.test(it.list || '')) : [];
  const done = own.filter((it) => statusOf(o, inv, it).inspected).length;
  return `<a class="ps-r" href="${href({ v: 'inv', id: o.id, inv: x.id })}">${tileHTML('mech', 'amber')}<span class="ps-tx"><b>${esc(x.title)}</b><small>${inv && inv.part ? esc(inv.part) + ' · ' : ''}осмотрено ${done} из ${own.length}</small></span>${ringHTML(done, own.length, done === own.length ? 'green' : 'blue')}${CHEV}</a>`;
}

const INV_FILTERS = [['', 'Все'], ['none', 'Не осмотрено'], ['done', 'Осмотрено'], ['broken', 'Нерабочие'], ['off', 'Списано']];
// Опись: поиск, отбор, выбор нескольких позиций «в одну карточку» (sel — выбранные; to — добавление в карточку).
function viewInv(o, q, sel, filtersOpen, ui = {}) {
  const inv = o && inventoryOf(session.state.person, o.id, q.inv);
  if (!inv) return `${back(o ? href({ v: 'obj', id: o.id }) : href({ v: 'trips' }), o ? o.title : 'Выезды')}${emptyHTML('Опись не назначена')}`;
  // Разбивка описи по спискам — осмотрщик видит все, кроме «Вне ТЗ» (пользователь 16.11.2026: «осмотрщик видит
  // из нее все кроме "Вне ТЗ"»). Места (кабинета) в описях нет — не показывается («Не выдумывай»).
  const rows = inv.items.filter((it) => !OUT_OF_SCOPE.test(it.list || '')).map((it) => ({ it, s: statusOf(o, inv, it) }));
  const own = rows.filter((x) => x.it.own !== false);
  const lists = [...new Set(rows.map((x) => x.it.list).filter(Boolean))];
  const cnt = { '': rows.length, none: own.filter((x) => !x.s.inspected).length, done: own.filter((x) => x.s.inspected).length, broken: own.filter((x) => x.s.broken).length, off: own.filter((x) => x.s.off).length };
  const needle = foldSearch(q.q || '');
  // Приоритет и цена — обязательные отборы (пользователь 16.11.2026: «Нам нужна фильтрация по приоритетам.
  // Обязательно. Как и по цене»); порядок — как в приложении: по №, по приоритету, по стоимости.
  const min = Number(q.min) || 0;
  const max = Number(q.max) || 0;
  const cost = (it) => Number(it.cost) || 0;
  // МОЛ и код учёта — отбором из значений описи (пользователь 18.11.2026: «нужна фильтрация по материальному
  // ответственному лицу, если его нет поле будет пустым», «фильтрация по кодам учёта»). Код учёта — счёт учёта позиции
  // (it.acc, kernel/inventories.js); у единиц механизмов ни МОЛ, ни кода нет — поле пустое и не выбирается.
  const distinct = (k) => [...new Set(rows.map((x) => x.it[k]).filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'ru'));
  const mols = distinct('mol');
  const accs = distinct('acc');
  const list = rows.filter((x) => (!q.f || (q.f === 'none' ? x.it.own !== false && !x.s.inspected : q.f === 'done' ? x.s.inspected : q.f === 'off' ? x.s.off : x.s.broken))
    && (!q.p || String(x.it.priority) === q.p) && (!q.l || x.it.list === q.l)
    && (!q.mol || x.it.mol === q.mol) && (!q.acc || x.it.acc === q.acc)
    && (!min || cost(x.it) >= min) && (!max || cost(x.it) <= max)
    && (!needle || foldSearch([x.it.inv, x.it.name, x.it.model, x.it.mol, x.it.acc, x.it.no].join(' ')).includes(needle)));
  // Порядок по умолчанию — по приоритету (пользователь 19.11.2026: «этот список изначально должен фильтроваться по
  // приоритету»); позиции без приоритета — в конце, внутри приоритета — по №.
  if (q.sort === 'cost') list.sort((a, b) => cost(b.it) - cost(a.it));
  else if (q.sort !== 'no') list.sort((a, b) => (Number(a.it.priority) || 9) - (Number(b.it.priority) || 9) || a.it.no - b.it.no);
  const prios = [...new Set(rows.map((x) => String(x.it.priority || '')).filter(Boolean))].sort();
  const pOf = (p) => own.filter((x) => String(x.it.priority) === p);
  // Включённые фильтры — строкой под поиском; панель фильтров свёрнута (пользователь 16.11.2026 о шапке
  // описи: «надо причесать по-нормальному. занимает кучу места»).
  const fmtSom = (n) => Number(n).toLocaleString('ru-RU');
  const onList = [q.l, q.p ? 'П' + q.p : '', q.mol ? 'МОЛ ' + q.mol : '', q.acc ? 'код ' + q.acc : '', min ? 'от ' + fmtSom(min) : '', max ? 'до ' + fmtSom(max) : '',
    q.sort === 'cost' ? 'по стоимости' : q.sort === 'no' ? 'по №' : ''].filter(Boolean);
  const nOn = onList.length;
  const ro = !!o.removed || o.state === 'done';
  const target = q.to ? inv.items.find((x) => x.id === q.to) : null;
  const picking = !ro && (target || sel.size);
  const bar = target ? `<div class="pc-dock om-selbar"><span>В карточку «${esc(target.name)}»: отмечено ${sel.size}</span>
      <button type="button" class="btn btn-primary" data-sel-add${sel.size ? '' : ' disabled'}>Добавить</button><a class="btn" href="${href({ v: 'item', id: o.id, inv: inv.id, it: target.id })}">Отмена</a></div>`
    : sel.size ? `<div class="pc-dock om-selbar"><span>Отмечено: ${sel.size}</span><button type="button" class="btn btn-primary" data-sel-group${sel.size > 1 ? '' : ' disabled'}>В одну карточку (${sel.size})</button>
      <button type="button" class="btn" data-sel-clear>Снять выбор</button></div>` : '';
  const chips = (label, items) => `<div class="om-fset"><span class="om-flabel">${label}</span><div class="iv-chips" role="group" aria-label="${label}">${items.join('')}</div></div>`;
  const pick = (on, label, n, to) => `<a class="dc-chip" role="button" aria-pressed="${on}" href="${to}">${esc(label)}<b>${n}</b></a>`;
  const zone = (n, title, body, tone) => `<section class="ft-zone ft-zone-${tone}"><div class="ft-zone-head"><span class="ft-zone-index">${n}</span><b>${title}</b></div><div class="ft-zone-body om-fform">${body}</div></section>`;
  const reset = href({ ...q, p: '', l: '', mol: '', acc: '', min: '', max: '', sort: '' });
  ui.overlay = filtersOpen ? `<div class="msheet-back" data-ps-back><div class="msheet om-fsheet" role="dialog" aria-modal="true" aria-label="Фильтры" id="om-inv-filters">
      <div class="msheet-heading"><h2>Фильтры</h2>${nOn ? `<a class="btn om-reset" href="${reset}">Сбросить</a>` : ''}<button type="button" class="msheet-close micon" data-filters aria-label="Закрыть">${icon('x', 22)}</button></div>
      <div class="msheet-body">${zone(1, 'Опись', `${lists.length > 1 ? chips('Список', lists.map((l) => pick(q.l === l, l, own.filter((x) => x.it.list === l).length, href({ ...q, l: q.l === l ? '' : l })))) : ''}
        ${prios.length ? chips('Приоритет · осмотрено/всего', prios.map((p) => pick(q.p === p, 'П' + p, `${pOf(p).filter((x) => x.s.inspected).length}/${pOf(p).length}`, href({ ...q, p: q.p === p ? '' : p })))) : ''}
        ${invSelect('mol', 'МОЛ', mols, q, own)}${invSelect('acc', 'Код учёта', accs, q, own)}`, 'blue')}
      ${zone(2, 'Стоимость и порядок', `<div class="om-fset"><span class="om-flabel">Стоимость, сом</span><div class="om-price">
        <input class="inp" id="om-inv-min" data-invnum="min" inputmode="numeric" value="${esc(q.min || '')}" placeholder="от" aria-label="Стоимость от, сом"><input class="inp" id="om-inv-max" data-invnum="max" inputmode="numeric" value="${esc(q.max || '')}" placeholder="до" aria-label="Стоимость до, сом"></div></div>
        <div class="om-fset"><label class="om-flabel" for="om-inv-sort">Порядок</label><span class="om-select"><select id="om-inv-sort" data-invsort>${[['', 'по приоритету'], ['no', 'по №'], ['cost', 'по стоимости']].map(([k, l]) => `<option value="${k}"${(q.sort === 'priority' ? '' : q.sort || '') === k ? ' selected' : ''}>${l}</option>`).join('')}</select>${icon('down', 16)}</span></div>`, 'teal')}</div>
      <div class="om-fapply"><button type="button" class="btn btn-primary iv-wide" data-filters>Показать: ${list.length}</button></div></div></div>` : '';
  return `${back(target ? href({ v: 'item', id: o.id, inv: inv.id, it: target.id }) : href({ v: 'obj', id: o.id }), target ? 'Карточка' : o.title)}
    <h1 class="ps-big">${esc(inv.title)}</h1>
    <p class="ps-sub">${inv.part ? esc(inv.part) + ' · ' : ''}осмотрено ${cnt.done} из ${own.length}${ro ? ' · только просмотр' : ''}</p>
    <label class="mlx-search om-find">${icon('search', 17)}<input id="om-inv-q" data-invq type="search" value="${esc(q.q || '')}" placeholder="Инв. номер или модель" aria-label="Поиск по описи: инв. номер, наименование, модель, МОЛ"></label>
    <div class="iv-line"><div>${segsHTML(INV_FILTERS.map(([k, label]) => [k, label, href({ ...q, f: k }), cnt[k]]), q.f || '', 'Осмотр позиций', 'om-line')}</div>
      <button type="button" class="btn iv-refine${nOn ? ' on' : ''}" data-filters aria-expanded="${filtersOpen}" aria-label="Фильтры${nOn ? ': включено ' + nOn : ''}">${icon('filter', 20)}${nOn ? `<span>${nOn}</span>` : ''}</button></div>
    ${nOn ? `<p class="ps-note">${esc(onList.join(' · '))} · показано ${list.length} из ${rows.length} · <a href="${reset}">сбросить</a></p>` : ''}
    ${list.length ? `<div class="ps-gl">${list.slice(0, INV_LIMIT).map(({ it, s }) => {
    const can = !ro && it.own !== false && !(target && cardOf(o, inv, target).some((x) => x.id === it.id));
    // В строке — приоритет («П1»), а не список «Основной / Резерв» (пользователь 19.11.2026).
    return `<div class="ps-r om-invrow${it.own === false ? ' om-off' : ''}">
      ${can ? `<button type="button" class="om-check" data-sel="${esc(it.id)}" aria-pressed="${sel.has(it.id)}" aria-label="Отметить: ${esc(it.name)}">${icon('check', 16)}</button>` : `<span class="ps-day">${esc(String(it.no))}</span>`}
      <a class="ps-tx" href="${picking ? '#' : href({ v: 'item', id: o.id, inv: inv.id, it: it.id })}"${picking ? ` data-sel="${esc(it.id)}"` : ''}><b>${esc(it.name)}</b>
        <small>${esc([it.inv, it.model, it.priority ? 'П' + it.priority : ''].filter(Boolean).join(' · ') || 'без инв. номера')}${s.size > 1 ? ` · в карточке ${s.size} шт` : ''}${it.own === false ? ' · осматривает ' + esc(it.who) : ''}</small>${statusLine(s)}</a>${CHEV}</div>`;
  }).join('')}</div>${list.length > INV_LIMIT ? `<p class="ps-note">Показаны первые ${INV_LIMIT} из ${list.length} — уточните поиск</p>` : ''}`
    : emptyHTML('Позиций не найдено')}
    ${inv.kind === 'inv' && !target ? extrasBlock(o, inv, ro) : ''}
    ${inv.kind === 'mech' && !target ? scanBlock(o, inv.oiId, ui) : ''}
    ${bar}`;
}

// Отбор описи списком значений (МОЛ, код учёта): «Все» и значения с числом своих позиций; значений нет — поле пустое.
function invSelect(k, label, vals, q, own) {
  const id = 'om-inv-' + k;
  const opts = vals.length ? [['', 'Все'], ...vals.map((v) => [v, `${v} · ${own.filter((x) => x.it[k] === v).length}`])] : [['', 'в описи не указан']];
  return `<div class="om-fset"><label class="om-flabel" for="${id}">${esc(label)}</label><span class="om-select"><select id="${id}" data-invsel="${k}"${vals.length ? '' : ' disabled'}>${opts.map(([v, l]) => `<option value="${esc(v)}"${(q[k] || '') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>${icon('down', 16)}</span></div>`;
}

// «Нет в описи» — предмет на месте есть, в описи нет: название и комментарий (Б4).
function extrasBlock(o, inv, ro) {
  const list = extrasOf(inv.id);
  if (ro && !list.length) return '';
  return `${headHTML('Нет в описи', list.length || '')}<div class="ps-gl">${list.map((x) => rowHTML({ title: x.name, subs: [x.comment] })).join('')}
    ${ro ? '' : `<form data-extra>${inField('om-extra-name', 'Предмет, которого нет в описи', 'name="name" maxlength="120" required placeholder="Наименование"')}
      ${inField('om-extra-note', 'Комментарий', 'name="comment" maxlength="300" placeholder="Где стоит, номер с бирки"')}
      <div class="om-acts"><button class="btn" type="submit">Добавить</button></div></form>`}</div>`;
}

// Карточка: позиции (одна или собранные вместе), общие снимки и комментарий, рекомендация «Такие же в описи».
function viewItem(o, q) {
  const inv = o && inventoryOf(session.state.person, o.id, q.inv);
  const it = inv && inv.items.find((x) => x.id === q.it && !OUT_OF_SCOPE.test(x.list || ''));
  if (!it) return `${back(o ? href({ v: 'obj', id: o.id }) : href({ v: 'trips' }), o ? o.title : 'Выезды')}${emptyHTML('Позиции нет')}`;
  const members = cardOf(o, inv, it);
  const photos = photosOfCard(o, inv, members);
  const ro = !!o.removed || o.state === 'done' || it.own === false;
  const dis = ro ? ' disabled' : '';
  const lead = members[0];
  const comment = rawMark(o, inv, lead).comment;
  const similar = ro ? [] : similarOf(o, inv, members);
  const allOff = members.every((x) => rawMark(o, inv, x).off);
  const facts = (x) => [['Инв. номер', x.inv], ['Модель', x.model], ['Тип имущества', x.kind], ['МОЛ', x.mol], ['Подразделение', x.dept], ['Список', x.list], ['Кол-во', x.qty > 1 ? x.qty : ''],
    ['Балансовая стоимость, сом', Number(x.balance) ? Number(x.balance).toLocaleString('ru-RU') : '']].filter(([, v]) => v);
  const memberHTML = (x) => {
    const st = statusOf(o, inv, x);
    const m = rawMark(o, inv, x);
    const seen = m.earlier || m.state === 'seen';
    return `<div class="ps-gl flat om-member">${members.length > 1 ? `<div class="ps-r"><span class="ps-tx"><b>${esc(x.name)}</b></span>${ro ? '' : `<button type="button" class="iv-ic" data-card-remove="${esc(x.id)}" aria-label="Убрать из карточки" title="Убрать из карточки">${icon('x')}</button>`}</div>` : ''}
      ${facts(x).map(([l, v]) => pairHTML(l, String(v), String(v).length > 24)).join('')}
      ${ro || st.off ? (statusOfRow(st) ? pairHTML('Состояние', statusOfRow(st)[0]) : '') : `<div class="iv-toggle"><span>Нерабочее, на списание${photos.length ? '' : '<small>сначала снимки</small>'}</span><button type="button" class="om-switch" role="switch" data-mk-broken="${esc(x.id)}" aria-pressed="${st.broken}" aria-checked="${st.broken}" aria-label="Нерабочее, на списание"${photos.length ? '' : ' disabled'}></button></div>
        ${photos.length ? '' : `<div class="iv-toggle"><span>Осмотрено ранее</span><button type="button" class="om-switch" role="switch" data-mk-earlier="${esc(x.id)}" aria-pressed="${seen}" aria-checked="${seen}" aria-label="Осмотрено ранее"></button></div>`}`}</div>`;
  };
  const acts = ro ? '' : [
    similar.length ? actRowHTML({ title: `Такие же в описи: ${similar.length}`, attr: 'data-card-similar' }) : '',
    `<a class="ps-r iv-act" href="${href({ v: 'inv', id: o.id, inv: inv.id, to: lead.id })}"><span class="ps-sq" aria-hidden="true">${icon('plus')}</span><span class="ps-tx"><b>Добавить из описи</b></span></a>`,
    `<button type="button" class="ps-r iv-act" data-mk-off aria-pressed="${allOff}"><span class="ps-sq" aria-hidden="true">${icon(allOff ? 'check' : 'x')}</span><span class="ps-tx"><b>${allOff ? 'Списано — снять отметку' : members.length > 1 ? `Списано — все ${members.length}` : 'Списано'}</b></span></button>`,
  ].join('');
  return `${back(href({ v: 'inv', id: o.id, inv: inv.id }), inv.title)}
    <h1 class="ps-big">${esc(lead.name)}</h1>
    <p class="ps-sub">${members.length > 1 ? `Карточка · позиций: ${members.length}` : `Позиция № ${esc(String(it.no))}`}${it.own === false ? ` · осматривает ${esc(it.who)}` : ''}${ro ? ' · только просмотр' : ' · <span class="om-saved" role="status" aria-live="polite">сохраняется сразу</span>'}</p>
    ${instrHint([instrForItem(lead.name), instrForItem(lead.kind || '')].filter(Boolean).slice(0, 1))}
    ${members.map(memberHTML).join('')}
    ${headHTML('Снимки', photos.length || '')}<div class="ps-gl">${photos.length ? `<div class="pp-grid om-grid">${photos.map((p) => `<div class="pp-tile"><a class="pp-open" href="${href({ v: 'file', src: 'inv', id: o.id, inv: inv.id, it: it.id, ph: p.id })}" aria-label="Открыть снимок"><img src="${esc(p.dataUrl)}" alt="Снимок позиции" loading="lazy"></a></div>`).join('')}</div>` : ro ? '<div class="ps-r"><span class="ps-tx"><b>Снимков нет</b></span></div>' : ''}
      ${ro ? '' : `${actRowHTML({ name: 'camera', title: 'Снять', input: '<input type="file" accept="image/*" capture="environment" multiple class="om-file-in" aria-label="Снять" data-mk-shoot>' })}${actRowHTML({ name: 'photo', title: 'Из галереи', input: '<input type="file" accept="image/*" multiple class="om-file-in" aria-label="Из галереи" data-mk-shoot>' })}`}</div>
    ${headHTML('Комментарий')}<div class="ps-gl"><div class="iv-area"><textarea id="om-mk-comment" rows="2" maxlength="300" aria-label="Комментарий" data-mk-comment${dis}>${esc(comment)}</textarea></div></div>
    ${acts ? `${headHTML('Другие действия')}<div class="ps-gl">${acts}</div>` : ''}`;
}

// Осмотр не состоялся: событие регионалу (без повтора того же исхода в тот же день) и последний исход в
// «Результатах осмотра» — как прежний мост приложения (outcome). o — объект или выезд (typeId, ocId).
function outcomeOf(o, reason, note) {
  const person = session.state.person;
  const text = [reason, note].filter(Boolean).join(' — ');
  const today = isoDay();
  const same = (a) => eventsOf({ typeId: o.typeId, ocId: o.ocId }).some((x) => x.kind === 'outcome' && x.assignId === a.id && x.text === text && String(x.at).slice(0, 10) === today);
  myAssignsOn(person, o.typeId, o.ocId).filter((a) => !same(a)).forEach((a) => logEvent('outcome', a, { text }));
  resultsOf(o.typeId, o.ocId).outcome = { reason, note, by: person, at: new Date().toISOString() };
  saveResults();
  changed();
}

// --- исход выезда: закончен, перенос, не состоялся (как в приложении «Осмотр», экран объекта) ---------------
// «Осмотр закончен» при незаполненном обязательном — предупреждение и «неполный» (решение 03.11.2026:
// «Предупредить, «неполный»»); исходы «не состоялся» — перечень приложения (Estate.OUTCOMES; 03.11.2026 «Нужны»);
// перенос — запрос регионалу с датой и причиной из справочника (06.11.2026). Без окон поверх: панели на месте.
const OUTCOMES = ['Не на месте', 'Нет доступа', 'Объект закрыт', 'Другое ТС', 'Другое'];
function missingOf(o) {
  const rows = [...(o.ois || []), ...(o.entity === 'real' ? foundOi(o.typeId, o.ocId).map(foundRow) : [])];
  return rows.map((x) => { const c = oiCtx(o, x.id); const p = c && progressOf(c); return p && p.requiredLeft ? `${oiHead(x).name} — не заполнено: ${p.requiredLeft}` : ''; }).filter(Boolean);
}
// Вопрос перед сдачей — под линией дел, у места нажатия.
function finishAsk(o, ui) {
  if (!ui.asking || o.removed || o.state === 'done') return '';
  const miss = missingOf(o);
  const next = nextWorkday(session.state.person, isoDay());
  // Документы по запросу без ответа — сначала вопрос «Найдены ли?» (23.11.2026): «Прикрепить» — к блоку
  // «Запросить документы», «Документов нет» — строки получают «Нет на месте».
  const docsWait = askOnSite(o).filter(({ x }) => !x.result);
  if (docsWait.length) {
    return `<section class="ps-gl om-ask" role="alert" data-docs-ask><b>Найдены ли документы по запросу?</b>
      <ul>${docsWait.map(({ x }) => `<li>${esc(x.doc || 'Документ')}</li>`).join('')}</ul>
      <p>Не найденные останутся неприкреплёнными — ЦОД увидит отметку «Нет на месте».</p>
      <div class="om-acts"><button type="button" class="btn btn-primary" data-docs-attach>Прикрепить</button>
      <button type="button" class="btn" data-docs-none>Документов нет</button></div></section>`;
  }
  return `<section class="ps-gl om-ask" role="alert"><b>${miss.length ? 'Заполнено не всё обязательное' : 'Сдать осмотр?'}</b>
      ${miss.length ? `<ul>${miss.map((m) => `<li>${esc(m)}</li>`).join('')}</ul><p>Осмотрено частично: выезд целиком перейдёт на ${esc(shortDate(next))} — заполненное сохранится, регионал получит уведомление.</p>` : '<p>Снятое уйдёт в E-state, объект — на проверку ЦОД.</p>'}
      <div class="om-acts"><button type="button" class="btn btn-primary" data-finish="${miss.length ? 'partial' : 'full'}">${miss.length ? `Остаток на ${esc(shortDate(next))}` : 'Сдать'}</button>
      <button type="button" class="btn" data-finish-cancel>${miss.length ? 'Дозаполнить' : 'Отмена'}</button></div>
      ${miss.length ? `<details class="om-more"><summary class="ps-r"><span class="ps-tx"><b>Сдать с причиной</b></span>${CHEV}</summary><form data-hand novalidate>
        <div class="iv-field"><label for="om-hand-r">Причина</label><span class="om-select"><select id="om-hand-r" name="reason">${handReasons().map((x) => `<option>${esc(x)}</option>`).join('')}<option value="">Свой вариант</option></select>${icon('down', 16)}</span></div>
        ${inField('om-hand-own', 'Свой вариант', 'name="own" maxlength="200" placeholder="Свой вариант причины"')}
        <p class="ps-note">Объект уйдёт на проверку с пометкой «неполный» и этой причиной — её увидят регионал и ЦОД.</p>
        <p class="om-warn" data-hand-err hidden>Выберите причину или напишите свою</p>
        <div class="om-acts"><button class="btn btn-primary" type="submit">Сдать с причиной</button></div></form></details>` : ''}</section>`;
}
function finishBlock(o, ui) {
  if (o.removed) return '<p class="ps-note">Назначение снято или передано другому осмотрщику.</p>';
  const r = resultsOf(o.typeId, o.ocId).outcome;
  const last = r && r.reason ? `<p class="om-warn">Осмотр не состоялся: ${esc(r.reason)}${r.note ? ' — ' + esc(r.note) : ''} · ${esc(shortDate(String(r.at).slice(0, 10)))}</p>` : '';
  if (o.state === 'done') return `${last}<p class="ps-note">Осмотр закончен — объект на проверке ЦОД.</p><button type="button" class="btn iv-wide" data-reopen>Вернуть в работу</button>`;
  const next = nextWorkday(session.state.person, isoDay());
  const mv = o.moveReq ? `<p class="ps-note">Перенос запрошен на ${esc(shortDate(o.moveReq.date))}: ${esc(o.moveReq.reason)} — ждёт регионала.</p>` : '';
  const reasons = OUTCOMES.filter((x) => x !== 'Другое ТС' || o.entity === 'vehicle' || (o.ois || []).some((y) => y.kind === 'vehicle'));
  return `${headHTML('Другие действия')}${last}${mv}<details class="ps-gl om-more" id="om-fail"><summary class="ps-r">${tileHTML('alert', 'rose')}<span class="ps-tx"><b>Осмотр не состоялся</b><small>причина и перенос на другой день</small></span>${CHEV}</summary><form data-outcome>
      <fieldset class="om-radios" aria-label="Причина">${reasons.map((x, i) => `<label class="ps-r om-radio"><span class="ps-tx"><b>${esc(x)}</b></span><input type="radio" name="reason" value="${esc(x)}"${i ? '' : ' checked'}></label>`).join('')}</fieldset>
      <div class="iv-field"><label for="om-out-note">Пояснение</label><div class="iv-area"><textarea id="om-out-note" name="note" rows="2" maxlength="300"></textarea></div></div>
      ${o.moveReq ? '' : `${inField('om-move-date', 'Перенести на дату', `name="date" type="date" min="${isoDay()}"`)}
      <p class="ps-note">Необязательно. Перенос на дату подтверждает регионал; без даты выезд сам перейдёт на следующий рабочий день — ${esc(shortDate(next))}.</p>`}
      <div class="om-acts"><button class="btn btn-primary" type="submit">Отправить регионалу</button></div></form></details>`;
}

// --- отчёт дня (как в приложении «Осмотр», EstateDay.kt, ReportBody) -----------------------------------------
// Утро — одометр (необязательно) или «Одометра нет»; вечер — пробег (по дорогам — подставлен, можно поправить),
// выезды дня с исходом «Осмотрен / Частично / Не состоялся» (частично — причина обязательна; не состоялся —
// причина из перечня приложения, уходит исходом выезда), комментарий. Сдать можно не позже 3 рабочих дней
// (kernel/inspections.js, LATE_REPORT_WORKDAYS). Решения 06.11.2026 (пачка А).
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: пробег по дорогам считает сервер (OSRM) по точкам дня; здесь — запрос из браузера.
const routeKmCache = new Map();
const kmText = (km) => (km == null ? '' : String(Math.round(km * 10) / 10).replace('.', ','));
const kmHint = (km) => (km === undefined ? 'Считается маршрут по дорогам…' : km != null ? `По дорогам (OSM): ${kmText(km)} км — можно поправить` : 'Маршрут по дорогам не посчитан — введите вручную');
function dayTripsOf(person, date) {
  return assignmentsOfPerson(person, { live: false }).filter((a) => a.plannedAt === date && a.state !== 'removed')
    .map((a) => ({ assignId: a.id, objectId: `${a.typeId}|${a.ocId}`, typeId: a.typeId, ocId: a.ocId, title: titleOf(loadTask(a.typeId, a.ocId) || {}, a.ocId), state: a.state }));
}
// Поле одометра: число, единица (у машины — выбор, у сданной машины и вечером — подпись по машине) и снимок.
const unitSel = (name, unit, dis) => `<span class="om-unit-sel"><select name="${name}" data-k="unit" aria-label="Единицы одометра"${dis}>${ODO_UNITS.map((u) => `<option${u === (unit || 'км') ? ' selected' : ''}>${u}</option>`).join('')}</select>${icon('down', 14)}</span>`;
function odoField({ id, name = '', k = '', label, value, photo, unit, unitName, unitText, off = false, dis = '' }) {
  return `<div class="om-odo iv-field"${off ? ' hidden' : ''}>
    <label for="${id}">${esc(label)} <span class="iv-req">*</span></label>
    <div class="iv-in"><input id="${id}"${name ? ` name="${name}"` : ''}${k ? ` data-k="${k}"` : ''} inputmode="decimal" placeholder="Показание" value="${esc(value || '')}"${dis}>
      ${unitName !== undefined ? unitSel(unitName, unit, dis) : `<span data-odo-u>${esc(unitText || 'км')}</span>`}</div>
    <div class="iv-shot om-odo-shot">${photo ? `<a class="om-odo-img" href="${esc(photo)}" target="_blank" rel="noopener"><img src="${esc(photo)}" alt="Снимок одометра"></a>` : ''}
      <label class="btn">${icon('camera')}<span>${photo ? 'Переснять' : 'Снять одометр'}</span><input type="file" accept="image/*" capture="environment" class="om-file-in" aria-label="Снимок одометра" data-odo-shot${dis}></label>
      <input type="hidden"${name ? ` name="${name}_ph"` : ''} data-k="${k ? k.replace('Odo', 'Photo') : 'photo'}" value="${esc(photo || '')}"></div>
  </div>`;
}
const segRadio = (label, name, items, dis = '', k = '') => `<div class="iv-field" role="radiogroup" aria-label="${esc(label)}"><label>${esc(label)}</label><div class="insp-segs iv-seg${items.length}">${items.map(([v, l, on, off]) => `<label class="insp-seg"><input type="radio" name="${name}"${k ? ` data-k="${k}"` : ''} value="${v}"${on ? ' checked' : ''}${dis || (off ? ' disabled' : '')}>${l}</label>`).join('')}</div></div>`;
const toggleHTML = (label, attrs) => `<label class="iv-toggle"><span>${esc(label)}</span><input type="checkbox" role="switch" ${attrs}></label>`;
// Пересадка закрывает текущий отрезок дня и открывает следующий (17.11.2026: «Пересадка могла быть с авто на такси,
// с такси на авто»): одометр сданной машины — только если ехал на авто с одометром; дальше — «Авто» (одометр новой
// машины, единица, снимок или «Одометра нет») или «Такси» (причина). Что показывать — решает syncDay по цепочке.
let transferSeq = 0;
function transferHTML(t = {}, i = 0, dis = '') {
  const n = ++transferSeq;
  const taxi = t.mode === 'taxi';
  return `<fieldset class="om-transfer" data-transfer><legend>Пересадка ${i + 1}</legend>
    <div data-end>${odoField({ id: `om-te-${n}`, k: 'endOdo', label: 'Одометр сданной машины', value: t.endOdo, photo: t.endPhoto, dis })}</div>
    ${segRadio('Передвижение дальше', `tm-${n}`, [['car', 'Авто', !taxi], ['taxi', 'Такси', taxi]], dis, 'mode')}
    <div data-leg="car">${odoField({ id: `om-ts-${n}`, k: 'startOdo', label: 'Одометр новой машины', value: t.startOdo, photo: t.startPhoto, unit: t.unit, unitName: `tu-${n}`, off: !!t.noOdometer, dis })}
      ${toggleHTML('Одометра нет', `data-k="noOdo"${t.noOdometer ? ' checked' : ''}${dis}`)}</div>
    <div data-leg="taxi">${inField(`om-tt-${n}`, 'Причина такси', `data-k="taxiReason" maxlength="200" value="${esc(t.taxiReason || '')}"${dis}`, true)}</div>
    <div class="om-acts"><button type="button" class="btn om-danger" data-transfer-del${dis}>Убрать пересадку</button></div></fieldset>`;
}
// Снимок одометра — JPEG до 480 px по большей стороне: в отчёте лежит сам снимок (практика отчётов дня).
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: снимок — файл в хранилище в исходном качестве с временем съёмки.
function shrinkPhoto(file, max = 480) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.width * k));
      c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.8));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Снимок не читается')); };
    img.src = url;
  });
}
// Цепочка дня в форме: от утреннего отрезка через пересадки к вечеру. Одометр сданной машины и вечерний — только
// у авто с одометром, с единицей этой машины; у пересадки — поля выбранного передвижения; пробег по маршруту —
// если у какого-то авто нет одометра или авто за день не было. Возвращает отрезки формы для проверки при сдаче.
function syncDay(form) {
  const box = form.querySelector('[data-day-legs]');
  if (!box) return null;
  let cur = { mode: box.dataset.first, no: !!box.dataset.firstNo, unit: box.dataset.firstUnit || 'км' };
  const legs = [cur];
  form.querySelectorAll('[data-transfer]').forEach((fs, i) => {
    fs.querySelector(':scope > legend').textContent = `Пересадка ${i + 1}`;
    const end = fs.querySelector('[data-end]');
    end.hidden = !(cur.mode === 'car' && !cur.no);
    end.querySelector('[data-odo-u]').textContent = cur.unit;
    const mode = (fs.querySelector('[data-k=mode]:checked') || {}).value || 'car';
    fs.querySelectorAll('[data-leg]').forEach((d) => { d.hidden = d.dataset.leg !== mode; });
    const no = fs.querySelector('[data-k=noOdo]').checked;
    fs.querySelector('[data-leg=car] > .om-odo').hidden = no;
    cur = { mode, no, unit: fs.querySelector('select[data-k=unit]').value, fs };
    legs.push(cur);
  });
  const endDay = form.querySelector('[data-end-day]');
  endDay.hidden = !(cur.mode === 'car' && !cur.no);
  endDay.querySelector('[data-odo-u]').textContent = cur.unit;
  const cars = legs.filter((l) => l.mode === 'car');
  form.querySelector('[data-km-route]').hidden = cars.length > 0 && !cars.some((l) => l.no);
  return legs;
}

function viewReport(q, rerender, unread) {
  const person = session.state.person;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(q.date || '') ? q.date : isoDay();
  const morning = reportOf(person, date, 'morning');
  const evening = reportOf(person, date, 'evening');
  const late = date < isoDay() ? lateWorkdays(person, date) : 0;
  const open = !!(morning && evening) || late <= LATE_REPORT_WORKDAYS;
  const trips = dayTripsOf(person, date);
  // Пробег по дорогам — фоном; пришёл — экран перерисуется.
  if (!routeKmCache.has(person + '|' + date)) {
    routeKmCache.set(person + '|' + date, undefined);
    const pts = dayPoints(person, date);
    const done = (km) => { routeKmCache.set(person + '|' + date, km); rerender(km); };
    (pts ? osrmKm(pts) : Promise.resolve(null)).then(done, () => done(null));
  }
  const routeKm = routeKmCache.get(person + '|' + date);
  const routeText = kmText(routeKm);
  const ev = evening || {};
  const m = morning || {};
  const taxi = m.mode === 'taxi';
  const tot = legsTotals(dayLegs(morning, evening));
  const odoKm = evening && tot.by === 'odometer' ? tot.km : null;
  const done = new Set(ev.done || []);
  const partial = new Map((ev.partial || []).map((p) => [p.assignId, p.reason]));
  const resOf = (t) => (done.has(t.assignId) ? 'done' : partial.has(t.assignId) ? 'partial' : !evening && t.state === 'done' ? 'done' : '');
  const dis = open ? '' : ' disabled';
  const clock = (iso) => (iso ? String(new Date(iso).toTimeString()).slice(0, 5) : '');
  const d = new Date(date + 'T00:00:00');
  const prev = new Date(d); prev.setDate(d.getDate() - 1);
  const next = new Date(d); next.setDate(d.getDate() + 1);
  const to = (x) => href({ v: 'report', date: isoDay(x) });
  const state = evening ? ['сдан', 'green'] : morning ? ['день начат', 'blue'] : ['день не начат', 'slate'];
  return `${listTop('Отчёт дня', 'report', unread)}<section class="iv-page iv-report">
    ${dayNav(`${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`, to(prev), date < isoDay() ? to(next) : '', 'день')}
    <div class="iv-report-state"><span class="chip chip-${state[1]}"><i></i><span class="chip-txt">${state[0]}</span></span></div>
    ${open ? '' : '<p class="om-warn">Срок сдачи отчёта за этот день прошёл</p>'}
    ${workdayOf(person, date).ok ? '' : '<p class="ps-note">Нерабочий день</p>'}
    <form data-morning novalidate>${headHTML('Утро')}<div class="ps-gl">
      ${morning ? `<div class="ps-r"><span class="ps-tx"><b class="iv-green">День начат в ${esc(clock(morning.at))}</b></span></div>` : ''}
      ${segRadio('Передвижение', 'mode', [['car', 'Авто', !taxi], ['taxi', 'Такси', taxi]], dis)}
      <div data-mode="car"${taxi ? ' hidden' : ''}>
        ${odoField({ id: 'om-odo', name: 'odometer', label: 'Одометр', value: m.odometer, photo: m.photo, unit: m.unit, unitName: 'unit', off: !!m.noOdometer, dis })}
        ${toggleHTML('Одометра нет', `name="noOdometer"${m.noOdometer ? ' checked' : ''}${dis}`)}</div>
      <div data-mode="taxi"${taxi ? '' : ' hidden'}>${inField('om-taxi', 'Причина такси', `name="taxiReason" maxlength="200" value="${esc(m.taxiReason || '')}"${dis}`, true)}</div></div>
      <p class="om-warn" data-rep-err role="alert" hidden></p>
      <button class="btn btn-primary iv-wide" type="submit"${dis}>${morning ? 'Обновить' : 'Начать день'}</button></form>
    <form data-evening novalidate>${headHTML('Вечер')}<div class="ps-gl">
      ${evening ? `<div class="ps-r"><span class="ps-tx"><b class="iv-green">Отчёт сдан в ${esc(clock(evening.at))}</b></span></div>` : ''}
      ${morning ? `<div data-day-legs data-first="${taxi ? 'taxi' : 'car'}" data-first-no="${m.noOdometer ? '1' : ''}" data-first-unit="${esc(m.unit || 'км')}">
        ${pairHTML('Начало дня', taxi ? `такси${m.taxiReason ? ' — ' + m.taxiReason : ''}` : m.noOdometer ? 'авто, одометра нет' : `авто, ${m.odometer || '—'} ${m.unit || 'км'}`)}
        <div data-transfers>${(ev.transfers || []).map((x, i) => transferHTML(x, i, dis)).join('')}</div>
        <div class="om-acts"><button type="button" class="btn" data-transfer-add${dis}>${icon('plus')}Добавить пересадку</button></div>
        <div data-end-day>${odoField({ id: 'om-odo-e', name: 'odometer', label: 'Одометр вечером', value: ev.odometer, photo: ev.photo, dis })}</div>
        ${odoKm !== null ? pairHTML('Пробег по одометру', `${kmText(odoKm)} км`) : ''}</div>` : '<div class="ps-r"><span class="ps-tx"><b>Сначала — утренний отчёт</b><small>с него начинается день</small></span></div>'}
      <div class="iv-field" data-km-route><label for="om-km">Пробег по маршруту</label><div class="iv-in"><input id="om-km" name="km" inputmode="decimal" value="${esc(ev.km || routeText)}" aria-describedby="om-km-h"${dis}><span>км</span></div><small class="om-hint" id="om-km-h">${esc(kmHint(routeKm))}</small></div>
      <input type="hidden" name="route" value="${esc(routeText)}"></div>
      ${headHTML('Выезды дня', trips.length || '')}<div class="ps-gl">${trips.length ? trips.map((t) => {
    const r = resOf(t);
    return `<fieldset class="om-trip" data-trip="${esc(t.assignId)}"><legend>${esc(t.title || 'Объект')}</legend>
        <div class="insp-segs iv-seg3">${[['done', 'Осмотрен'], ['partial', 'Частично'], ['failed', 'Нет']].map(([k, l]) => `<label class="insp-seg"><input type="radio" name="r_${esc(t.assignId)}" value="${k}"${r === k ? ' checked' : ''}${dis || (k === 'done' && t.state !== 'done' ? ' disabled' : '')}>${l}</label>`).join('')}</div>
        <div class="om-trip-partial iv-field"><label for="om-pr-${esc(t.assignId)}">Причина <span class="iv-req">*</span></label>
          <div class="iv-area"><textarea id="om-pr-${esc(t.assignId)}" name="p_${esc(t.assignId)}" rows="2"${dis}>${esc(partial.get(t.assignId) || '')}</textarea></div></div>
        <div class="om-trip-failed">${OUTCOMES.map((o) => `<label class="ps-r om-radio"><span class="ps-tx"><b>${esc(o)}</b></span><input type="radio" name="f_${esc(t.assignId)}" value="${esc(o)}"${dis}></label>`).join('')}</div>
        <p class="om-warn om-trip-err" hidden>Укажите причину</p></fieldset>`;
  }).join('') : '<div class="ps-r"><span class="ps-tx"><b>Выездов на этот день нет</b></span></div>'}</div>
      ${headHTML('Комментарий')}<div class="ps-gl"><div class="iv-area"><textarea id="om-day-note" name="note" rows="2" aria-label="Комментарий к дню"${dis}>${esc(ev.note || '')}</textarea></div></div>
      <p class="om-warn" data-rep-err role="alert" hidden></p>
      <button class="btn btn-primary iv-wide" type="submit"${morning ? dis : ' disabled'}>${evening ? 'Обновить отчёт' : 'Сдать вечерний отчёт'}</button></form></section>`;
}

// --- запросы документов из Кадастра (как в приложении «Осмотр», EstateCadastre.kt; решения 06.11.2026, пачка Б) ---
// Строка: что просят, по какому объекту, ЕНИ, учреждение; ответ — «Получен» (скан или PDF), «Нет», «Отказ»;
// после разбора ЦОД — принят, возвращён или отклонён с причиной; ответ можно поправить.
function cadRows(person) {
  const state = (x) => (x.review ? x.review.state : x.file && x.file.docId ? 'accepted' : x.result ? 'wait' : '');
  // Запрос «Документы на месте» на объект, разделённый по ОИ, — у всех его осмотрщиков (kernel cadOfPerson, 04.12.2026).
  return allCadRequests().filter((r) => cadOfPerson(r, person)).map((r) => ({
    id: r.id, no: r.no, kind: cadKindLabel(r.kind), due: r.due || '', note: r.note || '', closed: !!r.closedAt,
    // Филиал — выбранный регионалом.
    branch: r.kind === 'cadastre' ? cadBranch(r.branch) : null,
    rows: r.rows.map((x) => {
      const rec = x.typeId && x.ocId ? loadTask(x.typeId, x.ocId) : null;
      return { id: x.id, doc: x.doc || '', title: rec ? titleOf(rec, x.ocId) : '', eni: fmtEni(x.eni) || x.eni || '', inst: x.inst || '',
        result: x.result || '', resultLabel: x.result ? cadResultLabel(x.result) : 'Ждёт', answer: x.answer || '', scanDate: x.scanDate || '',
        file: x.file ? x.file.name || '' : '', fileObj: x.file ? { name: x.file.name || '', ...(x.file.attached || {}) } : null, locked: cadFileAccepted(x), review: state(x) };
    }),
  }));
}
// --- прикреплённые файлы: карточка (миниатюра, имя, вид, размер; «Открыть», «Открепить») и просмотр ----------
// Пользователь 17.11.2026: «нужна возможность открепить прикрепленный скан… Ну и так же открыть его просмотр.
// Оформляем красиво». Открепление — с подтверждением в строке, без окна поверх экрана.
const isPdfFile = (f) => !!f && (/pdf/i.test(f.mime || '') || f.kind === 'pdf' || /\.pdf$/i.test(f.name || ''));
const fileSize = (n) => (!n ? '' : n < 1024 * 1024 ? Math.max(1, Math.round(n / 1024)) + ' КБ' : (n / 1024 / 1024).toFixed(1).replace('.', ',') + ' МБ');
const fileMeta = (f) => [isPdfFile(f) ? 'PDF' : 'Снимок', f.pageCount > 1 ? f.pageCount + ' стр.' : '', fileSize(f.size)].filter(Boolean).join(' · ');
// f — { name, mime, kind, dataUrl, size, pageCount }; open — адрес просмотра; detach — { key, attr, ask, text, label } или null.
function fileCard(f, open, detach = null, note = '') {
  const prev = isPdfFile(f) || !f.dataUrl ? `<span class="doc-ic big" data-f="${isPdfFile(f) ? 'pdf' : 'img'}" aria-hidden="true"><i></i><b>${isPdfFile(f) ? 'PDF' : 'JPG'}</b></span>` : `<img src="${esc(f.dataUrl)}" alt="" loading="lazy">`;
  const asking = detach && detach.ask;
  return `<div class="ps-r om-file"><a class="om-file-prev" href="${open}" aria-label="Открыть: ${esc(f.name || 'файл')}">${prev}</a>
    <a class="ps-tx" href="${open}"><b>${esc(f.name || 'Файл')}</b><small>${esc(fileMeta(f))}</small>${note ? `<small class="iv-green">${esc(note)}</small>` : ''}</a>
    ${detach && !asking ? `<button type="button" class="iv-ic" data-detach-ask="${esc(detach.key)}" aria-label="${esc(detach.label || 'Открепить')}">${icon('trash')}</button>` : ''}</div>
    ${asking ? askLine(detach) : ''}`;
}
const askLine = (d) => `<div class="om-askline" role="group" aria-label="Подтверждение"><p>${esc(d.text)}</p><div class="om-acts"><button type="button" class="btn om-danger" ${d.attr}>${esc(d.label || 'Открепить')}</button><button type="button" class="btn" data-detach-ask="">Отмена</button></div></div>`;
// Просмотр файла во всю страницу: снимок — картинкой, PDF — встроенным просмотрщиком браузера.
function viewFile(all, q, ui) {
  let f = null;
  let backTo = href({ v: 'today' });
  let backLabel = 'Назад';
  let detach = null;
  if (q.src === 'cad') {
    const r = cadRows(session.state.person).find((x) => x.id === q.r);
    const x = r && r.rows.find((y) => y.id === q.row);
    backTo = href({ v: 'cad', r: q.r });
    backLabel = r ? `Запрос № ${r.no}` : 'Запросы документов';
    if (x && x.fileObj) {
      f = x.fileObj;
      if (!x.locked && !r.closed) detach = { key: 'view', ask: ui.detachAsk === 'view', attr: `data-cad-detach="${esc(q.r)}|${esc(q.row)}"`, text: 'Открепить скан? Ответ «Получен» снимется, строка снова будет ждать ответа.' };
    }
  } else if (q.src === 'inv') {
    const o = all.find((x) => x.id === q.id);
    const inv = o && inventoryOf(session.state.person, o.id, q.inv);
    const it = inv && inv.items.find((x) => x.id === q.it);
    backTo = href({ v: 'item', id: q.id, inv: q.inv, it: q.it });
    backLabel = it ? it.name : 'Позиция описи';
    const ph = it && photosOfCard(o, inv, cardOf(o, inv, it)).find((x) => x.id === q.ph);
    if (ph) {
      f = { name: ph.name || 'Снимок позиции', mime: 'image/*', dataUrl: ph.dataUrl, size: ph.size };
      if (o.state !== 'done' && it.own !== false) detach = { key: 'view', ask: ui.detachAsk === 'view', label: 'Удалить снимок', attr: `data-inv-ph-del="${esc(ph.id)}"`, text: 'Удалить снимок позиции?' };
    }
  }
  if (!f || !f.dataUrl) return `${back(backTo, backLabel)}${emptyHTML('Файла нет — он откреплён или удалён')}`;
  return `${back(backTo, backLabel)}
    <h1 class="ps-big">${esc(f.name || 'Файл')}</h1><p class="ps-sub">${esc(fileMeta(f))}</p>
    ${isPdfFile(f) ? `<iframe class="om-docview" src="${esc(f.dataUrl)}" title="${esc(f.name || 'PDF')}"></iframe>` : `<img class="om-docimg" src="${esc(f.dataUrl)}" alt="${esc(f.name || 'Снимок')}">`}
    <div class="ps-gl"><a class="ps-r iv-act" href="${esc(f.dataUrl)}" download="${esc(f.name || 'файл')}"><span class="ps-sq" aria-hidden="true">${icon('doc')}</span><span class="ps-tx"><b>Скачать</b></span></a>
      ${detach ? (detach.ask ? askLine(detach) : rowHTML({ tile: tileHTML('trash', 'rose'), title: detach.label || 'Открепить', attr: 'data-detach-ask="view"' })) : ''}</div>`;
}

// Ждёт осмотрщика: без ответа или возвращён ЦОД.
const cadWaits = (x) => !x.result || x.review === 'returned';
const waitingCad = (person) => cadRows(person).filter((r) => !r.closed).flatMap((r) => r.rows).filter(cadWaits).length;

function branchCard(b) {
  const u = routeHref(b);
  return `${headHTML('Филиал Кадастра')}<div class="ps-gl" aria-label="Филиал Кадастра"><div class="ps-r"><span class="ps-tx"><b>${esc(b.name)}</b><small>${esc(b.address)}</small></span></div>
    ${contactLine({ name: b.person, phone: b.phone })}
    ${u ? `<a class="ps-r pc-route" href="${esc(u)}"${u.startsWith('http') ? ' target="_blank" rel="noopener"' : ''}><span class="ps-tx"><b>Маршрут</b></span>${CHEV}</a>` : ''}</div>`;
}

// Запросы бывают по 100–200 документов (пользователь 16.11.2026: «Бывает и по 100-200 доков за раз»):
// список запросов — сводкой; в запросе — поиск, отбор по состоянию, строки в одну линию; форма ответа —
// только у раскрытой строки; после ответа раскрывается следующая ждущая.
const CAD_RESULTS = [['got', 'Получен'], ['none', 'Нет'], ['refused', 'Отказ']];
const CAD_FILTERS = [['', 'Ждут ответа', cadWaits], ['done', 'Отвечено', (x) => x.result && x.review !== 'returned'], ['returned', 'Возвращены', (x) => x.review === 'returned'], ['all', 'Все', () => true]];
const CAD_LIMIT = 60;
const CAD_REVIEW = { accepted: ['Принят ЦОД', 'green'], returned: ['Возвращён', 'amber'], rejected: ['Отклонён', 'rose'], wait: ['На разборе ЦОД', 'blue'] };
const lc = (v) => String(v || '').toLowerCase().replace(/ё/g, 'е');
function cadState(x) {
  if (!x.result) return ['Ждёт ответа', 'blue'];
  const [rw, tone] = CAD_REVIEW[x.review] || ['', 'blue'];
  return [x.review === 'wait' ? `${x.resultLabel} · на разборе ЦОД` : rw, tone];
}
function viewCad(q, openRow, detachAsk = '', unread = 0) {
  const list = cadRows(session.state.person);
  const r = q.r && list.find((x) => x.id === q.r);
  if (r) return viewCadOne(r, q, openRow, detachAsk);
  const shown = list.filter((x) => (q.s === 'closed' ? x.closed : !x.closed));
  return `${listTop('Запросы документов', 'cad', unread)}<section class="iv-page iv-requests">
    <p class="ps-sub">запросы ЦОД по карточкам ваших выездов</p>
    ${segsHTML([['', 'Открытые', list.filter((x) => !x.closed).length], ['closed', 'Закрытые', list.filter((x) => x.closed).length]].map(([k, l, n]) => [k, l, href({ v: 'cad', s: k }), n]), q.s || '', 'Запросы документов')}
    ${shown.length ? `<div class="ps-gl">${shown.map((x) => {
    const wait = x.rows.filter(cadWaits).length;
    const done = x.rows.filter((y) => y.result).length;
    return rowHTML({ tile: tileHTML('doc', 'violet'), title: `№ ${x.no} · ${x.kind}`, subs: [[x.branch ? x.branch.name : '', x.due ? 'срок ' + shortDate(x.due) : '', `ответ ${done} из ${x.rows.length}`].filter(Boolean).join(' · ')], value: wait || '', tone: 'violet', href: href({ v: 'cad', r: x.id }), data: `data-req="${esc(x.id)}"` });
  }).join('')}</div>` : emptyHTML(q.s === 'closed' ? 'Закрытых запросов нет' : 'Открытых запросов нет')}</section>`;
}
function viewCadOne(r, q, openRow, detachAsk = '') {
  const f = CAD_FILTERS.find(([k]) => k === (q.f || '')) || CAD_FILTERS[0];
  const needle = lc(q.q);
  const hit = (x) => !needle || lc(`${x.doc} ${x.title} ${x.eni} ${x.eni.replace(/\D/g, '')} ${x.inst}`).includes(needle);
  const rows = r.rows.filter((x) => f[2](x) && hit(x));
  const done = r.rows.filter((x) => x.result).length;
  const nextWait = (id) => { const i = rows.findIndex((x) => x.id === id); return (rows.slice(i + 1).find(cadWaits) || {}).id || ''; };
  const line = (x) => {
    const open = x.id === openRow && !r.closed;
    const [st, tone] = cadState(x);
    return `<div class="om-cadline${open ? ' open' : ''}" data-row="${esc(x.id)}">
      <button type="button" class="ps-r" data-cad-open="${esc(x.id)}" aria-expanded="${open}"${r.closed ? ' disabled' : ''}>${tileHTML('doc', tone)}
        <span class="ps-tx"><b>${esc(x.doc || 'Документ')}</b><small>${esc([x.eni, x.title].filter(Boolean).join(' · '))}</small><small class="iv-${tone}">${esc(st)}${x.fileObj ? ' · есть скан' : ''}</small></span><span class="ps-ch om-turn" aria-hidden="true">›</span></button>
      ${open ? `<form class="om-cadrow" data-cad="${esc(r.id)}" data-row="${esc(x.id)}" data-next="${esc(nextWait(x.id))}" data-has-file="${x.fileObj ? 1 : 0}">
        ${x.inst ? pairHTML('Учреждение', x.inst, true) : ''}
        ${x.fileObj ? fileCard(x.fileObj, href({ v: 'file', src: 'cad', r: r.id, row: x.id }),
    x.locked ? null : { key: x.id, ask: detachAsk === x.id, attr: `data-cad-detach="${esc(r.id)}|${esc(x.id)}"`, text: 'Открепить скан? Ответ «Получен» снимется, строка снова будет ждать ответа.' },
    x.locked ? 'Принят ЦОД — документ объекта' : '') : ''}
        ${segRadio('Ответ', 'result', CAD_RESULTS.map(([k, l]) => [k, l, x.result === k]))}
        <div class="om-cad-got">${x.locked ? '' : `<div class="om-cad-pick" hidden></div>${actRowHTML({ name: 'camera', title: x.fileObj ? 'Заменить скан' : 'Скан или PDF', input: '<input type="file" name="file" accept="image/*,application/pdf" capture="environment" class="om-file-in" aria-label="Скан или PDF" data-cad-file>' })}`}
          ${inField('om-cd-' + esc(x.id), 'Дата документа', `type="date" name="scanDate" value="${esc(x.scanDate)}"`)}</div>
        <div class="iv-field"><label for="om-ca-${esc(x.id)}">Пояснение</label><div class="iv-area"><textarea id="om-ca-${esc(x.id)}" name="answer" rows="2" maxlength="300">${esc(x.answer)}</textarea></div></div>
        <p class="om-warn" data-cad-err role="alert" hidden></p>
        <div class="om-acts"><button class="btn btn-primary" type="submit">Отправить ответ</button></div>
      </form>` : ''}
    </div>`;
  };
  return `${back(href({ v: 'cad', s: r.closed ? 'closed' : '' }), 'Запросы документов')}
    <h1 class="ps-big">Запрос № ${esc(String(r.no))}</h1><p class="ps-sub">${esc(r.kind)}${r.due ? ' · срок ' + esc(shortDate(r.due)) : ''}${r.closed ? ' · закрыт' : ''}</p>
    <div class="iv-prog">${ringHTML(done, r.rows.length, done === r.rows.length ? 'green' : 'blue')}<span>Ответ ${done} из ${r.rows.length}</span></div>
    ${r.note ? `<div class="ps-gl">${pairHTML('Комментарий регионала', r.note, true)}</div>` : ''}
    ${r.branch ? branchCard(r.branch) : ''}
    ${headHTML('Документы', r.rows.length)}
    <label class="mlx-search om-find">${icon('search', 17)}<input id="om-cad-q" data-invq type="search" value="${esc(q.q || '')}" placeholder="Документ, объект, ЕНИ" aria-label="Поиск по запросу: документ, объект, ЕНИ, учреждение"></label>
    ${segsHTML(CAD_FILTERS.map(([k, l, test]) => [k, l, href({ ...q, f: k }), r.rows.filter((x) => test(x) && hit(x)).length]), q.f || '', 'Состояние строк', 'om-line')}
    ${rows.length ? `<div class="ps-gl">${rows.slice(0, CAD_LIMIT).map(line).join('')}</div>${rows.length > CAD_LIMIT ? `<p class="ps-note">Показано ${CAD_LIMIT} из ${rows.length} — уточните поиск</p>` : ''}`
    : emptyHTML(needle ? 'Ничего не найдено' : f[0] === '' ? 'Все строки отвечены' : 'Строк нет')}`;
}

// Вкладки ОИ — «Сведения» (разделы осмотра) и «Фото», как у литеры на стенде.


// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: снимки — в памяти вкладки и хранилище браузера (kernel/inspectionResults.js);
// на сервере — загрузка с очередью и повтором при плохой связи.
// Куда снимаем: ОИ и категория — в адресе (&oi, &cat); у объекта с несколькими ОИ выбор — в той же панели.
function photoState(o, q, own = null) {
  const items = own ? [own] : [...(o.ois || []).map((x) => x.id), ...compOi(o).map((f) => f.id)].map((id) => oiCtx(o, id)).filter(Boolean);
  const cur = items.find((x) => x.row.id === q.oi) || items[0];
  if (!cur) return { items, can: false, input: () => '', dock: () => '' };
  const cats = photoCatsOf(cur.oi);
  const cat = cats.includes(q.cat) ? q.cat : cats[0];
  const input = (extra = '') => `<input type="file" accept="image/*" ${extra} multiple class="om-file-in" aria-label="${extra ? 'Снять' : 'Из галереи'}: ${esc(cat)}" data-shoot="${esc(cat)}" data-shoot-oi="${esc(cur.row.id)}">`;
  const mine = shotsOf(o, cur);
  const h = oiHead(cur.row);
  const dock = (to) => (cur.ro ? '' : `<div class="pc-dock pp-dock pp-dock-c om-shoot"><div class="pp-con"><div class="pp-con-top">
      ${mine.length ? `<a class="pp-last" href="${href({ v: 'ph', id: o.id, oi: cur.row.id, ph: mine[mine.length - 1].id })}" aria-label="Последний снимок"><img src="${esc(mine[mine.length - 1].dataUrl)}" alt=""><b>${mine.length}</b></a>` : ''}
      <span class="pp-to"><b data-item-color="${h.letter ? /data-item-color="([^"]+)"/.exec(h.sq)[1] : 'other'}">${h.letter ? esc(h.letter) : '⌂'}</b><span class="pp-destination"><small>Съёмка${items.length > 1 ? icon('down', 10) : ''}</small><strong>${esc(h.name)}</strong></span>
        ${items.length > 1 ? `<select data-shoot-to aria-label="Куда снимаем">${items.map((x) => `<option value="${esc(to({ oi: x.row.id, cat: '' }))}"${x === cur ? ' selected' : ''}>${esc(oiName(x.row))}</option>`).join('')}</select>` : ''}</span>
      <label class="pp-pick" title="Из галереи">${icon('photo', 22)}${input()}</label></div>
    <div class="pp-cats" role="radiogroup" aria-label="Категория">${cats.map((c) => { const n = mine.filter((p) => p.cat === c).length; return `<a role="radio" class="pp-cat${c === cat ? ' on' : ''}" aria-checked="${c === cat}" href="${to({ oi: cur.row.id, cat: c })}">${esc(c)}<em${n ? '' : ' class="zero"'}>${n}</em></a>`; }).join('')}</div></div></div>`);
  return { items, can: !cur.ro, input, dock };
}
const shotsOf = (o, ctx) => (resultsOf(o.typeId, o.ocId).photos || []).filter((p) => p.oiId === ctx.row.id && !p.deleted && p.dataUrl).filter(minePhoto(o, ctx.row.id));
function photoGrid(o, items) {
  const secs = items.map((ctx) => {
    const list = shotsOf(o, ctx);
    if (!list.length) return '';
    const h = oiHead(ctx.row);
    return `<section class="pp-sec"><h3 class="pp-sec-h pp-sec-hb"><i class="pp-sec-lb" data-item-color="${/data-item-color="([^"]+)"/.exec(h.sq)[1]}">${h.letter ? esc(h.letter) : '⌂'}</i><b>${esc(h.name)}</b><span>${list.length}</span></h3><div class="pp-grid" role="list">${list.map((p) => `<div class="pp-tile" role="listitem" data-state="sent"><a class="pp-open" href="${href({ v: 'ph', id: o.id, oi: ctx.row.id, ph: p.id })}" aria-label="${esc(h.name)} · ${esc(p.cat)}"><img alt="" loading="lazy" src="${esc(p.dataUrl)}"></a><span class="pp-cap">${esc(p.cat)}</span></div>`).join('')}</div></section>`;
  }).join('');
  return secs ? `<section class="pp" data-pp-view="grid"><div class="pp-body">${secs}</div></section>` : emptyHTML('Снимков пока нет', '<small>выберите категорию внизу и нажмите на камеру</small>');
}

// Снимок во всю страницу: категория (перенос — требование ТЗ), удаление.
function viewPhoto(o, q) {
  const ctx = o && oiCtx(o, q.oi);
  const p = ctx && (resultsOf(o.typeId, o.ocId).photos || []).find((x) => x.id === q.ph);
  const to = !ctx ? href({ v: 'trips' }) : ctx.row.car ? href({ v: 'car', id: o.id, car: ctx.row.id, tab: 'photo' }) : href({ v: 'oi', id: o.id, oi: ctx.row.id, tab: 'photo' });
  if (!p) return `${back(to, 'Фото')}${emptyHTML('Снимка нет')}`;
  const cats = photoCatsOf(ctx.oi);
  const opts = cats.includes(p.cat) ? cats : [p.cat, ...cats];
  return `${back(to, 'Фото')}<h1 class="ps-big">${esc(p.cat)}</h1><p class="ps-sub">${esc(oiName(ctx.row))}</p>
    <img class="om-docimg" src="${esc(p.dataUrl)}" alt="${esc(p.cat)}">
    <div class="ps-gl"><div class="ps-r om-pick"><label class="ps-l" for="om-ph-cat">Категория</label><span class="ps-v">${esc(p.cat)}</span>${CHEV}
        <select id="om-ph-cat" data-ph-cat="${esc(p.id)}"${ctx.ro ? ' disabled' : ''}>${opts.map((c) => `<option${c === p.cat ? ' selected' : ''}>${esc(c)}</option>`).join('')}</select></div>
      ${pairHTML('Снято', new Date(p.at).toLocaleString('ru-RU', { dateStyle: 'short', timeStyle: 'short' }))}${p.place ? pairHTML('Место съёмки', 'есть') : ''}
      ${ctx.ro ? '' : rowHTML({ tile: tileHTML('trash', 'rose'), title: 'Удалить снимок', attr: `data-ph-del="${esc(p.id)}"` })}</div>`;
}

const fid = (key) => 'om-f-' + String(key).replace(/[^\w-]/g, '_');
const hintHTML = (f) => `<small class="om-hint" id="${fid(f.key)}-h">${esc(f.hint || '')}</small>`;
// Поле осмотра: выбор из списка — строкой «подпись — значение», отметки — плашками, текст — полем под подписью.
function fieldHTML(f, ctx) {
  const key = f.path || f.key;
  const v = getValue(ctx.values, key);
  const id = fid(f.key);
  const dis = ctx.ro ? ' disabled' : '';
  const req = f.req && f.req(ctx.values) ? ' <span class="iv-req" title="Обязательное поле">*</span>' : '';
  if (f.opts && f.multi) {
    const set = new Set(Array.isArray(v) ? v : v ? String(v).split(/,\s*/) : []);
    return `<div class="iv-field"><label id="${id}-l">${esc(f.label)}${req}</label>
      <div class="iv-chips" role="group" aria-labelledby="${id}-l" aria-describedby="${id}-h">${f.opts.map((x) => `<button type="button" class="dc-chip" data-ms="${esc(key)}" data-opt="${esc(x)}" aria-pressed="${set.has(x)}"${dis}>${esc(x)}</button>`).join('')}</div>${hintHTML(f)}</div>`;
  }
  const attrs = `id="${id}" data-f="${esc(key)}" aria-describedby="${id}-h"${dis}${f.max ? ` maxlength="${f.max}"` : ''}${f.placeholder ? ` placeholder="${esc(f.placeholder)}"` : ''}`;
  if (f.opts) {
    const opts = v && !f.opts.includes(v) ? [v, ...f.opts] : f.opts;
    return `<div class="ps-r om-pick"><label class="ps-l" for="${id}">${esc(f.label)}${req}${hintHTML(f)}</label><span class="ps-v${v ? '' : ' w'}">${esc(v || 'не указано')}</span>
      <select ${attrs}><option value="">не указано</option>${opts.map((x) => `<option${x === v ? ' selected' : ''}>${esc(x)}</option>`).join('')}</select></div>`;
  }
  const num = f.num ? ` inputmode="${f.int ? 'numeric' : 'decimal'}"` : '';
  const ctl = f.long ? `<textarea rows="${f.rows || 3}" ${attrs}${f.bare ? ` aria-label="${esc(f.label)}"` : ''}>${esc(v || '')}</textarea>`
    : `<input type="text"${num} value="${esc(v == null ? '' : v)}" ${attrs}>${f.unit ? `<span>${esc(f.unit)}</span>` : ''}`;
  if (f.bare) return `<div class="iv-area">${ctl}</div>${f.hint ? hintHTML(f) : ''}`;
  return `<div class="iv-field">${`<label for="${id}">${esc(f.label)}${req}</label>`}<div class="${f.long ? 'iv-area' : 'iv-in'}">${ctl}</div>${hintHTML(f)}</div>`;
}

// Фото фасада с прошлого осмотра — по ОИ, последнее (согласовано 16.11.2026).
function facadeOf(o) {
  const out = {};
  ((resultsOf(o.typeId, o.ocId) || {}).photos || []).filter((p) => p.dataUrl && /фасад/i.test(p.cat || '') && !p.deleted)
    .forEach((p) => { if (!out[p.oiId] || String(p.at) > String(out[p.oiId].at)) out[p.oiId] = p; });
  return out;
}

function docsBlock(o) {
  if (!o.docs.length) return `${headHTML('Документы для выезда')}${emptyHTML('Документов нет')}`;
  const groups = new Map();
  o.docs.forEach((d) => { const k = d.owner || 'Объект оценки'; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(d); });
  return [...groups].map(([owner, list]) => `${headHTML(owner, list.length)}<ul class="pc-rows pc-docs">${list.map((d) => {
    const pdf = /pdf/i.test(`${(d.file || {}).mime || ''} ${d.name || ''}`);
    const inner = `<span class="pc-thumb pc-thumb-doc"><span class="doc-ic big" data-f="${pdf ? 'pdf' : 'img'}" aria-hidden="true"><i></i><b>${pdf ? 'PDF' : 'JPG'}</b></span></span><span class="pc-row-main"><b>${esc(d.type || d.name)}</b><span>${esc(d.file ? (d.type ? d.name : '') : 'файла нет')}</span></span>`;
    return `<li>${d.file ? `<a class="pc-row" href="${href({ v: 'doc', id: o.id, doc: d.id })}">${inner}<span class="pc-chev" aria-hidden="true"></span></a>` : `<div class="pc-row om-off">${inner}</div>`}</li>`;
  }).join('')}</ul>`).join('');
}

// Документ — во всю страницу, без окна поверх (правило «без модальных окон»).
function viewDoc(o, q) {
  let doc = null;
  try { const { rec } = findObject(session.state.person, q.id); doc = docsOf(rec).find((d) => d.id === q.doc) || null; } catch { doc = null; }
  const f = doc && doc.doc.file;
  const name = doc ? doc.doc.type || doc.doc.name || (f && f.name) || 'Документ' : 'Документ';
  const isPdf = f && (/pdf/i.test(f.mime || '') || /\.pdf$/i.test(f.name || '') || /^data:application\/pdf/.test(f.dataUrl || ''));
  return `${back(href({ v: 'obj', id: q.id, tab: 'docs' }), o ? o.title : 'Объект')}
    <h1 class="ps-big">${esc(name)}</h1>
    ${!f || !f.dataUrl ? emptyHTML('У документа нет файла')
      : isPdf ? `<iframe class="om-docview" src="${esc(f.dataUrl)}" title="${esc(name)}"></iframe>`
        : `<img class="om-docimg" src="${esc(f.dataUrl)}" alt="${esc(name)}">`}`;
}

// Нижняя панель главных разделов (как у стенда; «Сегодня» стал «Мои объекты» 18.11.2026).
function bottomNav(v, todayN) {
  const at = { today: 'today', menu: 'menu', notes: 'menu', instr: 'menu', remarks: 'remarks' }[v] || 'trips';
  return tabBarHTML([{ key: 'today', label: 'Обзор', icon: 'over', badge: todayN, href: href({ v: 'today' }) }, { key: 'trips', label: 'Выезды', icon: 'home', href: href({ v: 'trips' }) },
    { key: 'remarks', label: 'Заметки', icon: 'notes', href: href({ v: 'remarks' }) }, { key: 'menu', label: 'Меню', icon: 'menu', href: href({ v: 'menu' }) }], at);
}
// Лист «Ещё», «Действия» шапки и «Ещё» карточки.
function sheetOf(ui, q, unread, o) {
  if (ui.sheet === 'strip') return sheetHTML('Осмотры', sheetItems(STRIP_MORE.map(([k, label, to]) => ({ label, href: to, on: (q.v || '') === k }))));
  if (ui.sheet === 'more') return sheetHTML('Действия', sheetItems([{ label: 'Входящие', href: href({ v: 'notes' }), n: unread || '' }, { label: 'Основные разделы', href: href({ v: 'menu' }) }, { label: 'Сменить тему', attr: 'data-ns-theme' }]));
  if (ui.sheet === 'card') return sheetHTML('Ещё', sheetItems([...(o && routeHref(o) ? [{ label: 'Маршрут', href: routeHref(o) }] : []), { label: 'Инструкции', href: href({ v: 'instr' }) }, ...(o && o.state !== 'done' && !o.removed ? [{ label: 'Осмотр не состоялся', attr: 'data-ps-fail' }] : [])]));
  return '';
}

export function mountOsmotr(host) {
  const scope = host.scope;
  document.body.dataset.page = 'osmotr';
  setActiveNav('insp-field');
  setCrumbs([{ label: 'Главная', to: '#/' }, { label: 'Осмотры (осмотрщики)', current: true }]);
  let q = host.route.query || {};
  let map = null;
  let mapKey = '';
  let savedAt = '';
  // Состояние экрана объекта: подтверждение «Осмотр закончен» (по объекту).
  const ui = { tripFilters: false, heads: new Map(), asking: false, askFor: '', filters: false, cadRow: '', contactOpen: false, take: '', takeDay: '', detachAsk: '', literOpen: false, literErr: '', literDraft: {}, carLeave: '', carErr: '', carFor: '', scanDel: '' };
  // Оглавление инструкций — сразу: подсказки «Инструкция: …» у ОИ и позиций описи.
  instrIndex(() => { const v = q.v || 'today'; if (v === 'oi' || v === 'item' || v === 'instr') render(); });
  // Выбранные позиции описи (в одну карточку) — по описи; сменилась опись — выбор снимается.
  const sel = new Set();
  let selFor = '';
  let cur = null; // объект на экране (obj, doc, oi, sec)

  const dropMap = () => { if (map) { try { map.remove(); } catch { /* уже снята */ } } map = null; mapKey = ''; };

  function render() {
    // Прежний адрес поиска (v=search) — «Выезды» с тем же запросом.
    if (q.v === 'search') q = { ...q, v: 'trips' };
    const v = q.v || 'today';
    dirty = false;
    const person = session.state.person;
    const all = myObjects(person);
    const notes = notesOf(person);
    const unread = notes.filter((n) => n.unread).length;
    const todayN = all.filter((o) => o.plannedAt === isoDay() && o.state !== 'done' && !o.removed).length;
    const inObj = ['obj', 'doc', 'oi', 'sec', 'ph', 'inv', 'item', 'car'].includes(v) || (v === 'file' && q.src === 'inv');
    const o = inObj ? all.find((x) => x.id === q.id) : null;
    cur = o || null;
    if (ui.askFor !== q.id) ui.asking = false;
    if (ui.carFor !== (v === 'car' ? q.id + '|' + q.car : '')) { ui.carFor = v === 'car' ? q.id + '|' + q.car : ''; ui.carLeave = ''; ui.carErr = ''; }
    if (selFor !== q.id + '|' + q.inv + '|' + (q.to || '')) { sel.clear(); selFor = q.id + '|' + q.inv + '|' + (q.to || ''); }
    ui.tabs = ''; ui.overlay = '';
    if (ui.search && v !== 'trips') ui.search = false;
    let screen = v === 'trips' ? viewTrips(withCars(all), q, unread, ui) : v === 'menu' ? viewMenu(all, unread)
      : v === 'notes' ? viewNotes(notes) : v === 'obj' ? viewObj(o, q, ui) : v === 'doc' ? viewDoc(o, q)
        : v === 'oi' || v === 'sec' ? viewOi(o, q, savedAt, ui) : v === 'ph' ? viewPhoto(o, q)
          : v === 'report' ? viewReport(q, routeCame, unread) : v === 'cad' ? viewCad(q, ui.cadRow, ui.detachAsk, unread) : v === 'file' ? viewFile(all, q, ui) : v === 'plans' ? viewPlans(all, ui, q, unread) : v === 'stats' ? viewStats(q, unread) : v === 'instr' ? viewInstr(q, () => { if ((q.v || '') === 'instr') render(); })
          : v === 'inv' ? viewInv(o, q, sel, ui.filters, ui) : v === 'item' ? viewItem(o, q) : v === 'car' ? viewCar(o, q, ui) : v === 'remarks' ? viewRemarks(unread) : viewToday(all, q, unread);
    const openParcel = !!(scope.$('.om-parcel') && scope.$('.om-parcel').open);
    const asBar = `<div class="om-asbar" role="status"><span>Вы смотрите как: осмотрщик</span><button type="button" data-role-pick>Сменить роль</button><button type="button" data-ns-theme aria-label="Сменить тему">Тема</button></div>`;
    const geoAt = o ? ((loadTask(o.typeId, o.ocId) || {}).geo || {}).at || '' : '';
    const keepMap = v === 'obj' && map && mapKey === q.id + '|' + geoAt && (q.tab || 'task') === 'task';
    const mapEl = keepMap ? map.getContainer() : null;
    // Перерисовка по событию (назначение, участок, своя правка) не сбивает ввод и прокрутку.
    const ae = document.activeElement;
    const focus = ae && ae.id && scope.root.contains(ae) ? { id: ae.id, a: ae.selectionStart, b: ae.selectionEnd } : null;
    const top0 = (scope.$('.om-app') || {}).dataset?.v === v ? (scope.$('.om-scr') || {}).scrollTop || 0 : 0;
    let top = '';
    screen = screen.replace(/<!--head-->([\s\S]*?)<!--\/head-->/, (_, h) => { top = h; return ''; });
    const card = inObj || v === 'file';
    const overlay = ui.overlay || sheetOf(ui, q, unread, o);
    scope.setHTML(`<div class="om-app mshell${card ? ' mshell-card' : ''}${v === 'menu' ? ' sections-open' : ''}" data-v="${esc(v)}">${asBar}<div class="om-scr">${top}<main class="content ps-content"><div class="screen-slot">${screen}</div></main></div>${ui.tabs || (card ? '' : bottomNav(v, todayN))}${overlay}</div>`);
    const ef = scope.$('[data-evening]');
    if (ef) syncDay(ef);
    if (top0) scope.$('.om-scr').scrollTop = top0;
    // Инструкция из поиска — к найденному месту.
    else if (v === 'instr' && q.id && q.b) { const h = scope.$('#om-ib-' + CSS.escape(q.b)); if (h) h.scrollIntoView({ block: 'center' }); }
    // «Без даты» с «Моих объектов» — сразу к своему разделу (раздел внизу «Планов», как в приложении).
    else if (v === 'plans' && q.at === 'nodate') { const h = scope.$('#om-nodate'); if (h) h.scrollIntoView({ block: 'start' }); }
    const el = focus && document.getElementById(focus.id);
    if (el && scope.root.contains(el)) { el.focus({ preventScroll: true }); try { if (focus.a != null) el.setSelectionRange(focus.a, focus.b); } catch { /* у списка выделения нет */ } }
    // Карта той же записи переносится, а не создаётся заново (WebGL-контекстов у браузера мало).
    if (openParcel) { const d = scope.$('.om-parcel'); if (d) d.open = true; }
    const slot = scope.$('[data-map]');
    if (slot && mapEl) { slot.replaceWith(mapEl); mapEl.setAttribute('data-map', ''); }
    else { dropMap(); if (slot && o) drawMap(slot, o); }
    // «Входящие» открыты — показанное прочитано (значок «новое» у них остаётся до ухода с экрана).
    if (v === 'notes') markRead(person, notes);
    fillGeo(all.map((x) => ({ rec: loadTask(x.typeId, x.ocId) })).filter((x) => x.rec)).catch(() => {});
  }

  async function drawMap(slot, o) {
    const rec = loadTask(o.typeId, o.ocId) || {};
    if (!(rec.geo && rec.geo.extent) && o.lat == null) return; // ждёт участка по ЕНИ — перерисуется, когда придёт
    const gl = await loadMapLibre(host.ensureStyle).catch(() => null);
    if (!gl || !slot.isConnected) return;
    const m = await createMap(gl, slot, o.lat != null ? { center: [o.lon, o.lat], zoom: 16, cooperativeGestures: true } : { cooperativeGestures: true });
    if (!slot.isConnected) { m.remove(); return; }
    map = m; mapKey = o.id + '|' + ((rec.geo || {}).at || '');
    const box = rec.geo && rec.geo.extent ? ownParcelsGL(m, [rec.geo]) : null;
    if (box) m.fitBounds(box, { padding: 28, maxZoom: 18, animate: false });
    else if (o.lat != null) new gl.Marker({ color: '#1668c9' }).setLngLat([o.lon, o.lat]).addTo(m);
  }

  // Листы снизу: «Ещё» полосы, «Действия», «Ещё» карточки; закрывают крестик, фон, Esc и переход.
  const closeSheets = () => { const was = ui.sheet || ui.tripFilters || ui.filters; ui.sheet = ''; ui.tripFilters = false; ui.filters = false; if (was) render(); };
  scope.on('click', '[data-ps-sheet]', (e, b) => { ui.sheet = b.dataset.psSheet; render(); scope.$('.msheet-close')?.focus({ preventScroll: true }); });
  scope.on('click', '[data-ps-close]', closeSheets);
  scope.on('click', '[data-ps-back]', (e, b) => { if (e.target === b) closeSheets(); });
  scope.on('click', '.msheet-item', (e, b) => {
    ui.sheet = '';
    const to = b.getAttribute('href');
    if (!to || to === location.hash) render();
    if (!b.matches('[data-ps-fail]') || !cur) return;
    const d = scope.$('#om-fail');
    if (d) { d.open = true; d.scrollIntoView({ block: 'start' }); } else location.hash = href({ v: 'obj', id: cur.id });
  });
  const onKey = (e) => { if (e.key === 'Escape') closeSheets(); };
  document.addEventListener('keydown', onKey);
  scope.on('click', '[data-ps-go]', (e, b) => { location.hash = b.dataset.psGo; });
  scope.on('click', '[data-ps-search]', () => {
    ui.search = true;
    if ((q.v || '') === 'trips') { render(); scope.$('[data-search] input')?.focus(); } else { ui.searchFocus = true; location.hash = href({ v: 'trips' }); }
  });
  scope.on('click', '[data-ps-chat]', () => host.toast('Чаты сотрудников — раздел системы, в макете не показан', 'info'));
  scope.on('submit', '[data-search]', (e, form) => {
    e.preventDefault();
    location.hash = href({ ...q, v: 'trips', q: form.q.value.trim() });
  });
  scope.on('input', '[data-search] input', (e, input) => {
    clearTimeout(input._t);
    // Пока ждали паузу в наборе, экран могли сменить (вкладка, ссылка) — тогда старый запрос не пишется поверх нового адреса.
    input._t = setTimeout(() => {
      if (!input.isConnected || (q.v || '') !== 'trips') return;
      q = { ...q, v: 'trips', q: input.value.trim() }; history.replaceState(null, '', href(q)); renderKeepFocus();
    }, 250);
  });
  scope.on('click', '[data-copy]', (e, b) => {
    navigator.clipboard && navigator.clipboard.writeText(b.dataset.copy).then(() => { b.classList.add('done'); setTimeout(() => b.classList.remove('done'), 1200); }, () => {});
  });

  // ОИ экрана: у карточки автомобиля, выявленного на месте, — сам автомобиль.
  const oiOf = () => q.oi || ((q.v || '') === 'car' ? q.car || '' : '');
  // Поле осмотра: значение — в «Результаты осмотра» сразу; первая правка переводит назначение «в работу».
  function saveField(key, value) {
    if (!cur || !oiOf()) return;
    const vals = personValuesOf(cur.typeId, cur.ocId, oiOf(), session.state.person);
    const prev = getValue(vals, key);
    setValue(vals, key, value);
    if (NET_KEYS.includes(key)) {
      const ctx = oiCtx(cur, q.oi);
      const liter = ctx && ctx.oi.card === 'land' ? soleLiter(cur, ctx.rec) : '';
      if (liter) {
        const lv = personValuesOf(cur.typeId, cur.ocId, liter, session.state.person);
        const was = getValue(lv, key);
        if (!isFilled(was) || was === prev) setValue(lv, key, value);
      }
    }
    startWork(session.state.person, cur.typeId, cur.ocId);
    saveResults();
    const d = new Date();
    savedAt = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    const st = scope.$('.om-saved');
    if (st) st.textContent = 'Сохранено ' + savedAt;
  }
  scope.on('input', 'input[data-f], textarea[data-f]', (e, el) => saveField(el.dataset.f, el.value));
  // Выбор из списка может открыть или спрятать поля (тип объекта → его признаки) — раздел перерисовывается.
  scope.on('change', 'select[data-f]', (e, el) => { saveField(el.dataset.f, el.value); render(); });
  scope.on('click', '[data-ms]', (e, b) => {
    const ctx = cur && oiCtx(cur, oiOf());
    if (!ctx || ctx.ro) return;
    const v0 = getValue(ctx.values, b.dataset.ms);
    const set = new Set(Array.isArray(v0) ? v0 : v0 ? String(v0).split(/,\s*/) : []);
    if (set.has(b.dataset.opt)) set.delete(b.dataset.opt); else set.add(b.dataset.opt);
    saveField(b.dataset.ms, [...set]);
    render();
  });

  // --- опись: выбор «в одну карточку», нерабочее, осмотрено ранее, снимки карточки, «Нет в описи», поиск ---
  const curInv = () => (cur && q.inv ? inventoryOf(session.state.person, cur.id, q.inv) : null);
  const curItem = () => {
    const inv = curInv();
    const it = inv && inv.items.find((x) => x.id === q.it);
    return it && it.own !== false && cur.state !== 'done' ? { inv, it } : null;
  };
  const marked = () => {
    const d = new Date();
    const st = scope.$('.om-saved');
    if (st) st.textContent = `Сохранено ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };
  scope.on('click', '[data-sel]', (e, b) => {
    e.preventDefault();
    const id = b.dataset.sel;
    if (sel.has(id)) sel.delete(id); else sel.add(id);
    render();
  });
  scope.on('click', '[data-filters]', () => { ui.filters = !ui.filters; render(); });
  scope.on('click', '[data-sel-clear]', () => { sel.clear(); render(); });
  // Выбранные — в одну карточку: карточка первой, у кого она уже есть, иначе — первой выбранной (Inventory.group).
  scope.on('click', '[data-sel-group]', () => {
    const inv = curInv(); if (!inv || cur.state === 'done') return;
    const items = inv.items.filter((x) => sel.has(x.id) && x.own !== false);
    if (items.length < 2) return;
    const lead = items.find((x) => rawMark(cur, inv, x).group) || items[0];
    addToCard(cur, inv, lead, items.filter((x) => x !== lead));
    sel.clear();
    location.hash = href({ v: 'item', id: cur.id, inv: inv.id, it: lead.id });
  });
  scope.on('click', '[data-sel-add]', () => {
    const inv = curInv(); if (!inv || cur.state === 'done') return;
    const lead = inv.items.find((x) => x.id === q.to);
    const items = inv.items.filter((x) => sel.has(x.id) && x.own !== false);
    if (!lead || !items.length) return;
    addToCard(cur, inv, lead, items);
    sel.clear();
    location.hash = href({ v: 'item', id: cur.id, inv: inv.id, it: lead.id });
  });
  scope.on('click', '[data-card-similar]', () => {
    const x = curItem(); if (!x) return;
    const members = cardOf(cur, x.inv, x.it);
    addToCard(cur, x.inv, members[0], similarOf(cur, x.inv, members));
    render(); marked();
  });
  scope.on('click', '[data-card-remove]', (e, b) => {
    const x = curItem(); if (!x) return;
    const it = x.inv.items.find((y) => y.id === b.dataset.cardRemove);
    if (!it) return;
    markSet(cur, x.inv, it, { group: '' });
    // Убрали ту, с которой открыта карточка, — открыть карточку с оставшимися.
    if (it.id === q.it) { const rest = x.inv.items.find((y) => y.id !== it.id && rawMark(cur, x.inv, y).group && rawMark(cur, x.inv, y).group === rawMark(cur, x.inv, x.it).group); location.hash = href({ v: 'item', id: cur.id, inv: x.inv.id, it: rest ? rest.id : it.id }); return; }
    render(); marked();
  });
  scope.on('click', '[data-mk-broken]', (e, b) => {
    const x = curItem(); if (!x) return;
    const it = x.inv.items.find((y) => y.id === b.dataset.mkBroken);
    if (!it || !photosOfCard(cur, x.inv, cardOf(cur, x.inv, it)).length) return;
    markSet(cur, x.inv, it, { cond: rawMark(cur, x.inv, it).cond === BROKEN ? '' : BROKEN, state: 'seen' });
    render(); marked();
  });
  // «Списано» — на всю карточку: одна позиция или группа, собранная «в одну карточку».
  scope.on('click', '[data-mk-off]', () => {
    const x = curItem(); if (!x) return;
    const members = cardOf(cur, x.inv, x.it);
    const on = !members.every((y) => rawMark(cur, x.inv, y).off);
    members.forEach((y) => markSet(cur, x.inv, y, { off: on }));
    render(); marked();
  });
  scope.on('click', '[data-mk-earlier]', (e, b) => {
    const x = curItem(); if (!x) return;
    const it = x.inv.items.find((y) => y.id === b.dataset.mkEarlier);
    if (!it) return;
    const m = rawMark(cur, x.inv, it);
    const on = !(m.earlier || m.state === 'seen');
    markSet(cur, x.inv, it, { earlier: on, state: on ? 'seen' : '' });
    render(); marked();
  });
  scope.on('input', '[data-mk-comment]', (e, el) => {
    const x = curItem(); if (!x) return;
    markSet(cur, x.inv, cardOf(cur, x.inv, x.it)[0], { comment: el.value });
    marked();
  });
  // Снимки — карточке: засчитываются всем её позициям, позиции — осмотрены.
  scope.on('change', '[data-mk-shoot]', (e, input) => {
    const x = curItem(); if (!x) return;
    const person = session.state.person;
    const a = myAssignsOn(person, cur.typeId, cur.ocId)[0];
    const members = cardOf(cur, x.inv, x.it);
    [...(input.files || [])].forEach((f) => {
      if (x.inv.kind === 'mech') addResultPhoto(cur.typeId, cur.ocId, f, { oiId: x.inv.oiId, cat: members[0].name, units: members.map((u) => u.id), by: person, at: new Date().toISOString() });
      else addItemPhoto(x.inv.id, members[0].id, f, { by: person, assignId: a ? a.id : '' });
    });
    input.value = '';
    members.forEach((u) => { if (rawMark(cur, x.inv, u).state !== 'seen') markSet(cur, x.inv, u, { state: 'seen' }); });
    startWork(person, cur.typeId, cur.ocId);
    saveResults();
    render(); marked();
  });
  scope.on('submit', '[data-extra]', (e, form) => {
    e.preventDefault();
    if (!cur || !form.name.value.trim()) return;
    const person = session.state.person;
    const a = myAssignsOn(person, cur.typeId, cur.ocId)[0];
    addExtra(q.inv, { name: form.name.value, comment: form.comment.value.trim() }, { by: person, assignId: a ? a.id : '' });
    startWork(person, cur.typeId, cur.ocId);
    render();
  });
  scope.on('input', '[data-invnum]', (e, input) => {
    clearTimeout(input._t);
    input._t = setTimeout(() => { q = { ...q, [input.dataset.invnum]: input.value.replace(/\D/g, '') }; history.replaceState(null, '', href(q)); render(); }, 400);
  });
  scope.on('change', '[data-invsort]', (e, el) => { location.hash = href({ ...q, sort: el.value }); });
  scope.on('change', '[data-invsel]', (e, el) => { location.hash = href({ ...q, [el.dataset.invsel]: el.value }); });
  scope.on('click', '[data-trip-filters]', () => { ui.tripFilters = !ui.tripFilters; render(); });
  scope.on('click', '[data-head-toggle]', (e, el) => {
    const h = el.dataset.headToggle;
    ui.heads.set(h, el.getAttribute('aria-expanded') !== 'true');
    render();
  });
  scope.on('click', '[data-org-off]', (e, el) => {
    location.hash = href({ ...q, i: orgSel(q).filter((k) => k !== el.dataset.orgOff).join('|') });
  });
  scope.on('change', '[data-kind]', () => {
    location.hash = href({ ...q, f: scope.$$('[data-kind]').filter((x) => x.checked).map((x) => x.value).join('|') });
  });
  scope.on('change', '[data-org]', () => {
    location.hash = href({ ...q, i: scope.$$('[data-org]').filter((x) => x.checked).map((x) => x.value).join('|') });
  });
  scope.on('input', '[data-invq]', (e, input) => {
    clearTimeout(input._t);
    input._t = setTimeout(() => { q = { ...q, q: input.value.trim() }; history.replaceState(null, '', href(q)); render(); }, 250);
  });

  // --- отчёт дня ---
  // Утро: «Такси» — причина вместо одометра; «Одометра нет» прячет поле одометра. Вечер — цепочка дня (syncDay).
  scope.on('change', '[data-morning] input[name=noOdometer]', (e, cb) => { cb.form.querySelector('[data-mode=car] > .om-odo').hidden = cb.checked; });
  scope.on('change', '[data-morning] input[name=mode]', (e, r) => {
    r.form.querySelectorAll('[data-mode]').forEach((d) => { d.hidden = d.dataset.mode !== r.value; });
  });
  scope.on('change', '[data-evening] [data-transfer] input, [data-evening] [data-transfer] select', (e, el) => { if (el.type !== 'file') syncDay(el.form); });
  scope.on('change', '[data-odo-shot]', async (e, input) => {
    const f = (input.files || [])[0];
    input.value = '';
    if (!f) return;
    const box = input.closest('.om-odo-shot');
    try {
      const url = await shrinkPhoto(f);
      box.querySelector('input[type=hidden]').value = url;
      const old = box.querySelector('.om-odo-img');
      const html = `<a class="om-odo-img" href="${url}" target="_blank" rel="noopener"><img src="${url}" alt="Снимок одометра"></a>`;
      if (old) old.outerHTML = html; else box.insertAdjacentHTML('afterbegin', html);
      box.querySelector('label span').textContent = 'Переснять';
      dirty = true;
    } catch (x) {
      const err = input.form.querySelector('[data-rep-err]');
      if (err) { err.textContent = x.message; err.hidden = false; }
    }
  });
  scope.on('click', '[data-transfer-add]', (e, b) => {
    const list = b.form.querySelector('[data-transfers]');
    list.insertAdjacentHTML('beforeend', transferHTML({}, list.children.length));
    syncDay(b.form);
    dirty = true;
  });
  scope.on('click', '[data-transfer-del]', (e, b) => { const f = b.form; b.closest('[data-transfer]').remove(); syncDay(f); dirty = true; });
  // Сдать нельзя без того, что нужно: кнопка называет первое недостающее и ставит туда курсор.
  const repErr = (form, text, el) => {
    const err = form.querySelector('[data-rep-err]');
    err.textContent = text; err.hidden = false;
    if (el) { el.focus(); el.scrollIntoView({ block: 'center' }); }
    return false;
  };
  const isNum = (v) => /^\d+(?:[.,]\d+)?$/.test(String(v || '').trim());
  // Поле одометра заполнено: число и снимок.
  const odoOk = (form, box, what) => {
    const inp = box.querySelector('input[inputmode]');
    if (!isNum(inp.value)) return repErr(form, `${what}: укажите показания`, inp);
    if (!box.querySelector('input[type=hidden]').value) return repErr(form, `${what}: приложите снимок одометра`, box.querySelector('[data-odo-shot]').closest('label'));
    return true;
  };
  scope.on('submit', '[data-morning]', (e, form) => {
    e.preventDefault();
    form.querySelector('[data-rep-err]').hidden = true;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(q.date || '') ? q.date : isoDay();
    const taxi = (form.querySelector('input[name=mode]:checked') || {}).value === 'taxi';
    const no = form.noOdometer.checked;
    if (taxi && !form.taxiReason.value.trim()) { repErr(form, 'Укажите причину такси', form.taxiReason); return; }
    if (!taxi && !no && !odoOk(form, form.querySelector('[data-mode=car] > .om-odo'), 'Одометр')) return;
    const r = saveReport({ person: session.state.person, date, kind: 'morning', mode: taxi ? 'taxi' : 'car',
      taxiReason: taxi ? form.taxiReason.value.trim() : '',
      odometer: taxi || no ? '' : form.odometer.value.trim().replace(',', '.'), unit: form.unit.value,
      photo: taxi || no ? '' : form.odometer_ph.value, noOdometer: !taxi && no });
    if (r) changed();
    render();
  });
  scope.on('submit', '[data-evening]', (e, form) => {
    e.preventDefault();
    const person = session.state.person;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(q.date || '') ? q.date : isoDay();
    const trips = dayTripsOf(person, date);
    let bad = false;
    const doneIds = [];
    const partial = [];
    const failed = [];
    trips.forEach((t) => {
      const box = form.querySelector(`[data-trip="${CSS.escape(t.assignId)}"]`);
      const r = (box.querySelector(`input[name="r_${CSS.escape(t.assignId)}"]:checked`) || {}).value || '';
      const why = r === 'partial' ? form[`p_${t.assignId}`].value.trim() : r === 'failed' ? (box.querySelector(`input[name="f_${CSS.escape(t.assignId)}"]:checked`) || {}).value || '' : 'ok';
      box.querySelector('.om-trip-err').hidden = !!why;
      if (!why) bad = true;
      // «Осмотрен» — только законченный осмотр (ответ 06.11.2026): незаконченный сдаётся «Осмотр закончен» на экране объекта.
      if (r === 'done' && t.state !== 'done') { bad = true; const er = box.querySelector('.om-trip-err'); er.hidden = false; er.textContent = 'Осмотр не закончен — сначала «Осмотр закончен» на экране объекта'; }
      if (r === 'done') doneIds.push(t.assignId);
      if (r === 'partial') partial.push({ assignId: t.assignId, reason: why });
      if (r === 'failed') failed.push({ t, reason: why });
    });
    if (bad) { const x = form.querySelector('.om-trip-err:not([hidden])'); if (x) x.closest('fieldset').scrollIntoView({ block: 'center' }); return; }
    form.querySelector('[data-rep-err]').hidden = true;
    // Цепочка дня: что спрашивать — по отрезкам (одометр — только у авто с одометром).
    const legs = syncDay(form);
    if (!legs) { repErr(form, 'Сначала — утренний отчёт: с него начинается день', null); return; }
    const num = (b, k) => b.querySelector(`[data-k=${k}]`).value.trim().replace(',', '.');
    const ph = (b, k) => b.querySelector(`[data-k=${k}]`).value;
    const transfers = [];
    for (let i = 1; i < legs.length; i++) {
      const prevCar = legs[i - 1].mode === 'car' && !legs[i - 1].no;
      const l = legs[i];
      const endBox = l.fs.querySelector('[data-end] > .om-odo');
      if (prevCar && !odoOk(form, endBox, `Пересадка ${i}, сданная машина`)) return;
      const t = { endOdo: prevCar ? num(endBox, 'endOdo') : '', endPhoto: prevCar ? ph(endBox, 'endPhoto') : '', mode: l.mode, taxiReason: '', startOdo: '', startPhoto: '', unit: l.unit, noOdometer: false };
      if (l.mode === 'taxi') {
        const why = l.fs.querySelector('[data-k=taxiReason]');
        if (!why.value.trim()) { repErr(form, `Пересадка ${i}: укажите причину такси`, why); return; }
        t.taxiReason = why.value.trim();
      } else if (l.no) {
        t.noOdometer = true;
      } else {
        const startBox = l.fs.querySelector('[data-leg=car] > .om-odo');
        if (!odoOk(form, startBox, `Пересадка ${i}, новая машина`)) return;
        t.startOdo = num(startBox, 'startOdo'); t.startPhoto = ph(startBox, 'startPhoto');
      }
      transfers.push(t);
    }
    const last = legs[legs.length - 1];
    const endCar = last.mode === 'car' && !last.no;
    if (endCar && !odoOk(form, form.querySelector('[data-end-day] > .om-odo'), 'Одометр вечером')) return;
    const odometer = endCar ? form.odometer.value.trim().replace(',', '.') : '';
    const photo = endCar ? form.odometer_ph.value : '';
    // Показания не убывают на одной машине: от начала её отрезка к концу.
    const chain = dayLegs(reportOf(person, date, 'morning'), { odometer, photo, transfers });
    const badLeg = chain.findIndex((l) => l.bad);
    if (badLeg >= 0) {
      repErr(form, badLeg === chain.length - 1 ? 'Одометр вечером меньше, чем в начале пути этой машины' : `Пересадка ${badLeg + 1}: одометр сданной машины меньше, чем в начале её пути`, null);
      return;
    }
    failed.forEach(({ t, reason }) => { outcomeOf(t, reason, ''); carryOver(person, t.typeId, t.ocId, { reason, from: date, failed: true }); });
    // Частично — выезд целиком на следующий рабочий день (17.11.2026).
    partial.forEach((p) => { const t = trips.find((x) => x.assignId === p.assignId); if (t) carryOver(person, t.typeId, t.ocId, { reason: p.reason, from: date }); });
    const km = form.km.value.trim();
    const r = saveReport({ person, date, kind: 'evening', km, kmByRoute: !!km && km === form.route.value, done: doneIds, partial, note: form.note.value.trim(),
      odometer, photo, noOdometer: false, transfers });
    if (r) changed();
    render();
  });

  // --- запросы документов из Кадастра ---
  scope.on('click', '[data-cad-open]', (e, b) => { ui.cadRow = ui.cadRow === b.dataset.cadOpen ? '' : b.dataset.cadOpen; dirty = false; render(); });
  // Выбранный, но не отправленный файл — карточкой с «Убрать» (до отправки ответа).
  scope.on('change', '[data-cad-file]', (e, input) => {
    const box = input.closest('form').querySelector('.om-cad-pick');
    const f = input.files && input.files[0];
    if (!box) return;
    box.hidden = !f;
    // Просмотр до отправки — сам выбранный файл в новой вкладке (снимок или PDF — встроенный просмотр браузера).
    if (box.dataset.url) { URL.revokeObjectURL(box.dataset.url); delete box.dataset.url; }
    const url = f ? URL.createObjectURL(f) : '';
    if (url) box.dataset.url = url;
    const open = `href="${esc(url)}" target="_blank" rel="noopener"`;
    box.innerHTML = f ? `<div class="ps-r om-file"><a class="om-file-prev" ${open} aria-label="Открыть: ${esc(f.name)}">${/pdf/i.test(f.type) ? '<span class="doc-ic big" data-f="pdf" aria-hidden="true"><i></i><b>PDF</b></span>' : `<img src="${esc(url)}" alt="">`}</a>
      <a class="ps-tx" ${open}><b>${esc(f.name)}</b><small>${esc(fileMeta({ name: f.name, mime: f.type, size: f.size }))} · уйдёт с ответом</small></a>
      <button type="button" class="iv-ic" data-cad-file-clear aria-label="Убрать">${icon('trash')}</button></div>` : '';
  });
  scope.on('click', '[data-cad-file-clear]', (e, b) => {
    const form = b.closest('form');
    form.file.value = '';
    const box = form.querySelector('.om-cad-pick');
    if (box.dataset.url) { URL.revokeObjectURL(box.dataset.url); delete box.dataset.url; }
    box.hidden = true; box.innerHTML = '';
  });
  // Открепить: первый щелчок — подтверждение в строке; второй — само действие.
  scope.on('click', '[data-detach-ask]', (e, b) => { ui.detachAsk = b.dataset.detachAsk; dirty = false; render(); });
  scope.on('click', '[data-cad-detach]', (e, b) => {
    const [reqId, rowId] = b.dataset.cadDetach.split('|');
    const row = detachCadFile(reqId, rowId);
    ui.detachAsk = '';
    if (!row) { host.toast('Скан принят ЦОД — открепить нельзя', 'warn'); render(); return; }
    host.toast('Скан откреплён — строка снова ждёт ответа', 'ok');
    if ((q.v || '') === 'file') { location.hash = href({ v: 'cad', r: reqId }); return; }
    render();
  });
  scope.on('click', '[data-inv-ph-del]', (e, b) => {
    const o = cur;
    const inv = o && inventoryOf(session.state.person, o.id, q.inv);
    const it = inv && inv.items.find((x) => x.id === q.it);
    if (!it) return;
    const ph = photosOfCard(o, inv, cardOf(o, inv, it)).find((x) => x.id === b.dataset.invPhDel);
    if (!ph) return;
    if (inv.kind === 'mech') removePhoto(o.typeId, o.ocId, ph.id);
    else removeItemPhoto(inv.id, ph.itemId, ph.id, { by: session.state.person });
    saveResults();
    ui.detachAsk = '';
    host.toast('Снимок удалён', 'ok');
    location.hash = href({ v: 'item', id: o.id, inv: inv.id, it: it.id });
  });
  // «Документы на месте»: свой скан без запроса, название, пересъёмка возвращённого, «Убрать» — с подтверждением.
  const scanOf = (id) => cur && (resultsOf(cur.typeId, cur.ocId).scans || []).find((x) => x.id === id);
  scope.on('change', '[data-scan-add]', (e, input) => {
    const files = [...(input.files || [])];
    if (!files.length || !cur) return;
    addScan(cur.typeId, cur.ocId, files, { oiId: input.dataset.scanAdd || '' });
    changed();
    host.toast(`Скан отправлен в ЦОД${files.length > 1 ? ` · страниц ${files.length}` : ''}`, 'ok');
    render();
  });
  scope.on('change', '[data-scan-title]', (e, input) => {
    const sc = scanOf(input.dataset.scanTitle);
    if (!sc) return;
    sc.title = input.value.trim() || 'Документ с осмотра';
    saveResults();
  });
  scope.on('change', '[data-scan-retake]', (e, input) => {
    const files = [...(input.files || [])];
    if (!files.length || !cur) return;
    replaceScan(cur.typeId, cur.ocId, input.dataset.scanRetake, files);
    changed();
    host.toast('Скан переснят — снова ждёт ЦОД', 'ok');
    render();
  });
  scope.on('click', '[data-scan-del]', (e, b) => { ui.scanDel = b.dataset.scanDel; render(); });
  scope.on('click', '[data-scan-del-no]', () => { ui.scanDel = ''; render(); });
  scope.on('click', '[data-scan-del-yes]', (e, b) => {
    if (!cur) return;
    removeScan(cur.typeId, cur.ocId, b.dataset.scanDelYes);
    ui.scanDel = '';
    changed();
    host.toast('Скан убран', 'ok');
    render();
  });
  // «Запросить документы»: скан или снимок — ответ «Получен» по строке запроса.
  scope.on('change', '[data-ask-file]', async (e, input) => {
    const file = input.files && input.files[0];
    if (!file || !cur) return;
    const [reqId, rowId] = input.dataset.askFile.split('|');
    const row = await answerCadRow(reqId, rowId, { result: 'got', answer: 'Получен на месте при осмотре', file, fileName: file.name, onSite: true });
    if (!row) { host.toast('Строка запроса не найдена', 'warn'); return; }
    changed();
    host.toast(`«${row.doc || 'Документ'}» — получен на месте`, 'ok');
    render();
  });
  scope.on('submit', '[data-cad]', async (e, form) => {
    e.preventDefault();
    const err = form.querySelector('[data-cad-err]');
    const result = (form.querySelector('input[name=result]:checked') || {}).value || '';
    const file = form.file.files && form.file.files[0];
    const say = (t) => { err.textContent = t; err.hidden = !t; };
    if (!result) return say('Выберите ответ: получен, нет или отказ');
    if (result === 'got' && !file && form.dataset.hasFile !== '1') return say('Нужен скан или PDF документа');
    say('');
    const row = await answerCadRow(form.dataset.cad, form.dataset.row, { result, scanDate: form.scanDate.value, answer: form.answer.value.trim(), file: file || null, fileName: file ? file.name : '' });
    if (!row) return say('Строка запроса не найдена');
    // Следующая ждущая строка раскрывается сама — сотню ответов подряд не листать.
    ui.cadRow = form.dataset.next || '';
    dirty = false;
    changed();
    render();
    const nx = ui.cadRow && scope.$(`.om-cadline[data-row="${CSS.escape(ui.cadRow)}"]`);
    if (nx) nx.scrollIntoView({ block: 'nearest' });
  });

  // --- исход выезда ---
  const mine = () => myAssignsOn(session.state.person, cur.typeId, cur.ocId);
  scope.on('click', '[data-finish-ask]', () => { ui.asking = true; ui.askFor = q.id; render(); });
  scope.on('click', '[data-finish-cancel]', () => { ui.asking = false; render(); });
  scope.on('click', '[data-docs-attach]', () => {
    ui.asking = false;
    render();
    const b = scope.$('#om-site');
    if (b) b.scrollIntoView({ block: 'start', behavior: 'smooth' });
  });
  scope.on('click', '[data-docs-none]', async () => {
    const o = myObjects(session.state.person).find((x) => x.id === q.id);
    if (!o) return;
    for (const { r, x } of askOnSite(o).filter(({ x: y }) => !y.result)) {
      await answerCadRow(r.id, x.id, { result: 'missing', answer: 'не найден при осмотре' });
    }
    host.toast('Документы отмечены: нет на месте', 'ok');
    render();
  });
  scope.on('click', '[data-finish]', (e, b) => {
    if (!cur) return;
    ui.asking = false;
    if (b.dataset.finish === 'partial') {
      const to = carryOver(session.state.person, cur.typeId, cur.ocId, { reason: 'не заполнено обязательное' });
      host.toast(`Остаток перенесён на ${shortDate(to)}`, 'ok');
      return;
    }
    finishWork(session.state.person, cur.typeId, cur.ocId, true);
    changed();
  });
  // Сдать с причиной: обязательное заполнить невозможно — объект сдаётся «неполным» с причиной из перечня или
  // своей (аудит 17.11.2026: «Сдаем с причиной. Варианты из выпадающего поля и возможность указать свой вариант текстом»).
  scope.on('submit', '[data-hand]', (e, form) => {
    e.preventDefault();
    if (!cur) return;
    const reason = form.own.value.trim() || form.reason.value;
    form.querySelector('[data-hand-err]').hidden = !!reason;
    if (!reason) { form.own.focus(); return; }
    ui.asking = false;
    finishWork(session.state.person, cur.typeId, cur.ocId, true, { incomplete: true, reason });
    changed();
    host.toast(`Сдано с причиной: ${reason}`, 'ok');
  });
  scope.on('click', '[data-reopen]', () => { if (cur) { finishWork(session.state.person, cur.typeId, cur.ocId, false); changed(); } });
  // --- инструкции: переход к разделу ---
  scope.on('click', '[data-instr-go]', (e, b) => { const h = scope.$('#om-ib-' + b.dataset.instrGo); if (h) h.scrollIntoView({ block: 'start', behavior: 'smooth' }); });

  // --- планы: взять на день ---
  scope.on('click', '[data-take]', (e, b) => { ui.take = ui.take === b.dataset.take ? '' : b.dataset.take; ui.takeDay = isoDay(); render(); });
  scope.on('change', '[data-take-form] input[name=day]', (e, r) => { ui.takeDay = r.value; render(); });
  scope.on('submit', '[data-take-form]', (e, form) => {
    e.preventDefault();
    const o = myObjects(session.state.person).find((x) => x.id === form.dataset.takeForm);
    const day = ui.takeDay || isoDay();
    if (!o) return;
    myAssignsOn(session.state.person, o.typeId, o.ocId).filter((a) => isLive(a) && !a.plannedAt).forEach((a) => takeForDay(a.id, day));
    ui.take = '';
    changed();
    render();
    host.toast(`Взято на ${shortDate(day)}`, 'ok');
  });

  // --- контакты на месте ---
  scope.on('submit', '[data-ct-add]', (e, form) => {
    e.preventDefault();
    if (!cur) return;
    const v = (k) => form[k].value.trim();
    const err = form.querySelector('[data-ct-err]');
    const say = (t, f) => { err.textContent = t; err.hidden = !t; if (f) form[f].focus(); };
    if (!v('name') && !v('phone')) return say('Укажите ФИО или телефон', 'name');
    if (v('phone') && telOf(v('phone')).replace(/\D/g, '').length < 6) return say('Телефон — не меньше шести цифр', 'phone');
    if (v('email') && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v('email'))) return say('Почта указана с ошибкой', 'email');
    const res = resultsOf(cur.typeId, cur.ocId);
    const had = (res.contacts || []).filter((c) => !c.deleted);
    if (v('phone') && [...(cur.contacts || []), ...had].some((c) => telOf(c.phone) && telOf(c.phone) === telOf(v('phone')))) return say('Контакт с этим телефоном уже есть', 'phone');
    (res.contacts = res.contacts || []).push({ id: 'ct' + Date.now().toString(36), name: v('name'), role: v('role'), phone: v('phone'), email: v('email'), note: v('note'), by: session.state.person, at: new Date().toISOString() });
    saveResults();
    ui.contactOpen = false;
    dirty = false;
    changed();
    render();
  });
  scope.on('click', '[data-ct-del]', (e, b) => {
    if (!cur) return;
    const c = (resultsOf(cur.typeId, cur.ocId).contacts || []).find((x) => x.id === b.dataset.ctDel);
    if (!c) return;
    Object.assign(c, { deleted: true, deletedBy: session.state.person, deletedAt: new Date().toISOString() });
    saveResults();
    changed();
    render();
  });
  // toggle не всплывает — раскрытие формы ловится по щелчку заголовка.
  scope.on('click', '.om-ct-add > summary', (e, sm) => { ui.contactOpen = !sm.parentElement.open; });
  // Телефонная книга — Contact Picker API (Chrome на Android): один человек, без доступа ко всей книге.
  scope.on('click', '[data-ct-pick]', async (e, b) => {
    const form = b.closest('form');
    try {
      const [c] = await navigator.contacts.select(['name', 'tel', 'email'], { multiple: false });
      if (!c) return;
      if (c.name && c.name[0]) form.name.value = c.name[0];
      if (c.tel && c.tel[0]) form.phone.value = c.tel[0];
      if (c.email && c.email[0]) form.email.value = c.email[0];
    } catch (err) { /* отказ или закрыто — поля как были */ }
  });

  scope.on('submit', '[data-outcome]', (e, form) => {
    e.preventDefault();
    if (!cur) return;
    const reason = (form.querySelector('[name=reason]:checked') || {}).value || OUTCOMES[0];
    const note = form.note.value.trim();
    const date = form.date ? form.date.value : '';
    if (date) mine().filter(isLive).forEach((a) => requestMove(a.id, { date, reason, note }));
    outcomeOf(cur, reason, note);
    // Без даты — сам на следующий рабочий день (аудит 17.11.2026), регионалу — уведомление с причиной.
    if (!date) {
      const to = carryOver(session.state.person, cur.typeId, cur.ocId, { reason: [reason, note].filter(Boolean).join(' — '), failed: true });
      host.toast(`Выезд перенесён на ${shortDate(to)}`, 'ok');
    }
  });

  // «Добавить литеру»: буква обязательна и не повторяет букву литеры состава.
  scope.on('click', '[data-liter-open]', () => { ui.literOpen = true; ui.literErr = ''; ui.literDraft = {}; render(); scope.root.querySelector('#om-liter-letter')?.focus(); });
  scope.on('click', '[data-liter-cancel]', () => { ui.literOpen = false; ui.literErr = ''; ui.literDraft = {}; render(); });
  scope.on('submit', '[data-liter]', (e, form) => {
    e.preventDefault();
    if (!cur) return;
    const letter = form.letter.value.trim().toUpperCase();
    ui.literDraft = { letter: form.letter.value, name: form.name.value };
    ui.literErr = !letter ? 'Укажите букву литеры' : lettersOf(cur).includes(letter) ? `Литера ${letter} уже есть в составе` : '';
    if (ui.literErr) { render(); scope.root.querySelector('#om-liter-letter')?.focus(); return; }
    const f = addFoundOi(cur.typeId, cur.ocId, { cat: '', name: form.name.value, letter, comp: true, by: session.state.person });
    ui.literOpen = false;
    ui.literDraft = {};
    startWork(session.state.person, cur.typeId, cur.ocId);
    location.hash = href({ v: 'oi', id: cur.id, oi: f.id });
  });
  scope.on('submit', '[data-found]', (e, form) => {
    e.preventDefault();
    if (!cur) return;
    // Вида у выявленного нет — только название (пользователь 18.11.2026: «не должно быть строго выпадающего списка…
    // просто текстовое поле»); в записи — вид «Прочее».
    const name = form.name.value.trim();
    if (!name) { form.name.focus(); return; }
    const f = addFoundOi(cur.typeId, cur.ocId, { cat: 'other', name, by: session.state.person });
    startWork(session.state.person, cur.typeId, cur.ocId);
    location.hash = href({ v: 'oi', id: cur.id, oi: f.id });
  });
  // --- автомобиль, выявленный на месте: заводится сразу (копия адреса, учреждения, даты выезда), поля — сразу в запись;
  // уйти с несохранённого — «Сохранить» или «Удалить» (выбор под шапкой карточки).
  const curCar = () => (cur && (q.v || '') === 'car' ? carsOf(cur).find((x) => x.id === q.car) || null : null);
  const showLeave = (to) => {
    ui.carLeave = to;
    render();
    const box = scope.$('#om-leave');
    if (box) { box.scrollIntoView({ block: 'nearest' }); box.querySelector('[data-car-save]')?.focus({ preventScroll: true }); }
  };
  const afterCar = (fallback) => { const to = ui.carLeave; ui.carLeave = ''; ui.carErr = ''; if (to) location.hash = to; else if (fallback) location.hash = fallback; else render(); };
  scope.on('click', '[data-car-add]', () => {
    if (!cur) return;
    const f = addFoundCar(cur.typeId, cur.ocId, { by: session.state.person, address: cur.address || '', institution: cur.institution || '', date: cur.plannedAt || isoDay() });
    startWork(session.state.person, cur.typeId, cur.ocId);
    location.hash = href({ v: 'car', id: cur.id, car: f.id });
  });
  scope.on('input', '[data-car-f]', (e, el) => {
    const f = curCar();
    if (!f) return;
    setFoundCar(f, el.dataset.carF, el.value);
    const h = scope.$('.om-title');
    if (h) h.textContent = carTitle(f);
  });
  scope.on('click', '[data-car-save]', () => {
    const f = curCar();
    if (!f) return;
    if (foundCarEmpty(f)) {
      ui.carErr = 'Укажите марку, модель, госномер или VIN';
      render();
      scope.$('#om-car-make')?.focus();
      return;
    }
    saveFoundCar(f);
    host.toast(`«${carTitle(f)}» — сохранён`, 'ok');
    afterCar('');
  });
  scope.on('click', '[data-car-del]', () => {
    const f = curCar();
    if (!f) return;
    removeFoundOi(cur.typeId, cur.ocId, f.id);
    host.toast(`«${carTitle(f)}» — удалён`, 'ok');
    afterCar(href({ v: 'obj', id: cur.id }));
  });
  scope.on('click', '[data-car-stay]', () => { ui.carLeave = ''; ui.carErr = ''; render(); });
  // Вкладки и снимки самого автомобиля — не уход с карточки.
  const staysOnCar = (nq) => nq.id === q.id && ((nq.v === 'car' && nq.car === q.car) || (nq.v === 'ph' && nq.oi === q.car));
  const queryOf = (h) => Object.fromEntries(new URLSearchParams(String(h || '').split('?')[1] || ''));
  // Ссылка с несохранённой карточки — сначала выбор.
  scope.on('click', 'a[href^="#"]', (e, a) => {
    const f = curCar();
    if (!f || !f.unsaved || staysOnCar(queryOf(a.getAttribute('href')))) return;
    e.preventDefault();
    showLeave(a.getAttribute('href'));
  });

  // Снимки выявленного не пропадают — остаются у объекта без привязки (tasks.js, removeFoundOi).
  scope.on('click', '[data-found-del]', (e, b) => {
    if (!cur) return;
    removeFoundOi(cur.typeId, cur.ocId, b.dataset.foundDel);
    location.hash = href({ v: 'obj', id: cur.id });
  });

  // Съёмка: снимки — к этому ОИ, в выбранную категорию.
  scope.on('change', '[data-shoot]', (e, input) => {
    const oiId = input.dataset.shootOi || oiOf();
    if (!cur || !oiId) return;
    const files = [...(input.files || [])];
    const err = files.map((f) => addPhoto(cur.typeId, cur.ocId, f, { oiId, cat: input.dataset.shoot }).error).find(Boolean);
    input.value = '';
    render();
    if (err) { const st = scope.$('.om-shoot'); if (st) st.insertAdjacentHTML('afterbegin', `<p class="om-warn" role="alert">${esc(err)}</p>`); }
  });
  scope.on('change', '[data-shoot-to]', (e, el) => { location.hash = el.value; });
  scope.on('change', '[data-ph-cat]', (e, el) => { if (cur) { movePhoto(cur.typeId, cur.ocId, el.dataset.phCat, { cat: el.value }); render(); } });
  scope.on('click', '[data-ph-del]', (e, b) => {
    if (!cur) return;
    removePhoto(cur.typeId, cur.ocId, b.dataset.phDel);
    const ctx = oiCtx(cur, q.oi);
    location.hash = ctx && ctx.row.car ? href({ v: 'car', id: cur.id, car: q.oi, tab: 'photo' }) : href({ v: 'oi', id: cur.id, oi: q.oi, tab: 'photo' });
  });

  function renderKeepFocus() {
    const at = document.activeElement && document.activeElement.selectionStart;
    render();
    const inp = scope.$('[data-search] input');
    if (inp) { inp.focus(); if (at != null) inp.setSelectionRange(at, at); }
  }

  // Регионал назначил, снял, вернул; участок подтянулся — перерисовать.
  // Пробег по дорогам пришёл — подсказка и пустое поле пробега, без перерисовки (введённое не теряется).
  function routeCame(km) {
    if ((q.v || '') !== 'report') return;
    const h = scope.$('#om-km-h'); if (h) h.textContent = kmHint(km);
    const f = scope.$('[data-evening]'); if (!f) return;
    f.route.value = kmText(km);
    if (!f.km.value && !f.km.disabled) f.km.value = kmText(km);
  }
  // Форма отчёта или ответа на запрос заполняется — фоновая перерисовка ждёт (иначе введённое пропадёт).
  let dirty = false;
  scope.on('input', '[data-morning], [data-evening], [data-cad], [data-ct-add]', () => { dirty = true; });
  scope.on('change', '[data-morning], [data-evening], [data-cad]', () => { dirty = true; });
  let t = 0;
  const onChanged = () => { clearTimeout(t); t = setTimeout(() => { const v = q.v || 'today'; if (!(dirty && (v === 'report' || v === 'cad' || v === 'obj'))) render(); }, 300); };
  window.addEventListener('inside:inspections', onChanged);
  const unsub = session.subscribe(onChanged);
  const offGeo = onGeoDone(onChanged);

  render();
  return {
    // Наверх — только при переходе на другой экран. Отбор на том же экране (отметка в фильтрах «Выездов», вкладка,
    // поиск, период статистики) прокрутку не сбрасывает (пользователь 18.11.2026: «после того как ставлю галочку
    // страница прыгает как будто обновляется»).
    onRoute(route) {
      const nq = route.query || {};
      const f = curCar();
      if (f && f.unsaved && !staysOnCar(nq)) {
        const to = location.hash;
        history.replaceState(null, '', href(q));
        showLeave(to);
        return;
      }
      const prevV = q.v; q = nq; ui.detachAsk = ''; ui.sheet = ''; if (q.v !== prevV) { ui.tripFilters = false; ui.filters = false; if (ui.searchFocus) ui.search = true; } render(); if (ui.searchFocus) { ui.searchFocus = false; scope.$('[data-search] input')?.focus(); } const same = q.v === prevV && ['search', 'trips', 'stats'].includes(q.v); if (!same && !(q.v === 'plans' && q.at) && !(q.v === 'instr' && q.b)) scope.root.querySelector('.om-scr')?.scrollTo(0, 0); },
    destroy() {
      document.removeEventListener('keydown', onKey);
      dropMap();
      clearTimeout(t);
      window.removeEventListener('inside:inspections', onChanged);
      if (typeof unsub === 'function') unsub();
      offGeo();
    },
  };
}
