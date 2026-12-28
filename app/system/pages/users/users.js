import { accessQueue, toggleRole, saving, savedRole, approveRole } from './autosave.js';
import { showFilter, bindTableFilters, fieldConditions, filterRows, withoutField, hasFields } from '../../kernel/tableFilters.js';
import { loadLayout, saveLayout } from '../../kernel/layoutMemory.js';
import { sections as secCards } from '../cod/sectionCard.js';
import { positionLabel } from '../../kernel/positionLabels.js';
import { dictionaryLabel } from '../../kernel/dictionaryLabels.js';
import { t as translateText, pageText } from '../../localization/index.js';
import { esc, isPhone } from '../../kernel/dom.js';
import { pagerHTML, PAGE_SIZES as SIZES } from '../../kernel/dataTable.js';
import { skeletonHTML } from '../../kernel/skeleton.js';
import { toggleFacet, facetOptionHTML, facetSectionHTML, facetListHTML, createSectionState } from '../../kernel/facetsPanel.js';
import { EMPTY, isEmptyValue, emptyOptionHTML } from '../../kernel/emptyOption.js';
import { captureFocus, restoreFocus } from '../../kernel/keepFocus.js';
import { chipHTML, roleTone } from '../../kernel/chip.js';
import { fmtDateTime } from '../../kernel/fmt.js';
import { setCrumbs, setActiveNav } from '../../shell/shellStore.js';
import { MENU_HREF, USERS_HREF } from '../../kernel/router.js';
import { isAdmin, myRoles, session } from '../../kernel/session.js';
import { apiGet, apiPut, listQuery, refreshAccess } from '../../kernel/api.js';
import { toast } from '../../kernel/toast.js';
import { confirmDialog } from '../../kernel/dialog.js';
import { showFailure, reportLoadFailure } from '../../kernel/failure.js';
import { mountPositions } from './positions.js';
import { roleKey, roleGroups, staffFirst, roleChip, groupCap, isAdminRole, allowedWithAdmin, adminOnlyIds, loadRoles, sameIds } from './roles.js';
export { adminOnlyIds, roleGroups };
import { orderedColumns, cellStyle, columnVarsStyle, headAttrs, colLabelHTML, resizeGripHTML, columnsMenuHTML, columnsButtonHTML, bindColumnsMenu, bindColumnReorder, bindColumnResize, loadColumns, saveColumns, clearColumns, normalizeOrder, applyFit, } from '../../kernel/columns.js';
import { canViewUsers } from '../../kernel/pageRights.js';
export { canViewUsers };
const NOT_ROBOT = "login ne 'system.robot'";
const rolesIn = (ids) => `role_ids/any(r: r in (${ids.join(',')}))`;
const NO_ROLE = 'not role_ids/any()';
const NO_POSITION = 'position_id eq null';
const orEmpty = (ids, empty, real) => {
    const parts = [ids.some(isEmptyValue) ? empty : '', ids.some((i) => !isEmptyValue(i)) ? real(ids.filter((i) => !isEmptyValue(i))) : ''].filter(Boolean);
    return parts.length > 1 ? `(${parts.join(' or ')})` : parts[0] || '';
};
const SLICES = [
    { key: 'all', label: translateText('pages.all'), hint: translateText('pages.all.accounts'), filter: () => '' },
    { key: 'never', label: translateText('pages.accounts.never'), hint: translateText('pages.created.but.not.yet.active'),
        filter: () => `is_active eq true and last_login_at eq null and ${NOT_ROBOT}` },
    { key: 'closed', label: translateText('pages.access.disabled'), hint: translateText('pages.departed.and.disabled.users'),
        filter: () => 'is_active eq false' },
    { key: 'unmapped', label: translateText('pages.accounts.unmapped'),
        hint: translateText('pages.the.position.assigned.no.initial.roles.an.administrator.must.configure.access'),
        filter: (roles) => {
            const ids = roles.filter((r) => roleKey(r) === 'не определена').map((r) => r.id);
            return ids.length ? `is_active eq true and ${NOT_ROBOT} and ${rolesIn(ids)}` : null;
        } },
    { key: 'noRole', label: translateText('pages.accounts.noRoles'), hint: translateText('pages.accounts.emptyHint'), filter: () => NO_ROLE },
    { key: 'admins', label: translateText('pages.administrators'), hint: translateText('pages.who.can.assign.permissions'),
        filter: (roles) => {
            const ids = roles.filter((r) => roleKey(r).startsWith('администратор')).map((r) => r.id);
            return ids.length ? rolesIn(ids) : null;
        } },
];
const STATUSES = [
    { key: 'active', label: translateText('pages.users.access.open'), filter: 'is_active eq true' },
    { key: 'closed', label: translateText('pages.access.disabled'), filter: 'is_active eq false' },
    { key: 'never', label: translateText('pages.never.signed.in'), filter: 'is_active eq true and last_login_at eq null' },
];
const PAGE_SIZE = 25;
const userFields = {
    login: { path: 'login' }, name: { path: 'name' },
    seen: { kind: 'date', path: 'last_login_at', clock: true, nullable: true, emptyLabel: translateText('pages.ft.neverSeen') },
};
const anyOf = (parts) => (parts.length > 1 ? `(${parts.map((p) => `(${p})`).join(' or ')})` : parts[0]);
export function usersFilter({ slice = 'all', roleIds = [], positionIds = [], statuses = [], fields }, roles = []) {
    const def = SLICES.find((i) => i.key === slice) || SLICES[0];
    const sliced = def.filter(roles);
    if (sliced === null)
        return null;
    const parts = [sliced, fieldConditions(userFields, fields)];
    if (roleIds.length)
        parts.push(orEmpty(roleIds, NO_ROLE, rolesIn));
    if (positionIds.length)
        parts.push(orEmpty(positionIds, NO_POSITION, (ids) => `position_id in (${ids.join(',')})`));
    const st = STATUSES.filter((i) => statuses.includes(i.key)).map((i) => i.filter);
    if (st.length)
        parts.push(anyOf(st));
    return parts.filter(Boolean).join(' and ');
}
export function usersQuery(f, roles, { page = 1, size = PAGE_SIZE } = {}) {
    const filter = usersFilter(f, roles);
    const q = (f.q || '').trim();
    return listQuery({
        filter: filter || undefined, orderBy: 'position,name', top: size, skip: (page - 1) * size,
        extra: { $search: q },
    });
}
const COLUMNS = [
    { key: 'name', label: translateText('pages.employee'), width: 0, minWidth: 150 },
    { key: 'post', label: translateText('pages.position'), width: 190, minWidth: 110 },
    { key: 'login', label: translateText('pages.username'), width: 150, minWidth: 100, mono: true },
    { key: 'roles', label: translateText('pages.roles'), width: 300, minWidth: 135 },
    { key: 'access', label: translateText('pages.access'), width: 111, minWidth: 100 },
    { key: 'seen', label: translateText('pages.last.sign.in'), width: 174, minWidth: 128 },
];
const COLUMNS_DEFAULT = ['name', 'roles', 'access', 'seen'];
const COLUMNS_KEY = 'inside.users.columns';
const SCROLLERS = '.us-list-body, .us-pane-body';
const PANE_MIN = 340;
const PANE_MAX = 720;
let paneW = loadLayout('users.widths', { pane: 390 }).pane;
const state = {
    rows: [],
    positions: [],
    collapsed: new Set(),
    slice: 'all',
    columns: COLUMNS_DEFAULT.slice(),
    colWidths: {},
    roles: [],
    selected: null,
    detail: null,
    q: '',
    roleIds: [],
    positionIds: [],
    statuses: [],
    page: 1,
    size: PAGE_SIZE,
    total: 0,
    counts: {},
    facetsOpen: null,
    loading: true,
    refreshing: false,
    failed: null,
};
const filterOf = () => ({
    fields: state.fields, slice: state.slice, roleIds: state.roleIds, positionIds: state.positionIds, statuses: state.statuses, q: state.q,
});
function isFiltered(f) {
    return !!(hasFields(f.fields) || (f.q || '').trim() || f.slice !== 'all' || f.roleIds.length || f.positionIds.length || f.statuses.length);
}
let rowsSeq = 0;
async function loadRows(scope, render) {
    const seq = ++rowsSeq;
    state.failed = null;
    if (state.loading) {
        render();
    }
    else {
        state.refreshing = true;
        scope.$('.us-list')?.setAttribute('aria-busy', 'true');
    }
    try {
        const body = await apiGet(`/users/admin?${usersQuery(filterOf(), state.roles, state)}`);
        if (seq !== rowsSeq)
            return;
        state.rows = (body && body.items) || [];
        state.total = ((body && body.metadata) || {}).pagination?.total_count ?? state.rows.length;
    }
    catch (err) {
        if (seq !== rowsSeq)
            return;
        state.failed = err;
        state.rows = [];
        state.total = 0;
        reportLoadFailure(translateText('pages.user.list'), err);
    }
    state.loading = false;
    state.refreshing = false;
    render();
}
let countSeq = 0;
async function loadCounts(render) {
    const seq = ++countSeq;
    const counts = {};
    await Promise.all(SLICES.map(async (d) => {
        const filter = d.filter(state.roles);
        if (filter === null)
            return;
        try {
            const body = await apiGet(`/users/admin?${listQuery({ filter: filter || undefined, top: 1 })}`);
            counts[d.key] = ((body && body.metadata) || {}).pagination?.total_count ?? ((body && body.items) || []).length;
        }
        catch { }
    }));
    try {
        const body = await apiGet(`/users/admin?${listQuery({ filter: NO_POSITION, top: 1 })}`);
        counts.noPosition = body?.metadata?.pagination?.total_count ?? 0;
    }
    catch { }
    if (seq !== countSeq)
        return;
    state.counts = counts;
    render();
}
async function loadPositions(render) {
    try {
        const res = await apiGet('/users/positions');
        state.positions = (res && res.items) || [];
    }
    catch (err) {
        state.positions = [];
        reportLoadFailure(translateText('pages.positions.dictionary'), err);
    }
    render();
}
let detailSeq = 0;
async function loadDetail(userId, render) {
    const seq = ++detailSeq;
    try {
        const res = await apiGet(`/users/${encodeURIComponent(userId)}`);
        if (seq !== detailSeq || userId !== state.selected)
            return;
        state.detail = res;
    }
    catch (err) {
        if (seq !== detailSeq || userId !== state.selected)
            return;
        state.detail = null;
        reportLoadFailure(translateText('pages.user.card'), err);
    }
    render();
}
const dash = '—';
function lastLogin(value) {
    if (!value)
        return translateText('pages.never.signed.in.2');
    return fmtDateTime(value);
}
function rolesHTML(user) {
    if (!user.roles.length)
        return `<span class="us-warn">${pageText('pages.no.roles')}</span>`;
    const shown = user.roles.slice().sort((a, b) => Number(isAdminRole(b)) - Number(isAdminRole(a))).slice(0, 2).map(roleChip).join('');
    const rest = user.roles.length - 2;
    return rest > 0 ? `${shown}<i class="us-more">+${rest}</i>` : shown;
}
function avatar(name) {
    const initials = String(name || '').trim().split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word)).slice(0, 2).map(word => word[0]).join('').toUpperCase();
    return `<span class="us-avatar" aria-hidden="true">${esc(initials)}</span>`;
}
const accessChip = d => chipHTML(translateText(d.is_active ? 'pages.accounts.open' : 'pages.accounts.closed'), { tone: d.is_active ? 'teal' : 'rose', dot: true });
function cellHTML(key, user) {
    if (key === 'access')
        return accessChip(user);
    if (key === 'name') {
        if (isPhone())
            return esc(user.name);
        const login = state.columns.includes('login') ? '' : `<small>${esc(user.login)}</small>`;
        return `<span class="us-person">${avatar(user.name)}<span><b>${esc(user.name)}</b>${login}</span></span>`;
    }
    if (key === 'post') {
        return user.position
            ? chipHTML(positionLabel(user.position), { tone: roleTone(user.position), dot: true })
            : `<span class="muted">${dash}</span>`;
    }
    if (key === 'login') {
        return esc(user.login);
    }
    if (key === 'roles')
        return rolesHTML(user);
    return esc(lastLogin(user.last_login_at));
}
const cellTitle = (key, user) => {
    if (key === 'name')
        return user.name;
    if (key === 'post')
        return positionLabel(user.position) || '';
    if (key === 'roles')
        return user.roles.map((r) => dictionaryLabel('Role', r.name)).join(', ') || translateText('pages.no.roles.2');
    return '';
};
function rowHTML(user) {
    const cols = isPhone() ? COLUMNS.filter(c => c.key !== 'access') : activeColumns();
    return `<div class="dtbl-tr us-tr ${state.selected === user.id ? 'on' : ''} ${user.is_active ? '' : 'off'}"
      data-user="${user.id}" role="button" tabindex="0">
    ${cols.map((c) => `<div class="dtbl-td us-td ${c.align === 'right' ? 'right' : ''} ${c.mono ? 'mono' : ''}"
      data-user-cell="${c.key}" data-label="${esc(c.label)}" style="${cellStyle(c, state.colWidths)}" title="${esc(cellTitle(c.key, user))}">${cellHTML(c.key, user)}</div>`).join('')}
  </div>`;
}
const activeColumns = () => orderedColumns(COLUMNS, state.columns).map(c => c.key === 'name' && !state.columns.includes('login') ? { ...c, label: translateText('pages.accounts.person') } : c);
const NO_POST = translateText('pages.no.position.specified');
function groupRows(rows) {
    const groups = new Map();
    rows.forEach((u) => {
        const key = (u.position || '').trim() || NO_POST;
        if (!groups.has(key))
            groups.set(key, []);
        groups.get(key).push(u);
    });
    return [...groups.entries()]
        .sort((a, b) => {
        if (a[0] === NO_POST)
            return 1;
        if (b[0] === NO_POST)
            return -1;
        return a[0].localeCompare(b[0], 'ru');
    })
        .map(([title, list]) => ({
        key: title, title: positionLabel(title),
        list: list.slice().sort((x, y) => x.name.localeCompare(y.name, 'ru')),
    }));
}
function headHTML() {
    const cols = activeColumns();
    return `<div class="dtbl-thead us-thead" data-users-thead>
    ${cols.map((c, i) => `<div class="dtbl-th us-th ${c.align === 'right' ? 'right' : ''}"
      style="${cellStyle(c, state.colWidths)}" ${headAttrs(c)}
      title="${esc(c.label)}; ${pageText('cards.dragReorder')}">
      ${colLabelHTML(c)}
      ${resizeGripHTML(c, i === cols.length - 1)}
    </div>`).join('')}
  </div>`;
}
function listHTML() {
    if (state.loading) {
        const phone = window.matchMedia('(max-width: 767px)').matches;
        return `<div class="us-list-body">${skeletonHTML({
            key: 'users-list', lines: phone, cols: activeColumns().map((c) => cellStyle(c, state.colWidths)),
        })}</div>`;
    }
    if (state.failed) {
        return `<div class="us-empty"><b>${pageText('pages.could.not.load.list')}</b>
      <div class="muted">${pageText('pages.check.your.connection.and.retry.if.the.issue.persists.report.it.to.the.developer')}</div>
      <button class="btn btn-ghost btn-sm" data-reload>${pageText('pages.retry')}</button></div>`;
    }
    const rows = state.rows;
    if (!rows.length) {
        return isFiltered(filterOf())
            ? `<div class="us-empty"><b>${pageText('pages.no.users.found')}</b>
          <div class="muted">${pageText('pages.no.accounts.match.the.selected.filters')}</div>
          <button class="btn btn-ghost btn-sm" data-clear>${pageText('pages.clear.filters.2')}</button></div>`
            : `<div class="us-empty"><b>${pageText('pages.no.user.accounts')}</b>
          <div class="muted">${pageText('pages.detail.users.come.from.the.directory.service.account.creation.here.will.become.ava')}</div></div>`;
    }
    return `${headHTML()}<div class="us-list-body">${groupRows(rows).map((g) => `
    <button class="us-group" data-group="${esc(g.key)}" aria-expanded="${!state.collapsed.has(g.key)}">
      <span aria-hidden="true">⌄</span>${esc(g.title)}<b>${g.list.length}</b>
    </button>
    <div class="us-group-rows" ${state.collapsed.has(g.key) ? 'hidden' : ''}>${g.list.map(rowHTML).join('')}</div>`).join('')}</div>`;
}
function footHTML() {
    if (state.failed || !state.total)
        return '';
    return `<div class="dtbl-foot us-foot">${pagerHTML({ page: state.page, pageSize: state.size, total: state.total, sizes: SIZES })}</div>`;
}
function slicesHTML() {
    const current = state.positionIds.length === 1 && state.positions.find(p => p.id === state.positionIds[0]);
    return `<div class="us-slices"><h2>${pageText('pages.users')}</h2>
    ${SLICES.map((d) => {
        const n = state.counts[d.key] ?? '—';
        const warn = d.key !== 'all' && d.key !== 'admins' && n !== '—' && n;
        return `<button class="us-slice ${state.slice === d.key ? 'active' : ''}"
        data-slice="${esc(d.key)}" title="${esc(d.hint)}">
        ${esc(d.label)}<b class="${n === '—' ? '' : n ? (warn ? 'warn' : '') : 'zero'}">${n}</b>
      </button>`;
    }).join('')}
    ${current ? `<button class="us-slice active" data-clear-position>${esc(positionLabel(current.name))} ×</button>` : ''}
  </div>`;
}
function roleOptions() {
    return [
        { value: EMPTY, label: translateText('pages.accounts.noRoles') },
        ...state.roles.map(r => ({ value: String(r.id), label: dictionaryLabel('Role', r.name) })),
    ];
}
function roleFilterHTML() {
    const ids = state.roleIds;
    const label = ids.length > 1 ? `${translateText('pages.roles')} · ${ids.length}`
        : roleOptions().find(option => option.value === String(ids[0]))?.label || translateText('pages.accounts.allRoles');
    return `<button type="button" class="btn btn-ghost us-role-filter" data-role-filter aria-haspopup="dialog">
    <span>${esc(label)}</span><svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="2" fill="none"/></svg>
  </button>`;
}
function filtersHTML() {
    return `<div class="us-filters">
    <input class="input us-search" data-search data-q value="${esc(state.q)}"
      placeholder="${pageText('pages.name.username.or.position')}">
${isPhone() ? `<button class="btn btn-ghost us-filter-btn" data-users-facets-toggle data-m-filters aria-controls="users-filters"
      aria-expanded="${facetsOpen()}" aria-haspopup="dialog">${pageText('pages.filters')}${selectedCount() ? ` <span class="pill-mini pill-pend">${selectedCount()}</span>` : ''}</button>` : ''}
    ${isPhone() ? '' : roleFilterHTML()}
    <div class="dd" data-cols-dd>
      ${columnsButtonHTML()}
      <div class="dd-menu">${columnsMenuHTML(COLUMNS, state.columns)}</div>
    </div>
  </div>`;
}
const sections = createSectionState('users');
const FACETS_KEY = 'users.facets.open';
function facetsOpen() {
    if (state.facetsOpen === null) {
        state.facetsOpen = isPhone() ? false : loadLayout(FACETS_KEY, { open: false }).open;
    }
    return state.facetsOpen;
}
const selectedCount = () => Object.keys(state.fields || {}).length + state.roleIds.length + state.positionIds.length + state.statuses.length;
function facetsHTML() {
    const reset = isFiltered(filterOf());
    const emptyRow = (attr, list, n) => (n || list.some(isEmptyValue)
        ? emptyOptionHTML({ attr, on: list.some(isEmptyValue), count: n ?? null }) : '');
    const roleBody = state.roles.length ? emptyRow('data-f-role', state.roleIds, state.counts.noRole) + state.roles.map((r) => facetOptionHTML({
        attr: 'data-f-role', value: r.id, label: dictionaryLabel('Role', r.name), on: state.roleIds.includes(r.id),
    })).join('') : `<div class="reg-facet-hint">${pageText('pages.loading')}</div>`;
    const positions = state.positions.filter((p) => (p.user_count ?? 1) > 0 || state.positionIds.includes(p.id)).sort((a, b) => positionLabel(a.name).localeCompare(positionLabel(b.name), 'ru'));
    const posBody = positions.length ? emptyRow('data-f-pos', state.positionIds, state.counts.noPosition) + facetListHTML({
        items: positions, isOn: (p) => state.positionIds.includes(p.id), limit: 8,
        expanded: sections.isExpanded('position'), moreAttr: 'data-f-more', key: 'position',
        row: (p) => facetOptionHTML({ attr: 'data-f-pos', value: p.id, label: positionLabel(p.name),
            on: state.positionIds.includes(p.id), count: p.user_count ?? null }),
    }) : `<div class="reg-facet-hint">${pageText('pages.no.positions.yet')}</div>`;
    const statusBody = STATUSES.map((st) => facetOptionHTML({
        attr: 'data-f-status', value: st.key, label: st.label, on: state.statuses.includes(st.key),
    })).join('');
    return `<div class="reg-facets-head"><b>${pageText('pages.filters')}</b>
      <button class="btn btn-ghost btn-sm" data-clear ${reset ? '' : 'disabled'}>${pageText('pages.clear.filters')}</button></div>
    ${facetSectionHTML({ key: 'role', label: translateText('pages.roles'), open: sections.isOpen('role', state.roleIds.length),
        selected: state.roleIds.length, toggleAttr: 'data-f-sec', body: roleBody })}
    ${facetSectionHTML({ key: 'position', label: translateText('pages.position'), open: sections.isOpen('position', state.positionIds.length),
        selected: state.positionIds.length, toggleAttr: 'data-f-sec', body: posBody })}
    ${facetSectionHTML({ key: 'status', label: translateText('pages.users.access.status'), open: sections.isOpen('status', state.statuses.length),
        selected: state.statuses.length, toggleAttr: 'data-f-sec', body: statusBody })}`;
}
function railHTML() {
    const open = facetsOpen();
    return `${isPhone() ? '' : `<button class="reg-facets-tab" data-users-facets-toggle aria-controls="users-filters"
      aria-expanded="${open}" title="${open ? translateText('pages.hide.filters') : translateText('pages.show.filters')}">
      <span class="reg-facets-tab-arrow ${open ? '' : 'closed'}">◂</span>
      <span class="reg-facets-tab-label">${pageText('pages.filters')}</span>
    </button>`}
    <aside id="users-filters" class="reg-facets-wrap ${open ? '' : 'closed'}" data-users-facets-wrap>
      <div class="reg-facets" ${isPhone() ? `role="dialog" aria-modal="true" aria-label="${esc(translateText('pages.filters'))}"` : ''}>
        <div class="reg-mobile-filter-head"><b>${pageText('pages.filters')}</b>
          <button class="btn btn-ghost" data-users-facets-close>${pageText('pages.done')}</button></div>
        ${facetsHTML()}
      </div>
    </aside>`;
}
function myRoleNames() {
    const canonical = { cod: 'Оператор ЦОД', insp: 'Осмотрщик', appr: 'Оценщик', gov: 'От учреждения', admin: 'Администратор' };
    return new Set(myRoles().map((r) => canonical[r.key]?.toLowerCase()).filter(Boolean));
}
function rolesGroupsHTML(detail) {
    const own = myRoleNames();
    const has = (id) => detail.roles.some((r) => r.id === id);
    const adminOn = state.roles.some((r) => isAdminRole(r) && has(r.id));
    return staffFirst(roleGroups(state.roles)).map((group) => `<div class="us-roles-group">
        <div class="us-pos-cap">${groupCap(group)}</div>
        <div class="us-roles-grid">${group.map((role) => {
        const covered = adminOn && !allowedWithAdmin(role);
        const on = has(role.id) && !covered;
        const mine = own.has(String(role.original_name ?? role.name ?? '').toLowerCase());
        const locked = covered || (!isAdmin() && !mine && !on);
        const why = covered ? translateText('pages.admin.roleCovered')
            : locked ? translateText('pages.you.cannot.assign.a.role.you.do.not.have') : '';
        return `<label class="us-role us-option ${locked ? 'locked' : ''}" ${why ? `title="${esc(why)}"` : ''}>
        <input type="checkbox" data-role-id="${role.id}" ${on ? 'checked' : ''} ${locked ? 'disabled' : ''}>
        ${chipHTML(dictionaryLabel('Role', role.name), { tone: roleTone(role.original_name ?? role.name), dot: true })}
      </label>`;
    }).join('')}</div>
      </div>`).join('');
}
const rolesNoteHTML = (detail) => `<div class="us-note">${detail.roles.some(isAdminRole)
    ? pageText('pages.admin.inspectorHint')
    : pageText('pages.detail.roles.are.combined.users.receive.the.permissions.of.all.assigned.roles.a.po')}</div>`;
