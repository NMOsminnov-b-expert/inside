import { num, numOrNull } from '../../kernel/fmt.js';
export const STATE_DRAFT = 30001;
export const STATE_FIXED = 30002;
export const PCT_FIELDS = ['loan_rate', 'loan_share', 'profit', 'functional_wear', 'external_wear', 'physical_manual'];
export const SOURCE_FIELDS = ['area_build', 'area_total', 'area_basement', 'height_over', 'height_under', 'floor_count'];
const IN_FIELDS = [
    'area_build', 'area_total', 'area_basement', 'height_over', 'height_under', 'floor_count',
    'unit_basis_id', 'unit', 'unit_price', 'upvs_table_id', 'elements',
    'physical_manual', 'physical_basis', 'functional_wear', 'functional_basis', 'external_wear', 'external_basis',
    'loan_rate', 'loan_share', 'profit', 'build_years', 'usd_rate', 'eur_rate', 'rub_rate', 'has_income',
    'price_note', 'wear_grade_id',
];
export const MANUAL_WEAR_FROM = 80;
const isNum = (v) => typeof v === 'number' && Number.isFinite(v);
export function roundTo(v, digits) {
    const k = 10 ** digits;
    return Math.round((v + Number.EPSILON) * k) / k;
}
export function inputValue(v, digits = 4) {
    if (!isNum(v))
        return '';
    return String(roundTo(v, digits)).replace('.', ',');
}
const GROUP = /\B(?=(\d{3})+(?!\d))/g;
export function groupedInput(v, digits = 4, fixed = false) {
    if (!isNum(v))
        return '';
    const s = fixed ? roundTo(v, digits).toFixed(digits).replace('.', ',') : inputValue(v, digits);
    const [i, f] = s.split(',');
    return i.replace(GROUP, ' ') + (f != null ? ',' + f : '');
}
export function parseInput(s) {
    const raw = String(s ?? '').trim();
    if (!raw)
        return null;
    return num(raw);
}
export const toPct = (share) => (isNum(share) ? roundTo(share * 100, 6) : null);
export const fromPct = (pct) => (isNum(pct) ? roundTo(pct / 100, 8) : null);
export function volumes(f) {
    const mul = (a, b) => (isNum(a) && isNum(b) ? roundTo(a * b, 4) : null);
    const over = mul(f.area_build, f.height_over);
    const under = mul(f.area_basement, f.height_under);
    const total = over == null && under == null ? null : roundTo((over ?? 0) + (under ?? 0), 4);
    return { over, under, total };
}
export function tableTotals(elements = []) {
    let weight = 0;
    let readiness = 0;
    let wear = 0;
    elements.forEach((e) => {
        const w = isNum(e.weight) ? e.weight : 0;
        weight += w;
        readiness += w * (isNum(e.readiness) ? e.readiness : 0) / 100;
        wear += w * (isNum(e.wear) ? e.wear : 0) / 100;
    });
    return { weight: roundTo(weight, 4), readiness: roundTo(readiness, 4), wear: roundTo(wear, 4) };
}
export const share = (weight, pct) => (isNum(weight) && isNum(pct) ? roundTo(weight * pct / 100, 4) : null);
export function pocketStep(p) {
    const span = num(p.wear_to) - num(p.wear_from);
    if (!span)
        return null;
    return (num(p.repair_to) - num(p.repair_from)) / span;
}
export function toCalcIn(form) {
    const out = {};
    IN_FIELDS.forEach((k) => { out[k] = form[k] ?? null; });
    out.elements = (form.elements || []).map((e) => ({ name: e.name, weight: e.weight, readiness: e.readiness ?? 100, wear: e.wear ?? 0 }));
    out.has_income = !!form.has_income;
    return out;
}
export function formOf(view) {
    const f = {};
    IN_FIELDS.forEach((k) => { f[k] = view[k] ?? null; });
    f.elements = (view.elements || []).map((e) => ({ ...e }));
    f.has_income = !!view.has_income;
    return f;
}
export function elementsFromTable(table, previous = []) {
    const wearBy = new Map(previous.map((e) => [String(e.name).trim().toLowerCase(), e.wear]));
    return [...(table.elements || [])]
        .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        .map((e) => ({ name: e.name, weight: e.weight, readiness: 100, wear: wearBy.get(String(e.name).trim().toLowerCase()) ?? 0 }));
}
export function differs(a, b) {
    if (a == null && b == null)
        return false;
    if (a == null || b == null)
        return true;
    return Math.abs(Number(a) - Number(b)) > 1e-9;
}
export function inGrade(grade, pct) {
    if (!grade || !isNum(pct))
        return false;
    const from = Number(grade.wear_from);
    return pct <= Number(grade.wear_to) && (from > 0 ? pct > from - 1 : pct >= 0);
}
export const sameDay = (iso) => String(iso || '').slice(0, 10);
export function excelRound(v, digits) {
    if (digits >= 0)
        return roundTo(v, digits);
    const step = 10 ** -digits;
    return Math.sign(v) * Math.round(Math.abs(v) / step) * step;
}
export function loanCost(ready, loanRate, loanShare, buildYears) {
    if (!(loanShare > 0) || !(buildYears > 0))
        return 0;
    const months = 12 * buildYears, rate = loanShare / 12, principal = ready * loanRate;
    const payment = principal * rate / (1 - (1 + rate) ** -months);
    return excelRound(payment * months - principal, -2);
}
export function findPocket(pockets, wearTotal) {
    if (!isNum(wearTotal) || wearTotal > MANUAL_WEAR_FROM)
        return null;
    const ordered = [...pockets].sort((a, b) => a.pocket - b.pocket);
    for (let k = 0; k < ordered.length; k++) {
        const upper = k + 1 < ordered.length ? (num(ordered[k].wear_to) + num(ordered[k + 1].wear_from)) / 2 : num(ordered[k].wear_to);
        if (wearTotal <= upper)
            return ordered[k];
    }
    return null;
}
export function physicalWear(pocket, wearTotal) {
    const step = pocketStep(pocket);
    if (step == null)
        return null;
    return roundTo(((wearTotal - num(pocket.wear_from)) * step + num(pocket.repair_from)) / 100, 3);
}
export function previewCalc(sample, over = {}, pockets = null, digits = -2) {
    const x = { ...sample, ...over };
    const ready = num(x.ready_cost) || 0;
    const noInvestment = !x.has_income || num(x.external_wear) > 0;
    const loan = noInvestment ? 0 : loanCost(ready, num(x.loan_rate) || 0, num(x.loan_share) || 0, num(x.build_years) || 0);
    const profit = noInvestment ? 0 : ready * (num(x.profit) || 0) * (num(x.build_years) || 0);
    const replacement = excelRound(ready + loan + profit, digits);
    const wearTotal = numOrNull(x.wear_total), manual = numOrNull(x.physical_manual);
    const pocket = findPocket(pockets || x.wear_scale || [], wearTotal);
    const physical = manual != null ? manual : (pocket ? physicalWear(pocket, wearTotal) : null);
    if (physical == null)
        return { loan, profit, replacement, physical: null, pocket: pocket?.pocket ?? null, residual: null, usd: null };
    const fw = num(x.functional_wear) || 0, ew = num(x.external_wear) || 0;
    const totalWear = excelRound((1 - (1 - physical) * (1 - fw) * (1 - ew)) * replacement, digits);
    const residual = replacement - totalWear;
    const usd = num(x.usd_rate) > 0 ? excelRound(residual / num(x.usd_rate), -2) : null;
    return { loan, profit, replacement, physical, pocket: pocket?.pocket ?? null, residual, usd };
}
export function roundingOf(sample) {
    const stored = num(sample.residual_cost);
    if (!isNum(stored))
        return null;
    if (Math.abs((previewCalc(sample, {}, null, -2).residual ?? NaN) - stored) <= 1)
        return -2;
    if (Math.abs((previewCalc(sample, {}, null, -3).residual ?? NaN) - stored) <= 1)
        return -3;
    return null;
}
