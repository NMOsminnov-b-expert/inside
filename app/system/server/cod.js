/* ЦОД: дерево учреждений, карточка узла, ведомости и отчёты. */
import { INST, CARDS, USERS, NOTES, ROLE, team, ref, int, pick, rnd, day, ago } from './data.js';
import { page, parseFilter } from './odata.js';

const STATUS = [[34001, 'created', 'Создана'], [34002, 'assigned', 'Назначена'], [34003, 'collecting', 'Сбор документов'], [34005, 'collected', 'Документы собраны'], [34006, 'oc', 'Создана карточка ОЦ']]
  .map(([id, code, name], i) => ({ id, code, name, sort_order: i + 1 }));
const ACCOUNT = [['31111', 'Жилые здания', 'шт.'], ['31112', 'Нежилые здания', 'шт.'], ['31113', 'Сооружения', 'шт.'], ['31121', 'Транспортные средства', 'ед.'], ['31122', 'Машины и оборудование', 'ед.'], ['31123', 'Мебель и офисное оборудование', 'ед.'], ['31411', 'Земля', 'га', true]]
  .map(([code, name, unit, land], i) => ({ id: 36001 + i, code, name, sort_order: i + 1, unit, land: !!land }));
const DOC = [[14002, 'Гос. акт'], [14000, 'Техпаспорт (недвижимость)'], [14016, 'Техпаспорт (ТС)'], [14001, 'ПУД'], [14010, 'Опись'], [14021, 'Реестр']];

const kids = (id) => INST.filter((n) => n.parent === id);
const under = (id) => kids(id).flatMap((n) => [n, ...under(n.id)]);
const withParents = INST.map((n, i) => {
  const status = STATUS[[2, 1, 3, 4, 2, 0, 3][i % 7]], operator = i % 7 === 5 ? null : ref(team(1)[i % team(1).length]);
  const overdue = status.id === 34003 && i % 3 === 0;
  return {
    id: 600 + n.id, version: '1', key: `i${n.id}`, kind: n.parent ? 'sub' : 'inst', institution: ref(n), superior: ref(INST.find((x) => x.id === n.parent)), object_name: null, region: n.region,
    status, confidential: i % 13 === 12, inactive: false, collect_continues: false, overdue, operator, work_start: operator ? day(30 + i) : null, work_end: operator ? day(overdue ? 6 : -12 - (i % 20)) : null,
    assigned_by: operator ? ref(team(8)[0] || USERS[4]) : null, assigned_at: operator ? ago(30 + i) : null, property: null, allowed: [], problem: i % 11 === 4 ? 'Учреждение не передало техпаспорта на два здания.' : null,
    problem_by: i % 11 === 4 ? operator : null, problem_at: i % 11 === 4 ? ago(4) : null, awaiting_reply: i % 9 === 4, awaiting_since: i % 9 === 4 ? day(8) : null, awaiting_by: i % 9 === 4 ? operator : null,
    author: ref(USERS[4]), created: ago(60 + i),
    assets: ACCOUNT.map((a) => { const tz = int(1, 40), docs = int(0, tz); return { code: { id: a.id, code: a.code, name: a.name, sort_order: a.sort_order }, unit: a.unit, land: a.land, tz, declared: tz + int(-1, 2), inventory: tz + int(0, 3), docs, units_declared: null, units_inventory: null, units_docs: docs }; }),
    documents: Array.from({ length: i % 5 }, (_, k) => ({ id: 80000 + i * 10 + k, name: `${DOC[k % DOC.length][1]} № ${120 + i + k}`, kind: { id: DOC[k % DOC.length][0], name: DOC[k % DOC.length][1] }, author: operator || ref(USERS[4]), created: ago(3 + k * 4), file_name: `skan-${i + 1}-${k + 1}.pdf`, card_id: null })),
    cards: [], cards_total: 0, required_set: null,
  };
});
export const NODES = withParents;
const instId = (n) => n.institution.id;
NODES.forEach((n) => {
  const own = CARDS.filter((c) => c.institution.id === instId(n));
  n.cards_total = own.length;
  n.cards = own.slice(0, 50).map((c) => ({ id: c.id, eni: c.eni, type: c.type, status: c.status, created: ago(20) }));
});
const view = (n) => n && ({ ...n, transitions: STATUS.filter((s) => s.id !== n.status.id).map((s) => ({ to: s.id, allowed: s.sort_order === n.status.sort_order + 1 || s.sort_order < n.status.sort_order, blocker: s.sort_order > n.status.sort_order + 1 ? 'Сначала пройдите предыдущий шаг' : null })) });

