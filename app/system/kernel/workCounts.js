import { createStore } from './store.js';
import { apiGet } from './api.js';
const FRESH_MS = 60_000;
export const workCounts = createStore({ ready: false, slices: {}, flags: {}, status: {}, total: 0, at: 0 });
let pending = null;
export function refreshWorkCounts(force = false) {
    if (pending)
        return pending;
    if (!force && Date.now() - workCounts.state.at < FRESH_MS)
        return Promise.resolve(workCounts.state);
    pending = apiGet('/cards/facets')
        .then((body) => {
        const flags = {};
        (body.flags || []).forEach((i) => { flags[i.code] = i.count || 0; });
        const status = {};
        let total = 0;
        (body.status || []).forEach((i) => { status[i.id] = i.count || 0; total += i.count || 0; });
        workCounts.set({ ready: true, slices: body.slices || {}, flags, status, total, at: Date.now() });
        return workCounts.state;
    })
        .catch(() => workCounts.state)
        .finally(() => { pending = null; });
    return pending;
}
