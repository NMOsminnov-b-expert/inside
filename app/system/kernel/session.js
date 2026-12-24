import { t as translate } from '../localization/index.js';
import { createStore } from './store.js';
import { invalidateMetadata } from './metadata.js';
import { authPost, apiGet, readAuth, writeAuth, setExpiredHandler } from './api.js';
import { isCardReadOnly } from './cardReadOnly.js';
export const ROLES = [
    { key: 'any', label: translate('cards.roleAny'), hint: translate('cards.roleAnyHint') },
    { key: 'insp', label: translate('cards.roleInspector'), hint: translate('cards.roleInspectorHint') },
    { key: 'appr', label: translate('cards.roleAppraiser'), hint: translate('cards.roleAppraiserHint') },
    { key: 'cod', label: translate('cards.roleOperator'), hint: translate('cards.roleOperatorHint') },
    { key: 'codChief', label: translate('cards.roleCodChief'), hint: translate('cards.roleCodChiefHint') },
    { key: 'op', label: translate('cards.roleOp'), hint: translate('cards.roleOpHint') },
    { key: 'regional', label: translate('cards.roleRegional'), hint: translate('cards.roleRegionalHint') },
    { key: 'gov', label: translate('cards.roleInstitution'), hint: translate('cards.roleInstitutionHint') },
    { key: 'reviewer', label: translate('status.roleReviewer'), hint: translate('status.roleReviewerHint') },
    { key: 'lawyer', label: translate('status.roleLawyer'), hint: translate('status.roleLawyerHint') },
    { key: 'admin', label: translate('cards.roleAdmin'), hint: translate('cards.roleAdminHint') },
];
const restored = readAuth();
export const session = createStore({
    person: restored && restored.user ? restored.user.full_name : '',
    userId: restored && restored.user ? restored.user.id : null,
    login: restored && restored.user ? restored.user.login : '',
    role: 'any',
    institutions: [],
    authed: !!restored,
    profileStatus: restored ? 'loading' : 'idle',
    profileError: null,
    viewAs: null,
});
let me = null;
const meListeners = new Set();
export function can(right) {
    if (right === 'create_cards' && isRegionalOnly())
        return false;
    return !!(me && me.rights && me.rights[right]);
}
export function onCurrentUser(fn) {
    meListeners.add(fn);
    if (me)
        fn(me);
    return () => meListeners.delete(fn);
}
let profilePending = null;
let generation = 0;
function setProfile(row) {
    me = row;
    meListeners.forEach((fn) => fn(me));
}
export function loadCurrentUser() {
    if (!readAuth()) {
        setProfile(null);
        return Promise.resolve(null);
    }
    if (profilePending)
        return profilePending;
    const current = generation;
    setProfile(null);
    session.set({ profileStatus: 'loading', profileError: null });
    profilePending = apiGet('/users/me').then((row) => {
        if (current !== generation)
            return null;
        if (!row || !row.rights)
            throw new Error(translate('cards.rightsLoadError'));
        setProfile(row);
        session.set({ profileStatus: 'ready', profileError: null });
        return row;
    }).catch((e) => {
        if (current !== generation)
            return null;
        setProfile(null);
        session.set({ profileStatus: 'error', profileError: e.message || translate('cards.profileLoadError') });
        return null;
    }).finally(() => { if (current === generation)
        profilePending = null; });
    return profilePending;
}
const resetters = new Set();
export function onSignedIn(fn) {
    resetters.add(fn);
    return () => resetters.delete(fn);
}
export async function signIn(login, password) {
    try {
        const auth = await authPost('/auth/login', { login, password });
        generation += 1;
        profilePending = null;
        setProfile(null);
        invalidateMetadata('session');
        writeAuth(auth);
        session.set({
            viewAs: viewAsRole(),
            person: auth.user ? auth.user.full_name : login,
            userId: auth.user ? auth.user.id : null,
            login: auth.user ? auth.user.login : login,
            authed: true,
            profileStatus: 'loading',
            profileError: null,
        });
        resetters.forEach((fn) => fn());
        await loadCurrentUser();
        return session.state.authed ? { ok: true } : { ok: false, status: 401, message: translate('cards.sessionExpired') };
    }
    catch (e) {
        return { ok: false, status: e.status, message: e.message };
    }
}
let returnRoute = '';
setExpiredHandler(() => {
    returnRoute = location.hash;
    signOut();
});
export function takeReturnRoute() {
    const route = returnRoute;
    returnRoute = '';
    return route;
}
if (restored)
    loadCurrentUser();