function rolesBlockHTML(detail) {
    return `<div class="card t-blue">
    <div class="card-head"><h3>${pageText('pages.roles')}</h3>
      <span class="hint">${pageText('pages.what.the.user.can.do')}</span></div>
    <div class="card-pad us-roles">
      ${rolesGroupsHTML(detail)}
      ${rolesNoteHTML(detail)}
    </div>
  </div>`;
}
function nextActionHTML(d) {
    if (!d.is_active) {
        return `<div class="us-next off">
      <b>${pageText('pages.access.disabled')}</b>
      <span>${pageText('pages.the.user.cannot.sign.in.the.account.is.retained.for.card.history')}</span>
      <button class="btn btn-primary btn-sm" data-toggle-active>${pageText('pages.enable.access')}</button>
    </div>`;
    }
    if (!d.roles.length) {
        return `<div class="us-next warn">
      <b>${pageText('pages.no.roles.the.user.has.signed.in.but.cannot.perform.actions')}</b>
      <span>${pageText('pages.select.roles.below.without.roles.the.user.cannot.perform.any.actions')}</span>
    </div>`;
    }
    if (!d.last_login_at) {
        return `<div class="us-next">
      <b>${pageText('pages.access.is.configured.but.the.user.has.never.signed.in')}</b>
      <span>${pageText('pages.roles.and.access.scope.are.configured.the.user.may.not.know.the.account.is.ready')}</span>
      <button class="btn btn-ghost btn-sm" data-toggle-active>${pageText('pages.disable.access')}</button>
    </div>`;
    }
    return `<div class="us-next ok">
    <b>${pageText('pages.access.configured')}</b>
    <span>${pageText('pages.roles.are.assigned.and.the.user.is.active')}</span>
    <button class="btn btn-ghost btn-sm" data-toggle-active>${pageText('pages.disable.access')}</button>
  </div>`;
}
function detailHTML() {
    if (!state.selected) {
        return `<div class="us-empty pane"><b>${pageText('pages.select.an.employee')}</b>
      <div class="muted">${pageText('pages.detail.user.accounts.are.listed.on.the.left.a.user.card.shows.permissions.and.sign')}</div></div>`;
    }
    const d = state.detail;
    if (!d)
        return `<div class="us-empty pane"><b>${pageText('pages.loading.card')}</b></div>`;
    const close = `<button class="us-close" data-close-pane title="${pageText('pages.close.card')}" aria-label="${pageText('pages.close.card')}">×</button>`;
    if (!isPhone())
        return panelHTML(d, close);
    return `<div class="us-detail">
    <div class="us-head ${d.is_active ? 'open' : 'closed'}">
      <div class="us-head-who">
        <b>${esc(d.name)}</b>
        <i>${esc(positionLabel(d.position) || dash)}</i>
        ${close}
      </div>
      <div class="us-head-facts">
        <span><i>${pageText('pages.username')}</i><b class="mono">${esc(d.login)}</b></span>
        <span><i>${pageText('pages.email')}</i><b>${esc(d.email || dash)}</b></span>
        <label class="us-phone"><i>${pageText('pages.users.phone')}</i><input type="tel" data-phone maxlength="64"
          value="${esc(d.phone || '')}" placeholder="${dash}" autocomplete="off"></label>
        <span><i>${pageText('pages.last.sign.in')}</i><b>${esc(lastLogin(d.last_login_at))}</b></span>
        <span><i>${pageText('pages.access')}</i><b>${d.is_active
        ? `<span class="us-ok">${pageText('pages.enabled')}</span>`
        : `<span class="us-warn">${pageText('pages.disabled')}</span>`}</b></span>
      </div>
    </div>
    ${nextActionHTML(d)}
    ${rolesBlockHTML(d)}
  </div>`;
}
const panelSecs = secCards('users.panel');
function accountFactsHTML(d) {
    return `<div class="us-head-facts us-facts-2">
        <span><i>${pageText('pages.username')}</i><b class="mono">${esc(d.login)}</b></span>
        <span><i>${pageText('pages.email')}</i><b>${esc(d.email || dash)}</b></span>
        <label class="us-phone"><i>${pageText('pages.users.phone')}</i><input type="tel" data-phone maxlength="64"
          value="${esc(d.phone || '')}" placeholder="${dash}" autocomplete="off"></label>
        <span><i>${pageText('pages.last.sign.in')}</i><b>${esc(lastLogin(d.last_login_at))}</b></span>
      </div>`;
}
const accessBtnHTML = (d) => (d.is_active
    ? `<button class="btn btn-ghost btn-sm" data-toggle-active>${pageText('pages.disable.access')}</button>`
    : `<button class="btn btn-primary btn-sm" data-toggle-active>${pageText('pages.enable.access')}</button>`);
