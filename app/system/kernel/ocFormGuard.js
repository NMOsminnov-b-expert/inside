import { t } from '../localization/index.js';
import { setLeaveGuard, holdUnload } from './leaveGuard.js';
import { choiceDialog } from './dialog.js';
export function guardOcForm(ctx, { anchor, dirty, save, discard }) {
    ctx.ui.ocFormGuard?.();
    let released = false;
    const live = () => !released && !!anchor && anchor.isConnected;
    const holding = () => {
        if (!live()) {
            if (!released)
                queueMicrotask(release);
            return false;
        }
        return !!dirty();
    };
    const offLeave = setLeaveGuard({
        dirty: holding,
        ask: async () => {
            const pick = await askLeave();
            if (pick === 'save')
                return !!(await save());
            return pick === 'drop';
        },
        discard: () => discard?.(),
    });
    const offUnload = holdUnload(holding);
    const unsaved = { dirty: holding, save, discard };
    ctx.ui.unsaved = unsaved;
    function release() {
        if (released)
            return;
        released = true;
        offLeave();
        offUnload();
        if (ctx.ui.ocFormGuard === release)
            ctx.ui.ocFormGuard = null;
        if (ctx.ui.unsaved === unsaved)
            ctx.ui.unsaved = null;
    }
    ctx.ui.ocFormGuard = release;
    return release;
}
function askLeave() {
    return choiceDialog({
        title: t('cards.unsavedTitle'),
        text: t('cards.unsavedText'),
        stayLabel: t('cards.unsavedStay'),
        choices: [
            { key: 'drop', label: t('cards.unsavedDrop'), danger: true },
            { key: 'save', label: t('cards.save'), primary: true },
        ],
    });
}
export async function settleBeforeMove(ctx) {
    const u = ctx.ui.unsaved;
    if (!u || !u.dirty())
        return true;
    const pick = await choiceDialog({
        title: t('cards.unsavedTitle'),
        text: t('cards.unsavedMoveText'),
        stayLabel: t('cards.cancel'),
        choices: [
            { key: 'drop', label: t('cards.unsavedMoveDrop'), danger: true },
            { key: 'save', label: t('cards.unsavedMoveSave'), primary: true },
        ],
    });
    if (pick === 'save')
        return !!(await u.save());
    if (pick === 'drop') {
        u.discard?.();
        return true;
    }
    return false;
}
