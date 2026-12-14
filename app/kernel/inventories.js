// Описи оборудования и механизмов учреждений и отметки их позиций на осмотре
// (этап Б, запись графа osmotr-opisey-i-skany-ustroystvo-etapov-b-v; ответы
// пользователя 27–29.10.2026).
//
// Опись принадлежит учреждению или подведу (Б1, В5), а не объекту оценки;
// регионал прикладывает описи к назначению (Б2), осмотрщик отмечает позиции
// (Б4). Отметки — у описи, а не у назначения (Б3): одну опись осматривают на
// нескольких объектах и выездах, на объект выходят несколько осмотрщиков (В12
// «Да, можно»), счёт «осмотрено N из M» общий; у отметки — кто, когда, по
// какому назначению. Скан по описи после приёма ЦОД — документ позиции (В13
// «К позиции описи»), документы позиций видны в поиске по всем документам.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: база описей — реестр описей (tz-reestr-opisey,
// репозиторий reestr-opisey: опись-версия, позиции, ключ позиции); здесь —
// демо-описи, собранные детерминированно. Отметки — записи осмотра с автором
// и временем на сервере, снимки — в файловом хранилище; на месте связь
// бывает плохой — приложение копит отметки и отправляет, когда связь есть.
import { registerPersisted, scheduleSave } from './persist.js';
import { keepFileLocally } from './localFiles.js';
import { testDataOn } from './testData.js';

// --- демо-база ---------------------------------------------------------------
// Детерминированно: одни и те же описи при каждом запуске.
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

// Наименование, место, стоимости и — из столбцов описи «Модель средства» и «Тип имущества внутри кода учёта» —
// модель и тип (16.11.2026: осмотрщику для опознания — МОЛ, модель, тип имущества). Последний столбец — счёт учёта
// позиции: по нему статистика осмотрщика делит оборудование на 31122 и 31123 (пользователь 18.11.2026: 31123 —
// «31123120, 31123130», офисное и компьютерное). Счета здесь — демо: у вычислительной техники и оргтехники 31123…,
// у остального 31122…; у настоящей описи счёт — из её кода учёта.
const KINDS = [
  ['Компьютер в комплекте', 'Каб.', 45000, 38000, 'Lenovo ThinkCentre M70t', 'Вычислительная техника', '31123130'],
  ['Ноутбук HP ProBook 450', 'Каб.', 62000, 51000, 'HP ProBook 450 G8', 'Вычислительная техника', '31123130'],
  ['МФУ Canon i-SENSYS', 'Каб.', 24000, 18000, 'Canon i-SENSYS MF443dw', 'Оргтехника', '31123120'],
  ['Принтер HP LaserJet', 'Каб.', 16000, 12000, 'HP LaserJet Pro M404dn', 'Оргтехника', '31123120'],
  ['Кондиционер Midea 12', 'Каб.', 38000, 30000, 'Midea MSAG-12HRN1', 'Климатическое оборудование', '31122100'],
  ['Стол письменный', 'Каб.', 9000, 7000, '', 'Мебель', '31122100'],
  ['Шкаф для документов', 'Каб.', 12000, 9000, '', 'Мебель', '31122100'],
  ['Кресло офисное', 'Каб.', 7500, 6000, '', 'Мебель', '31122100'],
  ['Сейф металлический', 'Архив', 21000, 18000, 'Valberg ASM-90', 'Мебель', '31122100'],
  ['Проектор Epson EB-X51', 'Конф.-зал', 54000, 42000, 'Epson EB-X51', 'Аудио- и видеотехника', '31122100'],
  ['Котёл газовый водогрейный', 'Котельная', 1840000, 1200000, 'Viessmann Vitoplex 100', 'Котельное оборудование', '31122100'],
  ['Насос циркуляционный Grundfos', 'Котельная', 86000, 60000, 'Grundfos UPS 32-80', 'Насосное оборудование', '31122100'],
  ['Генератор дизельный 30 кВт', 'Гараж', 980000, 640000, 'FG Wilson P33-3', 'Электрооборудование', '31122100'],
  ['Сварочный аппарат', 'Мастерская', 42000, 30000, 'Ресанта САИ-250', 'Инструмент', '31122100'],
  ['Станок сверлильный', 'Мастерская', 155000, 98000, 'JET JDP-17F', 'Станки', '31122100'],
];
// Материально ответственное лицо — по отделу (демо).
const MOL_OF = { 'Администрация': 'Асанова Г. К.', 'Архив': 'Токтогулов Н. А.', 'Хозяйственная служба': 'Мамытов Б. С.' };

