import { esc } from './dom.js';
const ICON_PERSON = '<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true"><circle cx="6" cy="4" r="2.2" fill="currentColor"/><path d="M1.8 11c.4-2.4 2.1-3.6 4.2-3.6s3.8 1.2 4.2 3.6z" fill="currentColor"/></svg>';
export const STAFF_ROLES = [
    { key: 'cod', name: 'Оператор ЦОД' },
    { key: 'gov', name: 'От учреждения' },
    { key: 'insp', name: 'Осмотрщик' },
    { key: 'appr', name: 'Оценщик' },
];
export function staffRoleKey(name) {
    const role = STAFF_ROLES.find((r) => r.name === name);
    return role ? role.key : '';
}
export function staffIconHTML(key, cls = '') {
    return `<i class="staff-ico staff-${esc(key)}${cls ? ` ${cls}` : ''}">${ICON_PERSON}</i>`;
}
export function staffStackHTML(keys, { cls = '', title = '' } = {}) {
    const attr = title ? ` title="${esc(title)}" aria-label="${esc(title)}"` : '';
    return `<span class="staff-gap ${cls}"${attr}>${keys
        .map((key, k) => `<i class="staff-${esc(key)}" style="--k:${k}">${ICON_PERSON}</i>`).join('')}</span>`;
}
