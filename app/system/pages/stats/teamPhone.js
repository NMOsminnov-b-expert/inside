import { t, getFormatLocale } from '../../localization/index.js';
import { esc } from '../../kernel/dom.js';
import { apiGet } from '../../kernel/api.js';
import { fmtInt } from '../../kernel/fmt.js';
import { mountTeam } from './team.js';
import { CHEVRON, headHTML } from './phoneParts.js';
const PERIODS = ['day', 'week', 'month'];
const TONES = ['--tone-blue', '--tone-violet', '--tone-teal', '--tone-amber', '--tone-green', '--tone-rose', '--tone-slate'];
const FEW = 4;
const STORE = 'inside.stats.teamPhone';
const T = (k, p) => t('pages.stats.team.' + k, p);
const ms = (d) => Date.UTC(+d.slice(0, 4), +d.slice(5, 7) - 1, +d.slice(8, 10));
const initials = (n) => String(n || '').split(/\s+/).slice(0, 2).map((w) => w[0] || '').join('').toUpperCase();
export function mountTeamPhone(host, motion, tone) {
    const DAY = new Intl.DateTimeFormat(getFormatLocale(), { day: 'numeric', month: 'long', timeZone: 'UTC' });
    let period = (() => { try {
        const p = localStorage.getItem(STORE);
        return PERIODS.includes(p) ? p : 'week';
    }
    catch {
        return 'week';
    } })();
    let data = null, error = false, seq = 0, all = false;
    async function load() {
        const my = ++seq;
        host.classList.add('busy');
        try {
            const next = await apiGet('/stats/team?period=' + period);
            if (my !== seq)
                return;
            data = next;
            error = false;
        }
        catch {
            if (my !== seq)
                return;
            error = true;
        }
        host.classList.remove('busy');
        render();
    }
    function sparkOf(r) {
        const d = r.trend || [];
        if (period !== 'month')
            return d.slice(-7);
        const n = 5, size = Math.ceil(d.length / n);
        return Array.from({ length: n }, (_, i) => d.slice(i * size, (i + 1) * size).reduce((a, x) => a + x, 0));
    }
    function rowHTML(r, i) {
        const sp = sparkOf(r);
        const top = Math.max(1, ...sp);
        const bars = Array.from({ length: period === 'month' ? 5 : 7 }, (_, k) => `<i${sp[k] ? '' : ' class="z"'} style="height:${sp[k] ? Math.max(14, (sp[k] / top) * 100) : 10}%"></i>`).join('');
        return `<div class="sp-man" style="--q:var(${TONES[i % TONES.length]})"><span class="sp-ava" aria-hidden="true">${esc(initials(r.name))}</span>
      <span class="sp-ev-t"><b>${esc(r.name)}</b><small>${esc(t('pages.stats.phone.cards', { n: fmtInt(r.cards) }))}</small></span>
      <span class="sp-spark" aria-hidden="true">${bars}</span><strong>${fmtInt(r.total)}</strong></div>`;
    }
    function render() {
        const seg = `<div class="st-ld-seg st-tm-seg st-tp-seg" role="group" aria-label="${esc(T('period.label'))}">${PERIODS.map((p) => `<button type="button" data-st-tp-period="${p}" aria-pressed="${p === period}">${esc(T('period.' + p))}</button>`).join('')}</div>`;
        let body;
        if (error && !data)
            body = `<p class="st-sub">${esc(t('pages.stats.error'))}</p><button type="button" class="btn" data-st-tp-retry>${esc(t('pages.stats.retry'))}</button>`;
        else if (!data)
            body = '<div class="st-tm-wait"></div>';
        else {
            const rows = [...(data.work || [])].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, 'ru'));
            const shown = all || rows.length <= FEW + 1 ? rows : rows.slice(0, FEW);
            body = rows.length ? `<div class="st-tp-list">${shown.map(rowHTML).join('')}</div>${shown.length < rows.length ? `<button type="button" class="sp-more" data-st-tp-all>${esc(t('pages.stats.phone.others'))}</button>` : ''}` : `<p class="st-sub">${esc(t('pages.stats.noLeaders'))}</p>`;
        }
        const range = !data ? '' : period === 'day' ? DAY.format(ms(data.date)) : DAY.formatRange(ms(data.from), ms(data.date));
        host.innerHTML = `${headHTML(T('title'), range)}${seg}${body}
      <button type="button" class="sp-more" data-st-tp-full><span>${esc(T('full'))}</span>${CHEVRON}</button>`;
        motion.animateIn(host);
    }
    function full() {
        seq++;
        host.classList.remove('busy');
        host.innerHTML = `<button type="button" class="st-tp-back" data-st-tp-brief><svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="m12 4-6 6 6 6"/></svg>${esc(T('brief'))}</button><div class="st-tm" data-st-tp-host></div>`;
        mountTeam(host.querySelector('[data-st-tp-host]'), motion, tone);
    }
    host.addEventListener('click', (e) => {
        const b = e.target.closest('button');
        if (!b || !host.contains(b))
            return;
        if (b.dataset.stTpPeriod) {
            if (b.dataset.stTpPeriod === period)
                return;
            period = b.dataset.stTpPeriod;
            try {
                localStorage.setItem(STORE, period);
            }
            catch { }
            render();
            load();
        }
        else if ('stTpRetry' in b.dataset)
            load();
        else if ('stTpAll' in b.dataset) {
            all = true;
            render();
        }
        else if ('stTpFull' in b.dataset)
            full();
        else if ('stTpBrief' in b.dataset) {
            render();
            if (!data)
                load();
        }
    });
    render();
    load();
}
