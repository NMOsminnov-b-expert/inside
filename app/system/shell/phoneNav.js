import { t } from '../localization/index.js';
import { hasRole, isInspectorOnly, isOperatorOnly, ROLE_BITS } from '../kernel/session.js';
import { INSPECTION_SCANS_HREF, INSPECTIONS_HREF, MENU_HREF, NOTES_HREF, WORK_HREF, parse } from '../kernel/router.js';
import { sliceDefs, filterForSlice, STATUS } from '../pages/ocMenu/slices.js';
import { hashFor, emptyFilter, DEFAULT_SORT, DEFAULT_PAGE_SIZE } from '../pages/ocMenu/state.js';
const INSPECTION_ROUTES = ['inspections', 'inspectionScans'];
export function desktopOnlySection(_route) { return null; }
export function isInspector(roles = undefined) {
    if (roles === undefined)
        return isInspectorOnly();
    return roles.length === 1 && roles[0].key === 'insp';
}
export function registryHref(filter, sliceKey = '', tab = '') {
    return hashFor({ filter, sort: { ...DEFAULT_SORT }, ...(sliceKey ? { sliceKey } : {}), ...(tab ? { tab } : {}), page: 1, pageSize: DEFAULT_PAGE_SIZE });
}
export function sliceHref(key) {
    const def = sliceDefs().find((d) => d.key === key);
    return def ? registryHref(filterForSlice(def, ''), def.key) : MENU_HREF;
}
export const statusHref = (id, tab = '') => registryHref({ ...emptyFilter(), status: [].concat(id).map(String) }, '', tab);
export const inspectionsHref = () => sliceHref('my-insp');
export function tabIsOpen(href, hash) {
    if (!href)
        return false;
    if (hash === href)
        return true;
    const want = parse(href);
    const now = parse(hash);
    if (want.name !== 'menu' || now.name !== 'menu')
        return false;
    const keys = Object.keys(want.query || {});
    if (!keys.length)
        return !now.query?.tab && !now.query?.v && !now.query?.visit;
    return keys.every((k) => String(now.query?.[k] ?? '') === String(want.query[k]));
}
export function isOperator(roles = undefined) {
    if (roles === undefined)
        return isOperatorOnly();
    return roles.length > 0 && roles.every((r) => r.key === 'op');
}
function roleTab(roles) {
    const has = roles ? (key) => roles.some((r) => r.key === key) : (key) => hasRole(ROLE_BITS[key]);
    if (isInspector(roles))
        return { icon: 'estate', label: 'mobile.nav.trips', href: MENU_HREF };
    if (typeof location !== 'undefined' && INSPECTION_ROUTES.includes(parse(location.hash).name))
        return { icon: 'inspect', label: 'shell.inspections', href: INSPECTIONS_HREF, nav: 'inspections' };
    if (has('admin'))
        return { icon: 'estate', label: 'mobile.nav.registry', href: MENU_HREF };
    if (has('insp') && typeof location !== 'undefined') {
        const href = inspectionsHref();
        if (href !== MENU_HREF && tabIsOpen(href, location.hash))
            return { icon: 'estate', label: 'mobile.nav.trips', href };
    }
    if (has('cod') || has('codChief'))
        return { icon: 'inspect', label: 'mobile.nav.check', href: sliceHref('my-cod') };
    if (isOperator(roles))
        return { icon: 'objects', label: 'mobile.nav.cards', href: sliceHref('my-op') };
    if (has('regional'))
        return { icon: 'inspect', label: 'shell.inspections', href: INSPECTIONS_HREF, nav: 'inspections' };
    if (has('appr'))
        return { icon: 'objects', label: 'mobile.nav.valuation', href: statusHref(STATUS.readyForValuation) };
    if (has('reviewer'))
        return { icon: 'inspect', label: 'mobile.nav.check', href: statusHref(23) };
    return { icon: 'estate', label: 'mobile.nav.objects', href: MENU_HREF };
}
export function phoneTabs(roles = undefined) {
    const role = roleTab(roles);
    return [
        { key: 'work', nav: 'work', icon: 'overview', label: t('shell.overview'), href: WORK_HREF },
        { key: 'objects', nav: role.nav || 'oc', icon: role.icon, label: t(role.label), href: role.href },
        { key: 'notes', nav: 'notes', icon: 'notes', label: t('shell.notes'), href: NOTES_HREF },
        { key: 'menu', nav: 'menu-sheet', icon: 'menu', label: t('mobile.nav.menu'), href: '' },
    ].filter(Boolean);
}
export function inspectionDock(route, mask, scans) {
    if (!['inspections', 'inspectionScans'].includes(route?.name))
        return null;
    const review = mask & (ROLE_BITS.admin | ROLE_BITS.cod | ROLE_BITS.codChief);
    if (!review && !(mask & ROLE_BITS.regional))
        return null;
    const { tab, view } = route.query || {};
    const active = route.name === 'inspectionScans' ? 'scans'
        : tab === 'people' && view === 'trips' ? 'calendar'
            : tab || (review ? 'control' : 'today');
    const item = (key, icon, label, href) => ({ key, nav: 'inspections', icon, label: t(label), href });
    const today = item('today', 'inspect', 'visit.today', INSPECTIONS_HREF + '?tab=today');
    const plan = item('plan', 'overview', 'mobile.nav.plan', INSPECTIONS_HREF + '?tab=plan');
    const calendar = item('calendar', 'calendar', 'visit.calendar', INSPECTIONS_HREF + '?tab=people&view=trips');
    const journal = item('journal', 'history', 'mobile.nav.journal', INSPECTIONS_HREF + '?tab=journal');
    const control = item('control', 'overview', mask & ROLE_BITS.admin ? 'mobile.sections.manage' : 'mobile.nav.control', INSPECTIONS_HREF + '?tab=control');
    const queue = item('scans', 'docs', 'mobile.nav.scans', INSPECTION_SCANS_HREF);
    const tabs = review ? [control, scans ? queue : today, journal] : [today, plan, calendar];
    tabs.push(item('menu', 'menu', 'mobile.nav.menu', ''));
    return { tabs, active: tabs.some(it => it.key === active) ? active : null };
}
export function sectionStrip(route, mask, scans, field) {
    const item = (key, label, href) => ({ key, label: t(label), href });
    if (field && route?.name === 'menu') {
        const items = [item('trips', 'visit.myTrips', MENU_HREF), item('plans', 'visit.calendar', MENU_HREF + '?v=plans'),
            item('docreq', 'visit.mobile.requests', MENU_HREF + '?v=docreq'), item('report', 'visit.dayReport', MENU_HREF + '?v=report'), item('stats', 'visit.stats', MENU_HREF + '?v=stats')];
        const v = String(route.query?.v || '');
        return { items, active: items.some((it) => it.key === v) ? v : 'trips' };
    }
    if (!INSPECTION_ROUTES.includes(route?.name))
        return null;
    const review = mask & (ROLE_BITS.admin | ROLE_BITS.cod | ROLE_BITS.codChief);
    if (!review && !(mask & ROLE_BITS.regional))
        return null;
    const tab = (key) => item(key, 'insp.phoneTab.' + key, INSPECTIONS_HREF + '?tab=' + key);
    const calendar = item('calendar', 'insp.phoneTab.calendar', INSPECTIONS_HREF + '?tab=people&view=trips');
    const items = review
        ? [item('control', mask & ROLE_BITS.admin ? 'mobile.sections.manage' : 'mobile.nav.control', INSPECTIONS_HREF + '?tab=control'),
            ...(scans ? [item('scans', 'mobile.nav.scans', INSPECTION_SCANS_HREF)] : []), tab('today'), tab('plan'), tab('people'), tab('journal')]
        : [tab('today'), tab('plan'), calendar, tab('people'), tab('journal')];
    const { tab: at, view } = route.query || {};
    const active = route.name === 'inspectionScans' ? 'scans' : at === 'people' && view === 'trips' && !review ? 'calendar' : at || (review ? 'control' : 'today');
    return { items, active: items.some((it) => it.key === active) ? active : '' };
}
