import { t } from '../localization/index.js';
import { leaveBlocked, unloadHeld } from './leaveGuard.js';
import { readAuth } from './authStorage.js';
import { toast } from './toast.js';
const KEY = 'inside.draftRescue';
const TTL = 60 * 60 * 1000;
const FIELDS = 'input[id], select[id], textarea[id]';
function changed(el) {
    if (el.type === 'file' || el.type === 'password' || el.type === 'hidden' || el.disabled)
        return false;
    if (el.type === 'checkbox' || el.type === 'radio')
        return el.checked !== el.defaultChecked;
    if (el.tagName === 'SELECT') {
        const initial = Array.from(el.options).find((o) => o.defaultSelected) || el.options[0];
        return (initial ? initial.value : '') !== el.value;
    }
    return el.value !== el.defaultValue;
}
const owner = () => readAuth()?.user?.id;
const formOf = root => root.querySelector('[data-draft-version]') || root;
function versionOf(root) {
    const holder = root.querySelector('[data-draft-version]');
    return holder ? holder.getAttribute('data-draft-version') || '' : '';
}
export function rescueDraft(root = document.getElementById('root') || document.body, userId = owner()) {
    if (typeof document === 'undefined' || !root)
        return false;
    if (!leaveBlocked() && !unloadHeld())
        return false;
    if (root.querySelector('[data-pc-editbar]'))
        return false;
    if (userId == null)
        return false;
    const form = formOf(root);
    const fields = {};
    form.querySelectorAll(FIELDS).forEach((el) => {
        if (!changed(el))
            return;
        fields[el.id] = el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.value;
    });
    if (!Object.keys(fields).length)
        return false;
    const draft = { userId, card: form.dataset.draftCard, route: location.hash, version: versionOf(root), fields, at: Date.now() };
    try {
        sessionStorage.setItem(KEY, JSON.stringify(draft));
    }
    catch {
        return false;
    }
    return true;
}
const byId = (root, id) => {
    const el = document.getElementById(id);
    return el && root.contains(el) ? el : null;
};
function readDraft(now = Date.now()) {
    try {
        const d = JSON.parse(sessionStorage.getItem(KEY) || 'null');
        if (d && d.fields && now - d.at < TTL)
            return d;
    }
    catch { }
    dropDraft();
    return null;
}
function dropDraft() {
    try {
        sessionStorage.removeItem(KEY);
    }
    catch { }
}
export function applyDraft(draft, root = document.body) {
    let n = 0;
    Object.entries(draft.fields).forEach(([id, value]) => {
        const el = byId(root, id);
        if (!el)
            return;
        if (el.type === 'checkbox' || el.type === 'radio')
            el.checked = !!value;
        else
            el.value = value;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        n += 1;
    });
    return n;
}
export function matchDraft(root = document.body) {
    const d = readDraft();
    if (!d || d.userId == null || d.userId !== owner() || d.route !== location.hash)
        return null;
    const form = formOf(root);
    if (d.card !== form.dataset.draftCard)
        return null;
    const ids = Object.keys(d.fields);
    if (!ids.length || !ids.every(id => byId(form, id)))
        return null;
    const version = versionOf(root);
    if (d.card && (!version || !d.version))
        return null;
    if (d.version !== version) {
        dropDraft();
        return null;
    }
    return d;
}
let watching = null;
const signedInScreen = () => document.body?.dataset.page !== 'login';
export function watchDraftRestore(notify = toast, ready = signedInScreen) {
    if (watching || typeof MutationObserver === 'undefined' || !readDraft())
        return;
    let shown = null;
    let dismiss;
    function hide() {
        shown = null;
        dismiss?.();
        dismiss = null;
    }
    function check() {
        const d = ready() && signedInScreen() ? matchDraft() : null;
        if (shown && (!d || shown.at !== d.at || shown.userId !== d.userId))
            hide();
        if (!d) {
            if (!readDraft())
                stop();
            return;
        }
        if (shown)
            return;
        shown = d;
        dismiss = notify(t('draft.restorePrompt'), 'info', {
            sticky: true,
            action: { label: t('draft.restore'), run: () => {
                    if (shown !== d || !ready() || !signedInScreen() || matchDraft()?.at !== d.at)
                        return;
                    if (applyDraft(d, formOf(document.body))) {
                        dropDraft();
                        stop();
                    }
                } },
            onClose: () => {
                if (shown !== d)
                    return;
                if (matchDraft()?.at === d.at)
                    dropDraft();
                stop();
            },
        });
    }
    const observer = new MutationObserver(check);
    function stop() {
        observer.disconnect();
        window.removeEventListener('hashchange', check);
        watching = null;
        hide();
    }
    watching = stop;
    window.addEventListener('hashchange', check);
    observer.observe(document.body, { childList: true, subtree: true });
    check();
}
export function resetDraftRescueForTest() {
    watching?.();
    watching = null;
    dropDraft();
}
