import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
export const PALETTE = ['--tone-blue', '--tone-teal', '--tone-violet', '--tone-amber', '--tone-green', '--tone-rose', '--tone-slate'];
export function fold(rows, keep, otherLabel) {
    if (rows.length <= keep + 1)
        return rows;
    const rest = rows.slice(keep).reduce((n, r) => n + r.value, 0);
    return [...rows.slice(0, keep), { name: otherLabel, value: rest }];
}
export function ringsMarkup(rings, tone) {
    const S = 150, c = S / 2;
    const arcs = rings.map(([, v, col], i) => {
        const R = 62 - i * 19, C = 2 * Math.PI * R;
        return `<circle r="${R}" cx="${c}" cy="${c}" fill="none" stroke="${tone(col)}" stroke-opacity=".18" stroke-width="15"/>
      <circle class="st-ring" r="${R}" cx="${c}" cy="${c}" fill="none" stroke="${tone(col)}" stroke-width="15" stroke-linecap="round" stroke-dasharray="0 ${C}" data-len="${C * Math.min(1, v)}" data-c="${C}" transform="rotate(-90 ${c} ${c})"/>`;
    }).join('');
    const legend = rings.map(([n, v, col]) => `<div><span style="color:${tone(col)}">${esc(n)}</span><b>${Math.round(v * 100)}<small>%</small></b></div>`).join('');
    return `<div class="st-rings"><svg viewBox="0 0 ${S} ${S}" aria-hidden="true">${arcs}</svg><div class="st-ringleg">${legend}</div></div>`;
}
export function trendMarkup(vals, col, tone, caption = '') {
    if (!vals || vals.length < 2)
        return '';
    const W = 400, H = 96, n = vals.length, max = Math.max(1, ...vals);
    const x = (i) => (i * W) / Math.max(1, n - 1), y = (v) => H - 6 - (v / max) * (H - 16);
    const d = vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join('');
    const c = tone(col);
    return `<div class="st-trend"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="st-tg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c}" stop-opacity=".38"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></linearGradient></defs>
    <path class="st-trend-fill" d="${d}L${W},${H}L0,${H}Z" fill="url(#st-tg)"/>
    <path class="st-trend-line" d="${d}" fill="none" stroke="${c}" stroke-width="2.5" vector-effect="non-scaling-stroke"/>
    </svg>${caption ? `<span class="st-trend-cap">${esc(caption)}</span>` : ''}</div>`;
}
export function pieMarkup(title, sub, rows, span, tone, fmt = fmtInt, minShare = 0, head = '') {
    const tot = rows.reduce((n, r) => n + r.value, 0) || 1;
    const col = (i) => tone(i === 5 ? '--tone-slate' : PALETTE[i % PALETTE.length]);
    const R = 64, C = 2 * Math.PI * R;
    const weights = rows.map((r) => Math.max(r.value / tot, minShare));
    const sum = weights.reduce((n, w) => n + w, 0) || 1;
    let off = 0;
    const arcs = rows.map((r, i) => {
        const len = (weights[i] / sum) * C;
        const arc = `<circle class="st-arc" data-k="${i}" r="${R}" cx="80" cy="80" fill="none" stroke="${col(i)}" stroke-width="22" stroke-dasharray="0 ${C}" stroke-dashoffset="${-off}" data-len="${Math.max(0, len - (rows.length > 1 ? 2 : 0))}" data-c="${C}" transform="rotate(-90 80 80)"/>`;
        off += len;
        return arc;
    }).join('');
    return `<section class="st-card ${span}"><h3>${esc(title)}</h3>${sub ? `<p class="st-sub">${esc(sub)}</p>` : ''}
    <div class="st-pie"><svg viewBox="0 0 160 160" aria-hidden="true">${arcs}<text x="80" y="86" text-anchor="middle" class="st-pie-n" data-c="${esc(fmt(tot))}">${esc(fmt(tot))}</text></svg>
    <div class="st-list">${head}${rows.map((r, i) => `<div class="st-row" data-k="${i}" data-v="${esc(fmt(r.value))}"><span class="st-dot" style="background:${col(i)}"></span><span class="st-row-n" title="${esc(r.name)}">${esc(r.name)}</span>${r.cells || ''}<b>${fmt(r.value)}</b><span class="st-pc">${Math.round((r.value / tot) * 100)} %</span></div>`).join('')}</div></div></section>`;
}
export function tileMarkup({ label, icon = '', toneVar, total, unit = '', mini = null, week = '', attrs = '', title = '', still = false, pair = null }, tone) {
    const inc = mini || [];
    const max = Math.max(1, ...inc);
    const bars = mini ? `<div class="st-mini" style="--c:${tone(toneVar)}">${inc.map((v) => `<i style="height:${Math.max(4, (v / max) * 100)}%"></i>`).join('')}</div>` : '';
    return `<button type="button" class="st-card st-tile${still ? ' st-still' : ''}" ${attrs} ${title ? `title="${esc(title)}"` : ''}><span class="st-tile-top"><span class="st-lbl" style="color:${tone(toneVar)}">${icon ? `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${icon}</svg>` : ''}<span class="ell">${esc(label)}</span></span><i aria-hidden="true">›</i></span>
    ${pair ? `<span class="st-tile-val st-tile-pair">${pair.map(([v, l]) => `<span><span data-count="${v}">0</span><small>${esc(l)}</small></span>`).join('')}</span>`
        : `<span class="st-tile-val"><span data-count="${total}">0</span>${unit ? `<small>${esc(unit)}</small>` : ''}</span>`}${bars}${week ? `<div class="st-week">${esc(week)}</div>` : ''}</button>`;
}
export function instTree(rows) {
    const ids = new Set(rows.map((r) => r.id));
    const kids = new Map();
    for (const r of rows) {
        const key = ids.has(r.parent) ? r.parent : null;
        if (!kids.has(key))
            kids.set(key, []);
        kids.get(key).push(r);
    }
    const build = (r) => ({ ...r, children: (kids.get(r.id) || []).map(build) });
    return (kids.get(null) || []).map(build);
}
export function treeLevelMarkup(rows, { path }, labels, tone) {
    const trail = [];
    let level = instTree(rows);
    for (const id of path) {
        const node = level.find((r) => r.id === id);
        if (!node)
            break;
        trail.push(node);
        level = node.children;
    }
    const node = trail[trail.length - 1];
    const own = node ? node.value - level.reduce((n, r) => n + r.value, 0) : 0;
    const items = [...(own > 0 ? [{ name: labels.own, value: own, children: [] }] : []), ...level].sort((a, b) => b.value - a.value);
    const total = items.reduce((n, r) => n + r.value, 0) || 1;
    const col = (i) => tone(PALETTE[i % PALETTE.length]);
    const R = 64, C = 2 * Math.PI * R;
    let off = 0;
    const arcs = items.map((r, i) => {
        const len = (r.value / total) * C;
        const arc = `<circle class="st-slice" data-k="${i}" r="${R}" cx="80" cy="80" fill="none" stroke="${col(i)}" stroke-width="22" stroke-dasharray="${len > 3 ? len - 1 : len} ${C}" stroke-dashoffset="${-off}" transform="rotate(-90 80 80)"></circle>`;
        off += len;
        return arc;
    }).join('');
    const pct = (v) => { const s = (v / total) * 100; return s > 0 && s < 0.1 ? '<0,1' : s.toFixed(1).replace('.', ','); };
    const list = items.map((r, i) => {
        const inner = `<span class="st-dot" style="background:${col(i)}"></span><span class="st-tree-name">${r.code ? `<span class="st-tree-code">${esc(r.code)}</span>` : ''}<span class="st-row-n" title="${esc(r.name)}">${esc(r.name)}</span></span><b>${fmtInt(r.value)}</b><span class="st-tree-p">${pct(r.value)} %</span>`;
        const attrs = `data-k="${i}" data-v="${esc(fmtInt(r.value))}"`;
        return r.children.length
            ? `<button type="button" class="st-row st-tree-row open" ${attrs} data-st-node="${r.id}">${inner}<span class="st-tree-go">${esc(labels.subs.replace('{n}', fmtInt(r.children.length)))}<i></i></span></button>`
            : `<div class="st-row st-tree-row" ${attrs}>${inner}<span></span></div>`;
    }).join('');
    const crumbs = trail.length ? `<nav class="st-crumbs"><button type="button" data-st-crumb="0">${esc(labels.all)}</button>${trail.map((n, i) => (i < trail.length - 1
        ? `<span>›</span><button type="button" data-st-crumb="${i + 1}">${esc(n.name)}</button>` : `<span>›</span><b>${esc(n.name)}</b>`)).join('')}</nav>` : '';
    return `${crumbs}<div class="st-pie st-tree-view"><svg viewBox="0 0 160 160" aria-hidden="true">${arcs}<text x="80" y="86" text-anchor="middle" class="st-pie-n" data-c="${esc(fmtInt(node ? node.value : total))}">${esc(fmtInt(node ? node.value : total))}</text></svg>
    <div class="st-list"><div class="st-row st-tree-row st-tree-head" aria-hidden="true"><span></span><span>${esc(labels.name)}</span><span>${esc(labels.value)}</span><span>${esc(labels.share)}</span><span>${esc(labels.subsHead)}</span></div>${list}</div></div>`;
}
