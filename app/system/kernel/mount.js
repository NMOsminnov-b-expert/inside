import { __css, __env } from '../env.js';
import { t as translate, withParts } from '../localization/index.js';
import { canEditCards, isInspectorOnly, isOperatorOnly, isRegionalOnly } from './session.js';
import { analyticsOn } from './analyticsMode.js';
import { markCardAccess } from './cardReadOnly.js';
import { setAssignCard, explainAssignDenied } from './assignDenied.js';
import { setFailureExplainer } from './api.js';
import { createScope } from './scope.js';
import { esc } from './dom.js';
import { build, go, MENU_HREF, INSPECTIONS_HREF, registryKindOfType } from './router.js';
import { registryCrumb } from './registryCrumb.js';
import { toast } from './toast.js';
import { confirmDialog, promptDialog, selectDialog } from './dialog.js';
import { getType, sortedTypes } from './registry.js';
import { kindByCode } from './ocKinds.js';
import { installOverflowTip } from './overflowTip.js';
import { installCategoryWheel } from './optionWheel.js';
import { installPhotoLayout } from './photoLayout.js';
import { rememberCard } from './recentCards.js';
import { takeWarm, warmRefs, installCardWarm } from './cardWarm.js';
import { setCrumbs, setInspectionDrawer, setDrawer, updateDrawer, toggleDrawer, setUpload, toggleUpload, setMl, toggleMl, setActiveNav, setScreenTag, setOcKind, setCardTabs } from '../shell/shellStore.js';
import { clearMl } from './mlTransfer.js';
import { canViewDictionaries, canViewUsers, canDistribute, canViewInspections } from './pageRights.js';
import { canDecideInspection, canSeeInspectionTab, probeInspections } from './inspection/probe.js';
const PAGES = {
    menu: () => import('../pages/ocMenu/ocMenu.js'),
    inspector: () => import('../pages/inspector/inspector.js'),
    docs: () => import('../pages/docs/docs.js'),
    photos: () => import('../pages/photos/photos.js'),
    notes: () => import('../pages/notes/notes.js'),
    stats: withParts(['stats'], () => withStyle(import('../pages/stats/stats.js'), Promise.all([__css(new URL('../pages/stats/stats.css', import.meta.url).href), __css(new URL('../pages/stats/stats-phone.css', import.meta.url).href)]))),
    inbox: () => import('../pages/inbox/inbox.js'),
    work: () => import('../pages/work/work.js'),
    dict: withParts(['dict'], () => import('../pages/dictionaries/dictionaries.js')),
    users: () => import('../pages/users/users.js'),
    distribution: () => withStyle(import('../pages/distribution/distribution.js'), __css(new URL('../pages/distribution/distribution.css', import.meta.url).href)),
    inspections: withParts(['insp'], () => withStyle(import('../pages/inspections/inspections.js'), __css(new URL('../pages/inspections/inspections.css', import.meta.url).href))),
    inspectionScans: withParts(['inspcod', 'insp'], () => withStyle(import('../pages/inspectionScans/scans.js'), __css(new URL('../pages/inspectionScans/scans.css', import.meta.url).href))),
    bugReports: () => withStyle(import('../pages/bugReports/bugReports.js'), Promise.all([__css(new URL('../pages/bugReports/bugReports.css', import.meta.url).href), __css(new URL('./bugReport.css', import.meta.url).href)])),
    inst: () => withStyle(import('../pages/institutions/institutions.js'), __css(new URL('../pages/institutions/institutions.css', import.meta.url).href)),
    cod: withParts(['cod'], () => withStyle(import('../pages/cod/cod.js'), Promise.all([__css(new URL('../pages/institutions/institutions.css', import.meta.url).href), __css(new URL('../pages/cod/cod.css', import.meta.url).href)]))),
    valuation: withParts(['cost'], () => import('../pages/valuation/valuation.js')),
    valuations: withParts(['cost'], () => import('../pages/valuation/dashboard.js')),
    costDict: withParts(['cost'], () => import('../pages/valuation/costDict.js')),
    upvs: withParts(['cost'], () => withStyle(import('../pages/valuation/upvsPage.js'), __css(new URL('../pages/valuation/upvs.css', import.meta.url).href))),
};
function withStyle(code, style) {
    return Promise.all([code, style]).then(([mod]) => mod);
}
const loadedPages = new Map();
function preloadPage(name) {
    if (loadedPages.has(name))
        return;
    PAGES[name]().then((page) => { loadedPages.set(name, page); }, () => { });
}
function warmUp() {
    preloadPage('work');
    preloadPage('notes');
    cardLoaders().catch(() => { });
    sortedTypes().forEach((type) => type.loadRecords().catch(() => { }));
}
if (typeof window !== 'undefined' && __env?.MODE !== 'test') {
    const idle = window.requestIdleCallback || ((fn) => setTimeout(fn, 300));
}
const cardLoaders = () => Promise.all([
    import('./moduleDictionaries.js'),
    import('./cardRecord.js'),
    import('./notes.js'),
    import('./codDocs.js'),
    import('./unassignedPhotos.js'),
]);
let generation = 0;
setFailureExplainer(explainAssignDenied);
export function beginScreen() {
    generation += 1;
    setDrawer(null);
    setUpload(null);
    setMl(null);
    setInspectionDrawer(null);
    clearMl();
    setAssignCard(null);
    return generation;
}
function makeHost(route, scope, typeId, gen) {
    const current = () => gen === generation;
    return {
        root: scope.root,
        scope,
        route,
        typeId,
        setCardAccess: (rec) => {
            if (!current())
                return;
            markCardAccess(document.body, rec, canEditCards(rec));
            setAssignCard(rec);
        },
        toMenu: () => go(MENU_HREF),
        navigate: (patch) => go(build({
            typeId: patch.typeId !== undefined ? patch.typeId : typeId,
            ocId: patch.ocId !== undefined ? patch.ocId : route.ocId,
            rest: patch.rest !== undefined ? patch.rest : route.rest,
            query: patch.query !== undefined ? patch.query : {},
        }), { replace: !!patch.replace }),
        hrefFor: (patch) => build({
            typeId: patch.typeId !== undefined ? patch.typeId : typeId,
            ocId: patch.ocId !== undefined ? patch.ocId : route.ocId,
            rest: patch.rest || [],
            query: patch.query || {},
        }),
        setCrumbs,
        setDrawer: (conf) => { if (current())
            setDrawer(conf); },
        updateDrawer: () => { if (current())
            updateDrawer(); },
        toggleDrawer,
        setUpload: (conf) => { if (current())
            setUpload(conf); },
        toggleUpload: (force) => { if (current())
            toggleUpload(force); },
        setMl: (conf) => { if (current())
            setMl(conf); },
        toggleMl: (force) => { if (current())
            toggleMl(force); },
        toast,
        confirm: confirmDialog,
        prompt: promptDialog,
        select: selectDialog,
        ensureStyle: () => Promise.resolve(),
    };
}
export function cardSkeletonHTML() {
    const block = `<div class="ck-block">
    <i class="sk-cell ck-h"></i>
    <div class="ck-grid">${'<i class="sk-cell"></i>'.repeat(6)}</div>
  </div>`;
    return `<div class="card-skeleton" aria-busy="true" aria-label="${esc(translate('cards.loading'))}">
    <div class="ck-head"><i class="sk-cell ck-title"></i><i class="sk-cell ck-sub"></i></div>
    ${block.repeat(3)}
  </div>`;
}
export function screenKey(route) {
    if (route.name === 'menu')
        return 'menu';
    if (route.name === 'dict')
        return 'dict';
    if (route.name === 'inst')
        return 'inst';
    if (route.name === 'cod')
        return 'cod';
    if (route.name === 'users')
        return 'users';
    if (route.name === 'positions')
        return 'positions';
    if (route.name === 'distribution')
        return 'distribution';
    if (route.name === 'inspections')
        return 'inspections';
    if (route.name === 'inspectionScans')
        return 'inspection-scans';
    if (route.name === 'bug-reports')
        return 'bug-reports:' + (route.query.mine ? 'mine' : 'all');
    if (route.name === 'valuation')
        return 'valuation';
    if (route.name === 'valuations')
        return 'valuations';
    if (route.name === 'cost-dict')
        return 'cost-dict';
    if (route.name === 'upvs')
        return 'upvs';
    if (route.name === 'docs')
        return 'docs';
    if (route.name === 'photos')
        return 'photos';
    if (route.name === 'notes')
        return 'notes';
    if (route.name === 'stats')
        return 'stats';
    if (route.name === 'inbox')
        return 'inbox';
    if (route.name === 'work')
        return 'work';
    if (route.name === 'soon')
        return 'soon:' + route.section;
    if (route.name === 'notfound')
        return 'notfound:' + route.path;
    return route.typeId;
}
installOverflowTip();
installCategoryWheel();
installPhotoLayout();
const OPERATOR_ROUTES = new Set(['work', 'menu', 'module', 'notes', 'inbox', 'bug-reports', 'notfound', 'soon']);
const operatorClosed = (route) => isOperatorOnly() && (!OPERATOR_ROUTES.has(route.name)
    || (route.name === 'menu' && route.query.tab === 'mechanisms')
    || (route.name === 'module' && route.typeId === 'mechanisms')
    || (route.name === 'bug-reports' && !route.query.mine));
