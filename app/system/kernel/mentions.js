import { esc } from './dom.js';
import { apiGet, listQuery } from './api.js';
import { t } from '../localization/index.js';
import { session } from './session.js';
import { positionLabel } from './positionLabels.js';
import { roleTone } from './chip.js';
const known = new Map();
const positions = new Map();
const picked = new Map();
export function rememberPick(user) {
    picked.set(user.name, { id: Number(user.id), name: user.name });
    rememberUsers([user]);
}
export function rememberUsers(users) {
    (users || []).forEach((u) => {
        if (u && u.id != null && u.name)
            known.set(Number(u.id), u.name);
        if (u && u.id != null && u.position)
            positions.set(Number(u.id), u.position);
    });
}
function mentionHits(text, users) {
    const names = [...new Set(uniqueUsers(users).map((u) => '@' + u.name))].sort((a, b) => b.length - a.length);
    const value = String(text || '');
    const hits = [];
    if (!names.length)
        return hits;
    let i = 0;
    while (i < value.length) {
        const hit = names.find((n) => value.startsWith(n, i) && !/[\p{L}\p{N}]/u.test(value[i + n.length] || ''));
        if (hit) {
            hits.push({ at: i, name: hit });
            i += hit.length;
        }
        else
            i += 1;
    }
    return hits;
}
export function mentionQuery(text, caret) {
    const head = String(text || '').slice(0, caret);
    const at = head.lastIndexOf('@');
    if (at < 0)
        return null;
    if (at > 0 && !/\s/.test(head[at - 1]))
        return null;
    const query = head.slice(at + 1);
    if (/[\n@]/.test(query) || query.length > 40 || query.split(' ').length > 3)
        return null;
    return { start: at, query };
}
export function insertMention(text, start, caret, user) {
    const value = String(text || '');
    const token = `@${user.name} `;
    const tail = value.slice(caret).replace(/^ /, '');
    return { text: value.slice(0, start) + token + tail, caret: start + token.length };
}
export function mentionsIn(text, users) {
    const found = new Set(mentionHits(text, users).map((h) => h.name));
    return uniqueUsers(users).filter((u) => found.has('@' + u.name)).map((u) => Number(u.id));
}
export function shortPersonName(full) {
    const [last, ...rest] = String(full || '').trim().split(/\s+/).filter(Boolean);
    if (!last)
        return '';
    return [last, ...rest.map((part) => part[0].toUpperCase() + '.')].join(' ');
}
function mentionTone(position) {
    const tone = position ? roleTone(position) : 'slate';
    return tone === 'slate' && !/учреждени/i.test(position || '') ? 'blue' : tone;
}
export function highlightMentions(text, users, { short = false } = {}) {
    const value = String(text || '');
    const byName = new Map(uniqueUsers(users).map((u) => ['@' + u.name, u]));
    let out = '';
    let i = 0;
    for (const hit of mentionHits(value, users)) {
        const u = byName.get(hit.name) || {};
        const position = u.position || positions.get(Number(u.id)) || '';
        const title = [u.name, position && positionLabel(position), u.login].filter(Boolean).join(' · ');
        out += esc(value.slice(i, hit.at))
            + `<mark class="mention chip-${mentionTone(position)}"${title ? ` title="${esc(title)}"` : ''}>${esc(short ? '@' + shortPersonName(u.name || hit.name.slice(1)) : hit.name)}</mark>`;
        i = hit.at + hit.name.length;
    }
    return out + esc(value.slice(i));
}
export async function loadMentionPositions(cardId, users) {
    const ids = [...new Set((users || []).map((u) => Number(u.id)).filter((id) => Number.isFinite(id) && !positions.has(id)))];
    if (!ids.length)
        return;
    try {
        const body = await apiGet(`/cards/${encodeURIComponent(cardId)}/notes/mentionable?${listQuery({
            filter: ids.map((id) => `id eq ${id}`).join(' or '), top: ids.length,
        })}`);
        rememberUsers((body && body.items) || []);
    }
    catch {
    }
}
export function groupMentionable(users) {
    const groups = new Map();
    for (const u of users || []) {
        const key = u.position || '';
        if (!groups.has(key))
            groups.set(key, { position: u.position || null, label: u.position ? positionLabel(u.position) : t('inbox.mentionNoPosition'), users: [] });
        groups.get(key).users.push(u);
    }
    const byName = (a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' });
    return [...groups.values()]
        .sort((a, b) => (!a.position - !b.position) || byName(a.label, b.label))
        .map((g) => ({ ...g, users: g.users.sort((a, b) => byName(a.name, b.name)) }));
}
const isMe = (user) => user && session.state.userId != null && Number(session.state.userId) === Number(user.id);
export function noteMentionIds(note, text) {
    return mentionsIn(text, [...((note && note.mentions) || []), ...picked.values()]);
}
function knownUsers() {
    return [...known].map(([id, name]) => ({ id, name }));
}
function uniqueUsers(users) {
    const seen = new Set();
    return (users || []).filter((u) => u && u.name && !seen.has(Number(u.id)) && seen.add(Number(u.id)));
}
const odataText = (s) => String(s).toLowerCase().replace(/'/g, "''");
async function fetchMentionable(cardId, query) {
    const q = String(query || '').trim();
    const body = await apiGet(`/cards/${encodeURIComponent(cardId)}/notes/mentionable?${listQuery({
        filter: q ? `contains(tolower(name),'${odataText(q)}') or contains(tolower(login),'${odataText(q)}')` : '',
        top: 50,
    })}`);
    return ((body && body.items) || []).map((u) => ({
        id: Number(u.id), name: u.name, login: u.login || '', position: u.position || null,
    }));
}
export function bindMentions(scope, { cardId, fetchUsers = fetchMentionable, selector = '[data-note-edit]' }) {
    let pop = null;
    let state = null;
    let timer = 0;
    let ask = 0;
    let picked = false;
    const close = () => {
        clearTimeout(timer);
        state = null;
        if (pop) {
            pop.remove();
            pop = null;
        }
    };
    const place = (input) => {
        const r = input.getBoundingClientRect();
        const width = Math.min(280, window.innerWidth - 16);
        pop.style.width = width + 'px';
        pop.style.left = Math.max(8, Math.min(r.left, window.innerWidth - width - 8)) + 'px';
        const below = r.bottom + 4;
        pop.style.top = (below + 220 > window.innerHeight ? Math.max(8, r.top - 4 - pop.offsetHeight) : below) + 'px';
    };
    const draw = () => {
        if (!state)
            return;
        if (!pop) {
            pop = document.createElement('div');
            pop.className = 'mention-pop';
            pop.setAttribute('role', 'listbox');
            pop.addEventListener('mousedown', (e) => e.preventDefault());
            pop.addEventListener('click', (e) => {
                const row = e.target.closest('[data-mention-index]');
                if (row)
                    pick(Number(row.dataset.mentionIndex));
            });
            document.body.appendChild(pop);
        }
        const option = (u, i) => `<button type="button" role="option" class="mention-opt${i === state.index ? ' on' : ''}"
          aria-selected="${i === state.index}" data-mention-index="${i}">
          <b>${esc(u.name)}${isMe(u) ? ` <span>${esc(t('inbox.mentionMe'))}</span>` : ''}</b>${u.login ? `<i>${esc(u.login)}</i>` : ''}</button>`;
        let i = 0;
        pop.innerHTML = state.groups.length
            ? state.groups.map((g) => `<div role="group" aria-label="${esc(g.label)}"><div class="mention-group">${esc(g.label)}</div>${g.users.map((u) => option(u, i++)).join('')}</div>`).join('')
            : `<div class="mention-empty">${esc(state.loading ? t('inbox.mentionLoading') : t('inbox.mentionNobody'))}</div>`;
        const on = pop.querySelector('.mention-opt.on');
        if (on && on.scrollIntoView)
            on.scrollIntoView({ block: 'nearest' });
        place(state.input);
    };
    const pick = (index) => {
        if (!state)
            return;
        const user = state.users[index];
        if (!user)
            return;
        const { input, start } = state;
        const next = insertMention(input.value, start, input.selectionStart, user);
        rememberPick(user);
        input.value = next.text;
        input.setSelectionRange(next.caret, next.caret);
        close();
        picked = true;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        picked = false;
    };
    const update = (input) => {
        if (picked)
            return;
        const found = mentionQuery(input.value, input.selectionStart);
        if (!found || knownUsers().some((u) => found.query.startsWith(u.name))) {
            close();
            return;
        }
        const same = state && state.input === input && state.start === found.start;
        state = { input, start: found.start, users: same ? state.users : [], groups: same ? state.groups : [], index: 0, loading: true };
        draw();
        clearTimeout(timer);
        const id = ++ask;
        timer = setTimeout(async () => {
            try {
                const users = await fetchUsers(cardId(), found.query);
                if (id !== ask || !state || state.input !== input)
                    return;
                state.groups = groupMentionable(users);
                state.users = state.groups.flatMap((g) => g.users);
                state.index = 0;
                state.loading = false;
                draw();
            }
            catch {
                close();
            }
        }, 180);
    };
    scope.on('input', selector, (e, input) => update(input));
    scope.on('keydown', selector, (e) => {
        if (!state || !pop)
            return;
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
            e.preventDefault();
            const n = state.users.length;
            if (n)
                state.index = (state.index + (e.key === 'ArrowDown' ? 1 : n - 1)) % n;
            draw();
        }
        else if ((e.key === 'Enter' || e.key === 'Tab') && state.users.length) {
            e.preventDefault();
            pick(state.index);
        }
        else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            close();
        }
    });
    scope.onRoot('focusout', (e) => { if (state && e.target === state.input)
        close(); });
    scope.onDocument('scroll', (e) => { if (state && !(pop && pop.contains(e.target)))
        close(); }, true);
    return close;
}