const DEPT_OF = { 'Каб.': 'Администрация', 'Конф.-зал': 'Администрация', 'Архив': 'Архив', 'Котельная': 'Хозяйственная служба', 'Гараж': 'Хозяйственная служба', 'Мастерская': 'Хозяйственная служба' };
function makeItems(seed, n, prefix, pool = KINDS) {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => {
    const [name, place, ci, cb, , kind, acc] = pool[Math.floor(r() * pool.length)];
    const qty = r() < 0.15 ? 2 + Math.floor(r() * 6) : 1;
    const k = 0.6 + r() * 0.4;
    // Вызовы r() — в прежнем порядке: состав демо-описей и отметки по ним не сдвигаются.
    const roll = ci >= 500000 ? 1 : r();
    const tail = Math.floor(r() * 5);
    const costInitial = Math.round(ci * qty);
    // Как в обработанных описях (14.12.2026, лист «Правила»): приоритет — по первоначальной стоимости строки; вместо
    // «Основной / Резерв» — статус описи «На оценку» / «На рассмотрении»; модели нет (в описях — только кусок
    // наименования, «У нас и не будет модели»); тип имущества — только у компьютерной и офисной техники (31123120,
    // 31123130); инв. номер — код учёта и номер, как в описях («311231100021»).
    const pr = costInitial >= 1000000 ? 1 : costInitial >= 500000 ? 2 : costInitial >= 100000 ? 3 : costInitial >= 20000 ? 4 : 5;
    return {
      id: `${prefix}-${i + 1}`, no: i + 1, inv: `${acc}${String(i * 7 + tail + 1).padStart(4, '0')}`,
      name, place: `${place} ${place === 'Каб.' ? 100 + Math.floor(r() * 30) : ''}`.trim(),
      qty, costInitial, costBalance: Math.round(cb * qty * k), priority: pr,
      list: roll < 0.2 ? 'На рассмотрении' : 'На оценку', sheet: 'Опись', year: 2012 + Math.floor(r() * 13),
      // Отдел учреждения — из ответа учреждения на нормализованную опись (демо: по месту).
      dept: DEPT_OF[place] || 'Администрация',
      kind: /^3112312|^3112313/.test(acc) ? kind : '', acc, mol: MOL_OF[DEPT_OF[place] || 'Администрация'],
    };
  });
}

