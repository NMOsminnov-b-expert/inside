import { t } from '../localization/index.js';
import { esc } from './dom.js';
export const SIZES = { a4: [595, 842], a3: [842, 1191] };
const M = 28, PAD = 3, FONT = 7.5, MIN_TEXT = 46, MAX_WORD = 90, MAX_VALUE = 220;
let ctx;
function measure(s, bold) {
    if (ctx === undefined) {
        try {
            ctx = /jsdom/i.test(navigator.userAgent) ? null : document.createElement('canvas').getContext('2d');
        }
        catch {
            ctx = null;
        }
    }
    if (!ctx)
        return s.length * FONT * (bold ? 0.62 : 0.56);
    ctx.font = `${bold ? 700 : 400} ${FONT}px "DejaVu Sans", Verdana, sans-serif`;
    return ctx.measureText(s).width;
}
export const avail = (size, orient) => (orient === 'portrait' ? SIZES[size][0] : SIZES[size][1]) - 2 * M;
export function measureColumns(heads, values) {
    return heads.map((h, c) => {
        const vals = values.map((r) => String(r[c] ?? '')).filter(Boolean);
        const lengths = vals.map((v) => measure(v)).sort((a, b) => a - b);
        const typical = lengths.length ? lengths[Math.floor(lengths.length * 0.9)] : 0;
        const headWord = Math.max(0, ...String(h).split(' ').filter(Boolean).map((w) => measure(w, true)));
        if (vals.some((v) => v.includes(' '))) {
            const word = Math.max(0, ...vals.flatMap((v) => v.split(' ').filter(Boolean)).map((w) => Math.min(measure(w), MAX_WORD)));
            const min = Math.max(MIN_TEXT, headWord, word) + PAD * 2;
            return { min, need: Math.max(min, Math.min(typical, MAX_VALUE) + PAD * 2), text: true };
        }
        const w = Math.max(headWord, Math.min(lengths.at(-1) || 0, MAX_VALUE)) + PAD * 2;
        return { min: w, need: w, text: false };
    });
}
const sum = (a) => a.reduce((s, x) => s + x, 0);
export function widthsOn(ms, W) {
    const minSum = sum(ms.map((m) => m.min)), needSum = sum(ms.map((m) => m.need));
    if (needSum <= W)
        return ms.map((m) => (m.need * W) / needSum);
    if (minSum > W)
        return ms.map((m) => (m.min * W) / minSum);
    const gap = needSum - minSum;
    return ms.map((m) => m.min + ((W - minSum) * (m.need - m.min)) / gap);
}
export function fitOn(ms, W) {
    const inside = [], off = [];
    let acc = 0;
    ms.forEach((m, i) => { if (!off.length && acc + m.min <= W) {
        inside.push(i);
        acc += m.min;
    }
    else
        off.push(i); });
    return { inside, off };
}
export function partsOn(ms, key, W) {
    const parts = [];
    let cur = [key], width = ms[key].min;
    ms.forEach((m, c) => {
        if (c === key)
            return;
        if (cur.length > 1 && width + m.min > W) {
            parts.push(cur);
            cur = [key];
            width = ms[key].min;
        }
        cur.push(c);
        width += m.min;
    });
    parts.push(cur);
    return parts;
}
export const sheetName = (size, orient) => t(`pages.exp.pdf.sheet.${orient}`, { size: size.toUpperCase() });
const fitsAll = (ms, size, orient) => sum(ms.map((m) => m.min)) <= avail(size, orient);
export const ZOOM = [1, 1.5, 2, 3, 4];
export function zoomHTML(z) {
    return `<div class="xpd-seg xpd-zoom" role="group" aria-label="${t('pages.exp.pdf.zoom')}"><button type="button" data-pdfzoom="out" title="${t('pages.exp.pdf.zoomOut')}" ${z <= ZOOM[0] ? 'disabled' : ''}>−</button><button type="button" data-pdfzoom="fit" title="${t('pages.exp.pdf.zoomFit')}">${Math.round(z * 100)}%</button><button type="button" data-pdfzoom="in" title="${t('pages.exp.pdf.zoomIn')}" ${z >= ZOOM[ZOOM.length - 1] ? 'disabled' : ''}>+</button></div>`;
}
export function pdfSheetHTML(p) {
    const { sheet } = p;
    const ms = measureColumns(p.heads, p.rows);
    const W = avail(sheet.size, sheet.orient);
    const z = p.zoom || 1;
    const [PW, PH] = sheet.orient === 'portrait' ? SIZES[sheet.size] : [...SIZES[sheet.size]].reverse();
    const keyIdx = Math.max(0, p.keys.indexOf(sheet.key));
    const names = (idx) => idx.map((i) => `«${esc(p.heads[i])}»`).join(', ');
    const where = sheetName(sheet.size, sheet.orient);
    const seg = (attr, cur, opts) => `<div class="xpd-seg">${opts.map(([v, l]) => `<button type="button" ${attr}="${v}" aria-pressed="${cur === v}">${l}</button>`).join('')}</div>`;
    const tools = `<div class="xpd-pdft">
    <div class="xpd-orient">${['portrait', 'landscape'].map((o) => `<button type="button" data-pdfo="${o}" class="${o}" aria-pressed="${sheet.orient === o}"><i></i>${t(`pages.exp.pdf.${o}`)}</button>`).join('')}</div>
    ${seg('data-pdfsize', sheet.size, [['a4', 'A4'], ['a3', 'A3']])}
    ${seg('data-pdfsplit', sheet.split ? '1' : '0', [['0', t('pages.exp.pdf.oneWide')], ['1', t('pages.exp.pdf.split')]])}
    ${zoomHTML(z)}
    ${sheet.split ? `<label class="xpd-pdfkey">${t('pages.exp.pdf.repeat')} <select data-pdfkey>${p.keys.map((k, i) => `<option value="${esc(k)}" ${i === keyIdx ? 'selected' : ''}>${esc(p.heads[i])}</option>`).join('')}</select></label>` : ''}
  </div>`;
    const say = (cls, ic, html, acts = '') => `<div class="xpd-say ${cls}"><span class="ic">${ic}</span><div>${html}${acts ? `<div class="acts">${acts}</div>` : ''}</div></div>`;
    let msg, sheets;
    if (sheet.split) {
        const parts = partsOn(ms, keyIdx, W);
        msg = parts.length < 2
            ? say('ok', '✓', t('pages.exp.pdf.splitNone', { sheet: where }), `<button type="button" class="btn" data-pdfact="one">${t('pages.exp.pdf.oneWide')}</button>`)
            : say('info', '⇆', t('pages.exp.pdf.splitInfo', { n: parts.length, key: esc(p.heads[keyIdx]) }));
        const per = parts.length > 1 ? 2 : 1;
        const k = Math.min(1.2, (p.stageW - 40 - (per - 1) * 18) / per / PW) * z;
        sheets = parts.map((cols, bi) => {
            const pm = cols.map((i) => ms[i]);
            const w = widthsOn(pm, W);
            return paper(p, cols, w, new Set(), k, PW, PH, W, parts.length > 1 ? t('pages.exp.pdf.partN', { i: bi + 1, n: parts.length }) : where, parts.length > 1 ? cols[0] : -1);
        }).join('');
    }
    else {
        const { inside, off } = fitOn(ms, W);
        const w = [...widthsOn(inside.map((i) => ms[i]), W), ...off.map((i) => ms[i].min)];
        const cols = [...inside, ...off];
        if (off.length) {
            const other = sheet.orient === 'landscape' ? 'portrait' : 'landscape';
            const a3o = fitsAll(ms, 'a3', sheet.orient) ? sheet.orient : 'landscape';
            const n = partsOn(ms, keyIdx, W).length;
            const acts = [
                fitsAll(ms, sheet.size, other) ? `<button type="button" class="btn" data-pdfact="turn">${t('pages.exp.pdf.turn')} <small>${t('pages.exp.pdf.allFit')}</small></button>` : '',
                sheet.size === 'a4' && fitsAll(ms, 'a3', a3o) ? `<button type="button" class="btn" data-pdfact="a3" data-o="${a3o}">${t('pages.exp.pdf.take', { sheet: sheetName('a3', a3o) })} <small>${t('pages.exp.pdf.allFit')}</small></button>` : '',
                `<button type="button" class="btn" data-pdfact="split">${t('pages.exp.pdf.splitN', { n })}</button>`,
                `<button type="button" class="btn" data-pdfact="drop" data-keys="${esc(off.map((i) => p.keys[i]).join('|'))}">${t('pages.exp.pdf.dropOff')}</button>`,
            ].join('');
            msg = say('bad', '!', t('pages.exp.pdf.off', { sheet: where, list: names(off) }), acts);
        }
        else {
            const wrapped = inside.filter((i, j) => ms[i].text && w[j] + 0.5 < ms[i].need);
            msg = wrapped.length ? say('ok', '✓', t('pages.exp.pdf.fitsWrap', { sheet: where, list: names(wrapped) })) : say('ok', '✓', t('pages.exp.pdf.fits', { sheet: where }));
        }
        const offW = sum(off.map((i) => ms[i].min));
        const k = Math.min(1.2, (p.stageW - 40) / (PW + offW)) * z;
        sheets = paper(p, cols, w, new Set(off), k, PW, PH, W, where, -1);
    }
    return `${tools}${msg}<div class="xpd-sheets">${sheets}</div>`;
}
function paper(p, cols, w, off, k, PW, PH, W, cap, key) {
    const tableW = sum(w);
    const offW = Math.max(0, tableW - W);
    const cls = (i) => (off.has(i) ? 'off' : i === key ? 'key' : '');
    const head = cols.map((i, j) => `<th class="${cls(i)}" style="width:${w[j].toFixed(1)}px;${off.has(i) ? '' : p.headStyle(i)}">${esc(p.heads[i])}</th>`).join('');
    const body = p.rows.slice(0, 40).map((r, ri) => {
        const b = p.bands(ri);
        return `${b ? `<tr><td colspan="${cols.length}" class="band" style="background:${b.fill};color:${b.ink}">${b.html}</td></tr>` : ''}<tr>${cols.map((i) => `<td class="${cls(i)} ${p.num[i] ? 'n' : ''}" style="${off.has(i) ? '' : p.cellStyle(i, ri)}">${esc(r[i] ?? '')}</td>`).join('')}</tr>`;
    }).join('');
    return `<div class="xpd-sheetw"><div class="xpd-sheet" style="width:${PW * k}px;height:${PH * k}px;margin-right:${offW * k}px">
    <div class="xpd-pg" style="left:${M * k}px;top:${M * k}px;width:${W}px;transform:scale(${k})">
      <h4>${esc(p.title)}</h4><div class="xpd-pmeta">${esc(p.meta)}</div>
      <table style="width:${tableW}px"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table>
      ${offW ? `<div class="xpd-edge" style="left:${W + M}px;top:${-M}px;height:${PH}px"><span>${t('pages.exp.pdf.edge')}</span></div><div class="xpd-offl" style="left:${W + M + 6}px;top:${-M + 6}px">${t('pages.exp.pdf.offLabel')}</div>` : ''}
    </div></div><div class="xpd-sheetcap">${cap}</div></div>`;
}
