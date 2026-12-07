// Демо «Дел на сегодня» регионала (пользователь 07.12.2026: «И добавь для каждого блока неактивного свои события. Ибо это
// макет. Надо видеть что где и как»; «Добавь пожалуйста в каждый неактивный раздел записи»; «не по 1 строке... Мне нужно
// увидеть это в рабочем режиме»).
//
// Досевается при открытии экрана регионалов — после сбора сохранённого: демо-строки, которые пользователь уже правил
// (разобрал запрос, принял скан, поменял профиль), перекрывают засев, и разделы пустели. В каждом разделе — по три дела
// (сведения о людях — по числу осмотрщиков), на осмотрщиков, закреплённых за вошедшим (профиль, «Ответственное лицо»),
// по разным объектам. У каждого дела — своя метка (demoTd или постоянный id): разобранное пользователем (строка с меткой
// правлена) повторно не заводится, и раздел пустеет, как в работе. Правленные пользователем строки без метки не
// трогаются; добавленное — исходный вид, а не правка (adoptBaseline): в файл правок не пишется. Тумблер «Тестовые данные»
// выключен — досева нет.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: демо нет — дела выводятся из настоящих событий.
import { session } from './session.js';
import { testDataOn } from './testData.js';
import { adoptBaseline, editedRow } from './persist.js';
import { sortedTypes, getType } from './registry.js';
import { stepOf } from './status/flow.js';
import { demoRows, isLive, assignmentsOf, logEvent } from './inspections.js';
import { allDocRequests } from './docRequests.js';
import { resultsOf, allResults } from './inspectionResults.js';
import { demoScanPage } from './inspectionsDemo.js';

const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const dayK = (k) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + k); return d; };
const isoK = (k) => isoOf(dayK(k));
const atK = (k, h, m = 0) => { const d = dayK(k); d.setHours(h, m, 0, 0); return d.toISOString(); };
const workday = (d) => d.getDay() !== 0 && d.getDay() !== 6;
const BY = 'Региональный менеджер (демо)';
const COD = 'Оператор ЦОД (демо)';
const N = 3;
const range = (n) => Array.from({ length: n }, (_, i) => i);

let done = false;
export function ensureTodayDemo() {
  if (done || !testDataOn()) return;
  done = true;
  try { topUp(); } catch (e) { console.warn('Демо дел регионала не собрано', e); }
}

