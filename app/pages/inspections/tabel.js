// Табель осмотрщиков — выгрузка xlsx на один лист (запись графа
// tabel-osmotrschikov-vygruzka-xlsx-na-odin-list-setka-osmotrschik-dni-i; пользователь 04.12.2026: «выгрузки табелей
// по всем осмотрщикам. И по отдельности на каждого. С деталями. Все на 1 странице файла»; «Вкладка выезды и есть тот
// табель»).
//
// Табель — то же, что вкладка «Выезды» карточки осмотрщика (stats.js, calendarHTML; данные — tripsMonth): по дню —
// осмотрено, назначено, просрочено (объекты, ОИ, снимки), отсутствие, работа вне выездов, план месяца. Ответы
// пользователя 04.12.2026:
//   * вид — «Сетка + детали»: вверху сетка «осмотрщик × дни» (строка отметки дня и строка выездов) с итогами,
//     ниже на том же листе — блок по каждому осмотрщику день за днём;
//   * отработанный день (Р) — «Рабочий по графику»: день графика без отсутствия, даже без выездов; работа дома,
//     командировка, осмотр для партнёров — своими отметками (и тоже отработанный день); отпуск — оплачиваемый (ОТ)
//     или без сохранения зарплаты (ДО);
//   * период — «Любой период» (выбор периода «Статистики» и «Итогов»); у осмотрщика во вкладке «Выезды» — месяц
//     календаря.
// Дни после сегодняшнего — как в календаре: назначения, отсутствия и работа вне выездов видны, в итоги не входят.

import { XSheet, XS, XC, BD, xs, stamp } from '../../kernel/xlsx.js';
import { profileOf, absenceOn, activitiesOn, activityKind, absenceLabel, dayReport, reportTime, planOf, WEEKDAYS } from '../../kernel/inspections.js';
import { tripsOfDay, dayOf } from './model.js';

const pad2 = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
const ddmm = (iso) => `${iso.slice(8, 10)}.${iso.slice(5, 7)}`;
const ddmmyyyy = (iso) => iso.split('-').reverse().join('.');
export const weekday = (iso) => { const d = new Date(iso + 'T00:00:00').getDay(); return d === 0 ? 7 : d; };
export const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const daysBetween = (from, to) => {
  const out = [];
  for (const d = new Date(from + 'T00:00:00'); isoOf(d) <= to; d.setDate(d.getDate() + 1)) out.push(isoOf(d));
  return out;
};

// Отметки дня: код, подпись для условных обозначений, цвета; work — день отработан, out — работа вне выездов.
export const MARKS = {
  work: { code: 'Р', label: 'рабочий день', fill: XC.white, color: XC.ink, work: true },
  home: { code: 'Д', label: 'работа дома', fill: XC.blue50, color: XC.blue700, work: true, out: true },
  trip: { code: 'К', label: 'командировка', fill: XC.violet50, color: XC.violet700, work: true, out: true },
  partner: { code: 'ПТ', label: 'осмотр для партнёров', fill: XC.blue100, color: XC.blue700, work: true, out: true },
  off: { code: 'В', label: 'выходной', fill: XC.slate50, color: XC.muted },
  vacation: { code: 'ОТ', label: 'отпуск оплачиваемый', fill: XC.teal50, color: XC.teal700 },
  unpaid: { code: 'ДО', label: 'отпуск без сохранения зарплаты', fill: XC.slate50, color: XC.teal700 },
  sick: { code: 'Б', label: 'больничный', fill: XC.red50, color: XC.red600 },
  other: { code: 'Др', label: 'другое отсутствие', fill: XC.amber50, color: XC.amber700 },
  none: { code: '—', label: 'не в штате', fill: XC.white, color: XC.dim },
};
const ABSENCE_MARK = { vacation: 'vacation', unpaid: 'unpaid', dayoff: 'off', sick: 'sick', other: 'other' };
// Выезды дня — цвета календаря «Выезды»: осмотрено, назначено, просрочено.
export const TRIP = { done: { label: 'осмотрено', color: XC.teal700 }, plan: { label: 'назначено', color: XC.blue700 }, late: { label: 'просрочено', color: XC.red600 } };

