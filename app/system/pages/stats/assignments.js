import { t } from '../../localization/index.js';
import { fmtInt } from '../../kernel/fmt.js';
import { esc } from '../../kernel/dom.js';
import { listQuery } from '../../kernel/api.js';
import { CATEGORIES, initialStatus, statusLabel, workStatuses } from '../distribution/scope.js';
const T = (key) => t('pages.stats.team.dist.' + key);
export function assignmentScope(saved = {}) {
    const category = CATEGORIES.includes(saved?.category) ? saved.category : 'vehicle';
    const who = saved?.who === 'cod' ? 'cod' : 'op';
    const status = saved?.status === 'all' || workStatuses(category).includes(saved?.status)
        ? saved.status : initialStatus(category);
    return { category, who, status };
}
export function teamFilter(cat, kind, team) {
    return [cat && `cat eq '${cat}'`, kind && `kind eq '${kind}'`, team && `team eq '${team}'`].filter(Boolean).join(' and ');
}
export function assignmentQuery({ category, who, status }) {
    const ids = status === 'all' ? workStatuses(category).join(',') : String(status);
    return listQuery({ filter: `who eq '${who}' and category eq '${category}' and status/id in (${ids})` });
}
export function assignedRows(data) {
    return data.people.filter(p => p.assigned > 0).map(p => ({
        id: p.id, name: p.name, held: p.assigned, done: p.started, left: p.assigned - p.started,
    }));
}
export function assignmentTotals(data) {
    const held = data.people.reduce((n, p) => n + p.assigned, 0);
    const started = data.people.reduce((n, p) => n + p.started, 0);
    return { total: held + data.free_cards, held, free: data.free_cards, started };
}
export function assignmentTitle({ category, who, status }) {
    return [t('shell.distribution'), t('pages.dist.cat.' + category), t('pages.stats.team.sm.team.' + who),
        status === 'all' ? T('all') : statusLabel(status)].join(' · ');
}
export function assignmentChips({ category, status }, data) {
    const statuses = workStatuses(category);
    const counts = new Map(data.statuses.map(s => [s.id, s.n]));
    const all = statuses.reduce((n, id) => n + (counts.get(id) || 0), 0);
    const chip = (id, label, n) => `<button type="button" class="st-by-chip" data-assignment-status="${id}" aria-pressed="${id === status}">${esc(label)}<b>${fmtInt(n)}</b></button>`;
    return `<div class="st-by-chips" role="group" aria-label="${esc(t('pages.dist.status'))}">${chip('all', T('all'), all)}${statuses.map(id => chip(id, statusLabel(id), counts.get(id) || 0)).join('')}</div>`;
}
