import { fieldConditions } from '../../kernel/tableFilters.js';
import { t as translate } from '../../localization/index.js';
const ACCOUNT_CODES = ['31111', '31112', '31113', '31121', '31122', '31123', '31131', '31132', '31211', '31221', '31222', '31223', '31224', '31311', '31321', '31331', '31411', '31412'];
const ACCOUNT_GROUPS = ['3111', '3112', '3141'];
const ct = (k, p) => translate(`pages.cod.inv.code.${k}`, p);
export const NO_CODE = 'none';
export const NO_STATUS = 'none';
export const codeName = (code) => { const c = String(code || '').slice(0, 5); return ACCOUNT_CODES.includes(c) ? ct(c) : ''; };
export function codeTitle(code) {
    const c = String(code || '').trim();
    if (!c)
        return '';
    if (codeName(c))
        return `${c} · ${codeName(c)}`;
    if (ACCOUNT_GROUPS.includes(c))
        return ct('group', { code: c, name: ct(c) });
    if (c.length >= 5 && ACCOUNT_GROUPS.includes(c.slice(0, 4)))
        return `${c} · ${ct(c.slice(0, 4))}`;
    return ct('unknown', { code: c });
}
export const ALLOC = ['no', 'in', 'kit', 'skip', 'chk', 'gone'];
export const ALLOC_TONE = { no: 'violet', in: 'green', kit: 'blue', skip: 'slate', chk: 'amber', gone: 'rose' };
export const ALLOC_QUIET = new Set();
export const STATUS_TONE = { 'Основной список': 'blue', 'Резерв': 'teal', 'Не требует оценки': 'slate', 'На оценку': 'green', 'На рассмотрении': 'amber', 'На инвентаризацию': 'blue', 'Вне ТЗ': 'rose' };
const TYPE_TONES = ['blue', 'teal', 'violet', 'amber', 'green', 'rose'];
export function typeTone(name) {
    let h = 0;
    for (const c of String(name))
        h = (h * 31 + c.charCodeAt(0)) % 9973;
    return TYPE_TONES[h % TYPE_TONES.length];
}
export function shortWords(text, max = 22) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    let out = '';
    for (const w of words) {
        if (!out) {
            out = w;
            continue;
        }
        if (!/[\p{L}\d]/u.test(w) || out.length + 1 + w.length > max)
            return `${out}…`;
        out += ` ${w}`;
    }
    return out;
}
export const INV_STATUSES = ['На оценку', 'На рассмотрении', 'На инвентаризацию', 'Вне ТЗ', 'Основной список', 'Резерв', 'Не требует оценки'];
export const LAYOUTS = ['list', 'row', 'same', 'type'];
export const GROUP_MODES = ['inst', 'type', 'alloc'];
const odataText = (s) => String(s).trim().toLowerCase().replace(/'/g, "''");
const and = (...parts) => parts.filter(Boolean).map((p) => (parts.filter(Boolean).length > 1 ? `(${p})` : p)).join(' and ');
export const inventoryFields = {
    name: { path: 'name' }, type: { path: 'object_type' }, inv_no: { path: 'inv_no' }, src: { path: 'institution_name' },
    qty: { kind: 'number', path: 'qty' }, cost_initial: { kind: 'number', path: 'cost_initial' }, cost_balance: { kind: 'number', path: 'cost_balance' },
};
export function inventoryFilter(f = {}) {
    const q = String(f.q || '').trim();
    return and(fieldConditions(inventoryFields, f.fields), q ? `contains(tolower(name),'${odataText(q)}') or inv_no eq '${q.replace(/'/g, "''")}'` : '', f.code === NO_CODE ? "account_code eq null or account_code eq ''" : f.code ? `account_code eq '${f.code}'` : '', ...(f.statusOff || []).filter((x) => x !== NO_STATUS).map((x) => (f.statusOff.includes(NO_STATUS) ? '' : 'inv_status eq null or ')
        + `inv_status ne '${String(x).replace(/'/g, "''")}'`), (f.statusOff || []).includes(NO_STATUS) ? "inv_status ne null and inv_status ne ''" : '', f.alloc ? `alloc eq '${f.alloc}'` : '', f.card === 'none' ? 'card_id eq null' : f.card === 'some' ? 'card_id ne null' : '', f.inst ? `institution_id eq ${+f.inst}` : '', f.checks ? 'has_checks eq true' : '');
}
const GROUP_ORDER = {
    inst: ['institution_name asc', 'account_code asc'],
    type: ['account_code asc', 'object_type asc'],
    alloc: ['alloc asc', 'account_code asc'],
};
export function inventoryOrder(mode, sort) {
    const head = GROUP_ORDER[mode] || GROUP_ORDER.inst;
    const tail = sort && sort.key ? `${sort.key} ${sort.dir}` : 'name asc';
    return [...head, tail].join(',');
}
const NO_TYPE = '';
const groupKeys = (mode, r) => {
    if (mode === 'type')
        return [String(r.account_code || ''), r.object_type || NO_TYPE];
    if (mode === 'alloc')
        return [r.alloc || 'no', String(r.account_code || '')];
    return [String(r.institution_id ?? ''), String(r.account_code || '')];
};
const groupLabel = (mode, level, r) => {
    if (mode === 'type')
        return level ? (r.object_type || NO_TYPE) : String(r.account_code || '');
    if (mode === 'alloc')
        return level ? String(r.account_code || '') : (r.alloc || 'no');
    return level ? String(r.account_code || '') : (r.institution_name || '');
};
const costOf = (r) => +r.cost_initial || 0;
export function groupRows(rows, mode = 'inst') {
    const top = [];
    const byKey = new Map();
    rows.forEach((r) => {
        const [a, b] = groupKeys(mode, r);
        let g = byKey.get(a);
        if (!g) {
            g = { key: a, label: groupLabel(mode, 0, r), level: 0, rows: [], kids: [], byKid: new Map() };
            byKey.set(a, g);
            top.push(g);
        }
        let k = g.byKid.get(b);
        if (!k) {
            k = { key: `${a}|${b}`, label: groupLabel(mode, 1, r), level: 1, rows: [] };
            g.byKid.set(b, k);
            g.kids.push(k);
        }
        g.rows.push(r);
        k.rows.push(r);
    });
    const total = (list) => ({
        count: list.length,
        qty: list.reduce((s, r) => s + (+r.qty || 0), 0),
        cost: list.filter((r) => r.alloc !== 'chk').reduce((s, r) => s + costOf(r), 0),
    });
    return top.map((g) => { delete g.byKid; return { ...g, ...total(g.rows), kids: g.kids.map((k) => ({ ...k, ...total(k.rows) })) }; });
}
export function foldSame(rows) {
    const out = [];
    const byKey = new Map();
    rows.forEach((r) => {
        const key = `${String(r.name || '').trim().toLowerCase()}|${+r.cost_initial || 0}`;
        let p = byKey.get(key);
        if (!p) {
            p = { name: r.name, cost: r.cost_initial, ids: [] };
            byKey.set(key, p);
            out.push(p);
        }
        p.ids.push(String(r.id));
    });
    return out;
}
export function flatten(groups, collapsed = new Set()) {
    const out = [];
    groups.forEach((g) => {
        out.push({ group: g });
        if (collapsed.has(g.key))
            return;
        g.kids.forEach((k) => {
            out.push({ group: k });
            if (!collapsed.has(k.key))
                k.rows.forEach((r) => out.push({ row: r }));
        });
    });
    return out;
}
export function toggleRows(selected, ids, on) {
    const next = new Set(selected);
    ids.map(String).forEach((id) => (on ? next.add(id) : next.delete(id)));
    return next;
}
export function checkState(ids, selected) {
    const n = ids.filter((id) => selected.has(String(id))).length;
    return { checked: ids.length > 0 && n === ids.length, indeterminate: n > 0 && n < ids.length };
}
export function rangeIds(order, from, to) {
    const a = order.indexOf(String(from));
    const b = order.indexOf(String(to));
    if (a < 0 || b < 0)
        return [String(to)];
    return order.slice(Math.min(a, b), Math.max(a, b) + 1);
}
export const ocKindOf = (code) => (String(code || '').startsWith('31121') ? 'vehicle' : 'mech');
const unitPrice = (r) => (+r.qty ? Math.round((+r.cost_initial || 0) / +r.qty * 100) / 100 : +r.cost_initial || 0);
export function layoutPreview(rows, layout = 'list') {
    const cards = new Map();
    rows.forEach((r) => {
        const kind = ocKindOf(r.account_code);
        const inst = r.institution_name || '';
        const name = String(r.name || '').trim();
        let key;
        let title;
        let hint = '';
        if (layout === 'row') {
            key = `r${r.id}`;
            title = name;
            hint = r.inv_no ? `инв. ${r.inv_no}` : `стр. ${r.source_row ?? r.id}`;
        }
        else if (layout === 'same') {
            key = [r.institution_id, kind, name.toLowerCase(), r.account_code, unitPrice(r)].join('|');
            title = name;
            hint = `${unitPrice(r)} сом`;
        }
        else if (layout === 'type') {
            key = [r.institution_id, kind, r.object_type || ''].join('|');
            title = `${r.object_type || 'Вид не определён'} — ${inst}`;
        }
        else {
            key = [r.institution_id, kind].join('|');
            title = `Основные средства — ${inst}`;
        }
        let c = cards.get(key);
        if (!c) {
            c = { key, title, hint, kind, inst, ids: [], units: 0, qty: 0, cost: 0, noType: layout === 'type' && !r.object_type };
            cards.set(key, c);
        }
        c.ids.push(r.id);
        c.units += 1;
        c.qty += +r.qty || 0;
        c.cost += +r.cost_balance || 0;
    });
    return uniqueTitles([...cards.values()]);
}
function uniqueTitles(cards) {
    const seen = new Map();
    cards.forEach((c) => seen.set(c.title.toLowerCase(), (seen.get(c.title.toLowerCase()) || 0) + 1));
    cards.forEach((c) => { if (seen.get(c.title.toLowerCase()) > 1 && c.hint)
        c.title = `${c.title} · ${c.hint}`; });
    return cards;
}
export function badTitles(cards) {
    const count = new Map();
    cards.forEach((c) => { const k = c.title.trim().toLowerCase(); count.set(k, (count.get(k) || 0) + 1); });
    return new Set(cards.map((c, i) => (!c.title.trim() || count.get(c.title.trim().toLowerCase()) > 1 ? i : -1)).filter((i) => i >= 0));
}
export function kitPlan(rows) {
    const bases = rows.filter((r) => r.alloc === 'in' && r.card_item_id);
    if (bases.length !== 1)
        return { error: bases.length ? 'many' : 'none' };
    const kids = rows.filter((r) => r !== bases[0] && (r.alloc === 'no' || r.alloc === 'chk'));
    if (!kids.length)
        return { error: 'empty' };
    return { parent: bases[0], kids };
}
export function cardsOf(rows) {
    const m = new Map();
    rows.forEach((r) => {
        if (!r.card_id)
            return;
        const c = m.get(r.card_id) || { id: r.card_id, title: r.card_title || `№ ${r.card_id}`, rows: 0 };
        c.rows += 1;
        m.set(r.card_id, c);
    });
    return [...m.values()].sort((a, b) => b.rows - a.rows || String(a.title).localeCompare(String(b.title), 'ru'));
}
export function summaryByCode(totals = []) {
    const m = new Map();
    totals.forEach((t) => {
        const code = String(t.account_code || '');
        const x = m.get(code) || { code, rows: 0, cost: 0, done: 0, check: 0 };
        x.rows += +t.rows || 0;
        if (t.alloc !== 'chk')
            x.cost += +t.cost || 0;
        if (t.alloc === 'in' || t.alloc === 'kit' || t.alloc === 'skip')
            x.done += +t.rows || 0;
        if (t.alloc === 'chk')
            x.check += +t.rows || 0;
        m.set(code, x);
    });
    return [...m.values()].sort((a, b) => a.code.localeCompare(b.code));
}
export function checksOf(r) {
    const c = r && r.checks;
    if (Array.isArray(c))
        return c.filter((x) => x && x.code);
    if (c && typeof c === 'object')
        return Object.keys(c).map((code) => ({ code, text: String(c[code] ?? '') }));
    return [];
}
export function statusCounts(totals = []) {
    const out = {};
    totals.forEach((t) => { const k = t.inv_status ? String(t.inv_status) : NO_STATUS; out[k] = (out[k] || 0) + (+t.rows || 0); });
    return out;
}
export function allocCounts(totals = []) {
    const out = Object.fromEntries(ALLOC.map((a) => [a, 0]));
    totals.forEach((t) => { if (t.alloc in out)
        out[t.alloc] += +t.rows || 0; });
    return out;
}
export function leafCount(key, kidsOf, memo = new Map()) {
    if (memo.has(key))
        return memo.get(key);
    const kids = kidsOf(key).filter((k) => k.kind !== 'obj');
    const n = kids.reduce((s, k) => s + (kidsOf(k.key).some((x) => x.kind !== 'obj') ? leafCount(k.key, kidsOf, memo) : 1), 0);
    memo.set(key, n);
    return n;
}
export function nodeLevel(n, hasSubs) {
    if (hasSubs)
        return 'head';
    return n.parentKey ? 'sub' : 'inst';
}
export function summaryStats(totals = []) {
    let rows = 0;
    let done = 0;
    let cost = 0;
    totals.forEach((t) => {
        const n = +t.rows || 0;
        rows += n;
        if (t.alloc === 'in' || t.alloc === 'kit' || t.alloc === 'skip')
            done += n;
        if (t.alloc !== 'chk')
            cost += +t.cost || 0;
    });
    return { rows, done, cost, pct: rows ? Math.round(done / rows * 1000) / 10 : null };
}
export function childrenStats(children = []) {
    return children.reduce((s, c) => ({ subs: s.subs + 1, rows: s.rows + (+c.rows || 0), cards: s.cards + (+c.cards || 0) }), { subs: 0, rows: 0, cards: 0 });
}
export function sortOwnerDocs(items = []) {
    return [...items].sort((a, b) => (a.owner_known === b.owner_known ? 0 : a.owner_known ? 1 : -1) || String(a.name || '').localeCompare(String(b.name || ''), 'ru'));
}
export function aggregateKids(kids = [], children = []) {
    const byNode = new Map(children.map((c) => [String(c.cod_node_id), c]));
    return kids.map((k) => {
        let rows = 0;
        let cost = 0;
        let cards = 0;
        let done = 0;
        (k.ids || [k.nodeId]).forEach((id) => {
            const c = byNode.get(String(id));
            if (!c)
                return;
            const n = +c.rows || 0;
            rows += n;
            cost += +c.cost || 0;
            cards += +c.cards || 0;
            done += n * (+c.alloc_done_pct || 0) / 100;
        });
        const self = byNode.get(String(k.nodeId));
        return { ...k, rows, cost, cards, pct: rows ? Math.round(done / rows * 1000) / 10 : null, unres: k.hasKids && self ? +self.rows || 0 : 0 };
    });
}
export function codeKey(code) {
    let c = String(code || '').replace(/\D/g, '');
    if (c.startsWith('42'))
        c = `31${c.slice(2)}`;
    return c.length >= 5 ? c.slice(0, 5) : c;
}
export function codeGroups(totals = []) {
    const m = new Map();
    totals.forEach((t) => {
        const k = codeKey(t.account_code);
        const x = m.get(k) || { code: k, rows: 0, cost: 0 };
        x.rows += +t.rows || 0;
        if (t.alloc !== 'chk')
            x.cost += +t.cost || 0;
        m.set(k, x);
    });
    return [...m.values()].sort((a, b) => b.rows - a.rows);
}
