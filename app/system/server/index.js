/* Вымышленный сервер E-state: отвечает экранам из app/system вместо настоящего.
   Ответ на новый адрес — строка [метод, путь, функция] в нужном файле рядом.
   Правки людей живут до перезагрузки страницы; наружу ничего не уходит. */
import { CARDS, USERS, NOTES, PHOTOS, INBOX, BUGS, POSITIONS, ROLE, STATUS, TYPES, REGION, INST, ref, ago } from './data.js';
import { page, parseFilter } from './odata.js';
import { codRoutes } from './cod.js';
import { overviewRoutes } from './overview.js';
import { referenceRoutes } from './reference.js';

/** Роль макета → права E-state: бит роли и то, что ей разрешает сервер */
const BIT = { admin: 16, any: 16, cod: 1, codChief: 512, op: 2048, insp: 2, appr: 4, gov: 8, reviewer: 64, lawyer: 128, rm: 4096 };
export const AUTH = { access_token: 'mock', refresh_token: null, user: { id: 1, login: 'demo.user1', full_name: 'Осминнов Н.', roles_mask: 16 } };
let role = 'admin';
export function setRole(key) { role = BIT[key] ? key : 'admin'; AUTH.user.roles_mask = BIT[role]; }
const me = () => {
  const bit = BIT[role], is = (...keys) => keys.some((k) => BIT[k] === bit), edit = is('cod', 'appr', 'admin', 'op');
  return { ...AUTH.user, name: AUTH.user.full_name, roles: ROLE.filter((r) => r.bit === bit).map((r) => ({ id: r.id, name: r.name, sort_order: r.sort_order })),
    rights: { edit_cards: edit, create_cards: edit, move_status: edit || is('insp'), delete_cards: is('admin'), edit_documents: is('cod', 'appr', 'insp', 'admin'), edit_dictionaries: is('admin'), edit_institutions: is('admin'), edit_users: is('admin'), sees_all_cards: is('admin') } };
};

const list = (items) => ({ items, metadata: { pagination: { total_count: items.length }, sorted_by: [] } });
const byId = (rows, id) => rows.find((r) => String(r.id) === String(id)) || null;
const facet = (rows, read, all) => all.map((x) => ({ id: x.id, name: x.name, sort_order: x.sort_order || 0, count: rows.filter((r) => read(r)?.id === x.id).length })).filter((x) => x.count);
function facets(q) {
  const pass = parseFilter(q.get('$filter')), rows = CARDS.filter(pass), n = (f) => rows.filter(f).length, st = (...ids) => n((c) => ids.includes(c.status.id)), mine = Math.round(rows.length / 9);
  return { status: facet(rows, (c) => c.status, STATUS), type: facet(rows, (c) => c.type, TYPES), building_type: [], region: facet(rows, (c) => c.region, REGION), city: [], institution: facet(rows, (c) => c.institution, INST), inspector: facet(rows, (c) => c.responsible.insp, USERS), operator: facet(rows, (c) => c.responsible.op, USERS), cod: facet(rows, (c) => c.responsible.cod, USERS),
    empty: { city: rows.length, institution: 0, region: 0, cod: 0, inspector: n((c) => !c.responsible.insp), operator: n((c) => !c.responsible.op) }, flags: [],
    slices: { my_appr: st(16), my_cod: Math.min(mine, st(11, 13)), my_cod_no_op: 3, my_op: Math.min(mine, st(11)), my_op_no_cod: 1, notes: n((c) => c.metrics.pending_notes), ml: st(24), ml_eni: 6, ml_title: 4, ml_full: 9, kind_undefined: 0, defects: 7, no_cod: 0, no_op: n((c) => !c.responsible.op), no_appr: 12, stale: 8, my_insp: st(21), my_all: mine, no_insp: n((c) => !c.responsible.insp) } };
}