const THING = { 31111: ['Жилой дом', 'Общежитие'], 31112: ['Административное здание', 'Учебный корпус', 'Склад', 'Котельная'], 31113: ['Ограждение', 'Навес', 'Скважина'], 31121: ['Автомобиль легковой', 'Автобус', 'Микроавтобус'], 31122: ['Компьютер', 'Принтер', 'Насос', 'Электроплита', 'Холодильник', 'Генератор'], 31123: ['Стол письменный', 'Стул офисный', 'Шкаф для документов', 'Кровать металлическая'], 31411: ['Земельный участок'] };
const INV_STATUS = ['Основной список', 'Основной список', 'Резерв', 'На оценку', 'Не требует оценки'];
let rowId = 40000;
export const ROWS = NODES.filter((n, i) => n.kind === 'sub' || i % 2).flatMap((n) => Array.from({ length: int(12, 46) }, (_, k) => {
  const code = pick(['31111', '31112', '31113', '31121', '31122', '31122', '31122', '31123', '31123', '31411']), name = pick(THING[code]), qty = +code > 31121 && code !== '31411' ? int(1, 14) : 1;
  const cost = qty * (code === '31112' || code === '31111' ? int(900, 9000) * 1000 : code === '31121' ? int(200, 1800) * 1000 : int(2, 90) * 1000), card = rnd() > 0.7 ? n.cards[k % Math.max(1, n.cards.length)] : null;
  return { id: (rowId += 1), cod_node_id: n.id, institution_id: instId(n), institution_name: n.institution.name, name, inv_no: String(1300000 + rowId), account_code: code, qty, cost_initial: cost, cost_balance: Math.round(cost * rnd()), inv_status: pick(INV_STATUS), object_type: name,
    alloc: card ? 'own' : rnd() > 0.93 ? 'chk' : 'no', card_id: card ? card.id : null, card_title: card ? CARDS.find((c) => c.id === card.id).title : null, card_item_id: null, mol: pick(USERS).name, division: pick(['Хозяйственная часть', 'Бухгалтерия', 'Учебная часть']), sheet: 'Опись 1', source_row: k + 6,
    document_id: 90000 + n.id, document_name: `Опись ${n.institution.name}.xlsx`, working: rnd() > 0.1, year_in: int(1978, 2024), skip_reason: null, has_checks: false, checks: null };
}));
const totals = (rows) => {
  const by = new Map();
  rows.forEach((r) => { const k = [r.account_code, r.inv_status, r.alloc].join('|'); const t = by.get(k) || { account_code: r.account_code, inv_status: r.inv_status, alloc: r.alloc, rows: 0, qty: 0, cost: 0 }; t.rows += 1; t.qty += r.qty; t.cost += r.cost_initial; by.set(k, t); });
  return [...by.values()];
};
const nodeOf = (id) => NODES.find((n) => n.id === Number(id)) || null;
const branchNodes = (n) => { const ids = new Set(under(instId(n)).map((x) => x.id)); return NODES.filter((x) => ids.has(instId(x))); };
const rowsOf = (list) => { const ids = new Set(list.map((n) => n.id)); return ROWS.filter((r) => ids.has(r.cod_node_id)); };
const done = (rows) => (rows.length ? Math.round(rows.filter((r) => r.alloc !== 'no').length / rows.length * 100) : 0);
const cardsIn = (rows) => new Set(rows.filter((r) => r.card_id).map((r) => r.card_id)).size;

