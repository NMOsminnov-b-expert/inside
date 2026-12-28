import { __css } from '../../env.js';
import { quickFiltersHTML } from '../../kernel/phoneFilters.js';
import { t, getFormatLocale } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { session } from '../../kernel/session.js';
import { tabsHTML } from '../../kernel/tabs.js';
import { go, MENU_HREF, INBOX_HREF, build } from '../../kernel/router.js';
import { setActiveNav, setOcKind } from '../../shell/shellStore.js';
import { createVisitReader } from './visitReader.js';
import { skeletonHTML, loadErrorHTML } from '../../kernel/skeleton.js';
import { kindTileHTML, groupHeadHTML, tripFacts, glueAddress, shortPlace, CHEV } from '../../kernel/phoneKit.js';
import { adapt } from '../ocMenu/source.js';
import { VISIT, isLive, nextVisit, addDays, loadMyVisits, groupVisits, inSeg, inChip, isReturned, SEGS, CHIPS, isoDay, dayOf, dueOf, dateOf, inspections } from '../../kernel/phoneInspections.js';
import { visitState, dayLabel, forgetVisitData } from '../../kernel/phoneVisit.js';
await __css(new URL('./phoneVisits.css', import.meta.url).href);
const SHOT = '<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6"/></svg>';
const CHIP_TONE = { returned: 'amber', overdue: 'rose' };
export function visitRow(v) {
    const c = v.card || {};
    const title = c.title || c.address || '';
    const district = c.district?.name || '';
    const full = district && !title.includes(district) ? [district, title].filter(Boolean).join(', ') : title;
    const photos = typeof v.photos_count === 'object' ? v.photos_count?.total || 0 : v.photos_count || 0;
    return adapt({ ...c, title: full, metrics: { photos } });
}
export function visitRowHTML(v, today = isoDay(), desktop = false) {
    const r = visitRow(v);
    const f = tripFacts(r);
    const st = visitState(v);
    const due = dueOf(v);
    const href = r.typeId ? build({ typeId: r.typeId, ocId: String(r.id), query: { visit: v.id } }) : '';
    const priority = ({ 44001: 'p1', 44002: 'p2' })[v.priority?.id] || v.priority?.code || '';
    const photos = `<span class="pc-ln${f.photos ? '' : ' none'}" aria-label="${esc(t('cards.phone.photos', { n: f.photos }))}">${SHOT}${f.photos}</span>`;
    if (!desktop) {
        const day = dayOf(v);
        const noAddress = f.kind === 'estate' && f.id && f.title === t('cards.noAddress');
        const type = r.typeLabel !== f.title && v.card?.type?.code !== 'Undefined' ? r.typeLabel : '';
        const info = [f.kind === 'estate' ? shortPlace(f.where) : f.id, type, v.inventory ? t('visit.inv.name') : '', v.purpose === 'docs' ? t('visit.purpose.docs') : ''].filter(Boolean);
        const back = isReturned(v);
        const usual = back || v.state?.id === VISIT.assigned;
        const marks = [
            ['p1', 'p2'].includes(priority) ? `<span class="iv-rank" data-priority="${priority}">${esc(v.priority.name)}</span>` : '',
            usual ? '' : `<span class="iv-st" style="--c:var(--tone-${st.tone})">${esc(st.label)}</span>`,
            due && inChip(v, 'overdue', today) ? `<span class="iv-late">${esc(t('visit.dueShort', { day: dayLabel(due, { weekday: false }) }))}</span>` : '',
        ].join('');
        return `<button type="button" class="ps-r ps-trip iv-visit" data-iv-id="${esc(v.id)}" data-priority="${esc(priority)}" ${href ? `data-go="${esc(href)}" data-row="${esc(`${r.typeId}|${r.id}`)}"` : 'disabled'}>
      <span class="ps-tx"><b>${esc(noAddress ? f.id : glueAddress(f.title))}</b>
        ${info.length ? `<small>${esc(info.join(' · '))}</small>` : ''}
        ${back && v.returned?.reason ? `<small class="iv-amber">${esc(v.returned.reason)}</small>` : ''}
        ${marks ? `<small class="iv-marks">${marks}</small>` : ''}</span>
      <span class="ps-day">${esc(day ? (day === today ? t('visit.today') : dayLabel(day)) : t('visit.undated'))}</span>${CHEV}</button>`;
    }
    const details = `<span class="ps-tx"><small>${esc(r.typeLabel)}</small><b>${esc((f.kind !== 'estate' && v.items?.length === 1 && v.items[0].name) || f.title)}</b>
    <small>${esc([f.id, f.where, r.institution !== f.where ? r.institution : ''].filter(Boolean).join(' · '))}</small>
    <span class="iv-tags"><span class="iv-st" style="--c:var(--tone-${st.tone})">${esc(st.label)}</span>
      ${v.priority?.name ? `<span class="iv-priority">${esc(v.priority.name)}</span>` : ''}
      ${v.inventory ? `<span>${esc(t('visit.inv.name'))}</span>` : ''}${v.purpose === 'docs' ? `<span>${esc(t('visit.purpose.docs'))}</span>` : ''}
      ${dayOf(v) && dayOf(v) !== today ? esc(t('visit.onDay', { day: dayLabel(dayOf(v), { weekday: false }) })) : ''}
      ${due ? esc(t('visit.dueShort', { day: dayLabel(due, { weekday: false }) })) : ''}</span></span>`;
    return `<button type="button" class="ps-r ps-trip" data-iv-id="${esc(v.id)}" data-priority="${esc(v.priority?.code || '')}" ${href ? `data-go="${esc(href)}" data-row="${esc(`${r.typeId}|${r.id}`)}"` : 'disabled'}>
    ${kindTileHTML(r)}${details}${photos}${CHEV}</button>`;
}
const GROUPS_DESK = [['returned', 'visit.g.returned'], ['today', 'visit.g.today'], ['overdue', 'visit.g.overdue'], ['later', 'visit.g.later'], ['past', 'visit.overdueDay'], ['nodate', 'visit.undated'], ['done', 'visit.g.done']];
const GROUPS_PHONE = [['returned', 'visit.g.returned'], ['overdue', 'visit.g.overdue'], ['past', 'visit.g.unfinished'], ['today', 'visit.g.today'], ['later', 'visit.g.later'], ['nodate', 'visit.undated'], ['done', 'visit.g.done']];
const fold = (s) => String(s).toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]/gu, '');
const kinds = { estate: 'movable.reg.tabEstate', vehicle: 'movable.reg.tabVehicle', mechanisms: 'movable.reg.tabMechanisms' };
const kind = (v) => v.card?.type?.code === 'Vehicles' ? 'vehicle' : v.card?.type?.code === 'Mechanisms' ? 'mechanisms' : 'estate';
export function tripSearch(query, today = isoDay()) {
    let date = '';
    const terms = [];
    for (const word of query.toLowerCase().trim().split(/\s+/)) {
        const delta = [['вчера', 'yesterday', 'кечээ'], ['сегодня', 'today', 'бүгүн'], ['завтра', 'tomorrow', 'эртең']].findIndex((group) => group.includes(word));
        const m = word.match(/^(\d{1,2})[./](\d{1,2})(?:[./](\d{2}|\d{4}))?\.?$/);
        if (delta >= 0)
            date = addDays(today, delta - 1);
        else if (m)
            date = (m[3] ? m[3].padStart(4, '20') + '-' : '') + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0');
        else if (/^\d{4}-\d{2}-\d{2}$/.test(word))
            date = word;
        else if (fold(word))
            terms.push(fold(word));
    }
    return {
        date,
        matches(v) {
            if (date && !dayOf(v).endsWith(date))
                return false;
            if (!terms.length)
                return true;
            const c = v.card || {};
            const text = fold([c.eni, c.title, c.address, c.reg_no, c.vin, c.type?.name, c.institution?.name, c.subordination?.name,
                ...(v.items || []).map((oi) => [oi.letter, oi.name].join(' '))].join(' '));
            return terms.every((term) => text.includes(term));
        },
    };
}
const link = (v, label, total) => `<a class="ps-r" href="${MENU_HREF}?v=${v}"><span class="ps-tx"><b>${esc(t(label))}</b></span>${total ? `<b>${total}</b>` : ''}${CHEV}</a>`;
function homeHTML(list, today, work, limit, started) {
    const n = (chip) => list.filter((v) => inChip(v, chip, today)).length;
    const urgent = ['returned', 'overdue'].filter((chip) => n(chip)).map((chip) => link(`trips&amp;chip=${chip}`, `visit.chip.${chip}`, n(chip))).join('');
    return `${groupHeadHTML(started ? t('visit.inWork') : t('visit.pending'), work.length)}
    <div class="ps-gl">${work.slice(0, limit).map((v) => visitRowHTML(v, today, true)).join('') || `<div class="ps-r muted">${esc(t('visit.noWork'))}</div>`}</div>
    ${urgent ? groupHeadHTML(t('visit.urgent')) + `<div class="ps-gl">${urgent}</div>` : ''}
    ${groupHeadHTML(t('visit.myTasks'))}<div class="ps-gl">${link('report', 'visit.dayReport')}${link('stats', 'visit.stats')}
      ${link('docreq', 'visit.docRequests', inspections.state.docWaits)}${link('plans', 'visit.calendar')}
      ${n('nodate') ? link('plans&amp;focus=nodate', 'visit.undated', n('nodate')) : ''}</div>`;
}
const selectHTML = (key, label, options, value) => `<select class="select" data-iv-filter="${key}" aria-label="${esc(t(label))}">
  <option value="">${esc(t(label))}</option>${options.map(([id, name]) => `<option value="${esc(id)}"${id === value ? ' selected' : ''}>${esc(name)}</option>`).join('')}</select>`;
