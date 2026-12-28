import { t as translate } from '../../../localization/index.js';
import { num } from '../../../kernel/fmt.js';
import { OI_CATEGORY_OTHER } from '../data/dictionaries.js';
import { zonesOf, hasZones, areaOf as zoneArea } from '../oi/building/zones.js';
export const THRESHOLD = 100 / 3 - 5;
const KINDS = [
    { key: 'civil', code: 'Civil', label: 'cards.ty.civil', part: 'cards.ty.partCivil' },
    { key: 'prod', code: 'Production', label: 'cards.ty.prod', part: 'cards.ty.partProd' },
    { key: 'other', code: 'Other', label: 'cards.ty.other', part: 'cards.ty.partOther' },
];
const PROD_GROUP = 'Производственно-складские помещения';
export function kindOfOi(oi, groups) {
    if (oi.litKind)
        return oi.litKind;
    const cat = oi.oiCategory || '';
    if (!cat)
        return '';
    if (cat === OI_CATEGORY_OTHER.key)
        return 'other';
    const group = groups.find((g) => g.key === cat.split('-')[0]);
    if (!group)
        return '';
    return group.label === PROD_GROUP ? 'prod' : 'civil';
}
const areaOf = (v) => {
    const n = num(v);
    return Number.isFinite(n) && n > 0 ? n : 0;
};
export function rowsOf(rec, groups) {
    return (rec.oi || [])
        .filter((o) => o.card === 'building' && !o.residential)
        .flatMap((o) => (hasZones(o)
        ? zonesOf(o).map((z) => ({ kind: z.litKind || '', area: zoneArea(z) }))
        : [{ kind: kindOfOi(o, groups), area: areaOf((o.areas || {}).build) }]));
}
function codeOf(counted) {
    if (!counted.length)
        return 'Undefined';
    if (counted.length === 3)
        return 'Mixed';
    return counted.map((k) => k.code).join('');
}
export function labelOfCode(code) {
    if (!code || code === 'Undefined')
        return '';
    if (code === 'Mixed')
        return translate('cards.ty.mixed');
    return (code.match(/Civil|Production|Other/g) || [])
        .map((c, i) => {
        const text = translate(KINDS.find((k) => k.code === c).label);
        return i ? text.toLowerCase() : text;
    })
        .join(', ');
}
export function shownOfCode(code) {
    return labelOfCode(code) || translate('cards.ty.undefined');
}
export function typologyOf(rows) {
    const byKind = { civil: 0, prod: 0, other: 0 };
    let untyped = 0;
    rows.forEach((r) => {
        if (!r.kind) {
            untyped += 1;
            return;
        }
        byKind[r.kind] += r.area;
    });
    const total = byKind.civil + byKind.prod + byKind.other;
    const parts = KINDS.map((k) => {
        const share = total ? (byKind[k.key] / total) * 100 : 0;
        return { ...k, area: byKind[k.key], share, counted: byKind[k.key] > 0 && share >= THRESHOLD };
    });
    const code = codeOf(parts.filter((p) => p.counted));
    const label = labelOfCode(code);
    return { parts, total, untyped, code, label, shown: label || translate('cards.ty.undefined') };
}
export const pct = (v) => `${v.toFixed(1).replace('.', ',')} %`;
export function typologyTip(t) {
    if (!t.total)
        return translate('cards.ty.tipNone');
    return [
        ...t.parts.map((p) => `${translate(p.part)}: ${pct(p.share)}${p.counted ? '' : ` — ${translate('cards.ty.below')}`}`),
        t.untyped ? translate('cards.ty.untyped', { n: t.untyped }) : '',
        translate('cards.ty.rule'),
    ].filter(Boolean).join('\n');
}
