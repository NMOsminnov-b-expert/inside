import { session, isOperatorOnly } from './session.js';
import { toast } from './toast.js';
import { t } from '../localization/index.js';
export const filesLocked = () => isOperatorOnly();
export const FILE_ACTIONS = [
    'a[download]', 'a[href*="download=1"]',
    '[data-attach-default]', '[data-link-existing]', '[data-attach-to-open]', '[data-add-photo]',
    '[data-upload-toggle]', '[data-upload-pill]', '[data-doc-add]', '[data-doc-del]', '[data-doc-edit]',
    '[data-vedit]', '[data-vunlink]', '[data-varchive]', '[data-vdelpage]',
    '[data-docs-download]', '[data-docs-attach]', '[data-export-open]',
].join(',');
const refuse = (e) => {
    e.preventDefault();
    e.stopImmediatePropagation();
};
const pad = (n) => String(n).padStart(2, '0');
export function watermarkText(person, login, now = new Date()) {
    const when = `${pad(now.getDate())}.${pad(now.getMonth() + 1)}.${now.getFullYear()} ${pad(now.getHours())}:${pad(now.getMinutes())}`;
    return [person, login, when].filter(Boolean).join(' · ');
}
const xml = (v) => String(v).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export function watermarkTile(text) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="220"><text x="210" y="110" `
        + `transform="rotate(-28 210 110)" text-anchor="middle" font-family="system-ui,sans-serif" font-size="14" `
        + `fill="#808080" fill-opacity=".2">${xml(text)}</text></svg>`;
    return `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;
}
const cssString = (v) => `"${String(v).replace(/["\\]/g, '\\$&')}"`;
function paintWatermark() {
    const { person, login } = session.state;
    const root = document.body.style;
    root.setProperty('--op-wm', watermarkTile(watermarkText(person, login)));
    root.setProperty('--op-hidden', cssString(t('cards.opHidden')));
    root.setProperty('--op-hidden-hint', cssString(t('cards.opHiddenHint')));
}
function sync() {
    if (typeof document === 'undefined' || !document.body)
        return;
    const locked = filesLocked();
    document.body.toggleAttribute('data-op-files', locked);
    if (locked)
        paintWatermark();
}
function hide(on) {
    if (!filesLocked())
        on = false;
    document.body.toggleAttribute('data-op-hidden', on);
}
let installed = false;
export function installOperatorFiles() {
    if (installed || typeof document === 'undefined')
        return;
    installed = true;
    sync();
    session.subscribe(sync);
    const noMechanisms = () => {
        if (filesLocked() && /[?&]tab=mechanisms\b/.test(location.hash))
            location.replace('#/');
    };
    window.addEventListener('hashchange', noMechanisms);
    noMechanisms();
    document.addEventListener('click', (e) => {
        if (!filesLocked() || !e.target.closest?.(FILE_ACTIONS) || e.target.closest('.bug-modal'))
            return;
        refuse(e);
        toast(t('cards.opNoFiles'), 'warn');
    }, true);
    const hasFiles = (e) => [...(e.dataTransfer?.types || e.clipboardData?.types || [])].includes('Files');
    const inBugReport = (e) => !!e.target.closest?.('.bug-modal');
    ['dragover', 'drop', 'paste'].forEach((type) => document.addEventListener(type, (e) => {
        if (filesLocked() && hasFiles(e) && !inBugReport(e))
            refuse(e);
    }, true));
    window.addEventListener('blur', () => hide(true));
    window.addEventListener('focus', () => hide(false));
    document.addEventListener('visibilitychange', () => hide(document.hidden));
    setInterval(() => { if (filesLocked())
        paintWatermark(); }, 60_000);
    document.addEventListener('keydown', (e) => {
        if (filesLocked() && e.metaKey && e.shiftKey)
            hide(true);
    }, true);
    document.addEventListener('keyup', (e) => {
        if (!filesLocked())
            return;
        if (e.key === 'PrintScreen') {
            hide(true);
            navigator.clipboard?.writeText('').catch(() => { });
            setTimeout(() => hide(!document.hasFocus()), 1500);
        }
        else if (!e.metaKey || !e.shiftKey) {
            hide(!document.hasFocus());
        }
    }, true);
    document.addEventListener('contextmenu', (e) => {
        if (filesLocked() && e.target.closest?.('.viewer, .lbx, img, canvas'))
            e.preventDefault();
    }, true);
}