// Генератор демо-описей (пользователь 04.12.2026: «добавь тестовые описи и от них в том числе и оборудование.
// Генераторами»): владелец × вид описи. Владелец — учреждение и подвед, как в записях ОЦ засева (названия): опись
// подходит записи по учреждению и подведу (inventoriesForRecord). Номер описи и позиций постоянный — от владельца и
// вида, состав — от номера: при каждом запуске те же описи.
// Отметки демо-осмотра по этим описям ставит kernel/inspectionsDemo.js (слой демо-отметок ниже); при выключенном
// тумблере «Тестовые данные» отметок нет — все описи чистые, путь от назначения до карточек можно пройти с нуля.
const OWNERS = [
  { slug: 'mt', institution: 'Министерство для ТЕСТА', podved: '', who: 'центральный аппарат', sets: ['os', 'it'] },
  { slug: 'mt-adm', institution: 'Министерство для ТЕСТА', podved: 'Административный департамент', who: 'Административный департамент', sets: ['os', 'kot'] },
  { slug: 'mer', institution: 'Мэрия г. Бишкек', podved: '', who: 'Мэрия г. Бишкек', sets: ['os'] },
  { slug: 'msh', institution: 'Министерство сельского хозяйства (ТЕСТ)', podved: '', who: 'центральный аппарат', sets: ['os'] },
  { slug: 'mo-osh', institution: 'Министерство образования (ТЕСТ)', podved: 'Ошское городское управление', who: 'Ошское городское управление', sets: ['os'] },
  { slug: 'mp', institution: 'Министерство промышленности (ТЕСТ)', podved: '', who: 'центральный аппарат', sets: ['os', 'kot'] },
  // Рабочие описи на ближайших осмотрах текущего пользователя макета (пользователь 07.12.2026: «Накинь мне на осмотры
  // описи. Рабочие описи. По которым я смогу создавать карточки. Прикреплять фото»): без отметок, учреждения — его
  // объектов. В конце списка — номера и состав прежних описей не сдвигаются.
  { slug: 'mer-ujf', institution: 'Мэрия г. Бишкек', podved: 'Управление жилищного фонда', who: 'Управление жилищного фонда', sets: ['os', 'it'] },
  { slug: 'mt-po', institution: 'Министерство для ТЕСТА', podved: 'Подвед Министерство для', who: 'подведомственная организация', sets: ['os', 'kot'] },
  { slug: 'fgi', institution: 'Фонд госимущества (ТЕСТ)', podved: '', who: 'центральный аппарат', sets: ['os'] },
];
const HEAVY = new Set(['Котельная', 'Гараж', 'Мастерская']);
const SETS = {
  os: { title: (w) => `Опись ОС — ${w}`, n: [36, 64], pool: KINDS },
  kot: { title: (w) => `Опись оборудования котельной и мастерских — ${w}`, n: [12, 20], pool: KINDS.filter((k) => HEAVY.has(k[1])) },
  it: { title: (w) => `Опись оргтехники — ${w}`, n: [20, 30], pool: KINDS.filter((k) => /^31123/.test(k[6])) },
};
const seedOf = (str) => { let h = 2166136261; for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619); return h >>> 0; };
const DEMO = OWNERS.flatMap((o) => o.sets.map((set) => {
  const id = set === 'os' ? `inv-${o.slug}` : `inv-${o.slug}-${set}`;
  const k = SETS[set];
  const r = rng(seedOf(id));
  const n = k.n[0] + Math.floor(r() * (k.n[1] - k.n[0] + 1));
  return { id, title: k.title(o.who), institution: o.institution, podved: o.podved, items: makeItems(seedOf(id + '#'), n, id.slice(4), k.pool) };
}));

export function allInventories() {
  return DEMO.map((d) => ({ ...d, total: d.items.length }));
}
export function inventoryById(id) {
  return DEMO.find((d) => d.id === id) || null;
}
// Описи учреждения записи: своего подведа, учреждения без подведа и того же
// учреждения целиком (Б2 «учреждения записи, его подведов и вышестоящих»).
export function inventoriesForRecord(rec) {
  if (!rec || !rec.institution) return [];
  return DEMO.filter((d) => d.institution === rec.institution && (!d.podved || !rec.podved || d.podved === rec.podved));
}
// Поиск описи регионалом по учреждению и названию (Б2): слова в любом порядке.
export function findInventories(q) {
  const words = String(q || '').toLowerCase().replace(/ё/g, 'е').split(/\s+/).filter(Boolean);
  return DEMO.filter((d) => {
    const hay = `${d.title} ${d.institution} ${d.podved}`.toLowerCase().replace(/ё/g, 'е');
    return words.every((w) => hay.includes(w));
  });
}

// --- отметки позиций ---------------------------------------------------------
// Ключ — «опись|позиция». Отметка: state — 'seen' (осмотрено) | 'missing'
// (не найдено на месте); cond — состояние оборудования (Рабочее …, как в
// карточке механизмов); off — списано (в описи есть, на месте нет: уже
// списано; ставит осмотрщик без снимков, 19.11.2026); photos; comment; by, at,
// assignId.
const marks = new Map();
const extras = new Map();   // опись → позиции «Нет в описи»
const itemDocs = new Map(); // «опись|позиция» → документы позиции (принятые сканы)

