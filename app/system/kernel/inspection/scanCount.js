import { createStore } from '../store.js';
import * as api from './api.js';
import { myScansByDefault } from './probe.js';
import { session } from '../session.js';
import { ROW_STATE } from './model.js';
export const scanCountStore = createStore({ n: 0 });
export function reviewCountOf(body) {
    const row = api.listOf(body).items.find((f) => ROW_STATE[f.state?.id] === 'review' || f.state?.code === 'answered');
    return row ? Number(row.count) || 0 : 0;
}
export function setScanCount(n) {
    if (scanCountStore.state.n !== n)
        scanCountStore.set({ n });
}
let pending = null;
let requestedFor;
export function refreshScanCount() {
    const filter = myScansByDefault() ? `card/cod/id eq ${Number(session.state.userId) || -1}` : '';
    if (requestedFor !== filter) {
        requestedFor = filter;
        pending = null;
    }
    pending ??= Promise.resolve().then(() => api.getScanFacets(filter)).then((body) => {
        if (requestedFor === filter)
            setScanCount(reviewCountOf(body));
    }, () => { }).finally(() => { if (requestedFor === filter)
        pending = null; });
    return pending;
}
