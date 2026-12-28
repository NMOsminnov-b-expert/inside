import { t } from '../localization/index.js';
import { registryHrefFor, normalizeRegistryKind } from './router.js';
const LABEL = { estate: 'movable.reg.tabEstate', vehicle: 'movable.reg.tabVehicle', mechanisms: 'movable.reg.tabMechanisms' };
export const registryLabelKey = (kind) => LABEL[normalizeRegistryKind(kind)];
export function registryCrumb(kind) {
    return { label: t(registryLabelKey(kind)), to: registryHrefFor(kind) };
}
