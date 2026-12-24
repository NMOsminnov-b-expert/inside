import { __css } from '../env.js';
await __css(new URL('./exportSheet.css', import.meta.url).href);
import { esc } from './dom.js';
import { t } from '../localization/index.js';
import { openLayer } from './layers.js';
import { bindSheetDrag, sheetLeave } from './sheetDrag.js';
import { captureDownload } from './api.js';
import { fmtInt, fmtSize } from './fmt.js';
import { countLabel, exportStore } from './exportDialog.js';
const FORMATS = ['xlsx', 'pdf', 'csv'];
const TONE = { xlsx: 'var(--tone-green)', pdf: 'var(--tone-rose)', csv: 'var(--tone-slate)' };
const MIME = {
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    pdf: 'application/pdf',
    csv: 'text/csv',
};
export const svg = (d, w = 2) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const IC = {
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>', 2.4),
    back: svg('<path d="M15 5l-7 7 7 7"/>', 2.4),
    rows: svg('<path d="M4 6h16M4 12h16M4 18h16"/>'),
    cols: svg('<path d="M4 4h16v16H4zM10 4v16M15 4v16"/>'),
    opt: svg('<path d="M4 7h10M18 7h2M4 17h4M12 17h8M16 5v4M10 15v4"/>'),
    updown: svg('<path d="M8 9l4-4 4 4M8 15l4 4 4-4"/>', 2.2),
    chev: svg('<path d="M9 5l7 7-7 7"/>', 2.4),
    check: svg('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 3),
    share: svg('<path d="M12 15V3M7 8l5-5 5 5M5 12v8h14v-8"/>', 2.2),
    open: svg('<path d="M14 4h6v6M20 4l-9 9M19 14v6H4V5h6"/>'),
    save: svg('<path d="M12 4v11M7 10l5 5 5-5M4 20h16"/>'),
    redo: svg('<path d="M4 4v6h6M20 20v-6h-6M5 15a8 8 0 0 0 14 2M19 9A8 8 0 0 0 5 7"/>'),
    minus: svg('<path d="M7 12h10"/>', 3),
    plus: svg('<path d="M12 7v10M7 12h10"/>', 3),
    grip: svg('<path d="M5 9h14M5 15h14"/>', 2.2),
    search: svg('<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>'),
};
export const sq = (tone, ic) => `<span class="xps-sq" style="--c:var(--tone-${tone})">${ic}</span>`;
export function glideHeight(sheet, was) {
    const now = sheet.offsetHeight;
    if (!was || was === now || !sheet.animate || matchMedia('(prefers-reduced-motion: reduce)').matches)
        return;
    sheet.animate([{ height: `${was}px` }, { height: `${now}px` }], { duration: 320, easing: 'cubic-bezier(.2,.9,.25,1)' });
}
export function openExportSheet(spec) {
    const formats = spec.formats || FORMATS;
    const fixed = formats.length === 1;
    const variant = (i) => (spec.variants ? { ...spec, ...spec.variants[i] } : spec);
    let o = variant(0);
    const saved = (!fixed && exportStore.load(o.storeKey)) || {};
    const known = (k) => o.columns.some((c) => c.key === k);
    const E = {
        variant: 0,
        fmt: formats.includes(saved.fmt) ? saved.fmt : formats[0],
        scope: o.counts.selected ? 'selected' : o.counts.all == null && o.counts.page ? 'page' : 'all',
        src: saved.src === 'own' ? 'own' : 'screen',
        order: (saved.order || []).filter(known),
        on: new Set((saved.on || o.screen).filter(known)),
        opts: Object.fromEntries((o.options || []).map((x) => [x.key, saved.opts?.[x.key] ?? x.value])),
        pane: 'main',
        phase: 'idle',
        file: null,
        error: '',
        q: '',
    };
    if (!E.order.length)
        E.order = [...o.screen, ...o.columns.map((c) => c.key).filter((k) => !o.screen.includes(k))];
    else
        o.columns.forEach((c) => { if (!E.order.includes(c.key))
            E.order.push(c.key); });
    const names = saved.names || {};
    const byK = (k) => o.columns.find((c) => c.key === k);
    const label = (c) => names[c.key] || c.label;
    const cols = () => (E.src === 'screen' ? o.screen : E.order.filter((k) => E.on.has(k))).map(byK).filter(Boolean);
    const value = (c, row) => {
        let v = o.text(c.key, row) ?? '';
        (o.options || []).forEach((x) => { if (E.opts[x.key] && x.apply)
            v = x.apply(c.key, v, row); });
        return v;
    };
    let loaded = null;
    const sampleRows = () => {
        if (o.loadSample)
            return loaded || [];
        return E.scope === 'selected' && o.selectedSample ? o.selectedSample() : (o.sample() || []);
    };
    const rowsN = () => o.counts[E.scope] ?? o.counts.all ?? sampleRows().length;
    const fmtName = (f) => t(`pages.exp.fmt.${f}`);
    const persist = () => !fixed && exportStore.save(o.storeKey, { ...(exportStore.load(o.storeKey) || {}), fmt: E.fmt, src: E.src, order: E.order, on: [...E.on], opts: E.opts });
    const toOwn = () => {
        if (E.src === 'own')
            return;
        E.src = 'own';
        E.on = new Set(o.screen);
        E.order = [...o.screen, ...E.order.filter((k) => !o.screen.includes(k))];
    };
    const back = document.createElement('div');
    back.className = 'msheet-back xps-back';
    back.innerHTML = `<div class="msheet xps ${fixed ? 'xps-fit' : ''}" role="dialog" aria-modal="true" aria-label="${esc(t('pages.exp.m.title'))}" tabindex="-1">
    <div class="xps-grab" aria-hidden="true"></div>
    <div class="xps-track" data-track>
      <section class="xps-pane" data-pane="main">
        <header class="xps-nav"><button type="button" class="xps-circ" data-x aria-label="${esc(t('pages.exp.close'))}">${IC.close}</button>
          <h2 data-title>${esc(t('pages.exp.m.title'))}</h2><span class="xps-circ ghost" aria-hidden="true"></span></header>
        <div class="xps-body" data-main></div>
        <footer class="xps-foot" data-foot></footer>
      </section>
      <section class="xps-pane" data-pane="cols" inert>
        <header class="xps-nav"><button type="button" class="xps-circ" data-back aria-label="${esc(t('pages.exp.m.back'))}">${IC.back}</button>
          <h2>${esc(t('pages.exp.columns'))}</h2><button type="button" class="xps-pill" data-back>${esc(t('cards.phone.done'))}</button></header>
        <div class="xps-body" data-cols></div>
      </section>
    </div></div>`;
    (document.querySelector('.mshell') || document.body).appendChild(back);
    const sheet = back.firstElementChild;
    const $ = (s) => sheet.querySelector(s);
    function paperHTML() {
        const cs = cols().length || !fixed ? cols().slice(0, 3) : [{}, {}, {}];
        const all = sampleRows();
        const rows = all.slice(0, 6);
        if (!cs.length)
            return '';
        const more = Math.max(0, rowsN() - rows.length);
        return `<div class="xps-paper" style="--fc:${TONE[E.fmt]}"><table>
      <thead><tr>${cs.map((c) => `<th>${c.key == null ? '&nbsp;' : esc(label(c))}</th>`).join('')}</tr></thead>
      <tbody>${rows.length ? rows.map((r) => `<tr>${cs.map((c) => `<td class="${c.num ? 'n' : ''}">${esc(value(c, r))}</td>`).join('')}</tr>`).join('')
            : `<tr>${cs.map(() => '<td><i class="xps-dash"></i></td>').join('')}</tr>`.repeat(4)}</tbody></table>
      ${more && rows.length ? `<div class="xps-more">${esc(t('pages.exp.m.more', { n: fmtInt(more) }))}</div>` : ''}
      <span class="xps-badge">${esc(fmtName(E.fmt))}</span></div>`;
    }
    const segHTML = (name, attr, items, on) => `<div class="xps-seg" role="radiogroup" aria-label="${esc(name)}" style="--n:${items.length};--i:${items.findIndex(([k]) => k === on)}"><span class="xps-thumb" aria-hidden="true"></span>
    ${items.map(([k, text]) => `<button type="button" role="radio" ${attr}="${k}" aria-checked="${k === on}">${esc(text)}</button>`).join('')}</div>`;
    function mainHTML() {
        const scopes = [['all', o.counts.all], ['page', o.counts.page], ['selected', o.counts.selected]].filter(([, n]) => n != null);
        const scopeLabel = (k, n) => t(`pages.exp.m.scope.${k}`, { n: fmtInt(n) });
        const cur = scopes.find(([k]) => k === E.scope) || scopes[0] || ['all', rowsN()];
        const rowsRow = o.meta ? '' : `<label class="xps-r">${sq('blue', IC.rows)}<span class="xps-l">${esc(t('pages.exp.m.rows'))}</span>
      <span class="xps-v">${esc(scopeLabel(cur[0], cur[1] ?? rowsN()))}</span>${scopes.length > 1 ? `<span class="xps-ud">${IC.updown}</span>
      <select class="xps-sel" data-scope data-psel-skip aria-label="${esc(t('pages.exp.m.rows'))}">${scopes.map(([k, n]) => `<option value="${k}" ${k === E.scope ? 'selected' : ''} ${n || k === 'all' ? '' : 'disabled'}>${esc(scopeLabel(k, n))}</option>`).join('')}</select>` : ''}</label>`;
        const colsRow = o.locked ? '' : `<button type="button" class="xps-r" data-to-cols>${sq('violet', IC.cols)}<span class="xps-l">${esc(t('pages.exp.columns'))}</span>
      <span class="xps-v">${esc(E.src === 'screen' ? t('pages.exp.asScreen') : t('pages.exp.m.own', { n: cols().length }))}</span><span class="xps-ch">${IC.chev}</span></button>`;
        const context = (o.context || []).filter((x) => x !== o.title);
        const optRows = (o.options || []).map((x) => `<label class="xps-r xps-opt">${sq('teal', IC.opt)}<span class="xps-l">${esc(x.label)}</span>
      <input type="checkbox" class="xps-tg" role="switch" data-xopt="${esc(x.key)}" ${E.opts[x.key] ? 'checked' : ''}></label>`).join('');
        return `<div class="xps-hero">${paperHTML()}
        <h3 class="xps-name">${esc(o.title)}</h3>
        <p class="xps-meta">${esc(o.meta || (fixed ? (o.counts.all == null ? '' : countLabel('rowsN', rowsN())) : t('pages.exp.previewMeta', { rows: countLabel('rowsN', rowsN()), cols: countLabel('colsN', cols().length) })))}</p>
        ${context.length ? `<p class="xps-ctx">${esc(context.join(' · '))}</p>` : ''}</div>
      ${spec.variants ? segHTML(t('pages.exp.m.title'), 'data-variant', spec.variants.map((v, i) => [i, v.label]), E.variant) : ''}
      ${fixed ? '' : segHTML(t('pages.exp.format'), 'data-fmt', formats.map((f) => [f, fmtName(f)]), E.fmt)}
      ${rowsRow || colsRow ? `<div class="xps-gl">${rowsRow}${colsRow}</div>` : ''}
      ${optRows ? `<div class="xps-gl">${optRows}</div>` : ''}
      ${fixed ? '' : `<p class="xps-note">${esc(t('pages.exp.m.remember', { name: o.title }))}</p>`}`;
    }
    function footHTML() {
        if (E.phase === 'busy') {
            return `<div class="xps-busy" role="status"><svg class="xps-spin" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/></svg>
        <span>${esc(t('pages.exp.m.building', { fmt: fmtName(E.fmt) }))}</span><button type="button" class="xps-link" data-cancel>${esc(t('pages.exp.m.cancel'))}</button></div>`;
        }
        return `${E.error ? `<p class="xps-err" role="alert">${esc(E.error)}</p>` : ''}<button type="button" class="xps-go" data-go ${cols().length || fixed ? '' : 'disabled'}>${esc(t('pages.exp.m.go'))}</button>`;
    }
    const canShare = (f) => typeof navigator.canShare === 'function' && navigator.canShare({ files: [f] });
    const fileOf = () => new File([E.file.blob], E.file.name, { type: E.file.blob.type || MIME[E.fmt] });
    function readyHTML() {
        const f = E.file;
        const size = fmtSize(f.blob.size, t('pages.kb'), t('pages.mb')) || '—';
        const meta = o.meta && f.rows == null && o.counts.all == null ? `${fmtName(E.fmt)} · ${size} · ${o.meta}`
            : t('pages.exp.m.fileMeta', { fmt: fmtName(E.fmt), size, rows: countLabel('rowsN', f.rows ?? rowsN()) });
        const share = canShare(fileOf());
        const row = (attr, tone, ic, text) => `<button type="button" class="xps-r" ${attr}>${sq(tone, ic)}<span class="xps-l">${esc(text)}</span><span class="xps-ch">${IC.chev}</span></button>`;
        return `<div class="xps-hero">${paperHTML()}<h3 class="xps-name">${esc(f.name)}</h3><p class="xps-meta">${esc(meta)}</p></div>
      ${share ? `<button type="button" class="xps-go" data-share>${IC.share}<span>${esc(t('pages.exp.m.share'))}</span></button>` : ''}
      <div class="xps-gl">${row('data-open', 'blue', IC.open, t('pages.exp.m.open'))}${row('data-save', share ? 'slate' : 'green', IC.save, t('pages.exp.m.save'))}${row('data-again', 'amber', IC.redo, t('pages.exp.m.again'))}</div>`;
    }
    function renderMain() {
        const ready = E.phase === 'ready';
        const was = fixed ? sheet.offsetHeight : 0;
        $('[data-title]').innerHTML = ready ? `<span class="xps-ok">${IC.check}</span>${esc(t('pages.exp.m.ready'))}` : esc(t('pages.exp.m.title'));
        $('[data-main]').innerHTML = ready ? readyHTML() : mainHTML();
        $('[data-foot]').hidden = ready;
        if (!ready)
            $('[data-foot]').innerHTML = footHTML();
        glideHeight(sheet, was);
    }
    function colsHTML() {
        const q = E.q.trim().toLowerCase();
        const hit = (c) => !q || label(c).toLowerCase().includes(q);
        const inFile = cols();
        const rest = E.order.map(byK).filter((c) => c && !inFile.includes(c));
        const one = inFile.length <= 1;
        const onRow = (c) => `<div class="xps-r xps-col" data-item="${esc(c.key)}"><button type="button" class="xps-rm" data-rm="${esc(c.key)}" aria-label="${esc(t('pages.exp.m.remove', { name: label(c) }))}" ${one ? 'disabled' : ''}>${IC.minus}</button>
      <span class="xps-l">${esc(label(c))}</span>${q ? '' : `<span class="xps-grip" data-grip aria-label="${esc(t('pages.exp.m.move', { name: label(c) }))}">${IC.grip}</span>`}</div>`;
        const offRow = (c) => `<button type="button" class="xps-r xps-col" data-addcol="${esc(c.key)}" aria-label="${esc(t('pages.exp.m.add', { name: label(c) }))}"><span class="xps-ad">${IC.plus}</span><span class="xps-l">${esc(label(c))}</span></button>`;
        const shownOn = inFile.filter(hit), shownOff = rest.filter(hit);
        return `<label class="xps-search">${IC.search}<input type="search" data-q value="${esc(E.q)}" placeholder="${esc(t('pages.exp.m.search'))}" aria-label="${esc(t('pages.exp.m.search'))}" enterkeyhint="search"></label>
      <div class="xps-seg two" role="radiogroup" aria-label="${esc(t('pages.exp.columns'))}" style="--i:${E.src === 'screen' ? 0 : 1}"><span class="xps-thumb" aria-hidden="true"></span>
        <button type="button" role="radio" data-src="screen" aria-checked="${E.src === 'screen'}">${esc(t('pages.exp.asScreen'))}</button>
        <button type="button" role="radio" data-src="own" aria-checked="${E.src === 'own'}">${esc(t('pages.exp.m.own', { n: E.src === 'own' ? inFile.length : E.on.size }))}</button></div>
      <h4 class="xps-h">${esc(t('pages.exp.inFileN', { n: inFile.length }))}</h4>
      ${shownOn.length ? `<div class="xps-gl" data-onlist>${shownOn.map(onRow).join('')}</div>` : ''}
      ${rest.length ? `<h4 class="xps-h">${esc(t('pages.exp.m.canAdd', { n: rest.length }))}</h4>` : ''}
      ${shownOff.length ? `<div class="xps-gl">${shownOff.map(offRow).join('')}</div>` : ''}
      ${q && !shownOn.length && !shownOff.length ? `<p class="xps-note">${esc(t('pages.exp.m.nothing'))}</p>` : ''}`;
    }
    function renderCols(keepFocus) {
        const box = $('[data-cols]');
        const top = box.scrollTop;
        box.innerHTML = colsHTML();
        box.scrollTop = top;
        if (keepFocus) {
            const inp = box.querySelector('[data-q]');
            inp.focus();
            inp.setSelectionRange(inp.value.length, inp.value.length);
        }
    }
    function go(pane) {
        E.pane = pane;
        if (pane === 'cols')
            renderCols();
        else
            renderMain();
        $('[data-track]').classList.toggle('at-cols', pane === 'cols');
        sheet.querySelectorAll('[data-pane]').forEach((p) => { p.inert = p.dataset.pane !== pane; });
        (pane === 'cols' ? $('[data-pane="cols"] [data-back]') : $('[data-pane="main"] [data-to-cols]'))?.focus({ preventScroll: true });
    }
    function bindReorder() {
        sheet.addEventListener('pointerdown', (e) => {
            const grip = e.target.closest('[data-grip]');
            const list = grip?.closest('[data-onlist]');
            if (!grip || !list)
                return;
            e.preventDefault();
            e.stopImmediatePropagation();
            const item = grip.closest('[data-item]');
            const grab = e.clientY - item.getBoundingClientRect().top;
            item.classList.add('lifted');
            grip.setPointerCapture?.(e.pointerId);
            const move = (ev) => {
                const peers = [...list.querySelectorAll('[data-item]')].filter((p) => p !== item);
                const next = peers.find((p) => { const r = p.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; }) || null;
                if (next !== item.nextElementSibling) {
                    if (next)
                        next.before(item);
                    else
                        list.append(item);
                }
                item.style.transform = '';
                item.style.transform = `translateY(${ev.clientY - grab - item.getBoundingClientRect().top}px)`;
            };
            const up = (ev) => {
                if (ev.type === 'pointerup')
                    move(ev);
                grip.removeEventListener('pointermove', move);
                grip.removeEventListener('pointerup', up);
                grip.removeEventListener('pointercancel', up);
                item.classList.remove('lifted');
                item.style.transform = '';
                const shown = [...list.querySelectorAll('[data-item]')].map((x) => x.dataset.item);
                toOwn();
                E.order = [...shown, ...E.order.filter((k) => !shown.includes(k))];
                shown.forEach((k) => E.on.add(k));
                persist();
                renderCols();
            };
            grip.addEventListener('pointermove', move);
            grip.addEventListener('pointerup', up);
            grip.addEventListener('pointercancel', up);
        });
    }
    let run = 0;
    async function exportNow() {
        const cs = cols();
        if (!cs.length && !fixed)
            return;
        const ticket = ++run;
        E.phase = 'busy';
        E.error = '';
        renderMain();
        const sheetPdf = { size: 'a4', orient: 'landscape', split: false, key: null, ...o.pdfDefaults, ...(saved.pdf || {}) };
        const req = {
            format: E.fmt,
            scope: E.scope,
            columns: cs.map((c) => ({ key: c.key, label: label(c) })),
            look: o.order === false ? null : { sort: (saved.sort || []).filter((s) => cs.some((c) => c.key === s.k)).map((s) => ({ key: s.k, desc: s.dir === 'desc' })), group: null, group_colors: {}, paint: false },
            options: Object.keys(E.opts).filter((k) => E.opts[k]),
            pdf: E.fmt === 'pdf' && o.sheet !== false
                ? { size: sheetPdf.size, orientation: sheetPdf.orient, split: sheetPdf.split, key: cs.some((c) => c.key === sheetPdf.key) ? sheetPdf.key : cs[0].key }
                : undefined,
        };
        try {
            const before = new Set(document.querySelectorAll('.toast'));
            const { file } = await captureDownload(() => o.onExport(req));
            if (ticket !== run || closed)
                return;
            document.querySelectorAll('.toast-ok').forEach((x) => { if (!before.has(x))
                x.remove(); });
            E.file = file;
            E.phase = file ? 'ready' : 'idle';
        }
        catch (err) {
            if (ticket !== run || closed)
                return;
            E.phase = 'idle';
            E.error = o.onError?.(err) || '';
        }
        renderMain();
        if (sheet.contains(document.activeElement) === false || !document.activeElement?.isConnected)
            sheet.focus({ preventScroll: true });
    }
    function saveFile() {
        const href = URL.createObjectURL(E.file.blob);
        const a = document.createElement('a');
        a.href = href;
        a.download = E.file.name;
        document.body.appendChild(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(href), 60_000);
    }
    sheet.addEventListener('click', (e) => {
        const tg = e.target;
        if (tg.closest('[data-x]'))
            return close();
        if (tg.closest('[data-back]'))
            return go('main');
        if (tg.closest('[data-to-cols]'))
            return go('cols');
        const f = tg.closest('[data-fmt]');
        if (f) {
            E.fmt = f.dataset.fmt;
            persist();
            renderMain();
            $(`[data-fmt="${E.fmt}"]`)?.focus({ preventScroll: true });
            return;
        }
        const vr = tg.closest('[data-variant]');
        if (vr) {
            if (E.phase === 'busy' || E.variant === Number(vr.dataset.variant))
                return;
            E.variant = Number(vr.dataset.variant);
            o = variant(E.variant);
            E.error = '';
            loadRows();
            renderMain();
            $(`[data-variant="${E.variant}"]`)?.focus({ preventScroll: true });
            return;
        }
        if (tg.closest('[data-go]')) {
            exportNow();
            return;
        }
        if (tg.closest('[data-cancel]')) {
            run++;
            E.phase = 'idle';
            renderMain();
            return;
        }
        if (tg.closest('[data-share]')) {
            navigator.share({ files: [fileOf()], title: E.file.name }).catch(() => { });
            return;
        }
        if (tg.closest('[data-open]')) {
            const href = URL.createObjectURL(fileOf());
            window.open(href, '_blank', 'noopener');
            setTimeout(() => URL.revokeObjectURL(href), 60_000);
            return;
        }
        if (tg.closest('[data-save]')) {
            saveFile();
            return;
        }
        if (tg.closest('[data-again]')) {
            E.phase = 'idle';
            E.file = null;
            renderMain();
            return;
        }
        const src = tg.closest('[data-src]');
        if (src) {
            if (src.dataset.src === 'own')
                toOwn();
            else
                E.src = 'screen';
            persist();
            renderCols();
            return;
        }
        const rm = tg.closest('[data-rm]');
        if (rm) {
            toOwn();
            if (E.on.size > 1)
                E.on.delete(rm.dataset.rm);
            persist();
            renderCols();
            return;
        }
        const add = tg.closest('[data-addcol]');
        if (add) {
            toOwn();
            const k = add.dataset.addcol;
            E.on.add(k);
            const shown = E.order.filter((x) => E.on.has(x) && x !== k);
            E.order = [...shown, k, ...E.order.filter((x) => !E.on.has(x))];
            persist();
            renderCols();
        }
    });
    sheet.addEventListener('change', (e) => {
        const tg = e.target;
        if (tg.matches('[data-scope]')) {
            E.scope = tg.value;
            renderMain();
            return;
        }
        if (tg.matches('[data-xopt]')) {
            E.opts[tg.dataset.xopt] = tg.checked;
            persist();
            renderMain();
        }
    });
    sheet.addEventListener('input', (e) => {
        if (e.target.matches('[data-q]')) {
            E.q = e.target.value;
            renderCols(true);
        }
    });
    bindReorder();
    let closed = false;
    const gone = () => { unbind(); back.remove(); };
    const release = openLayer({ root: sheet, modal: true, kind: 'sheet', close: () => (E.pane === 'cols' ? go('main') : close()), initial: sheet, history: true });
    function close() {
        if (closed)
            return;
        closed = true;
        release();
        sheetLeave(sheet, back, gone);
    }
    const unbind = bindSheetDrag({ sheet, back, head: '.xps-nav, .xps-grab', onDismiss: () => { closed = true; release(); }, onGone: gone });
    back.addEventListener('pointerdown', (e) => { if (e.target === back)
        close(); });
    function loadRows() {
        const from = o;
        loaded = null;
        from.loadSample?.().then((rows) => {
            if (closed || from !== o)
                return;
            loaded = rows || [];
            if (o.counts.all == null)
                o.counts.all = loaded.length;
            if (E.phase === 'idle' && E.pane === 'main')
                renderMain();
        }).catch(() => { loaded = []; });
    }
    renderMain();
    loadRows();
    return { close };
}
