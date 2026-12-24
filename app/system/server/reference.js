/* УПВС, подходы к оценке, справочники. Числа вымышлены. */
import { ROLE, STATUS, REGION, TYPES, CATEGORY, int, day, ago } from './data.js';
import { page } from './odata.js';

const list = (items) => ({ items, metadata: { pagination: { total_count: items.length }, sorted_by: [] } });
const COLLECTION = ['Сборник № 4 — Коммунальные здания', 'Сборник № 18 — Здания производственные', 'Сборник № 26 — Учебные здания', 'Сборник № 28 — Жилые здания', 'Сборник № 33 — Склады', 'Сборник № 37 — Сооружения'].map((name, i) => ({ collection: String([4, 18, 26, 28, 33, 37][i]), collection_name: name }));
const WHAT = ['Здания кирпичные одноэтажные', 'Здания каменные двухэтажные', 'Здания из сборного железобетона', 'Здания саманные', 'Навесы и сараи', 'Котельные'], BELT = ['1', '2', '3', '4'];
const TABLES = Array.from({ length: 148 }, (_, i) => {
  const c = COLLECTION[i % COLLECTION.length], min = int(8, 40) + int(0, 9) / 10;
  return { id: i + 1, ...c, volume: null, section: `Раздел ${1 + (i % 4)}`, table_no: String(1 + Math.floor(i / 6)), source_topic: c.collection_name, variant: i % 5 === 0 ? 'а' : null, name: WHAT[i % WHAT.length], unit: 'м³', cost_min: min, cost_max: min + int(3, 18), cap_group: ['I', 'II', 'III', 'IV'][i % 4], has_weights: i % 3 !== 0, has_notes: i % 4 === 0, needs_review: false };
});
const PART = [['Фундаменты', 8], ['Стены и перегородки', 26], ['Перекрытия', 12], ['Крыша', 9], ['Полы', 10], ['Проёмы', 11], ['Отделочные работы', 8], ['Внутренние устройства', 12], ['Прочие работы', 4]];
const table = (t) => t && ({ ...t, description: `${t.name}. Объём здания до 5 000 м³, высота этажа до 3,5 м. Данные вымышлены для макета.`, source_url: null, elements: t.has_weights ? PART.map(([name, weight], i) => ({ name, weight, sort_order: i + 1 })) : [],
  costs: [{ caption: 'Восстановительная стоимость 1 м³, руб.', unit: 'м³', unit_raw: '1 м³', axis: 'belt', row_label: null, columns: [500, 1000, 2000, 5000].map((v) => ({ label: `до ${v} м³`, variant: null, no: null, group: null, name: null, unit: null, spec: null })), rows: BELT.map((belt, i) => ({ belt, values: [0, 1, 2, 3].map((k) => Math.round((t.cost_max - k * 1.6 + i * 0.9) * 10) / 10) })) }],
  notes: t.has_notes ? ['Для зданий без отопления применять поправку 0,95.'] : [], review: [], check: null, tables: null, adjust: null });

let paramId = 0;
const param = (code, valid_from, value, source, used = true) => ({ id: (paramId += 1), code, valid_from, value, source, used, created: ago(paramId * 9), calcs: used ? int(3, 60) : 0 });
const PARAMS = [param('LoanRate', day(320), 0.16, 'НБКР, средневзвешенная ставка'), param('LoanRate', day(40), 0.145, 'НБКР, средневзвешенная ставка'), param('LoanShare', day(320), 0.5, 'Решение комиссии'), param('Profit', day(320), 0.15, 'Анализ рынка'), param('BuildYears', day(320), 1, 'СНиП'), ...[60, 30, 1].flatMap((d, i) => [param('UsdRate', day(d), 87.2 + i * 0.1, 'НБКР'), param('EurRate', day(d), 94.1 + i * 0.3, 'НБКР'), param('RubRate', day(d), 1.05 + i * 0.01, 'НБКР')])];
let scale = { valid_from: day(320), pockets: [[1, 0, 0.1, 0, 0.05], [2, 0.11, 0.3, 0.05, 0.25], [3, 0.31, 0.6, 0.25, 0.7], [4, 0.61, 0.8, 0.7, 1]].map(([pocket, wear_from, wear_to, repair_from, repair_to]) => ({ pocket, wear_from, wear_to, repair_from, repair_to, step: 0.05 })) };
const WEAR = scale.pockets;
const usage = () => ({ total: 74, fixed: 21, parameters: ['LoanRate', 'LoanShare', 'Profit', 'BuildYears', 'UsdRate'].map((code) => ({ code, on_reference: 61, manual: 13 })),
  samples: ['Административное здание', 'Учебный корпус', 'Склад'].map((name, i) => ({ id: i + 1, valuation_id: 100 + i, card_id: null, name, letter: 'АБВ'[i], address: 'г. Бишкек, ул. Тестовая, ' + (10 + i), kind: 'civil', valuation_date: day(20), fixed: i === 2, created: ago(20), ready_cost: 12400000 + i * 3100000, loan_rate: null, loan_share: null, profit: null, build_years: null, usd_rate: null, wear_total: 0.32 + i * 0.05, physical_manual: null, functional_wear: 0, external_wear: 0.05, has_income: false, wear_scale: WEAR, loan_cost: 899000, investor_profit: 1994850, replacement_cost: 15293850, physical_wear: 0.28, residual_cost: 10400000, residual_usd: 119000 })) });

