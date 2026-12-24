import { parse } from './router.js';
import { session, myRoles, realRolesMask } from './session.js';
import { leaveBlocked } from './leaveGuard.js';
import { trailSnapshot, cardSummary } from './bugTrail.js';
import { shellStore } from '../shell/shellStore.js';
import { APP_VERSION } from '../shell/appVersion.js';
import { getLocale } from '../localization/index.js';
export function describeAgent(ua = '') {
    const s = String(ua);
    const pick = (re) => { const m = re.exec(s); return m ? m[1].split('.')[0] : null; };
    let browser = 'Browser';
    let version = null;
    if ((version = pick(/YaBrowser\/([\d.]+)/)))
        browser = 'Яндекс Браузер';
    else if ((version = pick(/Edg(?:A|iOS)?\/([\d.]+)/)))
        browser = 'Edge';
    else if ((version = pick(/OPR\/([\d.]+)/)))
        browser = 'Opera';
    else if ((version = pick(/(?:Firefox|FxiOS)\/([\d.]+)/)))
        browser = 'Firefox';
    else if ((version = pick(/(?:Chrome|CriOS)\/([\d.]+)/)))
        browser = 'Chrome';
    else if ((version = pick(/Version\/([\d.]+).*Safari/)))
        browser = 'Safari';
    let os = 'Unknown';
    if (/iPhone|iPod/.test(s))
        os = 'iOS';
    else if (/iPad/.test(s) || (/Macintosh/.test(s) && /Mobile\//.test(s)))
        os = 'iPadOS';
    else if (/Android/.test(s))
        os = 'Android';
    else if (/Windows/.test(s))
        os = 'Windows';
    else if (/Mac OS X|Macintosh/.test(s))
        os = 'macOS';
    else if (/Linux/.test(s))
        os = 'Linux';
    return { browser, version, os };
}
export function screenOf(hash) {
    const route = parse(hash);
    if (route.name !== 'module' || !route.ocId)
        return { route: route.name, type: route.typeId || null, cardId: null, itemId: null };
    const at = route.rest.indexOf('oi');
    const itemId = at >= 0 && /^\d+$/.test(route.rest[at + 1] || '') ? route.rest[at + 1] : null;
    return { route: 'card', type: route.typeId, cardId: /^\d+$/.test(route.ocId) ? route.ocId : null, itemId };
}
const SECRET_FIELD = /^(password|hidden|file)$/;
function fieldLabel(el) {
    const own = el.getAttribute('aria-label') || (el.id && el.ownerDocument.querySelector(`label[for="${CSS.escape(el.id)}"]`)?.textContent);
    const near = el.closest('.field, .fld, label, [data-field]')?.querySelector('label, .lbl, .field-label')?.textContent
        || el.closest('label')?.textContent;
    return String(own || near || el.getAttribute('placeholder') || el.getAttribute('name') || el.tagName.toLowerCase())
        .replace(/\s+/g, ' ').trim().slice(0, 80);
}
const short = (v) => String(v ?? '').slice(0, 200);
const optionText = (sel, value) => [...sel.options].find((o) => o.value === value)?.textContent?.trim() || value;
export function unsavedFields(root) {
    if (!root)
        return [];
    const out = [];
    root.querySelectorAll('input, textarea, select').forEach((el) => {
        if (out.length >= 30 || el.closest('[data-bug-report]'))
            return;
        if (el.disabled)
            return;
        if (el.tagName === 'INPUT' && (SECRET_FIELD.test(el.type) || el.type === 'search' || el.type === 'button' || el.type === 'submit'))
            return;
        if (el.tagName === 'SELECT') {
            const before = [...el.options].find((o) => o.defaultSelected);
            const was = before ? before.value : (el.options[0] ? el.options[0].value : '');
            if (el.value === was)
                return;
            out.push({ label: fieldLabel(el), value: short(optionText(el, el.value)), was: short(optionText(el, was)) });
            return;
        }
        if (el.type === 'checkbox' || el.type === 'radio') {
            if (el.checked === el.defaultChecked)
                return;
            if (el.type === 'radio' && !el.checked)
                return;
            out.push({ label: fieldLabel(el), value: el.checked ? '✓' : '—', was: el.defaultChecked ? '✓' : '—' });
            return;
        }
        if (el.value === el.defaultValue)
            return;
        out.push({ label: fieldLabel(el), value: short(el.value), was: short(el.defaultValue) });
    });
    return out;
}
function themeOf(doc) {
    const set = doc.documentElement.dataset.theme;
    if (set === 'dark' || set === 'light')
        return set;
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}
function deviceOf(win) {
    const coarse = typeof win.matchMedia === 'function' && win.matchMedia('(pointer: coarse)').matches;
    if (!coarse)
        return 'desktop';
    return Math.min(win.screen?.width || win.innerWidth, win.screen?.height || win.innerHeight) < 600 ? 'phone' : 'tablet';
}
export function collectContext({ win = window, root = win.document.querySelector('#content') } = {}) {
    const doc = win.document;
    const screen = screenOf(win.location.hash);
    const card = cardSummary(screen.cardId);
    const item = card && screen.itemId ? card.items.find((i) => i.id === screen.itemId) || null : null;
    const agent = describeAgent(win.navigator.userAgent);
    const crumbs = (shellStore.state.crumbs || []).map((c) => (typeof c === 'string' ? c : c && (c.label || c.text))).filter(Boolean);
    return {
        taken_at: new Date().toISOString(),
        env: {
            app_version: APP_VERSION || null,
            browser: agent.browser + (agent.version ? ' ' + agent.version : ''),
            os: agent.os,
            device: deviceOf(win),
            window: `${win.innerWidth} × ${win.innerHeight}`,
            screen: win.screen ? `${win.screen.width} × ${win.screen.height}` : null,
            dpr: win.devicePixelRatio || 1,
            theme: themeOf(doc),
            lang: getLocale(),
            online: win.navigator.onLine !== false,
        },
        screen: {
            route: win.location.hash || '#/',
            kind: screen.route,
            type: screen.type,
            card_id: screen.cardId,
            card_item_id: screen.itemId,
            eni: card ? card.eni : null,
            status: card ? card.status : null,
            card_version: card ? card.version : null,
            item_label: item ? (item.letter ? item.letter : item.name) : null,
            item_status: item ? item.status : null,
            item_version: item ? item.version : null,
            crumbs,
        },
        user: {
            id: session.state.userId,
            name: session.state.person || null,
            login: session.state.login || null,
            roles: myRoles(realRolesMask()).map((r) => r.label),
        },
        unsaved: unsavedFields(root),
        leave_guard: leaveBlocked(),
        trail: trailSnapshot(),
    };
}
export const failedCount = (requests) => (requests || []).filter((r) => r.status === 0 || r.status >= 400).length;
