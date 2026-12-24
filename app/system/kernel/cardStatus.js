import { __css } from '../env.js';
import { t } from '../localization/index.js';
await __css(new URL('./cardStatus.css', import.meta.url).href);
import { apiPost } from './api.js';
import { settleBeforeMove } from './ocFormGuard.js';
import { esc } from './dom.js';
import { chipHTML } from './chip.js';
import { openModal, promptDialog } from './dialog.js';
import { go, MENU_HREF } from './router.js';
import { isAdmin, isInspectorOnly } from './session.js';
import { lifecycleScaleHTML, lifecycleOpen } from './lifecycleBar.js';
export const SHOW_CARD_FLAGS = false;
export const ITEM_STATUS = { CREATED: 31001, FILLED: 31002, INSPECTED: 31003, VALUED: 31004, EXCLUDED: 31005 };
const LEGAL_CHECK = { NONE: 32001, PENDING: 32002, PASSED: 32003 };
const refName = (r) => (r && (r.name || r.label)) || '';
const refId = (r) => (r && r.id != null ? Number(r.id) : null);
function moveOf(m) {
    return {
        id: refId(m.to), name: refName(m.to),
        reasonRequired: !!m.reason_required,
        roleAllowed: m.role_allowed !== false,
        allowed: !!m.allowed,
        blockers: m.blockers || [],
    };
}
export function readCardStatus(card) {
    const f = card.status_flags || {};
    return {
        statusFlags: {
            unverified: !!f.unverified,
            discrepancy: !!f.discrepancy,
            legalCheck: f.legal_check ? { id: refId(f.legal_check), name: refName(f.legal_check) } : null,
            reportFormed: !!f.report_formed,
        },
        flagActions: (card.flag_actions || []).map((a) => ({ flag: a.flag, value: a.value })),
        inspectionDue: card.inspection_due ? String(card.inspection_due).slice(0, 10) : '',
        edit: Array.isArray(card.edit) ? card.edit.slice() : null,
        canCreateItem: card.can_create_item !== false,
        canDelete: card.can_delete !== false,
    };
}
export function readItemStatus(item) {
    return {
        processStatus: refName(item.process_status),
        processStatusId: refId(item.process_status),
        exclusionReason: item.exclusion_reason || '',
        itemTransitions: (item.item_transitions || []).map(moveOf).filter((m) => m.id != null),
        edit: Array.isArray(item.edit) ? item.edit.slice() : null,
        canDelete: item.can_delete !== false,
    };
}
export const itemsRequired = (m) => !!(m && (m.items_required || m.itemsRequired));
const ITEM_TONE = { 31001: 'amber', 31002: 'teal', 31003: 'blue', 31004: 'violet', 31005: 'slate' };
export function itemStatusChipHTML(oi) {
    if (!oi || !oi.processStatus)
        return '';
    const title = oi.processStatusId === ITEM_STATUS.EXCLUDED && oi.exclusionReason
        ? `${oi.processStatus}: ${oi.exclusionReason}` : oi.processStatus;
    return chipHTML(oi.processStatus, { tone: ITEM_TONE[oi.processStatusId] || 'slate', dot: true, title });
}
const CERT_STEPS = [24, 26, 25];
const certCounted = (oi) => oi.processStatusId !== ITEM_STATUS.EXCLUDED;
const certByHand = (oi) => oi.card !== 'land';
export function oiCertifyMarkHTML(rec, oi) {
    if (!rec || !CERT_STEPS.includes(rec.statusId) || !certCounted(oi))
        return '';
    const on = !!oi.certifiedAt;
    const title = `${t(on ? 'cards.oiCert.yes' : 'cards.oiCert.no')} — ${t(on ? 'cards.oiCert.undo' : 'cards.oiCert.do')}`;
    if (isInspectorOnly() || !certByHand(oi))
        return `<span class="oi-cert-mark${on ? ' on' : ''}" title="${esc(t(on ? 'cards.oiCert.yes' : 'cards.oiCert.no'))}">✓</span>`;
    return `<button type="button" class="oi-cert-mark${on ? ' on' : ''}" title="${esc(title)}" aria-label="${esc(title)}"
    data-oi-certify="${esc(oi.id)}|${on ? 'false' : 'true'}">✓</button>`;
}
export function oiCertifyHTML(rec, oi) {
    if (!rec || !CERT_STEPS.includes(rec.statusId) || !certCounted(oi))
        return '';
    const on = !!oi.certifiedAt;
    const chip = chipHTML(t(on ? 'cards.oiCert.yes' : 'cards.oiCert.no'), { tone: on ? 'green' : 'slate', dot: true });
    const btn = isInspectorOnly() || (!on && !certByHand(oi)) ? '' : `<button type="button" class="btn ${on ? 'btn-ghost' : 'btn-primary'} btn-sm oi-cert-btn"
    data-oi-certify="${esc(oi.id)}|${on ? 'false' : 'true'}">${t(on ? 'cards.oiCert.undo' : 'cards.oiCert.do')}</button>`;
    return `<span class="oi-cert">${chip}${btn}</span>`;
}
export function oiCertProgressHTML(rec) {
    if (!rec || !CERT_STEPS.includes(rec.statusId))
        return '';
    const list = (rec.oi || []).filter(certCounted);
    if (!list.length)
        return '';
    const n = list.filter((o) => o.certifiedAt).length;
    const pct = Math.round((n / list.length) * 100);
    const text = t('cards.oiCert.progress', { n, total: list.length });
    return `<span class="oi-cert-prog">${esc(text)}<span class="oi-cert-bar" aria-hidden="true"><span style="width:${pct}%"></span></span></span>`;
}
export function exclusionReasonHTML(oi) {
    if (!oi || oi.processStatusId !== ITEM_STATUS.EXCLUDED || !oi.exclusionReason)
        return '';
    return `<span class="ctx-chip st-exclusion" title="${esc(t('status.exclusionReason'))}">${esc(t('status.exclusionReason'))}: ${esc(oi.exclusionReason)}</span>`;
}
const blockersTitle = (m) => (m.blockers.length ? m.blockers.join('\n') : t('status.notAllowed'));
const ITEM_LC_TONE = { 31001: 'slate', 31002: 'blue', 31003: 'amber', 31004: 'green', 31005: 'rose' };
const ITEM_OPEN_KEY = 'inside.lifecycle.item.open';
const CERT_STEP = 'cert';
const certOn = (oi, rec) => !!rec && CERT_STEPS.includes(rec.statusId) && certCounted(oi);
function itemModel(oi, rec = null) {
    const cert = certOn(oi, rec);
    const current = cert && oi.certifiedAt && oi.processStatusId === ITEM_STATUS.CREATED ? CERT_STEP : oi.processStatusId;
    const moves = [...(oi.itemTransitions || [])];
    if (cert && !oi.certifiedAt && !isInspectorOnly() && certByHand(oi))
        moves.push({ id: CERT_STEP, name: t('cards.oiCert.item'), roleAllowed: true, allowed: true, blockers: [] });
    return {
        line: [
            { id: ITEM_STATUS.CREATED, label: t('status.item.created') },
            ...(cert ? [{ id: CERT_STEP, label: t('cards.oiCert.item') }] : []),
            { id: ITEM_STATUS.FILLED, label: t('status.item.filled') },
            { id: ITEM_STATUS.INSPECTED, label: t('status.item.inspected') },
            { id: ITEM_STATUS.VALUED, label: t('status.item.valued') },
        ],
        forks: [{ id: ITEM_STATUS.EXCLUDED, after: ITEM_STATUS.INSPECTED, tone: 'danger', label: t('status.item.excluded') }],
        current,
        transitions: moves,
        attr: (id) => (id === CERT_STEP ? `data-oi-certify="${esc(oi.id)}|true"` : `data-item-move="${esc(oi.id)}|${esc(id)}"`),
        tone: ITEM_LC_TONE[oi.processStatusId] || 'slate',
        key: `lcItem${String(oi.id).replace(/\W/g, '')}`,
        openKey: ITEM_OPEN_KEY,
        caption: oi.card === 'land' ? t('cards.phone.wherePlot') : oi.letter ? `${t('cards.letter')} ${oi.letter}` : t('status.item.caption'),
    };
}
export function itemLifecycleHTML(oi, rec = null) {
    if (!oi || !oi.processStatusId)
        return '';
    return `<div class="card-nav plate-row plate-row-end st-item-lc">${lifecycleScaleHTML(null, lifecycleOpen(ITEM_OPEN_KEY), itemModel(oi, rec))}</div>`;
}
export function placeItemLifecycle(root, wrap) {
    const lc = wrap && wrap.querySelector('.st-item-lc');
    const plate = lc?.previousElementSibling;
    if (!plate)
        return;
    const fit = () => lc.style.setProperty('--item-plate-h', `${plate.offsetHeight}px`);
    fit();
    if (typeof ResizeObserver === 'function')
        new ResizeObserver(fit).observe(plate);
}
export function itemTransitionPlan(oi) {
    const line = [ITEM_STATUS.CREATED, ITEM_STATUS.FILLED, ITEM_STATUS.INSPECTED, ITEM_STATUS.VALUED];
    const at = line.indexOf(oi.processStatusId);
    const moves = (oi.itemTransitions || []).filter((m) => m.roleAllowed);
    const primary = moves.find((m) => m.allowed && line.indexOf(m.id) > at) || null;
    return { primary, others: moves.filter((m) => m !== primary) };
}
export const itemMoveBlockers = (m) => blockersTitle(m);
const FLAG_LABEL = {
    unverified: () => t('status.flagUnverified'),
    discrepancy: () => t('status.flagDiscrepancy'),
    report_formed: () => t('status.flagReportFormed'),
};
export function cardFlagsHTML(rec) {
    const f = rec && rec.statusFlags;
    if (!SHOW_CARD_FLAGS || !f)
        return '';
    const chips = [];
    const chip = (label, tone, hint) => chipHTML(label, { tone, dot: true, title: `${label}. ${hint}` });
    if (f.unverified)
        chips.push(chip(FLAG_LABEL.unverified(), 'amber', t('status.flagUnverifiedHint')));
    if (f.discrepancy)
        chips.push(chip(FLAG_LABEL.discrepancy(), 'rose', t('status.flagDiscrepancyHint')));
    if (f.legalCheck && f.legalCheck.id === LEGAL_CHECK.PENDING) {
        chips.push(chip(t('status.flagLegal', { value: f.legalCheck.name }), 'violet', t('status.flagLegalPendingHint')));
    }
    if (f.legalCheck && f.legalCheck.id === LEGAL_CHECK.PASSED) {
        chips.push(chip(t('status.flagLegal', { value: f.legalCheck.name }), 'green', t('status.flagLegalPassedHint')));
    }
    if (f.reportFormed)
        chips.push(chip(FLAG_LABEL.report_formed(), 'green', t('status.flagReportHint')));
    return chips.length ? `<span class="st-flags">${chips.join('')}</span>` : '';
}
export function cardFlagMenuHTML(rec) {
    const acts = (SHOW_CARD_FLAGS && rec && rec.flagActions) || [];
    if (!acts.length)
        return '';
    return `<div class="dd" id="ddFlags">
    <button class="btn btn-ghost" data-dd-toggle>${esc(t('status.flagsMenu'))}</button>
    <div class="dd-menu">${acts.map((a) => `<button type="button" data-card-flag="${esc(a.flag)}|${esc(String(a.value))}">${esc(flagActionLabel(a))}</button>`).join('')}</div>
  </div>`;
}
export function flagSheetActions(rec) {
    return ((SHOW_CARD_FLAGS && rec && rec.flagActions) || []).map((a) => ({ key: `flag:${a.flag}|${a.value}`, label: flagActionLabel(a) }));
}
function flagActionLabel(a) {
    const on = a.value === true || a.value === 'true';
    if (a.flag === 'legal_check') {
        const v = Number(a.value);
        if (v === LEGAL_CHECK.PENDING)
            return t('status.legalOpen');
        if (v === LEGAL_CHECK.PASSED)
            return t('status.legalPassed');
        return t('status.legalNone');
    }
    const label = FLAG_LABEL[a.flag] ? FLAG_LABEL[a.flag]() : a.flag;
    return on ? (a.flag === 'report_formed' ? t('status.markReport') : t('status.setFlag', { value: label }))
        : t('status.clearFlag', { value: label });
}
const GROUP_FIELDS = {
    refine: ['[data-land-area="fact"]', '#fLat', '#fLon', '[data-land-lat]', '[data-land-lon]', '[data-gps]', '[data-area="tp"]', '[data-height="ext"]',
        '[data-struct-field]', '[data-struct-opt]', '[data-struct-strength]', '[data-struct-other]', '[data-structure-kind]', '[data-structure-kind-other]'],
    inspection: ['[data-dis]', '[data-dis-comment]', '[data-area="fact"]',
        '[data-condition="conditionInner"]', '[data-condition="conditionOuter"]', '[data-areas-note]', '[data-wear]'],
    appraiser: ['[data-catclass]', '[data-condition="conditionTotal"]', '[data-oi-category]', '[data-aux-valuation]',
        '[data-aux-class]', '[data-aux-condition]'],
    management: ['[data-resp]', '[data-inspection-due]'],
};
const FIELDS = 'input:not([type="hidden"]):not([type="file"]), select, textarea';
function groupOf(el) {
    for (const [group, sels] of Object.entries(GROUP_FIELDS)) {
        if (sels.some((s) => el.matches(s)))
            return group;
    }
    return 'docs';
}
export function applyEditGroups(root, edit) {
    if (!root || !Array.isArray(edit))
        return;
    const open = new Set(edit);
    if (isInspectorOnly() && open.size && typeof document !== 'undefined')
        delete document.body.dataset.ro;
    root.querySelectorAll(FIELDS).forEach((el) => {
        if (el.closest('.note-row, .drawer-inner, .hist-view, .reg-facets, [data-no-edit-groups], .modal-back, .viewer'))
            return;
        if (el.matches('[data-note-edit], [type="search"], [data-hist-text]'))
            return;
        const group = groupOf(el);
        if (open.has(group) || el.disabled)
            return;
        el.disabled = true;
        el.dataset.editLocked = group;
        el.title = t('status.lockedField', { value: t('status.group.' + group) });
    });
}
export function returnItemsDialog(rec, move) {
    const items = (rec.oi || []).filter((o) => o.processStatusId === ITEM_STATUS.INSPECTED);
    return new Promise((resolve) => {
        openModal(`<div class="modal-head">${esc(t('status.returnTitle', { value: move.name }))}</div>
      <div class="modal-body">
        <div class="field"><label>${esc(t('cards.whatCorrect'))}<span class="req">*</span></label>
          <textarea class="textarea" data-st-reason rows="3" maxlength="2000"></textarea></div>
        <div class="field"><span class="lbl">${esc(t('status.returnItems'))}</span>
          ${items.length ? items.map((o) => `<label class="st-return-item"><input type="checkbox" data-st-item="${esc(o.id)}">
            ${esc([o.letter && `${t('cards.letter')} ${o.letter}`, o.name].filter(Boolean).join(' · '))}</label>`).join('')
            : `<span class="muted">${esc(t('status.returnNoItems'))}</span>`}
        </div>
        <div class="modal-err" data-st-err hidden></div>
      </div>
      <div class="modal-foot">
        <button class="btn btn-ghost" data-modal-cancel>${esc(t('cards.cancel'))}</button>
        <button class="btn btn-danger" data-modal-ok>${esc(t('cards.transitionVerb'))}</button>
      </div>`, {
            dismiss: (close) => { close(); resolve(null); },
            onMount(back, close) {
                const err = back.querySelector('[data-st-err]');
                back.querySelector('[data-modal-cancel]').onclick = () => { close(); resolve(null); };
                back.querySelector('[data-modal-ok]').onclick = () => {
                    const reason = back.querySelector('[data-st-reason]').value.trim();
                    const ids = [...back.querySelectorAll('[data-st-item]:checked')].map((c) => Number(c.dataset.stItem));
                    if (!reason) {
                        err.textContent = t('status.reasonRequired');
                        err.hidden = false;
                        return;
                    }
                    if (!ids.length) {
                        err.textContent = t('status.returnPickItems');
                        err.hidden = false;
                        return;
                    }
                    close();
                    resolve({ reason, items: ids });
                };
                back.querySelector('[data-st-reason]').focus();
            },
        });
    });
}
function lostToInspector(err) {
    return isInspectorOnly() && err && (err.status === 404 || err.status === 403);
}
export function bindCardStatus(ctx, reload) {
    const s = ctx.scope;
    const done = async (okText, card = null) => {
        try {
            await reload(card);
        }
        catch (err) {
            if (lostToInspector(err)) {
                ctx.toast(t('status.inspectionHandedOver'), 'ok');
                go(MENU_HREF);
                return;
            }
            throw err;
        }
        ctx.render();
        if (okText)
            ctx.toast(okText, 'ok');
    };
    s.$$('[data-oi-certify]').forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        const [itemId, raw] = b.dataset.oiCertify.split('|');
        const certified = raw === 'true';
        b.disabled = true;
        try {
            await apiPost(`/cards/${encodeURIComponent(ctx.rec.id)}/items/${encodeURIComponent(itemId)}/certify`, { certified, version: ctx.rec.version || null });
            await done(t(certified ? 'cards.oiCert.done' : 'cards.oiCert.undone'));
        }
        catch (err) {
            b.disabled = false;
            ctx.toast(err.message, 'warn');
        }
    });
    s.$$('[data-card-flag]').forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        const [flag, raw] = b.dataset.cardFlag.split('|');
        const value = raw === 'true' ? true : raw === 'false' ? false : Number(raw);
        b.disabled = true;
        try {
            const card = await apiPost(`/cards/${encodeURIComponent(ctx.rec.id)}/flags`, { flag, value, version: ctx.rec.version || null });
            await done(t('status.flagSaved'), card);
        }
        catch (err) {
            b.disabled = false;
            ctx.toast(err.message, 'warn');
        }
    });
    s.$$('[data-item-move]').forEach((b) => b.onclick = async (e) => {
        e.stopPropagation();
        const [itemId, to] = b.dataset.itemMove.split('|');
        if (!(await settleBeforeMove(ctx)))
            return;
        const oi = (ctx.rec.oi || []).find((o) => String(o.id) === itemId);
        const move = oi && oi.itemTransitions.find((m) => String(m.id) === to);
        if (!move)
            return;
        if (!move.allowed) {
            ctx.toast(blockersTitle(move), 'warn');
            return;
        }
        let reason = null;
        if (move.reasonRequired) {
            reason = await ctx.host.prompt({
                title: move.id === ITEM_STATUS.EXCLUDED ? t('status.excludeTitle') : t('cards.transitionBasis'),
                label: move.id === ITEM_STATUS.EXCLUDED ? t('status.exclusionReason') : t('cards.statusReasonPrompt', { value1: move.name }),
                maxlength: 2000,
            });
            if (!reason) {
                ctx.toast(t('cards.transitionCancelled'), 'warn');
                return;
            }
        }
        b.disabled = true;
        try {
            await apiPost(`/cards/${encodeURIComponent(ctx.rec.id)}/items/${encodeURIComponent(itemId)}/transitions`, { to: move.id, reason, version: oi.version || null });
            await done(t('status.itemMoved', { value: move.name }));
        }
        catch (err) {
            b.disabled = false;
            if (lostToInspector(err)) {
                ctx.toast(t('status.inspectionHandedOver'), 'ok');
                go(MENU_HREF);
                return;
            }
            ctx.toast(err.message, 'warn');
        }
    });
}
export async function deleteReasonQuery() {
    if (!isAdmin())
        return '';
    const reason = await promptDialog({ title: t('status.deleteReasonTitle'), label: t('status.deleteReason'), maxlength: 2000 });
    if (reason == null)
        return null;
    return reason.trim() ? `?reason=${encodeURIComponent(reason.trim())}` : '';
}
