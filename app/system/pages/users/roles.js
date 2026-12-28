import { loadBatch } from '../../kernel/dictionaries.js';
import { chipHTML, roleTone } from '../../kernel/chip.js';
import { dictionaryLabel } from '../../kernel/dictionaryLabels.js';
import { pageText } from '../../localization/index.js';
export const sameIds = (a, b) => a.length === b.length && a.every(r => b.some(other => r.id === other.id));
export const roleKey = (r) => String(r.original_name ?? r.name ?? '').toLowerCase();
const HIDDEN_ROLES = new Set([19006, 19007]);
export const isAdminRole = (role) => roleKey(role) === 'администратор';
const ML_ROLES = ['проверка ml', 'администратор ml'];
export const allowedWithAdmin = (role) => isAdminRole(role) || roleKey(role) === 'осмотрщик' || ML_ROLES.includes(roleKey(role));
export function adminOnlyIds(roles, ids) {
    const admin = roles.find(isAdminRole);
    if (!admin || !ids.includes(admin.id))
        return ids;
    const allowed = new Set(roles.filter(allowedWithAdmin).map((r) => r.id));
    return ids.filter((id) => allowed.has(id));
}
const ROLE_ORDER = ['не определена', 'оператор цод', 'начальник цод', 'осмотрщик', 'оценщик', 'от учреждения'];
export function roleGroups(roles) {
    const key = (r) => String(r.original_name ?? r.name ?? '').toLowerCase();
    const rank = (r) => {
        if (key(r) === 'администратор')
            return 30;
        const ml = ML_ROLES.indexOf(key(r));
        if (ml >= 0)
            return 20 + ml;
        const i = ROLE_ORDER.indexOf(key(r));
        return i < 0 ? 10 : i;
    };
    const sorted = [...roles].sort((a, b) => rank(a) - rank(b));
    return [
        sorted.filter((r) => rank(r) === 0),
        sorted.filter((r) => rank(r) > 0 && rank(r) <= 10),
        sorted.filter((r) => rank(r) >= 20 && rank(r) < 30),
        sorted.filter((r) => rank(r) === 30),
    ].filter((g) => g.length);
}
export function staffFirst(groups) {
    return groups.length > 1 && groups[0].some((r) => roleKey(r) === 'не определена')
        ? [[...groups[0], ...groups[1]], ...groups.slice(2)] : groups;
}
export const roleChip = (role) => chipHTML(dictionaryLabel('Role', role.name), { tone: roleTone(role.original_name ?? role.name), dot: true });
export function groupCap(group) {
    if (group.some(isAdminRole))
        return pageText('pages.accounts.admin');
    return pageText(group.some(r => ML_ROLES.includes(roleKey(r))) ? 'pages.positions.group.ml' : 'pages.positions.group.staff');
}
export async function loadRoles() {
    const res = await loadBatch(['Role']);
    return (res?.Role?.values || []).filter(r => !HIDDEN_ROLES.has(r.id));
}
