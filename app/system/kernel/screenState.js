import { isPhone } from './dom.js';
const KEY = 'inside.oc.screen';
const FIELDS = [
    'viewerClosed',
    'viewerMode',
    'viewerSidebar',
    'railCollapsed',
    'cmpSplit',
    'cmpHidden',
    'oiSort',
    'auditFiltersOpen',
];
export function loadScreenState() {
    try {
        const raw = JSON.parse(localStorage.getItem(KEY) || '{}');
        const out = {};
        FIELDS.forEach((f) => { if (raw[f] !== undefined)
            out[f] = raw[f]; });
        if (isPhone())
            delete out.railCollapsed;
        return out;
    }
    catch {
        return {};
    }
}
export function saveScreenState(ui) {
    try {
        const out = {};
        FIELDS.forEach((f) => { if (ui[f] !== undefined && ui[f] !== null)
            out[f] = ui[f]; });
        if (isPhone()) {
            const kept = JSON.parse(localStorage.getItem(KEY) || '{}');
            if (kept.railCollapsed !== undefined)
                out.railCollapsed = kept.railCollapsed;
            else
                delete out.railCollapsed;
        }
        localStorage.setItem(KEY, JSON.stringify(out));
    }
    catch {
    }
}
