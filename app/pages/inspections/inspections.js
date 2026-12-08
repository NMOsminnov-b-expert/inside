// Панель осмотров — экран регионального менеджера (ТЗ panel-osmotrov-tz,
// разделы 3–4; постановка и ответы пользователя 12.10.2026).
//
// Разделы — вкладками вверху, у каждого своя раскладка (замечание
// пользователя 12.10.2026: «Переструктурируй эргономично весь экран»;
// перестройка 17.11.2026):
//   * «Сегодня» — что требует внимания: горящие сроки, досрочно направленные,
//     просрочка, отчёты, просьбы осмотрщиков;
//   * «Планирование» — очередь «К назначению» / «Назначено» над картой и
//     панель назначения выбранного справа;
//   * «Люди» — осмотрщики: список слева; справа — сводка по всем или
//     карточка выбранного (контакты, выезды, отчёты, статистика);
//   * «Кадастр» — запросы в Кадастр;
//   * «Журнал» — лента событий с фильтрами.
// Колокольчик — раздел «Уведомления» (события по срезу регионала).
// Работа на месте, без модальных окон; экран не бывает пустым (правило
// графа bez-modalok-prostranstvo-celikom-stili-iz-yadra). Поиск, вкладки и
// таблицы — общие примитивы kernel/tokens.css.
import { EARLY_FROM, earlyAllowedType } from '../../kernel/earlyInspection.js';
import { foldEniList } from '../../kernel/eniFold.js';
import { esc } from '../../kernel/dom.js';
import { leave, enter } from '../../kernel/motion.js';
import { toast } from '../../kernel/toast.js';
import { session, seesInspectors } from '../../kernel/session.js';
import { persistView } from '../../kernel/viewState.js';
import {
  allAssignments, profileOf, saveProfile, addAbsence, removeAbsence, restoreAbsence, absenceKinds, absenceLabel, WEEKDAYS, whatsappLink, absenceOn, dayReport, moveRequests, decideMove, movesDecidedOn, canUndoMove, undoMove,
  deadlineOf, setDeadline, reassignMany, moveDateMany, unassignMany, restoreMany, stallOf, workdayOf,
  FIELD_KINDS, allCustomFields, addCustomField, removeCustomField, restoreCustomField, poaDaysLeft, reportTime, profileNames,
  addActivity, removeActivity, activitiesOn, eventsOf, activityKind, carFuels, handReasons, setHandReasons,
  planOf, setPlan, assign, transferOi, isLive,
  allCadRequests, cadRequest, cadBranches, cadBranch, cadBranchFor, createCadRequest, updateCadRequest, closeCadRequest, remindCadRequest, cadDuplicateOf, cadSummary, cadResultLabel, cadKindLabel, cadFileName, CAD_KINDS, cadDocs,
  firedConflict, CAD_KADASTR_ON,
} from '../../kernel/inspections.js';
import { downloadXlsx, readXlsx } from '../../kernel/xlsx.js';
import { mountGrid, cellText, parseCell } from '../../kernel/grid.js';
import { pickFile } from '../../kernel/fileUpload.js';
import { codeByName } from '../../kernel/institutions.js';
import { sortedTypes } from '../../kernel/registry.js';
import { ensureTodayDemo } from '../../kernel/todayDemo.js';
import { build } from '../../kernel/router.js';
import { ENI_REGIONS, plural, fmtEni } from '../../kernel/fmt.js';
import { eniCodesOf } from '../../kernel/eniField.js';
import {
  summaries, INV_TYPE, isInvRow, assignedRows, inspectorRows, isOverdue, stateLabel, EVENT_LABELS,
  queueBase, regionFits, sameZone, zoneLabel, areaName, areaNames, todayIso, zoneMembers, zoneNames, freeOiIds, earlyScopeOf, earlyDrift, objectContents, regionOf, districtOf, tripGroups, addrGroups, addrRest, addrKey, dueOf, availability, onSiteContacts, assignedPickOf,
  QUEUE_FACETS, QUEUE_RANGES, ASSIGNED_FACETS, ASSIGNED_RANGES, applyFilter, facetValues, filterChips, emptyFilter, filterActive,
  reportDayRows, reportTotals, reportDays, accountingSheets, employeeSummary,
} from './model.js';
import { paneHTML, submitPane } from './assignPane.js';
import { calendarHTML, bindCalendarPopover, statsHTML, mountStats, destroyStats, historyHTML, periodBar, eventText } from './stats.js';
import { periodOf, allSheets, personSheets, exportName } from './statsData.js';
import { tabelSheet, tabelFile, monthPeriod, tabelData, tripCell, MARKS, TRIP, TOTALS, MONTHS as TB_MONTHS, weekday as tbWeekday } from './tabel.js';

// Дата ГГГГ-ММ-ДД → ДД.ММ.ГГГГ — строки периода в выгрузках.
const ddmmY = (iso) => (iso ? String(iso).slice(0, 10).split('-').reverse().join('.') : '');
import { detailHTML } from './detail.js';
import { parseGps, dayRoute, dayLoad, factNorms, homeOf, NORM_KINDS, normOf, setNorm, measuredNorms, effectiveNorm, FACT_MIN, loadOcRecord, gpsOfObject, recommendAssign, layoutBatch, osrmKm, dayPoints } from './route.js';
import { loadMapLibre, createMap, hoverTip, emptyFC, ownParcelsGL } from '../../kernel/mapgl.js';
import { attachCadastreGL } from '../../kernel/cadastreLayersGL.js';
import { notifications, NOTE_KINDS, noteKind } from './notify.js';
import { docRequestsToReview, updateDocRequest, approveDocRequest, rejectDocRequest, docReqRowLabel, docReqPagesOf } from '../../kernel/docRequests.js';
import { inventoryById, inventoryReportSheets } from '../../kernel/inventories.js';
import { inspectionObjBrief } from '../../kernel/inspectionTab.js';
import { sideResize } from '../../kernel/sideResize.js';
import { bindDatePick } from './datePick.js';
import { bindPhotoPop } from './photoPop.js';

// Строки таблиц — порциями: очередь на 20 000 записей — больше тысячи строк.
const STEP = 200;

const view = {
  section: 'assign',     // assign | people | history
  tab: 'queue',          // в «Назначениях»: queue | assigned
  person: '',            // в «Осмотрщиках»: выбранный; пусто — все
  personTab: 'profile',  // раздел карточки: profile | car | trips | plan | assigns | reports | stats | route; по умолчанию — личная карточка (26.11.2026)
  allTab: 'tabel',       // подраздел «Все осмотрщики»: tabel | table | stats | totals | reports | norms | fields | reasons
  center: 'map',         // Планирование, центр — карта; сетка «осмотрщик × день» снята (пользователь 05.12.2026: «Сетку на главной вырезаем полностью»)
  layer: 'plan',         // слой сетки: plan — назначено и загрузка, fact — отчёты, пробег, пропуски
  qGroup: 'place',       // группы очереди: place — по месту выезда, inst — по учреждению (как папки ЦОД)
  // Порядок назначения (пользователь 05.12.2026: «Теперь у нас будет 2 режима. Сначала выбрать осмотрщика, потом
  // учреждения на назначения. 2 режим как сейчас»): obj — объекты списка → осмотрщик; person — осмотрщик
  // (assignPerson) → учреждения его областей → объекты.
  qMode: 'obj',
  // Карта в рамке «Планирования» (вариант 8 канвы, пользователь 05.12.2026: «Карта там скрываема»).
  // Карта в «Планировании» — по желанию, не фоном (пользователь 07.12.2026: «Карта теперь не фон - а опция»).
  planMap: false,
  qDir: 'asc',           // направление порядка очереди; щелчок по заголовку столбца ещё раз — обратное
  qSort: 'due',          // порядок очереди: due — по сроку; sentNew/sentOld — по дате направления на осмотр; area; free
                         // (ответ пользователя 24.11.2026: «можно отсортировать по например дате перевода на осмотр»)
  loadSel: '',           // «Загрузка»: выбранная клетка «ФИО|день»
  loadDays: 10,          // «Загрузка»: рабочих дней в полосе
  tabelYm: '',           // «Табель»: месяц «ГГГГ-ММ»; пусто — текущий (не сохраняется: открывается на текущем)
  assignDay: '',         // «К назначению»: день, на который назначают (из «Загрузки»)
  cadSel: '',            // «Кадастр»: выбранный запрос
  aPerson: '',           // «Назначено»: '' — выбор сотрудника, '*' — все назначения, иначе — ФИО
  aSort: 'late',         // порядок сотрудников: late | load | name
  aRegion: '',           // отбор сотрудников по области
  notesRead: [],         // прежнее общее «прочитано» (до 24.11.2026) — переносится в notesReadBy вошедшего
  // «Уведомления»: id прочитанных — у каждого регионала свои (ответ пользователя 24.11.2026 «Отметки у каждого свои»).
  // ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: отметки — у учётной записи на сервере; в макете — в настройках вида этого браузера по ФИО
  // вошедшего (сменили пользователя в меню — свои отметки).
  notesReadBy: {},
  todayDoneBy: {},       // «Разобрано» у дел «Осмотр не состоялся», «Сдан неполным», «Передан осмотрщик» — по вошедшему
  journalSeenBy: {},     // когда вошедший последний раз открывал «Журнал событий» — граница «новое»
  histNew: false,        // «Журнал событий»: только новые
  gridWidths: {},        // «Таблица»: ширины столбцов
  gridOrder: [],         // «Таблица»: порядок столбцов (перетаскиванием заголовка)
  notesKind: '',         // «Уведомления»: отбор по виду
  todayF: null,          // «Сегодня»: фильтры списка раздела { sec, f: { признак: значение } } — строкой сводки или выпадающим списком
  todaySec: '',          // «Сегодня»: открытый раздел (dq, mv, early, overdue, stalled, missed, failed, handed, trips, noMorning, away, fresh)
  notesUnread: false,    // «Уведомления»: только непрочитанные
  assignPerson: '',      // в «Назначениях»: осмотрщик (фильтр «Назначено» и подстановка в панель)
  histPerson: '',        // в «Истории»: осмотрщик
  peopleMode: 'all',     // mine | all
  region: '',            // область осмотрщиков
  peopleSort: 'name',    // name | free
  q: '',
  inst: '',              // общий срез: учреждение — часть названия (17.11.2026)
  // Гибкие отборы (решение пользователя 13.10.2026): qf — «К назначению»,
  // af — «Назначено»; { facets: { ключ: [значения] }, ranges: { ключ: [с, по] } }.
  qf: emptyFilter(),
  af: emptyFilter(),
  // Поиск у каждой вкладки свой и переживает переходы (матрица путей
  // 13.10.2026: поиск пропадал после «Назад»).
  qs: { queue: '', assigned: '' },
  // Сохранённые наборы отборов: { queue: [{ id, name, f }], assigned: [...] },
  // выбранный — setCur. ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: наборы — личные настройки
  // пользователя; развилка — хранить на сервере (следуют за человеком,
  // можно поделиться набором с коллегами, как «общий вид» в Basis и
  // Connective One) или в браузере (привязаны к рабочему месту).
  sets: { queue: [], assigned: [] },
  setCur: { queue: '', assigned: '' },
  histKind: '',
  histFrom: '',          // «Журнал событий»: период с — по (день осмотрщика — с = по)
  histTo: '',
  shown: STEP,
};
// «Мои осмотрщики» — те, за кем закреплён вошедший региональный менеджер
// (поле профиля «Ответственное лицо»; указание пользователя 12.10.2026
// «Только по моим. Не по звездам»). ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: закрепление —
// связь учётных записей осмотрщика и менеджера, «Мои» — по входу.
persistView('inspections', view, ['section', 'tab', 'person', 'personTab', 'allTab', 'cadSel', 'gridWidths', 'gridOrder', 'notesRead', 'notesReadBy', 'todayDoneBy', 'journalSeenBy', 'histNew', 'notesKind', 'notesUnread', 'assignPerson', 'histPerson', 'peopleMode', 'qSort', 'qDir',
  'region', 'inst', 'center', 'layer', 'qGroup', 'qMode', 'planMap', 'loadDays', 'peopleSort', 'histKind', 'q', 'qs', 'qf', 'af', 'sets', 'setCur']);

const fmtDate = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');
// Подразделы карточки осмотрщика и «Все осмотрщики» — один список на
// вкладки и на «Перейти». «План месяца» и «Объекты» — чтобы не путать с
// разделом «Назначения» и с меткой «назн. N» календаря (разбор UI/UX 12.10.2026).
const PERSON_TABS = [['trips', 'Выезды'], ['plan', 'План месяца'], ['route', 'Маршрут'], ['reports', 'Отчёты'], ['stats', 'Статистика'],
  ['assigns', 'Объекты'], ['profile', 'Личная карточка'], ['car', 'Авто']];
// «Люди» без вкладок второго уровня (ТЗ 17.11.2026, этап 4): у «Всех осмотрщиков» — четыре вида в шапке
// карточки, внутри вида — блоки одной прокруткой; прежние ключи вкладок (адреса, «Перейти», проверки) ведут
// к своему блоку. Карточка осмотрщика — блоки одной прокруткой с оглавлением; «Маршрут» — отдельный экран.
// «Табель» — осмотрщики × дни, навигация по дням и назначение на день (пользователь 05.12.2026: «В главной
// странице Люди. Все осмотрщики. Надо сделать возможность навигации через табель»; сетка ушла из Планирования).
// «Сводка» снята (пользователь 07.12.2026: «Сводка по всем осмотрщикам выглядит как рудимент… Сводку убираем»):
// цифры загрузки — в списке осмотрщиков слева, число по ответственным и областям — в разделах «Таблицы».
const ALL_GROUPS = [['tabel', 'Табель', ['tabel']], ['table', 'Таблица', ['table']], ['analytics', 'Аналитика', ['stats', 'totals', 'reports']],
  ['settings', 'Настройки', ['norms', 'fields', 'reasons']]];
const groupOf = (k) => ALL_GROUPS.find((g) => g[2].includes(k)) || ALL_GROUPS[0];
// Значки кнопок массовых действий: на узкой панели кнопка — только значок,
// подпись — в подсказке и aria-label («На узких режимах ломается. Лучше на
// узких режимах заменить некоторые кнопки на иконки», 15.10.2026).
const svg = (body) => `<svg class="ip-bi" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const BULK_ICONS = {
  reassign: svg('<circle cx="6" cy="5" r="2.5"/><path d="M1.5 13.5c.6-2.4 2.4-3.6 4.5-3.6 1 0 1.9.3 2.6.8"/><path d="M10.5 10.5h4M12.8 8.5l2 2-2 2"/>'),
  move: svg('<rect x="2" y="3" width="12" height="11" rx="1.5"/><path d="M2 6.5h12M5.5 1.5v3M10.5 1.5v3M7 10.5h4M9.5 9l1.5 1.5L9.5 12"/>'),
  remove: svg('<path d="M2.5 4.5h11M6.5 4.5V3h3v1.5M4 4.5l.7 9h6.6l.7-9M6.8 7v4.5M9.2 7v4.5"/>'),
};
const bulkBtn = (attr, icon, label, cls = '') => `<button class="btn btn-ghost btn-sm ip-bbtn ${cls}" ${attr} aria-label="${label}" title="${label}">${BULK_ICONS[icon]}<span class="ip-bt">${label}</span></button>`;

const SEARCH_ICON = `<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
  <circle cx="6" cy="6" r="4.1" fill="none" stroke="currentColor" stroke-width="1.4"/>
  <path d="M9.2 9.2 12.4 12.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;

export function mountInspections(host) {
  const { scope } = host;
  const checked = new Map();    // отмеченные флажками: key → target
  let current = '';             // строка в панели: key объекта или id назначения
  // Передача ТС из назначения другому осмотрщику: { assignId, oiId, err }.
  let tsPass = null;
  // Панель подробностей: стопка выборов { kind, … }, последний показывается
  // (detail.js). Открывается по щелчку в «Осмотрщиках»; «‹ Назад» — шаг
  // по стопке, «Закрыть» и Escape — убрать панель.
  let detail = [];
  // Свёрнутые группы (место выезда или «a:ФИО») и группа, в которой открыт
  // выбор «Переназначить все…».
  const collapsed = new Set();
  let reassignGroup = '';
  // Черновик панели назначения: выбранный осмотрщик и дата — переживают
  // перерисовку (подсказка «Кого назначить» и полоса дней перестраиваются).
  let draft = { key: '', person: '', date: '' };
  const now0 = new Date();
  let ym = { y: now0.getFullYear(), m: now0.getMonth() };
  // Отчёты: день сводки — по умолчанию вчера (ТЗ 3.6: «с утра регионал
  // смотрит вчерашние отчёты»); месяц в карточке осмотрщика; период выгрузки
  // для бухгалтерии — с начала месяца по вчера.
  const isoD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const shiftD = (iso, k) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + k); return isoD(d); };
  const todayD = isoD(now0);
  const lastWorkday = () => {
    for (let k = 1; k <= 7; k++) {
      const iso = shiftD(todayD, -k);
      if (profileNames().some((n) => workdayOf(n, iso).ok)) return iso;
    }
    return shiftD(todayD, -1);
  };
  const rep = { day: lastWorkday(), ym: todayD.slice(0, 7), from: todayD.slice(0, 8) + '01', to: shiftD(todayD, -1) };
  if (rep.to < rep.from) rep.from = rep.to.slice(0, 8) + '01';
  let peopleQ = '';
  // Поиск и фильтры списков «Кадастр» и «Уведомления» (03.12.2026 «везде добавь возможность фильтрации. Есть список —
  // нужен поиск и фильтрация»); у каждого свой поиск, чтобы текст не переезжал из раздела в раздел.
  let cadQ = '';
  let cadSt = '';
  let cadKind = '';
  let notesQ = '';
  let notesPerson = '';
  let all = null;
  let people = [];

  const target = (k) => {
    const s = all.get(k);
    return s ? {
      typeId: s.typeId, ocId: s.id, title: s.title || '—',
      sub: [s.typeLabel, s.institution].filter(Boolean).join(' · '), eni: s.eniAll || s.eni,
    } : null;
  };
  // ЦОД изменил состав досрочного направления после назначения (model.earlyDrift) — пометка у назначения.
  const driftFlag = (a) => (a.early && earlyDrift(a.typeId, a.ocId) ? ' <span class="ip-flag early drift" title="ЦОД изменил состав досрочного направления после назначения — откройте назначение">состав изменён</span>' : '');
  // early — досрочное направление (kernel/earlyInspection.js): пометка того же цвета, что значок реестра.
  const EARLY_FLAG = '<span class="ip-flag early" title="Досрочно направлен на осмотр — статус карточки не меняется">досрочно</span>';
  const objCell = (s, sub, flag = '', early = false) => `<span class="ip-obj"><span class="ip-obj-t">${esc(s.title || '—')}${early ? ` ${EARLY_FLAG}` : ''}${flag ? ` <span class="ip-flag">${esc(flag)}</span>` : ''}</span>
    <span class="ip-obj-s">${esc(sub)}</span></span>`;
  const more = (n, total) => (total > n ? `<div class="ip-more"><span>Показаны первые ${n} из ${total}</span>
    <button class="btn btn-ghost btn-sm" data-ip-more>Показать ещё ${Math.min(total - n, STEP)}</button></div>` : '');
  const search = (ph) => `<span class="isearch">${SEARCH_ICON}<input data-ip-q value="${esc(view.q)}" autocomplete="off" placeholder="${esc(ph)}" aria-label="Поиск">
    ${view.q ? '<button class="isearch-clear" data-ip-q-clear title="Очистить" aria-label="Очистить поиск">×</button>' : ''}</span>`;
  const personSelect = (attr, value, label) => `<select class="select ip-filter" ${attr} aria-label="${label}"><option value="">Все осмотрщики</option>
    ${people.map((p) => `<option value="${esc(p.name)}" ${value === p.name ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;

  // --- осмотрщики: набор, области ------------------------------------------------
  // Пометка увольнения (пользователь 07.12.2026): уволен — с какого дня; увольнение впереди — его дата.
  const firedBadge = (p) => (!p ? '' : p.fired ? `<span class="ip-badge off">уволен${p.firedDate ? ` с ${esc(fmtDate(p.firedDate))}` : ''}</span>`
    : p.firedSoon ? `<span class="ip-badge away">увольнение ${esc(fmtDate(p.firedDate))}</span>` : '');
  const personRow = (name) => people.find((x) => x.name === name);
  const myPeople = () => new Set(people.filter((p) => profileOf(p.name).manager === session.state.person).map((p) => p.name));
  // Кого можно назначить (решение пользователя 05.11.2026 «Мои — и в выборе»): при «Мои» — закреплённые за
  // вошедшим регионалом и он сам (регионал может быть исполнителем), при «Все» — любой; уволенных нет.
  // keep — уже выбранный в назначении человек остаётся в выборе, даже если он не «свой».
  const pickable = (keep = '') => {
    const mine = myPeople();
    const me = session.state.person;
    return people.filter((p) => p.name === keep || (!p.fired && (view.peopleMode === 'all' || mine.has(p.name) || p.name === me)));
  };
  // Общий срез (ТЗ tz-ekran-regionalov-odna-stroka-menyu-obschiy-srez-planirovanie-den-os, 17.11.2026): чьи
  // осмотрщики, область, учреждение — один на все разделы, переживает переходы и лежит в адресе страницы.
  // Объект — по своей области (ЕНИ) и учреждению; человек — «Мои» и области профиля. Учреждение — по части
  // названия: регионал набирает, как привык по папкам ЦОД («ДЭП», «Дөбөлү ао»).
  const instHit = (name) => !view.inst.trim() || String(name || '').toLowerCase().includes(view.inst.trim().toLowerCase());
  const objInSlice = (s) => !!s && (!view.region || sameZone(regionOf(s), view.region)) && instHit(s.institution);
  const personInSlice = (name, mine = myPeople()) => {
    if (!name) return true;
    if (view.peopleMode === 'mine' && !mine.has(name)) return false;
    const p = people.find((x) => x.name === name);
    return !view.region || !p || p.regions.some((r) => sameZone(r, view.region));
  };
  // Уведомление в срезе — по осмотрщику и по объекту (область, учреждение); колокольчик, лента и «Сегодня» считают
  // одинаково (аудит 24.11.2026: колокольчик считал без среза, лента — только по осмотрщику).
  const noteInSlice = (n, mine = myPeople()) => personInSlice(n.person, mine) && (!n.obj || !all || !all.get(n.obj) || objInSlice(all.get(n.obj)));
  const ofMineOnly = (name, mine = myPeople()) => view.peopleMode !== 'mine' || !name || mine.has(name);
  function visiblePeople() {
    const mine = myPeople();
    const list = people.filter((p) => (view.peopleMode === 'all' || mine.has(p.name)) && (!view.region || p.regions.some((r) => sameZone(r, view.region))));
    return view.peopleSort === 'free'
      ? list.slice().sort((a, b) => b.free - a.free || a.live - b.live || a.name.localeCompare(b.name, 'ru'))
      : list;
  }

  // ===================== раздел «Назначения» ======================================
  // Решения пользователя 12.10.2026 (запись графа upravlenie-osmotrschikami-
  // instrumenty): «К назначению» — выезды по месту (объекты по городу и
  // району, горящие сверху, группа отмечается целиком), слева — фильтры со
  // счётчиками; «Назначено» — по осмотрщикам, с быстрыми отборами и массовыми
  // действиями; в панели — «Кого назначить» и доступность на 10 дней.

  // Покрытие ОИ: полоса «осмотрено · назначено · свободно» и подпись.
  function covCell(c) {
    const pc = (n) => `${Math.round((n / c.total) * 100)}%`;
    // Опись без объекта (model.invCoverage): покрытие — по позициям описи.
    if (c.held) {
      return `<span class="ip-cov" title="${esc(`Позиции: осмотрено ${c.done} из ${c.total}`)}"><span class="ip-cov-bar">
        ${c.done ? `<i class="k-done" style="width:${pc(c.done)}"></i>` : ''}</span>
      <span class="ip-cov-t">${c.done ? `осм. ${c.done} из ${c.total}` : `${c.total} поз.`}</span></span>`;
    }
    const tip = `ОИ: осмотрено ${c.done}, назначено ${c.live}, свободно ${c.free} из ${c.total}`;
    return `<span class="ip-cov" title="${esc(tip)}"><span class="ip-cov-bar">
        ${c.done ? `<i class="k-done" style="width:${pc(c.done)}"></i>` : ''}${c.live ? `<i class="k-plan" style="width:${pc(c.live)}"></i>` : ''}</span>
      <span class="ip-cov-t">${c.state === 'none' ? `${c.total}` : `своб. ${c.free} из ${c.total}`}</span></span>`;
  }
  const dueCell = (s) => (s.deadline
    ? `<span class="ip-due due-${s.due}" title="Крайний срок осмотра">${esc(fmtDate(s.deadline))}</span>`
    : '<span class="ip-muted">—</span>');

  // --- гибкие отборы (решение пользователя 13.10.2026; запись графа
  // gibkie-otbory-fasety-diapazony-nabory) ---------------------------------
  //
  // Колонка слева: наборы отборов → фасеты (несколько значений, «или» внутри,
  // «и» между) → диапазоны. Над списком — строка применённых отборов
  // «чипами» с «Сбросить все». Практики: Baymard (несколько значений в
  // фасете, диапазон — полями ввода), PatternFly (чипы, когда значений
  // несколько), Bright/saasui (главное сразу, остальное — «Ещё»), Basis,
  // Cloudscape, Connective One (наборы: сохранить, обновить, удалить; поиск в
  // набор не входит).
  const FACET_SHOW = 6;
  const facetMore = new Set();     // фасеты, раскрытые «Ещё N»
  let setNaming = false;           // строка «Название набора» открыта
  let facetsOpen = false;          // узкая раскладка: колонка отборов раскрыта
  const fdefs = (tab) => (tab === 'queue' ? [QUEUE_FACETS, QUEUE_RANGES] : [ASSIGNED_FACETS, ASSIGNED_RANGES]);
  const curFilter = () => (view.tab === 'queue' ? view.qf : view.af);
  const setFilter = (f) => { if (view.tab === 'queue') view.qf = f; else view.af = f; };
  function norm(f) {
    const facets = Object.fromEntries(Object.entries(f.facets || {}).filter(([, v]) => v && v.length).map(([k, v]) => [k, [...v].sort()]).sort());
    const ranges = Object.fromEntries(Object.entries(f.ranges || {}).filter(([, r]) => r && (r[0] || r[1])).sort());
    return { facets, ranges };
  }
  const sameFilter = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b));

  function facetBlockHTML(fv) {
    const cur = curFilter().facets[fv.key] || [];
    if (!fv.items.length || (fv.items.length < 2 && !cur.length)) return '';
    const open = facetMore.has(fv.key);
    // Отмеченные — всегда на виду, даже если по числу ниже порога.
    const shown = open ? fv.items : fv.items.filter((it, i) => i < FACET_SHOW || cur.includes(it[0]));
    const rest = fv.items.length - shown.length;
    return `<section class="ip-facet" aria-label="${esc(fv.title)}"><h3>${esc(fv.title)}${cur.length ? ` <button class="ip-fclear" data-ip-fclear="${esc(fv.key)}" title="Снять отметки «${esc(fv.title)}»" aria-label="Снять отметки «${esc(fv.title)}»">×</button>` : ''}</h3>
      ${shown.map(([k, label, n]) => {
        const on = cur.includes(k);
        return `<button class="ip-fopt ${on ? 'on' : ''} ${n ? '' : 'zero'}" data-ip-ff="${esc(fv.key)}" data-ip-fv="${esc(k)}" aria-pressed="${on}">
        <i class="ip-fck" aria-hidden="true"></i><span>${esc(label)}</span><b>${n}</b></button>`;
      }).join('')}
      ${rest > 0 || open ? `<button class="ip-fmore" data-ip-fmore="${esc(fv.key)}" aria-expanded="${open}">${open ? 'Свернуть' : `Ещё ${rest}`}</button>` : ''}
    </section>`;
  }

  function rangeBlockHTML(d, rows) {
    const r = curFilter().ranges[d.key] || ['', ''];
    const vals = rows.map((x) => d.val(x)).filter((v) => v !== '' && v != null);
    if (!vals.length && !(r[0] || r[1])) return '';
    const date = d.kind === 'date';
    const nums = date ? [] : vals.map(Number);
    const ph = date || !nums.length ? ['', ''] : [String(Math.floor(Math.min(...nums))), String(Math.ceil(Math.max(...nums)))];
    const inp = (i, lab) => `<label class="ip-frange-f"><span>${lab}</span><input class="input" type="${date ? 'date' : 'number'}" ${date ? '' : 'min="0" inputmode="numeric"'}
        data-ip-fr="${esc(d.key)}" data-ip-fr-i="${i}" value="${esc(r[i] || '')}" placeholder="${esc(ph[i])}" aria-label="${esc(d.title)} — ${lab}"></label>`;
    return `<section class="ip-facet ip-frange ${date ? 'is-date' : ''}" aria-label="${esc(d.title)}"><h3>${esc(d.title)}${r[0] || r[1] ? ` <button class="ip-fclear" data-ip-frclear="${esc(d.key)}" title="Сбросить «${esc(d.title)}»" aria-label="Сбросить «${esc(d.title)}»">×</button>` : ''}</h3>
      <div class="ip-frange-row">${inp(0, date ? 'с' : 'от')}${inp(1, date ? 'по' : 'до')}</div></section>`;
  }

  // Наборы отборов: применить, обновить изменённый, сохранить как новый,
  // удалить. Число — сколько строк подходит под набор сейчас.
  function setsHTML(rows, text) {
    const tab = view.tab;
    const [facets, ranges] = fdefs(tab);
    const list = view.sets[tab] || [];
    const cur = list.find((x) => x.id === view.setCur[tab]);
    const f = curFilter();
    const dirty = cur && !sameFilter(cur.f, f);
    const can = filterActive(f);
    return `<section class="ip-facet ip-sets" aria-label="Наборы отборов"><h3>Наборы отборов</h3>
      ${list.length ? list.map((x) => {
        const on = !!cur && cur.id === x.id;
        const n = applyFilter(rows, facets, ranges, x.f, text).length;
        return `<div class="ip-set ${on ? 'on' : ''}"><button class="ip-fopt ${on ? 'on' : ''}" data-ip-set="${esc(x.id)}" aria-pressed="${on}">
          <span>${esc(x.name)}</span><b>${n}</b></button><button class="ip-set-x" data-ip-set-del="${esc(x.id)}" title="Удалить набор «${esc(x.name)}»" aria-label="Удалить набор «${esc(x.name)}»">×</button></div>`;
      }).join('') : '<p class="ip-hint ip-sets-empty">Отметьте отборы и сохраните — набор включается одним щелчком.</p>'}
      ${dirty ? `<button class="btn btn-ghost btn-sm ip-set-upd" data-ip-set-update>Обновить «${esc(cur.name)}»</button>` : ''}
      ${setNaming ? `<div class="ip-set-new"><input class="input" data-ip-set-name maxlength="40" placeholder="Название набора" aria-label="Название набора">
          <button class="btn btn-primary btn-sm" data-ip-set-save>Сохранить</button></div>`
        : `<button class="btn btn-ghost btn-sm ip-set-add" data-ip-set-new ${can ? '' : 'disabled'} title="${can ? 'Сохранить текущие отборы набором' : 'Сначала отметьте отборы — сохранять пока нечего'}">Сохранить набор…</button>`}
    </section>`;
  }

  function filtersHTML(rows, text) {
    const [facets, ranges] = fdefs(view.tab);
    const fvs = facetValues(rows, facets, ranges, curFilter(), text);
    const f = curFilter();
    const n = Object.values(f.facets).reduce((k, v) => k + (v ? v.length : 0), 0) + Object.values(f.ranges).filter((r) => r && (r[0] || r[1])).length;
    return `<aside class="ip-facets ${facetsOpen ? 'open' : ''}" aria-label="Отборы">
      <button class="ip-facets-toggle" data-ip-ftoggle aria-expanded="${facetsOpen}">${facetsOpen ? '▾' : '▸'} Отборы${n ? ` <b>${n}</b>` : ''}</button>
      ${setsHTML(rows, text)}
      ${fvs.map(facetBlockHTML).join('')}
      ${ranges.map((d) => rangeBlockHTML(d, rows)).join('')}
    </aside>`;
  }

  // Пилюли типов над списком (пользователь 04.12.2026: «надо настроить фильтрацию на экране регионалов. В том числе по
  // типам», ответ «По каждому типу ОЦ»): тот же отбор «Тип ОЦ», одним щелчком — один тип; «Все» снимает отбор. Число —
  // строк типа при остальных отборах. Порядок — порядок типов в системе, описи последними.
  function typePillsHTML(rows, text) {
    const [facets, ranges] = fdefs(view.tab);
    const fv = facetValues(rows, facets, ranges, curFilter(), text).find((x) => x.key === 'type');
    if (!fv) return '';
    const n = new Map(fv.items.map(([k, , c]) => [k, c]));
    const order = [...sortedTypes().map((t) => [t.manifest.id, t.manifest.shortLabel || t.manifest.label]), [INV_TYPE, 'Описи']]
      .filter(([k]) => n.has(k));
    if (order.length < 2) return '';
    const cur = curFilter().facets.type || [];
    const all = applyFilter(rows, facets, ranges, curFilter(), text, 'type').length;
    const pill = (k, label, c) => {
      const on = k ? cur.length === 1 && cur[0] === k : !cur.length;
      return `<button type="button" class="itab${on ? ' on' : ''}" role="tab" aria-selected="${on}" data-ip-type="${esc(k)}">${esc(label)} <b>${c}</b></button>`;
    };
    return `<div class="itabs ip-types" data-glide="ip-types" role="tablist" aria-label="Тип">${pill('', 'Все', all)}${order.map(([k, l]) => pill(k, l, n.get(k) || 0)).join('')}</div>`;
  }

  // Строка применённых отборов над списком: у каждого — «×», в конце —
  // «Сбросить все»; переносится, ничего не обрезается краем.
  function chipsHTML(rows) {
    const [facets, ranges] = fdefs(view.tab);
    const f = curFilter();
    const labels = new Map(facetValues(rows, facets, ranges, f, '').map((fv) => [fv.key, new Map(fv.items.map((it) => [it[0], it[1]]))]));
    const chips = filterChips(f, facets, ranges, (d, v) => (labels.get(d.key) && labels.get(d.key).get(v)) || v);
    if (!chips.length) return '';
    return `<div class="ip-chips" role="group" aria-label="Применённые отборы">
      ${chips.map((c) => `<span class="ip-chip">${esc(c.text)}<button data-ip-chip-x="${esc(c.kind)}|${esc(c.key)}|${esc(c.value || '')}" aria-label="Убрать отбор «${esc(c.text)}»" title="Убрать">×</button></span>`).join('')}
      <button class="ip-chips-reset" data-ip-freset>Сбросить все</button></div>`;
  }

  // Пустота очереди — честно и с выходом (практика APCS «три состояния
  // блока»): отборы сузили — «Сбросить отборы»; очередь пуста — почему и
  // куда дальше.
  // Группы очереди: по месту выезда или по учреждению — как папки ЦОД «<код>. <учреждение>» (ТЗ 17.11.2026).
  // Ключ группы — g.place: свёртка и отметка группы работают одинаково для обоих видов.
  // «По осмотрщику» — всегда по учреждениям: учреждения его областей, у учреждения — объекты.
  const byPerson = () => view.section === 'assign' && view.tab === 'queue' && view.qMode === 'person';
  const qGroupOf = () => (byPerson() ? 'inst' : view.qGroup);
  const groupKey = (s) => (qGroupOf() === 'inst' ? 'inst:' + (s.institution || '') : s.place);
  const ru = (x, y) => String(x || '').localeCompare(String(y || ''), 'ru');
  const QSORT = {
    due: (a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999'),
    addr: (a, b) => ru(a.title, b.title),
    type: (a, b) => ru(a.typeLabel, b.typeLabel),
    inst: (a, b) => ru(a.podved || a.institution, b.podved || b.institution),
    eni: (a, b) => ru(a.eniAll || a.eni, b.eniAll || b.eni),
    docs: (a, b) => ((b.metrics && b.metrics.docs) || 0) - ((a.metrics && a.metrics.docs) || 0),
    sentNew: (a, b) => String(b.sentAt || '').localeCompare(String(a.sentAt || '')),
    sentOld: (a, b) => (a.sentAt || '9999').localeCompare(b.sentAt || '9999'),
    area: (a, b) => ((b.metrics && b.metrics.area) || 0) - ((a.metrics && a.metrics.area) || 0),
    free: (a, b) => b.cov.free - a.cov.free,
  };
  // Обратный порядок — с тем же «пустое в конце» не возится: макет, порядок строк — как прочитано.
  const qCmp = () => { const c = QSORT[view.qSort]; if (!c) return null; return view.qDir === 'desc' ? (a, b) => c(b, a) : c; };
  // Показанная часть очереди: без группировки — сначала порядок, потом первые N (иначе сортировалась бы только
  // первая порция).
  const byDue = (a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999');
  const queueShown = (rows) => (qGroupOf() === 'none' ? rows.slice().sort(qCmp() || byDue) : rows).slice(0, Math.max(view.shown, STEP));
  function queueGroups(rows) {
    const cmp = qCmp();
    // Без группировки — одним списком в выбранном порядке («Если фильтра нет — вперемешку»).
    if (qGroupOf() === 'none') return [{ place: '__all', flat: true, rows, free: 0, nearest: '9999' }];
    const gs = queueGroups0(rows);
    if (cmp) gs.forEach((g) => g.rows.sort(cmp));
    return gs;
  }
  function queueGroups0(rows) {
    if (qGroupOf() !== 'inst') return tripGroups(rows);
    const by = new Map();
    rows.forEach((s) => { const k = groupKey(s); if (!by.has(k)) by.set(k, []); by.get(k).push(s); });
    const minDue = (list) => list.map((s) => s.deadline).filter(Boolean).sort()[0] || '9999';
    return [...by.entries()].map(([k, list]) => {
      const name = k.slice(5);
      const code = instCode(name);
      return {
        place: k, title: name ? (code ? code + '. ' : '') + name : 'Учреждение не указано',
        where: [...new Set(list.map((s) => s.place).filter(Boolean))],
        rows: list.sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999') || String(a.place).localeCompare(String(b.place), 'ru')),
        free: list.reduce((n, s) => n + s.cov.free, 0),
        nearest: minDue(list),
      };
    }).sort((a, b) => a.nearest.localeCompare(b.nearest) || b.free - a.free || a.title.localeCompare(b.title, 'ru'));
  }
  function queueHTML(rows, total) {
    if (!rows.length) {
      if (!total) {
        return `<div class="ip-emptystate"><b>Очередь пуста</b>
          <p>Все объекты в статусе «Удостоверен по документам» назначены целиком. Новые появятся здесь, когда ЦОД удостоверит объекты.</p>
          <button class="btn btn-primary btn-sm" data-ip-tab="assigned">Открыть «Назначено»</button></div>`;
      }
      return `<div class="ip-emptystate"><b>Под отборы ничего не подошло</b>
        <p>В очереди ${total} — отборы и поиск их скрыли.</p>
        <button class="btn btn-primary btn-sm" data-ip-qreset>Сбросить отборы</button></div>`;
    }
    const groups = queueGroups(queueShown(rows));
    const allKeys = (g) => g.rows.map((s) => s.typeId + '|' + s.id);
    // «Без группировки»: строк групп нет — «Отметить показанные» в заголовке (было до 12.10.2026, data-ip-all).
    // Без карты (пользователь 07.12.2026: «Карта теперь не фон - а опция») — обычная таблица со столбцами и шапкой:
    // вид, учреждение и ЕНИ — своими столбцами, а не строкой под адресом; заголовок — порядок по столбцу.
    const wide = !view.planMap;
    const ncol = wide ? 9 : 6;
    const sortTh = (k, label, tip, cls = '') => {
      const on = view.qSort === k;
      const dir = on ? (view.qDir === 'desc' ? 'descending' : 'ascending') : 'none';
      return `<th class="${cls}" title="${esc(tip)}" aria-sort="${dir}"><button type="button" class="ip-sortb${on ? ' on' : ''}" data-ip-qsort-col="${k}">${esc(label)}<span aria-hidden="true">${on ? (view.qDir === 'desc' ? '▼' : '▲') : ''}</span></button></th>`;
    };
    const flatAllHTML = (ks) => `<input type="checkbox" data-ip-all ${ks.length && ks.every((k) => checked.has(k)) ? 'checked' : ''} aria-label="Отметить показанные" title="Отметить показанные">`;
    return `<div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-grouped${wide ? ' ip-wide' : ''}">
      <colgroup><col class="c-check"><col class="c-date"><col class="c-addr">${wide ? '<col class="c-kind"><col class="c-inst"><col class="c-eni">' : ''}<col class="c-docs"><col class="c-cov"><col class="c-x"></colgroup>
      <thead><tr><th class="c-check">${groups.length === 1 && groups[0].flat ? flatAllHTML(allKeys(groups[0])) : ''}</th>${sortTh('due', 'Срок', 'Крайний срок осмотра', 'num')}
        ${sortTh('addr', 'Объект', wide ? 'Адрес' : 'Адрес; ниже — тип ОЦ, учреждение, ЕНИ')}${wide ? `${sortTh('type', 'Вид', 'Тип ОЦ')}${sortTh('inst', 'Учреждение', 'Учреждение; у описи — подведомственное')}${sortTh('eni', 'ЕНИ', 'ЕНИ объекта и его ОИ')}` : ''}
        ${sortTh('docs', 'Док.', 'Документов у объекта и его ОИ', 'num')}${sortTh('free', 'ОИ', 'Объекты имущества: осмотрено · назначено · свободно')}<th class="c-x"></th></tr></thead>
      ${groups.map((g) => {
        const keys = allKeys(g);
        const allOn = keys.every((k) => checked.has(k));
        const open = !collapsed.has(g.place);
        return `<tbody class="ip-grp-body">${g.flat ? '' : `<tr class="ip-grp">
            <td class="c-check"><input type="checkbox" data-ip-gcheck="${esc(g.place)}" ${allOn ? 'checked' : ''} aria-label="${qGroupOf() === 'inst' ? 'Отметить объекты учреждения' : 'Отметить выезд целиком'}" title="${qGroupOf() === 'inst' ? 'Отметить объекты учреждения' : 'Отметить выезд целиком'}"></td>
            <td colspan="${ncol - 1}"><button class="ip-grp-t" data-ip-gtoggle="${esc(g.place)}" aria-expanded="${open}">
              <span class="ip-grp-chev">${open ? '▾' : '▸'}</span><b>${esc(g.title || g.place)}</b>
              ${g.where ? `<span class="ip-grp-where">${esc(g.where.slice(0, 3).join(', '))}${g.where.length > 3 ? ` и ещё ${g.where.length - 3}` : ''}</span>` : ''}
              <span>${[g.rows.length - g.invs ? `${g.rows.length - g.invs} ${plural(g.rows.length - g.invs, 'объект', 'объекта', 'объектов')} · свободных ОИ ${g.free}` : '', g.invs ? `${g.invs} ${plural(g.invs, 'опись', 'описи', 'описей')}` : ''].filter(Boolean).join(' · ')}</span>
              ${g.nearest !== '9999' ? `<span class="ip-due due-${dueOf(g.nearest)}">срок с ${esc(fmtDate(g.nearest))}</span>` : ''}</button></td></tr>`}
          ${open || g.flat ? g.rows.map((s) => {
            const k = s.typeId + '|' + s.id;
            return `<tr data-ip-row="${esc(k)}" draggable="true" data-cov="${s.cov.state}" class="${current === k ? 'cur' : ''} ${checked.has(k) ? 'sel' : ''}" aria-selected="${current === k}">
              <td class="c-check"><input type="checkbox" data-ip-check="${esc(k)}" ${checked.has(k) ? 'checked' : ''} aria-label="Отметить"></td>
              <td class="num">${dueCell(s)}</td>
              <td>${isInvRow(s) ? objCell(s, [wide ? '' : s.typeLabel, wide ? '' : s.podved || s.institution, s.cov.held.length ? `выдана: ${[...new Set(s.cov.held.map((h) => h.person))].join(', ')}` : 'не выдана'].filter(Boolean).join(' · ')) : objCell(s, [wide ? '' : s.typeLabel, wide ? '' : s.institution, wide ? '' : s.eniAll || s.eni, s.sentAt ? `${s.early ? 'направлен досрочно' : 'на осмотр с'} ${fmtDate(s.sentAt)}` : ''].filter(Boolean).join(' · '), s.partial ? 'осмотр начат ранее' : '', s.early)}</td>
              ${wide ? `<td class="ip-td-kind">${esc(s.typeLabel || '')}</td><td class="ip-td-inst">${esc((isInvRow(s) ? s.podved || s.institution : s.institution) || '—')}</td><td class="ip-td-eni mono">${esc((isInvRow(s) ? '' : s.eniAll || s.eni) || '—')}</td>` : ''}
              <td class="num ip-td-docs">${(s.metrics && s.metrics.docs) || '—'}</td>
              <td>${covCell(s.cov)}</td><td class="ip-td-x"><button type="button" class="ip-xbtn" data-ip-expand="${esc(k)}" aria-expanded="${opened.has(k)}" title="${opened.has(k) ? 'Свернуть' : 'Подробности'}" aria-label="${opened.has(k) ? 'Свернуть подробности' : 'Подробности'}">${opened.has(k) ? '▴' : '▾'}</button></td>
            </tr>${opened.has(k) ? `<tr class="ip-xrow"><td></td><td colspan="${ncol - 1}">${rowFactsHTML(s)}</td></tr>` : ''}`;
          }).join('') : ''}</tbody>`;
      }).join('')}
    </table></div></div>${more(Math.min(rows.length, Math.max(view.shown, STEP)), rows.length)}`;
  }

  // Подробности строки очереди — раскрытием на месте, по желанию (пользователь 05.12.2026: «детали можно посмотреть
  // не в меню справа, а открыв детализацию в таблице слева. По желанию, а не навязывать»). Только сведения объекта.
  function rowFactsHTML(s) {
    const m = s.metrics || {};
    const inv = isInvRow(s);
    const contacts = inv ? [] : onSiteContacts(s.typeId, s.id);
    const rows = [
      ['ЕНИ', s.eniAll || s.eni], ['Вид', s.typeLabel], ['Учреждение', inv ? s.podved || s.institution : s.institution], ['Место', s.place],
      ['Срок', fmtDate(s.deadline)], [s.early ? 'Направлен досрочно' : 'На осмотре с', fmtDate(s.sentAt)],
      ['Площадь', m.area ? `${Number(m.area).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} м²` : ''], ['Документов', m.docs ? String(m.docs) : ''],
      inv ? ['Позиций', s.cov && s.cov.total ? String(s.cov.total) : ''] : ['ОИ', s.cov && s.cov.total ? `${s.cov.total} · свободно ${s.cov.free}` : ''],
      ['Контакт на месте', contacts[0] ? [contacts[0].name, contacts[0].phone].filter(Boolean).join(' · ') : ''],
    ].filter(([, v]) => v);
    return `<dl class="ip-xfacts">${rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>
      ${inv ? '' : `<p class="ip-xlinks"><a href="${esc(build({ typeId: s.typeId, ocId: s.id }))}">Карточка объекта</a></p>`}`;
  }
  // Строка выбора внизу рамки и попап назначения над ней (вариант 8 канвы): в очереди — сколько и чего выбрано,
  // «Назначить» открывает панель назначения попапом; в «Назначено» — выбранное назначение.
  function selBrief(keys) {
    const ss = keys.map((k) => all.get(k)).filter(Boolean);
    const inv = ss.filter((s) => isInvRow(s)).length;
    const eq = ss.filter((s) => s.typeId === 'mechanisms').length;
    const oc = ss.length - inv - eq;
    const places = [...new Set(ss.map((s) => s.city || s.place).filter(Boolean))];
    return [oc ? `${oc} ОЦ` : '', eq ? `${eq} обор.` : '', inv ? `${inv} ${plural(inv, 'опись', 'описи', 'описей')}` : '',
      places.length ? places.slice(0, 2).join(', ') + (places.length > 2 ? ` и ещё ${places.length - 2}` : '') : ''].filter(Boolean).join(' · ');
  }
  function planFootHTML(picking) {
    const q = view.tab === 'queue';
    const n = checked.size;
    let info = '';
    let label = 'Назначить';
    let can = false;
    if (picking) info = 'Выберите осмотрщика';
    else if (q) {
      info = n ? selBrief([...checked.keys()]) : 'Щелчок — выбрать или снять · Shift — диапазон · на карте — рамка правой кнопкой';
      const fio = String(view.assignPerson || '').split(/\s+/);
      const short = fio[0] + (fio[1] ? ` ${fio[1][0]}.` : '');
      label = `Назначить${n > 1 ? ' ' + n : ''}${byPerson() && view.assignPerson ? ` · ${short}` : ''}`;
      can = n > 0;
    } else {
      const a = view.aPerson ? paneAssign() : allAssignments().find((x) => x.id === peek);
      const s = a && all.get(a.typeId + '|' + a.ocId);
      info = s ? [s.title, a.person, a.plannedAt ? `план ${fmtDate(a.plannedAt)}` : ''].filter(Boolean).join(' · ') : 'Выберите назначение в списке или на карте';
      label = 'Назначение';
      can = !!s;
    }
    const pop = planPop && can ? `<div class="ip-plan-pop">${detail.length ? detailHTML(all, people, allAssignments(), detail) : pane()}</div>` : '';
    return `<footer class="ip-plan-foot">${n ? `<b>Выбрано ${n}</b><button type="button" class="btn btn-ghost btn-sm" data-ip-pick-clear>Снять выбор</button>` : ''}<span class="ip-plan-info">${esc(info)}</span>
      ${picking ? '' : `<button type="button" class="btn btn-primary btn-sm ip-plan-go" data-ip-plan-pop aria-expanded="${!!pop}" ${can ? '' : 'disabled'}>${esc(label)} <span aria-hidden="true">${pop ? '▾' : '▴'}</span></button>`}</footer>${pop}`;
  }

  // «Назначено» — сначала сотрудник, потом его объекты (указание
  // пользователя 13.10.2026: «Лучше сделать выбор сотрудника и уже потом —
  // его объекты»; «Что если осмотрщиков будет 150?»). Первый уровень —
  // список сотрудников строкой на человека (ФИО, область, в работе,
  // просрочено, ближайший план), с поиском по фамилии, порядком и отбором
  // по области, своей прокруткой — держит любое их число. Второй — объекты
  // выбранного плоским списком по дате; «Переназначить все…» — одна кнопка
  // у выбранного. «Все назначения» — прежний общий список.
  // Что осматривается: часть ОИ — «3 из 5 ОИ»; весь объект — словами, а в карточке
  // панели (on-scene) не печатается: это обычный случай (разбор удобства 29.10.2026 —
  // одинокое «все» ничего не говорило).
  function oiScope(a, s) {
    return a.oiIds && a.oiIds.length
      ? `${a.oiIds.length} из ${(s.metrics && s.metrics.oiCount) || a.oiIds.length} ОИ`
      : '<span class="ip-oi-all">весь объект</span>';
  }
  // ЕНИ назначения (решение пользователя 05.11.2026 «Только назначенных ОИ»): свёртка ЕНИ назначенных ОИ
  // из самой записи; объект целиком — всех ОИ. Сводка реестра держала то один ЕНИ, то свёрнутый список
  // (eniAll подгружался позже) — номер менялся после перерисовки.
  const eniOfAssign = (a, s) => {
    const rec = a ? loadOcRecord(a.typeId, a.ocId) : null;
    const ids = a && a.oiIds && a.oiIds.length ? new Set(a.oiIds) : null;
    const codes = rec ? (rec.oi || []).filter((o) => !ids || ids.has(o.id)).map((o) => o.eni).filter(Boolean) : [];
    return foldEniList(codes) || (rec && rec.eni) || (s && (s.eniAll || s.eni)) || '';
  };
  function assignedRowHTML({ a, s }, inGroup = false) {
    const picks = assignedPickOf(a);
    const stall = stallOf(a);
    const who = view.aPerson === '*' ? a.person : '';
    const off = firedConflict(a) ? '<span class="ip-flag fired" title="Осмотрщик уволен к плановой дате — переназначьте или снимите">уволен</span>' : '';
    const obj = inGroup
      ? `<span class="ip-obj"><span class="ip-obj-t">${esc(addrRest(s) || s.typeLabel || 'Объект целиком')}${a.early ? ` ${EARLY_FLAG}` : ''}</span>
        <span class="ip-obj-s">${esc([who, addrRest(s) ? s.typeLabel : '', s.institution, eniOfAssign(a, s)].filter(Boolean).join(' · '))}</span></span>`
      : objCell(s, [who, s.typeLabel, s.institution, eniOfAssign(a, s)].filter(Boolean).join(' · '), '', !!a.early);
    return `<tr data-ip-row="${esc(a.id)}" draggable="true" class="${inGroup ? 'ip-in-grp' : ''} ${current === a.id ? 'cur' : ''} ${checked.has(a.id) ? 'sel' : ''}" aria-selected="${current === a.id}">
      <td class="c-check"><input type="checkbox" data-ip-acheck="${esc(a.id)}" ${checked.has(a.id) ? 'checked' : ''} aria-label="Отметить"></td>
      <td class="num ${picks.has('late') ? 'ip-late' : ''}">${esc(fmtDate(a.plannedAt) || '—')}</td>
      <td>${obj}</td>
      <td>${oiScope(a, s)}</td>
      <td class="num ip-td-docs" title="Выдано осмотрщику: документов ${(a.docs || []).length}, описей ${(a.inventories || []).length}">${(a.docs || []).length + (a.inventories || []).length || '—'}</td>
      <td><span class="ip-state st-${esc(a.state)}">${esc(stateLabel(a))}</span>${driftFlag(a)}
        ${stall ? `<span class="ip-flag" title="Зависло">${esc(stall)}</span>` : ''}
        ${off || (picks.has('away') ? `<span class="ip-flag away" title="Плановая дата — нерабочий день осмотрщика">${esc(workdayOf(a.person, a.plannedAt).reason)}</span>` : '')}</td>
    </tr>`;
  }
  // Группа назначений одного адреса. Одно назначение — обычной строкой, без
  // заголовка: группа нужна там, где адрес повторяется.
  function assignedGroupHTML(g) {
    if (g.rows.length < 2) return `<tbody>${assignedRowHTML(g.rows[0])}</tbody>`;
    const ids = g.rows.map((r) => r.a.id);
    const allOn = ids.every((id) => checked.has(id));
    const span = g.days.length > 1 ? `${fmtDate(g.days[0]).slice(0, 5)}–${fmtDate(g.days[g.days.length - 1]).slice(0, 5)}` : (g.days[0] ? fmtDate(g.days[0]) : 'без даты');
    const flags = [g.days.length > 1 ? `<span class="ip-flag ip-grp-flag" title="Назначения одного адреса стоят на разные дни">${g.days.length} ${plural(g.days.length, 'день', 'дня', 'дней')}</span>` : '',
      g.persons.length > 1 ? `<span class="ip-flag ip-grp-flag" title="Адрес поделён между осмотрщиками">${g.persons.length} ${plural(g.persons.length, 'осмотрщик', 'осмотрщика', 'осмотрщиков')}</span>` : ''].join('');
    return `<tbody class="ip-grp-body ip-agrp"><tr class="ip-grp">
        <td class="c-check"><input type="checkbox" data-ip-adcheck="${esc(g.addr)}" ${allOn ? 'checked' : ''} aria-label="Отметить все назначения адреса" title="Отметить все назначения адреса"></td>
        <td colspan="5"><span class="ip-agrp-t"><b>${esc(g.addr)}</b>
          <span>${g.rows.length} ${plural(g.rows.length, 'назначение', 'назначения', 'назначений')} · ${esc(span)}</span>${flags}</span></td></tr>
      ${g.rows.map((r) => assignedRowHTML(r, true)).join('')}</tbody>`;
  }
  function assignedPeopleHTML(rows) {
    const by = new Map();
    rows.forEach((r) => {
      const v = by.get(r.a.person) || { n: 0, next: '' };
      v.n += 1;
      if (r.a.plannedAt && (!v.next || r.a.plannedAt < v.next)) v.next = r.a.plannedAt;
      by.set(r.a.person, v);
    });
    const q = String(view.q || '').trim().toLowerCase();
    const list = people.filter((p) => by.has(p.name) || (!p.fired && p.live && personInSlice(p.name)))
      .filter((p) => !q || p.name.toLowerCase().includes(q))
      .map((p) => ({ p, v: by.get(p.name) || { n: 0, next: '' } }))
      .sort((x, y) => (view.aSort === 'name' ? x.p.name.localeCompare(y.p.name, 'ru')
        : view.aSort === 'load' ? (y.v.n - x.v.n) || x.p.name.localeCompare(y.p.name, 'ru')
          : (y.p.late - x.p.late) || (y.v.n - x.v.n) || x.p.name.localeCompare(y.p.name, 'ru')));
    const opt = (v, l, cur) => `<option value="${esc(v)}" ${cur === v ? 'selected' : ''}>${esc(l)}</option>`;
    return `<div class="ip-apeople-bar">
        <select class="select" data-ip-asort aria-label="Порядок сотрудников">${opt('late', 'Сначала с просрочкой', view.aSort)}${opt('load', 'По загрузке', view.aSort)}${opt('name', 'По имени', view.aSort)}</select>
      </div>
      <ul class="ip-apeople" aria-label="Сотрудники с назначениями">
        <li><button class="ip-aperson ip-aperson-all" data-ip-aperson="*"><span class="ip-aperson-t"><b>Все назначения</b></span><span class="ip-aperson-n"><b>${rows.length}</b></span></button></li>
        ${list.length ? list.map(({ p, v }) => `<li><button class="ip-aperson" data-ip-aperson="${esc(p.name)}">
          <span class="ip-aperson-t"><b>${esc(p.name)}${firedBadge(p)}</b><span>${esc((p.regions || []).join(', ') || 'область не указана')}${v.next ? ` · ближайший план ${esc(fmtDate(v.next))}` : ''}${p.away ? ` · ${esc(p.away.label.toLowerCase())} до ${esc(fmtDate(p.away.to))}` : ''}</span></span>
          <span class="ip-aperson-n"><b>${v.n}</b>${p.late ? `<i class="ip-late">просрочено ${p.late}</i>` : `<i>в работе ${p.live}</i>`}</span></button></li>`).join('')
          : '<li class="ip-hint ip-empty">Под поиск и отбор никто не подошёл.</li>'}
      </ul>`;
  }
  function assignedHTML(rows) {
    if (!view.aPerson) return assignedPeopleHTML(rows);
    const one = view.aPerson !== '*';
    const mine = one ? rows.filter((r) => r.a.person === view.aPerson) : rows;
    const p = one ? (people.find((x) => x.name === view.aPerson) || { live: mine.length, late: 0, free: 0 }) : null;
    const others = people.filter((x) => !x.fired && x.name !== view.aPerson);
    const head = `<div class="ip-ahead">
        <button class="ip-aback" data-ip-aperson="">‹ Все сотрудники</button>
        <div class="ip-ahead-t"><b>${one ? `${esc(view.aPerson)}${firedBadge(personRow(view.aPerson))}` : 'Все назначения'}</b>
          <span>${mine.length}${one ? ` · в работе ${p.live}${p.late ? ` · <span class="ip-late">просрочено ${p.late}</span>` : ''} · свободно ${p.free} дн.` : ''}</span></div>
        ${one && mine.length ? (reassignGroup === view.aPerson ? `<span class="ip-grp-act"><select class="select" data-ip-rg-person aria-label="Кому переназначить"><option value="">— кому —</option>
            ${others.map((x) => `<option value="${esc(x.name)}">${esc(x.name)} · в работе ${x.live}</option>`).join('')}</select>
            <button class="btn btn-primary btn-sm" data-ip-rg-ok="${esc(view.aPerson)}">Переназначить ${mine.length}</button>
            <button class="btn btn-ghost btn-sm" data-ip-rg-cancel>Отмена</button></span>`
          : `<button class="btn btn-ghost btn-sm" data-ip-rg="${esc(view.aPerson)}">Переназначить все…</button>`) : ''}
      </div>`;
    if (!mine.length) {
      return head + (view.q || filterActive(view.af)
        ? `<div class="ip-emptystate"><b>Под отборы ничего не подошло</b><p>Отборы и поиск скрыли все назначения.</p>
          <button class="btn btn-primary btn-sm" data-ip-qreset>Сбросить отборы</button></div>`
        : '<p class="ip-hint ip-empty">Действующих назначений нет.</p>');
    }
    return `${head}<div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-grouped${view.planMap ? '' : ' ip-wide'}">
      <colgroup><col class="c-check"><col class="c-date"><col><col class="c-oi"><col class="c-docs"><col class="c-state"></colgroup>
      <thead><tr><th class="c-check"><input type="checkbox" data-ip-aall ${mine.every((r) => checked.has(r.a.id)) ? 'checked' : ''} aria-label="${one ? 'Отметить все назначения осмотрщика' : 'Отметить все назначения'}" title="${one ? 'Отметить все назначения осмотрщика' : 'Отметить все назначения'}"></th><th class="num" title="Плановая дата осмотра">План</th><th title="Адрес; ниже — тип ОЦ, учреждение, ЕНИ">Объект</th>
        <th title="Объекты имущества в назначении">ОИ</th><th class="num" title="Выдано осмотрщику документов и описей">Док.</th><th>Состояние</th></tr></thead>
      ${addrGroups(mine).map(assignedGroupHTML).join('')}
    </table></div></div>`;
  }

  // Строка массовых действий над отмеченными — в полосе инструментов.
  const CLEAR = '<button class="isearch-clear ip-checked-x" data-ip-bulk-clear title="Снять отметки" aria-label="Снять отметки">×</button>';
  function bulkHTML() {
    if (!checked.size) return '';
    if (view.tab === 'queue') {
      return `<span class="ip-bulk2">Отмечено <b>${checked.size}</b>${CLEAR}
        <input class="input" type="date" data-ip-dl-date aria-label="Крайний срок для отмеченных" title="Крайний срок для отмеченных">
        <button class="btn btn-ghost btn-sm" data-ip-dl-set>Поставить срок</button></span>`;
    }
    return `<div class="ip-bulk-c"><span class="ip-bulk2 ip-bulk-a"><span class="ip-bulk-n">Отмечено <b>${checked.size}</b>${CLEAR}</span>
      <span class="ip-bulk-pair"><select class="select" data-ip-ba-person aria-label="Кому переназначить"><option value="">— кому —</option>
        ${people.filter((p) => !p.fired).map((p) => `<option value="${esc(p.name)}">${esc(p.name)}</option>`).join('')}</select>
      ${bulkBtn('data-ip-ba-reassign', 'reassign', 'Переназначить')}</span>
      <span class="ip-bulk-pair"><input class="input" type="date" data-ip-ba-date aria-label="Новая плановая дата">
      ${bulkBtn('data-ip-ba-move', 'move', 'Перенести')}</span>
      ${bulkBtn('data-ip-ba-remove', 'remove', 'Снять назначение', 'ip-bulk-del')}</span></div>`;
  }

  // «К назначению | Назначено» — переключатель внутри списка Планирования (ТЗ 17.11.2026: одна строка меню
  // вместо трёх). Числа — по срезу, те же, что в списках.
  function queueSwitchHTML(nQueue, nLive) {
    const b = (k, label, n) => `<button type="button" role="tab" data-ip-team="${k}" aria-selected="${view.tab === k}" aria-pressed="${view.tab === k}">${label} <b>${n}</b></button>`;
    return `<div class="ip-seg ip-qswitch ip-subtabs" data-glide="queue" role="tablist" aria-label="Очередь">${b('queue', 'К назначению', nQueue)}${b('assigned', 'Назначено', nLive)}</div>`;
  }

  // Строка среза — рядом с меню.
  // Подсказки учреждений с кодами — один раз на сводку: код ищется по справочнику, а перерисовок бывает
  // десятки подряд (массовое переназначение — по одной на назначение; замер 17.11.2026: 2,0 → 7,6 с без кэша).
  const codeMemo = new Map();
  const instCode = (n) => { if (!codeMemo.has(n)) codeMemo.set(n, n ? codeByName(n) : ''); return codeMemo.get(n); };
  function sliceHTML() {
    const mine = myPeople();
    return `<div class="ip-isl ip-slice" role="group" aria-label="Срез">
      <div class="ip-seg" data-glide="mine" role="group" aria-label="Чьи осмотрщики">
        <button type="button" data-ip-mode="mine" aria-pressed="${view.peopleMode === 'mine'}" title="Закреплены за вами — «Ответственное лицо» в профиле">Мои <b>${mine.size}</b></button>
        <button type="button" data-ip-mode="all" aria-pressed="${view.peopleMode === 'all'}">Все <b>${people.filter((p) => !p.fired).length}</b></button></div>
      <select class="select ip-slice-region ${view.region ? 'on' : ''}" data-ip-region aria-label="Область"><option value="">Все области</option>
        ${zoneNames(regionNames()).map((z) => `<option value="${esc(z)}" ${sameZone(view.region, z) ? 'selected' : ''}>${esc(zoneLabel(z))}</option>`).join('')}</select>
      ${view.inst ? `<span class="ip-inst-pill" title="${esc(view.inst)}"><span>${esc(view.inst)}</span><button type="button" data-ip-inst-clear title="Все учреждения" aria-label="Снять отбор по учреждению">×</button></span>` : ''}
    </div>`;
  }

  // Порядок назначения — переключатель над очередью (пилюля едет, data-glide).
  function qModeHTML() {
    const b = (k, label) => `<button type="button" data-ip-qmode="${k}" aria-pressed="${(view.qMode || 'obj') === k}">${label}</button>`;
    return `<div class="ip-seg ip-qmode" data-glide="qmode" role="group" aria-label="Порядок назначения">${b('obj', 'По объектам')}${b('person', 'По осмотрщику')}</div>`;
  }
  // «По осмотрщику», шаг 1 — осмотрщик: строка на человека — области, в работе, объектов очереди в его областях.
  // Дом осмотрщика словами (пользователь 07.12.2026: «в режиме по осмотрщику так еще и должен указываться дом
  // осмотрщика»): на день — временное жильё, если оно действует, иначе дом из профиля.
  function homeText(name, day = '') {
    const p = profileOf(name);
    const h = homeOf(name, day || todayIso());
    const addr = h.label === 'дом' ? p.homeAddress : p.tempAddress;
    return `${h.label}: ${addr || (h.gps ? 'по координатам' : 'не указан')}`;
  }
  // Маршрут дня в назначении (пользователь 07.12.2026: «Маршрут на карте осмотрщика как будто стоит с
  // назначением интегрировать»; экран «Маршрут» остаётся и ведёт сюда; итог — «Км и время»): выбраны осмотрщик
  // и день — круг «дом → назначенные на день → отмеченные в очереди → дом» на карте и итог над списком.
  function assignRoute() {
    if (!byPerson() || !view.assignPerson || !view.assignDay || !all) return null;
    const extra = [...checked.keys()].map(target).filter(Boolean);
    return dayRoute(all, view.assignPerson, view.assignDay, new Set(), { propose: false, extra });
  }
  const durText = (m) => { const v = Math.round(m); return v >= 60 ? `${Math.floor(v / 60)} ч${v % 60 ? ` ${v % 60} мин` : ''}` : `${v} мин`; };
  function assignRouteHTML() {
    const r = assignRoute();
    if (!r) return '';
    const nFix = r.stops.filter((x) => x.fixed).length + r.noGps.filter((x) => x.fixed).length;
    const nPick = r.stops.filter((x) => x.picked).length + r.noGps.filter((x) => x.picked).length;
    const day = esc(fmtDate(view.assignDay).slice(0, 5));
    if (!nFix && !nPick) return `<span class="ip-aroute" data-ip-aroute>Маршрут на ${day}: назначений нет${r.work.ok ? '' : ` · <b class="ip-late">${esc(r.work.reason)}</b>`}</span>`;
    return `<span class="ip-aroute" data-ip-aroute>Маршрут на ${day}: назначено <b>${nFix}</b>${nPick ? ` · отмечено <b>${nPick}</b>` : ''}
      · <b>${r.km}</b> км · дорога ${durText(r.driveMin)} · осмотры ${durText(r.inspectMin)}
      · ${r.home.gps ? `возвращение ${esc(r.back.arrive)}` : 'дом не указан'} (день ${esc(r.start)}–${esc(r.end)})
      ${r.over ? `<b class="ip-late">позже конца дня на ${durText(r.over)}</b>` : ''}
      ${r.noGps.length ? `<span class="ip-muted">· без координат ${r.noGps.length}</span>` : ''}
      ${r.work.ok ? '' : `<b class="ip-late">${esc(r.work.reason)}</b>`}</span>`;
  }
  function qPeopleHTML(base) {
    const q = String(view.q || '').trim().toLowerCase();
    const list = pickable().filter((p) => personInSlice(p.name) && (!q || p.name.toLowerCase().includes(q)))
      .map((p) => ({ p, n: base.filter((s) => regionFits(p.regions || [], regionOf(s))).length }))
      .sort((x, y) => (y.n - x.n) || ((x.p.live || 0) - (y.p.live || 0)) || x.p.name.localeCompare(y.p.name, 'ru'));
    return `<ul class="ip-apeople ip-qpeople" aria-label="Осмотрщик">
      ${list.length ? list.map(({ p, n }) => `<li><button type="button" class="ip-aperson" data-ip-qperson="${esc(p.name)}">
        <span class="ip-aperson-t"><b>${esc(p.name)}</b><span>${esc((p.regions || []).join(', ') || 'область не указана')} · в работе ${p.live || 0}${p.away ? ` · ${esc(p.away.label.toLowerCase())} до ${esc(fmtDate(p.away.to))}` : ''}</span>
          <span class="ip-aperson-home">${esc(homeText(p.name))}</span></span>
        <span class="ip-aperson-n" title="Объектов к назначению в областях осмотрщика"><b>${n}</b></span></button></li>`).join('')
        : '<li class="ip-hint ip-empty">Под поиск и срез никто не подошёл.</li>'}
    </ul>`;
  }

  // Подходит ли объект осмотрщику на день: место (план месяца на день или области профиля) и время дня.
  const fitCache = new Map();
  function fitsDay(s, person, day) {
    const k = `${person}|${day}|${s.typeId}|${s.id}|${allAssignments().length}`;
    if (fitCache.has(k)) return fitCache.get(k);
    const plan = planOf(person, day);
    const regs = profileOf(person).regions || [];
    // Бишкек и Чуйская область — одна зона подбора (model.js zoneOf); район плана — только внутри своей области.
    const where = plan && plan.region ? sameZone(regionOf(s), plan.region) && (!plan.district || regionOf(s) !== plan.region || districtOf(s) === plan.district)
      : regionFits(regs, regionOf(s));
    // Поместится ли по времени дня — не считается (пользователь 07.12.2026: модель времени дня «пока что убираем»).
    const ok = where;
    if (fitCache.size > 5000) fitCache.clear();
    fitCache.set(k, ok);
    return ok;
  }
  function assignSection() {
    const mine = myPeople();
    const base = queueBase(all).filter(objInSlice);
    const queueAll = applyFilter(base, QUEUE_FACETS, QUEUE_RANGES, view.qf, view.tab === 'queue' ? view.q : '');
    // Назначение на день из «Загрузки» (решение пользователя 05.11.2026 «Раскладка с правкой»: «Назначить на
    // этот день» сужает очередь): объекты области из плана месяца на этот день, иначе — областей осмотрщика,
    // и те, что помещаются в день вместе с дорогой (dayLoad). «Показать все» — без сужения.
    const fitDay = view.tab === 'queue' && view.assignDay && view.assignPerson;
    // «По осмотрщику» (пользователь 05.12.2026: «Сначала выбрать осмотрщика, потом учреждения на назначения»):
    // без выбранного — список осмотрщиков; выбран — объекты его областей (Бишкек с Чуйской областью — одна
    // зона), с заданным днём — ещё и помещающиеся в день. «Показать все» — без сужения.
    const mode1 = byPerson();
    const picking = mode1 && !view.assignPerson;
    const fitP = (s) => (fitDay ? fitsDay(s, view.assignPerson, view.assignDay) : regionFits(profileOf(view.assignPerson).regions || [], regionOf(s)));
    const narrow = mode1 ? !!view.assignPerson : fitDay;
    const queue = narrow && !view.assignAll ? queueAll.filter(fitP) : queueAll;
    const liveAll = assignedRows(all, { q: '' }).filter(({ a, s: o }) => objInSlice(o) && ofMineOnly(a.person, mine));
    const assigned = applyFilter(liveAll, ASSIGNED_FACETS, ASSIGNED_RANGES, view.af, view.tab === 'assigned' && view.aPerson ? view.q : '')
      .sort((x, y) => String(x.a.plannedAt || '9999').localeCompare(String(y.a.plannedAt || '9999')));
    const keys = picking ? [] : view.tab === 'queue' ? queueGroups(queueShown(queue)).flatMap((g) => (collapsed.has(g.place) ? [] : g.rows.map((s) => s.typeId + '|' + s.id)))
      : !view.aPerson ? [] : addrGroups(assigned.filter(({ a }) => view.aPerson === '*' || a.person === view.aPerson))
        .flatMap((g) => g.rows.map((r) => r.a.id));
    // Очередь: выбранного по умолчанию нет — выбирают щелчком (рамка «Планирования», 05.12.2026); «Назначено» — первая строка.
    if (!keys.includes(current)) { current = view.tab === 'queue' ? '' : keys[0] || ''; }
    // Пустая очередь — без колонки отборов и пустой панели: место — объяснению.
    // Только когда очередь пуста сама по себе: если её опустошили отборы,
    // колонка отборов остаётся — иначе их не поправить (замер 13.10.2026).
    const bare = view.tab === 'queue' && !base.length;
    // Счета пилюль видов и отборов — по той же очереди, что в списке: в «По осмотрщику» — его областей.
    const rowsAll = view.tab === 'queue' ? (narrow && mode1 && !view.assignAll ? base.filter(fitP) : base) : liveAll;
    return { cls: 'ip-assign' + (bare ? ' ip-bare' : '') + (view.planMap ? '' : ' no-map'), html: `<div class="ip-plan-body">${bare ? '' : filtersHTML(rowsAll, view.q)}
      <section class="ip-work" aria-label="Назначения">
        ${queueSwitchHTML(base.length, liveAll.length)}
        ${view.tab === 'queue' && !bare ? qModeHTML() : ''}
        ${mode1 && view.assignPerson ? `<p class="ip-assign-day ip-assign-who" role="status"><span>Осмотрщик <b>${esc(view.assignPerson)}</b>${view.assignDay ? ` · на <b>${fmtDate(view.assignDay)}</b>` : ''}
          · ${esc((profileOf(view.assignPerson).regions || []).join(', ') || 'области не указаны')}
          · ${esc(homeText(view.assignPerson, view.assignDay))}
          · подходит <b>${queueAll.filter(fitP).length}</b> из ${queueAll.length}</span>
          ${assignRouteHTML()}
          <button type="button" class="btn btn-ghost btn-sm" data-ip-assign-fit>${view.assignAll ? 'Только подходящие' : 'Показать все'}</button>
          ${view.assignDay ? '<button type="button" class="btn btn-ghost btn-sm" data-ip-assign-day-clear>Без дня</button>' : ''}
          <button type="button" class="isearch-clear" data-ip-qperson-clear title="Другой осмотрщик" aria-label="Выбрать другого осмотрщика">×</button></p>` : ''}
        ${!mode1 && view.tab === 'queue' && view.assignDay ? `<p class="ip-assign-day" role="status">Назначение на <b>${fmtDate(view.assignDay)}</b>${view.assignPerson ? ` · ${esc(view.assignPerson)}` : ''}
          ${fitDay ? `· подходит <b>${view.assignAll ? queueAll.filter((s) => fitsDay(s, view.assignPerson, view.assignDay)).length : queue.length}</b> из ${queueAll.length}
            <button type="button" class="btn btn-ghost btn-sm" data-ip-assign-fit>${view.assignAll ? 'Только подходящие' : 'Показать все'}</button>` : ''}
          <button type="button" class="isearch-clear" data-ip-assign-day-clear title="Без дня" aria-label="Назначать без заданного дня">×</button></p>` : ''}
        <div class="itoolbar ip-toolbar">
          ${search(picking ? 'Фамилия сотрудника' : view.tab === 'queue' ? 'ЕНИ, адрес, учреждение, госномер' : view.aPerson ? 'ЕНИ, адрес, учреждение, госномер' : 'Фамилия сотрудника')}
          ${bare ? '' : (() => { const f = curFilter(); const n = Object.values(f.facets).reduce((k, v) => k + (v ? v.length : 0), 0) + Object.values(f.ranges).filter((r) => r && (r[0] || r[1])).length;
            return `<button class="btn btn-ghost btn-sm ip-fbtn ${facetsOpen ? 'on' : ''}" data-ip-ftoggle aria-expanded="${facetsOpen}" title="Отборы и наборы отборов">Отбор${n ? ` <b>${n}</b>` : ''}</button>`; })()}
          ${view.tab === 'queue' && !bare && !picking ? `${mode1 ? '' : `<select class="select ip-qgroup" data-ip-qgroup aria-label="Группы очереди">
            <option value="place" ${!['inst', 'none'].includes(view.qGroup) ? 'selected' : ''}>По месту</option>
            <option value="inst" ${view.qGroup === 'inst' ? 'selected' : ''}>По учреждению</option>
            <option value="none" ${view.qGroup === 'none' ? 'selected' : ''}>Без группировки</option></select>`}
          <select class="select ip-qgroup" data-ip-qsort aria-label="Порядок очереди">
            ${[['due', 'По сроку'], ['sentNew', 'Направлены позже'], ['sentOld', 'Направлены раньше'], ['area', 'По площади'], ['free', 'По свободным ОИ']]
    .concat([['addr', 'По адресу'], ['type', 'По виду'], ['inst', 'По учреждению'], ['eni', 'По ЕНИ'], ['docs', 'По документам']])
    .map(([k, l]) => `<option value="${k}" ${(view.qSort || 'due') === k ? 'selected' : ''}>${l}</option>`).join('')}</select>` : ''}
          ${bulkHTML()}
          <button type="button" class="btn btn-sm ip-maptoggle${view.planMap ? ' on' : ''}" data-ip-maptoggle aria-pressed="${!!view.planMap}" title="${view.planMap ? 'Скрыть карту' : 'Карта: выбор объектов щелчком, Ctrl — добавить, Ctrl с протяжкой — рамкой'}">
            <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M1.5 3.5 5.5 2l5 1.5 4-1.5v10.5l-4 1.5-5-1.5-4 1.5Z M5.5 2v10.5 M10.5 3.5V14" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/></svg>${view.planMap ? 'Скрыть карту' : 'Карта'}</button>
        </div>
        ${bare || picking ? '' : typePillsHTML(rowsAll, view.tab === 'queue' || view.aPerson ? view.q : '')}
        ${bare || picking ? '' : chipsHTML(rowsAll)}
        ${picking ? qPeopleHTML(base) : view.tab === 'queue' ? (mode1 && !queue.length && queueAll.length ? `<div class="ip-emptystate">${(() => {
    const inReg = view.assignDay ? queueAll.filter((s) => regionFits(profileOf(view.assignPerson).regions || [], regionOf(s))).length : 0;
    return inReg ? `<b>На ${fmtDate(view.assignDay)} подходящих объектов нет</b><p>В областях осмотрщика к назначению ${inReg} — по плану месяца на этот день другое место.</p>`
      : `<b>В областях осмотрщика объектов к назначению нет</b><p>В очереди ${queueAll.length} — в других областях.</p>`; })()}<button type="button" class="btn btn-primary btn-sm" data-ip-assign-fit>Показать все</button></div>` : queueHTML(queue, base.length)) : assignedHTML(assigned)}
      </section>
      ${view.planMap ? '<div class="ip-plan-map" data-ip-scene-slot></div>' : ''}</div>
      ${bare ? '' : planFootHTML(picking)}` };
  }

  // Вставки планирования в панель назначения: «Кого назначить», доступность
  // выбранного на 10 рабочих дней, срок осмотра объекта, контакты на месте.
  function planHTML(targets, single) {
    const date = draft.date;
    // Подбор «кому и когда» — по настоящим данным (route.js, recommendAssign;
    // решение пользователя 15.10.2026): загрузка, лучший день, срок, дорога.
    // Только осмотрщики, которым объекты по областям (пользователь 05.12.2026: «список -> осмотрщик (который
    // для этого доступен по регионам)»; Бишкек с Чуйской областью — одна зона). Выбранный вручную — остаётся.
    // Один список с поиском по фамилии (пользователь 07.12.2026: «концепция выбора не адаптирована под поиск например
    // осмотрщиков. Про краткую сводку кому сколько и где назначено»): без поиска — подходящие по областям, с поиском —
    // все совпавшие (из других областей — с доводом «другая область»). Список прокручивается, «показать всё» нет.
    const wq = whoQ.trim().toLowerCase();
    const ranked = recommendAssign(all, pickable(), targets, date)
      .filter((p) => p.name === draft.person || (wq ? p.name.toLowerCase().includes(wq) : p.regionOk));
    const where = new Map();
    allAssignments().forEach((a) => {
      if (!isLive(a)) return;
      const s = all.get(a.typeId + '|' + a.ocId);
      const r = s ? zoneLabel(regionOf(s)) || regionOf(s) : '';
      if (!r) return;
      if (!where.has(a.person)) where.set(a.person, new Map());
      const m = where.get(a.person);
      m.set(r, (m.get(r) || 0) + 1);
    });
    const whereText = (name) => [...(where.get(name) || new Map())].sort((x, y) => y[1] - x[1]).slice(0, 3).map(([r, n]) => `${r} ${n}`).join(' · ');
    const rec = (ranked.find((p) => p.name === draft.person) || {}).bestDay || '';
    const chosen = draft.person;
    const deadlineDate = single ? deadlineOf(targets[0].typeId, targets[0].ocId) : '';
    const contacts = single ? onSiteContacts(targets[0].typeId, targets[0].ocId) : [];
    // Подбор — строкой на человека: имя и загрузка, ниже — доводы словами. Полосы ближайших дней в строке нет
    // (пользователь 07.12.2026: «Почему я могу назначить не позже чем на неделю вперед? На самой карточке... Дубли...
    // Надо бы оставить только поля снизу»): дата — полем «Плановая дата», рекомендуемый день подставляется в него.
    const top = `<span class="isearch ip-who-q">${SEARCH_ICON}<input data-ip-who-q value="${esc(whoQ)}" autocomplete="off" placeholder="Фамилия осмотрщика" aria-label="Поиск осмотрщика">
        ${whoQ ? '<button type="button" class="isearch-clear" data-ip-who-q-clear title="Очистить" aria-label="Очистить поиск">×</button>' : ''}</span>
      ${ranked.length ? '' : `<p class="ip-hint">${wq ? 'Под поиск никто не подошёл.' : 'Осмотрщиков с этими областями нет — найдите по фамилии.'}</p>`}<ul class="ip-rank ip-who-list">${ranked.map((p) => `<li class="${chosen === p.name ? 'on' : ''}"><button class="ip-rank-b ${chosen === p.name ? 'on' : ''}" data-ip-pick-person="${esc(p.name)}" data-ip-pick-day="${esc(p.bestDay || '')}" aria-pressed="${chosen === p.name}">
          <span class="ip-rank-h"><b>${esc(p.name)}</b><span class="ip-rank-load">в работе ${p.live}</span></span>
          ${whereText(p.name) ? `<span class="ip-rank-where">${esc(whereText(p.name))}</span>` : ''}
          <span class="ip-rank-r">${p.reasons.map((r) => `<i class="${r.ok ? 'ok' : 'no'}"${r.tip ? ` title="${esc(r.tip)}"` : ''}>${esc(r.text)}</i>`).join(' · ')}</span></button>
          ${chosen && chosen !== p.name ? `<button type="button" class="ip-co-tg${(draft.co || []).includes(p.name) ? ' on' : ''}" data-ip-co-toggle="${esc(p.name)}" aria-pressed="${(draft.co || []).includes(p.name)}" title="Совместный осмотр: своё назначение с тем же составом">${(draft.co || []).includes(p.name) ? 'вместе ✓' : '+ вместе'}</button>` : ''}</li>`).join('')}</ul>`;

    const deadline = `<div class="field"><label for="ip-f-deadline">${single ? 'Крайний срок' : 'Крайний срок для всех'}</label>
        <input class="input" type="date" id="ip-f-deadline" data-ip-f-deadline value="${esc(draft.deadline !== undefined ? draft.deadline : deadlineDate)}"></div>`;
    const bottom = single ? `<details class="ip-sec ip-fold" ${contacts.length ? 'open' : ''}><summary><h3>Контакты на месте</h3><span class="ip-fold-n">${contacts.length || 'нет'}</span></summary>
      ${contacts.length ? `<ul class="ip-contacts-list">${contacts.map((c) => {
        const tel = String(c.phone || '').replace(/[^\d+]/g, '');
        const wa = String(c.phone || '').replace(/\D/g, '');
        return `<li><b>${esc(c.name || '—')}</b>${c.position ? ` · ${esc(c.position)}` : ''}<span class="ip-muted"> · ${esc(c.from)}</span><br>
          ${c.phone ? `<a href="tel:${esc(tel)}">${esc(c.phone)}</a>${wa.length >= 9 ? ` · <a class="ip-wa" href="https://wa.me/${esc(wa)}" target="_blank" rel="noopener">WhatsApp</a>` : ''}` : ''}${c.email ? ` · <a href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}</li>`;
      }).join('')}</ul>` : '<p class="ip-hint">Контактов нет — они вносятся в карточке объекта и в «Учреждениях».</p>'}
    </details>` : '';
    return { top, deadline, bottom };
  }

  // ===================== раздел «Осмотрщики» ======================================
  // Карточка осмотрщика — шапка (цифры, контакты, действия) и подразделы
  // «Выезды · Статистика · Назначения · Профиль»: на экране один подраздел во
  // всю ширину (ответ пользователя 12.10.2026 «Карточка — подразделами» на
  // замечание «Ты сейчас всё списком по вертикали выкатил… делим на логичные
  // разделы»). «Все осмотрщики» — так же: «Сводка · Статистика».
  function peopleListHTML() {
    const mine = myPeople();
    const q = peopleQ.trim().toLowerCase();
    const list = visiblePeople().filter((p) => !q || p.name.toLowerCase().includes(q));
    const row = (p) => `<li class="ip-person ${view.person === p.name ? 'on' : ''}">
        <button class="ip-person-main" data-ip-person="${esc(p.name)}" aria-pressed="${view.person === p.name}">
          <span class="ip-person-name">${esc(p.name)}</span>
          <span class="ip-person-load">${firedBadge(p)}<span>в работе <b>${p.live}</b></span>
            ${p.late ? `<span class="ip-late">просрочено <b>${p.late}</b></span>` : ''}
            <span title="Рабочих дней без плановых осмотров на две недели">свободно <b>${p.free}</b> дн.</span>
            <span title="Объектов с законченным осмотром за 30 дней">за 30 дн. <b>${p.done}</b></span></span>
        </button>
      </li>`;
    return `<aside class="ip-people" aria-label="Осмотрщики">
      <div class="ip-people-head">
        <div class="ip-people-filters">
          <select class="select" data-ip-psort aria-label="Порядок осмотрщиков">
            <option value="name" ${view.peopleSort === 'name' ? 'selected' : ''}>По имени</option>
            <option value="free" ${view.peopleSort === 'free' ? 'selected' : ''}>Свободнее сверху</option></select>
        </div>
        <span class="isearch">${SEARCH_ICON}<input data-ip-people-q value="${esc(peopleQ)}" placeholder="Поиск по фамилии" aria-label="Поиск осмотрщика" autocomplete="off"></span>
      </div>
      <ul class="ip-people-list">
        <li class="ip-person ${view.person ? '' : 'on'}"><button class="ip-person-main" data-ip-person="">
          <span class="ip-person-name">Все осмотрщики</span><span class="ip-person-load"><span>сводка и сравнение</span></span></button></li>
        ${list.map(row).join('')}
      </ul>
      ${view.peopleMode === 'mine' && !list.length ? `<p class="ip-hint ip-people-empty">${mine.size ? 'Никого не нашлось — измените поиск.' : 'За вами не закреплён ни один осмотрщик — «Ответственное лицо» указывается в профиле осмотрщика.'}</p>` : ''}
    </aside>`;
  }

  // Оглавление карточки — ссылки на блоки, а не вкладки: щелчок прокручивает к блоку.
  const jumpsHTML = (attr, cur, items) => `<nav class="ip-jumps" data-glide="${attr}" aria-label="Разделы карточки">${items.map(([k, label]) =>
    `<button type="button" class="ip-jump-b ${cur === k ? 'on' : ''}" ${attr}="${k}" aria-current="${cur === k}">${esc(label)}</button>`).join('')}</nav>`;
  const tile = (label, value, cls = '', hint = '') => `<div class="ip-tile ${cls}" ${hint ? `title="${esc(hint)}"` : ''}><span>${label}</span><b>${value}</b></div>`;

  // Назначения осмотрщика — действующие и законченные за 30 дней; щелчок —
  // подробности справа.
  function personAssignsHTML(name) {
    const since = new Date(); since.setDate(since.getDate() - 30);
    const sinceIso = since.toISOString();
    const rows = allAssignments().filter((a) => a.person === name && (a.state === 'assigned' || a.state === 'progress' || (a.state === 'done' && a.doneAt >= sinceIso)))
      .sort((x, y) => String(y.plannedAt || '').localeCompare(String(x.plannedAt || '')));
    const sel = detail.length && detail[detail.length - 1].kind === 'assign' ? detail[detail.length - 1].id : '';
    if (!rows.length) return '<p class="ip-hint ip-empty">Назначений нет.</p>';
    return `<div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl">
      <colgroup><col class="c-date"><col><col class="c-oi"><col class="c-state"></colgroup>
      <thead><tr><th class="num">План</th><th>Объект</th><th>ОИ</th><th>Состояние</th></tr></thead>
      <tbody>${rows.map((a) => { const s = all.get(a.typeId + '|' + a.ocId) || {}; return `<tr data-ip-dp-open="assign:${esc(a.id)}" class="${sel === a.id ? 'cur' : ''}">
        <td class="num ${isOverdue(a) ? 'ip-late' : ''}">${esc(fmtDate(a.plannedAt) || '—')}</td>
        <td>${objCell(s, [s.typeLabel, s.institution].filter(Boolean).join(' · '))}</td>
        <td>${oiScope(a, s)}</td>
        <td><span class="ip-state st-${esc(a.state)}">${esc(stateLabel(a))}</span>${driftFlag(a)}</td></tr>`; }).join('')}</tbody>
    </table></div></div>`;
  }

  // Профиль — четыре блока по смыслу (ТЗ рабочего дня осмотрщика, раздел 1):
  // связь · работа и документы · личное и жильё · график и отсутствия.
  // Раскладка — по ширине самой карточки (контейнерный запрос): 4, 2 или 1
  // блок в ряд. Строка сохранения появляется только при несохранённых
  // правках (contextual save bar, Shopify Polaris); отсутствия — сразу.
  function profileHTML(p) {
    const prof = profileOf(p.name);
    const field = (key, label, type = 'text', ph = '', hidden = false) => `<div class="field" ${hidden ? 'hidden' : ''} data-ip-cwrap="${key}"><label for="ip-c-${key}">${label}</label>
      <input class="input" id="ip-c-${key}" data-ip-c="${key}" type="${type}" value="${esc(prof[key] || '')}" ${ph ? `placeholder="${esc(ph)}"` : ''}></div>`;
    // Выбор из двух — переключатель того же вида, что «Мои / Все».
    // Координаты жилья — поле и кнопка «На карте»: карта открывается колонкой сбоку от карточки (пользователь
    // 07.12.2026: «Карту лучше вынести в открывающийся сбоку блок. Миниатюры не очень удобны»).
    const gpsField = (key) => `<div class="field" data-ip-cwrap="${key}"><label for="ip-c-${key}">Координаты</label>
      <div class="ip-inbtn"><input class="input" id="ip-c-${key}" data-ip-c="${key}" value="${esc(prof[key] || '')}" placeholder="широта, долгота">
        <button type="button" class="btn btn-ghost btn-sm" data-ip-hmap-open="${key}" aria-controls="ip-hside" aria-expanded="${homeSide}">На карте</button></div></div>`;
    const seg = (key, label, opts, cur) => `<div class="field"><span class="ip-flabel" id="ip-c-${key}-l">${label}</span>
      <div class="ip-segf" role="radiogroup" aria-labelledby="ip-c-${key}-l">${opts.map(([v, t]) => `<label><input type="radio" name="ip-c-${key}" data-ip-c-radio="${key}" value="${v}" ${cur === v ? 'checked' : ''}><span>${t}</span></label>`).join('')}</div></div>`;
    const fmtD = (iso) => (iso ? iso.split('-').reverse().join('.') : '');
    // Местная дата, а не UTC: до 06:00 по Бишкеку UTC-дата — ещё вчерашняя.
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const poa = poaDaysLeft(p.name);
    const wa = whatsappLink(p.name);
    const cf = allCustomFields();
    const cfInput = (f) => {
      const v = prof.custom[f.id];
      if (f.kind === 'bool') return seg(`cf-${f.id}`, esc(f.label), [['1', 'Да'], ['', 'Нет']], v ? '1' : '').replace(/data-ip-c-radio="[^"]+"/g, `data-ip-cf-radio="${esc(f.id)}"`);
      if (f.kind === 'list') return `<div class="field"><label for="ip-cf-${esc(f.id)}">${esc(f.label)}</label><select class="select" id="ip-cf-${esc(f.id)}" data-ip-cf="${esc(f.id)}"><option value="">—</option>
        ${f.options.map((o) => `<option ${v === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select></div>`;
      return `<div class="field"><label for="ip-cf-${esc(f.id)}">${esc(f.label)}</label><input class="input" id="ip-cf-${esc(f.id)}" data-ip-cf="${esc(f.id)}" type="${f.kind === 'number' ? 'number' : f.kind === 'date' ? 'date' : 'text'}" value="${esc(v || '')}"></div>`;
    };
    return `<div class="ip-psplit ${homeSide ? 'side' : ''}"><div class="ip-pwrap"><div class="ip-pscroll"><div class="ip-profile4" data-ip-profile>
      <section class="ip-pcol" aria-labelledby="ip-h-link"><h3 id="ip-h-link">Связь</h3>
        <div class="ip-prow">${field('phone', 'Телефон', 'tel', '+996 555 000 000')}
          ${seg('phoneType', 'Тип телефона', [['android', 'Android'], ['ios', 'iOS']], prof.phoneType)}</div>
        <fieldset class="ip-psub"><legend>WhatsApp</legend>
        <div class="field"><label for="ip-c-whatsapp">Номер</label>
          <div class="ip-inbtn"><input class="input" id="ip-c-whatsapp" data-ip-c="whatsapp" type="tel" value="${esc(prof.whatsapp || '')}" placeholder="${esc(prof.phone || '+996 555 000 000')}">
            ${wa ? `<a class="btn btn-ghost btn-sm" href="${esc(wa)}" target="_blank" rel="noopener" data-ip-wa-chat title="Открыть чат в WhatsApp">Чат</a>`
              : '<button type="button" class="btn btn-ghost btn-sm" data-ip-wa-none>Чат</button>'}</div></div>
        <div class="field"><label for="ip-c-waGroup">Группа области</label>
          <div class="ip-inbtn"><input class="input" id="ip-c-waGroup" data-ip-c="waGroup" value="${esc(prof.waGroup || '')}" placeholder="https://chat.whatsapp.com/…">
            ${/^https?:\/\//.test(prof.waGroup || '') ? `<a class="btn btn-ghost btn-sm" href="${esc(prof.waGroup)}" target="_blank" rel="noopener" title="Открыть группу в WhatsApp">Группа</a>` : ''}</div></div></fieldset>
        ${field('email', 'Почта', 'email')}
      </section>
      <section class="ip-pcol" aria-labelledby="ip-h-work"><h3 id="ip-h-work">Работа и документы</h3>
        <div class="field" data-ip-cwrap="manager"><label for="ip-c-manager">Ответственное лицо</label>
          <select class="select" id="ip-c-manager" data-ip-c="manager"><option value="">—</option>
            ${managerNames().map((m) => `<option ${m === prof.manager ? 'selected' : ''}>${esc(m)}</option>`).join('')}</select></div>
        ${(prof.managerLog || []).length ? `<div class="field"><span class="ip-flabel">Закрепление за регионалами</span>
          <ul class="ip-mlog">${[...prof.managerLog].reverse().map((x) => `<li>${esc(fmtDate(x.at))} · ${esc(x.from)} → <b>${esc(x.to)}</b>${x.by ? ` <span class="ip-sub">передал ${esc(x.by)}</span>` : ''}</li>`).join('')}</ul></div>` : ''}
        <div class="ip-prow">${seg('fired', 'Статус', [['', 'Работает'], ['1', 'Уволен']], prof.fired ? '1' : '')}
          ${field('firedDate', 'Дата увольнения', 'date', '', !prof.fired)}</div>
        <fieldset class="ip-psub"><legend>Доверенность</legend>
        <div class="ip-prow">${field('poaNumber', 'Номер')}${field('poaUntil', 'Действует до', 'date')}</div>
        ${poa !== null && poa <= 14 ? `<p class="ip-warn ${poa < 0 ? 'off' : ''}" role="status">${poa < 0 ? `Доверенность истекла ${-poa} дн. назад` : poa === 0 ? 'Доверенность истекает сегодня' : `До окончания доверенности ${poa} дн.`}</p>` : ''}</fieldset>
        ${CAD_KADASTR_ON ? seg('cadastre', 'Доступ в кадастр', [['1', 'Есть'], ['', 'Нет']], prof.cadastre ? '1' : '') : ''}
      </section>
      <section class="ip-pcol" aria-labelledby="ip-h-pers"><h3 id="ip-h-pers">Личное и жильё</h3>
        <div class="ip-prow">${field('birthDate', 'Дата рождения', 'date')}${field('startDate', 'Работает с', 'date')}</div>
        <fieldset class="ip-psub"><legend>Постоянное жильё</legend>
        ${field('homeAddress', 'Адрес')}
        ${gpsField('homeGps')}</fieldset>
        <fieldset class="ip-psub"><legend>Временное жильё</legend>
        ${field('tempAddress', 'Адрес')}
        ${gpsField('tempGps')}
        <div class="ip-prow">${field('tempFrom', 'С', 'date')}${field('tempTo', 'По', 'date')}</div></fieldset>
        ${field('note', 'Примечание')}
        ${cf.map(cfInput).join('')}
      </section>
      <section class="ip-pcol" aria-labelledby="ip-c-reg-l"><h3 id="ip-c-reg-l">Области</h3>
        <div class="field">
          <ul class="ip-reglist" role="group" aria-labelledby="ip-c-reg-l">${zoneNames(Object.values(ENI_REGIONS))
            .map((z) => [z, zoneMembers(z).reduce((n, r) => n + ((p.byRegion || {})[r] || 0), 0)])
            .sort((x, y) => y[1] - x[1] || zoneLabel(x[0]).localeCompare(zoneLabel(y[0]), 'ru'))
            .map(([z, n]) => `<li><label><input type="checkbox" data-ip-c-region value="${esc(z)}" ${prof.regions.some((r) => sameZone(r, z)) ? 'checked' : ''}>
              <span>${esc(zoneLabel(z))}</span><b title="Объектов назначено за всё время">${n || ''}</b></label></li>`).join('')}</ul>
          ${!prof.regions.length && p.regions.length ? `<p class="ip-hint">Не отмечены. По объектам — ${esc(areaNames(p.regions))}</p>` : ''}</div>
      </section>
      <section class="ip-pcol" aria-labelledby="ip-h-sched"><h3 id="ip-h-sched">График и отсутствия</h3>
        <div class="field"><span class="ip-flabel" id="ip-c-days-l">Рабочие дни</span>
          <div class="ip-days" role="group" aria-labelledby="ip-c-days-l">${WEEKDAYS.map((d, i) => `<label class="ip-chipbox ip-day"><input type="checkbox" data-ip-c-day value="${i + 1}" ${prof.schedule.days.includes(i + 1) ? 'checked' : ''}><span>${d}</span></label>`).join('')}</div></div>
        <div class="ip-prow"><div class="field"><label for="ip-c-from">Начало дня</label><input class="input" id="ip-c-from" type="time" data-ip-c-time="from" value="${esc(prof.schedule.from)}"></div>
          <div class="field"><label for="ip-c-to">Конец дня</label><input class="input" id="ip-c-to" type="time" data-ip-c-time="to" value="${esc(prof.schedule.to)}"></div></div>
        <p class="ip-hint">Утренний отчёт позже начала дня — поздний выезд; вечерний — к концу дня.</p>
        <fieldset class="ip-psub"><legend>Отпуска и выходные</legend>
        ${prof.absences.length ? `<ul class="ip-absences">${prof.absences.map((ab) => `<li class="${(ab.to || ab.from) < today ? 'past' : ''}">
            <i class="k-away">${esc(absenceLabel(ab.kind))}</i>
            <span class="ip-ab-dates">${esc(fmtD(ab.from))}${ab.to && ab.to !== ab.from ? ` — ${esc(fmtD(ab.to))}` : ''}</span>
            <button class="ip-x" data-ip-ab-del="${esc(ab.id)}" aria-label="Удалить" title="Удалить">×</button>
            ${ab.note ? `<span class="ip-ab-note">${esc(ab.note)}</span>` : ''}
            ${(() => { const n = (ab.to || ab.from) >= today ? absenceConflicts(view.person, ab.from, ab.to).length : 0;
              return n ? `<span class="ip-ab-conf" role="status">на эти дни назначений: ${n}
                <button type="button" class="btn btn-ghost btn-sm" data-ip-ab-fix="${esc(ab.id)}">Переназначить</button></span>` : ''; })()}</li>`).join('')}</ul>`
          : '<p class="ip-hint">Не запланированы</p>'}
        <div class="ip-ab-add" data-ip-ab-form>
          <div class="field"><label for="ip-ab-kind">Вид</label><select class="select" id="ip-ab-kind" data-ip-ab="kind">${absenceKinds().map((k) => `<option value="${k.key}">${k.label}</option>`).join('')}</select></div>
          <div class="ip-prow"><div class="field"><label for="ip-ab-from">С</label><input class="input" id="ip-ab-from" type="date" data-ip-ab="from"></div>
            <div class="field"><label for="ip-ab-to">По</label><input class="input" id="ip-ab-to" type="date" data-ip-ab="to"></div></div>
          <div class="field"><label for="ip-ab-note">Примечание</label><input class="input" id="ip-ab-note" data-ip-ab="note"></div>
          <div class="ip-profile-act"><span class="ip-err" data-ip-ab-err role="alert"></span><button class="btn btn-ghost btn-sm" data-ip-ab-add>Добавить</button></div>
        </div></fieldset>
      </section>
    </div></div>
    <div class="ip-profile-bar" data-ip-c-bar hidden role="region" aria-label="Несохранённые изменения">
      <span>Несохранённые изменения</span>
      <button class="btn btn-ghost btn-sm" data-ip-c-cancel>Отменить</button>
      <button class="btn btn-primary btn-sm" data-ip-c-save>Сохранить</button></div></div>
    <aside class="ip-hside" id="ip-hside" aria-label="Карта жилья" ${homeSide ? '' : 'inert'}>
      <div class="ip-hside-head"><h3>Карта жилья</h3>
        <button type="button" class="ip-x" data-ip-hmap-close title="Закрыть карту" aria-label="Закрыть карту">×</button></div>
      <div class="ip-hmap-bar" role="group" aria-label="Точка на карте">${[['homeGps', 'Дом'], ['tempGps', 'Временное жильё']].map(([k, t]) =>
        `<button type="button" class="ip-hmap-k ${homeKind === k ? 'on' : ''}" data-ip-hmap-k="${k}" aria-pressed="${homeKind === k}"><i class="${k === 'tempGps' ? 'temp' : ''}">${k === 'tempGps' ? 'В' : '⌂'}</i>${t}</button>`).join('')}</div>
      <div class="ip-hmap" data-ip-home-map role="application" aria-label="Карта жилья: щелчок ставит выбранную точку, точку можно перетащить"></div>
      <p class="ip-hint">Щелчок по карте ставит выбранную точку; точку можно перетащить.</p>
    </aside></div>`;
  }

  // Авто осмотрщика (ТЗ раздел 2): одно; расход нужен для литров по пробегу.
  // Оформление — как у профиля: два блока, подвал сохранения при правке.
  function carHTML(p) {
    const car = profileOf(p.name).car;
    const f = (key, label, type = 'text', ph = '') => `<div class="field"><label for="ip-car-${key}">${label}</label>
      <input class="input" id="ip-car-${key}" data-ip-car="${key}" type="${type}" value="${esc(car[key] || '')}" ${ph ? `placeholder="${esc(ph)}"` : ''}></div>`;
    const FUELS = carFuels();
    return `<div class="ip-pwrap"><div class="ip-pscroll"><div class="ip-profile4 ip-car2" data-ip-profile>
      <section class="ip-pcol" aria-labelledby="ip-h-car"><h3 id="ip-h-car">Авто</h3>
        ${f('make', 'Марка и модель')}
        <div class="ip-prow">${f('year', 'Год выпуска', 'number')}${f('plate', 'Госномер')}</div>
        ${f('note', 'Комментарий')}
      </section>
      <section class="ip-pcol" aria-labelledby="ip-h-fuel"><h3 id="ip-h-fuel">Топливо и расход</h3>
        <div class="field"><span class="ip-flabel" id="ip-car-fuel-l">Топливо</span>
          <div class="ip-segf" role="radiogroup" aria-labelledby="ip-car-fuel-l">${FUELS.map((x) => `<label><input type="radio" name="ip-car-fuel" data-ip-car-radio="fuel" value="${x}" ${car.fuel === x ? 'checked' : ''}><span>${x}</span></label>`).join('')}</div></div>
        <div class="ip-prow">${f('engine', 'Объём двигателя, л', 'number')}${f('consumption', 'Расход на 100 км, л', 'number')}</div>
        <p class="ip-hint">Литры за день = пробег × расход / 100</p>
      </section>
    </div></div>
    <div class="ip-profile-bar" data-ip-c-bar hidden role="region" aria-label="Несохранённые изменения">
      <span>Несохранённые изменения</span>
      <button class="btn btn-ghost btn-sm" data-ip-c-cancel>Отменить</button>
      <button class="btn btn-primary btn-sm" data-ip-car-save>Сохранить</button></div></div>`;
  }

  // Свои поля осмотрщиков — заводятся здесь, видны в профиле каждого.
  function fieldsHTML() {
    const list = allCustomFields();
    return `<div class="ip-profile4 ip-fields">
      <section class="ip-pcol" aria-label="Свои поля"><h3>Свои поля осмотрщиков</h3>
        ${list.length ? `<ul class="ip-absences">${list.map((f) => `<li><i>${esc((FIELD_KINDS.find((k) => k.key === f.kind) || {}).label || f.kind)}</i>
            <span>${esc(f.label)}${f.required ? ' <b class="ip-req" title="Обязательное">*</b>' : ''}${f.options.length ? ` <span class="ip-muted">(${esc(f.options.join(', '))})</span>` : ''}</span>
            <button class="ip-x" data-ip-cf-del="${esc(f.id)}" aria-label="Удалить поле" title="Удалить поле">×</button></li>`).join('')}</ul>`
          : '<p class="ip-hint">Своих полей нет.</p>'}
        <div class="ip-ab-add">
          <div class="ip-prow"><div class="field"><label for="ip-cf-label">Название</label><input class="input" id="ip-cf-label" data-ip-cfn="label"></div>
            <div class="field"><label for="ip-cf-kind">Вид</label><select class="select" id="ip-cf-kind" data-ip-cfn="kind">${FIELD_KINDS.map((k) => `<option value="${k.key}">${k.label}</option>`).join('')}</select></div></div>
          <div class="field" data-ip-cf-optsbox hidden><label for="ip-cf-opts">Варианты через запятую</label><input class="input" id="ip-cf-opts" data-ip-cfn="options"></div>
          <label class="ip-check"><input type="checkbox" data-ip-cfn-req> Обязательное — без значения профиль не сохраняется</label>
          <div class="ip-profile-act"><span class="ip-err" data-ip-cf-err role="alert"></span><button class="btn btn-ghost btn-sm" data-ip-cf-add>Добавить поле</button></div>
        </div>
      </section>
    </div>`;
  }



  function personCardHTML(me) {
    const prof = profileOf(me.name);
    const tel = (prof.phone || '').replace(/[^\d+]/g, '');
    const onRoute = view.personTab === 'route';
    // Личная карточка и авто — первыми (24.11.2026: «личные карточки осмотрщиков нужны… данные с таблицы по категориям»).
    const blocks = [['profile', 'Личная карточка', () => profileHTML(me)], ['car', 'Авто', () => carHTML(me)], ['trips', 'Выезды', () => calendarHTML(all, me.name, ym)], ['plan', 'План месяца', () => monthPlanHTML(me.name)],
      ['assigns', `Объекты · ${me.live}`, () => personAssignsHTML(me.name)],
      // Один выбор периода на «Отчёты» и «Статистику» (решение 05.11.2026 «Один общий») — над ними.
      ['reports', 'Отчёты', () => `${periodBar(statPeriod(), `<button class="btn btn-ghost btn-sm" data-ip-rexp-person="${esc(me.name)}">Выгрузить для бухгалтерии</button>
        <button class="btn btn-ghost btn-sm" data-ip-sxlsx>Статистика xlsx</button>`)}${personReportsHTML(me.name, false)}`],
      ['stats', 'Статистика', () => `${periodBar(statPeriod(), '<button class="btn btn-ghost btn-sm" data-ip-sxlsx>Статистика xlsx</button>')}${statsHTML({ all, people: visiblePeople(), person: me.name, period: statPeriod(), bar: false })}`],
    ];
    // Разделами, а не одной прокруткой (пользователь 24.11.2026: «сделай карточку не прокручивающимся списком а
    // разделами. Иначе сложно будет прокручивать»): виден один выбранный раздел, строка разделов — вкладки.
    const cur = blocks.find(([k]) => k === view.personTab) || blocks[0];
    const body = onRoute ? routeHTML(me) : `<section class="ip-pblock" data-ip-block="${cur[0]}" aria-label="${esc(cur[1])}">${cur[2]()}</section>`;
    return `<section class="ip-work ip-card" aria-label="${esc(me.name)}">
      <header class="ip-card-head ${onRoute ? 'ip-card-head-route' : 'ip-phead'}">
        ${onRoute ? (() => {
          const tabel = !!(routeBack && routeBack.person === me.name && routeBack.tabel);
          return `<button type="button" class="btn btn-ghost btn-sm ip-back" data-ip-route-back title="${tabel ? 'Табель осмотрщиков' : 'Личная карточка осмотрщика'}">‹ ${tabel ? 'Табель' : 'Карточка'}</button>`;
        })() : ''}
        <div class="ip-card-title"><h1>${esc(me.name)}</h1>
          <p class="ip-card-contacts">${me.fired || me.firedSoon ? firedBadge(me) : me.away ? `<span class="ip-badge away">${esc(me.away.label.toLowerCase())} до ${esc(me.away.to.split('-').reverse().join('.'))}</span>` : ''}${prof.phone ? `<a class="ip-cc" href="tel:${esc(tel)}">${esc(prof.phone)}</a>` : '<span class="ip-cc ip-muted">телефон не указан</span>'}
            ${whatsappLink(me.name) ? `<a href="${esc(whatsappLink(me.name))}" target="_blank" rel="noopener" class="ip-cc ip-wa">WhatsApp</a>` : ''}
            ${/^https?:\/\//.test(prof.waGroup || '') ? `<a href="${esc(prof.waGroup)}" target="_blank" rel="noopener" class="ip-cc ip-wa" title="Группа WhatsApp области">Группа WhatsApp</a>` : ''}
            ${(() => { const d = poaDaysLeft(me.name); return d !== null && d <= 14 ? `<span class="ip-badge ${d < 0 ? 'off' : 'away'}">${d < 0 ? 'доверенность истекла' : `доверенность: ${d} дн.`}</span>` : ''; })()}
            ${prof.email ? `<a class="ip-cc" href="mailto:${esc(prof.email)}">${esc(prof.email)}</a>` : '<span class="ip-cc ip-muted">почта не указана</span>'}
            <span class="ip-cc">${esc(areaNames(me.regions) || 'область не указана')}${me.derived && me.regions.length ? ' <span class="ip-muted">(по объектам)</span>' : ''}</span></p></div>
        ${onRoute
    // На «Маршруте» счётчики и «Назначить объекты» не повторяются: они в списке слева и в карточке (пользователь
    // 24.11.2026: «идет дублирование»); управление днём — сразу под шапкой («панели ниже перенести наверх»).
    ? ''
    : `<div class="ip-tiles ip-tiles-head">${tile('В работе', me.live)}${tile('Просрочено', me.late, me.late ? 'warn' : '')}
          ${tile('Свободно', `${me.free} дн.`, '', 'Рабочих дней без плановых осмотров из ближайших 10')}${tile('За 30 дн.', me.done, '', 'Объектов с законченным осмотром')}</div>
        <div class="ip-head-act">
          <button class="btn btn-primary" data-ip-assign-to="${esc(me.name)}">Назначить объекты</button>
        </div>`}
      </header>
      ${onRoute ? '' : `<div class="ip-ptabs">${jumpsHTML('data-ip-ptab', cur[0], blocks.map(([k, l]) => [k, l.split(' · ')[0]]))}
        <button type="button" class="btn btn-ghost btn-sm ip-route-b" data-ip-ptab="route" title="Маршрут осмотрщика на карте">Маршрут на карте ›</button></div>`}
      <div class="ip-card-body">${body}</div>
    </section>`;
  }

  // --- отчёты за день (ТЗ рабочего дня осмотрщика, раздел 3) ---------------
  //
  // Ячейка отчёта: время сдачи; позже начала дня или на следующий день —
  // жёлтой меткой; не сдан к сроку — красной; не рабочий день — причиной.
  const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];
  const WDL = ['воскресенье', 'понедельник', 'вторник', 'среда', 'четверг', 'пятница', 'суббота'];
  const numFmt = (n, frac = 0) => (n === null || n === undefined ? '—' : n.toLocaleString('ru-RU', { maximumFractionDigits: frac, minimumFractionDigits: 0 }));
  function repCell(d, kind) {
    const r = d[kind];
    if (r) {
      const t = reportTime(r.at);
      // Сдан в другой день (до 3 рабочих дней, решение 06.11.2026) — «сдан позже» с датой.
      if ((kind === 'morning' && d.morningFiledLate) || (kind === 'evening' && d.eveningLate)) return `<span class="ip-rmark warn" title="Сдан позже: ${esc(fmtDate(r.at))} ${t}">позже · ${esc(fmtDate(r.at).slice(0, 5))}</span>`;
      if (kind === 'morning' && d.late) return `<span class="ip-rmark warn" title="Позже начала дня по графику (${esc(d.lateFrom)})">${t}</span>`;
      return `<span class="ip-rtime">${t}</span>`;
    }
    if (kind === 'morning' ? d.missingMorning : d.missingEvening) return '<span class="ip-rmark off">не сдан</span>';
    return '<span class="ip-muted">—</span>';
  }
  // Обе ячейки отчётов; в не рабочий день без отчётов — одна, с причиной.
  const repCells = (d) => (!d.work && !d.morning && !d.evening
    ? `<td colspan="2"><span class="ip-muted">${esc(d.reason || 'не рабочий день')}</span></td>`
    : `<td>${repCell(d, 'morning')}</td><td>${repCell(d, 'evening')}</td>`);
  const kmCell = (d) => `${numFmt(d.km)}${d.kmBy === 'route' ? ' <abbr class="ip-muted" title="Одометра нет — пробег по маршруту">марш.</abbr>' : d.kmBy === 'taxi' ? ' <abbr class="ip-muted" title="Такси — пробег по маршруту">такси</abbr>' : d.transfers ? ` <abbr class="ip-muted" title="Пересадок: ${d.transfers}">пер. ${d.transfers}</abbr>` : ''}`;
  const repSel = () => { const x = detail[detail.length - 1]; return x && x.kind === 'report' ? `${x.name}|${x.date}` : ''; };
  const reportTiles = (t, n) => `<div class="ip-tiles ip-reptiles">${tile('Утренний сдан', `${t.morning} из ${n}`)}${tile('Вечерний сдан', `${t.evening} из ${n}`)}
    ${tile('Поздний выезд', t.late, t.late ? 'warn' : '', 'Утренний отчёт позже начала дня по графику')}${tile('Пропусков', t.missing, t.missing ? 'warn' : '', 'Отчёт не сдан к сроку')}
    ${tile('Пробег, км', numFmt(t.km))}${tile('Литры', numFmt(t.litres, 1), '', 'Пробег × расход авто / 100')}</div>`;

  // Итоги по сотрудникам за период (раздел 9 ТЗ рабочего дня): строка на
  // осмотрщика, суммы — в своих столбцах итоговой строки; щелчок — отчёты
  // осмотрщика; выгрузка — xlsx (сводка и по дням).
  // Период — один на «Статистику», «Итоги» и отчёты осмотрщика, у всех и в карточке осмотрщика (решение
  // пользователя 05.11.2026 «Один общий»): переходя между ними, смотришь тот же отрезок (statsData.js).
  const statSel = { unit: 'month', offset: 0, from: todayD.slice(0, 8) + '01', to: todayD };
  const statPeriod = () => periodOf(statSel.unit, statSel.offset, statSel);
  // Итоги — по сегодня включительно: дни впереди не наступили.
  const sumPeriod = { get from() { return statPeriod().from; }, get to() { return statPeriod().upto; } };
  function totalsHTML(list, bar = true) {
    const rows = employeeSummary(all, list.filter((p) => !p.fired).map((p) => p.name), sumPeriod.from, sumPeriod.to);
    const tot = (k) => rows.reduce((n, r) => n + (typeof k === 'function' ? k(r) : r[k]), 0);
    const cell = (v, warn) => `<td class="num ${warn && v ? 'ip-late' : ''}">${v ? numFmt(v, 1) : '—'}</td>`;
    return `${bar ? periodBar(statPeriod(), '<button class="btn btn-ghost btn-sm" data-ip-sum-xlsx>Выгрузить xlsx</button><button class="btn btn-ghost btn-sm" data-ip-tabel="">Табель xlsx</button>') : ''}
      <div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-sumtbl">
        <colgroup><col class="c-name">${'<col class="c-k">'.repeat(10)}<col class="c-cad"></colgroup>
        <thead><tr><th rowspan="2">Осмотрщик</th><th colspan="4" class="grp">Выезды</th><th colspan="2" class="grp">Пробег</th><th colspan="2" class="grp">Отчёты</th><th colspan="2" class="grp">Пропущено</th><th rowspan="2" class="num" title="Строк запросов документов: получено / нет в кадастре / отказ">Кадастр</th></tr>
          <tr><th class="num" title="Рабочих дней с выездами">Дней</th><th class="num">Объектов</th><th class="num">ОИ</th><th class="num">Снимков</th>
          <th class="num">Км</th><th class="num">Литры</th><th class="num">Вовремя</th><th class="num">Поздно</th><th class="num" title="Отчёт не сдан к сроку">Отчётов</th><th class="num" title="Дата прошла, осмотр не начат">Выездов</th></tr></thead>
        <tbody>${rows.map((r) => `<tr data-ip-sum-open="${esc(r.name)}" tabindex="0">
          <td>${esc(r.name)}</td>${cell(r.tripDays)}${cell(r.objects)}${cell(r.oi)}${cell(r.photos)}
          ${cell(r.km)}${cell(r.litres)}${cell(r.onTime)}${cell(r.late, true)}${cell(r.missedReports, true)}${cell(r.missedTrips, true)}
          <td class="num">${r.cad.got + r.cad.none + r.cad.refused ? `${r.cad.got} / ${r.cad.none} / ${r.cad.refused}` : '—'}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Итого</th>${['tripDays', 'objects', 'oi', 'photos'].map((k) => cell(tot(k))).join('')}
          ${cell(tot('km'))}${cell(Math.round(tot('litres') * 100) / 100)}${cell(tot('onTime'))}${cell(tot('late'))}${cell(tot('missedReports'))}${cell(tot('missedTrips'))}
          <td class="num">${tot((r) => r.cad.got)} / ${tot((r) => r.cad.none)} / ${tot((r) => r.cad.refused)}</td></tr></tfoot>
      </table></div></div>`;
  }

  // --- табличный вид осмотрщиков (раздел 10 ТЗ рабочего дня) ----------------
  //
  // «Буквально Excel, который потом может парситься в систему»: все поля
  // карточки, авто и свои поля — столбцами, правка в ячейках сразу
  // сохраняется в профиль (kernel/grid.js); на весь экран; выгрузка xlsx и
  // загрузка обратно — со сверкой по ФИО и показом изменений до применения:
  // пустое дописывается, различающееся — по отметке (правило слияния из
  // импорта APCS; практики предпросмотра импорта — csvbox, Grist, Coefficient).
  const FUELS = carFuels();
  const regionNames = () => Object.values(ENI_REGIONS);
  function gridCols() {
    const car = (key, label, type = 'text', extra = {}) => ({ key: `car.${key}`, label, type, width: 120, ...extra,
      get: (p) => p.car[key] || '', set: (v, p) => ({ car: { ...p.car, [key]: v } }) });
    const cols = [
      { key: 'name', label: 'ФИО', width: 250, readOnly: true, get: (p, n) => n },
      { key: 'manager', label: 'Ответственное лицо', type: 'list', width: 190, filter: 'select', options: managerNames(), title: 'Региональный менеджер, за которым закреплён осмотрщик' },
      { key: 'phone', label: 'Телефон', width: 150 },
      { key: 'whatsapp', label: 'WhatsApp', width: 150 },
      { key: 'email', label: 'Почта', width: 180 },
      { key: 'phoneType', label: 'Тип телефона', type: 'list', options: ['Android', 'iOS'], width: 110,
        get: (p) => (p.phoneType === 'ios' ? 'iOS' : p.phoneType === 'android' ? 'Android' : ''), set: (v) => ({ phoneType: v === 'iOS' ? 'ios' : v === 'Android' ? 'android' : '' }) },
      { key: 'waGroup', label: 'Группа WhatsApp', width: 150 },
      { key: 'regions', label: 'Области', type: 'multi', options: zoneNames(regionNames()).map(zoneLabel), width: 170, title: 'Выбор нескольких: пробел отмечает, Enter сохраняет',
        get: (p) => zoneNames(regionNames()).filter((z) => p.regions.some((r) => sameZone(r, z))).map(zoneLabel).join(', '),
        set: (v) => ({ regions: zoneNames(regionNames()).filter((z) => String(v || '').split(/,\s*/).includes(zoneLabel(z))).flatMap(zoneMembers) }) },
      { key: 'fired', label: 'Статус', type: 'list', options: ['Работает', 'Уволен'], width: 100, get: (p) => (p.fired ? 'Уволен' : 'Работает'), set: (v) => ({ fired: v === 'Уволен' }) },
      { key: 'startDate', label: 'Работает с', type: 'date', width: 105 },
      { key: 'firedDate', label: 'Уволен с', type: 'date', width: 105 },
      { key: 'birthDate', label: 'Дата рождения', type: 'date', width: 110 },
      { key: 'homeAddress', label: 'Адрес жилья', width: 220 },
      { key: 'tempAddress', label: 'Временный адрес', width: 200 },
      { key: 'tempFrom', label: 'Временный с', type: 'date', width: 105 },
      { key: 'tempTo', label: 'Временный по', type: 'date', width: 105 },
      { key: 'poaNumber', label: 'Доверенность №', width: 120 },
      { key: 'poaUntil', label: 'Доверенность до', type: 'date', width: 120 },
      ...(CAD_KADASTR_ON ? [{ key: 'cadastre', label: 'Доступ в кадастр', type: 'bool', width: 110 }] : []),
      { key: 'sched.from', label: 'Начало дня', type: 'time', width: 90, get: (p) => p.schedule.from, set: (v, p) => ({ schedule: { ...p.schedule, from: v || '09:00' } }) },
      { key: 'sched.to', label: 'Конец дня', type: 'time', width: 90, get: (p) => p.schedule.to, set: (v, p) => ({ schedule: { ...p.schedule, to: v || '18:00' } }) },
      car('make', 'Авто', 'text', { width: 170 }), car('year', 'Год авто', 'number', { width: 80 }), car('plate', 'Госномер'),
      car('engine', 'Объём, л', 'number', { width: 80 }), car('consumption', 'Расход на 100 км', 'number'),
      car('fuel', 'Топливо', 'list', { options: FUELS, width: 90 }), car('note', 'Авто: комментарий', 'text', { width: 160 }),
      { key: 'note', label: 'Примечание', width: 200 },
    ];
    const KIND = { text: 'text', number: 'number', date: 'date', bool: 'bool', list: 'list' };
    allCustomFields().forEach((f) => cols.push({ key: `cf.${f.id}`, label: f.label, type: KIND[f.kind] || 'text', options: f.kind === 'list' ? f.options : undefined, width: 130,
      get: (p) => (f.kind === 'bool' ? !!p.custom[f.id] : p.custom[f.id] || ''),
      set: (v, p) => (f.required && !String(v ?? '').trim() ? { error: `«${f.label}» — обязательное поле` } : { custom: { ...p.custom, [f.id]: v } }) }));
    return cols;
  }
  // Регионалы — из уже указанных ответственных и из сотрудников системы.
  //
  // ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: справочник пользователей с ролью «региональный
  // менеджер»; ответственное лицо выбирается из него, а не вписывается.
  // Регионалы для «Ответственного лица» — выпадающим списком (пользователь 07.12.2026: «Сюда список регионалов выпадающий»).
  // ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: реестра пользователей с ролями в макете нет — список собран из уже закреплённых и текущего
  // пользователя; на сервере — пользователи с ролью «региональный менеджер» (по областям или все — решить там).
  const managerNames = () => [...new Set([session.state.person, ...profileNames().map((n) => profileOf(n).manager)].filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ru'));
  const regionOfPerson = (name) => { const p = people.find((x) => x.name === name); return (profileOf(name).regions[0]) || (p && p.regions[0]) || ''; };
  const gridNames = () => [...new Set([...profileNames(), ...people.map((p) => p.name)])].sort((a, b) => a.localeCompare(b, 'ru'));
  const gridRows = (cols) => gridNames().map((name) => {
    const p = profileOf(name);
    return { id: name, cells: Object.fromEntries(cols.map((c) => [c.key, c.get ? c.get(p, name) : p[c.key] ?? (c.type === 'bool' ? false : '')])) };
  });
  // Правки ячеек → профили. Ошибка значения (область) — сообщением, без сохранения.
  function saveCells(cols, changes) {
    const errs = [];
    const byName = new Map();
    changes.forEach((ch) => { if (!byName.has(ch.id)) byName.set(ch.id, []); byName.get(ch.id).push(ch); });
    byName.forEach((list, name) => {
      let patch = {};
      list.forEach((ch) => {
        const col = cols.find((c) => c.key === ch.key);
        const cur = { ...profileOf(name), ...patch };
        const out = col.set ? col.set(ch.value, cur) : { [col.key]: ch.value };
        if (out.error) errs.push(`${name}: ${out.error}`);
        else patch = { ...patch, ...out };
      });
      if (Object.keys(patch).length) saveProfile(name, patch);
    });
    return errs;
  }
  let grid = null;
  let gridState = null;     // вид таблицы — переживает перерисовку страницы
  let gridSaving = false;   // своя правка: страница не перерисовывается
  let gridFull = false;
  let imp = null;     // разбор загруженного файла
  // Своё поле — прямо из таблицы (указание пользователя 13.10.2026: «свои
  // поля добавляем прямо в таблице»): «+ поле» в шапке открывает строку над
  // таблицей — название, вид, варианты, обязательность; поле встаёт
  // последним столбцом. Без окна поверх страницы.
  let cfAdding = false;
  const cfAddHTML = () => `<div class="ip-cfadd" role="group" aria-label="Новое поле таблицы">
      <input class="input" data-ip-cfn="label" placeholder="Название поля" aria-label="Название поля" maxlength="60">
      <select class="select" data-ip-cfn="kind" aria-label="Вид поля">${FIELD_KINDS.map((k) => `<option value="${k.key}">${k.label}</option>`).join('')}</select>
      <input class="input" data-ip-cfn="options" data-ip-cf-optsbox hidden placeholder="Варианты через запятую" aria-label="Варианты через запятую">
      <label class="ip-check"><input type="checkbox" data-ip-cfn-req> Обязательное</label>
      <span class="ip-err" data-ip-cf-err role="alert"></span>
      <button class="btn btn-primary btn-sm" data-ip-cf-add>Добавить</button>
      <button class="btn btn-ghost btn-sm" data-ip-cf-cancel>Отмена</button></div>`;
  function tableHTML() {
    if (imp) return importHTML();
    return `<div class="ip-gridwrap ${gridFull ? 'full' : ''}" data-ip-gridwrap>
      <div class="ip-repbar">
        <span class="ip-hint">Правка — ввод или F2, Esc — отмена; блоки — Ctrl+C / Ctrl+V из Excel и в Excel; Ctrl+Z — отменить.</span>
        <div class="ip-route-act">
          <button class="btn btn-ghost btn-sm" data-ip-grid-full aria-pressed="${gridFull}">${gridFull ? 'Свернуть (Esc)' : 'На весь экран'}</button>
          <button class="btn btn-ghost btn-sm" data-ip-cf-open title="Новый столбец таблицы — своё поле осмотрщиков">+ Своё поле</button>
          <button class="btn btn-ghost btn-sm" data-ip-grid-xlsx>Выгрузить xlsx</button>
          <button class="btn btn-ghost btn-sm" data-ip-grid-import>Загрузить xlsx</button>
        </div>
      </div>
      ${cfAdding ? cfAddHTML() : ''}
      <div class="ip-grid" data-ip-grid></div>
    </div>`;
  }
  function mountTable() {
    const box = scope.$('[data-ip-grid]');
    if (!box) return;
    const cols = gridCols();
    grid = mountGrid(box, {
      label: 'Осмотрщики', columns: cols, rows: gridRows(cols), frozen: 1, widths: view.gridWidths, state: gridState,
      // Разделы — по ответственному лицу, подразделы — по области (первой из
      // областей осмотрщика; без областей — по объектам назначений).
      groups: {
        title: ['Ответственное лицо'],
        levels: [(r) => r.cells.manager, (r) => regionOfPerson(r.id)],
        empty: ['Не закреплён', 'Область не указана'],
      },
      onWidths: (w) => { view.gridWidths = w; },
      // ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: порядок и ширины столбцов — личная настройка
      // (сейчас — в памяти вкладки и её хранилище); на сервере — профиль
      // пользователя или общий вид для всех регионалов: решить, чей порядок.
      order: view.gridOrder,
      onOrder: (keys) => { view.gridOrder = keys; },
      onAddColumn: () => { cfAdding = true; redraw(); const f = scope.$('.ip-cfadd [data-ip-cfn="label"]'); if (f) f.focus(); },
      onChange: (changes) => {
        gridSaving = true;
        let errs;
        try { errs = saveCells(cols, changes); } finally { gridSaving = false; }
        if (errs.length) host.toast(errs[0], 'warn');
        grid.refresh(gridRows(cols));
      },
      onEscape: () => { if (gridFull) { gridFull = false; scope.$('[data-ip-gridwrap]').classList.remove('full'); const b = scope.$('[data-ip-grid-full]'); b.textContent = 'На весь экран'; b.setAttribute('aria-pressed', 'false'); } },
    });
  }
  // Сверка загруженного файла: строки — по ФИО, столбцы — по подписи шапки.
  function diffImport(sheetRows) {
    const cols = gridCols();
    // Шапка — первая строка со столбцом «ФИО»: над ней у выгрузки заголовок и даты (kernel/xlsx.js).
    const hi = sheetRows.slice(0, 12).findIndex((r) => (r || []).some((x) => String(x).trim() === 'ФИО'));
    const head = (sheetRows[Math.max(0, hi)] || []).map((x) => String(x).trim());
    const at = new Map(head.map((h, i) => [h, i]));
    const fio = at.get('ФИО');
    if (fio === undefined) return { error: 'В листе нет строки шапки со столбцом «ФИО»' };
    const known = new Set(gridNames());
    const items = [];
    const unknown = [];
    const errors = [];
    let same = 0;
    sheetRows.slice(hi + 1).forEach((r) => {
      const name = String(r[fio] || '').trim();
      if (!name) return;
      if (!known.has(name)) { unknown.push(name); return; }
      const p = profileOf(name);
      cols.forEach((col) => {
        if (col.readOnly || !at.has(col.label)) return;
        const parsed = parseCell(col, r[at.get(col.label)]);
        if (parsed.error) { errors.push(`${name}, «${col.label}»: ${parsed.error}`); return; }
        const cur = col.get ? col.get(p, name) : p[col.key];
        const curT = cellText(col, cur);
        const nextT = cellText(col, parsed.value);
        if (curT === nextT || (!nextT && col.type !== 'bool')) { if (curT === nextT) same++; return; }
        const kind = !curT ? 'fill' : 'change';
        items.push({ name, key: col.key, label: col.label, cur: curT, next: nextT, value: parsed.value, kind, on: kind === 'fill' });
      });
    });
    return { items, unknown, errors, same };
  }
  function importHTML() {
    const fill = imp.items.filter((x) => x.kind === 'fill');
    const change = imp.items.filter((x) => x.kind === 'change');
    const on = imp.items.filter((x) => x.on).length;
    const row = (x, i) => `<tr><td><input type="checkbox" data-ip-imp="${i}" ${x.on ? 'checked' : ''} aria-label="Применить"></td>
      <td>${esc(x.name)}</td><td>${esc(x.label)}</td><td class="ip-imp-cur">${esc(x.cur) || '<span class="ip-muted">пусто</span>'}</td><td class="ip-imp-next">${esc(x.next) || '<span class="ip-muted">пусто</span>'}</td></tr>`;
    return `<div class="ip-repbar"><b>Загрузка «${esc(imp.file)}» — проверьте изменения</b>
        <div class="ip-route-act"><button class="btn btn-ghost btn-sm" data-ip-imp-cancel>Отменить</button>
          <button class="btn btn-primary btn-sm" data-ip-imp-apply ${on ? '' : 'disabled'}>Применить отмеченные (${on})</button></div></div>
      <div class="ip-tiles ip-reptiles">${tile('Дописать', fill.length, '', 'Поле пустое — значение из файла дописывается')}${tile('Изменить', change.length, change.length ? 'warn' : '', 'Значения различаются — применяется по отметке')}
        ${tile('Без изменений', imp.same)}${tile('Нет в справочнике', imp.unknown.length, imp.unknown.length ? 'warn' : '', imp.unknown.join(', '))}${tile('Ошибки', imp.errors.length, imp.errors.length ? 'warn' : '')}</div>
      ${imp.errors.length ? `<p class="ip-warn off">${esc(imp.errors.slice(0, 3).join('; '))}${imp.errors.length > 3 ? ` и ещё ${imp.errors.length - 3}` : ''}</p>` : ''}
      ${imp.unknown.length ? `<p class="ip-warn">Нет в справочнике, не загружены: ${esc(imp.unknown.join(', '))}.</p>` : ''}
      ${imp.items.length ? `<div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-imptbl">
        <colgroup><col class="c-x"><col class="c-name"><col class="c-f"><col><col></colgroup>
        <thead><tr><th><input type="checkbox" data-ip-imp-all ${on === imp.items.length ? 'checked' : ''} aria-label="Отметить все"></th><th>ФИО</th><th>Поле</th><th>Сейчас</th><th>В файле</th></tr></thead>
        <tbody>${change.length ? `<tr class="ip-imp-grp"><th colspan="5">Изменить — ${change.length}</th></tr>` : ''}${imp.items.map((x, i) => (x.kind === 'change' ? row(x, i) : '')).join('')}
          ${fill.length ? `<tr class="ip-imp-grp"><th colspan="5">Дописать — ${fill.length}</th></tr>` : ''}${imp.items.map((x, i) => (x.kind === 'fill' ? row(x, i) : '')).join('')}</tbody>
      </table></div></div>` : '<p class="ip-hint ip-empty">Изменений нет — файл совпадает с данными.</p>'}`;
  }

  function allReportsHTML(list) {
    const rows = reportDayRows(list, rep.day);
    const t = reportTotals(rows);
    const n = t.due;
    const wd = new Date(rep.day + 'T00:00:00').getDay();
    const rel = rep.day === todayD ? 'сегодня' : rep.day === shiftD(todayD, -1) ? 'вчера' : rep.day === lastWorkday() ? `${WDL[wd]}, последний рабочий` : WDL[wd];
    const sel = repSel();
    return `<div class="ip-repbar">
        <div class="ip-daynav" role="group" aria-label="День отчётов">
          <button class="btn btn-ghost btn-sm" data-ip-rday="-1" aria-label="Предыдущий день">‹</button>
          <input class="input" type="date" data-ip-rday-set value="${rep.day}" max="${todayD}" aria-label="День">
          <button class="btn btn-ghost btn-sm" data-ip-rday="1" aria-label="Следующий день" ${rep.day >= todayD ? 'disabled' : ''}>›</button>
          <span class="ip-repday">${esc(rel)}</span>
        </div>
        <div class="ip-repexp" role="group" aria-label="Выгрузка для бухгалтерии">
          <span>Бухгалтерии</span>
          <input class="input" type="date" data-ip-rexp="from" value="${rep.from}" max="${todayD}" aria-label="Период с">
          <span>—</span>
          <input class="input" type="date" data-ip-rexp="to" value="${rep.to}" max="${todayD}" aria-label="Период по">
          <button class="btn btn-ghost btn-sm" data-ip-rexp-go>Выгрузить xlsx</button>
        </div>
      </div>
      ${reportTiles(t, n)}
      ${rows.length ? `<div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-reptbl">
        <colgroup><col class="c-name"><col class="c-rep"><col class="c-rep"><col class="c-k"><col class="c-k"><col class="c-k"><col class="c-k"><col class="c-fuel"></colgroup>
        <thead><tr><th>Осмотрщик</th><th>Утренний</th><th>Вечерний</th><th class="num" title="Назначений с плановой датой этого дня">План</th>
          <th class="num" title="Отмечено осмотренным в вечернем отчёте">Осмотрено</th><th class="num">Пробег, км</th><th class="num">Литры</th><th>Топливо</th></tr></thead>
        <tbody>${rows.map(({ name, d, planned, inspected }) => `<tr data-ip-dp-open="report:${esc(name)}|${rep.day}" tabindex="0" class="${sel === `${name}|${rep.day}` ? 'cur' : ''}">
          <td>${esc(name)}</td>${repCells(d)}
          <td class="num">${planned || '—'}</td><td class="num">${inspected === null ? '—' : inspected}</td>
          <td class="num">${kmCell(d)}</td><td class="num">${numFmt(d.litres, 1)}</td><td>${esc(d.fuel || '—')}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Итого</th><td>${t.morning} из ${n}</td><td>${t.evening} из ${n}</td><td class="num">${t.planned}</td><td class="num">${t.inspected}</td>
          <td class="num">${numFmt(t.km)}</td><td class="num">${numFmt(t.litres, 1)}</td><td></td></tr></tfoot>
      </table></div></div>` : '<p class="ip-hint ip-empty">Под фильтр никто не подошёл.</p>'}`;
  }

  // --- маршрут дня и нормы осмотра (пункты 7.2–7.4) ------------------------
  //
  // Слева — остановки по порядку: дорога и осмотр у каждой, прибытие и
  // уход; справа — карта OSM с домом, номерами остановок и кругом маршрута.
  // Предложенные системой объекты — совет: лишний убирается, остальные
  // назначаются одной кнопкой на этот день.
  const firstWorkday = (name) => { for (let k = 0; k < 14; k++) { const d = shiftD(todayD, k); if (workdayOf(name, d).ok) return d; } return todayD; };
  // mode — 'day' (маршрут дня) | 'all' (все объекты осмотрщика на карте,
  // замечание пользователя 29.10.2026 «Нужен просмотр и всех обьектов»).
  // add — открытая вкладка «Добавить на день»: late | nodate | prop | '' (предложения — только при открытой вкладке;
  // прежде — переключатель, по умолчанию скрыто, 29.10.2026).
  // pick — отмеченные предложенные: назначаются только они (пользователь 24.11.2026: «Предложенное мы выбираем, а не
  // все добавляем. То есть выбрали - добавили»); open — остановка с раскрытой сводкой «ОЦ + ОИ» («можем краткую
  // сводку по обьекту посмотреть при выборе. По ОЦ + ОИ»).
  const route = { day: '', person: '', skip: new Set(), pick: new Set(), open: '', homeMode: false, mode: 'day', add: '' };
  const routeReset = () => { route.skip = new Set(); route.pick = new Set(); route.open = ''; };
  // Сводка объекта под строкой остановки: ОЦ — ЕНИ, вид, учреждение, статус, площадь, срок, досрочно; ОИ — ЕНИ и
  // опознавательные сведения, свободен, назначен или осмотрен.
  function stopSummaryHTML(s) {
    const c = objectContents(s.typeId, s.id);
    if (!c) return '';
    const b = inspectionObjBrief(s.typeId, c.rec) || { eni: s.eni || '', sub: s.typeLabel || '', facts: [] };
    const due = deadlineOf(s.typeId, s.id);
    const scope = earlyScopeOf(s.typeId, s.id);
    const oc = [b.eni ? `<span class="mono">${esc(fmtEni(b.eni) || b.eni)}</span>` : '', esc(b.sub), esc(s.status || ''), ...b.facts.map(esc),
      due ? `срок ${esc(fmtDate(due))}` : '', s.early ? '<span class="ip-flag early">досрочно</span>' : ''].filter(Boolean).join(' · ');
    const oiState = (id) => { const x = c.cov.by.get(id); return x ? (x.kind === 'done' ? 'осмотрен' : `назначен: ${esc(x.a.person)}`) : (scope && !scope.includes(id) ? 'вне досрочного' : 'свободен'); };
    const ois = c.oi.map((o) => {
      const br = [o.brief.eni ? `<span class="mono">${esc(fmtEni(o.brief.eni) || o.brief.eni)}</span>` : '', ...o.brief.facts.map(esc)].filter(Boolean).join(' · ');
      return `<li><span class="ip-sum-oi">${esc(o.label)}${o.early ? ' <span class="ip-flag early">досрочно</span>' : ''}</span>${br ? `<small>${br}</small>` : ''}<em>${oiState(o.id)}</em></li>`;
    }).join('');
    return `<div class="ip-stop-more" data-ip-stop-more="${esc(s.typeId + '|' + s.id)}">
        <p class="ip-sum-oc">${oc}</p>
        ${c.oi.length ? `<ul class="ip-sum-ois">${ois}</ul>` : '<p class="ip-hint">Объектов имущества нет — осматривается объект целиком.</p>'}
        <a class="btn btn-ghost btn-sm" href="${esc(build({ typeId: s.typeId, ocId: s.id }))}">Карточка объекта</a>
      </div>`;
  }
  let routeMap = null;
  // Откуда открыт «Маршрут дня»: табель или раздел карточки — туда ведёт «‹» в его шапке.
  let routeBack = null;
  // Карта жилья в личной карточке (пользователь 07.12.2026: «В личной карточке необходимо иметь возможность на
  // карте указать дом! Не прячем в другие экраны!»): щелчок ставит выбранную точку — дом или временное жильё,
  // точку можно перетащить; координаты пишутся в поле карточки и сохраняются вместе с ней (строка сохранения).
  let homeMap = null;
  let homeKind = 'homeGps';
  let homeSide = false;
  async function mountHomeMap() {
    const box = scope.$('[data-ip-home-map]');
    if (!box) return;
    const gl = await loadMapLibre(host.ensureStyle);
    if (!box.isConnected) return;
    if (homeMap) { homeMap.remove(); homeMap = null; }
    const inp = (k) => scope.$(`[data-ip-c="${k}"]`);
    const gps = (k) => parseGps(inp(k) ? inp(k).value : '');
    const start = gps(homeKind) || gps('homeGps') || gps('tempGps');
    const map = await createMap(gl, box, start ? { center: [start[1], start[0]], zoom: 15 } : {});
    if (!box.isConnected) { map.remove(); return; }
    homeMap = map;
    const pins = {};
    const setGps = (k, ll) => {
      const el = inp(k);
      if (!el) return;
      el.value = `${ll.lat.toFixed(5)}, ${ll.lng.toFixed(5)}`;
      el.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const put = (k) => {
      const p = gps(k);
      if (!p) { if (pins[k]) { pins[k].remove(); delete pins[k]; } return; }
      if (pins[k]) { pins[k].setLngLat([p[1], p[0]]); return; }
      const el = document.createElement('div');
      el.className = `ip-pin home ip-hmap-pin${k === 'tempGps' ? ' temp' : ''}`;
      el.innerHTML = `<span>${k === 'tempGps' ? 'В' : '⌂'}</span>`;
      el.title = k === 'tempGps' ? 'Временное жильё' : 'Дом';
      el.setAttribute('aria-label', el.title);
      pins[k] = new gl.Marker({ element: el, anchor: 'center', draggable: true }).setLngLat([p[1], p[0]]).addTo(map);
      pins[k].on('dragend', () => setGps(k, pins[k].getLngLat()));
    };
    ['homeGps', 'tempGps'].forEach(put);
    map.on('click', (e) => setGps(homeKind, e.lngLat));
    box._put = put;
    box._fly = (k) => { const p = gps(k); if (p) map.flyTo({ center: [p[1], p[0]], zoom: Math.max(map.getZoom(), 15) }); };
  }
  const dur = (m) => (m >= 60 ? `${Math.floor(m / 60)} ч ${m % 60} мин` : `${m} мин`);
  // Дальняя область плана (route.js, far): сколько ехать и кто ближе — с
  // его свободными днями; никого — только предупреждение.
  const ddmm = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
  function farHTML(f) {
    const where = f.regions.length ? areaNames(f.regions) : 'Область плана';
    const head = `<p class="ip-warn">${esc(where)}: в день с возвращением не укладывается — до ближайшего объекта ${f.km} км, ≈ ${dur(f.min)} в одну сторону.</p>`;
    if (!f.closer.length) return head + '<p class="ip-hint">Осмотрщиков, у которых этот круг укладывается в день, нет.</p>';
    return head + `<ul class="ip-hint ip-far">${f.closer.map((c) => `<li><b>${esc(c.name)}</b> — ${c.km} км от дома до ближайшего объекта; ${c.days.length
      ? `свободные дни: ${c.days.map(ddmm).join(', ')}` : 'свободных дней до конца месяца нет'}</li>`).join('')}</ul>`;
  }
  function personObjects(name) {
    return allAssignments().filter((a) => a.person === name && isLive(a))
      .map((a) => ({ a, s: all.get(a.typeId + '|' + a.ocId), gps: gpsOfObject(a.typeId, a.ocId), late: isOverdue(a) }))
      .filter((x) => x.s)
      .sort((x, y) => String(x.a.plannedAt || '9999').localeCompare(String(y.a.plannedAt || '9999')));
  }
  function allObjectsHTML(me) {
    const list = personObjects(me.name);
    const groups = new Map();
    list.forEach((x, i) => {
      const k = x.a.plannedAt || '';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push({ ...x, n: i + 1 });
    });
    const late = list.filter((x) => x.late).length;
    const none = list.filter((x) => !x.a.plannedAt).length;
    const wdOf = (iso) => WDL[new Date(iso + 'T00:00:00').getDay()].slice(0, 2);
    return `<div class="ip-route">
        <div class="ip-route-side">
          <div class="ip-stops-head">
            <span class="ip-legend"><i class="k-fixed"></i>с датой ${list.length - none - late}</span>${late ? `<span class="ip-legend"><i class="k-late"></i>просрочено ${late}</span>` : ''}${none ? `<span class="ip-legend"><i class="k-none"></i>без даты ${none}</span>` : ''}
          </div>
          ${list.length ? `<ol class="ip-stops">${[...groups.entries()].map(([day, xs]) => `<li class="ip-dgroup">
            ${day ? `<button type="button" class="ip-dgroup-h" data-ip-route-goday="${esc(day)}" title="Маршрут этого дня">${esc(wdOf(day))} ${esc(fmtDate(day))} · ${xs.length} ${plural(xs.length, 'объект', 'объекта', 'объектов')}<span>маршрут дня →</span></button>`
    : `<span class="ip-dgroup-h none">без плановой даты · ${xs.length}</span>`}
            <ol class="ip-stops">${xs.map((x) => `<li class="ip-stop ${x.late ? 'late' : x.a.plannedAt ? 'fixed' : 'none'}" data-ip-stop="${x.n}">
              <span class="ip-stop-n">${x.n}</span>
              <div class="ip-stop-b"><b class="ip-stop-h">${esc(x.s.title)}</b>
                <span class="ip-sub">${esc([x.s.typeLabel, x.s.institution].filter(Boolean).join(' · '))}</span></div>
              <button type="button" class="ip-x ip-open" data-ip-dp-open="assign:${esc(x.a.id)}" aria-label="Подробности назначения" title="Подробности назначения">›</button>
            </li>`).join('')}</ol></li>`).join('')}</ol>`
    : '<p class="ip-hint ip-empty">Объектов в работе нет.</p>'}
        </div>
        <div class="ip-map-wrap">
          <div class="ip-map" data-ip-map role="img" aria-label="Все объекты осмотрщика на карте"></div>
        </div>
      </div>
      ${list.some((x) => !x.gps) ? `<p class="ip-hint">Без координат, не на карте: ${list.filter((x) => !x.gps).map((x) => esc(x.s.title)).join('; ')}.</p>` : ''}`;
  }

  // Маршрут осмотрщика (переработка 24.11.2026 — пользователь: «В такой реализации мало удобства», «идет
  // дублирование», «панели ниже перенести наверх»; запись графа audit-ekrana-regionala-24-11-2026-…):
  //   * наверху одной строкой — «День | Все объекты», полоса недели (объектов на день, отсутствие), стрелки, дата;
  //   * слева — «На ДД.ММ»: назначенное на день по порядку объезда, итоги дня — строкой, только у непустого дня;
  //   * ниже — «Добавить на день»: «Просрочено», «Без даты» (уже назначенные ему — меняется плановая дата) и
  //     «Предложения» (свободные объекты рядом — назначаются); выбрали галочками — «Поставить на ДД.ММ»; щелчок по
  //     названию — сводка «ОЦ + ОИ»; точки открытой вкладки — на карте, щелчок по точке ставит галочку.
  // Ответы пользователя 24.11.2026: просроченные и без даты — «Да, оба вида»; предложения — «Вкладкой, на карте —
  // при открытой».
  const propOn = () => route.add === 'prop';
  // Кандидаты открытой вкладки: { key, s, gps, a?, n } — n — номер на карте (у предложенных — номер в маршруте).
  function routeCands(name, r) {
    if (route.add === 'prop') return r.stops.map((x, i) => ({ ...x, n: i + 1 })).filter((x) => !x.fixed);
    const mine = personObjects(name);
    const list = route.add === 'nodate' ? mine.filter((x) => !x.a.plannedAt) : route.add === 'late' ? mine.filter((x) => x.late) : [];
    return list.map((x, i) => ({ key: 'a:' + x.a.id, s: x.s, gps: x.gps, a: x.a, n: i + 1 }));
  }
  function weekHTML(name) {
    const d0 = new Date(route.day + 'T00:00:00');
    const mon = shiftD(route.day, -((d0.getDay() + 6) % 7));
    const days = Array.from({ length: 7 }, (_, k) => shiftD(mon, k));
    const n = new Map();
    allAssignments().forEach((a) => { if (a.person === name && a.plannedAt && (isLive(a) || a.state === 'done')) n.set(a.plannedAt, (n.get(a.plannedAt) || 0) + 1); });
    const cell = (d) => {
      const w = workdayOf(name, d);
      const c = n.get(d) || 0;
      const t = w.ok ? `${fmtDate(d)}: объектов ${c}` : `${fmtDate(d)}: ${w.reason}`;
      return `<button type="button" class="ip-wday ${d === route.day ? 'on' : ''} ${w.ok ? '' : 'off'} ${d === todayD ? 'today' : ''}" data-ip-route-goday="${d}" aria-pressed="${d === route.day}" title="${esc(t)}">
          <span>${esc(WDL[new Date(d + 'T00:00:00').getDay()].slice(0, 2))} ${d.slice(8, 10)}</span><b>${c || (w.ok ? '—' : '·')}</b></button>`;
    };
    return `<div class="ip-week" role="group" aria-label="Неделя">
        <button class="btn btn-ghost btn-sm" data-ip-route-day="-7" aria-label="Предыдущая неделя">‹</button>
        ${days.map(cell).join('')}
        <button class="btn btn-ghost btn-sm" data-ip-route-day="7" aria-label="Следующая неделя">›</button>
      </div>`;
  }
  function routeHTML(me) {
    if (route.person !== me.name) { route.person = me.name; route.day = firstWorkday(me.name); routeReset(); route.homeMode = false; }
    const modeSeg = `<div class="seg ip-route-mode" role="group" aria-label="Что показать">
      <button type="button" class="${route.mode !== 'all' ? 'on' : ''}" data-ip-route-mode="day" aria-pressed="${route.mode !== 'all'}">День</button>
      <button type="button" class="${route.mode === 'all' ? 'on' : ''}" data-ip-route-mode="all" aria-pressed="${route.mode === 'all'}">Все объекты</button></div>`;
    if (route.mode === 'all') return `<div class="ip-routebar">${modeSeg}</div>${allObjectsHTML(me)}`;
    const r = dayRoute(all, me.name, route.day, route.skip, { propose: propOn() });
    const wd = WDL[new Date(route.day + 'T00:00:00').getDay()];
    const km = (v) => v.toFixed(1).replace('.', ',');
    const leg = (x) => (x.km < 0.3 ? 'рядом' : `+${x.drive} мин · ${km(x.km)} км`);
    const sub = (s) => esc([s.typeLabel, s.metrics && s.metrics.area ? `${Math.round(s.metrics.area).toLocaleString('ru-RU')} м²` : '', s.institution].filter(Boolean).join(' · '));
    const head = (x, key) => {
      const open = route.open === key;
      return `<button type="button" class="ip-stop-b" data-ip-route-open="${esc(key)}" aria-expanded="${open}" title="${open ? 'Свернуть сводку' : 'Сводка по объекту'}">
          <b class="ip-stop-h">${esc(x.s.title)}</b><span class="ip-sub">${sub(x.s)}</span></button>`;
    };
    // Назначенное на день; номер — тот же, что на карте.
    const fixedRow = (x, i) => `<li class="ip-stop fixed ${x.done ? 'done' : ''} ${route.open === x.key ? 'open' : ''}" data-ip-stop="${i + 1}">
        <span class="ip-stop-n" aria-label="${x.done ? 'осмотрено' : 'назначено'}, ${i + 1}">${x.done ? '✓' : i + 1}</span>
        ${head(x, x.key)}
        <span class="ip-stop-leg" title="${x.km < 0.3 ? 'Рядом с предыдущей точкой' : 'Дорога от предыдущей точки'}">${leg(x)}</span>
        ${route.open === x.key ? stopSummaryHTML(x.s) : ''}
      </li>`;
    const cands = routeCands(me.name, r);
    const candKind = { late: 'просрочено', nodate: 'без даты', prop: 'предложено' };
    const candRow = (x) => {
      const early = propOn() && !!x.s.early;
      const note = x.a ? (x.a.plannedAt ? `было на ${fmtDate(x.a.plannedAt)}` : 'без даты') : leg(x);
      return `<li class="ip-stop cand ${route.add} ${early ? 'early' : ''} ${route.open === x.key ? 'open' : ''}" data-ip-stop="${propOn() ? x.n : 'c' + x.n}">
        <span class="ip-stop-n" aria-label="${early ? 'предложено, досрочно' : candKind[route.add]}, ${x.n}">${x.n}</span>
        ${head(x, x.key)}
        <span class="ip-stop-leg">${esc(note)}</span>
        <span class="ip-stop-act"><input type="checkbox" class="ip-stop-pick" data-ip-route-pick="${esc(x.key)}" ${route.pick.has(x.key) ? 'checked' : ''} aria-label="Выбрать: ${esc(x.s.title)}" title="Выбрать">
          ${propOn() ? `<button class="ip-x" data-ip-route-skip="${esc(x.key)}" aria-label="Убрать из предложений" title="Убрать из предложений">×</button>` : ''}</span>
        ${route.open === x.key ? stopSummaryHTML(x.s) : ''}
      </li>`;
    };
    const fixed = r.stops.map((x, i) => ({ x, i })).filter(({ x }) => x.fixed);
    const mine = personObjects(me.name);
    const nLate = mine.filter((x) => x.late).length;
    const nNo = mine.filter((x) => !x.a.plannedAt).length;
    const nPick = cands.filter((x) => route.pick.has(x.key)).length;
    const addr = profileOf(me.name).homeAddress;
    const tab = (k, label, n) => `<button type="button" class="${route.add === k ? 'on' : ''}" data-ip-route-add="${k}" aria-pressed="${route.add === k}">${label}${n !== null ? ` <b>${n}</b>` : ''}</button>`;
    const day = fmtDate(route.day).slice(0, 5);
    const empty = route.add === 'prop' ? (r.work.ok ? 'Свободных объектов, которые укладываются в этот день, нет.' : 'В нерабочий день предложений нет.')
      : route.add === 'late' ? 'Просроченных нет.' : 'Назначений без даты нет.';
    const homeRow = (label, extra = '') => `<li class="ip-stop home"><span class="ip-stop-n">⌂</span><div class="ip-stop-b"><b class="ip-stop-h">${label}</b><span class="ip-sub">${esc(addr || r.home.label)}</span></div>${extra}</li>`;
    return `<div class="ip-routebar">${modeSeg}<input class="input ip-week-date" type="date" data-ip-route-set value="${route.day}" aria-label="День">
        <button type="button" class="btn btn-ghost btn-sm" data-ip-load-assign="${esc(me.name)}|${esc(route.day)}" title="Очередь «К назначению» с этим осмотрщиком и днём, круг дня — на карте">Назначить по маршруту</button></div>
      ${weekHTML(me.name)}
      ${!r.work.ok ? `<p class="ip-warn">Не рабочий день: ${esc(r.work.reason)}.</p>` : ''}
      ${!r.home.gps ? '<p class="ip-warn">Точка дома не указана — маршрут считается от первого объекта. Укажите дом на карте.</p>' : ''}
      ${r.far ? farHTML(r.far) : ''}
      <div class="ip-route">
        <div class="ip-route-side">
          <div class="ip-stops-head"><b class="ip-route-day">${esc(wd)}, ${day}${r.regions.length ? ` · ${esc(areaNames(r.regions))}` : ''}</b>
            ${fixed.length ? `<span class="ip-route-sum">выезд <b>${r.start}</b> · объектов <b>${fixed.length}</b> · <b>${r.km}</b> км · в пути <b>${dur(r.driveMin)}</b></span>` : ''}</div>
          <ol class="ip-stops">
            ${fixed.length ? `${homeRow(`Выезд в ${r.start}`)}${fixed.map(({ x, i }) => fixedRow(x, i)).join('')}${homeRow('Возвращение', `<span class="ip-stop-leg">+${r.back.min} мин · ${km(r.back.km)} км</span>`)}`
    : '<li class="ip-hint ip-empty">На этот день ничего не назначено.</li>'}
          </ol>
          <section class="ip-radd" aria-label="Добавить на день">
            <div class="ip-radd-h"><b>Добавить на ${day}</b>
              <div class="seg ip-route-mode" role="group" aria-label="Откуда добавить">${tab('late', 'Просрочено', nLate)}${tab('nodate', 'Без даты', nNo)}${tab('prop', 'Предложения', propOn() ? cands.length : null)}</div></div>
            ${!route.add ? '' : cands.length ? `<ol class="ip-stops ip-radd-list">${cands.map(candRow).join('')}</ol>
              <div class="ip-radd-act">${route.skip.size && propOn() ? `<button class="btn btn-ghost btn-sm" data-ip-route-unskip>Вернуть убранные · ${route.skip.size}</button>` : ''}
                <button class="btn btn-primary btn-sm" data-ip-route-assign ${nPick ? '' : 'disabled title="Отметьте объекты"'}>Поставить на ${day}${nPick ? ` · ${nPick}` : ''}</button></div>`
    : `<p class="ip-hint">${empty}</p>`}
          </section>
        </div>
        <!-- «Указать дом» — кнопкой на самой карте; режим указания — полосой вверху карты с «Отменой», Esc — отмена
             (пользователь 03.11.2026). -->
        <div class="ip-map-wrap${route.homeMode ? ' picking' : ''}">
          <div class="ip-map" data-ip-map role="img" aria-label="Карта маршрута"></div>
          ${route.homeMode
            ? '<div class="ip-map-mode" role="status"><span>Щёлкните по дому на карте</span><button type="button" class="btn btn-ghost btn-sm" data-ip-route-home>Отмена</button></div>'
            : '<button type="button" class="btn btn-sm ip-map-btn" data-ip-route-home aria-pressed="false">Указать дом на карте</button>'}
        </div>
      </div>
      ${r.noGps.length ? `<p class="ip-hint">Без координат, не на карте: ${r.noGps.map((x) => esc(x.s.title)).join('; ')}.</p>` : ''}`;
  }
  // Высота карты — по месту (13.10.2026: «в высоту тоже надо»): на широком —
  // видимая высота прокрутки карточки (карта закреплена сбоку), на узком —
  // половина её; при любом изменении размера — пересчёт и invalidateSize, иначе
  // Leaflet рисует серые куски.
  let routeObs = null;
  function fitRouteMap(box) {
    // Область, которая правда прокручивается сама; иначе (узкая раскладка —
    // прокручивается страница) — высота окна. От растущей карточки высоту не
    // берём: карта растила бы карточку, а карточка — карту.
    const sc = box.closest('.ip-pscroll, .ip-card-body, .ip-scroll');
    const own = sc && /auto|scroll/.test(getComputedStyle(sc).overflowY) && sc.clientHeight < innerHeight - 1;
    const narrow = getComputedStyle(box.parentElement).position !== 'sticky';
    let h;
    if (narrow) {
      h = (own ? sc.clientHeight : innerHeight) * 0.5;
    } else {
      // Место под верхним краем карты в области прокрутки (при прокрутке в
      // начало): короткий список не получает лишней прокрутки от карты
      // («есть прокрутка — значит подстраивается криво», 13.10.2026).
      const top = own ? box.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop : box.getBoundingClientRect().top + scrollY;
      const pad = parseFloat(getComputedStyle(own ? sc : document.body).paddingBottom) || 0;
      h = (own ? sc.clientHeight : innerHeight) - top - pad - 12;
    }
    box.style.height = `${Math.max(300, Math.round(h))}px`;
    // Список остановок — той же высоты, что карта, со своей прокруткой.
    box.closest('.ip-route').style.setProperty('--route-h', box.style.height);
    // Только сообщить карте новый размер — без перевписывания: оно
    // перехватывало зум человека.
    if (routeMap) routeMap.resize();
  }
  async function mountRouteMap() {
    const box = scope.$('[data-ip-map]');
    if (!box || !view.person) return;
    if (routeObs) { routeObs.disconnect(); routeObs = null; }
    fitRouteMap(box);
    try {
      await drawRouteMap(box);
    } catch (e) {
      // Карта не нарисовалась — говорим об этом в ней самой, а не пустым полем.
      console.error('Карта маршрута не нарисована', e);
      if (routeMap) { routeMap.remove(); routeMap = null; }
      box.innerHTML = `<div class="ip-map-err">Карта не нарисовалась: ${esc(e.message || String(e))}. Обновите страницу (Ctrl+F5).</div>`;
      return;
    }
    const sc = box.closest('.ip-pscroll, .ip-card-body, .ip-scroll');
    // Наблюдатель снимает сам себя: к его вызову общий routeObs мог уже
    // смениться или обнулиться перерисовкой (матрица взаимодействий 13.10.2026:
    // «Cannot read properties of null (reading 'disconnect')»).
    routeObs = new ResizeObserver((_, obs) => {
      if (box.isConnected) { fitRouteMap(box); return; }
      obs.disconnect();
      if (routeObs === obs) routeObs = null;
    });
    routeObs.observe(box.parentElement);
    if (sc) routeObs.observe(sc);
  }
  // Карта маршрута — MapLibre GL, как сцена (указание пользователя
  // 13.10.2026: «Переходи на maplibre… И не забудь про maplibre»): плавный
  // масштаб, Кадастр где смотришь, свои участки — по контуру. Значки
  // остановок — те же HTML-значки с номером; близкие на начальном масштабе
  // (ближе 24 px) — одним «2 · 5»; при масштабе не перестраиваются (прежние
  // замечания «маркеры слетают», «зум перестал работать»). Наведение на
  // строку списка открывает подсказку её значка.
  async function drawRouteMap(box) {
    if (route.mode === 'all') return drawAllMap(box);
    const r = dayRoute(all, view.person, route.day, route.skip, { propose: propOn() });
    const gl = await loadMapLibre(host.ensureStyle);
    if (!box.isConnected) return;
    if (routeMap) { routeMap.remove(); routeMap = null; }
    const pts = [];
    if (r.home.gps) pts.push(r.home.gps);
    r.stops.forEach((x) => pts.push(x.gps));
    // Просроченные и без даты — точками открытой вкладки (номер — как в списке «Добавить на день»).
    const extra = route.add === 'late' || route.add === 'nodate' ? routeCands(view.person, r).filter((x) => x.gps) : [];
    extra.forEach((x) => pts.push(x.gps));
    const map = await createMap(gl, box, pts.length ? { center: [pts[0][1], pts[0][0]], zoom: 11 } : {});
    if (!box.isConnected) { map.remove(); return; }
    routeMap = map;
    box._map = map;   // для замеров и проверок: значок ↔ его точка на карте
    // Кадастр — первым слоем: маршрут и свои участки ложатся поверх.
    attachCadastreGL(gl, map);
    ownParcelsGL(map, r.stops.map((x) => { const rec = loadOcRecord(x.s.typeId, x.s.id); return rec && rec.geo; }));
    const line = [...r.stops.map((x) => x.gps)];
    if (r.home.gps && r.stops.length) { line.unshift(r.home.gps); line.push(r.home.gps); }
    map.addSource('route', { type: 'geojson', data: { type: 'Feature', geometry: { type: 'LineString', coordinates: line.map(([la, lo]) => [lo, la]) }, properties: {} } });
    map.addLayer({ id: 'route', type: 'line', source: 'route', layout: { 'line-cap': 'round' },
      paint: { 'line-color': '#1668c9', 'line-width': 3, 'line-opacity': 0.8, 'line-dasharray': [2, 2] } });
    if (pts.length > 1) {
      const lats = pts.map((x) => x[0]);
      const lons = pts.map((x) => x[1]);
      map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding: 48, maxZoom: 14, animate: false });
    } else if (pts.length) map.jumpTo({ center: [pts[0][1], pts[0][0]], zoom: 14 });
    const items = [];
    if (r.home.gps) items.push({ n: '⌂', cls: 'home', ll: r.home.gps, tip: `<b>${esc(r.home.label === 'дом' ? 'Дом' : 'Временное жильё')}</b><br>выезд ${r.start}` });
    r.stops.forEach((x, i) => items.push({
      n: String(i + 1), cls: x.fixed ? 'fixed' : x.s.early ? 'prop early' : 'prop', ll: x.gps, pick: x.fixed ? '' : x.key,
      title: `${i + 1}. ${x.s.title}`,
      tip: `<b>${i + 1}. ${esc(x.s.title)}</b><br><span class="ip-tip-sub">${esc(x.s.typeLabel || '')}${x.s.typeLabel ? ' · ' : ''}${x.fixed ? (x.done ? 'осмотрено' : 'назначено') : x.s.early ? 'предложено · досрочно' : 'предложено'}</span>`,
    }));
    extra.forEach((x) => items.push({
      n: 'c' + x.n, label: String(x.n), cls: `cand ${route.add === 'late' ? 'late' : 'none'}${route.pick.has(x.key) ? ' picked' : ''}`, ll: x.gps, pick: x.key,
      title: `${x.n}. ${x.s.title}`,
      tip: `<b>${x.n}. ${esc(x.s.title)}</b><br><span class="ip-tip-sub">${route.add === 'late' ? `просрочено · было на ${esc(fmtDate(x.a.plannedAt))}` : 'без плановой даты'} · щёлкните — выбрать</span>`,
    }));
    const groups = [];
    items.forEach((it) => {
      const pt = map.project([it.ll[1], it.ll[0]]);
      const g = groups.find((x) => Math.hypot(x.pt.x - pt.x, x.pt.y - pt.y) < 24);
      if (g) g.items.push(it); else groups.push({ pt, items: [it] });
    });
    const tip = new gl.Popup({ closeButton: false, closeOnClick: false, className: 'map-tip-gl', offset: 16, maxWidth: '300px' });
    const byN = new Map();
    box._pins = [];
    groups.forEach((g) => {
      const lead = g.items[0];
      // Склейка: назначенное важнее, среди предложенных — досрочное (своя категория не теряется в склейке).
      const cls = g.items.some((x) => x.cls === 'fixed') ? 'fixed' : g.items.some((x) => x.cls === 'prop early') ? 'prop early' : lead.cls;
      const wide = g.items.length > 1;
      const el = document.createElement('div');
      el.className = `ip-pin ${cls}`;
      // Подпись склейки — диапазоном подряд идущих номеров: «9–12», иначе «2, 5».
      const nums = g.items.map((x) => x.label || x.n);
      const seq = nums.every((n, k) => k === 0 || Number(n) === Number(nums[k - 1]) + 1) && nums.every((n) => /^\d+$/.test(n));
      el.innerHTML = `<span${wide ? ' class="wide"' : ''}>${wide ? (seq ? `${nums[0]}–${nums[nums.length - 1]}` : nums.slice(0, 3).join(', ') + (nums.length > 3 ? '…' : '')) : nums[0]}</span>`;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', wide ? `Остановки ${nums.join(', ')} — приблизить` : g.items[0].title || 'Выезд');
      const ll = [lead.ll[1], lead.ll[0]];
      // Окно — коротко: у склейки до трёх адресов и «ещё N».
      const html = wide
        ? `${g.items.slice(0, 3).map((x) => `<div class="ip-tip-row">${x.title ? esc(x.title) : '<b>Выезд</b>'}</div>`).join('')}${g.items.length > 3 ? `<div class="ip-tip-more">ещё ${g.items.length - 3} — щёлкните, чтобы приблизить</div>` : '<div class="ip-tip-more">щёлкните, чтобы приблизить</div>'}`
        : lead.tip;
      const open = () => tip.setLngLat(ll).setHTML(html).addTo(map);
      el.addEventListener('mouseenter', open);
      el.addEventListener('mouseleave', () => tip.remove());
      // Склейка по щелчку — приближение, пока точки не разойдутся.
      if (wide) {
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          tip.remove();
          const lo = g.items.map((x) => x.ll[1]);
          const la = g.items.map((x) => x.ll[0]);
          map.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], { padding: 80, maxZoom: 18 });
        });
      } else if (lead.pick) {
        // Точка кандидата — щелчком в выбор «Добавить на день».
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          tip.remove();
          if (route.pick.has(lead.pick)) route.pick.delete(lead.pick); else route.pick.add(lead.pick);
          redraw();
        });
      }
      if (lead.pick && route.pick.has(lead.pick)) el.classList.add('picked');
      new gl.Marker({ element: el, anchor: 'center' }).setLngLat(ll).addTo(map);
      box._pins.push({ el, ll });
      g.items.forEach((x) => byN.set(x.n, el));
    });
    // Строка списка ↔ значок: наведение на строку подсвечивает её значок
    // (практика «выбор в списке подсвечивает метку»), без окна поверх карты.
    scope.$$('[data-ip-stop]').forEach((li) => {
      li.addEventListener('mouseenter', () => { const el = byN.get(li.dataset.ipStop); if (el) el.classList.add('hl'); });
      li.addEventListener('mouseleave', () => { const el = byN.get(li.dataset.ipStop); if (el) el.classList.remove('hl'); });
    });
    map.on('click', (e) => {
      if (!route.homeMode) return;
      saveProfile(view.person, { homeGps: `${e.lngLat.lat.toFixed(5)}, ${e.lngLat.lng.toFixed(5)}` });
      route.homeMode = false;
      redraw();
      host.toast('Точка дома сохранена', 'ok');
    });
  }

  // Все объекты осмотрщика на карте: цвет — с датой, просрочено, без даты;
  // номер — тот же, что в списке; строка списка подсвечивает значок.
  async function drawAllMap(box) {
    const list = personObjects(view.person).map((x, i) => ({ ...x, n: i + 1 })).filter((x) => x.gps);
    const gl = await loadMapLibre(host.ensureStyle);
    if (!box.isConnected) return;
    if (routeMap) { routeMap.remove(); routeMap = null; }
    const map = await createMap(gl, box, list.length ? { center: [list[0].gps[1], list[0].gps[0]], zoom: 11 } : {});
    if (!box.isConnected) { map.remove(); return; }
    routeMap = map;
    box._map = map;
    attachCadastreGL(gl, map);
    if (list.length > 1) {
      const la = list.map((x) => x.gps[0]);
      const lo = list.map((x) => x.gps[1]);
      map.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], { padding: 48, maxZoom: 14, animate: false });
    } else if (list.length) map.jumpTo({ center: [list[0].gps[1], list[0].gps[0]], zoom: 14 });
    const tip = new gl.Popup({ closeButton: false, closeOnClick: false, className: 'map-tip-gl', offset: 16, maxWidth: '300px' });
    const byN = new Map();
    box._pins = [];
    // Близкие значки (ближе 24 px) — одним «2–5»: щелчок приближает, окно —
    // до трёх адресов; одиночный значок с датой ведёт в маршрут этого дня.
    const groups = [];
    list.forEach((x) => {
      const pt = map.project([x.gps[1], x.gps[0]]);
      const g = groups.find((y) => Math.hypot(y.pt.x - pt.x, y.pt.y - pt.y) < 24);
      if (g) g.items.push(x); else groups.push({ pt, items: [x] });
    });
    groups.forEach((g) => {
      const x = g.items[0];
      const wide = g.items.length > 1;
      const cls = g.items.some((y) => y.late) ? 'late' : g.items.some((y) => y.a.plannedAt) ? 'fixed' : 'none';
      const nums = g.items.map((y) => y.n);
      const seq = nums.every((n, k) => k === 0 || n === nums[k - 1] + 1);
      const el = document.createElement('div');
      el.className = `ip-pin ${cls}`;
      el.innerHTML = `<span${wide ? ' class="wide"' : ''}>${wide ? (seq ? `${nums[0]}–${nums[nums.length - 1]}` : nums.slice(0, 3).join(', ') + (nums.length > 3 ? '…' : '')) : x.n}</span>`;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-label', wide ? `Объекты ${nums.join(', ')} — приблизить` : `${x.n}. ${x.s.title}`);
      const ll = [x.gps[1], x.gps[0]];
      const when = (y) => `${y.a.plannedAt ? `план ${esc(fmtDate(y.a.plannedAt))}` : 'без даты'}${y.late ? ' · просрочено' : ''}`;
      const html = wide
        ? `${g.items.slice(0, 3).map((y) => `<div class="ip-tip-row">${y.n}. ${esc(y.s.title)} <span class="ip-tip-sub">· ${when(y)}</span></div>`).join('')}<div class="ip-tip-more">${g.items.length > 3 ? `ещё ${g.items.length - 3} — ` : ''}щёлкните, чтобы приблизить</div>`
        : `<b>${x.n}. ${esc(x.s.title)}</b><br><span class="ip-tip-sub">${when(x)}${x.a.plannedAt ? ' · щёлкните — маршрут дня' : ''}</span>`;
      el.addEventListener('mouseenter', () => tip.setLngLat(ll).setHTML(html).addTo(map));
      el.addEventListener('mouseleave', () => tip.remove());
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        tip.remove();
        if (wide) {
          const lo = g.items.map((y) => y.gps[1]);
          const la = g.items.map((y) => y.gps[0]);
          map.fitBounds([[Math.min(...lo), Math.min(...la)], [Math.max(...lo), Math.max(...la)]], { padding: 80, maxZoom: 18 });
        } else if (x.a.plannedAt) { route.mode = 'day'; route.day = x.a.plannedAt; routeReset(); redraw(); }
      });
      new gl.Marker({ element: el, anchor: 'center' }).setLngLat(ll).addTo(map);
      box._pins.push({ el, ll });
      g.items.forEach((y) => byN.set(String(y.n), el));
    });
    scope.$$('[data-ip-stop]').forEach((li) => {
      li.addEventListener('mouseenter', () => { const el = byN.get(li.dataset.ipStop); if (el) el.classList.add('hl'); });
      li.addEventListener('mouseleave', () => { const el = byN.get(li.dataset.ipStop); if (el) el.classList.remove('hl'); });
    });
  }

  // Нормы осмотра (7.3–7.4): основа и минуты на 1 м² по виду здания; по
  // факту — медиана из истории (от первых снимков до окончания осмотра).
  function normsHTML() {
    const fact = measuredNorms(all);
    const f3 = (v) => (v === undefined || v === null ? '' : String(Math.round(v * 1000) / 1000).replace('.', ','));
    return `<p class="ip-hint">Осмотр объекта = основа + площадь × минут на 1 м². Маршрут дня считается по норме «по факту», когда законченных осмотров вида ${FACT_MIN} и больше, иначе — по норме в таблице; «по факту» — от первых снимков до окончания осмотра.</p>
      <div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-normtbl">
        <colgroup><col><col class="c-n"><col class="c-n"><col class="c-f"><col class="c-a"><col class="c-n"></colgroup>
        <thead><tr><th>Вид здания</th><th class="num">Основа, мин</th><th class="num">На 1 м², мин</th><th class="num">По факту на 1 м²</th><th title="Какая норма на 1 м² идёт в расчёт маршрута">Действует</th><th class="num" title="Осмотр 1000 м² по действующей норме">1000 м², мин</th></tr></thead>
        <tbody>${NORM_KINDS.map((k) => {
          const n = effectiveNorm(k.key, fact);
          const m = fact[k.key];
          return `<tr><td>${esc(k.label)}</td>
            <td class="num"><input class="input" inputmode="numeric" data-ip-norm="${k.key}" data-k="base" value="${n.base}" aria-label="Основа, ${esc(k.label)}"></td>
            <td class="num"><input class="input" inputmode="decimal" data-ip-norm="${k.key}" data-k="perM2" value="${f3(normOf(k.key).perM2)}" aria-label="На 1 м², ${esc(k.label)}"></td>
            <td class="num">${m ? `${f3(m.perM2)} <span class="ip-muted">· ${m.n} осм.</span> <button class="btn btn-ghost btn-sm" data-ip-norm-take="${k.key}" data-v="${m.perM2}">взять</button>` : '<span class="ip-muted">нет данных</span>'}</td>
            <td ${n.by === 'fact' ? `title="По факту: ${n.n} законченных осмотров"` : `title="По норме в таблице: законченных осмотров ${m ? m.n : 0}, для факта нужно ${FACT_MIN}"`}>${n.by === 'fact' ? 'по факту' : 'норма'}</td>
            <td class="num"><b>${Math.round(n.base + 1000 * n.perM2)}</b></td></tr>`;
        }).join('')}</tbody>
      </table></div></div>`;
  }

  // План месяца (пункт 7.1 ТЗ рабочего дня): будни месяца строками, правка
  // прямо в ячейках — сохраняется при уходе из ячейки, Enter — ниже по
  // столбцу, как в таблице; справа — что на деле: назначения и работа вне
  // выездов, чтобы план сверялся с фактом.
  function monthPlanHTML(name) {
    const [y, m] = rep.ym.split('-').map(Number);
    const MONTHS = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь'];
    const days = [];
    for (let d = new Date(y, m - 1, 1); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) {
      const iso = isoD(d);
      const w = workdayOf(name, iso);
      if (w.ok || planOf(name, iso)) days.push({ iso, w });
    }
    const regions = Object.values(ENI_REGIONS);
    const live = allAssignments().filter((a) => a.person === name && a.state !== 'removed');
    return `<div class="ip-repbar">
        <div class="ip-daynav" role="group" aria-label="Месяц плана">
          <button class="btn btn-ghost btn-sm" data-ip-rmonth="-1" aria-label="Предыдущий месяц">‹</button>
          <span class="ip-repmonth">${MONTHS[m - 1]} ${y}</span>
          <button class="btn btn-ghost btn-sm" data-ip-rmonth="1" aria-label="Следующий месяц">›</button>
        </div>
        <span class="ip-hint" data-ip-plan-saved aria-live="polite"></span>
      </div>
      <div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-plantbl">
        <colgroup><col class="c-date"><col class="c-reg"><col class="c-dist"><col><col class="c-note"><col class="c-fact"></colgroup>
        <thead><tr><th>Дата</th><th>Область</th><th>Район</th><th>Учреждения</th><th>Примечание</th><th>На деле</th></tr></thead>
        <tbody>${days.map(({ iso, w }, i) => {
          const p = planOf(name, iso) || {};
          const n = live.filter((a) => a.plannedAt === iso).length;
          const acts = activitiesOn(name, iso).map((a) => activityKind(a.kind).short);
          const cell = (k, attrs = '') => `<input class="input" data-ip-plan="${iso}" data-k="${k}" data-r="${i}" value="${esc(p[k] || '')}" ${attrs}>`;
          return `<tr class="${iso < todayD ? 'ip-off' : ''} ${iso === todayD ? 'cur' : ''}">
            <td class="num"><span class="ip-wd">${WD[new Date(iso + 'T00:00:00').getDay()]}</span> ${esc(fmtDate(iso))}</td>
            <td><select class="select" data-ip-plan="${iso}" data-k="region" data-r="${i}" aria-label="Область ${esc(fmtDate(iso))}"><option value=""></option>${regions.map((r) => `<option value="${esc(r)}" ${p.region === r ? 'selected' : ''}>${esc(areaName(r))}</option>`).join('')}</select></td>
            <td>${cell('district', `aria-label="Район ${esc(fmtDate(iso))}"`)}</td>
            <td>${cell('institutions', `aria-label="Учреждения ${esc(fmtDate(iso))}"`)}</td>
            <td>${cell('note', `aria-label="Примечание ${esc(fmtDate(iso))}"`)}</td>
            <td>${!w.ok ? `<span class="ip-muted">${esc(w.reason)}</span>` : [n ? `назначено ${n}` : '', ...acts].filter(Boolean).join(', ') || '<span class="ip-muted">—</span>'}</td></tr>`;
        }).join('')}</tbody>
      </table></div></div>`;
  }

  // Отчёты осмотрщика за месяц — по дням, итог в своих столбцах.
  function personReportsHTML(name, bar = true) {
    const per = statPeriod();
    const from = per.from;
    const to = per.upto;
    const rows = reportDays(name, from, to);
    const t = reportTotals(rows);
    const n = t.due;
    const sel = repSel();
    return `${bar ? periodBar(per, `<button class="btn btn-ghost btn-sm" data-ip-rexp-person="${esc(name)}">Выгрузить для бухгалтерии</button>`) : ''}
      ${reportTiles(t, n)}
      ${rows.length ? `<div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-reptbl">
        <colgroup><col class="c-date"><col class="c-rep"><col class="c-rep"><col class="c-k"><col class="c-k"><col class="c-k"><col class="c-k"></colgroup>
        <thead><tr><th>Дата</th><th>Утренний</th><th>Вечерний</th><th class="num">План</th><th class="num">Осмотрено</th><th class="num">Пробег, км</th><th class="num">Литры</th></tr></thead>
        <tbody>${rows.map(({ date, d, planned, inspected }) => `<tr data-ip-dp-open="report:${esc(name)}|${date}" tabindex="0" class="${sel === `${name}|${date}` ? 'cur' : ''} ${d.work ? '' : 'ip-off'}">
          <td class="num"><span class="ip-wd">${WD[new Date(date + 'T00:00:00').getDay()]}</span> ${esc(fmtDate(date))}</td>
          ${repCells(d)}
          <td class="num">${planned || '—'}</td><td class="num">${inspected === null ? '—' : inspected}</td>
          <td class="num">${kmCell(d)}</td><td class="num">${numFmt(d.litres, 1)}</td></tr>`).join('')}</tbody>
        <tfoot><tr><th scope="row">Итого</th><td>${t.morning} из ${n}</td><td>${t.evening} из ${n}</td><td class="num">${t.planned}</td><td class="num">${t.inspected}</td>
          <td class="num">${numFmt(t.km)}</td><td class="num">${numFmt(t.litres, 1)}</td></tr></tfoot>
      </table></div></div>` : '<p class="ip-hint ip-empty">В этом месяце отчётов нет.</p>'}`;
  }

  // «Загрузка» — осмотрщики × ближайшие рабочие дни (решение пользователя
  // 29.10.2026: «нельзя просматривать загруженность, видеть маршруты по дням
  // для осмотрщиков»; практики — запись графа doska-naznacheniy-osmotrschikov-…).
  // В клетке — объектов на день и доля рабочего дня, занятая выездами (дорога
  // и осмотр по нормам, как в «Кого назначить»); перегруз — больше 100%.
  // Касание клетки — день под полосой: объекты дня, «Маршрут дня»,
  // «Назначить на этот день»; назначение сразу меняет клетку.
  // Сетка «осмотрщик × день» — центр Планирования (ТЗ 17.11.2026; раньше — вкладка «Загрузка» у «Людей»).
  // Слой «План»: объектов на день, доля рабочего дня, область из плана месяца. Слой «Факт»: сданы ли утренний
  // и вечерний отчёты, пробег — по прошедшим дням. Отмечены объекты очереди — подходящие клетки выделены
  // (место и время дня, fitsDay), щелчок по клетке назначает; без отметок — «День осмотрщика» справа.
  const regionShort = (r) => String(r || '').replace(/\s*(область|обл\.)$/i, '').replace(/^г\.\s*/, '');
  function loadBoardHTML(list) {
    if (!list.length) return '<p class="ip-hint ip-empty">В срезе нет осмотрщиков — измените «Мои / Все» или область.</p>';
    const fact = factNorms(all);
    const rows = list.map((p) => ({ p, days: availability(p.name, view.loadDays) }));
    const days = rows[0].days.map((d) => d.day);
    const wd = (iso) => WDL[new Date(iso + 'T00:00:00').getDay()];
    const top = detail[detail.length - 1];
    const selKey = top && top.kind === 'pday' ? top.name + '|' + top.date : '';
    const objs = view.tab === 'queue' ? [...checked.keys()].map((k) => all.get(k)).filter(Boolean) : [];
    const fitAll = (name, day) => objs.length > 0 && objs.every((o) => fitsDay(o, name, day))
      && (objs.length === 1 || (() => { const L = dayLoad(all, name, day, objs.map((o) => ({ typeId: o.typeId, ocId: o.id })), fact); return L.total <= L.avail; })());
    const factLayer = view.layer === 'fact';
    const cell = (p, d) => {
      const key = p.name + '|' + d.day;
      const on = selKey === key;
      const plan = planOf(p.name, d.day);
      const planTag = plan && plan.region ? `<i class="ip-ld-plan" title="План месяца: ${esc([areaName(plan.region), plan.district].filter(Boolean).join(', '))}">${esc(regionShort(areaName(plan.region)))}</i>` : '';
      const drop = `data-ip-load="${esc(key)}" aria-pressed="${on}"`;
      if (d.off) {
        return `<td class="ip-ld is-off ${on ? 'on' : ''}"><button type="button" class="ip-ld-b" ${drop}
          title="${esc(`${p.name} · ${wd(d.day)} ${fmtDate(d.day)} · ${d.off}`)}"><span class="ip-ld-off">${esc(d.off)}</span></button></td>`;
      }
      const L = dayLoad(all, p.name, d.day, [], fact);
      const pct = L.avail ? Math.round((L.total / L.avail) * 100) : 0;
      const lvl = pct > 100 ? 'over' : pct >= 80 ? 'full' : d.load ? 'some' : 'free';
      const fit = objs.length && fitAll(p.name, d.day);
      if (factLayer && d.day <= todayD) {
        const r = dayReport(p.name, d.day);
        const mark = (rep, miss, letter, what) => `<span class="ip-fx ${rep ? 'ok' : miss ? 'no' : 'wait'}" title="${esc(`${what}: ${rep ? 'сдан' : miss ? 'не сдан' : 'ещё не сдан'}`)}">${letter}</span>`;
        const bad = (!r.morning && r.missingMorning) || (!r.evening && r.missingEvening);
        return `<td class="ip-ld is-fact ${bad ? 'is-bad' : r.trips ? 'is-some' : 'is-free'} ${on ? 'on' : ''}"><button type="button" class="ip-ld-b" ${drop}
          title="${esc(`${p.name} · ${wd(d.day)} ${fmtDate(d.day)} · выездов ${r.trips || 0}${r.km !== null ? ` · ${r.km} км` : ''}`)}">
          <b>${r.trips || '—'}</b><span class="ip-fxs">${r.work || r.morning || r.evening ? mark(r.morning, r.missingMorning, 'У', 'Утренний отчёт') + mark(r.evening, r.missingEvening, 'В', 'Вечерний отчёт') : ''}</span>
          <small>${r.km !== null ? `${numFmt(r.km)} км` : r.trips ? 'км нет' : ''}</small></button></td>`;
      }
      return `<td class="ip-ld is-${lvl} ${on ? 'on' : ''} ${fit ? 'is-fit' : ''} ${factLayer ? 'is-ahead' : ''}"><button type="button" class="ip-ld-b" ${drop}
        title="${esc(`${p.name} · ${wd(d.day)} ${fmtDate(d.day)} · объектов ${d.load} · загрузка ${pct}%${d.act ? ' · ' + d.act : ''}${fit ? ' · отмеченные помещаются' : ''}`)}">
        <b>${d.load || '—'}</b><span class="ip-ld-bar" aria-hidden="true"><i style="width:${Math.min(100, pct)}%"></i></span>
        <small>${d.load ? `${pct}%` : 'свободен'}</small>${planTag}</button></td>`;
    };
    const body = rows.map(({ p, days: ds }) => `<tr><th scope="row" class="ip-ld-who">
        <button type="button" class="ip-ld-name" data-ip-person="${esc(p.name)}" title="Карточка осмотрщика">${esc(p.name)}</button>
        <small>в работе ${p.live}${p.late ? ` · <span class="ip-late">просрочено ${p.late}</span>` : ''}</small></th>
        ${ds.map((d) => cell(p, d)).join('')}</tr>`).join('');
    const hint = objs.length ? `Отмечено <b>${objs.length}</b> — щелчок по клетке назначит на осмотрщика и день; подходящие выделены.`
      : factLayer ? 'По прошедшим дням: У — утренний отчёт, В — вечерний, пробег за день. Клетка — день осмотрщика справа.'
        : 'Объектов на день и доля рабочего дня. Клетка — день осмотрщика справа: объекты дня, маршрут, назначение на этот день.';
    return `<div class="ip-load">
      <div class="ip-load-bar-top">
        <div class="ip-seg ip-layer" role="group" aria-label="Слой">
          <button type="button" data-ip-layer="plan" aria-pressed="${!factLayer}">План</button>
          <button type="button" data-ip-layer="fact" aria-pressed="${factLayer}">Факт</button></div>
        <p class="ip-hint" role="status">${hint}</p>
        <div class="seg ip-load-span" role="group" aria-label="Сколько дней показать">
          ${[[5, 'Неделя'], [10, '2 недели'], [20, 'Месяц']].map(([n, l]) => `<button type="button" class="${view.loadDays === n ? 'on' : ''}" data-ip-load-days="${n}" aria-pressed="${view.loadDays === n}">${l}</button>`).join('')}
        </div>
      </div>
      <div class="ip-load-wrap"><table class="ip-load-tbl">
        <thead><tr><th scope="col" class="ip-ld-who">Осмотрщик</th>${days.map((d) => `<th scope="col" class="ip-ld-day ${d === todayD ? 'is-today' : ''}" title="${esc(wd(d))}"><span>${wd(d).slice(0, 2)}</span><b>${d.slice(8, 10)}.${d.slice(5, 7)}</b></th>`).join('')}</tr></thead>
        <tbody>${body}</tbody>
      </table></div>
      <p class="ip-load-legend">${factLayer
    ? '<span class="ip-lg-fx"><i class="ip-fx ok">У</i>сдан</span><span class="ip-lg-fx"><i class="ip-fx no">У</i>не сдан</span><span class="ip-lg-fx"><i class="ip-fx wait">У</i>ещё не сдан</span><span class="is-off">не работает</span>'
    : '<span class="is-free">свободен</span><span class="is-some">есть объекты</span><span class="is-full">80–100%</span><span class="is-over">перегруз</span><span class="is-off">не работает</span>'}</p>
    </div>`;
  }

  // Осмотрщики табеля — в штате хотя бы день периода (как в выгрузке xlsx).
  const tabelNames = (list, period) => list.filter((x) => {
    const pr = profileOf(x.name);
    return (!x.fired || !pr.firedDate || pr.firedDate > period.from) && !(pr.startDate && pr.startDate > period.to);
  }).map((x) => x.name);

  // «Табель» в «Люди → Все осмотрщики» — как лист «Сводка по дням» выгрузки xlsx (пользователь 05.12.2026: «табель
  // оформить как в excel отчет, а не как была сетка на главной»): месяц, на осмотрщика две строки — отметка дня
  // (Р, В, ОТ…) и выезды (осмотрено; нет — просрочено; нет — назначено), справа итоги по дням до сегодняшнего,
  // внизу «Итого». Данные — tabelData (tabel.js), те же, что в xlsx. Клетка — «День осмотрщика» справа: объекты
  // дня, маршрут, «Назначить на этот день».
  function tabelBoardHTML(list) {
    const ym = view.tabelYm || todayD.slice(0, 7);
    const period = monthPeriod(ym);
    const names = tabelNames(list, period);
    const [y, m] = ym.split('-').map(Number);
    const bar = `<div class="ip-repbar ip-tabel-bar">
        <div class="ip-daynav" role="group" aria-label="Месяц табеля">
          <button class="btn btn-ghost btn-sm" data-ip-tmonth="-1" aria-label="Предыдущий месяц">‹</button>
          <span class="ip-repmonth">${TB_MONTHS[m - 1]} ${y}</span>
          <button class="btn btn-ghost btn-sm" data-ip-tmonth="1" aria-label="Следующий месяц">›</button>
        </div>
        ${ym !== todayD.slice(0, 7) ? '<button class="btn btn-ghost btn-sm" data-ip-tmonth="0">Текущий месяц</button>' : ''}
        <span class="ip-hint">Осмотрщиков: ${names.length} · итоги — по ${period.to < todayD ? fmtDate(period.to) : fmtDate(todayD)}</span>
        ${names.length ? `<button type="button" class="btn btn-ghost btn-sm ip-tabel-xlsx" data-ip-tabel="" data-ip-tabel-ym="${ym}">Табель xlsx</button>` : ''}
      </div>`;
    if (!names.length) return `<div class="ip-tabel">${bar}<p class="ip-hint ip-empty">В этом месяце нет осмотрщиков в штате — измените «Мои / Все» или область.</p></div>`;
    const { days, data } = tabelData(all, names, period, todayD);
    const top = detail[detail.length - 1];
    const selKey = top && top.kind === 'pday' ? top.name + '|' + top.date : '';
    const wk = (iso) => tbWeekday(iso) >= 6;
    const dcls = (iso) => `${wk(iso) ? ' is-wk' : ''}${iso === todayD ? ' is-today' : ''}`;
    const KMI = TOTALS.findIndex(([l]) => l === 'Пробег, км');
    const num = (v, i) => (i === KMI ? String(v).replace('.', ',') : v);
    const head = `<thead>
        <tr><th scope="col" rowspan="3" class="tb-n">№</th><th scope="col" rowspan="3" class="tb-who">Осмотрщик</th>
          <th scope="colgroup" colspan="${days.length}" class="tb-month">${TB_MONTHS[m - 1]} ${y}</th>
          ${TOTALS.map(([l], i) => `<th scope="col" rowspan="3" class="tb-tot${i === 0 ? ' is-main' : ''}">${esc(l)}</th>`).join('')}</tr>
        <tr class="tb-dnum">${days.map((iso) => `<th scope="col" class="tb-d${dcls(iso)}">${+iso.slice(8, 10)}</th>`).join('')}</tr>
        <tr class="tb-dwk">${days.map((iso) => `<th scope="col" class="tb-d${dcls(iso)}">${WEEKDAYS[tbWeekday(iso) - 1]}</th>`).join('')}</tr>
      </thead>`;
    const when = (iso) => `${WEEKDAYS[tbWeekday(iso) - 1]} ${fmtDate(iso)}`;
    const body = data.map((p, k) => {
      const zebra = k % 2 ? ' is-zebra' : '';
      // Дни с даты увольнения — красным (пользователь 07.12.2026: «У увольняемых красным подсвечиваем то, что после
      // даты увольнения»): выезды на эти дни надо переназначить или снять.
      const pf = profileOf(p.name);
      const firedFrom = pf.fired ? pf.firedDate || '0000-00-00' : '';
      const cell = (x, inner, cls, title) => {
        const key = p.name + '|' + x.iso;
        const on = selKey === key;
        const off = firedFrom && x.iso >= firedFrom;
        return `<td class="tb-c ${cls}${dcls(x.iso)}${x.past ? '' : ' is-ahead'}${off ? ' is-fired' : ''}${on ? ' on' : ''}"><button type="button" class="tb-b" data-ip-load="${esc(key)}" aria-pressed="${on}" title="${esc(title)}">${inner}</button></td>`;
      };
      const marks = p.rows.map((x) => {
        const mk = MARKS[x.m.key];
        return cell(x, esc(mk.code), `m-${x.m.key}`, `${p.name} · ${when(x.iso)} · ${mk.label}${x.m.note ? ` · ${x.m.note}` : ''}`);
      }).join('');
      const trips = p.rows.map((x) => {
        const [n, kind] = tripCell(x);
        const parts = ['done', 'plan', 'late'].filter((kk) => x.by[kk].length).map((kk) => `${TRIP[kk].label} ${x.by[kk].length}`);
        return cell(x, n || '', n ? `t-${kind}` : 't-none', `${p.name} · ${when(x.iso)} · ${parts.length ? parts.join(', ') : 'выездов нет'}`);
      }).join('');
      const tots = TOTALS.map(([, get], i) => { const v = get(p.t); return `<td rowspan="2" class="tb-tot${i === 0 ? ' is-main' : ''}">${v ? num(v, i) : ''}</td>`; }).join('');
      return `<tr class="tb-mark${zebra}"><td rowspan="2" class="tb-n">${k + 1}</td>
          <th scope="rowgroup" rowspan="2" class="tb-who"><button type="button" class="ip-ld-name" data-ip-person="${esc(p.name)}" title="Карточка осмотрщика">${esc(p.name)}</button></th>
          ${marks}${tots}</tr>
        <tr class="tb-trips${zebra}">${trips}</tr>`;
    }).join('');
    const total = data.length > 1 ? `<tr class="tb-total"><td class="tb-n"></td><th scope="row" class="tb-who">Итого</th>
        ${days.map((iso, i) => `<td class="tb-c${dcls(iso)}" title="${esc(`${when(iso)} · отработали день`)}">${iso <= todayD ? data.filter((p) => MARKS[p.rows[i].m.key].work).length : ''}</td>`).join('')}
        ${TOTALS.map(([, get], i) => { const v = data.reduce((n, p) => n + (get(p.t) || 0), 0); return `<td class="tb-tot${i === 0 ? ' is-main' : ''}">${v ? num(Math.round(v * 10) / 10, i) : ''}</td>`; }).join('')}</tr>` : '';
    const legend = Object.entries(MARKS).map(([key, mk]) => `<span><i class="tb-lg m-${key}">${esc(mk.code)}</i>${esc(mk.label)}</span>`).join('')
      + (data.some((p) => profileOf(p.name).fired) ? '<span><i class="tb-lg is-fired">—</i>после даты увольнения</span>' : '');
    return `<div class="ip-tabel">${bar}
      <div class="ip-tabel-wrap"><table class="ip-tabel-tbl">${head}<tbody>${body}${total}</tbody></table></div>
      <p class="ip-tabel-legend"><b>Отметка</b>${legend}</p>
      <p class="ip-tabel-legend"><b>Выезды</b><span><i class="tb-lg t-done">2</i>осмотрено</span><span><i class="tb-lg t-late">2</i>просрочено — если осмотренных нет</span><span><i class="tb-lg t-plan">2</i>назначено — если нет осмотренных и просроченных</span>${data.length > 1 ? '<span>«Итого» под днями — сколько осмотрщиков отработали день</span>' : ''}</p>
    </div>`;
  }

  // Перечень причин «Сдать с причиной» (аудит 17.11.2026) — его видит осмотрщик, когда обязательное заполнить
  // невозможно; «Свой вариант» у осмотрщика есть всегда.
  function reasonsHTML() {
    const list = handReasons();
    return `<div class="ip-reasons">
      <p class="ip-hint">Осмотрщик выбирает причину из перечня или пишет свою — объект уходит на проверку «неполным» с этой причиной.</p>
      <ul class="ip-reason-list">${list.map((x, i) => `<li><span>${esc(x)}</span><button type="button" class="isearch-clear" data-ip-reason-del="${i}" aria-label="Убрать «${esc(x)}»" title="Убрать">×</button></li>`).join('')}</ul>
      <div class="ip-reason-add"><input class="input" data-ip-reason-new maxlength="120" placeholder="Новая причина" aria-label="Новая причина" autocomplete="off">
        <button type="button" class="btn btn-ghost btn-sm" data-ip-reason-add>Добавить</button></div></div>`;
  }
  function allCardHTML() {
    const list = visiblePeople();
    const sum = (k) => list.reduce((n, p) => n + p[k], 0);
    const g = groupOf(view.allTab);
    const BLOCK = {
      table: ['Таблица', () => tableHTML()],
      tabel: ['Табель', () => tabelBoardHTML(list)],
      stats: ['Статистика', () => statsHTML({ all, people: list, person: '', period: statPeriod(), bar: false })], totals: ['Итоги', () => totalsHTML(list, false)],
      reports: ['Отчёты за день', () => allReportsHTML(list)], norms: ['Нормы осмотра', () => normsHTML()],
      fields: [`Свои поля · ${allCustomFields().length}`, () => fieldsHTML()],
      reasons: ['Причины «Сдать с причиной»', () => reasonsHTML()],
    };
    const many = g[2].length > 1;
    // Аналитика — один выбор периода над блоками (решение 05.11.2026 «Один общий»), выгрузки — рядом с ним.
    const top = g[0] === 'analytics' ? periodBar(statPeriod(), `<button class="btn btn-ghost btn-sm" data-ip-sxlsx>Статистика xlsx</button>
      <button class="btn btn-ghost btn-sm" data-ip-sum-xlsx>Итоги xlsx</button>
      <button class="btn btn-ghost btn-sm" data-ip-tabel="">Табель xlsx</button>`) : '';
    const body = g[2].map((k) => (many ? `<section class="ip-pblock" data-ip-block="${k}" aria-label="${esc(BLOCK[k][0])}"><h2 class="ip-pblock-h">${esc(BLOCK[k][0])}</h2>${BLOCK[k][1]()}</section>`
      : BLOCK[k][1]())).join('');
    return `<section class="ip-work ip-card" aria-label="Все осмотрщики">
      <header class="ip-card-head">
        <div class="ip-card-title"><h1>Все осмотрщики</h1><p class="ip-card-contacts">${list.length} · ${esc(view.region ? zoneLabel(view.region) : 'все области')}</p></div>
        <div class="ip-tiles ip-tiles-head">${tile('В работе', sum('live'))}${tile('Просрочено', sum('late'), sum('late') ? 'warn' : '')}
          ${tile('Свободных дней', sum('free'), '', 'Сумма рабочих дней без плановых осмотров из ближайших 10')}${tile('За 30 дн.', sum('done'))}</div>
        <div class="ip-seg ip-allview" data-glide="allview" role="group" aria-label="Вид">${ALL_GROUPS.map(([k, l, ks]) => `<button type="button" data-ip-atab="${ks[0]}" aria-pressed="${g[0] === k}">${l}</button>`).join('')}</div>
      </header>
      ${many ? jumpsHTML('data-ip-atab', view.allTab, g[2].map((k) => [k, BLOCK[k][0].split(' · ')[0]])) : ''}
      <div class="ip-card-body">${top}${body}</div>
    </section>`;
  }

  function peopleSection() {
    const me = people.find((p) => p.name === view.person);
    const panel = detail.length ? detailHTML(all, people, allAssignments(), detail.map((d) => (d.kind === 'day' ? { ...d, person: view.person } : d))) : '';
    // Табличный вид — во всю ширину: таблица сама список осмотрщиков.
    const wide = !me && view.allTab === 'table';
    return { cls: 'ip-peoplesec' + (panel ? ' has-detail' : '') + (wide ? ' ip-wide' : ''), html: (wide ? '' : peopleListHTML()) + (me ? personCardHTML(me) : allCardHTML()) + panel };
  }

  // ===================== раздел «История» =========================================
  function historySection() {
    const f = { person: view.histPerson, q: view.q, kind: view.histKind, from: view.histFrom, to: view.histTo, newSince: journalSince, onlyNew: !!view.histNew };
    const hist = historyHTML(all, f, current, Math.max(view.shown, STEP));
    if (!hist.keys.includes(current)) { current = hist.keys[0] || ''; }
    const again = current ? historyHTML(all, f, current, Math.max(view.shown, STEP)) : hist;
    return { cls: 'ip-histsec', html: `<section class="ip-work" aria-label="История">
        <div class="itoolbar ip-toolbar">
          ${search('ЕНИ, адрес, осмотрщик, текст')}
          ${personSelect('data-ip-hperson', view.histPerson, 'Осмотрщик')}
          <select class="select ip-filter" data-ip-kind aria-label="Вид события"><option value="">Все события</option>
            ${Object.entries(EVENT_LABELS).map(([k, l]) => `<option value="${k}" ${view.histKind === k ? 'selected' : ''}>${esc(l[0].toUpperCase() + l.slice(1))}</option>`).join('')}</select>
          <label class="ip-check"><input type="checkbox" data-ip-hist-new ${view.histNew ? 'checked' : ''}> Только новые</label>
          <div class="ip-repexp" role="group" aria-label="Период событий">
            <input class="input" type="date" data-ip-hrange="from" value="${esc(view.histFrom)}" max="${esc(view.histTo || todayIso())}" aria-label="Период с" title="Период с">
            <span>—</span>
            <input class="input" type="date" data-ip-hrange="to" value="${esc(view.histTo)}" min="${esc(view.histFrom)}" max="${esc(todayIso())}" aria-label="Период по" title="Период по">
            ${view.histFrom || view.histTo ? '<button type="button" class="btn btn-ghost btn-sm" data-ip-day-clear title="Снять отбор по датам">Все дни</button>' : ''}</div>
        </div>
        ${again.html}${more(again.shownN || 0, again.total)}
      </section>${journalPaneHTML()}` };
  }
  // Панель журнала — только для чтения (пользователь 07.12.2026: «Журнал событий - не редактор!»): что за объект, кто и
  // в каком состоянии, все события по нему; править — переходом в «Планирование» или в карточку объекта.
  function journalPaneHTML() {
    const a = allAssignments().find((x) => x.id === current)
      || (current.includes('|') ? allAssignments().find((x) => x.typeId + '|' + x.ocId === current && isLive(x)) : null);
    const key = a ? a.typeId + '|' + a.ocId : current.includes('|') ? current : '';
    const s0 = key && all.get(key);
    if (!s0) return `<aside class="ip-pane ip-pane-none" aria-label="Событие"><div class="ip-pane-body"><p class="ip-hint">Выберите событие в списке.</p></div></aside>`;
    const [typeId, ocId] = key.split('|');
    const evs = eventsOf().filter((e) => e.typeId === typeId && e.ocId === ocId).sort((x, y) => String(y.at).localeCompare(String(x.at)));
    const when = (iso) => { const d = new Date(iso); return Number.isNaN(+d) ? '' : `${fmtDate(String(iso).slice(0, 10))} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
    const inQueue = queueBase(all).some((x) => x.typeId + '|' + x.id === key);
    return `<aside class="ip-pane ip-jpane" aria-label="Объект события">
      <header class="ip-pane-head">
        <h2>${esc(s0.title)}</h2>
        <p class="ip-pane-sub">${esc([s0.typeLabel, s0.institution].filter(Boolean).join(' · '))}${s0.eniAll || s0.eni ? ` · <span class="mono">${esc(s0.eniAll || s0.eni)}</span>` : ''}</p>
        ${a ? `<p class="ip-pane-meta"><span class="ip-state st-${esc(a.state)}">${esc(stateLabel(a))}</span> ${esc(a.person)} · ${a.plannedAt ? `план ${esc(fmtDate(a.plannedAt))}` : 'без даты'}</p>` : ''}
      </header>
      <div class="ip-pane-body">
        <section class="ip-sec"><h3>События по объекту · ${evs.length}</h3>
          ${evs.length ? `<ul class="ip-jpane-evs">${evs.map((e) => `<li><time>${esc(when(e.at))}</time><span><b>${esc(e.person || '')}</b> ${esc(eventText(e))}</span></li>`).join('')}</ul>` : '<p class="ip-hint">Событий нет.</p>'}
        </section>
      </div>
      <footer class="ip-pane-foot">
        <a class="btn btn-ghost" href="${esc(build({ typeId, ocId }))}">Карточка объекта</a>
        ${a && isLive(a) ? `<button class="btn btn-primary" data-ip-peek-open="${esc(a.id)}">Открыть в планировании</button>`
    : inQueue ? `<button class="btn btn-primary" data-ip-today-q="${esc(key)}">Открыть в планировании</button>` : ''}
      </footer>
    </aside>`;
  }

  // Краткая карточка назначения — «Назначено» до выбора осмотрщика: что за
  // объект, кто, на когда, в каком состоянии; переход — в раздел осмотрщика
  // с этой задачей.
  function peekHTML() {
    const a = peek && allAssignments().find((x) => x.id === peek);
    const s = a && all.get(a.typeId + '|' + a.ocId);
    if (!a || !s) {
      return `<aside class="ip-pane ip-pane-none" aria-label="Назначение"><div class="ip-pane-body">
        <p class="ip-hint">Выберите осмотрщика в списке или точку на карте.</p></div></aside>`;
    }
    const n = (a.oiIds || []).length;
    return `<aside class="ip-pane" aria-label="Назначение">
      <header class="ip-pane-head">
        <h2>${esc(s.title)}</h2>
        <p class="ip-pane-sub">${esc([s.typeLabel, s.institution].filter(Boolean).join(' · '))}${s.eniAll || s.eni ? ` · <span class="mono">${esc(s.eniAll || s.eni)}</span>` : ''}</p>
        <p class="ip-pane-meta"><span class="ip-state st-${esc(a.state)}">${esc(stateLabel(a))}</span>
          ${a.plannedAt ? `план ${esc(fmtDate(a.plannedAt))}` : 'без даты'}${isOverdue(a) ? ' · <b class="ip-late">просрочено</b>' : ''}</p>
      </header>
      <div class="ip-pane-body">
        <section class="ip-sec"><h3>Осмотрщик</h3><p class="ip-line"><b>${esc(a.person)}</b></p></section>
        <section class="ip-sec"><h3>Что осмотреть</h3><p class="ip-line">${n ? `${n} ${plural(n, 'объект имущества', 'объекта имущества', 'объектов имущества')}` : 'Объект целиком'}</p>
          ${a.note ? `<p class="ip-line ip-muted">${esc(a.note)}</p>` : ''}</section>
      </div>
      <footer class="ip-pane-foot">
        <a class="btn btn-ghost" href="${esc(build({ typeId: a.typeId, ocId: a.ocId }))}">Карточка объекта</a>
        <button class="btn btn-primary" data-ip-peek-open="${esc(a.id)}">Открыть у осмотрщика</button>
      </footer>
    </aside>`;
  }

  // --- панель назначения (разделы «Назначения» и «История») -------------------------
  // Назначение панели в «Журнале» и «Назначено». Событие досрочного направления в «Журнале» — без назначения, ключ
  // строки — объект: его живое назначение, а нет его — панель назначения объекта, как в очереди.
  function paneAssign() {
    if (view.section !== 'history' && view.tab !== 'assigned') return null;
    const byId = allAssignments().find((x) => x.id === current);
    if (byId || view.section !== 'history' || !current.includes('|')) return byId || null;
    return allAssignments().find((x) => x.typeId + '|' + x.ocId === current && isLive(x)) || null;
  }
  // Объект панели назначения в очереди: единственный отмеченный, иначе — выбранная строка.
  const oneKey = () => (view.section === 'assign' && view.tab === 'queue' && checked.size === 1 ? [...checked.keys()][0] : current);
  function pane() {
    const ensureDraft = (key, person, date) => { if (draft.key !== key) draft = { key, person: person || '', date: date || '' }; };
    // Осмотрщик подставляется, когда он выбран в «По осмотрщику» или задан день; в «По объектам» — пусто.
    const pre = byPerson() || view.assignDay ? view.assignPerson : '';
    if (view.section === 'assign' && view.tab === 'queue' && checked.size > 1) {
      const targets = [...checked.values()].filter(Boolean);
      ensureDraft('many:' + [...checked.keys()].join(','), pre, view.assignDay);
      // Раскладка по дням — когда осмотрщик выбран; правки дней держатся в draft.lay до смены осмотрщика.
      if (draft.person && (!draft.lay || draft.layFor !== draft.person || draft.layN !== targets.length)) {
        draft.lay = Object.fromEntries(layoutBatch(all, draft.person, targets, { from: draft.date || todayD }));
        draft.layFor = draft.person; draft.layN = targets.length;
      }
      return paneHTML({ mode: 'many', people: pickable(draft.person), person: draft.person, date: draft.date, targets, plan: planHTML(targets, false), co: draft.co || [],
        layout: draft.person ? draft.lay : null });
    }
    if (view.section === 'assign' && view.tab === 'assigned' && !view.aPerson) return peekHTML();
    const objKey = view.section === 'history' && current.includes('|') ? current : '';
    if ((view.section === 'history' || view.tab === 'assigned') && (!objKey || paneAssign())) {
      const a = paneAssign();
      const t = a && target(a.typeId + '|' + a.ocId);
      if (!t) return paneHTML({ mode: 'none' });
      ensureDraft('a:' + a.id, a.person, a.plannedAt);
      return paneHTML({ mode: 'one', people: pickable(a.person), person: draft.person, date: draft.date, target: { ...t, eni: eniOfAssign(a, all.get(a.typeId + '|' + a.ocId)) }, prev: a, co: draft.co || [],
        transfer: tsPass && tsPass.assignId === a.id ? tsPass : null,
        plan: view.section === 'assign' ? planHTML([t], true) : null });
    }
    const k1 = oneKey();
    const t = k1 && target(k1);
    if (!t) return paneHTML({ mode: 'none' });
    ensureDraft('q:' + k1, pre, view.assignDay);
    return paneHTML({ mode: 'one', people: pickable(draft.person), person: draft.person, date: draft.date, target: t, plan: planHTML([t], true), co: draft.co || [] });
  }


  // --- сцена: карта под «Осмотрами» ------------------------------------------------
  //
  // Одна карта на всё время раздела (APCS: «карта — постоянная сцена, режимы
  // — панели над ней; карта отвечает на них и не пересоздаётся»). Строка
  // списка и точка — одно и то же: выбранная строка — точка с кольцом,
  // отмеченные — с белой обводкой, щелчок по точке выбирает строку
  // (практики: выбранное видно постоянно и отлично от наведения; список и
  // карта подсвечивают одно; выбор не подменяет панель, в которой работают).
  // Вписывается в точки только при смене режима или вкладки — масштаб,
  // выбранный человеком, перерисовка не трогает.
  const scene = { el: null, map: null, L: null, layer: null, fitKey: '' };
  // Рамка «Планирования» (вариант 8 канвы; пользователь 05.12.2026: «Карта - интерактивное дополнение (выделение
  // через ctrl, выбор элементов)», «детали можно посмотреть … открыв детализацию в таблице слева. По желанию»):
  // попап назначения над строкой выбора и раскрытые строки списка.
  let planPop = false;
  let pickAnchor = '';          // строка последнего щелчка — начало диапазона для Shift+щелчка
  let whoQ = '';                // поиск осмотрщика в окне назначения
  const opened = new Set();
  let hideList = false;      // панели скрываемы (указание 13.10.2026: «Панели чтобы были скрываемыми»)
  let hidePane = false;
  // Ширины панелей «Назначений», заданные человеком (px; 0 — по умолчанию).
  const SPLIT_KEY = { list: 'inside.ip.listW', pane: 'inside.ip.paneW' };
  const SPLIT_MIN = { list: 320, pane: 280 };
  const SPLIT_MAX_SHARE = { list: 0.6, pane: 0.4 };
  const MAP_MIN = 200;   // сколько карты остаётся между панелями
  const splitSaved = { list: 0, pane: 0 };
  try {
    splitSaved.list = Number(localStorage.getItem(SPLIT_KEY.list)) || 0;
    splitSaved.pane = Number(localStorage.getItem(SPLIT_KEY.pane)) || 0;
  } catch (e) { /* без памяти браузера — ширины по умолчанию */ }
  const pageW = () => { const p = scope.$('.ip-page'); return p ? p.clientWidth : window.innerWidth; };
  // Текущая ширина панели на экране.
  function splitWidth(which) {
    const el = scope.$(which === 'list' ? '.on-scene .ip-assign .ip-work' : '.on-scene .ip-assign .ip-pane');
    return Math.round(el ? el.getBoundingClientRect().width : splitSaved[which] || 0);
  }
  function splitRange(which) {
    const other = which === 'list' ? 'pane' : 'list';
    const W = pageW();
    const otherW = splitWidth(other) || (other === 'pane' ? 300 : 400);
    // Не меньше нынешней ширины: исходная ширина по умолчанию на средних
    // окнах уже больше расчётного предела, и шаг «шире» её сжимал бы.
    const room = Math.min(Math.round(W * SPLIT_MAX_SHARE[which]), W - otherW - MAP_MIN - 30);
    return [SPLIT_MIN[which], Math.max(SPLIT_MIN[which], room, splitWidth(which))];
  }
  // Заданная ширина — с запасом на сужение окна: не больше доли окна.
  function splitStyle() {
    const css = [];
    if (splitSaved.list) css.push(`--list-w:clamp(${SPLIT_MIN.list}px,${splitSaved.list}px,${SPLIT_MAX_SHARE.list * 100}%)`);
    if (splitSaved.pane) css.push(`--pane-w:clamp(${SPLIT_MIN.pane}px,${splitSaved.pane}px,${SPLIT_MAX_SHARE.pane * 100}%)`);
    return css.join(';');
  }
  function setSplit(which, px, save = true) {
    const page = scope.$('.ip-page');
    if (!page) return;
    if (px) {
      const [min, max] = splitRange(which);
      splitSaved[which] = Math.round(Math.max(min, Math.min(max, px)));
    } else {
      splitSaved[which] = 0;
    }
    // Только ширины панелей: прежняя перезапись всего style стирала --scene-top, и островки сцены
    // скакали при перетаскивании границы (замечание 26.11.2026 «Подвинул блок справа и перерисовка — привет»).
    for (const [k, v] of [['--list-w', 'list'], ['--pane-w', 'pane']]) {
      if (splitSaved[v]) page.style.setProperty(k, `clamp(${SPLIT_MIN[v]}px,${splitSaved[v]}px,${SPLIT_MAX_SHARE[v] * 100}%)`);
      else page.style.removeProperty(k);
    }
    const sep = scope.$(`[data-ip-split="${which}"]`);
    if (sep) {
      const [min, max] = splitRange(which);
      sep.setAttribute('aria-valuenow', String(splitWidth(which)));
      sep.setAttribute('aria-valuemin', String(min));
      sep.setAttribute('aria-valuemax', String(max));
    }
    if (save) {
      try {
        if (splitSaved[which]) localStorage.setItem(SPLIT_KEY[which], String(splitSaved[which]));
        else localStorage.removeItem(SPLIT_KEY[which]);
      } catch (e) { /* без памяти браузера — до перезагрузки */ }
    }
  }
  // «Назначено» без выбранного осмотрщика: назначение, открытое с карты.
  let peek = '';
  const gpsCache = new Map();
  const gpsOf = (typeId, id) => {
    const k = typeId + '|' + id;
    if (!gpsCache.has(k)) gpsCache.set(k, gpsOfObject(typeId, id));
    return gpsCache.get(k);
  };
  const tokenColor = (name, fb) => (getComputedStyle(document.documentElement).getPropertyValue(name) || '').trim() || fb;
  const DUE_COLOR = { hot: '#c2410c', week: '#d97706', later: '#2563eb', none: '#64748b' };
  // Сцена — на MapLibre GL (видеокарта): плавный масштаб с инерцией, точки
  // объектов растут при приближении, тысячи участков Кадастра без просадки
  // (указание пользователя 13.10.2026: «Переходи на maplibre с их слоем»).
  let sceneLoading = null;
  function ensureScene() {
    if (scene.map) return Promise.resolve(scene);
    if (!sceneLoading) sceneLoading = buildScene().finally(() => { sceneLoading = null; });
    return sceneLoading;
  }
  async function buildScene() {
    const gl = await loadMapLibre(host.ensureStyle);
    if (scene.dead) throw new Error('панель закрыта');
    const el = document.createElement('div');
    el.className = 'ip-scene';
    el.setAttribute('role', 'img');
    el.setAttribute('aria-label', 'Карта объектов');
    // Сразу в место карты в рамке «Планирования» (с 07.12.2026 карта не фон рабочей области).
    const row = scope.$('[data-ip-scene-slot]') || document.body;
    row.appendChild(el);
    const map = await createMap(gl, el);
    map.addSource('objs', { type: 'geojson', data: emptyFC() });
    // Размер точки — от масштаба: издали мелкие, вблизи крупные («при
    // приближении маркеры не меняют масштаб», 13.10.2026). Выбранная —
    // крупнее и с тёмным кольцом, отмеченные — с белой обводкой.
    const size = (cur, sel, base) => ['case', ['get', 'cur'], cur, ['get', 'sel'], sel, base];
    // Выбранные — цветом, а не только размером (пользователь 07.12.2026: «Выделяем не только увеличением метки,
    // но и цветовым выделением»; ореол вокруг точки — «выглядит странно»): заливка синяя, обводка белая.
    // Цвет срока у выбранной уступает выбору — срок виден в строке списка.
    const selBlue = tokenColor('--blue-600', '#1668c9');
    map.addLayer({ id: 'objs', type: 'circle', source: 'objs', paint: {
      'circle-radius': ['interpolate', ['exponential', 1.4], ['zoom'],
        5, size(6, 4.5, 3), 10, size(8, 6.5, 5), 14, size(11, 9, 7), 17, size(15, 12.5, 10), 19, size(20, 17, 14)],
      'circle-color': ['case', ['get', 'sel'], selBlue, ['get', 'color']],
      // Досрочно направленные — фиолетовым кольцом, цвет точки по-прежнему по сроку (аудит 24.11.2026).
      'circle-stroke-color': ['case', ['get', 'cur'], tokenColor('--blue-700', '#14508c'), ['get', 'sel'], '#ffffff', ['get', 'early'], tokenColor('--violet-600', '#7c3aed'), '#ffffff'],
      'circle-stroke-width': ['case', ['get', 'cur'], 3, ['get', 'early'], 3, ['get', 'sel'], 2.5, 1.5],
    } });
    const tip = hoverTip(gl, map);
    map.on('mousemove', 'objs', (e) => {
      map.getCanvas().style.cursor = 'pointer';
      const f = e.features[0];
      tip.show(f.geometry.coordinates, f.properties.tip);
    });
    map.on('mouseleave', 'objs', () => { map.getCanvas().style.cursor = ''; tip.hide(); });
    // Двойной щелчок по точке — переход к объекту (указание 13.10.2026);
    // считается по двум щелчкам одной точки (sceneClick), масштаб по
    // двойному щелчку на точке погашен.
    map.on('click', 'objs', (e) => { const x = scene.byKey.get(e.features[0].properties.k); if (x) sceneClick(x, e.originalEvent); });
    // Ctrl+протяжка — рамка выбора в очереди (вращение карты левой кнопкой с Ctrl снято: оно занимало этот жест).
    map.dragRotate.disable();
    boxSelect(el, map);
    map.on('dblclick', 'objs', (e) => e.preventDefault());
    // Участки и строения Кадастра — где смотришь, под точками объектов.
    attachCadastreGL(gl, map, { beforeId: 'objs' });
    // Панель успела закрыться, пока карта собиралась (движок грузится после
    // загрузки страницы): уборка уже прошла, и карта осталась бы висеть
    // поверх следующего экрана — так закрывала ссылки «Моих осмотров»
    // (проверка «запросы документов», 14.10.2026).
    if (scene.dead) { map.remove(); el.remove(); throw new Error('панель закрыта'); }
    Object.assign(scene, { el, map, gl, byKey: new Map() });
    window.__ipScene = map;   // для замеров и проверок
    scene.obs = new ResizeObserver(() => { if (scene.map) scene.map.resize(); });
    scene.obs.observe(el);
    return scene;
  }
  function scenePoints() {
    if (view.section !== 'assign') return [];
    if (view.tab === 'queue') {
      return applyFilter(queueBase(all).filter(objInSlice), QUEUE_FACETS, QUEUE_RANGES, view.qf, view.q).map((s) => {
        const k = s.typeId + '|' + s.id;
        return { k, typeId: s.typeId, ocId: s.id, ll: gpsOf(s.typeId, s.id), color: DUE_COLOR[s.due] || DUE_COLOR.none, early: !!s.early,
          tip: `<b>${esc(s.title)}</b>${s.early ? ' · досрочно' : ''}<br>${esc([s.typeLabel, s.institution].filter(Boolean).join(' · '))}${s.deadline ? `<br>срок ${esc(fmtDate(s.deadline))}` : ''}` };
      });
    }
    return applyFilter(assignedRows(all, { q: '' }).filter(({ a, s: o }) => objInSlice(o) && ofMineOnly(a.person)), ASSIGNED_FACETS, ASSIGNED_RANGES, view.af, view.aPerson ? view.q : '')
      .filter(({ a }) => !view.aPerson || view.aPerson === '*' || a.person === view.aPerson).map(({ a, s }) => ({
      k: a.id, typeId: a.typeId, ocId: a.ocId, ll: gpsOf(a.typeId, a.ocId), color: '#1668c9',
      tip: `<b>${esc(s.title)}</b><br>${esc(a.person)}${a.plannedAt ? ` · план ${esc(fmtDate(a.plannedAt))}` : ''}` }));
  }
  async function drawScene(on) {
    document.body.classList.toggle('ip-sheet-open', !on);
    // Карта — только в своём месте рамки «Планирования»; выключена — снята со страницы, фоном не остаётся.
    if (!on) { if (scene.el && scene.el.parentNode) scene.el.remove(); return; }
    let sc;
    try { sc = await ensureScene(); } catch (e) { if (scene.dead) return; throw e; }
    if (scene.dead) return;
    // Карта — только в рамке «Планирования» (место data-ip-scene-slot); место пропало, пока карта грузилась, — снять.
    const slot = scope.$('[data-ip-scene-slot]');
    if (!slot) { sc.el.remove(); return; }
    if (sc.el.parentNode !== slot) slot.appendChild(sc.el);
    sc.map.resize();
    const { map } = sc;
    const every = scenePoints();
    const pts = every.filter((x) => x.ll);
    // Честно о том, чего на карте нет: точка только у объекта с координатами
    // (поле GPS или рамка участка из Кадастра).
    const note = scope.$('[data-ip-scene-note]');
    if (note) {
      // Подписи «На карте N из M» нет (пользователь 04.12.2026: «Мешанина тут... Стоит избавиться от всех упоминаний»).
      note.hidden = true;
      note.dataset.n = String(every.length); // объектов среза — для проверок (check_inspections_slice.py)
    }
    sc.byKey = new Map(pts.map((x) => [x.k, x]));
    map.getSource('objs').setData({ type: 'FeatureCollection', features: pts
      // выбранная — последней: рисуется поверх соседей
      .sort((a, b) => (a.k === current) - (b.k === current))
      .map((x) => ({ type: 'Feature', geometry: { type: 'Point', coordinates: [x.ll[1], x.ll[0]] },
        properties: { k: x.k, color: x.color, tip: x.tip, cur: x.k === current, sel: checked.has(x.k), early: !!x.early } })) });
    sceneHome(sc, on);
    sceneRoute(sc, on);
    const fitKey = view.section + '|' + view.tab + '|' + view.aPerson;
    const box = sc.el.getBoundingClientRect();
    const padding = scenePadding(box);
    const roomy = padding.left + padding.right < box.width - 40 && padding.top + padding.bottom < box.height - 40;
    // Круг дня в назначении — вписать его один раз на осмотрщика и день (отметки строк карту не двигают).
    const dr = on && view.section === 'assign' ? assignRoute() : null;
    const drPts = dr ? [...(dr.home.gps ? [dr.home.gps] : []), ...dr.stops.map((x) => x.gps)] : [];
    const drKey = dr ? `${dr.person}|${dr.date}` : '';
    if (drPts.length > 1 && drKey !== scene.routeFit && roomy) {
      scene.routeFit = drKey;
      scene.fitKey = fitKey;
      map.fitBounds([[Math.min(...drPts.map((g) => g[1])), Math.min(...drPts.map((g) => g[0]))], [Math.max(...drPts.map((g) => g[1])), Math.max(...drPts.map((g) => g[0]))]], { padding, maxZoom: 14, animate: false });
    }
    if (!drKey) scene.routeFit = '';
    const fitted = on && pts.length && fitKey !== scene.fitKey;
    if (fitted) {
      scene.fitKey = fitKey;
      const lats = pts.map((x) => x.ll[0]);
      const lons = pts.map((x) => x.ll[1]);
      // Поля не больше самой карты: иначе MapLibre отказывается вписывать.
      if (roomy) map.fitBounds([[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]], { padding, maxZoom: 15, animate: false });
    }
    // Облёт к выбранному (замечание пользователя 13.10.2026: «Перенос к
    // выбранному элементу не реализован. Он выбирается, но карта не
    // перемещается»): выбор в списке плавно переносит карту к точке — в
    // середину видимой части между панелями; совсем издали (мельче города) —
    // заодно приближает до города. Выбор щелчком по самой карте её не
    // двигает: точка и так перед глазами. «Меньше движения» — без анимации.
    const cur = on && current ? sc.byKey.get(current) : null;
    if (cur && current !== scene.flownTo && !fitted && !scene.fromMap && roomy) {
      const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
      map.easeTo({ center: [cur.ll[1], cur.ll[0]], zoom: Math.max(map.getZoom(), 11), padding, duration: still ? 0 : 700 });
    }
    scene.flownTo = current;
    scene.fromMap = false;
    if (!on) { scene.fitKey = ''; scene.flownTo = ''; }
  }
  // Дом выбранного в панели осмотрщика — на карте очереди (пользователь
  // 29.10.2026: «В режиме к назначению при нажатии на осмотрщика, должен
  // отображаться и его дом»): видно, откуда он поедет к объекту. На дату из
  // панели — с учётом командировки и временного жилья (route.js homeOf).
  // Круг дня на карте назначения: линия и номера остановок. Назначенные — синие с номером (их нет в очереди),
  // отмеченные — номер поверх своей точки очереди; щелчок по отмеченной проходит к точке (выбор как обычно).
  function sceneRoute(sc, on) {
    const r = on && view.section === 'assign' ? assignRoute() : null;
    const ll = (g) => [g[1], g[0]];
    const home = r && r.home.gps ? [r.home.gps] : [];
    const line = r && r.stops.length ? [...home, ...r.stops.map((x) => x.gps), ...home] : [];
    if (!sc.map.getSource('day-route')) {
      sc.map.addSource('day-route', { type: 'geojson', data: emptyFC() });
      sc.map.addLayer({ id: 'day-route', type: 'line', source: 'day-route', layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-color': '#1668c9', 'line-width': 3, 'line-opacity': 0.75 } }, 'objs');
    }
    sc.map.getSource('day-route').setData(line.length > 1 ? { type: 'Feature', geometry: { type: 'LineString', coordinates: line.map(ll) }, properties: {} } : emptyFC());
    const key = r ? r.stops.map((x) => x.key).join(',') : '';
    if (sc.routeKey === key) return;
    (sc.routePins || []).forEach((m) => m.remove());
    sc.routePins = [];
    sc.routeKey = key;
    if (!r) return;
    r.stops.forEach((x, i) => {
      const el = document.createElement('div');
      el.className = `ip-pin ip-rpin ${x.fixed ? 'fixed' : 'picked'}`;
      el.innerHTML = `<span>${i + 1}</span>`;
      el.title = `${i + 1}. ${x.s.title} · ${x.fixed ? (x.done ? 'осмотрено' : 'назначено') : 'отмечено'} · прибытие ${x.arrive}`;
      el.setAttribute('aria-label', el.title);
      sc.routePins.push(new sc.gl.Marker({ element: el, anchor: 'center' }).setLngLat(ll(x.gps)).addTo(sc.map));
    });
  }
  // Дома осмотрщиков назначения на карте (пользователь 07.12.2026: «если выбрано несколько осмотрщиков,
  // отображаем оба дома с понятными метками. (Что кому принадлежит)»): выбранный и «вместе с» — каждый своим
  // цветом, у значка — фамилия с инициалом; пунктир от каждого дома к выбранному объекту — тем же цветом.
  const shortName = (n) => { const w = String(n || '').trim().split(/\s+/); return w.length > 1 ? `${w[0]} ${w[1][0]}.` : w[0] || ''; };
  function sceneHome(sc, on) {
    const main = on && view.section === 'assign' ? draft.person || (byPerson() ? view.assignPerson : '') : '';
    const day = draft.date || new Date().toISOString().slice(0, 10);
    const homes = (main ? [main, ...(draft.co || []).filter((p) => p !== main)] : [])
      .map((who, i) => ({ who, i: i % 5, h: homeOf(who, day) }))
      .filter((x) => x.h && x.h.gps);
    const obj = current && sc.byKey ? sc.byKey.get(current) : null;
    // Пунктир «дом → выбранный объект»: в панели — «от дома N км».
    if (!sc.map.getSource('home-line')) {
      sc.map.addSource('home-line', { type: 'geojson', data: emptyFC() });
      sc.map.addLayer({ id: 'home-line', type: 'line', source: 'home-line', layout: { 'line-cap': 'round' },
        paint: { 'line-color': ['coalesce', ['get', 'color'], '#54718f'], 'line-width': 2, 'line-opacity': 0.75, 'line-dasharray': [2, 2] } });
    }
    const HOME_COLORS = ['#54718f', '#0f766e', '#7c3aed', '#b45309', '#be185d'];
    sc.map.getSource('home-line').setData(obj && obj.ll && homes.length ? { type: 'FeatureCollection', features: homes.map((x) => ({
      type: 'Feature', geometry: { type: 'LineString', coordinates: [[x.h.gps[1], x.h.gps[0]], [obj.ll[1], obj.ll[0]]] }, properties: { color: HOME_COLORS[x.i] } })) } : emptyFC());
    const key = homes.map((x) => `${x.who}|${x.h.gps.join(',')}`).join(';');
    if (sc.homeKey === key) return;
    (sc.homes || []).forEach((m) => m.remove());
    sc.homes = [];
    sc.homeKey = key;
    homes.forEach((x) => {
      const el = document.createElement('div');
      el.className = `ip-pin home ip-pin-home h${x.i}`;
      el.innerHTML = `<span>⌂</span><b>${esc(shortName(x.who))}</b>`;
      const kind = x.h.label === 'дом' ? 'Дом' : 'Временное жильё';
      const addr = (x.h.label === 'дом' ? profileOf(x.who).homeAddress : profileOf(x.who).tempAddress) || '';
      el.setAttribute('aria-label', `${kind}: ${x.who}`);
      el.title = `${kind} · ${x.who}${addr ? ' · ' + addr : ''}`;
      sc.homes.push(new sc.gl.Marker({ element: el, anchor: 'left', offset: [-13, 0] }).setLngLat([x.h.gps[1], x.h.gps[0]]).addTo(sc.map));
    });
  }
  // Видимая часть сцены — без панелей и островков: широкое окно — панели по
  // бокам, узкое — список под картой.
  function scenePadding(box) {
    if (scene.el && scene.el.closest('[data-ip-scene-slot]')) return { top: 28, right: 28, bottom: 28, left: 28 };
    const work = scope.$('.ip-work');
    const side = work && getComputedStyle(work).position === 'absolute';
    const isles = scope.$('.ip-isles');
    const top = isles ? isles.getBoundingClientRect().bottom - box.top + 12 : 72;
    const pad = side ? { top, left: sceneLeft(box), right: sceneRight(box), bottom: 40 }
      : { top, left: 24, right: 24, bottom: Math.max(40, box.bottom - (work ? work.getBoundingClientRect().top : box.bottom) + 24) };
    // Только числа: сцена, скрытая под поверхностью или на узком окне до
    // раскладки, давала NaN, и MapLibre падал «Invalid value for edge-insets»
    // (матрица путей 13.10.2026).
    Object.keys(pad).forEach((k) => { pad[k] = Number.isFinite(pad[k]) ? Math.max(0, Math.round(pad[k])) : 0; });
    return pad;
  }
  // Место, которое панели занимают слева и справа: точки вписываются в
  // видимую часть сцены, а не под панели.
  const sceneLeft = (box) => { const el = scope.$('.ip-work'); return el && !hideList ? el.getBoundingClientRect().right - box.left + 16 : 40; };
  const sceneRight = (box) => { const el = scope.$('.ip-pane'); return el && !hidePane ? box.right - el.getBoundingClientRect().left + 16 : 40; };
  // Подменю раздела — островком в строке режимов, а не внутри содержимого
  // (указание пользователя 13.10.2026: «Вот эта навигация спрятана по сути.
  // Её тоже надо перенести. Каждые такие меню должны идти в строке выше»).
  // Узел переносится целиком — атрибуты и обработчики те же; не влезла
  // строка — островки переносятся вторым рядом, и панели отсчитываются от
  // её низа.
  function liftSubTabs() {
    const isles = scope.$('.ip-isles');
    if (!isles) return;
    // Порядок: режимы, уведомления, подменю — колокольчик не уезжает один в
    // нижний ряд, когда подменю переносится.
    scope.$$('.ip > * .ip-subtabs, .ip > .ip-subtabs').forEach((el) => {
      el.classList.add('ip-isl', 'ip-subisle');
      isles.appendChild(el);
    });
    fitSceneTop();
    // Высота строки островков меняется и после отрисовки (догрузились
    // шрифты и стили, перенос рядов): пересчёт по наблюдателю размера, иначе
    // при обновлении страницы панели отсчитывались от завышенной строки и
    // рабочую зону «сплющивало» (замечание пользователя 13.10.2026).
    islesObs.disconnect();
    islesObs.observe(isles);
  }
  const islesObs = new ResizeObserver(() => fitSceneTop());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fitSceneTop());
  function fitSceneTop() {
    const page = scope.$('.ip-page');
    const isles = scope.$('.ip-isles');
    if (!page || !isles) return;
    // Пустая строка островков (подменю нет) — панели сразу под отступом.
    const top = isles.children.length ? Math.round(isles.getBoundingClientRect().bottom - page.getBoundingClientRect().top + 10) : 10;
    page.style.setProperty('--scene-top', top + 'px');
  }
  // «Перейти» стоит на верхней полосе системы по её середине: узел — в
  // странице (обработчики раздела), место — по полосе, при любом размере.
  // Боковые панели листов — ширина за край (правило bokovye-paneli-rasshiryayutsya-i-szhimayutsya, 24.11.2026);
  // ширина — переменной на странице, раскладка (сетка раздела) — из стилей. «Планирование» — свои разделители
  // (splitHTML).
  function mountGrips() {
    const page = scope.$('.ip-page');
    if (!page) return;
    const v = (name) => (px) => { if (px) page.style.setProperty(name, `${px}px`); else page.style.removeProperty(name); if (scene.map) scene.map.resize(); if (routeMap) routeMap.resize(); };
    const onRoute = page.classList.contains('on-route');
    const side = scope.$('.ip.ip-peoplesec > aside.ip-people, .ip.ip-peoplesec > .ip-people');
    if (side) sideResize(side, onRoute ? { key: 'ip-route-people', edge: 'right', min: 200, max: 480, apply: v('--route-people-w'), label: 'Ширина списка осмотрщиков' }
      : { key: 'ip-side', edge: 'right', min: 200, max: 520, apply: v('--side-w'), label: 'Ширина списка' });
    const card = onRoute && scope.$('.ip.ip-peoplesec > .ip-card');
    // Ручка карточки — на разделе по её правому краю: карта маршрута внутри карточки отсчитывается от раздела.
    if (card) sideResize(card, { key: 'ip-route-card', edge: 'right', min: 340, max: 900, apply: v('--route-card-w'), label: 'Ширина карточки маршрута', host: card.parentElement, cls: 'ip-grip-route-card' });
    const plist = scope.$('.plan-frame .ip-plan-body > .ip-work');
    if (plist && scope.$('[data-ip-scene-slot]')) sideResize(plist, { key: 'ip-plan-list', edge: 'right', min: 360, max: 1000, apply: v('--list-w'), label: 'Ширина списка' });
    const det = scope.$('.ip.ip-peoplesec > .ip-detail-pane');
    if (det) sideResize(det, { key: 'ip-detail', edge: 'left', min: 300, max: 760, apply: v('--detail-w'), label: 'Ширина панели подробностей' });
    const hist = scope.$('.ip.ip-histsec > :last-child');
    if (hist && hist !== scope.$('.ip.ip-histsec > .ip-work')) sideResize(hist, { key: 'ip-hist', edge: 'left', min: 300, max: 760, apply: v('--hist-w'), label: 'Ширина панели' });
  }
  function placeTop() {
    const t = scope.$('.ip-topline');
    const bar = document.querySelector('.topbar');
    if (!t || !bar) return;
    const r = bar.getBoundingClientRect();
    // От левого края полосы до меню пользователя; по высоте — по середине полосы.
    const user = bar.querySelector('#userMenu');
    const from = r.left + 12;
    const to = (user ? user.getBoundingClientRect().left : r.right) - 12;
    t.style.left = `${from}px`;
    t.style.width = `${Math.max(320, to - from)}px`;
    t.style.top = `${r.top + (r.height - t.offsetHeight) / 2}px`;
  }
  const onResize = () => { placeTop(); fitSceneTop(); };
  window.addEventListener('resize', onResize);
  const barObs = new ResizeObserver(onResize);
  if (document.querySelector('.topbar')) barObs.observe(document.querySelector('.topbar'));
  let lastDot = { k: '', t: 0 };
  // Рамка выбора: Ctrl (⌘) + протяжка по карте очереди — объекты в рамке добавляются к выбору.
  // Рамка выбора (пользователь 07.12.2026: «Выделение через зажатие правой кнопки мыши на карте (как когда мы на
  // рабочем столе лкм протягиваем)»): правой кнопкой или Ctrl с левой — объекты в рамке добавляются к выбору.
  // Меню правой кнопки на карте не открывается.
  function boxSelect(el, map) {
    // Очередь и «Назначено» с выбранным сотрудником (там ключ точки — номер назначения, как у флажка строки).
    const queueOn = () => view.section === 'assign' && (view.tab === 'queue' || (view.tab === 'assigned' && !!view.aPerson));
    el.addEventListener('contextmenu', (e) => { if (queueOn()) e.preventDefault(); });
    // События указателя и перехват до карты: MapLibre слушает pointerdown и гасит им «мышиные» события —
    // с живой мышью mousedown до рамки не доходил (пользователь 07.12.2026: «выделение через ctrl не работает на карте»).
    el.addEventListener('pointerdown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      const right = e.button === 2;
      if (!(right || (mod && e.button === 0)) || !queueOn() || e.pointerType === 'touch') return;
      const r = el.getBoundingClientRect();
      const p0 = [e.clientX - r.left, e.clientY - r.top];
      const box = document.createElement('div');
      box.className = 'ip-boxsel';
      let p1 = p0;
      const move = (ev) => {
        p1 = [ev.clientX - r.left, ev.clientY - r.top];
        if (!box.isConnected && Math.abs(p1[0] - p0[0]) + Math.abs(p1[1] - p0[1]) > 4) {
          el.appendChild(box);
          map.dragPan.disable();     // пока тянется рамка, карта не сдвигается
          try { el.setPointerCapture(e.pointerId); } catch (_) { /* указатель уже отпущен */ }
        }
        if (!box.isConnected) return;
        ev.preventDefault();
        Object.assign(box.style, { left: Math.min(p0[0], p1[0]) + 'px', top: Math.min(p0[1], p1[1]) + 'px',
          width: Math.abs(p1[0] - p0[0]) + 'px', height: Math.abs(p1[1] - p0[1]) + 'px' });
      };
      const up = () => {
        window.removeEventListener('pointermove', move, true);
        window.removeEventListener('pointerup', up, true);
        window.removeEventListener('pointercancel', up, true);
        if (!box.isConnected) return;   // без протяжки — обычный щелчок по точке (sceneClick)
        box.remove();
        map.dragPan.enable();
        const fs = map.queryRenderedFeatures([[Math.min(p0[0], p1[0]), Math.min(p0[1], p1[1])], [Math.max(p0[0], p1[0]), Math.max(p0[1], p1[1])]], { layers: ['objs'] });
        const q = view.tab === 'queue';
        fs.forEach((f) => { const k = f.properties.k; if (!checked.has(k)) checked.set(k, q ? target(k) : null); });
        scene.fromMap = true;
        redraw();
      };
      window.addEventListener('pointermove', move, true);
      window.addEventListener('pointerup', up, true);
      window.addEventListener('pointercancel', up, true);
    }, true);
  }
  // Переход к объекту очереди по ссылке («Перейти», «Сегодня», уведомления):
  // объект выбран и окно назначения открыто — человек пришёл назначать его.
  function focusQueued(k) {
    current = k;
    checked.clear();
    checked.set(k, target(k));
    planPop = true;
  }
  // Выбор в очереди: щелчок — добавить объект к выбору, повторный — снять (пользователь 07.12.2026: «одиночный клик
  // не должен сбрасывать выбор», «повторное нажатие убирало метку с выбора. Как в меню так и в карте»).
  // Снять всё — «Снять выбор».
  function pickKey(k) {
    if (checked.has(k)) checked.delete(k);
    else checked.set(k, target(k));
  }
  function sceneClick(x, ev) {
    const now = Date.now();
    if (lastDot.k === x.k && now - lastDot.t < 450) {
      lastDot = { k: '', t: 0 };
      location.hash = build({ typeId: x.typeId, ocId: x.ocId });
      return;
    }
    lastDot = { k: x.k, t: now };
    scene.fromMap = true;
    // «Назначено», осмотрщик не выбран: в списке — сотрудники, строки
    // назначения нет — краткая карточка в боковой панели и переход в раздел
    // осмотрщика с этой задачей (указания пользователя 14.10.2026:
    // «Краткую информацию с кнопкой перехода… И открытием как раз его
    // раздела», «не попап, а боковую панель под это дело»). Повторный
    // щелчок — скрыть панель, как у остальных точек.
    if (view.section === 'assign' && view.tab === 'assigned' && !view.aPerson) {
      if (x.k === peek && planPop) { planPop = false; redraw(); return; }
      peek = x.k; planPop = true; redraw(); return;
    }
    // «Назначено» выбранного сотрудника: точка — то же, что строка (щелчок — отметить, повторный — снять).
    if (view.section === 'assign' && view.tab === 'assigned' && view.aPerson) {
      if (checked.has(x.k)) checked.delete(x.k); else checked.set(x.k, null);
      pickAnchor = x.k;
      pickFromScene(x.k);
      return;
    }
    // Очередь: точка — то же, что строка списка (щелчок — отметить, повторный — снять).
    if (view.section === 'assign' && view.tab === 'queue') {
      pickKey(x.k);
      pickAnchor = x.k;
      pickFromScene(x.k);
      return;
    }
    // Щелчок по объекту открывает его панель назначения (даже скрытую),
    // повторный щелчок по тому же объекту — скрывает её (указание
    // 13.10.2026: «при нажатии на объект, если есть взаимодействие с боковой
    // панелью, её открываем. Повторный клик — скрытие»).
    if (x.k === current && !hidePane) { hidePane = true; redraw(); return; }
    hidePane = false;
    pickFromScene(x.k);
  }
  // Раздел осмотрщика во «Назначено» с выбранной задачей.
  function openAssigned(id) {
    const a = allAssignments().find((y) => y.id === id);
    if (!a) return;
    peek = '';
    // Из журнала событий кнопка зовёт сюда же — раздел переключается явно (до 07.12.2026 переход из журнала не работал).
    if (view.section !== 'assign' || view.tab !== 'assigned') { view.section = 'assign'; view.tab = 'assigned'; detail = []; }
    view.aPerson = a.person; view.q = ''; reassignGroup = ''; checked.clear();
    current = a.id; hidePane = false; planPop = true;
    render();
    const row = scope.$(`[data-ip-row="${CSS.escape(a.id)}"]`);
    if (row) row.scrollIntoView({ block: 'nearest' });
  }
  function pickFromScene(k) {
    current = k;
   
    redraw();
    const row = scope.$(`[data-ip-row="${CSS.escape(k)}"]`);
    if (row) row.scrollIntoView({ block: 'nearest' });
  }

  // --- отрисовка ------------------------------------------------------------------
  // --- кадастр и добывание документов (ТЗ рабочего дня осмотрщика, раздел 5)
  //
  // Слева — запросы (открытые сверху), справа — выбранный: сводка по строкам
  // (получено N из M, нет, отказ, ждёт — полосой и плитками), строки с ответом,
  // кто и когда ответил; или форма нового запроса. Практики: у каждой строки
  // своё состояние, закрытые строки остаются в списке, причина «нет» и
  // «отказа» — словами (FileInvite, Thomson Reuters Onvio, Box Requests).
  let cadDraft = null;
  const cadOpen = (r) => !r.closedAt && cadSummary(r).wait > 0;
  const cadBar = (t) => `<div class="ip-cadbar" role="img" aria-label="Получено ${t.got}, нет ${t.none}, отказ ${t.refused}, ждёт ${t.wait} из ${t.total}">
    ${['got', 'none', 'refused', 'wait'].map((k) => (t[k] ? `<i class="k-${k}" style="flex:${t[k]}"></i>` : '')).join('')}</div>`;
  // Состояние запроса для фильтра: ждёт ответа, срок прошёл, ответы получены (не закрыт), закрыт.
  const CAD_ST = [['wait', 'Ждут ответа'], ['late', 'Срок прошёл'], ['done', 'Ответы получены'], ['closed', 'Закрыты']];
  const cadStOf = (r) => { const t = cadSummary(r); return r.closedAt ? 'closed' : !t.wait ? 'done' : r.due && r.due < todayD ? 'late' : 'wait'; };
  const cadText = (r) => [r.no, cadKindLabel(r.kind), r.person, r.by, ...r.rows.map((x) => [x.eni, fmtEni(x.eni), x.doc, x.inst, (all.get(x.typeId + '|' + x.ocId) || {}).title].join(' '))].join(' ').toLowerCase();
  function cadListHTML() {
    const base = allCadRequests().slice().sort((a, b) => (cadOpen(b) - cadOpen(a)) || String(b.at).localeCompare(String(a.at)));
    const q = cadQ.trim().toLowerCase();
    const list = base.filter((r) => (!cadSt || cadStOf(r) === cadSt) && (!cadKind || r.kind === cadKind) && (!q || cadText(r).includes(q)));
    const stN = (k) => base.filter((r) => cadStOf(r) === k).length;
    const kinds = [...new Set(base.map((r) => r.kind))];
    return `<aside class="ip-people" aria-label="Запросы документов">
      <div class="ip-people-head"><button class="btn btn-primary btn-sm" data-ip-cad-new>Новый запрос</button>
        ${base.length ? `<span class="isearch">${SEARCH_ICON}<input data-ip-cad-list-q value="${esc(cadQ)}" placeholder="№, осмотрщик, ЕНИ, адрес, документ" aria-label="Поиск запроса" autocomplete="off"></span>
        <div class="ip-cad-f"><select class="select ip-filter ${cadSt ? 'on' : ''}" data-ip-cad-st aria-label="Состояние"><option value="">Состояние</option>
          ${CAD_ST.map(([k, l]) => `<option value="${k}" ${cadSt === k ? 'selected' : ''}>${l} · ${stN(k)}</option>`).join('')}</select>
        <select class="select ip-filter ${cadKind ? 'on' : ''}" data-ip-cad-kind aria-label="Вид запроса"><option value="">Вид запроса</option>
          ${kinds.map((k) => `<option value="${esc(k)}" ${cadKind === k ? 'selected' : ''}>${esc(cadKindLabel(k))} · ${base.filter((r) => r.kind === k).length}</option>`).join('')}</select></div>` : ''}</div>
      <ul class="ip-people-list">${list.map((r) => {
        const t = cadSummary(r);
        const late = !r.closedAt && r.due && r.due < todayD && t.wait;
        return `<li class="ip-person ${view.cadSel === r.id ? 'on' : ''}"><button class="ip-person-main" data-ip-cad="${esc(r.id)}" aria-pressed="${view.cadSel === r.id}">
          <span class="ip-person-name">№ ${r.no} · ${esc(cadKindLabel(r.kind))}</span>
          <span class="ip-person-load"><span>${esc(r.person)}</span></span>
          <span class="ip-person-load"><span>получено <b>${t.got}</b> из ${t.total}</span>${r.closedAt ? '<span>закрыт</span>' : t.wait ? `<span class="${late ? 'ip-late' : ''}">ждёт <b>${t.wait}</b>${r.due ? ` · до ${esc(fmtDate(r.due).slice(0, 5))}` : ''}</span>` : '<span>закрыт</span>'}</span>
          ${cadBar(t)}</button></li>`;
      }).join('') || `<li class="ip-hint ip-people-empty">${base.length ? 'Под отбор ничего не нашлось.' : 'Запросов нет.'}</li>`}</ul>
    </aside>`;
  }
  function cadCardHTML(r) {
    const t = cadSummary(r);
    const fmtAt = (iso) => (iso ? `${fmtDate(iso)} ${new Date(iso).toTimeString().slice(0, 5)}` : '');
    return `<section class="ip-work ip-card" aria-label="Запрос № ${r.no}">
      <header class="ip-card-head">
        <div class="ip-card-title"><h1>${esc(cadKindLabel(r.kind))} № ${r.no}</h1>
          <p class="ip-card-contacts">${esc(r.person)} · создан ${esc(fmtDate(r.at))}${r.by ? `, ${esc(r.by)}` : ''}${r.due ? ` · срок <b class="${r.due < todayD && t.wait ? 'ip-late' : ''}">${esc(fmtDate(r.due))}</b>` : ''}${r.note ? ` · ${esc(r.note)}` : ''}${cadBranch(r.branch) ? ` · ${esc(cadBranch(r.branch).name)}` : ''}</p></div>
        <div class="ip-tiles ip-tiles-head">${tile('Получено', `${t.got} из ${t.total}`)}${tile('Нет в кадастре', t.none, t.none ? 'warn' : '')}${tile('Отказ', t.refused, t.refused ? 'warn' : '')}${tile('Ждёт', t.wait)}</div>
        <div class="ip-head-act">
          ${r.closedAt ? `<button class="btn btn-ghost btn-sm" data-ip-cad-reopen="${esc(r.id)}">Открыть снова</button>`
            : `<button class="btn btn-ghost btn-sm" data-ip-cad-edit="${esc(r.id)}">Изменить</button>
              ${t.wait ? `<button class="btn btn-ghost btn-sm" data-ip-cad-remind="${esc(r.id)}" title="Отметить напоминание осмотрщику">Напомнить</button>` : ''}
              <button class="btn btn-ghost btn-sm" data-ip-cad-close="${esc(r.id)}">Закрыть</button>`}
          <button class="btn btn-ghost btn-sm" data-ip-cad-xlsx="${esc(r.id)}">Отчёт xlsx</button></div>
      </header>
      ${cadBar(t)}
      ${r.closedAt || (r.log || []).length ? `<p class="ip-cad-log">${r.closedAt ? `<b>Закрыт</b> ${esc(fmtAt(r.closedAt))}${r.closedBy ? `, ${esc(r.closedBy)}` : ''}${t.wait ? ` · без ответа осталось строк: ${t.wait}` : ''}` : ''}
        ${(r.log || []).filter((x) => x.kind === 'remind').slice(-1).map((x) => `<span>напомнено ${esc(fmtAt(x.at))}${x.by ? `, ${esc(x.by)}` : ''}</span>`).join('')}
        ${(r.log || []).filter((x) => x.kind === 'edit').slice(-1).map((x) => `<span>изменён ${esc(fmtAt(x.at))}: ${esc(x.text)}</span>`).join('')}</p>` : ''}
      <div class="ip-card-body"><div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-cadtbl">
        <colgroup><col class="c-inst"><col class="c-eni"><col class="c-doc"><col class="c-res"><col class="c-file"><col class="c-date"><col class="c-ans"></colgroup>
        <thead><tr><th>№ учр.</th><th>ЕНИ</th><th>Документ</th><th>Итог</th><th>Файл</th><th class="num">Дата скан.</th><th>Ответ</th></tr></thead>
        <tbody>${r.rows.map((x) => {
          const s = all.get(x.typeId + '|' + x.ocId);
          return `<tr><td class="num" title="${esc(x.inst)}">${esc(codeByName(x.inst) || '—')}</td><td class="mono">${esc(fmtEni(x.eni) || x.eni)}</td>
            <td><b>${esc(x.doc)}</b>${s ? `<span class="ip-sub">${esc(s.title)}</span>` : ''}${x.note ? `<span class="ip-sub">${esc(x.note)}</span>` : ''}</td>
            <td><span class="ip-rmark ${x.result === 'got' ? 'ok' : x.result ? 'off' : 'wait'}">${esc(cadResultLabel(x.result))}</span></td>
            <td>${x.file ? (x.file.docId && x.typeId ? `<a href="${esc(build({ typeId: x.typeId, ocId: x.ocId }))}" title="В документах объекта">${esc(x.file.name || cadFileName(x, codeByName(x.inst)))}</a>` : esc(x.file.name || cadFileName(x, codeByName(x.inst)))) : '—'}</td>
            <td class="num">${esc(fmtDate(x.scanDate) || '—')}</td>
            <td>${x.answer ? esc(x.answer) : ''}${x.answeredAt ? `<span class="ip-sub">${esc(x.answeredBy || '')}, ${esc(fmtAt(x.answeredAt))}</span>` : ''}</td></tr>`;
        }).join('')}</tbody>
      </table></div></div></div>
    </section>`;
  }
  function cadFormHTML() {
    const d = cadDraft;
    const eligible = people.filter((p) => !p.fired);
    const q = (d.q || '').trim().toLowerCase();
    // ЕНИ ищется и с дефисами, и одними цифрами — как набрали.
    const qd = q.replace(/\D/g, '');
    const found = q.length >= 2 ? [...all.values()].filter((s) => `${s.eniAll || ''} ${s.eni || ''}`.toLowerCase().includes(q)
      || (qd.length >= 4 && `${s.eniAll || ''} ${s.eni || ''}`.replace(/\D/g, '').includes(qd)) || (s.title || '').toLowerCase().includes(q)).slice(0, 8) : [];
    const edit = d.editId ? cadRequest(d.editId) : null;
    return `<section class="ip-work ip-card" aria-label="${edit ? `Запрос № ${edit.no} — правка` : 'Новый запрос документов'}">
      <header class="ip-card-head"><div class="ip-card-title"><h1>${edit ? `Запрос № ${edit.no} — правка` : 'Новый запрос'}</h1>
        ${edit && edit.rows.some((x) => x.result) ? `<p class="ip-card-contacts">Строки с ответом не меняются — их ${edit.rows.filter((x) => x.result).length}; ниже — ждущие ответа.</p>` : ''}</div></header>
      <div class="ip-card-body"><div class="ip-cadform">
        <div class="ip-prow">
          <div class="field"><span class="ip-flabel" id="ip-cad-kind-l">Вид</span><div class="ip-segf" role="radiogroup" aria-labelledby="ip-cad-kind-l">${CAD_KINDS.map((k) => `<label><input type="radio" name="ip-cad-kind" data-ip-cadf="kind" value="${k.key}" ${d.kind === k.key ? 'checked' : ''}><span>${k.label}</span></label>`).join('')}</div></div>
          <div class="field"><label for="ip-cad-person">Осмотрщик</label><select class="select" id="ip-cad-person" data-ip-cadf="person"><option value="">—</option>
            ${eligible.map((p) => { const no = d.kind === 'cadastre' && !profileOf(p.name).cadastre; return `<option value="${esc(p.name)}" ${d.person === p.name ? 'selected' : ''} ${no ? 'disabled' : ''}>${esc(p.name)}${no ? ' — нет доступа в кадастр' : ''}</option>`; }).join('')}</select></div>
        </div>
        <div class="ip-prow">
          <div class="field"><label for="ip-cad-due">Срок</label><input class="input" type="date" id="ip-cad-due" data-ip-cadf="due" value="${esc(d.due)}"></div>
          <div class="field"><label for="ip-cad-note">Комментарий к запросу</label><input class="input" id="ip-cad-note" data-ip-cadf="note" value="${esc(d.note)}"></div>
        </div>
        ${d.kind === 'cadastre' ? `<div class="ip-prow">
          <div class="field"><label for="ip-cad-branch">Филиал Кадастра</label><select class="select" id="ip-cad-branch" data-ip-cadf="branch"><option value="">—</option>
            ${cadBranches().map((b) => `<option value="${esc(b.id)}" ${d.branch === b.id ? 'selected' : ''}>${esc(b.name)} — ${esc(b.region)}</option>`).join('')}</select></div>
          <div class="field">${cadBranch(d.branch) ? `<span class="ip-flabel">Адрес и ответственный</span><p class="ip-hint">${esc(cadBranch(d.branch).address)} · ${esc(cadBranch(d.branch).person)}, ${esc(cadBranch(d.branch).phone)}</p>` : ''}</div>
        </div>` : ''}
        <div class="field ip-cad-find"><label for="ip-cad-q">Добавить объект — ЕНИ или адрес</label>
          <span class="isearch">${SEARCH_ICON}<input id="ip-cad-q" data-ip-cad-q value="${esc(d.q || '')}" autocomplete="off" placeholder="не меньше двух знаков"></span>
          ${found.length ? `<ul class="ip-cad-found">${found.map((s) => `<li><button data-ip-cad-add="${esc(s.typeId + '|' + s.id)}"><span class="mono">${esc(fmtEni(s.eni) || s.eni || '')}</span> ${esc(s.title)}<span class="ip-sub">${esc([s.typeLabel, s.institution].filter(Boolean).join(' · '))}</span></button></li>`).join('')}</ul>` : ''}
        </div>
        <datalist id="ip-cad-docs">${cadDocs().map((x) => `<option value="${esc(x)}">`).join('')}</datalist>
        ${d.rows.length ? `<div class="icols ip-cols"><div class="ip-scroll"><table class="itbl ip-tbl ip-cadtbl">
          <colgroup><col class="c-inst"><col class="c-eni"><col><col><col><col class="c-x"></colgroup>
          <thead><tr><th>№ учр.</th><th>ЕНИ</th><th>Объект</th><th>Документ</th><th>Комментарий</th><th></th></tr></thead>
          <tbody>${d.rows.map((x, i) => `<tr><td class="num" title="${esc(x.inst)}">${esc(codeByName(x.inst) || '—')}</td><td class="mono">${esc(fmtEni(x.eni) || x.eni)}</td><td>${esc(x.title)}</td>
            <td><input class="input" list="ip-cad-docs" data-ip-cad-row="${i}" data-k="doc" value="${esc(x.doc)}" aria-label="Документ"></td>
            <td><input class="input" data-ip-cad-row="${i}" data-k="note" value="${esc(x.note)}" aria-label="Комментарий"></td>
            <td><button class="ip-x" data-ip-cad-del="${i}" aria-label="Убрать строку" title="Убрать строку">×</button></td></tr>`).join('')}</tbody>
        </table></div></div>` : '<p class="ip-hint">Строк пока нет — найдите объект по ЕНИ или адресу.</p>'}
        <div class="ip-profile-act"><span class="ip-err" data-ip-cad-err role="alert"></span>
          <button class="btn btn-ghost btn-sm" data-ip-cad-cancel>Отменить</button>
          <button class="btn btn-primary btn-sm" data-ip-cad-create>${d.editId ? 'Сохранить' : 'Создать запрос'}</button></div>
      </div></div>
    </section>`;
  }
  function cadSection() {
    const list = allCadRequests();
    if (!cadDraft && !cadRequest(view.cadSel)) view.cadSel = list.length ? list.slice().sort((a, b) => (cadOpen(b) - cadOpen(a)) || String(b.at).localeCompare(String(a.at)))[0].id : '';
    const r = cadRequest(view.cadSel);
    const card = cadDraft ? cadFormHTML() : r ? cadCardHTML(r) : '<section class="ip-work ip-card"><p class="ip-hint ip-empty">Запросов нет — создайте первый.</p></section>';
    return { cls: 'ip-peoplesec ip-cadsec', html: cadListHTML() + card };
  }

  // --- уведомления (ТЗ рабочего дня осмотрщика, раздел 8) -------------------
  //
  // Слева — отборы по видам с числом; справа — лента по дням, новые сверху;
  // непрочитанное — жирным с точкой. Щелчок — к причине: отчёты дня,
  // назначение, объект очереди, профиль; уведомление помечается прочитанным.
  let notes = [];
  const readOf = () => {
    const me = session.state.person || '';
    if (!view.notesReadBy || typeof view.notesReadBy !== 'object') view.notesReadBy = {};
    // Перенос прежних общих отметок — один раз, тому, кто вошёл первым.
    if (view.notesRead && view.notesRead.length && !view.notesReadBy[me]) { view.notesReadBy[me] = view.notesRead; view.notesRead = []; }
    return view.notesReadBy[me] || [];
  };
  const readSet = () => new Set(readOf());
  let moveRefusing = '';   // запрос переноса, по которому вводят причину отказа
  let dqRefusing = '';     // запрос ЦОД «Запросить документы», по которому вводят причину отказа
  // «Сегодня» регионала (решение пользователя 05.11.2026 по разбору 12.10: «Сегодня» — один экран
  // утреннего обхода: горящие, просроченные, отсутствия, уведомления). Каждая строка ведёт туда,
  // где с ней работают; пустой блок говорит, что всё в порядке.
  // «Дела на сегодня» и «Журнал событий» (пользователь 07.12.2026: «упрощению и объединению экрана сегодня и
  // уведомлений. они во многом друг друга сейчас дублируют»; решение — «Дела и журнал»): в делах — только то, что
  // ждёт регионала, каждое уходит само, когда сделано; события — в журнале с пометкой «новое». Колокольчика нет.
  const meName = () => session.state.person || '';
  const doneOf = () => ((view.todayDoneBy && view.todayDoneBy[meName()]) || []);
  const LONG_DAYS = 30;   // «Осмотр не состоялся», «Сдан неполным», «Передан осмотрщик» висят до «Разобрано», но не дольше месяца
  function todayLists() {
    const mine = myPeople();
    const ofMine = (name) => personInSlice(name, mine);
    const objOf = (typeId, ocId) => all.get(typeId + '|' + ocId);
    const active = people.filter((p) => !p.fired && ofMine(p.name));
    const inSl = (n) => noteInSlice(n, mine);
    const kind = (k) => notes.filter((n) => n.kind === k && inSl(n));
    const done = new Set(doneOf());
    const long = notifications(all, people, LONG_DAYS).filter((n) => ['failed', 'handed', 'transferred'].includes(n.kind) && inSl(n) && !done.has(n.id));
    const q0 = queueBase(all).filter(objInSlice);
    return {
      mine, ofMine, objOf, active,
      // Досрочно направленные ЦОД и ещё не назначенные (аудит 24.11.2026); новые сверху.
      earlyQ: q0.filter((s) => s.early && s.cov.state === 'none').sort((x, y) => String(y.sentAt || '').localeCompare(String(x.sentAt || ''))),
      fired: kind('fired'), overdue: kind('overdue'), stalled: kind('stalled'), missed: kind('missed'), absence: kind('absence'),
      noMorning: kind('noMorning').filter((n) => n.date === todayD), noEvening: kind('noEvening'), poa: kind('poa'),
      retake: kind('retake'), cadGot: kind('cadGot'),
      failed: long.filter((n) => n.kind === 'failed'),
      handed: long.filter((n) => n.kind === 'handed' && / — неполный/.test(n.text)),
      transferred: long.filter((n) => n.kind === 'transferred'),
      away: active.map((p) => ({ p, ab: absenceOn(p.name, todayD), n: allAssignments().filter((a) => a.person === p.name && isLive(a) && a.plannedAt === todayD).length })).filter((x) => x.ab),
      trips: active.map((p) => ({ p, r: dayReport(p.name, todayD) })).filter((x) => x.r.trips),
      moves: moveRequests().filter((a) => ofMine(a.person) && objInSlice(objOf(a.typeId, a.ocId))),
      // Решённые сегодня — историей под ожидающими, с «Отменить» (ответ пользователя 08.12.2026); в число дел не входят.
      movesDone: movesDecidedOn(todayD).filter((a) => ofMine(a.person) && objInSlice(objOf(a.typeId, a.ocId)))
        .sort((x, y) => String(y.moveDecided.decidedAt).localeCompare(String(x.moveDecided.decidedAt))),
      dqs: docRequestsToReview().filter((r) => objInSlice(objOf(r.typeId, r.ocId)) || !objOf(r.typeId, r.ocId)),
    };
  }
  // Число дел — на вкладке: всё, кроме обзора «Выезжают сегодня»; отсутствующие — только с выездами на сегодня.
  const todayCount = (L) => ['earlyQ', 'overdue', 'stalled', 'missed', 'absence', 'noMorning', 'noEvening', 'poa', 'retake', 'cadGot',
    'failed', 'handed', 'transferred', 'moves', 'dqs'].reduce((n, k) => n + L[k].length, 0) + L.away.filter((x) => x.n).length;
  let todayOpen = '';        // «Дела на сегодня»: открытый для разбора запрос ЦОД или перенос
  let journalSince = '';     // «Журнал событий»: граница «новое» — прошлый заход
  let journalEnter = null;   // когда открыт текущий заход в журнал; при уходе становится границей «новое»
  function todaySection() {
    const L = todayLists();
    const { ofMine, objOf, earlyQ, away, trips, moves, dqs, noMorning } = L;
    // Подпись покрытия (аудит 24.11.2026: проверялось несуществующее состояние «part» — всегда «не назначен»).
    // Запросы переноса — ответ прямо здесь (решение 06.11.2026: «Регионал должен подтвердить перенос»).
    const moveLi = (a) => `<li class="ip-today-move"><span class="ip-today-a">${esc((all.get(a.typeId + '|' + a.ocId) || {}).title || '—')}</span>
      <span class="ip-today-s">${esc(a.person)} · ${esc(a.moveReq.from ? fmtDate(a.moveReq.from) : 'без даты')} → <b>${esc(fmtDate(a.moveReq.date))}</b> · ${esc(a.moveReq.reason)}${a.moveReq.note ? ` — ${esc(a.moveReq.note)}` : ''}</span>
      <span class="ip-today-acts"><button type="button" class="btn btn-primary btn-sm" data-ip-move-ok="${esc(a.id)}">Разрешить</button>
      <button type="button" class="btn btn-ghost btn-sm" data-ip-move-no="${esc(a.id)}" aria-expanded="${moveRefusing === a.id}">Отклонить</button></span>
      ${moveRefusing === a.id ? `<span class="ip-today-why"><label for="ip-mv-why-${esc(a.id)}">Причина отказа</label>
        <input class="input" id="ip-mv-why-${esc(a.id)}" data-ip-move-why="${esc(a.id)}" autocomplete="off" placeholder="Например: объект в плане недели, перенос невозможен">
        <span class="ip-err" data-ip-move-err role="alert"></span>
        <span class="ip-today-acts"><button type="button" class="btn btn-danger btn-sm" data-ip-move-refuse="${esc(a.id)}">Отклонить перенос</button>
        <button type="button" class="btn btn-ghost btn-sm" data-ip-move-cancel>Отмена</button></span></span>` : ''}</li>`;
    // Решённая сегодня просьба: что просили, решение, кто и когда; «Отменить» — пока выезд не начат.
    const moveDoneLi = (a) => { const d = a.moveDecided; return `<li class="ip-today-move ip-today-mvd" data-ip-move-done="${esc(a.id)}"><span class="ip-today-a">${esc((all.get(a.typeId + '|' + a.ocId) || {}).title || '—')}</span>
      <span class="ip-today-s">${esc(a.person)} · ${esc(d.from ? fmtDate(d.from) : 'без даты')} → ${esc(fmtDate(d.date))} · ${esc(d.reason)}${d.note ? ` — ${esc(d.note)}` : ''}</span>
      <span class="ip-today-s"><b class="ip-mvd-${d.ok ? 'ok' : 'no'}">${d.ok ? 'Разрешён' : 'Отклонён'}</b>${d.ok ? '' : ` · ${esc(d.why || 'без причины')}`} · ${esc(d.decidedBy || '—')} · ${esc(String(d.decidedAt).slice(11, 16))}</span>
      ${canUndoMove(a, todayD) ? `<span class="ip-today-acts"><button type="button" class="btn btn-ghost btn-sm" data-ip-move-undo="${esc(a.id)}">Отменить</button></span>` : ''}</li>`; };
    // Запросы ЦОД «Запросить документы» — проверка регионалом (пользователь 23.11.2026: «Регионал может и править и
    // менять и отклонять список»): строки правятся на месте, «Подтвердить» отправляет запрос на осмотр.
    // Каждый документ — блоком с подписями всех полей (пользователь 26.11.2026: «глянь формат документа. Надо все поля
    // видеть. И крестики уехали»); из запроса — в карточку объекта и к назначению («Нужно уметь перейти в карточку»).
    // «К назначению» — только у объекта, который стоит в очереди (иначе экран снимал отборы и открывал другой объект).
    const inQueueKeys = new Set(queueBase(all).map((x) => x.typeId + '|' + x.id));
    const dqField = (k, label, v) => `<label class="field ip-dq-f ip-dq-f-${k}"><span>${label}</span>
        <input class="input" data-ip-dq-k="${k}" value="${esc(v || '')}" autocomplete="off" ${k === 'date' ? 'type="date"' : ''}></label>`;
    // Компактно (03.12.2026 «Надо оформление доработать… приходится прокручивать»): «Подтвердить» и «Отклонить» — в шапке
    // запроса; документы — таблицей, строка на документ, подписи столбцов — над первой строкой; все поля на виду.
    const dqLi = (r) => `<li class="ip-today-dq" data-ip-dq="${esc(r.id)}">
      <div class="ip-dq-head"><div class="ip-dq-what">
        <span class="ip-today-a">ЦОД просит получить на месте — ${r.rows.length} ${r.rows.length === 1 ? 'документ' : r.rows.length < 5 ? 'документа' : 'документов'}</span>
        <span class="ip-today-s">Запрос № ${esc(String(r.no))} · ${esc((objOf(r.typeId, r.ocId) || {}).title || r.title || '—')}</span>
        <span class="ip-today-s">${esc(r.by || '—')} · ${esc(fmtDate(String(r.at).slice(0, 10)))}</span></div>
        <span class="ip-today-acts"><button type="button" class="btn btn-primary btn-sm" data-ip-dq-ok>Подтвердить</button>
          <button type="button" class="btn btn-ghost btn-sm" data-ip-dq-no aria-expanded="${dqRefusing === r.id}">Отклонить</button></span></div>
      ${dqRefusing === r.id ? `<span class="ip-today-why"><label for="ip-dq-why-${esc(r.id)}">Причина отказа</label>
        <input class="input" id="ip-dq-why-${esc(r.id)}" data-ip-dq-why autocomplete="off" placeholder="Например: документ уже есть в учреждении">
        <span class="ip-err" data-ip-dq-err role="alert"></span>
        <span class="ip-today-acts"><button type="button" class="btn btn-danger btn-sm" data-ip-dq-refuse>Отклонить запрос</button>
        <button type="button" class="btn btn-ghost btn-sm" data-ip-dq-cancel>Отмена</button></span></span>` : ''}
      ${r.note ? `<span class="ip-dq-note">${esc(r.note)}</span>` : ''}
      <span class="ip-dq-rows">${r.rows.map((x, i) => `<span class="ip-dq-row" data-ip-dq-row="${i}">
        <b class="ip-dq-i" aria-label="Документ ${i + 1}">${i + 1}</b>
        ${dqField('type', 'Вид документа', x.type)}${dqField('no', '№', x.no)}${dqField('date', 'Дата', x.date)}
        ${dqField('issuer', 'Кем выдан', x.issuer)}${dqField('note', 'Примечание', x.note)}
        <button type="button" class="isearch-clear ip-dq-x" data-ip-dq-del="${i}" aria-label="Убрать документ ${esc(x.type)}" title="Убрать">×</button>
        ${x.kind === 'page' ? `<span class="ip-dq-rh">страницы: ${esc(docReqPagesOf(x).map((p) => p.label).join(', ') || 'не отмечены')}</span>` : ''}
        ${x.party ? `<span class="ip-dq-rh" title="${esc(docReqRowLabel(x))}">участник: ${esc(x.party.name || '—')}</span>` : ''}</span>`).join('')}</span>
      <span class="ip-dq-links"><button type="button" class="btn btn-ghost btn-sm" data-ip-dq-add>+ документ</button>
        <a class="btn btn-ghost btn-sm" href="${esc(build({ typeId: r.typeId, ocId: r.ocId }))}">Карточка объекта</a>
        ${inQueueKeys.has(r.typeId + '|' + r.ocId) ? `<button type="button" class="btn btn-ghost btn-sm" data-ip-today-q="${esc(r.typeId + '|' + r.ocId)}">К назначению</button>` : ''}</span></li>`;
    const li = (attr, a, b, c = '') => `<li><button type="button" class="ip-today-row" ${attr}><span class="ip-today-a">${esc(a)}</span><span class="ip-today-s">${esc(b)}</span>${c ? `<span class="ip-today-c">${c}</span>` : ''}</button></li>`;
    // «Сегодня» — разделами, а не карточками (пользователь 26.11.2026: «Уходи от карточек! Нужны нормальные разделы!»;
    // «Оно все поломается если будет 100500 граф в каждом блоке»): слева — разделы четырёх групп с числами (наверху
    // все четыре: требует действия, сроки, люди сегодня, уведомления), справа — список выбранного порциями, как в
    // «Журнале»; запросы ЦОД и переносы — с формой в строке.
    // Отметки отчётов дня: У — утренний, В — вечерний.
    const fx = (rep, miss, letter, what) => `<i class="ip-fx ${rep ? 'ok' : miss ? 'no' : 'wait'}" title="${esc(`${what}: ${rep ? 'сдан' : miss ? 'не сдан' : 'ещё не сдан'}`)}">${letter}</i>`;
    const noteRow = (n) => li(`data-ip-note="${esc(n.id)}"`, n.person || 'объект', n.text, n.date === todayD ? 'сегодня' : fmtDate(n.date));
    // Разобранное дело уходит (ответ пользователя 07.12.2026: «Надо уведомить и повесить в дела. Регионал потом сам разберет»).
    const doneRow = (n) => noteRow(n).replace(/^<li>/, '<li class="ip-today-dn">')
      .replace(/<\/li>$/, `<button type="button" class="btn btn-ghost btn-sm ip-today-done" data-ip-today-done="${esc(n.id)}" title="Убрать из дел; событие останется в журнале">Разобрано</button></li>`);
    // hist — решённое (история под списком, в число не входит): раздел с одной историей тоже открывается.
    const sec = (key, group, title, list, row, empty, text, hist = []) => ({ key, group, title, list, row, empty, text, hist });
    const has = (x) => x.list.length || x.hist.length;
    const objTitle = (x) => (objOf(x.typeId, x.ocId) || {}).title || x.title || '—';
    // В «Обзоре дня» первый запрос ЦОД или перенос раскрыт формой сразу (autoOpen), остальные — строкой.
    let autoOpen = '';
    const dqRow = (r) => ((todayOpen || autoOpen) === r.id ? dqLi(r) : li(`data-ip-today-open="${esc(r.id)}"`, `Запрос № ${r.no} · ${objTitle(r)}`,
      `ЦОД: ${r.by || '—'} · ${fmtDate(String(r.at).slice(0, 10))} · документов ${r.rows.length}`, 'разобрать'));
    const mvRow = (a) => ((todayOpen || autoOpen) === a.id ? moveLi(a) : li(`data-ip-today-open="${esc(a.id)}"`, objTitle(a),
      `${a.person} · ${a.moveReq.from ? fmtDate(a.moveReq.from) : 'без даты'} → ${fmtDate(a.moveReq.date)} · ${a.moveReq.reason}`, 'ответить'));
    // Поиск по разделу: адрес, ЕНИ, учреждение, ФИО, текст.
    const sText = (s0) => [s0.title, s0.eniAll || s0.eni, s0.institution, s0.typeLabel].join(' ');
    const nText = (n) => [n.person, n.text].join(' ');
    // Названия — целой фразой, понятной без контекста (пользователь 07.12.2026: «У человека НЕТ твоего контекста. мы не
    // можем по 1 краткому, вырванному из кода слову понять что это»).
    const G_ACT = 'Ждут вашего решения';
    const G_DUE = 'Сроки и выезды';
    const G_PPL = 'Осмотрщики сегодня';
    const SECS = [
      // Назначения уволенного после даты увольнения — первым: их надо переназначить или снять (пользователь 07.12.2026).
      sec('fired', G_ACT, 'Назначения уволенных — переназначить или снять', L.fired, noteRow, 'Назначений у уволенных нет.', nText),
      sec('dq', G_ACT, 'ЦОД просит получить документы на месте', dqs, dqRow, 'Запросов ЦОД на проверке нет.', (r) => [objTitle(r), r.by, r.no, ...r.rows.map((x) => x.type)].join(' ')),
      sec('mv', G_ACT, 'Осмотрщики просят перенести выезд', moves, mvRow, 'Запросов переноса нет.', (a) => [objTitle(a), a.person, (a.moveReq || a.moveDecided).reason].join(' '), L.movesDone),
      sec('early', G_ACT, 'Досрочно направлены ЦОД — осмотрщик не назначен', earlyQ, (s) => li(`data-ip-today-q="${esc(s.typeId + '|' + s.id)}"`, s.title,
        [s.typeLabel, s.sentAt ? `направлен ${fmtDate(s.sentAt)}` : ''].filter(Boolean).join(' · ')), 'Досрочно направленных без назначения нет.', sText),
      sec('failed', G_ACT, 'Осмотр не состоялся', L.failed, doneRow, 'Несостоявшихся осмотров нет.', nText),
      sec('handed', G_ACT, 'Осмотр сдан неполным', L.handed, doneRow, 'Неполных сдач нет.', nText),
      sec('transferred', G_ACT, 'Вам передан осмотрщик', L.transferred, doneRow, 'Переданных осмотрщиков нет.', nText),
      sec('cadGot', G_ACT, 'Пришёл ответ Кадастра', L.cadGot, noteRow, 'Неразобранных ответов Кадастра нет.', nText),
      sec('retake', G_ACT, 'Скан вернули на пересъёмку', L.retake, noteRow, 'Сканов на пересъёмке нет.', nText),
      // Раздела «Срок осмотра — в ближайшие 3 дня» нет (пользователь 07.12.2026: «Регионал не ставит сам себе срок...
      // При назначении есть 2 срока. Плановая дата осмотра и крайний для осмотра (НЕ ДЛЯ НАЗНАЧЕНИЯ) срок… блок
      // непонятно откуда. Убираем»): он собирался из сроков объектов очереди, до назначения.
      sec('overdue', G_DUE, 'Срок осмотра прошёл', L.overdue, noteRow, 'Назначений с прошедшим крайним сроком нет.', nText),
      sec('missed', G_DUE, 'Выезд был в плане — осмотр не начат', L.missed, noteRow, 'Пропущенных выездов нет.', nText),
      sec('stalled', G_DUE, 'Назначено давно — осмотр не идёт', L.stalled, noteRow, 'Таких назначений нет.', nText),
      sec('absence', G_DUE, 'Выезд назначен на день отсутствия', L.absence, noteRow, 'Выездов на дни отсутствия нет.', nText),
      sec('trips', G_PPL, 'Выезжают сегодня', trips, ({ p, r }) => li(`data-ip-today-day="${esc(p.name)}"`, p.name, `${r.trips} ${r.trips === 1 ? 'выезд' : r.trips < 5 ? 'выезда' : 'выездов'}`,
        `<span class="ip-fxs">${fx(r.morning, r.missingMorning, 'У', 'Утренний отчёт')}${fx(r.evening, r.missingEvening, 'В', 'Вечерний отчёт')}</span>`), 'На сегодня выездов не назначено.', (x) => x.p.name),
      sec('noMorning', G_PPL, 'Не сдан утренний отчёт', noMorning, noteRow, 'Утренние отчёты сданы.', nText),
      sec('noEvening', G_PPL, 'Не сдан вечерний отчёт', L.noEvening, noteRow, 'Вечерние отчёты сданы.', nText),
      sec('away', G_PPL, 'Отсутствуют сегодня', away, ({ p, ab, n }) => li(`data-ip-today-p="${esc(p.name)}"`, p.name, absenceLabel(ab.kind) + (ab.to && ab.to !== todayD ? ` до ${fmtDate(ab.to)}` : ''),
        n ? `<b class="ip-late">выездов на сегодня ${n} — переназначить</b>` : ''), 'Все осмотрщики на месте.', (x) => x.p.name),
      sec('poa', G_PPL, 'Доверенность истекает', L.poa, noteRow, 'Доверенностей на исходе нет.', nText),
    ];
    // Сводка разрезами, затем список (пользователь 26.11.2026: «Цель — не утопить в данных, а показать сводку, если
    // уже человек клацает по сводке, тогда уже детализацию… А оттуда уже к решению задачи»): у раздела — разрезы по
    // осмотрщикам, областям, дням с числом и полоской доли; строка разреза открывает узкий список именно этих записей,
    // по дням; строка списка ведёт к решению (форма запроса или переноса, назначение, осмотрщик).
    const regionByKey = (k) => { const s0 = k && all.get(k); return (s0 && regionOf(s0)) || 'без области'; };
    const dayOf2 = (iso) => (iso ? String(iso).slice(0, 10) : '');
    const dayWord = (iso) => (!iso ? 'без даты' : iso === todayD ? 'сегодня' : iso === shiftD(todayD, -1) ? 'вчера' : fmtDate(iso));
    const D_PERSON = ['person', 'По осмотрщикам'];
    const D_REGION = ['region', 'По областям'];
    const D_DAY = ['day', 'По дням'];
    const D_INST = ['inst', 'По учреждениям'];
    const DIM_ONE = { person: 'Осмотрщик', region: 'Область', day: 'День', inst: 'Учреждение', rep: 'Утренний отчёт', eve: 'Вечерний отчёт', kind: 'Вид отсутствия' };
    const DIM_ALL = { person: 'Все осмотрщики', region: 'Все области', day: 'Все дни', inst: 'Все учреждения', rep: 'Утренний: все', eve: 'Вечерний: все', kind: 'Все виды' };
    const repWord = (rep, miss, what) => (rep ? `${what} сдан` : miss ? `${what} не сдан` : `${what} ещё не сдан`);
    const noteF = { person: (n) => n.person || 'без осмотрщика', region: (n) => regionByKey(n.obj), day: (n) => n.date };
    const objF = (dayFn) => ({ region: (s0) => regionOf(s0) || 'без области', inst: (s0) => s0.institution || 'без учреждения', day: dayFn });
    const FACETS = {
      dq: { dims: [D_REGION, D_DAY], f: { region: (r) => regionByKey(r.typeId + '|' + r.ocId), day: (r) => dayOf2(r.at) } },
      mv: { dims: [D_PERSON, D_REGION, D_DAY], f: { person: (a) => a.person, region: (a) => regionByKey(a.typeId + '|' + a.ocId), day: (a) => a.moveReq.date } },
      early: { dims: [D_REGION, D_INST, D_DAY], f: objF((s0) => dayOf2(s0.sentAt)) },
      // Люди: выезжающие — по отчётам дня, отсутствующие — по виду (03.12.2026 «Есть список — нужен поиск и фильтрация»).
      trips: { dims: [['rep', 'Утренний отчёт'], ['eve', 'Вечерний отчёт']], f: { rep: ({ r }) => repWord(r.morning, r.missingMorning, 'утренний'), eve: ({ r }) => repWord(r.evening, r.missingEvening, 'вечерний') } },
      away: { dims: [['kind', 'По видам']], f: { kind: ({ ab }) => absenceLabel(ab.kind) } },
    };
    const facetsOf = (x) => FACETS[x.key] || { dims: [D_PERSON, D_REGION, D_DAY], f: noteF };
    // Открыт выбранный раздел; не выбран или пуст — первый непустой (сверху — то, что требует действия).
    const cur = SECS.find((x) => x.key === view.todaySec && has(x)) || SECS.find((x) => x.list.length) || SECS[0];
    const fc = facetsOf(cur);
    const groups = [...new Set(SECS.map((x) => x.group))];
    const urgent = new Set([G_ACT, G_DUE]);
    // «Обзор дня» (ответ пользователя 03.12.2026: «Сегодня выглядит сейчас очень слабо» — вариант «Обзор дня»): раздел
    // не выбран или опустел — обзор: плитки групп, «Требует действия» с формами на месте, «Люди сегодня».
    const overview = !SECS.some((x) => x.key === view.todaySec && has(x));
    const aside = `<aside class="ip-people" aria-label="Разделы дел">
      <ul class="ip-people-list ip-note-kinds ip-today-secs">
        <li class="ip-person ip-today-ov ${overview ? 'on' : ''}"><button class="ip-person-main" data-ip-today-sec="" aria-current="${overview}"><span class="ip-person-name">Все дела</span></button></li>
        ${groups.map((g) => { const tot = SECS.filter((x) => x.group === g).reduce((s0, x) => s0 + x.list.length, 0); return `<li class="ip-today-zone" role="presentation">
          <div class="ip-today-g">${esc(g)} <b>${tot}</b></div><ul class="ip-today-zl">
          ${SECS.filter((x) => x.group === g).map((x) => `<li class="ip-person ${!overview && x === cur ? 'on' : ''}"><button class="ip-person-main" data-ip-today-sec="${x.key}" ${has(x) ? '' : 'disabled'} aria-current="${!overview && x === cur}">
            <span class="ip-person-name">${esc(x.title)}</span><span class="ip-person-load"><span><b class="${x.list.length ? '' : 'is-zero'}">${x.list.length}</b></span></span></button></li>`).join('')}</ul></li>`; }).join('')}
      </ul>
    </aside>`;
    // Фильтры списка (03.12.2026 «везде добавь возможность фильтрации. Есть список — нужен поиск и фильтрация»): по
    // признакам раздела, сочетаются; строка сводки ставит тот же фильтр.
    const fl = view.todayF && view.todayF.sec === cur.key ? Object.entries(view.todayF.f).filter(([d]) => fc.f[d]) : [];
    const pick = cur.list.filter((x) => fl.every(([d, v]) => String(fc.f[d](x) || '') === v));
    // Сводки полосами нет (пользователь 07.12.2026: «как будто лучше спрятать в фильтры. Графики не очень удобны»):
    // раздел — сразу список, разрезы (осмотрщик, область, день, учреждение) — фильтрами над ним с числом записей.
    // Значения фильтра — из записей раздела, с числом записей; фильтры есть у любого списка от двух строк.
    const fv = (x) => (x ? String(x) : '');
    const selects = fc.dims.map(([dim]) => {
      const cnt = new Map();
      cur.list.forEach((x) => { const v = fv(fc.f[dim](x)); cnt.set(v, (cnt.get(v) || 0) + 1); });
      const vals = [...cnt.keys()].sort((a, b) => (dim === 'day' ? b.localeCompare(a) : a.localeCompare(b, 'ru')));
      const curV = (fl.find(([d]) => d === dim) || [])[1];
      if (cur.list.length < 2 && curV === undefined) return '';
      return `<select class="select ip-filter ${curV !== undefined ? 'on' : ''}" data-ip-today-f="${dim}" aria-label="${esc(DIM_ONE[dim])}"><option value="">${esc(DIM_ALL[dim])}</option>
        ${vals.map((v) => `<option value="${esc(v)}" ${v === curV ? 'selected' : ''}>${esc(dim === 'day' ? dayWord(v) : v || '—')} · ${cnt.get(v)}</option>`).join('')}</select>`;
    }).join('');
    const PH = { trips: 'ФИО осмотрщика', away: 'ФИО осмотрщика' }[cur.key] || 'Адрес, ЕНИ, учреждение, ФИО, текст';
    const tools = has(cur) ? `<div class="itoolbar ip-toolbar ip-today-q">${search(PH)}${selects}</div>` : '';
    const q = (view.q || '').trim().toLowerCase();
    const found = q ? pick.filter((x) => String(cur.text(x) || '').toLowerCase().includes(q)) : pick;
    const page = found.slice(0, Math.max(view.shown, STEP));
    // Список — по дням (у разделов с датой), строки в две строчки.
    const dayFn = fc.f.day;
    const listHTML = !found.length ? `<p class="ip-hint ip-empty">${esc(q ? 'Под поиск ничего не нашлось.' : cur.empty)}</p>`
      : dayFn && !fl.some(([d]) => d === 'day')
        ? [...new Set(page.map((x) => dayOf2(dayFn(x))))].map((d) => `<section class="ip-note-day"><h3>${esc(dayWord(d))}</h3>
            <ul class="ip-today-list">${page.filter((x) => dayOf2(dayFn(x)) === d).map(cur.row).join('')}</ul></section>`).join('')
        : `<ul class="ip-today-list">${page.map(cur.row).join('')}</ul>`;
    const histFound = q ? cur.hist.filter((x) => String(cur.text(x) || '').toLowerCase().includes(q)) : cur.hist;
    const histHTML = histFound.length ? `<section class="ip-note-day ip-today-hist"><h3>Решено сегодня · ${histFound.length}</h3>
        <ul class="ip-today-list">${histFound.map(moveDoneLi).join('')}</ul></section>` : '';
    const wd = WDL[new Date(todayD + 'T00:00:00').getDay()];
    const sub = `Сегодня, ${esc(wd)}, ${esc(fmtDate(todayD))}${[view.peopleMode === 'mine' ? 'мои осмотрщики' : '', view.region ? zoneLabel(view.region) : '', view.inst ? `учреждение «${view.inst}»` : ''].filter(Boolean).map((x) => ' · ' + esc(x)).join('')}`;
    if (overview) {
      const secOf = (k) => SECS.find((x) => x.key === k);
      // Сводка — одной панелью, четыре группы рядом; высота — по содержимому (03.12.2026: «Разделяем на удобные разделы
      // БЕЗ кучи пустого места!», «Подчеркивания не используем»).
      const tiles = groups.map((g) => {
        const xs = SECS.filter((x) => x.group === g);
        const tot = xs.reduce((s0, x) => s0 + x.list.length, 0);
        const on = xs.filter((x) => x.list.length);
        return `<section class="ip-tov-tile" aria-label="${esc(g)}"><h3><span>${esc(g)}</span><b>${tot}</b></h3>
          ${on.length ? `<ul>${on.map((x) => `<li><button type="button" class="ip-tov-sec" data-ip-today-sec="${x.key}"><span>${esc(x.title)}</span>
            <b class="${urgent.has(g) ? 'ip-today-hot' : ''}">${x.list.length}</b></button></li>`).join('')}</ul>` : '<p class="ip-hint">Нет</p>'}</section>`;
      }).join('');
      // Первым раскрыт запрос ЦОД, иначе — перенос.
      autoOpen = todayOpen ? '' : ((dqs[0] || moves[0] || {}).id || '');
      const ACT_N = 3;
      // Раздел — своя панель по содержимому: заголовок с числом, до трёх строк, «все N».
      const box = (key, title, n, body, all = n > ACT_N) => `<section class="ip-tov-box" aria-label="${esc(title)}">
          <h3>${esc(title)} <b class="ip-tov-n">${n}</b>${all ? `<button type="button" class="btn btn-ghost btn-sm" data-ip-today-sec="${key}">все ${n}</button>` : ''}</h3>${body}</section>`;
      const actBox = (x) => box(x.key, x.title, x.list.length, `<ul class="ip-today-list">${x.list.slice(0, ACT_N).map(x.row).join('')}</ul>`);
      const left = ['dq', 'mv'].map(secOf).filter((x) => x.list.length).map(actBox).join('');
      // Люди сегодня: выезжающие с отметками отчётов (У — утренний, В — вечерний) и отсутствующие с выездами на сегодня.
      const P_N = 12;
      const awayN = away.filter((x) => x.n);
      const people0 = trips.slice(0, P_N).map(({ p, r }) => `<li><button type="button" class="ip-tov-p" data-ip-today-day="${esc(p.name)}">
          <span class="ip-tov-pn">${esc(p.name)}</span><span class="ip-muted">${r.trips} ${r.trips === 1 ? 'выезд' : r.trips < 5 ? 'выезда' : 'выездов'}</span>
          <span class="ip-fxs">${fx(r.morning, r.missingMorning, 'У', 'Утренний отчёт')}${fx(r.evening, r.missingEvening, 'В', 'Вечерний отчёт')}</span></button></li>`).join('')
        + awayN.map(({ p, ab, n }) => `<li><button type="button" class="ip-tov-p is-away" data-ip-today-p="${esc(p.name)}">
          <span class="ip-tov-pn">${esc(p.name)}</span><span class="ip-muted">${esc(absenceLabel(ab.kind))}</span><b class="ip-late">выездов ${n} — переназначить</b></button></li>`).join('');
      const right = (people0 ? box('trips', 'Выезжают сегодня', trips.length + awayN.length, `<ul class="ip-tov-people">${people0}</ul>`, trips.length > P_N) : '')
        + ['early'].map(secOf).filter((x) => x.list.length).map(actBox).join('');
      const cols = left && right ? `<div class="ip-tov-cols"><div class="ip-tov-col">${left}</div><div class="ip-tov-col">${right}</div></div>`
        : `<div class="ip-tov-col">${left || right || '<p class="ip-hint">Запросов ЦОД, переносов и выездов на сегодня нет.</p>'}</div>`;
      const card0 = `<section class="ip-work ip-card ip-today ip-tov" aria-label="Обзор дня">
        <header class="ip-card-head"><div class="ip-card-title"><h1>Дела на сегодня</h1><p class="ip-card-contacts">${sub}</p></div></header>
        <div class="ip-card-body ip-today-body">
          <div class="ip-tov-tiles">${tiles}</div>
          ${cols}
        </div></section>`;
      return { cls: 'ip-peoplesec ip-todaysec', html: aside + card0 };
    }
    const card = `<section class="ip-work ip-card ip-today" aria-label="Сегодня">
      <header class="ip-card-head">
        <div class="ip-card-title"><h1>${esc(cur.title)} <span class="ip-today-big">${cur.list.length}</span></h1><p class="ip-card-contacts">${sub}</p></div>
      </header>
      <div class="ip-card-body ip-today-body">
        ${tools}
        <div class="ip-today-detail">
          ${fl.length || q ? `<div class="ip-today-dh"><b>${fl.length ? fl.map(([d, v]) => esc(DIM_ONE[d]) + ': ' + esc(d === 'day' ? dayWord(v) : v || '—')).join(' · ') : 'Найдено'}</b> · ${found.length}
            ${fl.length ? '<button type="button" class="btn btn-ghost btn-sm" data-ip-today-slice="">Снять отбор</button>' : ''}</div>` : ''}
          ${listHTML}${found.length ? more(page.length, found.length) : ''}${histHTML}</div>
      </div>
    </section>`;
    return { cls: 'ip-peoplesec ip-todaysec', html: aside + card };
  }

  // Пробег дня по дорогам (OSRM/OSM) — дописывается в отчёт дня, когда сервис ответит.
  function fillOsmKm() {
    scope.$$('[data-ip-osm-km]').forEach((el) => {
      const [person, date] = el.dataset.ipOsmKm.split('|');
      const pts = dayPoints(person, date);
      if (!pts) { el.innerHTML = '<span class="ip-muted">нет дома или мест объектов — не посчитать</span>'; return; }
      osrmKm(pts).then((km) => {
        if (!el.isConnected) return;
        el.innerHTML = km === null ? '<span class="ip-muted">сервис маршрутов не ответил</span>'
          : `<b class="ip-num">${km.toLocaleString('ru-RU')} км</b> <span class="ip-muted">дом → объекты дня (${pts.length - 2}) → дом</span>`;
      });
    });
  }

  const markRead = (ids) => { const me = session.state.person || ''; view.notesReadBy = { ...view.notesReadBy, [me]: [...new Set([...ids, ...readOf()])].slice(0, 2000) }; };

  // --- адрес вида (разбор UI/UX, 12.10.2026) ---------------------------------
  //
  // Раздел, вкладка, осмотрщик и запрос кадастра — в адресе страницы:
  // «Назад» и «Вперёд» браузера шагают по видам, ссылкой можно поделиться.
  // Переход пользователя — новая запись истории (pushState: hashchange не
  // возникает и экран не перерисовывается второй раз). Практика: Microsoft
  // patterns & practices «Navigation», Sencha «Routing, Deep Linking, and the
  // Back Button» — состояние вида в адресе, адрес — источник правды.
  // «День осмотрщика» справа: план месяца на день и причина нерабочего дня.
  function pdayOf(name, day) {
    const plan = planOf(name, day);
    const w = workdayOf(name, day);
    return { kind: 'pday', name, date: day, plan: plan ? [areaName(plan.region), plan.district].filter(Boolean).join(', ') : '', off: w.ok ? '' : w.reason };
  }
  function urlOf() {
    const q = [['s', view.section]];
    if (view.peopleMode === 'mine') q.push(['m', 'mine']);
    if (view.region) q.push(['r', view.region]);
    if (view.inst) q.push(['i', view.inst]);
    if (view.section === 'people') {
      if (view.person) q.push(['p', view.person], ['t', view.personTab]);
      else q.push(['t', view.allTab]);
      // «Табель»: месяц (не текущий) и выбранный день — в адресе: «Назад» из «Маршрута дня» возвращает к тому же дню.
      if (!view.person && view.allTab === 'tabel') {
        if (view.tabelYm) q.push(['tm', view.tabelYm]);
        const top = detail[detail.length - 1];
        if (top && top.kind === 'pday') q.push(['d', top.name + '|' + top.date]);
      }
    }
    if (view.section === 'assign') q.push(['t', view.tab]);
    // Порядок «По осмотрщику» и выбранный осмотрщик — в адресе: «Назад» возвращает к выбору, ссылка открывает его.
    if (byPerson()) { q.push(['qm', 'person']); if (view.assignPerson) q.push(['qp', view.assignPerson]); }
    if (view.section === 'assign' && view.tab === 'assigned' && view.aPerson) q.push(['ap', view.aPerson]);
    if (view.section === 'cadastre' && view.cadSel) q.push(['c', view.cadSel]);
    return '#/inspections?' + q.map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  }
  function syncUrl() {
    const h = urlOf();
    if (location.hash !== h) history.pushState(null, '', h);
  }
  let routeDetail = [];   // правая панель из адреса (день «Табеля»), остальное — с чистой панелью
  function applyRoute(route) {
    const q = (route && route.query) || {};
    routeDetail = [];
    // Пункт «Регионалы» в меню — адрес без раздела: начальный вид (как при первом входе — «Планирование»,
    // «К назначению»), а не последний открытый (пользователь 26.11.2026: «нажимаю на регионалы — открывается
    // люди → маршруты»).
    if (!q.s) {
      if (view.tab !== 'queue') { view.qs = { ...view.qs, [view.tab]: view.q }; view.q = view.qs.queue || ''; }
      Object.assign(view, { section: 'assign', tab: 'queue', person: '', aPerson: '' });
      return true;
    }
    // Запросы в Кадастр спрятаны (kernel/inspections.js CAD_KADASTR_ON) — старая ссылка ведёт на «Дела на сегодня».
    view.section = q.s === 'cadastre' && !CAD_KADASTR_ON ? 'today' : q.s;
    view.peopleMode = q.m === 'mine' ? 'mine' : 'all';
    view.region = q.r || '';
    view.inst = q.i || '';
    // Прежние адреса «Загрузки» (s=people&t=load) и «Сводки» (t=summary) — в «Табель» у «Всех осмотрщиков».
    if (q.s === 'people' && !q.p && (q.t === 'load' || q.t === 'summary')) { view.section = 'people'; view.person = ''; view.allTab = 'tabel'; return true; }
    if (q.s === 'people') {
      view.person = q.p || '';
      if (q.t) { if (view.person) view.personTab = q.t; else view.allTab = q.t; }
      if (!view.person && q.t === 'tabel') {
        view.tabelYm = /^\d{4}-\d{2}$/.test(q.tm || '') ? q.tm : '';
        const [dn, dd] = String(q.d || '').split('|');
        if (dn && /^\d{4}-\d{2}-\d{2}$/.test(dd || '')) { routeDetail = [pdayOf(dn, dd)]; detail = routeDetail; }
      }
    }
    if (q.s === 'assign' && q.t) {
      if (q.t !== view.tab) { view.qs = { ...view.qs, [view.tab]: view.q }; view.q = view.qs[q.t] || ''; }
      view.tab = q.t;
      view.aPerson = q.ap || '';
      if (q.t === 'queue') {
        view.qMode = q.qm === 'person' ? 'person' : 'obj';
        if (view.qMode === 'person') view.assignPerson = q.qp || '';
      }
    }
    if (q.s === 'cadastre' && q.c) view.cadSel = q.c;
    return true;
  }

  // --- «Перейти» (Ctrl+K) -------------------------------------------------------
  //
  // Одно поле на весь раздел: экраны и действия, осмотрщики и их подразделы,
  // запросы кадастра, объекты по ЕНИ и адресу. Пустой запрос — частое
  // первым. Стрелки, Enter, Esc. Практика палитры команд (Chameleon «CMD+K
  // search», Hubtel «Command palette»): видимое поле, Ctrl+K, частое —
  // первым, переходы и действия вместе; здесь — выпадающим списком под полем,
  // без окна поверх страницы (правило «без модальных окон»).
  let jumpHi = 0;
  let jumpList = [];
  function nav(patch, cur = '') {
    if (patch.section && patch.section !== view.section) cadDraft = null;
    if (patch.tab && patch.tab !== view.tab) { view.qs = { ...view.qs, [view.tab]: view.q }; view.q = view.qs[patch.tab] || ''; }
    Object.assign(view, patch);
    detail = [];
    resetList();
    current = cur;
    if (cur && view.section === 'assign' && view.tab === 'queue') focusQueued(cur);
    render();
  }
  // Строка поиска «Перейти» для объекта: каждый его ЕНИ целиком — с тире и
  // одними цифрами. У объекта с несколькими ЕНИ сводка хранит их свёрнутыми
  // («1-03-07-0040-(1021, 1112, 1113)»), и полный набранный ЕНИ в ней не
  // встречался: назначенный участок не находился (матрица путей, путь
  // jump-eni-back, 26.10.2026). Собирается раз на сводку — поиск идёт на
  // каждое нажатие по всем объектам.
  const hayCache = new WeakMap();
  function jumpHay(s) {
    let h = hayCache.get(s);
    if (h === undefined) {
      const codes = eniCodesOf(s.eniAll || s.eni);
      h = `${s.eniAll || s.eni} ${codes.join(' ')} ${codes.map(fmtEni).join(' ')} ${s.title} ${s.institution}`.toLowerCase();
      hayCache.set(s, h);
    }
    return h;
  }
  function jumpItems(q) {
    const out = [];
    const add = (label, sub, go, kw = '') => out.push({ label, sub, go, kw: `${label} ${sub} ${kw}`.toLowerCase() });
    add('Таблица осмотрщиков', 'Осмотрщики · все', () => nav({ section: 'people', person: '', allTab: 'table' }), 'excel эксель список ответственное');
    add('Отчёты за день', 'Осмотрщики · все', () => nav({ section: 'people', person: '', allTab: 'reports' }), 'вчера утренний вечерний пробег бензин бухгалтерия выгрузка');
    add('Дела на сегодня', 'что ждёт решения: запросы, переносы, сроки, отчёты', () => nav({ section: 'today' }), 'сегодня утро обход горит уведомления');
    add('Журнал событий', 'что произошло: сдачи, переносы, несостоявшиеся осмотры', () => nav({ section: 'history' }), 'уведомления пропуск события история');
    add('К назначению', 'Назначения · очередь', () => nav({ section: 'assign', tab: 'queue' }), 'очередь назначить');
    add('Назначено', 'Назначения · действующие', () => nav({ section: 'assign', tab: 'assigned' }), 'переназначить снять');
    if (CAD_KADASTR_ON) {
      add('Кадастр', 'запросы документов', () => nav({ section: 'cadastre' }), 'документы на месте');
      add('Новый запрос в кадастр', 'Кадастр', () => { nav({ section: 'cadastre' }); scope.$('[data-ip-cad-new]').click(); }, 'создать');
    }
    add('Итоги за период', 'Осмотрщики · все', () => nav({ section: 'people', person: '', allTab: 'totals' }), 'отчёт по сотрудникам xlsx');
    add('Нормы осмотра', 'Осмотрщики · все', () => nav({ section: 'people', person: '', allTab: 'norms' }), 'коэффициенты время');
    add('Свои поля осмотрщиков', 'Осмотрщики · все', () => nav({ section: 'people', person: '', allTab: 'fields' }));
    add('Статистика', 'Осмотрщики · все', () => nav({ section: 'people', person: '', allTab: 'stats' }), 'графики');
    add('Журнал', 'события осмотров', () => nav({ section: 'history' }), 'история');
    people.forEach((p) => {
      add(p.name, 'осмотрщик · личная карточка', () => nav({ section: 'people', person: p.name, personTab: 'profile' }), (p.regions || []).join(' '));
      PERSON_TABS.forEach(([k, l]) => { if (k !== 'profile') add(`${p.name} · ${l}`, 'карточка осмотрщика', () => nav({ section: 'people', person: p.name, personTab: k })); });
    });
    if (CAD_KADASTR_ON) allCadRequests().forEach((r) => add(`${cadKindLabel(r.kind)} № ${r.no}`, r.person, () => nav({ section: 'cadastre', cadSel: r.id })));
    const words = q.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let list = words.length ? out.filter((x) => words.every((w) => x.kw.includes(w))) : out.slice(0, 8);
    // Объекты — по ЕНИ и адресу, от двух знаков: к назначению, к действующему
    // назначению или к карточке.
    let found = 0;
    if (q.trim().length >= 2) {
      const live = allAssignments().filter((a) => a.state === 'assigned' || a.state === 'progress');
      const inQueue = new Set(queueBase(all).map((s) => s.typeId + '|' + s.id));
      [...all.values()].filter((s) => words.every((w) => jumpHay(s).includes(w))).slice(0, 6).forEach((s) => {
        const k = s.typeId + '|' + s.id;
        const a = live.find((x) => x.typeId + '|' + x.ocId === k);
        found += 1;
        // Не в очереди и не назначен — ведёт в карточку; из статусов до «Направлен на осмотр» её можно направить
        // досрочно (ответ пользователя 24.11.2026: «ограничиться поиском ЕНИ в поиске сверху с переходом… на
        // карточку, откуда уже регионал может направить ее»).
        const canEarly = !a && !inQueue.has(k) && !s.flags?.earlySent && EARLY_FROM.includes(s.status) && earlyAllowedType(s.typeId);
        list.push({ label: s.title, sub: `${s.eniAll || s.eni || ''} · ${a ? `назначено: ${a.person}` : inQueue.has(k) ? 'к назначению' : s.status}${canEarly ? ' · можно направить досрочно' : ''}`,
          go: () => (a ? (revealAssigned(a.id), gotoAssign(a.id)) : inQueue.has(k) ? (() => { revealQueued(k); nav({ section: 'assign', tab: 'queue' }, k); })() : (location.hash = build({ typeId: s.typeId, ocId: s.id }))) });
      });
    }
    // Учреждения — отбор на всех разделах (поле «Учреждение» слито с поиском — пользователь 24.11.2026: «2 поиска не
    // имеют смысла»). Найденное учреждение — тоже «своё»: такой запрос не уходит во внешний геокодер.
    if (q.trim().length >= 2) {
      const names = [...new Set([...all.values()].map((s) => s.institution).filter(Boolean))];
      names.filter((n) => { const h = `${n} ${instCode(n) || ''}`.toLowerCase(); return words.every((w) => h.includes(w)); }).slice(0, 4).forEach((n) => {
        found += 1;
        list.push({ label: n, sub: view.inst === n ? 'учреждение · отобрано' : 'учреждение · отобрать на всех разделах', go: () => { view.inst = n; resetList(); render(); } });
      });
    }
    // Начало названия — выше вхождения в середину.
    if (words.length) list = list.map((x, i) => ({ x, i, w: x.label.toLowerCase().startsWith(words[0]) ? 0 : 1 })).sort((a, b) => a.w - b.w || a.i - b.i).map((y) => y.x);
    list = list.slice(0, 12);
    // Адреса на местности — только когда в базе объектов по запросу нет
    // (иначе свой объект полезнее, а набранное могло быть названием
    // учреждения — его наружу не отправляем).
    geo.want = q.trim().length >= 3 && !found ? q.trim() : '';
    if (geo.want && geo.q === geo.want) {
      geo.items.forEach((g) => list.push({ label: g.label, sub: `адрес · ${g.sub}`, go: () => gotoAddress(g), geo: true }));
    }
    return list;
  }

  // --- поиск адресов, как в навигаторе (решение пользователя 15.10.2026:
  // «Поиск В осмотрах (регионалы)») ---------------------------------------
  //
  // Подсказки по мере набора — Photon (данные OpenStreetMap): от трёх знаков,
  // после паузы 300 мс, до пяти вариантов, ближе к центру карты (практики
  // подсказок адресов: Stadia Maps «Address autocomplete», Woosmap). Выбор
  // переносит карту к месту и ставит метку; рядом — объекты очереди.
  // Наружу уходит только адрес (решение 13.10.2026: «Адреса наружу
  // передавать можем»).
  //
  // ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: свой Photon на выгрузке OSM по Кыргызстану (запросы
  // не уходят наружу) или договор с 2ГИС — у него полнее дома и организации.
  const geo = { want: '', q: '', items: [], timer: 0 };
  function geoLookup() {
    const q = geo.want;
    if (!q || q === geo.q) return;
    clearTimeout(geo.timer);
    geo.timer = setTimeout(async () => {
      const c = scene.map ? scene.map.getCenter() : { lat: 42.87, lng: 74.6 };
      const url = `https://photon.komoot.io/api/?${new URLSearchParams({ q, limit: 5, lat: c.lat.toFixed(4), lon: c.lng.toFixed(4), bbox: '69.2,39.1,80.3,43.3' })}`;
      let items = [];
      try {
        const r = await fetch(url);
        const d = await r.json();
        items = (d.features || []).map((f) => {
          const pr = f.properties || {};
          const street = [pr.street, pr.housenumber].filter(Boolean).join(', ');
          const label = pr.name && pr.name !== pr.street ? [pr.name, street].filter(Boolean).join(' · ') : (street || pr.name || '');
          return { label, sub: [pr.city || pr.county, pr.state].filter(Boolean).join(', ') || 'Кыргызстан', ll: [f.geometry.coordinates[1], f.geometry.coordinates[0]] };
        }).filter((x) => x.label);
      } catch (e) { items = []; }
      geo.q = q;
      geo.items = items;
      const inp = scope.$('[data-ip-jump]');
      if (inp && inp.value.trim() === q && document.activeElement === inp) drawJump();
    }, 300);
  }
  async function gotoAddress(g) {
    if (view.section !== 'assign') nav({ section: 'assign', tab: view.tab || 'queue' });
    const sc = await ensureScene();
    const gl = window.maplibregl;
    if (sc.addr) sc.addr.remove();
    const el = document.createElement('div');
    el.className = 'ip-addr-pin';
    el.title = g.label;
    sc.addr = new gl.Marker({ element: el }).setLngLat([g.ll[1], g.ll[0]]).addTo(sc.map);
    sc.map.flyTo({ center: [g.ll[1], g.ll[0]], zoom: 16, essential: true });
  }
  function drawJump() {
    const inp = scope.$('[data-ip-jump]');
    const ul = scope.$('.ip-jump-list');
    if (!inp || !ul) return;
    jumpList = jumpItems(inp.value);
    jumpHi = Math.max(0, Math.min(jumpHi, jumpList.length - 1));
    const firstGeo = jumpList.findIndex((x) => x.geo);
    ul.innerHTML = jumpList.map((x, i) => `${i === firstGeo ? '<li class="ip-jump-sep" role="presentation">Адреса · OpenStreetMap</li>' : ''}<li role="option" id="ip-j-${i}" data-ip-jump-i="${i}" class="${i === jumpHi ? 'hi' : ''}" aria-selected="${i === jumpHi}"><b>${esc(x.label)}</b><span>${esc(x.sub)}</span></li>`).join('')
      || `<li class="ip-jump-none">${geo.want && geo.q !== geo.want ? 'Ищу адрес…' : 'Ничего не нашлось'}</li>`;
    geoLookup();
    ul.hidden = false;
    inp.setAttribute('aria-activedescendant', jumpList.length ? `ip-j-${jumpHi}` : '');
    scope.$('.ip-jump').setAttribute('aria-expanded', 'true');
  }
  function closeJump() {
    const ul = scope.$('.ip-jump-list');
    if (ul) ul.hidden = true;
    const j = scope.$('.ip-jump');
    if (j) j.setAttribute('aria-expanded', 'false');
  }
  function doJump(i) {
    const x = jumpList[i];
    if (!x) return;
    closeJump();
    x.go();
  }

  // --- память вида (матрица путей 13.10.2026; правило APCS «не терять путь
  // пользователя») ---------------------------------------------------------
  //
  // Уходя с вида, запоминаем по его адресу прокрутку списков, выбранную
  // строку и начатую правку профиля или авто; возвращаясь — «Назад»,
  // вкладкой, «Перейти» — возвращаем. Начатая правка не пропадает молча:
  // поля на месте и видна строка «Несохранённые изменения».
  // ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: черновик живёт в памяти вкладки; развилка —
  // так и оставить (закрыл вкладку — черновика нет) или хранить его на
  // сервере как незавершённую правку, видимую с другого рабочего места.
  const SCROLLERS = ['.ip-scroll', '.ip-people-list', '.ip-pscroll'];
  const memo = new Map();
  let shownKey = '';
  const DRAFT_SCOPE = '[data-ip-profile] input, [data-ip-profile] select, [data-ip-profile] textarea';
  const ctlKey = (el) => [...el.attributes].filter((a) => a.name.startsWith('data-ip')).map((a) => `${a.name}=${a.value}`).join(' ')
    + (el.type === 'radio' || el.type === 'checkbox' ? ` @${el.value}` : '');
  // Профиль и «Авто» — блоки одной карточки: у каждой формы своя полоса «Несохранённые изменения» и свой черновик.
  const wrapOf = (el) => el && el.closest('.ip-pwrap');
  const barOf = (w) => (w ? w.querySelector('[data-ip-c-bar]') : null);
  const ctlsOf = (w) => [...w.querySelectorAll(DRAFT_SCOPE)].filter((el) => !el.closest('[data-ip-ab-form]'));
  function draftOf() {
    const ws = scope.$$('.ip-pwrap').filter((w) => { const b = barOf(w); return b && !b.hidden; });
    if (!ws.length) return null;
    return ws.flatMap(ctlsOf).map((el) => [ctlKey(el), el.type === 'radio' || el.type === 'checkbox' ? el.checked : el.value]);
  }
  function applyDraft(d) {
    const was = new Map(d);
    scope.$$(DRAFT_SCOPE).forEach((el) => {
      const k = ctlKey(el);
      if (!was.has(k)) return;
      if (el.type === 'radio' || el.type === 'checkbox') el.checked = was.get(k); else el.value = was.get(k);
      const bar = barOf(wrapOf(el));
      if (bar) bar.hidden = false;
    });
    const fired = scope.$('[data-ip-c-radio="fired"]:checked');
    const wrap = scope.$('[data-ip-cwrap="firedDate"]');
    if (fired && wrap) wrap.hidden = fired.value !== '1';
  }
  // Сохранили или отменили — черновик снят, строка спрятана.
  const dropDraft = (w) => {
    const m = memo.get(urlOf());
    if (m && m.draft) {
      const own = w ? new Set(ctlsOf(w).map(ctlKey)) : null;
      m.draft = own ? m.draft.filter(([k]) => !own.has(k)) : null;
      if (m.draft && !m.draft.length) m.draft = null;
    }
    (w ? [w] : scope.$$('.ip-pwrap')).forEach((x) => { const b = barOf(x); if (b) b.hidden = true; });
  };

  let lastAnim = { sec: '', det: '', cur: '', center: '' };
  let jumpTo = '';   // блок карточки, к которому прокрутить после отрисовки (оглавление)
  let swapAnim = false;   // сменился слой или число дней сетки — таблица появляется заново
  function render() {
    // Закрыт ролям, кроме регионального менеджера и администратора (открыт по прямой ссылке — сообщение).
    if (!seesInspectors()) {
      host.setCrumbs([]);
      scope.setHTML('<div class="ip-page"><p class="ip-hint ip-denied">Экран доступен региональному менеджеру и администратору.</p></div>');
      return;
    }
    ensureTodayDemo();   // демо в пустые разделы «Дел на сегодня» — после сбора сохранённого (kernel/todayDemo.js)
    if (view.allTab === 'load' || view.allTab === 'summary') view.allTab = 'tabel';   // прежние «Загрузка» и «Сводка»
    const vkey = urlOf();
    if (shownKey) {
      memo.set(shownKey, { scroll: SCROLLERS.map((x) => (scope.$(x) ? scope.$(x).scrollTop : 0)), current, draft: draftOf() });
    }
    const back = vkey !== shownKey ? memo.get(vkey) : null;
    if (back && !current && back.current) current = back.current;
    if (grid) { gridState = grid.state(); grid.destroy(); grid = null; }
    hidePop();
    datePick.hide();
    photoPop.hide();
    destroyStats();
    all = summaries();
    people = inspectorRows(all);
    if (view.person && !people.some((p) => p.name === view.person)) view.person = '';
    host.setCrumbs([]);
    notes = notifications(all, people);
    // Экрана «Уведомления» больше нет: старые ссылки и сохранённый вид ведут в «Журнал событий».
    if (view.section === 'notes') view.section = 'history';
    // «Новое» в журнале: события после прошлого захода. Граница сдвигается при уходе из журнала — пока он открыт,
    // новые подсвечены; без прошлого захода — новое со вчерашнего дня.
    const me0 = meName();
    if (view.section !== 'history' && journalEnter !== null) {
      view.journalSeenBy = { ...view.journalSeenBy, [me0]: journalEnter };
      journalEnter = null;
    }
    if (view.section === 'history' && journalEnter === null) journalEnter = new Date().toISOString();
    const seen0 = (view.journalSeenBy && view.journalSeenBy[me0]) || shiftD(todayD, -1) + 'T00:00:00';
    journalSince = seen0;
    const newN = view.section === 'history' ? 0 : (() => { const mine = myPeople(); return eventsOf().filter((e) => personInSlice(e.person, mine) && String(e.at) > seen0).length; })();
    const todayN = todayCount(todayLists());
    const sec = view.section === 'people' ? peopleSection() : view.section === 'history' ? historySection() : view.section === 'cadastre' ? cadSection() : view.section === 'today' ? todaySection() : assignSection();
    const top = (k, label, on = view.section === k) => `<button class="itab ${on ? 'on' : ''}" role="tab" data-ip-section="${k}" aria-selected="${on}">${label}</button>`;
    // Сцена (перестройка по APCS, решение пользователя 13.10.2026 — запись
    // графа perestroyka-osmotrov-po-apcs-…): карта на всю рабочую область
    // раздела — справа от левого меню и под шапкой системы, они остаются
    // («Сайдбар не убираем. Вписываем его в дизайн»). Островки — только
    // режимы «Осмотров», уведомления и «Перейти» (Ctrl K). Режимы с картой
    // (назначения) — панелями над ней; остальные — поверхностью над сценой.
    const onScene = view.section === 'assign';
    // Маршрут осмотрщика — тоже на сцене: список осмотрщиков и карточка с
    // остановками — панелями, карта маршрута — на всё остальное место.
    const onRoute = view.section === 'people' && !!view.person && view.personTab === 'route';
    // Скрытые список и панель (кнопки ‹ › у краёв карты) — только у
    // «Назначений»: перенесённые в другие разделы, они прятали там
    // содержимое — пустые «Осмотрщики», «Кадастр», «История» без списка
    // (замечание пользователя 14.10.2026 «Сломана панель регионалов»).
    scope.setHTML(`<div class="ip-page ip-scened ${onScene ? 'on-scene' : 'on-sheet'} ${onRoute ? 'on-route' : ''} ${onScene ? 'plan-frame' : ''}" ${onScene ? `style="${splitStyle()}"` : ''}>
      <!-- Режимы, срез, поиск и уведомления — в верхней полосе системы на месте надписи «Осмотры» (пользователь
           24.11.2026: «Сегодня планирование и т.д. … переносим заместо плейсхолдера Осмотры. Туда же остальные
           пилюли»); узел — в странице (обработчики раздела), место — по полосе (placeTop). -->
      <div class="ip-topline">
        <nav class="ip-isl ip-sections" data-glide="sections" role="tablist" aria-label="Режимы осмотров">
          ${top('today', `Дела на сегодня${todayN ? ` <b class="ip-tab-n" title="Дел, которые ждут вас">${todayN}</b>` : ''}`)}${top('assign', 'Планирование')}${top('people', 'Осмотрщики')}${CAD_KADASTR_ON ? top('cadastre', 'Запросы в Кадастр') : ''}${top('history', `Журнал событий${newN ? ` <b class="ip-tab-n" title="Новых событий с прошлого захода">${newN}</b>` : ''}`)}
        </nav>
        ${sliceHTML()}
        <div class="ip-isl ip-jump" role="combobox" aria-expanded="false" aria-haspopup="listbox" aria-owns="ip-jump-list">
          <span class="isearch">${SEARCH_ICON}<input data-ip-jump placeholder="Поиск: осмотрщик, ЕНИ, адрес, учреждение…" aria-label="Поиск" autocomplete="off" aria-controls="ip-jump-list"></span>
          <kbd class="ip-kbd" aria-hidden="true">Ctrl K</kbd>
          <ul class="ip-jump-list" id="ip-jump-list" role="listbox" hidden></ul>
        </div>

      </div>
      <div class="ip-isles"></div>
      <div class="ip ${sec.cls}">${sec.html}</div>
      ${onScene ? '<p class="ip-isl ip-scene-note" data-ip-scene-note role="status" hidden></p>' : ''}
    </div>`);
    // Появление (правило движения 17.11.2026): анимируется только новое на экране — раздел или подраздел при
    // смене, панель подробностей и панель назначения при новом выборе; перерисовка того же не «вспыхивает».
    const anim = { sec: [view.section, view.tab, view.person, view.personTab === 'route', groupOf(view.allTab)[0]].join('|'),
      det: detail.length ? JSON.stringify(detail[detail.length - 1]) : '', cur: current, center: view.center, pop: planPop && !!scope.$('.ip-plan-pop') };
    if (anim.sec !== lastAnim.sec) {
      if (scope.$('.ip')) scope.$('.ip').classList.add('anim-in');
      scope.$$('.ip-today-grid, .ip-people-list, .ip-apeople').forEach((el) => el.classList.add('anim-stagger'));
    } else {
      if (anim.det && anim.det !== lastAnim.det) scope.$$('.ip-detail-pane').forEach((el) => el.classList.add('anim-in-r'));
      if (onScene && planPop && !lastAnim.pop) scope.$$('.ip-plan-pop').forEach((el) => el.classList.add('anim-in'));
    }
    // Сетка появилась (переключили «Сетка · Карта») — пружиной; слой или дни сменились — таблица заново.
    if (anim.sec === lastAnim.sec && anim.center !== lastAnim.center) enter(scope.$('.ip-board'));
    if (swapAnim) { swapAnim = false; enter(scope.$('.ip-load-wrap'), 'anim-in'); }
    lastAnim = anim;
    if (jumpTo) {
      const el = scope.$(`[data-ip-block="${jumpTo}"]`);
      jumpTo = '';
      // Прокрутка — только тела карточки: scrollIntoView двигал и внешние слои страницы, шапка уезжала.
      const sc = el && el.closest('.ip-card-body');
      if (sc) sc.scrollTo({ top: sc.scrollTop + el.getBoundingClientRect().top - sc.getBoundingClientRect().top - 4,
        behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    }
    placeTop();
    mountGrips();
    liftSubTabs();
    fillOsmKm();
    // Ширина в разделителе — уже по отрисованным панелям.
    scope.$$('[data-ip-split]').forEach((sep) => sep.setAttribute('aria-valuenow', String(splitWidth(sep.dataset.ipSplit))));
    syncUrl();
    const was = memo.get(vkey);
    if (was && was.draft) applyDraft(was.draft);
    if (back) SCROLLERS.forEach((x, i) => { if (scope.$(x) && back.scroll[i]) scope.$(x).scrollTop = back.scroll[i]; });
    shownKey = urlOf();
    if (routeMap) { routeMap.remove(); routeMap = null; }
    if (homeMap) { homeMap.remove(); homeMap = null; }
    if (homeSide && scope.$('[data-ip-home-map]')) mountHomeMap().catch((e) => console.warn('Карта жилья не нарисована', e));
    drawScene(onScene && !!scope.$('[data-ip-scene-slot]')).catch((e) => console.warn('Сцена не нарисована', e));
    if (view.section === 'people' && !view.person && view.allTab === 'table' && !imp) mountTable();
    if (view.section === 'people' && view.person && view.personTab === 'route') {
      mountRouteMap().catch((e) => console.warn('Карта не нарисована', e));
    }
    if (view.section === 'people') {
      mountStats(scope, host.ensureStyle, { names: visiblePeople().filter((p) => !p.fired).map((p) => p.name), person: view.person, period: statPeriod() })
        .catch((e) => console.warn('Графики не нарисованы', e));
    }
  }

  const hidePop = bindCalendarPopover(scope);
  // Календарь дат назначения: дни окрашены по графику осмотрщика панели, рамкой — крайний срок (общий из поля
  // «Крайний срок», у строки раскладки — свой срок объекта).
  // Снимок крупно (одометр в отчёте дня): окно рядом с панелью, увеличение и поворот.
  const photoPop = bindPhotoPop(scope);
  const datePick = bindDatePick(scope, {
    selector: '.ip-pane [data-ip-f-date], .ip-pane [data-ip-lay], .ip-pane [data-ip-f-deadline]',
    ctx: (el) => {
      const pane = el.closest('.ip-pane');
      const p = pane && pane.querySelector('[data-ip-f-person]');
      const dlF = pane && pane.querySelector('[data-ip-f-deadline]');
      const lay = el.dataset.ipLay;
      const own = lay ? deadlineOf(...lay.split('|')) : '';
      // У самого поля «Крайний срок» рамки срока нет — выбранный день и так выделен.
      if (el === dlF) return { person: p ? p.value : '', deadline: '' };
      return { person: p ? p.value : '', deadline: (dlF && dlF.value) || own || '' };
    },
  });
  const keepFocus = (sel) => {
    const el = scope.$(sel);
    const pos = el ? el.selectionStart : 0;
    render();
    const again = scope.$(sel);
    if (again) { again.focus(); again.setSelectionRange(pos, pos); }
  };
  // Отрисовка с сохранением прокрутки таблиц и списка осмотрщиков.
  // Состояние формы панели назначения (отмеченные ОИ, документы, описи,
  // комментарий) переживает перерисовку, если панель показывает то же самое:
  // выбор осмотрщика или дня в полосе перестраивает панель и не должен
  // сбрасывать уже отмеченное (найдено проверкой 12.10.2026).
  const FORM = '.ip-pane [data-ip-f-oi], .ip-pane [data-ip-f-doc], .ip-pane [data-ip-f-inv], .ip-pane [data-ip-f-whole], .ip-pane [data-ip-same]';
  // Ключ отметки — область «осмотрщик§объект» и поле: у каждого объекта и осмотрщика свой состав.
  const formKey = (el) => `${(el.closest('[data-ip-scope]') || { dataset: {} }).dataset.ipScope || ''}#${el.getAttribute('data-ip-f-oi') || el.getAttribute('data-ip-f-doc') || el.getAttribute('data-ip-f-inv')
    || (el.hasAttribute('data-ip-same') ? 'same|' + el.getAttribute('data-ip-same') : 'whole')}`;
  // Видимость частей формы по отметкам: список ОИ, часть описи, номера позиций, свой состав «вместе с».
  const syncForm = () => {
    scope.$$('.ip-pane [data-ip-scope]').forEach((box) => {
      const whole = box.querySelector('[data-ip-f-whole]');
      const list = box.querySelector('.ip-oi');
      if (list && whole) list.hidden = whole.checked;
      box.querySelectorAll('[data-ip-f-inv]').forEach((el) => {
        const b = box.querySelector(`[data-ip-invpart-box="${CSS.escape(el.dataset.ipFInv)}"]`);
        if (b) b.hidden = !el.checked;
      });
      box.querySelectorAll('[data-ip-f-invpart]').forEach((el) => {
        const r = box.querySelector(`[data-ip-f-invrange="${CSS.escape(el.dataset.ipFInvpart)}"]`);
        if (r) r.hidden = !el.value.startsWith('range|');
      });
      scopeSumOf(box);
    });
    scope.$$('.ip-pane [data-ip-same]').forEach((el) => { const b = el.closest('[data-ip-coset]').querySelector('.ip-coset-body'); if (b) b.hidden = el.checked; });
  };
  // Строка объекта в составе: что отмечено — по форме.
  const scopeSumOf = (box) => {
    const n = box.parentElement && box.parentElement.querySelector(':scope > summary [data-ip-scope-n]');
    if (!n) return;
    const whole = box.querySelector('[data-ip-f-whole]');
    const oi = box.querySelectorAll('[data-ip-f-oi]:checked').length;
    const docs = box.querySelectorAll('[data-ip-f-doc]:checked').length;
    const inv = box.querySelectorAll('[data-ip-f-inv]:checked').length;
    const invOnly = !whole && !box.querySelector('.ip-fold');
    n.textContent = [whole ? (whole.checked ? 'объект целиком' : `ОИ ${oi}`) : '', invOnly ? '' : `док. ${docs}`, !invOnly && inv ? `описей ${inv}` : ''].filter(Boolean).join(' · ');
  };
  // anchor — поле, которое человек только что тронул: после перерисовки оно
  // остаётся на том же месте экрана. Иначе блок выше (например, «Кто поедет»,
  // пересчитанный под новую дату) менял высоту, и поле уезжало из-под руки
  // (матрица взаимодействий, «сдвиг», 15.10.2026).
  const redraw = (anchor = '') => {
    const keep = ['.ip-scroll', '.ip-people-list', '.ip-card-body', '.ip-pscroll', '.ip-pane .ip-pane-body'].map((s) => [s, scope.$(s) ? scope.$(s).scrollTop : 0]);
    const at = anchor && scope.$(anchor) ? scope.$(anchor).getBoundingClientRect().top : null;
    const key = draft.key;
    const form = scope.$$(FORM).map((el) => [formKey(el), el.checked]);
    const opened = new Set(scope.$$('.ip-pane details[open]').map((d) => d.querySelector('[data-ip-scope]') ? d.querySelector('[data-ip-scope]').dataset.ipScope + '|' + d.className : ''));
    const note = scope.$('[data-ip-f-note]') ? scope.$('[data-ip-f-note]').value : null;
    // Часть описи и номера позиций — тоже переживают перерисовку (выбор осмотрщика или дня).
    const partKey = (el) => `${(el.closest('[data-ip-scope]') || { dataset: {} }).dataset.ipScope || ''}#${el.dataset.ipFInvpart ? 'p|' + el.dataset.ipFInvpart : 'r|' + el.dataset.ipFInvrange}`;
    const parts = scope.$$('.ip-pane [data-ip-f-invpart], .ip-pane [data-ip-f-invrange]').map((el) => [partKey(el), el.value]);
    render();
    if (draft.key === key && form.length) {
      const was = new Map(form);
      scope.$$(FORM).forEach((el) => {
        const k = formKey(el);
        if (was.has(k) && !el.disabled) el.checked = was.get(k);
      });
      if (note !== null && scope.$('[data-ip-f-note]')) scope.$('[data-ip-f-note]').value = note;
      const pv = new Map(parts);
      scope.$$('.ip-pane [data-ip-f-invpart], .ip-pane [data-ip-f-invrange]').forEach((el) => { if (pv.has(partKey(el))) el.value = pv.get(partKey(el)); });
      scope.$$('.ip-pane details').forEach((d) => { const b = d.querySelector('[data-ip-scope]'); if (b && opened.has(b.dataset.ipScope + '|' + d.className)) d.open = true; });
      syncForm();
    }
    keep.forEach(([s, y]) => { if (scope.$(s)) scope.$(s).scrollTop = y; });
    const moved = at !== null && scope.$(anchor);
    const body = moved && moved.closest('.ip-pane-body');
    if (body) body.scrollTop += moved.getBoundingClientRect().top - at;
  };
  // Поиск не сбрасывается переходом: он свой у каждой вкладки «Назначений»
  // (view.qs) и возвращается вместе с ней.
  const resetList = () => { view.shown = STEP; checked.clear(); current = ''; planPop = false; whoQ = ''; };
  // Отсутствие на дни с назначениями (решение пользователя 05.11.2026 «Предупреждать + переназначить»):
  // живые назначения человека с плановой датой в периоде; «Переназначить» — «Назначено» этого
  // человека с ними отмеченными (массовое «Переназначить» там же).
  const absenceConflicts = (person, from, to) => allAssignments()
    .filter((a) => a.person === person && isLive(a) && a.plannedAt && a.plannedAt >= from && a.plannedAt <= (to || from));
  const goReassign = (person, ids) => {
    nav({ section: 'assign', tab: 'assigned', aPerson: person });
    ids.forEach((id) => checked.set(id, null));
    render();
  };
  const warnAbsence = (person, from, to, saved) => {
    const hit = absenceConflicts(person, from, to);
    if (!hit.length) { host.toast(saved, 'ok'); return; }
    host.toast(`${saved}. На эти дни назначений: ${hit.length}`, 'warn',
      { action: { label: 'Переназначить', run: () => goReassign(person, hit.map((a) => a.id)) } });
  };
  // Объект из уведомления скрыт отборами — отборы снимаются, и об этом
  // сказано, а не молча.
  // Срез — так же: объект вне среза — срез снимается со словами.
  const revealSlice = (s, person) => {
    if (objInSlice(s) && ofMineOnly(person)) return;
    view.region = ''; view.inst = ''; if (!ofMineOnly(person)) view.peopleMode = 'all';
    host.toast('Срез снят — объект был вне его (область, учреждение или «Мои»)', 'warn');
  };
  const revealQueued = (k) => {
    revealSlice(all.get(k), '');
    const base = queueBase(all).filter(objInSlice);
    if (applyFilter(base, QUEUE_FACETS, QUEUE_RANGES, view.qf, view.qs.queue || '').some((x) => x.typeId + '|' + x.id === k)) return;
    view.qf = { facets: {}, ranges: {} }; view.qs = { ...view.qs, queue: '' }; if (view.tab === 'queue') view.q = '';
    host.toast('Отборы «К назначению» сняты — объект был скрыт ими', 'warn');
  };
  const revealAssigned = (id) => {
    const own = allAssignments().find((x) => x.id === id);
    if (own) view.aPerson = own.person;
    if (own) revealSlice(all.get(own.typeId + '|' + own.ocId), own.person);
    const live = assignedRows(all, { q: '' }).filter(({ a, s: o }) => objInSlice(o) && ofMineOnly(a.person));
    if (applyFilter(live, ASSIGNED_FACETS, ASSIGNED_RANGES, view.af, view.qs.assigned || '').some((r) => r.a.id === id)) return;
    view.af = { facets: {}, ranges: {} }; view.qs = { ...view.qs, assigned: '' };
    host.toast('Отборы «Назначено» сняты — назначение было скрыто ими', 'warn');
  };

  // --- разделы и вкладки ---
  scope.on('click', '[data-ip-section]', (e, b) => {
    view.section = b.dataset.ipSection;
    // «Люди» открывают карточку на личной карточке, а не на последнем разделе (пользователь 26.11.2026).
    if (view.section === 'people') view.personTab = 'profile';
    detail = []; resetList(); render();
  });
  scope.on('click', '[data-ip-tab]', (e, b) => {
    view.qs = { ...view.qs, [view.tab]: view.q };
    view.tab = b.dataset.ipTab; view.q = view.qs[view.tab] || ''; reassignGroup = ''; setNaming = false; resetList(); render();
  });

  // --- осмотрщики ---
  scope.on('click', '[data-ip-person]', (e, el) => { view.person = el.dataset.ipPerson; detail = []; redraw(); });
  scope.on('click', '[data-ip-mode]', (e, b) => { view.peopleMode = b.dataset.ipMode; redraw(); });
  scope.on('input', '[data-ip-people-q]', (e, el) => { peopleQ = el.value; keepFocus('[data-ip-people-q]'); });
  scope.on('input', '[data-ip-cad-list-q]', (e, el) => { cadQ = el.value; keepFocus('[data-ip-cad-list-q]'); });
  scope.on('change', '[data-ip-cad-st]', (e, el) => { cadSt = el.value; redraw(); });
  scope.on('change', '[data-ip-cad-kind]', (e, el) => { cadKind = el.value; redraw(); });
  scope.on('change', '[data-ip-region]', (e, el) => { view.region = el.value; resetList(); redraw(); });
  // Учреждение — по «изменению» (Enter, выбор из подсказок, уход из поля): одна перерисовка, без второй на потере фокуса.
  scope.on('click', '[data-ip-inst-clear]', () => { view.inst = ''; resetList(); redraw(); });
  scope.on('change', '[data-ip-psort]', (e, el) => { view.peopleSort = el.value; redraw(); });
  // Работа вне выездов — в панели дня (раздел 4 ТЗ рабочего дня): поля
  // показываются по виду; запись — на период «с — по».
  scope.on('change', '[data-ip-act="kind"]', (e, el) => {
    scope.$$('[data-ip-act-for]').forEach((x) => { x.hidden = !x.dataset.ipActFor.split(' ').includes(el.value); });
  });
  scope.on('click', '[data-ip-act-add]', () => {
    const v = (k) => { const el = scope.$(`[data-ip-act="${k}"]`); return el && !el.closest('[hidden]') ? el.value.trim() : ''; };
    const err = scope.$('[data-ip-act-err]');
    const sel = detail[detail.length - 1];
    const person = view.person || (sel && sel.person) || '';
    if (!person) return;
    if (!v('from')) { err.textContent = 'Укажите дату начала'; scope.$('[data-ip-act="from"]').focus(); return; }
    if (v('to') && v('to') < v('from')) { err.textContent = 'Окончание раньше начала'; scope.$('[data-ip-act="to"]').focus(); return; }
    if (v('kind') === 'trip' && !v('region')) { err.textContent = 'Укажите область командировки'; scope.$('[data-ip-act="region"]').focus(); return; }
    if (v('kind') === 'partner' && !v('project')) { err.textContent = 'Укажите проект'; scope.$('[data-ip-act="project"]').focus(); return; }
    if (v('kind').startsWith('ab:')) {
      addAbsence(person, { kind: v('kind').slice(3), from: v('from'), to: v('to'), note: v('note') });
      redraw();
      warnAbsence(person, v('from'), v('to'), 'Отсутствие записано');
      return;
    }
    const rec = { person, kind: v('kind'), from: v('from'), to: v('to') };
    ['region', 'address', 'project', 'object', 'time', 'note'].forEach((k) => { if (v(k)) rec[k] = v(k); });
    addActivity(rec);
    redraw();
    host.toast('Записано', 'ok');
  });
  scope.on('click', '[data-ip-act-del]', (e, b) => { removeActivity(b.dataset.ipActDel); redraw(); });
  // Кадастр: выбор запроса, новый запрос, строки, создание, отчёт.
  scope.on('click', '[data-ip-cad]', (e, b) => { view.cadSel = b.dataset.ipCad; cadDraft = null; redraw(); });
  scope.on('click', '[data-ip-cad-new]', () => { cadDraft = { kind: 'cadastre', person: '', due: '', note: '', branch: '', q: '', rows: [] }; redraw(); scope.$('[data-ip-cad-q]').focus(); });
  scope.on('click', '[data-ip-cad-cancel]', () => { cadDraft = null; redraw(); });
  scope.on('change', '[data-ip-cadf]', (e, el) => {
    cadDraft[el.dataset.ipCadf] = el.value;
    if (el.dataset.ipCadf === 'kind' && el.value === 'cadastre' && cadDraft.person && !profileOf(cadDraft.person).cadastre) cadDraft.person = '';
    if (el.dataset.ipCadf === 'kind' || el.dataset.ipCadf === 'branch') redraw();
  });
  scope.on('input', '[data-ip-cadf="note"]', (e, el) => { cadDraft.note = el.value; });
  scope.on('input', '[data-ip-cad-q]', (e, el) => { cadDraft.q = el.value; redraw(); keepFocus('[data-ip-cad-q]'); });
  scope.on('click', '[data-ip-cad-add]', (e, b) => {
    const s = all.get(b.dataset.ipCadAdd);
    // Повтор пары «объект + документ» в самом запросе не добавляется: второй раз — следующий документ перечня.
    const used = new Set(cadDraft.rows.filter((x) => s && x.ocId === s.id).map((x) => x.doc.trim().toLowerCase()));
    const doc = cadDocs().find((x) => !used.has(x.toLowerCase()));
    // Филиал по умолчанию — филиал района первого объекта; регионал может сменить.
    if (s && doc && !cadDraft.branch) cadDraft.branch = (cadBranchFor(s.eni, districtOf(s)) || {}).id || '';
    if (s && doc) cadDraft.rows.push({ typeId: s.typeId, ocId: s.id, inst: s.institution || '', eni: s.eni || '', title: s.title || '', doc, note: '' });
    else if (s) host.toast('Все документы перечня по этому объекту уже в запросе', 'warn');
    cadDraft.q = '';
    redraw();
    scope.$('[data-ip-cad-q]').focus();
  });
  scope.on('input', '[data-ip-cad-row]', (e, el) => { cadDraft.rows[+el.dataset.ipCadRow][el.dataset.k] = el.value; });
  scope.on('click', '[data-ip-cad-del]', (e, b) => { cadDraft.rows.splice(+b.dataset.ipCadDel, 1); redraw(); });
  scope.on('click', '[data-ip-cad-create]', () => {
    const err = scope.$('[data-ip-cad-err]');
    const d = cadDraft;
    if (!d.rows.length) { err.textContent = 'Добавьте хотя бы один объект'; scope.$('[data-ip-cad-q]').focus(); return; }
    if (!d.person) { err.textContent = 'Выберите осмотрщика'; scope.$('[data-ip-cadf="person"]').focus(); return; }
    if (d.kind === 'cadastre' && !d.branch) { err.textContent = 'Выберите филиал Кадастра'; scope.$('[data-ip-cadf="branch"]').focus(); return; }
    const empty = d.rows.findIndex((x) => !x.doc.trim());
    if (empty >= 0) { err.textContent = 'Укажите документ в каждой строке'; scope.$(`[data-ip-cad-row="${empty}"][data-k="doc"]`).focus(); return; }
    // Без повторов (решение пользователя 05.11.2026): одна пара «объект + документ» — один раз в запросе и не
    // во втором открытом запросе.
    const pair = (x) => `${x.ocId}|${x.doc.trim().toLowerCase()}`;
    const twice = d.rows.findIndex((x, i) => d.rows.findIndex((y) => pair(y) === pair(x)) !== i);
    if (twice >= 0) { err.textContent = `«${d.rows[twice].doc.trim()}» по объекту «${d.rows[twice].title}» — уже есть строкой выше`; scope.$(`[data-ip-cad-row="${twice}"][data-k="doc"]`).focus(); return; }
    const dupAt = d.rows.findIndex((x) => !x.id && cadDuplicateOf(x.ocId, x.doc, d.editId || ''));
    if (dupAt >= 0) {
      const x = d.rows[dupAt];
      err.textContent = `«${x.doc.trim()}» по объекту «${x.title}» уже ждёт ответа в запросе № ${cadDuplicateOf(x.ocId, x.doc, d.editId || '').no}`;
      scope.$(`[data-ip-cad-row="${dupAt}"][data-k="doc"]`).focus();
      return;
    }
    const rows = d.rows.map((x) => ({ ...x, doc: x.doc.trim(), note: x.note.trim() }));
    const branch = d.kind === 'cadastre' ? d.branch : '';
    const r = d.editId ? updateCadRequest(d.editId, { person: d.person, kind: d.kind, due: d.due, note: d.note.trim(), branch, rows })
      : createCadRequest({ person: d.person, kind: d.kind, due: d.due, note: d.note.trim(), branch, rows });
    cadDraft = null;
    view.cadSel = r.id;
    redraw();
    host.toast(d.editId ? `Запрос № ${r.no} изменён` : `Запрос № ${r.no} создан`, 'ok');
  });
  scope.on('click', '[data-ip-cad-edit]', (e, b) => {
    const r = cadRequest(b.dataset.ipCadEdit);
    if (!r) return;
    cadDraft = { editId: r.id, kind: r.kind, person: r.person, due: r.due || '', note: r.note || '', branch: r.branch || '', q: '',
      rows: r.rows.filter((x) => !x.result).map((x) => ({ id: x.id, typeId: x.typeId, ocId: x.ocId, inst: x.inst, eni: x.eni,
        title: (all.get(x.typeId + '|' + x.ocId) || {}).title || '', doc: x.doc, note: x.note || '' })) };
    redraw();
  });
  scope.on('click', '[data-ip-cad-close]', (e, b) => {
    const id = b.dataset.ipCadClose;
    closeCadRequest(id);
    redraw();
    host.toast('Запрос закрыт', 'ok', { action: { label: 'Отменить', run: () => { closeCadRequest(id, false); redraw(); } } });
  });
  scope.on('click', '[data-ip-cad-reopen]', (e, b) => { closeCadRequest(b.dataset.ipCadReopen, false); redraw(); });
  scope.on('click', '[data-ip-cad-remind]', (e, b) => {
    const r = remindCadRequest(b.dataset.ipCadRemind);
    redraw();
    if (r) host.toast(`Напоминание по запросу № ${r.no} — ${r.person}`, 'ok');
  });
  // Отчёт по запросу (5.3): сколько получено, сколько нет, по каждой строке — причина.
  scope.on('click', '[data-ip-cad-xlsx]', async (e, b) => {
    const r = cadRequest(b.dataset.ipCadXlsx);
    if (!r) return;
    const rows = r.rows.map((x) => [codeByName(x.inst), x.inst, x.eni, (all.get(x.typeId + '|' + x.ocId) || {}).title || '', x.doc, x.note,
      cadResultLabel(x.result), x.file ? x.file.name || cadFileName(x, codeByName(x.inst)) : '', x.scanDate ? fmtDate(x.scanDate) : '', x.answer || '', x.answeredBy || '', x.answeredAt ? fmtDate(x.answeredAt) : '']);
    await downloadXlsx(`zapros-${r.no}_${r.kind}.xlsx`, [{ name: `Запрос № ${r.no}`, rows,
      head: ['№ учр.', 'Учреждение', 'ЕНИ', 'Объект', 'Документ', 'Комментарий менеджера', 'Итог', 'Файл', 'Дата сканирования', 'Ответ', 'Ответил', 'Когда'],
      widths: [9, 34, 22, 40, 26, 24, 14, 40, 12, 30, 28, 11] }],
    { title: `Запрос № ${r.no}`, sub: [[cadKindLabel(r.kind), r.person, r.at ? `от ${fmtDate(r.at)}` : ''].filter(Boolean).join(' · ')] });
    host.toast('Отчёт по запросу выгружен', 'ok');
  });
  // План месяца: сохранение при уходе из ячейки; Enter — ячейка ниже.
  scope.on('change', '[data-ip-plan]', (e, el) => {
    if (!view.person) return;
    setPlan(view.person, el.dataset.ipPlan, { [el.dataset.k]: el.value.trim() });
    const s = scope.$('[data-ip-plan-saved]');
    if (s) s.textContent = `Сохранено: ${fmtDate(el.dataset.ipPlan)}`;
  });
  scope.on('keydown', '[data-ip-plan]', (e, el) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    el.dispatchEvent(new Event('change', { bubbles: true }));
    const next = scope.$(`[data-ip-plan][data-k="${el.dataset.k}"][data-r="${+el.dataset.r + (e.shiftKey ? -1 : 1)}"]`);
    if (next) next.focus();
  });
  // Маршрут дня: день, дом на карте, убрать/вернуть предложенное, назначить.
  scope.on('click', '[data-ip-route-add]', (e, b) => { const k = b.dataset.ipRouteAdd; route.add = route.add === k ? '' : k; route.pick = new Set(); route.open = ''; redraw(); });
  scope.on('click', '[data-ip-route-mode]', (e, b) => { route.mode = b.dataset.ipRouteMode === 'all' ? 'all' : 'day'; redraw(); });
  scope.on('click', '[data-ip-route-goday]', (e, b) => { route.mode = 'day'; route.day = b.dataset.ipRouteGoday; routeReset(); redraw(); });
  scope.on('click', '[data-ip-route-day]', (e, b) => { route.day = shiftD(route.day, +b.dataset.ipRouteDay); routeReset(); redraw(); });
  scope.on('change', '[data-ip-route-set]', (e, el) => { if (el.value) { route.day = el.value; routeReset(); redraw(); } });
  scope.on('change', '[data-ip-route-pick]', (e, el) => { const k = el.dataset.ipRoutePick; if (el.checked) route.pick.add(k); else route.pick.delete(k); redraw(); });
  scope.on('click', '[data-ip-route-open]', (e, b) => { const k = b.dataset.ipRouteOpen; route.open = route.open === k ? '' : k; redraw(); });
  scope.on('click', '[data-ip-route-home]', () => { route.homeMode = !route.homeMode; redraw(); });
  scope.on('keydown', '.ip-map-wrap.picking, .ip-map-wrap.picking *', (e) => { if (e.key === 'Escape') { route.homeMode = false; redraw(); } });
  scope.on('click', '[data-ip-route-skip]', (e, b) => { const k = b.dataset.ipRouteSkip; route.skip.add(k); route.pick.delete(k); if (route.open === k) route.open = ''; redraw(); });
  scope.on('click', '[data-ip-route-unskip]', () => { route.skip = new Set(); redraw(); });
  // «Поставить на ДД.ММ»: предложенные — назначаются; просроченные и без даты — новая плановая дата. С «Отменить».
  scope.on('click', '[data-ip-route-assign]', () => {
    const day = route.day;
    const r = dayRoute(all, view.person, day, route.skip, { propose: propOn() });
    const picked = routeCands(view.person, r).filter((x) => route.pick.has(x.key));
    route.pick = new Set(); route.open = '';
    if (propOn()) {
      const made = [];
      picked.forEach((x) => {
        const a = assign({ typeId: x.s.typeId, ocId: x.s.id, person: view.person, oiIds: freeOiIds(x.s.typeId, x.s.id), plannedAt: day });
        if (a) made.push(a.id);
      });
      redraw();
      undoToast(`Назначено объектов: ${made.length} на ${fmtDate(day)}`, () => unassignMany(made), `Назначения сняты: ${made.length}`);
      return;
    }
    const was = picked.map((x) => [x.a.id, x.a.plannedAt || '']);
    moveDateMany(was.map(([id]) => id), day);
    redraw();
    undoToast(`Поставлено на ${fmtDate(day)}: ${was.length}`, () => was.forEach(([id, d]) => moveDateMany([id], d)), 'Даты возвращены');
  });
  // Нормы: правка — при уходе из ячейки; «взять» — значение по факту.
  scope.on('change', '[data-ip-norm]', (e, el) => {
    const v = parseFloat(el.value.replace(',', '.'));
    if (!Number.isFinite(v) || v < 0) { host.toast('Нужно число не меньше нуля', 'warn'); redraw(); return; }
    setNorm(el.dataset.ipNorm, { [el.dataset.k]: v });
    redraw();
  });
  scope.on('click', '[data-ip-norm-take]', (e, b) => { setNorm(b.dataset.ipNormTake, { perM2: Math.round(+b.dataset.v * 1000) / 1000 }); redraw(); });
  // Уведомления: отборы, прочитано, переход к причине.
  // «Сегодня»: объект — в очередь «К назначению» на нём; осмотрщик — его выезды.
  scope.on('click', '[data-ip-today-q]', (e, b) => {
    const k = b.dataset.ipTodayQ;
    Object.assign(view, { section: 'assign', tab: 'queue' });
    resetList();
    revealQueued(k);
    focusQueued(k);
    render();
  });
  scope.on('click', '[data-ip-today-p]', (e, b) => nav({ section: 'people', person: b.dataset.ipTodayP, personTab: 'trips' }));
  // «Сегодня»: раздел слева — его список справа.
  scope.on('click', '[data-ip-today-sec]', (e, b) => { view.todaySec = b.dataset.ipTodaySec; view.todayF = null; view.q = ''; todayOpen = ''; detail = []; resetList(); render(); });
  // Фильтр списка «Сегодня»: строка сводки или выпадающий список ставят признак = значение; повторное нажатие строки
  // снимает его, «Снять отбор» — все. Фильтры по разным признакам сочетаются.
  const setTodayF = (dim, val) => {
    const sec = view.todaySec || (scope.$('.ip-today-secs [data-ip-today-sec][aria-current="true"]') || {}).dataset?.ipTodaySec;
    const f = { ...(view.todayF && view.todayF.sec === sec ? view.todayF.f : {}) };
    if (val === null) delete f[dim]; else f[dim] = val;
    view.todayF = Object.keys(f).length ? { sec, f } : null;
    view.shown = STEP; redraw();
  };
  scope.on('click', '[data-ip-today-slice]', (e, b) => {
    const v = b.dataset.ipTodaySlice;
    if (!v) { view.todayF = null; view.q = ''; view.shown = STEP; redraw(); return; }
    const [dim, ...rest] = v.split('|');
    setTodayF(dim, b.getAttribute('aria-pressed') === 'true' ? null : rest.join('|'));
  });
  // В выпадающем списке первая строка — «все»: снимает признак (пустое значение у записей — отдельная строка «—»).
  scope.on('change', '[data-ip-today-f]', (e, el) => setTodayF(el.dataset.ipTodayF, el.selectedIndex === 0 ? null : el.value));
  // Из панели назначения — к форме запроса ЦОД в «Сегодня».
  scope.on('click', '[data-ip-dq-goto]', (e, b) => { view.section = 'today'; view.todaySec = 'dq'; view.todayF = null; view.q = ''; todayOpen = b.dataset.ipDqGoto; detail = []; resetList(); render(); });
  // Запрос ЦОД или перенос — форма разбора у открытой строки, остальные строкой.
  scope.on('click', '[data-ip-today-open]', (e, b) => { todayOpen = b.dataset.ipTodayOpen; redraw(); });
  // Осмотрщик из «Дел на сегодня» — «Назначено» именно этого человека (раньше оставался выбранный там прежде:
  // пользователь 08.12.2026 «открывает не того осмотрщика») и его день справа.
  scope.on('click', '[data-ip-today-day]', (e, b) => {
    const name = b.dataset.ipTodayDay;
    reassignGroup = ''; checked.clear();
    nav({ section: 'assign', tab: 'assigned', aPerson: name, q: '' });
    openPday(name, todayD);
  });
  // После решения — «Отменить» в уведомлении; то же — у строки в «Решено сегодня» (пользователь 08.12.2026).
  const moveUndoAct = (id) => ({ action: { label: 'Отменить', run: () => { if (undoMove(id)) toast('Решение отменено — просьба снова ждёт ответа', 'ok'); redraw(); } } });
  scope.on('click', '[data-ip-move-ok]', (e, b) => { decideMove(b.dataset.ipMoveOk, true); toast('Перенос разрешён', 'ok', moveUndoAct(b.dataset.ipMoveOk)); redraw(); });
  scope.on('click', '[data-ip-move-undo]', (e, b) => {
    const a = undoMove(b.dataset.ipMoveUndo);
    toast(a ? 'Решение отменено — просьба снова ждёт ответа' : 'Отменить нельзя: выезд уже начат или прошёл', a ? 'ok' : 'warn');
    redraw();
  });
  // Отказ — с обязательной причиной (пользователь 09.11.2026: «Да, обязательна»): поле прямо в строке, без окна.
  // Запросы ЦОД на проверке: строки — из полей на месте; правка сохраняется при смене поля.
  const dqOf = (el) => el.closest('[data-ip-dq]');
  const dqRows = (li) => {
    const r = docRequestsToReview().find((x) => x.id === li.dataset.ipDq);
    if (!r) return null;
    // Все поля строки (вид, №, дата, кем выдан, примечание); участник — из запроса.
    return [...li.querySelectorAll('[data-ip-dq-row]')].map((row) => ({ ...r.rows[+row.dataset.ipDqRow],
      ...Object.fromEntries([...row.querySelectorAll('[data-ip-dq-k]')].map((el) => [el.dataset.ipDqK, el.value.trim()])) }));
  };
  // change приходит и при уходе фокуса: перерисовка внутри него ломает уход фокуса (NotFoundError) — сохраняем после.
  scope.on('change', '[data-ip-dq-k]', (e, el) => { const li = dqOf(el); const rows = dqRows(li); if (rows) setTimeout(() => updateDocRequest(li.dataset.ipDq, { rows }), 0); });
  scope.on('click', '[data-ip-dq-del]', (e, b) => {
    const li = dqOf(b); const rows = dqRows(li); if (!rows) return;
    const [gone] = rows.splice(+b.dataset.ipDqDel, 1);
    updateDocRequest(li.dataset.ipDq, { rows });
    host.toast(`Строка убрана: ${gone.type}`, 'ok');
  });
  scope.on('click', '[data-ip-dq-add]', (e, b) => {
    const li = dqOf(b); const rows = dqRows(li); if (!rows) return;
    rows.push({ type: 'Документ', no: '' });
    updateDocRequest(li.dataset.ipDq, { rows });
    const f = scope.$(`[data-ip-dq="${CSS.escape(li.dataset.ipDq)}"] [data-ip-dq-row]:last-child [data-ip-dq-k="type"]`);
    if (f) { f.focus(); f.select(); }
  });
  scope.on('click', '[data-ip-dq-ok]', (e, b) => {
    const li = dqOf(b); const rows = dqRows(li); if (!rows) return;
    updateDocRequest(li.dataset.ipDq, { rows });
    const r = approveDocRequest(li.dataset.ipDq);
    host.toast(r ? `Запрос № ${r.no} подтверждён — ушёл на осмотр` : 'В запросе нет строк', r ? 'ok' : 'warn');
  });
  scope.on('click', '[data-ip-dq-no]', (e, b) => { dqRefusing = dqOf(b).dataset.ipDq; redraw(); const f = scope.$('[data-ip-dq-why]'); if (f) f.focus(); });
  scope.on('click', '[data-ip-dq-cancel]', () => { dqRefusing = ''; redraw(); });
  scope.on('click', '[data-ip-dq-refuse]', (e, b) => {
    const li = dqOf(b);
    const why = (li.querySelector('[data-ip-dq-why]') || {}).value || '';
    if (!why.trim()) { li.querySelector('[data-ip-dq-err]').textContent = 'Укажите причину'; return; }
    const r = rejectDocRequest(li.dataset.ipDq, why);
    dqRefusing = '';
    host.toast(r ? `Запрос № ${r.no} отклонён` : 'Запрос уже решён', r ? 'ok' : 'warn');
  });
  scope.on('click', '[data-ip-move-no]', (e, b) => { moveRefusing = b.dataset.ipMoveNo; redraw(); const f = scope.$(`[data-ip-move-why="${CSS.escape(moveRefusing)}"]`); if (f) f.focus(); });
  scope.on('click', '[data-ip-move-cancel]', () => { moveRefusing = ''; redraw(); });
  scope.on('click', '[data-ip-move-refuse]', (e, b) => {
    const id = b.dataset.ipMoveRefuse;
    const f = scope.$(`[data-ip-move-why="${CSS.escape(id)}"]`);
    const why = f ? f.value.trim() : '';
    if (!why) { const er = scope.$('[data-ip-move-err]'); if (er) er.textContent = 'Укажите причину — её увидит осмотрщик'; if (f) { f.setAttribute('aria-invalid', 'true'); f.focus(); } return; }
    decideMove(id, false, why);
    moveRefusing = '';
    toast('Перенос отклонён — выезд на прежней дате', 'ok', moveUndoAct(id));
    redraw();
  });
  // Часть описи в форме назначения — видна у отмеченной описи; «Позиции по номерам» — поле номеров.
  scope.on('change', '.ip-pane [data-ip-f-inv]', (e, el) => {
    const box = (el.closest('[data-ip-scope]') || document).querySelector(`[data-ip-invpart-box="${CSS.escape(el.dataset.ipFInv)}"]`);
    if (box) box.hidden = !el.checked;
    const fold = el.closest('details');
    const n = fold && fold.querySelector('.ip-fold-n');
    if (n) n.textContent = `отмечено ${fold.querySelectorAll('[data-ip-f-inv]:checked').length} из ${fold.querySelectorAll('[data-ip-f-inv]').length}`;
  });
  scope.on('change', '[data-ip-f-invpart]', (e, el) => {
    const inp = (el.closest('[data-ip-scope]') || document).querySelector(`[data-ip-f-invrange="${CSS.escape(el.dataset.ipFInvpart)}"]`);
    if (inp) { inp.hidden = !el.value.startsWith('range|'); if (!inp.hidden) inp.focus(); }
  });
  // Только видимые: срез и выбранный вид (аудит 24.11.2026 — метились и скрытые отбором).
  scope.on('click', '[data-ip-today-done]', (e, b) => {
    const me = meName();
    view.todayDoneBy = { ...view.todayDoneBy, [me]: [...new Set([b.dataset.ipTodayDone, ...doneOf()])].slice(0, 2000) };
    redraw();
  });
  scope.on('click', '[data-ip-note]', (e, b) => {
    const n = notes.find((x) => x.id === b.dataset.ipNote);
    if (!n) return;
    markRead([n.id]);
    detail = [];
    if (n.go.report) {
      Object.assign(view, { section: 'people', person: n.person, personTab: 'reports' });
      rep.ym = n.go.report.slice(0, 7);
      // Отчёты — по общему периоду: месяц дня из уведомления.
      const [ry, rm] = n.go.report.split('-').map(Number);
      const t0 = new Date();
      Object.assign(statSel, { unit: 'month', offset: Math.max(0, (t0.getFullYear() - ry) * 12 + t0.getMonth() + 1 - rm) });
      detail = [{ kind: 'report', name: n.person, date: n.go.report }];
      render();
    } else if (n.go.reassign) {
      goReassign(n.go.reassign, n.go.ids || []);
    } else if (n.go.assign) {
      revealAssigned(n.go.assign);
      gotoAssign(n.go.assign);
    } else if (n.go.queue) {
      Object.assign(view, { section: 'assign', tab: 'queue' });
      resetList();
      revealQueued(n.go.queue);
      focusQueued(n.go.queue);
      render();
    } else if (n.go.person) {
      Object.assign(view, { section: 'people', person: n.person, personTab: 'trips' });
      render();
    } else if (n.go.profile) {
      Object.assign(view, { section: 'people', person: n.person, personTab: 'profile' });
      render();
    } else if (n.go.href) {
      location.hash = n.go.href;
    }
  });
  // Статистика: период, переход к осмотрщику, выгрузка xlsx — по всем или
  // по выбранному (задача графа ekran-statistiki-osmotrov-pokazateli-i-vygruzka-xlsx).
  scope.on('click', '[data-ip-sunit]', (e, b) => {
    // В «Период» — с отрезка, который был выбран: от него удобнее сдвигать границы.
    if (b.dataset.ipSunit === 'custom' && statSel.unit !== 'custom') { const p = statPeriod(); statSel.from = p.from; statSel.to = p.upto; }
    statSel.unit = b.dataset.ipSunit; statSel.offset = 0; redraw();
  });
  scope.on('click', '[data-ip-sstep]', (e, b) => { statSel.offset = Math.max(0, statSel.offset + Number(b.dataset.ipSstep)); redraw(); });
  const openStat = (name) => { Object.assign(view, { person: name, personTab: 'stats' }); detail = []; render(); };
  scope.on('click', '[data-ip-stat-open]', (e, el) => openStat(el.dataset.ipStatOpen));
  scope.on('keydown', '[data-ip-stat-open]', (e, el) => { if (e.key === 'Enter') openStat(el.dataset.ipStatOpen); });
  scope.on('click', '[data-ip-sxlsx]', async () => {
    const period = statPeriod();
    const people = visiblePeople();
    const sheets = view.person ? personSheets(all, people, view.person, period) : allSheets(all, people, period);
    await downloadXlsx(exportName(view.person, period), sheets, { title: view.person ? `Статистика осмотров: ${view.person}` : 'Статистика осмотров',
      sub: [`Период: ${ddmmY(period.from)} — ${ddmmY(period.upto)}`] });
  });
  // Табель (tabel.js): все осмотрщики списка — в штате в периоде, период «Статистики» и «Итогов»; из вкладки
  // «Выезды» (data-ip-tabel с именем и месяцем календаря) — один осмотрщик за месяц.
  scope.on('click', '[data-ip-tabel]', async (e, b) => {
    const p = statPeriod();
    const period = b.dataset.ipTabelYm ? monthPeriod(b.dataset.ipTabelYm) : { from: p.from, to: p.to || p.upto };
    const one = b.dataset.ipTabel;
    const names = one ? [one] : tabelNames(visiblePeople(), period);
    if (!names.length) { host.toast('Нет осмотрщиков в периоде', 'warn'); return; }
    await downloadXlsx(tabelFile(names, period), [tabelSheet(all, names, period)]);
    host.toast(one ? `Табель выгружен: ${one}` : `Табель выгружен · осмотрщиков ${names.length}`, 'ok');
  });

  // Итоги за период: период, переход к отчётам осмотрщика, выгрузка.
  scope.on('change', '[data-ip-prange]', (e, el) => {
    if (!el.value) return;
    const k = el.dataset.ipPrange;
    statSel[k] = el.value;
    // «С» позже «по» — другая граница подтягивается к выбранной, а не меняется местами.
    if (statSel.from > statSel.to) { if (k === 'from') statSel.to = el.value; else statSel.from = el.value; }
    redraw();
  });
  scope.on('click', '[data-ip-sum-open]', (e, el) => {
    Object.assign(view, { person: el.dataset.ipSumOpen, personTab: 'reports' });
    rep.ym = sumPeriod.to.slice(0, 7);
    detail = [];
    render();
  });
  scope.on('click', '[data-ip-sum-xlsx]', async () => {
    if (sumPeriod.to < sumPeriod.from) { host.toast('Начало периода позже окончания', 'warn'); return; }
    const rows = employeeSummary(all, visiblePeople().filter((p) => !p.fired).map((p) => p.name), sumPeriod.from, sumPeriod.to);
    const ddmm = (iso) => iso.split('-').reverse().join('.');
    await downloadXlsx(`itogi-osmotrschikov_${sumPeriod.from}_${sumPeriod.to}.xlsx`, [
      { name: 'Итоги', rows: rows.map((r) => [r.name, r.tripDays, r.objects, r.oi, r.photos, r.km, r.litres, r.onTime, r.late, r.missedReports, r.missedTrips, r.cad.got, r.cad.none, r.cad.refused]),
        head: ['Осмотрщик', 'Дней с выездами', 'Объектов осмотрено', 'ОИ осмотрено', 'Снимков', 'Пробег, км', 'Литры', 'Отчётов вовремя', 'Отчётов поздно', 'Отчётов пропущено', 'Выездов пропущено', 'Кадастр: получено', 'Кадастр: нет', 'Кадастр: отказ'],
        widths: [34, 10, 10, 10, 10, 10, 9, 10, 10, 10, 10, 10, 10, 10] },
      { name: 'По дням', rows: rows.flatMap((r) => r.days.slice().reverse().map(({ date, d, planned, inspected }) => [r.name, ddmm(date), d.work ? 'рабочий' : d.reason, planned, inspected ?? '',
        d.morning ? reportTime(d.morning.at) : d.missingMorning ? 'не сдан' : '', d.late ? 'да' : '', d.evening ? reportTime(d.evening.at) : d.missingEvening ? 'не сдан' : '', d.km ?? '', d.litres ?? ''])),
        head: ['Осмотрщик', 'Дата', 'День', 'Выездов в плане', 'Осмотрено по отчёту', 'Утренний', 'Поздний выезд', 'Вечерний', 'Пробег, км', 'Литры'],
        widths: [34, 11, 18, 10, 10, 10, 8, 10, 10, 9] },
    ], { title: 'Итоги по осмотрщикам', sub: [`Период: ${ddmm(sumPeriod.from)} — ${ddmm(sumPeriod.to)}`] });
    host.toast('Итоги выгружены', 'ok');
  });
  // Табличный вид: на весь экран, выгрузка, загрузка со сверкой.
  scope.on('click', '[data-ip-grid-full]', () => {
    gridFull = !gridFull;
    const w = scope.$('[data-ip-gridwrap]');
    if (w) w.classList.toggle('full', gridFull);
    const b = scope.$('[data-ip-grid-full]');
    b.textContent = gridFull ? 'Свернуть (Esc)' : 'На весь экран';
    b.setAttribute('aria-pressed', String(gridFull));
    if (grid) grid.focus();
  });
  scope.on('click', '[data-ip-grid-xlsx]', async () => {
    const cols = gridCols();
    const rows = gridRows(cols).map((r) => cols.map((c) => (c.type === 'bool' ? (r.cells[c.key] ? 'да' : 'нет') : cellText(c, r.cells[c.key]))));
    await downloadXlsx(`osmotrschiki_${todayD}.xlsx`, [{ name: 'Осмотрщики', head: cols.map((c) => c.label), rows, widths: cols.map((c) => Math.round((c.width || 140) / 7)) }],
      { sub: ['Правки можно загрузить обратно кнопкой «Загрузить xlsx»: сверка — по столбцу «ФИО»'] });
    host.toast('Таблица выгружена', 'ok');
  });
  scope.on('click', '[data-ip-grid-import]', async () => {
    const file = await pickFile('.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    if (!file) return;
    try {
      const sheets = await readXlsx(file);
      const d = diffImport(sheets[0] ? sheets[0].rows : []);
      if (d.error) { host.toast(d.error, 'warn'); return; }
      imp = { file: file.name, ...d };
      redraw();
    } catch (e) {
      host.toast('Файл не читается как xlsx', 'warn');
    }
  });
  scope.on('change', '[data-ip-imp]', (e, el) => { imp.items[+el.dataset.ipImp].on = el.checked; redraw(); });
  scope.on('change', '[data-ip-imp-all]', (e, el) => { imp.items.forEach((x) => { x.on = el.checked; }); redraw(); });
  scope.on('click', '[data-ip-imp-cancel]', () => { imp = null; redraw(); });
  scope.on('click', '[data-ip-imp-apply]', () => {
    const cols = gridCols();
    const ch = imp.items.filter((x) => x.on).map((x) => ({ id: x.name, key: x.key, value: x.value }));
    const errs = saveCells(cols, ch);
    imp = null;
    redraw();
    host.toast(errs.length ? `Применено с ошибками: ${errs[0]}` : `Применено изменений: ${ch.length}`, errs.length ? 'warn' : 'ok');
  });
  scope.on('click', '[data-ip-qreset]', () => { view.q = ''; view.qs = { ...view.qs, [view.tab]: '' }; setFilter({ facets: {}, ranges: {} }); resetList(); render(); });
  // «Перейти»: ввод — список, стрелки, Enter, Esc; Ctrl+K — к полю.
  scope.on('focusin', '[data-ip-jump]', () => { jumpHi = 0; drawJump(); });
  scope.on('input', '[data-ip-jump]', () => { jumpHi = 0; drawJump(); });
  scope.on('keydown', '[data-ip-jump]', (e, el) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); jumpHi += e.key === 'ArrowDown' ? 1 : -1; drawJump(); scope.$('.ip-jump-list .hi')?.scrollIntoView({ block: 'nearest' }); } else if (e.key === 'Enter') { e.preventDefault(); doJump(jumpHi); } else if (e.key === 'Escape') { e.preventDefault(); el.value = ''; closeJump(); el.blur(); }
  });
  scope.on('focusout', '[data-ip-jump]', () => setTimeout(() => { if (!scope.root.contains(document.activeElement) || !document.activeElement.matches('[data-ip-jump]')) closeJump(); }, 150));
  scope.on('mousedown', '[data-ip-jump-i]', (e, li) => { e.preventDefault(); doJump(+li.dataset.ipJumpI); });
  scope.onDocument('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && (e.key === 'k' || e.key === 'л' || e.code === 'KeyK')) {
      const inp = scope.$('[data-ip-jump]');
      if (inp) { e.preventDefault(); inp.focus(); inp.select(); }
    }
  });
  scope.on('click', '[data-ip-rday]', (e, b) => { rep.day = shiftD(rep.day, +b.dataset.ipRday); if (rep.day > todayD) rep.day = todayD; detail = []; redraw(); });
  scope.on('change', '[data-ip-rday-set]', (e, el) => { if (el.value) { rep.day = el.value > todayD ? todayD : el.value; detail = []; redraw(); } });
  scope.on('click', '[data-ip-rmonth]', (e, b) => {
    const [y, m] = rep.ym.split('-').map(Number);
    const d = new Date(y, m - 1 + +b.dataset.ipRmonth, 1);
    rep.ym = isoD(d).slice(0, 7);
    detail = [];
    redraw();
  });
  scope.on('change', '[data-ip-rexp]', (e, el) => { rep[el.dataset.ipRexp] = el.value; });
  const exportAccounting = async (names, from, to) => {
    if (!from || !to || to < from) { host.toast('Укажите период: начало не позже окончания', 'warn'); return; }
    await downloadXlsx(`probeg-i-benzin_${from}_${to}.xlsx`, accountingSheets(names, from, to),
      { title: names.length === 1 ? `Пробег и бензин: ${names[0]}` : 'Пробег и бензин', sub: [`Период: ${ddmmY(from)} — ${ddmmY(to)}`] });
    host.toast('Отчёт для бухгалтерии выгружен', 'ok');
  };
  scope.on('click', '[data-ip-rexp-go]', () => exportAccounting(visiblePeople().filter((p) => !p.fired).map((p) => p.name), rep.from, rep.to));
  scope.on('click', '[data-ip-rexp-person]', (e, b) => {
    const p = statPeriod();
    exportAccounting([b.dataset.ipRexpPerson], p.from, p.upto);
  });
  scope.on('click', '[data-ipc-month]', (e, b) => {
    const k = +b.dataset.ipcMonth;
    const d = k ? new Date(ym.y, ym.m + k, 1) : new Date();
    ym = { y: d.getFullYear(), m: d.getMonth() };
    redraw();
  });
  // «Назначить объекты» — в «Назначения» с этим осмотрщиком в панели.
  scope.on('click', '[data-ip-assign-to]', (e, b) => {
    view.section = 'assign'; view.tab = 'queue'; view.qMode = 'person'; view.assignPerson = b.dataset.ipAssignTo; view.assignDay = ''; view.assignAll = false;
    draft = { key: '' }; detail = []; resetList(); render();
  });
  // Назначение из панели подробностей — открыть его в «Назначениях».
  const gotoAssign = (id) => { view.section = 'assign'; view.tab = 'assigned'; view.assignPerson = ''; resetList(); current = id; planPop = true; render(); };
  // Отчёт по описи (Б5): листы — kernel/inventories.js.
  scope.on('click', '[data-ip-inv-report]', async (e, b) => {
    const id = b.dataset.ipInvReport;
    const inv = inventoryById(id);
    if (!inv) return;
    await downloadXlsx(`opis_${id}_${new Date().toISOString().slice(0, 10)}.xlsx`, inventoryReportSheets(id),
      { title: 'Отчёт по описи', sub: [[inv.title || inv.name || id, inv.institution || ''].filter(Boolean).join(' · ')] });
    host.toast('Отчёт по описи выгружен', 'ok');
  });
  // Режимы раздела «Осмотрщики и назначения».
  scope.on('click', '[data-ip-team]', (e, b) => {
    view.section = 'assign'; view.tab = b.dataset.ipTeam;
    detail = []; resetList(); render();
  });
  // «Загрузка»: клетка — выбранный день; «Маршрут дня»; «Назначить на этот день».
  // Клетка сетки: отмечены объекты очереди — назначить на осмотрщика и день (панель справа с подставленными
  // осмотрщиком и датой); иначе — «День осмотрщика» справа (ТЗ 17.11.2026).
  const openPday = (name, day) => {
    detail = [pdayOf(name, day)];
    redraw();
    // Из «Табеля» — день в адресе без новой записи истории (см. urlOf).
    if (view.section === 'people' && !view.person) history.replaceState(null, '', urlOf());
  };
  const assignTo = (name, day) => {
    if (checked.size === 1) current = [...checked.keys()][0];
    view.assignPerson = name; view.assignDay = day; view.assignAll = true;
    draft = { key: '' }; detail = []; hidePane = false; redraw();
  };
  scope.on('click', '[data-ip-load]', (e, b) => {
    const [name, day] = b.dataset.ipLoad.split('|');
    if (view.tab === 'queue' && checked.size) assignTo(name, day); else openPday(name, day);
  });
  scope.on('click', '[data-ip-reason-add]', () => {
    const el = scope.$('[data-ip-reason-new]');
    const v = el ? el.value.trim() : '';
    if (!v) { if (el) el.focus(); return; }
    setHandReasons([...handReasons(), v]);
    host.toast(`Причина добавлена: ${v}`, 'ok');
  });
  scope.on('keydown', '[data-ip-reason-new]', (e) => { if (e.key === 'Enter') { e.preventDefault(); scope.$('[data-ip-reason-add]').click(); } });
  scope.on('click', '[data-ip-reason-del]', (e, b) => {
    const list = handReasons();
    const [gone] = list.splice(Number(b.dataset.ipReasonDel), 1);
    setHandReasons(list);
    host.toast(`Причина убрана: ${gone}`, 'ok', { action: { label: 'Вернуть', run: () => setHandReasons([...handReasons(), gone]) } });
  });
  // Порядок назначения: «По объектам» — как было; «По осмотрщику» — сначала осмотрщик, потом его объекты.
  // Участок объекта в панели назначения (assignPane.js parcelsHTML) — без перерисовки: форма не сбрасывается.
  scope.on('click', '[data-ip-parcel]', (e, b) => {
    const sec = b.closest('.ip-parcels');
    if (!sec) return;
    sec.querySelectorAll('[data-ip-parcel]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    sec.querySelectorAll('[data-ip-parcel-body]').forEach((x) => { x.hidden = x.dataset.ipParcelBody !== b.dataset.ipParcel; });
    document.dispatchEvent(new Event('inside:rendered'));
  });
  scope.on('click', '[data-ip-qmode]', (e, b) => {
    const to = b.dataset.ipQmode;
    if (to === (view.qMode || 'obj')) return;
    view.qMode = to; view.assignAll = false; view.q = ''; draft = { key: '' }; detail = [];
    collapsed.clear(); resetList(); render();
  });
  scope.on('click', '[data-ip-qperson]', (e, b) => {
    view.assignPerson = b.dataset.ipQperson; view.assignDay = ''; view.assignAll = false; view.q = '';
    draft = { key: '' }; detail = []; collapsed.clear(); resetList(); render();
  });
  scope.on('click', '[data-ip-qperson-clear]', () => {
    view.assignPerson = ''; view.assignDay = ''; view.assignAll = false; view.q = '';
    draft = { key: '' }; detail = []; resetList(); render();
  });
  scope.on('click', '[data-ip-layer]', (e, b) => { if (view.layer === b.dataset.ipLayer) return; view.layer = b.dataset.ipLayer; swapAnim = true; redraw(); });
  scope.on('change', '[data-ip-qgroup]', (e, el) => { view.qGroup = el.value; collapsed.clear(); resetList(); redraw(); });
  scope.on('change', '[data-ip-qsort]', (e, el) => { view.qSort = el.value; view.qDir = 'asc'; resetList(); redraw(); });
  // Заголовок столбца очереди — порядок по нему; повторный щелчок — обратный.
  scope.on('click', '[data-ip-qsort-col]', (e, b) => {
    const k = b.dataset.ipQsortCol;
    view.qDir = view.qSort === k && view.qDir !== 'desc' ? 'desc' : 'asc';
    view.qSort = k; resetList(); redraw();
  });
  // Перетаскивание строки списка на клетку: из очереди — назначить (отмеченные целиком, если строка отмечена);
  // из «Назначено» — перенести на осмотрщика и день с отменой.
  let dragKeys = null;
  scope.on('dragstart', '[data-ip-row]', (e, tr) => {
    const k = tr.dataset.ipRow;
    dragKeys = { tab: view.tab, keys: checked.has(k) ? [...checked.keys()] : [k] };
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', dragKeys.keys.join('\n'));
    scope.$$('.ip-board').forEach((x) => x.classList.add('is-dragging'));
  });
  scope.on('dragend', '[data-ip-row]', () => { dragKeys = null; scope.$$('.is-dragging, .is-drop').forEach((x) => x.classList.remove('is-dragging', 'is-drop')); });
  scope.on('dragover', '[data-ip-load]', (e, b) => { if (!dragKeys) return; e.preventDefault(); e.dataTransfer.dropEffect = 'move'; b.classList.add('is-drop'); });
  scope.on('dragleave', '[data-ip-load]', (e, b) => b.classList.remove('is-drop'));
  scope.on('drop', '[data-ip-load]', (e, b) => {
    if (!dragKeys) return;
    e.preventDefault();
    const [name, day] = b.dataset.ipLoad.split('|');
    const { tab, keys } = dragKeys;
    dragKeys = null;
    if (tab === 'queue') {
      checked.clear();
      keys.forEach((k) => { const t = target(k); if (t) checked.set(k, t); });
      assignTo(name, day);
    } else moveWithUndo(keys, name, day, `Перенесено на ${name}, ${fmtDate(day)}`);
  });
  // «Табель»: месяц назад, вперёд, текущий (0).
  scope.on('click', '[data-ip-tmonth]', (e, b) => {
    const step = Number(b.dataset.ipTmonth);
    const [y, m] = (view.tabelYm || todayD.slice(0, 7)).split('-').map(Number);
    const d = new Date(y, m - 1 + step, 1);
    view.tabelYm = step ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}` : '';
    detail = []; render();
  });
  scope.on('click', '[data-ip-load-days]', (e, b) => { view.loadDays = Number(b.dataset.ipLoadDays) || 10; swapAnim = true; render(); });
  scope.on('click', '[data-ip-load-route]', (e, b) => {
    const [name, day] = b.dataset.ipLoadRoute.split('|');
    // Возврат из «Маршрута дня» — туда, откуда пришли (пользователь 07.12.2026: «Если мы перешли из табеля в маршрут
    // дня, необходимо возвращаться в табель... Почини пути возврата»): табель с тем же месяцем и выбранным днём.
    routeBack = view.person ? { person: name, tabel: false, personTab: view.personTab }
      : { person: name, tabel: true, allTab: view.allTab, detail: [...detail] };
    view.section = 'people'; view.person = name; view.personTab = 'route';
    route.person = name; route.day = day; routeReset(); route.homeMode = false; route.mode = 'day';
    detail = []; render();
  });
  scope.on('click', '[data-ip-load-assign]', (e, b) => {
    const [name, day] = b.dataset.ipLoadAssign.split('|');
    view.section = 'assign'; view.tab = 'queue'; view.qMode = 'person'; view.assignPerson = name; view.assignDay = day; view.assignAll = false;
    draft = { key: '' }; detail = []; resetList(); render();
  });
  scope.on('click', '[data-ip-assign-day-clear]', () => { view.assignDay = ''; view.assignAll = false; draft = { key: '' }; render(); });
  scope.on('click', '[data-ip-assign-fit]', () => { view.assignAll = !view.assignAll; resetList(); render(); });
  scope.on('click', '[data-ip-ptab]', (e, b) => {
    // Раздел меняется целиком — несохранённая правка профиля или авто пропала бы.
    if (scope.$$('[data-ip-c-bar]').some((x) => !x.hidden)) { host.toast('Сохраните или отмените изменения', 'warn'); return; }
    // В маршрут из карточки — возврат в тот же раздел карточки.
    if (b.dataset.ipPtab === 'route' && view.personTab !== 'route') routeBack = { person: view.person, tabel: false, personTab: view.personTab };
    view.personTab = b.dataset.ipPtab; jumpTo = ''; detail = []; render();
  });
  scope.on('click', '[data-ip-route-back]', () => {
    const back = routeBack && routeBack.person === view.person ? routeBack : null;
    routeBack = null; jumpTo = '';
    if (back && back.tabel) { view.person = ''; view.personTab = 'profile'; view.allTab = back.allTab || 'tabel'; detail = back.detail || []; render(); return; }
    view.personTab = back && back.personTab && back.personTab !== 'route' ? back.personTab : 'profile';
    detail = []; render();
  });
  scope.on('click', '[data-ip-atab]', (e, b) => { view.allTab = b.dataset.ipAtab; jumpTo = view.allTab; detail = []; render(); });
  scope.on('click', '[data-ip-c-save]', () => {
    const patch = {};
    scope.$$('[data-ip-c]').forEach((el) => { patch[el.dataset.ipC] = el.value.trim(); });
    scope.$$('[data-ip-c-radio]:checked').forEach((el) => { patch[el.dataset.ipCRadio] = el.value; });
    patch.fired = patch.fired === '1';
    // Поле «Доступ в кадастр» спрятано вместе с запросами (CAD_KADASTR_ON) — без него прежнее значение не трогается.
    if ('cadastre' in patch) patch.cadastre = patch.cadastre === '1';
    if (!patch.fired) patch.firedDate = '';
    patch.regions = scope.$$('[data-ip-c-region]:checked').flatMap((x) => zoneMembers(x.value));
    const time = (k) => { const el = scope.$(`[data-ip-c-time="${k}"]`); return el ? el.value : ''; };
    patch.schedule = { days: scope.$$('[data-ip-c-day]:checked').map((x) => +x.value), from: time('from') || '09:00', to: time('to') || '18:00' };
    const custom = { ...profileOf(view.person).custom };
    scope.$$('[data-ip-cf]').forEach((el) => { custom[el.dataset.ipCf] = el.value.trim(); });
    scope.$$('[data-ip-cf-radio]:checked').forEach((el) => { custom[el.dataset.ipCfRadio] = el.value === '1'; });
    patch.custom = custom;
    // Обязательные свои поля (ТЗ 1.2) — без значения профиль не сохраняется.
    const miss = allCustomFields().find((f) => f.required && !String(custom[f.id] ?? '').trim());
    if (miss) {
      host.toast(`Заполните поле «${miss.label}»`, 'warn');
      const el = scope.$(`[data-ip-cf="${miss.id}"]`);
      if (el) el.focus();
      return;
    }
    saveProfile(view.person, patch);
    dropDraft(wrapOf(scope.$('[data-ip-c-save]')));
    redraw();
    host.toast('Профиль сохранён', 'ok');
  });
  scope.on('click', '[data-ip-car-save]', () => {
    const car = {};
    scope.$$('[data-ip-car]').forEach((el) => { car[el.dataset.ipCar] = el.value.trim(); });
    scope.$$('[data-ip-car-radio]:checked').forEach((el) => { car[el.dataset.ipCarRadio] = el.value; });
    saveProfile(view.person, { car });
    dropDraft(wrapOf(scope.$('[data-ip-car-save]')));
    redraw();
    host.toast('Авто сохранено', 'ok');
  });
  scope.on('click', '[data-ip-cf-add]', () => {
    const v = (k) => { const el = scope.$(`[data-ip-cfn="${k}"]`); return el ? el.value.trim() : ''; };
    if (!v('label')) { scope.$('[data-ip-cf-err]').textContent = 'Укажите название'; scope.$('[data-ip-cfn="label"]').focus(); return; }
    if (v('kind') === 'list' && !v('options')) { scope.$('[data-ip-cf-err]').textContent = 'Укажите варианты через запятую'; return; }
    addCustomField({ label: v('label'), kind: v('kind'), options: v('options').split(',').map((x) => x.trim()), required: !!(scope.$('[data-ip-cfn-req]') || {}).checked });
    cfAdding = false;
    redraw();
    host.toast('Поле добавлено', 'ok');
  });
  scope.on('click', '[data-ip-cf-del]', (e, b) => {
    const was = removeCustomField(b.dataset.ipCfDel); redraw();
    if (was) undoToast(`Поле «${was[0].label}» удалено`, () => restoreCustomField(was), 'Поле возвращено');
  });
  scope.on('click', '[data-ip-cf-cancel]', () => { cfAdding = false; redraw(); });
  scope.on('click', '[data-ip-cf-open]', () => { cfAdding = true; redraw(); const f = scope.$('.ip-cfadd [data-ip-cfn="label"]'); if (f) f.focus(); });
  // «Варианты» — только у поля «выбор из списка».
  scope.on('change', '[data-ip-cfn="kind"]', (e, el) => { const box = scope.$('[data-ip-cf-optsbox]'); if (box) box.hidden = el.value !== 'list'; });
  scope.on('keydown', '.ip-cfadd [data-ip-cfn]', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); const b = scope.$('.ip-cfadd [data-ip-cf-add]'); if (b) b.click(); }
    if (e.key === 'Escape') { cfAdding = false; redraw(); }
  });
  // Правка профиля показывает строку сохранения; «Уволен» открывает дату
  // увольнения. Поля добавления отпуска сюда не относятся — они сохраняются
  // своей кнопкой.
  const profileDirty = (e, el) => {
    if (el.closest('[data-ip-ab-form]')) return;
    const bar = barOf(wrapOf(el));
    if (bar) bar.hidden = false;
    if (el.dataset.ipCRadio === 'fired') scope.$('[data-ip-cwrap="firedDate"]').hidden = el.value !== '1';
  };
  scope.on('input', '[data-ip-profile] input, [data-ip-profile] select', profileDirty);
  // Карта жилья: координаты из поля — на точку; переключатель — какую точку ставит щелчок.
  scope.on('input', '[data-ip-c="homeGps"], [data-ip-c="tempGps"]', (e, el) => { const m = scope.$('[data-ip-home-map]'); if (m && m._put) m._put(el.dataset.ipC); });
  // Колонка карты жилья открывается и закрывается без перерисовки — несохранённые правки карточки остаются.
  const setHomeSide = (on) => {
    homeSide = on;
    const split = scope.$('.ip-psplit');
    if (!split) return;
    split.classList.toggle('side', on);
    const aside = split.querySelector('.ip-hside');
    if (on) aside.removeAttribute('inert'); else aside.setAttribute('inert', '');
    scope.$$('[data-ip-hmap-open]').forEach((x) => x.setAttribute('aria-expanded', String(on)));
  };
  scope.on('click', '[data-ip-hmap-open]', (e, b) => {
    homeKind = b.dataset.ipHmapOpen;
    scope.$$('[data-ip-hmap-k]').forEach((x) => { const on = x.dataset.ipHmapK === homeKind; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    const was = homeSide;
    setHomeSide(true);
    const m = scope.$('[data-ip-home-map]');
    if (!was || !homeMap) { if (homeMap) { homeMap.remove(); homeMap = null; } mountHomeMap().then(() => setTimeout(() => homeMap && homeMap.resize(), 280)).catch((er) => console.warn('Карта жилья не нарисована', er)); }
    else if (m && m._fly) m._fly(homeKind);
  });
  scope.on('click', '[data-ip-hmap-close]', () => {
    setHomeSide(false);
    if (homeMap) setTimeout(() => { if (!homeSide && homeMap) { homeMap.remove(); homeMap = null; } }, 280);
  });
  scope.on('click', '[data-ip-hmap-k]', (e, b) => {
    homeKind = b.dataset.ipHmapK;
    scope.$$('[data-ip-hmap-k]').forEach((x) => { const on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-pressed', String(on)); });
    const m = scope.$('[data-ip-home-map]');
    if (m && m._fly) m._fly(homeKind);
  });
  scope.on('change', '[data-ip-profile] input, [data-ip-profile] select', profileDirty);
  scope.on('click', '[data-ip-c-cancel]', (e, b) => { dropDraft(wrapOf(b)); redraw(); });
  // «Чат» без номера не молчит: говорит, чего не хватает, и ставит курсор.
  scope.on('click', '[data-ip-wa-none]', () => {
    host.toast('Укажите телефон или номер WhatsApp и сохраните профиль', 'warn');
    scope.$('[data-ip-c="phone"]').focus();
  });
  scope.on('click', '[data-ip-ab-add]', () => {
    const v = (k) => { const el = scope.$(`[data-ip-ab="${k}"]`); return el ? el.value.trim() : ''; };
    if (!v('from')) { scope.$('[data-ip-ab-err]').textContent = 'Укажите дату начала'; scope.$('[data-ip-ab="from"]').focus(); return; }
    if (v('to') && v('to') < v('from')) { scope.$('[data-ip-ab-err]').textContent = 'Окончание раньше начала'; return; }
    addAbsence(view.person, { kind: v('kind'), from: v('from'), to: v('to'), note: v('note') });
    redraw();
    warnAbsence(view.person, v('from'), v('to'), 'Отсутствие добавлено');
  });
  scope.on('click', '[data-ip-ab-fix]', (e, b) => {
    const ab = profileOf(view.person).absences.find((x) => x.id === b.dataset.ipAbFix);
    if (ab) goReassign(view.person, absenceConflicts(view.person, ab.from, ab.to).map((a) => a.id));
  });
  scope.on('click', '[data-ip-ab-del]', (e, b) => {
    const who = view.person;
    const was = removeAbsence(who, b.dataset.ipAbDel); redraw();
    if (was) undoToast(`Отсутствие ${absenceLabel(was.kind)} удалено`, () => restoreAbsence(who, was), 'Отсутствие возвращено');
  });

  // --- панель подробностей ---
  const openDetail = (spec, push) => {
    const i = spec.indexOf(':');
    const kind = spec.slice(0, i); const id = spec.slice(i + 1);
    const sel = kind === 'day' ? { kind, day: id } : kind === 'person' ? { kind, name: id }
      : kind === 'report' ? { kind, name: id.split('|')[0], date: id.split('|')[1] } : { kind, id };
    detail = push ? [...detail, sel] : [sel];
    redraw();
  };
  // Щелчок в рабочей области — новый выбор; внутри панели — шаг вглубь.
  scope.on('click', '[data-ip-dp-open]', (e, el) => openDetail(el.dataset.ipDpOpen, !!el.closest('.ip-detail-pane')));
  scope.on('keydown', '[data-ip-dp-open]', (e, el) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openDetail(el.dataset.ipDpOpen, !!el.closest('.ip-detail-pane')); } });
  scope.on('click', '[data-ip-dp-back]', () => { detail = detail.slice(0, -1); redraw(); });
  scope.on('click', '[data-ip-dp-close]', (e, b) => leave(b.closest('.ip-detail-pane'), () => { detail = []; redraw(); }, 'anim-out-r'));
  scope.onDocument('keydown', (e) => { if (e.key === 'Escape' && detail.length && view.section === 'people') { detail = []; redraw(); } });
  scope.on('click', '[data-ip-dp-history]', (e, b) => {
    const [x, y] = b.dataset.ipDpHistory.split('|');
    view.section = 'history'; view.histPerson = y ? x : view.person; view.histFrom = view.histTo = y || x; detail = []; resetList(); render();
  });
  scope.on('click', '[data-ip-dp-edit]', (e, b) => { detail = []; gotoAssign(b.dataset.ipDpEdit); });

  // --- поиск и фильтры ---
  scope.on('input', '[data-ip-q]', (e, el) => { view.q = el.value; view.qs = { ...view.qs, [view.tab]: el.value }; view.shown = STEP; keepFocus('[data-ip-q]'); });
  scope.on('click', '[data-ip-q-clear]', () => { view.q = ''; view.qs = { ...view.qs, [view.tab]: '' }; render(); });
  // Гибкие отборы: значение фасета — отметка (повторный щелчок снимает),
  // диапазон — по изменению поля, «чип» — снять один, «Сбросить все».
  const refilter = (f) => { setFilter(f); view.shown = STEP; checked.clear(); redraw(); };
  const fclone = () => JSON.parse(JSON.stringify(curFilter()));
  scope.on('click', '[data-ip-ff]', (e, b) => {
    const f = fclone();
    const k = b.dataset.ipFf;
    const v = b.dataset.ipFv;
    const list = f.facets[k] || [];
    f.facets[k] = list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
    refilter(f);
  });
  scope.on('click', '[data-ip-type]', (e, b) => { const f = fclone(); const k = b.dataset.ipType; if (k) f.facets.type = [k]; else delete f.facets.type; refilter(f); });
  scope.on('click', '[data-ip-fclear]', (e, b) => { const f = fclone(); delete f.facets[b.dataset.ipFclear]; refilter(f); });
  scope.on('click', '[data-ip-frclear]', (e, b) => { const f = fclone(); delete f.ranges[b.dataset.ipFrclear]; refilter(f); });
  scope.on('click', '[data-ip-fmore]', (e, b) => { const k = b.dataset.ipFmore; if (facetMore.has(k)) facetMore.delete(k); else facetMore.add(k); redraw(); });
  // Поле диапазона шлёт change и при уходе фокуса — в том числе когда
  // перерисовка сама убирает поле; перерисовка внутри перерисовки роняла
  // разметку («node to be removed is no longer a child», матрица 13.10.2026).
  // Поэтому — на следующем такте и только если отбор правда изменился.
  scope.on('change', '[data-ip-fr]', (e, el) => {
    const f = fclone();
    const k = el.dataset.ipFr;
    const r = f.ranges[k] ? [...f.ranges[k]] : ['', ''];
    const i = +el.dataset.ipFrI;
    if ((r[i] || '') === el.value) return;
    r[i] = el.value;
    f.ranges[k] = r;
    setTimeout(() => refilter(f), 0);
  });
  scope.on('click', '[data-ip-chip-x]', (e, b) => {
    const [kind, k, v] = b.dataset.ipChipX.split('|');
    const f = fclone();
    if (kind === 'range') delete f.ranges[k];
    else f.facets[k] = (f.facets[k] || []).filter((x) => x !== v);
    refilter(f);
  });
  scope.on('click', '[data-ip-freset]', () => refilter({ facets: {}, ranges: {} }));
  scope.on('click', '[data-ip-ftoggle]', () => { facetsOpen = !facetsOpen; redraw(); });
  scope.on('click', '[data-ip-hide]', (e, b) => { if (b.dataset.ipHide === 'list') hideList = !hideList; else hidePane = !hidePane; redraw(); });

  let splitDrag = null;
  scope.on('pointerdown', '[data-ip-split]', (e, el) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const page = scope.$('.ip-page');
    splitDrag = { which: el.dataset.ipSplit, id: e.pointerId, rect: page.getBoundingClientRect(), gap: parseFloat(getComputedStyle(page).getPropertyValue('--isle-gap')) || 10 };
    el.setPointerCapture(e.pointerId);
    page.classList.add('is-splitting');
  });
  scope.onDocument('pointermove', (e) => {
    const d = splitDrag;
    if (!d || e.pointerId !== d.id) return;
    const px = d.which === 'list' ? e.clientX - d.rect.left - d.gap : d.rect.right - d.gap - e.clientX;
    setSplit(d.which, px, false);
  });
  const splitEnd = (e) => {
    const d = splitDrag;
    if (!d || e.pointerId !== d.id) return;
    splitDrag = null;
    const page = scope.$('.ip-page');
    if (page) page.classList.remove('is-splitting');
    setSplit(d.which, splitSaved[d.which], true);
    if (scene.map) scene.map.resize();
  };
  scope.onDocument('pointerup', splitEnd);
  scope.onDocument('pointercancel', splitEnd);
  scope.on('dblclick', '[data-ip-split]', (e, el) => { setSplit(el.dataset.ipSplit, 0); });
  scope.on('keydown', '[data-ip-split]', (e, el) => {
    const which = el.dataset.ipSplit;
    const [min, max] = splitRange(which);
    const cur = splitWidth(which);
    // Стрелка — в сторону движения края: у списка край справа, у панели — слева.
    const grow = which === 'list' ? 1 : -1;
    const step = e.shiftKey ? 64 : 16;
    let px = null;
    if (e.key === 'ArrowRight') px = cur + step * grow;
    else if (e.key === 'ArrowLeft') px = cur - step * grow;
    else if (e.key === 'Home') px = min;
    else if (e.key === 'End') px = max;
    else if (e.key === 'Enter') {
      e.preventDefault();
      if (which === 'list') hideList = !hideList; else hidePane = !hidePane;
      redraw();
      return;
    }
    if (px === null) return;
    e.preventDefault();
    setSplit(which, px);
  });

  // --- ширина панелей «Назначений» ------------------------------------------
  //
  // Указание пользователя 14.10.2026: «надо бы сделать размеры панелей
  // регулируемыми». Шаблон W3C «Window Splitter»: разделитель на внутреннем
  // краю панели (role="separator", ширина в aria-valuenow); мышью — тянуть,
  // двойной щелчок — исходная ширина; клавиатурой — ←/→ по 16 px (с Shift —
  // 64), Home/End — наименьшая/наибольшая, Enter — скрыть панель (как ‹ ›).
  // Пределы держат карту между панелями видимой.
  // ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: ширины — личная настройка, здесь в памяти
  // браузера; на сервере — в настройках учётной записи (тогда переезжают
  // с человеком на другой компьютер) или так же локально — развилка.
  function splitHTML(which) {
    const w = splitWidth(which);
    const [min, max] = splitRange(which);
    return `<div class="ip-split ip-split-${which === 'list' ? 'l' : 'r'}" role="separator" tabindex="0" aria-orientation="vertical"
      aria-label="${which === 'list' ? 'Ширина списка' : 'Ширина панели назначения'}" aria-valuemin="${min}" aria-valuemax="${max}" aria-valuenow="${w}"
      title="Тянуть — ширина, двойной щелчок — как было" data-ip-split="${which}"></div>`;
  }

  // Наборы отборов: применить, обновить, сохранить как новый, удалить.
  scope.on('click', '[data-ip-set]', (e, b) => {
    const x = (view.sets[view.tab] || []).find((y) => y.id === b.dataset.ipSet);
    if (!x) return;
    view.setCur = { ...view.setCur, [view.tab]: x.id };
    refilter(JSON.parse(JSON.stringify(x.f)));
  });
  scope.on('click', '[data-ip-set-update]', () => {
    const id = view.setCur[view.tab];
    view.sets = { ...view.sets, [view.tab]: (view.sets[view.tab] || []).map((x) => (x.id === id ? { ...x, f: fclone() } : x)) };
    redraw();
    host.toast('Набор обновлён', 'ok');
  });
  scope.on('click', '[data-ip-set-new]', () => { setNaming = true; redraw(); const el = scope.$('[data-ip-set-name]'); if (el) el.focus(); });
  const saveSet = () => {
    const el = scope.$('[data-ip-set-name]');
    const name = el ? el.value.trim() : '';
    if (!name) { if (el) { el.focus(); el.setAttribute('aria-invalid', 'true'); } return; }
    const id = 'set-' + Date.now().toString(36);
    view.sets = { ...view.sets, [view.tab]: [...(view.sets[view.tab] || []), { id, name, f: fclone() }] };
    view.setCur = { ...view.setCur, [view.tab]: id };
    setNaming = false;
    redraw();
    host.toast(`Набор «${name}» сохранён`, 'ok');
  };
  scope.on('click', '[data-ip-set-save]', saveSet);
  scope.on('keydown', '[data-ip-set-name]', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); saveSet(); }
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); setNaming = false; redraw(); }
  });
  scope.on('click', '[data-ip-set-del]', (e, b) => {
    const id = b.dataset.ipSetDel;
    const gone = (view.sets[view.tab] || []).find((x) => x.id === id);
    view.sets = { ...view.sets, [view.tab]: (view.sets[view.tab] || []).filter((x) => x.id !== id) };
    if (view.setCur[view.tab] === id) view.setCur = { ...view.setCur, [view.tab]: '' };
    redraw();
    if (gone) host.toast(`Набор «${gone.name}» удалён`, 'ok');
  });
  // Группы: свернуть, отметить целиком.
  scope.on('click', '[data-ip-gtoggle]', (e, b) => { const k = b.dataset.ipGtoggle; if (collapsed.has(k)) collapsed.delete(k); else collapsed.add(k); redraw(); });
  // «Назначено»: все назначения выбранного осмотрщика (или все показанные) — одной галочкой.
  scope.on('change', '[data-ip-aall]', (e, el) => {
    scope.$$('[data-ip-acheck]').forEach((x) => { if (el.checked) checked.set(x.dataset.ipAcheck, null); else checked.delete(x.dataset.ipAcheck); });
    redraw();
  });
  scope.on('change', '[data-ip-all]', (e, el) => {
    scope.$$('[data-ip-check]').forEach((x) => { const k = x.dataset.ipCheck; if (el.checked) checked.set(k, target(k)); else checked.delete(k); });
    if (checked.size) detail = [];
    redraw();
  });
  scope.on('change', '[data-ip-gcheck]', (e, el) => {
    const place = el.dataset.ipGcheck;
    scope.$$('tbody.ip-grp-body').forEach((tb) => {
      const head = tb.querySelector('[data-ip-gcheck]');
      if (!head || head.dataset.ipGcheck !== place) return;
      tb.querySelectorAll('[data-ip-check]').forEach((x) => { const k = x.dataset.ipCheck; if (el.checked) checked.set(k, target(k)); else checked.delete(k); });
    });
    // Свёрнутая группа: отмечаем по данным, а не по строкам на экране.
    if (collapsed.has(place)) applyFilter(queueBase(all).filter(objInSlice), QUEUE_FACETS, QUEUE_RANGES, view.qf, view.q).filter((s) => groupKey(s) === place).forEach((s) => { const k = s.typeId + '|' + s.id; if (el.checked) checked.set(k, target(k)); else checked.delete(k); });
    redraw();
  });
  scope.on('change', '[data-ip-adcheck]', (e, el) => {
    const addr = el.dataset.ipAdcheck;
    assignedRows(all, { q: '' }).filter(({ a, s }) => objInSlice(s) && ofMineOnly(a.person) && (view.aPerson === '*' || a.person === view.aPerson) && addrKey(s) === addr)
      .forEach(({ a }) => { if (el.checked) checked.set(a.id, null); else checked.delete(a.id); });
    redraw();
  });
  scope.on('change', '[data-ip-acheck]', (e, el) => { const id = el.dataset.ipAcheck; if (el.checked) checked.set(id, null); else checked.delete(id); redraw(); });
  // «Переназначить все…» в строке группы.
  scope.on('click', '[data-ip-rg]', (e, b) => { reassignGroup = b.dataset.ipRg; redraw(); });
  scope.on('click', '[data-ip-peek-open]', (e, b) => openAssigned(b.dataset.ipPeekOpen));
  scope.on('click', '[data-ip-aperson]', (e, b) => {
    // Переход между уровнями — свой поиск: на первом — по фамилии, на втором — по объектам.
    view.aPerson = b.dataset.ipAperson; view.q = ''; reassignGroup = ''; checked.clear(); current = ''; render();
  });
  scope.on('change', '[data-ip-asort]', (e, el) => { view.aSort = el.value; redraw(); });
  scope.on('click', '[data-ip-rg-cancel]', () => { reassignGroup = ''; redraw(); });
  scope.on('click', '[data-ip-rg-ok]', (e, b) => {
    const to = scope.$('[data-ip-rg-person]').value;
    if (!to) { scope.$('[data-ip-rg-person]').focus(); return; }
    const ids = allAssignments().filter((a) => a.person === b.dataset.ipRgOk && ['assigned', 'progress'].includes(a.state)).map((a) => a.id);
    reassignGroup = '';
    moveWithUndo(ids, to, '', `Переназначено ${b.dataset.ipRgOk} → ${to}`);
  });
  // Массовые действия над отмеченными.
  scope.on('click', '[data-ip-dl-set]', () => {
    const d = scope.$('[data-ip-dl-date]').value;
    const keys = [...checked.keys()];
    const before = keys.map((k) => { const [t, id] = k.split('|'); return [k, deadlineOf(t, id) || '']; });
    setDeadline(keys, d);
    redraw();
    undoToast(d ? `Срок ${d.split('-').reverse().join('.')} поставлен: ${keys.length}` : `Срок снят: ${keys.length}`,
      () => before.forEach(([k, was]) => setDeadline([k], was)), `Срок возвращён: ${keys.length}`);
  });
  // Перенос и переназначение — с отменой (ТЗ 17.11.2026: «массовые действия с отменой»). Переназначение в
  // ядре — снятие и новое назначение, поэтому отмена — обратное переназначение; в истории видны оба шага.
  // «Отменить» после действия — у всех действий регионала одинаково (решение пользователя 05.11.2026 «Отмена после
  // действия»; аудит 24.11.2026 — у части действий не было ни подтверждения, ни отмены).
  const undoToast = (text, undo, undone) => host.toast(text, 'ok', { action: { label: 'Отменить', run: () => { undo(); redraw(); host.toast(undone, 'ok'); } } });
  function moveWithUndo(ids, person, day, what) {
    const before = ids.map((id) => allAssignments().find((a) => a.id === id)).filter((a) => a && isLive(a))
      .map((a) => ({ id: a.id, person: a.person, date: a.plannedAt || '' }));
    if (!before.length) return;
    let refused = 0;
    const after = before.map((x) => {
      const n = person && person !== x.person ? reassignMany([x.id], person)[0] : null;
      if (person && person !== x.person && !n) refused += 1;
      return { ...x, now: n ? n.id : x.id };
    });
    if (refused) host.toast(`${person}: уволен к плановой дате — не переназначено ${refused}`, 'warn');
    if (day) moveDateMany(after.map((x) => x.now), day);
    checked.clear(); current = ''; redraw();
    host.toast(`${what}: ${after.length}`, 'ok', { action: { label: 'Отменить', run: () => {
      after.forEach((x) => {
        const back = person && person !== x.person ? reassignMany([x.now], x.person)[0] : allAssignments().find((a) => a.id === x.now);
        if (back && back.plannedAt !== x.date) moveDateMany([back.id], x.date);
      });
      redraw();
      host.toast(`Отменено: ${after.length}`, 'ok');
    } } });
  }
  scope.on('click', '[data-ip-ba-reassign]', () => {
    const to = scope.$('[data-ip-ba-person]').value;
    if (!to) { scope.$('[data-ip-ba-person]').focus(); return; }
    moveWithUndo([...checked.keys()], to, '', `Переназначено → ${to}`);
  });
  scope.on('click', '[data-ip-ba-move]', () => {
    const d = scope.$('[data-ip-ba-date]').value;
    if (!d) { scope.$('[data-ip-ba-date]').focus(); return; }
    moveWithUndo([...checked.keys()], '', d, `Перенесено на ${d.split('-').reverse().join('.')}`);
  });
  scope.on('click', '[data-ip-ba-remove]', () => {
    const n = checked.size; const was = unassignMany([...checked.keys()]); checked.clear(); current = ''; redraw();
    // Без подтверждения, но с отменой сразу после (решение пользователя 05.11.2026).
    host.toast(`Снято назначений: ${n}`, 'ok', { action: { label: 'Отменить', run: () => { restoreMany(was); redraw(); host.toast(`Возвращено назначений: ${was.length}`, 'ok'); } } });
  });
  // Панель: «Кого назначить», день из полосы, осмотрщик и дата в полях, срок.
  // Выбор человека из подбора ставит его лучший день, если дата ещё не выбрана.
  scope.on('click', '[data-ip-pick-person]', (e, b) => {
    draft.person = b.dataset.ipPickPerson;
    draft.co = (draft.co || []).filter((p) => p !== draft.person);
    if (!draft.date && b.dataset.ipPickDay) draft.date = b.dataset.ipPickDay;
    redraw();
  });
  // Поиск осмотрщика в окне назначения: список перестраивается, поле остаётся в фокусе с тем же курсором.
  scope.on('input', '[data-ip-who-q]', (e, el) => {
    whoQ = el.value;
    const at = el.selectionStart;
    redraw('[data-ip-who-q]');
    const f = scope.$('[data-ip-who-q]');
    if (f) { f.focus(); f.setSelectionRange(at, at); }
  });
  scope.on('click', '[data-ip-who-q-clear]', () => { whoQ = ''; redraw('[data-ip-who-q]'); });
  scope.on('change', '[data-ip-f-person]', (e, el) => { draft.person = el.value; draft.co = (draft.co || []).filter((p) => p !== el.value); redraw('.ip-pane [data-ip-f-person]'); });
  // «Вместе с» — совместный осмотр (assignPane.js, coHTML).
  scope.on('change', '[data-ip-co-add]', (e, el) => { if (el.value) draft.co = [...new Set([...(draft.co || []), el.value])]; redraw('.ip-pane [data-ip-co-add]'); });
  scope.on('click', '[data-ip-co-toggle]', (e, b) => {
    const n = b.dataset.ipCoToggle;
    const co = draft.co || [];
    draft.co = co.includes(n) ? co.filter((p) => p !== n) : [...co, n];
    redraw('.ip-pane [data-ip-who-q]');
  });
  scope.on('click', '[data-ip-co-x]', (e, b) => { draft.co = (draft.co || []).filter((p) => p !== b.dataset.ipCoX); redraw('.ip-pane [data-ip-co-add]'); });
  scope.on('change', '[data-ip-f-date]', (e, el) => { draft.date = el.value; redraw('.ip-pane [data-ip-f-date]'); });
  scope.on('change', '[data-ip-lay]', (e, el) => { if (draft.lay) draft.lay[el.dataset.ipLay] = el.value; });
  scope.on('click', '[data-ip-relayout]', () => { draft.lay = null; redraw(); });
  // Крайний срок — в черновик; ставится вместе с «Назначить» / «Сохранить» (аудит 24.11.2026: сохранялся сразу при
  // выборе даты, без кнопки и без отмены).
  const deadlineKeys = () => (view.tab === 'queue' && checked.size > 1 ? [...checked.keys()]
    : (() => { const a = paneAssign(); return [a ? a.typeId + '|' + a.ocId : current]; })());
  scope.on('change', '[data-ip-f-deadline]', (e, el) => { draft.deadline = el.value; });
  scope.on('change', '[data-ip-hperson]', (e, el) => { view.histPerson = el.value; view.shown = STEP; render(); });
  scope.on('change', '[data-ip-kind]', (e, el) => { view.histKind = el.value; view.shown = STEP; render(); });
  scope.on('change', '[data-ip-hist-new]', (e, el) => { view.histNew = el.checked; view.shown = STEP; render(); });
  scope.on('click', '[data-ip-day-clear]', () => { view.histFrom = ''; view.histTo = ''; view.shown = STEP; render(); });
  scope.on('change', '[data-ip-hrange]', (e, el) => {
    view[el.dataset.ipHrange === 'from' ? 'histFrom' : 'histTo'] = el.value;
    // «С» позже «по» — границы меняются местами, а не дают пустой список.
    if (view.histFrom && view.histTo && view.histFrom > view.histTo) [view.histFrom, view.histTo] = [view.histTo, view.histFrom];
    view.shown = STEP; render();
  });
  scope.on('click', '[data-ip-more]', () => { view.shown = Math.max(view.shown, STEP) + STEP; redraw(); });

  // --- строки: щелчок — в панель, флажок — в отметки ---
  // Shift+щелчок по строке не выделяет текст страницы.
  scope.on('mousedown', '[data-ip-row]', (e) => { if (e.shiftKey) e.preventDefault(); });
  scope.on('click', '[data-ip-row]', (e, tr) => {
    if (e.target.closest('.c-check, [data-ip-expand]')) return;
    current = tr.dataset.ipRow;
    // Очередь: щелчок — выбрать только эту строку, Ctrl+щелчок — добавить к выбору или снять (как точки карты),
    // Shift+щелчок — диапазон от прошлого щелчка (пользователь 07.12.2026: «Клик не только по чекбоксу для
    // множественного выбора»). «Назначено» выбранного осмотрщика — так же: щелчок отмечает, повторный снимает.
    const q = view.section === 'assign' && view.tab === 'queue';
    const aq = view.section === 'assign' && view.tab === 'assigned' && !!view.aPerson;
    if ((q || aq) && e.shiftKey && pickAnchor) {
      const ks = scope.$$('tr[data-ip-row]').map((r) => r.dataset.ipRow);
      const i = ks.indexOf(pickAnchor);
      const j = ks.indexOf(current);
      if (i >= 0 && j >= 0) {
        ks.slice(Math.min(i, j), Math.max(i, j) + 1).forEach((x) => checked.set(x, q ? target(x) : null));
      }
    } else if (q) { pickKey(current); pickAnchor = current; }
    else if (aq) { if (checked.has(current)) checked.delete(current); else checked.set(current, null); pickAnchor = current; }
   
    if (view.section === 'assign') detail = [];
    redraw();
  });
  scope.on('change', '[data-ip-check]', (e, el) => {
    const k = el.dataset.ipCheck;
    if (el.checked) checked.set(k, target(k)); else checked.delete(k);
    if (checked.size) detail = [];   // отмечают — чтобы назначить: справа панель назначения
    redraw();
  });
  scope.on('click', '[data-ip-bulk-clear]', () => { checked.clear(); planPop = false; redraw(); });
  // Рамка «Планирования»: попап назначения, карта, подробности строки.
  scope.on('click', '[data-ip-plan-pop]', () => { planPop = !planPop; redraw(); });
  scope.on('click', '[data-ip-pick-clear]', () => { checked.clear(); pickAnchor = ''; planPop = false; redraw(); });
  scope.on('click', '[data-ip-maptoggle]', () => { view.planMap = !view.planMap; render(); });
  scope.on('click', '[data-ip-expand]', (e, b) => { const k = b.dataset.ipExpand; if (opened.has(k)) opened.delete(k); else opened.add(k); redraw(); });
  scope.onDocument('keydown', (e) => { if (e.key === 'Escape' && planPop) { planPop = false; redraw(); } });
  scope.on('click', '[data-ip-unpick]', (e, b) => { checked.delete(b.dataset.ipUnpick); redraw(); });

  // --- панель назначения ---
  scope.on('change', '[data-ip-f-whole]', (e, el) => { const box = el.closest('[data-ip-scope]').querySelector('.ip-oi'); if (box) box.hidden = el.checked; });
  // Состав по объекту — строка с отмеченным обновляется сразу; «Тот же состав» — свой состав «вместе с» скрыт.
  scope.on('change', '.ip-pane [data-ip-scope] input', (e, el) => scopeSumOf(el.closest('[data-ip-scope]')));
  scope.on('change', '[data-ip-same]', (e, el) => { const b = el.closest('[data-ip-coset]').querySelector('.ip-coset-body'); if (b) b.hidden = el.checked; });
  // «Привести к составу» — отметить ОИ досрочного направления (пусто — объект целиком); сохраняет регионал кнопкой панели.
  scope.on('click', '[data-ip-early-sync]', (e, b) => {
    const ids = new Set(b.dataset.ipEarlySync.split(',').filter(Boolean));
    const whole = scope.$('[data-ip-f-whole]');
    if (whole) whole.checked = !ids.size;
    scope.$$('.ip-pane [data-ip-f-oi]').forEach((el) => { if (!el.disabled) el.checked = ids.has(el.dataset.ipFOi); });
    const box = scope.$('.ip-oi');
    if (box && whole) box.hidden = whole.checked;
    host.toast('Состав отмечен — сохраните назначение', 'ok');
  });
  scope.on('click', '[data-ip-f-ok]', () => {
    const paneEl = scope.$('.ip-pane');
    const prev = paneAssign();
    const targets = prev ? [target(prev.typeId + '|' + prev.ocId)]
      : checked.size > 1 ? [...checked.values()] : [target(oneKey())];
    // Срок и его объекты — до назначения: assign перерисовывает экран и сбрасывает черновик панели.
    const dl = draft.deadline;
    const dlKeys = deadlineKeys();
    const res = submitPane(paneEl, { targets: targets.filter(Boolean), prev });
    if (res.error) {
      scope.$('[data-ip-err]').textContent = res.error;
      if (res.focus && scope.$(res.focus)) scope.$(res.focus).focus();
      return;
    }
    if (dl !== undefined) { setDeadline(dlKeys, dl); delete draft.deadline; }
    checked.clear();
    planPop = false;
    draft.co = [];
    redraw();
    const co = res.co && res.co.length ? res.co : [];
    host.toast(prev ? `Назначение сохранено${co.length ? ` · вместе с: ${co.join(', ')}` : ''}`
      : co.length ? `Назначено: ${[res.person, ...co].join(', ')}` : `Назначено: ${res.person} · объектов ${res.made.length}`, 'ok');
  });
  scope.on('click', '[data-ip-remove]', () => {
    const id = current;
    const was = unassignMany([id]);
    current = ''; planPop = false; redraw();
    undoToast('Назначение снято', () => restoreMany(was), 'Назначение возвращено');
  });
  // ТС — другому осмотрщику (assignPane.js, tsPassHTML).
  scope.on('click', '[data-ip-ts-pass]', (e, b) => { tsPass = { assignId: current, oiId: b.dataset.ipTsPass, err: '' }; redraw(); });
  scope.on('click', '[data-ip-ts-cancel]', () => { tsPass = null; redraw(); });
  scope.on('click', '[data-ip-ts-go]', () => {
    if (!tsPass) return;
    const sel = scope.$('[data-ip-ts-person]');
    const person = sel ? sel.value : '';
    if (!person) {
      tsPass.err = 'Выберите осмотрщика';
      redraw();
      const again = scope.$('[data-ip-ts-person]');
      if (again) again.focus();
      return;
    }
    const b = transferOi(tsPass.assignId, tsPass.oiId, person);
    tsPass = null;
    redraw();
    host.toast(b ? `ТС передано: ${person}` : 'Передать не удалось — назначение уже не действует', b ? 'ok' : 'warn');
  });

  const onChange = () => { gpsCache.clear(); if (!gridSaving) redraw(); };
  window.addEventListener('inside:inspections', onChange);
  window.addEventListener('inside:redraw', onChange);

  applyRoute(host.route);
  render();
  // Смена роли в меню пользователя — экран открывается или закрывается сразу.
  let roleWas = session.state.role;
  const offRole = session.subscribe(() => { if (session.state.role !== roleWas) { roleWas = session.state.role; render(); } });
  return {
    onRoute(next) { if (applyRoute(next)) { detail = routeDetail; cadDraft = null; resetList(); } render(); },
    destroy() {
      scene.dead = true;
      destroyStats();
      hidePop();
      datePick.destroy();
      photoPop.destroy();
      window.removeEventListener('resize', onResize);
      barObs.disconnect();
      islesObs.disconnect();
      if (scene.obs) { scene.obs.disconnect(); scene.obs = null; }
      if (scene.map) { scene.map.remove(); scene.map = null; }
      if (scene.el) { scene.el.remove(); scene.el = null; }
      document.body.classList.remove('ip-sheet-open');
      window.removeEventListener('inside:inspections', onChange);
      window.removeEventListener('inside:redraw', onChange);
      offRole();
    },
  };
}