registerPersisted('inventories.marks', {
  snapshot: () => ({ marks: [...marks.entries()], extras: [...extras.entries()], docs: [...itemDocs.entries()] }),
  restore: (saved) => {
    marks.clear(); extras.clear(); itemDocs.clear();
    if (!saved || typeof saved !== 'object') return;
    (saved.marks || []).forEach(([k, v]) => { if (k && v) marks.set(k, v); });
    (saved.extras || []).forEach(([k, v]) => { if (k && Array.isArray(v)) extras.set(k, v); });
    (saved.docs || []).forEach(([k, v]) => { if (k && Array.isArray(v)) itemDocs.set(k, v); });
  },
});

const mk = (invId, itemId) => `${invId}|${itemId}`;

// Демо-отметки (kernel/inspectionsDemo.js) — отдельный слой под настоящими: в сохранение не идут (собираются заново
// при каждом запуске), видны только при включённом тумблере «Тестовые данные». Правка позиции с демо-отметкой
// переносит отметку в настоящие — дальше она живёт как поставленная осмотрщиком.
const demoMarks = new Map();
export function putDemoMark(invId, itemId, mark) {
  demoMarks.set(mk(invId, itemId), mark);
}
const demoOf = (k) => (testDataOn() && demoMarks.has(k) ? JSON.parse(JSON.stringify(demoMarks.get(k))) : null);
// Отметка для правки: настоящая, иначе копия демо-отметки, перенесённая в настоящие.
const ownMark = (k) => {
  let cur = marks.get(k);
  if (!cur && (cur = demoOf(k))) marks.set(k, cur);
  return cur || null;
};
export const markOf = (invId, itemId) => {
  const k = mk(invId, itemId);
  return marks.get(k) || (testDataOn() && demoMarks.get(k)) || null;
};

// Отметить позицию: patch — { state, cond, comment }; кто и по какому
// назначению — всегда последние.
// Журнал отметок (решение пользователя 06.11.2026 «Нужны оба варианта»: вся опись у каждого —
// с журналом отметок, кто и когда; разные отметки — расхождение для ЦОД). Расхождение — другой
// человек поставил другое «найдено / не найдено» или другое состояние, чем прежний.
export function markItem(invId, itemId, patch, { by = '', assignId = '' } = {}) {
  const k = mk(invId, itemId);
  const cur = ownMark(k) || { photos: [] };
  const at = new Date().toISOString();
  const next = { ...cur, ...patch, by, assignId, at };
  const differs = cur.by && by && cur.by !== by
    && (('state' in patch && (cur.state || '') !== (patch.state || '')) || ('cond' in patch && (cur.cond || '') !== (patch.cond || '')));
  if (differs) next.conflict = { by: cur.by, state: cur.state || '', cond: cur.cond || '', at: cur.at || '' };
  else if (cur.conflict && by === cur.conflict.by) delete next.conflict;
  next.log = [...(cur.log || []), { by, at, state: next.state || '', cond: next.cond || '', assignId }].slice(-20);
  marks.set(k, next);
  scheduleSave();
  return next;
}

// Расхождения отметок описи — для ЦОД.
export function conflictsOf(invId) {
  const inv = inventoryById(invId);
  return inv ? inv.items.map((it) => ({ item: it, mark: markOf(invId, it.id) })).filter((x) => x.mark && x.mark.conflict) : [];
}

