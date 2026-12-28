import { t as translate } from '../localization/index.js';
import { esc } from './dom.js';
const MIN_YEAR = 1800;
const CAL_ICON = `<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
  <rect x="1.5" y="2.5" width="11" height="10" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.2"/>
  <path d="M1.5 5.5h11M4.5 1.5v2M9.5 1.5v2" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/>
</svg>`;
const maxYear = () => new Date().getFullYear();
function yearList(oi, key = 'year') {
    const v = oi && oi[key];
    if (Array.isArray(v))
        return v.filter((x) => String(x).trim());
    return v ? [String(v)] : [];
}
function parseYears(text) {
    return String(text || '')
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
}
function yearsError(text) {
    const list = parseYears(text);
    for (const y of list) {
        if (!/^\d{4}$/.test(y))
            return translate('cards.yearDigitsError', { value1: y });
        const n = +y;
        if (n < MIN_YEAR)
            return translate('cards.yearMinError', { value1: y, value2: MIN_YEAR });
        if (n > maxYear())
            return translate('cards.yearMaxError', { value1: y, value2: maxYear() });
    }
    const dup = list.find((y, i) => list.indexOf(y) !== i);
    return dup ? translate('cards.yearDuplicateError', { value1: dup }) : '';
}
const PAGE = 12;
const pageStart = (list) => {
    const last = list.length ? list[list.length - 1] : '';
    const base = /^\d{4}$/.test(String(last)) ? +last : maxYear();
    return Math.floor(base / PAGE) * PAGE;
};
function pickBodyHTML(key, list, from) {
    const years = [];
    for (let y = from; y < from + PAGE; y++) {
        if (y >= MIN_YEAR && y <= maxYear())
            years.push(y);
    }
    return `<div class="yf-pick-head">
      <button class="yf-pick-nav" data-year-page="${esc(key)}|${from - PAGE}"
        ${from - PAGE < MIN_YEAR ? 'disabled' : ''} title="${translate('cards.earlier')}" aria-label="${translate('cards.earlier')}">‹</button>
      <span class="yf-pick-range">${from}—${Math.min(from + PAGE - 1, maxYear())}</span>
      <button class="yf-pick-nav" data-year-page="${esc(key)}|${from + PAGE}"
        ${from + PAGE > maxYear() ? 'disabled' : ''} title="${translate('cards.later')}">›</button>
    </div>
    <div class="yf-pick-grid">
      ${years.map((y) => `<button class="yf-pick-y ${list.includes(String(y)) ? 'on' : ''}"
        data-year-set="${esc(key)}|${y}" title="${list.includes(String(y)) ? translate('cards.removeYear') : translate('cards.addYear')}">${y}</button>`).join('')}
    </div>
    <div class="yf-pick-foot">${translate('cards.multipleYearsHint')}</div>`;
}
export function yearFieldHTML(oi, label, key = 'year') {
    const list = yearList(oi, key);
    const text = list.join(', ');
    const err = yearsError(text);
    return `<div class="field yf" data-year-field="${esc(key)}">
    <label>${label}</label>
    <span class="yf-ctl">
      <input class="input yf-input ${err ? 'yf-bad' : ''}" data-year-input="${esc(key)}"
        value="${esc(text)}" inputmode="numeric"
        placeholder="${translate('cards.yearsPlaceholder')}"
        title="${translate('cards.yearsHint')}">
      <button class="yf-cal" data-year-cal="${esc(key)}" title="${translate('cards.chooseYears')}">${CAL_ICON}</button>
      <div class="yf-pick" data-year-pick="${esc(key)}" hidden>${pickBodyHTML(key, list, pageStart(list))}</div>
    </span>
    <span class="yf-err" data-year-err>${esc(err)}</span>
  </div>`;
}
export function bindYearField(ctx, oi, key = 'year') {
    const box = ctx.scope.$(`[data-year-field="${key}"]`);
    if (!box)
        return;
    const input = box.querySelector('[data-year-input]');
    const pick = box.querySelector('[data-year-pick]');
    const errEl = box.querySelector('[data-year-err]');
    if (!ctx.scope.root.dataset.yearPickBound) {
        ctx.scope.root.dataset.yearPickBound = '1';
        ctx.scope.onDocument('click', (e) => {
            if (e.target.closest('.yf-ctl'))
                return;
            ctx.scope.$$('[data-year-pick]').forEach((x) => { x.hidden = true; });
        });
    }
    const commit = (text) => {
        const err = yearsError(text);
        if (errEl)
            errEl.textContent = err;
        if (input)
            input.classList.toggle('yf-bad', !!err);
        oi[key] = parseYears(text);
    };
    if (input) {
        input.oninput = () => {
            const clean = input.value.replace(/[^\d,\s]/g, '');
            if (clean !== input.value) {
                const pos = input.selectionStart;
                input.value = clean;
                input.setSelectionRange(pos - 1, pos - 1);
            }
            commit(input.value);
            repaintPick();
        };
        input.onwheel = () => { if (document.activeElement === input)
            input.blur(); };
        input.onkeydown = (e) => { if (e.key === 'ArrowUp' || e.key === 'ArrowDown')
            e.preventDefault(); };
    }
    function repaintPick(from) {
        if (!pick)
            return;
        const list = parseYears(input ? input.value : '');
        const start = from != null ? from : pageStart(list);
        pick.innerHTML = pickBodyHTML(key, list, start);
        bindPick();
    }
    function bindPick() {
        if (!pick)
            return;
        pick.querySelectorAll('[data-year-page]').forEach((nav) => {
            nav.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                repaintPick(+nav.dataset.yearPage.split('|')[1]);
            };
        });
        pick.querySelectorAll('[data-year-set]').forEach((btn) => {
            btn.onclick = (e) => {
                e.preventDefault();
                e.stopPropagation();
                const y = btn.dataset.yearSet.split('|')[1];
                const list = parseYears(input ? input.value : '');
                const i = list.indexOf(y);
                if (i >= 0)
                    list.splice(i, 1);
                else
                    list.push(y);
                list.sort((a, b) => +a - +b);
                if (input)
                    input.value = list.join(', ');
                commit(list.join(', '));
                repaintPick(+btn.closest('.yf-pick').querySelector('.yf-pick-range').textContent.split('—')[0]);
            };
        });
    }
    bindPick();
    const cal = box.querySelector('[data-year-cal]');
    if (cal)
        cal.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            ctx.scope.$$('[data-year-pick]').forEach((x) => { if (x !== pick)
                x.hidden = true; });
            if (!pick)
                return;
            if (pick.hidden)
                repaintPick();
            pick.hidden = !pick.hidden;
        };
}
