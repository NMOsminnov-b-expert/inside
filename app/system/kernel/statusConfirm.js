import { t } from '../localization/index.js';
const EXCLUDED = 17;
const ARCHIVED = 19;
export const INSPECTION_ASSIGNED = 21;
const INSPECTED = 13;
export function transitionQuestion(rec, move) {
    if (!move)
        return null;
    const id = Number(move.id);
    if (id === ARCHIVED) {
        return { title: t('cards.statusConfirmPrompt', { value1: move.name }), text: t('cards.irreversibleStatus'),
            okLabel: t('cards.transitionVerb'), danger: true };
    }
    if (id === EXCLUDED) {
        return { title: t('cards.statusConfirmPrompt', { value1: move.name }), text: t('cards.excludedStatus'),
            okLabel: t('cards.transitionVerb'), danger: true };
    }
    if (id === INSPECTED && Number(rec?.statusId) === INSPECTION_ASSIGNED) {
        return { title: t('insp.finishConfirm'), text: t('insp.finishConfirmText'), okLabel: t('insp.finish') };
    }
    return null;
}
export async function confirmTransition(ctx, rec, move) {
    const question = transitionQuestion(rec, move);
    return question ? !!(await ctx.host.confirm(question)) : true;
}
