export const ROWS = ['inst', 'sub', 'obj', 'all'];
export const VIEWS = ['table', 'columns', 'bars', 'pie'];
export const ACCESS = ['me', 'roles', 'all'];
export const MAX_GROUPS = 3;
export const COUNT = 'count';
const OPS = {
    list: ['eq', 'ne', 'in'],
    number: ['between'],
    percent: ['between'],
    date: ['between'],
    text: ['contains'],
    bool: ['is'],
};
export const opsFor = (type) => OPS[type] || ['eq'];
export function blankValue(op) {
    if (op === 'between')
        return [null, null];
    if (op === 'in')
        return [];
    if (op === 'is')
        return true;
    return '';
}
export function newDraft(tabFilters = null) {
    return {
        rows: 'inst', tree: false, group_by: [], columns: [], filters: [],
        sort: [], totals: { groups: true, grand: true }, view: 'table', measure: COUNT,
        tab_filters: tabFilters,
    };
}
export function draftOf(definition, tabFilters = null) {
    const d = definition || {};
    const base = newDraft(tabFilters);
    return {
        ...base,
        rows: ROWS.includes(d.rows) ? d.rows : base.rows,
        tree: !!d.tree,
        group_by: Array.isArray(d.group_by) ? d.group_by.slice(0, MAX_GROUPS) : [],
        columns: Array.isArray(d.columns) ? [...new Set(d.columns)] : [],
        filters: Array.isArray(d.filters) ? d.filters.map((f) => ({ ...f })) : [],
        sort: Array.isArray(d.sort) ? d.sort.map((s) => ({ key: s.key, desc: !!s.desc })) : [],
        totals: { groups: d.totals ? !!d.totals.groups : true, grand: d.totals ? !!d.totals.grand : true },
        view: VIEWS.includes(d.view) ? d.view : 'table',
        measure: typeof d.measure === 'string' && d.measure ? d.measure : COUNT,
        tab_filters: d.tab_filters || tabFilters,
        report_date: d.report_date,
    };
}
function filterReady(f) {
    const v = f.value;
    if (f.op === 'between')
        return Array.isArray(v) && v.some((x) => x !== null && x !== '' && x !== undefined);
    if (f.op === 'in')
        return Array.isArray(v) && v.length > 0;
    if (f.op === 'is')
        return typeof v === 'boolean';
    return v !== null && v !== undefined && String(v).trim() !== '';
}
function cleanValue(f, type) {
    if (f.op === 'between') {
        const conv = (x) => (x === null || x === '' || x === undefined ? null : type === 'date' ? String(x) : Number(x));
        return [conv(f.value[0]), conv(f.value[1])];
    }
    if (f.op === 'contains')
        return String(f.value).trim();
    return f.value;
}
export function buildDefinition(draft, fields = [], { keepFilters = true } = {}) {
    const byKey = new Map(fields.map((f) => [f.key, f]));
    const known = (key) => !fields.length || byKey.has(key);
    const can = (key, flag) => !fields.length || (byKey.get(key) || {})[flag] !== false;
    const group_by = [...new Set(draft.group_by)].filter((k) => known(k) && can(k, 'groupable')).slice(0, MAX_GROUPS);
    const columns = [...new Set(draft.columns)].filter(known);
    const filters = draft.filters
        .filter((f) => known(f.key) && can(f.key, 'filterable') && opsFor((byKey.get(f.key) || {}).type || 'list').includes(f.op) && filterReady(f))
        .map((f) => ({ key: f.key, op: f.op, value: cleanValue(f, (byKey.get(f.key) || {}).type) }));
    const sort = draft.sort.filter((s) => known(s.key) && can(s.key, 'sortable')).map((s) => ({ key: s.key, desc: !!s.desc }));
    const def = {
        rows: ROWS.includes(draft.rows) ? draft.rows : 'inst',
        tree: draft.rows !== 'obj' && !!draft.tree,
        group_by, columns, filters, sort,
        totals: { groups: !!draft.totals.groups, grand: !!draft.totals.grand },
        view: VIEWS.includes(draft.view) ? draft.view : 'table',
    };
    const measure = draft.measure;
    if (measure && measure !== COUNT && columns.includes(measure) && (!fields.length || (byKey.get(measure) || {}).type === 'number'))
        def.measure = measure;
    if (draft.report_date)
        def.report_date = draft.report_date;
    if (keepFilters && draft.tab_filters)
        def.tab_filters = { ...draft.tab_filters };
    return def;
}
export function validateDefinition(def) {
    if (!def.columns || !def.columns.length)
        return 'noColumns';
    return null;
}
export function validateSave({ name, access_mode, role_ids }, def) {
    const col = validateDefinition(def);
    if (col)
        return col;
    if (!String(name || '').trim())
        return 'noName';
    if (access_mode === 'roles' && !(role_ids || []).length)
        return 'noRoles';
    return null;
}
export function saveBody({ name, description, access_mode, role_ids, keep_filters }, draft, fields) {
    return {
        name: String(name).trim(),
        description: String(description || '').trim(),
        access_mode: ACCESS.includes(access_mode) ? access_mode : 'me',
        role_ids: access_mode === 'roles' ? [...new Set(role_ids || [])] : [],
        keep_filters: !!keep_filters,
        definition: buildDefinition(draft, fields, { keepFilters: !!keep_filters }),
    };
}
export function moveColumn(cols, from, to) {
    const out = cols.slice();
    if (from < 0 || from >= out.length || to < 0 || to >= out.length || from === to)
        return out;
    const [x] = out.splice(from, 1);
    out.splice(to, 0, x);
    return out;
}
export function shiftColumn(cols, key, delta) {
    const i = cols.indexOf(key);
    return i < 0 ? cols.slice() : moveColumn(cols, i, Math.max(0, Math.min(cols.length - 1, i + delta)));
}
export function addColumn(cols, key, at = cols.length) {
    if (cols.includes(key))
        return cols.slice();
    const out = cols.slice();
    out.splice(Math.max(0, Math.min(at, out.length)), 0, key);
    return out;
}
export function columnGroups(cols, groupOf) {
    const out = [];
    const byGroup = new Map();
    cols.forEach((key) => {
        const g = groupOf(key);
        if (!byGroup.has(g)) {
            const blk = { group: g, keys: [] };
            byGroup.set(g, blk);
            out.push(blk);
        }
        byGroup.get(g).keys.push(key);
    });
    return out;
}
export const groupedColumns = (cols, groupOf) => columnGroups(cols, groupOf).flatMap((g) => g.keys);
export function addGroupedColumn(cols, key, groupOf, at = null) {
    if (cols.includes(key))
        return groupedColumns(cols, groupOf);
    const blocks = columnGroups(cols, groupOf);
    const g = groupOf(key);
    const blk = blocks.find((x) => x.group === g);
    if (!blk)
        return [...groupedColumns(cols, groupOf), key];
    const i = at != null ? blk.keys.indexOf(at) : -1;
    blk.keys.splice(i < 0 ? blk.keys.length : i, 0, key);
    return blocks.flatMap((x) => x.keys);
}
export function moveInGroup(cols, key, to, groupOf) {
    const blocks = columnGroups(cols, groupOf);
    const blk = blocks.find((x) => x.keys.includes(key));
    if (!blk || !blk.keys.includes(to))
        return blocks.flatMap((x) => x.keys);
    blk.keys = moveColumn(blk.keys, blk.keys.indexOf(key), blk.keys.indexOf(to));
    return blocks.flatMap((x) => x.keys);
}
export function shiftInGroup(cols, key, delta, groupOf) {
    const blocks = columnGroups(cols, groupOf);
    const blk = blocks.find((x) => x.keys.includes(key));
    if (blk)
        blk.keys = shiftColumn(blk.keys, key, delta);
    return blocks.flatMap((x) => x.keys);
}
export function moveColumnGroup(cols, from, to, groupOf) {
    const blocks = columnGroups(cols, groupOf);
    const i = blocks.findIndex((x) => x.group === from);
    const j = blocks.findIndex((x) => x.group === to);
    return moveColumn(blocks, i, j).flatMap((x) => x.keys);
}
export function shiftColumnGroup(cols, group, delta, groupOf) {
    const blocks = columnGroups(cols, groupOf);
    const i = blocks.findIndex((x) => x.group === group);
    if (i < 0)
        return blocks.flatMap((x) => x.keys);
    return moveColumn(blocks, i, Math.max(0, Math.min(blocks.length - 1, i + delta))).flatMap((x) => x.keys);
}
export function addGroup(groups, key) {
    if (groups.includes(key) || groups.length >= MAX_GROUPS)
        return groups.slice();
    return [...groups, key];
}
export function visibleItems(items, collapsed) {
    const out = [];
    let hideBelow = null;
    items.forEach((it, i) => {
        const lvl = it.level || 0;
        if (hideBelow !== null && lvl > hideBelow)
            return;
        hideBelow = null;
        out.push({ item: it, index: i });
        if (collapsed.has(itemKey(it, i)))
            hideBelow = lvl;
    });
    return out;
}
export const itemKey = (it, i) => (it.path ? JSON.stringify(it.path) : `#${i}`) + (it.node_id != null ? `|${it.node_id}` : '');
export const hasChildren = (items, i) => i + 1 < items.length && (items[i + 1].level || 0) > (items[i].level || 0) && items[i + 1].type !== 'total';
export function chartRows(items) {
    const groups = items.filter((it) => it.type === 'group' && (it.level || 0) === 0);
    if (groups.length)
        return groups;
    return items.filter((it) => it.type === 'row' && (it.level || 0) === 0);
}
export const measureColumns = (columns) => (columns || []).filter((c) => c.type === 'number');
export function measureOf(columns, measure = COUNT) {
    const col = measure && measure !== COUNT ? measureColumns(columns).find((c) => c.key === measure) : null;
    return col ? { key: col.key, name: col.name, count: false } : { key: COUNT, name: null, count: true };
}
export function measureValue(item, measure) {
    if (!item)
        return 0;
    if (measure && !measure.count)
        return Number((item.values || {})[measure.key]) || 0;
    if (item.count != null)
        return Number(item.count) || 0;
    return item.type === 'row' ? 1 : 0;
}
const statusIdOf = (item) => {
    const path = (item && item.path) || [];
    const id = path[path.length - 1];
    return id === null || id === undefined ? null : Number(id);
};
export function statusCounts(segs, statuses) {
    const out = {};
    segs.forEach((s) => {
        const st = statuses.find((x) => x.id === s.statusId);
        if (st)
            out[st.code] = (out[st.code] || 0) + s.value;
    });
    return out;
}
export function segByCode(bar, code, statuses) {
    const st = statuses.find((x) => x.code === code);
    return (bar && st && bar.segs.find((s) => s.statusId === st.id)) || null;
}
export function statusBars(items, statusLevel, measure = measureOf([])) {
    const seg = (it) => ({ item: it, value: measureValue(it, measure), statusId: statusIdOf(it) });
    const groups = items.filter((it) => it.type === 'group');
    if (statusLevel === 0) {
        const segs = groups.filter((it) => !it.level).map(seg);
        return segs.length ? [{ item: null, segs }] : [];
    }
    const bars = [];
    let cur = null;
    groups.forEach((it) => {
        const lvl = it.level || 0;
        if (lvl === statusLevel - 1) {
            cur = { item: it, segs: [] };
            bars.push(cur);
        }
        else if (lvl === statusLevel && cur)
            cur.segs.push(seg(it));
    });
    return bars;
}
export function pieSlices(values) {
    const total = values.reduce((s, v) => s + Math.max(0, v), 0);
    if (!total)
        return [];
    let a = 0;
    return values.map((v) => {
        const share = Math.max(0, v) / total;
        const s = { from: a, to: a + share * Math.PI * 2, share };
        a = s.to;
        return s;
    });
}
export const nameFilter = (q) => {
    const s = String(q || '').trim().replace(/'/g, "''");
    return s ? `contains(name,'${s}')` : '';
};
