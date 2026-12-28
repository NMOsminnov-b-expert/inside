export const STATUS_LINE = [11, 24, 26, 25, 12, 21, 13, 14, 16, 22, 23, 20];
export const ML_STEP = 24;
export const ML_STEPS = [24, 26, 25];
export const STATUS_FORKS = { 17: 16, 19: 20 };
const beforeInspection = STATUS_LINE.indexOf(13);
export const MECHANISM_LINE = STATUS_LINE.slice(beforeInspection);
const priorSteps = STATUS_LINE.slice(0, beforeInspection);
export const isMechanism = (rec) => rec?.typeId === 'mechanisms' || rec?.typeCode === 'Mechanisms';
export const isPriorStep = (id) => priorSteps.includes(Number(id));
export const beforeMechanismInspection = (rec) => isMechanism(rec) && isPriorStep(rec.statusId);
export function statusMoves(rec) {
    const moves = rec.transitions || [];
    if (!isMechanism(rec) || beforeMechanismInspection(rec))
        return moves;
    return moves.filter((m) => MECHANISM_LINE.includes(m.id) || STATUS_FORKS[m.id]);
}
export function statusLine(statusId, ml, rec) {
    if (isMechanism(rec))
        return MECHANISM_LINE;
    return ml || ML_STEPS.includes(Number(statusId)) ? STATUS_LINE : STATUS_LINE.filter((s) => !ML_STEPS.includes(s));
}
export function registryStageOf(rec) {
    if (rec.movable && !isMechanism(rec))
        return null;
    return stageOf(rec.statusId, !!rec.flags?.ml, rec);
}
export function stageOf(statusId, ml = false, rec = undefined) {
    const id = Number(statusId);
    if (!Number.isFinite(id))
        return null;
    const line = statusLine(id, ml, rec);
    const fork = STATUS_FORKS[id] ? id : null;
    const at = line.indexOf(fork ? STATUS_FORKS[id] : id);
    return at < 0 ? null : { at, of: line.length, fork };
}
