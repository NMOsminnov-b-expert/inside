import { __css } from '../../env.js';
await __css(new URL('../stats/stats.css', import.meta.url).href);
import { esc } from '../../kernel/dom.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { t as translate } from '../../localization/index.js';
import { fmtLocale as fmt, fmtMoney } from '../../kernel/fmt.js';
import { summaryStats, aggregateKids, codeGroups } from './inventoryModel.js';
import { createMotion } from '../stats/motion.js';
import { ringsMarkup, trendMarkup, pieMarkup, tileMarkup, fold, PALETTE } from '../stats/parts.js';
import { pagerHTML, bindListControls } from '../../kernel/dataTable.js';
import { unresolvedHTML, unresolvedCount } from './inventoryOwner.js';
const tx = (k, p) => translate(`pages.cod.inv.${k}`, p);
const pct = (v) => (v == null ? '—' : `${fmt(v, 1)}%`);
const ICON_INST = '<path d="M8 1 1 4.5V6h14V4.5zM2 7h2v5H2zm4 0h2v5H6zm4 0h2v5h-2zM1 13h14v2H1z"/>';
const tone = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim() || 'currentColor';
const motion = createMotion();
const KIDS_SIZE = 12;
const kidsPg = { node: null, page: 1 };
const cumulative = (vals) => { let a = 0; return vals.map((v) => (a += v)); };
export function aggHTML(ctx) {
    const { tree, own } = ctx;
    if (tree.error || own.error)
        return loadErrorHTML(tree.error || own.error, { retryAttr: 'data-inv-retry' });
    if (!tree.data || !own.data)
        return skeletonHTML({ key: 'inv-agg', cols: 4, rows: 6 });
    const totals = tree.data.totals || [];
    const s = summaryStats(totals);
    const unres = unresolvedCount(own, tree);
    const self = Math.max(0, (own.data.totals || []).reduce((a, t) => a + (+t.rows || 0), 0) - unres);
    const inCards = totals.filter((t) => t.alloc === 'in' || t.alloc === 'kit').reduce((a, t) => a + (+t.rows || 0), 0);
    const kids = aggregateKids(ctx.kids, tree.data.children || []);
    const groups = codeGroups(totals);
    const share = (n) => (s.rows ? n / s.rows : 0);
    const hero = `<section class="st-card st-head-r inv-hero"><div class="st-sum"><div class="st-lbl st-muted">${esc(tx(self ? 'agg.heroAll' : 'agg.hero'))}</div>
      <div class="st-big"><span data-roll="${s.rows}"></span><span class="st-unit">${esc(tx('agg.rowsUnit'))}</span></div><div class="st-week">${esc(tx('agg.costLine', { cost: fmtMoney(s.cost) }))}</div></div>
    ${trendMarkup(cumulative(groups.map((g) => g.rows).reverse()), '--tone-blue', tone, tx('agg.trendCap'))}
    ${ringsMarkup([[tx('agg.ring.done'), share(s.done), '--tone-green'], [tx('agg.ring.cards'), share(inCards), '--tone-teal'], [tx('agg.ring.unres'), share(unres), '--tone-amber']], tone)}</section>`;
    const warn = unres ? `<div class="st-card st-tile inv-warn-card"><span class="st-tile-top"><span class="st-lbl" style="color:${tone('--tone-amber')}">${esc(tx('agg.unres'))}</span></span>
    <span class="st-tile-val"><span data-count="${unres}">0</span><small>${esc(tx('agg.rowsUnit'))}</small></span>
    <button type="button" class="btn btn-sm inv-warn-btn" data-inv-unres-toggle aria-expanded="${!!ctx.state.unresOpen}" title="${esc(tx('agg.unresHint'))}">${esc(tx(ctx.state.unresOpen ? 'unres.hide' : 'unres.pick'))}</button></div>` : '';
    const selfTile = self ? tileMarkup({ label: tx('agg.self'), title: tx('agg.selfHint'), icon: ICON_INST, toneVar: '--tone-blue', total: self, unit: tx('agg.rowsUnit'),
        week: tx('agg.selfHint'), attrs: 'data-inv-view="table"' }, tone) : '';
    if (kidsPg.node !== ctx.nodeId)
        Object.assign(kidsPg, { node: ctx.nodeId, page: 1 });
    kidsPg.page = Math.min(kidsPg.page, Math.max(1, Math.ceil(kids.length / KIDS_SIZE)));
    const kidsPage = [...kids].sort((a, b) => b.rows - a.rows).slice((kidsPg.page - 1) * KIDS_SIZE, kidsPg.page * KIDS_SIZE);
    const kidsPager = kids.length > KIDS_SIZE ? `<div class="dtbl-foot" data-inv-kpager>${pagerHTML({ page: kidsPg.page, pageSize: KIDS_SIZE, total: kids.length, sizes: [KIDS_SIZE] })}</div>` : '';
    const tiles = `<div class="st-tiles inv-agg-tiles">${warn}${selfTile}${kidsPage.map((k, i) => tileMarkup({ label: k.name, title: `${k.name} · ${tx('agg.kidsHint')}`, icon: ICON_INST, toneVar: PALETTE[i % PALETTE.length], total: k.rows, unit: tx('agg.rowsUnit'),
        week: [tx('agg.kidDone', { pct: pct(k.pct ?? 0) }), k.cards ? tx('agg.kidCards', { n: fmt(k.cards) }) : '', k.unres ? tx('agg.unresN', { n: fmt(k.unres) }) : ''].filter(Boolean).join(' · '),
        attrs: `data-inv-kid="${k.nodeId}"` }, tone)).join('')}</div>${kidsPager}`;
    const codeRows = fold(groups.map((g) => ({ name: g.code ? ctx.codeLabel(g.code) : tx('noCode'), value: g.rows })), 5, tx('agg.other'));
    const codes = pieMarkup(tx('agg.byCode'), '', codeRows, 's5', tone, (v) => fmt(v));
    const kidRows = fold([...(self ? [{ name: tx('agg.self'), rows: self }] : []), ...kids].sort((a, b) => b.rows - a.rows).map((k) => ({ name: k.name, value: k.rows })), 5, tx('agg.other'));
    const kt = Math.max(1, kidRows.reduce((a, r) => a + r.value, 0));
    const col = (i) => tone(PALETTE[i % PALETTE.length]);
    const stack = `<section class="st-card s7"><h3>${esc(tx('agg.byKid'))}</h3>
    <div class="st-stack">${kidRows.map((r, i) => `<i style="background:${col(i)}" data-w="${(r.value / kt) * 100}"></i>`).join('')}</div>
    <div class="st-list">${kidRows.map((r, i) => `<div class="st-row"><span class="st-dot" style="background:${col(i)}"></span><span class="st-row-n" title="${esc(r.name)}">${esc(r.name)}</span><b>${fmt(r.value)}</b><span class="st-pc">${Math.round((r.value / kt) * 100)} %</span></div>`).join('')}</div></section>`;
    return `<div class="inv-agg">${hero}${tiles}${s.rows ? `<div class="st-grid inv-agg-grid">${unresolvedHTML(ctx)}${codes}${stack}</div>` : ''}</div>`;
}
export function animateAgg(root, repaint) {
    motion.stop();
    const box = root.querySelector('.inv-agg');
    bindListControls(root.querySelector('[data-inv-kpager]'), { onPage: (n) => { kidsPg.page = n; repaint(); } });
    if (box)
        motion.animateIn(box);
}
