// Панель назначения — справа от таблицы, на месте, без модального окна
// (замечание пользователя 12.10.2026 «Зачем опять модалки?… Тут лучше без них
// обходиться»; правило графа bez-modalok-prostranstvo-celikom-stili-iz-yadra).
//
// Три вида: один объект (состав: ОИ, документы, описи — и форма), несколько
// отмеченных флажками (короткая форма, документы по умолчанию у каждого),
// действующее назначение (та же форма с его значениями, «Сохранить» и
// «Снять»). Порядок сверху вниз — порядок решения: кто и когда, что
// осматривает, что увидит, что передать словами. Кнопки — подвалом вне
// прокрутки панели. По умолчанию отмечены кадастровый и поэтажный план
// (ТЗ рабочего дня осмотрщика, пункт 6.1).
import { esc } from '../../kernel/dom.js';
import { fmtEni } from '../../kernel/fmt.js';
import { build } from '../../kernel/router.js';
import { assign, unassign, isLive, eventsOf, deadlineOf, workdayOf, inventoryHolders, coversOi } from '../../kernel/inspections.js';
import { objectContents, todayIso, stateLabel, EVENT_LABELS, freeOiIds, earlyScopeOf, earlyDrift } from './model.js';
import { PART_KINDS, partValues, partLabel } from '../../kernel/inventories.js';
import { earlyOf } from '../../kernel/earlyInspection.js';
import { docRequestsOf } from '../../kernel/docRequests.js';

const fmtDate = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');

function personSelect(people, value) {
  return `<select class="select" id="ip-f-person" data-ip-f-person>
    <option value="">— выберите —</option>
    ${people.map((p) => `<option value="${esc(p.name)}" ${p.name === value ? 'selected' : ''}>${esc(p.name)}${p.live ? ` · в работе ${p.live}` : ''}</option>`).join('')}
  </select>`;
}

// Кто и когда — одним блоком в порядке решения (перестройка панели
// 13.10.2026: «Вот эта панель не очень удобная»): подбор «Кто поедет» с
// днями выбранного прямо в его строке, полный список — одним полем «или
// другой», затем плановая дата и крайний срок одной строкой. Раньше один и
// тот же выбор стоял дважды — карточками и полем «Осмотрщик» под ними.
// Предупреждения о плановой дате — рядом с ней, сохранить можно (решение пользователя 05.11.2026
// «Предупреждать»): дата в прошлом, позже крайнего срока объекта, день, когда осмотрщик не работает
// (отсутствие, выходной по графику, уволен — workdayOf).
function dateWarnings(person, date, targets) {
  if (!date) return [];
  const out = [];
  if (date < todayIso()) out.push('дата в прошлом');
  const late = (targets || []).map((t) => deadlineOf(t.typeId, t.ocId)).filter((d) => d && d < date);
  if (late.length === 1 && (targets || []).length === 1) out.push(`позже крайнего срока ${fmtDate(late[0])}`);
  else if (late.length) out.push(`позже крайнего срока у ${late.length} из ${targets.length} объектов`);
  if (person) { const w = workdayOf(person, date); if (!w.ok) out.push(`${person}: ${w.reason}`); }
  return out;
}

// «Вместе с» — совместный осмотр (запись графа sovmestnyy-osmotr-odin-oc-ili-literu-naznachayut-neskolkim-osmotrschik;
// ответ пользователя 04.12.2026 «Несколько в одном окне»; «добавить на обьект осмотрщика уже после назначения»): ещё
// осмотрщики на тот же состав ОИ, каждому — своё назначение. У действующего назначения — добавить осмотрщика к нему.
// С подбором (plan) выпадающего списка нет: осмотрщик добавляется кнопкой «+ вместе» в строке «Кто поедет»
// (пользователь 07.12.2026: «возможность назначить отсюда же нескольких осмотрщиков»), здесь — кто добавлен.
function coHTML(people, person, co, listed = false) {
  const rest = people.filter((p) => p.name !== person && !co.includes(p.name));
  if (listed && !co.length) return '';
  return `<div class="field ip-f-co"><label for="ip-f-co">Вместе с</label>
    ${co.length ? `<div class="ip-co">${co.map((p) => `<span class="ip-co-chip" data-ip-co="${esc(p)}">${esc(p)}<button type="button" class="ip-x" data-ip-co-x="${esc(p)}" aria-label="Убрать: ${esc(p)}" title="Убрать">×</button></span>`).join('')}</div>` : ''}
    ${listed ? '' : `<select class="select" id="ip-f-co" data-ip-co-add><option value="">+ осмотрщик</option>
      ${rest.map((p) => `<option value="${esc(p.name)}">${esc(p.name)}${p.live ? ` · в работе ${p.live}` : ''}</option>`).join('')}</select>`}
    ${co.length ? '<p class="ip-hint">Каждому — своё назначение с тем же составом ОИ.</p>' : ''}</div>`;
}