// Разбор разных отметок ЦОД (ответ пользователя 08.12.2026 «разбирает ЦОД»): верна последняя отметка (pick 'now')
// или прежняя (pick 'was' — её отметка и состояние становятся отметкой позиции). Расхождение снимается; в журнале
// отметок — кто и чью отметку признал верной, в отметке — resolved (кто, когда, чья).
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: разбор — право ЦОД, журнал — с временем сервера.
export function resolveConflict(invId, itemId, pick, { by = '' } = {}) {
  const k = mk(invId, itemId);
  const cur = ownMark(k);
  if (!cur || !cur.conflict) return null;
  const c = cur.conflict;
  const at = new Date().toISOString();
  const next = { ...cur };
  if (pick === 'was') Object.assign(next, { state: c.state, cond: c.cond });
  const whose = pick === 'was' ? c.by : cur.by;
  delete next.conflict;
  next.resolved = { by, at, whose, other: pick === 'was' ? { by: cur.by, state: cur.state || '', cond: cur.cond || '' } : { by: c.by, state: c.state, cond: c.cond } };
  next.log = [...(cur.log || []), { by, at, state: next.state || '', cond: next.cond || '', resolved: whose }].slice(-20);
  marks.set(k, next);
  scheduleSave();
  return next;
}

// Вернуть расхождение (отмена разбора): отметка — как до разбора, расхождение снова ждёт ЦОД.
export function unresolveConflict(invId, itemId) {
  const k = mk(invId, itemId);
  const cur = ownMark(k);
  if (!cur || !cur.resolved) return null;
  const r = cur.resolved;
  const next = { ...cur };
  if (r.whose !== cur.by) {
    // Признана прежняя: последняя отметка была r.other, прежняя — текущая.
    next.conflict = { by: r.whose, state: cur.state || '', cond: cur.cond || '', at: '' };
    Object.assign(next, { state: r.other.state, cond: r.other.cond });
  } else next.conflict = { by: r.other.by, state: r.other.state, cond: r.other.cond, at: '' };
  delete next.resolved;
  next.log = (cur.log || []).slice(0, -1);
  marks.set(k, next);
  scheduleSave();
  return next;
}

// Деление описи между осмотрщиками (тот же ответ: «деление по позициям, приоритетам и т.д. В том
// числе по ответам описей от учреждений — учреждение может поделить нормализованную опись по
// своим отделам»). Часть — { by, values }: by 'all' | 'priority' | 'list' | 'dept' | 'range'
// (values — номера «1-20, 35»). Чужие позиции у осмотрщика — только для чтения.
export const PART_KINDS = [
  { key: 'all', label: 'Вся опись' },
  { key: 'priority', label: 'Приоритет' },
  { key: 'list', label: 'Статус в описи' },
  { key: 'dept', label: 'Отдел учреждения' },
  { key: 'range', label: 'Позиции' },
];
const rangeSet = (text) => {
  const out = new Set();
  String(text || '').split(/[,;\s]+/).filter(Boolean).forEach((p) => {
    const m = p.match(/^(\d+)(?:[-–](\d+))?$/);
    if (!m) return;
    const a = +m[1];
    const b = m[2] ? +m[2] : a;
    for (let i = Math.min(a, b); i <= Math.max(a, b) && i - Math.min(a, b) < 100000; i++) out.add(i);
  });
  return out;
};
export function inPart(item, part) {
  if (!part || !part.by || part.by === 'all') return true;
  const vals = (part.values || []).map(String);
  if (part.by === 'range') return rangeSet(vals.join(',')).has(item.no);
  return vals.includes(String(item[part.by] ?? ''));
}
export function partLabel(part) {
  if (!part || !part.by || part.by === 'all') return 'вся опись';
  const k = PART_KINDS.find((x) => x.key === part.by);
  return `${(k ? k.label : part.by).toLowerCase()} ${(part.values || []).join(', ')}`;
}
// Значения для деления: какие приоритеты, списки и отделы есть в описи.
export function partValues(invId, by) {
  const inv = inventoryById(invId);
  return inv ? [...new Set(inv.items.map((it) => it[by]).filter((v) => v !== undefined && v !== ''))].sort() : [];
}
export function unmarkItem(invId, itemId) {
  const cur = ownMark(mk(invId, itemId));
  if (!cur) return;
  // Снимки остаются: снятие отметки — не удаление снятого.
  marks.set(mk(invId, itemId), { photos: cur.photos || [] });
  scheduleSave();
}

