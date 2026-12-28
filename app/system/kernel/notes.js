import { readNoteTarget, noteTargetFields } from './noteTargets.js';
import { apiGet, apiPost, apiPut, apiDelete } from './api.js';
import { noteMentionIds, rememberUsers, loadMentionPositions } from './mentions.js';
import { t, getLocale } from '../localization/index.js';
import { session } from './session.js';
import { updateDrawer } from '../shell/shellStore.js';
let draftSeq = 0;
const drafts = new Map();
function draftNote(rec, scope, { target = null, parentId = null } = {}) {
    const me = session.state || {};
    const note = {
        id: `draft-${++draftSeq}`, draft: true, parentId: parentId == null ? null : String(parentId),
        replies: [], text: '', mentions: [], target, done: false,
        author: me.person || '', authorId: me.userId ?? null, date: '', created: '',
    };
    drafts.set(note.id, { rec, scope });
    return note;
}
function forgetDraft(id) {
    const d = drafts.get(String(id));
    if (!d)
        return false;
    drafts.delete(String(id));
    const { note, parent } = findNote(d.rec, d.scope, id);
    const list = parent ? parent.replies : listOf(d.rec, d.scope);
    const i = list ? list.findIndex((n) => n === note) : -1;
    if (i >= 0)
        list.splice(i, 1);
    return true;
}
if (typeof document !== 'undefined') {
    const dropIfEmpty = (el) => {
        const key = el && el.dataset && el.dataset.noteEdit;
        if (!key)
            return;
        const id = key.slice(key.indexOf('|') + 1);
        if (!drafts.has(id) || el.value.trim())
            return;
        requestAnimationFrame(() => {
            if (document.activeElement === el || !drafts.has(id))
                return;
            if (forgetDraft(id)) {
                updateDrawer();
                document.dispatchEvent(new CustomEvent('inside:notes-changed'));
            }
        });
    };
    document.addEventListener('focusout', (e) => dropIfEmpty(e.target), true);
    document.addEventListener('keydown', (e) => {
        if (e.key !== 'Escape' || !e.target || !e.target.dataset || !e.target.dataset.noteEdit)
            return;
        const key = e.target.dataset.noteEdit;
        if (drafts.has(key.slice(key.indexOf('|') + 1)) && !e.target.value.trim())
            e.target.blur();
    }, true);
}
function toNote(raw) {
    const mentions = (raw.mentions || []).map((u) => ({ id: Number(u.id), name: u.name || '', login: u.login || '' }));
    rememberUsers(mentions);
    return {
        id: String(raw.id),
        parentId: raw.parent_id == null ? null : String(raw.parent_id),
        replies: [],
        text: raw.text || '',
        mentions,
        target: readNoteTarget(raw),
        done: !!raw.done,
        author: (raw.author && raw.author.name) || '',
        authorId: raw.author && raw.author.id != null ? Number(raw.author.id) : null,
        date: (raw.created || '').slice(0, 10),
        created: raw.created || '',
    };
}
function spread(rec, items) {
    rec.notes = [];
    (rec.oi || []).forEach((oi) => { oi.notes = []; });
    const byId = new Map();
    items.filter((raw) => raw.parent_id == null).forEach((raw) => {
        const note = toNote(raw);
        byId.set(note.id, note);
        const owner = raw.card_item_id
            ? (rec.oi || []).find((o) => String(o.id) === String(raw.card_item_id))
            : rec;
        (owner || rec).notes.push(note);
    });
    items.filter((raw) => raw.parent_id != null).forEach((raw) => {
        const parent = byId.get(String(raw.parent_id));
        if (parent)
            parent.replies.push(toNote(raw));
    });
}
const DRAWER_VIEWS = ['oc', 'oi', 'form'];
export const hasNotesDrawer = (view) => DRAWER_VIEWS.includes(view);
export function fetchNotes(id) {
    const p = apiGet(`/cards/${encodeURIComponent(id)}/notes`);
    p.catch(() => { });
    return p;
}
export async function loadNotes(rec, pending = null) {
    if (!rec || rec.id == null)
        return;
    try {
        const body = await (pending || apiGet(`/cards/${encodeURIComponent(rec.id)}/notes`));
        const items = (body && body.items) || [];
        spread(rec, items);
        await loadMentionPositions(rec.id, items.flatMap((raw) => raw.mentions || []));
    }
    catch {
        rec.notes = rec.notes || [];
        (rec.oi || []).forEach((oi) => { oi.notes = oi.notes || []; });
    }
}
export function carryNotes(from, to) {
    if (!from || !to)
        return to;
    to.notes = from.notes || [];
    const byId = new Map((from.oi || []).map((oi) => [String(oi.id), oi.notes || []]));
    (to.oi || []).forEach((oi) => { oi.notes = byId.get(String(oi.id)) || []; });
    return to;
}
const listOf = (rec, scope) => (scope === 'oc'
    ? (rec.notes = rec.notes || [])
    : ((rec.oi || []).find((o) => String(o.id) === String(scope)) || {}).notes);
