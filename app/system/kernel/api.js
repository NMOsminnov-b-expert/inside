import { __env } from '../env.js';
import { server as __server } from '../server/index.js';
import { readAuth, TOKEN_KEY } from './authStorage.js';
import { getLocale, t } from '../localization/index.js';
import { rescueDraft, watchDraftRestore } from './draftRescue.js';
import { typedSaved } from './leaveGuard.js';
import { noteRequest, notePatch, noteCard } from './bugTrail.js';
const BASE = (__env && __env.VITE_API_BASE) || '/api';
const AUTH_BASE = (__env && __env.VITE_AUTH_BASE) || '/api';
export { readAuth };
let generation = 0;
let tabOwner = readAuth()?.user?.id ?? null;
let switching = false;
function checkSession(trace, auth) {
    if (switching || trace.generation !== generation || (auth?.user?.id ?? null) !== tabOwner)
        throw changedSession();
}
function changedSession() {
    return new ApiError(401, 'session_changed', t('api.sessionChanged'));
}
export function watchAuth(restart) {
    const check = () => {
        if (switching || (readAuth()?.user?.id ?? null) === tabOwner)
            return;
        switching = true;
        try {
            if (tabOwner != null)
                rescueDraft(undefined, tabOwner);
        }
        finally {
            restart();
        }
    };
    const storage = (event) => {
        if (event.key === TOKEN_KEY || event.key === null)
            check();
    };
    window.addEventListener('storage', storage);
    window.addEventListener('pageshow', check);
    document.addEventListener('visibilitychange', check);
    check();
    return () => {
        window.removeEventListener('storage', storage);
        window.removeEventListener('pageshow', check);
        document.removeEventListener('visibilitychange', check);
    };
}
let refreshPending = null;
let lastRefresh = null;
export function writeAuth(auth) {
    generation += 1;
    tabOwner = auth?.user?.id ?? null;
    inflight.clear();
    refreshPending = null;
    lastRefresh = null;
    storeAuth(auth);
}
function storeAuth(auth) {
    try {
        if (auth)
            localStorage.setItem(TOKEN_KEY, JSON.stringify(auth));
        else
            localStorage.removeItem(TOKEN_KEY);
    }
    catch { }
}
function defaultMessage(status) {
    if (status === 401)
        return t('api.expired');
    if (status === 403)
        return t('api.forbidden');
    if (status === 404)
        return t('api.notFound');
    if (status === 409)
        return t('api.conflict');
    if (status === 413)
        return t('api.tooLarge');
    if (status === 422 || status === 400)
        return t('api.invalidForm');
    if (status >= 500)
        return t('api.service', { status });
    return status ? t('api.request', { status }) : t('api.noData');
}
export class ApiError extends Error {
    constructor(status, code, message, description) {
        super(message || defaultMessage(status));
        this.status = status;
        this.code = code;
        this.description = description;
    }
}
export async function refreshAccess(auth = readAuth()) {
    if (!auth?.refresh_token)
        return false;
    if (refreshPending)
        return refreshPending;
    const previousAccess = auth.access_token;
    const previousRefresh = auth.refresh_token;
    const started = generation;
    refreshPending = request(AUTH_BASE, '/auth/refresh', {
        method: 'POST',
        body: JSON.stringify({ refresh_token: previousRefresh }),
    }, false, false).then((renewed) => {
        if (!renewed?.access_token || !renewed?.refresh_token) {
            throw new ApiError(0, 'invalid_response', t('api.tokens'));
        }
        const current = readAuth();
        if (started !== generation || current?.access_token !== previousAccess || current?.refresh_token !== previousRefresh)
            return false;
        storeAuth({ ...renewed, user: renewed.user ?? auth.user });
        lastRefresh = { from: previousAccess, to: renewed.access_token };
        return true;
    }).finally(() => { if (generation === started)
        refreshPending = null; });
    return refreshPending;
}
async function request(base, path, options = {}, expireOn401 = true, allowRefresh = true) {
    const trace = { status: 0, generation };
    const started = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const elapsed = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) - started;
    const method = options.method || 'GET';
    try {
        const body = await send(base, path, { ...options, trace }, expireOn401, allowRefresh);
        noteRequest({ method, path, status: trace.status, ms: elapsed() });
        if (method === 'GET' && /^\/cards\/\d+$/.test(path))
            noteCard(body);
        return body;
    }
    catch (error) {
        if (!options.signal?.aborted)
            noteRequest({ method, path, status: error?.status || trace.status, ms: elapsed(), code: error?.code });
        throw error;
    }
}
async function send(base, path, options = {}, expireOn401 = true, allowRefresh = true) {
    const auth = readAuth();
    checkSession(options.trace, auth);
    const headers = { 'Accept-Language': getLocale(), ...(options.headers || {}) };
    if (auth && auth.access_token)
        headers.Authorization = `Bearer ${auth.access_token}`;
    if (options.body && !headers['Content-Type'] && !(typeof FormData !== 'undefined' && options.body instanceof FormData))
        headers['Content-Type'] = 'application/json';
    let res;
    const { trace, ...fetchOptions } = options;
    try {
        res = await __server(base + path, { ...fetchOptions, headers, cache: 'no-store' });
    }
    catch (error) {
        if (options.signal?.aborted)
            throw error;
        throw new ApiError(0, 'network', t('api.network'));
    }
    if (trace)
        trace.status = res.status;
    const currentAuth = readAuth();
    checkSession(trace, currentAuth);
    if (expireOn401 && auth?.access_token !== currentAuth?.access_token) {
        const refreshedHere = lastRefresh?.from === auth?.access_token
            && lastRefresh.to === currentAuth?.access_token;
        if (!refreshedHere && tabOwner == null)
            throw changedSession();
        if (res.status === 401 && allowRefresh)
            return send(base, path, options, expireOn401, false);
    }
    if (res.status === 204)
        return null;
    if (options.raw && res.ok)
        return res;
    if (res.status === 401 && expireOn401 && allowRefresh && auth?.refresh_token) {
        try {
            if (await refreshAccess(auth))
                return send(base, path, options, expireOn401, false);
        }
        catch (error) {
            if ((error?.status === 401 || error?.status === 403)
                && auth.access_token === readAuth()?.access_token)
                expire();
            throw error;
        }
    }
    if (res.status === 401 && expireOn401 && auth?.access_token
        && auth?.access_token === readAuth()?.access_token)
        expire();
    const text = await res.text();
    if (res.ok)
        checkSession(trace, readAuth());
    let body = null;
    let invalidBody = false;
    if (text) {
        try {
            body = JSON.parse(text);
        }
        catch {
            invalidBody = true;
        }
    }
    if (!res.ok) {
        const err = (body && body.errors) || {};
        const failure = new ApiError(res.status, err.code, err.message, err.description);
        const explained = onExplain?.(failure);
        if (explained)
            failure.message = explained;
        onFailure?.(failure);
        throw failure;
    }
    if (invalidBody)
        throw new ApiError(res.status, 'invalid_response', t('api.invalidResponse'));
    return body;
}
let onExpired = null;
let onFailure = null;
export function setFailureWatcher(fn) {
    onFailure = fn;
}
let onExplain = null;
export function setFailureExplainer(fn) {
    onExplain = fn;
}
export function setExpiredHandler(fn) {
    onExpired = fn;
}
function expire() {
    const rescued = rescueDraft();
    writeAuth(null);
    if (onExpired)
        onExpired();
    if (rescued)
        watchDraftRestore(undefined, () => !!readAuth());
}
const inflight = new Map();
const copyOf = (body) => (body !== null && typeof body === 'object' ? structuredClone(body) : body);
export function apiGet(path, options) {
    if (options)
        return request(BASE, path, options);
    const pending = inflight.get(path);
    if (pending)
        return pending.then(copyOf);
    const p = request(BASE, path).finally(() => { if (inflight.get(path) === p)
        inflight.delete(path); });
    inflight.set(path, p);
    return p;
}
export const isAborted = (error) => error?.name === 'AbortError';
const saved = (p) => p.then((r) => { typedSaved(); return r; });
export function apiPost(path, body) {
    return saved(request(BASE, path, { method: 'POST', body: JSON.stringify(body) }));
}
export function apiPostForm(path, form) {
    return request(BASE, path, { method: 'POST', body: form });
}
export function apiPatch(path, ops) {
    return saved(request(BASE, path, {
        method: 'PATCH',
        body: JSON.stringify(ops),
        headers: { 'Content-Type': 'application/json-patch+json' },
    })).then((body) => {
        notePatch({ path, ops, status: body == null ? 204 : 200, versionAfter: body && body.version });
        if (/^\/cards\/\d+$/.test(path))
            noteCard(body);
        return body;
    }, (error) => {
        notePatch({ path, ops, status: error?.status || 0 });
        throw error;
    });
}
export function apiPut(path, body) {
    return saved(request(BASE, path, { method: 'PUT', body: JSON.stringify(body) }));
}
export function apiDelete(path) {
    return saved(request(BASE, path, { method: 'DELETE' }));
}
let capture = null;
let captureTail = Promise.resolve();
export function captureDownload(run) {
    const task = captureTail.then(async () => {
        let file = null;
        capture = (f) => { file = f; };
        try {
            const result = await run();
            return { result, file };
        }
        finally {
            capture = null;
        }
    });
    captureTail = task.catch(() => { });
    return task;
}
export async function apiDownload(path, body) {
    return deliverFile(await request(BASE, path, { method: 'POST', body: JSON.stringify(body), raw: true }));
}
export async function deliverFile(res, own = '') {
    const blob = await res.blob();
    const disposition = res.headers.get('Content-Disposition') || '';
    const sentName = /filename\*=UTF-8''([^;]+)/i.exec(disposition)?.[1] || /filename="?([^";]+)"?/i.exec(disposition)?.[1] || 'export';
    const name = own || decodeURIComponent(sentName);
    const sent = res.headers.get('X-Export-Rows');
    const rows = sent ? Number(sent) : NaN;
    const file = { blob, name, rows: Number.isFinite(rows) ? rows : null };
    if (capture) {
        capture(file);
        return { name: file.name, rows: file.rows };
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    return { name: a.download, rows: Number.isFinite(rows) ? rows : null };
}
export async function apiPostText(path, body) {
    const res = await request(BASE, path, { method: 'POST', body: JSON.stringify(body), raw: true });
    return res.text();
}
export function parseCsv(text) {
    const rows = [];
    let row = [], cell = '', quoted = false;
    const s = String(text || '').replace(/^\uFEFF/, '');
    for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (quoted) {
            if (ch === '"' && s[i + 1] === '"') {
                cell += '"';
                i++;
            }
            else if (ch === '"')
                quoted = false;
            else
                cell += ch;
        }
        else if (ch === '"')
            quoted = true;
        else if (ch === ';') {
            row.push(cell);
            cell = '';
        }
        else if (ch === '\n') {
            row.push(cell);
            rows.push(row);
            row = [];
            cell = '';
        }
        else if (ch !== '\r')
            cell += ch;
    }
    if (cell || row.length) {
        row.push(cell);
        rows.push(row);
    }
    return rows;
}
export function authPost(path, body) {
    return request(AUTH_BASE, path, { method: 'POST', body: JSON.stringify(body) }, false);
}
export function listQuery({ filter, orderBy, top, skip, extra }) {
    const params = new URLSearchParams();
    if (filter)
        params.set('$filter', filter);
    if (orderBy)
        params.set('$orderby', orderBy);
    if (top != null)
        params.set('$top', String(top));
    if (skip != null)
        params.set('$skip', String(skip));
    Object.entries(extra || {}).forEach(([k, v]) => {
        if (v === null || v === undefined || v === '')
            return;
        if (Array.isArray(v))
            v.forEach((one) => params.append(k, String(one)));
        else
            params.append(k, String(v));
    });
    return params.toString();
}