let seq = 0;
export function addItemPhoto(invId, itemId, file, { by = '', assignId = '' } = {}) {
  const k = mk(invId, itemId);
  const cur = ownMark(k) || { photos: [] };
  const photo = { id: 'ip-' + Date.now().toString(36) + '-' + (++seq), name: file.name || 'снимок', size: file.size, at: new Date().toISOString(), by, assignId };
  photo.dataUrl = URL.createObjectURL(file);
  keepFileLocally(file, photo);
  marks.set(k, { ...cur, photos: [...(cur.photos || []), photo] });
  scheduleSave();
  return photo;
}

// Убрать снимок позиции: остаётся с пометкой deleted (кто и когда), на экранах не показывается.
export function removeItemPhoto(invId, itemId, photoId, { by = '' } = {}) {
  const k = mk(invId, itemId);
  const cur = ownMark(k);
  const ph = cur && (cur.photos || []).find((x) => x.id === photoId);
  if (!ph) return null;
  Object.assign(ph, { deleted: true, deletedBy: by, deletedAt: new Date().toISOString() });
  scheduleSave();
  return ph;
}

// «Нет в описи» — предмет есть на месте, в описи его нет (Б4).
export function extrasOf(invId) {
  return extras.get(invId) || [];
}
export function addExtra(invId, { name, comment = '' }, { by = '', assignId = '' } = {}) {
  const list = extras.get(invId) || [];
  const x = { id: 'ex-' + Date.now().toString(36) + '-' + (++seq), name: String(name || '').trim() || 'Без названия', comment, by, assignId, at: new Date().toISOString(), photos: [] };
  extras.set(invId, [...list, x]);
  scheduleSave();
  return x;
}

// Разбор «Нет в описи» ЦОД (ответ пользователя 08.12.2026 «разбирает ЦОД»): взятое в карточку механизмов
// определяется самой карточкой (единица со ссылкой src.extra — modules/mechanisms/fromInventory.js), здесь хранится
// только отклонение с причиной; reason пустой — отклонение снимается.
export function rejectExtra(invId, extraId, reason, { by = '' } = {}) {
  const x = extrasOf(invId).find((e) => e.id === extraId);
  if (!x) return null;
  const why = String(reason || '').trim();
  if (why) x.rejected = { reason: why, by, at: new Date().toISOString() };
  else delete x.rejected;
  scheduleSave();
  return x;
}

// Документы позиции (В13): принятый ЦОД скан по описи. Документ бывает на группу позиций —
// например, акт на несколько позиций (указание пользователя 06.11.2026: «Акт может быть
// составлен на группу позиций»): он лежит у каждой позиции группы с одним id, в doc.items —
// позиции группы.
export function itemDocsOf(invId, itemId) {
  return itemDocs.get(mk(invId, itemId)) || [];
}
export function addItemDoc(invId, itemIds, doc) {
  const ids = [...new Set(Array.isArray(itemIds) ? itemIds : [itemIds])].filter(Boolean);
  if (ids.length > 1) doc.items = ids;
  ids.forEach((itemId) => {
    const k = mk(invId, itemId);
    itemDocs.set(k, [...(itemDocs.get(k) || []), doc]);
  });
  scheduleSave();
  return doc;
}
// Все документы позиций — для поиска по всем документам; документ группы — один раз,
// items — все его позиции.
export function allItemDocs() {
  const out = new Map();
  itemDocs.forEach((docs, k) => {
    const [invId, itemId] = k.split('|');
    const inv = inventoryById(invId);
    const item = inv && inv.items.find((x) => x.id === itemId);
    docs.forEach((d) => {
      const key = `${invId}|${d.id}`;
      if (!out.has(key)) out.set(key, { doc: d, inv, item, items: [] });
      if (item) out.get(key).items.push(item);
    });
  });
  return [...out.values()];
}

