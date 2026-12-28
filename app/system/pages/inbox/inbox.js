import { bindTableFilters, filterRows, fieldsFromQuery, withoutField, hasFields } from '../../kernel/tableFilters.js';
import { esc, isPhone } from '../../kernel/dom.js';
import { registerRowSwipe } from '../../kernel/rowSwipe.js';
import { MENU_HREF, INBOX_HREF, go } from '../../kernel/router.js';
import { loadLayout, saveLayout } from '../../kernel/layoutMemory.js';
import { typeIconHTML } from '../../kernel/typeIcons.js';
import { kindByCode } from '../../kernel/ocKinds.js';
import { setCrumbs, setActiveNav } from '../../shell/shellStore.js';
import { pagerHTML, pageCountOf, PAGE_SIZES } from '../../kernel/dataTable.js';
import { orderedColumns, columnVarsStyle, cellStyle, headAttrs, colLabelHTML, resizeGripHTML, loadColumns, saveColumns, clearColumns, normalizeOrder, applyFit, bindColumnReorder, bindColumnResize, bindColumnsMenu, columnsButtonHTML, columnsMenuHTML, } from '../../kernel/columns.js';
import { isMobilePaging, mobilePageSize, saveMobilePageSize } from '../../kernel/mobilePaging.js';
import { toggleFacet, facetsHeadHTML, facetOptionHTML, facetSectionHTML, createSectionState } from '../../kernel/facetsPanel.js';
import { inboxFilter, inboxFields, fetchInbox, openInboxItem, markInboxRead, markInboxUnread, markAllInboxRead, markInboxCardRead, refreshInboxCount, countUnreadMentions, inboxStore, inboxKindLabel, groupInbox, groupInboxByCard, inboxRelative, inboxFullTime, inboxTextHTML, inboxCardHref, inboxObjectKey, initials, INBOX_SLICES, INBOX_KIND_IDS, } from '../../kernel/inbox.js';
import { t, getLocale } from '../../localization/index.js';
import { fmtEni, fmtInt } from '../../kernel/fmt.js';
const SLICE_KEY = 'inside.inbox.slice';
const PAGE_SIZE_KEY = 'inside.inbox.pageSize';
const SEARCH_DEBOUNCE_MS = 300;
const CONTEXT_TOP = 200;
const LAYOUT_KEYS = { filters: 'inbox.filters', bars: 'inbox.bars', byObjects: 'inbox.byObjects', sections: 'inbox.sections' };
const INBOX_COLUMNS_KEY = 'inside.inbox.columns';
const INBOX_COLUMNS = [
    { key: 'mark', label: '', width: 52, fixed: true },
    { key: 'text', label: t('inbox.col.text'), width: 0 },
    { key: 'object', label: t('inbox.col.object'), width: 210 },
    { key: 'author', label: t('inbox.col.author'), width: 170 },
    { key: 'when', label: t('inbox.col.when'), width: 120, align: 'right' },
    { key: 'act', label: '', width: 44, fixed: true },
];
const INBOX_DEFAULT_COLUMNS = ['text', 'object', 'author', 'when'];
const SLICE_LABELS = { unread: 'inbox.slice.unread', all: 'inbox.slice.all', mentions: 'inbox.slice.mentions' };
function loadSlice() {
    const fallback = isPhone() ? 'all' : 'unread';
    try {
        const saved = localStorage.getItem(SLICE_KEY);
        return INBOX_SLICES.some((s) => s.key === saved) ? saved : fallback;
    }
    catch {
        return fallback;
    }
}
const PHONE_VIEW_KEY = 'inside.inbox.phoneView';
const PHONE_VIEWS = ['days', 'objects', 'mail'];
function loadPhoneView() {
    try {
        const v = localStorage.getItem(PHONE_VIEW_KEY);
        return PHONE_VIEWS.includes(v) ? v : 'objects';
    }
    catch {
        return 'objects';
    }
}
function savePhoneView(v) {
    try {
        localStorage.setItem(PHONE_VIEW_KEY, v);
    }
    catch { }
}
function inboxStateFromQuery(query = {}) {
    const ymd = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? v : '');
    return {
        q: String(query.q || ''),
        kinds: new Set(String(query.kind || '').split('~').map(Number).filter((id) => Object.values(INBOX_KIND_IDS).includes(id))),
        fields: fieldsFromQuery(query.fields, inboxFields),
        from: ymd(query.from),
        to: ymd(query.to),
        page: Math.max(1, Number(query.page) || 1),
    };
}
function inboxHashFor(state) {
    const q = {};
    if (state.q)
        q.q = state.q;
    if (state.kinds.size)
        q.kind = [...state.kinds].join('~');
    if (hasFields(state.fields))
        q.fields = JSON.stringify(state.fields);
    if (state.from)
        q.from = state.from;
    if (state.to)
        q.to = state.to;
    if (state.page > 1)
        q.page = String(state.page);
    const qs = Object.entries(q).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&');
    return INBOX_HREF + (qs ? '?' + qs : '');
}
export function pluralEvents(count) {
    const locale = getLocale();
    if (locale === 'ky')
        return t('inbox.events.one');
    if (locale === 'en')
        return t(count === 1 ? 'inbox.events.one' : 'inbox.events.many');
    const a = count % 10, b = count % 100;
    if (a === 1 && b !== 11)
        return t('inbox.events.one');
    if (a >= 2 && a <= 4 && (b < 12 || b > 14))
        return t('inbox.events.few');
    return t('inbox.events.many');
}
function saveSlice(slice) {
    try {
        localStorage.setItem(SLICE_KEY, slice);
    }
    catch { }
}
function loadPageSize() {
    if (isMobilePaging())
        return mobilePageSize();
    try {
        const v = Number(localStorage.getItem(PAGE_SIZE_KEY));
        return PAGE_SIZES.includes(v) ? v : 25;
    }
    catch {
        return 25;
    }
}
function savePageSize(n) {
    if (isMobilePaging()) {
        saveMobilePageSize(n);
        return;
    }
    try {
        localStorage.setItem(PAGE_SIZE_KEY, String(n));
    }
    catch { }
}
const svg = (body) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor"
  stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;
