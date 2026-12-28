import { t, getFormatLocale, loadParts } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { go, MENU_HREF, INBOX_HREF, INSPECTIONS_HREF } from '../../kernel/router.js';
import { setActiveNav } from '../../shell/shellStore.js';
import { hasRole, ROLE_BITS } from '../../kernel/session.js';
import { workCounts, refreshWorkCounts } from '../../kernel/workCounts.js';
import { inboxStore, refreshInboxCount } from '../../kernel/inbox.js';
import { sliceDefs, filterForSlice, STATUS } from '../ocMenu/slices.js';
import { motionCalm } from '../../kernel/motion.js';
import { apiGet, listQuery } from '../../kernel/api.js';
import { adapt, odataFilter } from '../ocMenu/source.js';
import { build } from '../../kernel/router.js';
import { openMap } from '../../kernel/phoneFlow.js';
import { session } from '../../kernel/session.js';
import { tripRowHTML, tripFacts, groupHeadHTML, glueAddress, docsLabel, CHEV } from '../../kernel/phoneKit.js';
import { registryHref, statusHref } from '../../shell/phoneNav.js';
import { createScope } from '../../kernel/scope.js';
import { inspections, probeInspections, visitsOn } from '../../kernel/phoneInspections.js';
import { isInspectorOnly } from '../../kernel/session.js';
import { inspectionProbe, inspectionsOn, probeInspections as probeInspectionTab } from '../../kernel/inspection/probe.js';
const ICON = {
    bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M9 21h6',
    note: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z M7 8h10 M7 12h6',
    alert: 'M12 3 2 20h20L12 3z M12 10v4 M12 17h.01',
    eye: 'M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
    check: 'M20 6 9 17l-5-5',
    stack: 'M12 3 2 8l10 5 10-5-10-5z M2 13l10 5 10-5',
    scale: 'M12 3v18 M5 7h14 M5 7l-3 7a3 3 0 0 0 6 0L5 7z M19 7l-3 7a3 3 0 0 0 6 0l-3-7z',
    clock: 'M12 7v5l3 2 M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    scan: 'M4 8V5a1 1 0 0 1 1-1h3 M16 4h3a1 1 0 0 1 1 1v3 M20 16v3a1 1 0 0 1-1 1h-3 M8 20H5a1 1 0 0 1-1-1v-3 M8 12h8',
    user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
    pause: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M10 9v6 M14 9v6',
};
const svg = (d) => `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const sliceHref = (def) => registryHref(filterForSlice(def, ''), def.key);
const OP_QUEUE = [
    { key: 'q-filling', icon: 'stack', label: 'mobile.today.opFilling', status: [STATUS.filling] },
    { key: 'q-ml', icon: 'scan', label: 'mobile.today.opMlChecked', status: [STATUS.mlCheck] },
    { key: 'q-oi', icon: 'eye', label: 'mobile.today.opOiCheck', status: [STATUS.oiOnCheck] },
    { key: 'q-oi-ok', icon: 'check', label: 'mobile.today.opOiCertified', status: [STATUS.oiCertified] },
];
export function workGroups() {
    const admin = hasRole(ROLE_BITS.admin);
    const cod = admin || hasRole(ROLE_BITS.cod);
    const insp = admin || hasRole(ROLE_BITS.insp);
    const appr = admin || hasRole(ROLE_BITS.appr);
    const review = appr || hasRole(ROLE_BITS.reviewer);
    const op = !admin && hasRole(ROLE_BITS.op);
    const defs = Object.fromEntries(sliceDefs().map((d) => [d.key, d]));
    const c = workCounts.state;
    const SHORT = { notes: 'mobile.today.notesOpen', ml: 'mobile.today.mlPending', 'no-insp': 'mobile.today.roleInsp', 'no-cod': 'mobile.today.roleCod', 'no-appr': 'mobile.today.roleAppr' };
    const slice = (key, icon, show = true) => show && defs[key] ? {
        key, icon, label: SHORT[key] ? t(SHORT[key]) : defs[key].label, href: sliceHref(defs[key]),
        n: () => (c.ready ? Number(c.slices[defs[key].serverKey]) || 0 : null),
    } : null;
    const status = (id, icon, label, show) => show ? {
        key: 's' + id, icon, label, href: statusHref(id), n: () => (c.ready ? Number(c.status[id]) || 0 : null),
    } : null;
    return [
        { key: 'urgent', tone: 'danger', label: t('mobile.work.urgent'), rows: [
                { key: 'inbox', icon: ICON.bell, label: t('mobile.work.inbox'), href: INBOX_HREF, n: () => inboxStore.state.unread },
                slice('notes', ICON.note),
                slice('defects', ICON.alert, cod),
            ] },
        { key: 'mine', tone: 'accent', label: t('mobile.work.mine'), rows: [
                slice('my-insp', ICON.eye, insp),
                slice('my-cod', ICON.check, cod),
                slice('my-op', ICON.stack, op),
                slice('my-all', ICON.stack),
            ] },
        { key: 'valuation', tone: 'teal', label: t('mobile.work.valuation'), rows: [
                status(STATUS.readyForValuation, ICON.scale, t('mobile.work.ready'), appr),
                status(22, ICON.clock, t('mobile.work.appraising'), appr),
                status(23, ICON.check, t('mobile.work.review'), review),
            ] },
        { key: 'ml', tone: 'violet', label: t('mobile.work.ml'), rows: [
                slice('ml', ICON.scan, cod),
                slice('kind-undefined', ICON.alert, cod),
            ] },
        { key: 'assign', tone: 'amber', label: t('mobile.work.assign'), rows: [
                slice('no-insp', ICON.user, admin),
                slice('no-cod', ICON.user, admin),
                slice('no-appr', ICON.user, admin),
            ] },
        { key: 'watch', tone: 'muted', label: t('mobile.work.watch'), rows: [
                slice('stale', ICON.pause, cod),
            ] },
    ].map((g) => ({ ...g, rows: g.rows.filter(Boolean) })).filter((g) => g.rows.length);
}
export function workBadge() {
    return workGroups().flatMap((g) => g.rows)
        .filter((r) => r.key === 'my-insp' || r.key === 'my-cod' || r.key === 'my-op')
        .reduce((sum, r) => sum + (r.n() || 0), 0);
}
const fmt = (n) => n.toLocaleString(getFormatLocale());
const lastShown = new Map();
let everShown = false;
const lastMine = { key: '', items: undefined, queue: undefined };
export function mountWork(host) {
    setActiveNav('work');
    if (!isInspectorOnly() || inspections.state.on === false)
        return mountSummary(host);
    let current = null;
    let alive = true;
    const start = async () => {
        const on = inspections.state.on ?? await probeInspections();
        if (!alive)
            return;
        const box = document.createElement('div');
        host.scope.root.replaceChildren(box);
        const scope = createScope(box);
        const child = { ...host, scope };
        if (on && visitsOn()) {
            const { mountInspectorOverview } = await import('./inspectorOverview.js');
            if (!alive) {
                scope.destroy();
                return;
            }
            host.setCrumbs([{ label: t('pages.home'), to: MENU_HREF }, { label: t('shell.overview'), current: true }]);
            host.setDrawer(null);
            current = { ...mountInspectorOverview(child), scope };
        }
        else
            current = { ...mountSummary(child), scope };
    };
    if (inspections.state.on == null)
        host.scope.setHTML('<section class="mwork"><div class="mwork-skel" aria-busy="true"></div></section>');
    start();
    return {
        onRoute(route) { current?.onRoute?.(route); },
        destroy() { alive = false; current?.destroy?.(); current?.scope?.destroy(); },
    };
}
function mountSummary(host) {
    const scope = host.scope;
    setActiveNav('work');
    const today = new Date().toLocaleDateString(getFormatLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
    const date = today.charAt(0).toLocaleUpperCase() + today.slice(1);
    host.setCrumbs([{ label: t('pages.home'), to: MENU_HREF }, { label: t('shell.overview'), current: true }]);
    host.setDrawer(null);
    const shown = lastShown;
    let first = !everShown;
    everShown = true;
    const none = () => null;
    function rowHTML(r, i) {
        const n = r.n();
        return `<button type="button" class="mwork-row${n === 0 ? ' zero' : ''}" data-go="${esc(r.href)}" style="--i:${i}"${r.tone ? ` data-tone="${r.tone}"` : ''}>
      <span class="mwork-ico">${svg(r.icon)}</span>
      <span class="mwork-txt"><b>${esc(r.label)}</b>${r.hint ? `<small>${esc(r.hint)}</small>` : ''}</span>
      <span class="mwork-n"${r.n === none ? ' hidden' : ''} data-n="${r.key}" data-to="${n ?? ''}">${n == null ? '<i class="mwork-wait"></i>' : fmt(shown.get(r.key) ?? (first ? 0 : n))}</span>
      <svg class="mwork-chev" width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><path d="m1 1 6 6-6 6"/></svg>
    </button>`;
    }
    const admin = hasRole(ROLE_BITS.admin);
    const field = !admin && hasRole(ROLE_BITS.insp);
    const cod = !admin && !field && hasRole(ROLE_BITS.cod);
    const op = !admin && !field && !cod && hasRole(ROLE_BITS.op);
    const lead = field || cod || op || (!admin && hasRole(ROLE_BITS.appr));
    const mineKey = field ? 'my-insp' : !admin && hasRole(ROLE_BITS.cod) ? 'my-cod' : !admin && hasRole(ROLE_BITS.op) ? 'my-op' : 'my-all';
    const MINE_TOP = field ? 6 : 4;
    const cacheKey = `${mineKey}|${session.state.userId ?? ''}`;
    if (lastMine.key !== cacheKey)
        Object.assign(lastMine, { key: cacheKey, items: undefined, queue: undefined });
    let mine = lastMine.items;
    function loadMine() {
        const def = sliceDefs().find((d) => d.key === mineKey);
        if (!def) {
            mine = mine ?? [];
            return;
        }
        const filter = field ? `responsible/insp/id eq ${Number(session.state.userId) || -1} and status/id eq 21` : odataFilter(filterForSlice(def, ''));
        apiGet('/cards?' + listQuery({ filter, orderBy: 'updated desc', top: MINE_TOP, skip: 0 }))
            .then((body) => { mine = (body.items || []).map(adapt).filter((r) => r.typeId); lastMine.items = mine; draw(); })
            .catch(() => { mine = mine ?? []; draw(); });
    }
    const QUEUE = op ? OP_QUEUE : [];
    const queueSlice = 'my-op';
    let queue = lastMine.queue;
    function loadQueue() {
        if (!QUEUE.length)
            return;
        const def = sliceDefs().find((d) => d.key === queueSlice);
        if (!def)
            return;
        const next = {};
        Promise.all(QUEUE.map((q) => apiGet('/cards?' + listQuery({ filter: odataFilter({ ...filterForSlice(def, ''), status: q.status.map(String) }), top: 1, skip: 0 }))
            .then((body) => { next[q.key] = Number(body.metadata?.pagination?.total_count) || 0; })
            .catch(() => { })))
            .then(() => { queue = next; lastMine.queue = next; draw(); });
    }
    function queueHTML() {
        const def = sliceDefs().find((d) => d.key === queueSlice);
        const rows = QUEUE.length && def ? QUEUE.filter((q) => queue?.[q.key]).map((q) => ({
            key: q.key, icon: ICON[q.icon], label: t(q.label), n: () => queue[q.key],
            href: registryHref({ ...filterForSlice(def, ''), status: q.status.map(String) }),
        })) : [];
        return rows.length ? `<div class="mwork-group" data-tone="accent">
      <h2 class="mwork-h">${esc(t('mobile.today.opQueue'))}</h2>
      <div class="mwork-list">${rows.map((r, k) => rowHTML(r, k)).join('')}</div>
    </div>` : '';
    }
    function mineRow(groups) {
        return groups.flatMap((g) => g.rows).find((r) => r.key === mineKey) || null;
    }
    function heroHTML(c) {
        const f = tripFacts(c);
        const open = build({ typeId: c.typeId, ocId: String(c.id) });
        const counts = [f.photos ? t('cards.phone.photos', { n: f.photos }) : '', f.docs ? docsLabel(f.docs) : ''];
        const title = f.title && f.title !== t('cards.noAddress') && f.title !== t('pages.no.address.specified') ? f.title : f.id || c.typeLabel || f.title;
        return `<div class="mk-hero">
      <button type="button" class="mk-hero-open" data-go="${esc(open)}">
        <small>${esc(t(field ? 'mobile.today.nextTrip' : 'mobile.today.nextCard'))}</small>
        <b>${esc(glueAddress(title))}</b>
        ${f.id && title !== f.id ? `<span class="mk-hero-id">${esc(f.id)}</span>` : ''}
        <span class="mk-hero-sub">${esc([c.typeLabel !== f.title ? c.typeLabel : '', f.where, ...counts].filter(Boolean).join(' · '))}</span>
      </button>
      <div class="mk-hero-acts">${field ? `
        ${c.movable ? '' : `<button type="button" class="btn" data-today-map>${esc(t('mobile.map.route'))}</button>`}
        <button type="button" class="btn btn-primary" data-go="${esc(build({ typeId: c.typeId, ocId: String(c.id), query: { tab: 'photo' } }))}">${esc(t('cards.phone.shoot'))}</button>` : `
        <button type="button" class="btn" data-go="${esc(build({ typeId: c.typeId, ocId: String(c.id), query: { tab: 'docs' } }))}">${esc(t('shell.documents'))}</button>
        <button type="button" class="btn btn-primary" data-go="${esc(open)}">${esc(t('mobile.card.open'))}</button>`}
      </div>
    </div>`;
    }
    function mineHTML(groups) {
        const row = mineRow(groups);
        if (mine === undefined)
            return `<div class="mwork-skel" aria-busy="true"></div>`;
        const list = mine;
        if (!list.length)
            return '';
        const n = row ? row.n() : null;
        const total = Math.max(n ?? 0, list.length);
        const rest = lead ? list.slice(1) : list;
        return `${lead ? heroHTML(list[0]) : ''}
      ${rest.length ? `${groupHeadHTML(t(field ? 'mobile.today.myTrips' : 'mobile.today.onMe'), total)}
      <div class="ps-gl">${rest.map((r) => tripRowHTML(r, { stage: !field })).join('')}${total > list.length && row
            ? `<button type="button" class="ps-r ps-more" data-go="${esc(row.href)}"><span class="ps-tx"><b>${esc(t('pages.show.all'))}</b></span>${CHEV}</button>` : ''}</div>` : ''}`;
    }
    function checkRows(groups) {
        const rows = groups.flatMap((g) => g.rows.map((r) => ({ ...r, tone: g.tone })));
        return ['ml', 'defects', 'stale', 'kind-undefined'].map((k) => rows.find((r) => r.key === k)).filter((r) => r && r.n() !== 0);
    }
    function attentionHTML(rows) {
        return rows.length ? `<div class="mwork-group"><h2 class="mwork-h">${esc(t('pages.slices.attention'))}</h2>
      <div class="mwork-list">${rows.map((r, k) => rowHTML(r, k)).join('')}</div></div>` : '';
    }
    const chief = !admin && hasRole(ROLE_BITS.codChief) && !!scope.root.closest('.mshell');
    const teamHTML = () => (chief ? `<div class="mwork-group"><h2 class="mwork-h">${esc(t('mobile.today.team'))}</h2><div class="mwork-list">${[
        { key: 'team-cards', tone: 'accent', icon: ICON.stack, label: t('shell.distribution'), href: '#/distribution', n: none },
        ...(inspectionsOn() ? [{ key: 'team-insp', tone: 'teal', icon: ICON.user, label: t('mobile.today.teamInsp'), href: INSPECTIONS_HREF + '?tab=people', n: none }] : []),
    ].map((r, k) => rowHTML(r, k)).join('')}</div></div>` : '');
    let sig = '';
    let entered = false;
    function patch(groups) {
        const n = new Map(groups.flatMap((g) => g.rows.map((r) => [r.key, r.n()])));
        scope.$$('[data-n]').forEach((el) => {
            const v = n.get(el.dataset.n);
            el.dataset.to = v == null ? '' : String(v);
        });
        countUp();
    }
    const regionalPhone = !admin && hasRole(ROLE_BITS.regional) && !!scope.root.closest('.mshell') && inspections.state.on !== false;
    let insp;
    const inspRows = () => ['decide', 'terms', 'people'].map((key) => ({
        key: 'ins-' + key, label: t('insp.today.group.' + key), icon: key === 'decide' ? ICON.check : key === 'terms' ? ICON.clock : ICON.user,
        href: INSPECTIONS_HREF + '?tab=today', n: () => (insp === undefined ? null : insp?.[key] ?? 0),
    }));
    if (regionalPhone) {
        loadParts('insp').then(() => import('../inspections/todayCounts.js')).then((m) => m.loadTodayCounts()).then((n) => { insp = n; }, () => { insp = null; })
            .then(() => { if (scope.$('.mwork')) {
            sig = '';
            draw();
        } });
    }
    function draw() {
        let i = 0;
        const groups = workGroups();
        const empty = workCounts.state.ready && groups.every((g) => g.key === 'watch' || g.rows.every((r) => !r.n()));
        const assignments = !admin ? groups.flatMap(g => g.rows).filter(r => ['my-insp', 'my-cod', 'my-op'].includes(r.key)) : [];
        const combined = assignments.length > 1;
        const checks = checkRows(groups);
        const elsewhere = ['notes', 'inbox', ...(lead ? ['my-all'] : []), ...checks.map((r) => r.key)];
        const shownGroups = groups
            .filter((g) => !(admin && g.key === 'assign'))
            .map((g) => ({ ...g, rows: g.rows.filter((r) => !elsewhere.includes(r.key)) }))
            .map((g) => ({ ...g, rows: g.rows.filter((r) => r.n() !== 0 && !(combined && assignments.includes(r)) && !((mine || []).length && r.key === mineKey)) }))
            .filter((g) => g.rows.length);
        const next = JSON.stringify([empty, mine ?? null, mineRow(groups)?.n() ?? null, queue || null, checks.map((r) => [r.key, r.n() == null]), shownGroups.map((g) => g.rows.map((r) => [r.key, r.n() == null, r.n() === 0]))]);
        if (next === sig && scope.$('.mwork')) {
            patch(groups);
            return;
        }
        sig = next;
        const enter = first && !entered;
        entered = true;
        scope.setHTML(`<section class="mwork${enter ? ' enter' : ''}" aria-label="${esc(t('mobile.work.title'))}">
      <p class="mtoday-date">${esc(date)}</p>
      ${combined ? `<div class="mwork-group"><h2 class="mwork-h">${esc(t('mobile.ui.account'))}</h2><div class="mwork-list">${assignments.map(r => rowHTML(r, i++)).join('')}</div></div>` : ''}
      ${regionalPhone && insp ? `<div class="iv-counts">${inspRows().map((r) => `<button type="button" data-go="${esc(r.href)}"><b data-n="${r.key}" data-to="${r.n() ?? ''}">${fmt(r.n() || 0)}</b>${esc(r.label)}</button>`).join('')}</div>` : ''}
      ${mineHTML(groups)}
      ${queueHTML()}
      ${attentionHTML(checks)}
      ${teamHTML()}
      ${empty ? `<div class="mwork-calm"><b>${esc(t('mobile.work.calm'))}</b><span>${esc(t('mobile.work.calmHint'))}</span>
        <button type="button" class="btn btn-ghost" data-go="${esc(MENU_HREF)}">${esc(t('mobile.work.allObjects'))}</button></div>` : ''}
      ${shownGroups.map((g) => `<div class="mwork-group" data-tone="${g.tone}">
        <h2 class="mwork-h">${esc(g.label)}</h2>
        <div class="mwork-list">${g.rows.map((r) => rowHTML(r, i++)).join('')}</div>
      </div>`).join('')}
    </section>`);
        countUp();
    }
    function countUp() {
        scope.$$('[data-to]').forEach((el) => {
            const key = el.dataset.n;
            const to = el.dataset.to === '' ? null : Number(el.dataset.to);
            if (to == null)
                return;
            const from = shown.get(key) ?? 0;
            shown.set(key, to);
            if (from === to || motionCalm()) {
                el.textContent = fmt(to);
                return;
            }
            const start = performance.now();
            const dur = 520;
            const step = (now) => {
                const k = Math.min(1, (now - start) / dur);
                const e = 1 - Math.pow(1 - k, 3);
                el.textContent = fmt(Math.round(from + (to - from) * e));
                if (k < 1 && el.isConnected)
                    requestAnimationFrame(step);
            };
            requestAnimationFrame(step);
            setTimeout(() => { if (el.isConnected)
                el.textContent = fmt(to); }, dur + 80);
        });
    }
    scope.on('click', '[data-go]', (_e, el) => go(el.dataset.go));
    scope.on('click', '[data-today-map]', () => { const c = (mine || [])[0]; if (c)
        openMap({ address: c.title, city: c.city, gps: null }); });
    const offCounts = workCounts.subscribe(() => { draw(); first = false; });
    const offInbox = inboxStore.subscribe(() => draw());
    const offInsp = chief ? inspectionProbe.subscribe(() => { sig = ''; draw(); }) : () => { };
    if (chief)
        probeInspectionTab();
    draw();
    loadMine();
    loadQueue();
    refreshWorkCounts(true);
    refreshInboxCount();
    const onShow = () => { if (document.visibilityState === 'visible')
        refreshWorkCounts(); };
    scope.onDocument('visibilitychange', onShow);
    return {
        onRoute() { refreshWorkCounts(); },
        destroy() { offCounts(); offInbox(); offInsp(); },
    };
}
