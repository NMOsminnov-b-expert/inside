import { fieldConditions } from './tableFilters.js';
import { createStore } from './store.js';
import { apiGet, apiPost, listQuery } from './api.js';
import { kindByCode } from './ocKinds.js';
import { fmtEni } from './fmt.js';
import { t, getFormatLocale } from '../localization/index.js';
import { go } from './router.js';
import { toast } from './toast.js';
import { esc } from './dom.js';
const INBOX_POLL_MS = 60_000;
export const INBOX_PANEL_SIZE = 50;
export const inboxStore = createStore({ unread: 0 });
const INBOX_KINDS = {
    noteCreated: 'note_created',
    noteReply: 'note_reply',
    noteMention: 'note_mention',
    cardAssigned: 'card_assigned',
    cardStatusChanged: 'card_status_changed',
    bugReportNew: 'bug_report_new',
    bugReportStatus: 'bug_report_status',
};
const MENTION_KIND_ID = 25003;
export const INBOX_SLICES = [
    { key: 'unread', filter: 'unread eq true' },
    { key: 'all', filter: '' },
    { key: 'mentions', filter: `kind/id eq ${MENTION_KIND_ID}` },
];
export async function refreshInboxCount() {
    try {
        const body = await apiGet('/inbox/count');
        const unread = Number(body && body.unread) || 0;
        if (inboxStore.state.unread !== unread)
            inboxStore.set({ unread });
        return unread;
    }
    catch {
        return inboxStore.state.unread;
    }
}
export const INBOX_KIND_IDS = {
    note_created: 25001,
    note_reply: 25002,
    note_mention: MENTION_KIND_ID,
    card_assigned: 25004,
    card_status_changed: 25005,
    bug_report_new: 25006,
    bug_report_status: 25007,
};
const odataText = (s) => String(s).replace(/'/g, "''");
function dayStartIso(ymd, plusDays = 0) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(ymd || ''));
    if (!m)
        return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + plusDays).toISOString();
}
export const inboxFields = {
    when: { kind: 'date', clock: true, path: 'created' }, author: { path: 'actor/name' }, text: { path: 'text' }, object: { path: 'card/title' },
};
export function inboxFilter({ fields, slice = 'all', kinds = [], from = '', to = '', q = '', cardIds = [] } = {}) {
    const def = INBOX_SLICES.find((s) => s.key === slice) || INBOX_SLICES[1];
    const parts = [];
    const extra = fieldConditions(inboxFields, fields);
    if (extra)
        parts.push(extra);
    if (def.filter)
        parts.push(def.filter);
    const ids = [...new Set(kinds)].map(Number).filter(Boolean);
    if (ids.length)
        parts.push(`(${ids.map((id) => `kind/id eq ${id}`).join(' or ')})`);
    const cards = [...new Set(cardIds)].map(Number).filter(Boolean);
    if (cards.length)
        parts.push(`(${cards.map((id) => `card/id eq ${id}`).join(' or ')})`);
    const start = dayStartIso(from);
    if (start)
        parts.push(`created ge ${start}`);
    const end = dayStartIso(to, 1);
    if (end)
        parts.push(`created lt ${end}`);
    const text = String(q || '').trim();
    if (text) {
        const low = odataText(text.toLowerCase());
        const any = [
            `contains(tolower(text),'${low}')`,
            `contains(tolower(card/title),'${low}')`,
            `contains(tolower(actor/name),'${low}')`,
        ];
        const digits = text.replace(/\D/g, '');
        if (digits && /^[\d\s-]+$/.test(text))
            any.push(`contains(card/eni,'${digits}')`);
        parts.push(`(${any.join(' or ')})`);
    }
    return parts.join(' and ');
}
function codAsCard(item) {
    if (!item || !item.cod_node)
        return item;
    return { ...item, card: { id: null, title: t('inbox.codNode', { name: item.cod_node.name || '' }) } };
}
const codHref = (item) => `#/cod?node=${encodeURIComponent(item.cod_node.code)}`;
function bugAsCard(item) {
    const bug = item && item.bug_report;
    if (!bug)
        return item;
    const status = item.kind && item.kind.code === INBOX_KINDS.bugReportStatus;
    return {
        ...item,
        card: { id: null, eni: bug.eni || null, title: t('bug.inbox.subject', { id: bug.id }) },
        card_item_letter: bug.item_label || null,
        text: status ? (bug.status_comment || '') : bug.text,
    };
}
const bugHref = (item) => (item.kind && item.kind.code === INBOX_KINDS.bugReportStatus
    ? `#/bug-reports?mine=1&id=${encodeURIComponent(item.bug_report.id)}`
    : `#/bug-reports?id=${encodeURIComponent(item.bug_report.id)}`);