function topUp() {
  const me = session.state.person;
  const { assignments, events, profiles, reports, deadlines, cadRequests } = demoRows();
  const P = profiles.filter((p) => p && p.manager === me && !p.fired).map((p) => p.id).sort((a, b) => a.localeCompare(b, 'ru'));
  if (!P.length) return;
  const t0 = isoK(0);
  const since = isoK(-29);
  const free = (part, id) => !editedRow(part, id);
  const has = (list, id) => list.some((x) => x && x.id === id);
  const quiet = (part, row) => adoptBaseline(part, row);
  const mine = (a) => P.includes(a.person);
  const taken = new Set(assignments.filter((a) => a.demoTd).map((a) => a.id));
  const slotUsed = (slot) => assignments.some((a) => a.demoTd === slot);
  const freeA = (a) => !taken.has(a.id) && free('inspections.assignments', a.id);
  // Назначения людей — вперемешку по людям, чтобы дела раздела были у разных осмотрщиков.
  const mix = (list) => {
    const by = P.map((p) => list.filter((a) => a.person === p));
    const out = [];
    for (let i = 0; by.some((l) => l[i]); i++) by.forEach((l) => { if (l[i]) out.push(l[i]); });
    return out;
  };
  const waiting = assignments.filter((a) => mine(a) && a.state === 'assigned' && a.plannedAt).sort((x, y) => x.plannedAt.localeCompare(y.plannedAt));
  const future = () => mix(waiting.filter((a) => a.plannedAt > t0 && freeA(a)));
  const mark = (a, slot, patch) => { Object.assign(a, patch, { demoTd: slot }); taken.add(a.id); quiet('inspections.assignments', a); };

  // «Осмотрщики просят перенести выезд»: ближайшие выезды — на два рабочих дня позже, причины разные.
  const MOVES = [['Объект закрыт', 'учреждение на ремонте до конца недели'], ['Нет доступа', 'завхоз в отпуске, ключи только у него'],
    ['Другое', 'машина на ремонте до четверга']];
  range(N).forEach((i) => {
    const slot = `mv-${i}`;
    if (slotUsed(slot)) return;
    const a = future()[0];
    if (!a) return;
    const to = new Date(a.plannedAt + 'T00:00:00');
    to.setDate(to.getDate() + 2);
    while (!workday(to)) to.setDate(to.getDate() + 1);
    mark(a, slot, { moveReq: { date: isoOf(to), reason: MOVES[i][0], note: MOVES[i][1], from: a.plannedAt, by: a.person, at: atK(-1 + (i ? 1 : 0), 8 + i * 3, 10) } });
  });
  // «Назначено давно — осмотр не идёт»: дальние назначения — без даты, назначены 6–12 дней назад.
  range(N).forEach((i) => {
    const slot = `st-${i}`;
    if (slotUsed(slot)) return;
    const a = future().pop();
    if (a) mark(a, slot, { plannedAt: '', at: atK(-6 - i * 3, 15) });
  });
  // «Осмотр не состоялся»: выезды сегодня и прошедшие — нет доступа, закрыто, не на месте.
  const FAILS = ['Нет доступа — представитель учреждения не приехал, ключей у охраны нет', 'Объект закрыт — учреждение переехало, здание опечатано',
    'Не на месте — по адресу другой объект, учреждение не знает о переезде'];
  const failPool = mix(waiting.filter((a) => a.plannedAt <= t0 && freeA(a))).sort((x, y) => y.plannedAt.localeCompare(x.plannedAt)).concat(future());
  range(N).forEach((i) => {
    const id = `demo-ev-td-fl-${i}`;
    if (has(events, id)) return;
    const a = failPool.find((x) => !taken.has(x.id));
    if (!a) return;
    taken.add(a.id);
    const d = a.plannedAt <= t0 ? a.plannedAt : t0;
    const k = Math.round((new Date(d + 'T00:00:00') - dayK(0)) / 864e5);
    quiet('inspections.events', logEvent('outcome', a, { id, who: a.person, at: atK(k, 10 + i, 40), date: d, demo: true, text: FAILS[i] }));
  });
  // «Осмотр сдан неполным»: последние законченные осмотры.
  const PARTS = ['подвал затоплен — осмотрены только наземные этажи', 'кровля закрыта — ключ у подрядчика', 'склад во дворе опечатан, осмотрен снаружи'];
  const doneA = mix(assignments.filter((a) => mine(a) && a.state === 'done' && String(a.doneAt).slice(0, 10) >= since && !a.incomplete && freeA(a))
    .sort((x, y) => String(y.doneAt).localeCompare(String(x.doneAt))));
  range(N).forEach((i) => {
    const slot = `hd-${i}`;
    if (slotUsed(slot)) return;
    const a = doneA.find((x) => !taken.has(x.id));
    if (a) mark(a, slot, { incomplete: true, incompleteReason: PARTS[i] });
  });

  // Сведения о людях — по числу закреплённых осмотрщиков (профиль правлен пользователем — не трогаем).
  const prof = (p) => profiles.find((x) => x.id === p);
  const freeProf = (p) => { const x = prof(p); return x && free('inspections.people', p) ? x : null; };
  const FROMS = ['Сатыбалдиев Улан (демо)', 'Жээнбекова Айгуль (демо)', 'Сатыбалдиев Улан (демо)'];
  P.slice(0, N).forEach((p, i) => {
    const slot = `tr-${i}`;
    if (profiles.some((x) => (x.managerLog || []).some((l) => l.demoTd === slot))) return;
    const x = freeProf(p);
    if (!x) return;
    x.managerLog = [...(x.managerLog || []), { from: FROMS[i], to: me, at: atK(-1 - i * 4, 14, 20), by: 'Администратор (демо)', demoTd: slot }];
    quiet('inspections.people', x);
  });
  // Отсутствуют сегодня — все, кроме одного (кто-то должен работать); вид отсутствия разный.
  const AWAY = [['sick', 0, 1, 'больничный лист'], ['vacation', -3, 7, 'ежегодный отпуск'], ['dayoff', 0, 0, 'семейные обстоятельства']];
  P.slice(0, Math.max(1, Math.min(N, P.length - 1))).forEach((p, i) => {
    const id = `demo-ab-td-${i}`;
    if (profiles.some((x) => (x.absences || []).some((b) => b.id === id))) return;
    const x = freeProf(P[P.length - 1 - i]);
    if (!x) return;
    x.absences = [...(x.absences || []), { id, kind: AWAY[i][0], from: isoK(AWAY[i][1]), to: isoK(AWAY[i][2]), note: AWAY[i][3] }];
    quiet('inspections.people', x);
  });
  // Доверенность: истекает через 6 дней, сегодня, истекла 2 дня назад.
  [6, 0, -2].slice(0, P.length).forEach((k, i) => {
    const slot = `poa-${i}`;
    if (profiles.some((x) => x.demoTdPoa === slot)) return;
    const x = freeProf(P[i]);
    if (!x) return;
    Object.assign(x, { poaNumber: `${14 + i}/2026`, poaUntil: isoK(k), demoTdPoa: slot });
    quiet('inspections.people', x);
  });

  // Объекты.
  const S = sortedTypes().filter((t) => !t.manifest.statusFrom)
    .flatMap((t) => t.records.queryRecords({ filter: {}, offset: 0, limit: Number.MAX_SAFE_INTEGER }).rows.map((s) => ({ ...s, typeId: t.manifest.id })));
  const noAssign = (s) => !assignmentsOf(s.typeId, s.id, { live: false }).length;
  const bulk = (s) => /-b\d+$/.test(s.id);
  // «Досрочно направлены ЦОД — осмотрщик не назначен»: сгенерированные объекты «В заполнении» (засев не трогаем — на
  // нём проверки досрочного направления). Однажды отозванное или назначенное — место занято.
  const NOTES = ['учреждение просит осмотреть до конца месяца', 'объект готовят к передаче — нужен осмотр до сделки', ''];
  S.filter((s) => s.typeId === 'civil' && bulk(s) && s.status === 'В заполнении').slice(0, N).forEach((s, i) => {
    if (!free('records.civil', s.id) || !noAssign(s)) return;
    const rec = getType('civil').records.loadRecord(s.id);
    if (!rec || rec.early || (rec.earlyLog || []).length) return;
    const by = (rec.resp && rec.resp.cod) || COD;
    const at = atK(-1 - i, 11 + i, 5);
    rec.early = { state: 'sent', oiIds: [], note: NOTES[i], by, at, log: [{ kind: 'sent', text: 'весь объект', by, at }] };
    quiet('records.civil', rec);
  });
  // Прошедший крайний срок — у объектов, назначенных закреплённым осмотрщикам и ещё не осмотренных (раздел «Срок
  // осмотра прошёл»; срок ставится при назначении — пользователь 07.12.2026).
  const dlSeen = new Set(deadlines.map((d) => d.id));
  const liveDl = assignments.filter((a) => mine(a) && isLive(a) && !taken.has(a.id))
    .filter((a) => { const k = a.typeId + '|' + a.ocId; if (dlSeen.has(k)) return false; dlSeen.add(k); return true; });
  [['overA', [-2, -5, -9]]].forEach(([kind, ks]) => ks.forEach((k, i) => {
    const slot = `${kind}-${i}`;
    if (deadlines.some((d) => d.demoTd === slot)) return;
    const a = liveDl.shift();
    if (!a) return;
    const s = { typeId: a.typeId, id: a.ocId };
    const d = { id: s.typeId + '|' + s.id, date: isoK(k), by: BY, at: atK(-10, 10), demo: true, demoTd: slot };
    deadlines.push(d);
    quiet('inspections.deadlines', d);
  }));

  // Объекты в работе у закреплённых осмотрщиков — для запросов ЦОД, ответов Кадастра и сканов.
  const seen = new Set();
  const liveObjs = mix(assignments.filter((a) => mine(a) && isLive(a) && a.typeId !== 'vehicle' && a.typeId !== 'mechanisms'))
    .filter((a) => { const k = a.typeId + '|' + a.ocId; if (seen.has(k)) return false; seen.add(k); return true; });
  const recOf = (a) => { const t = getType(a.typeId); return t ? t.records.loadRecord(a.ocId) : null; };
  // «ЦОД просит получить документы на месте».
  const DQ = [
    ['для сверки площадей нужен свежий техпаспорт', [['Технический паспорт', 'последней инвентаризации'], ['Договор аренды', 'на часть помещений']]],
    ['', [['Госакт на земельный участок', 'копия заверенная']]],
    ['собственник сменился в 2024 г.', [['Решение о передаче', 'акимиат района'], ['Акт приёма-передачи', ''], ['Поэтажный план', '']]],
  ];
  range(N).forEach((i) => {
    const id = `dr-demo-td-${i}`;
    if (has(allDocRequests(), id)) return;
    const a = liveObjs[i];
    const rec = a && recOf(a);
    if (!rec) return;
    const at = atK(-i, 9 + i * 2, 30);
    const r = {
      id, no: allDocRequests().reduce((m, x) => Math.max(m, x.no || 0), 0) + 1, typeId: a.typeId, ocId: a.ocId,
      eni: rec.eni || '', inst: rec.institution || '', title: rec.address || rec.name || a.ocId, state: 'review',
      note: DQ[i][0], at, by: (rec.resp && rec.resp.cod) || COD, demo: true,
      rows: DQ[i][1].map(([type, note], j) => ({ id: `${id}-${j}`, kind: 'doc', type, no: '', date: '', issuer: '', note })),
      log: [{ at, by: COD, kind: 'create' }],
    };
    allDocRequests().unshift(r);
    quiet('inspections.docRequests', r);
  });
  // «Пришёл ответ Кадастра»: по запросу на осмотрщика — документы получены, ещё не разобраны.
  const CAD = ['Кадастровый план', 'Технический паспорт', 'Госакт на земельный участок'];
  P.slice(0, 2).forEach((p, pi) => {
    const id = `demo-cr-td-${pi}`;
    if (has(cadRequests, id)) return;
    const objs = liveObjs.filter((a) => a.person === p).slice(0, pi ? 1 : 2);
    if (!objs.length) return;
    const q = {
      id, no: cadRequests.reduce((m, x) => Math.max(m, x.no || 0), 0) + 1, person: p, kind: 'cadastre', due: isoK(3 + pi), note: '',
      at: atK(-4, 10), by: BY, demo: true,
      rows: objs.map((a, j) => {
        const rec = recOf(a) || {};
        const doc = CAD[(pi + j) % CAD.length];
        const name = `${rec.eni || ''} ${doc}`.trim();
        return { id: `${id}-${j}`, typeId: a.typeId, ocId: a.ocId, inst: rec.institution || '', eni: rec.eni || '', doc, note: '', result: 'got', scanDate: isoK(-1 - j),
          answer: j ? 'выписка от 2023 г.' : '', answeredAt: atK(-1 - j, 16), answeredBy: p,
          file: { name: `${name}.pdf`, attached: { name: `${name}.svg`, mime: 'image/svg+xml', kind: 'image', dataUrl: demoScanPage(doc, 1, 1), size: 1800 } } };
      }),
    };
    cadRequests.unshift(q);
    quiet('inspections.cadastre', q);
  });
  // «Скан вернули на пересъёмку».
  const RET = [['Технический паспорт', 'страницы размыты — не читается номер документа'], ['Госакт на земельный участок', 'снята только первая страница'],
    ['Поэтажный план', 'план обрезан по краю — нет экспликации']];
  const scanned = (id) => allResults().some((r) => (r.scans || []).some((s) => s.id === id));
  let oi = 0;
  range(N).forEach((i) => {
    const id = `demo-sc-td-${i}`;
    if (scanned(id)) return;
    let a = liveObjs[oi++];
    while (a && !free('inspections.results', a.typeId + '|' + a.ocId)) a = liveObjs[oi++];
    if (!a) return;
    const res = resultsOf(a.typeId, a.ocId);
    const [title, reason] = RET[i];
    const rv = { state: 'returned', reason, docId: '', by: COD, at: atK(-1 - i, 15) };
    if (!(res.scans || []).length && !res.done) res.demo = true;
    res.scans = [...(res.scans || []), { id, title, oiId: '', by: a.person, at: atK(-2 - i, 11), source: 'осмотр', status: 'возвращён',
      pages: [{ id: `${id}-p1`, name: `${title}, стр. 1.svg`, size: 1800, type: 'image/svg+xml', dataUrl: demoScanPage(title, 1, 1) }],
      review: rv, retake: { reason: rv.reason, by: rv.by, at: rv.at } }];
    quiet('inspections.results', res);
  });
  // «Не сдан вечерний отчёт»: прошедшие рабочие дни с выездом и утренним отчётом, без вечернего.
  const INSPECTED = stepOf('Осмотрен');
  const inspected = S.filter((x) => x.typeId !== 'vehicle' && stepOf(x.status) >= INSPECTED && noAssign(x));
  range(N).forEach((i) => {
    const id = `demo-as-td-eve-${i}`;
    if (has(assignments, id)) return;
    const p = P[i % P.length];
    const k = [1, 2, 3, 4, 5, 6].find((x) => workday(dayK(-x)) && !assignments.some((a) => a.person === p && a.plannedAt === isoK(-x)));
    const s = k && inspected.shift();
    if (!s) return;
    const d = isoK(-k);
    const a = { id, typeId: s.typeId, ocId: s.id, person: p, oiIds: [], docs: [], inventories: [], plannedAt: d, note: '', by: BY,
      at: atK(-k - 3, 15), state: 'done', doneAt: atK(-k, 13, 20), demo: true };
    assignments.push(a);
    quiet('inspections.assignments', a);
    const m = { id: `${id}-m`, person: p, date: d, kind: 'morning', at: atK(-k, 8, 40), by: p, demo: true, places: [s.title || ''], odometer: '', photo: '', noOdometer: true };
    reports.push(m);
    quiet('inspections.reports', m);
  });
}
