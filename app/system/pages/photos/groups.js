export function groupByCategory(rows, order = [], none = '') {
    const byCat = new Map();
    (rows || []).forEach((p) => {
        if (!p)
            return;
        const key = p.category || none;
        if (!byCat.has(key))
            byCat.set(key, []);
        byCat.get(key).push(p);
    });
    const rank = new Map(order.map((name, i) => [name, i]));
    const weight = (name) => (name === none ? 2 : rank.has(name) ? 0 : 1);
    return [...byCat.keys()]
        .sort((a, b) => weight(a) - weight(b)
        || (rank.get(a) ?? 0) - (rank.get(b) ?? 0)
        || a.localeCompare(b))
        .map((category) => ({ category, items: byCat.get(category) }));
}
export const flatten = (groups) => groups.flatMap((g) => g.items);
