import { isAdmin, hasRole, ROLE_BITS } from '../../kernel/session.js';
import { esc } from '../../kernel/dom.js';
import { apiPost } from '../../kernel/api.js';
import { openModal, confirmDialog, promptDialog } from '../../kernel/dialog.js';
import { t as translate } from '../../localization/index.js';
import { fmtMoney } from '../../kernel/fmt.js';
import { layoutPreview, badTitles, kitPlan } from './inventoryModel.js';
const tx = (k, p) => translate(`pages.cod.inv.${k}`, p);
const money = (v) => fmtMoney(v || 0);
const PREVIEW_MAX = 50;
const SUB_ROWS_DENIED = 3508;
export async function allocate(ctx, rows, body) {
    if (!rows.length)
        return null;
    try {
        const res = await apiPost(`/cod/nodes/${ctx.nodeId}/inventory/allocate`, { row_ids: rows.map((r) => r.id), ...body });
        const cards = (res && res.cards) || [];
        ctx.toast(body.action === 'card' && cards.length ? tx('done.cards', { n: cards.length }) : tx('done.rows', { n: rows.length }), 'ok');
        return res || {};
    }
    catch (err) {
        if (err && +err.code === SUB_ROWS_DENIED)
            ctx.toast(tx('subDenied'), 'warn');
        else if (err && +err.code === 3509)
            ctx.toast(translate('pages.unique.titles'), 'warn');
        else
            ctx.fail(tx('fail'))(err);
        return null;
    }
}
function previewHTML(cards, rows) {
    const shown = cards.slice(0, PREVIEW_MAX);
    const bad = badTitles(cards);
    return `<div class="inv-prev-sum">${esc(tx('create.result', { n: cards.length, rows: rows.length }))}${bad.size ? ` <span class="inv-prev-bad">· ${esc(tx('create.badTitles', { n: bad.size }))}</span>` : ''}</div>
    <div class="inv-prev-scroll"><table class="itbl dtbl-grid"><thead><tr><th>${esc(tx('col.cardTitle'))}</th><th>${esc(tx('col.kind'))}</th><th class="num">${esc(tx('col.units'))}</th><th class="num">${esc(tx('col.costBalance'))}</th></tr></thead>
    <tbody>${shown.map((c, i) => `<tr><td><input class="input inv-title${bad.has(i) ? ' bad' : ''}" data-inv-title="${i}" value="${esc(c.title)}" maxlength="512" aria-label="${esc(tx('col.cardTitle'))}" aria-invalid="${bad.has(i)}"></td><td>${esc(tx(`kind.${c.kind}`))}</td><td class="num">${c.units}</td><td class="num">${money(c.cost)}</td></tr>`).join('')}
    ${cards.length > PREVIEW_MAX ? `<tr><td colspan="4" class="muted">${esc(tx('create.more', { n: cards.length - PREVIEW_MAX }))}</td></tr>` : ''}</tbody></table></div>`;
}
const layoutOf = (how, opt) => (how === 'one' ? (opt.byType ? 'type' : 'list') : (opt.same ? 'same' : 'row'));
const HOWS = [['one', 'byType'], ['each', 'same']];
export function openCreateCards(ctx, rows) {
    const free = rows.filter((r) => r.alloc === 'no' || r.alloc === 'chk');
    if (!free.length) {
        ctx.toast(tx('create.noFree'), 'warn');
        return Promise.resolve(null);
    }
    if (!isAdmin() && !hasRole(ROLE_BITS.cod)) {
        ctx.toast(translate('pages.your.roles.do.not.allow.creating.appraisal.objects'), 'warn');
        return Promise.resolve(null);
    }
    return new Promise((resolve) => {
        const checks = `<details class="inv-confirm" open>
      <summary>${esc(tx('create.inspected'))} <span data-inv-progress>0 / ${free.length}</span></summary>
      <p class="ihint">${esc(tx('create.confirm'))}</p>
      <div>${free.map(r => `<label><input type="checkbox" data-inv-checked="${r.id}"><span>${esc(r.name || '—')}</span><small>${esc(r.inv_no || '')}</small></label>`).join('')}</div>
    </details>`;
        let busy = false;
        let how = 'one';
        const opt = { byType: false, same: true };
        let cards = layoutPreview(free, layoutOf(how, opt));
        const howHTML = () => HOWS.map(([h, o]) => `<label class="inv-layout"><input type="radio" name="inv-layout" value="${h}" ${h === how ? 'checked' : ''}><span><b>${esc(tx(`layout.${h}`))}</b><span class="muted">${esc(tx(`layout.${h}.hint`))}</span>
      <label class="inv-layout-opt"><input type="checkbox" data-inv-opt-l="${o}" ${opt[o] ? 'checked' : ''} ${h === how ? '' : 'disabled'}>${esc(tx(`layout.${o}`))}</label></span></label>`).join('');
        openModal(`<div class="modal-head">${esc(tx('create.title'))}</div>
      <div class="modal-body inv-create">
        ${free.length < rows.length ? `<div class="ihint">${esc(tx('create.skipped', { n: rows.length - free.length }))}</div>` : ''}
        <fieldset class="inv-layouts"><legend>${esc(tx('create.how'))}</legend><div class="inv-layouts-in" data-inv-hows>${howHTML()}</div></fieldset>
        ${checks}
        <div data-inv-prev>${previewHTML(cards, free)}</div>
      </div>
      <div class="modal-foot"><button class="btn btn-ghost" data-modal-cancel>${esc(translate('cards.cancel'))}</button><button class="btn btn-ok" data-modal-ok>${esc(tx('create.ok', { n: cards.length }))}</button></div>`, {
            canClose: () => !busy,
            dismiss: (close) => { close(); resolve(null); },
            onMount(back, close) {
                back.querySelector('.modal').classList.add('inv-modal');
                const ok = back.querySelector('[data-modal-ok]');
                const prev = back.querySelector('[data-inv-prev]');
                const inspected = () => [...back.querySelectorAll('[data-inv-checked]:checked')].map(el => Number(el.dataset.invChecked));
                const sync = () => {
                    const count = inspected().length;
                    back.querySelector('[data-inv-progress]').textContent = `${count} / ${free.length}`;
                    ok.textContent = tx('create.ok', { n: cards.length });
                    ok.disabled = busy || count !== free.length || badTitles(cards).size > 0;
                };
                back.querySelector('.inv-confirm').addEventListener('change', sync);
                const bindTitles = () => prev.querySelectorAll('[data-inv-title]').forEach((inp) => {
                    inp.oninput = () => {
                        cards[+inp.dataset.invTitle].title = inp.value;
                        const bad = badTitles(cards);
                        prev.querySelectorAll('[data-inv-title]').forEach((x) => { const b = bad.has(+x.dataset.invTitle); x.classList.toggle('bad', b); x.setAttribute('aria-invalid', String(b)); });
                        const sum = prev.querySelector('.inv-prev-sum');
                        if (sum)
                            sum.innerHTML = `${esc(tx('create.result', { n: cards.length, rows: free.length }))}${bad.size ? ` <span class="inv-prev-bad">· ${esc(tx('create.badTitles', { n: bad.size }))}</span>` : ''}`;
                        sync();
                    };
                });
                const relayout = () => {
                    cards = layoutPreview(free, layoutOf(how, opt));
                    back.querySelector('[data-inv-hows]').innerHTML = howHTML();
                    prev.innerHTML = previewHTML(cards, free);
                    bindHows();
                    bindTitles();
                    sync();
                };
                const bindHows = () => {
                    back.querySelectorAll('[name="inv-layout"]').forEach((r) => { r.onchange = () => { how = r.value; relayout(); }; });
                    back.querySelectorAll('[data-inv-opt-l]').forEach((c) => { c.onchange = () => { opt[c.dataset.invOptL] = c.checked; relayout(); }; });
                };
                bindHows();
                bindTitles();
                sync();
                back.querySelector('[data-modal-cancel]').onclick = () => { if (!busy) {
                    close();
                    resolve(null);
                } };
                ok.onclick = async () => {
                    if (busy || inspected().length !== free.length || badTitles(cards).size)
                        return;
                    busy = true;
                    sync();
                    const res = await allocate(ctx, free, { action: 'card', inspected_row_ids: inspected(), layout: layoutOf(how, opt), groups: cards.map((c) => ({ row_ids: c.ids, title: c.title.trim() })) });
                    busy = false;
                    sync();
                    if (res) {
                        close();
                        resolve(res);
                    }
                };
                back.querySelector('[data-inv-checked]').focus();
            },
        });
    });
}
export function openAddToCard(ctx, rows, cards) {
    const free = rows.filter((r) => r.alloc === 'no' || r.alloc === 'chk');
    if (!free.length) {
        ctx.toast(tx('create.noFree'), 'warn');
        return Promise.resolve(null);
    }
    return new Promise((resolve) => {
        openModal(`<div class="modal-head">${esc(tx('add.title', { n: free.length }))}</div>
      <div class="modal-body"><label class="ifield"><span>${esc(tx('add.card'))}</span>
        ${cards.length ? `<select class="select" data-inv-target>${cards.map((c) => `<option value="${c.id}">${esc(c.title)} · ${esc(tx('split.units', { n: c.rows }))}</option>`).join('')}</select>` : ''}
        <input class="input" data-inv-target-id inputmode="numeric" placeholder="${esc(tx('add.byId'))}"></label>
        ${cards.length ? '' : `<div class="ihint">${esc(tx('add.noCards'))}</div>`}</div>
      <div class="modal-foot"><button class="btn btn-ghost" data-modal-cancel>${esc(translate('cards.cancel'))}</button><button class="btn btn-ok" data-modal-ok>${esc(tx('add.ok'))}</button></div>`, {
            dismiss: (close) => { close(); resolve(null); },
            onMount(back, close) {
                back.querySelector('[data-modal-cancel]').onclick = () => { close(); resolve(null); };
                back.querySelector('[data-modal-ok]').onclick = async () => {
                    const typed = back.querySelector('[data-inv-target-id]').value.trim();
                    const id = +(typed || back.querySelector('[data-inv-target]')?.value || 0);
                    if (!id) {
                        back.querySelector('[data-inv-target-id]').focus();
                        return;
                    }
                    const res = await allocate(ctx, free, { action: 'add', card_id: id });
                    if (res) {
                        close();
                        resolve(res);
                    }
                };
            },
        });
    });
}
export async function makeKit(ctx, rows) {
    const plan = kitPlan(rows);
    if (plan.error) {
        ctx.toast(tx(`kit.${plan.error}`), 'warn');
        return null;
    }
    const ok = await confirmDialog({ title: tx('act.kit'), text: tx('kit.confirm', { n: plan.kids.length, name: plan.parent.name }), okLabel: tx('act.kit') });
    if (!ok)
        return null;
    return allocate(ctx, plan.kids, { action: 'kit', card_id: plan.parent.card_id, parent_item_id: plan.parent.card_item_id });
}
export async function skipRows(ctx, rows) {
    const reason = await promptDialog({ title: tx('skip.title', { n: rows.length }), label: tx('skip.reason'), placeholder: tx('skip.placeholder'), okLabel: tx('act.skip'), maxlength: 300 });
    if (reason == null)
        return null;
    return allocate(ctx, rows, { action: 'skip', reason: String(reason).trim() || null });
}
export async function resetRows(ctx, rows) {
    const linked = rows.filter((r) => r.alloc !== 'no');
    if (!linked.length) {
        ctx.toast(tx('reset.none'), 'warn');
        return null;
    }
    const ok = await confirmDialog({ title: tx('act.reset'), text: tx('reset.confirm', { n: linked.length }), okLabel: tx('act.reset'), danger: true });
    return ok ? allocate(ctx, linked, { action: 'reset' }) : null;
}
