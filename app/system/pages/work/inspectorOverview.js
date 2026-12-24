import { t, getFormatLocale } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { loadErrorHTML } from '../../kernel/skeleton.js';
import { go, build, MENU_HREF } from '../../kernel/router.js';
import { openMap } from '../../kernel/phoneFlow.js';
import { tripFacts, groupHeadHTML, nodeHTML, nowStepHTML, CHEV } from '../../kernel/phoneKit.js';
import { workCounts, refreshWorkCounts } from '../../kernel/workCounts.js';
import { sliceDefs } from '../ocMenu/slices.js';
import { sliceHref } from '../../shell/phoneNav.js';
import { loadMyVisits, loadDocWork, docRows, rowState, dayReports, inspections, groupVisits, isoDay, isLive, VISIT, dueOf, dayOf, dateOf, inChip, inSeg } from '../../kernel/phoneInspections.js';
import { dayLabel, forgetVisitData, visitState } from '../../kernel/phoneVisit.js';
import { visitRow, visitRowHTML } from '../inspector/visits.js';
const dayInBishkek = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Bishkek' });
const svg = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const IC = {
    alert: 'M12 3 2 20h20zM12 10v4M12 17h.01',
    clock: 'M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    note: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2zM7 8h10M7 12h6',
    land: 'M12 3 2 8l10 5 10-5zM2 13l10 5 10-5',
    report: 'M9 4h6v3H9zM15 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2M9 14l2 2 4-4',
    doc: 'M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6',
    cal: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
    camera: 'M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 0-8 0 4 4 0 0 0 8 0',
    route: 'M3 11 21 3l-8 18-2-8z',
    stats: 'M4 20h16M7 16v-5M11 16V7M15 16v-7M19 16v-3',
};
const sq = (tone, icon) => `<span class="ps-sq ps-ico" style="--c:var(--tone-${tone})">${svg(IC[icon])}</span>`;
export const visitHref = (v = '', query = {}) => {
    const q = new URLSearchParams({ ...(v ? { v } : {}), ...query }).toString();
    return q ? `${MENU_HREF}?${q}` : MENU_HREF;
};
export const rowWaits = (r) => !r.result || /возвращ|return/i.test(String(r.state?.name || r.state?.code || ''));
export function mountInspectorOverview(host) {
    const { scope } = host;
    const phone = !!scope.root.closest('.mshell');
    let today = isoDay();
    let visits = inspections.state.visits;
    let waits = null;
    let docStatus = '';
    let report = null;
    let alive = true;
    let error;
    const fmt = (n) => Number(n).toLocaleString(getFormatLocale());
    const date = () => {
        const value = dateOf(today).toLocaleDateString(getFormatLocale(), { weekday: 'long', day: 'numeric', month: 'long' });
        return value.charAt(0).toLocaleUpperCase(getFormatLocale()) + value.slice(1);
    };
    function heroHTML(v) {
        const r = visitRow(v);
        const f = tripFacts(r);
        const open = build({ typeId: r.typeId, ocId: String(r.id), query: { visit: v.id } });
        const handed = phone && v.state?.id === VISIT.done;
        const when = handed ? visitState(v).label : v.returned ? [t('visit.st.returned'), !phone && v.returned.reason].filter(Boolean).join(' · ')
            : v.state?.id === VISIT.work ? t('visit.heroWork') : dayOf(v) === today ? t('visit.heroToday') : t('visit.heroNext');
        const due = handed ? '' : dueOf(v);
        const note = handed ? '' : v.returned?.reason || v.note;
        const day = dayOf(v);
        const plan = phone && day && (day !== today || v.state?.id === VISIT.work) ? day === today ? t('visit.today') : dayLabel(day) : '';
        const tone = handed ? 'teal' : v.returned ? 'amber' : v.state?.id === VISIT.work ? 'teal' : 'blue';
        return `<div class="mk-hero" style="--visit-tone:var(--tone-${tone})">
      <button type="button" class="mk-hero-open" data-go="${esc(open)}"><small>${phone ? `<span class="iv-hero-state">${esc(when)}</span>${esc(plan)}${CHEV}` : esc(when)}</small><b>${esc(f.title)}</b>
        ${f.id ? `<span class="mk-hero-id">${esc(f.id)}</span>` : ''}
        <span class="mk-hero-sub">${esc([[44001, 44002].includes(v.priority?.id) ? v.priority.name : '', phone && v.purpose === 'docs' ? t('visit.purpose.docs') : '', r.typeLabel !== f.title ? r.typeLabel : '', f.where, due ? t('visit.dueShort', { day: dayLabel(due, { weekday: false }) }).replaceAll(' ', '\u00a0') : ''].filter(Boolean).join(' · '))}</span>
        ${phone && note ? `<span class="iv-hero-note">${esc(note)}</span>` : ''}</button>
      ${handed ? `<div class="mk-hero-acts"><button type="button" class="btn" data-go="${esc(open)}">${svg(IC.report)}${esc(t('mobile.sections.overview'))}</button></div>` : v.purpose === 'docs' ? '' : `<div class="mk-hero-acts">${r.movable ? '' : `<button type="button" class="btn" data-iv-map="${esc(v.id)}">${phone ? svg(IC.route) : ''}${esc(t('mobile.map.route'))}</button>`}
        <button type="button" class="btn btn-primary" data-go="${esc(build({ typeId: r.typeId, ocId: String(r.id), query: { tab: 'photo', visit: v.id } }))}">${phone ? svg(IC.camera) : ''}${esc(t('cards.phone.shoot'))}</button></div>`}
    </div>`;
    }
    const numRow = (tone, icon, label, n, href, sub = '') => `<button type="button" class="ps-r" data-go="${esc(href)}">${sq(tone, icon)}<span class="ps-tx"><b>${esc(label)}</b>${sub}</span>${n == null ? '' : `<span class="ps-v iv-num"${tone === 'blue' || tone === 'slate' || tone === 'violet' ? '' : ` style="color:var(--tone-${tone})"`}>${fmt(n)}</span>`}${CHEV}</button>`;
    function draw() {
        if (error && !visits) {
            scope.setHTML(loadErrorHTML(error, { retryAttr: 'data-iv-retry', className: 'card card-pad' }));
            return;
        }
        if (!visits) {
            scope.setHTML('<section class="mwork"><div class="mwork-skel" aria-busy="true"></div></section>');
            return;
        }
        const live = visits.filter(isLive);
        const g = groupVisits(visits, today);
        const handed = phone && !live.length ? g.done.filter((v) => Number.isFinite(Date.parse(v.finished_at)) && dayInBishkek.format(new Date(v.finished_at)) === today)
            .sort((a, b) => Date.parse(b.finished_at) - Date.parse(a.finished_at))[0] : null;
        const hero = g.returned[0] || live.find((v) => v.state?.id === VISIT.work) || g.today[0] || g.overdue[0] || g.later[0] || handed;
        const work = live.filter((v) => v.state?.id === VISIT.work && v !== hero && !(phone && dayOf(v) === today));
        const notesDef = sliceDefs().find((d) => d.key === 'notes');
        const notes = workCounts.state.ready && notesDef ? Number(workCounts.state.slices[notesDef.serverKey]) || 0 : 0;
        const nodate = live.filter((v) => inChip(v, 'nodate', today)).length;
        const late = live.filter((v) => inChip(v, 'overdue', today)).length;
        const morning = report?.find((x) => x.kind === 'morning');
        const evening = report?.find((x) => x.kind === 'evening');
        const reportSub = report == null ? '' : `<small class="${morning ? '' : 'iv-amber'}">${esc(t(evening ? 'visit.rep.dayDone' : morning ? 'visit.rep.dayOn' : 'visit.rep.dayNot'))}</small>`;
        const handedToday = phone ? g.done.filter((v) => v !== hero && Number.isFinite(Date.parse(v.finished_at)) && dayInBishkek.format(new Date(v.finished_at)) === today)
            .sort((a, b) => Date.parse(a.finished_at) - Date.parse(b.finished_at)) : [];
        const ahead = phone ? live.filter((v) => v !== hero && dayOf(v) === today) : [];
        const step = (node, label, sub, href, state = '') => `<button type="button" class="ps-r${state === 'ok' ? ' past' : ''}" data-go="${esc(href)}">${nodeHTML(node, state)}<span class="ps-tx"><b>${esc(label)}</b>${sub}</span>${CHEV}</button>`;
        const tripStep = (v, node, state) => {
            const r = visitRow(v);
            const f = tripFacts(r);
            return step(node, f.title, f.where ? `<small>${esc(f.where)}</small>` : '', build({ typeId: r.typeId, ocId: String(r.id), query: { visit: v.id } }), state);
        };
        const dayLine = () => {
            let n = handedToday.length;
            return `<div class="ps-line">
        ${step(svg(IC.report), t('visit.rep.morning'), report == null || morning ? '' : `<small class="iv-amber">${esc(t('visit.rep.dayNot'))}</small>`, visitHref('report'), morning ? 'ok' : '')}
        ${handedToday.map((v) => tripStep(v, '', 'ok')).join('')}
        ${hero ? nowStepHTML(String(++n), heroHTML(hero)) : ''}
        ${ahead.map((v) => tripStep(v, String(++n), '')).join('')}
        ${step(svg(IC.clock), t('visit.rep.evening'), evening ? '' : morning ? reportSub : '', visitHref('report'), evening ? 'ok' : '')}
      </div>`;
        };
        const counts = phone ? [
            ['visit.today', live.filter((v) => dayOf(v) === today).length, { day: 'today' }],
            ['visit.pending', live.length, { seg: 'todo' }],
            ['visit.seg.done', visits.filter((v) => inSeg(v, 'done')).length, { seg: 'done' }],
        ] : [];
        scope.setHTML(`<section class="mwork iv-overview">
      <p class="mtoday-date">${esc([date(), !phone && live.length ? `${fmt(live.length)} ${t('mobile.today.toInspect')}` : ''].filter(Boolean).join(' · '))}
        ${phone ? `<button type="button" class="iv-open-calendar" data-go="${esc(visitHref('plans'))}">${svg(IC.cal)}${esc(t('visit.calendar'))}</button>` : ''}</p>
      ${phone ? dayLine() : hero ? heroHTML(hero) : ''}
      ${phone ? `<div class="iv-counts">${counts.map(([key, n, q]) => `<button type="button" data-go="${esc(visitHref('', q))}"><b>${fmt(n)}</b>${esc(t(key))}</button>`).join('')}</div>` : ''}
      ${work.length ? `${groupHeadHTML(t('visit.inWork'), work.length)}<div class="ps-gl">${work.map((v) => visitRowHTML(v, today)).join('')}</div>` : ''}
      ${groupHeadHTML(t('visit.pin'))}
      <div class="ps-gl">
        ${late ? numRow('rose', 'clock', t('visit.chip.overdue'), late, visitHref('', { chip: 'overdue' })) : ''}
        ${phone ? '' : numRow('blue', 'report', t('visit.dayReport'), null, visitHref('report'), reportSub)}
        ${numRow('violet', 'doc', t('visit.docRequests'), waits || null, visitHref('docreq'), docStatus ? `<small>${esc(t(docStatus))}</small>` : '')}
        ${notes ? numRow('rose', 'note', t('visit.notesOpen'), notes, sliceHref('notes')) : ''}
        ${nodate ? numRow('slate', 'cal', t('visit.undated'), nodate, visitHref('plans', { focus: 'nodate' })) : ''}
      </div>
    </section>`);
    }
    scope.on('click', '[data-go]', (_e, el) => { forgetVisitData(); go(el.dataset.go); });
    scope.on('click', '[data-iv-map]', (_e, el) => {
        const live = (visits || []).filter(isLive);
        const v = live.find((x) => String(x.id) === el.dataset.ivMap);
        if (v)
            openMap({ address: v.card?.address || v.card?.title || '', city: v.card?.region?.name || '', gps: v.card?.gps || null });
    });
    const load = () => {
        today = isoDay();
        loadMyVisits().then((list) => { if (alive) {
            visits = list;
            draw();
        } }).catch((e) => { if (alive && !visits) {
            error = e;
            draw();
        } });
        loadDocWork().then(({ requests, scans }) => {
            if (!alive)
                return;
            waits = inspections.state.docWaits;
            const states = new Set([...docRows(requests), ...scans].map(rowState));
            docStatus = states.has('returned') ? 'visit.doc.st.returned' : waits ? 'visit.docRequestsHint'
                : states.has('answered') ? 'visit.doc.st.answered' : states.size === 1 && states.has('accepted') ? 'visit.doc.st.accepted' : '';
            draw();
        }).catch(() => { });
        dayReports(today, today).then((list) => { if (alive) {
            report = list;
            draw();
        } }).catch(() => { });
    };
    scope.on('click', '[data-iv-retry]', () => { error = null; draw(); load(); });
    const off = workCounts.subscribe(() => { if (alive)
        draw(); });
    scope.onDocument('visibilitychange', () => { if (document.visibilityState === 'visible')
        load(); });
    draw();
    load();
    refreshWorkCounts();
    return { onRoute() { load(); }, destroy() { alive = false; off(); } };
}
