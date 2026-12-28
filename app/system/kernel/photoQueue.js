import { createStore } from './store.js';
import { apiPost } from './api.js';
import { putFile } from './fileUpload.js';
import { session, onSignedIn } from './session.js';
import { holdUnload } from './leaveGuard.js';
import { t } from '../localization/index.js';
export const HOLD = 'hold';
export const QUEUED = 'queued';
export const SENDING = 'sending';
export const FAILED = 'failed';
const CONCURRENCY = 2;
const BASE_DELAY = 2000;
const MAX_DELAY = 60000;
const MAX_ATTEMPTS = 6;
const SLOT_MARGIN = 60000;
export function backoff(attempt, rand = Math.random) {
    const base = Math.min(MAX_DELAY, BASE_DELAY * 2 ** Math.max(0, attempt - 1));
    return Math.round(base * (0.8 + rand() * 0.4));
}
function transient(e) {
    const s = e && e.status;
    return !s || s >= 500 || s === 408 || s === 429 || s === 401;
}
export function memoryStore(map = new Map()) {
    const copy = (r) => (r ? { ...r, slot: r.slot ? { ...r.slot } : null } : r);
    return {
        map,
        all: async () => [...map.values()].map(copy),
        put: async (rec) => { map.set(rec.id, copy(rec)); },
        del: async (id) => { map.delete(id); },
    };
}
const persisted = (r) => {
    const { progress: _p, ...rest } = r;
    return rest;
};
let seq = 0;
const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
export function createQueue({ store = memoryStore(), transport, owner = null, online = () => (typeof navigator === 'undefined' ? true : navigator.onLine !== false), now = () => Date.now(), rand = Math.random, concurrency = CONCURRENCY, maxAttempts = MAX_ATTEMPTS, timer = { set: (fn, ms) => setTimeout(fn, ms), clear: (t) => clearTimeout(t) }, } = {}) {
    const items = new Map();
    const active = new Set();
    const doneFns = new Set();
    const state = createStore({ list: [], pending: 0, online: online(), tick: 0 });
    let wake = null;
    let started = false;
    const mine = owner
        ? (r) => { const me = owner(); return me != null && (r.owner == null || String(r.owner) === String(me)); }
        : () => true;
    function publish() {
        const list = [...items.values()].sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
        state.set({ list, pending: list.filter(mine).length, online: online(), tick: state.state.tick + 1 });
    }
    const save = (r) => store.put(persisted(r));
    const drop = (id) => store.del(id);
    const ready = Promise.resolve();
    function schedule() {
        if (wake) {
            timer.clear(wake);
            wake = null;
        }
        if (!online())
            return;
        const t = now();
        const next = [...items.values()]
            .filter((r) => r.state === QUEUED && mine(r) && !active.has(r.id) && r.nextAt > t)
            .reduce((m, r) => Math.min(m, r.nextAt), Infinity);
        if (next !== Infinity)
            wake = timer.set(pump, next - t);
    }
    function pump() {
        if (!started)
            return;
        if (!online()) {
            for (const r of items.values())
                if (r.state === QUEUED) {
                    r.state = FAILED;
                    r.error = t('api.network');
                    save(r);
                }
            publish();
            return;
        }
        const t = now();
        const due = [...items.values()]
            .filter((r) => r.state === QUEUED && r.catId != null && mine(r) && !active.has(r.id) && (r.nextAt || 0) <= t)
            .sort((a, b) => a.createdAt - b.createdAt);
        while (active.size < concurrency && due.length)
            send(due.shift());
        schedule();
    }
    const expired = (slot) => !!(slot && slot.expires) && Date.parse(slot.expires) - SLOT_MARGIN <= now();
    async function send(r) {
        active.add(r.id);
        r.state = SENDING;
        r.progress = 0;
        publish();
        try {
            if (!r.slot || (r.stage !== 'confirm' && expired(r.slot))) {
                const s = await transport.slot(r);
                r.slot = { id: s.id, url: s.upload_url, expires: s.expires || null };
                r.stage = 'put';
                await save(r);
            }
            if (r.stage === 'put') {
                await transport.put(r.slot.url, r.blob, (f) => { r.progress = f; publish(); });
                r.stage = 'confirm';
                await save(r);
            }
            const doc = await transport.confirm(r.slot.id);
            items.delete(r.id);
            await drop(r.id);
            doneFns.forEach((fn) => { try {
                fn(r, doc);
            }
            catch { } });
        }
        catch (e) {
            fail(r, e);
            await save(r).catch(() => { });
        }
        finally {
            active.delete(r.id);
            if (items.has(r.id))
                r.progress = 0;
            publish();
            pump();
        }
    }
    function fail(r, e) {
        if (!items.has(r.id))
            return;
        r.error = (e && e.message) || '';
        if (!online() || !e?.status) {
            r.state = FAILED;
            r.nextAt = 0;
            return;
        }
        if (r.stage === 'slot' && !transient(e)) {
            r.state = FAILED;
            return;
        }
        if (r.stage !== 'slot' && !transient(e)) {
            r.slot = null;
            r.stage = 'slot';
        }
        r.attempts = (r.attempts || 0) + 1;
        if (e && e.status && r.attempts >= maxAttempts) {
            r.state = FAILED;
            return;
        }
        r.state = QUEUED;
        r.nextAt = now() + backoff(r.attempts, rand);
    }
    return {
        state,
        ready,
        async add(list) {
            await ready;
            if (!online())
                throw new Error(t('api.network'));
            const added = list.map((x, i) => ({
                id: newId(), owner: owner ? owner() : null,
                cardId: String(x.cardId), itemId: String(x.itemId), typeId: x.typeId || null, kind: x.kind || null,
                catId: x.catId ?? null, cat: x.cat || null,
                blob: x.blob, thumb: x.thumb || null, name: x.name, type: x.type,
                shotDate: x.shotDate || null, gps: x.gps || null, width: x.width || null, height: x.height || null,
                bytes: x.blob ? x.blob.size : 0, origBytes: x.origBytes || 0,
                createdAt: now() + i / 1000, state: x.catId != null ? QUEUED : HOLD,
                attempts: 0, nextAt: 0, error: '', slot: null, stage: 'slot',
            }));
            for (const r of added) {
                items.set(r.id, r);
                await save(r);
            }
            publish();
            pump();
            return added.map((r) => r.id);
        },
        async categorize(ids, catId, cat) {
            await ready;
            if (!online())
                throw new Error(t('api.network'));
            for (const id of ids) {
                const r = items.get(id);
                if (!r || r.state === SENDING)
                    continue;
                if (r.slot && r.catId !== catId) {
                    r.slot = null;
                    r.stage = 'slot';
                }
                r.catId = catId;
                r.cat = cat;
                if (r.state === HOLD)
                    r.state = QUEUED;
                await save(r);
            }
            publish();
            pump();
        },
        async remove(ids) {
            await ready;
            for (const id of ids) {
                if (active.has(id))
                    continue;
                items.delete(id);
                await drop(id);
            }
            publish();
        },
        async retry(ids) {
            await ready;
            if (!online())
                throw new Error(t('api.network'));
            for (const id of ids) {
                const r = items.get(id);
                if (!r || r.state === SENDING)
                    continue;
                r.attempts = 0;
                r.nextAt = 0;
                r.error = '';
                r.state = r.catId == null ? HOLD : QUEUED;
                await save(r);
            }
            publish();
            pump();
        },
        get: (id) => items.get(id) || null,
        list: () => state.state.list,
        pending: () => state.state.pending,
        onDone(fn) { doneFns.add(fn); return () => doneFns.delete(fn); },
        subscribe: (fn) => state.subscribe(fn),
        async start() {
            await ready;
            started = true;
            publish();
            pump();
        },
        kick() { publish(); pump(); },
        stop() { started = false; if (wake)
            timer.clear(wake); },
    };
}
const serverTransport = {
    slot: (r) => apiPost(`/cards/${r.cardId}/documents`, {
        card_item_id: Number(r.itemId),
        kind_id: null,
        category_id: r.catId,
        name: r.name,
        doc_date: r.shotDate,
        content_type: r.type || 'application/octet-stream',
    }),
    put: (url, blob, onProgress) => putFile(url, blob, onProgress),
    confirm: (id) => apiPost(`/documents/${id}/confirm`, {}),
};
let app = null;
export function photoQueue() {
    if (!app) {
        app = createQueue({
            store: memoryStore(),
            transport: serverTransport,
            owner: () => session.state.userId,
        });
    }
    return app;
}
let wired = false;
export function startPhotoQueue() {
    const q = photoQueue();
    q.start();
    if (wired || typeof window === 'undefined')
        return q;
    wired = true;
    window.addEventListener('online', () => q.kick());
    window.addEventListener('offline', () => q.kick());
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible')
        q.kick(); });
    onSignedIn(() => setTimeout(() => q.kick(), 0));
    holdUnload(() => q.pending() > 0);
    return q;
}
