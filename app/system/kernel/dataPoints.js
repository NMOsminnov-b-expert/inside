import { t as translate } from '../localization/index.js';
import { apiGet } from './api.js';
import { onMetadataInvalidated } from './metadata.js';
const byCode = new Map();
function put(ref, dataType) {
    if (!ref || !ref.code || ref.id == null)
        return;
    const known = byCode.get(ref.code);
    byCode.set(ref.code, { id: ref.id, type: dataType || (known && known.type) || null });
}
let pending = null;
let loaded = false;
let generation = 0;
export function ensureDataPoints() {
    if (loaded)
        return Promise.resolve();
    if (pending)
        return pending;
    const current = generation;
    pending = apiGet('/data-points')
        .then((body) => {
        if (current !== generation)
            throw new Error(translate('cards.dictionariesRetrySave'));
        if (!Array.isArray(body?.items))
            throw new Error(translate('cards.dataPointsLoadError'));
        body.items.forEach((d) => put({ code: d.code, id: d.id }, d.data_type));
        loaded = true;
    })
        .finally(() => { if (current === generation)
        pending = null; });
    return pending;
}
export function rememberPoints(item) {
    (item.measures || []).forEach((m) => put(m.measure_type));
    (item.structure || []).forEach((s) => put(s.element));
    (item.attributes || []).forEach((a) => put(a.point, a.data_type));
}
export function pointId(code) {
    const one = byCode.get(code);
    return one ? one.id : null;
}
export function pointInfo(code) {
    return byCode.get(code) || null;
}
export function resetPoints() {
    generation += 1;
    byCode.clear();
    loaded = false;
    pending = null;
}
onMetadataInvalidated(resetPoints);
