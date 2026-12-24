/* Статистика и распределение карточек. */
import { CARDS, USERS, INST, PHOTOS, REGION, STATUS, TYPES, team, ref, int, series, ago, day, now } from './data.js';
import { NODES, ROWS } from './cod.js';
import { parseFilter } from './odata.js';

const count = (list, name) => { const by = new Map(); list.forEach((x) => { const k = name(x); if (k) by.set(k, (by.get(k) || 0) + 1); }); return [...by].map(([n, value]) => ({ name: n, value })).sort((a, b) => b.value - a.value); };
const months = (n) => Array.from({ length: n }, (_, i) => { const d = new Date(now); d.setDate(1); d.setMonth(d.getMonth() - (n - 1 - i)); return d.toISOString().slice(0, 7); });
const growth = (n, total) => { const w = Array.from({ length: n }, (_, i) => i + 1 + int(0, 4)), sum = w.reduce((a, b) => a + b, 0); return w.map((x) => Math.round(x / sum * total)); };
const treeOf = (value) => INST.map((n) => ({ id: n.id, code: n.code, name: n.name, value: value(n), parent: n.parent })).filter((n) => n.value || INST.some((x) => x.parent === n.id));
const typeOf = (kind) => (c) => (kind === 'vehicle' ? c.typeId === 'vehicle' : kind === 'mechanisms' ? c.typeId === 'mechanisms' : !c.movable);
const kindStats = (kind) => {
  const list = CARDS.filter(typeOf(kind));
  return { week: int(4, 24), items: list.reduce((s, c) => s + c.metrics.oi_count, 0), total: list.length, months: growth(12, list.length), by_type: count(list, (c) => c.type.name), by_region: count(list, (c) => c.region.name), by_status: count(list, (c) => c.status.name), inst_tree: treeOf((n) => list.filter((c) => c.institution.id === n.id).length), by_institution: count(list, (c) => c.institution.name).slice(0, 8) };
};
const FUNNEL = { filling: [11], mlchecked: [24], certified: [12], sent: [21], inspected: [13, 14], ready: [16], valuing: [22], review: [23], valued: [20] };
const leaders = (k) => ({ rows: USERS.slice(1, 9).map((u) => ({ own: int(0, 20 * k), name: u.name, cards: int(4, 60 * k), items: int(6, 90 * k), photos: int(0, 80 * k), assigned: int(10, 90), confirmed: int(2, 40 * k), documents: int(0, 30 * k) })).sort((a, b) => b.cards - a.cards), robot: { cards: 40 * k, items: 70 * k, total: 150 * k, photos: 0, documents: 40 * k } });
const equip = ROWS.filter((r) => ['31122', '31123'].includes(r.account_code));
const sumBy = (list, key) => { const by = new Map(); list.forEach((r) => by.set(r[key], (by.get(r[key]) || 0) + r.qty)); return [...by].sort((a, b) => b[1] - a[1]); };
const instRows = (list) => treeOf((n) => list.filter((r) => r.institution_id === n.id).reduce((s, r) => s + r.qty, 0));

