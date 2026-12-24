import { seesEverything, isAdmin, hasRole, ROLE_BITS } from './session.js';
export function canViewDictionaries() {
    return seesEverything() || isAdmin();
}
export function canDistribute() {
    return isAdmin() || hasRole(ROLE_BITS.codChief);
}
export function canViewInspections() {
    return isAdmin() || hasRole(ROLE_BITS.regional) || hasRole(ROLE_BITS.cod) || hasRole(ROLE_BITS.codChief);
}
export function canViewUsers() {
    return isAdmin();
}