export function signOut() {
    const key = viewAsKey();
    if (key) {
        try {
            localStorage.removeItem(key);
        }
        catch { }
    }
    generation += 1;
    profilePending = null;
    writeAuth(null);
    setProfile(null);
    invalidateMetadata('session');
    session.set({ authed: false, person: '', login: '', userId: null, role: 'any', institutions: [], viewAs: null,
        profileStatus: 'idle', profileError: null });
    resetters.forEach((fn) => fn());
}
export const ROLE_BITS = {
    cod: 1 << 0,
    insp: 1 << 1,
    appr: 1 << 2,
    gov: 1 << 3,
    admin: 1 << 4,
    reviewer: 1 << 6,
    lawyer: 1 << 7,
    codChief: 1 << 9,
    op: 1 << 11,
    regional: 1 << 12,
};
export function realRolesMask() {
    const auth = readAuth();
    const mask = auth && auth.user ? Number(auth.user.roles_mask) || 0 : 0;
    return mask & ROLE_BITS.codChief ? mask | ROLE_BITS.cod : mask;
}
const VIEW_AS_KEY = 'inside.viewAs.';
const STAFF_BITS = ROLE_BITS.cod | ROLE_BITS.codChief | ROLE_BITS.op | ROLE_BITS.insp | ROLE_BITS.appr | ROLE_BITS.gov | ROLE_BITS.regional;
function viewAsKey() {
    const auth = readAuth();
    return auth && auth.user && auth.user.id != null ? VIEW_AS_KEY + auth.user.id : null;
}
export function viewAsRole() {
    const real = realRolesMask();
    if ((real & ROLE_BITS.admin) === 0)
        return null;
    const key = viewAsKey();
    if (!key)
        return null;
    let bit = 0;
    try {
        bit = Number(localStorage.getItem(key)) || 0;
    }
    catch {
        bit = 0;
    }
    if (!bit || bit === ROLE_BITS.admin || (bit & (bit - 1)) !== 0 || (STAFF_BITS & bit) === 0)
        return null;
    return bit;
}
export function setViewAsRole(bit) {
    const key = viewAsKey();
    if (!key)
        return;
    try {
        if (bit && (realRolesMask() & ROLE_BITS.admin) !== 0)
            localStorage.setItem(key, String(bit));
        else
            localStorage.removeItem(key);
    }
    catch { }
    session.set({ viewAs: viewAsRole() });
}
export function rolesMask() {
    const bit = viewAsRole();
    if (bit)
        return bit === ROLE_BITS.codChief ? bit | ROLE_BITS.cod : bit;
    return realRolesMask();
}
export function hasRole(bit) {
    return (rolesMask() & bit) !== 0;
}
export function isAdmin() {
    return hasRole(ROLE_BITS.admin);
}
export function canEditCards(rec) {
    return !isInspectorOnly() && can('edit_cards') && (rec === undefined || (rec?.canEdit === true && !isCardReadOnly(rec)));
}
export function canAttachToCard(rec) {
    if (!rec || !/^\d+$/.test(String(rec.id)))
        return true;
    return rec.canAttach === true && !isCardReadOnly(rec);
}
export function canDeleteCards() {
    return can('delete_cards');
}
const DOCUMENT_WRITERS = ROLE_BITS.cod | ROLE_BITS.appr | ROLE_BITS.insp | ROLE_BITS.admin;
export function viewAsChoices() {
    if ((realRolesMask() & ROLE_BITS.admin) === 0)
        return [];
    return myRoles(STAFF_BITS);
}
export function canEditDocuments() {
    return can('edit_documents') && (rolesMask() & DOCUMENT_WRITERS) !== 0;
}
export function canCreateDocuments() {
    return (rolesMask() & (ROLE_BITS.cod | ROLE_BITS.admin)) !== 0;
}
export function seesEverything() {
    return isAdmin();
}
export function myRoles(mask = rolesMask()) {
    return ['admin', 'codChief', 'cod', 'op', 'appr', 'reviewer', 'lawyer', 'regional', 'insp', 'gov']
        .filter((key) => (mask & ROLE_BITS[key]) !== 0)
        .map((key) => ROLES.find((r) => r.key === key))
        .filter(Boolean);
}
export function canManageNote(authorId) {
    const me = session.state.userId;
    return me != null && authorId != null && Number(me) === Number(authorId);
}
export function isInspectorOnly() { return rolesMask() === ROLE_BITS.insp; }
const BESIDES_OPERATOR = ROLE_BITS.cod | ROLE_BITS.insp | ROLE_BITS.appr | ROLE_BITS.gov | ROLE_BITS.admin
    | ROLE_BITS.reviewer | ROLE_BITS.lawyer | ROLE_BITS.codChief | ROLE_BITS.regional;
export function isRegionalOnly() { return rolesMask() === ROLE_BITS.regional; }
export function isOperatorOnly() { const m = rolesMask(); return (m & ROLE_BITS.op) !== 0 && (m & BESIDES_OPERATOR) === 0; }
const VALUATION_READERS = ROLE_BITS.cod | ROLE_BITS.codChief | ROLE_BITS.appr | ROLE_BITS.reviewer | ROLE_BITS.lawyer | ROLE_BITS.admin;
export function canSeeValuation() { return (rolesMask() & VALUATION_READERS) !== 0; }
session.set({ viewAs: viewAsRole() });
