import { t, getFormatLocale } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
export const KIND_TONES = ['--tone-blue', '--tone-teal', '--tone-amber', '--tone-violet', '--tone-green', '--tone-rose'];
export const REST_TONE = '--tone-slate';
export const STAGE = {
    filling: [[11], '--tone-blue'], mlchecked: [[24], '--tone-teal'], certified: [[12], '--tone-teal'],
    sent: [[21], '--tone-amber'], inspected: [[13, 14], '--tone-amber'],
    ready: [[16], '--tone-violet'], valuing: [[22], '--tone-violet'], review: [[23], '--tone-violet'],
    valued: [[20], '--tone-green'], excluded: [[17], REST_TONE],
};
const STATUS_TONE = new Map([[25, '--tone-teal'], [26, '--tone-teal'], ...Object.values(STAGE).flatMap(([ids, tone]) => ids.map((id) => [id, tone]))]);
export const statusTone = (id) => STATUS_TONE.get(id) || REST_TONE;
export function share(value, total) {
    const x = total ? (value / total) * 100 : 0;
    const n = (v) => v.toLocaleString(getFormatLocale(), { maximumFractionDigits: 1 });
    return `${x > 0 && x < 0.1 ? '<' + n(0.1) : x < 1 ? n(x) : Math.round(x)} %`;
}
const q = (tone) => `--q:var(${tone})`;
const glyph = (d) => `<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">${d}</svg>`;
export const badge = (icon, tone) => `<span class="sp-ic" style="${q(tone)}">${glyph(icon)}</span>`;
export const CHEVRON = '<span class="sp-ch" aria-hidden="true"></span>';
export function rowHTML({ name, value, total, max, tone = REST_TONE, sub = '', shown = '', icon = '', cls = '', act = '', href = '', tag = '', arrow = false }) {
    const w = max ? Math.min(100, (value / max) * 100) : 0;
    const thin = w < 2.6;
    const fill = max && !(icon && thin) ? `<i class="sp-fill${thin ? ' thin' : ''}" style="width:${w.toFixed(2)}%"></i>` : '';
    const inner = `${fill}${icon ? badge(icon, tone) : ''}<span class="sp-n">${esc(name)}${sub ? `<small>${esc(sub)}</small>` : ''}</span><b>${shown ? esc(shown) : fmtInt(value)}</b>${total ? `<em>${share(value, total)}</em>` : ''}${arrow ? CHEVRON : ''}`;
    const attrs = `class="sp-row${icon ? ' sp-has-ic' : ''}${cls ? ' ' + cls : ''}" style="${q(tone)}"`;
    if (tag)
        return `<${tag} ${attrs}>${inner}</${tag}>`;
    if (act)
        return `<button type="button" ${attrs} ${act}>${inner}</button>`;
    return href ? `<a ${attrs} href="${esc(href)}">${inner}</a>` : `<div ${attrs}>${inner}</div>`;
}
export function rowsHTML(rows, total = rows.reduce((n, r) => n + r.value, 0)) {
    const max = Math.max(0, ...rows.map((r) => r.value));
    return rows.map((r) => rowHTML({ total, max, ...r })).join('');
}
export function stripHTML(items) {
    const shown = items.filter((r) => r.value > 0);
    return shown.length > 1 ? `<div class="sp-strip" aria-hidden="true">${shown.map((r) => `<i style="flex-grow:${r.value};${q(r.tone)}${r.mix ? `;--mix:${r.mix}%` : ''}"></i>`).join('')}</div>` : '';
}
export const headHTML = (title, right = '', sub = '') => `<div class="sp-h"><div><h3>${esc(title)}</h3>${sub ? `<small>${esc(sub)}</small>` : ''}</div>${right === '' ? '' : `<span>${typeof right === 'number' ? fmtInt(right) : esc(right)}</span>`}</div>`;
export const cardHTML = (body, attrs = '') => `<section class="st-card sp-card" ${attrs}>${body}</section>`;
export function totalHTML(value, unit = '', week = 0) {
    return `<div class="sp-total"><strong>${fmtInt(value)}${unit ? ` <small>${esc(unit)}</small>` : ''}</strong>${week ? `<span><b>+${fmtInt(week)}</b>${esc(t('pages.stats.sub.week'))}</span>` : ''}</div>`;
}
const R = 58, LEN = 2 * Math.PI * R;
export function donutHTML(items, label) {
    const total = items.reduce((n, r) => n + r.value, 0), live = items.filter((r) => r.value > 0);
    let off = 0;
    const arcs = live.map((r, i) => {
        const len = (r.value / total) * LEN;
        const arc = `<circle class="sp-arc" cx="69" cy="69" r="${R}" style="${q(r.tone)};--c:${LEN.toFixed(1)};--i:${i}" stroke-dasharray="${Math.max(2, len - (live.length > 1 ? 3 : 0)).toFixed(2)} ${LEN.toFixed(2)}" stroke-dashoffset="${(-off).toFixed(2)}" transform="rotate(-90 69 69)"/>`;
        off += len;
        return arc;
    }).join('');
    const text = fmtInt(total);
    const wide = Math.max(...items.map((r) => r.value)) >= 1000;
    return `<div class="sp-donut${wide ? ' wide' : ''}"><div class="sp-ring"><svg viewBox="0 0 138 138" aria-hidden="true"><circle class="sp-track" cx="69" cy="69" r="${R}"/>${arcs}</svg><div><b data-len="${Math.min(9, text.length)}">${text}</b><span>${esc(label)}</span></div></div>
    <div class="sp-legend">${items.map((r) => `<div style="${q(r.tone)}"><span>${esc(r.name)}</span><b>${fmtInt(r.value)}</b></div>`).join('')}</div></div>`;
}
export function gaugeHTML(value, total, label, tone, hint = '') {
    const c = 2 * Math.PI * 19, len = total ? Math.min(1, value / total) * c : 0;
    return `<div class="st-card sp-card sp-gauge" style="${q(tone)}"><svg viewBox="0 0 50 50" aria-hidden="true"><circle class="sp-track" cx="25" cy="25" r="19"/>${len ? `<circle class="sp-arc" cx="25" cy="25" r="19" style="--c:${c.toFixed(1)};--i:0" stroke-dasharray="${Math.max(0.1, len).toFixed(2)} ${c.toFixed(2)}" transform="rotate(-90 25 25)"/>` : ''}</svg>
    <div><b>${fmtInt(value)}</b><span>${esc(label)}</span>${hint ? `<span class="sr-only">${esc(hint)}</span>` : ''}</div></div>`;
}
export const monthName = (ym, style) => {
    const [y, m] = ym.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleString(getFormatLocale(), { month: style }).replace('.', '');
};
export function monthCaption(months, vals, i) {
    const ym = months[i], last = months[months.length - 1];
    const name = monthName(ym, 'long');
    return t('pages.stats.kpi.prev', { month: ym.slice(0, 4) === last.slice(0, 4) ? name : `${name} ${ym.slice(0, 4)}`, n: fmtInt(vals[i]) });
}
export function monthsHTML(title, vals, months, tone) {
    const max = Math.max(1, ...vals), last = vals.length - 1, paged = vals.length > 12;
    const arrow = (dir, key, d) => `<button type="button" data-sp-page="${dir}" aria-label="${esc(t(key))}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg></button>`;
    const cols = vals.map((v, i) => {
        const year = paged && (!i || months[i].endsWith('-01')) ? `<small>${months[i].slice(0, 4)}</small>` : '';
        return `<button type="button" class="sp-m" data-sp-month="${i}" aria-pressed="${i === last}" aria-label="${esc(monthCaption(months, vals, i))}"><span class="sp-m-b"><i style="height:${((v / max) * 100).toFixed(2)}%"></i></span><span class="sp-m-n">${esc(monthName(months[i], 'short').slice(0, 3))}${year}</span></button>`;
    }).join('');
    return cardHTML(`<div class="sp-h sp-h-ctl"><div><h3>${esc(title)}</h3><small data-sp-cap aria-live="polite">${esc(monthCaption(months, vals, last))}</small></div>${paged ? `<div class="sp-pages">${arrow(-1, 'pages.stats.earlier', 'm14 6-6 6 6 6')}${arrow(1, 'pages.stats.later', 'm10 6 6 6-6 6')}</div>` : ''}</div>
    <div class="sp-scroll"><div class="sp-cols" style="--n:${vals.length}">${cols}</div></div>`, `data-sp-months="${months.join(',')}" data-vals="${vals.join(',')}" style="${q(tone)}"`);
}
export function bindMonths(card) {
    const vals = card.dataset.vals.split(',').map(Number), months = card.dataset.spMonths.split(',');
    const box = card.querySelector('.sp-scroll'), cap = card.querySelector('[data-sp-cap]');
    const cols = [...card.querySelectorAll('[data-sp-month]')], pages = [...card.querySelectorAll('[data-sp-page]')];
    let cur = vals.length - 1;
    const select = (i) => {
        cols[cur].setAttribute('aria-pressed', 'false');
        cur = Math.max(0, Math.min(vals.length - 1, i));
        cols[cur].setAttribute('aria-pressed', 'true');
        cap.textContent = monthCaption(months, vals, cur);
    };
    const edges = () => {
        if (!pages.length)
            return;
        pages[0].disabled = box.scrollLeft < 2;
        pages[1].disabled = box.scrollWidth - box.clientWidth - box.scrollLeft < 2;
    };
    cols.forEach((c, i) => { c.onclick = () => select(i); });
    pages.forEach((b) => {
        b.onclick = () => {
            const dir = Number(b.dataset.spPage), calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            select(cur + dir * 12);
            box.scrollBy({ left: dir * box.clientWidth, behavior: calm ? 'auto' : 'smooth' });
        };
    });
    box.addEventListener('scroll', edges, { passive: true });
    box.scrollLeft = box.scrollWidth;
    edges();
}
