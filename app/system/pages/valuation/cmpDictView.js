import { dateFieldHTML } from '../../kernel/dateField.js';
import { esc } from '../../kernel/dom.js';
import { tabsHTML } from '../../kernel/tabs.js';
import { toast } from '../../kernel/toast.js';
import { getFormatLocale, pageText, t } from '../../localization/index.js';
import { inputValue, parseInput } from './costMath.js';
import { CALC_PARAMS, CMP_TYPES, CORRECTIONS, PRICE_PARAMS, VALUE_COEFS, correctionKey, editionAt, hasCoefs, saveCmpEdition } from './cmpDict.js';
import { showFailure } from '../../kernel/failure.js';
export const MARKET_TABS = ['corrections', 'params', 'prices', 'values'];
const today = () => new Date().toISOString().slice(0, 10);
const dateText = (iso) => {
    if (!iso)
        return '—';
    const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString(getFormatLocale());
};
const typeName = (key) => t('cmp.type.' + key);
const paramName = (key) => PRICE_PARAMS.find((p) => p.key === key)?.name || key;
const CAT = () => PRICE_PARAMS.filter(hasCoefs);
const currentTag = () => ` <span class="va-tag va-tag-ok">${pageText('cost.params.current')}</span>`;
const num = (v, d = 2) => (v == null ? '—' : inputValue(v, d));
export function createMarketDraft() {
    return {
        params: { type: 'land', valid_from: today(), depth: '365', spread: '100' },
        values: { param: 'form', value: '', k: '', valid_from: today() },
        corrections: correctionDraft(''),
    };
}
function formHTML(kind, fields, label) {
    return `<form class="va-grid va-param-form" data-mform="${kind}">${fields}
    <div class="va-field va-param-submit"><button class="btn btn-primary" type="submit">${pageText(label)}</button></div></form>`;
}
const field = (label, input) => `<label class="va-field"><span class="va-lbl">${label}</span>${input}</label>`;
const select = (name, opts, value) => `<select class="select" name="${name}">${opts.map(([k, l]) => `<option value="${esc(k)}"${String(k) === String(value) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
const input = (name, value, extra = '') => `<input class="input" name="${name}" value="${esc(value)}"${extra}>`;
function currentSet(rows, groupKey) {
    const groups = new Map();
    rows.forEach((r) => { const g = groupKey(r); if (!groups.has(g))
        groups.set(g, []); groups.get(g).push(r); });
    return new Set([...groups.values()].map((list) => editionAt(list, today())).filter(Boolean));
}
function paramsHTML(d) {
    const cur = currentSet(CALC_PARAMS, (r) => r.type);
    const order = CMP_TYPES.map((x) => x.key);
    const rows = [...CALC_PARAMS].sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type) || b.valid_from.localeCompare(a.valid_from));
    return `<p class="va-hint">${pageText('cmp.dict.paramsHint')}</p>
    ${formHTML('params', field(pageText('cmp.type'), select('type', CMP_TYPES.map((x) => [x.key, typeName(x.key)]), d.type))
        + field(pageText('cost.params.validFrom'), dateFieldHTML({ value: d.valid_from, attrs: 'name="valid_from"', required: true }))
        + field(pageText('cmp.p.depth'), input('depth', d.depth, ' inputmode="numeric" required'))
        + field(esc(t('cmp.dict.spreadUsd')), input('spread', d.spread, ' inputmode="decimal"')), 'cost.params.add')}
    <div class="va-scroll"><table class="va-tbl">
      <thead><tr><th>${pageText('cmp.type')}</th><th>${pageText('cost.params.validFrom')}</th><th class="va-num">${pageText('cmp.p.depth')}</th>
        <th class="va-num">${esc(t('cmp.dict.spreadUsd'))}</th><th class="va-num">${pageText('cmp.p.min')}</th></tr></thead>
      <tbody>${rows.map((r) => `<tr${cur.has(r) ? ' class="va-row-current"' : ''}><td>${esc(typeName(r.type))}${cur.has(r) ? currentTag() : ''}</td>
        <td>${esc(dateText(r.valid_from))}</td><td class="va-num">${r.depth}</td><td class="va-num">${num(r.spread)}</td>
        <td class="va-num">${r.min} <span class="muted">${pageText('cmp.dict.fromBase')}</span></td></tr>`).join('')}</tbody>
    </table></div>`;
}
function valuesHTML(d) {
    const cur = currentSet(VALUE_COEFS, (r) => r.param + '|' + r.value);
    const order = PRICE_PARAMS.map((p) => p.key);
    const rows = [...VALUE_COEFS].sort((a, b) => order.indexOf(a.param) - order.indexOf(b.param) || b.valid_from.localeCompare(a.valid_from));
    return `<p class="va-hint">${pageText('cmp.dict.valuesHint')}</p>
    ${formHTML('values', field(pageText('cmp.param'), select('param', CAT().map((p) => [p.key, p.name]), d.param))
        + field(pageText('cmp.dict.value'), input('value', d.value, ' required'))
        + field(pageText('cmp.dict.coef'), input('k', d.k, ' inputmode="decimal" required'))
        + field(pageText('cost.params.validFrom'), dateFieldHTML({ value: d.valid_from, attrs: 'name="valid_from"', required: true })), 'cost.params.add')}
    <div class="va-scroll"><table class="va-tbl">
      <thead><tr><th>${pageText('cmp.param')}</th><th>${pageText('cmp.dict.value')}</th><th class="va-num">${pageText('cmp.dict.coef')}</th>
        <th>${pageText('cost.params.validFrom')}</th></tr></thead>
      <tbody>${rows.map((r) => `<tr${cur.has(r) ? ' class="va-row-current"' : ''}><td>${esc(paramName(r.param))}</td>
        <td>${esc(r.value)}${cur.has(r) ? currentTag() : ''}</td>
        <td class="va-num">${r.k == null ? `<span class="va-tag">${pageText('cmp.dict.noCoef')}</span>` : num(r.k)}</td>
        <td>${esc(dateText(r.valid_from))}</td></tr>`).join('')}</tbody>
    </table></div>
    <div class="va-note">${pageText('cmp.dict.manualParams')}: ${esc(PRICE_PARAMS.filter((p) => !hasCoefs(p)).map((p) => p.name).join(', '))}</div>`;
}
const lastEdition = (code) => CORRECTIONS.filter((c) => c.code === code).sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0] || null;
function correctionDraft(code) {
    const c = code ? lastEdition(code) : null;
    return c
        ? { base: code, code, name: c.name, param: c.param, no: String(c.no), types: [...c.types], status: c.status, valid_from: today(), valid_to: '' }
        : { base: '', code: '', name: t('cmp.dict.namePrefix'), param: PRICE_PARAMS[0].key, no: '', types: [], status: 'active', valid_from: today(), valid_to: '' };
}
function pricesHTML() {
    return `<p class="va-hint">${pageText('cmp.dict.pricesHint')}</p>
    <div class="va-scroll"><table class="va-tbl">
      <thead><tr><th>${pageText('cmp.dict.code')}</th><th>${pageText('cmp.dict.name')}</th><th>${pageText('cmp.dict.kind')}</th>
        <th>${pageText('cmp.dict.analogOnly')}</th><th>${pageText('cmp.dict.types')}</th></tr></thead>
      <tbody>${PRICE_PARAMS.map((p) => `<tr><td class="mono">${esc(p.code)}</td><td>${esc(p.name)}</td><td>${pageText('cmp.kind.' + p.kind)}</td>
        <td>${pageText(p.analogOnly ? 'cmp.match.yes' : 'cmp.match.no')}</td><td>${esc(p.types.map(typeName).join(', '))}</td></tr>`).join('')}</tbody>
    </table></div>`;
}
function typesText(types) {
    if (CMP_TYPES.every((x) => types.includes(x.key)))
        return t('cmp.dict.allTypes');
    return [...new Set(types.map((k) => t('cmp.typeShort.' + k)))].join(', ');
}
function correctionsHTML(d) {
    const now = today();
    const codes = [...new Set(CORRECTIONS.map((c) => c.code))];
    const cur = codes.map((code) => editionAt(CORRECTIONS.filter((c) => c.code === code), now)).filter((c) => c && c.status === 'active');
    const rows = [...CORRECTIONS].sort((a, b) => (a.status === 'active' ? 0 : 1) - (b.status === 'active' ? 0 : 1) || a.no - b.no
        || a.code.localeCompare(b.code) || b.valid_from.localeCompare(a.valid_from));
    const forType = (type) => cur.filter((c) => c.types.includes(type)).length;
    const editions = new Set(CORRECTIONS.map((c) => c.valid_from));
    const lastFrom = [...editions].filter((x) => x <= now).sort().pop();
    const kpi = (label, v) => `<div class="va-kpi"><span class="va-lbl">${label}</span><b>${v}</b></div>`;
    const types = `<div class="va-field va-sp2" role="group" aria-labelledby="cmp-types-lbl"><span class="va-lbl" id="cmp-types-lbl">${pageText('cmp.dict.types')}</span>
      ${CMP_TYPES.map((x) => `<label class="va-check-row"><input type="checkbox" name="types" value="${x.key}"${d.types.includes(x.key) ? ' checked' : ''}> ${esc(typeName(x.key))}</label>`).join('')}</div>`;
    const formOpen = d.open ?? !!(d.base || d.code);
    const matrix = `<div class="va-scroll"><table class="va-tbl ap-mx">
      <thead><tr><th>${pageText('cmp.dict.code')}</th><th>${pageText('cmp.dict.corrName')}</th>${CMP_TYPES.map((x) => `<th class="ap-mx-c">${esc(t('cmp.typeShort.' + x.key))}</th>`).join('')}<th></th></tr></thead>
      <tbody>${[...cur].sort((a, b) => a.no - b.no || a.code.localeCompare(b.code)).map((c) => `<tr>
        <td>${c.code ? esc(c.code) : '—'}</td><td>${esc(c.name)}</td>
        ${CMP_TYPES.map((x) => `<td class="ap-mx-c">${c.types.includes(x.key) ? `<span class="ap-mx-in" title="${esc(t('cmp.dict.matrixPlace'))}">${c.no}</span>` : '<span class="ap-mx-out">·</span>'}</td>`).join('')}
        <td class="va-right"><button type="button" class="btn btn-ghost btn-sm" data-mcorr="${esc(c.code)}">${pageText('cmp.dict.edit')}</button></td></tr>`).join('')}</tbody>
    </table></div>`;
    return `<div><div class="va-subh">${pageText('cmp.dict.badge')} · ${pageText('cmp.dict.title')}</div>
      <p class="va-hint">${esc(t('cmp.dict.subtitle', { d: dateText(lastFrom) }))}</p></div>
    ${matrix}
    <div class="va-subh">${pageText('cmp.dict.history')}</div>
    <div class="va-scroll"><table class="va-tbl">
      <thead><tr><th>${pageText('cmp.dict.code')}</th><th>${pageText('cmp.no')}</th><th>${pageText('cmp.dict.corrName')}</th>
        <th>${pageText('cmp.param')}</th><th>${pageText('cmp.dict.types')}</th><th>${pageText('cost.params.validFrom')}</th>
        <th>${pageText('cmp.dict.status')}</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${r.code ? esc(r.code) : '—'}</td><td>${r.no}</td><td>${esc(r.name)}</td><td>${esc(paramName(r.param))}</td>
        <td>${esc(typesText(r.types))}</td><td>${esc(dateText(r.valid_from))}</td>
        <td><span class="va-tag ${r.status === 'active' ? 'va-tag-ok' : 'va-tag-muted'}">${pageText('cmp.dict.' + r.status)}</span></td></tr>`).join('')}</tbody>
    </table></div>
    <div class="va-kpis">${kpi(pageText('cmp.dict.kpiActive'), cur.length)}${kpi(pageText('cmp.dict.kpiLand'), forType('land'))}
      ${kpi(pageText('cmp.dict.kpiCommercial'), forType('commercial'))}${kpi(pageText('cmp.dict.kpiEditions'), editions.size)}</div>
    <div class="va-note">${pageText('cmp.dict.corrHint')}</div>
    <div><button type="button" class="btn btn-ghost btn-sm" data-mform-open aria-expanded="${formOpen}">${formOpen ? '▾' : '▸'} ${pageText('cmp.dict.addEdition')}</button></div>
    ${formOpen ? `<p class="va-hint">${pageText('cmp.dict.formHint')}</p>
    ${formHTML('corrections', field(pageText('cmp.dict.base'), select('base', [['', t('cmp.dict.newCorr')], ...codes.map(lastEdition).map((c) => [c.code, `${c.code || '—'} · ${c.name}`])], d.base))
        + field(pageText('cmp.dict.code'), input('code', d.code, `${d.base ? ' readonly' : ''} required`))
        + field(pageText('cmp.dict.name'), input('name', d.name, ' required'))
        + field(pageText('cmp.param'), select('param', PRICE_PARAMS.map((p) => [p.key, p.name]), d.param))
        + field(pageText('cmp.no'), input('no', d.no, ' inputmode="numeric" required'))
        + field(pageText('cost.params.validFrom'), dateFieldHTML({ value: d.valid_from, attrs: 'name="valid_from"', required: true }))
        + field(pageText('cmp.dict.validTo'), dateFieldHTML({ value: d.valid_to, attrs: 'name="valid_to"' }))
        + field(pageText('cmp.dict.status'), select('status', [['active', t('cmp.dict.active')], ['archive', t('cmp.dict.archive')]], d.status))
        + types, d.base ? 'cmp.dict.addEdition' : 'cmp.dict.addCorr')}` : ''}`;
}
export function marketDictHTML(tab, draft) {
    const sub = tabsHTML({ items: MARKET_TABS.map((key) => ({ key, label: t('cmp.dict.tab.' + key) })), active: tab, attr: 'data-mtab', className: 'va-subtabs' });
    const body = tab === 'values' ? valuesHTML(draft.values) : tab === 'corrections' ? correctionsHTML(draft.corrections)
        : tab === 'prices' ? pricesHTML() : paramsHTML(draft.params);
    return `<section class="card t-blue">
      <div class="card-head">${sub}<span class="va-tag va-tag-ok">${pageText('cmp.dict.stored')}</span></div>
      <div class="card-body-wrap"><div class="card-pad va-body">${body}</div></div>
    </section>`;
}
function editionBody(kind, d) {
    if (!d.valid_from)
        return { err: 'cmp.dict.err.date' };
    if (kind === 'params') {
        const depth = parseInput(d.depth);
        if (depth == null || depth <= 0 || !Number.isInteger(depth))
            return { err: 'cmp.dict.err.depth' };
        const base = CALC_PARAMS.filter((p) => p.type === d.type).sort((a, b) => b.valid_from.localeCompare(a.valid_from))[0];
        return { body: { kind: 'type_param', key: d.type, valid_from: d.valid_from, depth, spread: parseInput(d.spread), min: base ? base.min : 3 } };
    }
    if (kind === 'values') {
        const k = parseInput(d.k);
        if (!String(d.value).trim())
            return { err: 'cmp.dict.err.value' };
        if (k == null || k <= 0)
            return { err: 'cmp.dict.err.coef' };
        const value = String(d.value).trim();
        return { body: { kind: 'value_coef', key: `${d.param}|${value}`, valid_from: d.valid_from, param: d.param, value, k } };
    }
    const checked = checkCorrection(d);
    if (checked.err)
        return checked;
    const { row } = checked;
    return { body: { kind: 'correction', key: correctionKey(row), ...row } };
}
const dayBefore = (iso) => new Date(Date.parse(iso) - 86400000).toISOString().slice(0, 10);
const sameTypes = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
function checkCorrection(d) {
    const code = String(d.code || '').trim();
    const name = String(d.name || '').trim();
    const no = parseInput(d.no);
    const types = d.types || [];
    if (!code)
        return { err: 'cmp.dict.err.code' };
    if (!name || name === t('cmp.dict.namePrefix').trim())
        return { err: 'cmp.dict.err.name' };
    if (!d.param)
        return { err: 'cmp.dict.err.param' };
    if (no == null || no <= 0 || !Number.isInteger(no))
        return { err: 'cmp.dict.err.no' };
    if (!types.length)
        return { err: 'cmp.dict.err.types' };
    if (d.valid_to && d.valid_to < d.valid_from)
        return { err: 'cmp.dict.err.validTo' };
    const prev = lastEdition(code);
    if (!d.base && prev)
        return { err: 'cmp.dict.err.codeTaken' };
    const clash = d.status === 'active' && [...new Set(CORRECTIONS.map((c) => c.code))].filter((x) => x !== code)
        .map((x) => editionAt(CORRECTIONS.filter((c) => c.code === x), d.valid_from))
        .some((c) => c && c.status === 'active' && c.no === no && c.types.some((x) => types.includes(x)));
    if (clash)
        return { err: 'cmp.dict.err.noTaken' };
    const row = { code, name, param: d.param, no, types: [...types], status: d.status, valid_from: d.valid_from, valid_to: d.valid_to || null };
    if (prev && d.valid_from <= prev.valid_from && (prev.no !== no || !sameTypes(prev.types, types) || d.valid_from < prev.valid_from)) {
        return { err: 'cmp.dict.err.newEdition' };
    }
    return { row, prev };
}
export function addCorrection(d) {
    const { err, row, prev } = checkCorrection(d);
    if (err)
        return err;
    if (prev && d.valid_from <= prev.valid_from) {
        Object.assign(prev, row);
        return null;
    }
    if (prev)
        CORRECTIONS.filter((c) => c.code === row.code && (!c.valid_to || c.valid_to >= d.valid_from)).forEach((c) => { c.valid_to = dayBefore(d.valid_from); });
    CORRECTIONS.push(row);
    return null;
}
export function bindMarketDict(scope, draft, render) {
    scope.on('click', '[data-mcorr]', (e, btn) => {
        draft.corrections = { ...correctionDraft(btn.dataset.mcorr), open: true };
        render();
        scope.$('[data-mform="corrections"] [name="name"]')?.focus();
    });
    scope.on('click', '[data-mform-open]', () => { const c = draft.corrections; c.open = !(c.open ?? !!(c.base || c.code)); render(); });
    scope.on('input', '[data-mform] input:not([type=checkbox])', (e, el) => { const kind = el.closest('[data-mform]').dataset.mform; if (el.name)
        draft[kind][el.name] = el.value; });
    scope.on('change', '[data-mform] select, [data-mform] input[type="date"], [data-mform] input[type=checkbox]', (e, el) => {
        const kind = el.closest('[data-mform]').dataset.mform;
        if (el.type === 'checkbox') {
            const list = draft[kind][el.name] || [];
            draft[kind][el.name] = el.checked ? [...new Set([...list, el.value])] : list.filter((x) => x !== el.value);
            return;
        }
        if (el.name)
            draft[kind][el.name] = el.value;
        if (kind === 'corrections' && el.name === 'base') {
            draft.corrections = { ...correctionDraft(el.value), open: true };
            render();
        }
    });
    scope.on('submit', '[data-mform]', async (e, form) => {
        e.preventDefault();
        const kind = form.dataset.mform;
        if (draft.busy)
            return;
        const { err, body } = editionBody(kind, draft[kind]);
        if (err) {
            toast(t(err), 'err');
            return;
        }
        draft.busy = true;
        try {
            await saveCmpEdition(body);
            if (kind === 'values')
                draft.values = { ...draft.values, value: '', k: '' };
            if (kind === 'corrections')
                draft.corrections = { ...correctionDraft(draft.corrections.code), open: true };
            toast(t('cmp.dict.added'), 'ok');
        }
        catch (failure) {
            showFailure(failure, { title: t('cost.saveRefused') });
        }
        draft.busy = false;
        render();
    });
}
