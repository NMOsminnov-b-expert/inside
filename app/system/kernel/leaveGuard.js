import { t as translate } from '../localization/index.js';
const DEPTH = 'insideDepth';
const guards = [];
const activeGuard = () => {
    for (let i = guards.length - 1; i >= 0; i--)
        if (guards[i].dirty())
            return guards[i];
    return null;
};
let here = typeof location !== 'undefined' ? location.href : '';
let hereState = typeof history !== 'undefined' ? history.state : null;
let swallow = 0;
let pass = false;
let installed = false;
function depthOf(state) {
    return state && typeof state[DEPTH] === 'number' ? state[DEPTH] : null;
}
function onHashChange(e) {
    if (swallow) {
        swallow -= 1;
        e.stopImmediatePropagation();
        return;
    }
    const guard = pass ? null : activeGuard();
    if (!guard) {
        pass = false;
        here = location.href;
        hereState = history.state;
        return;
    }
    e.stopImmediatePropagation();
    const target = location.href;
    const was = depthOf(hereState);
    const now = depthOf(history.state);
    let redo;
    if (now == null) {
        swallow += 1;
        history.back();
        redo = () => { pass = true; location.href = target; };
    }
    else if (was != null && now < was) {
        swallow += 1;
        const steps = was - now;
        history.go(steps);
        redo = () => { pass = true; history.go(-steps); };
    }
    else if (was != null && now > was) {
        swallow += 1;
        const steps = now - was;
        history.go(-steps);
        redo = () => { pass = true; history.go(steps); };
    }
    else {
        history.replaceState(hereState, '', here);
        redo = () => { pass = true; history.replaceState(history.state, '', target); window.dispatchEvent(new HashChangeEvent('hashchange')); };
    }
    const current = guard;
    Promise.resolve(current.ask()).then((leave) => {
        if (!leave)
            return;
        current.discard?.();
        redo();
    });
}
function installLeaveGuard() {
    if (installed || typeof window === 'undefined')
        return;
    installed = true;
    here = location.href;
    hereState = history.state;
    window.addEventListener('hashchange', onHashChange, true);
}
installLeaveGuard();
export function setLeaveGuard(next) {
    installLeaveGuard();
    guards.push(next);
    here = location.href;
    hereState = history.state;
    return () => { const i = guards.indexOf(next); if (i >= 0)
        guards.splice(i, 1); };
}
export function passNextLeave() {
    pass = true;
}
export function leaveBlocked() {
    return !!activeGuard();
}
const typedFrom = new WeakMap();
const typed = new Set();
const NOT_EDIT = /^(search|hidden|file|button|submit|reset|password)$/;
const editField = (el) => !!el && typeof el.matches === 'function'
    && el.matches('input, textarea, select') && !NOT_EDIT.test(el.type || '')
    && !el.closest('[data-no-unsaved], [role="search"], .facets')
    && !!el.closest('.field, .modal, form');
const valueOf = (el) => (el.type === 'checkbox' || el.type === 'radio' ? String(el.checked)
    : el.multiple ? [...el.selectedOptions].map((o) => o.value).join('\u0001') : el.value);
function noteTyping(e) {
    const el = e.target;
    if (!editField(el))
        return;
    if (e.type === 'focusin' || e.type === 'pointerdown') {
        if (!typedFrom.has(el))
            typedFrom.set(el, valueOf(el));
    }
    else if (typedFrom.has(el)) {
        typed.add(el);
    }
}
export function typedUnsaved() {
    for (const el of typed) {
        if (!el.isConnected) {
            typed.delete(el);
            continue;
        }
        if (typedFrom.get(el) !== valueOf(el))
            return true;
    }
    return false;
}
export function typedSaved() {
    typed.forEach((el) => typedFrom.set(el, valueOf(el)));
    typed.clear();
}
const unloadHolds = new Set();
export function unloadHeld() {
    return [...unloadHolds].some((fn) => fn()) || !!activeGuard() || typedUnsaved();
}
export function holdUnload(hold) {
    unloadHolds.add(hold);
    return () => unloadHolds.delete(hold);
}
let reloading = false;
let asking = false;
export function reloadForSession() {
    reloading = true;
    location.reload();
}
function onReloadKey(e) {
    const key = (e.key || '').toLowerCase();
    const reload = key === 'f5' || ((e.metaKey || e.ctrlKey) && !e.altKey && (key === 'r' || key === 'к'));
    if (!reload || !unloadHeld())
        return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (asking)
        return;
    asking = true;
    const guard = activeGuard();
    const ask = guard
        ? Promise.resolve(guard.ask()).then((go) => { if (go)
            guard.discard?.(); return go; })
        : import('./dialog.js').then(({ choiceDialog }) => choiceDialog({
            title: translate('cards.unsavedTitle'),
            text: translate('cards.unsavedReloadText'),
            stayLabel: translate('cards.unsavedStay'),
            choices: [{ key: 'drop', label: translate('cards.unsavedReload'), danger: true }],
        })).then((pick) => pick === 'drop');
    ask.then((go) => {
        asking = false;
        if (!go)
            return;
        reloading = true;
        location.reload();
    }, () => { asking = false; });
}
if (typeof window !== 'undefined') {
    ['focusin', 'pointerdown', 'input', 'change'].forEach((type) => document.addEventListener(type, noteTyping, true));
    window.addEventListener('keydown', onReloadKey, true);
    window.addEventListener('beforeunload', (e) => {
        if (reloading || !unloadHeld())
            return;
        e.preventDefault();
        e.returnValue = '';
    });
}
