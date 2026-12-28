// Состояние реестра. Всё, что влияет на выборку, живёт в адресе:
// ссылку на подборку можно переслать коллеге.

// Роли соответствуют этапам конвейера ОЦ (см. STAGE_INDEX в table.js):
// ЦОД заполняет и удостоверяет → осмотрщик осматривает → оценщик оценивает.
// «От учреждения» — сторона-заказчик, по этапам объект не ведёт.
// «Администратор» видит панель логов изменений в карточке ОЦ (см.
// kernel/auditLog.js) — в остальном права как у «любая роль».
// Сам список ролей и текущая роль/пользователь — общие с карточками ОЦ
// всех 5 модулей (kernel/session.js), поэтому смена роли здесь сразу
// видна и внутри карточек.
import { loadPageSize } from '../../kit/kernel/dataTable.js';
import { session, ROLES } from '../../kernel/session.js';
import { localIso } from '../../kernel/fmt.js';

export { ROLES };

// Что роли можно делать в реестре — какие срезы «мне…» видны и какие
// действия доступны. «any» и «admin» — видно как администратору.
const ROLE_PERMS = {
  any: { slices: ['my-insp', 'my-appr', 'my-cod', 'my-cod-insp', 'my-cod-scans', 'my-all'], create: true, setStatus: true, early: true },
  insp: { slices: ['my-insp', 'my-all'], create: false, setStatus: false, early: false },
  appr: { slices: ['my-appr', 'my-all'], create: false, setStatus: false, early: false },
  cod: { slices: ['my-cod', 'my-cod-insp', 'my-cod-scans', 'my-all'], create: true, setStatus: true, early: true },
  // Региональный менеджер назначает осмотры на экране осмотров (ТЗ панели осмотров, 12.10.2026); осмотрщик в реестре —
  // только сведения (ответ 08.12.2026: «Это теперь сугубо информационное поле. Назначения идут от регионалов.»);
  // объекты не заводит и статус не ставит — «Осмотрен» ставит ЦОД.
  // Досрочно на осмотр направляют ЦОД и регионал (ответ пользователя 23.11.2026, kernel/earlyInspection.js).
  rm: { slices: ['my-all'], create: false, setStatus: false, early: true },
  gov: { slices: ['my-all'], create: true, setStatus: false, early: false },
  admin: { slices: ['my-insp', 'my-appr', 'my-cod', 'my-cod-insp', 'my-cod-scans', 'my-all'], create: true, setStatus: true, early: true },
};

export function rolePerms(key) {
  return ROLE_PERMS[key] || ROLE_PERMS.any;
}

export function roleHint(key) {
  const r = ROLES.find((x) => x.key === key);
  return r ? r.hint : '';
}

export const FLAG_LABELS = {
  specials: 'есть особенности',
  pendingNotes: 'есть невып. заметки',
  mlUnverified: 'ML без проверки',
  defects: 'расхождение ТП/фото',
  ml: 'импорт ML',
  earlySent: 'досрочно на осмотр',
  earlyDone: 'осмотрен досрочно',
};

// Столбцы реестра. width — ширина ПО УМОЛЧАНИЮ: изменённую вручную держит
// state.colWidths, механика общая для всех таблиц (kernel/columns.js).
// Столбец «Адрес» с width: 0 — тянущийся, он забирает остаток строки.
export const COLUMNS = [
  // Столбец показывает коды всей записи одной строкой: свой код и коды объектов
  // имущества, свёрнутые по общему началу — «1-47-56-1684-(4120, 4123)»
  // (решение пользователя 05.09.2026). Ширина рассчитана на такую запись; что
  // не поместилось, сокращается многоточием, полное значение — в подсказке.
  { key: 'eni', label: 'Код ЕНИ', width: 156, minWidth: 134, mono: true, sort: 'eni' },
  // «Объект» — две строки: адрес и под ним тип · учреждение (канва главной
  // 01.10.2026): отдельные столбцы типа и учреждения при ширине 1280–1440
  // сжимали адрес до нечитаемого. Они остаются в меню столбцов.
  { key: 'title', label: 'Адрес', width: 0, minWidth: 250, sort: 'title' },
  // Шире прежнего: к типу приписывается тип земель записи — «Земельный
  // участок · с/х» (уточнение пользователя 05.09.2026).
  // Тип, статус и учреждение уже прежнего: с 23.11.2026 они в столбцах по умолчанию (вид рабочей системы), и адрес
  // не должен сжиматься до нечитаемого; длинное — многоточием, полностью — в подсказке.
  { key: 'typeLabel', label: 'Тип ОЦ', width: 150, minWidth: 120 },
  // Статус — меткой с точкой.
  { key: 'status', label: 'Статус', width: 176, minWidth: 120, sort: 'status' },
  { key: 'institution', label: 'Учреждение', width: 150 },
  { key: 'city', label: 'Город / район', width: 130 },
  // Новые столбцы (Л1.5, Л1.8, Л1.9, Л1.10). По умолчанию скрыты — иначе
  // таблица при первом открытии перегружена; включаются в меню столбцов.
  { key: 'podved', label: 'Подвед', width: 160 },
  { key: 'landArea', label: 'Площадь ЗУ, м²', width: 112, align: 'right', sort: 'landArea' },
  { key: 'owners', label: 'Собственники', width: 160 },
  { key: 'users', label: 'Пользователи', width: 150 },
  // Сортировка по флажкам: наверх поднимаются отмеченные (решение
  // пользователя 28.08.2026).
  { key: 'tags', label: 'Теги', width: 150, sort: 'specials' },
  { key: 'area', label: 'Площадь, м²', width: 104, align: 'right', sort: 'area' },
  { key: 'oiCount', label: 'ОИ', width: 46, align: 'right', sort: 'oiCount' },
  { key: 'photos', label: 'Фото', width: 56, align: 'right' },
  { key: 'docs', label: 'Док.', width: 52, align: 'right' },
  { key: 'notes', label: 'Заметки', width: 74, align: 'right', sort: 'pendingNotes' },
  { key: 'insp', label: 'Осмотрщик', width: 150 },
  { key: 'appr', label: 'Оценщик', width: 150 },
  { key: 'updatedAt', label: 'Обновлён', width: 98, sort: 'updatedAt' },
];

