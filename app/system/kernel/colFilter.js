import { esc } from './dom.js';
import { pageText } from '../localization/index.js';
import { PLATE_REGION, PLATE_OLD_REGION, plateLatin } from './plateField.js';
import { MASKS, CHAR_CLASS, formatOf, guessFormat, vinYears } from './colMask.js';
const SEARCH_ICON = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>';
const CLEAR_ICON = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg>';
export function filterSearchHTML(attr, label, value, placeholder = 'pages.colf.placeholder') {
    return `<label class="colf-field">${SEARCH_ICON}<input type="text" ${attr} value="${esc(value)}" autocomplete="off" spellcheck="false"
    placeholder="${pageText(placeholder)}" aria-label="${esc(label)}">
    <button type="button" class="colf-clr" data-colf-qclr aria-label="${pageText('pages.reset')}" ${value ? '' : 'hidden'}>${CLEAR_ICON}</button></label>`;
}
export function bindFilterSearch(input, change) {
    const clear = input.closest('.colf-field').querySelector('[data-colf-qclr]');
    const publish = () => {
        clear.hidden = !input.value;
        change(input.value);
    };
    input.addEventListener('input', publish);
    clear.onclick = () => {
        input.value = '';
        publish();
        input.focus();
    };
    input.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || e.isComposing || !input.value || !input.hasAttribute('data-fun-q'))
            return;
        e.preventDefault();
        e.stopPropagation();
        clear.click();
    });
}
export function placeColPop(pop, btn) {
    const th = btn.closest('.reg-th,th') || btn;
    const r = th.getBoundingClientRect();
    const w = pop.offsetWidth;
    const left = th.classList.contains('right') ? r.right - w : r.left;
    pop.style.left = `${Math.max(8, Math.min(left, window.innerWidth - w - 8))}px`;
    pop.style.top = `${r.bottom + 4}px`;
    pop.style.maxHeight = `${Math.max(120, window.innerHeight - r.bottom - 16)}px`;
}
export const emptyText = (def) => ({ q: '', mode: def.mode || 'eq' });
export const textActive = (f) => !!f && f.q.trim().length > 0;
function segmentsHTML(def, f) {
    const mask = MASKS[def.mask];
    const fmt = formatOf(mask, f.fmt);
    const cols = [];
    const items = [];
    const caps = [];
    let gi = 0;
    fmt.parts.forEach((pt, k) => {
        if (k && mask.sep === '-') {
            items.push('<span class="colf-dash">-</span>');
            cols.push('10px');
            caps.push('<span></span>');
        }
        if (pt.fixed) {
            items.push(`<span class="colf-kg" aria-hidden="true"><i></i>${pt.fixed}</span>`);
            cols.push('auto');
            caps.push('<span></span>');
            return;
        }
        const i = gi++;
        const v = f.segs[i] || '';
        items.push(`<input type="text" data-colf-seg="${i}" data-len="${pt.len}" data-ch="${pt.ch}" value="${esc(v)}" class="${v ? 'ok' : ''}"
      inputmode="${pt.ch === 'd' ? 'numeric' : 'text'}" autocomplete="off" spellcheck="false" autocapitalize="characters"
      placeholder="${'•'.repeat(pt.len)}" aria-label="${esc(def.title)}: ${pageText(`pages.colf.cap.${pt.cap}`)}">`);
        cols.push(`${pt.len + 1.2}fr`);
        caps.push(`<div>${pageText(`pages.colf.cap.${pt.cap}`)}</div>`);
    });
    const grid = `grid-template-columns:${cols.join(' ')}`;
    return `<div class="colf-row ${def.mask}" style="${grid}">${items.join('')}</div><div class="colf-caps" style="${grid}">${caps.join('')}</div>`;
}
function regionChips(def, f) {
    if (def.mask !== 'plate')
        return '';
    const fmt = formatOf(MASKS.plate, f.fmt);
    if (!fmt.region)
        return '';
    const codes = fmt.region === 'old' ? ['B', 'A', 'D', 'N', 'O', 'T', 'C', 'I'] : Object.keys(PLATE_REGION);
    const name = (c) => pageText(`pages.plate.region.${fmt.region === 'old' ? PLATE_OLD_REGION[c] : PLATE_REGION[c]}`);
    return `<div class="colf-chips" data-colf-chips>${codes.map((c) => `<button type="button" data-colf-chip="${c}" aria-pressed="${f.segs[0] === c}">
    <b>${c}</b><small>${esc(name(c))}</small></button>`).join('')}</div>`;
}
export function maskHTML(def, f) {
    const mask = MASKS[def.mask];
    const fmts = mask.formats.length > 1
        ? `<div class="colf-fmt" role="radiogroup">${mask.formats.map((x) => `<button type="button" role="radio" data-colf-fmt="${x.k}" aria-checked="${f.fmt === x.k}">
        <b>${pageText(x.label)}</b><small class="mono">${x.sample}</small></button>`).join('')}</div>` : '';
    const specials = [['empty', 'pages.colf.empty'], ...(mask.offTemplate ? [['off', 'pages.colf.offTemplate']] : [])];
    return `
    <div class="colf-swap ${f.free ? '' : 'on'}" data-colf-tpl><div>
      ${fmts}<div data-colf-segs>${segmentsHTML(def, f)}</div>
      <div class="colf-hint" data-colf-hint aria-live="polite"></div>
      ${regionChips(def, f)}
    </div></div>
    <div class="colf-swap ${f.free ? 'on' : ''}" data-colf-freebox><div>
      <label class="colf-field mono">${SEARCH_ICON}<input type="text" data-colf-free-q value="${esc(f.q)}" autocomplete="off" spellcheck="false"
        placeholder="${pageText('pages.colf.freePh')}" aria-label="${esc(def.title)}">
        <button type="button" class="colf-clr" data-colf-fclr aria-label="${pageText('pages.reset')}" ${f.q ? '' : 'hidden'}>${CLEAR_ICON}</button></label>
      <div class="colf-presets">${specials.map(([k, l]) => `<button type="button" data-colf-special="${k}" aria-pressed="${f.special === k}">${pageText(l)}</button>`).join('')}</div>
    </div></div>
    <div class="colf-note" data-colf-note></div>`;
}
export function bindMask(pop, def, f, fire) {
    const mask = MASKS[def.mask];
    const hint = (html, warn) => {
        const h = pop.querySelector('[data-colf-hint]');
        if (!h)
            return;
        h.innerHTML = html || '';
        h.classList.toggle('warn', !!warn);
        if (warn) {
            h.classList.remove('shake');
            void h.offsetWidth;
            h.classList.add('shake');
        }
    };
    const swap = () => {
        pop.querySelector('[data-colf-tpl]').classList.toggle('on', !f.free);
        pop.querySelector('[data-colf-freebox]').classList.toggle('on', f.free);
    };
    const toFree = (q) => {
        Object.assign(f, { free: true, q, special: null });
        const fq = pop.querySelector('[data-colf-free-q]');
        fq.value = q;
        pop.querySelector('[data-colf-fclr]').hidden = !q;
        swap();
        pop.querySelector('[data-colf-note]').textContent = pageText('pages.colf.autoFree', { v: q });
        fire(true);
        setTimeout(() => fq.focus({ preventScroll: true }), 60);
    };
    const explain = () => {
        const g = f.segs;
        const fmt = formatOf(mask, f.fmt);
        if (def.mask === 'plate' && g[0] && fmt.region) {
            const key = fmt.region === 'old' ? PLATE_OLD_REGION[g[0]] : g[0].length === 2 ? PLATE_REGION[g[0]] : null;
            hint(key ? esc(pageText(`pages.plate.region.${key}`)) : '');
        }
        else if (def.mask === 'vin') {
            const y = g[3] && vinYears(g[3]);
            hint([y ? esc(pageText('pages.colf.vinYear', { ch: g[3], a: y[0], b: y[1] })) : '', g[5] ? esc(pageText('pages.colf.serialEnds')) : ''].filter(Boolean).join(' · '));
        }
        else
            hint('');
    };
    const markFormat = () => pop.querySelectorAll('[data-colf-fmt]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.colfFmt === f.fmt)));
    const redrawSegments = (morph) => {
        const box = pop.querySelector('[data-colf-segs]');
        box.innerHTML = segmentsHTML(def, f);
        if (morph) {
            box.classList.remove('morph');
            void box.offsetWidth;
            box.classList.add('morph');
        }
        const chips = pop.querySelector('[data-colf-chips]');
        const fresh = regionChips(def, f);
        if (chips)
            chips.outerHTML = fresh || '<div data-colf-chips hidden></div>';
        else if (fresh)
            pop.querySelector('[data-colf-hint]').insertAdjacentHTML('afterend', fresh);
        bindSegments();
        bindChips();
    };
    function bindSegments() {
        const ins = [...pop.querySelectorAll('[data-colf-seg]')];
        ins.forEach((inp, i) => {
            inp.oninput = () => {
                const typed = inp.value.trim();
                const raw = plateLatin(inp.value);
                const len = +inp.dataset.len;
                const cls = CHAR_CLASS[inp.dataset.ch];
                const all = mask.norm(raw);
                const clean = [...raw].filter((x) => cls.test(x)).join('');
                if (i === 0 && (all.length > len || (mask.formats.length > 1 && clean.length < all.length))) {
                    if (def.mask === 'eni' && all.length > 13) {
                        inp.value = f.segs[0] || '';
                        toFree(typed);
                        return;
                    }
                    const guess = guessFormat(mask, raw, f.fmt);
                    if (guess) {
                        const changed = guess.fmt.k !== f.fmt;
                        Object.assign(f, { fmt: guess.fmt.k, segs: guess.segs, free: false });
                        markFormat();
                        redrawSegments(changed);
                        const next = [...pop.querySelectorAll('[data-colf-seg]')];
                        (next.find((x) => !x.value) || next[next.length - 1]).focus({ preventScroll: true });
                        if (mask.formats.length > 1)
                            hint(esc(pageText(guess.full ? 'pages.colf.recognized' : 'pages.colf.guess', { name: pageText(guess.fmt.label) })));
                        fire();
                        return;
                    }
                    inp.value = f.segs[0] || '';
                    toFree(typed);
                    return;
                }
                if (clean.length !== raw.replace(/[\s-]/g, '').length)
                    hint(esc(pageText(`pages.colf.bad.${inp.dataset.ch}`)), true);
                else
                    explain();
                let rest = clean;
                f.segs[i] = rest.slice(0, len);
                inp.value = f.segs[i];
                rest = rest.slice(len);
                for (let k = i + 1; k < ins.length && rest; k++) {
                    const l2 = +ins[k].dataset.len;
                    f.segs[k] = rest.slice(0, l2);
                    ins[k].value = f.segs[k];
                    rest = rest.slice(l2);
                }
                ins.forEach((x, k) => x.classList.toggle('ok', !!f.segs[k]));
                if (inp.value.length >= len && ins[i + 1] && !ins[i + 1].value)
                    ins[i + 1].focus();
                pop.querySelectorAll('[data-colf-chip]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.colfChip === f.segs[0])));
                fire();
            };
            inp.onkeydown = (e) => {
                if (e.key === 'Backspace' && !inp.value && ins[i - 1]) {
                    ins[i - 1].focus();
                    e.preventDefault();
                }
                if (e.key === 'ArrowRight' && inp.selectionStart === inp.value.length && ins[i + 1])
                    ins[i + 1].focus();
                if (e.key === 'ArrowLeft' && inp.selectionStart === 0 && ins[i - 1])
                    ins[i - 1].focus();
            };
        });
    }
    function bindChips() {
        pop.querySelectorAll('[data-colf-chip]').forEach((b) => b.onclick = () => {
            f.segs[0] = f.segs[0] === b.dataset.colfChip ? '' : b.dataset.colfChip;
            const first = pop.querySelector('[data-colf-seg="0"]');
            first.value = f.segs[0];
            first.classList.toggle('ok', !!f.segs[0]);
            pop.querySelectorAll('[data-colf-chip]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.colfChip === f.segs[0])));
            explain();
            fire(true);
        });
    }
    pop.querySelectorAll('[data-colf-fmt]').forEach((b) => b.onclick = () => {
        if (b.dataset.colfFmt === f.fmt)
            return;
        Object.assign(f, { fmt: b.dataset.colfFmt, segs: [] });
        markFormat();
        redrawSegments(true);
        hint('');
        fire(true);
    });
    const toggle = (free) => {
        f.free = free;
        if (!f.free)
            f.special = null;
        swap();
        pop.querySelector('[data-colf-note]').textContent = '';
        fire(true);
        setTimeout(() => pop.querySelector(f.free ? '[data-colf-free-q]' : '[data-colf-seg]')?.focus({ preventScroll: true }), 80);
    };
    const fq = pop.querySelector('[data-colf-free-q]');
    fq.oninput = () => {
        f.q = fq.value;
        f.special = null;
        pop.querySelector('[data-colf-fclr]').hidden = !f.q;
        pop.querySelectorAll('[data-colf-special]').forEach((x) => x.setAttribute('aria-pressed', 'false'));
        fire();
    };
    pop.querySelector('[data-colf-fclr]').onclick = (e) => { e.preventDefault(); fq.value = ''; fq.oninput(); fq.focus(); };
    pop.querySelectorAll('[data-colf-special]').forEach((b) => b.onclick = () => {
        f.special = f.special === b.dataset.colfSpecial ? null : b.dataset.colfSpecial;
        if (f.special) {
            f.q = '';
            fq.value = '';
            pop.querySelector('[data-colf-fclr]').hidden = true;
        }
        pop.querySelectorAll('[data-colf-special]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.colfSpecial === f.special)));
        fire(true);
    });
    bindSegments();
    bindChips();
    explain();
    return toggle;
}