function panelHTML(d, close) {
    const { section } = panelSecs;
    const ids = adminOnlyIds(state.roles, d.roles.map(r => r.id));
    const count = state.roles.filter(r => ids.includes(r.id)).length;
    const note = d.roles.some(isAdminRole) ? rolesNoteHTML(d) : '';
    const access = `<div class="us-access-line">${accessChip(d)}${accessBtnHTML(d)}</div>`;
    return `<div class="us-detail us-detail-sec">
    <div class="us-profile">
      ${avatar(d.name)}
      <div class="us-head-who">
        <b>${esc(d.name)}</b>
        <i>${esc(positionLabel(d.position) || dash)}</i>
        ${close}
      </div>
    </div>
    <div class="us-pane-body">
      ${section('roles', 1, 'blue', translateText('pages.accounts.roleTitle'), `${count} ${translateText('pages.accounts.outOf')} ${state.roles.length}`, `<div class="us-roles">${rolesGroupsHTML(d)}${note}</div>`)}
      ${section('acc', 2, 'teal', translateText('common.account'), translateText(d.is_active ? 'pages.users.access.open' : 'pages.access.disabled'), accountFactsHTML(d) + access)}
    </div>
  </div>`;
}
function screenHTML() {
    return `<div class="us-screen"${state.selected ? ' data-selected="1"' : ''}>

      ${slicesHTML()}
      <div class="us-body" style="--us-pane:${paneW}px">
        <div class="reg-main us-main">
          ${railHTML()}
          <section class="reg-body us-col" data-cols-box style="${columnVarsStyle(activeColumns(), state.colWidths)}">
            <!-- Поиск стоит НАД рамкой списка, как поиск над плитой
                 реестра: внутри рамки выпадающее меню столбцов обрезалось скруглением -->
            ${filtersHTML()}
            <div class="us-list ${state.columns.join() === COLUMNS_DEFAULT.join() ? 'us-standard' : ''}"${state.refreshing ? ' aria-busy="true"' : ''}>${listHTML()}</div>
            ${footHTML()}
          </section>
        </div>
        <div class="us-split" data-pane-split title="${pageText('pages.drag.to.resize')}"></div>
        <div class="us-pane">${detailHTML()}</div>
      </div>
  </div>`;
}
export function mountUsers(host, tab = 'users') {
    const scope = host.scope;
    const onPositions = tab === 'positions';
    setActiveNav(onPositions ? 'positions' : 'users');
    setCrumbs([{ label: translateText('pages.home'), to: MENU_HREF },
        { label: onPositions ? translateText('pages.positions') : translateText('pages.users'), current: true }]);
    if (onPositions)
        return mountPositions(scope);
    let destroyed = false;
    let queue;
    const queryPosition = () => Number(new URLSearchParams(location.hash.split('?')[1]).get('position'));
    const setPosition = id => {
        Object.assign(state, { positionIds: id ? [id] : [], slice: 'all', page: 1, fields: {}, statuses: [], roleIds: [], q: '' });
        state.collapsed.clear();
    };
    if (queryPosition() > 0 || state.linked)
        setPosition(queryPosition());
    state.linked = queryPosition() > 0;
    state.facetsOpen = null;
    let bindColumns = () => { };
    let phoneListTop = 0;
    let paintedPhone = null;
    let observedList;
    const fitList = () => {
        const box = scope.$('[data-cols-box]');
        if (box && !isPhone()) {
            const list = scope.$('.us-list');
            const border = list.offsetWidth - list.clientWidth;
            applyFit(box, activeColumns(), state.colWidths, border);
            box.style.setProperty('--us-border', border + 'px');
        }
    };
    const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fitList) : null;
    const paintData = (keepPane) => {
        const phone = isPhone();
        const same = paintedPhone === phone;
        paintedPhone = phone;
        if (!same)
            return false;
        const screen = scope.$('.us-screen');
        const facets = scope.$('[data-users-facets-wrap] .reg-facets');
        const list = scope.$('.us-list');
        const box = scope.$('[data-cols-box]');
        if (!screen || !facets || !list || !box)
            return false;
        const swap = (el, html) => { if (el)
            el.outerHTML = html; };
        screen.toggleAttribute('data-selected', !!state.selected);
        if (state.selected)
            screen.dataset.selected = '1';
        swap(scope.$('.us-slices'), slicesHTML());
        swap(scope.$('[data-role-filter]'), roleFilterHTML());
        box.setAttribute('style', columnVarsStyle(activeColumns(), state.colWidths));
        list.classList.toggle('us-standard', state.columns.join() === COLUMNS_DEFAULT.join());
        list.innerHTML = listHTML();
        list.toggleAttribute('aria-busy', state.refreshing);
        if (state.refreshing)
            list.setAttribute('aria-busy', 'true');
        scope.$('.us-foot')?.remove();
        list.insertAdjacentHTML('afterend', footHTML());
        const pane = scope.$('.us-pane');
        if (pane && !keepPane && !queue?.busy)
            pane.innerHTML = detailHTML();
        const menu = scope.$('[data-cols-dd] .dd-menu');
        if (menu)
            menu.innerHTML = columnsMenuHTML(COLUMNS, state.columns);
        const facetsBtn = scope.$('.us-filter-btn');
        if (facetsBtn)
            facetsBtn.outerHTML = filtersHTML().match(/<button class="btn btn-ghost us-filter-btn"[\s\S]*?<\/button>/)[0];
        [...facets.children].forEach((el) => { if (!el.matches('.reg-mobile-filter-head'))
            el.remove(); });
        facets.insertAdjacentHTML('beforeend', facetsHTML());
        return true;
    };
    const render = (keepPane = false) => {
        if (destroyed)
            return;
        const focused = captureFocus(scope.root);
        const scrolled = [...scope.$$(SCROLLERS)].map((el) => [el.className, el.scrollTop]);
        const pageY = typeof window !== 'undefined' ? window.scrollY : 0;
        if (!paintData(keepPane === true))
            scope.setHTML(screenHTML());
        const rail = scope.$('[data-users-facets-wrap] .reg-facets');
        if (rail) {
            const options = (rows, label) => [{ value: EMPTY, label: translateText('pages.pe.none') }, ...rows.map(r => ({ value: String(r.id), label: label(r.name) }))];
            bindTableFilters(scope.root, {
                id: 'users', rail, cols: COLUMNS,
                defs: { ...userFields, access: { kind: 'list', options: STATUSES.map(s => ({ value: s.key, label: s.label })) }, post: { kind: 'list', options: options(state.positions, positionLabel) },
                    roles: { kind: 'list', options: roleOptions() } },
                values: { ...state.fields, access: state.statuses.length ? state.statuses : null, post: state.positionIds.length ? state.positionIds.map(String) : null, roles: state.roleIds.length ? state.roleIds.map(String) : null },
                groups: [[translateText('cards.employee'), 'name login', 'who'], [translateText('pages.ft.g.rights'), 'role position', 'tune'], [translateText('pages.ft.g.access'), 'seen status', 'cal']],
                load: (key, signal) => filterRows('/users/admin', usersFilter({ ...filterOf(), fields: withoutField(state.fields, key) }, state.roles), signal, state.q),
                change: (_, key, value) => {
                    if (!key) {
                        setPosition(0);
                        scope.$('[data-q]').value = '';
                    }
                    else if (key === 'access')
                        state.statuses = value || [];
                    else if (key === 'post' || key === 'roles')
                        state[key === 'post' ? 'positionIds' : 'roleIds'] = (value || []).map(v => isEmptyValue(v) ? EMPTY : Number(v));
                    else
                        state.fields = withoutField(state.fields, key, value);
                    refilter();
                },
            });
        }
        scrolled.forEach(([cls, top]) => {
            if (!top)
                return;
            const el = [...scope.$$(SCROLLERS)].find((n) => n.className === cls);
            if (el)
                el.scrollTop = top;
        });
        if (pageY && typeof window !== 'undefined' && window.scrollY !== pageY)
            window.scrollTo(0, pageY);
        restoreFocus(focused, scope.root, { keepValue: !!focused?.el.matches('[data-phone]') });
        bindColumns();
        const pane = scope.$('.us-detail-sec');
        if (pane)
            panelSecs.bind(pane);
    };
    const saved = loadColumns(COLUMNS_KEY, COLUMNS, COLUMNS_DEFAULT);
    state.columns = saved.order;
    state.colWidths = saved.widths;
    render();
    loadPositions(render);
    loadRoles().then(roles => {
        if (!destroyed)
            state.roles = roles;
    }).catch(err => {
        if (destroyed)
            return;
        state.roles = [];
        reportLoadFailure(translateText('pages.roles.and.regions.dictionaries'), err);
    }).then(() => {
        if (destroyed)
            return;
        render();
        loadRows(scope, render);
        loadCounts(render);
    });
    const refilter = () => {
        state.page = 1;
        state.collapsed.clear();
        if (state.linked && (state.positionIds.length !== 1 || state.positionIds[0] !== queryPosition())) {
            state.linked = false;
            history.replaceState(history.state, '', USERS_HREF);
        }
        const list = scope.$('.us-list-body');
        if (list)
            list.scrollTop = 0;
        loadRows(scope, render);
    };
    let searchTimer = null;
    const applyOrder = (order) => {
        state.columns = normalizeOrder(COLUMNS, order, COLUMNS_DEFAULT);
        saveColumns(COLUMNS_KEY, COLUMNS, state.columns, state.colWidths);
        render();
    };
    bindColumns = () => {
        bindColumnsMenu(scope, {
            defs: COLUMNS,
            order: state.columns,
            onOrder: applyOrder,
            onReset() {
                state.columns = COLUMNS_DEFAULT.slice();
                state.colWidths = {};
                clearColumns(COLUMNS_KEY);
                render();
            },
        });
        bindColumnReorder(scope, {
            headSel: '[data-users-thead]', order: state.columns, onCommit: applyOrder,
        });
        bindColumnResize(scope, {
            rootSel: '[data-cols-box]',
            cols: activeColumns(),
            widths: state.colWidths,
            onCommit(patch) {
                Object.assign(state.colWidths, patch);
                saveColumns(COLUMNS_KEY, COLUMNS, state.columns, state.colWidths);
            },
        });
        const split = scope.$('[data-pane-split]');
        if (split)
            split.onpointerdown = (e) => {
                e.preventDefault();
                const body = scope.$('.us-body');
                const list = scope.$('.us-list');
                if (!body || !list)
                    return;
                const x0 = e.clientX;
                const w0 = paneW;
                const room = list.getBoundingClientRect().width - 420;
                split.setPointerCapture(e.pointerId);
                split.classList.add('active');
                body.classList.add('col-resizing');
                let frame = 0;
                const paint = () => { frame = 0; body.style.setProperty('--us-pane', paneW + 'px'); };
                const move = (ev) => {
                    paneW = Math.max(PANE_MIN, Math.min(PANE_MAX, w0 - Math.round(ev.clientX - x0), w0 + room));
                    if (!frame)
                        frame = requestAnimationFrame(paint);
                };
                let done = false;
                const up = () => {
                    if (done)
                        return;
                    done = true;
                    if (frame)
                        cancelAnimationFrame(frame);
                    paint();
                    saveLayout('users.widths', { pane: paneW });
                    if (split.hasPointerCapture?.(e.pointerId))
                        split.releasePointerCapture(e.pointerId);
                    ['pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => split.removeEventListener(type, type === 'pointermove' ? move : up));
                    split.classList.remove('active');
                    body.classList.remove('col-resizing');
                };
                split.addEventListener('pointermove', move);
                ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((type) => split.addEventListener(type, up));
            };
        const list = scope.$('.us-list');
        if (list && observedList !== list) {
            resize?.disconnect();
            observedList = list;
            resize?.observe(list);
        }
        fitList();
        scope.$$('[data-dd-toggle]').forEach((b) => b.onclick = (e) => {
            e.stopPropagation();
            const dd = b.closest('.dd');
            const wasOpen = dd.classList.contains('open');
            scope.$$('.dd.open').forEach((d) => d.classList.remove('open'));
            if (!wasOpen)
                dd.classList.add('open');
        });
    };
    bindColumns();
    scope.on('input', '[data-q]', (e) => {
        state.q = e.target.value;
        clearTimeout(searchTimer);
        searchTimer = setTimeout(refilter, 250);
    });
    const toggleIn = (list, value) => (list.includes(value) ? list.filter((i) => i !== value) : [...list, value]);
    scope.on('click', '[data-role-filter]', (e, btn) => {
        e.stopPropagation();
        showFilter(btn, { kind: 'list', title: translateText('pages.roles'), options: roleOptions() }, state.roleIds.map(String), values => {
            state.roleIds = (values || []).map(v => isEmptyValue(v) ? EMPTY : Number(v));
            refilter();
        });
    });
    scope.on('change', '[data-f-role]', (e) => {
        state.roleIds = toggleIn(state.roleIds, isEmptyValue(e.target.dataset.fRole) ? EMPTY : Number(e.target.dataset.fRole));
        refilter();
    });
    scope.on('change', '[data-f-pos]', (e) => {
        state.positionIds = toggleIn(state.positionIds, isEmptyValue(e.target.dataset.fPos) ? EMPTY : Number(e.target.dataset.fPos));
        refilter();
    });
    scope.on('change', '[data-f-status]', (e) => {
        state.statuses = toggleIn(state.statuses, e.target.dataset.fStatus);
        refilter();
    });
    scope.on('click', '[data-f-sec]', (e, b) => {
        sections.toggle(b.dataset.fSec, !toggleFacet(b));
    });
    scope.on('click', '[data-f-more]', (e) => {
        sections.toggleExpanded(e.target.closest('[data-f-more]').dataset.fMore);
        render();
    });
    const setFacetsOpen = (open) => {
        state.facetsOpen = open;
        if (!isPhone())
            saveLayout(FACETS_KEY, { open });
        const wrap = scope.$('[data-users-facets-wrap]');
        if (wrap)
            wrap.classList.toggle('closed', !open);
        scope.$$('[data-users-facets-toggle]').forEach((tab) => {
            tab.setAttribute('aria-expanded', String(open));
            if (!tab.classList.contains('reg-facets-tab'))
                return;
            tab.title = open ? translateText('pages.hide.filters') : translateText('pages.show.filters');
            tab.querySelector('.reg-facets-tab-arrow')?.classList.toggle('closed', !open);
        });
    };
    scope.on('click', '[data-users-facets-toggle]', () => setFacetsOpen(!facetsOpen()));
    scope.on('click', '[data-users-facets-close]', () => setFacetsOpen(false));
    scope.on('click', '[data-users-facets-wrap]', (e) => {
        if (e.target.matches('[data-users-facets-wrap]') && isPhone())
            setFacetsOpen(false);
    });
    scope.on('click', '[data-page-to]', (e) => {
        state.page = Math.max(1, Number(e.target.closest('[data-page-to]').dataset.pageTo));
        loadRows(scope, render);
    });
    scope.on('change', '[data-page-size]', (e) => {
        state.size = Number(e.target.value);
        refilter();
    });
    scope.on('click', '[data-slice]', (e) => {
        state.slice = e.target.closest('[data-slice]').dataset.slice;
        refilter();
    });
    scope.on('click', '[data-group]', (e, btn) => {
        const key = btn.dataset.group;
        if (state.collapsed.has(key))
            state.collapsed.delete(key);
        else
            state.collapsed.add(key);
        btn.setAttribute('aria-expanded', String(!state.collapsed.has(key)));
        btn.nextElementSibling.hidden = state.collapsed.has(key);
    });
    scope.on('click', '[data-clear-position]', () => {
        state.positionIds = [];
        refilter();
    });
    scope.on('click', '[data-clear]', () => {
        scope.$('[data-q]').value = '';
        state.q = '';
        state.roleIds = [];
        state.positionIds = [];
        state.fields = {};
        state.statuses = [];
        state.slice = 'all';
        refilter();
    });
    scope.on('click', '[data-reload]', () => loadRows(scope, render));
    const paintPane = () => {
        const screen = scope.$('.us-screen');
        const pane = scope.$('.us-pane');
        if (!screen || !pane) {
            render();
            return;
        }
        screen.toggleAttribute('data-selected', !!state.selected);
        scope.$$('.us-tr').forEach((row) => row.classList.toggle('on', Number(row.dataset.user) === state.selected));
        const before = pane.querySelector('.us-pane-body')?.scrollTop || 0;
        pane.innerHTML = detailHTML();
        panelSecs.bind(pane);
        const body = pane.querySelector('.us-pane-body');
        if (body)
            body.scrollTop = before;
    };
    const phoneShell = () => !!scope.root.closest('.mshell');
    const showPane = () => (phoneShell() ? render() : paintPane());
    const savingAccess = () => {
        if (!queue?.busy)
            return false;
        toast(translateText('pages.saving'));
        return true;
    };
    scope.on('click', '[data-close-pane]', () => {
        if (savingAccess())
            return;
        state.selected = null;
        state.detail = null;
        showPane();
        if (phoneShell())
            window.scrollTo(0, phoneListTop);
    });
    scope.on('keydown', '[data-user]', (e, row) => {
        if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            row.click();
        }
    });
    scope.on('click', '[data-user]', (e) => {
        if (savingAccess())
            return;
        const id = Number(e.target.closest('[data-user]').dataset.user);
        if (state.selected === id) {
            state.selected = null;
            state.detail = null;
            showPane();
            return;
        }
        if (phoneShell())
            phoneListTop = window.scrollY;
        state.selected = id;
        state.detail = null;
        showPane();
        if (phoneShell())
            window.scrollTo(0, 0);
        loadDetail(id, () => { if (state.selected === id)
            showPane(); });
    });
    function saveChange(key, apply) {
        if (destroyed || !state.detail || state.detail.id !== state.selected)
            return;
        if (!queue?.busy) {
            let changed = false;
            const roles = state.roles;
            queue = accessQueue(state.detail, async (before, next) => {
                const phoneChanged = (next.phone || '').trim() !== (before.phone || '');
                if (!phoneChanged && before.is_active === next.is_active && sameIds(before.roles, next.roles))
                    return before;
                const body = { role_ids: next.roles.map(r => r.id), is_active: !!next.is_active };
                if (phoneChanged)
                    body.phone = next.phone.trim();
                const res = await apiPut(`/users/${next.id}/access`, body);
                if (next.id === session.state.userId)
                    await refreshAccess().catch(() => false);
                changed = true;
                return res?.id === next.id ? { ...next, ...res } : next;
            }, (saved, view, pending, confirmed) => {
                if (destroyed || state.selected !== saved.id)
                    return;
                state.detail = saved;
                if (pending.length) {
                    const admin = view.roles.some(isAdminRole);
                    for (const input of scope.$$('[data-role-id]')) {
                        const role = roles.find(r => r.id === Number(input.dataset.roleId));
                        if (!role)
                            continue;
                        const covered = admin && !allowedWithAdmin(role);
                        input.checked = !covered && view.roles.some(r => r.id === role.id);
                        if (isAdmin()) {
                            input.disabled = covered;
                            input.closest('.us-option')?.classList.toggle('locked', covered);
                        }
                        saving(input, pending.includes(role.id));
                        if (confirmed === role.id && !pending.includes(role.id))
                            savedRole(input);
                    }
                    saving(scope.$('[data-phone]'), pending.includes('phone'));
                    const access = scope.$('[data-toggle-active]');
                    if (access) {
                        access.disabled = pending.includes('access');
                        saving(access, access.disabled);
                    }
                    return;
                }
                state.rows = state.rows.map(row => row.id === saved.id ? { ...row, ...saved } : row);
                render();
                if (typeof confirmed === 'number')
                    savedRole(scope.$(`[data-role-id="${confirmed}"]`));
                if (changed) {
                    const refreshList = () => render(true);
                    loadCounts(refreshList);
                    if (isFiltered(filterOf()))
                        loadRows(scope, refreshList);
                }
            }, err => {
                if (!destroyed)
                    showFailure(err, { title: translateText('pages.access.unchanged') });
            });
        }
        return queue.push(key, apply);
    }
    scope.on('change', '[data-role-id]', async ({ target }) => {
        const d = state.detail;
        const roles = state.roles;
        const role = roles.find(r => r.id === Number(target.dataset.roleId));
        if (!d || !role || target.disabled)
            return;
        const checked = target.checked;
        if (checked && isAdminRole(role) && !await approveRole(target, d.name))
            return;
        if (destroyed || state.selected !== d.id)
            return;
        return saveChange(role.id, current => {
            const next = toggleRole(current.roles, role, checked);
            const keep = adminOnlyIds(roles, next.map(r => r.id));
            return { ...current, roles: next.filter(r => keep.includes(r.id) || !roles.some(v => v.id === r.id)) };
        });
    });
    scope.on('keydown', '[data-phone]', e => {
        if (e.key === 'Enter')
            e.target.blur();
    });
    scope.on('change', '[data-phone]', ({ target }) => {
        const phone = target.value.trim();
        return saveChange('phone', current => ({ ...current, phone }));
    });
    scope.on('click', '[data-toggle-active]', async () => {
        const d = state.detail;
        if (!d)
            return;
        if (d.is_active) {
            const ok = await confirmDialog({
                title: translateText('pages.disable.access.2'),
                text: `${d.name}. ${translateText('pages.accounts.disable')}`,
                okLabel: translateText('pages.disable.access'), danger: true,
            });
            if (!ok || destroyed || state.selected !== d.id)
                return;
        }
        return saveChange('access', current => ({ ...current, is_active: !d.is_active }));
    });
    function openSelf() {
        if (!session.state.userId ||
            new URLSearchParams(location.hash.split('?')[1]).get('me') !== '1')
            return;
        if (savingAccess())
            return;
        const id = session.state.userId;
        state.selected = id;
        state.detail = null;
        showPane();
        loadDetail(id, () => { if (state.selected === id)
            showPane(); });
    }
    openSelf();
    return {
        onRoute() {
            if (queryPosition() || state.linked) {
                setPosition(queryPosition());
                state.linked = queryPosition() > 0;
                scope.$('[data-q]').value = '';
                refilter();
            }
            openSelf();
        },
        destroy() {
            destroyed = true;
            resize?.disconnect();
            rowsSeq++;
            detailSeq++;
            countSeq++;
            clearTimeout(searchTimer);
            state.selected = null;
            state.detail = null;
        },
    };
}
