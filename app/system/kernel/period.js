import { __css } from '../env.js';
import { esc } from './dom.js';
import { getFormatLocale, pageText, t } from '../localization/index.js';
await __css(new URL('./period.css', import.meta.url).href);
const node = (html) => {
    const tpl = document.createElement('template');
    tpl.innerHTML = html;
    return tpl.content.firstElementChild;
};
export function localStamp(value) {
    if (!value)
        return '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(value))
        return value;
    const d = new Date(value);
    if (!Number.isFinite(d.getTime()))
        return '';
    return ([d.getFullYear(), pePad(d.getMonth() + 1), pePad(d.getDate())].join('-') +
        'T' +
        pePad(d.getHours()) +
        ':' +
        pePad(d.getMinutes()));
}
export function periodIncludes(p, stamp) {
    if (!p)
        return true;
    if (p.nil)
        return !stamp;
    if (!stamp)
        return false;
    const value = stamp.slice(0, p.timed ? 16 : 10);
    return ((!p.from || value >= p.from + (p.timed ? 'T' + p.start : '')) &&
        (!p.to || value <= p.to + (p.timed ? 'T' + p.end : '')));
}
export function periodCondition(path, p, clock = true) {
    if (!p)
        return '';
    if (p.nil)
        return path + ' eq null';
    const parts = [];
    for (const [day, time, last] of [
        [p.from, p.start, false],
        [p.to, p.end, true],
    ]) {
        if (!day || !/^\d{4}-\d{2}-\d{2}$/.test(day))
            continue;
        if (!clock) {
            parts.push(path + (last ? ' le ' : ' ge ') + day);
            continue;
        }
        const date = new Date(day + 'T' + (p.timed ? time : '00:00') + ':00');
        if (!Number.isFinite(date.getTime()))
            continue;
        if (last) {
            if (p.timed)
                date.setTime(date.getTime() + 60000);
            else
                date.setDate(date.getDate() + 1);
        }
        parts.push(path + (last ? ' lt ' : ' ge ') + date.toISOString());
    }
    return parts.join(' and ');
}
const monthNames = (month) => Array.from({ length: 12 }, (_, m) => new Date(2020, m, 1)
    .toLocaleDateString(getFormatLocale(), { month })
    .replace(/^./, (c) => (month === 'long' ? c.toUpperCase() : c)));
