import { esc } from '../../kernel/dom.js';
import { chipHTML } from '../../kernel/chip.js';
import { apiGet, apiPost } from '../../kernel/api.js';
import { confirmDialog } from '../../kernel/dialog.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { getFormatLocale } from '../../localization/index.js';
import { tx, summaryOf, invalidate } from './inventory.js';
import { pagerHTML, bindListControls } from '../../kernel/dataTable.js';
import { fmtMoney } from '../../kernel/fmt.js';
import { summaryStats, childrenStats, sortOwnerDocs } from './inventoryModel.js';
const fmt = (v, d = 0) => (v == null ? '—' : Number(v).toLocaleString(getFormatLocale(), { maximumFractionDigits: d }));
const pct = (v) => (v == null ? '—' : `${fmt(v, 1)}%`);
export function nodeSummaryHTML(ctx) {
    if (!ctx.nodeId)
        return `<div class="ihint">${esc(tx('noNodeHint'))}</div>`;
    const own = summaryOf(ctx.nodeId, 'own', ctx.repaint);
    const tree = ctx.hasKids ? summaryOf(ctx.nodeId, 'tree', ctx.repaint) : null;
    const err = own.error || tree?.error;
    if (err)
        return loadErrorHTML(err, { retryAttr: 'data-inv-retry' });
    if (!own.data || (tree && !tree.data))
        return skeletonHTML({ key: 'inv-node', cols: 4, rows: 2 });
    const level = chipHTML(tx(`node.level.${ctx.level}`), { tone: ctx.level === 'head' ? 'blue' : 'teal', dot: true })
        + (ctx.dept ? ` <span class="muted inv-dept">${esc(tx('node.dept'))}</span>` : '');
    const tile = (label, value, hint) => `<div class="inv-tile"><span class="muted">${esc(label)}</span><b>${value}</b>${hint ? `<span class="muted inv-tile-h">${esc(hint)}</span>` : ''}</div>`;
    const s = summaryStats((tree || own).data.totals);
    const unres = tree ? (own.data.unresolved ?? tree.data.unresolved ?? summaryStats(own.data.totals).rows) : 0;
    const cards = tree ? childrenStats(tree.data.children).cards + (+own.data.cards || 0) : (own.data.cards ?? null);
    if (!s.rows)
        return `<div class="inv-node" data-inv-node><div class="inv-node-h">${level}</div><div class="inv-node-empty"><span>${esc(tx('node.none'))}</span></div></div>`;
    const tiles = [
        tile(tx('node.rows'), fmt(s.rows), tx('node.cost', { cost: fmtMoney(s.cost) })),
        tile(tx('node.done'), pct(s.pct), tx('node.doneN', { n: fmt(s.done) })),
        cards != null ? tile(tx('col.cards'), fmt(cards)) : '',
    ].join('');
    const sub = tree ? `<div class="inv-node-tree"><b>${esc(tx('agg.counts', { d: fmt(tree.data.children_direct ?? ctx.directCount ?? 0), t: fmt(tree.data.children_total ?? ctx.subsCount ?? 0) }))}</b>
      ${unres ? `<span class="inv-warn-n">${esc(tx('agg.unresN', { n: fmt(unres) }))}</span>` : ''}
      <span class="inv-node-links"><button type="button" class="cod-link" data-inv-node-go="assets">${esc(tx('node.toAssets'))}</button><button type="button" class="cod-link" data-inv-node-go="inventory">${esc(tx('node.toObjects'))}</button></span></div>` : '';
    return `<div class="inv-node" data-inv-node><div class="inv-node-h">${level}</div><div class="inv-tiles">${tiles}</div>${sub}</div>`;
}
export function bindNodeSummary(root, ctx) {
    const box = root.querySelector('[data-inv-node]');
    root.querySelectorAll('[data-inv-retry]').forEach((b) => { b.onclick = () => { invalidate(); ctx.repaint(); }; });
    if (!box)
        return;
    box.querySelectorAll('[data-inv-node-go]').forEach((b) => {
        b.onclick = () => {
            ctx.openTab(b.dataset.invNodeGo);
        };
    });
}
const docsCache = new Map();
const OWNERS_SIZE = 10;
const ownersPg = { node: null, page: 1 };
const docsUrl = (id) => `/cod/nodes/${id}/inventory/documents`;
function loadDocs(ctx) {
    let s = docsCache.get(ctx.nodeId);
    if (s)
        return s;
    s = { data: null, error: null, stub: false };
    docsCache.set(ctx.nodeId, s);
    apiGet(docsUrl(ctx.nodeId))
        .then((d) => { s.data = d?.items || []; })
        .catch((e) => {
        if (e && e.status === 404) {
            s.stub = true;
            s.data = (ctx.fallbackDocs || []).map((d) => ({ document_id: d.id, name: d.name, cod_node_id: ctx.nodeId, institution_name: ctx.name, rows: null, alloc_done_pct: null, owner_known: true }));
        }
        else
            s.error = e;
    })
        .finally(() => ctx.repaint());
    return s;
}
const invalidateDocs = () => docsCache.clear();
export function hasUnknownOwners(ctx) {
    return !!ctx.nodeId && !!loadDocs(ctx).data?.some((d) => !d.owner_known);
}
export function ownerDocsHTML(ctx) {
    if (!ctx.nodeId)
        return '';
    const s = loadDocs(ctx);
    if (s.error)
        return loadErrorHTML(s.error, { retryAttr: 'data-inv-docs-retry' });
    if (!s.data)
        return skeletonHTML({ key: 'inv-docs', cols: 3, rows: 3 });
    if (!s.data.length)
        return `<div class="ihint">${esc(tx('docs.empty'))}</div>`;
    const subs = ctx.subs || [];
    const row = (d) => {
        const own = d.owner_known
            ? `<span class="ell">${esc(d.institution_name || '—')}</span>`
            : `${chipHTML(tx('docs.unknown'), { tone: 'amber', dot: true })}${subs.length && !ctx.readOnly ? `<span class="inv-own-pick"><select class="select" data-inv-owner="${d.document_id}" aria-label="${esc(tx('docs.pick'))}"><option value="">${esc(tx('docs.pick'))}</option>${subs.map((k) => `<option value="${k.nodeId}">${esc(k.name)}</option>`).join('')}</select><button type="button" class="btn btn-primary btn-sm" data-inv-move-doc="${d.document_id}" disabled>${esc(tx('docs.move'))}</button></span>` : ''}`;
        return `<li class="inv-own${d.owner_known ? '' : ' unknown'}"><div class="inv-own-h"><b class="ell" title="${esc(d.name)}">${esc(d.name)}</b><span class="muted">${esc(tx('docs.stat', { rows: fmt(d.rows), pct: pct(d.alloc_done_pct) }))}</span></div><div class="inv-own-who"><span class="muted">${esc(tx('docs.whose'))}</span>${own}</div></li>`;
    };
    const list = sortOwnerDocs(s.data.filter((d) => !d.owner_known));
    if (ownersPg.node !== ctx.nodeId)
        Object.assign(ownersPg, { node: ctx.nodeId, page: 1 });
    ownersPg.page = Math.min(ownersPg.page, Math.max(1, Math.ceil(list.length / OWNERS_SIZE)));
    const rows = list.slice((ownersPg.page - 1) * OWNERS_SIZE, ownersPg.page * OWNERS_SIZE);
    const pager = list.length > OWNERS_SIZE ? `<div class="dtbl-foot" data-inv-opager>${pagerHTML({ page: ownersPg.page, pageSize: OWNERS_SIZE, total: list.length, sizes: [OWNERS_SIZE] })}</div>` : '';
    return `<div class="inv-owners" data-inv-owners>${s.stub ? `<div class="ihint">${esc(tx('docs.stub'))}</div>` : ''}<ul>${rows.map(row).join('')}</ul>${pager}</div>`;
}
export function bindOwnerDocs(root, ctx) {
    root.querySelectorAll('[data-inv-docs-retry]').forEach((b) => { b.onclick = () => { invalidateDocs(); ctx.repaint(); }; });
    const box = root.querySelector('[data-inv-owners]');
    if (!box)
        return;
    bindListControls(box.querySelector('[data-inv-opager]'), { onPage: (n) => { ownersPg.page = n; ctx.repaint(); } });
    box.querySelectorAll('[data-inv-owner]').forEach((sel) => {
        const btn = box.querySelector(`[data-inv-move-doc="${sel.dataset.invOwner}"]`);
        sel.onchange = () => { btn.disabled = !sel.value; };
        btn.onclick = async () => {
            const target = (ctx.subs || []).find((k) => String(k.nodeId) === sel.value);
            if (!target)
                return;
            const ok = await confirmDialog({ title: tx('docs.confirmTitle'), text: tx('docs.confirm', { name: target.name }), okLabel: tx('docs.move') });
            if (!ok)
                return;
            btn.disabled = true;
            try {
                await apiPost(`${docsUrl(ctx.nodeId)}/${sel.dataset.invOwner}/owner`, { cod_node_id: +sel.value });
                ctx.toast(tx('docs.moved', { name: target.name }), 'ok');
                invalidateDocs();
                invalidate();
                ctx.repaint();
            }
            catch (err) {
                btn.disabled = false;
                ctx.fail(tx('docs.fail'))(err);
            }
        };
    });
}
