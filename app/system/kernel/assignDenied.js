import { t } from '../localization/index.js';
import { esc } from './dom.js';
import { isCardReadOnly } from './cardReadOnly.js';
import { INSPECTION_ASSIGNED } from './statusConfirm.js';
import { ROLE_BITS, rolesMask, session } from './session.js';
const CARD_ASSIGNED_ELSEWHERE = '2445';
const ATTACH_ROLES = ROLE_BITS.cod | ROLE_BITS.appr | ROLE_BITS.insp;
const RESP = ['cod', 'appr', 'insp'];
const saved = (rec) => !!rec && /^\d+$/.test(String(rec.id));
const tidy = (text) => text.replace(/\.\./g, '.');
function assignedList(rec) {
    return RESP
        .filter((key) => rec?.respIds?.[key])
        .map((key) => t('attach.assigned.who', { role: t(`attach.assigned.role.${key}`), name: rec.resp?.[key] || '—' }))
        .join(', ');
}
function inspectorLate(rec, userId, mask) {
    return (mask & ROLE_BITS.insp) !== 0 && userId != null
        && String(rec?.respIds?.insp) === String(userId)
        && Number(rec?.statusId) !== INSPECTION_ASSIGNED;
}
export function assignDeniedText(rec, { userId = null, mask = 0 } = {}) {
    if (!saved(rec))
        return null;
    if (inspectorLate(rec, userId, mask))
        return t('attach.assigned.inspectorStatus');
    const who = assignedList(rec);
    return who ? tidy(t('attach.assigned.denied', { who })) : t('attach.assigned.nobody');
}
export function showAssignNote(rec, mask = rolesMask()) {
    return saved(rec) && rec.canAttach === false && !isCardReadOnly(rec)
        && (mask & ROLE_BITS.admin) === 0 && (mask & ATTACH_ROLES) !== 0;
}
function assignNoteText(rec, { userId = null, mask = 0 } = {}) {
    if (inspectorLate(rec, userId, mask))
        return t('attach.assigned.inspectorStatus');
    const who = assignedList(rec);
    return who ? tidy(t('attach.assigned.note', { who })) : t('attach.assigned.noteNobody');
}
export function assignNoteHTML(rec) {
    const mask = rolesMask();
    if (!showAssignNote(rec, mask))
        return '';
    const text = assignNoteText(rec, { userId: session.state.userId, mask });
    return `<div class="ro-banner assign-note" role="status" data-assign-note><span class="ro-banner-text">${esc(text)}</span></div>`;
}
let card = null;
export function setAssignCard(rec) {
    card = rec || null;
}
export function explainAssignDenied(failure) {
    if (!failure || String(failure.code) !== CARD_ASSIGNED_ELSEWHERE)
        return null;
    return assignDeniedText(card, { userId: session.state.userId, mask: rolesMask() });
}