function whoWhen(people, person, date, plan, targets = [], co = null) {
  const warns = dateWarnings(person, date, targets);
  return `<section class="ip-sec ip-sec-who"><h3>Кто поедет</h3>
    ${plan ? plan.top : ''}
    ${plan ? `<input type="hidden" id="ip-f-person" data-ip-f-person value="${esc(person || '')}">`
    : `<div class="field ip-f-other"><label for="ip-f-person">Осмотрщик<span class="req">*</span></label>${personSelect(people, person)}</div>`}
    ${co ? coHTML(people, person, co, !!plan) : ''}
  </section>
  <section class="ip-sec"><h3>Когда</h3>
    <div class="ip-f-row">
      <div class="field ip-f-date"><label for="ip-f-date">Плановая дата</label>
        <input class="input" type="date" id="ip-f-date" data-ip-f-date min="${todayIso()}" value="${esc(date || '')}"${warns.length ? ' aria-describedby="ip-f-date-warn"' : ''}></div>
      ${plan ? plan.deadline : '<div></div>'}
    </div>
    ${warns.length ? `<p class="ip-date-warn" id="ip-f-date-warn" role="status" data-ip-date-warn>${warns.map((w) => `<span>${esc(w)}</span>`).join('')}</p>` : ''}
  </section>`;
}

const note = (v) => `<div class="field"><label for="ip-f-note">Комментарий осмотрщику</label>
  <textarea class="textarea ip-f-note" id="ip-f-note" data-ip-f-note rows="2">${esc(v || '')}</textarea></div>`;

// Прочие назначения по объекту — по людям: «Бабашова Д. — 3 ОИ», «… — объект
// целиком»; по строке на каждый ОИ одно ФИО повторялось бы подряд.
function othersText(list) {
  const by = new Map();
  list.forEach((a) => {
    const v = by.get(a.person) || { whole: false, oi: 0 };
    if (a.oiIds && a.oiIds.length) v.oi += a.oiIds.length; else v.whole = true;
    by.set(a.person, v);
  });
  return [...by.entries()].map(([p, v]) => `${esc(p)} — ${v.whole ? 'объект целиком' : `${v.oi} ОИ`}`).join('; ');
}

function docLine(d, checked, attr) {
  return `<label class="ip-doc">
    <input type="checkbox" ${attr}="${esc(d.id)}" ${checked ? 'checked' : ''}>
    <span class="ip-doc-type">${esc(d.type || 'Документ')}</span>
    <span class="ip-doc-name">${esc(d.name || '—')}</span>
    ${d.date ? `<span class="ip-doc-date">${esc(d.date)}</span>` : ''}
  </label>`;
}

// Состояние ОИ в окне назначения: осмотренный или назначенный другому
// отмечается подписью и не выбирается повторно (объект частично осмотрен
// или назначен — слова пользователя 12.10.2026 «А где частично осмотренные?»).
const fmtD = (iso) => (iso ? iso.slice(0, 10).split('-').reverse().join('.') : '');
function oiState(c, id, prev) {
  const x = c.cov && c.cov.by.get(id);
  if (!x || (prev && (x.a.id === prev.id || coversOi(prev, id)))) return '';
  return x.kind === 'done'
    ? `осмотрен · ${esc(x.a.person)}, ${fmtD(x.a.doneAt)}`
    : `назначен · ${esc(x.a.person)}${x.a.plannedAt ? `, план ${fmtD(x.a.plannedAt)}` : ''}`;
}

// Опознавательные сведения ОИ под подписью: ЕНИ ОИ и свои у каждого вида (аудит 24.11.2026 — «для каждого ОИ свой
// набор опознавательных нюансов»).
const briefHTML = (o) => {
  const b = o.brief || { eni: '', facts: [] };
  const parts = [b.eni ? `<span class="mono">${esc(fmtEni(b.eni) || b.eni)}</span>` : '', ...b.facts.map(esc)].filter(Boolean);
  return parts.length ? `<small class="ip-oi-brief">${parts.join(' · ')}</small>` : '';
};

