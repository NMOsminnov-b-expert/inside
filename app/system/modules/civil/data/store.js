import { isPhone } from '../../../kernel/dom.js';
import { loadLayout } from '../../../kernel/layoutMemory.js';
import { onMetadataInvalidated } from '../../../kernel/metadata.js';
import { LETTERS } from '../../../kernel/letters.js';
import { loadScreenState, saveScreenState } from '../../../kernel/screenState.js';
export const records = [];
export function getRecord(id) {
    return records.find((r) => r.id === id) || null;
}
export function getOi(rec, oiId) {
    return rec ? (rec.oi.find((o) => o.id === oiId) || null) : null;
}
export const ui = {
    expanded: {},
    photoPop: null,
    splitVW: loadLayout('viewer.split', {}),
    cmpSplit: 50,
    cmpHidden: null,
    oiCols: null,
    oiColWidths: {},
    accOpen: {},
    doneOpen: {},
    viewer: null,
    viewerDoc: null,
    letterEdit: false,
    heatOpen: false,
    photoQuery: '',
    railCollapsed: undefined,
    viewerSidebar: false,
    auditCatOpen: false,
    auditCatFilter: [],
    auditPersonOpen: false,
    auditPersonFilter: [],
    auditActionOpen: false,
    auditActionFilter: [],
    auditObjectOpen: false,
    auditObjectFilter: [],
    auditDateFrom: '',
    auditDateTo: '',
    auditSearchText: '',
    pageSel: [],
};
Object.assign(ui, loadScreenState());
if (ui.viewerMode && !ui.viewerClosed)
    ui.viewer = { mode: ui.viewerMode };
export function rememberScreen() {
    ui.viewerMode = ui.viewer ? ui.viewer.mode : ui.viewerMode;
    saveScreenState(ui);
}
export function railOff() {
    return ui.railCollapsed === undefined ? isPhone() : ui.railCollapsed === true;
}
export function closePhotoPop() {
    ui.photoPop = null;
    ui.photoPopCat = '';
}
export function resetViewer() {
    ui.viewerDoc = null;
    ui.defaultDocAt = null;
    ui.autoTabs = null;
    ui.viewer = ui.viewerMode && !ui.viewerClosed ? { mode: ui.viewerMode } : null;
}
export function nextLetter(rec) {
    const used = new Set(rec.oi.filter((o) => o.card !== 'land').map((o) => o.letter));
    return LETTERS.find((x) => !used.has(x)) || ('Л' + (used.size + 1));
}
let seq = Date.now() % 100000;
export function nextId(prefix) {
    seq += 1;
    return `${prefix}-${seq.toString(36)}`;
}
export function nextEni(rec, base) {
    const card = String(base || rec.eni || '').replace(/\D/g, '');
    if (!card)
        return '';
    const used = (rec.oi || [])
        .map((o) => String(o.eni || '').replace(/\D/g, ''))
        .filter((e) => e.length === card.length + 2 && e.startsWith(card))
        .map((e) => parseInt(e.slice(-2), 10));
    const n = (used.length ? Math.max(...used) : 0) + 1;
    return card + String(n).padStart(2, '0');
}
function nextEniScoped(rec, existingIds) {
    const used = (existingIds || [])
        .map((id) => { const m = /-(\d+)$/.exec(id || ''); return m ? parseInt(m[1], 10) : NaN; })
        .filter((n) => !isNaN(n));
    const base = rec.eni || rec.id;
    return `${base}-${(used.length ? Math.max(...used) : 0) + 1}`;
}
export function nextDocId(rec) {
    const ids = (rec.docs || []).map((d) => d.id)
        .concat((rec.oi || []).flatMap((o) => (o.docs || []).map((d) => d.id)));
    return nextEniScoped(rec, ids);
}
export function addRecord(rec) {
    records.push(rec);
    return rec;
}
export function removeRecord(id) {
    const i = records.findIndex((r) => r.id === id);
    if (i >= 0)
        records.splice(i, 1);
}
onMetadataInvalidated((reason) => {
    if (reason !== 'session')
        return;
    records.splice(0, records.length);
    resetViewer();
});