const KIND_ICON = {
    note_mention: { tone: 'blue', icon: svg('<circle cx="12" cy="12" r="4"/><path d="M16 8v5a3 3 0 0 0 6 0v-1a10 10 0 1 0-4 8"/>') },
    note_created: { tone: 'amber', icon: svg('<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z"/><path d="M14 3v6h6M12 12v6M9 15h6"/>') },
    note_reply: { tone: 'teal', icon: svg('<path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>') },
    card_assigned: { tone: 'violet', icon: svg('<circle cx="9" cy="7" r="4"/><path d="M3 21v-2a4 4 0 0 1 4-4h4"/><path d="m16 19 2 2 4-4"/>') },
    card_status_changed: { tone: 'slate', icon: svg('<path d="M17 2l4 4-4 4"/><path d="M3 11v-1a4 4 0 0 1 4-4h14"/><path d="M7 22l-4-4 4-4"/><path d="M21 13v1a4 4 0 0 1-4 4H3"/>') },
    bug_report_new: { tone: 'rose', icon: svg('<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5h.01"/>') },
    bug_report_status: { tone: 'teal', icon: svg('<path d="M20 6 9 17l-5-5"/>') },
};
const FALLBACK_ICON = { tone: 'slate', icon: svg('<circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/>') };
const READ_ICON = svg('<path d="M20 6 9 17l-5-5"/>');
const UNREAD_ICON = svg('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>');
const TONES = ['blue', 'teal', 'amber', 'violet', 'rose', 'slate'];
const avatarTone = (actor) => TONES[Math.abs(Number(actor && actor.id) || 0) % TONES.length];
function shortName(name) {
    const [last, ...rest] = String(name || '').trim().split(/\s+/).filter(Boolean);
    if (!last)
        return '';
    return [last, ...rest.slice(0, 2).map((w) => `${w[0].toUpperCase()}.`)].join(' ');
}
const placeOf = (item) => (item.card_item_letter ? t('inbox.letter', { letter: item.card_item_letter }) : (item.card_item_name || ''));
function markCell(item) {
    const kind = KIND_ICON[item.kind && item.kind.code] || FALLBACK_ICON;
    const label = inboxKindLabel(item);
    return `<span class="ibx-dot"${item.unread ? ` role="img" aria-label="${esc(t('inbox.unread'))}"` : ''}></span>
    <span class="ibx-ico tone-${kind.tone}" title="${esc(label)}">${kind.icon}<span class="sr-only">${esc(label)}</span></span>`;
}
const textCell = (item) => (item.bug_report
    ? `<div class="ibx-text"><b>${esc(inboxKindLabel(item))}</b>${item.text ? ` · ${esc(item.text)}` : ''}</div>`
    : item.text
        ? `<div class="ibx-text">${inboxTextHTML(item.text)}</div>`
        : `<div class="ibx-text ibx-text-kind">${esc(inboxKindLabel(item))}</div>`);