// Ход описи (Б5): осмотрено / не найдено / нерабочих / в ремонте / сегодня /
// нет в описи — всего и по спискам и приоритетам.
export function progressOf(invId, today = new Date().toISOString().slice(0, 10)) {
  const inv = inventoryById(invId);
  if (!inv) return null;
  const p = { total: inv.items.length, seen: 0, off: 0, missing: 0, broken: 0, repair: 0, today: 0, photos: 0, conflicts: 0, extra: extrasOf(invId).length, byPriority: {} };
  inv.items.forEach((it) => {
    const m = markOf(invId, it.id);
    const pr = (p.byPriority[it.priority] = p.byPriority[it.priority] || { total: 0, seen: 0 });
    pr.total++;
    if (!m) return;
    p.photos += (m.photos || []).length;
    // Списанное засчитывается осмотром (как в описи у осмотрщика).
    if (m.state === 'seen' || (m.off && m.state !== 'missing')) { p.seen++; pr.seen++; }
    if (m.off) p.off++;
    if (m.state === 'missing') p.missing++;
    if (m.cond === 'Нерабочее') p.broken++;
    if (m.cond === 'В ремонте') p.repair++;
    if (m.conflict) p.conflicts++;
    if (m.state && String(m.at || '').slice(0, 10) === today) p.today++;
  });
  return p;
}

// Отчёт по описи (Б5, листы — как в приложении «Осмотр», термин
// opis-oborudovaniya-i-mehanizmov): «Итог» по спискам и приоритетам, лист на
// каждый список, «По дням», «Нет в описи». Листы — для kernel/xlsx.js.
export function inventoryReportSheets(invId) {
  const inv = inventoryById(invId);
  if (!inv) return [];
  const ddmm = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');
  const rowsOf = inv.items.map((it) => ({ it, m: markOf(invId, it.id) || {} }));
  const lists = [...new Set(inv.items.map((it) => it.list))];
  const sumBy = (pick) => {
    const r = rowsOf.filter(pick);
    const seen = r.filter((x) => x.m.state === 'seen' || x.m.state === 'missing' || x.m.off);
    return [r.length, seen.length, r.length - seen.length, r.length ? Math.round((seen.length / r.length) * 100) : 0,
      seen.reduce((n, x) => n + (x.it.costInitial || 0), 0), r.filter((x) => x.m.cond === 'Нерабочее').length,
      r.filter((x) => x.m.state === 'missing').length];
  };
  const total = [];
  lists.forEach((l) => {
    total.push([l, 'все', ...sumBy((x) => x.it.list === l)]);
    [1, 2, 3, 4, 5].forEach((p) => { if (rowsOf.some((x) => x.it.list === l && x.it.priority === p)) total.push([l, `П${p}`, ...sumBy((x) => x.it.list === l && x.it.priority === p)]); });
  });
  total.push(['Всего', '', ...sumBy(() => true)]);
  const head = ['№', 'Инв. номер', 'Наименование', 'Место', 'Отдел', 'Кол-во', 'Первонач. стоимость, сом', 'Балансовая стоимость, сом', 'Приоритет',
    'Осмотрено', 'Состояние', 'Снимков', 'Документов', 'Комментарий', 'Отметил', 'Когда', 'Разные отметки'];
  const was = (c) => (c ? `${c.by}: ${c.state === 'seen' ? 'найдено' : c.state === 'missing' ? 'не найдено' : '—'}${c.cond ? `, ${c.cond}` : ''}` : '');
  const listSheets = lists.map((l) => ({
    name: l,
    head,
    rows: rowsOf.filter((x) => x.it.list === l).map(({ it, m }) => [it.no, it.inv, it.name, it.place, it.dept || '', it.qty, it.costInitial, it.costBalance, `П${it.priority}`,
      m.off ? 'Списано' : m.state === 'seen' ? 'Да' : m.state === 'missing' ? 'Не найдено' : 'Нет', m.cond || '', (m.photos || []).length, itemDocsOf(invId, it.id).length,
      m.comment || '', m.by || '', m.at ? `${ddmm(m.at)} ${m.at.slice(11, 16)}` : '', was(m.conflict)]),
    widths: [6, 14, 36, 16, 20, 8, 14, 14, 9, 11, 18, 8, 10, 30, 18, 16, 28],
  }));
  const days = new Map();
  rowsOf.forEach(({ m }) => { if (m.state && m.at) { const d = m.at.slice(0, 10); days.set(d, (days.get(d) || 0) + 1); } });
  return [
    { name: 'Итог', head: ['Статус в описи', 'Приоритет', 'Позиций', 'Осмотрено', 'Не осмотрено', '% осмотрено', 'Первонач. стоимость осмотренного, сом', 'Нерабочих', 'Не найдено'],
      rows: total, widths: [12, 10, 10, 10, 12, 11, 20, 10, 11] },
    ...listSheets,
    { name: 'По дням', head: ['Дата', 'Отмечено позиций'], rows: [...days.entries()].sort().map(([d, n]) => [ddmm(d), n]), widths: [12, 12] },
    { name: 'Нет в описи', head: ['Название', 'Комментарий', 'Кто', 'Когда'],
      rows: extrasOf(invId).map((x) => [x.name, x.comment || '', x.by || '', ddmm(x.at)]), widths: [36, 40, 18, 12] },
  ];
}

