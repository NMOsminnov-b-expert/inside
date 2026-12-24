import { captureFocus, restoreFocus } from './keepFocus.js';
export function keepDraft(scope, rerender, { skipIds = [], skipParties = false, within = null } = {}) {
    const focus = captureFocus(scope.root);
    const box = within ? scope.$(within) : null;
    const all = (sel) => (within ? (box ? [...box.querySelectorAll(sel)] : []) : scope.$$(sel));
    const byId = new Map();
    all('input, select, textarea').forEach((el) => {
        if (!el.id || skipIds.includes(el.id) || el.type === 'file')
            return;
        byId.set(el.id, el.type === 'checkbox' ? el.checked : el.value);
    });
    const parties = new Map();
    if (!skipParties) {
        all('[data-party]').forEach((row) => {
            const key = `${row.dataset.party}|${row.dataset.partyIdx}`;
            const vals = {};
            row.querySelectorAll('[data-party-field]').forEach((f) => { vals[f.dataset.partyField] = f.value; });
            row.querySelectorAll('[data-pud-idx] [data-pud-field]').forEach((f) => {
                vals[`pud:${f.closest('[data-pud-idx]').dataset.pudIdx}:${f.dataset.pudField}`] = f.value;
            });
            parties.set(key, vals);
        });
    }
    rerender();
    byId.forEach((value, id) => {
        const el = scope.$('#' + id);
        if (!el)
            return;
        if (el.type === 'checkbox') {
            el.checked = value;
            return;
        }
        if (el.tagName === 'SELECT' && value === '')
            return;
        if (el.tagName === 'SELECT' && !Array.from(el.options).some((o) => o.value === value))
            return;
        el.value = value;
    });
    parties.forEach((vals, key) => {
        const [kind, idx] = key.split('|');
        const row = scope.$(`[data-party="${kind}"][data-party-idx="${idx}"]`);
        if (!row)
            return;
        Object.entries(vals).forEach(([field, value]) => {
            const [pud, idx, name] = field.split(':');
            const f = pud === 'pud' && name
                ? row.querySelector(`[data-pud-idx="${idx}"] [data-pud-field="${name}"]`)
                : row.querySelector(`[data-party-field="${field}"]`);
            if (f)
                f.value = value;
        });
    });
    restoreFocus(focus, scope.root);
}
