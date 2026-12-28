import { t } from '../localization/index.js';
export const UNDO_MS = 5000;
const SAFETY_MS = 60000;
const pending = new Set();
let listening = false;
function listen() {
    if (listening || typeof window === 'undefined')
        return;
    listening = true;
    window.addEventListener('hashchange', flushPendingDeletes);
    window.addEventListener('pagehide', flushPendingDeletes);
    window.addEventListener('beforeunload', flushPendingDeletes);
}
export function undoableDelete({ toast, message, hide, restore, commit, onFail, delay = UNDO_MS }) {
    hide();
    const job = { settled: false, timer: 0, run: null };
    job.run = async () => {
        if (job.settled)
            return;
        job.settled = true;
        clearTimeout(job.timer);
        pending.delete(job);
        try {
            await commit();
        }
        catch (e) {
            restore();
            if (onFail)
                onFail(e);
        }
    };
    const undo = () => {
        if (job.settled)
            return;
        job.settled = true;
        clearTimeout(job.timer);
        pending.delete(job);
        restore();
    };
    pending.add(job);
    listen();
    const wrap = typeof document !== 'undefined' && document.getElementById('toastWrap');
    if (toast && wrap) {
        job.timer = setTimeout(job.run, SAFETY_MS);
        toast(message, 'removed', { action: { label: t('cards.undo'), run: undo }, onClose: job.run });
    }
    else {
        job.timer = setTimeout(job.run, delay);
        if (toast)
            toast(message, 'removed', { action: { label: t('cards.undo'), run: undo } });
    }
    return { undo, flush: job.run };
}
export function flushPendingDeletes() {
    return Promise.all([...pending].map((job) => job.run()));
}