export async function mountScreen(route, el) {
    if (route.name === 'menu' && isRegionalOnly()) {
        go(INSPECTIONS_HREF, { replace: true });
        return null;
    }
    if (operatorClosed(route)) {
        go(MENU_HREF, { replace: true });
        return null;
    }
    const gen = beginScreen();
    document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
    setActiveNav('oc');
    setScreenTag('');
    setCardTabs(null);
    const slot = document.createElement('div');
    slot.className = 'screen-slot';
    el.appendChild(slot);
    const scope = createScope(slot);
    if (canSeeInspectionTab())
        probeInspections();
    if (route.name === 'menu') {
        const host = makeHost(route, scope, null, gen);
        return isInspectorOnly()
            ? mountPage('inspector', (page) => page.mountInspector(host), slot, scope, gen)
            : mountPage('menu', (page) => page.mountOcMenu(host), slot, scope, gen);
    }
    if (route.name === 'docs') {
        setActiveNav('docs');
        return mountPage('docs', (page) => page.mountDocs(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'photos') {
        setActiveNav('photos');
        return mountPage('photos', (page) => page.mountPhotos(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'notes') {
        setActiveNav('notes');
        return mountPage('notes', (page) => page.mountNotes(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'distribution') {
        setActiveNav('distribution');
        if (!canDistribute()) {
            return denied(scope, 'pages.dist.title', 'pages.dist.denied');
        }
        return mountPage('distribution', (page) => page.mountDistribution(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'inspections') {
        setActiveNav('inspections');
        if (!canViewInspections()) {
            return denied(scope, 'shell.inspections', 'shell.inspectionsDenied');
        }
        return mountPage('inspections', (page) => page.mountInspections(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'inspectionScans') {
        setActiveNav('inspection-scans');
        if (!canDecideInspection()) {
            return denied(scope, 'mobile.nav.scans', 'shell.inspectionScansDenied');
        }
        return mountPage('inspectionScans', (page) => page.mountInspectionScans(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'bug-reports') {
        setActiveNav(route.query.mine ? null : 'bug-reports');
        return mountPage('bugReports', (page) => page.mountBugReports(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'stats') {
        setActiveNav('stats');
        return mountPage('stats', (page) => page.mountStats(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'work') {
        if (!matchMedia('(max-width: 767px)').matches) {
            go(MENU_HREF, { replace: true });
            return null;
        }
        setActiveNav('work');
        return mountPage('work', (page) => page.mountWork(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'inbox') {
        setActiveNav(null);
        return mountPage('inbox', (page) => page.mountInbox(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'inst') {
        setActiveNav('inst');
        return mountPage('inst', (page) => page.mountInstitutions(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'cod') {
        setActiveNav('cod');
        return mountPage('cod', (page) => page.mountCod(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'dict') {
        setActiveNav('dict');
        if (!canViewDictionaries()) {
            scope.setHTML(`<div class="card card-pad">
        <b>${translate('cards.dictionariesDenied')}</b>
        <div class="muted" style="margin-top:6px">${translate('cards.dictionaryAccessHint')}</div>
        <button class="btn btn-ghost btn-sm" data-back-menu style="margin-top:10px">${translate('cards.toAssessments')}</button></div>`);
            scope.on('click', '[data-back-menu]', () => go(MENU_HREF, { replace: true }));
            setCrumbs([{ label: translate('cards.home'), to: MENU_HREF }, { label: translate('pages.dictionaries'), current: true }]);
            return wrap(null, scope);
        }
        return mountPage('dict', (page) => page.mountDictionaries(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'users') {
        setActiveNav('users');
        if (!canViewUsers()) {
            scope.setHTML(`<div class="card card-pad">
        <b>${translate('cards.usersDenied')}</b>
        <div class="muted" style="margin-top:6px">${translate('cards.userAccessHint')}</div>
        <button class="btn btn-ghost btn-sm" data-back-menu style="margin-top:10px">${translate('cards.toAssessments')}</button></div>`);
            scope.on('click', '[data-back-menu]', () => go(MENU_HREF, { replace: true }));
            setCrumbs([{ label: translate('cards.home'), to: MENU_HREF }, { label: translate('cards.users'), current: true }]);
            return wrap(null, scope);
        }
        return mountPage('users', (page) => page.mountUsers(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'positions') {
        setActiveNav('positions');
        if (!canViewUsers()) {
            scope.setHTML(`<div class="card card-pad">
        <b>${translate('cards.positionsDenied')}</b>
        <div class="muted" style="margin-top:6px">${translate('cards.positionAccessHint')}</div>
        <button class="btn btn-ghost btn-sm" data-back-menu style="margin-top:10px">${translate('cards.toAssessments')}</button></div>`);
            scope.on('click', '[data-back-menu]', () => go(MENU_HREF, { replace: true }));
            setCrumbs([{ label: translate('cards.home'), to: MENU_HREF }, { label: translate('pages.positions'), current: true }]);
            return wrap(null, scope);
        }
        return mountPage('users', (page) => page.mountUsers(makeHost(route, scope, null, gen), 'positions'), slot, scope, gen);
    }
    if (route.name === 'valuation') {
        setActiveNav('oc');
        return mountPage('valuation', (page) => page.mountValuation(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'valuations' && analyticsOn()) {
        setActiveNav('valuations');
        return mountPage('valuations', (page) => page.mountDashboard(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'valuations')
        route = { name: 'notfound', path: '#/valuations', query: route.query };
    if (route.name === 'upvs') {
        setActiveNav('upvs');
        return mountPage('upvs', (page) => page.mountUpvsPage(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'cost-dict') {
        setActiveNav('approaches');
        return mountPage('costDict', (page) => page.mountCostDict(makeHost(route, scope, null, gen)), slot, scope, gen);
    }
    if (route.name === 'notfound') {
        scope.setHTML(`<div class="card card-pad">
      <b>${translate('cards.pageNotFound')}</b>
      <div class="muted" style="margin-top:6px">${translate('cards.address')} <span class="mono">${esc(route.path)}</span>
        ${translate('cards.unknownRoute')}</div>
      <button class="btn btn-primary btn-sm" data-back-menu style="margin-top:10px">${translate('cards.toAssessments')}</button>
    </div>`);
        scope.on('click', '[data-back-menu]', () => go(MENU_HREF, { replace: true }));
        setCrumbs([{ label: translate('cards.home'), to: MENU_HREF }, { label: translate('cards.pageNotFound'), current: true }]);
        setActiveNav(null);
        return wrap(null, scope);
    }
    const type = getType(route.typeId);
    if (type)
        setOcKind(registryKindOfType(type.manifest));
    if (!type) {
        scope.setHTML(`<div class="card card-pad">Тип ОЦ «${route.typeId}» не зарегистрирован.
      <button class="btn btn-ghost btn-sm" data-back-menu style="margin-left:10px">${translate('cards.toMenu')}</button></div>`);
        scope.on('click', '[data-back-menu]', () => go(MENU_HREF, { replace: true }));
        return wrap(null, scope);
    }
    slot.innerHTML = cardSkeletonHTML();
    const loading = type.load().then((mod) => ({ mod }), (error) => ({ error }));
    const failure = await ensureRecord(type, route);
    if (failure === KIND_MOVED)
        return wrap(null, scope);
    if (failure) {
        scope.setHTML(`<div class="card card-pad">${esc(failure)}
      <button class="btn btn-primary btn-sm" data-retry-card style="margin-left:10px">${translate('cards.retry')}</button>
      <button class="btn btn-ghost btn-sm" data-back-menu style="margin-left:10px">${translate('cards.toAssessments')}</button></div>`);
        scope.on('click', '[data-back-menu]', () => go(MENU_HREF, { replace: true }));
        scope.on('click', '[data-retry-card]', () => window.location.reload());
        setCrumbs([{ label: translate('cards.home'), to: MENU_HREF }, registryCrumb(registryKindOfType(type.manifest)), { label: translate('cards.propertyOpenError'), current: true }]);
        return wrap(null, scope, type);
    }
    const loaded = await loading;
    if (loaded.error) {
        scope.setHTML(`<div class="card card-pad">${esc(translate('cards.assessmentLoadError'))}
      <button class="btn btn-primary btn-sm" data-retry-card style="margin-left:10px">${translate('cards.retry')}</button>
      <button class="btn btn-ghost btn-sm" data-back-menu style="margin-left:10px">${translate('cards.toAssessments')}</button></div>`);
        scope.on('click', '[data-back-menu]', () => go(MENU_HREF, { replace: true }));
        scope.on('click', '[data-retry-card]', () => window.location.reload());
        setCrumbs([{ label: translate('cards.home'), to: MENU_HREF }, registryCrumb(registryKindOfType(type.manifest)), { label: translate('cards.propertyOpenError'), current: true }]);
        return wrap(null, scope, type);
    }
    const instance = loaded.mod.main(makeHost(route, scope, route.typeId, gen));
    const record = route.ocId ? type.records.loadRecord(route.ocId) : null;
    setScreenTag(record && record.eni ? record.eni : '');
    if (record)
        rememberCard({ typeId: route.typeId, id: route.ocId, title: record.title || record.address, typeIcon: route.typeId, eni: record.eni });
    return wrap(instance, scope, type);
}
const KIND_MOVED = Symbol('kind-moved');
async function ensureRecord(type, route) {
    if (!route.ocId)
        return null;
    try {
        const [[{ ensureModuleDictionaries }, { fetchRecord }, { loadNotes, fetchNotes }, { loadCodDocs }, { primeUnassigned, loadUnassigned }], records] = await Promise.all([cardLoaders(), type.loadRecords()]);
        const pre = takeWarm(route.ocId);
        warmRefs();
        const dicts = ensureModuleDictionaries(type.manifest.id);
        const codDocs = loadCodDocs({ id: route.ocId });
        const cached = records.loadRecord(route.ocId);
        if (cached && !cached.needsReload) {
            await Promise.all([dicts, codDocs]);
            return null;
        }
        const notes = pre?.notes || fetchNotes(route.ocId);
        primeUnassigned(route.ocId);
        const [rec] = await Promise.all([fetchRecord(route.ocId, type.manifest.id, pre?.card), codDocs, dicts]);
        const actual = rec.typeCode && rec.typeCode !== 'Undefined' ? kindByCode(rec.typeCode) : null;
        if (actual && actual.id !== type.manifest.id) {
            go(build({ typeId: actual.id, ocId: route.ocId, rest: actual.movable ? [] : route.rest, query: route.query || {} }), { replace: true });
            return KIND_MOVED;
        }
        await Promise.all([loadNotes(rec, notes), loadUnassigned(rec)]);
        records.adoptRecord(rec);
        return null;
    }
    catch (e) {
        return e && e.message ? e.message : translate('cards.assessmentLoadError');
    }
}
async function mountPage(name, start, slot, scope, gen) {
    let page = loadedPages.get(name);
    if (!page) {
        slot.innerHTML = cardSkeletonHTML();
        try {
            page = await PAGES[name]();
            if (!page)
                throw new Error('Importing a module script failed: ' + name);
        }
        catch (error) {
            scope.setHTML(`<div class="card card-pad">
        <button class="btn btn-primary btn-sm" data-retry-page>${translate('cards.retry')}</button>
        <button class="btn btn-ghost btn-sm" data-back-menu style="margin-left:10px">${translate('cards.toAssessments')}</button></div>`);
            scope.on('click', '[data-back-menu]', () => go(MENU_HREF, { replace: true }));
            scope.on('click', '[data-retry-page]', () => window.location.reload());
            void Promise.reject(error);
            return wrap(null, scope);
        }
        loadedPages.set(name, page);
        if (gen !== generation)
            return wrap(null, scope);
        slot.innerHTML = '';
    }
    return wrap(start(page), scope);
}
function denied(scope, title, text) {
    scope.setHTML(`<div class="card card-pad"><b>${translate(text)}</b>
    <div><button class="btn btn-ghost btn-sm" data-back-menu style="margin-top:10px">${translate('cards.toAssessments')}</button></div></div>`);
    scope.on('click', '[data-back-menu]', () => go(MENU_HREF, { replace: true }));
    setCrumbs([{ label: translate('cards.home'), to: MENU_HREF }, { label: translate(title), current: true }]);
    return wrap(null, scope);
}
function wrap(instance, scope, type) {
    return {
        onRoute: async (route) => {
            if (type)
                await ensureRecord(type, route);
            if (instance && instance.onRoute)
                instance.onRoute(route);
        },
        destroy: () => {
            if (instance && instance.destroy)
                instance.destroy();
            scope.destroy();
            scope.root.remove();
        },
    };
}
