import { t } from '../localization/index.js';
import { esc } from './dom.js';
export const ARCHIVED_STATUS = 19;
export function isCardReadOnly(rec) {
    return !!rec && Number(rec.statusId) === ARCHIVED_STATUS;
}
export function canWriteNotes(rec) {
    return !isCardReadOnly(rec) && rec?.canWriteNotes !== false;
}
export function markCardAccess(body, rec, editable) {
    if (!body)
        return;
    if (editable)
        delete body.dataset.ro;
    else
        body.dataset.ro = '1';
    if (isCardReadOnly(rec))
        body.dataset.archived = '1';
    else
        delete body.dataset.archived;
}
export function archivedOnScreen() {
    return typeof document !== 'undefined' && !!document.body && document.body.hasAttribute('data-archived');
}
export function archivedBannerHTML(rec) {
    if (!isCardReadOnly(rec))
        return '';
    return `<div class="ro-banner" role="status" data-archived-banner>
    <span class="ro-banner-h">${esc(t('cards.archivedReadOnly'))}</span>
    <span class="ro-banner-text">${esc(t('cards.archivedReadOnlyHint'))}</span>
  </div>`;
}
export function archivedFormHTML() {
    return `<div class="card card-pad" data-archived-form>
    <b>${esc(t('cards.archivedEditBlocked'))}</b>
    <div class="muted" style="margin-top:6px">${esc(t('cards.archivedReadOnlyHint'))}</div>
    <button class="btn btn-primary btn-sm" data-back style="margin-top:10px">${esc(t('cards.backToCard'))}</button>
  </div>`;
}