const noteCard = (id) => { const c = byId(CARDS, id); return c && { id: c.id, eni: c.eni, title: c.title, type_code: c.type.code }; };
const notesFor = (q) => { const p = new URLSearchParams(q); p.delete('$top'); p.delete('$skip'); return page(NOTES.filter((n) => n.card), p, { search: ['text', 'card/title', 'author/name'] }).items; };
function noteGroups(q) {
  const by = new Map();
  notesFor(q).forEach((n) => { const g = by.get(n.card_id) || { card: n.card, notes: [] }; g.notes.push(n); by.set(n.card_id, g); });
  const groups = [...by.values()].map((g) => ({ ...g, notes: g.notes.sort((a, b) => b.created.localeCompare(a.created)), total_count: g.notes.length, pending_count: g.notes.filter((n) => !n.done).length, last_created: g.notes[0].created })).sort((a, b) => b.last_created.localeCompare(a.last_created));
  const p = new URLSearchParams([...q].filter(([k]) => k === '$top' || k === '$skip'));
  return page(groups, p);
}
function noteCounts(q) {
  const by = new Map(), old = Date.now() - 14 * 864e5;
  NOTES.filter((n) => n.card).filter(parseFilter(q.get('$filter'))).forEach((n) => { const r = { mine: n.mine, done: n.done, to_me: n.to_me, stale: !n.done && Date.parse(n.created) < old }, k = JSON.stringify(r); by.set(k, { ...r, count: (by.get(k)?.count || 0) + 1 }); });
  return list([...by.values()]);
}
const addNote = (cardId, body) => {
  const parent = body.parent_id && byId(NOTES, body.parent_id);
  const n = { id: Date.now(), card: noteCard(cardId), card_id: cardId, card_type_code: noteCard(cardId)?.type_code, card_item_id: null, card_item_letter: null, parent_id: body.parent_id || null, data: null, text: body.text, mentions: [], author: { id: 1, name: AUTH.user.full_name }, created: ago(0), can_write_notes: true, done: false, mine: true, to_me: false, replies_count: 0, replies: [] };
  if (parent) { (parent.replies ||= []).push(n); parent.replies_count += 1; } else NOTES.unshift(n);
  return n;
};

const userRow = (u) => ({ ...u });
const bugCounts = (rows) => Object.fromEntries([...['new', 'in_work', 'done', 'rejected'].map((s) => [s, rows.filter((b) => b.status === s).length]), ['all', rows.length]]);
const positions = () => list(POSITIONS.map((p) => ({ ...p, user_count: USERS.filter((u) => u.position_id === p.id).length })));
const withRoles = (ids) => { const own = ROLE.filter((r) => ids.map(Number).includes(r.id)); return { roles: own.map(ref), role_ids: own.map((r) => r.id), roles_mask: own.reduce((m, r) => m | r.bit, 0) }; };

