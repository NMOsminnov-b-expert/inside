import { __css } from '../../env.js';
import { accessQueue, toggleRole, saving, savedRole, approveRole } from './autosave.js';
import { apiGet, apiPut } from '../../kernel/api.js';
import { esc } from '../../kernel/dom.js';
import { positionLabel } from '../../kernel/positionLabels.js';
import { chipHTML } from '../../kernel/chip.js';
import { plural } from '../../kernel/fmt.js';
import { showFailure, reportLoadFailure } from '../../kernel/failure.js';
import { USERS_HREF } from '../../kernel/router.js';
import { pageText, t } from '../../localization/index.js';
import { roleKey, roleGroups, staffFirst, roleChip, groupCap, loadRoles, sameIds, isAdminRole } from './roles.js';
await __css(new URL('./positions.css', import.meta.url).href);
const groups = [
    ['all', 'pages.all', () => true],
    ['empty', 'pages.accounts.noRoles', p => !p.roles.length],
    ['undefined', 'pages.accounts.unmapped', p => p.roles.some(r => roleKey(r) === 'не определена')],
    ['multiple', 'pages.accounts.several', p => p.roles.length > 1],
];
const team = '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M13 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0M17 4a4 4 0 0 1 0 7m1 4q4 1 4 6"/></svg>';
const arrow = '<svg class="us-job-arrow" aria-hidden="true" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>';
const badges = roles => roles.map(roleChip).join('') || chipHTML(t('pages.accounts.noRoles'), { tone: 'amber', dot: true });
function rowHTML(p, index, sets) {
    const count = p.user_count ?? 0;
    const people = plural(count, t('pages.person'), t('pages.people'), t('pages.person'));
    return `<section class="us-job-unit ${p.roles.length ? '' : 'none'}" data-position="${p.id}">
    <button class="us-job-summary" data-pos-expand aria-expanded="false" aria-controls="us-job-${p.id}">
      <span class="us-job-index">${String(index + 1).padStart(2, '0')}</span>
      <strong>${esc(positionLabel(p.name))}</strong>
      <span class="us-job-people">${team} ${count} ${esc(people)}</span>
      <span class="us-job-chips">${badges(p.roles)}</span>${arrow}
    </button>
    <div class="us-job-fold" id="us-job-${p.id}" inert><div>
      <div class="us-job-groups">${sets.map(set => `<div class="us-job-set">
        <div class="us-pos-cap">${groupCap(set)}</div>
        <div class="us-job-options">${set.map(r => `<label class="us-option"><input type="checkbox"
          data-pos-role="${p.id}" value="${r.id}" ${p.roles.some(item => item.id === r.id) ? 'checked' : ''}>
          ${roleChip(r)}</label>`).join('')}</div>
      </div>`).join('')}</div>
      <div class="us-job-footer">
        <a href="${USERS_HREF}?position=${p.id}" data-staff>${team}${pageText('pages.accounts.staff')}${arrow}</a>
        <small>${pageText('pages.accounts.unchanged')}</small>
      </div>
    </div></div>
  </section>`;
}
export function mountPositions(scope) {
    let positions = [], roles = [], open = null, slice = 'all', disposed = false;
    const positionOf = row => positions.find(p => p.id === Number(row.dataset.position));
    const filter = () => {
        const term = scope.$('[data-pos-search]').value.trim().toLocaleLowerCase();
        const matches = groups.find(([key]) => key === slice)[2];
        let shown = 0;
        for (const row of scope.$$('[data-position]')) {
            const p = positionOf(row);
            row.hidden = !matches(p) || !positionLabel(p.name).toLocaleLowerCase().includes(term);
            if (!row.hidden)
                shown++;
        }
        scope.$('.us-job-empty').hidden = !!shown;
        for (const btn of scope.$$('[data-pos-slice]')) {
            const selected = btn.dataset.posSlice === slice;
            btn.classList.toggle('active', selected);
            btn.setAttribute('aria-pressed', String(selected));
        }
    };
    function counts() {
        for (const [key, , test] of groups) {
            scope.$(`[data-pos-slice="${key}"] b`).textContent = positions.filter(test).length;
        }
    }
    function toggle(row, on) {
        row.classList.toggle('expanded', on);
        row.querySelector('[data-pos-expand]').setAttribute('aria-expanded', String(on));
        row.querySelector('.us-job-fold').inert = !on;
        open = on ? row : null;
    }
    const queues = new Map();
    function roleChanges(row, p) {
        if (!queues.has(p.id)) {
            queues.set(p.id, accessQueue(p, async (before, next) => {
                if (sameIds(before.roles, next.roles))
                    return before;
                await apiPut(`/users/positions/${p.id}/roles`, { role_ids: next.roles.map(r => r.id) });
                return next;
            }, (saved, view, pending, confirmed) => {
                if (disposed)
                    return;
                p.roles = saved.roles;
                row.querySelectorAll('[data-pos-role]').forEach(input => {
                    const id = Number(input.value);
                    input.checked = view.roles.some(r => r.id === id);
                    saving(input, pending.includes(id));
                    if (confirmed === id && !pending.includes(id))
                        savedRole(input);
                });
                row.querySelector('.us-job-chips').innerHTML = badges(view.roles);
                row.classList.toggle('none', !view.roles.length);
                if (!pending.length) {
                    counts();
                    filter();
                    if (row.hidden && row === open)
                        toggle(row, false);
                }
            }, err => {
                if (!disposed)
                    showFailure(err, { title: t('pages.position.roles.not.saved') });
            }));
        }
        return queues.get(p.id);
    }
    scope.on('click', '[data-pos-expand]', (e, btn) => {
        const row = btn.closest('[data-position]');
        const show = row !== open;
        if (open)
            toggle(open, false);
        if (show)
            toggle(row, true);
    });
    scope.on('click', '[data-pos-slice]', (e, btn) => {
        slice = btn.dataset.posSlice;
        filter();
        scope.$('.us-job-list').scrollTop = 0;
    });
    scope.on('input', '[data-pos-search]', filter);
    scope.on('change', '[data-pos-role]', async ({ target }) => {
        const row = target.closest('[data-position]');
        const p = positionOf(row);
        const role = roles.find(r => r.id === Number(target.value));
        if (!p || !role || target.disabled)
            return;
        const checked = target.checked;
        if (checked && isAdminRole(role) && !await approveRole(target, positionLabel(p.name), true))
            return;
        if (disposed)
            return;
        return roleChanges(row, p).push(role.id, current => ({
            ...current, roles: toggleRole(current.roles, role, checked),
        }));
    });
    scope.setHTML(`<div class="us-screen"><div class="us-empty">${pageText('pages.loading.records')}</div></div>`);
    Promise.all([apiGet('/users/positions'), loadRoles()]).then(([res, list]) => {
        if (disposed)
            return;
        positions = res.items || [];
        roles = list;
        const sets = staffFirst(roleGroups(roles));
        scope.setHTML(`<div class="us-screen us-job-screen">
      <div class="us-job-toolbar">
        <h2>${pageText('pages.positions')}</h2>
        <input class="input" data-search data-pos-search placeholder="${pageText('pages.accounts.positionSearch')}">
        <div class="us-slices">${groups.map(([key, label]) => `<button class="us-slice" data-pos-slice="${key}">${pageText(label)} <b></b></button>`).join('')}</div>
        <span title="${pageText('pages.detail.positions.come.from.the.directory.service.and.appear.automatically.when.a.p')}">${pageText('pages.accounts.registration')}</span>
      </div>
      <div class="us-job-list">${positions.map((p, i) => rowHTML(p, i, sets)).join('')}
        <div class="us-empty us-job-empty" hidden>${pageText(positions.length ? 'pages.accounts.noPositions' : 'pages.no.positions.yet')}</div>
      </div></div>`);
        counts();
        filter();
    }).catch(err => {
        if (disposed)
            return;
        scope.setHTML(`<div class="us-empty">${pageText('pages.positions.dictionary')}</div>`);
        reportLoadFailure(t('pages.positions.dictionary'), err);
    });
    return { destroy() { disposed = true; } };
}
