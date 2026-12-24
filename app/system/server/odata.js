/* $filter, $orderby, $top и $skip — тем же языком, каким экраны спрашивают сервер. */
const TOKEN = /\s*(?:'((?:[^']|'')*)'|(\d{4}-\d\d-\d\d(?:T[\d:.]+(?:Z|[+-]\d\d:\d\d)?)?)|(-?\d+(?:\.\d+)?)|([A-Za-z_][\w/]*)|([(),:]))/y;

function tokens(text) {
  const out = [];
  TOKEN.lastIndex = 0;
  let m;
  while (TOKEN.lastIndex < text.trimEnd().length && (m = TOKEN.exec(text))) {
    out.push(m[1] !== undefined ? { v: m[1].replace(/''/g, "'") } : m[2] ? { v: m[2], date: true } : m[3] ? { v: Number(m[3]) } : m[4] ? { id: m[4] } : { p: m[5] });
  }
  return out;
}

const get = (row, path) => path.split('/').reduce((o, k) => (o == null ? null : Array.isArray(o) && k === '$count' ? o.length : o[k]), row);
const norm = (v) => (typeof v === 'string' ? v.toLowerCase() : v);
const isDate = (v) => typeof v === 'string' && /^\d{4}-\d\d-\d\d/.test(v);
function compare(a, b) {
  if (isDate(a) && isDate(b)) {
    // День без времени сравнивается днём
    if (a.length === 10 || b.length === 10) return a.slice(0, 10).localeCompare(b.slice(0, 10));
    return new Date(a) - new Date(b);
  }
  const x = norm(a), y = norm(b);
  return x === y || String(x) === String(y) ? 0 : x > y ? 1 : -1;
}
const OPS = {
  eq: (a, b) => (b === null ? a == null : a != null && compare(a, b) === 0),
  ne: (a, b) => (b === null ? a != null : a == null || compare(a, b) !== 0),
  gt: (a, b) => a != null && compare(a, b) > 0, ge: (a, b) => a != null && compare(a, b) >= 0,
  lt: (a, b) => a != null && compare(a, b) < 0, le: (a, b) => a != null && compare(a, b) <= 0,
};
const FN = {
  contains: (a, b) => String(a ?? '').toLowerCase().includes(String(b).toLowerCase()),
  startswith: (a, b) => String(a ?? '').toLowerCase().startsWith(String(b).toLowerCase()),
  endswith: (a, b) => String(a ?? '').toLowerCase().endsWith(String(b).toLowerCase()),
  tolower: (a) => String(a ?? '').toLowerCase(), trim: (a) => String(a ?? '').trim(), length: (a) => (a ?? '').length,
};

export function parseFilter(text) {
  const t = tokens(String(text || ''));
  let i = 0;
  const eat = (p) => { if (t[i]?.p === p || t[i]?.id === p) { i += 1; return true; } return false; };
  const or = () => { let a = and(); while (eat('or')) { const l = a, r = and(); a = (x) => l(x) || r(x); } return a; };
  const and = () => { let a = not(); while (eat('and')) { const l = a, r = not(); a = (x) => l(x) && r(x); } return a; };
  const not = () => { if (eat('not')) { const a = not(); return (x) => !a(x); } return test(); };
  const value = () => {
    if (eat('(')) { const a = or(); eat(')'); return a; }
    const k = t[i++];
    if (!k) return () => null;
    if (!k.id) return () => k.v;
    if (k.id === 'null') return () => null;
    if (k.id === 'true' || k.id === 'false') return () => k.id === 'true';
    if (!eat('(')) return (x) => get(x, k.id);
    if (FN[k.id]) { const args = [value()]; while (eat(',')) args.push(value()); eat(')'); return (x) => FN[k.id](...args.map((a) => a(x))); }
    // список/any(x: условие)
    const [, path, kind] = k.id.match(/^(.*)\/(any|all)$/) || [null, k.id, 'any'];
    if (eat(')')) return (x) => (get(x, path) || []).length > 0;
    const name = t[i++].id; eat(':');
    const inner = or(); eat(')');
    return (x) => (get(x, path) || [])[kind === 'all' ? 'every' : 'some']((el) => inner({ ...x, [name]: el }));
  };
  const test = () => {
    const a = value();
    const op = t[i]?.id;
    if (op === 'in') {
      i += 1; eat('(');
      const list = [];
      while (i < t.length && !eat(')')) { list.push(value()); eat(','); }
      return (x) => list.some((v) => OPS.eq(a(x), v(x)));
    }
    if (!OPS[op]) return a;
    i += 1;
    const b = value();
    return (x) => OPS[op](a(x), b(x));
  };
  return t.length ? or() : () => true;
}

/** Ответ списком: отбор, порядок и страница из адреса запроса. */
export function page(rows, params, { search = [] } = {}) {
  const pass = parseFilter(params.get('$filter'));
  const words = String(params.get('$search') || '').toLowerCase().split(/\s+/).filter(Boolean);
  let list = rows.filter((r) => pass(r) && words.every((w) => search.some((k) => String(get(r, k) ?? '').toLowerCase().includes(w))));
  const order = String(params.get('$orderby') || '').split(',').map((s) => s.trim().split(/\s+/)).filter(([k]) => k);
  if (order.length) {
    list = [...list].sort((a, b) => {
      for (const [k, dir] of order) {
        const x = get(a, k), y = get(b, k);
        const d = x == null || y == null ? (x == null) - (y == null) : typeof x === 'string' && !isDate(x) ? x.localeCompare(y, 'ru', { numeric: true }) : compare(x, y);
        if (d) return dir === 'desc' ? -d : d;
      }
      return 0;
    });
  }
  const skip = Number(params.get('$skip')) || 0, top = params.has('$top') ? Number(params.get('$top')) : list.length;
  return { items: list.slice(skip, skip + top), links: [], metadata: { pagination: { skip, top, total_count: list.length }, sorted_by: order.map(([field, o]) => ({ field, order: o || 'asc' })) } };
}