// Отметка дня осмотрщика: не в штате → отсутствие → работа вне выездов → график.
export function dayMark(name, iso) {
  const p = profileOf(name);
  if ((p.startDate && iso < p.startDate) || (p.fired && (!p.firedDate || iso >= p.firedDate))) {
    return { key: 'none', note: p.startDate && iso < p.startDate ? `работает с ${ddmmyyyy(p.startDate)}` : 'уволен' };
  }
  const ab = absenceOn(name, iso);
  if (ab) return { key: ABSENCE_MARK[ab.kind] || 'other', note: [absenceLabel(ab.kind), ab.note].filter(Boolean).join(': ') };
  const act = activitiesOn(name, iso)[0];
  if (act && MARKS[act.kind]) {
    return { key: act.kind, note: [activityKind(act.kind).label, act.region, act.address, act.project, act.object, act.time, act.note].filter(Boolean).join(' · ') };
  }
  return p.schedule.days.includes(weekday(iso)) ? { key: 'work', note: '' } : { key: 'off', note: 'выходной по графику' };
}

// День осмотрщика: отметка, выезды (как в календаре), отчёты, пробег.
function dayRow(all, name, iso, today) {
  const m = dayMark(name, iso);
  const past = iso <= today;
  const d = past ? dayReport(name, iso) : null;
  const trips = tripsOfDay(all, name, iso);
  const by = { done: [], plan: [], late: [] };
  trips.forEach((t) => by[t.kind].push(t));
  const oiOf = (t) => (t.a.oiIds && t.a.oiIds.length) || 1;
  const plan = planOf(name, iso);
  return {
    iso, m, d, past, by,
    trips: trips.map((t) => ({ kind: t.kind, title: (t.s && t.s.title) || t.a.ocId, oi: oiOf(t), photos: t.photos || 0 })),
    oi: by.done.reduce((n, t) => n + oiOf(t), 0),
    photos: by.done.reduce((n, t) => n + (t.photos || 0), 0),
    morning: d && d.morning ? `${reportTime(d.morning.at)}${d.late ? ' поздно' : ''}` : d && d.missingMorning ? 'не сдан' : '',
    evening: d && d.evening ? `${d.eveningLate ? ddmm(dayOf(d.evening.at)) + ' ' : ''}${reportTime(d.evening.at)}` : d && d.missingEvening ? 'не сдан' : '',
    missed: d ? (d.missingMorning ? 1 : 0) + (d.missingEvening ? 1 : 0) : 0,
    note: [m.note, plan && plan.region ? `план месяца: ${[plan.region, plan.district, plan.institutions].filter(Boolean).join(', ')}` : '',
      d && d.taxi ? `такси${d.taxiReason ? `: ${d.taxiReason}` : ''}` : ''].filter(Boolean).join(' · '),
  };
}

// Итоги строки сетки — по дням до сегодняшнего включительно.
export const TOTALS = [
  ['Отработано дней', (t) => t.work], ['из них вне выездов', (t) => t.out], ['Выходных', (t) => t.off], ['Отпуск оплачиваемый', (t) => t.vacation], ['Отпуск без сохранения', (t) => t.unpaid],
  ['Больничный', (t) => t.sick], ['Другое отсутствие', (t) => t.other], ['Осмотрено объектов', (t) => t.done], ['ОИ', (t) => t.oi],
  ['Снимков', (t) => t.photos], ['Просрочено выездов', (t) => t.late], ['Пробег, км', (t) => t.km], ['Отчётов не сдано', (t) => t.missed],
];
const KM = TOTALS.findIndex(([l]) => l === 'Пробег, км');
function totalsOf(rows) {
  const t = { work: 0, out: 0, off: 0, vacation: 0, unpaid: 0, sick: 0, other: 0, done: 0, oi: 0, photos: 0, late: 0, km: 0, missed: 0 };
  rows.filter((r) => r.past).forEach((r) => {
    const mk = MARKS[r.m.key];
    if (mk.work) t.work++;
    if (mk.out) t.out++;
    if (r.m.key in t && r.m.key !== 'work') t[r.m.key]++;
    t.done += r.by.done.length;
    t.oi += r.oi;
    t.photos += r.photos;
    t.late += r.by.late.length;
    t.km += (r.d && r.d.km) || 0;
    t.missed += r.missed;
  });
  t.km = Math.round(t.km * 10) / 10;
  return t;
}

