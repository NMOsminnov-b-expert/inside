import { t } from '../localization/index.js';
import { toast } from './toast.js';
const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
const saveKeyHint = () => (isMac() ? '⌘S' : 'Ctrl+S');
const visible = (el) => el.getClientRects().length > 0;
export function saveButton(root = document) {
    const layers = [...root.querySelectorAll('.modal-back')].filter(visible);
    const scope = layers.length ? layers[layers.length - 1] : root;
    return [...scope.querySelectorAll('[data-hotkey-save]')].find(visible) || null;
}
const isSaveKey = (e) => (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey
    && (e.code === 'KeyS' || String(e.key).toLowerCase() === 's');
export function installSaveHotkey(doc = document) {
    doc.addEventListener('keydown', (e) => {
        if (!isSaveKey(e))
            return;
        e.preventDefault();
        if (e.repeat)
            return;
        if (!saveButton(doc)) {
            toast(t('common.nothingToSave'), 'info');
            return;
        }
        const active = doc.activeElement;
        if (active && active !== doc.body && typeof active.blur === 'function')
            active.blur();
        queueMicrotask(() => {
            const btn = saveButton(doc);
            if (!btn) {
                toast(t('common.nothingToSave'), 'info');
                return;
            }
            if (btn.disabled || btn.getAttribute('aria-disabled') === 'true') {
                toast(t('common.saveUnavailable'), 'warn');
                return;
            }
            btn.click();
        });
    }, true);
}
export function saveHotkeyAttrs(label) {
    const tip = `${label} (${saveKeyHint()})`.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    return `data-hotkey-save title="${tip}"`;
}
