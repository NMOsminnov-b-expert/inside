import { filterHeadHTML, filterApplyHTML, filterResult } from '../../kernel/phoneFilters.js';
import { filterIcon } from '../../kernel/facetsPanel.js';
import { esc, isPhone } from '../../kernel/dom.js';
import { connectRail, matchesFields, railHTML, withoutField } from '../../kernel/tableFilters.js';
import { phoneSortHTML } from '../../kernel/phoneFilterSheet.js';
import { t } from '../../localization/index.js';
const listValue = v => v == null || v === '' ? '—' : v;
export function localDefs(g, cols, rows) {
    const defs = {};
    const select = (fields) => rows.filter(row => matchesFields(defs, fields, row));
    for (const c of cols) {
        const read = c.filterValue || c.value;
        if (!c.label || !read || c.filterKind === false)
            continue;
        defs[c.key] = {
            kind: c.filterKind || 'list', title: c.label, nullable: c.nullable,
            read: c.filterKind && c.filterKind !== 'list' ? read : row => listValue(read(row)),
            load: async () => select(withoutField(g.fields, c.key)),
            count: (v) => select(withoutField(g.fields, c.key, v)).length,
        };
    }
    return defs;
}
export function filterRows(g, cols, rows) {
    if (!Object.keys(g.fields || {}).length)
        return rows;
    const defs = localDefs(g, cols, rows);
    return rows.filter(row => matchesFields(defs, g.fields, row));
}
export function localTableHTML(g, content, tools = '') {
    return `<div class="reg-main ins-local-table" data-local-table="${esc(g.key)}">
    ${tools}${railHTML(g)}<div class="reg-body">${content}</div></div>`;
}
function bindPhoneSort(host, rail) {
    const heads = [...host.querySelectorAll('thead th[data-sort]')];
    if (!heads.length)
        return;
    const active = heads.findIndex(th => th.hasAttribute('aria-sort'));
    const down = heads[active]?.getAttribute('aria-sort') === 'descending';
    const none = active < 0 ? [{ value: '', label: '—', on: true }] : [];
    rail.querySelector('.reg-mobile-filter-head').insertAdjacentHTML('afterend', phoneSortHTML([
        { label: t('pages.sort'), attr: 'data-ins-sort', options: [...none, ...heads.map((th, i) => ({ value: i, label: th.textContent.replace(/[▲▼]/g, '').trim(), on: i === active }))] },
        { label: t('pages.order'), attr: 'data-ins-dir', disabled: active < 0, options: [{ value: 'asc', label: t('pages.ascending'), on: !down }, { value: 'desc', label: t('pages.descending'), on: down }] },
    ]));
    host.classList.add('ins-phone-sorted');
    rail.querySelector('[data-ins-sort]').onchange = (e) => heads[e.target.value]?.click();
    rail.querySelector('[data-ins-dir]').onchange = () => heads[active]?.click();
}
export function connectInspectionRail(host, g, config) {
    if (isPhone()) {
        const button = host.querySelector('[data-ft-toggle]');
        if (!button.querySelector('.filter-icon'))
            button.insertAdjacentHTML('afterbegin', filterIcon);
        if (g.key === 'assigned') {
            const map = host.querySelector('.ig-tools .ig-toggle');
            const views = host.closest('.ins-plan')?.querySelector('.ins-queue-tools');
            if (map && views)
                views.append(map);
            else if (map)
                button.before(map);
        }
    }
    const rail = host.querySelector('.reg-facets');
    const wrap = host.querySelector('[data-ft-wrap]');
    const close = () => host.querySelector('[data-ft-toggle]').click();
    if (!rail.querySelector('.reg-mobile-filter-head')) {
        rail.insertAdjacentHTML('afterbegin', filterHeadHTML());
        const result = g.key === 'assigned' ? filterResult(g.total, 'assignment') : '';
        rail.insertAdjacentHTML('beforeend', filterApplyHTML(result));
        rail.querySelector('[data-facets-close]').onclick = close;
    }
    if (isPhone() && (g.key === 'profiles' || host.classList.contains('ins-person-table')))
        bindPhoneSort(host, rail);
    rail.querySelector('[data-filter-cancel]').onclick = close;
    rail.querySelector('[data-reset-filters]').onclick = () => rail.querySelector('[data-ft-reset]').click();
    wrap.onclick = e => { if (e.target === wrap)
        close(); };
    connectRail(host, g, { ...config, inlineText: true });
}
function localGroups(key, defs) {
    const keys = Object.keys(defs);
    if (key.startsWith('today.')) {
        return [[t('insp.filters.assignment'), 'object who count'], [t('insp.filters.events'), 'date dates text reason decision morning evening']];
    }
    if (key === 'profiles') {
        return [[t('insp.filters.people'), 'name manager phone whatsapp email phone_type group_link regions status home_address temp_address note', 'who'],
            [t('insp.filters.dates'), 'start fired_on birth_date poa_number poa day', 'cal'], [t('insp.people.ct.car'), 'car plate year engine cons fuel', 'car'],
            [t('insp.people.fields'), keys.filter(k => /^f\d+$/.test(k)).join(' '), 'tune']];
    }
    const title = { reports: 'an.reports', regions: 'byRegions', totals: 'an.totals', fields: 'fields', norms: 'norms', import: 'imp.sheet' };
    return [[t('insp.people.' + (title[key] || 'an.stats')), keys.join(' ')]];
}
export function bindLocalFilters(box, g, cols, rows, repaint) {
    const host = box?.closest('.ins-local-table') || box?.querySelector(`[data-local-table="${g.key}"]`);
    if (!host)
        return;
    const defs = localDefs(g, cols, rows);
    connectInspectionRail(host, g, {
        id: 'inspections.' + g.key, defs, groups: localGroups(g.key, defs),
        count: (key, value) => defs[key].count(value),
        change(fields) {
            g.fields = fields;
            g.page = 1;
            repaint('filter');
        },
    });
}