const collected = (n) => n.status.id >= 34005;
const byStatus = (list) => STATUS.map((s) => ({ item: ref(s), count: list.filter((n) => n.status.id === s.id).length })).filter((x) => x.count);
const group = (item, list) => ({ item, count: list.length, total: list.length, collected: list.filter(collected).length, remaining: list.filter((n) => !collected(n)).length, overdue: list.filter((n) => n.overdue).length, awaiting: list.filter((n) => n.awaiting_reply).length, inactive: 0, by_status: byStatus(list) });
const groupBy = (list, key) => [...new Map(list.map((n) => [n[key]?.id ?? 0, n[key]])).values()].map((item) => group(item ? ref(item) : null, list.filter((n) => (n[key]?.id ?? 0) === (item?.id ?? 0))));
const reportRow = (n) => {
  const own = branchNodes(n), all = own.length ? own : [n], ok = all.filter(collected).length, inst = INST.find((x) => x.id === instId(n));
  const late = n.overdue ? 6 : null, up = NODES.find((x) => instId(x) === inst.parent);
  return { id: n.id, institution: n.institution, object_name: null, kind: n.kind, parent_id: up ? up.id : null, level: inst.level, name: n.institution.name, region: ref(n.region), operator: n.operator, operator_name: n.operator?.name || null, operator_email: n.operator ? 'operator@example.kg' : null, operator_phone: n.operator ? '+996 555 100 200' : null,
    status_id: n.status.id, status: ref(n.status), confidential: n.confidential, inactive: n.inactive, collect_continues: false, overdue: n.overdue, overdue_days: late, max_overdue_days: Math.max(0, ...all.map((x) => (x.overdue ? 6 : 0))), work_end: n.work_end, problem: n.problem, problem_by: n.problem_by, problem_at: n.problem_at,
    awaiting_reply: n.awaiting_reply, awaiting_since: n.awaiting_since, group: collected(n) ? 'collected' : 'remaining', is_listed: true, superior_listed: !!up, property: null, required_ready: collected(n), total: all.length, collected: ok, remaining: all.length - ok, ready_percent: Math.round(ok / all.length * 100), by_status: byStatus(all),
    subordinates: own.length, subordinates_total: own.length, subordinates_pending: own.length - own.filter(collected).length, contact: null, contact_name: 'Асанова Гүлнара', contact_phone: '+996 312 000 111', contact_email: 'priemnaya@example.kg', oc_cards: n.cards_total };
};

const CONTACTS = INST.map((n, i) => ({ id: 900 + i, institution_id: n.id, name: ['Асанова Гүлнара', 'Жээнбеков Марат', 'Сидорова Елена'][i % 3], position: ['Завхоз', 'Главный бухгалтер', 'Директор'][i % 3], phone: `+996 312 00 0${10 + i}`, email: 'priemnaya@example.kg', note: null, version: '1' }));
const LETTERS = { status: ['Статус', 'collection', 'Сбор документов', 'list'], name: ['Учреждение', 'institution', 'Учреждение', 'text'], region: ['Область', 'institution', 'Учреждение', 'list'], operator: ['Оператор ЦОД', 'assignment', 'Назначение', 'list'], work_end: ['Срок', 'assignment', 'Назначение', 'date'], contact_name: ['Контактное лицо', 'contact', 'Контакт', 'text'], contact_phone: ['Телефон', 'contact', 'Контакт', 'text'], collected: ['Собрано', 'metrics', 'Показатели', 'number'], remaining: ['Осталось', 'metrics', 'Показатели', 'number'], ready_percent: ['Готовность, %', 'metrics', 'Показатели', 'number'], oc_cards: ['Карточек ОЦ', 'metrics', 'Показатели', 'number'] };
const definition = (columns, groupBy) => ({ rows: 'nodes', tree: false, group_by: groupBy, columns, filters: [], sort: [], totals: { rows: true, groups: true }, view: 'table', measure: null, report_date: null, tab_filters: null });
export const REPORTS = [['Готовность по областям', 'Сколько собрано по каждой области', ['name', 'status', 'collected', 'remaining', 'ready_percent'], ['region']], ['Просрочка по операторам', 'Узлы с истёкшим сроком', ['name', 'operator', 'work_end', 'status'], ['operator']], ['Контакты учреждений', 'Кому звонить по документам', ['name', 'contact_name', 'contact_phone'], []]]
  .map(([name, description, columns, by], i) => ({ id: i + 1, name, description, access_mode: 'all', role_ids: [], roles: [], keep_filters: true, definition: definition(columns, by), view: 'table', author: ref(USERS[4 + i]), created: ago(20 + i), updated: ago(i * 3), can_edit: true }));
