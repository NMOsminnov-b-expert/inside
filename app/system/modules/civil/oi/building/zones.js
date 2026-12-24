import { num, fmt, fmtNum, plural } from '../../../../kernel/fmt.js';
import { t as translate } from '../../../../localization/index.js';
import { capClass, capScore, kindOf, kindLabel, MULTI_SIGNS } from './capClass.js';
export const zonesOf = (oi) => (Array.isArray(oi.zones) ? oi.zones : []);
export const hasZones = (oi) => zonesOf(oi).length > 1;
let seq = 0;
const uid = () => `z${Date.now().toString(36)}${(seq += 1).toString(36)}`;
const clone = (v) => JSON.parse(JSON.stringify(v || {}));
const litHeight = (oi) => ((oi.heights || {}).int || '');
const numField = (v) => {
    const n = Number(v);
    if (v == null || v === '' || !Number.isFinite(n))
        return '';
    return Number.isInteger(n) ? String(n) : fmt(n);
};
const numOut = (v) => {
    const s = String(v ?? '').trim();
    return s ? num(s) : null;
};
export function parseZones(raw) {
    let list = [];
    try {
        const v = JSON.parse(raw || '[]');
        if (Array.isArray(v))
            list = v;
    }
    catch {
        list = [];
    }
    return list.filter((z) => z && typeof z === 'object').map((z) => ({
        id: uid(),
        name: z.name || '',
        litKind: z.kind || '',
        purposeFact: z.purpose || '',
        capSigns: Object.fromEntries(Object.entries(z.signs || {})
            .map(([k, v]) => [k, MULTI_SIGNS.has(k) ? [].concat(v || []) : (Array.isArray(v) ? v[0] || '' : v || '')])),
        heights: { int: numField(z.height) },
        area: numField(z.area),
        condition: z.condition || '',
    }));
}
export function zonesRaw(oi) {
    if (!hasZones(oi))
        return '';
    return JSON.stringify(zonesOf(oi).map((z) => {
        const signs = Object.fromEntries(Object.entries(z.capSigns || {})
            .filter(([, v]) => (Array.isArray(v) ? v.length : v)));
        return {
            name: (z.name || '').trim(), kind: z.litKind || '', purpose: z.purposeFact || '', signs,
            area: numOut(z.area), height: numOut((z.heights || {}).int), condition: z.condition || '',
        };
    }));
}
export function splitIntoZones(oi) {
    if (hasZones(oi))
        return;
    oi.zones = [
        { id: uid(), name: '', litKind: oi.litKind || '', purposeFact: oi.purposeFact || '',
            capSigns: clone(oi.capSigns), heights: { int: litHeight(oi) }, area: (oi.areas || {}).build || '',
            condition: oi.conditionTotal || '' },
        newZone(oi),
    ];
    syncFromZones(oi);
}
function newZone(oi) {
    return { id: uid(), name: '', litKind: '', purposeFact: '', capSigns: {}, heights: { int: litHeight(oi) }, area: '',
        condition: oi.conditionTotal || '' };
}
export function addZone(oi) {
    oi.zones = zonesOf(oi).concat(newZone(oi));
}
export function removeZone(oi, id) {
    oi.zones = zonesOf(oi).filter((z) => z.id !== id);
    if (oi.zones.length === 1) {
        const [z] = oi.zones;
        oi.litKind = z.litKind;
        oi.purposeFact = z.purposeFact;
        oi.capSigns = clone(z.capSigns);
        oi.zones = [];
        oi.oiCategory = capClass(oi).key;
        return;
    }
    syncFromZones(oi);
}
export const zoneById = (oi, id) => zonesOf(oi).find((z) => z.id === id) || null;
export function targetOf(oi, el) {
    const box = el && el.closest && el.closest('[data-zone]');
    return (box && zoneById(oi, box.dataset.zone)) || oi;
}
export const areaOf = (z) => {
    const v = num(z.area);
    return Number.isFinite(v) && v > 0 ? v : 0;
};
function mainZone(oi) {
    return zonesOf(oi).reduce((a, z) => (areaOf(z) > areaOf(a) ? z : a), zonesOf(oi)[0]);
}
export function syncFromZones(oi) {
    if (!hasZones(oi))
        return;
    const m = mainZone(oi);
    oi.litKind = m.litKind;
    oi.purposeFact = m.purposeFact;
    oi.oiCategory = capClass(m).key;
}
function classShort(z) {
    const c = capScore(z);
    if (c.kind === 'other')
        return kindLabel('other');
    if (c.k === null)
        return '';
    return `${kindLabel(c.kind)}, ${translate('cards.cap.classN', { n: c.n })}`;
}
export const zoneTitle = (z, i) => (z.name && z.name.trim()) || translate('cards.cap.zoneN', { n: i + 1 });
export function classDistribution(oi) {
    const groups = new Map();
    const missing = [];
    zonesOf(oi).forEach((z, i) => {
        const label = classShort(z);
        if (!label) {
            missing.push({ id: z.id, name: zoneTitle(z, i), area: areaOf(z), missing: capClass(z).missing });
            return;
        }
        groups.set(label, (groups.get(label) || 0) + areaOf(z));
    });
    return { groups: Array.from(groups, ([label, area]) => ({ label, area })), missing };
}
export function unclassText(missing) {
    const n = missing.length;
    const area = missing.reduce((a, m) => a + m.area, 0);
    const word = plural(n, translate('cards.cap.zone1'), translate('cards.cap.zone2'), translate('cards.cap.zone5'));
    return translate('cards.cap.unclass', { n, word }) + (area ? `, ${fmtNum(area)} м²` : '');
}
function distributionText(oi) {
    const { groups, missing } = classDistribution(oi);
    const parts = groups.map((g) => `${g.label} — ${fmtNum(g.area)} м²`);
    if (missing.length)
        parts.push(unclassText(missing));
    return parts.join(' · ') || '—';
}
export function typesText(oi) {
    const kinds = Array.from(new Set(zonesOf(oi).map((z) => z.litKind).filter(Boolean)));
    const labels = kinds.map(kindLabel).filter(Boolean);
    return translate('cards.cap.typesLine', { types: labels.join(', ') || translate('cards.cap.kindNone'), n: zonesOf(oi).length });
}
export function zoneClassInfo(z) {
    const c = capScore(z);
    if (c.kind === 'other')
        return { text: kindLabel('other'), title: '', ok: true };
    if (c.k !== null)
        return { text: translate('cards.cap.classN', { n: c.n }), title: capClass(z).label, ok: true };
    const miss = capClass(z).missing;
    return { text: translate('cards.cap.classUndefined'), title: miss.length ? translate('cards.cap.missing', { list: miss.join(', ') }) : '', ok: false };
}
export function missingText(t) {
    if (!kindOf(t))
        return '';
    const c = capClass(t);
    if (c.key || c.n)
        return '';
    return c.missing.length ? translate('cards.cap.missingForClass', { list: c.missing.join(', ') }) : '';
}
export function zonesSum(oi) {
    const total = num((oi.areas || {}).build);
    const sum = zonesOf(oi).reduce((a, z) => a + areaOf(z), 0);
    const diff = Math.round((sum - (Number.isFinite(total) ? total : 0)) * 100) / 100;
    return { total: Number.isFinite(total) ? total : 0, sum, diff, ok: Math.abs(diff) < 0.01 };
}
export function diffText(diff) {
    if (Math.abs(diff) < 0.01)
        return translate('cards.cap.sumOk');
    return translate(diff < 0 ? 'cards.cap.sumShort' : 'cards.cap.sumOver', { v: fmtNum(Math.abs(diff)) });
}
export const hasKind = (oi, kind) => kindOf(oi) === kind || zonesOf(oi).some((z) => z.litKind === kind);
export function zonesAvgK(oi) {
    let a = 0;
    let ak = 0;
    let skipped = 0;
    zonesOf(oi).forEach((z) => {
        const { k } = capScore(z);
        const s = areaOf(z);
        if (k === null || !s) {
            skipped += 1;
            return;
        }
        a += s;
        ak += s * k;
    });
    return { k: a ? ak / a : null, skipped, area: a, areaK: ak };
}
export const k2 = (v) => v.toFixed(2).replace('.', ',');
export function classLine(oi) {
    if (hasZones(oi)) {
        const a = zonesAvgK(oi);
        return distributionText(oi) + (a.k === null ? '' : ` · ${translate('cards.cap.kAvg', { k: k2(a.k) })}`);
    }
    const c = capClass(oi);
    if (!c.label)
        return c.missing.length ? translate('cards.cap.missing', { list: c.missing.join(', ') }) : '—';
    const { k } = capScore(oi);
    return k === null || kindOf(oi) === 'other' ? c.label : `${c.label} · К ${k2(k)}`;
}