const value = (v, i) => ({ id: v.id, name: v.name, original_name: v.name, translations: { ru: v.name }, sort_order: i + 1, system: true, ...(v.bit ? { bit_order: i } : {}) });
const rowsOf = (names, from) => names.map((name, i) => ({ id: from + i, name }));
const DICT = {
  Role: ROLE, StatusOc: STATUS, Region: REGION, PhotoCat: CATEGORY, ObjectKind: TYPES,
  DocTypes: rowsOf(['Техпаспорт (недвижимость)', 'ПУД', 'Гос. акт'], 14000), DocStatuses: rowsOf(['На проверке', 'Подтверждён'], 15000), StatusBuild: rowsOf(['Существует', 'Снесено'], 16000),
  District: rowsOf(['Ленинский район', 'Сокулукский район', 'Аламудунский район'], 17000), City: rowsOf(['Бишкек', 'Ош', 'Каракол'], 18000), CardCategory: [], Subordination: rowsOf(['Республиканское', 'Местное'], 19000), InspectionReason: [],
  PropertyForm: rowsOf(['Государственная', 'Муниципальная'], 35001),
  AccountCode: [['31111', 'Жилые здания', 'шт.'], ['31112', 'Нежилые здания', 'шт.'], ['31113', 'Сооружения', 'шт.'], ['31121', 'Транспортные средства', 'ед.'], ['31122', 'Машины и оборудование', 'ед.'], ['31123', 'Мебель и офисное оборудование', 'ед.'], ['31411', 'Земля', 'га']].map(([code, name, unit], i) => ({ id: 36001 + i, name, code, unit, land: code === '31411' })),
};
const dict = (code) => { const v = DICT[code] || []; return { version: '1', total: v.length, values: v.map((x, i) => ({ ...value(x, i), ...(x.code && x.unit ? { code: x.code, unit: x.unit, land: x.land } : {}) })) }; };

export const referenceRoutes = [
  ['GET', /^\/cost\/upvs-collections$/, () => COLLECTION.map((c) => { const own = TABLES.filter((t) => t.collection === c.collection); return { ...c, count: own.length, with_cost: own.length, weights_only: 0 }; })],
  ['GET', /^\/cost\/upvs-tables$/, ({ q }) => page(TABLES, q, { search: ['name', 'table_no', 'collection_name'] })],
  ['GET', /^\/cost\/upvs-tables\/(\d+)$/, ({ m }) => table(TABLES.find((t) => t.id === Number(m[1])))],
  ['GET', /^\/cost\/upvs-texts$/, ({ q }) => page(COLLECTION.map((c, i) => ({ id: i + 1, collection: c.collection, section: 'Техническая часть', name: 'Общие указания', text: 'Стоимость дана в ценах базового года. Поправки на климатический район и группу капитальности применяются к итогу таблицы. Текст вымышлен для макета.', source_url: null })), q)],
  ['GET', /^\/cost\/parameters$/, () => list(PARAMS)],
  ['POST', /^\/cost\/parameters$/, ({ body }) => { const p = { ...param(body.code, body.valid_from, body.value, body.source, false), created: ago(0) }; PARAMS.push(p); return p; }],
  ['DELETE', /^\/cost\/parameters\/(\d+)$/, ({ m }) => { PARAMS.splice(PARAMS.findIndex((p) => p.id === Number(m[1])), 1); return null; }],
  ['GET', /^\/cost\/parameters\/usage$/, usage],
  ['GET', /^\/cost\/nbkr-rates$/, () => ({ date: day(0), usd: 87.45, eur: 94.9, rub: 1.08, source_url: 'https://www.nbkr.kg' })],
  ['POST', /^\/cost\/parameters\/nbkr$/, () => { const add = [['UsdRate', 87.45], ['EurRate', 94.9], ['RubRate', 1.08]].map(([c, v]) => ({ ...param(c, day(0), v, 'НБКР', false), created: ago(0) })); PARAMS.push(...add); return list(add); }],
  ['GET', /^\/cost\/wear-scale$/, () => scale],
  ['PUT', /^\/cost\/wear-scale$/, ({ body }) => (scale = { ...scale, ...body })],
  ['GET', /^\/cmp\/references$/, () => list([])],
  ['GET', /^\/value-coefficients$/, () => list([])],
  ['POST', /^\/dictionaries\/batch$/, ({ body }) => Object.fromEntries((body.codes || []).map((c) => [c, dict(c)]))],
  ['GET', /^\/dictionaries\/(\w+)\/values$/, ({ m }) => dict(m[1])],
];