// Данные табеля — общие для листа xlsx и табеля на экране («Люди → Все осмотрщики → Табель»; пользователь 05.12.2026:
// «табель оформить как в excel отчет»): дни периода, по осмотрщику — строки дней и итоги.
export function tabelData(all, names, period, today = isoOf(new Date())) {
  const days = daysBetween(period.from, period.to);
  const data = names.map((name) => ({ name, rows: days.map((iso) => dayRow(all, name, iso, today)) }));
  data.forEach((p) => { p.t = totalsOf(p.rows); });
  return { days, data };
}

// Число в строке выездов: осмотренные; нет — просроченные; нет — назначенные (как в календаре «Выезды»).
export const tripCell = (x) => {
  const n = x.by.done.length || x.by.late.length || x.by.plan.length;
  const kind = x.by.done.length ? 'done' : x.by.late.length ? 'late' : 'plan';
  return [n || null, kind];
};

// Лист табеля. names — осмотрщики (один — табель осмотрщика); period — { from, to }.
export function tabelSheet(all, names, period, today = isoOf(new Date())) {
  const one = names.length === 1;
  const sh = new XSheet(one ? 'Табель' : 'Табель осмотрщиков');
  const { days, data } = tabelData(all, names, period, today);
  const D0 = 2;                       // первый столбец дней
  const T0 = D0 + days.length;        // первый столбец итогов
  const last = T0 + TOTALS.length - 1;

  // Ширины: имя — по самому длинному; столбец итога — по самому длинному слову подписи (слово не рвётся посередине).
  const longWord = (s) => Math.max(...s.split(/[\s,]+/).map((w) => w.length));
  sh.width(0, 11).width(1, Math.max(26, Math.ceil(Math.max(...names.map((n) => n.length)) * 1.05 + 4)));
  days.forEach((x, i) => sh.width(D0 + i, 3.8));
  TOTALS.forEach(([label], i) => sh.width(T0 + i, Math.max(i === KM ? 12 : 8, longWord(label) + 2)));

  // Шапка листа.
  let r = 0;
  const title = one ? `Табель осмотрщика: ${names[0]}` : 'Табель осмотрщиков';
  sh.box(r, 0, r, last, title, XS.title).height(r++, 28);
  sh.box(r, 0, r, last, `Период: ${ddmmyyyy(period.from)} — ${ddmmyyyy(period.to)} · дней: ${days.length}${one ? '' : ` · осмотрщиков: ${names.length}`} · выгружено: ${stamp()}`, XS.sub).height(r++, 16);
  const legend = Object.values(MARKS).map((m) => `${m.code} — ${m.label}`).join('   ');
  sh.box(r, 0, r, last, `Отметка: ${legend}. Отработанный день — рабочий по графику без отсутствия и работа вне выездов (Д, К, ПТ). `
    + 'Выезды: число осмотренных объектов (зелёное); нет осмотренных — просроченные (красное) или назначенные (синее). '
    + `Выгружены данные в период с ${ddmmyyyy(period.from)} по ${ddmmyyyy(period.to < today ? period.to : today)}.`, XS.note).height(r++, 30);
  sh.height(r++, 8);

  // --- сетка: на осмотрщика две строки — отметка дня и выезды ---
  sh.box(r, 0, r, last, 'Сводка по дням', XS.section).height(r++, 22);
  const h0 = r;
  sh.box(h0, 0, h0 + 2, 0, '№', XS.head).box(h0, 1, h0 + 2, 1, 'Осмотрщик', XS.head);
  const weekend = (iso) => weekday(iso) >= 6;
  const headDay = (iso) => xs(XS.head, { sz: 8.5 }, weekend(iso) ? { fill: XC.slate700 } : {}, iso === today ? { fill: XC.teal700 } : {});
  let i0 = 0;
  days.forEach((iso, i) => {
    if (i === days.length - 1 || days[i + 1].slice(0, 7) !== iso.slice(0, 7)) {
      const span = i - i0 + 1;
      const mname = MONTHS[+iso.slice(5, 7) - 1];
      sh.box(h0, D0 + i0, h0, D0 + i, span >= 4 ? `${mname} ${iso.slice(0, 4)}` : mname.slice(0, 3), xs(XS.head, { sz: 9 }));
      i0 = i + 1;
    }
  });
  days.forEach((iso, i) => {
    sh.set(h0 + 1, D0 + i, +iso.slice(8, 10), headDay(iso));
    sh.set(h0 + 2, D0 + i, WEEKDAYS[weekday(iso) - 1], xs(headDay(iso), { sz: 7.5, b: false }));
  });
  TOTALS.forEach(([label], i) => sh.box(h0, T0 + i, h0 + 2, T0 + i, label, xs(XS.head, { sz: 8.5 })));
  sh.height(h0, 18).height(h0 + 1, 16).height(h0 + 2, 14);
  r = h0 + 3;
  const markStyle = (key, fill, future) => xs({ b: key !== 'work', sz: 9, h: 'center', v: 'center', bd: BD.grid },
    { fill: key === 'work' ? fill : MARKS[key].fill, color: MARKS[key].color }, future ? { i: true, b: false, color: XC.dim } : {});
  data.forEach((p, k) => {
    const fill = k % 2 ? XC.zebra : XC.white;
    const zf = { fill };
    sh.box(r, 0, r + 1, 0, k + 1, xs(XS.num, zf, { h: 'center', indent: 0 }));
    sh.box(r, 1, r + 1, 1, p.name, xs(XS.text, zf));
    p.rows.forEach((x, i) => {
      sh.set(r, D0 + i, MARKS[x.m.key].code, markStyle(x.m.key, fill, !x.past));
      const [n, kind] = tripCell(x);
      sh.set(r + 1, D0 + i, n, xs({ sz: 8.5, b: true, h: 'center', v: 'center', bd: BD.grid, fill, color: TRIP[kind].color }, !x.past && kind === 'plan' ? { i: true } : {}));
    });
    TOTALS.forEach(([, get], i) => { const v = get(p.t); sh.box(r, T0 + i, r + 1, T0 + i, v || null, xs(XS.num, zf, i === 0 ? { b: true } : {}, i === KM ? { fmt: 'dec' } : {})); });
    sh.height(r, 16).height(r + 1, 14);
    r += 2;
  });
  if (!one) {
    // Итого: по дню — сколько осмотрщиков отработали; по итогам — суммы.
    sh.set(r, 0, null, XS.total).set(r, 1, 'Итого', XS.total);
    days.forEach((iso, i) => {
      const n = data.filter((p) => MARKS[p.rows[i].m.key].work).length;
      sh.set(r, D0 + i, iso <= today ? n : null, xs(XS.total, { h: 'center', sz: 8.5, indent: 0 }));
    });
    TOTALS.forEach(([, get], i) => sh.set(r, T0 + i, data.reduce((n, p) => n + (get(p.t) || 0), 0) || null, xs(XS.total, { h: 'right' }, i === KM ? { fmt: 'dec' } : {})));
    sh.height(r++, 18);
    sh.box(r, 0, r, last, 'В строке «Итого» под днями — сколько осмотрщиков отработали день.', XS.note).height(r++, 16);
  }
  sh.height(r++, 12);

  // --- детали: блок на осмотрщика, день за днём ---
  // Поля деталей ложатся на столбцы сетки (лист один): поле занимает столько узких столбцов дней, сколько ему нужно
  // по ширине; не хватает столбцов (короткий период) — лист расширяется вправо.
  // Ширина поля — не меньше самого длинного слова подписи; «Объекты» начинаются со столбца имени.
  const FIELDS = [['Объекты', 60], ['Отметка', 0], ['Осмотрено', 0], ['Назначено', 0], ['Просрочено', 0], ['ОИ', 6], ['Снимков', 0],
    ['Утренний отчёт', 0], ['Вечерний отчёт', 0], ['Пробег, км', 9], ['Литры', 0], ['Примечание', 30]]
    .map(([l, w]) => [l, Math.max(w, longWord(l) + 2)]);
  const NOTE = FIELDS.length - 1;
  const spans = [];
  let c = 1;
  FIELDS.forEach(([, need], fi) => {
    const s0 = c;
    let acc = 0;
    while (acc < need * 0.92 || (fi === NOTE && c <= last)) {
      if (sh.widths[c] === undefined) sh.width(c, Math.max(4, need - acc));
      acc += sh.widths[c];
      c++;
    }
    spans.push([s0, c - 1]);
  });
  const end = Math.max(last, c - 1);
  const wOf = ([a, b]) => { let w = 0; for (let j = a; j <= b; j++) w += sh.widths[j] || 0; return w; };
  const wNote = wOf(spans[NOTE]);
  const wObj = wOf(spans[0]);
  sh.box(r, 0, r, end, one ? 'Выезды по дням' : 'Выезды по дням — по осмотрщикам', XS.section).height(r++, 22);
  data.forEach((p) => {
    const t = p.t;
    sh.box(r, 0, r, end, `${p.name} — отработано дней: ${t.work}${t.out ? ` (вне выездов: ${t.out})` : ''} · осмотрено объектов: ${t.done} · ОИ: ${t.oi}`
      + `${t.late ? ` · просрочено: ${t.late}` : ''} · пробег: ${String(t.km).replace('.', ',')} км${t.missed ? ` · отчётов не сдано: ${t.missed}` : ''}`,
    xs(XS.section, { fill: XC.blue50, sz: 10.5 })).height(r++, 20);
    sh.set(r, 0, 'Дата', XS.head);
    FIELDS.forEach(([label], fi) => sh.box(r, spans[fi][0], r, spans[fi][1], label, xs(XS.head, { sz: 8.5 })));
    sh.height(r++, 26);
    p.rows.forEach((x, k) => {
      const fill = k % 2 ? XC.zebra : XC.white;
      const mk = MARKS[x.m.key];
      const quiet = (!mk.work && !x.trips.length) || !x.past;
      const tx = xs(XS.text, { fill }, quiet ? { color: XC.muted } : {});
      const nm = xs(XS.num, { fill });
      sh.set(r, 0, `${ddmm(x.iso)} ${WEEKDAYS[weekday(x.iso) - 1]}`, xs(tx, weekend(x.iso) ? { color: XC.muted } : {}, x.iso === today ? { b: true, color: XC.teal700 } : {}));
      const objs = x.trips.map((tr) => `${TRIP[tr.kind].label}: ${tr.title}${tr.kind === 'done' ? ` (ОИ ${tr.oi}${tr.photos ? `, снимков ${tr.photos}` : ''})` : ''}`);
      const vals = [objs.join('\n') || null, mk.code, x.by.done.length || null, x.by.plan.length || null, x.by.late.length || null, x.oi || null, x.photos || null,
        x.morning || null, x.evening || null, (x.d && x.d.km) ?? null, (x.d && x.d.litres) ?? null, x.note || null];
      vals.forEach((v, fi) => {
        const st = fi === 0 ? xs(tx, { wrap: true })
          : fi === 1 ? markStyle(x.m.key, fill, !x.past)
            : fi >= 2 && fi <= 4 ? xs(nm, { b: true, color: TRIP[['done', 'plan', 'late'][fi - 2]].color, h: 'center', indent: 0 })
              : typeof v === 'number' ? xs(nm, fi >= 9 ? { fmt: 'dec' } : {})
                : xs(tx, fi === NOTE ? { wrap: true } : { h: 'center', indent: 0 }, /не сдан|поздно/.test(String(v || '')) ? { color: XC.red600, b: true } : {});
        sh.box(r, spans[fi][0], r, spans[fi][1], v, st);
      });
      const per = (s, w) => Math.max(1, Math.ceil(s.length / Math.max(1, w * 1.1 - 3)));
      const ln = Math.max(per(x.note || '', wNote), objs.reduce((n, s) => n + per(s, wObj), 0));
      sh.height(r++, ln > 1 ? 13.5 * Math.min(ln, 12) + 3 : 17);
    });
    sh.height(r++, 10);
  });
  sh.landscape = true;
  sh.footer = title;
  return sh;
}

// Период месяца «ГГГГ-ММ» — для табеля из вкладки «Выезды».
export const monthPeriod = (ym) => {
  const [y, m] = ym.split('-').map(Number);
  return { from: `${ym}-01`, to: isoOf(new Date(y, m, 0)) };
};

// Имя файла — латиницей, как у остальных выгрузок.
const LAT = { а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'c', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya', ң: 'n', ө: 'o', ү: 'u' };
const lat = (t) => [...String(t).toLowerCase()].map((ch) => (ch in LAT ? LAT[ch] : /[a-z0-9]/.test(ch) ? ch : '-')).join('').replace(/-+/g, '-').replace(/^-|-$/g, '');
export const tabelFile = (names, period) => `tabel_${names.length === 1 ? lat(names[0].split(' ')[0]) : 'vse'}_${period.from}_${period.to}.xlsx`;
