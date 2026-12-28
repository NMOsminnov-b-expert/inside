import { tableTools, bindTools, bindPhoneExport, collectPages } from '../../kernel/tableTools.js';
import { connectRail, railHTML, fieldConditions, filterRows, withoutField } from '../../kernel/tableFilters.js';
import { readNoteTarget, noteTargetPath } from '../../kernel/noteTargets.js';
import { isMobilePaging, mobilePageSize, saveMobilePageSize } from '../../kernel/mobilePaging.js';
import { t as translateText, pageText } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { snapFold, fold } from '../../kernel/motion.js';
import { splitAddress, shortPlace, glueAddress } from '../../kernel/phoneKit.js';
import { apiGet, apiPost, apiPut, listQuery } from '../../kernel/api.js';
import { MENU_HREF, NOTES_HREF, go, parse } from '../../kernel/router.js';
import { setCrumbs, setActiveNav } from '../../shell/shellStore.js';
import { typeIconHTML } from '../../kernel/typeIcons.js';
import { fmtEni, fmtDateTime, plural as pluralOf } from '../../kernel/fmt.js';
import { kindByCode, OC_KINDS } from '../../kernel/ocKinds.js';
import { canManageNote } from '../../kernel/session.js';
import { pagerHTML, pageCountOf, PAGE_SIZES } from '../../kernel/dataTable.js';
import { orderedColumns, columnVarsStyle, cellStyle, headAttrs, colLabelHTML, resizeGripHTML, loadColumns, saveColumns, applyFit, bindColumnResize, } from '../../kernel/columns.js';
import { confirmDialog } from '../../kernel/dialog.js';
import { highlightMentions, bindMentions, noteMentionIds, shortPersonName } from '../../kernel/mentions.js';
const PAGE_SIZE_KEY = 'inside.notes.pageSize';
const SCOPE_KEY = 'inside.notes.scope';
const VIEW_KEY = 'inside.notes.view';
const COLUMNS_KEY = 'inside.notes.columns';
const STALE_DAYS = 30;
const FRESH_DAYS = 7;
const DAY_MS = 864e5;
const SIDE_EXIT_MS = 180;
function loadScope() {
    try {
        return localStorage.getItem(SCOPE_KEY) === 'all' ? 'all' : 'mine';
    }
    catch {
        return 'mine';
    }
}
function saveScope(scope) {
    try {
        localStorage.setItem(SCOPE_KEY, scope);
    }
    catch { }
}
function loadView() {
    try {
        return localStorage.getItem(VIEW_KEY) === 'rows' ? 'rows' : 'groups';
    }
    catch {
        return 'groups';
    }
}
function saveView(view) {
    try {
        localStorage.setItem(VIEW_KEY, view);
    }
    catch { }
}
const loadPageSize = () => {
    if (isMobilePaging())
        return mobilePageSize();
    try {
        const v = Number(localStorage.getItem(PAGE_SIZE_KEY));
        return PAGE_SIZES.includes(v) ? v : 25;
    }
    catch {
        return 25;
    }
};
const savePageSize = (n) => {
    if (isMobilePaging()) {
        saveMobilePageSize(n);
        return;
    }
    try {
        localStorage.setItem(PAGE_SIZE_KEY, String(n));
    }
    catch { }
};
const FILTERS = [
    { key: 'pending', label: translateText('pages.pending'), done: false },
    { key: 'done', label: translateText('pages.completed'), done: true },
    { key: 'all', label: translateText('pages.all'), done: null },
];
const COLUMNS = [
    { key: 'mark', label: '', width: 44, fixed: true },
    { key: 'text', label: translateText('pages.nt.col.note'), width: 0 },
    { key: 'object', minWidth: 154, label: translateText('pages.nt.col.object'), width: 230 },
    { key: 'author', minWidth: 110, label: translateText('pages.nt.col.author'), width: 160 },
    { key: 'to', minWidth: 82, label: translateText('pages.nt.col.to'), width: 96 },
    { key: 'replies', minWidth: 86, label: translateText('pages.nt.col.replies'), width: 96, align: 'right' },
    { key: 'age', minWidth: 116, label: translateText('pages.nt.col.age'), width: 120, align: 'right' },
];
const DEFAULT_COLUMNS = COLUMNS.map((c) => c.key);
const moment = fmtDateTime;
export function noteAge(created, now = Date.now()) {
    const at = Date.parse(created);
    return Number.isFinite(at) ? Math.max(0, Math.floor((now - at) / DAY_MS)) : 0;
}
export function ageTier(note, now = Date.now()) {
    if (note.done)
        return 'done';
    const days = noteAge(note.created, now);
    return days > STALE_DAYS ? 'stale' : days > FRESH_DAYS ? 'aging' : 'fresh';
}
export function ageLabel(note, now = Date.now()) {
    if (note.done)
        return translateText('pages.nt.age.done');
    const days = noteAge(note.created, now);
    if (days === 0)
        return translateText('pages.nt.age.today');
    if (days === 1)
        return translateText('pages.nt.age.yesterday');
    return translateText('pages.nt.age.days', { n: days });
}
const noteFields = { text: { path: 'text' }, replies: { kind: 'number', path: 'replies_count' }, age: { kind: 'date', clock: true, path: 'created', title: translateText('pages.ft.created') } };
export function notesFilter(state, now = Date.now()) {
    const parts = [];
    const fields = fieldConditions(noteFields, state.fields);
    if (fields)
        parts.push(fields);
    if (state.scope === 'mine')
        parts.push('mine eq true');
    const f = FILTERS.find((x) => x.key === state.filter);
    if (f && f.done !== null)
        parts.push(`done eq ${f.done}`);
    if (state.toMe)
        parts.push('to_me eq true');
    if (state.stale)
        parts.push(`done eq false and created lt ${new Date(now - STALE_DAYS * DAY_MS).toISOString()}`);
    if (state.authors && state.authors.length)
        parts.push(`(${state.authors.map((a) => `author/id eq ${Number(a.id)}`).join(' or ')})`);
    if (state.kinds && state.kinds.length)
        parts.push(`(${state.kinds.map((k) => `card_type_code eq '${String(k).replace(/'/g, "''")}'`).join(' or ')})`);
    return parts.join(' and ');
}
export function sliceCounts(rows, state) {
    const scopeOk = (r, scope) => scope === 'all' || r.mine;
    const stateOk = (r, key) => key === 'all' || (key === 'done' ? r.done : !r.done);
    const sum = (pred) => (rows || []).reduce((n, r) => n + (pred(r) ? r.count : 0), 0);
    const toMe = (r) => !state.toMe || r.to_me;
    const stale = (r) => !state.stale || r.stale;
    return {
        scope: { mine: sum((r) => r.mine && stateOk(r, state.filter) && toMe(r) && stale(r)),
            all: sum((r) => stateOk(r, state.filter) && toMe(r) && stale(r)) },
        filter: Object.fromEntries(FILTERS.map((f) => [f.key, sum((r) => scopeOk(r, state.scope) && stateOk(r, f.key) && toMe(r) && stale(r))])),
        toMe: sum((r) => scopeOk(r, state.scope) && stateOk(r, state.filter) && r.to_me && stale(r)),
        stale: sum((r) => scopeOk(r, state.scope) && r.stale && toMe(r)),
    };
}
const TONES = ['blue', 'teal', 'violet', 'amber', 'green', 'slate'];
function toneOf(name) {
    let h = 0;
    for (const ch of String(name || ''))
        h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return TONES[h % TONES.length];
}
function initials(name) {
    const p = String(name || '?').trim().split(/\s+/);
    return ((p[0] || '')[0] || '') + ((p[1] || '')[0] || '');
}
const avaHTML = (name) => `<span class="nt-ava tone-${toneOf(name)}" title="${esc(name)}">${esc(initials(name))}</span>`;
export function mountNotes(host) {
    const scope = host.scope;
    const phone = !!scope.root.closest('.mshell');
    let qTimer = 0;
    let seq = 0;
    const savedCols = loadColumns(COLUMNS_KEY, COLUMNS, DEFAULT_COLUMNS);
    const state = {
        filter: 'pending', scope: loadScope(), view: phone ? 'groups' : loadView(), q: '', items: [], total: 0,
        page: Math.max(1, Number(parse(location.hash).query.page) || 1),
        pageSize: loadPageSize(), loading: true, error: null,
        toggled: new Map(), allOpen: false,
        enter: true,
        toMe: false, stale: false, authors: [], kinds: [], counts: null,
        people: new Map(),
        columns: savedCols.order, colWidths: savedCols.widths,
        side: null,
    };
    const groupOpen = (cardId) => (state.q.trim() ? true
        : state.toggled.has(cardId) ? state.toggled.get(cardId) : state.allOpen);
    setActiveNav('notes');
    setCrumbs([{ label: translateText('pages.home'), to: MENU_HREF }, { label: translateText('pages.notes'), current: true }]);
    host.setDrawer(null);
    const notePlural = (n) => pluralOf(n, translateText('pages.note'), translateText('pages.notes.2'), translateText('pages.notes.3'));
    const plural = (n) => pluralOf(n, translateText('pages.property.2'), translateText('pages.properties'), translateText('pages.properties.2'));
    const authorName = (n) => (n.author && n.author.name) || translateText('pages.note.author');
    function whereHTML(n) {
        const target = n.data?.target?.block ? noteTargetPath(readNoteTarget(n)) : '';
        if (n.card_item_letter) {
            return `<span class="nt-where">${esc(translateText('pages.nt.letter', { letter: n.card_item_letter }))}${target ? ` · ${esc(target)}` : ''}</span>`;
        }
        if (target)
            return `<span class="nt-where">${esc(target)}</span>`;
        return `<span class="nt-where whole">${esc(translateText('pages.nt.wholeCard'))}</span>`;
    }
    const ageHTML = (n) => `<span class="nt-age ${ageTier(n)}">${esc(ageLabel(n))}</span>`;
    const canChange = (n) => n.can_write_notes !== false && canManageNote(n.author?.id);
    const lockTitle = (n) => n.can_write_notes === false
        ? esc(translateText('cards.notesReadOnly'))
        : pageText('pages.only.the.author.can.manage.this.note');
    function checkHTML(n) {
        return canChange(n)
            ? `<button type="button" class="nt-chk${n.done ? ' on' : ''}" data-done="${esc(String(n.id))}" data-state="${n.done ? '1' : '0'}"
          title="${esc(n.done ? translateText('pages.reopen') : translateText('pages.mark.as.completed'))}" aria-pressed="${n.done}">${CHECK_SVG}</button>`
            : `<button type="button" class="nt-chk lock${n.done ? ' on' : ''}" data-lock="${n.can_write_notes === false ? '' : esc(authorName(n))}"
          title="${lockTitle(n)}">${n.done ? CHECK_SVG : ''}</button>`;
    }
    function actionsHTML(n) {
        const mine = canChange(n);
        return `<span class="nt-qa">
      ${mine && !n.done ? `<button type="button" data-done="${esc(String(n.id))}" data-state="0" title="${esc(translateText('pages.mark.as.completed'))} (E)">${CHECK_SVG}</button>` : ''}
      ${n.can_write_notes === false ? '' : `<button type="button" data-reply="${esc(String(n.id))}" title="${esc(translateText('pages.nt.reply'))} (R)">${REPLY_SVG}</button>`}
      <button type="button" data-goto="${esc(String(n.id))}" title="${esc(translateText('pages.nt.goto'))} (O)">${GOTO_SVG}</button>
    </span>`;
    }
    const textHTML = (n) => highlightMentions(n.text, n.mentions || [], { short: true });
    const repliesHTML = (n) => (n.replies_count ? `<span class="nt-rep" title="${esc(translateText('pages.nt.replies'))}">${BUBBLE_SVG}${n.replies_count}</span>` : '');
    function phoneNoteHTML(n, open) {
        const mine = canChange(n);
        const author = authorName(n);
        return `<div class="nt-row ${n.done ? 'done' : ''}" data-open="${esc(open)}" data-note-id="${esc(n.id)}" data-note-item="${esc(n.card_item_id || '')}">
      ${mine
            ? `<input type="checkbox" data-done="${esc(String(n.id))}" data-state="${n.done ? '1' : '0'}" ${n.done ? 'checked' : ''}
            title="${n.done ? translateText('pages.reopen') : translateText('pages.mark.as.completed')}">`
            : `<span class="nt-lock" data-lock="${n.can_write_notes === false ? '' : esc(author)}" title="${lockTitle(n)}">
            <input type="checkbox" disabled tabindex="-1" ${n.done ? 'checked' : ''}></span>`}
      <div class="nt-main">
        <div class="nt-text">${esc(n.text)}</div>
        ${n.data?.target?.block ? `<div class="nt-letter">${esc(noteTargetPath(readNoteTarget(n)))}</div>` : ''}
        ${n.card_item_letter ? `<div class="nt-letter">${pageText('pages.building.unit.2')} ${esc(n.card_item_letter)}</div>` : ''}
      </div>
      <div class="nt-side">
        <span class="nt-author">${esc(author)}</span>
        <span class="nt-date">${esc(moment(n.created))}</span>
      </div>
    </div>`;
    }
    function phoneGroupHTML(g) {
        const card = g.card || {};
        const kind = kindByCode(card.type_code);
        const module = kind ? kind.id : '';
        const left = g.pending_count || 0;
        const shown = groupOpen(card.id);
        const eni = card.eni ? fmtEni(card.eni) : '';
        const { street, place } = splitAddress(card.title);
        const title = street || eni || (card.id ? `${translateText('mobile.ui.objectNo')}${card.id}` : translateText('pages.no.address'));
        const sub = [shortPlace(place), street ? eni : ''].filter(Boolean).join(' · ');
        return `<div class="nt-group ${left ? '' : 'closed'} ${shown ? '' : 'folded'}">
      <button type="button" class="ps-r ps-trip nt-group-head" aria-expanded="${shown}" data-toggle="${esc(String(card.id))}">
        ${typeIconHTML(module)}
        <span class="ps-tx"><b>${esc(glueAddress(title))}</b>${sub ? `<small>${esc(sub)}</small>` : ''}</span>
        <span class="ps-v" aria-label="${left ? `${pageText('pages.remaining')} ${left}` : translateText('pages.all.completed')}">${left || '✓'}</span>
        <span class="nt-chev" aria-hidden="true">▾</span>
      </button>
      <div class="nt-group-body"><div class="nt-group-rows">${g.notes.map((x) => phoneNoteHTML(x, `${module}|${card.id}`)).join('')}</div></div>
    </div>`;
    }
    function phoneHeadHTML(count) {
        return `<div class="nt-head">
        <h2>${state.scope === 'mine' ? translateText('pages.my.notes') : translateText('pages.notes')}</h2>
        <div class="nt-mobile-filters">
          <button type="button" data-note-choice="scope" aria-haspopup="dialog"><span>${state.scope === 'mine' ? pageText('pages.mine') : pageText('pages.all')}</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>
          <button type="button" data-note-choice="filter" aria-haspopup="dialog"><span>${FILTERS.find(f => f.key === state.filter)?.label || ''}</span><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m7 10 5 5 5-5"/></svg></button>
        </div>
        <span class="nt-filters nt-scope">
          <button class="btn btn-ghost btn-sm ${state.scope === 'mine' ? 'on' : ''}" data-scope="mine"
            title="${pageText('pages.mine.notes.hint')}">${pageText('pages.mine')}</button>
          <button class="btn btn-ghost btn-sm ${state.scope === 'all' ? 'on' : ''}" data-scope="all"
            title="${pageText('pages.all.notes.hint')}">${pageText('pages.all')}</button>
        </span>
        <span class="nt-filters">
          ${FILTERS.map((f) => `<button class="btn btn-ghost btn-sm ${state.filter === f.key ? 'on' : ''}"
            data-filter="${f.key}">${f.label}</button>`).join('')}
        </span>
        <span class="nt-total">${count}</span>
        ${state.q.trim() ? `<button type="button" class="chip ph-found" data-nt-unsearch aria-label="${pageText('pages.reset')}: ${esc(state.q)}">${esc(state.q)}<span aria-hidden="true">×</span></button>` : ''}
      </div>
      <div class="nt-tools">
        <input class="input nt-q" data-search data-q value="${esc(state.q)}"
          placeholder="${pageText('pages.search.by.note.text.eni.or.address')}">
      </div>`;
    }
    function groupHTML(g, i) {
        const card = g.card || {};
        const kind = kindByCode(card.type_code);
        const module = kind ? kind.id : '';
        const notes = g.notes || [];
        const open = notes.filter((n) => !n.done);
        const lead = open.length
            ? open.reduce((a, b) => (Date.parse(a.created) <= Date.parse(b.created) ? a : b))
            : notes[0];
        const total = g.total_count || notes.length;
        const shown = groupOpen(card.id);
        const tier = lead ? ageTier(lead) : 'done';
        const authors = [...new Set(notes.map(authorName))];
        return `<div class="nt-grp tier-${tier} ${shown ? '' : 'folded'}" data-group="${esc(String(card.id))}" style="--i:${i}">
      <button type="button" class="nt-gh" aria-expanded="${shown}" data-toggle="${esc(String(card.id))}" title="${shown ? translateText('pages.collapse') : translateText('pages.expand')}">
        ${typeIconHTML(module, { title: esc(kind ? kind.label : '') })}
        <span class="nt-gl1"><span class="nt-addr">${esc(card.title || translateText('pages.no.address'))}</span>
          ${card.eni ? `<span class="mono nt-eni">${esc(fmtEni(card.eni))}</span>` : ''}</span>
        <span class="nt-gl2">${lead ? `<span class="nt-lead">${lead.card_item_letter || lead.data?.target?.block
            ? `<em>${esc(lead.card_item_letter ? translateText('pages.nt.letter', { letter: lead.card_item_letter }) : noteTargetPath(readNoteTarget(lead)))} · </em>` : ''}${textHTML(lead)}</span>` : ''}</span>
        <span class="nt-gr">
          <span class="nt-avas">${authors.slice(0, 3).map(avaHTML).join('')}</span>
          <span class="nt-tally">${open.length
            ? esc(translateText('pages.nt.openOf', { open: open.length, total }))
            : esc(translateText('pages.all.completed'))}</span>
          ${lead ? ageHTML(lead) : ''}
        </span>
        <span class="nt-chevron" aria-hidden="true"><i class="nt-chev"></i></span>
      </button>
      <div class="nt-group-body"><div class="nt-rows">${notes.map(noteRowHTML).join('')}</div></div>
    </div>`;
    }
    function noteRowHTML(n) {
        return `<div class="nt-nr${n.done ? ' done' : ''}${state.side && state.side.id === n.id ? ' sel' : ''}" data-note="${esc(String(n.id))}" tabindex="-1">
      ${checkHTML(n)}
      <div class="nt-nm"><div class="nt-tx">${textHTML(n)}</div>
        <div class="nt-meta">${whereHTML(n)}<span class="nt-who">${avaHTML(authorName(n))}${esc(shortPersonName(authorName(n)))}</span>${repliesHTML(n)}</div></div>
      <div class="nt-ns">${actionsHTML(n)}${ageHTML(n)}</div>
    </div>`;
    }
    const table = () => ({ cols: orderedColumns(COLUMNS, state.columns), widths: state.colWidths });
    function rowsHeadHTML({ cols, widths }) {
        return `<div class="dtbl-thead nt-thead" data-nt-thead role="row">${cols.map((c, i) => `<div
      class="dtbl-th${c.align === 'right' ? ' right' : ''}${(c.key === 'author' && state.authors.length) || (c.key === 'object' && state.kinds.length) ? ' filtered' : ''}"
      style="${cellStyle(c, widths)}" ${headAttrs(c)}>${c.fixed ? '' : colLabelHTML(c)}${resizeGripHTML(c, i === cols.length - 1)}</div>`).join('')}</div>`;
    }
    const TIER_LABELS = { stale: 'pages.nt.group.stale', aging: 'pages.nt.group.aging', fresh: 'pages.nt.group.fresh', done: 'pages.nt.group.done' };
    function rowsHTML() {
        const { cols, widths } = table();
        let tier = null;
        return state.items.map((n, i) => {
            const card = n.card || {};
            const next = ageTier(n);
            const sep = next !== tier ? `<div class="nt-tier tier-${next}" role="row">${esc(translateText(TIER_LABELS[next]))}</div>` : '';
            tier = next;
            const cell = (c) => {
                if (c.key === 'mark')
                    return checkHTML(n);
                if (c.key === 'text')
                    return `<div class="nt-cl"><div class="nt-tx1">${textHTML(n)}</div>${whereHTML(n)}</div>`;
                if (c.key === 'object')
                    return `<div class="nt-cl"><b class="mono">${esc(fmtEni(card.eni) || '—')}</b><span>${esc(card.title || translateText('pages.no.address'))}</span></div>`;
                if (c.key === 'author')
                    return `<span class="nt-who">${avaHTML(authorName(n))}${esc(shortPersonName(authorName(n)))}</span>`;
                if (c.key === 'to')
                    return (n.mentions || []).length ? `<span class="nt-avas">${n.mentions.slice(0, 3).map((u) => avaHTML(u.name)).join('')}</span>` : '<span class="nt-none">—</span>';
                if (c.key === 'replies')
                    return repliesHTML(n);
                if (c.key === 'age')
                    return `${actionsHTML(n)}${ageHTML(n)}`;
                return '';
            };
            return `${sep}<div class="dtbl-tr nt-tr${n.done ? ' done' : ''}${state.side && state.side.id === n.id ? ' sel' : ''}" data-note="${esc(String(n.id))}" style="--i:${i}" role="row">
        ${cols.map((c) => `<div class="dtbl-td nt-td-${c.key}${c.align === 'right' ? ' right' : ''}" style="${cellStyle(c, widths)}">${cell(c)}</div>`).join('')}
      </div>`;
        }).join('');
    }
    function sideHTML() {
        const s = state.side;
        if (!s)
            return '';
        const head = (card) => `<div class="nt-sp-h">
        ${typeIconHTML(kindByCode(card.type_code)?.id || '')}
        <div class="nt-sp-t"><b class="mono">${esc(fmtEni(card.eni) || '—')}</b><span title="${esc(card.title || '')}">${esc(card.title || translateText('pages.no.address'))}</span></div>
        <button type="button" class="nt-x" data-goto="${esc(String(s.id))}" title="${esc(translateText('pages.nt.openCard'))}">${GOTO_SVG}</button>
        <button type="button" class="nt-x" data-side-close title="${esc(translateText('pages.nt.close'))} (Esc)">${CLOSE_SVG}</button>
      </div>`;
        const card = s.card || {};
        if (s.loading && !s.root)
            return `<div class="nt-plate">${head(card)}<div class="nt-sp-b"><div class="nt-sp-state">${pageText('pages.loading')}</div></div></div>`;
        if (!s.loading && (s.error || !s.root)) {
            return `<div class="nt-plate">${head(card)}<div class="nt-sp-b"><div class="nt-sp-state"><b>${esc(translateText('pages.nt.loadThread'))}</b>
        <span>${esc(s.error || '')}</span><button class="btn btn-ghost btn-sm" data-side-retry>${pageText('pages.retry')}</button></div></div></div>`;
        }
        const n = s.root;
        const mine = canChange(n);
        const siblings = s.siblings || [];
        const openSiblings = siblings.filter((x) => !x.done).length;
        const mentions = (n.mentions || []).map((u) => `<mark class="mention">@${esc(shortPersonName(u.name))}</mark>`).join(' ');
        return `<div class="nt-plate${s.fresh ? ' fresh' : ''}">${head(card)}
      <div class="nt-sp-b">
        <div class="nt-root${n.done ? ' done' : ''}">
          <div class="nt-root-h"><span class="nt-who">${avaHTML(authorName(n))}${esc(authorName(n))}</span>${ageHTML(n)}</div>
          <div class="nt-root-tx">${highlightMentions(n.text, n.mentions || [])}</div>
          <div class="nt-root-m">${esc(moment(n.created))}${mentions ? ` · ${esc(translateText('pages.nt.to'))}: ${mentions}` : ''}</div>
          ${n.done && n.done_by ? `<div class="nt-root-d">✓ ${esc(translateText('pages.nt.doneBy', { name: shortPersonName(n.done_by.name || '') }))}${n.done_at ? `, ${esc(moment(n.done_at))}` : ''}</div>` : ''}
        </div>
        <button type="button" class="nt-goto" data-goto="${esc(String(n.id))}">${GOTO_SVG}<span>${n.card_item_letter
            ? esc(translateText('pages.nt.letter', { letter: n.card_item_letter }))
            : n.data?.target?.block ? esc(noteTargetPath(readNoteTarget(n))) : esc(translateText('pages.nt.wholeCard'))}</span>${esc(translateText('pages.nt.goto'))}</button>
        ${s.replies.length ? `<div class="nt-sp-sec">${esc(translateText('pages.nt.replies'))} · ${s.replies.length}</div>
        <div class="nt-thread">${s.replies.map(replyHTML).join('')}</div>` : ''}
        ${siblings.length ? `<div class="nt-sp-sec">${esc(translateText('pages.nt.more', { n: openSiblings }))}</div>
        <div class="nt-sibs">${siblings.slice(0, 8).map((x) => `<button type="button" class="nt-sib${x.done ? ' done' : ''}" data-sib="${esc(String(x.id))}">${ageHTML(x)}<span>${esc(x.text)}</span></button>`).join('')}</div>` : ''}
      </div>
      ${n.can_write_notes === false ? `<div class="nt-sp-f"><span class="nt-lockmsg">${LOCK_SVG} ${esc(translateText('cards.notesReadOnly'))}</span></div>` : `<div class="nt-sp-f">
        <div class="nt-cmp"><textarea class="input" rows="1" data-nt-reply maxlength="2000" placeholder="${esc(translateText('pages.nt.reply.placeholder'))}">${esc(s.draft || '')}</textarea>
          <button type="button" class="btn btn-primary btn-sm" data-send ${(s.draft || '').trim() && !s.sending ? '' : 'disabled'}>${esc(translateText('pages.nt.reply'))}</button></div>
        <div class="nt-acts">${mine
            ? `<button type="button" class="btn btn-sm ${n.done ? 'btn-ghost' : 'nt-ok'}" data-done="${esc(String(n.id))}" data-state="${n.done ? '1' : '0'}">${n.done ? esc(translateText('pages.reopen')) : `${CHECK_SVG} ${esc(translateText('pages.nt.done'))}`}</button>`
            : `<span class="nt-lockmsg">${LOCK_SVG} ${esc(translateText('pages.nt.lock', { name: shortPersonName(authorName(n)) }))}</span>`}
          <span class="nt-kbd">⌘ Enter — ${esc(translateText('pages.nt.send'))}</span></div>
      </div>`}
    </div>`;
    }
    const replyHTML = (r) => `<div class="nt-reply">${avaHTML(authorName(r))}<div class="nt-bub"><div class="nt-bub-h"><b>${esc(shortPersonName(authorName(r)))}</b>${esc(moment(r.created))}</div>${highlightMentions(r.text, r.mentions || [])}</div></div>`;
    function renderSide() {
        const wrap = scope.$('[data-nt-sidewrap]');
        if (!wrap)
            return;
        clearTimeout(sideTimer);
        if (!state.side) {
            if (wrap.classList.contains('closed'))
                return;
            wrap.classList.add('leaving');
            sideTimer = setTimeout(() => {
                if (state.side)
                    return;
                wrap.classList.remove('leaving');
                wrap.classList.add('closed');
                wrap.innerHTML = '';
            }, SIDE_EXIT_MS);
            return;
        }
        wrap.classList.remove('leaving');
        const opening = wrap.classList.contains('closed');
        const tmp = document.createElement('div');
        tmp.innerHTML = sideHTML();
        const next = tmp.firstElementChild;
        const cur = wrap.querySelector('.nt-plate');
        if (cur && next && !opening) {
            cur.className = next.className;
            cur.replaceChildren(...next.childNodes);
        }
        else {
            wrap.replaceChildren(...tmp.childNodes);
        }
        if (opening) {
            wrap.classList.remove('closed');
            wrap.classList.add('arriving');
            void wrap.offsetWidth;
            wrap.classList.remove('arriving');
            scope.$(`[data-note="${state.side.id}"]`)?.scrollIntoView({ block: 'nearest' });
        }
        if (state.side)
            state.side.fresh = false;
        const ta = wrap.querySelector('[data-nt-reply]');
        if (ta)
            autosize(ta);
    }
    function autosize(ta) {
        ta.style.height = 'auto';
        ta.style.height = `${Math.min(120, ta.scrollHeight)}px`;
    }
    function markSelected() {
        scope.$$('[data-note].sel').forEach((el) => el.classList.remove('sel'));
        if (state.side)
            scope.$$(`[data-note="${state.side.id}"]`).forEach((el) => el.classList.add('sel'));
    }
    function cardOf(noteId) {
        if (state.view === 'rows') {
            const n = state.items.find((x) => String(x.id) === String(noteId));
            return n ? { note: n, card: n.card || { id: n.card_id } } : null;
        }
        for (const g of state.items) {
            const n = (g.notes || []).find((x) => String(x.id) === String(noteId));
            if (n)
                return { note: n, card: g.card || { id: n.card_id } };
        }
        return null;
    }
    async function openSide(noteId, { focusReply = false, cardId = null, card = null } = {}) {
        const found = cardOf(noteId);
        const target = card || (found && found.card) || (cardId ? { id: cardId } : null);
        if (!target)
            return;
        const same = state.side && String(state.side.id) === String(noteId);
        const prev = same ? state.side : null;
        state.side = { id: Number(noteId), card: target, loading: !prev, fresh: !prev,
            replies: prev ? prev.replies : [], siblings: prev ? prev.siblings : [],
            draft: prev ? prev.draft : '', root: prev ? prev.root : (found ? found.note : null) };
        markSelected();
        renderSide();
        const ask = ++seq;
        try {
            const body = await apiGet(`/cards/${encodeURIComponent(target.id)}/notes`);
            if (ask !== seq || !state.side || String(state.side.id) !== String(noteId))
                return;
            const all = (body && body.items) || [];
            const root = all.find((x) => String(x.id) === String(noteId));
            const letters = new Map();
            if (found)
                letters.set(String(found.note.id), found.note.card_item_letter);
            Object.assign(state.side, {
                loading: false,
                error: root ? null : translateText('pages.nt.loadThread'),
                root: root ? { ...root, card_item_letter: root.card_item_letter || (found && found.note.card_item_letter) } : null,
                replies: all.filter((x) => String(x.parent_id) === String(noteId)),
                siblings: all.filter((x) => !x.parent_id && String(x.id) !== String(noteId))
                    .sort((a, b) => Number(a.done) - Number(b.done) || Date.parse(a.created) - Date.parse(b.created)),
            });
        }
        catch (e) {
            if (ask !== seq || !state.side)
                return;
            state.side.loading = false;
            state.side.error = e.message;
        }
        renderSide();
        if (focusReply)
            scope.$('[data-nt-reply]')?.focus();
    }
    let sideTimer = 0;
    function closeSide() {
        if (!state.side)
            return;
        state.side = null;
        markSelected();
        renderSide();
    }
    async function sendReply() {
        const s = state.side;
        const ta = scope.$('[data-nt-reply]');
        if (!s || !s.root || !ta || !ta.value.trim() || s.sending)
            return;
        const text = ta.value.trim();
        s.sending = true;
        s.draft = text;
        try {
            await apiPost(`/cards/${encodeURIComponent(s.card.id)}/notes`, {
                text, parent_id: Number(s.root.id), mentions: noteMentionIds(null, text),
            });
            s.draft = '';
            host.toast(translateText('pages.nt.replySent'), 'ok');
            s.sending = false;
            await openSide(s.id, { card: s.card });
            load({ keepSide: true });
        }
        catch (err) {
            s.sending = false;
            host.toast(err.message || translateText('pages.nt.replyFail'), 'warn');
        }
    }
    async function toggleDone(id, wasDone) {
        const done = !wasDone;
        const ok = await confirmDialog({
            title: done ? translateText('pages.mark.as.completed') : translateText('pages.reopen'),
            okLabel: done ? translateText('pages.select.2') : translateText('pages.restore'),
            text: done
                ? translateText('pages.the.note.will.be.marked.as.completed.use.the.same.checkbox.to.reopen.it')
                : translateText('pages.the.note.will.be.marked.as.pending.again'),
        });
        if (!ok)
            return;
        try {
            await apiPut(`/notes/${encodeURIComponent(id)}`, { done });
            if (state.side && String(state.side.id) === String(id))
                openSide(id, { card: state.side.card });
            load({ keepSide: true });
        }
        catch (err) {
            host.toast(err.message || translateText('pages.mark.not.saved'), 'warn');
        }
    }
    function gotoNote(id) {
        const found = cardOf(id);
        const s = state.side && String(state.side.id) === String(id) ? state.side : null;
        const card = (found && found.card) || (s && s.card);
        const note = (found && found.note) || (s && s.root);
        if (!card || !note)
            return;
        const kind = kindByCode(card.type_code);
        if (!kind)
            return;
        const item = note.card_item_id ? `/oi/${encodeURIComponent(note.card_item_id)}` : '';
        go(`#/oc/${encodeURIComponent(kind.id)}/${encodeURIComponent(card.id)}${item}?note=${encodeURIComponent(note.id)}`);
    }
    function setParticipants(key, values) {
        if (key === 'author')
            state.authors = values.map(v => ({
                id: Number(v), name: state.people.get(Number(v)) || state.authors.find(a => String(a.id) === v)?.name || v,
            }));
        else
            state.kinds = values;
    }
    const funnelOptions = key => key === 'author'
        ? [...new Map([...state.authors.map((a) => [a.id, a.name]), ...state.people]).entries()]
            .map(([id, name]) => ({ value: String(id), label: name, on: state.authors.some((a) => String(a.id) === String(id)) }))
            .sort((a, b) => a.label.localeCompare(b.label))
        : OC_KINDS.map((k) => ({ value: k.code, label: k.label, on: state.kinds.includes(k.code) }));
    function segHTML(attr, items, current) {
        return `<div class="nt-seg" role="group">${items.map((it) => `<button type="button" class="${it.key === current ? 'on' : ''}" ${attr}="${it.key}"
      aria-pressed="${it.key === current}"${it.title ? ` title="${esc(it.title)}"` : ''}>${it.icon || ''}${esc(it.label)}${it.n != null ? ` <span class="n">${it.n}</span>` : ''}</button>`).join('')}</div>`;
    }
    function deskHeadHTML() {
        const c = state.counts ? sliceCounts(state.counts, state) : null;
        const n = (v) => (c ? v : null);
        const unit = state.view === 'rows' ? notePlural(state.total) : plural(state.total);
        return `<div class="nt-top page-topline">
      <div class="nt-bar">
        <h2>${state.scope === 'mine' ? translateText('pages.my.notes') : translateText('pages.notes')}</h2>
        <div class="search-box"><input class="input nt-q" data-search data-q value="${esc(state.q)}"
          placeholder="${pageText('pages.search.by.note.text.eni.or.address')}"></div>
        <div class="nt-count">${state.loading ? `<span>${pageText('pages.loading.3')}</span>` : `<b>${state.total}</b><span>${unit}</span>`}</div>
        <span class="nt-sp"></span>
        ${state.view === 'rows' ? tableTools() : ''}
        ${segHTML('data-view', [
            { key: 'groups', label: translateText('pages.nt.byObjects'), icon: OBJECTS_SVG },
            { key: 'rows', label: translateText('pages.nt.feed'), icon: FEED_SVG },
        ], state.view)}
      </div>
      <div class="nt-options">
        ${segHTML('data-scope', [
            { key: 'mine', label: pageText('pages.mine'), title: pageText('pages.mine.notes.hint'), n: n(c?.scope.mine) },
            { key: 'all', label: pageText('pages.all'), title: pageText('pages.all.notes.hint'), n: n(c?.scope.all) },
        ], state.scope)}
        ${segHTML('data-filter', FILTERS.map((f) => ({ key: f.key, label: f.label, n: n(c?.filter[f.key]) })), state.filter)}
        <button type="button" class="nt-chip${state.toMe ? ' on' : ''}" data-chip="toMe" aria-pressed="${state.toMe}" title="${esc(translateText('pages.nt.toMe.hint'))}">
          <i class="tone-blue"></i>${esc(translateText('pages.nt.toMe'))}${c ? ` <span class="n">${c.toMe}</span>` : ''}</button>
        <button type="button" class="nt-chip${state.stale ? ' on' : ''}" data-chip="stale" aria-pressed="${state.stale}" title="${esc(translateText('pages.nt.stale.hint', { days: STALE_DAYS }))}">
          <i class="tone-red"></i>${esc(translateText('pages.nt.stale', { days: STALE_DAYS }))}${c ? ` <span class="n">${c.stale}</span>` : ''}</button>
        <span class="nt-sp"></span>
        ${state.view === 'groups' ? `<button class="btn btn-ghost btn-sm" data-all ${state.q.trim() || !state.items.length ? 'disabled' : ''}>
          ${state.allOpen ? translateText('pages.collapse.all') : translateText('pages.expand.all')}</button>` : ''}
      </div>
      ${filterChipsHTML()}
    </div>`;
    }
    function filterChipsHTML() {
        const chips = [];
        if (state.authors.length)
            chips.push(['author', translateText('pages.nt.filter.author'), state.authors.map((a) => shortPersonName(a.name)).join(', ')]);
        if (state.kinds.length)
            chips.push(['kind', translateText('pages.nt.filter.kind'), state.kinds.map((k) => kindByCode(k)?.label || k).join(', ')]);
        if (!chips.length)
            return '';
        return `<div class="nt-active">
        ${chips.map(([key, label, value]) => `<span class="nt-fchip"><i>${esc(label)}:</i> ${esc(value)}<button type="button" data-clear="${key}" title="${esc(translateText('pages.nt.reset'))}">${CLOSE_SVG}</button></span>`).join('')}
      </div>`;
    }
    function emptyHTML() {
        return `<div class="nt-empty">${state.q.trim()
            ? `${pageText('pages.search.for')}${esc(state.q.trim())}${pageText('pages.returned.no.results')}`
            : state.scope === 'mine'
                ? `${state.filter === 'pending' ? translateText('pages.no.pending.notes.everything.is.done') : translateText('pages.you.have.no.notes')}
           <button class="btn btn-ghost btn-sm" data-scope="all">${pageText('pages.show.all')}</button>`
                : translateText('pages.no.notes')}</div>`;
    }
    function listHTML() {
        if (state.error) {
            return `<div class="nt-empty"><b>${pageText('pages.could.not.display.notes')}</b>
          <span>${esc(state.error)}</span>
          <button class="btn btn-ghost btn-sm" data-retry>${pageText('pages.retry')}</button></div>`;
        }
        if (state.loading && !state.items.length)
            return `<div class="nt-empty" aria-busy="true">${pageText('pages.loading')}</div>`;
        if (!state.items.length)
            return emptyHTML();
        if (state.view === 'rows') {
            const tbl = table();
            return `<div class="dtbl-box nt-box" data-nt-box style="${columnVarsStyle(tbl.cols, tbl.widths)}">
        ${rowsHeadHTML(tbl)}<div class="dtbl-viewport nt-viewport${state.enter ? ' nt-enter' : ''}">${rowsHTML()}</div></div>`;
        }
        return `<div class="nt-list nt-glist${state.enter ? ' nt-enter' : ''}">${state.items.map(groupHTML).join('')}</div>`;
    }
    const exportRows = (skip, top) => apiGet('/notes/rows?'
        + listQuery({ filter: notesFilter(state), extra: { $search: state.q.trim() }, top, skip }));
    function exportSpec(rows, total) {
        const layout = { key: COLUMNS_KEY, defs: COLUMNS, order: state.columns, widths: state.colWidths };
        return {
            key: 'notes', title: translateText('pages.notes'), layout, toast: host.toast,
            redraw: () => { state.columns = layout.order; state.colWidths = layout.widths; render(); },
            page: rows, total, numbers: ['replies'], categories: ['author', 'object'],
            all: () => collectPages(total, async (skip, top) => (await exportRows(skip, top)).items),
            text: (key, n) => ({
                text: n.text, object: [fmtEni(n.card?.eni), n.card?.title].filter(Boolean).join(' · '),
                author: authorName(n), to: (n.mentions || []).map((u) => u.name).join(', '),
                replies: n.replies_count || 0, age: ageLabel(n),
            })[key],
        };
    }
    function render() {
        const focus = document.activeElement;
        const wasSearch = focus && focus.hasAttribute && focus.hasAttribute('data-q');
        const caret = wasSearch ? focus.selectionStart : null;
        if (phone) {
            const notes = state.total > state.items.length ? 0 : state.items.reduce((sum, g) => sum + Number(g.total_count || g.notes.length), 0);
            const count = state.loading ? translateText('pages.loading.3')
                : `${state.total} ${plural(state.total)}${notes ? ` · ${notes} ${notePlural(notes)}` : ''}`;
            scope.setHTML(`<div class="nt">${phoneHeadHTML(count)}
        ${state.error || !state.items.length || state.loading ? listHTML()
                : `<div class="nt-list ps-gl">${state.items.map(phoneGroupHTML).join('')}</div>`}
        ${state.loading || state.error || state.total <= state.pageSize ? '' : `<div class="nt-foot">${pagerHTML({
                page: state.page, pageSize: state.pageSize, total: state.total, sizes: PAGE_SIZES
            })}</div>`}
        <button type="button" hidden data-export-open>${pageText('pages.exp.button')}</button>
      </div>`);
            bindPhoneExport(scope.root, async () => {
                const body = await exportRows(0, 6);
                return { rows: body.items || [], total: body.metadata?.pagination?.total_count ?? 0 };
            }, exportSpec);
        }
        else {
            const side = scope.$('[data-nt-sidewrap]');
            const keep = side && side.parentNode ? side : null;
            scope.setHTML(`<div class="nt nt-desk">
        ${deskHeadHTML()}
        <div class="nt-work">
          ${state.view === 'rows' ? railHTML(state) : ''}
          <section class="nt-main-col">
            <div class="nt-scroll${state.loading ? ' busy' : ''}" data-nt-scroll aria-busy="${state.loading}">${listHTML()}</div>
            ${state.error || !state.total ? '' : `<div class="nt-foot"><span class="nt-kbd">${esc(translateText('pages.nt.keys'))}</span>${pagerHTML({
                page: state.page, pageSize: state.pageSize, total: state.total, sizes: PAGE_SIZES
            })}</div>`}
          </section>
          <div class="nt-sidewrap closed" data-nt-sidewrap></div>
        </div>
      </div>`);
            bindTools(scope.root, () => exportSpec(state.items, state.total));
            connectRail(scope.root, state, {
                id: 'notes', cols: COLUMNS,
                defs: {
                    ...noteFields,
                    author: { kind: 'list', options: funnelOptions('author') },
                    object: { kind: 'list', options: funnelOptions('kind') },
                },
                values: {
                    ...state.fields,
                    author: state.authors.length ? state.authors.map(a => String(a.id)) : null,
                    object: state.kinds.length ? state.kinds : null,
                },
                groups: [[translateText('cards.noteSingle'), 'object age'], [translateText('pages.ft.g.talk'), 'author replies']],
                load: (key, signal) => filterRows('/notes/rows', notesFilter({ ...state, fields: withoutField(state.fields, key) }), signal, state.q.trim()),
                change: (_, key, value) => {
                    if (key === 'author' || key === 'object')
                        setParticipants(key, value || []);
                    else if (key)
                        state.fields = withoutField(state.fields, key, value);
                    else {
                        state.fields = {};
                        state.authors = [];
                        state.kinds = [];
                    }
                    state.page = 1;
                    load();
                },
            });
            const wrap = scope.$('[data-nt-sidewrap]');
            if (keep && wrap)
                wrap.replaceWith(keep);
            else
                renderSide();
            tableSize?.disconnect();
            const tableBox = scope.$('[data-nt-box]');
            if (tableBox)
                tableSize?.observe(tableBox);
            fitColumns();
        }
        if (wasSearch) {
            const el = scope.$('[data-q]');
            if (el) {
                el.focus();
                el.setSelectionRange(caret, caret);
            }
        }
        bind();
    }
    function fitColumns() {
        const box = scope.$('[data-nt-box]');
        if (box)
            applyFit(box, table().cols, state.colWidths, 0);
    }
    async function load({ keepSide = false } = {}) {
        state.loading = true;
        state.error = null;
        render();
        const filter = notesFilter(state);
        const query = listQuery({
            filter,
            top: state.pageSize,
            skip: (state.page - 1) * state.pageSize,
            extra: { $search: state.q.trim() },
        });
        const ask = ++seq;
        const path = state.view === 'rows' && !phone ? `/notes/rows?${query}` : `/notes?${query}`;
        const counts = phone ? Promise.resolve(null)
            : apiGet(`/notes/counts?${listQuery({ filter, extra: { $search: state.q.trim() } })}`).catch(() => null);
        try {
            const [body, countsBody] = await Promise.all([apiGet(path), counts]);
            if (ask !== seq)
                return;
            state.items = (body && body.items) || [];
            state.total = (body && body.metadata && body.metadata.pagination
                && body.metadata.pagination.total_count) || state.items.length;
            if (countsBody)
                state.counts = countsBody.items || [];
            const notes = state.view === 'rows' ? state.items : state.items.flatMap((g) => g.notes || []);
            notes.forEach((n) => { if (n.author && n.author.id != null && n.author.name)
                state.people.set(Number(n.author.id), n.author.name); });
        }
        catch (e) {
            if (ask !== seq)
                return;
            state.error = e.message;
            state.items = [];
            state.total = 0;
        }
        state.loading = false;
        render();
        if (state.items.length)
            state.enter = false;
        if (keepSide)
            markSelected();
    }
    const setView = (view) => {
        if (view === state.view)
            return;
        state.fields = {};
        state.view = view;
        saveView(view);
        state.page = 1;
        state.items = [];
        state.enter = true;
        load({ keepSide: true });
    };
    function bind() {
        scope.$$('[data-filter]').forEach((b) => b.onclick = () => {
            state.filter = b.dataset.filter;
            state.page = 1;
            load({ keepSide: true });
        });
        scope.$$('[data-scope]').forEach((b) => b.onclick = () => {
            state.scope = b.dataset.scope === 'all' ? 'all' : 'mine';
            saveScope(state.scope);
            state.page = 1;
            load({ keepSide: true });
        });
        scope.$$('[data-view]').forEach((b) => b.onclick = () => setView(b.dataset.view));
        scope.$$('[data-chip]').forEach((b) => b.onclick = () => {
            state[b.dataset.chip] = !state[b.dataset.chip];
            state.page = 1;
            load({ keepSide: true });
        });
        scope.$$('[data-clear]').forEach((b) => b.onclick = () => {
            if (b.dataset.clear === 'author')
                state.authors = [];
            else
                state.kinds = [];
            state.page = 1;
            load({ keepSide: true });
        });
        scope.$$('[data-page-to]').forEach((b) => b.onclick = () => {
            const to = Number(b.dataset.pageTo);
            const last = pageCountOf(state.total, state.pageSize);
            if (to < 1 || to > last || to === state.page)
                return;
            state.page = to;
            go(to > 1 ? `${NOTES_HREF}?page=${to}` : NOTES_HREF, { replace: true });
            load({ keepSide: true });
        });
        const size = scope.$('[data-page-size]');
        if (size)
            size.onchange = () => {
                state.pageSize = Number(size.value);
                savePageSize(state.pageSize);
                state.page = 1;
                load({ keepSide: true });
            };
        const retry = scope.$('[data-retry]');
        if (retry)
            retry.onclick = () => load();
        const q = scope.$('[data-q]');
        if (q) {
            q.oninput = () => {
                state.q = q.value;
                state.page = 1;
                clearTimeout(qTimer);
                qTimer = setTimeout(() => load({ keepSide: true }), 300);
            };
            const unsearch = scope.$('[data-nt-unsearch]');
            if (unsearch)
                unsearch.onclick = () => { q.value = ''; q.oninput(); };
        }
        const all = scope.$('[data-all]');
        if (all)
            all.onclick = () => {
                state.allOpen = !state.allOpen;
                state.toggled.clear();
                const groups = scope.$$('.nt-group, .nt-grp');
                groups.forEach((g) => snapFold(g));
                groups.forEach((g) => {
                    g.classList.toggle('folded', !state.allOpen);
                    const head = g.querySelector('button[data-toggle]');
                    if (head) {
                        head.setAttribute('aria-expanded', String(state.allOpen));
                        head.title = state.allOpen ? translateText('pages.collapse') : translateText('pages.expand');
                    }
                    fold(g, state.allOpen);
                });
                all.textContent = state.allOpen ? translateText('pages.collapse.all') : translateText('pages.expand.all');
            };
        scope.$$('[data-done]').forEach((chk) => chk.onclick = (e) => {
            e.preventDefault();
            e.stopPropagation();
            toggleDone(chk.dataset.done, chk.dataset.state === '1');
        });
        scope.$$('[data-lock]').forEach((box) => box.onclick = (e) => {
            e.stopPropagation();
            host.toast(box.dataset.lock ? `${pageText('pages.only.the.author.can.complete.the.note')} ${box.dataset.lock}` : translateText('cards.notesReadOnly'), 'warn');
        });
        scope.$$('[data-toggle]').forEach((head) => head.onclick = () => {
            const id = Number(head.dataset.toggle);
            const open = !groupOpen(id);
            state.toggled.set(id, open);
            const group = head.closest('.nt-group, .nt-grp');
            if (!group) {
                render();
                return;
            }
            snapFold(group);
            group.classList.toggle('folded', !open);
            head.setAttribute('aria-expanded', String(open));
            head.title = open ? translateText('pages.collapse') : translateText('pages.expand');
            fold(group, open);
        });
        if (phone) {
            scope.$$('.nt-row[data-open]').forEach((row) => row.onclick = (e) => {
                if (e.target.closest('input'))
                    return;
                const [module, id] = row.dataset.open.split('|');
                if (module && id) {
                    const item = row.dataset.noteItem;
                    const suffix = item ? `/oi/${encodeURIComponent(item)}` : '';
                    go(`#/oc/${encodeURIComponent(module)}/${encodeURIComponent(id)}${suffix}?note=${encodeURIComponent(row.dataset.noteId)}`);
                }
            });
            return;
        }
        scope.$$('[data-reply]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); openSide(b.dataset.reply, { focusReply: true }); });
        scope.$$('[data-goto]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); gotoNote(b.dataset.goto); });
        scope.$$('[data-note]').forEach((row) => row.onclick = (e) => {
            if (e.target.closest('button,input,a'))
                return;
            openSide(row.dataset.note);
        });
        const box = scope.$('[data-nt-box]');
        if (box) {
            bindColumnResize(scope, {
                rootSel: '[data-nt-box]',
                cols: table().cols,
                widths: state.colWidths,
                onCommit(patch) {
                    Object.assign(state.colWidths, patch);
                    saveColumns(COLUMNS_KEY, COLUMNS, state.columns, state.colWidths);
                },
            });
        }
    }
    function onSideClick(e) {
        const t = e.target;
        if (!t.closest || !t.closest('[data-nt-sidewrap]'))
            return;
        if (t.closest('[data-side-close]')) {
            closeSide();
            return;
        }
        if (t.closest('[data-side-retry]')) {
            openSide(state.side.id, { card: state.side.card });
            return;
        }
        const done = t.closest('[data-done]');
        if (done) {
            toggleDone(done.dataset.done, done.dataset.state === '1');
            return;
        }
        const goto = t.closest('[data-goto]');
        if (goto) {
            gotoNote(goto.dataset.goto);
            return;
        }
        const sib = t.closest('[data-sib]');
        if (sib) {
            openSide(sib.dataset.sib, { card: state.side.card });
            return;
        }
        if (t.closest('[data-send]'))
            sendReply();
    }
    function onSideInput(e) {
        const ta = e.target;
        if (!ta.matches || !ta.matches('[data-nt-reply]') || !state.side)
            return;
        state.side.draft = ta.value;
        autosize(ta);
        const send = scope.$('[data-send]');
        if (send)
            send.disabled = !ta.value.trim() || !!state.side.sending;
    }
    function onKey(e) {
        if (phone || !scope.root.isConnected)
            return;
        const field = e.target && e.target.matches && e.target.matches('input,textarea,select,[contenteditable]');
        if (e.key === 'Escape') {
            if (field) {
                e.target.blur();
                return;
            }
            if (document.querySelector('.modal-backdrop, .dlg-backdrop, [role="dialog"][aria-modal="true"]'))
                return;
            closeSide();
            return;
        }
        if (field) {
            if (e.target.matches('[data-nt-reply]') && e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                e.preventDefault();
                sendReply();
            }
            return;
        }
        if (e.metaKey || e.ctrlKey || e.altKey)
            return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            const rows = scope.$$(state.view === 'rows' ? '.nt-tr[data-note]' : '.nt-grp:not(.folded) .nt-nr[data-note], .nt-grp.folded .nt-gh');
            if (!rows.length)
                return;
            e.preventDefault();
            const ids = rows.map((r) => r.dataset.note || r.closest('.nt-grp')?.querySelector('.nt-nr[data-note]')?.dataset.note);
            let i = state.side ? ids.indexOf(String(state.side.id)) : -1;
            i = e.key === 'ArrowDown' ? Math.min(ids.length - 1, i + 1) : Math.max(0, i - 1);
            if (ids[i]) {
                openSide(ids[i]);
                scope.$(`[data-note="${ids[i]}"]`)?.scrollIntoView({ block: 'nearest' });
            }
            return;
        }
        if (!state.side)
            return;
        const key = e.key.toLowerCase();
        if (key === 'e' || key === 'у') {
            const found = cardOf(state.side.id);
            const note = state.side.root || found?.note;
            if (note && canChange(note))
                toggleDone(note.id, !!note.done);
        }
        else if (key === 'r' || key === 'к') {
            e.preventDefault();
            scope.$('[data-nt-reply]')?.focus();
        }
        else if (key === 'o' || key === 'щ') {
            gotoNote(state.side.id);
        }
    }
    const tableSize = !phone && typeof ResizeObserver === 'function' ? new ResizeObserver(fitColumns) : null;
    const onResize = () => fitColumns();
    if (!phone) {
        scope.root.addEventListener('click', onSideClick);
        scope.root.addEventListener('input', onSideInput);
        document.addEventListener('keydown', onKey);
        window.addEventListener('resize', onResize);
        if (scope.on)
            bindMentions(scope, { cardId: () => state.side && state.side.card.id, selector: '[data-nt-reply]' });
    }
    load();
    return {
        onRoute: () => { },
        destroy: () => {
            clearTimeout(qTimer);
            document.removeEventListener('keydown', onKey);
            tableSize?.disconnect();
            window.removeEventListener('resize', onResize);
        },
        href: () => NOTES_HREF,
    };
}
const CHECK_SVG = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><path d="M2.5 6.2 5 8.6 9.6 3.6"/></svg>';
const REPLY_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M9 7 4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 6 6v1"/></svg>';
const GOTO_SVG = '<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/></svg>';
const BUBBLE_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="M4 5h16v11H9l-5 4z"/></svg>';
const LOCK_SVG = '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const CLOSE_SVG = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m3 3 6 6M9 3l-6 6"/></svg>';
const OBJECTS_SVG = '<svg width="15" height="15" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" aria-hidden="true"><path d="m2 6 8-4 8 4-8 4zM2 10l8 4 8-4M2 14l8 4 8-4"/></svg>';
const FEED_SVG = '<svg width="15" height="15" viewBox="0 0 20 20" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 5h1m4 0h9M3 10h1m4 0h9M3 15h1m4 0h9"/></svg>';