const valuesOf = (list, field) => [...new Map(list.map((x) => x.card?.[field]).filter((x) => x?.id != null).map((x) => [String(x.id), x.name]))]
    .sort((a, b) => String(a[1]).localeCompare(b[1], getFormatLocale()));
const pageSize = 50;
const REFRESH_MS = 30_000;
let lastList;
export function mountVisits(host, { query = {} } = {}) {
    const { scope } = host;
    const desktop = !scope.root.closest('.mshell');
    const isHome = (q) => desktop && !q.v && !q.tab && !q.seg && !q.chip && !q.visit;
    let home = isHome(query);
    let seg = SEGS.includes(query.seg) ? query.seg : 'todo';
    let chip = CHIPS.includes(query.chip) ? query.chip : '';
    let filters = { kind: Object.hasOwn(kinds, query.tab) ? query.tab : '', institution: '', subordination: '' };
    const initialSearch = (q) => !desktop && q.day === 'today' ? t('visit.today') : '';
    let search = initialSearch(query);
    let limit = pageSize;
    let list = inspections.state.visits;
    let selected = query.visit;
    let alive = true;
    let loading = false;
    let reload = false;
    let timer;
    let displayedDay;
    let reader;
    let error;
    let returnTo;
    if (!desktop && lastList && history.state?.ivList === lastList.key && location.hash === lastList.hash && session.state.userId === lastList.user) {
        ({ seg, chip, search, filters, limit, returnTo } = lastList);
        lastList = null;
    }
    host.setDrawer(null);
    function layout() {
        host.setCrumbs(home ? [{ label: t('cards.home'), current: true }] : [{ label: t('cards.home'), to: MENU_HREF }, { label: t('mobile.nav.trips'), current: true }]);
        if (!desktop)
            setActiveNav('oc');
        else {
            setActiveNav(filters.kind ? 'oc' : 'work');
            if (filters.kind)
                setOcKind(filters.kind);
        }
        scope.setHTML(`<div class="iv-workspace">
      ${desktop ? `<header class="iv-toolbar"><div data-iv-tabs></div>
        <a href="${MENU_HREF}?v=plans"><svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v5m10-5v5M3 11h18M7 15h3m3 0h3"/></svg>${esc(t('visit.calendar'))}</a>
        <a href="${MENU_HREF}?v=report">${esc(t('visit.dayReport'))}</a>
        <a href="${MENU_HREF}?v=docreq">${esc(t('visit.docRequests'))}</a>
        <time>${esc(dateOf(isoDay()).toLocaleDateString(getFormatLocale(), { weekday: 'long', day: 'numeric', month: 'long' }))}</time>
        <a href="${INBOX_HREF}">${esc(t('inbox.title'))}</a></header>
        ${home ? '' : '<div class="iv-kinds" data-iv-kinds></div>'}` : ''}
      <div class="iv-columns"><section class="insp-work iv-trips">
        ${home ? '' : `<div class="${desktop ? 'iv-search' : 'iv-line'}">${desktop ? '' : '<div data-iv-segs></div>'}<input type="search" data-iv-search ${desktop ? '' : 'data-q hidden'} class="input" value="${esc(search)}" aria-label="${esc(t('visit.search'))}" placeholder="${esc(t(desktop ? 'visit.search' : 'visit.mobile.search'))}" autocomplete="off">
          ${desktop ? '' : `<button class="btn iv-refine" type="button" data-iv-refine aria-label="${esc(t('pages.filters'))}" aria-expanded="false" aria-controls="iv-filters">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M3 7h4m6 0h8M3 17h8m6 0h4"/><circle cx="10" cy="7" r="3"/><circle cx="14" cy="17" r="3"/></svg><span></span>
          </button>`}</div><div data-iv-filters ${desktop ? 'class="iv-filters"' : 'class="reg-facets-wrap closed" id="iv-filters" hidden'}></div>`}
        <div data-iv-list aria-live="polite"></div>
      </section>${desktop ? '<section class="iv-reader" aria-live="polite"></section>' : ''}</div></div>`);
        if (desktop)
            reader = createVisitReader(scope.$('.iv-reader'), host.toast, load);
        draw();
    }
    function draw() {
        const out = scope.$('[data-iv-list]');
        if (error || !list) {
            out.innerHTML = error ? loadErrorHTML(error, { retryAttr: 'data-iv-retry-list', className: 'card card-pad' }) : skeletonHTML({ key: 'inspector', lines: true, rows: 6 });
            if (error)
                reader?.select(null);
            return;
        }
        if (!desktop && !home) {
            const category = kinds[filters.kind];
            host.setCrumbs([{ label: t('cards.home'), to: MENU_HREF },
                { label: category ? t(category) : t('mobile.nav.trips'), current: true }]);
        }
        const today = isoDay();
        displayedDay = today;
        const work = list.filter((v) => isLive(v) && (v.state.id === VISIT.work || v.returned));
        const next = !work.length ? nextVisit(list, today) : null;
        const tasks = next ? list.filter((v) => isLive(v) && dayOf(v) === dayOf(next)) : work;
        if (desktop)
            scope.$('[data-iv-tabs]').innerHTML = tabsHTML({
                items: [{ key: 'home', label: t('visit.fieldHome'), badge: tasks.length }, { key: 'trips', label: t('visit.myTrips'), badge: list.length }],
                attr: 'data-iv-screen', active: home ? 'home' : 'trips',
            });
        const match = tripSearch(search, today);
        const pool = home ? tasks : list.filter((v) => (!filters.kind || kind(v) === filters.kind)
            && (!filters.institution || String(v.card?.institution?.id) === filters.institution)
            && (!filters.subordination || String(v.card?.subordination?.id) === filters.subordination) && match.matches(v));
        const shown = home ? pool : pool.filter((v) => inSeg(v, seg) && (!chip || inChip(v, chip, today)));
        const g = groupVisits(shown, today);
        if (selected && desktop && !home) {
            const position = (desktop ? GROUPS_DESK : GROUPS_PHONE).flatMap(([key]) => g[key]).findIndex((v) => String(v.id) === String(selected));
            if (position >= limit)
                limit = pageSize * Math.ceil((position + 1) / pageSize);
        }
        let left = limit;
        const body = (desktop ? GROUPS_DESK : GROUPS_PHONE).map(([k, label]) => {
            const group = g[k].slice(0, left);
            left -= group.length;
            return !group.length ? '' : `${groupHeadHTML(k === 'today' ? t(label, { day: dateOf(today).toLocaleDateString(getFormatLocale(), { day: 'numeric', month: 'long' }) }) : t(label), g[k].length)}
        <div class="ps-gl">${group.map((v) => visitRowHTML(v, today, desktop)).join('')}</div>`;
        }).join('');
        const n = Object.fromEntries(SEGS.map((s) => [s, pool.filter((v) => inSeg(v, s)).length]));
        const c = Object.fromEntries(CHIPS.map((k) => [k, pool.filter((v) => inChip(v, k, today)).length]));
        const chips = seg === 'done' ? '' : `<div class="iv-chips">${CHIPS.filter((k) => c[k] || k === chip).map((k) => `<button type="button" class="dc-chip" data-iv-chip="${k}" aria-pressed="${k === chip}"${CHIP_TONE[k] ? ` style="--c:var(--tone-${CHIP_TONE[k]})"` : ''}>${esc(t(k === 'nodate' ? 'visit.undated' : `visit.chip.${k}`))} <b>${c[k]}</b></button>`).join('')}</div>`;
        const filtered = !!(chip || search || Object.values(filters).some(Boolean) || seg !== 'todo');
        if (!home) {
            const kindsList = Object.entries(kinds).map(([k, label]) => [k, t(label)]);
            if (desktop) {
                scope.$('[data-iv-kinds]').innerHTML = [['', t('visit.allKinds')], ...kindsList].map(([k, name]) => `<button type="button" data-iv-kind="${k}" aria-pressed="${filters.kind === k}">${k ? kindTileHTML({ typeIcon: k }) : ''}${esc(name)}<b>${k ? list.filter((v) => kind(v) === k).length : list.length}</b></button>`).join('');
            }
            const subs = valuesOf(list, 'subordination');
            if (!desktop) {
                const count = Object.values(filters).filter(Boolean).length + Number(!!chip);
                const toggle = scope.$('[data-iv-refine]');
                toggle.querySelector('span').textContent = count || '';
                toggle.setAttribute('aria-label', count ? t('pages.filters.count', { count }) : t('pages.filters'));
            }
            const fields = `${desktop ? '' : selectHTML('kind', 'visit.allKinds', kindsList, filters.kind)}
        ${selectHTML('institution', 'visit.allOrgs', valuesOf(list, 'institution'), filters.institution)}
        ${subs.length ? selectHTML('subordination', 'visit.allSubs', subs, filters.subordination) : ''}
        ${desktop ? '' : chips}`;
            scope.$('[data-iv-filters]').innerHTML = desktop
                ? fields + (filtered ? `<button type="button" class="btn btn-ghost btn-sm" data-iv-reset>${esc(t('visit.reset'))}</button>` : '')
                : quickFiltersHTML({ title: esc(t('visit.myTrips')), fields, count: shown.length, unit: 'trip',
                    reset: 'data-iv-reset', show: 'data-iv-show', disabled: !filtered });
        }
        const onlyDone = seg === 'todo' && n.done === pool.length;
        const other = !body && pool.length && seg !== 'all'
            ? `<button class="btn btn-ghost" data-iv-seg="${onlyDone ? 'done' : 'all'}">${esc(t(onlyDone ? 'visit.showDone' : 'visit.otherMatches'))} · ${pool.length}</button>` : '';
        const segsHTML = `<div class="insp-segs" role="tablist" aria-label="${esc(t('insp.statuses'))}">${SEGS.map((s) => `<button type="button" role="tab" class="insp-seg" data-iv-seg="${s}" aria-selected="${s === seg}">${esc(t(s === 'todo' ? 'visit.pending' : `visit.seg.${s}`))}<span class="insp-seg-n">${n[s]}</span></button>`).join('')}</div>`;
        if (!desktop)
            scope.$('[data-iv-segs]').innerHTML = segsHTML;
        const found = !desktop && search.trim() ? `<div class="ps-found"><button type="button" class="chip ph-found" data-iv-unsearch aria-label="${esc(t('visit.reset'))}: ${esc(search.trim())}">${esc(search.trim())}<span aria-hidden="true">×</span></button></div>` : '';
        out.innerHTML = home ? homeHTML(list, today, tasks, limit, work.length) : `${desktop ? segsHTML + chips : found}
      ${body || `<div class="insp-empty"><h2>${esc(t(filtered ? 'insp.noResults' : 'visit.noVisits'))}</h2><p class="muted">${esc(t(filtered ? 'visit.tryAll' : 'visit.noVisitsHint'))}</p>${other}${!desktop && filtered ? `<button type="button" class="btn" data-iv-reset>${esc(t('visit.reset'))}</button>` : ''}</div>`}`;
        if (shown.length > limit)
            out.insertAdjacentHTML('beforeend', `<button class="btn iv-wide" data-iv-more>${esc(t('insp.next'))} · ${shown.length - limit}</button>`);
        if (desktop) {
            scope.$('.iv-columns').classList.toggle('is-empty', !home && !body);
            const rows = scope.$$('[data-iv-id]');
            const button = rows.find((x) => x.dataset.ivId === String(selected)) || rows[0];
            selected = button?.dataset.ivId;
            button?.setAttribute('aria-current', 'true');
            reader.select(shown.find((v) => String(v.id) === selected));
        }
    }
    function refresh() {
        if (document.visibilityState === 'hidden') {
            clearTimeout(timer);
            return;
        }
        if (!loading)
            load(true);
    }
    async function load(background = false) {
        if (!alive)
            return;
        if (loading) {
            reload = true;
            return;
        }
        clearTimeout(timer);
        loading = true;
        try {
            const next = await loadMyVisits();
            if (!alive || reload)
                return;
            if (background && !error && displayedDay === isoDay() && JSON.stringify(next) === JSON.stringify(list))
                return;
            error = null;
            list = next;
        }
        catch (e) {
            if (!alive || reload || (background && list))
                return;
            error = e;
        }
        finally {
            loading = false;
            if (alive && reload) {
                reload = false;
                load();
            }
            else if (alive && document.visibilityState !== 'hidden') {
                timer = setTimeout(refresh, REFRESH_MS);
            }
        }
        const focused = background && scope.$('[data-iv-id]:focus')?.dataset.ivId;
        draw();
        if (focused)
            scope.$$('[data-iv-id]').find((el) => el.dataset.ivId === focused)?.focus({ preventScroll: true });
        if (returnTo && !error) {
            const row = scope.$$('[data-iv-id]').find((el) => el.dataset.ivId === returnTo);
            returnTo = null;
            row?.focus({ preventScroll: true });
            row?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
        }
    }
    function reset() {
        filters = { kind: '', institution: '', subordination: '' };
        search = chip = '';
        seg = 'todo';
        limit = pageSize;
    }
    scope.on('click', '[data-iv-id]', (_e, el) => {
        if (!desktop) {
            lastList = { key: Date.now(), hash: location.hash, user: session.state.userId, seg, chip, search, filters, limit, returnTo: el.dataset.ivId };
            history.replaceState({ ...history.state, ivList: lastList.key }, '', location.href);
            forgetVisitData();
            go(el.dataset.go);
            return;
        }
        selected = el.dataset.ivId;
        scope.$$('[data-iv-id]').forEach((b) => b.removeAttribute('aria-current'));
        el.setAttribute('aria-current', 'true');
        reader.select(list.find((v) => String(v.id) === selected));
    });
    function showTrips(tab = '') {
        const href = MENU_HREF + (tab ? '?tab=' + tab : '?v=trips');
        go(href, { replace: location.hash === href });
    }
    scope.on('click', '[data-iv-kind]', (_e, el) => showTrips(el.dataset.ivKind));
    scope.on('click', '[data-iv-screen]', (_e, el) => el.dataset.ivScreen === 'home' ? go(MENU_HREF) : showTrips());
    scope.on('click', '[data-iv-retry-list]', () => load());
    scope.on('click', '[data-iv-seg]', (_e, b) => { seg = b.dataset.ivSeg; chip = ''; limit = pageSize; draw(); });
    scope.on('click', '[data-iv-chip]', (_e, b) => { chip = chip === b.dataset.ivChip ? '' : b.dataset.ivChip; limit = pageSize; draw(); });
    scope.on('click', '[data-iv-more]', () => { limit += pageSize; draw(); });
    scope.on('click', '[data-iv-refine]', (_e, button) => {
        const panel = scope.$('[data-iv-filters]');
        panel.hidden = !panel.hidden;
        panel.classList.toggle('closed', panel.hidden);
        button.setAttribute('aria-expanded', String(!panel.hidden));
    });
    scope.on('input', '[data-iv-search]', (_e, el) => {
        search = el.value;
        if (tripSearch(search).date)
            seg = 'all';
        else if (desktop)
            seg = 'todo';
        chip = '';
        limit = pageSize;
        draw();
    });
    scope.on('click', '[data-iv-unsearch]', () => { search = scope.$('[data-iv-search]').value = ''; limit = pageSize; draw(); });
    scope.on('change', '[data-iv-filter]', (_e, el) => { filters[el.dataset.ivFilter] = el.value; limit = pageSize; draw(); });
    function collapseFilters() {
        const panel = scope.$('[data-iv-filters]');
        panel.hidden = true;
        panel.classList.add('closed');
        const toggle = scope.$('[data-iv-refine]');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.focus({ preventScroll: true });
    }
    scope.on('click', '[data-iv-show], #iv-filters [data-filter-cancel]', collapseFilters);
    scope.on('click', '#iv-filters', (e, panel) => { if (e.target === panel)
        collapseFilters(); });
    scope.on('click', '[data-iv-reset]', () => {
        if (desktop) {
            showTrips();
            return;
        }
        reset();
        scope.$('[data-iv-search]').value = '';
        collapseFilters();
        draw();
    });
    scope.onDocument('visibilitychange', refresh);
    window.addEventListener('online', refresh);
    layout();
    load();
    return {
        onRoute(route) {
            const q = route.query || {};
            home = isHome(q);
            reset();
            search = initialSearch(q);
            if (Object.hasOwn(kinds, q.tab))
                filters.kind = q.tab;
            if (SEGS.includes(q.seg))
                seg = q.seg;
            chip = CHIPS.includes(q.chip) ? q.chip : '';
            selected = q.visit;
            layout();
        },
        destroy() {
            alive = false;
            clearTimeout(timer);
            window.removeEventListener('online', refresh);
        },
    };
}
