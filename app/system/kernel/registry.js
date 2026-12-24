import { loadParts } from '../localization/index.js';
import { manifest as residentialHouseManifest } from '../modules/residential-house/manifest.js';
import { manifest as apartmentManifest } from '../modules/apartment/manifest.js';
import { manifest as civilManifest } from '../modules/civil/manifest.js';
import { manifest as landPlotManifest } from '../modules/land-plot/manifest.js';
import { manifest as mechanismsManifest } from '../modules/mechanisms/manifest.js';
import { manifest as vehicleManifest } from '../modules/vehicle/manifest.js';
const NO_RECORDS = Object.freeze({ loadRecord: () => null });
function ocType(manifest, loadRecords, loadCode) {
    let records = null;
    const ensureRecords = () => loadRecords().then((mod) => { records = mod; return mod; });
    return {
        manifest,
        get records() { return records || NO_RECORDS; },
        loadRecords: ensureRecords,
        load: () => Promise.all([loadParts('cost'), ensureRecords()]).then(loadCode),
    };
}
const OC_TYPES = [
    ocType(residentialHouseManifest, () => import('../modules/residential-house/records.js'), () => import('../modules/residential-house/index.js')),
    ocType(apartmentManifest, () => import('../modules/apartment/records.js'), () => import('../modules/apartment/index.js')),
    ocType(civilManifest, () => import('../modules/civil/records.js'), () => import('../modules/civil/index.js')),
    ocType(landPlotManifest, () => import('../modules/land-plot/records.js'), () => import('../modules/land-plot/index.js')),
    ocType(mechanismsManifest, () => import('../modules/mechanisms/records.js'), () => import('../modules/mechanisms/index.js')),
    ocType(vehicleManifest, () => import('../modules/vehicle/records.js'), () => import('../modules/vehicle/index.js')),
];
export function getType(id) {
    return OC_TYPES.find((t) => t.manifest.id === id) || null;
}
export function sortedTypes() {
    return [...OC_TYPES].sort((a, b) => (a.manifest.order || 0) - (b.manifest.order || 0));
}
