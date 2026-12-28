export const FLOOR_SEP = ' · ';
let floorCats = new Set();
export function registerFloorCategories(values) {
    const next = new Set();
    (values || []).forEach((v) => {
        if (!v || !v.by_floor)
            return;
        if (v.name)
            next.add(v.name);
        if (v.original_name)
            next.add(v.original_name);
    });
    floorCats = next;
}
function isFloorCategory(cat) {
    return floorCats.has(cat);
}
function floorCategoryNames() {
    return [...floorCats];
}
export function floorPhotoKey(cat, floorName) {
    return `${cat}${FLOOR_SEP}${floorName}`;
}
const savedFloors = (oi) => ((oi && oi.floorList) || []).filter((f) => f && f.id != null && String(f.name || '').trim());
export function floorSections(oi, cat) {
    if (!isFloorCategory(cat))
        return [];
    const ids = (oi && oi.photoFloorIds) || {};
    return savedFloors(oi).map((f) => {
        const id = String(f.id);
        const held = Object.keys(ids).find((k) => String(ids[k]) === id && k.startsWith(cat + FLOOR_SEP));
        return { key: held || floorPhotoKey(cat, f.name), floorId: f.id, name: f.name };
    });
}
export function photoSlot(oi, key) {
    const ids = (oi && oi.photoFloorIds) || {};
    if (ids[key] != null) {
        const base = floorCategoryNames().find((c) => key.startsWith(c + FLOOR_SEP))
            || key.slice(0, Math.max(0, key.indexOf(FLOOR_SEP))) || key;
        return { cat: base, floorId: ids[key] };
    }
    for (const cat of floorCategoryNames()) {
        if (!key.startsWith(cat + FLOOR_SEP))
            continue;
        const hit = floorSections(oi, cat).find((s) => s.key === key);
        if (hit)
            return { cat, floorId: hit.floorId };
    }
    return { cat: key, floorId: null };
}
export function floorLabel(oi, key) {
    const slot = photoSlot(oi, key);
    if (slot.floorId == null)
        return key;
    const row = savedFloors(oi).find((f) => String(f.id) === String(slot.floorId));
    return row ? row.name : key.slice(slot.cat.length + FLOOR_SEP.length);
}
export function floorBaseOf(key) {
    return floorCategoryNames().find((c) => String(key).startsWith(c + FLOOR_SEP)) || null;
}
export function photoCatKeys(oi, cats) {
    const out = [];
    const push = (k) => { if (!out.includes(k))
        out.push(k); };
    const bases = [];
    (cats || []).forEach((k) => { const b = floorBaseOf(k) || k; if (!bases.includes(b))
        bases.push(b); });
    bases.forEach((b) => {
        push(b);
        if (!isFloorCategory(b))
            return;
        floorSections(oi, b).forEach((s) => push(s.key));
        (cats || []).filter((k) => floorBaseOf(k) === b).forEach(push);
    });
    return out;
}
export function withFloors(oi, cats) {
    const out = [];
    (cats || []).forEach((c) => {
        out.push(c);
        floorSections(oi, c).forEach((s) => { if (!out.includes(s.key))
            out.push(s.key); });
    });
    return out;
}
export function floorsAfterBase(names) {
    const list = names || [];
    const floors = list.filter((n) => floorBaseOf(n));
    if (!floors.length)
        return list;
    const out = [];
    list.filter((n) => !floorBaseOf(n)).forEach((n) => {
        out.push(n);
        floors.filter((f) => floorBaseOf(f) === n).forEach((f) => out.push(f));
    });
    floors.forEach((f) => { if (!out.includes(f))
        out.push(f); });
    return out;
}