let stats = null;
export function statsBody() {
  if (stats) { stats.computed_at = ago(0); return stats; }
  const kinds = { estate: kindStats('estate'), vehicle: kindStats('vehicle'), mechanisms: kindStats('mechanisms') }, docs = CARDS.reduce((s, c) => s + c.metrics.docs, 0), qty = ROWS.reduce((s, r) => s + r.qty, 0);
  const kindOf = (id) => TYPES.find((t) => t.id === id)?.name;
  return (stats = {
    days: series(182, 0, 42), feed: Array.from({ length: 12 }, (_, i) => ({ at: ago(0, i * 13 + 4), who: USERS[(i * 3) % 20].name, kind: ['card', 'document', 'photo', 'item', 'confirm'][i % 5], count: int(1, 9), title: CARDS[i * 3].title })),
    files: { bytes: 48e9, total: docs + PHOTOS.length, by_type: [{ name: 'image', value: PHOTOS.length }, { name: 'pdf', value: docs }, { name: 'excel', value: 41 }, { name: 'other', value: 12 }] },
    kinds, funnel: Object.entries(FUNNEL).map(([stage, ids]) => ({ stage, value: CARDS.filter((c) => ids.includes(c.status.id)).length })), funnel_out: { excluded: 3 }, months: months(12),
    history: { docs: growth(14, docs), estate: growth(14, kinds.estate.total), months: months(14), vehicle: growth(14, kinds.vehicle.total), mechanisms: growth(14, kinds.mechanisms.total), inventories: growth(14, 38), institutions: growth(14, INST.length) },
    leaders: { all: leaders(8), week: leaders(1), month: leaders(3) },
    samples: { files: [['tehpasport.pdf', 'pdf'], ['gosakt.pdf', 'pdf'], ['fasad.jpg', 'image'], ['opis.xlsx', 'excel']].flatMap(([name, type]) => Array.from({ length: 6 }, (_, i) => ({ name: `${i + 1}-${name}`, type }))), items: ['Литера А', 'Литера Б', 'Навес', 'Гараж', 'Котельная', 'Участок', 'Склад'], inventories: NODES.slice(2, 10).map((n) => `Опись ${n.institution.name}`), institutions: INST.slice(2, 12).map((n) => n.name) },
    progress: { cards: CARDS.length, filled: Math.round(CARDS.length * 0.7), collected: Math.round(CARDS.length * 0.55), inspected: Math.round(CARDS.length * 0.3) },
    documents: { week: 34, total: docs, months: growth(12, docs), by_kind: [['Техпаспорт (недвижимость)', 0.38], ['Гос. акт', 0.24], ['ПУД', 0.16], ['Техпаспорт (ТС)', 0.12], ['Опись', 0.06], ['Реестр', 0.04]].map(([name, k]) => ({ name, value: Math.round(docs * k) })), inst_tree: treeOf((n) => CARDS.filter((c) => c.institution.id === n.id).reduce((s, c) => s + c.metrics.docs, 0)), state_acts: Math.round(docs * 0.24), tech_passports: Math.round(docs * 0.5) },
    computed_at: ago(0),
    inventories: { qty, top: NODES.map((n) => ({ name: n.institution.name, value: ROWS.filter((r) => r.cod_node_id === n.id).reduce((s, r) => s + r.qty, 0) })).sort((a, b) => b.value - a.value).slice(0, 10), units: ROWS.length, months: growth(12, 38), allocated: ROWS.filter((r) => r.alloc !== 'no').length, by_region: REGION.map((r) => ({ name: r.name, value: int(40, 900) })).sort((a, b) => b.value - a.value), by_status: count(ROWS, (r) => r.inv_status), documents: 38,
      equipment: { units: equip.reduce((s, r) => s + r.qty, 0), by_code: sumBy(equip, 'account_code').map(([code, value]) => ({ code, value })), by_type: sumBy(equip, 'object_type').map(([name, value]) => ({ name, value })), forecast: equip.length, by_region: REGION.map((r) => ({ name: r.name, value: int(20, 500) })), inst_tree: instRows(equip), positions: equip.length }, inst_tree: instRows(ROWS), institutions: 38, institution_months: growth(12, 38) },
    institutions: { top: count(CARDS, (c) => c.institution.name).slice(0, 10), subs: INST.filter((n) => n.parent).length, tops: INST.filter((n) => !n.parent).length, cards: CARDS.length, total: INST.length, by_region: REGION.map((r) => ({ name: r.name, value: INST.filter((n) => n.region.id === r.id).length, inventories: int(0, 6) })), by_status: count(NODES, (n) => n.status.name), cod_nodes: NODES.length, inst_tree: treeOf((n) => (NODES.some((x) => x.institution.id === n.id) ? 1 : 0)), with_cards: INST.filter((n) => CARDS.some((c) => c.institution.id === n.id)).length, with_inventories: 38 },
    inv_undetermined: [{ name: 'Опись без владельца', as_of: day(12), value: 4 }],
    scans: [13001, 13002, 13000, 13003].map((id, i) => ({ url: PHOTOS[i].url, content_type: 'image/svg+xml', kind_id: 14000, kind: 'Техпаспорт (недвижимость)', fields: [{ key: 'eni', value: CARDS[i].eni }, { key: 'address', value: kindOf(id) }] })),
  });
}

