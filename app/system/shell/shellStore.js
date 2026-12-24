import { createStore } from '../kernel/store.js';
import { fmtEni } from '../kernel/fmt.js';
import { inboxStore } from '../kernel/inbox.js';
import { normalizeRegistryKind } from '../kernel/router.js';
import { t } from '../localization/index.js';
export const shellStore = createStore({
    crumbs: [],
    drawer: null,
    drawerTick: 0,
    drawerOpen: false,
    upload: null,
    uploadTick: 0,
    uploadOpen: false,
    inspection: null,
    inspectionCount: 0,
    inspectionOpen: false,
    ml: null,
    mlTick: 0,
    mlOpen: false,
    activeNav: 'oc',
    ocKind: 'estate',
    screenTag: '',
    cardTabs: null,
});
export function setCrumbs(items = []) {
    shellStore.set({ crumbs: items });
}
export function setDrawer(conf) {
    const prev = shellStore.state.drawer;
    if (conf && prev && conf.key != null && conf.key === prev.key) {
        shellStore.set({ drawerTick: shellStore.state.drawerTick + 1 });
        return;
    }
    noteFocus = null;
    shellStore.set({
        drawer: conf,
        drawerTick: shellStore.state.drawerTick + 1,
        drawerOpen: conf ? shellStore.state.drawerOpen : false,
    });
}
let noteFocus = null;
export const getNoteFocus = () => noteFocus;
export function setNoteFocus(focus) { noteFocus = focus || null; }
function clearNoteHighlight() {
    noteFocus = null;
    if (typeof document === 'undefined')
        return;
    document.querySelectorAll('.note-target-active, .note-target-pulse, .note-target-selected')
        .forEach(el => el.classList.remove('note-target-active', 'note-target-pulse', 'note-target-selected'));
}
export function updateDrawer() {
    clearNoteHighlight();
    shellStore.set({ drawerTick: shellStore.state.drawerTick + 1 });
}
export function toggleDrawer(force) {
    const next = force === undefined ? !shellStore.state.drawerOpen : !!force;
    if (!next)
        clearNoteHighlight();
    shellStore.set(next ? { drawerOpen: true, uploadOpen: false, mlOpen: false, inspectionOpen: false } : { drawerOpen: false });
}
export function setUpload(conf) {
    const prev = shellStore.state.upload;
    if (conf && prev && conf.key === prev.key) {
        shellStore.set({ uploadTick: shellStore.state.uploadTick + 1 });
        return;
    }
    shellStore.set({
        upload: conf || null,
        uploadTick: shellStore.state.uploadTick + 1,
        uploadOpen: conf ? shellStore.state.uploadOpen && !!prev : false,
    });
}
export function uploadTabOf(conf) {
    const v = conf && conf.tab ? conf.tab() : null;
    return v || { done: 0, total: 0, fraction: 0, error: 0 };
}
export function toggleUpload(force) {
    const s = shellStore.state;
    const next = s.upload ? (force === undefined ? !s.uploadOpen : !!force) : false;
    if (next)
        clearNoteHighlight();
    shellStore.set(next ? { uploadOpen: true, drawerOpen: false, mlOpen: false, inspectionOpen: false } : { uploadOpen: false });
}
export function setMl(conf) {
    const prev = shellStore.state.ml;
    if (conf && prev && conf.key != null && conf.key === prev.key) {
        shellStore.set({ ml: conf, mlTick: shellStore.state.mlTick + 1 });
        return;
    }
    shellStore.set({ ml: conf || null, mlTick: shellStore.state.mlTick + 1, mlOpen: false });
}
export function toggleMl(force) {
    const s = shellStore.state;
    const next = s.ml ? (force === undefined ? !s.mlOpen : !!force) : false;
    if (next)
        clearNoteHighlight();
    shellStore.set(next ? { mlOpen: true, inspectionOpen: false, drawerOpen: false, uploadOpen: false } : { mlOpen: false });
}
export function setScreenTag(tag) {
    const next = tag || '';
    if (shellStore.state.screenTag !== next)
        shellStore.set({ screenTag: next });
}
export function setActiveNav(key) {
    shellStore.set({ activeNav: key });
}
export function setOcKind(kind) {
    shellStore.set({ ocKind: normalizeRegistryKind(kind) });
}
function screenTitle({ crumbs, screenTag }) {
    const last = crumbs.length ? crumbs[crumbs.length - 1].label : '';
    const card = screenTag ? t('shell.cardTitle', { value1: fmtEni(screenTag) }) : '';
    const head = card ? (crumbs.length > 3 && last ? `${last} · ${card}` : card) : last;
    return head ? `${head} — E-state` : 'E-state';
}
function tabTitle(screen, unread) {
    if (!unread)
        return screen;
    return `(${unread > 99 ? '99+' : unread}) ${screen}`;
}
export { tabTitle };
if (typeof document !== 'undefined') {
    let screen = screenTitle(shellStore.state);
    let unread = 0;
    const paint = () => {
        const title = tabTitle(screen, unread);
        if (document.title !== title)
            document.title = title;
    };
    shellStore.subscribe((s) => { screen = screenTitle(s); paint(); });
    inboxStore.subscribe((s) => { unread = Number(s.unread) || 0; paint(); });
}
export function setCardTabs(tabs) {
    const was = shellStore.state.cardTabs;
    if (!tabs && !was)
        return;
    if (tabs && was && was.active === tabs.active && was.shutter === tabs.shutter && JSON.stringify(was.items) === JSON.stringify(tabs.items))
        return;
    shellStore.set({ cardTabs: tabs });
}
export function setInspectionDrawer(conf) {
    const s = shellStore.state;
    const same = conf && s.inspection?.key === conf.key;
    const requested = conf?.request && (!same || conf.request !== s.inspection.request);
    shellStore.set({ inspection: conf, inspectionCount: same ? s.inspectionCount : 0, inspectionOpen: !!same && s.inspectionOpen });
    if (requested)
        toggleInspection(true);
}
export function toggleInspection(force) {
    const s = shellStore.state;
    const next = s.inspection && (force ?? !s.inspectionOpen);
    if (next)
        clearNoteHighlight();
    shellStore.set(next ? { inspectionOpen: true, drawerOpen: false, uploadOpen: false, mlOpen: false } : { inspectionOpen: false });
}
