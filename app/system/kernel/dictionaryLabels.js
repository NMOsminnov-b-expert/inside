import { kindByCode } from './ocKinds.js';
import { apiGet, apiPost } from './api.js';
import { getLocale } from '../localization/index.js';
import { onMetadataInvalidated } from './metadata.js';
const labels = new Map();
const descriptions = new Map();
const ids = new Map();
let generation = 0;
let pending = null;
onMetadataInvalidated(() => { labels.clear(); descriptions.clear(); ids.clear(); generation += 1; pending = null; });
export function registerDictionaryLabels(body) {
    Object.entries(body || {}).forEach(([code, dictionary]) => {
        const entries = labels.get(code) || new Map();
        const described = descriptions.get(code) || new Map();
        const numbered = ids.get(code) || new Map();
        for (const value of dictionary.values || []) {
            const canonical = value.original_name ?? value.name;
            entries.set(canonical, value.name);
            if (value.id != null)
                entries.set(String(value.id), value.name);
            if (value.id != null)
                numbered.set(canonical, value.id);
            if (value.description) {
                described.set(canonical, value.description);
                if (value.id != null)
                    described.set(String(value.id), value.description);
            }
        }
        labels.set(code, entries);
        descriptions.set(code, described);
        ids.set(code, numbered);
    });
}
export function dictionaryLabel(code, canonical, fallback = canonical) {
    return labels.get(code)?.get(canonical) ?? fallback;
}
export function dictionaryDescription(code, canonical) {
    return descriptions.get(code)?.get(String(canonical ?? '')) ?? '';
}
export function dictionaryValueId(code, canonical) {
    return ids.get(code)?.get(canonical) ?? null;
}
const optionDictionaries = new WeakMap();
export function registerDictionaryOptions(code, options) {
    optionDictionaries.set(options, code);
}
export function dictionaryOptionLabel(options, canonical) {
    return dictionaryLabel(optionDictionaries.get(options), canonical);
}
export function dictionaryOptionDescription(options, canonical) {
    return dictionaryDescription(optionDictionaries.get(options), canonical);
}
export function dictionaryOptionId(options, canonical) {
    return dictionaryValueId(optionDictionaries.get(options), canonical);
}
export function ensureReferenceLabels() {
    if (getLocale() === 'ru')
        return Promise.resolve();
    if (pending)
        return pending;
    const current = generation;
    pending = Promise.all([apiPost('/dictionaries/batch', { codes: [
                'DocTypes', 'DocStatuses', 'PhotoCat', 'Role', 'StatusOc', 'StatusBuild',
                'Region', 'District', 'City', 'CardCategory', 'Subordination',
            ] }), apiGet('/cards/types')]).then(([body, types]) => {
        if (current === generation) {
            registerDictionaryLabels(body);
            registerDictionaryLabels({ ObjectKind: { values: (types.items || []).map(type => ({
                        ...type, original_name: type.name, name: kindByCode(type.code)?.label ?? type.name,
                    })) } });
        }
    }).catch(() => {
        if (current === generation)
            pending = null;
    });
    return pending;
}