function contentsHTML(c, pick, prev) {
  const whole = !pick.oi.size;
  const oi = c.oi.length ? `<section class="ip-sec">
      <h3>Что осмотреть</h3>
      ${c.cov && c.cov.state !== 'none' && !prev ? `<p class="ip-hint">ОИ: осмотрено ${c.cov.done}, назначено ${c.cov.live}, свободно ${c.cov.free} из ${c.cov.total}.</p>` : ''}
      <label class="ip-check"><input type="checkbox" data-ip-f-whole ${whole ? 'checked' : ''} ${c.cov && c.cov.state !== 'none' && !prev ? 'disabled title="Часть ОИ уже назначена или осмотрена — отметьте свободные ниже"' : ''}> Объект целиком</label>
      <div class="ip-oi" ${whole ? 'hidden' : ''}>
        ${c.oi.map((o) => { const st = oiState(c, o.id, prev); return `<label class="ip-check ${st ? 'taken' : ''}"><input type="checkbox" data-ip-f-oi="${esc(o.id)}" ${pick.oi.has(o.id) ? 'checked' : ''} ${st ? `disabled title="${esc(String(st).replace(/<[^>]+>/g, ''))}"` : ''}>
          <span>${esc(o.label)}${o.early ? ' <span class="ip-flag early" title="Этот ОИ направлен досрочно">досрочно</span>' : ''}${briefHTML(o)}${st ? `<em>${st}</em>` : ''}</span></label>`; }).join('')}
      </div>
    </section>` : '';
  // Документы и описи — свёрнуты, в заголовке — сколько отмечено: по
  // умолчанию отмечено нужное (планы), раскрывают их, только чтобы поправить.
  const groups = c.groups.filter((g) => g.docs.length);
  const nDocs = groups.reduce((k, g) => k + g.docs.length, 0);
  const docs = `<details class="ip-sec ip-fold"><summary><h3>Документы для осмотрщика</h3><span class="ip-fold-n">${nDocs ? `отмечено ${pick.docs.size} из ${nDocs}` : 'нет'}</span></summary>
      ${groups.length ? groups.map((g) => `<div class="ip-group"><div class="ip-group-h">${esc(g.label)}</div>
          ${g.docs.map((d) => docLine(d, pick.docs.has(d.id), 'data-ip-f-doc')).join('')}</div>`).join('')
        : '<p class="ip-hint">У объекта и его ОИ документов нет.</p>'}
    </details>`;
  // Опись — вся или часть (решение пользователя 06.11.2026 «Нужны оба варианта»): приоритет,
  // список, отдел учреждения или номера позиций; рядом — у кого опись уже назначена.
  const parts = (prev && prev.invParts) || {};
  const invPart = (d) => {
    const p = parts[d.id] || { by: 'all', values: [] };
    const holders = inventoryHolders(d.id, prev ? prev.id : '');
    const opts = [['all', '', 'Вся опись'], ...['priority', 'list', 'dept'].flatMap((by) => partValues(d.id, by)
      .map((v) => [by, String(v), `${PART_KINDS.find((k) => k.key === by).label}: ${v}`])), ['range', '', 'Позиции по номерам…']];
    const cur = p.by === 'range' ? 'range|' : `${p.by}|${(p.values || [])[0] || ''}`;
    return `<div class="ip-invpart" ${pick.inv.has(d.id) ? '' : 'hidden'} data-ip-invpart-box="${esc(d.id)}">
      <label class="ip-invpart-l" for="ip-ip-${esc(d.id)}">Часть описи</label>
      <select class="select" id="ip-ip-${esc(d.id)}" data-ip-f-invpart="${esc(d.id)}">${opts.map(([by, v, l]) => `<option value="${esc(by + '|' + v)}" ${cur === by + '|' + v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <input class="input" data-ip-f-invrange="${esc(d.id)}" placeholder="Например: 1-20, 35" aria-label="Номера позиций" value="${esc(p.by === 'range' ? (p.values || []).join(', ') : '')}" ${p.by === 'range' ? '' : 'hidden'}>
      ${holders.length ? `<p class="ip-hint">Уже у: ${holders.map((h) => `${esc(h.person)} (${esc(partLabel(h.part))})`).join('; ')}</p>` : ''}
    </div>`;
  };
  // Назначение описи без объекта: опись — весь состав, раскрыта; документов нет.
  if (c.inv) {
    return `<section class="ip-sec"><h3>Опись</h3>${c.inventories.map((d) => docLine(d, pick.inv.has(d.id), 'data-ip-f-inv') + invPart(d)).join('')}</section>`;
  }
  const inv = `<details class="ip-sec ip-fold" ${Object.keys(parts).length ? 'open' : ''}><summary><h3>Описи</h3><span class="ip-fold-n">${c.inventories.length ? `отмечено ${pick.inv.size} из ${c.inventories.length}` : 'нет'}</span></summary>
      ${c.inventories.length ? c.inventories.map((d) => docLine(d, pick.inv.has(d.id), 'data-ip-f-inv') + invPart(d)).join('')
        : '<p class="ip-hint">У учреждения записи описей в базе нет.</p>'}
    </details>`;
  return oi + docs + inv;
}

// target — { typeId, ocId, title, sub, eni }; targets — для нескольких;
// prev — действующее назначение.
// plan — вставки планирования (inspections.js planHTML): «Кого назначить»,
// полоса доступности, срок, контакты на месте; date — выбранная плановая дата.
export function paneHTML({ mode, people, person, date = '', target, targets = [], prev = null, plan = null, transfer = null, layout = null, co = [] }) {
  if (mode === 'none') {
    return `<aside class="ip-pane ip-pane-none" aria-label="Назначение"><div class="ip-pane-body"><p class="ip-hint">Выберите объект в списке.</p></div></aside>`;
  }

  if (mode === 'many') {
    return `<aside class="ip-pane" aria-label="Назначение">
      <header class="ip-pane-head"><h2>Выбрано объектов: ${targets.length}</h2>
        <p class="ip-pane-sub">Документы у каждого — по умолчанию: технический паспорт, кадастровый и ситуационный планы.</p></header>
      <div class="ip-pane-body">
        ${whoWhen(people, person, date, plan, targets, co)}
        <section class="ip-sec">
          <div class="ip-sec-head"><h3>Объекты${layout ? ' по дням' : ''}</h3>${layout ? '<button type="button" class="btn btn-ghost btn-sm" data-ip-relayout>Разложить заново</button>' : ''}</div>
          ${layout ? '<p class="ip-hint">День каждому объекту — по норме, дороге от дома и уже назначенному; правится в строке. Пустая дата — общая плановая дата выше.</p>' : ''}
          <ul class="ip-picked ${layout ? 'ip-picked-days' : ''}">${targets.map((t) => { const k = t.typeId + '|' + t.ocId; return `<li><span class="ell">${esc(t.title)}</span>
            ${layout ? `<input class="input" type="date" data-ip-lay="${esc(k)}" value="${esc(layout[k] || '')}" aria-label="День: ${esc(t.title)}">` : ''}
            <button class="ip-x" data-ip-unpick="${esc(k)}" aria-label="Убрать из выбора" title="Убрать из выбора">×</button></li>`; }).join('')}</ul>
          ${layout && targets.some((t) => !layout[t.typeId + '|' + t.ocId]) ? '<p class="ip-date-warn" role="status"><span>Не поместились в ближайшие рабочие дни — укажите день сами.</span></p>' : ''}
        </section>
        ${note('')}
      </div>
      <footer class="ip-pane-foot"><span class="ip-err" data-ip-err role="alert"></span>
        <button class="btn btn-ghost" data-ip-bulk-clear>Снять выбор</button>
        <button class="btn btn-primary" data-ip-f-ok>Назначить ${targets.length}</button></footer>
    </aside>`;
  }

  const c = objectContents(target.typeId, target.ocId);
  if (!c) return paneHTML({ mode: 'none' });
  // У частично осмотренного или назначенного объекта — отмечены свободные ОИ,
  // а не «объект целиком».
  // Досрочно направлены выбранные ОИ — отмечены они (свободные из них), а не «объект целиком» (model.freeOiIds).
  const early = earlyOf(c.rec);
  const freeOi = freeOiIds(target.typeId, target.ocId);
  const pick = prev
    ? { oi: new Set(prev.oiIds || []), docs: new Set(prev.docs || []), inv: new Set(prev.inventories || []) }
    : { oi: new Set(freeOi), docs: new Set(c.groups.flatMap((g) => g.docs).filter((d) => d.def).map((d) => d.id)), inv: new Set(c.inv ? [target.ocId] : []) };
  const others = c.taken.filter((a) => !prev || a.id !== prev.id);

  // Законченное или снятое назначение — сводкой и событиями, без формы:
  // править нечего, а «Сохранить» над историей сбивало бы с толку.
  if (prev && !isLive(prev)) {
    const oiLabels = prev.oiIds && prev.oiIds.length ? c.oi.filter((o) => prev.oiIds.includes(o.id)).map((o) => o.label) : ['объект целиком'];
    const evs = eventsOf({}).filter((e) => e.assignId === prev.id).sort((x, y) => String(x.at).localeCompare(String(y.at)));
    return `<aside class="ip-pane" aria-label="Назначение">
      <header class="ip-pane-head">
        <h2>${esc(target.title)}</h2>
        <p class="ip-pane-sub">${esc(target.sub || '')}${c.inv ? '' : ` · <a href="${esc(build({ typeId: target.typeId, ocId: target.ocId }))}">карточка</a>`}</p>
        <p class="ip-pane-meta"><span class="ip-state st-${esc(prev.state)}">${esc(stateLabel(prev))}</span>
          ${esc(prev.person)} · план ${esc(fmtDate(prev.plannedAt) || '—')}${prev.doneAt ? ` · закончен ${esc(fmtDate(prev.doneAt))}` : ''}</p>
      </header>
      <div class="ip-pane-body">
        <section class="ip-sec"><h3>Объекты имущества</h3>${oiLabels.map((l) => `<p class="ip-line">${esc(l)}</p>`).join('')}</section>
        <section class="ip-sec"><h3>События</h3>
          <ul class="ip-evs">${evs.map((e) => `<li><time>${esc(fmtDate(e.at))} ${esc(new Date(e.at).toTimeString().slice(0, 5))}</time>
            <span>${esc(EVENT_LABELS[e.kind] || e.kind)}${e.count ? `: ${e.count}` : ''}${e.text ? `: ${esc(e.text)}` : ''}${e.field ? `: ${esc(e.field)}` : ''}</span></li>`).join('')}</ul>
        </section>
      </div>
    </aside>`;
  }

  return `<aside class="ip-pane" aria-label="Назначение">
    <header class="ip-pane-head">
      <h2>${esc(target.title)}</h2>
      <p class="ip-pane-sub">${esc(target.sub || '')}${target.eni ? ` · <span class="mono">${esc(target.eni)}</span>` : ''}
        ${c.inv ? '' : `· <a href="${esc(build({ typeId: target.typeId, ocId: target.ocId }))}">карточка</a>`}</p>
      ${prev ? `<p class="ip-pane-meta"><span class="ip-state st-${esc(prev.state)}">${esc(stateLabel(prev))}</span>
        назначил ${esc(prev.by || '—')} ${esc(fmtDate(prev.at))}</p>` : ''}
      ${others.length ? `<p class="ip-pane-meta">Ещё назначено: ${othersText(others)}</p>` : ''}
      ${early && early.state === 'sent' ? earlyHTML(early, c, prev && prev.early ? earlyDrift(target.typeId, target.ocId) : null) : ''}
      ${docReqHTML(target)}
    </header>
    <div class="ip-pane-body">
      ${whoWhen(people, (prev && prev.person) || person, date || (prev && prev.plannedAt), plan, [target], c.inv ? null : co)}
      ${contentsHTML(c, pick, prev)}
      ${prev ? tsPassHTML(c, prev, people, transfer) : ''}
      ${plan ? plan.bottom : ''}
      ${note(prev && prev.note)}
    </div>
    <footer class="ip-pane-foot"><span class="ip-err" data-ip-err role="alert"></span>
      ${prev
        // Снятие — сразу, с «Отменить» после (решение пользователя 05.11.2026, аудит 24.11.2026).
        ? `<button class="btn btn-ghost" data-ip-remove>Снять назначение</button>
           <button class="btn btn-primary" data-ip-f-ok>Сохранить</button>`
        : '<button class="btn btn-primary" data-ip-f-ok>Назначить</button>'}
    </footer>
  </aside>`;
}

// ТС назначения — передать другому осмотрщику отдельно от остальных ОИ
// (заметка пользователя 27.10.2026 «ТС может быть переназначен отдельно от ОЦ
// другому осмотрщику»; запись графа osmotr-ts-na-meste-i-po-snimkam). Форма —
// на месте, под строкой ТС, без окна поверх. transfer — { oiId, err } открытой.
function tsPassHTML(c, prev, people, transfer) {
  const covered = (o) => !prev.oiIds || !prev.oiIds.length || prev.oiIds.includes(o.id);
  const list = c.oi.filter((o) => o.card === 'vehicle' && covered(o));
  if (!list.length) return '';
  const whole = !prev.oiIds || !prev.oiIds.length;
  return `<section class="ip-sec ip-ts-pass"><h3>Транспортные средства</h3>
    ${whole || prev.oiIds.length > 1 ? '<p class="ip-hint">ТС передаётся другому осмотрщику отдельно — остальные ОИ остаются в этом назначении.</p>' : ''}
    ${list.map((o) => {
    const open = transfer && transfer.oiId === o.id;
    return `<div class="ip-ts-row">
      <span class="ip-ts-l">${esc(o.label)}${briefHTML(o)}</span>
      ${open ? '' : `<button class="btn btn-ghost btn-sm" data-ip-ts-pass="${esc(o.id)}">Передать другому осмотрщику</button>`}
    </div>
    ${open ? `<div class="ip-ts-form">
      <div class="field"><label for="ip-ts-person">Кому</label>
        <select class="select" id="ip-ts-person" data-ip-ts-person>
          <option value="">— выберите —</option>
          ${people.filter((p) => p.name !== prev.person).map((p) => `<option value="${esc(p.name)}">${esc(p.name)}${p.live ? ` · в работе ${p.live}` : ''}</option>`).join('')}
        </select></div>
      ${transfer.err ? `<p class="ip-err" role="alert">${esc(transfer.err)}</p>` : ''}
      <div class="ip-ts-acts">
        <button class="btn btn-ghost btn-sm" data-ip-ts-cancel>Отмена</button>
        <button class="btn btn-primary btn-sm" data-ip-ts-go="${esc(o.id)}">Передать</button>
      </div>
    </div>` : ''}`;
  }).join('')}
  </section>`;
}

// Считать форму панели и назначить. Возвращает { error } или { made, person }.
export function submitPane(root, { targets, prev }) {
  const $ = (s) => root.querySelector(s);
  const person = $('[data-ip-f-person]') ? $('[data-ip-f-person]').value : '';
  if (!person) return { error: 'Выберите осмотрщика', focus: '[data-ip-f-person]' };
  const whole = $('[data-ip-f-whole]');
  const oiIds = whole && !whole.checked ? [...root.querySelectorAll('[data-ip-f-oi]:checked')].map((x) => x.dataset.ipFOi) : [];
  if (whole && !whole.checked && !oiIds.length) return { error: 'Отметьте ОИ или «Объект целиком»' };
  // Назначение описи без объекта — без отмеченной описи назначать нечего.
  if (targets.length === 1 && targets[0].typeId === 'inv' && !root.querySelector('[data-ip-f-inv]:checked')) return { error: 'Отметьте опись' };
  const single = targets.length === 1;
  const common = {
    person,
    plannedAt: $('[data-ip-f-date]') ? $('[data-ip-f-date]').value : '',
    note: $('[data-ip-f-note]') ? $('[data-ip-f-note]').value.trim() : '',
  };
  // Совместный осмотр: ещё осмотрщики — свои назначения с тем же составом; при нескольких объектах — у каждого.
  const co = [...root.querySelectorAll('[data-ip-co]')].map((x) => x.dataset.ipCo).filter((p) => p && p !== person);
  const made = targets.map((t) => assign({
    ...common,
    // День из раскладки по дням (пачка): своя дата строки, пустая — общая плановая дата.
    plannedAt: (root.querySelector(`[data-ip-lay="${CSS.escape(t.typeId + '|' + t.ocId)}"]`) || {}).value || common.plannedAt,
    typeId: t.typeId,
    ocId: t.ocId,
    // Пачка: у досрочно направленных выбранных ОИ — только они (у одиночного объекта отметки уже в форме).
    oiIds: single || !earlyScopeOf(t.typeId, t.ocId) ? oiIds : freeOiIds(t.typeId, t.ocId),
    docs: single ? [...root.querySelectorAll('[data-ip-f-doc]:checked')].map((x) => x.dataset.ipFDoc) : t.typeId === 'inv' ? [] : undefined,
    // Опись без объекта в пачке — вся опись.
    inventories: single ? [...root.querySelectorAll('[data-ip-f-inv]:checked')].map((x) => x.dataset.ipFInv) : t.typeId === 'inv' ? [t.ocId] : [],
    invParts: single ? invPartsOf(root) : {},
    prevId: prev ? prev.id : '',
  })).filter(Boolean);
  [...made].forEach((a) => {
    co.forEach((p) => { const b = assign({ typeId: a.typeId, ocId: a.ocId, person: p, oiIds: [...(a.oiIds || [])], docs: [...(a.docs || [])], inventories: [...(a.inventories || [])],
      invParts: { ...(a.invParts || {}) }, plannedAt: a.plannedAt || '', note: a.note || '' }); if (b) made.push(b); });
  });
  return { made, person, co };
}

// Части описей из формы: только у отмеченных описей и только не «вся опись».
function invPartsOf(root) {
  const out = {};
  root.querySelectorAll('[data-ip-f-inv]:checked').forEach((x) => {
    const id = x.dataset.ipFInv;
    const sel = root.querySelector(`[data-ip-f-invpart="${CSS.escape(id)}"]`);
    if (!sel) return;
    const [by, v] = sel.value.split('|');
    if (by === 'all') return;
    if (by === 'range') {
      const txt = (root.querySelector(`[data-ip-f-invrange="${CSS.escape(id)}"]`) || {}).value || '';
      if (txt.trim()) out[id] = { by, values: txt.split(/[,;]+/).map((s) => s.trim()).filter(Boolean) };
      return;
    }
    out[id] = { by, values: [v] };
  });
  return out;
}

export { unassign };

// Запрос ЦОД «Запросить документы» на проверке у регионала — виден при назначении объекта (пользователь 26.11.2026:
// «Эта вещь показывается при назначении обьекта»); «Разобрать» — к форме запроса в «Сегодня».
function docReqHTML(target) {
  const list = docRequestsOf(target.typeId, target.ocId).filter((r) => r.state === 'review');
  return list.map((r) => `<div class="ip-early ip-dq-pane" role="note"><b>Запрос ЦОД № ${esc(String(r.no))} на проверке</b>
    <span>получить на месте — ${r.rows.length} док.: ${esc(r.rows.map((x) => x.type).join(', '))}${r.note ? ` · ${esc(r.note)}` : ''}</span>
    <span><button type="button" class="btn btn-ghost btn-sm" data-ip-dq-goto="${esc(r.id)}">Разобрать</button></span></div>`).join('');
}

// Досрочное направление (kernel/earlyInspection.js) — кто направил, что осмотреть, комментарий ЦОД; статус карточки при
// назначении не меняется.
// drift — ЦОД изменил состав после назначения (model.earlyDrift): что добавлено и что убрано; «Привести к составу»
// отмечает в «Что осмотреть» ОИ направления, сохраняет регионал кнопкой панели (аудит 24.11.2026).
function earlyHTML(e, c, drift) {
  const names = e.oiIds.map((id) => (c.oi.find((o) => o.id === id) || {}).label).filter(Boolean);
  const d = drift ? [drift.added.length ? `добавлены — ${esc(drift.addedNames.join('; '))}` : '', drift.removed.length ? `убраны — ${esc(drift.removedNames.join('; '))}` : ''].filter(Boolean).join('; ') : '';
  return `<div class="ip-early" role="note"><b>Досрочно направлен на осмотр</b>
    <span>${esc([e.by, fmtDate(e.at)].filter(Boolean).join(', '))} · ${names.length ? esc(names.join('; ')) : 'весь объект'}</span>
    ${e.note ? `<span class="ip-early-note">${esc(e.note)}</span>` : ''}
    ${d ? `<span class="ip-early-drift">ЦОД изменил состав${drift.at ? ` ${esc(fmtDate(drift.at))}` : ''}: ${d}.
      <button type="button" class="btn btn-ghost btn-sm" data-ip-early-sync="${esc(e.oiIds.join(','))}">Привести к составу</button></span>` : ''}</div>`;
}