// По умолчанию — как в рабочей системе (снимок пользователя 23.11.2026): код, адрес, тип, статус, учреждение,
// площадь, ОИ, заметки, осмотрщик, обновлён; строки — плотные, в одну строку.
export const DEFAULT_COLUMNS = ['eni', 'title', 'typeLabel', 'status', 'institution', 'area', 'oiCount', 'notes', 'insp', 'updatedAt'];

// Столбцы вкладки «Движимое» (ТС, механизмы и оборудование): у них нет ЕНИ,
// площади и объектов имущества, зато есть номер, позиции, количество и
// балансовая стоимость (задача пользователя 01.10.2026: «По категориям свои»).
export const COLUMNS_MOV = [
  { key: 'title', label: 'Наименование', width: 0, sort: 'title' },
  { key: 'regNo', label: 'Рег. / инв. №', hint: 'Регистрационный номер ТС или название списка механизмов (счёт ББ, МОЛ)', width: 136, mono: true },
  { key: 'typeLabel', label: 'Тип ОЦ', width: 176, minWidth: 140 },
  { key: 'status', label: 'Статус', width: 212, minWidth: 120, sort: 'status' },
  { key: 'institution', label: 'Учреждение', width: 150 },
  { key: 'positions', label: 'Позиций', width: 90, minWidth: 80, align: 'right', sort: 'positions' },
  { key: 'qty', label: 'Кол-во, шт.', hint: 'Количество, шт.', width: 104, minWidth: 92, align: 'right', sort: 'qty' },
  { key: 'cost', label: 'Бал. стоим., сом', hint: 'Балансовая стоимость, сом', width: 146, minWidth: 128, align: 'right', sort: 'cost' },
  { key: 'notes', label: 'Заметки', width: 74, align: 'right', sort: 'pendingNotes' },
  { key: 'insp', label: 'Осмотрщик', width: 140 },
  { key: 'appr', label: 'Оценщик', width: 140 },
  { key: 'owners', label: 'Собственники', width: 160 },
  { key: 'updatedAt', label: 'Обновлён', width: 98, sort: 'updatedAt' },
];

export const DEFAULT_COLUMNS_MOV = ['title', 'regNo', 'status', 'positions', 'qty', 'cost', 'insp', 'updatedAt'];

// Реестр: «estate» — недвижимое, «vehicle» — транспорт, «mech» — оборудование. Три пункта меню вместо вкладок
// «Недвижимое / Движимое» (как в рабочей системе, пользователь 23.11.2026); прежний адрес ?tab=movable — «Транспорт».
export const TABS = [
  { key: 'estate', label: 'Недвижимое', nav: 'oc-estate' },
  { key: 'vehicle', label: 'Транспорт', nav: 'oc-vehicle' },
  { key: 'mech', label: 'Оборудование', nav: 'oc-mech' },
];
export const tabOf = (key) => TABS.find((t) => t.key === key) || TABS[0];
// Движимое (ТС и оборудование) — свои столбцы, фильтры и срезы.
export const isMovableTab = (tab) => tab === 'vehicle' || tab === 'mech';
// Реестр типа ОЦ: ТС — транспорт, механизмы — оборудование, остальное — недвижимое.
export const tabOfType = (typeId) => (typeId === 'vehicle' ? 'vehicle' : typeId === 'mechanisms' ? 'mech' : 'estate');