export async function addNote(rec, scope, text, target = null) {
    if (!(text || '').trim()) {
        const draft = draftNote(rec, scope, { target });
        const list = listOf(rec, scope);
        if (list)
            list.push(draft);
        return draft;
    }
    const body = {
        text: (text || '').trim() || 'Новая заметка',
        card_item_id: scope === 'oc' ? null : Number(scope),
        ...noteTargetFields(target),
    };
    const raw = await apiPost(`/cards/${encodeURIComponent(rec.id)}/notes`, body);
    const note = toNote(raw);
    const list = listOf(rec, scope);
    if (list)
        list.push(note);
    return note;
}
export async function addReply(rec, scope, parentId, text) {
    if (!(text || '').trim()) {
        const draft = draftNote(rec, scope, { parentId });
        const parent = (listOf(rec, scope) || []).find((n) => n.id === String(parentId));
        if (parent)
            parent.replies.push(draft);
        return draft;
    }
    const raw = await apiPost(`/cards/${encodeURIComponent(rec.id)}/notes`, {
        text: (text || '').trim() || 'Ответ',
        parent_id: Number(parentId),
    });
    const note = toNote(raw);
    const parent = (listOf(rec, scope) || []).find((n) => n.id === String(parentId));
    if (parent)
        parent.replies.push(note);
    return note;
}
function findNote(rec, scope, id) {
    const list = listOf(rec, scope) || [];
    const root = list.find((n) => n.id === String(id));
    if (root)
        return { note: root, parent: null };
    for (const n of list) {
        const reply = (n.replies || []).find((r) => r.id === String(id));
        if (reply)
            return { note: reply, parent: n };
    }
    return { note: null, parent: null };
}
export async function saveNoteText(rec, scope, id, text) {
    const value = (text || '').trim();
    const { note } = findNote(rec, scope, id);
    if (!value) {
        if (note)
            delete note.unsavedText;
        return null;
    }
    try {
        const saved = await persistNoteText(rec, scope, id, value, note);
        if (saved)
            delete saved.unsavedText;
        return saved;
    }
    catch (err) {
        if (note)
            note.unsavedText = text;
        throw err;
    }
}
async function persistNoteText(rec, scope, id, value, note) {
    if (note && note.draft) {
        const raw = await apiPost(`/cards/${encodeURIComponent(rec.id)}/notes`, note.parentId
            ? { text: value, parent_id: Number(note.parentId) }
            : { text: value, card_item_id: scope === 'oc' ? null : Number(scope), ...noteTargetFields(note.target) });
        drafts.delete(note.id);
        Object.assign(note, toNote(raw), { draft: false, replies: note.replies, mentionsChanged: true });
        return note;
    }
    const raw = await apiPut(`/notes/${encodeURIComponent(id)}`, { text: value, mentions: noteMentionIds(note, value) });
    if (note) {
        const before = (note.mentions || []).map((u) => u.id).join();
        note.text = raw.text;
        note.mentions = toNote(raw).mentions;
        note.mentionsChanged = before !== note.mentions.map((u) => u.id).join();
    }
    return note;
}
export async function setNoteDone(rec, scope, id, done) {
    if (drafts.has(String(id)))
        return findNote(rec, scope, id).note;
    const raw = await apiPut(`/notes/${encodeURIComponent(id)}`, { done: !!done });
    const { note } = findNote(rec, scope, id);
    if (note)
        note.done = !!raw.done;
    return note;
}
export async function dropNote(rec, scope, id) {
    if (forgetDraft(id))
        return;
    await apiDelete(`/notes/${encodeURIComponent(id)}`);
    const { parent } = findNote(rec, scope, id);
    const list = parent ? parent.replies : listOf(rec, scope);
    const i = list ? list.findIndex((n) => n.id === String(id)) : -1;
    if (i >= 0)
        list.splice(i, 1);
}
export function hideNote(rec, scope, id) {
    const { parent } = findNote(rec, scope, id);
    const list = parent ? parent.replies : listOf(rec, scope);
    const at = list ? list.findIndex((n) => n.id === String(id)) : -1;
    if (at < 0)
        return null;
    const [note] = list.splice(at, 1);
    return { list, at, note };
}
export function unhideNote(hidden) {
    if (!hidden || hidden.list.includes(hidden.note))
        return;
    hidden.list.splice(Math.min(hidden.at, hidden.list.length), 0, hidden.note);
}
export function noteRows(text) {
    const lines = String(text || '').split('\n')
        .reduce((n, line) => n + Math.max(1, Math.ceil(line.length / 42)), 0);
    return Math.min(5, Math.max(1, lines));
}
export function personInitials(full) {
    return String(full || '').trim().split(/\s+/).filter(Boolean).slice(0, 2)
        .map((part) => part[0].toUpperCase()).join('');
}
const MONTHS = {
    ru: ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
    ky: ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'],
    en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
};
const two = (n) => String(n).padStart(2, '0');
export function noteWhen(value, now = new Date()) {
    const text = String(value || '');
    if (!text)
        return { label: '', full: '' };
    const withTime = text.length > 10;
    const d = new Date(withTime ? text : text + 'T00:00:00');
    if (Number.isNaN(d.getTime()))
        return { label: text, full: text };
    const dayStart = (x) => new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const days = Math.round((dayStart(now) - dayStart(d)) / 86400000);
    const time = `${two(d.getHours())}:${two(d.getMinutes())}`;
    const date = `${two(d.getDate())}.${two(d.getMonth() + 1)}.${d.getFullYear()}`;
    const full = withTime ? `${date} ${time}` : date;
    if (days === 0)
        return { label: withTime ? t('notes.today', { time }) : t('notes.todayDay'), full };
    if (days === 1)
        return { label: withTime ? t('notes.yesterday', { time }) : t('notes.yesterdayDay'), full };
    if (days > 1 && days < 365)
        return { label: `${d.getDate()} ${(MONTHS[getLocale()] || MONTHS.ru)[d.getMonth()]}`, full };
    return { label: date, full };
}
