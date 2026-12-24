const LIMITS = { requests: 50, patches: 3, actions: 30, errors: 20, toasts: 20 };
const requests = [];
const patches = [];
const actions = [];
const errors = [];
const toasts = [];
let lastCard = null;
const push = (list, entry, limit) => {
    list.push(entry);
    if (list.length > limit)
        list.splice(0, list.length - limit);
};
const now = () => new Date().toISOString();
const SECRET_PARAM = /^(t|token|access_token|refresh_token|ticket|password|code)$/i;
export function cleanPath(path) {
    const raw = String(path || '');
    const at = raw.indexOf('?');
    if (at < 0)
        return raw;
    const params = new URLSearchParams(raw.slice(at + 1));
    [...params.keys()].forEach((k) => { if (SECRET_PARAM.test(k))
        params.set(k, '…'); });
    const query = params.toString();
    return raw.slice(0, at) + (query ? '?' + decodeURIComponent(query) : '');
}
export function noteRequest({ method = 'GET', path, status = 0, ms = 0, code = null }) {
    push(requests, {
        at: now(), method: String(method).toUpperCase(), path: cleanPath(path), status,
        ms: Math.max(0, Math.round(ms)), ...(code ? { code: String(code) } : {}),
    }, LIMITS.requests);
}
export function notePatch({ path, ops = [], status = 0, versionAfter = null }) {
    const list = Array.isArray(ops) ? ops : [];
    const sent = list.find((o) => o && o.path === '/version');
    push(patches, {
        at: now(),
        path: cleanPath(path),
        status,
        version: sent ? String(sent.value ?? '') : null,
        version_after: versionAfter == null ? null : String(versionAfter),
        ops: list.filter((o) => o && o.path !== '/version').map((o) => ({
            op: o.op, path: o.path,
            ...('value' in o ? { value: /password|token|secret/i.test(String(o.path)) ? '…' : o.value } : {}),
        })),
    }, LIMITS.patches);
}
export function noteCard(card) {
    if (!card || card.id == null)
        return;
    lastCard = {
        id: String(card.id),
        eni: card.eni || null,
        status: (card.status && card.status.name) || null,
        version: card.version || null,
        items: (card.items || []).map((i) => ({
            id: String(i.id), letter: i.letter || null, name: i.name || null,
            status: (i.status && i.status.name) || null, version: i.version || null,
        })),
    };
}
export const cardSummary = (id) => (lastCard && id != null && lastCard.id === String(id) ? lastCard : null);
export function noteToast(msg, type) {
    push(toasts, { at: now(), type: type || 'info', text: String(msg || '').slice(0, 300) }, LIMITS.toasts);
}
export const lastToast = () => toasts[toasts.length - 1] || null;
export const lastFailedRequest = () => [...requests].reverse().find((r) => r.status === 0 || r.status >= 400) || null;
export function noteError(kind, error) {
    const message = error && (error.message || String(error));
    if (!message)
        return;
    const stack = error && error.stack ? String(error.stack).split('\n').slice(0, 4).join('\n') : null;
    push(errors, { at: now(), kind, message: String(message).slice(0, 500), ...(stack ? { stack } : {}) }, LIMITS.errors);
}
function describe(el) {
    const target = el.closest('button, a, [role="button"], [role="tab"], [role="menuitem"], [role="link"], label, input, select, textarea, summary, [data-row]') || el;
    const tag = target.tagName.toLowerCase();
    const field = /^(input|select|textarea)$/.test(tag);
    const name = field
        ? (target.getAttribute('aria-label') || target.getAttribute('name') || target.getAttribute('placeholder')
            || target.closest('.field')?.querySelector('label')?.textContent || '')
        : (target.getAttribute('aria-label') || target.getAttribute('title') || target.textContent || '');
    return { tag: field ? `${tag}${target.type ? ':' + target.type : ''}` : tag, label: name.replace(/\s+/g, ' ').trim().slice(0, 80) };
}
export function noteAction(kind, detail) {
    push(actions, { at: now(), kind, ...detail }, LIMITS.actions);
}
const insideReport = (el) => !!el.closest?.('[data-bug-report]');
let installed = false;
export function installBugTrail(win = typeof window !== 'undefined' ? window : null) {
    if (installed || !win)
        return;
    installed = true;
    win.document.addEventListener('click', (e) => {
        const el = e.target instanceof win.Element ? e.target : null;
        if (!el || insideReport(el))
            return;
        noteAction('click', describe(el));
    }, true);
    win.document.addEventListener('change', (e) => {
        const el = e.target instanceof win.Element ? e.target : null;
        if (!el || insideReport(el))
            return;
        noteAction('change', describe(el));
    }, true);
    win.addEventListener('hashchange', () => noteAction('route', { route: cleanPath(win.location.hash) }));
    win.addEventListener('error', (e) => noteError('error', e.error || { message: e.message }));
    win.addEventListener('unhandledrejection', (e) => noteError('rejection', e.reason));
    const original = win.console && win.console.error;
    if (typeof original === 'function') {
        win.console.error = (...args) => {
            try {
                const first = args.find((a) => a instanceof Error) || { message: args.map((a) => (typeof a === 'string' ? a : safeText(a))).join(' ') };
                noteError('console', first);
            }
            catch { }
            original.apply(win.console, args);
        };
    }
}
function safeText(value) {
    try {
        return JSON.stringify(value).slice(0, 300);
    }
    catch {
        return String(value);
    }
}
export function trailSnapshot() {
    return {
        requests: requests.map((r) => ({ ...r })),
        patches: structuredClone(patches),
        actions: actions.map((a) => ({ ...a })),
        errors: errors.map((e) => ({ ...e })),
        toasts: toasts.map((tt) => ({ ...tt })),
    };
}
let reporter = null;
let reporterReady = () => true;
export function setReporter(fn, ready = () => true) {
    reporter = fn;
    reporterReady = ready;
}
export const canReport = () => !!reporter && reporterReady();
export function openReport(seed) {
    if (canReport())
        reporter(seed || {});
}
export function resetBugTrailForTest() {
    [requests, patches, actions, errors, toasts].forEach((list) => list.splice(0));
    lastCard = null;
    reporter = null;
    reporterReady = () => true;
}