const settings = { runway_low: 3, runway_high: 10, runway_target: 6 };
const EST = ['land', 'house', 'apartment', 'nonres'], MOV = ['vehicle', 'mechanisms'];
const catOf = (text) => (/category eq '(movable|vehicle|mechanisms)'/.test(text) ? MOV : EST);
export function teamBody(q) {
  const f = q.get('$filter') || '', op = /(team|who) eq 'op'/.test(f), kindsHere = catOf(f);
  const people = op ? team(9) : [...team(1), ...team(8)];
  const ml = people.map((u, i) => {
    const s = (u.id * 7 + (op ? 3 : 0) + kindsHere.length * 5) % 30, by = { 11: 6 + s, 24: 4 + (s % 9), 25: 10 + s, 26: 5 + (s % 13) };
    const held = by[11] + by[24] + by[25] + by[26], left = held - by[25], moved = 12 + s * 2, pace = Math.round((moved / 7) * 10) / 10, runway = Math.round(left / pace * 10) / 10, days = Object.fromEntries(Array.from({ length: 14 }, (_, d) => [day(d), (s + d * 3) % 9]));
    const advice = runway < settings.runway_low ? 'add' : runway > settings.runway_high ? 'cut' : 'ok', trend = Array.from({ length: 14 }, (_, d) => (s + d * 5) % 12);
    const share = (n) => Object.fromEntries(kindsHere.map((k, j) => [k, Math.floor(n / kindsHere.length) + (j ? 0 : n % kindsHere.length)]));
    const h = share(held), l = share(left), m = share(moved);
    return { id: u.id, name: u.name, head: team(8)[0]?.name || null, heads: 1, group_id: u.roles[0].id, group: u.roles[0].name, group_sort: u.roles[0].id, assigned: held, added: 4 + (s % 8), checked: by[25], left, approx: false, joined: day(120 - i * 6), by_status: by, moved, week: moved, today: s % 6, held, held_self: by[25] - 2, held_other: 2, held_left: left, certified: 8 + s, oi_done: 14 + s, moved_other: s % 4, oi_other: s % 3, cert_other: s % 2,
      by_kind: Object.fromEntries(kindsHere.map((k) => [k, { moved: m[k], moved_other: 0, oi: m[k] + 2, oi_other: 0, cert: Math.round(m[k] / 2), cert_other: 0 }])), held_by_kind: Object.fromEntries(kindsHere.map((k) => [k, { 11: Math.round(by[11] / kindsHere.length), 24: Math.round(by[24] / kindsHere.length), 25: Math.round(by[25] / kindsHere.length), 26: Math.round(by[26] / kindsHere.length), held: h[k], done: h[k] - l[k], left: l[k] }])),
      moved_days: days, moved_trend: trend, oi_assigned: held * 2, oi_added: 9, oi_checked: by[25] * 2, oi_left: left * 2, oi_days: days, oi_trend: trend, oi_by_kind: {}, days: runway, runway, trend, steps: left * 2, pace, advice, advice_n: Math.max(1, Math.abs(Math.round(pace * settings.runway_target - left))) };
  });
  const sum = (k) => ml.reduce((s, r) => s + r[k], 0), line = Array.from({ length: 416 }, (_, i) => { const wd = new Date(now - (415 - i) * 864e5).getDay(); return wd === 0 || wd === 6 ? i % 5 : 20 + (i * 7) % 60; });
  const part = (n, k) => Math.round(n / kindsHere.length) + (k === kindsHere[0] ? n % 2 : 0);
  return { queue: { cod: 38, op: 24 }, settings: { ...settings }, workdays: 5, today: day(0), start: day(415), date: day(0), from: day(6), snap: day(0), calendar: { work: line, ml: line, oi: line.map((x) => x * 2), moved: line },
    kinds: Object.fromEntries([...EST, 'undefined', ...MOV].map((k) => [k, kindsHere.includes(k) ? { held: part(sum('held'), k), left: part(sum('left'), k), moved: part(sum('moved'), k), oi: part(sum('oi_done'), k), cert: part(sum('certified'), k) } : { held: 0, left: 0, moved: 0, oi: 0, cert: 0 }])),
    oi_kinds: Object.fromEntries(['apartment', 'nonres', 'outbuilding', 'land'].map((k, i) => [k, { assigned: 120 - i * 20, left: 60 - i * 12, checked: 60 - i * 8 }])), heads: team(8).map((u) => ({ id: u.id, name: u.name, assigned: 42 })), work: [], ml };
}
const flowOf = (q) => ({ today: day(0), date: q.get('date') || day(0), snap: day(0), settings: { ...settings }, log_since: day(90), can_tune: true, people: [], stages: [11, 24, 26, 25, 12].map((s, i) => ({ status: String(s), count: [48, 31, 27, 52, 90][i], out: [12, 9, 11, 7, 0][i], back: [0, 1, 2, 0, 1][i] })) });

