import { t } from '../../localization/index.js';
import { dictionaryLabel } from '../../kernel/dictionaryLabels.js';
export function byRole(rows) {
    const by = new Map();
    rows.forEach((r) => {
        const key = r.group_id || 0;
        if (!by.has(key)) {
            by.set(key, { id: key, name: r.group ? dictionaryLabel('Role', r.group) : t('pages.stats.team.group.none'), sort: key ? r.group_sort ?? 98 : 99, rows: [] });
        }
        by.get(key).rows.push(r);
    });
    return [...by.values()].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name, 'ru'));
}
export function rolePage(groups, page, size) {
    const from = (page - 1) * size, to = from + size;
    const out = [];
    let at = 0;
    groups.forEach((g) => {
        const lo = Math.max(from, at), hi = Math.min(to, at + g.rows.length);
        if (lo < hi)
            out.push({ group: g, rows: g.rows.slice(lo - at, hi - at), ends: at + g.rows.length <= to });
        at += g.rows.length;
    });
    return out;
}
export const roleHeadText = (g) => t('pages.stats.team.group.head', { name: g.name, n: g.rows.length });
export const clampPage = (page, size, total) => Math.min(Math.max(1, page), Math.max(1, Math.ceil(total / size)));
