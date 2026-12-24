import { createStore } from './store.js';
import { session } from './session.js';
import { putValues } from './phoneInspections.js';
const RETRY = 15000;
const key = () => `iv.outbox.${Number(session.state.userId) || 0}`;
const read = () => { try {
    return JSON.parse(localStorage.getItem(key()) || '{}') || {};
}
catch {
    return {};
} };
const write = (box) => { try {
    localStorage.setItem(key(), JSON.stringify(box));
}
catch { } };
const count = (box) => Object.values(box).reduce((n, values) => n + Object.keys(values).length, 0);
export const valueQueue = createStore({ waiting: 0 });
const hooks = new Map();
let timer = 0;
let busy = false;
export const isTransient = (e) => !e?.status || e.status >= 500 || e.status === 408 || e.status === 429;
export const waitingFor = (visitId, itemId) => read()[`${visitId}|${itemId}`] || {};
export function queueValue(visitId, itemId, code, value, onSent) {
    const box = read();
    const id = `${visitId}|${itemId}`;
    box[id] = { ...(box[id] || {}), [code]: value };
    write(box);
    if (onSent)
        hooks.set(id, onSent);
    valueQueue.set({ waiting: count(box) });
    plan();
}
export function dropValue(visitId, itemId, code) {
    const box = read();
    const id = `${visitId}|${itemId}`;
    if (!box[id] || !(code in box[id]))
        return;
    delete box[id][code];
    if (!Object.keys(box[id]).length)
        delete box[id];
    write(box);
    valueQueue.set({ waiting: count(box) });
}
function plan() {
    clearTimeout(timer);
    if (count(read()))
        timer = setTimeout(flushValues, RETRY);
}
export async function flushValues(put = putValues) {
    if (busy)
        return 0;
    busy = true;
    let sent = 0;
    try {
        for (const [id, values] of Object.entries(read())) {
            const [visitId, itemId] = id.split('|');
            try {
                hooks.get(id)?.(await put(visitId, itemId, values));
            }
            catch (e) {
                if (isTransient(e))
                    break;
            }
            hooks.delete(id);
            for (const code of Object.keys(values)) {
                dropValue(visitId, itemId, code);
                sent += 1;
            }
        }
    }
    finally {
        busy = false;
        plan();
    }
    return sent;
}
if (typeof window !== 'undefined') {
    window.addEventListener('online', () => { flushValues(); });
    plan();
}
