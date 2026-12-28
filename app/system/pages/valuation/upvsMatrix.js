export function variantKeys(costs, variants) {
    const seen = new Map();
    const keys = costs.map((m) => m.columns.map(({ variant }) => {
        if (!variant)
            return null;
        const n = (seen.get(variant) || 0) + 1;
        seen.set(variant, n);
        return n === 1 ? variant : `${variant} (${n})`;
    }));
    const available = new Set(variants.map((v) => v.variant));
    const all = keys.flat();
    const repeated = [...seen.values()].some((count) => count > 1);
    return (costs.length > 1 || repeated) && all.length === variants.length && available.size === all.length
        && all.every((v) => v && available.has(v)) ? keys : null;
}
export function areaColumns(columns) {
    const parts = columns.map((c) => (c.label || '').split(' · '));
    if (!parts.length || !parts.every((p) => p.length === 6 && /^группа капитальности$/i.test(p[2])
        && /^площадь.*(?:кв\. м|м²),? до$/i.test(p[4]) && /^\d[\d ]*$/.test(p[5])))
        return null;
    const groups = [];
    const items = parts.map(([kind, detail, , grade, , limit]) => {
        const name = /^склады/i.test(kind) && /^(каменные|деревянные)$/i.test(detail)
            ? detail[0].toUpperCase() + detail.slice(1) + ' склады' : kind;
        const title = name + ' · ' + grade;
        const start = groups.at(-1)?.title !== title;
        if (start)
            groups.push({ title, span: 1 });
        else
            groups.at(-1).span++;
        return { name, grade, limit, start };
    });
    return { items, groups, title: [...new Set(parts.map(([kind, detail]) => /^мастерские$/i.test(kind) ? kind + ' ' + detail : kind))].join(' · ') };
}
export function beltGap(rows, index) {
    const prev = Number(rows[index - 1]?.belt);
    const current = Number(rows[index]?.belt);
    return prev > 0 && Number.isInteger(prev) && current === prev + 2 ? String(prev + 1) : null;
}
export function inThousands(d, m) {
    return /тыс\.?\s*руб/i.test(m.caption || '')
        || (d.collection === '12B' && d.table_no === '168' && m.unit === 'km' && String(d.source_topic) === '15485');
}
export function zonePrice(d, m, zone, i) {
    if (!m || m.axis !== 'belt')
        return null;
    const rows = m.rows.filter((r) => r.belt === zone);
    const value = rows.length === 1 ? rows[0].values[i] : null;
    return value == null ? null : inThousands(d, m) ? value * 1000 : value;
}
export function separateWeights(costs, variants) {
    if (costs?.length !== 1 || variants?.length < 2)
        return false;
    const labels = costs[0].columns.map((c) => c.variant).filter(Boolean);
    const used = new Set(labels);
    if (variantKeys(costs, variants))
        return false;
    if (variants.some((v) => used.has(v.variant?.replace(/ \(\d+\)$/, '')) && / \(\d+\)$/.test(v.variant)))
        return true;
    return used.size < labels.length && variants.some((v) => v.variant && !used.has(v.variant));
}
