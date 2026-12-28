import ru from './ru.js';
import { captureForReload } from './handoff.js';
export const languages = Object.freeze([
    { code: 'ru', label: 'RU', name: 'Русский', format: 'ru-RU' },
    { code: 'en', label: 'EN', name: 'English', format: 'en-US' },
    { code: 'ky', label: 'KG', name: 'Кыргызча', format: 'ky-KG' },
]);
const catalogs = { ru: { ...ru } };
const loaders = { en: () => import('./en.js'), ky: () => import('./ky.js') };
const loading = {};
function loadCatalog(code) {
    if (catalogs[code])
        return Promise.resolve();
    loading[code] ??= loaders[code]().then((module) => {
        catalogs[code] = { ...module.default };
        return Promise.all([...loadedParts].map((name) => mergePart(name, code)));
    }).then(() => remember(catalogs[code])).finally(() => { delete loading[code]; });
    return loading[code];
}
const PARTS = {
    cost: { ru: () => import('./cost.ru.js'), en: () => import('./cost.en.js'), ky: () => import('./cost.ky.js') },
    cod: { ru: () => import('./cod.ru.js'), en: () => import('./cod.en.js'), ky: () => import('./cod.ky.js') },
    stats: { ru: () => import('./stats.ru.js'), en: () => import('./stats.en.js'), ky: () => import('./stats.ky.js') },
    dict: { ru: () => import('./dict.ru.js'), en: () => import('./dict.en.js'), ky: () => import('./dict.ky.js') },
    insp: { ru: () => import('./insp.ru.js'), en: () => import('./insp.en.js'), ky: () => import('./insp.ky.js') },
    inspcod: { ru: () => import('./inspcod.ru.js'), en: () => import('./inspcod.en.js'), ky: () => import('./inspcod.ky.js') },
};
const loadedParts = new Set();
const partLoading = {};
function mergePart(name, code) {
    return PARTS[name][code]().then((module) => {
        Object.assign(catalogs[code], module.default);
        if (code === 'ru')
            Object.values(module.default).forEach((text) => canonicalLabels.set(text, text));
    });
}
export function loadParts(...names) {
    return Promise.all(names.map((name) => {
        if (loadedParts.has(name))
            return null;
        partLoading[name] ??= Promise.all([mergePart(name, 'ru'), locale !== 'ru' && catalogs[locale] ? mergePart(name, locale) : null])
            .then(() => {
            loadedParts.add(name);
            if (locale !== 'ru' && catalogs[locale])
                remember(catalogs[locale]);
        })
            .finally(() => { delete partLoading[name]; });
        return partLoading[name];
    })).then(() => { });
}
export const withParts = (names, load) => () => loadParts(...names).then(load);
export const loadAllParts = () => loadParts(...Object.keys(PARTS));
const key = 'inside.locale';
let locale = 'ru';
try {
    const saved = localStorage.getItem(key);
    if (languages.some((language) => language.code === saved))
        locale = saved;
}
catch { }
export const localeReady = locale === 'ru' ? Promise.resolve() : loadCatalog(locale).catch(() => { locale = 'ru'; })
    .then(() => { if (typeof document !== 'undefined')
    document.documentElement.lang = locale; });
if (typeof document !== 'undefined')
    document.documentElement.lang = locale;
export const getLocale = () => locale;
export const getFormatLocale = () => languages.find((language) => language.code === locale).format;
export function t(key, params = {}) {
    const text = catalogs[locale]?.[key] ?? catalogs.ru[key] ?? key;
    return text.replace(/\{(\w+)\}/g, (match, name) => Object.hasOwn(params, name) ? String(params[name]) : match);
}
export function pageText(key, params = {}) {
    return t(key, params).replace(/[&<>"']/g, (ch) => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[ch]);
}
export function changeLocale(next) {
    if (next === locale || !languages.some((language) => language.code === next))
        return false;
    localStorage.setItem(key, next);
    const focused = document.activeElement;
    const reload = () => setTimeout(() => {
        captureForReload(focused);
        window.location.reload();
    }, 0);
    (next === 'ru' ? Promise.resolve() : loadCatalog(next)).then(reload, reload);
    return true;
}
const canonicalLabels = new Map();
function remember(catalog) {
    const base = catalogs.ru;
    Object.keys(base).forEach((key) => { if (catalog[key] && canonicalLabels.get(catalog[key]) !== catalog[key])
        canonicalLabels.set(catalog[key], base[key]); });
}
Object.values(ru).forEach((text) => canonicalLabels.set(text, text));
export function canonicalLabel(text) {
    return canonicalLabels.get(text) || text;
}