const cell = (r, key) => { const v = r[key]; return v && typeof v === 'object' ? v.name : v; };
function run(def) {
  const d = def?.definition || def || {}, columns = (d.columns?.length ? d.columns : ['name', 'status']).filter((k) => LETTERS[k]), by = (d.group_by || [])[0], rows = NODES.map(reportRow), items = [];
  const push = (r, level) => items.push({ type: 'row', level, label: r.name, path: [], values: Object.fromEntries(columns.map((k) => [k, cell(r, k)])), node_id: r.id, status_id: r.status_id });
  if (by) [...new Set(rows.map((r) => cell(r, by) || 'Не указано'))].forEach((label) => { const list = rows.filter((r) => (cell(r, by) || 'Не указано') === label); items.push({ type: 'group', level: 0, label, path: [label], count: list.length, values: Object.fromEntries(columns.filter((k) => LETTERS[k][3] === 'number').map((k) => [k, list.reduce((s, r) => s + (Number(r[k]) || 0), 0)])) }); list.forEach((r) => push(r, 1)); });
  else rows.forEach((r) => push(r, 0));
  return { columns: columns.map((key) => ({ key, name: LETTERS[key][0], type: LETTERS[key][3] })), items, total: rows.length, groups: [], totals: null, cards: CARDS.length, metadata: { pagination: { skip: 0, top: rows.length, total_count: rows.length } } };
}
const list = (items) => ({ items, metadata: { pagination: { total_count: items.length }, sorted_by: [] } });

