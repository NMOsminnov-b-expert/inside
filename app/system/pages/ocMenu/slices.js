import { t as translateText, getFormatLocale } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { emptyFilter, myPerms, isMovableTab, ESTATE_ONLY_FLAGS } from './state.js';
import { sliceCounts } from './query.js';
export const STATUS = {
    filling: 11,
    mlCheck: 24,
    oiOnCheck: 26,
    oiCertified: 25,
    certifiedByDocs: 12,
    inspectionAssigned: 21,
    inspected: 13,
    certifiedAfterInspection: 14,
    readyForValuation: 16,
    archived: 19,
};
export function sliceDefs() {
    return [
        { key: 'my-insp', serverKey: 'my_insp', label: translateText('pages.my.inspections'), hint: translateText('pages.my.inspections.documents.verified'),
            patch: { mine: 'insp', status: [STATUS.inspectionAssigned] } },
        { key: 'my-cod', serverKey: 'my_cod', label: translateText('pages.my.verifications'), hint: translateText('pages.my.data.entry.work'),
            patch: { mine: 'cod', status: [STATUS.filling, STATUS.mlCheck, STATUS.oiOnCheck, STATUS.oiCertified, STATUS.inspected] } },
        { key: 'my-op', serverKey: 'my_op', label: translateText('pages.my.entry'), hint: translateText('pages.my.entry.hint'),
            patch: { mine: 'op', status: [STATUS.filling, STATUS.mlCheck, STATUS.oiOnCheck, STATUS.oiCertified] } },
        { key: 'my-all', serverKey: 'my_all', label: translateText('pages.all.my.properties'), hint: translateText('pages.me.in.any.role'),
            patch: { mine: 'any' } },
        { key: 'notes', serverKey: 'notes', label: translateText('pages.with.pending.notes'), hint: translateText('pages.unresolved.comments'),
            patch: { flags: ['pendingNotes'] } },
        { key: 'defects', serverKey: 'defects', label: translateText('pages.technical.passport.photo.discrepancy'), hint: translateText('pages.verification.required'),
            patch: { flags: ['defects'] } },
        { key: 'ml', serverKey: 'ml', label: translateText('ml.slice.pending'), hint: translateText('ml.slice.pendingHint'),
            patch: { flags: ['mlUnverified'] } },
        { key: 'ml-eni', serverKey: 'ml_eni', label: translateText('ml.slice.eni'), hint: translateText('ml.slice.levelHint'),
            patch: { flags: ['mlEni'] }, group: 'ml' },
        { key: 'ml-title', serverKey: 'ml_title', label: translateText('ml.slice.title'), hint: translateText('ml.slice.levelHint'),
            patch: { flags: ['mlTitle'] }, group: 'ml' },
        { key: 'ml-full', serverKey: 'ml_full', label: translateText('ml.slice.full'), hint: translateText('ml.slice.levelHint'),
            patch: { flags: ['mlFull'] }, group: 'ml' },
        { key: 'kind-undefined', serverKey: 'kind_undefined', label: translateText('ml.slice.undefined'), hint: translateText('ml.slice.undefinedHint'),
            patch: { flags: ['kindUndefined'] } },
        { key: 'no-cod', serverKey: 'no_cod', label: translateText('pages.slice.no.cod'), hint: translateText('pages.slice.no.cod.hint'),
            patch: { flags: ['noCod'] } },
        { key: 'no-op', serverKey: 'no_op', label: translateText('pages.slice.no.op'), hint: translateText('pages.slice.no.op.hint'),
            patch: { flags: ['noOp'] }, needs: 'my-cod' },
        { key: 'no-insp', serverKey: 'no_insp', label: translateText('pages.slice.no.insp'), hint: translateText('pages.slice.no.insp.hint'),
            patch: { flags: ['noInsp'] } },
        { key: 'no-appr', serverKey: 'no_appr', label: translateText('pages.slice.no.appr'), hint: translateText('pages.slice.no.appr.hint'),
            patch: { flags: ['noAppr'] } },
        { key: 'stale', serverKey: 'stale', label: translateText('pages.unchanged.for.30.days'), hint: translateText('pages.not.updated.recently'),
            patch: { staleDays: 30 } },
    ];
}
export const SLICE_NARROW = {
    'my-cod': { flag: 'noOp', serverKey: 'my_cod_no_op', label: 'pages.slice.narrow.noOp' },
    'my-op': { flag: 'noCod', serverKey: 'my_op_no_cod', label: 'pages.slice.narrow.noCod' },
};
const NARROW_MEMO = 'inside.sliceNarrow';
function narrowMemo() {
    try {
        const memo = JSON.parse(localStorage.getItem(NARROW_MEMO) || '{}');
        return memo && typeof memo === 'object' ? memo : {};
    }
    catch {
        return {};
    }
}
export const narrowPref = (key) => !!narrowMemo()[key];
export function setNarrowPref(key, on) {
    try {
        localStorage.setItem(NARROW_MEMO, JSON.stringify({ ...narrowMemo(), [key]: !!on }));
    }
    catch { }
}
export function isNarrowed(state) {
    const narrow = SLICE_NARROW[state.sliceKey];
    return !!narrow && (state.filter.flags || []).includes(narrow.flag);
}
export function filterForSlice(def, person, narrow = false) {
    const f = emptyFilter();
    const p = def.patch;
    if (p.mine)
        f.mine = { role: p.mine, person };
    if (p.status)
        f.status = p.status.map(String);
    if (p.flags)
        f.flags = p.flags.slice();
    if (p.staleDays)
        f.staleDays = p.staleDays;
    if (narrow && SLICE_NARROW[def.key])
        f.flags.push(SLICE_NARROW[def.key].flag);
    return f;
}
export function narrowFor(def, attr) {
    if (!SLICE_NARROW[def.key])
        return false;
    if (attr === undefined)
        return narrowPref(def.key);
    const on = attr === '1';
    setNarrowPref(def.key, on);
    return on;
}
const fmtCount = (n) => (n === undefined ? '—' : Number(n).toLocaleString(getFormatLocale()));
export function narrowToggleHTML(state) {
    const narrow = SLICE_NARROW[state.sliceKey];
    const def = narrow && sliceDefs().find((d) => d.key === state.sliceKey);
    if (!def)
        return '';
    const counts = sliceCounts();
    const on = isNarrowed(state);
    return `<div class="reg-narrow" role="group" aria-label="${esc(translateText('pages.slice.narrow.label'))}" data-tone="${sliceTone(def.key)}">
    <button type="button" data-narrow-set="0" aria-pressed="${!on}">${esc(translateText('pages.all'))}<b>${fmtCount(counts[def.serverKey])}</b></button>
    <button type="button" data-narrow-set="1" aria-pressed="${on}" title="${esc(translateText(`${narrow.label}.hint`))}">${esc(translateText(`${narrow.label}.toggle`))}<b>${fmtCount(counts[narrow.serverKey])}</b></button>
  </div>`;
}
export function sliceVisible(def, allowed) {
    if (def.key.startsWith('my-'))
        return allowed.includes(def.key);
    return !def.needs || allowed.includes(def.needs);
}
export function sliceDefsFor(state) {
    const defs = sliceDefs();
    if (!isMovableTab(state))
        return defs;
    return defs.filter((d) => d.key !== 'ml' && d.group !== 'ml'
        && !(d.patch.flags || []).some((f) => ESTATE_ONLY_FLAGS.includes(f)));
}
export const SLICE_SECTIONS = [
    { key: 'mine', tone: 'blue', label: 'pages.slices.mine', keys: ['my-insp', 'my-cod', 'my-op', 'my-all'] },
    { key: 'attention', tone: 'amber', label: 'pages.slices.attention', keys: ['notes', 'defects', 'stale'] },
    { key: 'staff', tone: 'rose', label: 'pages.slices.staff', keys: ['no-cod', 'no-op', 'no-insp', 'no-appr'] },
    { key: 'ml', tone: 'violet', label: 'pages.slices.ml', keys: ['ml', 'ml-eni', 'ml-title', 'ml-full', 'kind-undefined'] },
];
export const sliceTone = (key) => (SLICE_SECTIONS.find((sec) => sec.keys.includes(key)) || { tone: 'blue' }).tone;
export function myWorkCount() {
    const counts = sliceCounts();
    const allowed = myPerms().slices;
    return ['my-insp', 'my-cod', 'my-op'].filter((k) => allowed.includes(k))
        .reduce((n, k) => n + (counts[k.replace('-', '_')] || 0), 0);
}
export function slicesHTML(state) {
    const counts = sliceCounts();
    const allowed = myPerms().slices;
    const defs = sliceDefsFor(state).filter((d) => sliceVisible(d, allowed));
    const narrowed = isNarrowed(state);
    const row = ({ key, n, active, cls = '', narrow = '', label, hint }) => `<button class="reg-slice ${cls} ${active ? 'active' : ''} ${n ? '' : 'is-zero'}"
      data-slice="${esc(key)}"${narrow ? ` data-narrow="${narrow}"` : ''} title="${esc(hint)}">
      <span>${esc(label)}</span>
      <b>${fmtCount(n)}</b>
    </button>`;
    const button = (d) => {
        const narrow = SLICE_NARROW[d.key];
        const own = state.sliceKey === d.key;
        const main = row({ key: d.key, n: counts[d.serverKey], active: own && !narrowed, narrow: narrow ? '0' : '', label: d.label, hint: d.hint });
        return narrow ? main + row({ key: d.key, n: counts[narrow.serverKey], active: own && narrowed, cls: 'reg-slice-sub', narrow: '1',
            label: translateText(narrow.label), hint: translateText(`${narrow.label}.hint`) }) : main;
    };
    return `<div class="slc-panel">${SLICE_SECTIONS.map((sec) => {
        const items = sec.keys.map((k) => defs.find((d) => d.key === k)).filter(Boolean);
        return items.length ? `<section class="slc-sec" data-tone="${sec.tone}">
      <h4>${esc(translateText(sec.label))}</h4>
      ${items.map(button).join('')}
    </section>` : '';
    }).join('')}</div>`;
}
