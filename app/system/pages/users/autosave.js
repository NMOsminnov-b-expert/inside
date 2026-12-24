import { confirmDialog } from '../../kernel/dialog.js';
import { t } from '../../localization/index.js';
export function approveRole(input, name, position = false) {
    input.checked = false;
    return confirmDialog({
        title: t('pages.accounts.grantAdmin'),
        text: t(position ? 'pages.accounts.adminPosition' : 'pages.accounts.adminUser', { name }),
        okLabel: t('pages.accounts.grant'), danger: true,
    });
}
export function toggleRole(roles, role, checked) {
    const rest = roles.filter(r => r.id !== role.id);
    return checked ? [...rest, role] : rest;
}
export function accessQueue(initial, write, paint, fail) {
    let saved = initial;
    const changes = [];
    const view = () => changes.reduce((value, change) => change.apply(value), saved);
    const sync = key => paint(saved, view(), changes.map(c => c.key), key);
    let running;
    async function flush() {
        while (changes.length) {
            const change = changes[0];
            let confirmed;
            try {
                const result = await write(saved, change.apply(saved));
                if (result !== saved)
                    confirmed = change.key;
                saved = result;
            }
            catch (err) {
                fail(err);
            }
            changes.shift();
            sync(confirmed);
        }
    }
    return {
        get busy() { return changes.length > 0; },
        push(key, apply) {
            changes.push({ key, apply });
            sync();
            if (changes.length === 1)
                running = flush();
            return running;
        },
    };
}
export function saving(input, pending) {
    if (!input)
        return;
    const host = input.closest('.us-option, .us-phone') || input;
    if (pending)
        host.setAttribute('aria-busy', 'true');
    else
        host.removeAttribute('aria-busy');
}
export function savedRole(input) {
    if (!input || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
        return;
    input.closest('.us-option')?.animate?.([{ boxShadow: 'inset 0 0 0 2px var(--tone-teal)' }, { boxShadow: 'inset 0 0 0 0 transparent' }], { duration: 480, easing: 'ease-out' });
}
