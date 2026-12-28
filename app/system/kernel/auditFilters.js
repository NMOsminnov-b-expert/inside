import { tableLayout, layoutColumns } from './columns.js';
import { bindTools, tableTools } from './tableTools.js';
import { bindTableFilters, matchesFields, withoutField } from './tableFilters.js';
import { periodCondition } from './period.js';
import { esc } from './dom.js';
import { t } from '../localization/index.js';
export function auditRail(reset, active, extra = '') {
    return `<div class="ft-audit"><div class="reg-facets-head"><b>${esc(t('cards.filters'))}</b><button type="button" class="btn btn-ghost btn-sm" ${reset} ${active ? '' : 'disabled'}>${esc(t('cards.reset'))}</button></div>${extra}</div>`;
}
function serverWhere(values, where) {
    const actors = (values.actor || []).map((x) => 'actor/id eq ' + Number(x));
    return [
        where && '(' + where + ')',
        actors.length ? '(' + actors.join(' or ') + ')' : '',
        periodCondition('at', values.at || values.time),
    ]
        .filter(Boolean)
        .join(' and ');
}
async function scan(fetchPage, opts, defs, values, visit, signal) {
    const where = serverWhere(values, opts.where);
    for (let skip = 0;;) {
        if (signal?.aborted)
            return;
        const body = await fetchPage({ ...opts, where, skip, top: 200 }, signal);
        const batch = Array.isArray(body) ? body : body.items || [];
        const groups = grouped(batch);
        for (const group of groups) {
            const hits = group.filter((row) => matchesFields(defs, values, row));
            if (hits.length)
                visit(hits);
        }
        const pagination = body.metadata?.pagination;
        const next = pagination?.next_skip ?? skip + groups.length;
        if (next >= (pagination?.total_count ?? next))
            return;
        if (next <= skip || !batch.length)
            throw new Error(t('cards.historyError'));
        skip = next;
    }
}
export async function auditPage(fetchPage, opts, defs, values = {}) {
    if (!Object.keys(values).some((k) => !['actor', 'time', 'at'].includes(k))) {
        return fetchPage({ ...opts, where: serverWhere(values, opts.where) });
    }
    const items = [];
    let total = 0;
    await scan(fetchPage, opts, defs, values, (hits) => {
        if (total >= opts.skip && total < opts.skip + opts.top)
            items.push(...hits);
        total++;
    });
    return { items, metadata: { pagination: { total_count: total } } };
}
export function auditLayout(key, columns) {
    return tableLayout(key + '.order', columns, { selectable: true });
}
export const auditColumns = (key, columns) => layoutColumns(auditLayout(key, columns));
function grouped(items) {
    const groups = [];
    for (const row of items) {
        if (row.group && row.kind === 'cost_calc_saved' && groups.at(-1)?.[0].group === row.group)
            groups.at(-1).push(row);
        else
            groups.push([row]);
    }
    return groups;
}
export function bindAuditTools(root, { key, columns, state, defs, opts, fetchPage, redraw, actor }) {
    const top = root.querySelector('.hist-topline');
    if (!top || !state.items.length || state.loading || state.error)
        return;
    if (!top.querySelector('.table-tools'))
        top.insertAdjacentHTML('beforeend', tableTools());
    bindTools(top, () => {
        const page = grouped(state.items);
        const total = state.total;
        return {
            layout: auditLayout(key, columns), redraw, key, title: t('pages.audit'), page, total, pageOnly: state.clientSplit,
            id: (group) => group[0].id ?? group, categories: ['actor', 'place', 'kind'],
            all: async () => {
                const groups = [];
                await scan(fetchPage, opts, defs, opts.fields || {}, (group) => groups.push(group));
                return groups;
            },
            text: (k, group) => {
                const row = group[0];
                if (k === 'actor')
                    return actor(row.actor);
                if (k === 'time' || k === 'at')
                    return row.at ? new Date(row.at).toLocaleString() : '';
                const values = group.map((r) => defs[k].read(r) ?? '');
                return k === 'place' ? values[0] : values.join('\n');
            },
        };
    });
}
export function bindAuditFields(root, cols, defs, persons, values = {}, opts, fetchPage, change) {
    if (!root)
        return;
    const rail = root.querySelector('.ft-audit');
    const people = persons.map((x) => ({ value: String(x.id), label: x.name }));
    const card = !!defs.time;
    const extras = {};
    rail?.querySelectorAll('.field').forEach((el, i) => (extras['item' + i] = el));
    bindTableFilters(root, {
        id: 'audit',
        cols,
        rail,
        values,
        change,
        extras,
        badge: Object.fromEntries(Object.entries(extras).map(([key, el]) => {
            const select = el.querySelector('select');
            return [key, select?.value && select.selectedOptions[0]?.textContent];
        })),
        defs: { ...defs, actor: { ...defs.actor, options: people } },
        groups: [
            ['Кто и когда', card ? 'time actor' : 'at actor'],
            [card ? 'Что изменили' : 'Событие', card ? 'item0 item1 place what' : 'kind what'],
            ['Значения', 'old new'],
        ],
        load: async (key, signal) => {
            const rows = [];
            await scan(fetchPage, opts, defs, withoutField(values, key), (hits) => {
                if (defs[key].kind === 'date')
                    rows.push(hits[0]);
                else
                    rows.push(...hits);
            }, signal);
            return rows;
        },
    });
}
export function auditDefs(what, kind) {
    return {
        at: { kind: 'date', clock: true, read: (r) => r.at },
        actor: { kind: 'list', read: (r) => r.actor?.id },
        kind: { kind: 'list', read: kind },
        what: { kind: 'list', read: what },
        old: { read: (r) => r.old_value },
        new: { read: (r) => r.new_value },
    };
}
