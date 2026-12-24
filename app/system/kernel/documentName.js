import { apiGet, listQuery } from './api.js';
export function nameFromFile(fileName) {
    const base = String(fileName || '').split(/[\\/]/).pop().trim();
    const dot = base.lastIndexOf('.');
    return (dot > 0 ? base.slice(0, dot) : base).trim();
}
const norm = (s) => String(s || '').trim().toLowerCase();
export function freeName(base, taken = []) {
    const busy = new Set([...taken].map(norm));
    let name = base;
    for (let k = 2; busy.has(norm(name)); k++)
        name = `${base} (${k})`;
    return name;
}
export async function takenNames(base) {
    const v = norm(base).replace(/'/g, "''");
    if (!v)
        return [];
    try {
        const body = await apiGet('/documents?' + listQuery({
            filter: `is_photo eq false and startswith(tolower(name),'${v}')`, top: 100, skip: 0,
        }));
        return ((body && body.items) || []).map((d) => d.name || '');
    }
    catch {
        return [];
    }
}
export function applySuggestedName(draft, { fileName, taken = [] }) {
    if (draft.nameTouched)
        return false;
    const base = nameFromFile(fileName);
    const next = base ? freeName(base, taken) : '';
    if (next === draft.name)
        return false;
    draft.name = next;
    return true;
}