// Распределение: карточки одни и те же, меняется ответственный
const KIND = { 'residential-house': 'house', apartment: 'apartment', civil: 'nonres', 'land-plot': 'land', vehicle: 'vehicle', mechanisms: 'mechanisms' };
const inCat = (c, cat) => (cat === 'estate' ? !c.movable : KIND[c.typeId] === cat || (cat === 'movable' && c.movable));
const LOG = [];
const statusAt = (c, i) => ({ id: c.movable ? [11, 24][i % 2] : [26, 11, 24, 25, 26][i % 5] });
const pool = CARDS.map((c, i) => ({ card: c, cod: c.responsible.cod, op: c.responsible.op, status: statusAt(c, i), region: c.region, type: c.type, source: i % 3 ? 'ml' : 'manual', started: i % 6 === 0 && statusAt(c, i).id === 11 }));
const pickOf = (f) => (f.match(/who eq '(\w+)'/) || [])[1] || 'cod';
function pooled(text) {
  const who = pickOf(text), cat = (text.match(/category eq '(\w+)'/) || [])[1] || 'estate';
  const rest = text.replace(/(who|category) eq '\w+'/g, 'true eq true'), pass = parseFilter(rest);
  return { who, cat, list: pool.filter((x) => inCat(x.card, cat) && pass({ ...x, true: true })) };
}
const byCount = (list, key, all) => all.map((x) => ({ id: x.id, name: x.name, n: list.filter((p) => p[key].id === x.id).length })).filter((x) => x.n);
const personRow = (u, own, col) => {
  const kinds = {}, by_status = {}, oi = {};
  own.forEach((x) => { const k = KIND[x.card.typeId]; kinds[k] ||= { by: {}, moved: 0, moved_other: 0 }; kinds[k].by[x.status.id] = (kinds[k].by[x.status.id] || 0) + 1; by_status[x.status.id] = (by_status[x.status.id] || 0) + 1; oi[k] ||= { all: 0, left: 0 }; oi[k].all += x.card.metrics.oi_count; if (x.status.id !== 25) oi[k].left += x.card.metrics.oi_count; });
  Object.values(kinds).forEach((k, i) => { k.moved = (u.id * 3 + i) % 12; });
  return { id: u.id, name: u.name, region: u.region.name, assigned: own.length, with_operator: col === 'cod' ? own.filter((x) => x.op).length : 0, started: own.filter((x) => x.started).length, pace: Math.round(((u.id * 13) % 60) / 10 * 10) / 10, moved: (u.id * 7) % 40, moved_other: u.id % 4, kinds, by_status, trend: Array.from({ length: 14 }, (_, d) => (u.id * 3 + d * 5) % 11), oi };
};
function distribution(q) {
  const { who, cat, list } = pooled(q.get('$filter') || ''), col = who === 'op' ? 'op' : 'cod', all = pool.filter((x) => inCat(x.card, cat));
  const rows = (role, key) => team(role).map((u) => personRow(u, list.filter((x) => x[key]?.id === u.id), key));
  const free = list.filter((x) => !x[col]);
  const people = who === 'op' ? rows(9, 'op') : [...rows(1, 'cod'), ...rows(8, 'cod')];
  return { people, operators: who === 'op' ? [] : rows(9, 'op'), cod_people: who === 'op' ? team(1).map((u) => { const own = list.filter((x) => x.cod?.id === u.id && !x.op); return { id: u.id, name: u.name, assigned: own.length, started: own.filter((x) => x.started).length }; }) : [],
    free_cards: free.length, free_oi: free.reduce((s, x) => s + x.card.metrics.oi_count, 0), free_people: [], free_by: byCount(free, 'type', TYPES), regions: byCount(all, 'region', REGION), no_region: 0, statuses: [11, 24, 26, 25].map((id) => ({ id, name: STATUS.find((s) => s.id === id).name, n: all.filter((x) => x.status.id === id).length })), types: byCount(all, 'type', TYPES), sources: { ml: all.filter((x) => x.source === 'ml').length, manual: all.filter((x) => x.source === 'manual').length }, total: list.length };
}
// Команда: у кого берём, кому отдаём. amount = 0 — всё, что есть
function calc(b) {
  const col = b.who === 'op' ? 'op' : 'cod', ids = (x) => (x || []).map(Number), from = ids(b.from), fromCod = ids(b.from_cod), to = ids(b.to), st = ids(b.statuses), regions = ids(b.regions), types = ids(b.types);
  const fits = (x) => inCat(x.card, b.category || 'estate') && (!st.length || st.includes(x.status.id)) && (!regions.length || regions.includes(x.region.id)) && (!types.length || types.includes(x.type.id)) && (!b.source || x.source === b.source)
    && !(b.untouched && x.started) && (b.oi_min == null || x.card.metrics.oi_count >= b.oi_min) && (b.oi_max == null || x.card.metrics.oi_count <= b.oi_max);
  const list = pool.filter(fits), cut = (own) => own.slice(0, b.action === 'all' || !b.amount ? own.length : b.percent ? Math.round(own.length * b.amount / 100) : b.amount);
  if (b.action === 'level') {
    const own = to.map((id) => list.filter((x) => x[col]?.id === id)), all = own.flat(), each = Math.ceil(all.length / Math.max(1, to.length)), moves = [];
    const extra = own.flatMap((o) => o.slice(each));
    own.forEach((o, i) => { while (o.length < each && extra.length) { const x = extra.shift(); moves.push({ x, was: x[col].id, next: to[i] }); o.push(x); } });
    return { key: col, moves, fits };
  }
  const src = b.action === 'free' ? cut(list.filter((x) => !x[col])) : [...from.flatMap((id) => cut(list.filter((x) => x[col]?.id === id))), ...fromCod.flatMap((id) => cut(list.filter((x) => x.cod?.id === id && !x.op)))];
  const next = b.action === 'release' ? [0] : to;
  return { key: col, fits, moves: next.length ? src.map((x, i) => ({ x, was: x[col]?.id || 0, next: next[i % next.length] })).filter((m) => m.was !== m.next) : [] };
}
function preview(b) {
  const { key, moves, fits } = calc(b), touched = new Set(moves.flatMap((m) => [m.was, m.next]).filter(Boolean)), held = (id) => pool.filter((x) => fits(x) && x[key]?.id === id).length;
  const people = [...touched].map((id) => { const before = held(id); return { id, name: USERS.find((u) => u.id === id).name, cod: key === 'cod', before, after: before - moves.filter((m) => m.was === id).length + moves.filter((m) => m.next === id).length }; });
  return { cards: moves.length, oi: moves.reduce((s, m) => s + m.x.card.metrics.oi_count, 0), started: moves.filter((m) => m.x.started).length, people, summary: `Передать карточек: ${moves.length}`, preview_token: 'mock', requested: b.amount || moves.length, available: moves.length, with_operator: 0, outside_oi: 0, free: { before: 0, after: 0 } };
}
const nameOf = (id) => USERS.find((u) => u.id === id)?.name || 'Без ответственного';
function seedLog() {
  [0, 1, 2].forEach((i) => { const a = team(1)[i], b = team(1)[i + 1]; LOG.push({ id: 10 - i, who: 'cod', created: ago(i + 1, 90), author: USERS[4].name, command: { action: 'move', who: 'cod', category: 'estate', summary: `Передать карточек: ${12 + i * 5}` }, cards: 12 + i * 5, rolled_back_at: i === 2 ? ago(i, 10) : null, rolled_back_cards: i === 2 ? 22 : 0, returnable: 0, done: [], moves: [{ from: a.id, to: b.id, units: 12 + i * 5, from_team: 'cod', to_team: 'cod', from_name: a.name, to_name: b.name }] }); });
}
seedLog();
function apply(b, me) {
  const view = preview(b), { key, moves } = calc(b), by = new Map();
  moves.forEach((m) => { m.x[key] = m.next ? ref(USERS.find((u) => u.id === m.next)) : null; const k = `${m.was}|${m.next}`; by.set(k, (by.get(k) || 0) + 1); });
  const row = { id: (LOG[0]?.id || 0) + 1, who: b.who || 'cod', created: ago(0), author: me.name, command: { ...b, summary: view.summary }, cards: moves.length, rolled_back_at: null, rolled_back_cards: 0, returnable: moves.length, moves: [...by].map(([k, units]) => { const [from, to] = k.split('|').map(Number); return { from, to, units, from_team: key, to_team: key, from_name: nameOf(from), to_name: nameOf(to) }; }) };
  Object.defineProperty(row, 'undo', { value: moves.map((m) => [m.x, key, m.was]) });
  LOG.unshift(row);
  return { ...view, log_id: row.id };
}

export const overviewRoutes = [
  ['GET', /^\/stats$/, () => statsBody()],
  ['GET', /^\/stats\/team$/, ({ q }) => teamBody(q)],
  ['GET', /^\/stats\/team\/flow$/, ({ q }) => flowOf(q)],
  ['PUT', /^\/stats\/team\/flow\/settings$/, ({ body }) => Object.assign(settings, body)],
  ['GET', /^\/distribution$/, ({ q }) => distribution(q)],
  ['GET', /^\/distribution\/log$/, ({ q }) => LOG.filter((x) => x.who === pickOf(q.get('$filter') || ''))],
  ['POST', /^\/distribution\/preview$/, ({ body }) => preview(body)],
  ['POST', /^\/distribution\/apply$/, ({ body, me }) => apply(body, me)],
  ['POST', /^\/distribution\/log\/(\d+)\/rollback$/, ({ m }) => { const row = LOG.find((x) => x.id === Number(m[1])); (row.undo || []).forEach(([x, key, was]) => { x[key] = was ? ref(USERS.find((u) => u.id === was)) : null; }); Object.assign(row, { rolled_back_at: ago(0), rolled_back_cards: row.cards, returnable: 0 }); return { returned: row.cards }; }],
];

