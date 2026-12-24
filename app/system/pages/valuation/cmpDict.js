import { apiGet, apiPost } from '../../kernel/api.js';
export const CMP_TYPES = [
    { key: 'commercial', unit: 'm2' },
    { key: 'production', unit: 'm2' },
    { key: 'house', unit: 'm2' },
    { key: 'apartment', unit: 'm2' },
    { key: 'land', unit: 'm2' },
    { key: 'movable', unit: 'item' },
    { key: 'office', unit: 'item' },
];
export const CALC_PARAMS = [
    ...['commercial', 'production', 'house', 'apartment', 'land'].map((type) => ({ type, valid_from: '2026-01-01', depth: 365, spread: 100, min: 3 })),
    ...['movable', 'office'].map((type) => ({ type, valid_from: '2026-01-01', depth: 365, spread: 500, min: 3 })),
];
export const PRICE_PARAMS = [
    { code: 'P001', key: 'date', name: 'Дата предложения', kind: 'date', analogOnly: true },
    { code: 'P004', key: 'terms', name: 'Условия торга', kind: 'location', analogOnly: true },
    { code: 'P011', key: 'rights', name: 'Состав оцениваемых прав', kind: 'cat' },
    { code: 'P015', key: 'district', name: 'Район расположения', kind: 'location' },
    { code: 'P016', key: 'location', name: 'Специфика местоположения', kind: 'location' },
    { code: 'P017', key: 'form', name: 'Форма земельного участка', short: 'Форма участка', kind: 'cat' },
    { code: 'P018', key: 'relief', name: 'Рельеф участка', kind: 'cat' },
    { code: 'P072', key: 'purpose', name: 'Целевое назначение', kind: 'cat' },
    { code: 'P063', key: 'improvement', name: 'Благоустройство территории', kind: 'cat' },
    { code: 'P068', key: 'buildings', name: 'Наличие построек', kind: 'cat' },
    { code: 'P003', key: 'servitude', name: 'Наличие сервитутов', kind: 'cat' },
    { code: 'P033', key: 'utilities', name: 'Наличие коммуникаций', kind: 'cat' },
    { code: 'P009', key: 'rail', name: 'Наличие ж/д ветки', kind: 'cat' },
    { code: 'P070', key: 'area', name: 'Площадь земельного участка', kind: 'num' },
    { code: 'P024', key: 'floor', name: 'Этаж и этажность', kind: 'cat', types: ['commercial', 'apartment'] },
    { code: 'P014', key: 'totalArea', name: 'Общая площадь', kind: 'num', types: ['commercial', 'apartment'] },
].map((p) => ({ analogOnly: false, types: ['land'], ...p }));
export const hasCoefs = (p) => (p.kind === 'cat' || p.kind === 'location') && !p.analogOnly;
export const VALUE_COEFS = [
    ['rights', 'Право бессрочного пользования', 1.00], ['rights', 'Полное право собственности', 1.00], ['rights', 'Право аренды', 0.90],
    ['district', 'Первомайский', 1.00], ['district', 'Октябрьский', 1.00], ['district', 'Ленинский', 1.00], ['district', 'Свердловский', 0.97],
    ['location', 'На пересечении трасс', 1.05], ['location', 'Внутри района', 1.00],
    ['form', 'Неправильный многоугольник', 0.99], ['form', 'Близкая к прямоугольной', 0.90], ['form', 'Трапециевидная', 0.94],
    ['relief', 'Ровный', 1.00], ['relief', 'Небольшой уклон', 0.95], ['relief', 'Склон', null],
    ['purpose', 'Коммерческое', 1.10], ['purpose', 'Жилое', 1.00], ['purpose', 'Сельскохозяйственное', 0.80],
    ['improvement', 'Есть', 1.00], ['improvement', 'Нет', 1.00],
    ['buildings', 'Нет', null], ['buildings', 'Есть', null],
    ['servitude', 'Нет', 1.00], ['servitude', 'Есть', 0.95],
    ['utilities', 'Полный набор', 1.02], ['utilities', 'Без газа', 1.00], ['utilities', 'Нет', 0.90],
    ['rail', 'Нет', 1.00], ['rail', 'Есть', 1.05],
].map(([param, value, k]) => ({ param, value, k, valid_from: '2026-01-01' }));
const LAND = ['land'];
const ALL = CMP_TYPES.map((x) => x.key);
const BUILT = ['commercial', 'apartment'];
export const CORRECTIONS = [
    ['', 1, 'date', 'На дату', ALL],
    ['K004', 2, 'terms', 'На условия торга', ALL],
    ['K001', 3, 'rights', 'На состав передаваемых прав', ALL],
    ['K005', 4, 'district', 'На район расположения', ALL],
    ['K006', 5, 'location', 'На специфику местоположения', ALL],
    ['K017', 6, 'form', 'На форму земельного участка', LAND],
    ['K018', 7, 'relief', 'На рельеф земельного участка', LAND],
    ['K072', 8, 'purpose', 'На назначение', LAND],
    ['K063', 9, 'improvement', 'На благоустройство территории', LAND],
    ['K068', 10, 'buildings', 'На наличие построек', LAND],
    ['K003', 11, 'servitude', 'На наличие сервитутов', LAND],
    ['K033', 12, 'utilities', 'На наличие коммуникаций', ALL],
    ['K009', 13, 'rail', 'На наличие ж/д ветки', LAND],
    ['K024', 13, 'floor', 'На этаж', BUILT],
    ['K070', 14, 'area', 'На площадь земельного участка', LAND],
    ['K014', 14, 'totalArea', 'На общую площадь', BUILT],
].map(([code, no, param, name, types]) => ({ code, no, param, name, types, valid_from: '2026-09-01', valid_to: null, status: 'active' }));
CORRECTIONS.push({ code: 'K009', no: 15, param: 'rail', name: 'На наличие ж/д ветки', types: LAND, valid_from: '2026-01-01', valid_to: '2026-08-31', status: 'archive' });
const day = (iso) => String(iso || '').slice(0, 10);
export function editionAt(rows, date) {
    return rows.filter((r) => day(r.valid_from) <= day(date) && (!r.valid_to || day(r.valid_to) >= day(date)))
        .sort((a, b) => day(b.valid_from).localeCompare(day(a.valid_from)))[0] || null;
}
export const calcParamsAt = (type, date) => editionAt(CALC_PARAMS.filter((p) => p.type === type), date);
export function coefAt(param, value, date) {
    if (value == null || value === '')
        return null;
    const row = editionAt(VALUE_COEFS.filter((v) => v.param === param && v.value === value), date);
    return row && typeof row.k === 'number' ? row.k : null;
}
export const valuesOf = (param) => [...new Set(VALUE_COEFS.filter((v) => v.param === param).map((v) => v.value))];
export function correctionsAt(type, date) {
    const codes = [...new Set(CORRECTIONS.map((c) => c.code))];
    return codes.map((code) => editionAt(CORRECTIONS.filter((c) => c.code === code), date))
        .filter((c) => c && c.status === 'active' && c.types.includes(type))
        .sort((a, b) => a.no - b.no);
}
export const paramOf = (key) => PRICE_PARAMS.find((p) => p.key === key);
const replace = (target, rows) => { target.splice(0, target.length, ...rows); };
let loading = null;
export function loadCmpDict({ force = false } = {}) {
    if (loading && !force)
        return loading;
    loading = apiGet('/cmp/references').then((body) => {
        const rows = Array.isArray(body) ? body : (body && body.items) || [];
        if (!rows.length)
            return false;
        const of = (kind) => rows.filter((r) => r.kind === kind);
        replace(CORRECTIONS, of('correction').map((r) => ({ id: r.id, code: r.code || '', no: r.no, param: r.param, name: r.name,
            types: r.types || [], valid_from: day(r.valid_from), valid_to: r.valid_to ? day(r.valid_to) : null, status: r.status })));
        replace(VALUE_COEFS, of('value_coef').map((r) => ({ id: r.id, param: r.param, value: r.value, k: r.k == null ? null : Number(r.k), valid_from: day(r.valid_from) })));
        replace(CALC_PARAMS, of('type_param').map((r) => ({ id: r.id, type: r.key, valid_from: day(r.valid_from), depth: r.depth, spread: r.spread == null ? null : Number(r.spread), min: r.min })));
        return true;
    }).catch((e) => { loading = null; throw e; });
    return loading;
}
export const correctionKey = (c) => c.code || c.param;
export async function saveCmpEdition(body) {
    const saved = await apiPost('/cmp/references', body);
    await loadCmpDict({ force: true });
    return saved;
}
