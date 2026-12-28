import { t as translateText } from '../../localization/index.js';
import { MASKS, emptyMask, maskActive, maskFilter, maskSummary } from '../../kernel/colMask.js';
import { emptyText, textActive } from '../../kernel/colFilter.js';
const DEFS = {
    estate: {
        eni: { kind: 'mask', mask: 'eni' },
        title: { kind: 'text', field: 'title', min: 3 },
    },
    vehicle: {
        title: { kind: 'text', field: 'title', min: 2 },
        regNo: { kind: 'mask', mask: 'plate' },
        vin: { kind: 'mask', mask: 'vin' },
    },
    mechanisms: {
        title: { kind: 'text', field: 'title', min: 2 },
        regNo: { kind: 'text', field: 'reg_no', min: 2 },
    },
};
export function colFilterDef(tab, key) {
    const def = (DEFS[tab] || DEFS.estate)[key];
    return def ? { ...def, key } : null;
}
export const emptyColFilter = (def) => (def.kind === 'mask' ? emptyMask(MASKS[def.mask]) : emptyText(def));
export const colActive = (def, f) => (def.kind === 'mask' ? maskActive(f) : textActive(f));
const lit = (v) => `'${String(v).replace(/'/g, "''")}'`;
function textFilter(def, f) {
    const q = f.q.trim().toLowerCase();
    if (f.mode === 'eq' && q)
        return `tolower(${def.field}) eq ${lit(q)}`;
    if (q.length < (def.min || 1))
        return '';
    const fn = f.mode === 'starts' ? 'startswith' : 'contains';
    return `${fn}(tolower(${def.field}),${lit(q)})`;
}
export function colFiltersOData(filter) {
    const tab = filter.tab || 'estate';
    return Object.entries(filter.cols || {}).map(([key, f]) => {
        const def = colFilterDef(tab, key);
        if (!def || !colActive(def, f))
            return '';
        return def.kind === 'mask' ? maskFilter(MASKS[def.mask], f) : textFilter(def, f);
    }).filter(Boolean);
}
export function colFilterChips(filter, labelOf) {
    const tab = filter.tab || 'estate';
    return Object.entries(filter.cols || {}).flatMap(([key, f]) => {
        const def = colFilterDef(tab, key);
        if (!def || !colActive(def, f))
            return [];
        const text = def.kind === 'mask' ? maskSummary(MASKS[def.mask], f, translateText) : `«${f.q.trim()}»`;
        return [{ key: 'col', value: key, label: `${labelOf(key)}: ${text}` }];
    });
}
export function liveColFilters(filter) {
    const tab = filter.tab || 'estate';
    return Object.fromEntries(Object.entries(filter.cols || {}).filter(([key, f]) => {
        const def = colFilterDef(tab, key);
        return def && colActive(def, f);
    }));
}
export function colFiltersToQuery(filter) {
    const live = liveColFilters(filter);
    return Object.keys(live).length ? JSON.stringify(live) : '';
}
export function colFiltersFromQuery(raw, tab) {
    if (!raw)
        return {};
    try {
        const parsed = JSON.parse(raw);
        const cols = {};
        for (const [key, f] of Object.entries(parsed)) {
            const def = colFilterDef(tab, key);
            if (!def || !f || typeof f !== 'object')
                continue;
            const value = { ...emptyColFilter(def), ...f };
            if (def.kind === 'text' && !f.mode)
                value.mode = 'contains';
            if (colActive(def, value))
                cols[key] = value;
        }
        return cols;
    }
    catch {
        return {};
    }
}
export function registryFields(tab) {
    const counts = {
        docs: { kind: 'number', path: 'metrics/docs' }, photos: { kind: 'number', path: 'metrics/photos' },
        notes: { kind: 'number', path: 'metrics/pending_notes' }, updatedAt: { kind: 'date', clock: true, path: 'updated' },
    };
    if (tab && tab !== 'estate')
        return counts;
    return {
        ...counts, area: { kind: 'number', path: 'metrics/area' }, landArea: { kind: 'number', path: 'metrics/land_area' },
        oiCount: { kind: 'number', path: 'metrics/oi_count' },
    };
}