// --- Приоритет позиции описи у осмотрщика (задача tz-osmotrschik-i-priemka-prioritet-poziciy-opisi-snimok-iz-spiska-1-in,
// решения пользователя 14.12.2026; книга с правилом и примерами — docs/осмотры/prioritet-poziciy-opisi.xlsx) ---
//
// Обёртка над приоритетом описи: k — столбец «Приоритет» обработанной описи как есть (опись по своим правилам уже
// отсеяла ненужное; «Используй за основу выходной приоритет описи»), расчёт только опускает его по ходу съёмки и
// никогда не делает выше («не должно получаться так, что выходной приоритет ВЫШЕ, чем у исходной описи»).
//   такие же — строки той же описи с тем же наименованием (без регистра и лишних пробелов), в штуках:
//   m = Σ q по таким же строкам (включая эту), n = Σ q по сфотографированным (к строке прикреплён снимок);
//   P̃ = k + (6 − k) · s^(6 − k), s = n / m — дорогие держат приоритет, пока не снята бо́льшая часть («Вариант А»);
//   P = k при k = 0 или стоимости строки C ≥ T (1 500 000, «Порог не трогаем»), иначе min(5, ⌊P̃⌋);
//   оранжевая — n ≥ 1, k ≥ 1 и C < T («Да, с первого»: подобные уже снимали, на позицию можно не тратить время).
// items — позиции описи ({ id, name, qty, cost — первоначальная стоимость строки, priority — из описи }), shot(it) —
// сфотографирована ли строка. Возвращает Map id → { p, exact, orange, n, m }; позиции без приоритета в описи — p 0.
export const PRIORITY_KEEP_FROM = 1500000;
export const sameKey = (name) => String(name || '').toLowerCase().replace(/ё/g, 'е').replace(/\s+/g, ' ').trim();
export function itemPriorities(items, shot) {
  const qty = (it) => Math.max(1, Number(it.qty) || 1);
  const groups = new Map();
  items.forEach((it) => {
    const key = sameKey(it.name);
    const g = groups.get(key) || { m: 0, n: 0 };
    g.m += qty(it);
    if (shot(it)) g.n += qty(it);
    groups.set(key, g);
  });
  const out = new Map();
  items.forEach((it) => {
    const k = Number(it.priority) || 0;
    const { m, n } = groups.get(sameKey(it.name));
    const keep = !k || (Number(it.cost) || 0) >= PRIORITY_KEEP_FROM;
    const exact = keep ? k : k + (6 - k) * (n / m) ** (6 - k);
    out.set(it.id, { p: keep ? k : Math.min(5, Math.floor(exact)), exact, orange: !keep && n >= 1, n, m });
  });
  return out;
}
