import { t } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { fmtInt } from '../../kernel/fmt.js';
import { assignmentTotals } from './assignments.js';
const T = (k, p) => t('pages.stats.team.' + k, p);
const Q = (k, p) => T('summary.' + k, p);
const sum = (rows, key) => rows.reduce((n, row) => n + (row[key] || 0), 0);
const icons = {
    activity: 'M2 10h4l3-7 3 14 3-7h3',
    stock: 'M2 6l8-4 8 4-8 4zM2 10l8 4 8-4M2 14l8 4 8-4',
};
function zone(icon, title, date, metrics, note) {
    return `<section class="st-zone"><header><h4><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${icons[icon]}"/></svg>${esc(title)}</h4>
    <small>${esc(date)}</small></header>
    <div class="st-zone-values">${metrics.map(([label, value, accent]) => `<div><b class="v${accent ? ' emphasis' : ''}">${fmtInt(value)}</b><span>${esc(label)}</span></div>`).join('')}</div>
    <p>${esc(note)}</p></section>`;
}
export function mlZones(rows, queue, team, category, period, snapshot) {
    const actions = sum(rows, 'moved'), accepted = sum(rows, 'checked');
    const held = sum(rows, 'held'), left = sum(rows, 'held_left');
    const both = team === 'both' && queue;
    return zone('activity', Q('activity'), period, [
        [Q('actions'), actions], [T('actions.accepted'), accepted], [T('actions.last'), actions - accepted],
    ], Q(category === 'movable' ? 'noItems' : 'events'))
        + zone('stock', Q('queue'), T('kpi.on', { date: snapshot }), both
            ? [[Q('waiting'), left, true], [Q('cod'), queue.cod], [Q('op'), queue.op]]
            : [[T('sm.col.held'), held], [Q('waiting'), left, true], [Q('outside'), held - left]], both ? Q('assigned', { n: fmtInt(held), out: fmtInt(held - left) })
            : Q(team === 'both' ? 'outsideHint' : team + '.' + category));
}
export function assignmentZones(scope, data) {
    const { total, held, free, started } = assignmentTotals(data);
    return zone('stock', t('shell.distribution'), T('team.' + scope.who), [
        [T('dist.total'), total], [T('sm.col.held'), held], [T('dist.free.' + scope.who), free, true],
    ], Q('free'))
        + zone('activity', Q('owner'), T('dist.ofAssigned'), [
            [T('sm.col.held'), held], [T('dist.started'), started], [T('dist.unstarted'), held - started, true],
        ], Q('evidence'));
}
export function workZones(rows, period) {
    const metric = key => [Q(key), sum(rows, key)];
    return zone('stock', Q('materials'), period, ['cards', 'documents', 'items'].map(metric), Q('photosHint', { n: fmtInt(sum(rows, 'photos')) }))
        + zone('activity', Q('checks'), period, [[T('actions.accepted'), sum(rows, 'ml')], metric('confirmed'), metric('calcs')], Q('notesHint', { n: fmtInt(sum(rows, 'notes')), done: fmtInt(sum(rows, 'notes_done')) }));
}