const movable = (state) => isMovableTab(state.tab);
export const colDefs = (state) => (movable(state) ? COLUMNS_MOV : COLUMNS);
export const colDefaults = (state) => (movable(state) ? DEFAULT_COLUMNS_MOV : DEFAULT_COLUMNS);
export const colOrder = (state) => (movable(state) ? state.columnsMov : state.columns);
export const colWidths = (state) => (movable(state) ? state.colWidthsMov : state.colWidths);
export function setColOrder(state, order) {
  if (movable(state)) state.columnsMov = order; else state.columns = order;
}
export function resetCols(state) {
  if (movable(state)) { state.columnsMov = DEFAULT_COLUMNS_MOV.slice(); state.colWidthsMov = {}; }
  else { state.columns = DEFAULT_COLUMNS.slice(); state.colWidths = {}; }
}

// Фильтр запроса к модулям — с категорией вкладки.
export const queryFilter = (state, f = state.filter) => ({ ...f, kind: state.tab });

export function todayIso() {
  return localIso();
}

export function emptyFilter() {
  return {
    q: '',
    status: [],
    typeId: [],
    // Область берётся из первой цифры ЕНИ (Л1.7), отдельного поля в записи нет.
    region: [],
    city: [],
    institution: [],
    insp: [],
    flags: [],
    staleDays: 0,
    mine: null,
    today: todayIso(),
  };
}

export function createState() {
  const s = {
    filter: emptyFilter(),
    sort: { key: 'updatedAt', dir: 'desc' },
    // Порядок = порядок показа (kernel/columns.js), состав = что в массиве.
    columns: DEFAULT_COLUMNS.slice(),
    // Только изменённые вручную ширины; остальные берутся из COLUMNS.
    colWidths: {},
    columnsMov: DEFAULT_COLUMNS_MOV.slice(),
    colWidthsMov: {},
    // Плотные строки — в одну строку (без типа и учреждения под адресом).
    dense: true,
    page: 1,
    pageSize: loadPageSize('mockup.registry.size'),
    tab: 'estate',
    // Панель фильтров по умолчанию закрыта: открывается кнопкой «Фильтры»,
    // применённое видно чипами над таблицей (канва главной 01.10.2026).
    facetsOpen: true,
    barOpen: { slices: true, recent: true },
    selected: new Map(),
    previewId: null,
    previewType: null,
    recent: [],
    sliceKey: null,
  };

  // person/role — не собственное поле, а прямой доступ к общей сессии
  // (kernel/session.js), чтобы смена роли здесь была видна и в карточках.
  Object.defineProperty(s, 'person', {
    enumerable: true,
    get() { return session.state.person; },
    set(v) { session.set({ person: v }); },
  });
  Object.defineProperty(s, 'role', {
    enumerable: true,
    get() { return session.state.role; },
    set(v) { session.set({ role: v }); },
  });
  Object.defineProperty(s, 'institutions', {
    enumerable: true,
    get() { return session.state.institutions; },
    set(v) { session.set({ institutions: v }); },
  });

  return s;
}

// «Область» раньше не попадала в адрес и не считалась фильтром — ссылка
// теряла её, а «сбросить» не появлялось (обход главной 01.10.2026).
const LIST_KEYS = ['status', 'typeId', 'region', 'city', 'institution', 'insp', 'flags'];

// --- Адрес ↔ состояние ---------------------------------------------------

export function stateToQuery(state) {
  const f = state.filter;
  const q = {};

  if (state.tab !== 'estate') q.tab = state.tab;
  if (f.q) q.q = f.q;
  LIST_KEYS.forEach((k) => { if (f[k].length) q[k] = f[k].join('~'); });
  if (f.staleDays) q.stale = String(f.staleDays);
  if (f.mine) q.mine = f.mine.role;
  if (state.sort.key !== 'updatedAt' || state.sort.dir !== 'desc') q.sort = state.sort.key + ':' + state.sort.dir;
  if (state.sliceKey) q.slice = state.sliceKey;

  return q;
}

export function applyQueryToState(state, query) {
  const f = emptyFilter();

  if (query.q) f.q = query.q.toLowerCase();
  LIST_KEYS.forEach((k) => { if (query[k]) f[k] = query[k].split('~').filter(Boolean); });
  if (query.stale) f.staleDays = +query.stale || 0;
  if (query.mine) f.mine = { role: query.mine, person: state.person };

  state.filter = f;
  state.sliceKey = query.slice || null;
  state.tab = query.tab === 'movable' ? 'vehicle' : TABS.some((t) => t.key === query.tab) ? query.tab : 'estate';

  if (query.sort) {
    const [key, dir] = query.sort.split(':');
    state.sort = { key: key || 'updatedAt', dir: dir === 'asc' ? 'asc' : 'desc' };
  } else {
    state.sort = { key: 'updatedAt', dir: 'desc' };
  }

  return state;
}

export function hashFor(state) {
  const q = stateToQuery(state);
  const qs = Object.entries(q)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return '#/' + (qs ? '?' + qs : '');
}

export function isFilterEmpty(f) {
  return !f.q && !f.status.length && !f.typeId.length && !f.city.length && !(f.region || []).length
    && !f.institution.length && !f.insp.length && !f.flags.length
    && !f.staleDays && !f.mine && !f.keys && !f.noResp;
}