const ROUTES = [
  ['GET', /^\/users\/me$/, me],
  ['GET', /^\/chats\/count$/, () => ({ unread: 3 })],
  ['GET', /^\/users$/, ({ q }) => page(USERS.filter((u) => u.is_active), q, { search: ['name', 'login'] })],
  ['GET', /^\/users\/admin$/, ({ q }) => page(USERS.map(userRow), q, { search: ['name', 'login', 'position'] })],
  ['GET', /^\/users\/positions$/, positions],
  ['PUT', /^\/users\/positions\/(\d+)\/roles$/, ({ m, body }) => { const p = byId(POSITIONS, m[1]); p.roles = withRoles(body.role_ids || body.roles || []).roles; return p; }],
  ['GET', /^\/users\/(\d+)$/, ({ m }) => byId(USERS, m[1])],
  ['PUT', /^\/users\/(\d+)\/access$/, ({ m, body }) => { const u = byId(USERS, m[1]), pos = body.position_id !== undefined ? byId(POSITIONS, body.position_id) : null; Object.assign(u, body.role_ids ? withRoles(body.role_ids) : {}, body.is_active === undefined ? {} : { is_active: body.is_active }, body.position_id === undefined ? {} : { position_id: body.position_id, position: pos ? pos.name : null }, { updated: ago(0) }); return u; }],

  ['GET', /^\/cards$/, ({ q }) => page(CARDS, q, { search: ['eni', 'title'] })],
  ['GET', /^\/cards\/facets$/, ({ q }) => facets(q)],
  ['GET', /^\/cards\/types$/, () => list(TYPES.map(({ typeId, ...t }) => t))],
  ['GET', /^\/cards\/([\w-]+)$/, ({ m }) => byId(CARDS, m[1])],
  ['GET', /^\/cards\/([\w-]+)\/notes$/, ({ m }) => list(NOTES.filter((n) => String(n.card_id) === m[1]).flatMap((n) => [n, ...(n.replies || [])]))],
  ['POST', /^\/cards\/([\w-]+)\/notes$/, ({ m, body }) => addNote(m[1], body)],
  ['GET', /^\/cards\/[\w-]+\/notes\/mentionable$/, ({ q }) => page(USERS, q, { search: ['name'] })],
  ['GET', /^\/cards\/[\w-]+\/(contacts|cod-documents|documents|items|inventory)$/, () => list([])],

  ['GET', /^\/notes$/, ({ q }) => noteGroups(q)],
  ['GET', /^\/notes\/rows$/, ({ q }) => page(NOTES.filter((n) => n.card), q, { search: ['text'] })],
  ['GET', /^\/notes\/counts$/, ({ q }) => noteCounts(q)],
  ['PUT', /^\/notes\/(\d+)$/, ({ m, body }) => { const n = NOTES.flatMap((x) => [x, ...(x.replies || [])]).find((x) => x.id === Number(m[1])); Object.assign(n, body); if (body.done !== undefined) Object.assign(n, { done_by: body.done ? { id: 1, name: AUTH.user.full_name } : null, done_at: body.done ? ago(0) : null }); return n; }],
  ['DELETE', /^\/notes\/(\d+)$/, ({ m }) => { const i = NOTES.findIndex((x) => x.id === Number(m[1])); if (i >= 0) NOTES.splice(i, 1); return null; }],

  ['GET', /^\/photos$/, ({ q }) => page(PHOTOS, q, { search: ['name', 'card_title', 'card_eni'] })],
  // Осмотры в макете свои (app/pages/inspections) — экранам системы довольно пустого ответа
  ['GET', /^\/inspections\/fields$/, () => []],
  ['GET', /^\/inspections\/scans\/facets$/, () => ({})],
  ['GET', /^\/documents$/, ({ q }) => page([], q)],
  // Снимки стопок: по нескольку на каждую карточку страницы
  ['GET', /^\/documents\/stacks$/, ({ q }) => {
    const ids = (/card_id in \(([^)]*)\)/.exec(q.get('$filter') || '') || [, ''])[1].split(',').map((x) => x.trim()), per = Number(q.get('per')) || 6;
    return page(ids.map((id) => ({ card_id: id, urls: PHOTOS.filter((x) => String(x.card_id) === id).slice(0, per).map((x) => x.url) })), new URLSearchParams());
  }],
  ['DELETE', /^\/documents\/(\d+)$/, ({ m }) => { const i = PHOTOS.findIndex((x) => x.id === Number(m[1])); if (i >= 0) PHOTOS.splice(i, 1); return null; }],
  ['PATCH', /^\/documents\/(\d+)$/, ({ m }) => byId(PHOTOS, m[1])],

  ['GET', /^\/inbox$/, ({ q }) => page(INBOX, q, { search: ['text', 'card/title'] })],
  ['GET', /^\/inbox\/count$/, () => ({ unread: INBOX.filter((x) => x.unread).length })],
  ['POST', /^\/inbox\/read-all$/, () => { INBOX.forEach((x) => { x.unread = false; }); return null; }],
  ['POST', /^\/inbox\/(\d+)\/(read|unread)$/, ({ m }) => { byId(INBOX, m[1]).unread = m[2] === 'unread'; return null; }],

  ['GET', /^\/bug-reports$/, ({ q }) => page(BUGS, q, { search: ['text', 'user/name', 'eni'] })],
  ['GET', /^\/bug-reports\/mine$/, ({ q }) => page(BUGS.filter((b) => b.user.id === 1), q, { search: ['text'] })],
  ['GET', /^\/bug-reports\/counts$/, () => bugCounts(BUGS)],
  ['GET', /^\/bug-reports\/(\d+)$/, ({ m }) => byId(BUGS, m[1])],
  ['POST', /^\/bug-reports\/(\d+)\/status$/, ({ m, body }) => Object.assign(byId(BUGS, m[1]), { status: body.status, status_comment: body.comment ?? body.status_comment ?? null, handled_by: { id: 1, name: AUTH.user.full_name }, updated: ago(0) })],

  ...codRoutes, ...overviewRoutes, ...referenceRoutes,
];

const reply = (status, body) => new Response(body == null ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

export async function server(url, options = {}) {
  const at = new URL(url, location.origin), path = at.pathname.replace(/^\/(api|auth)/, ''), method = (options.method || 'GET').toUpperCase();
  const route = ROUTES.find(([way, re]) => way === method && re.test(path));
  if (options.signal?.aborted) throw new DOMException('aborted', 'AbortError');
  if (!route) {
    console.info(`[макет] нет ответа: ${method} ${path}`);
    // Чтение без ответа — пустой список, запись — честный отказ
    return method === 'GET' ? reply(200, list([])) : reply(409, { errors: { code: 'mock', message: 'В макете это действие не показано' } });
  }
  let body = {};
  try { body = options.body ? JSON.parse(options.body) : {}; } catch { /* файл или форма */ }
  const res = route[2]({ m: path.match(route[1]), q: at.searchParams, body, me: { id: 1, name: AUTH.user.full_name } });
  return res === null ? reply(method === 'GET' ? 404 : 204, method === 'GET' ? { errors: { code: 'not_found', message: 'Не найдено' } } : null) : reply(200, structuredClone(res));
}
