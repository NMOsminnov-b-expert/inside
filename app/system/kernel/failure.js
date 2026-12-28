import { t as translate } from '../localization/index.js';
import { noticeDialog } from './dialog.js';
import { toast as globalToast } from './toast.js';
import { canReport, openReport } from './bugTrail.js';
export function showFailure(e, { title = translate('cards.actionRejected'), toast = globalToast, denied = null, fallback = '' } = {}) {
    if (e && e.status === 403) {
        const text = e.message || translate('cards.insufficientRights');
        if (denied)
            denied(text);
        toast(text, 'err');
        return;
    }
    if (e && (e.status === 409 || e.status === 400)) {
        noticeDialog({
            title, text: e.message,
            report: canReport() ? () => openReport({ message: e.message, status: e.status }) : null,
        });
        return;
    }
    toast((e && e.message) || fallback || translate('cards.changesSaveError'), 'err');
}
const told = new Set();
export function reportLoadFailure(what, e) {
    if (told.has(what))
        return;
    told.add(what);
    globalToast(translate('cards.resourceLoadError', { value1: what, value2: (e && e.message) || translate('cards.noServerResponse') }), 'warn');
}