function objectCell(item) {
    const card = item.card || {};
    const href = inboxCardHref(item);
    const eni = card.eni ? fmtEni(card.eni) : (card.title || '');
    const place = placeOf(item);
    const hint = [card.eni ? t('inbox.card', { eni: fmtEni(card.eni) }) : '', card.title, place].filter(Boolean).join(' · ');
    if (!eni && !place)
        return '<span class="muted">—</span>';
    return `<span class="ibx-obj" title="${esc(hint)}">${eni
        ? href ? `<a class="ibx-eni" href="${esc(href)}" data-inbox-card>${esc(eni)}</a>` : `<span class="ibx-eni">${esc(eni)}</span>`
        : ''}${place ? `<span class="ibx-place">${esc(place)}</span>` : ''}</span>`;
}
function authorCell(item) {
    const name = item.actor && item.actor.name;
    if (!name)
        return '<span class="muted">—</span>';
    return `<span class="ibx-author" title="${esc(name)}"><span class="ibx-ava tone-${avatarTone(item.actor)}" aria-hidden="true">${esc(initials(name))}</span>
    <span class="ibx-who">${esc(shortName(name))}</span></span>`;
}
const whenCell = (item, group, now) => `<time datetime="${esc(item.created)}" title="${esc(inboxFullTime(item.created))}">${esc(inboxRelative(item.created, { now, group }))}</time>`;
function actCell(item) {
    const action = item.unread ? t('inbox.markRead') : t('inbox.markUnread');
    return `<button type="button" class="ibx-act" data-inbox-toggle title="${esc(action)}" aria-label="${esc(action)}">${item.unread ? READ_ICON : UNREAD_ICON}</button>`;
}
const defaultTable = () => ({ cols: orderedColumns(INBOX_COLUMNS, INBOX_DEFAULT_COLUMNS), widths: {} });
function inboxItemHTML(item, group, now = new Date(), { table = defaultTable(), phone = false, same = false } = {}) {
    const attrs = `class="${phone ? 'ibx-card' : 'dtbl-tr ibx-tr'} ibx-item${item.unread ? ' unread' : ''}" role="link" tabindex="0"
    data-inbox-item="${esc(item.id)}" title="${esc(inboxKindLabel(item))}"`;
    if (phone === 'mail') {
        const kind = KIND_ICON[item.kind && item.kind.code] || FALLBACK_ICON;
        const name = (item.actor && item.actor.name) || '';
        return `<div ${attrs.replace('ibx-card', 'ibx-card ibx-mail')}>
      <span class="ibx-m-ava tone-${avatarTone(item.actor)}" aria-hidden="true">${esc(initials(name) || '·')}<i class="ibx-ico tone-${kind.tone}">${kind.icon}</i></span>
      <div class="ibx-c-main">
        <div class="ibx-m-top"><b class="ibx-m-who">${esc(shortName(name) || inboxKindLabel(item))}</b>${whenCell(item, group, now)}</div>
        <div class="ibx-c-top">${objectCell(item)}</div>
        ${textCell(item)}
      </div>
      <span class="ibx-dot" aria-hidden="true"></span>
      <div class="ibx-c-act" hidden>${actCell(item)}</div>
    </div>`;
    }
    if (phone) {
        const name = (item.actor && item.actor.name) || '';
        const mention = item.kind && item.kind.code === 'note_mention';
        const grouped = phone === 'grouped';
        const place = placeOf(item);
        const sub = [grouped ? '' : place, mention ? t('inbox.mentionedYou') : ''].filter(Boolean).join(' · ');
        const tag = grouped && place ? ` <span class="ibx-tag">${esc(place)}</span>` : '';
        const text = !item.bug_report && item.text
            ? `<div class="ibx-text">${inboxTextHTML(item.text).replace(/^<mark class="mention">[^<]*<\/mark>[\s,]*/, '')}${tag}</div>`
            : textCell(item);
        return `<div ${attrs.replace('ibx-card', `ibx-card ibx-who-first${same ? ' ibx-same' : ''}`)}>
      <span class="ibx-m-ava tone-${avatarTone(item.actor)}" aria-hidden="true">${esc(initials(name) || '·')}</span>
      <div class="ibx-c-main">
        <div class="ibx-m-top"><b class="ibx-m-who">${esc(shortName(name) || inboxKindLabel(item))}</b>${sub ? `<small class="ibx-m-sub">${esc(sub)}</small>` : ''}${whenCell(item, group, now)}</div>
        ${phone === 'grouped' ? '' : `<div class="ibx-c-top">${objectCell(item)}</div>`}
        ${text}
      </div>
      <span class="ibx-dot" aria-hidden="true"></span>
      <div class="ibx-c-act" hidden>${actCell(item)}</div>
    </div>`;
    }
    const cell = (c) => {
        switch (c.key) {
            case 'mark': return markCell(item);
            case 'text': return textCell(item);
            case 'object': return objectCell(item);
            case 'author': return authorCell(item);
            case 'when': return whenCell(item, group, now);
            case 'act': return actCell(item);
            default: return '';
        }
    };
    return `<div ${attrs}>${table.cols.map((c) => `<div class="dtbl-td ibx-td-${c.key}${c.align === 'right' ? ' right' : ''}"
    style="${cellStyle(c, table.widths)}">${cell(c)}</div>`).join('')}</div>`;
}
const CHEVRON = svg('<path d="m6 9 6 6 6-6"/>');
const GROUP_ICONS = {
    dates: `<svg viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="M4.5 1.2a.8.8 0 0 1 1.6 0V2h3.8v-.8a.8.8 0 0 1 1.6 0V2H13a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h1.5zM2.6 6.4V13c0 .2.2.4.4.4h10c.2 0 .4-.2.4-.4V6.4z"/><rect x="4" y="8" width="2.4" height="2" rx=".5"/><rect x="7.4" y="8" width="2.4" height="2" rx=".5"/><rect x="4" y="11" width="2.4" height="1.6" rx=".5"/></svg>`,
    objects: `<svg viewBox="0 0 16 16" aria-hidden="true"><path fill-rule="evenodd" d="M7.6 1.1a.8.8 0 0 1 .8 0l5.2 3a.8.8 0 0 1 .4.7v8.6h.6a.8.8 0 0 1 0 1.6H1.4a.8.8 0 0 1 0-1.6H2V4.8a.8.8 0 0 1 .4-.7zM3.6 5.3v8.1h2.6V11a1 1 0 0 1 1-1h1.6a1 1 0 0 1 1 1v2.4h2.6V5.3L8 2.7z"/><rect x="5" y="6.3" width="2" height="2" rx=".5"/><rect x="9" y="6.3" width="2" height="2" rx=".5"/></svg>`,
};
function groupSwitchHTML(byObjects) {
    const btn = (key, on) => {
        const hint = esc(t(`inbox.groupBy.${key}`));
        return `<button type="button" class="vsw-btn${on ? ' on' : ''}" data-group-by="${key}" aria-pressed="${on}" title="${hint}" aria-label="${hint}">${GROUP_ICONS[key]}</button>`;
    };
    return `<span class="vsw ibx-gsw" role="group" aria-label="${esc(t('inbox.groupBy'))}">${btn('dates', !byObjects)}${btn('objects', byObjects)}</span>`;
}
function avatarsHTML(actors) {
    const shown = actors.slice(0, 3);
    const extra = actors.length - shown.length;
    const names = actors.map((a) => a.name).filter(Boolean).join(', ');
    return `<span class="ibx-avas" title="${esc(`${t('inbox.group.participants')}: ${names}`)}">${shown.map((a) => `<span class="ibx-ava tone-${avatarTone(a)}" aria-hidden="true">${esc(initials(a.name))}</span>`).join('')}${extra > 0
        ? `<span class="ibx-ava ibx-ava-more" aria-hidden="true">+${extra}</span>` : ''}<span class="sr-only">${esc(names)}</span></span>`;
}
export function objectsFeedHTML(items, { context = null, collapsed = new Set(), now = new Date(), table, phone = false } = {}) {
    return groupInboxByCard(items, { context }).map((g) => {
        const card = g.card || {};
        const kind = kindByCode(card.type_code);
        const href = inboxCardHref(g.items[0]);
        const eni = card.eni ? (phone ? fmtEni(card.eni) : t('inbox.card', { eni: fmtEni(card.eni) })) : (card.title || '');
        const closed = collapsed.has(g.key);
        const toggle = closed ? t('inbox.group.expand') : t('inbox.group.collapse');
        return `<div class="ibx-group ibx-cgroup${closed ? ' collapsed' : ''}${g.unread ? ' has-unread' : ''}" role="rowgroup" data-group="card:${esc(g.key)}" data-card-group="${esc(g.key)}">
    <div class="ibx-ghead" role="row">
      <button type="button" class="ibx-gtoggle" data-group-toggle="${esc(g.key)}" aria-expanded="${!closed}" title="${esc(toggle)}" aria-label="${esc(toggle)}">${CHEVRON}</button>
      ${kind && !phone ? typeIconHTML(kind.id, { title: esc(kind.label) }) : ''}
      <span class="ibx-gtitle">
        ${href ? `<a class="ibx-eni" href="${esc(href)}" data-group-card>${esc(eni)}</a>` : `<span class="ibx-eni">${esc(eni)}</span>`}
        ${card.eni && card.title ? `<span class="ibx-addr" title="${esc(card.title)}">${esc(card.title)}</span>` : ''}
      </span>
      ${g.unread ? `<b class="ibx-gbadge" title="${esc(t('inbox.unreadCount', { n: g.unread }))}">${g.unread > 99 ? '99+' : g.unread}</b>` : ''}
      ${g.continued ? `<span class="ibx-gcont" title="${esc(t('inbox.group.continuedHint'))}">${esc(t('inbox.group.continued'))}</span>` : ''}
      <span class="ibx-gmeta">
        ${g.actors.length ? avatarsHTML(g.actors) : ''}
        <time datetime="${esc(g.last)}" title="${esc(`${t('inbox.group.last')}: ${inboxFullTime(g.last)}`)}">${esc(inboxRelative(g.last, { now }))}</time>
      </span>
      <button type="button" class="ibx-act ibx-gread" data-group-read="${esc(g.key)}" title="${esc(t('inbox.group.readAll'))}"
        aria-label="${esc(t('inbox.group.readAll'))} · ${g.unread}" ${g.unread ? '' : 'disabled'}>${phone && g.unread ? `<span>${esc(t('inbox.group.readAll'))} · ${g.unread}</span>` : ''}${svg('<path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/>')}</button>
    </div>
    <div class="ibx-gbody"${closed ? ' hidden' : ''}>
      ${g.items.map((i, k) => inboxItemHTML(i, undefined, now, { table, phone: phone ? 'grouped' : false,
            same: k > 0 && String(i.actor?.id ?? i.actor?.name ?? '') === String(g.items[k - 1].actor?.id ?? g.items[k - 1].actor?.name ?? '') })).join('')}
      ${g.more ? (phone && href ? `<a class="ibx-gmore" href="${esc(href)}?tab=notes" data-group-card>${esc(t('inbox.group.morePhone', { n: g.more }))}</a>` : `<div class="ibx-gmore">${esc(t('inbox.group.more', { n: g.more }))}</div>`) : ''}
    </div>
  </div>`;
    }).join('');
}
export function feedHTML(items, now = new Date(), { table, phone = false } = {}) {
    return groupInbox(items, { now }).map((g) => `<div class="ibx-group" role="rowgroup" data-group="${esc(g.key)}">
    <div class="ibx-ghead ibx-dhead" role="row"><span class="ibx-day">${esc(g.label)}</span></div>
    ${g.items.map((i) => inboxItemHTML(i, g.key, now, { table, phone })).join('')}
  </div>`).join('');
}
function inboxHeadHTML({ cols, widths }) {
    return `<div class="dtbl-thead ibx-thead" data-ibx-thead role="row">${cols.map((c, i) => `<div
    class="dtbl-th${c.align === 'right' ? ' right' : ''}" style="${cellStyle(c, widths)}" ${headAttrs(c)}
    ${c.fixed ? 'aria-hidden="true"' : `title="${esc(c.label)}; ${esc(t('cards.dragReorder'))}"`}>
    ${c.fixed ? '' : colLabelHTML(c)}${resizeGripHTML(c, i === cols.length - 1)}
  </div>`).join('')}</div>`;
}
function skeletonHTML(table, phone) {
    const sk = (w, h = 10) => `<span class="sk-cell" style="width:${w}%;height:${h}px"></span>`;
    if (phone) {
        return `<div class="ibx-cards ibx-skel" aria-hidden="true">${Array.from({ length: 5 }, (_, i) => `<div class="ibx-card ibx-skel-card">
      <div class="ibx-c-mark"><span class="sk-cell sk-ico"></span></div>
      <div class="ibx-c-main">${sk(40)}${sk(85 - (i * 9) % 30, 12)}${sk(30)}</div><div></div></div>`).join('')}</div>`;
    }
    const cell = (c, i) => {
        if (c.key === 'mark')
            return '<span class="sk-cell sk-ico"></span>';
        if (c.key === 'act')
            return '';
        if (c.key === 'text')
            return `<span class="ibx-skel-lines">${sk(92 - (i * 13) % 30, 11)}${i % 3 ? sk(48 - (i * 7) % 20, 11) : ''}</span>`;
        return sk(c.key === 'when' ? 60 : 75);
    };
    return `<div class="dtbl-box ibx-box ibx-skel" aria-hidden="true" style="${columnVarsStyle(table.cols, table.widths)}">
    ${inboxHeadHTML(table)}
    <div class="dtbl-viewport">${Array.from({ length: 8 }, (_, i) => `<div class="dtbl-tr ibx-tr ibx-skel-row">${table.cols.map((c) => `<div class="dtbl-td ibx-td-${c.key}" style="${cellStyle(c, table.widths)}">${cell(c, i)}</div>`).join('')}</div>`).join('')}</div>
  </div>`;
}
export function mountInbox(host) {
    const scope = host.scope;
    const sections = createSectionState('inbox');
    let quietUntil = 0;
    const quiet = () => { quietUntil = Date.now() + 4000; };
    const collapsed = new Set();
    const savedCols = loadColumns(INBOX_COLUMNS_KEY, INBOX_COLUMNS, INBOX_DEFAULT_COLUMNS);
    let qTimer = 0;
    let seq = 0;
    let alive = true;
    const state = {
        slice: loadSlice(), ...inboxStateFromQuery(host.route && host.route.query),
        items: [], total: 0, context: null, pageSize: loadPageSize(),
        loading: true, error: null, mentions: 0,
        railOpen: isPhone() ? false : loadLayout(LAYOUT_KEYS.filters, true),
        slicesOpen: loadLayout(LAYOUT_KEYS.bars, { slices: true }).slices,
        byObjects: loadLayout(LAYOUT_KEYS.byObjects, false),
        columns: savedCols.order, colWidths: savedCols.widths,
        phone: isMobilePaging(),
        phoneView: loadPhoneView(),
    };
    if (isPhone())
        state.byObjects = state.phoneView === 'objects';
    const table = () => ({ cols: orderedColumns(INBOX_COLUMNS, state.columns), widths: state.colWidths });
    const syncHash = () => {
        const h = inboxHashFor(state);
        if (location.hash !== h)
            history.replaceState(history.state, '', h);
    };
    setCrumbs([{ label: t('pages.home'), to: MENU_HREF }, { label: t('inbox.title'), current: true }]);
    host.setDrawer(null);
    setActiveNav('inbox');
    const filtered = () => hasFields(state.fields) || state.kinds.size > 0 || !!state.from || !!state.to;
    scope.setHTML(`<div class="ibx reg">
    <div class="reg-search-row page-topline ibx-top">
      <h2>${esc(t('inbox.title'))}</h2>
      <div class="search-box"><input class="input" type="search" data-inbox-q value="${esc(state.q)}" placeholder="${esc(t('inbox.search'))}"
        aria-label="${esc(t('inbox.search'))}"></div>
    </div>
    ${isPhone() ? `<div class="ibx-pview" hidden>${[['days', 'inbox.view.days'], ['objects', 'inbox.view.objects'], ['mail', 'inbox.view.mail']].map(([k, key]) => `<button type="button" data-inbox-pview="${k}" aria-selected="${state.phoneView === k}">${esc(t(key))}</button>`).join('')}</div>` : ''}
    <div class="reg-bar" data-slices-bar>
      <div class="reg-section${state.slicesOpen ? ' open' : ''}">
        <button class="reg-section-h" data-slices-toggle aria-expanded="${state.slicesOpen}"><span class="chev">▾</span>${esc(t('pages.views'))}</button>
        <div class="reg-section-body"><div class="dtbl-slices" role="tablist" data-slices></div></div>
      </div>
    </div>
    <div class="reg-main">
      <button class="reg-facets-tab" data-rail-toggle data-m-filters aria-controls="inbox-filters" aria-expanded="${state.railOpen}"
        title="${esc(state.railOpen ? t('cards.hideFilters') : t('cards.showFilters'))}">
        <span class="reg-facets-tab-arrow${state.railOpen ? '' : ' closed'}">◂</span>
        <span class="reg-facets-tab-label">${esc(t('cards.filters'))}</span>
      </button>
      <aside id="inbox-filters" class="reg-facets-wrap${state.railOpen ? '' : ' closed'}" data-rail-wrap>
        <div class="reg-facets" data-facets></div>
      </aside>
      <section class="reg-body">
        <div class="reg-toolbar ibx-toolbar" data-toolbar></div>
        <div class="ibx-feed" data-feed aria-live="polite" aria-busy="true"></div>
      </section>
    </div>
    <div class="dtbl-foot ibx-foot" data-foot></div>
  </div>`);
    function renderSlices() {
        const counts = { unread: inboxStore.state.unread, mentions: state.mentions };
        scope.$('[data-slices]').innerHTML = INBOX_SLICES.map((s) => {
            const n = counts[s.key] || 0;
            const on = state.slice === s.key;
            return `<button class="dtbl-slice${on ? ' active' : ''}" role="tab" aria-selected="${on}" data-slice="${s.key}">
        ${esc(t(SLICE_LABELS[s.key]))}${s.key in counts ? `<b class="${n ? '' : 'zero'}" title="${esc(t('inbox.unreadCount', { n }))}">${n > 99 ? '99+' : n}</b>` : ''}
      </button>`;
        }).join('');
        renderToolbar();
    }
    function renderToolbar() {
        const total = state.loading && !state.items.length ? null : state.total;
        const menuOpen = !!scope.$('[data-cols-dd].open');
        scope.$('[data-toolbar]').innerHTML = `<div class="reg-count">
        <b>${total === null ? '—' : esc(fmtInt(total))}</b><span>${esc(pluralEvents(total || 0))}</span>
      </div>
      ${filtered() ? `<button class="btn btn-ghost btn-sm" data-reset>${esc(t('inbox.resetFilters'))}</button>` : ''}
      <div class="ibx-actions">
        ${groupSwitchHTML(state.byObjects)}
        ${state.phone ? '' : `<div class="dd ibx-cols-dd${menuOpen ? ' open' : ''}" data-cols-dd>${columnsButtonHTML()}
          <div class="dd-menu docs-cols">${columnsMenuHTML(INBOX_COLUMNS, state.columns)}</div></div>`}
        <button class="btn btn-ghost btn-sm ibx-read-all" data-read-all ${inboxStore.state.unread ? '' : 'disabled'}>${esc(t('inbox.readAll'))}</button>
      </div>`;
        bindColumnsMenu(scope, {
            defs: INBOX_COLUMNS,
            order: state.columns,
            onOrder: applyColumns,
            onReset() {
                state.columns = INBOX_DEFAULT_COLUMNS.slice();
                state.colWidths = {};
                clearColumns(INBOX_COLUMNS_KEY);
                rerender();
            },
        });
    }
    function applyColumns(order) {
        state.columns = normalizeOrder(INBOX_COLUMNS, order, INBOX_DEFAULT_COLUMNS);
        saveColumns(INBOX_COLUMNS_KEY, INBOX_COLUMNS, state.columns, state.colWidths);
        rerender();
    }
    function renderRail() {
        const wrap = scope.$('[data-rail-wrap]');
        const tab = scope.$('[data-rail-toggle]');
        wrap.classList.toggle('closed', !state.railOpen);
        tab.setAttribute('aria-expanded', String(state.railOpen));
        tab.title = state.railOpen ? t('cards.hideFilters') : t('cards.showFilters');
        tab.querySelector('.reg-facets-tab-arrow').classList.toggle('closed', !state.railOpen);
        const box = scope.$('[data-facets]');
        if (isPhone()) {
            box.setAttribute('role', 'dialog');
            box.setAttribute('aria-modal', 'true');
            box.setAttribute('aria-label', t('cards.filters'));
        }
        const kindOpt = ([code, id]) => facetOptionHTML({
            attr: 'data-kind', value: id, label: inboxKindLabel({ kind: { code } }), on: state.kinds.has(id),
        });
        box.innerHTML = `<div class="reg-mobile-filter-head"><b>${esc(t('cards.filters'))}</b>
        <button class="btn btn-ghost" data-rail-close>${esc(t('cards.done'))}</button></div>
      ${facetsHeadHTML({ resetAttr: 'data-reset', disabled: !filtered() })}
      ${facetSectionHTML({
            key: 'kind', label: t('inbox.facets.kind'), toggleAttr: 'data-section', open: sections.isOpen('kind', state.kinds.size),
            selected: state.kinds.size, body: Object.entries(INBOX_KIND_IDS).map(kindOpt).join(''),
        })}
`;
        connectFilters();
    }
    function connectFilters() {
        const values = { ...state.fields };
        if (state.from || state.to)
            values.when = { from: state.from, to: state.to };
        if (state.kinds.size)
            values.mark = [...state.kinds].map(String);
        bindTableFilters(scope.root, {
            id: 'inbox', rail: scope.$('[data-facets]'), cols: INBOX_COLUMNS, values,
            defs: { ...inboxFields, when: { ...inboxFields.when, section: sections }, mark: { kind: 'list', title: t('inbox.facets.kind'), options: Object.entries(INBOX_KIND_IDS).map(([code, id]) => ({ value: String(id), label: inboxKindLabel({ kind: { code } }) })) } },
            groups: [[t('pages.ft.g.notice'), 'kind when', 'bell'], [t('pages.ft.g.authorObject'), 'author object', 'who'], [t('pages.ft.g.content'), 'text', 'text']],
            load: (key, signal) => filterRows('/inbox', inboxFilter({ ...query(), fields: withoutField(state.fields, key), from: '', to: '' }), signal),
            change: (_, key, value) => {
                if (key === 'mark')
                    state.kinds = new Set((value || []).map(Number));
                else {
                    if (key === 'when') {
                        state.from = '';
                        state.to = '';
                    }
                    state.fields = withoutField(state.fields, key, value);
                }
                renderRail();
                reload();
            },
        });
    }
    function emptyHTML() {
        if (state.q.trim() || filtered()) {
            return `<div class="ibx-empty"><b>${esc(t('inbox.emptyFiltered'))}</b>
        ${filtered() ? `<button class="btn btn-ghost btn-sm" data-reset>${esc(t('inbox.resetFilters'))}</button>` : ''}</div>`;
        }
        if (state.slice === 'unread') {
            return `<div class="ibx-empty">${READ_ICON}<b>${esc(t('inbox.emptyUnreadHint'))}</b>
        <button class="btn btn-ghost btn-sm" data-slice="all">${esc(t('inbox.showAllSlice'))}</button></div>`;
        }
        if (state.slice === 'mentions') {
            return `<div class="ibx-empty">${KIND_ICON.note_mention.icon}<b>${esc(t('inbox.emptyMentions'))}</b></div>`;
        }
        return `<div class="ibx-empty">${svg('<path d="M22 12h-6l-2 3h-4l-2-3H2"/><path d="M5.5 5h13L22 12v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z"/>')}<b>${esc(t('inbox.empty'))}</b></div>`;
    }
    function rowsHTML() {
        const opts = { table: table(), phone: state.phone && state.phoneView === 'mail' ? 'mail' : state.phone };
        return state.byObjects
            ? objectsFeedHTML(state.items, { context: state.context, collapsed, ...opts })
            : feedHTML(state.items, new Date(), opts);
    }
    function renderFeed() {
        renderToolbar();
        const feed = scope.$('[data-feed]');
        const tbl = table();
        feed.setAttribute('aria-busy', String(state.loading));
        const frame = (inner) => `<div class="dtbl-box ibx-box ibx-state">${inner}</div>`;
        if (state.error) {
            feed.innerHTML = frame(`<div class="ibx-empty"><b>${esc(t('inbox.loadError'))}</b><span>${esc(state.error)}</span>
          <button class="btn btn-ghost btn-sm" data-retry>${esc(t('pages.retry'))}</button></div>`);
        }
        else if (state.loading) {
            feed.innerHTML = skeletonHTML(tbl, state.phone);
        }
        else if (!state.items.length) {
            feed.innerHTML = frame(emptyHTML());
        }
        else if (state.phone) {
            feed.innerHTML = `<div class="ibx-cards${state.byObjects ? ' by-objects' : ''}">${rowsHTML()}</div>`;
        }
        else {
            feed.innerHTML = `<div class="dtbl-box ibx-box${state.byObjects ? ' by-objects' : ''}" data-ibx-box style="${columnVarsStyle(tbl.cols, tbl.widths)}">
        ${inboxHeadHTML(tbl)}
        <div class="dtbl-viewport ibx-viewport" data-ibx-viewport>${rowsHTML()}</div>
      </div>`;
            bindTable();
            connectFilters();
        }
        fitColumns();
        const foot = scope.$('[data-foot]');
        foot.innerHTML = state.loading || state.error || !state.total || (isMobilePaging() && state.total <= state.pageSize)
            ? '' : pagerHTML({ page: state.page, pageSize: state.pageSize, total: state.total, sizes: PAGE_SIZES });
    }
    function fitColumns() {
        const box = scope.$('[data-feed] .dtbl-box');
        if (box && !state.phone)
            applyFit(box, table().cols, state.colWidths, 0);
    }
    function bindTable() {
        bindColumnReorder(scope, { headSel: '[data-ibx-thead]', order: state.columns, onCommit: applyColumns });
        bindColumnResize(scope, {
            rootSel: '[data-ibx-box]',
            cols: table().cols,
            widths: state.colWidths,
            onCommit(patch) {
                Object.assign(state.colWidths, patch);
                saveColumns(INBOX_COLUMNS_KEY, INBOX_COLUMNS, state.columns, state.colWidths);
            },
        });
    }
    async function refreshCounts() {
        void refreshInboxCount();
        try {
            state.mentions = await countUnreadMentions();
        }
        catch { }
        if (alive)
            renderSlices();
    }
    const query = () => ({ fields: state.fields, slice: state.slice, q: state.q, kinds: [...state.kinds], from: state.from, to: state.to });
    async function fetchContext(items, total) {
        if (!state.byObjects || !items.length || total <= items.length)
            return null;
        const cardIds = [...new Set(items.map((i) => i.card && i.card.id).filter((id) => id != null))];
        try {
            return (await fetchInbox({ ...query(), cardIds, top: CONTEXT_TOP, skip: 0 })).items;
        }
        catch {
            return null;
        }
    }
    const scroller = () => scope.$('[data-ibx-viewport]');
    async function load({ keepScroll = false } = {}) {
        const my = ++seq;
        const top = keepScroll && scroller() ? scroller().scrollTop : 0;
        state.loading = true;
        state.error = null;
        syncHash();
        renderFeed();
        try {
            const { items, total } = await fetchInbox({
                ...query(), top: state.pageSize, skip: (state.page - 1) * state.pageSize,
            });
            if (my !== seq)
                return;
            const context = await fetchContext(items, total);
            if (my !== seq)
                return;
            state.items = items;
            state.total = total;
            state.context = context;
            if (!items.length && total && state.page > 1) {
                state.page = pageCountOf(total, state.pageSize);
                load();
                return;
            }
        }
        catch (e) {
            if (my !== seq)
                return;
            state.error = e.message;
            state.items = [];
            state.total = 0;
            state.context = null;
        }
        state.loading = false;
        renderFeed();
        if (scroller())
            scroller().scrollTop = top;
        void refreshCounts();
    }
    const reload = () => { state.page = 1; load(); };
    scope.on('click', '[data-slice]', (e, b) => {
        state.slice = b.dataset.slice;
        saveSlice(state.slice);
        renderSlices();
        reload();
    });
    scope.on('click', '[data-slices-toggle]', (e, b) => {
        state.slicesOpen = !state.slicesOpen;
        saveLayout(LAYOUT_KEYS.bars, { slices: state.slicesOpen });
        b.closest('.reg-section').classList.toggle('open', state.slicesOpen);
        b.setAttribute('aria-expanded', String(state.slicesOpen));
    });
    scope.on('input', '[data-inbox-q]', (e, input) => {
        clearTimeout(qTimer);
        qTimer = setTimeout(() => {
            if (input.value === state.q)
                return;
            state.q = input.value;
            reload();
        }, SEARCH_DEBOUNCE_MS);
    });
    const setRail = (open) => { state.railOpen = open; if (!isPhone())
        saveLayout(LAYOUT_KEYS.filters, open); renderRail(); };
    scope.on('click', '[data-rail-toggle]', () => setRail(!state.railOpen));
    scope.on('click', '[data-rail-close]', () => setRail(false));
    scope.on('click', '[data-rail-wrap]', (e, wrap) => { if (e.target === wrap && isPhone())
        setRail(false); });
    scope.on('click', '[data-section]', (e, b) => { sections.toggle(b.dataset.section, !toggleFacet(b)); });
    scope.on('change', '[data-kind]', (e, box) => {
        const id = Number(box.dataset.kind);
        if (box.checked)
            state.kinds.add(id);
        else
            state.kinds.delete(id);
        renderRail();
        reload();
    });
    scope.on('click', '[data-reset]', () => {
        state.kinds.clear();
        state.fields = {};
        state.from = '';
        state.to = '';
        renderRail();
        reload();
    });
    scope.on('click', '[data-cols-dd] [data-dd-toggle]', (e, b) => {
        e.stopPropagation();
        const dd = b.closest('.dd');
        const wasOpen = dd.classList.contains('open');
        document.querySelectorAll('.dd.open').forEach((x) => x.classList.remove('open'));
        if (!wasOpen)
            dd.classList.add('open');
    });
    function rerender() {
        const el = scroller();
        const top = el ? el.scrollTop : 0;
        renderFeed();
        if (scroller())
            scroller().scrollTop = top;
    }
    scope.on('click', '[data-group-by]', async (e, b) => {
        const byObjects = b.dataset.groupBy === 'objects';
        if (byObjects === state.byObjects)
            return;
        state.byObjects = byObjects;
        saveLayout(LAYOUT_KEYS.byObjects, byObjects);
        if (byObjects && !state.loading && !state.error) {
            const my = seq;
            state.context = await fetchContext(state.items, state.total);
            if (my !== seq)
                return;
        }
        renderFeed();
    });
    scope.on('click', '[data-group-toggle]', (e, b) => {
        const key = b.dataset.groupToggle;
        if (collapsed.has(key))
            collapsed.delete(key);
        else
            collapsed.add(key);
        const open = !collapsed.has(key);
        const group = b.closest('[data-card-group]');
        group.classList.toggle('collapsed', !open);
        group.querySelector('.ibx-gbody').hidden = !open;
        b.setAttribute('aria-expanded', String(open));
        const hint = open ? t('inbox.group.collapse') : t('inbox.group.expand');
        b.title = hint;
        b.setAttribute('aria-label', hint);
    });
    scope.on('click', '[data-group-read]', async (e, b) => {
        const key = b.dataset.groupRead;
        b.disabled = true;
        const ofCard = (i) => inboxObjectKey(i) === key;
        try {
            if (key.startsWith('cod:')) {
                await Promise.all([...state.items, ...(state.context || [])].filter((i) => ofCard(i) && i.unread).map(markInboxRead));
                await refreshInboxCount();
            }
            else
                await markInboxCardRead(key);
        }
        catch (err) {
            b.disabled = false;
            host.toast(err.message || t('inbox.readError'), 'warn');
            return;
        }
        if (state.slice === 'unread') {
            load({ keepScroll: true });
            return;
        }
        [...state.items, ...(state.context || [])].filter(ofCard).forEach((i) => { i.unread = false; });
        rerender();
        void refreshCounts();
    });
    scope.on('click', '[data-group-card]', (e, a) => {
        e.preventDefault();
        go(a.getAttribute('href'));
    });
    scope.on('click', '[data-read-all]', async () => {
        quiet();
        try {
            await markAllInboxRead();
            if (state.slice === 'unread')
                reload();
            else {
                [...state.items, ...(state.context || [])].forEach((i) => { i.unread = false; });
                rerender();
                void refreshCounts();
            }
        }
        catch (e) {
            host.toast(e.message || t('inbox.readError'), 'warn');
        }
    });
    scope.on('click', '[data-retry]', () => load());
    scope.on('click', '[data-page-to]', (e, b) => {
        const to = Number(b.dataset.pageTo);
        if (to < 1 || to > pageCountOf(state.total, state.pageSize) || to === state.page)
            return;
        state.page = to;
        load();
    });
    scope.on('change', '[data-page-size]', (e, sel) => {
        state.pageSize = Number(sel.value);
        savePageSize(state.pageSize);
        reload();
    });
    const itemOf = (el) => {
        const row = el.closest('[data-inbox-item]');
        return row && state.items.find((i) => String(i.id) === row.dataset.inboxItem);
    };
    scope.on('click', '[data-inbox-toggle]', async (e, btn) => {
        const item = itemOf(btn);
        if (!item)
            return;
        quiet();
        try {
            if (item.unread)
                await markInboxRead(item);
            else
                await markInboxUnread(item);
        }
        catch (err) {
            host.toast(err.message || t('inbox.unreadError'), 'warn');
        }
        (state.context || []).forEach((i) => { if (String(i.id) === String(item.id))
            i.unread = item.unread; });
        rerender();
        const again = scope.$$('[data-inbox-item]').find((r) => r.dataset.inboxItem === String(item.id));
        if (again)
            again.querySelector('[data-inbox-toggle]').focus({ preventScroll: true });
        void refreshCounts();
    });
    scope.on('click', '[data-inbox-card]', (e, a) => {
        e.preventDefault();
        const item = itemOf(a);
        if (item)
            void markInboxRead(item);
        go(a.getAttribute('href'));
    });
    scope.on('click', '[data-inbox-item]', (e, row) => {
        if (e.target.closest('[data-inbox-toggle], [data-inbox-card]'))
            return;
        const item = itemOf(row);
        if (item)
            openInboxItem(item);
    });
    scope.on('keydown', '[data-inbox-item]', (e, row) => {
        if ((e.key === 'Enter' || e.key === ' ') && e.target === row) {
            e.preventDefault();
            const item = itemOf(row);
            if (item)
                openInboxItem(item);
        }
    });
    const swipeOff = registerRowSwipe('body[data-page=inbox] .mshell .ibx-card[data-inbox-item]', (row) => {
        const item = itemOf(row);
        if (!item)
            return {};
        return { right: [{ key: 'read', label: t(item.unread ? 'inbox.markRead' : 'inbox.markUnread'), tone: item.unread ? 'blue' : 'gray',
                    icon: item.unread ? 'M20 6 9 17l-5-5' : 'M3 5h18v14H3zM3 7l9 6 9-6', run: () => row.querySelector('[data-inbox-toggle]')?.click() }] };
    });
    let lastUnread = inboxStore.state.unread;
    const off = inboxStore.subscribe(() => {
        renderSlices();
        const now = inboxStore.state.unread;
        if (now > lastUnread && !state.loading && Date.now() > quietUntil)
            load({ keepScroll: true });
        lastUnread = now;
    });
    scope.on('click', '[data-inbox-pview]', (e, b) => {
        const v = b.dataset.inboxPview;
        savePhoneView(v);
        state.phoneView = v;
        scope.$$('[data-inbox-pview]').forEach((x) => x.setAttribute('aria-selected', String(x.dataset.inboxPview === v)));
        const byObjects = v === 'objects';
        if (byObjects !== state.byObjects) {
            state.byObjects = byObjects;
            load();
        }
        else
            rerender();
    });
    const onResize = () => {
        const phone = isMobilePaging();
        if (phone !== state.phone) {
            state.phone = phone;
            rerender();
        }
        else
            fitColumns();
    };
    window.addEventListener('resize', onResize);
    renderSlices();
    renderRail();
    load();
    return {
        onRoute: (route) => {
            const next = inboxStateFromQuery(route && route.query);
            if (inboxHashFor({ ...state, ...next }) === inboxHashFor(state))
                return;
            Object.assign(state, next);
            scope.$('[data-inbox-q]').value = state.q;
            renderRail();
            load();
        },
        destroy: () => { alive = false; seq += 1; off(); swipeOff(); clearTimeout(qTimer); window.removeEventListener('resize', onResize); },
        href: () => INBOX_HREF,
    };
}