/** [метод, путь, ответ] — путь регулярным выражением, найденное в скобках приходит в m */
export const codRoutes = [
  ['GET', /^\/cod\/tree$/, () => list(NODES.map((n) => { const inst = INST.find((x) => x.id === instId(n)); return { key: n.key, parent_key: inst.parent ? `i${inst.parent}` : null, kind: n.kind, institution_id: inst.id, node_id: n.id, name: inst.name, code: inst.code, code_level: inst.level, region: ref(n.region), status_id: n.status.id, confidential: n.confidential, inactive: false, collect_continues: false, overdue: n.overdue, required_ready: collected(n), operator: n.operator, work_end: n.work_end, awaiting_reply: n.awaiting_reply }; }))],
  ['GET', /^\/cod\/institutions\/(\d+)$/, ({ m }) => view(NODES.find((n) => instId(n) === Number(m[1])))],
  ['POST', /^\/cod\/institutions\/(\d+)\/node$/, ({ m }) => view(NODES.find((n) => instId(n) === Number(m[1])))],
  ['GET', /^\/cod\/nodes\/(\d+)$/, ({ m }) => view(nodeOf(m[1]))],
  ['PATCH', /^\/cod\/nodes\/(\d+)$/, ({ m }) => view(nodeOf(m[1]))],
  ['PUT', /^\/cod\/nodes\/(\d+)\/assignment$/, ({ m, body }) => { const n = nodeOf(m[1]); const id = body.operator_id ?? body.user_id; n.operator = ref(USERS.find((u) => u.id === Number(id))); if (body.work_start) n.work_start = body.work_start; if (body.work_end) n.work_end = body.work_end; return view(n); }],
  ['POST', /^\/cod\/nodes\/(\d+)\/status$/, ({ m, body }) => { const n = nodeOf(m[1]); n.status = STATUS.find((s) => s.id === Number(body.to ?? body.status_id)) || n.status; return view(n); }],
  ['POST', /^\/cod\/nodes\/(\d+)\/finish$/, ({ m }) => { const n = nodeOf(m[1]); n.status = STATUS[3]; n.overdue = false; return view(n); }],
  ['PUT', /^\/cod\/nodes\/(\d+)\/problem$/, ({ m, body, me }) => { const n = nodeOf(m[1]); n.problem = body.problem ?? body.text ?? null; n.problem_by = n.problem ? ref(me) : null; n.problem_at = n.problem ? ago(0) : null; return view(n); }],
  ['PUT', /^\/cod\/nodes\/(\d+)\/assets$/, ({ m }) => view(nodeOf(m[1]))],
  ['GET', /^\/cod\/nodes\/(\d+)\/cards$/, ({ m, q }) => page(nodeOf(m[1]).cards, q, { search: ['eni'] })],
  ['GET', /^\/cod\/nodes\/(\d+)\/notes$/, ({ m }) => list(NOTES.filter((n) => n.cod_node_id === Number(m[1])))],
  ['POST', /^\/cod\/nodes\/(\d+)\/notes$/, ({ m, body, me }) => { const n = { id: Date.now(), cod_node_id: Number(m[1]), text: body.text, author: ref(me), created: ago(0), can_write_notes: true, done: false, mentions: [], replies: [], replies_count: 0, card: null, parent_id: body.parent_id || null }; NOTES.push(n); return n; }],
  ['GET', /^\/cod\/nodes\/(\d+)\/notes\/mentionable$/, ({ q }) => page(USERS, q, { search: ['name'] })],
  ['GET', /^\/cod\/nodes\/\d+\/history$/, () => list([])],
  ['GET', /^\/cod\/nodes\/\d+\/history\/actors$/, () => list([])],
  ['GET', /^\/cod\/nodes\/(\d+)\/inventory$/, ({ m, q }) => page(rowsOf([nodeOf(m[1])]), q, { search: ['name', 'inv_no'] })],
  ['GET', /^\/cod\/nodes\/(\d+)\/inventory\/tree$/, ({ m, q }) => { const n = nodeOf(m[1]); return page(rowsOf([n, ...branchNodes(n)]), q, { search: ['name', 'inv_no', 'institution_name'] }); }],
  ['GET', /^\/cod\/nodes\/(\d+)\/inventory\/cards$/, ({ m, q }) => page(nodeOf(m[1]).cards.map((c) => ({ ...c, title: CARDS.find((x) => x.id === c.id).title })), q)],
  ['GET', /^\/cod\/nodes\/(\d+)\/inventory\/summary$/, ({ m }) => { const n = nodeOf(m[1]), rows = rowsOf([n]); return { totals: totals(rows), cards: cardsIn(rows), children_direct: kids(instId(n)).length, children_total: under(instId(n)).length, unresolved: 0 }; }],
  ['GET', /^\/cod\/nodes\/(\d+)\/inventory\/tree\/summary$/, ({ m }) => {
    const n = nodeOf(m[1]), rows = rowsOf([n, ...branchNodes(n)]);
    const children = kids(instId(n)).map((k) => { const c = NODES.find((x) => instId(x) === k.id), own = rowsOf([c, ...branchNodes(c)]); return { cod_node_id: c.id, institution_name: k.name, rows: own.length, cost: own.reduce((s, r) => s + r.cost_initial, 0), cards: cardsIn(own), alloc_done_pct: done(own) }; });
    return { totals: totals(rows), cards: cardsIn(rowsOf([n])), cards_tree: cardsIn(rows), children_direct: children.length, children_total: under(instId(n)).length, unresolved: 0, children };
  }],
  ['GET', /^\/cod\/nodes\/(\d+)\/inventory\/documents$/, ({ m }) => { const n = nodeOf(m[1]), rows = rowsOf([n]); return list(rows.length ? [{ document_id: 90000 + n.id, name: `Опись ${n.institution.name}.xlsx`, cod_node_id: n.id, institution_name: n.institution.name, rows: rows.length, alloc_done_pct: done(rows), owner_known: true }] : []); }],
  ['GET', /^\/cod\/nodes\/\d+\/inventory\/unresolved-files$/, () => list([])],
  ['GET', /^\/inventory\/type-map$/, () => list([])],
  ['GET', /^\/cod\/report\/branches$/, ({ q }) => {
    const pass = parseFilter(q.get('$filter')), rows = NODES.map(reportRow).filter(pass), src = NODES.filter((n) => rows.some((r) => r.id === n.id)), ok = src.filter(collected).length, st = (id) => src.filter((n) => n.status.id === id).length;
    return { items: rows, summary: { total: src.length, collected: ok, remaining: src.length - ok, ready_percent: src.length ? Math.round(ok / src.length * 100) : 0, max_overdue_days: src.some((n) => n.overdue) ? 6 : 0, overdue: src.filter((n) => n.overdue).length, awaiting: src.filter((n) => n.awaiting_reply).length, inactive: 0, by_status: byStatus(src) },
      status_counts: { all: src.length, overdue: src.filter((n) => n.overdue).length, awaiting: src.filter((n) => n.awaiting_reply).length, collecting: st(34003), assigned: st(34002), created: st(34001), collected: st(34005), oc: st(34006) }, by_operator: groupBy(src, 'operator'), by_region: groupBy(src, 'region') };
  }],
  ['GET', /^\/cod\/report\/branches\/(\d+)\/items$/, ({ m, q }) => page([nodeOf(m[1]), ...branchNodes(nodeOf(m[1]))].map(reportRow), q, { search: ['name'] })],
  ['GET', /^\/cod\/report\/items$/, ({ q }) => page(NODES.map(reportRow), q, { search: ['name'] })],
  ['GET', /^\/cod\/report\/items\/(\d+)\/subordinates$/, ({ m }) => list(branchNodes(nodeOf(m[1])).map(reportRow))],
  ['GET', /^\/cod\/report\/summary$/, ({ q }) => { const pass = parseFilter(q.get('$filter')), src = NODES.filter((n) => pass(reportRow(n))); return { total: src.length, overdue: src.filter((n) => n.overdue).length, collect_continues: 0, by_status: byStatus(src), by_operator: groupBy(src, 'operator'), by_region: groupBy(src, 'region') }; }],
  ['GET', /^\/cod\/builder\/fields$/, () => Object.entries(LETTERS).map(([key, [name, g, group_name, type]]) => ({ key, name, group: g, group_name, type, groupable: type === 'list', filterable: true, sortable: true, values: key === 'status' ? STATUS.map(ref) : key === 'region' ? [...new Map(INST.map((n) => [n.region.id, ref(n.region)])).values()] : key === 'operator' ? team(1).map(ref) : null }))],
  ['POST', /^\/cod\/builder\/run$/, ({ body }) => run(body)],
  ['POST', /^\/cod\/builder\/cards$/, ({ q }) => page(CARDS, q)],
  ['GET', /^\/cod\/reports$/, ({ q }) => page(REPORTS, q, { search: ['name'] })],
  ['GET', /^\/cod\/reports\/(\d+)$/, ({ m }) => REPORTS.find((r) => r.id === Number(m[1])) || null],
  ['POST', /^\/cod\/reports$/, ({ body, me }) => { const r = { roles: [], ...body, id: Math.max(...REPORTS.map((x) => x.id), 0) + 1, view: body.definition?.view || 'table', author: ref(me), created: ago(0), updated: ago(0), can_edit: true }; REPORTS.unshift(r); return r; }],
  ['PUT', /^\/cod\/reports\/(\d+)$/, ({ m, body }) => Object.assign(REPORTS.find((r) => r.id === Number(m[1])), body, { updated: ago(0) })],
  ['POST', /^\/cod\/reports\/(\d+)\/copy$/, ({ m, me }) => { const was = REPORTS.find((r) => r.id === Number(m[1])), r = { ...structuredClone(was), id: Math.max(...REPORTS.map((x) => x.id)) + 1, name: `${was.name} — копия`, author: ref(me), updated: ago(0) }; REPORTS.unshift(r); return r; }],
  ['DELETE', /^\/cod\/reports\/(\d+)$/, ({ m }) => { REPORTS.splice(REPORTS.findIndex((r) => r.id === Number(m[1])), 1); return null; }],
  ['GET', /^\/institutions$/, () => list(INST.map((n) => { const own = CARDS.filter((c) => c.institution.id === n.id).length, op = NODES.find((x) => instId(x) === n.id).operator; return { id: n.id, name: n.name, original_name: n.name, code: n.code, code_level: n.level, region: n.region, district: null, city: null, card_count: own, branch_card_count: own + under(n.id).reduce((s, x) => s + CARDS.filter((c) => c.institution.id === x.id).length, 0), staff: op ? [{ role: ref(ROLE[0]), user: op, inherited_from: null }] : [], version: '1', superior_id: n.parent }; }))],
  ['GET', /^\/institutions\/(\d+)\/contacts$/, ({ m }) => list(CONTACTS.filter((c) => c.institution_id === Number(m[1])))],
  ['POST', /^\/institutions\/(\d+)\/contacts$/, ({ m, body }) => { const c = { version: '1', ...body, id: Date.now(), institution_id: Number(m[1]) }; CONTACTS.push(c); return c; }],
  ['PATCH', /^\/contacts\/(\d+)$/, ({ m }) => CONTACTS.find((c) => c.id === Number(m[1]))],
  ['DELETE', /^\/contacts\/(\d+)$/, ({ m }) => { CONTACTS.splice(CONTACTS.findIndex((c) => c.id === Number(m[1])), 1); return null; }],
];