const peMonths = monthNames('long');
const peShort = monthNames('short');
const peIcon = (name, size = 16) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${{ date: 'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2M7 3v4M17 3v4M3 10h18M8 14h2M14 14h2M8 17h2', clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 7v5l3.5 2', prev: 'M15 6l-6 6 6 6', next: 'M9 6l6 6-6 6', down: 'M6 9l6 6 6-6', arrow: 'M4 12h16m-5-5 5 5-5 5', clear: 'M6 6l12 12M6 18L18 6' }[name]}"/></svg>`;
const peDate = (s) => new Date(s + 'T12:00:00Z');
const peISO = (d) => d.toISOString().slice(0, 10);
function peShift(s, delta) {
    let d = peDate(s);
    d.setUTCDate(d.getUTCDate() + delta);
    return peISO(d);
}
const pePad = (n) => String(n).padStart(2, '0');
const peLabel = (s) => s ? Number(s.slice(8)) + ' ' + peShort[Number(s.slice(5, 7)) - 1] + ' ' + s.slice(0, 4) : t('pages.pe.date');
const peMinutes = (s) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const peHH = (n) => pePad(Math.floor(n / 60)) + ':' + pePad(n % 60);
export function periodText(p) {
    if (p.nil)
        return t('pages.pe.none');
    const { from: a, to: b, timed, start, end } = p;
    if (!a && !b)
        return t('pages.anyPeriod');
    if (a === b)
        return peLabel(a) + (timed ? ' · ' + start + '–' + end : '');
    const x = a ? peLabel(a) + (timed ? ' ' + start : '') : '';
    const y = b ? peLabel(b) + (timed ? ' ' + end : '') : '';
    return x && y ? x + ' — ' + y : x ? t('pages.pe.sinceD', { v: x }) : t('pages.pe.untilD', { v: y });
}
export function periodPicker(box, f, initial, commit, placePopup) {
    const today = f.today || localStamp(new Date()).slice(0, 10);
    let stamps = null, values = [], latest = today, notice = '';
    const days = new Map();
    const isEmpty = f.nullable;
    const p = { period: true, from: '', to: '', timed: false, start: '00:00', end: '23:59', nil: false, ...initial };
    let touched = false;
    box.addEventListener('pointerdown', () => (touched = true));
    box.addEventListener('keydown', () => (touched = true));
    let month = (p.from || p.to || latest).slice(0, 7) + '-01', next = '', choosing = false, year = Number(month.slice(0, 4));
    const one = (s) => box.querySelector(s), many = (s) => [...box.querySelectorAll(s)];
    const quick = [
        [pageText('pages.dist.today'), 0],
        [pageText('pages.dist.yesterday'), -1],
        [pageText('pages.pe.d7'), 7],
        [pageText('pages.pe.d30'), 30],
    ];
    const preset = (n) => [peShift(today, n > 0 ? 1 - n : n), peShift(today, n < 0 ? -1 : 0)];
    box.classList.add('pe');
    if (f.singleDay) {
        box.append(node('<div class="pe-cal"></div>'));
        calendar();
        placePopup();
        return;
    }
    const heading = one('.ft-heading b');
    if (heading)
        heading.innerHTML =
            peIcon('date', 17) +
                ' ' +
                (f.title === 'Время' ? pageText('pages.pe.changes') : f.title === 'Когда' ? pageText('pages.pe.dateTime') : esc(f.title));
    const body = node(`<div class="pe-body"></div>`);
    box.append(body);
    const footer = node(`<div class="ft-end"><button class="btn btn-ghost btn-sm ft-r">${pageText('cards.phone.reset')}</button><button class="btn btn-sm btn-primary ft-apply" aria-live="polite"></button></div>`);
    box.append(footer);
    const accept = one('.ft-apply');
    one('.ft-r').onclick = () => commit(null);
    accept.onclick = () => {
        if (!accept.disabled)
            commit(p.from || p.to || p.nil ? p : null);
    };
    function select(a, b) {
        p.from = a;
        p.to = b;
        p.nil = false;
        month = (a || b || latest).slice(0, 7) + '-01';
    }
    const boundLabel = (day) => f.inline && day ? day.slice(8) + '.' + day.slice(5, 7) + '.' + day.slice(2, 4) : peLabel(day);
    function draw() {
        body.innerHTML = `<div class="pe-quick">${quick.map(([s, n]) => `<button data-span="${n}">${s}</button>`).join('')}</div>
 <div class="pe-dates">${['from', 'to'].map((side, j) => `<div class="pe-bound"><button data-bound="${side}" title="${peLabel(p[side])}"><small>${pageText(j ? 'pages.pe.to' : 'pages.pe.from')}</small><b>${boundLabel(p[side])}</b></button>${p[side] ? `<button data-clear-day="${side}" aria-label="${pageText(j ? 'pages.pe.dropTo' : 'pages.pe.dropFrom')}">${peIcon('clear', 13)}</button>` : ''}</div>`).join(peIcon('arrow'))}</div>
 <div class="pe-cal"></div>
 <div class="pe-legend"><span><i></i>${pageText('pages.pe.has')}</span><span class="pe-tip"></span></div>
 ${f.clock
            ? `<div class="pe-times">
 <div class="pe-time-line"><button class="pe-switch" aria-label="${pageText('pages.pe.refine')}" role="switch" aria-checked="${p.timed}">${peIcon('clock')} ${pageText('pages.pe.time')} <span></span></button>
 ${p.timed ? `<div class="pe-inputs">${['start', 'end'].map((key, j) => `<input class="input" inputmode="numeric" aria-label="${pageText(j ? 'pages.pe.endTime' : 'pages.pe.startTime')}" title="${pageText('pages.pe.timeHint')}" autocomplete="off" maxlength="5" data-time="${key}" value="${esc(p[key])}" ${!(j ? p.to : p.from) ? 'disabled' : ''}>`).join(peIcon('arrow', 14))}</div>` : `<span class="pe-all">${pageText('pages.pe.unlimited')}</span>`}</div>
 <div class="pe-plot"></div></div>`
            : ''}
 <div class="pe-error" role="alert"></div>
 ${isEmpty ? `<label class="reg-facet-opt pe-none"><input type="checkbox" ${p.nil ? 'checked' : ''}>${f.emptyLabel || pageText('pages.pe.noDate')}</label>` : ''}`;
        for (const b of many('[data-span]')) {
            const n = +b.dataset.span, [a, z] = preset(n);
            b.setAttribute('aria-pressed', String(!p.nil && p.from === a && p.to === z));
            b.onclick = () => {
                select(a, z);
                next = '';
                choosing = false;
                draw();
            };
        }
        for (const b of many('[data-bound]')) {
            const key = b.dataset.bound;
            b.parentElement.classList.toggle('marked', next === key);
            b.onclick = () => {
                next = next === key ? '' : key;
                month = (p[key] || p.from || p.to || latest).slice(0, 7) + '-01';
                choosing = false;
                draw();
            };
        }
        for (const b of many('[data-clear-day]'))
            b.onclick = () => {
                const key = b.dataset.clearDay;
                p[key] = '';
                next = key;
                if (!p.to && !p.from) {
                    p.timed = false;
                    next = '';
                }
                draw();
            };
        if (isEmpty)
            one('.pe-none input').onchange = (e) => {
                select('', '');
                p.nil = e.target.checked;
                p.timed = false;
                next = '';
                draw();
            };
        if (f.clock) {
            one('.pe-switch').onclick = () => {
                if (!p.from && !p.to)
                    select(latest, latest);
                p.timed = !p.timed;
                draw();
                if (p.timed && !f.inline)
                    one('[data-time]:enabled')?.select();
            };
            for (const input of many('[data-time]')) {
                const key = input.dataset.time;
                input.onfocus = () => input.select();
                input.oninput = () => {
                    let v = input.value.replace(/[^0-9:]/g, '');
                    if (/^\d{3,4}$/.test(v))
                        v = v.slice(0, 2) + ':' + v.slice(2);
                    if (v !== input.value)
                        input.value = v;
                    if (/^\d:\d\d$/.test(v))
                        v = '0' + v;
                    p[key] = v;
                    update();
                };
                input.onblur = () => {
                    if (valid(p[key]))
                        input.value = p[key];
                };
                input.onkeydown = (e) => {
                    if (!['ArrowUp', 'ArrowDown'].includes(e.key))
                        return;
                    e.preventDefault();
                    const hh = input.selectionEnd <= 2, base = valid(p[key]) ? peMinutes(p[key]) : 0;
                    p[key] = input.value = peHH(Math.min(1439, Math.max(0, base + (hh ? 60 : 1) * (e.key === 'ArrowUp' ? 1 : -1))));
                    input.setSelectionRange(hh ? 0 : 3, hh ? 2 : 5);
                    update();
                };
            }
            if (p.timed && p.from && p.to === p.from)
                plot();
        }
        calendar();
        update();
        placePopup();
    }
    function calendar() {
        const place = one('.pe-cal');
        const m = peDate(month), y = m.getUTCFullYear(), mi = m.getUTCMonth();
        const nav = (label) => `<div class="pe-grid-h"><button class="pe-prev" aria-label="${pageText('pages.pe.back')}">${peIcon('prev')}</button>${label}<button class="pe-next" aria-label="${pageText('pages.pe.forward')}">${peIcon('next')}</button></div>`;
        if (choosing) {
            place.innerHTML =
                nav(`<div class="pe-year"><input class="input" type="text" inputmode="numeric" aria-label="${pageText('pages.pe.year')}" maxlength="4" value="${esc(year)}"></div>`) +
                    `<div class="pe-months">${peMonths.map((v, j) => `<button data-month="${j}" aria-label="${v}" class="${y === year && j === mi ? 'on' : ''}">${f.inline ? v.slice(0, 3) : v}</button>`).join('')}</div><button class="pe-back">${pageText('pages.pe.calendar')}</button>`;
            const yr = one('.pe-year input');
            yr.onfocus = () => yr.select();
            yr.oninput = () => {
                if (/^[1-9]\d{3}$/.test(yr.value) && +yr.value <= 9998)
                    year = +yr.value;
                many('[data-month]').forEach((b) => (b.disabled = !/^[1-9]\d{3}$/.test(yr.value) || +yr.value > 9998));
            };
            one('.pe-back').onclick = () => {
                choosing = false;
                calendar();
                placePopup();
            };
            for (const b of many('[data-month]'))
                b.onclick = () => {
                    month = year + '-' + pePad(+b.dataset.month + 1) + '-01';
                    choosing = false;
                    calendar();
                    placePopup();
                };
        }
        else {
            const first = peShift(month, -((m.getUTCDay() + 6) % 7));
            const nextMonth = new Date(Date.UTC(y, mi + 1, 1, 12));
            const count = Math.max(35, Math.ceil((nextMonth - peDate(first)) / 86400000 / 7) * 7);
            place.innerHTML =
                nav(`<button class="pe-title">${peMonths[mi]} ${y} ${peIcon('down', 14)}</button>`) +
                    `<div class="pe-grid-g">${t('pages.pe.week')
                        .split(' ')
                        .map((s) => '<span>' + s + '</span>')
                        .join('')}${Array.from({ length: count }, (_, j) => {
                        const d = peShift(first, j), n = days.get(d) || 0;
                        return `<button class="${d.slice(0, 7) !== month.slice(0, 7) ? 'outside ' : ''}${n ? 'has-data ' : ''}${d === today ? 'today' : ''}" title="${peLabel(d)}${stamps ? ' · ' + pageText('pages.pe.records', { n }) : ''}" aria-label="${peLabel(d)}" data-day="${d}">${+d.slice(-2)}</button>`;
                    }).join('')}</div>`;
            one('.pe-title').onclick = () => {
                year = y;
                choosing = true;
                calendar();
                placePopup();
            };
            const paint = (a, b) => {
                if (a && b && a > b)
                    [a, b] = [b, a];
                for (const el of many('[data-day]')) {
                    const day = el.dataset.day;
                    el.classList.toggle('edge', day === a || day === b);
                    el.classList.toggle('inside', !!a && !!b && day > a && day < b);
                    el.setAttribute('aria-pressed', String(day === p.from || day === p.to));
                }
            };
            paint(p.from, p.to);
            for (const b of many('[data-day]')) {
                const day = b.dataset.day;
                if (f.singleDay) {
                    b.disabled = !!f.min && day < f.min;
                    b.onclick = () => commit(day);
                    continue;
                }
                b.onpointerenter = () => {
                    if (next === 'to' && p.from)
                        paint(p.from, day);
                    if (next === 'from' && p.to)
                        paint(day, p.to);
                };
                b.onclick = () => {
                    if (next) {
                        p[next] = day;
                        if (p.from && p.to && p.from > p.to)
                            [p.from, p.to] = [p.to, p.from];
                        next = '';
                    }
                    else {
                        p.from = p.to = day;
                        next = 'to';
                    }
                    p.nil = false;
                    month = day.slice(0, 7) + '-01';
                    draw();
                    one('[data-day="' + day + '"]')?.focus({ preventScroll: true });
                };
            }
            one('.pe-grid-g').onpointerleave = () => paint(p.from, p.to);
        }
        for (const delta of [-1, 1]) {
            one(delta < 0 ? '.pe-prev' : '.pe-next').onclick = () => {
                if (choosing)
                    year = Math.max(1000, Math.min(9998, year + delta));
                else if (!((y === 1000 && mi === 0 && delta < 0) || (y === 9998 && mi === 11 && delta > 0)))
                    month = peISO(new Date(Date.UTC(y, mi + delta, 1, 12)));
                calendar();
                placePopup();
            };
        }
    }
    function valid(s) {
        return /^([01]\d|2[0-3]):[0-5]\d$/.test(s);
    }
    function update() {
        const err = !p.timed
            ? ''
            : (p.from && !valid(p.start)) || (p.to && !valid(p.end))
                ? t('pages.pe.badTime')
                : p.from === p.to && p.start > p.end
                    ? t('pages.pe.badOrder')
                    : '';
        one('.pe-error').textContent = err;
        const count = stamps?.reduce((n, v) => n + Number(periodIncludes(p.from || p.to || p.nil ? p : null, v)), 0);
        one('.pe-legend span').hidden = !stamps;
        accept.disabled = !!err;
        const action = t('cards.apply');
        accept.textContent = err || count == null ? action : action + ' · ' + count;
        one('.pe-tip').textContent = notice || tip();
        function tip() {
            return next === 'to' && p.from === p.to
                ? t('pages.pe.tipSecond')
                : next === 'to'
                    ? t('pages.pe.tipEnd')
                    : next === 'from'
                        ? t('pages.pe.tipStart')
                        : p.from && p.to && p.from !== p.to
                            ? t('pages.pe.days', { n: (peDate(p.to) - peDate(p.from)) / 86400000 + 1 })
                            : p.from && p.to && stamps
                                ? t('pages.pe.perDay', { n: days.get(p.from) || 0 })
                                : t('pages.pe.tip');
        }
        const track = one('.pe-track');
        if (!track)
            return;
        let a = valid(p.start) ? peMinutes(p.start) : 0, b = valid(p.end) ? peMinutes(p.end) : 1439;
        track.style.setProperty('--a', (a / 1439) * 100 + '%');
        track.style.setProperty('--b', (b / 1439) * 100 + '%');
        for (const bar of many('[data-hour]'))
            bar.classList.toggle('hot', +bar.dataset.hour * 60 <= b && +bar.dataset.hour * 60 + 59 >= a);
        for (const h of many('[role=slider]')) {
            h.setAttribute('aria-valuenow', h.dataset.thumb === 'start' ? a : b);
            h.setAttribute('aria-valuetext', p[h.dataset.thumb]);
        }
    }
    function plot() {
        const counts = Array(24).fill(0);
        for (const d of values)
            if (d.startsWith(p.from + 'T'))
                counts[+d.slice(11, 13)]++;
        const max = Math.max(1, ...counts);
        const wrap = one('.pe-plot');
        wrap.innerHTML = `<div class="pe-hour-tip">${pageText(f.inline ? 'pages.pe.hourInline' : 'pages.pe.hourTip')}</div><div class="pe-hist">${counts.map((n, j) => `<button data-hour="${j}" title="${pePad(j)}:00–${pePad(j)}:59${stamps ? ' · ' + pageText('pages.pe.records', { n }) : ''}" aria-label="${pageText('pages.pe.hour', { n: j })}" style="--bar:${n ? 6 + (19 * n) / max : 3}px"></button>`).join('')}</div><div class="pe-track"><i></i>${['start', 'end'].map((s, j) => `<button data-thumb="${s}" aria-label="${pageText(j ? 'pages.pe.rangeEnd' : 'pages.pe.rangeStart')}" role="slider" aria-valuemin="0" aria-valuemax="1439"></button>`).join('')}</div><div class="pe-labels"><span>00</span><span>06</span><span>12</span><span>18</span><span>24</span></div>`;
        const set = (key, value) => {
            if (key === 'start' && valid(p.end))
                value = Math.min(value, peMinutes(p.end));
            if (key === 'end' && valid(p.start))
                value = Math.max(value, peMinutes(p.start));
            p[key] = peHH(Math.max(0, Math.min(1439, value)));
            one('[data-time="' + key + '"]').value = p[key];
            update();
        };
        const hint = one('.pe-hour-tip'), normal = hint.textContent;
        for (const b of many('[data-hour]')) {
            const v = +b.dataset.hour * 60;
            b.onpointerenter = b.onfocus = () => {
                hint.textContent = peHH(v) + '–' + peHH(v + 59) + (stamps ? ' · ' + t('pages.pe.records', { n: counts[+b.dataset.hour] }) : '');
            };
            b.onpointerleave = b.onblur = () => {
                hint.textContent = normal;
            };
            b.onclick = () => {
                p.start = peHH(v);
                p.end = peHH(v + 59);
                draw();
            };
        }
        const track = one('.pe-track');
        let drag = null;
        const move = (e) => {
            if (!drag)
                return;
            const rect = track.getBoundingClientRect();
            const v = Math.round(((e.clientX - rect.left) / rect.width) * 288) * 5;
            set(drag, v);
        };
        track.onpointerdown = (e) => {
            const rect = track.getBoundingClientRect(), pos = (1440 * (e.clientX - rect.left)) / rect.width;
            drag =
                e.target.dataset.thumb ||
                    (Math.abs(pos - peMinutes(p.start)) <= Math.abs(pos - peMinutes(p.end)) ? 'start' : 'end');
            track.setPointerCapture(e.pointerId);
            if (!e.target.dataset.thumb)
                move(e);
        };
        track.onpointermove = move;
        track.onlostpointercapture = () => (drag = null);
        for (const b of many('[data-thumb]'))
            b.onkeydown = (e) => {
                const shift = {
                    ArrowRight: 1,
                    ArrowLeft: -1,
                    ArrowUp: 1,
                    ArrowDown: -1,
                    PageUp: 60,
                    PageDown: -60,
                    Home: -1440,
                    End: 1440,
                }[e.key];
                if (!shift)
                    return;
                e.preventDefault();
                set(b.dataset.thumb, peMinutes(p[b.dataset.thumb]) + shift * (e.shiftKey ? 5 : 1));
            };
    }
    box.onkeydown = (e) => {
        if (e.key === 'Enter' && e.target.matches('[data-time]') && !accept.disabled) {
            e.preventDefault();
            accept.click();
        }
    };
    draw();
    if (f.load)
        f.load()
            .then((rows) => {
            if (!box.isConnected || f.signal?.aborted)
                return;
            if (!rows) {
                notice = t('pages.pe.narrow');
                update();
                return;
            }
            stamps = rows.map((x) => localStamp(f.read(x)));
            values = stamps.filter(Boolean);
            for (const s of values) {
                const d = s.slice(0, 10);
                days.set(d, (days.get(d) || 0) + 1);
            }
            latest = [...days.keys()].sort().at(-1) || today;
            if (!touched && !p.from && !p.to)
                month = latest.slice(0, 7) + '-01';
            if (!choosing)
                calendar();
            if (one('.pe-track'))
                plot();
            update();
            placePopup();
        })
            .catch(() => {
            if (box.isConnected && !f.signal?.aborted) {
                notice = t('pages.pe.noActivity');
                update();
            }
        });
}
