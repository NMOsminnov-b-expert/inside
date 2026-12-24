import { esc } from './dom.js';
import { plural } from './fmt.js';
import { t } from '../localization/index.js';
import { openLayer } from './layers.js';
import { pdfSheetHTML, zoomHTML, ZOOM } from './pdfSheet.js';
import { isPhoneWidth } from '../shell/phoneStyles.js';
export const countLabel = (key, n) => plural(n, t(`pages.exp.${key}.one`, { n }), t(`pages.exp.${key}.few`, { n }), t(`pages.exp.${key}.many`, { n }));
const calm = () => typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const PAL = {
    blue: ['#dbe9fb', '#1d5fae'], green: ['#dcf1e3', '#1f7a45'], amber: ['#fdf0d5', '#9a6a12'], rose: ['#fbe1e1', '#a33232'],
    violet: ['#ece3fa', '#6a3fb0'], teal: ['#d8f1ee', '#0f6f63'], slate: ['#e7ecf2', '#4a5a6c'],
};
const AUTO = ['blue', 'green', 'amber', 'violet', 'teal', 'rose', 'slate'];
const mix = (hex, w, k) => {
    const n = parseInt(hex.slice(1), 16);
    return '#' + [n >> 16, (n >> 8) & 255, n & 255].map((x) => Math.round(x + (w - x) * k).toString(16).padStart(2, '0')).join('');
};
const own = (hex) => [mix(hex, 255, 0.78), mix(hex, 0, 0.25)];
const tintOf = (fill) => mix(fill, 255, 0.45);
const STORE = 'inside.export.';
const load = (key) => { try {
    return JSON.parse(localStorage.getItem(STORE + key) || 'null');
}
catch {
    return null;
} };
const save = (key, v) => { try {
    localStorage.setItem(STORE + key, JSON.stringify(v));
}
catch { } };
export const exportStore = { load, save };
const FORMATS = [
    { k: 'xlsx', icon: 'XLSX', tone: '#1f7a45' },
    { k: 'csv', icon: 'CSV', tone: '#5d7c9c' },
    { k: 'pdf', icon: 'PDF', tone: '#c4342d' },
];
export async function csvSample(apiPostText, parseCsv, path, body, columns) {
    const text = await apiPostText(path, { ...body, format: 'csv', columns: columns.map((c) => ({ key: c.key, label: c.label })) });
    const [, ...lines] = parseCsv(text);
    return lines.filter((l) => l.some(Boolean)).map((l) => Object.fromEntries(columns.map((c, i) => [c.key, l[i] ?? ''])));
}
export function openExportDialog(o) {
    if (isPhoneWidth()) {
        let sheet = null, dropped = false;
        import('./exportSheet.js').then((m) => { if (!dropped)
            sheet = m.openExportSheet(o); });
        return { close: () => { dropped = true; sheet?.close(); } };
    }
    const saved = load(o.storeKey) || {};
    const E = {
        fmt: saved.fmt || 'xlsx',
        scope: o.counts.selected ? 'selected' : o.counts.all == null && o.counts.page ? 'page' : 'all',
        src: saved.src === 'own' ? 'own' : 'screen',
        order: (saved.order || []).filter((k) => o.columns.some((c) => c.key === k)),
        on: new Set((saved.on || o.screen).filter((k) => o.columns.some((c) => c.key === k))),
        names: saved.names || {},
        colors: saved.colors || {},
        custom: saved.custom || [],
        sort: o.order === false ? [] : (saved.sort || []).filter((s) => o.columns.some((c) => c.key === s.k)),
        group: o.order === false ? null : (o.columns.some((c) => c.key === saved.group && c.cat) ? saved.group : null),
        valColors: saved.valColors || {},
        paint: saved.paint !== false,
        opts: Object.fromEntries((o.options || []).map((x) => [x.key, saved.opts?.[x.key] ?? x.value])),
        pdf: { size: 'a4', orient: 'landscape', split: false, key: null, ...o.pdfDefaults, ...(saved.pdf || {}) },
    };
    const sheetOn = () => E.fmt === 'pdf' && o.sheet !== false;
    let turned = false;
    E.custom.forEach((hex, i) => { PAL[`my${i}`] = own(hex); });
    if (!E.order.length)
        E.order = [...o.screen, ...o.columns.map((c) => c.key).filter((k) => !o.screen.includes(k))];
    else
        o.columns.forEach((c) => { if (!E.order.includes(c.key))
            E.order.push(c.key); });
    const byK = (k) => o.columns.find((c) => c.key === k);
    const label = (c) => E.names[c.key] || c.label;
    const cols = () => (E.src === 'screen' ? o.screen : E.order.filter((k) => E.on.has(k))).map(byK).filter(Boolean);
    const value = (c, row) => {
        let v = o.text(c.key, row) ?? '';
        (o.options || []).forEach((x) => { if (E.opts[x.key] && x.apply)
            v = x.apply(c.key, v, row); });
        return v;
    };
    const num = (v) => { const n = parseFloat(String(v).replace(/\s| /g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
    const sortMark = (k) => { const i = E.sort.findIndex((s) => s.k === k); return i < 0 ? '' : `${E.sort[i].dir === 'asc' ? '↑' : '↓'}${E.sort.length > 1 ? i + 1 : ''}`; };
    const groupValues = (rows) => {
        const m = new Map();
        rows.forEach((r) => { const v = value(byK(E.group), r) || '—'; m.set(v, (m.get(v) || 0) + 1); });
        return [...m.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'ru'));
    };
    const valPaint = (v, i) => PAL[E.valColors[v] || AUTO[i % AUTO.length]] || PAL.slate;
    function ordered(rows) {
        if (!E.sort.length)
            return rows;
        return [...rows].sort((a, b) => {
            for (const s of E.sort) {
                const c = byK(s.k);
                const x = value(c, a), y = value(c, b);
                const nx = c.num ? num(x) : null, ny = c.num ? num(y) : null;
                const d = nx != null && ny != null ? nx - ny : String(x).localeCompare(String(y), 'ru');
                if (d)
                    return s.dir === 'desc' ? -d : d;
            }
            return 0;
        });
    }
    let loaded = null;
    const sampleRows = () => {
        if (o.loadSample)
            return loaded || [];
        const all = o.sample() || [];
        return E.scope === 'selected' && o.selectedSample ? o.selectedSample() : all;
    };
    let closed = false;
    const back = document.createElement('div');
    back.className = 'xpd-back';
    const dlg = document.createElement('div');
    dlg.className = o.locked ? 'xpd xpd-report' : 'xpd';
    dlg.setAttribute('role', 'dialog');
    dlg.setAttribute('aria-modal', 'true');
    dlg.setAttribute('aria-label', t('pages.exp.title'));
    document.body.append(back, dlg);
    const sideHTML = () => {
        const scopes = [['all', 'pages.exp.scope.all', o.counts.all], ['page', 'pages.exp.scope.page', o.counts.page], ['selected', 'pages.exp.scope.selected', o.counts.selected]]
            .filter(([, , n]) => n != null);
        return `<div class="xpd-h xpd-ani" style="--i:0"><h3>${t('pages.exp.title')}</h3><button type="button" class="xpd-x" data-x aria-label="${t('pages.exp.close')}">×</button></div>
    <div class="xpd-b">
      <section class="xpd-ani" style="--i:1"><div class="xpd-cap">${t('pages.exp.format')}</div><div class="xpd-fmts" role="radiogroup" aria-label="${t('pages.exp.format')}">
        ${FORMATS.map((f) => `<button type="button" role="radio" class="xpd-fmt" data-fmt="${f.k}" aria-checked="${E.fmt === f.k}"><span class="xpd-ic" style="--c:${f.tone}">${f.icon}</span><b>${t(`pages.exp.fmt.${f.k}`)}</b><small>${t(`pages.exp.fmt.${f.k}.hint`)}</small></button>`).join('')}</div></section>
      <section class="xpd-ani" style="--i:2"><div class="xpd-cap">${t('pages.exp.what')}</div><div class="xpd-scope" role="radiogroup">
        ${scopes.map(([k, l, n]) => `<label class="xpd-opt ${E.scope === k ? 'on' : ''} ${n ? '' : 'dis'}"><input type="radio" name="xpd-scope" data-scope="${k}" ${E.scope === k ? 'checked' : ''} ${n ? '' : 'disabled'}><span>${t(l)}</span><b>${n}</b></label>`).join('')}
        ${o.context?.length ? `<div class="xpd-ctx">${o.context.map((x) => `<span>${esc(x)}</span>`).join('')}</div>` : ''}<div class="xpd-ctx" data-lookchips></div></div></section>
      ${o.locked ? '' : `<section class="xpd-ani" style="--i:3"><div class="xpd-cap">${t('pages.exp.columns')}<button type="button" class="xpd-link" data-reset ${E.src === 'screen' ? 'hidden' : ''}>${t('pages.exp.asScreen')}</button></div>
        <div class="xpd-src" role="radiogroup"><button type="button" role="radio" data-src="screen" aria-checked="${E.src === 'screen'}">${t('pages.exp.asScreen')}</button><button type="button" role="radio" data-src="own" aria-checked="${E.src === 'own'}">${t('pages.exp.ownSet')}</button></div>
        <div data-colbox></div></section>`}
      ${o.options?.length ? `<section class="xpd-ani" style="--i:4"><div class="xpd-cap">${t('pages.exp.inFile')}</div>${o.options.map((x) => `<label class="xpd-check"><span class="xpd-sw"><input type="checkbox" data-xopt="${x.key}" ${E.opts[x.key] ? 'checked' : ''}><i></i></span>${esc(x.label)}</label>`).join('')}</section>` : ''}
    </div>
    <div class="xpd-error" data-export-error role="alert"></div>
    <div class="xpd-f xpd-ani" style="--i:5"><div class="xpd-meta" data-meta></div><button type="button" class="btn btn-primary xpd-go" data-go><span class="xpd-fill"></span><span data-golbl></span></button></div>`;
    };
    function colListHTML() {
        if (E.src === 'screen') {
            return `<div class="xpd-list is-screen">${o.screen.map((k) => byK(k)).filter(Boolean).map((c) => `<div class="xpd-item"><span class="xpd-l">${esc(c.label)}</span><small>${t('pages.exp.fromScreen')}</small></div>`).join('')}</div>`;
        }
        const on = E.order.filter((k) => E.on.has(k)), off = E.order.filter((k) => !E.on.has(k));
        const row = (k) => {
            const c = byK(k);
            if (!c)
                return '';
            const isOn = E.on.has(k);
            const p = PAL[E.colors[k]];
            const diff = isOn !== o.screen.includes(k);
            return `<div class="xpd-item ${isOn ? '' : 'off'}" data-item="${k}">
        <span class="xpd-grip" ${isOn ? 'data-grip' : ''} aria-hidden="true"></span>
        <span class="xpd-nm"><span class="xpd-l ${E.names[k] ? 'renamed' : ''}" data-rename="${k}" title="${t('pages.exp.renameHint')}">${esc(label(c))}</span>
          ${E.names[k] ? `<span class="xpd-orig">${t('pages.exp.was', { name: c.label })} <button type="button" data-unname="${k}">${t('pages.exp.restore')}</button></span>` : ''}
          ${diff ? `<span class="xpd-diff">${t(isOn ? 'pages.exp.notOnScreen' : 'pages.exp.onScreen')}</span>` : ''}</span>
        ${isOn && o.order !== false ? `<button type="button" class="xpd-ico ${sortMark(k) ? 'act' : ''}" data-sortbtn="${k}" title="${t('pages.exp.sortHint')}" aria-label="${t('pages.exp.sortBy', { name: c.label })}">${sortMark(k) || '↕'}</button>` : ''}
        ${isOn && c.cat && o.order !== false ? `<button type="button" class="xpd-ico ${E.group === k ? 'act' : ''}" data-groupby="${k}" aria-pressed="${E.group === k}" title="${t('pages.exp.groupHint')}" aria-label="${t('pages.exp.groupBy', { name: c.label })}">▤</button>` : ''}
        ${isOn ? `<button type="button" class="xpd-ico" data-renbtn="${k}" title="${t('pages.exp.renameHint')}" aria-label="${t('pages.exp.rename', { name: c.label })}">✎</button>
        <button type="button" class="xpd-ico ${p ? 'set' : ''}" data-color="${k}" title="${t('pages.exp.colorHint')}" aria-label="${t('pages.exp.color', { name: c.label })}"><span class="xpd-dot" style="${p ? `--dc:${p[0]};--dk:${p[1]}` : ''}"></span></button>` : ''}
        <label class="xpd-sw"><input type="checkbox" data-tog="${k}" ${isOn ? 'checked' : ''} aria-label="${esc(c.label)}"><i></i></label></div>
        ${E.group === k && isOn ? legendHTML() : ''}`;
        };
        return `<div class="xpd-list"><div class="xpd-grp">${t('pages.exp.inFileN', { n: on.length })}</div>${on.map(row).join('')}<div class="xpd-grp">${t('pages.exp.skipN', { n: off.length })}</div>${off.map(row).join('')}</div>`;
    }
    function legendHTML() {
        const vals = groupValues(sampleRows());
        return `<div class="xpd-legend"><div class="xpd-lg-h">${t('pages.exp.groups', { name: label(byK(E.group)), n: vals.length })}
        <label class="xpd-check sm"><span class="xpd-sw"><input type="checkbox" data-paint ${E.paint ? 'checked' : ''}><i></i></span>${t('pages.exp.paintRows')}</label></div>
      ${vals.map(([v, n], i) => { const p = valPaint(v, i); return `<button type="button" class="xpd-lg-v" data-valcolor="${esc(v)}" style="--dc:${p[0]};--dk:${p[1]}" title="${t('pages.exp.groupColor')}"><span class="sq"></span><span class="tx">${esc(v)}</span><span class="n">${n}</span></button>`; }).join('')}
      <div class="xpd-lg-note">${t('pages.exp.groupsNote')}</div></div>`;
    }
    let zoom = 1;
    function previewHTML() {
        const html = paperHTML();
        if (sheetOn() || html.startsWith('<div class="xpd-wait"'))
            return html;
        const st = dlg.querySelector('[data-stage]');
        const w = st ? st.clientWidth - 44 : 0;
        return `<div class="xpd-pdft">${zoomHTML(zoom)}</div><div class="xpd-zoomed" style="zoom:${zoom}${w > 0 ? `;width:${w}px` : ''}">${html}</div>`;
    }
    function paperHTML() {
        if (o.loadSample && !loaded)
            return `<div class="xpd-wait">${t('pages.exp.loadingPreview')}</div>`;
        const cs = cols();
        const all = ordered(sampleRows());
        const gv = E.group ? groupValues(all) : [];
        const gIdx = new Map(gv.map(([v], i) => [v, i]));
        let rows = all;
        if (E.group) {
            const seen = new Map();
            rows = [...all].sort((a, b) => gIdx.get(value(byK(E.group), a) || '—') - gIdx.get(value(byK(E.group), b) || '—'))
                .filter((r) => { const v = value(byK(E.group), r) || '—'; const n = (seen.get(v) || 0) + 1; seen.set(v, n); return n <= 3; });
        }
        else
            rows = all.slice(0, 16);
        const head = (c) => { const p = PAL[E.colors[c.key]]; return p ? `background:${p[0]};color:${p[1]}` : ''; };
        const tone = (c, r) => {
            if (E.group && E.paint) {
                const v = value(byK(E.group), r) || '—';
                return `background:${tintOf(valPaint(v, gIdx.get(v))[0])}`;
            }
            const p = PAL[E.colors[c.key]];
            return p ? `background:${tintOf(p[0])}` : '';
        };
        const bandOf = (r, prev) => {
            if (!E.group)
                return null;
            const v = value(byK(E.group), r) || '—';
            if (prev === v)
                return null;
            const p = valPaint(v, gIdx.get(v));
            return { v, html: `${esc(label(byK(E.group)))}: <b>${esc(v)}</b> · ${gv[gIdx.get(v)][1]}`, p };
        };
        if (E.fmt === 'csv') {
            const q = (s) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);
            const line = (arr, cls) => arr.map((x) => `<span class="${cls || ''}">${esc(q(String(x)))}</span>`).join('<span class="sep">;</span>');
            const lines = [line(cs.map(label), 'hdr'), ...rows.map((r) => line(cs.map((c) => value(c, r))))];
            return `<div class="xpd-paper xpd-csv">${lines.map((l, i) => `<span class="ln">${i + 1}</span>${l}`).join('\n')}</div>`;
        }
        if (sheetOn()) {
            const pr = E.group ? rows : all.slice(0, 60);
            let prev = null;
            const bands = pr.map((r) => { const b = bandOf(r, prev); if (b)
                prev = b.v; return b ? { html: b.html, fill: b.p[0], ink: b.p[1] } : null; });
            return pdfSheetHTML({
                sheet: { ...E.pdf, key: cs.some((c) => c.key === E.pdf.key) ? E.pdf.key : cs[0]?.key },
                heads: cs.map(label), keys: cs.map((c) => c.key), num: cs.map((c) => !!c.num),
                rows: pr.map((r) => cs.map((c) => value(c, r))),
                cellStyle: (i, ri) => tone(cs[i], pr[ri]), headStyle: (i) => head(cs[i]), bands: (ri) => bands[ri],
                title: o.title, meta: `${new Date().toLocaleDateString('ru-RU')} · ${o.counts[E.scope] ?? o.counts.all ?? ''}`,
                stageW: dlg.querySelector('[data-stage]')?.clientWidth || 800, zoom,
            });
        }
        if (E.fmt === 'pdf') {
            let prev = null;
            const body = rows.map((r) => {
                const b = bandOf(r, prev);
                if (b)
                    prev = b.v;
                return `${b ? `<tr><td colspan="${cs.length}" style="background:${b.p[0]};color:${b.p[1]};font-weight:600">${b.html}</td></tr>` : ''}<tr>${cs.map((c) => `<td style="${c.num ? 'text-align:right;' : ''}${tone(c, r)}">${esc(value(c, r))}</td>`).join('')}</tr>`;
            }).join('');
            return `<div class="xpd-paper xpd-pdf"><h4>${esc(o.title)}</h4><div class="xpd-pmeta">${new Date().toLocaleDateString('ru-RU')} · ${o.counts[E.scope] ?? o.counts.all}</div>
        <table><thead><tr>${cs.map((c) => `<th style="${head(c)}">${esc(label(c))}${sortMark(c.key) ? ` ${sortMark(c.key)}` : ''}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table></div>`;
        }
        const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
        let cells = `<div class="hd"></div>${cs.map((c, i) => `<div class="hd">${letters[i] || ''}</div>`).join('')}`;
        let rn = 1;
        const rowOf = (inner) => `<div class="rn">${rn++}</div>${inner}`;
        cells += rowOf(cs.map((c) => `<div class="h" style="${head(c)}">${esc(label(c))}${sortMark(c.key) ? ` <span class="sm">${sortMark(c.key)}</span>` : ''}</div>`).join(''));
        let prev = null;
        rows.forEach((r) => {
            const b = bandOf(r, prev);
            if (b) {
                prev = b.v;
                cells += rowOf(`<div class="band" style="grid-column:span ${cs.length};background:${b.p[0]};color:${b.p[1]}">${b.html}</div>`);
            }
            cells += rowOf(cs.map((c) => `<div class="${c.num ? 'num' : ''}" style="${tone(c, r)}">${esc(value(c, r))}</div>`).join(''));
        });
        const tpl = `30px ${cs.map((c) => `minmax(${c.num ? 70 : 90}px,${c.num ? 0.7 : 1.4}fr)`).join(' ')}`;
        return `<div class="xpd-paper xpd-xl"><div class="xpd-xltop">▦ ${esc(o.title)}.xlsx</div><div class="xpd-xlg" style="grid-template-columns:${tpl}">${cells}</div></div>`;
    }
    dlg.innerHTML = `<div class="xpd-side">${sideHTML()}</div><div class="xpd-prev"><div class="xpd-ph xpd-ani" style="--i:2" data-ph></div><div class="xpd-stage" data-stage></div></div>`;
    const $ = (s) => dlg.querySelector(s);
    const $$ = (s) => [...dlg.querySelectorAll(s)];
    function renderSide() {
        if (o.locked)
            return;
        $('[data-colbox]').innerHTML = colListHTML();
        $('[data-reset]').hidden = E.src === 'screen';
        $$('[data-src]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.src === E.src)));
        bindDrag();
    }
    function renderPreview() {
        $('[data-export-error]').textContent = '';
        const st = $('[data-stage]');
        const keep = st.scrollTop;
        st.innerHTML = previewHTML();
        st.scrollTop = keep;
        if (turned && !calm())
            $$('.xpd-sheet').forEach((x) => x.animate?.([{ transform: 'rotate(-7deg) scale(.95)' }, { transform: 'none' }], { duration: 520, easing: 'cubic-bezier(.2,.9,.25,1.08)' }));
        turned = false;
        const rowCount = countLabel('rowsN', o.counts[E.scope] ?? o.counts.all ?? '…');
        const colCount = countLabel('colsN', cols().length);
        $('[data-ph]').innerHTML = `<span>${t('pages.exp.preview')}</span><b>${t(`pages.exp.fmt.${E.fmt}`)}</b><span class="sp"></span><span>${t('pages.exp.previewMeta', { rows: rowCount, cols: colCount })}</span>`;
        $('[data-meta]').innerHTML = `<b>${rowCount}</b><br>${o.locked ? esc(o.title) : E.src === 'screen' ? t('pages.exp.asScreenLower') : t('pages.exp.ownSetN', { cols: colCount })}`;
        $('[data-golbl]').textContent = t('pages.exp.download', { fmt: E.fmt });
        $('[data-lookchips]').innerHTML = [
            E.group ? `<span>${t('pages.exp.chipGroups', { name: label(byK(E.group)) })}</span>` : '',
            E.sort.length ? `<span>${t('pages.exp.chipSort', { list: E.sort.map((s) => `${label(byK(s.k))} ${s.dir === 'asc' ? '↑' : '↓'}`).join(', ') })}</span>` : '',
        ].join('');
        persist();
    }
    const persist = () => save(o.storeKey, { fmt: E.fmt, src: E.src, order: E.order, on: [...E.on], names: E.names, colors: E.colors, custom: E.custom, sort: E.sort, group: E.group, valColors: E.valColors, paint: E.paint, opts: E.opts, pdf: E.pdf });
    const toOwn = () => { if (E.src === 'screen') {
        E.src = 'own';
        E.on = new Set(o.screen);
        E.order = [...o.screen, ...E.order.filter((k) => !o.screen.includes(k))];
    } };
    function flipList(change) {
        const before = new Map($$('[data-item]').map((x) => [x.dataset.item, x.getBoundingClientRect().top]));
        change();
        if (calm())
            return;
        $$('[data-item]').forEach((x) => {
            const was = before.get(x.dataset.item);
            if (was == null || x.classList.contains('lifted'))
                return;
            const dy = was - x.getBoundingClientRect().top;
            if (Math.abs(dy) > 1)
                x.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 380, easing: 'cubic-bezier(.2,.9,.25,1.08)' });
        });
    }
    function bindDrag() {
        const list = $('.xpd-list:not(.is-screen)');
        if (!list)
            return;
        list.onpointerdown = (e) => {
            const item = e.target.closest('[data-item]:not(.off)');
            if (!item || e.button > 0 || e.target.closest('button, input, label, .xpd-ren'))
                return;
            if (!e.target.closest('[data-grip]') && e.pointerType !== 'mouse')
                return;
            e.preventDefault();
            const startY = e.clientY;
            let started = false, grab = 0;
            const inList = (y) => y - list.getBoundingClientRect().top + list.scrollTop;
            const move = (ev) => {
                if (!started) {
                    if (Math.abs(ev.clientY - startY) < 4)
                        return;
                    started = true;
                    grab = inList(startY) - item.offsetTop;
                    item.classList.add('lifted');
                }
                const y = inList(ev.clientY) - grab + item.offsetHeight / 2;
                const peers = [...list.querySelectorAll('[data-item]:not(.off)')].filter((p) => p !== item);
                const next = peers.find((p) => y < p.offsetTop + p.offsetHeight / 2) || null;
                const anchor = next || (peers.length ? peers[peers.length - 1].nextElementSibling : null);
                if (item.nextElementSibling !== anchor && anchor !== item) {
                    const before = new Map(peers.map((p) => [p, p.getBoundingClientRect().top]));
                    if (next)
                        next.before(item);
                    else
                        peers[peers.length - 1].after(item);
                    if (!calm())
                        peers.forEach((p) => { const dy = before.get(p) - p.getBoundingClientRect().top; if (Math.abs(dy) > 1)
                            p.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.9,.25,1)' }); });
                    const shown = [...list.querySelectorAll('[data-item]:not(.off)')].map((x) => x.dataset.item);
                    E.order = [...shown, ...E.order.filter((k) => !shown.includes(k))];
                    renderPreview();
                }
                item.style.transform = `translateY(${inList(ev.clientY) - grab - item.offsetTop}px)`;
            };
            const up = () => {
                window.removeEventListener('pointermove', move);
                window.removeEventListener('pointerup', up);
                window.removeEventListener('pointercancel', up);
                if (!started)
                    return;
                const from = item.style.transform;
                item.style.transform = '';
                item.classList.remove('lifted');
                if (from && !calm())
                    item.animate([{ transform: from }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.2,.9,.25,1.08)' });
            };
            window.addEventListener('pointermove', move);
            window.addEventListener('pointerup', up);
            window.addEventListener('pointercancel', up);
        };
    }
    const pal = document.createElement('div');
    pal.className = 'xpd-pal';
    pal.setAttribute('role', 'dialog');
    document.body.append(pal);
    let palFor = null;
    function openPal(btn, target) {
        palFor = target;
        const cur = target.val != null ? E.valColors[target.val] : E.colors[target.k];
        const sw = (n) => `<button type="button" data-pal="${n}" class="${cur === n ? 'on' : ''}" style="--dc:${PAL[n][0]};--dk:${PAL[n][1]}" aria-label="${n}">${cur === n ? '✓' : 'Аа'}</button>`;
        pal.innerHTML = `<div class="ttl">${esc(target.val != null ? t('pages.exp.groupColorOf', { name: target.val }) : t('pages.exp.colorOf', { name: label(byK(target.k)) }))}</div>
      ${Object.keys(PAL).filter((n) => !n.startsWith('my')).map(sw).join('')}<button type="button" class="none ${cur ? '' : 'on'}" data-pal="" aria-label="${t('pages.exp.noColor')}">⌀</button>
      <div class="ttl">${t('pages.exp.myColors')}</div>${E.custom.map((_, i) => sw(`my${i}`)).join('')}
      <label class="add" title="${t('pages.exp.addColor')}"><input type="color" data-addc value="#2f83c4" aria-label="${t('pages.exp.addColor')}">＋</label>
      <div class="hint">${t(E.fmt === 'csv' ? 'pages.exp.csvNoColor' : 'pages.exp.colorWhere')}</div>`;
        const r = btn.getBoundingClientRect();
        const left = Math.max(8, Math.min(r.left - 60, innerWidth - 190));
        pal.style.left = `${left}px`;
        pal.style.top = `${Math.min(r.bottom + 6, innerHeight - 240)}px`;
        pal.style.transformOrigin = `${r.left - left + 12}px 0`;
        requestAnimationFrame(() => pal.classList.add('open'));
    }
    const closePal = () => { pal.classList.remove('open'); palFor = null; };
    function applyPal(n) {
        if (!palFor)
            return;
        if (palFor.val != null) {
            if (n)
                E.valColors[palFor.val] = n;
            else
                delete E.valColors[palFor.val];
        }
        else if (n)
            E.colors[palFor.k] = n;
        else
            delete E.colors[palFor.k];
        closePal();
        renderSide();
        renderPreview();
    }
    pal.addEventListener('click', (e) => { const b = e.target.closest('[data-pal]'); if (b)
        applyPal(b.dataset.pal); });
    pal.addEventListener('change', (e) => {
        if (!e.target.matches('[data-addc]'))
            return;
        E.custom.push(e.target.value);
        const k = `my${E.custom.length - 1}`;
        PAL[k] = own(e.target.value);
        applyPal(k);
    });
    function startRename(k) {
        toOwn();
        renderSide();
        const span = $(`[data-rename="${k}"]`);
        if (!span)
            return;
        const c = byK(k);
        const inp = document.createElement('input');
        inp.className = 'input xpd-ren';
        inp.value = label(c);
        inp.setAttribute('aria-label', t('pages.exp.rename', { name: c.label }));
        span.replaceWith(inp);
        inp.focus();
        inp.select();
        let done = false;
        const finish = (keep) => {
            if (done)
                return;
            done = true;
            const v = inp.value.trim();
            if (keep) {
                if (v && v !== c.label)
                    E.names[k] = v;
                else
                    delete E.names[k];
            }
            renderSide();
            renderPreview();
        };
        inp.onkeydown = (e) => { if (e.key === 'Enter') {
            e.preventDefault();
            finish(true);
        } if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            finish(false);
        } };
        inp.onblur = () => finish(true);
    }
    dlg.addEventListener('dblclick', (e) => { const r = e.target.closest('[data-rename]'); if (r)
        startRename(r.dataset.rename); });
    const setZoom = (z, at) => {
        const st = $('[data-stage]');
        const next = Math.min(ZOOM[ZOOM.length - 1], Math.max(ZOOM[0], z));
        if (next === zoom)
            return;
        const r = st.getBoundingClientRect();
        const ax = at ? at.x - r.left : st.clientWidth / 2, ay = at ? at.y - r.top : st.clientHeight / 2;
        const fx = (st.scrollLeft + ax) / zoom, fy = (st.scrollTop + ay) / zoom;
        zoom = next;
        st.innerHTML = previewHTML();
        st.scrollLeft = fx * zoom - ax;
        st.scrollTop = fy * zoom - ay;
    };
    const step = (dir) => ZOOM[Math.max(0, Math.min(ZOOM.length - 1, ZOOM.findIndex((v) => v >= zoom - 1e-6) + dir))];
    dlg.addEventListener('wheel', (e) => {
        if (!(e.ctrlKey || e.metaKey) || !e.target.closest('[data-stage]'))
            return;
        e.preventDefault();
        setZoom(zoom * Math.exp(-e.deltaY * 0.01), { x: e.clientX, y: e.clientY });
    }, { passive: false });
    dlg.addEventListener('click', (e) => {
        const tg = e.target;
        const zb = tg.closest('[data-pdfzoom]');
        if (zb) {
            const a = zb.dataset.pdfzoom;
            setZoom(a === 'fit' ? 1 : step(a === 'in' ? 1 : -1));
            return;
        }
        if (tg.closest('[data-x]'))
            return close();
        const f = tg.closest('[data-fmt]');
        if (f) {
            E.fmt = f.dataset.fmt;
            $$('[data-fmt]').forEach((b) => b.setAttribute('aria-checked', String(b === f)));
            renderPreview();
            return;
        }
        const s = tg.closest('[data-src]');
        if (s) {
            if (s.dataset.src === 'own')
                toOwn();
            else
                E.src = 'screen';
            flipList(renderSide);
            renderPreview();
            return;
        }
        if (tg.closest('[data-reset]')) {
            E.src = 'screen';
            E.names = {};
            E.colors = {};
            E.sort = [];
            E.group = null;
            renderSide();
            renderPreview();
            return;
        }
        const rb = tg.closest('[data-renbtn]');
        if (rb) {
            startRename(rb.dataset.renbtn);
            return;
        }
        const un = tg.closest('[data-unname]');
        if (un) {
            delete E.names[un.dataset.unname];
            renderSide();
            renderPreview();
            return;
        }
        const cb = tg.closest('[data-color]');
        if (cb) {
            e.stopPropagation();
            openPal(cb, { k: cb.dataset.color });
            return;
        }
        const vc = tg.closest('[data-valcolor]');
        if (vc) {
            e.stopPropagation();
            openPal(vc, { val: vc.dataset.valcolor });
            return;
        }
        const sb = tg.closest('[data-sortbtn]');
        if (sb) {
            const k = sb.dataset.sortbtn;
            const i = E.sort.findIndex((x) => x.k === k);
            if (i < 0)
                E.sort.push({ k, dir: 'asc' });
            else if (E.sort[i].dir === 'asc')
                E.sort[i].dir = 'desc';
            else
                E.sort.splice(i, 1);
            renderSide();
            renderPreview();
            return;
        }
        const gb = tg.closest('[data-groupby]');
        if (gb) {
            E.group = E.group === gb.dataset.groupby ? null : gb.dataset.groupby;
            flipList(renderSide);
            renderPreview();
            return;
        }
        const po = tg.closest('[data-pdfo]');
        if (po) {
            if (E.pdf.orient !== po.dataset.pdfo) {
                E.pdf.orient = po.dataset.pdfo;
                turned = true;
                renderPreview();
            }
            return;
        }
        const ps = tg.closest('[data-pdfsize]');
        if (ps) {
            E.pdf.size = ps.dataset.pdfsize;
            renderPreview();
            return;
        }
        const pm = tg.closest('[data-pdfsplit]');
        if (pm) {
            E.pdf.split = pm.dataset.pdfsplit === '1';
            renderPreview();
            return;
        }
        const pa = tg.closest('[data-pdfact]');
        if (pa) {
            const a = pa.dataset.pdfact;
            if (a === 'turn') {
                E.pdf.orient = E.pdf.orient === 'landscape' ? 'portrait' : 'landscape';
                turned = true;
            }
            else if (a === 'a3') {
                turned = E.pdf.orient !== pa.dataset.o;
                E.pdf.size = 'a3';
                E.pdf.orient = pa.dataset.o;
            }
            else if (a === 'split')
                E.pdf.split = true;
            else if (a === 'one')
                E.pdf.split = false;
            else if (a === 'drop') {
                toOwn();
                pa.dataset.keys.split('|').forEach((k) => { if (E.on.size > 1)
                    E.on.delete(k); });
                if (!E.on.has(E.group))
                    E.group = null;
                E.sort = E.sort.filter((x) => E.on.has(x.k));
                renderSide();
            }
            renderPreview();
            return;
        }
        const go = tg.closest('[data-go]');
        if (go && !go.classList.contains('busy'))
            download(go);
    });
    dlg.addEventListener('change', (e) => {
        const tg = e.target;
        if (tg.matches('[data-scope]')) {
            E.scope = tg.dataset.scope;
            $$('.xpd-opt').forEach((x) => x.classList.toggle('on', x.querySelector('input').checked));
            renderPreview();
        }
        if (tg.matches('[data-tog]')) {
            const k = tg.dataset.tog;
            if (E.on.has(k)) {
                if (E.on.size > 1)
                    E.on.delete(k);
            }
            else
                E.on.add(k);
            if (!E.on.has(E.group))
                E.group = null;
            E.sort = E.sort.filter((x) => E.on.has(x.k));
            flipList(renderSide);
            renderPreview();
        }
        if (tg.matches('[data-xopt]')) {
            E.opts[tg.dataset.xopt] = tg.checked;
            renderSide();
            renderPreview();
        }
        if (tg.matches('[data-paint]')) {
            E.paint = tg.checked;
            renderPreview();
        }
        if (tg.matches('[data-pdfkey]')) {
            E.pdf.key = tg.value;
            renderPreview();
        }
    });
    const outside = (e) => { if (palFor && !e.composedPath().includes(pal) && !e.target.closest?.('[data-color], [data-valcolor]'))
        closePal(); };
    document.addEventListener('click', outside, true);
    async function download(go) {
        const cs = cols();
        const paint = (n) => (n && PAL[n] ? { fill: PAL[n][0], ink: PAL[n][1], tint: tintOf(PAL[n][0]) } : null);
        const sample = sampleRows();
        const groupColors = {};
        if (E.group)
            groupValues(sample).forEach(([v], i) => { groupColors[v] = paint(E.valColors[v] || AUTO[i % AUTO.length]); });
        const req = {
            format: E.fmt,
            scope: E.scope,
            columns: cs.map((c) => ({ key: c.key, label: label(c), ...(E.colors[c.key] ? { paint: paint(E.colors[c.key]) } : {}) })),
            look: o.order === false ? null : { sort: E.sort.map((s) => ({ key: s.k, desc: s.dir === 'desc' })), group: E.group, group_colors: groupColors, paint: E.paint },
            options: Object.keys(E.opts).filter((k) => E.opts[k]),
            pdf: sheetOn() ? { size: E.pdf.size, orientation: E.pdf.orient, split: E.pdf.split, key: cs.some((c) => c.key === E.pdf.key) ? E.pdf.key : cs[0]?.key } : undefined,
        };
        $('[data-export-error]').textContent = '';
        go.classList.add('busy');
        $('[data-golbl]').textContent = t('pages.exp.preparing');
        try {
            const rows = await o.onExport(req);
            go.classList.remove('busy');
            go.classList.add('done');
            $('[data-golbl]').textContent = rows != null ? t('pages.exp.doneRows', { n: rows }) : t('pages.exp.done');
            setTimeout(close, 900);
        }
        catch (err) {
            go.classList.remove('busy');
            $('[data-golbl]').textContent = t('pages.exp.download', { fmt: E.fmt });
            if (!o.onError)
                throw err;
            const message = o.onError(err);
            if (message)
                $('[data-export-error]').textContent = message;
        }
    }
    const origin = () => {
        const b = o.anchor?.getBoundingClientRect();
        if (!b)
            return;
        const r = dlg.getBoundingClientRect();
        dlg.style.setProperty('--fx', `${b.left + b.width / 2 - (r.left + r.width / 2)}px`);
        dlg.style.setProperty('--fy', `${b.top + b.height / 2 - (r.top + r.height / 2)}px`);
        dlg.style.setProperty('--fs', String(Math.max(0.08, b.width / Math.max(1, r.width))));
    };
    renderSide();
    renderPreview();
    if (o.loadSample) {
        o.loadSample().then((rows) => {
            if (closed)
                return;
            loaded = rows || [];
            if (o.counts.all == null)
                o.counts.all = loaded.length;
            renderSide();
            renderPreview();
        }).catch(() => { loaded = []; if (!closed)
            renderPreview(); });
    }
    origin();
    dlg.classList.add('entering');
    void dlg.offsetWidth;
    dlg.classList.add('open');
    back.classList.add('open');
    o.anchor?.classList.add('on');
    setTimeout(() => dlg.classList.remove('entering'), 1000);
    const release = openLayer({ root: dlg, kind: 'modal', modal: true, source: o.anchor, close: () => close(), initial: $('[data-fmt][aria-checked="true"]') });
    back.addEventListener('click', () => close());
    function close() {
        if (closed)
            return;
        closed = true;
        closePal();
        document.removeEventListener('click', outside, true);
        origin();
        dlg.classList.remove('open', 'entering');
        back.classList.remove('open');
        o.anchor?.classList.remove('on');
        release();
        const gone = () => { dlg.remove(); back.remove(); pal.remove(); };
        if (calm())
            gone();
        else
            setTimeout(gone, 340);
    }
    return { close };
}
