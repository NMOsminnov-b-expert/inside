import { isPhone } from '../dom.js';
import { createStore } from '../store.js';
import { getFields } from './api.js';
import { loadParts } from '../../localization/index.js';
import { hasRole, isAdmin, rolesMask, ROLE_BITS } from '../session.js';
const isCodReviewer = () => hasRole(ROLE_BITS.cod) || hasRole(ROLE_BITS.codChief);
export const myScansByDefault = () => !isAdmin() && isCodReviewer() && !(hasRole(ROLE_BITS.codChief) && isPhone());
export const canDecideInspection = () => isAdmin() || isCodReviewer();
export function canManageVisits(mask = rolesMask()) {
    return (mask & ROLE_BITS.admin) !== 0
        || ((mask & ROLE_BITS.regional) !== 0 && (mask & (ROLE_BITS.cod | ROLE_BITS.codChief)) === 0);
}
export const inspectionProbe = createStore({ status: 'unknown' });
let pending = null;
export const inspectionsOn = () => inspectionProbe.state.status === 'on';
export const canSeeInspectionTab = () => canDecideInspection() || hasRole(ROLE_BITS.regional);
export const showInspectionTab = () => inspectionsOn() && canSeeInspectionTab();
export function probeInspections() {
    if (inspectionProbe.state.status !== 'unknown')
        return Promise.resolve(inspectionsOn());
    pending ??= getFields().then(() => loadParts('inspcod').then(() => {
        inspectionProbe.set({ status: 'on' });
        if (canDecideInspection())
            import('./scanCount.js').then((m) => m.refreshScanCount());
        return true;
    }), (e) => { if (e?.status === 404 || e?.status === 403)
        inspectionProbe.set({ status: 'off' }); pending = null; return false; });
    return pending;
}
export function resetInspectionsProbe(value = 'unknown') { inspectionProbe.set({ status: value }); pending = null; }