export const inboxObjectKey = (item) => (item && item.bug_report
    ? `bug:${item.bug_report.id}`
    : item && item.cod_node
        ? `cod:${item.cod_node.code}`
        : String((item && item.card && item.card.id) ?? 'none'));
export async function fetchInbox({ fields, slice = 'all', top = INBOX_PANEL_SIZE, skip = 0, kinds, from, to, q, cardIds } = {}) {
    const body = await apiGet(`/inbox?${listQuery({ filter: inboxFilter({ fields, slice, kinds, from, to, q, cardIds }), top, skip })}`);
    return {
        items: ((body && body.items) || []).map(codAsCard).map(bugAsCard),
        total: (body && body.metadata && body.metadata.pagination && body.metadata.pagination.total_count) || 0,
    };
}
export async function countUnreadMentions() {
    const { total } = await fetchInbox({ slice: 'unread', kinds: [MENTION_KIND_ID], top: 0 });
    return total;
}
export async function markInboxRead(item) {
    if (!item || !item.unread)
        return;
    item.unread = false;
    inboxStore.set({ unread: Math.max(0, inboxStore.state.unread - 1) });
    try {
        await apiPost(`/inbox/${encodeURIComponent(item.id)}/read`);
    }
    catch {
        item.unread = true;
        refreshInboxCount();
    }
}
export async function markInboxUnread(item) {
    if (!item || item.unread)
        return;
    item.unread = true;
    inboxStore.set({ unread: inboxStore.state.unread + 1 });
    try {
        await apiPost(`/inbox/${encodeURIComponent(item.id)}/unread`);
    }
    catch (e) {
        item.unread = false;
        refreshInboxCount();
        throw e;
    }
}
export async function markAllInboxRead() {
    await apiPost('/inbox/read-all');
    inboxStore.set({ unread: 0 });
}
export async function markInboxCardRead(cardId) {
    await apiPost('/inbox/read-all', { card_id: Number(cardId) });
    await refreshInboxCount();
}
export function startInboxPolling({ interval = INBOX_POLL_MS } = {}) {
    const tick = () => { if (document.visibilityState !== 'hidden')
        refreshInboxCount(); };
    const onVisible = () => { if (document.visibilityState === 'visible')
        refreshInboxCount(); };
    tick();
    const timer = setInterval(tick, interval);
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', onVisible); };
}
export function inboxKindLabel(item) {
    const code = item && item.kind && item.kind.code;
    if (code === INBOX_KINDS.noteCreated)
        return t('inbox.kind.noteCreated');
    if (code === INBOX_KINDS.noteReply)
        return t('inbox.kind.noteReply');
    if (code === INBOX_KINDS.noteMention)
        return t('inbox.kind.noteMention');
    if (code === INBOX_KINDS.cardAssigned)
        return t('inbox.kind.cardAssigned');
    if (code === INBOX_KINDS.cardStatusChanged)
        return t('inbox.kind.cardStatusChanged');
    const bug = item && item.bug_report;
    if (code === INBOX_KINDS.bugReportNew)
        return bug ? `${t('bug.inbox.new', { id: bug.id })} · ${t('bug.kind.' + bug.kind)}` : t('bug.inbox.kindNew');
    if (code === INBOX_KINDS.bugReportStatus)
        return bug ? t('bug.inbox.status', { id: bug.id, status: t('bug.status.' + bug.status) }) : t('bug.inbox.kindStatus');
    return (item && item.kind && item.kind.name) || '';
}
export function inboxSubject(item) {
    const card = (item && item.card) || {};
    const parts = [card.eni ? t('inbox.card', { eni: fmtEni(card.eni) }) : (card.title || '')];
    if (item && item.card_item_letter)
        parts.push(t('inbox.letter', { letter: item.card_item_letter }));
    else if (item && item.card_item_name)
        parts.push(item.card_item_name);
    return parts.filter(Boolean).join(' · ');
}
export const inboxSnippet = (item) => String((item && item.text) || '').split('\n')[0].trim();
export function inboxHref(item) {
    if (item && item.bug_report)
        return bugHref(item);
    if (item && item.cod_node)
        return codHref(item);
    const card = (item && item.card) || {};
    const kind = kindByCode(card.type_code);
    if (!kind || card.id == null)
        return null;
    const base = `#/oc/${encodeURIComponent(kind.id)}/${encodeURIComponent(card.id)}`;
    if (item.visit_id && ['visit_assigned', 'visit_moved', 'move_decided', 'inspection_returned'].includes(item.kind?.code)) {
        return base + '?visit=' + encodeURIComponent(item.visit_id);
    }
    const tail = item.card_item_id ? `/oi/${encodeURIComponent(item.card_item_id)}` : '';
    const note = item.root_note_id || item.note_id;
    return base + tail + (note ? `?note=${encodeURIComponent(note)}` : '');
}
export function inboxWhen(iso, now = new Date()) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return '';
    const sameDay = d.toDateString() === now.toDateString();
    return sameDay
        ? d.toLocaleTimeString(getFormatLocale(), { hour: '2-digit', minute: '2-digit' })
        : d.toLocaleDateString(getFormatLocale(), { day: '2-digit', month: '2-digit', year: 'numeric' });
}
export function openInboxItem(item) {
    void markInboxRead(item);
    const href = inboxHref(item);
    if (href)
        go(href);
    else
        toast(t('notes.target.unavailable'), 'warn');
}
const DAY_MS = 86_400_000;
function dayNumber(date, timeZone) {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' })
        .formatToParts(date);
    const get = (type) => Number(parts.find((p) => p.type === type).value);
    return Math.round(Date.UTC(get('year'), get('month') - 1, get('day')) / DAY_MS);
}
export function inboxDayGroup(iso, { now = new Date(), timeZone } = {}) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return { key: 'unknown', label: '' };
    const today = dayNumber(now, timeZone);
    const day = Math.min(dayNumber(d, timeZone), today);
    const weekStart = today - ((today + 3) % 7);
    if (day === today)
        return { key: 'today', label: t('inbox.group.today') };
    if (day === today - 1)
        return { key: 'yesterday', label: t('inbox.group.yesterday') };
    if (day >= weekStart)
        return { key: 'week', label: t('inbox.group.week') };
    const label = d.toLocaleDateString(getFormatLocale(), { timeZone, day: 'numeric', month: 'long', year: 'numeric' })
        .replace(/\s*г\.$/, '');
    return { key: 'd' + day, label };
}
export function groupInbox(items, opts = {}) {
    const sorted = [...(items || [])].sort((a, b) => new Date(b.created) - new Date(a.created));
    const groups = [];
    for (const item of sorted) {
        const g = inboxDayGroup(item.created, opts);
        const last = groups[groups.length - 1];
        if (last && last.key === g.key)
            last.items.push(item);
        else
            groups.push({ ...g, items: [item] });
    }
    return groups;
}
const byNewest = (a, b) => (new Date(b.created) - new Date(a.created)) || (Number(b.id) - Number(a.id));
const panelTopics = {
    visits: ['visit_assigned', 'visit_removed', 'visit_moved', 'move_decided', 'move_requested',
        'inspection_returned', 'visit_failed', 'visit_finished', 'inspector_transferred', 'found_submitted',
        'visit_changed', 'visit_incomplete', 'found_decided'],
    documents: ['doc_request', 'doc_answered', 'scan_reviewed'],
    mentions: [INBOX_KINDS.noteMention],
    notes: [INBOX_KINDS.noteCreated, INBOX_KINDS.noteReply],
    cards: [INBOX_KINDS.cardAssigned, INBOX_KINDS.cardStatusChanged],
    reports: [INBOX_KINDS.bugReportNew, INBOX_KINDS.bugReportStatus],
};
export function groupInboxPanel(items) {
    const topics = new Map();
    for (const item of [...items].sort(byNewest)) {
        const topic = Object.keys(panelTopics).find((name) => panelTopics[name].includes(item.kind?.code)) || 'other';
        if (!topics.has(topic))
            topics.set(topic, { topic, count: 0, threads: new Map() });
        const group = topics.get(topic);
        group.count++;
        const object = inboxObjectKey(item);
        const target = item.bug_report ? item.bug_report.id : item.cod_node ? item.cod_node.code : item.card?.id;
        const separate = topic === 'other' || !target;
        const key = separate ? 'event:' + item.id
            : JSON.stringify([object, item.card_item_id, item.root_note_id || item.note_id, item.visit_id, item.doc_request_id]);
        if (!group.threads.has(key))
            group.threads.set(key, { key, items: [] });
        group.threads.get(key).items.push(item);
    }
    return [...topics.values()].map(({ topic, count, threads }) => ({ topic, count, threads: [...threads.values()] }));
}
export function groupInboxByCard(items, { context = null } = {}) {
    const page = [...(items || [])].sort(byNewest);
    if (!page.length)
        return [];
    const onPage = new Set(page.map((i) => String(i.id)));
    const newest = page[0];
    const oldest = page[page.length - 1];
    const groups = new Map();
    for (const item of page) {
        const key = inboxObjectKey(item);
        if (!groups.has(key))
            groups.set(key, { key, card: item.card || {}, items: [] });
        groups.get(key).items.push(item);
    }
    return [...groups.values()].map((g) => {
        const all = context
            ? [...context.filter((i) => inboxObjectKey(i) === g.key && !onPage.has(String(i.id))), ...g.items].sort(byNewest)
            : g.items;
        const rest = all.filter((i) => !onPage.has(String(i.id)));
        const actors = [];
        for (const i of all) {
            if (i.actor && i.actor.id != null && !actors.some((a) => a.id === i.actor.id))
                actors.push(i.actor);
        }
        return {
            ...g,
            unread: all.filter((i) => i.unread).length,
            last: all[0].created,
            actors,
            continued: rest.some((i) => byNewest(i, newest) < 0),
            more: rest.filter((i) => byNewest(i, oldest) > 0).length,
        };
    });
}
export function inboxRelative(iso, { now = new Date(), timeZone, group } = {}) {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime()))
        return '';
    const diff = now.getTime() - d.getTime();
    if (diff < 60_000)
        return t('inbox.time.now');
    if (diff < 3_600_000)
        return t('inbox.time.min', { n: Math.floor(diff / 60_000) });
    if (diff < DAY_MS)
        return t('inbox.time.hour', { n: Math.floor(diff / 3_600_000) });
    const time = d.toLocaleTimeString(getFormatLocale(), { timeZone, hour: '2-digit', minute: '2-digit' });
    const g = group || inboxDayGroup(iso, { now, timeZone }).key;
    if (g !== 'week')
        return time;
    const date = d.toLocaleDateString(getFormatLocale(), { timeZone, day: 'numeric', month: 'short' });
    return `${date}, ${time}`;
}
export const inboxFullTime = (iso, timeZone) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? '' : d.toLocaleString(getFormatLocale(), {
        timeZone, day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit',
    });
};
export function initials(name) {
    const words = String(name || '').trim().split(/\s+/).filter(Boolean);
    return words.slice(0, 2).map((w) => w[0].toUpperCase()).join('') || '?';
}
const MENTION_RE = /@\p{Lu}[\p{L}'-]*(?: \p{Lu}[\p{L}'-]*){0,2}/gu;
export function inboxTextHTML(text) {
    const value = String(text || '');
    let out = '';
    let i = 0;
    for (const m of value.matchAll(MENTION_RE)) {
        if (m.index > 0 && !/\s|\(/.test(value[m.index - 1]))
            continue;
        out += esc(value.slice(i, m.index)) + `<mark class="mention">${esc(m[0])}</mark>`;
        i = m.index + m[0].length;
    }
    return out + esc(value.slice(i));
}
export function inboxCardHref(item) {
    if (item && item.bug_report)
        return bugHref(item);
    if (item && item.cod_node)
        return codHref(item);
    const card = (item && item.card) || {};
    const kind = kindByCode(card.type_code);
    return kind && card.id != null ? `#/oc/${encodeURIComponent(kind.id)}/${encodeURIComponent(card.id)}` : null;
}
