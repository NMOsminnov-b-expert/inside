import { num } from '../../../../kernel/fmt.js';
import { dictionaryLabel, registerDictionaryOptions } from '../../../../kernel/dictionaryLabels.js';
import { t as translate } from '../../../../localization/index.js';
import { OI_CATEGORY_GROUPS, OI_CATEGORY_OTHER } from '../../data/dictionaries.js';
import { hasZones, syncFromZones } from './zones.js';
import { coefficient, coefficientSteps, onCoefficients } from '../../../../kernel/coefficients.js';
export const KINDS = [
    { key: 'civil', value: 'Гражданская' },
    { key: 'prod', value: 'Производственно-складская' },
    { key: 'other', value: 'Прочие' },
];
export const kindByValue = (value) => (KINDS.find((k) => k.value === value) || {}).key || '';
export const kindValue = (key) => (KINDS.find((k) => k.key === key) || {}).value || '';
export const kindLabel = (key) => (key ? dictionaryLabel('BuildingKind', kindValue(key)) : '');
export const PURPOSES = {
    civil: ['Административно-офисное', 'Административно-бытовой корпус (АБК)', 'Торговое', 'Общественного питания',
        'Гостиница, общежитие', 'Бытового обслуживания', 'Образования', 'Здравоохранения', 'Культуры, досуга и спорта',
        'КПП, проходная', 'Гараж капитальный', 'Производство в помещениях гражданского типа', 'Прочее гражданское'],
    prod: ['Производственный цех, корпус', 'Склад', 'Холодильный склад', 'Ангар', 'Гараж, бокс для техники',
        'СТО, ремонтная мастерская', 'Котельная', 'Сельскохозяйственное: содержание животных',
        'Сельскохозяйственное: хранение и переработка', 'Площадка', 'Прочее производственное'],
    other: ['Навес', 'Сарай, хозяйственная постройка', 'Будка, комната охраны', 'Трансформаторная подстанция (ТП)',
        'Киоск, некапитальный павильон', 'Прочее некапитальное'],
};
Object.values(PURPOSES).forEach((list) => registerDictionaryOptions('BuildingPurposeFact', list));
const ENGINEERING = [
    ['Отсутствует или минимальное', null, 'cards.cap.engMinHint'],
    ['Стандартное', null, 'cards.cap.engStdHint'],
    ['Высокое', null, 'cards.cap.engHighHint'],
];
export const SIGNS = {
    civil: [
        { key: 'height', label: 'cards.cap.height', height: [], heightOf: 'Гражданская' },
        { key: 'arch', code: 'CapArch', label: 'cards.cap.arch',
            options: [['Устаревшая', null], ['Устаревшая / современная', null, 'cards.cap.archMixHint'], ['Современная', null]] },
        { key: 'constr', code: 'CapConstr', label: 'cards.cap.constr',
            options: [['Некапитальная', null], ['Смешанная', null], ['Капитальная', null]] },
        { key: 'plan', code: 'CapPlan', label: 'cards.cap.plan',
            options: [['Свободная', null], ['Смешанная', null], ['Кабинетная', null]] },
        { key: 'finish', code: 'CapFinish', label: 'cards.cap.finish', multi: true, options: [
                ['Без отделки', null, 'cards.cap.finishNoneHint'],
                ['Простая', null, 'cards.cap.finishSimpleHint'],
                ['Стандартная', null, 'cards.cap.finishStdHint'],
                ['Повышенная', null, 'cards.cap.finishHighHint']
            ] },
        { key: 'eng', code: 'CapEngineering', label: 'cards.cap.eng', multi: true, options: ENGINEERING },
    ],
    prod: [
        { key: 'height', label: 'cards.cap.height', height: [], heightOf: 'Производственно-складская' },
        { key: 'crane', code: 'CapCrane', label: 'cards.cap.crane',
            options: [['Нет', null], ['Не установлено', null, 'cards.cap.craneUnknownHint'], ['Да', null]], fallback: 'Не установлено' },
        { key: 'frame', code: 'CapFrame', label: 'cards.cap.frame', multi: true, options: [
                ['Блочные бескаркасные или металлокаркасные холодные', null],
                ['Блочные по железобетонному каркасу, без утепления', null],
                ['Металлокаркасные тёплые', null],
                ['Блочные по железобетонному каркасу, утеплённые', null]
            ] },
        { key: 'floors', code: 'CapFloors', label: 'cards.cap.floors', multi: true, options: [
                ['Отсутствуют', null], ['Простые', null], ['Усиленные для техники или специальные', null]
            ] },
        { key: 'eng', code: 'CapEngineering', label: 'cards.cap.eng', multi: true, options: ENGINEERING },
    ],
};
export const SIGN_CODES = {
    CapArch: 'arch', CapConstr: 'constr', CapPlan: 'plan', CapFinish: 'finish', CapEngineering: 'eng',
    CapFrame: 'frame', CapFloors: 'floors', CapCrane: 'crane',
};
export const MULTI_SIGNS = new Set(['finish', 'eng', 'frame', 'floors']);
Object.values(SIGNS).flat().filter((s) => s.options).forEach((s) => {
    s.values = s.options.map((o) => o[0]);
    registerDictionaryOptions(s.code, s.values);
});
const POCKETS = [[0.33, 4], [0.55, 3], [0.77, 2], [Infinity, 1]];
export const POCKET_BANDS = [[null, 0.33, 4], [0.33, 0.55, 3], [0.55, 0.77, 2], [0.77, 1, 1]];
const pocketOf = (k) => POCKETS.find(([top]) => k < top)[1];
export const minScore = (kind) => {
    const mins = (SIGNS[kind] || []).map((sign) => Math.min(...(sign.height ? sign.height.map((b) => b[1]) : sign.options.map((o) => o[1]))));
    return mins.length && mins.every(Number.isFinite) ? mins.reduce((a, m) => a * m, 1) : null;
};
let K_OTHER = null;
function applyCoefficients() {
    Object.values(SIGNS).flat().forEach((sign) => {
        if (sign.height)
            sign.height = coefficientSteps('BuildingKind', sign.heightOf, 'height');
        else
            sign.options.forEach((o) => { o[1] = coefficient(sign.code, o[0], 'k'); });
    });
    K_OTHER = coefficient('BuildingKind', kindValue('other'), 'k');
}
onCoefficients(applyCoefficients);
export const PROD_GROUP = 'Производственно-складские помещения';
function groupOf(kind) {
    if (kind === 'prod')
        return OI_CATEGORY_GROUPS.find((g) => g.label === PROD_GROUP) || null;
    return OI_CATEGORY_GROUPS.find((g) => g.label !== PROD_GROUP) || null;
}
const CLASS_FALLBACK = ['Первого класса', 'Второго класса', 'Третьего класса', 'Четвертого класса'];
function classLabel(key) {
    if (!key)
        return '';
    if (key === OI_CATEGORY_OTHER.key)
        return dictionaryLabel('OiCategoryOther', OI_CATEGORY_OTHER.label);
    const [gk, n] = String(key).split('-');
    const group = OI_CATEGORY_GROUPS.find((g) => g.key === gk);
    if (!group)
        return '';
    const cls = group.classes[Number(n) - 1] || CLASS_FALLBACK[Number(n) - 1] || '';
    return `${dictionaryLabel('OiCategoryClass', cls)} · ${dictionaryLabel('OiCategoryGroups', group.label)}`;
}
export const kindOf = (t) => t.litKind || '';
export const signsOf = (t) => (t.capSigns = t.capSigns || {});
export const pickedOf = (t, key) => [].concat(signsOf(t)[key] || []).filter(Boolean);
export function heightOf(t) {
    const v = num((t.heights || {}).int);
    return Number.isFinite(v) && v > 0 ? v : null;
}
export function heightBand(sign, h) {
    if (h === null)
        return null;
    const i = sign.height.findIndex(([top]) => h <= top);
    if (i < 0)
        return null;
    const [top, k] = sign.height[i];
    const dec = (v) => String(v).replace('.', ',');
    const from = i ? sign.height[i - 1][0] : null;
    const label = from === null ? translate('cards.cap.hTo', { to: dec(top) })
        : top === Infinity ? translate('cards.cap.hOver', { from: dec(from) })
            : translate('cards.cap.hRange', { from: dec(from), to: dec(top) });
    return [top, k, label];
}
export function signFactor(t, sign) {
    if (sign.height) {
        const band = heightBand(sign, heightOf(t));
        return band ? band[1] : null;
    }
    const picked = pickedOf(t, sign.key);
    const list = picked.length ? picked : (sign.fallback ? [sign.fallback] : []);
    const f = list.map((v) => (sign.options.find((o) => o[0] === v) || [])[1]).filter((x) => typeof x === 'number');
    return f.length ? f.reduce((a, b) => a + b, 0) / f.length : null;
}
const missingLabel = (sign) => translate(sign.height ? 'cards.cap.missHeight' : sign.label).toLowerCase();
export function capClass(t) {
    const kind = kindOf(t);
    if (!kind)
        return { key: '', label: '', missing: [translate('cards.cap.missKind')] };
    if (kind === 'other')
        return { key: OI_CATEGORY_OTHER.key, label: classLabel(OI_CATEGORY_OTHER.key), missing: [] };
    const missing = [];
    let score = 1;
    SIGNS[kind].forEach((sign) => {
        const f = signFactor(t, sign);
        if (f === null)
            missing.push(missingLabel(sign));
        else
            score *= f;
    });
    if (missing.length)
        return { key: '', label: '', missing };
    const group = groupOf(kind);
    const n = pocketOf(score);
    if (!group)
        return { key: '', label: translate('cards.cap.classN', { n }), missing: [], n };
    const key = `${group.key}-${n}`;
    return { key, label: classLabel(key), missing: [], n };
}
export function capBreakdown(t) {
    const kind = kindOf(t);
    if (!kind || kind === 'other')
        return null;
    const factors = SIGNS[kind].map((sign) => {
        const f = signFactor(t, sign);
        let value;
        if (sign.height) {
            const band = heightBand(sign, heightOf(t));
            value = band ? band[2] : '';
        }
        else {
            const picked = pickedOf(t, sign.key).map((v) => dictionaryLabel(sign.code, v));
            value = (picked.length ? picked
                : (sign.fallback ? [`${dictionaryLabel(sign.code, sign.fallback)} (${translate('cards.cap.byDefault')})`] : [])).join(' / ');
            if (picked.length > 1 && f !== null)
                value += ` — ${translate('cards.cap.avgOf', { n: picked.length })}`;
        }
        return { key: sign.key, label: translate(sign.label), value, k: f };
    });
    const ready = factors.every((x) => x.k !== null);
    const k = ready ? factors.reduce((a, x) => a * x.k, 1) : null;
    return { kind, factors, k, n: k === null ? null : pocketOf(k), min: minScore(kind) ?? 0 };
}
export function capScore(t) {
    const kind = kindOf(t);
    if (!kind)
        return { k: null, key: '', kind, n: null };
    if (kind === 'other')
        return { k: K_OTHER, key: OI_CATEGORY_OTHER.key, kind, n: null };
    let score = 1;
    for (const sign of SIGNS[kind]) {
        const f = signFactor(t, sign);
        if (f === null)
            return { k: null, key: '', kind, n: null };
        score *= f;
    }
    return { k: score, key: capClass(t).key, kind, n: pocketOf(score) };
}
export function syncCapClass(oi) {
    if (hasZones(oi)) {
        syncFromZones(oi);
        return capClass(oi);
    }
    const c = capClass(oi);
    if (c.key || !c.n)
        oi.oiCategory = c.key;
    return c;
}
