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
import { assign, unassign, isLive, eventsOf, PRIORITIES, PRIORITY_NORMAL, priorityOf, inventoryHolders, coversOi, firedOn, profileOf } from '../../kernel/inspections.js';
import { objectContents, todayIso, stateLabel, EVENT_LABELS, freeOiIds, earlyScopeOf, earlyDrift } from './model.js';
import { PART_KINDS, partValues, partLabel } from '../../kernel/inventories.js';
import { earlyOf } from '../../kernel/earlyInspection.js';
import { openDocRequestsOf, docReqRowsState, docReqRowLabel } from '../../kernel/docRequests.js';
import { recParcels, parcelFacts } from '../../kernel/eniParcels.js';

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
    ${co.length ? '<p class="ip-hint">Каждому — своё назначение; состав — ниже, у каждого свой.</p>' : ''}</div>`;
}

// Приоритет осмотра и крайний срок — вместо плановой даты (решение пользователя 14.12.2026, запись графа
// prioritet-osmotra-vmesto-planovoy-daty-5-urovney-stavit-regional-po-ka): день выезда выбирает осмотрщик. Приоритет —
// у каждого ОЦ; при нескольких объектах — «Приоритет для всех» ставит уровень всем строкам состава, в строке — свой.
function prioField(targets, prio) {
  const many = targets.length > 1;
  // Новое назначение — «Обычный»; правка — приоритет назначения (14.12.2026: ставится осмотрщику в назначении).
  const cur = prio !== undefined ? String(prio) : String(many ? PRIORITY_NORMAL : priorityOf(targets[0].typeId, targets[0].ocId));
  return `<div class="field ip-f-prio"><label for="ip-f-prio">${many ? 'Приоритет для всех' : 'Приоритет'}</label>
    <select class="select" id="ip-f-prio" data-ip-f-prio>
      ${PRIORITIES.map((p) => `<option value="${p.level}"${cur === String(p.level) ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select></div>`;
}

function whoWhen(people, person, plan, targets = [], co = null, prio) {
  return `<section class="ip-sec ip-sec-who"><h3>Кто поедет</h3>
    ${plan ? plan.top : ''}
    ${plan ? `<input type="hidden" id="ip-f-person" data-ip-f-person value="${esc(person || '')}">`
    : `<div class="field ip-f-other"><label for="ip-f-person">Осмотрщик<span class="req">*</span></label>${personSelect(people, person)}</div>`}
    ${co ? coHTML(people, person, co, !!plan) : ''}
  </section>
  <section class="ip-sec"><h3>Приоритет и срок</h3>
    <div class="ip-f-row">
      ${targets.length ? prioField(targets, prio) : '<div></div>'}
      ${plan ? plan.deadline : '<div></div>'}
    </div>
    <p class="ip-hint">День выезда выбирает осмотрщик.</p>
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

// Участки объекта — если у карточки их несколько (коды ЕНИ на разных участках; kernel/eniParcels.js): пилюли,
// под ними адрес, код и сведения Кадастра выбранного; участок один — раздела нет (пользователь 07.12.2026:
// «Если участок 1, то не меняется ничего. Если несколько, можем дать возможность выбора»). Переключение —
// без перерисовки панели (inspections.js, data-ip-parcel): несохранённая форма назначения не сбрасывается.
// Сведения Кадастра подтягивает экран осмотрщика (osmotr/data.js fillGeo); ещё не подтянуты — только адрес и код.
function parcelsHTML(rec) {
  const ps = recParcels(rec);
  if (ps.length < 2) return '';
  return `<section class="ip-sec ip-parcels"><h3>Участки · ${ps.length}</h3>
    <div class="ip-seg" data-glide="ip-parcels" role="group" aria-label="Участок">${ps.map((p, i) => `<button type="button" data-ip-parcel="${i}" aria-pressed="${i === 0}" title="${esc(p.label)}">${esc(p.place || 'Участок ' + (i + 1))}</button>`).join('')}</div>
    ${ps.map((p, i) => {
    const rows = parcelFacts(p.geo).filter((r) => r && r.value);
    return `<div class="ip-parcel" data-ip-parcel-body="${i}"${i ? ' hidden' : ''}>
      <p class="ip-line">${esc(p.address)}</p><p class="ip-line mono">${esc(p.label)}</p>
      ${rows.length ? `<dl class="ip-parcel-dl">${rows.map((r) => `<dt>${esc(r.label)}</dt><dd>${esc(r.value)}</dd>`).join('')}</dl>` : ''}</div>`;
  }).join('')}</section>`;
}

// sid — область «осмотрщик§объект» (у выбранного осмотрщика имя пустое); ns — приставка id полей области.
function contentsHTML(c, pick, prev, sid, ns = '0') {
  const wrap = (html) => `<div class="ip-scope" data-ip-scope="${esc(sid)}">${html}</div>`;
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
      <label class="ip-invpart-l" for="ip-ip-${ns}-${esc(d.id)}">Часть описи</label>
      <select class="select" id="ip-ip-${ns}-${esc(d.id)}" data-ip-f-invpart="${esc(d.id)}">${opts.map(([by, v, l]) => `<option value="${esc(by + '|' + v)}" ${cur === by + '|' + v ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
      <input class="input" data-ip-f-invrange="${esc(d.id)}" placeholder="Например: 1-20, 35" aria-label="Номера позиций" value="${esc(p.by === 'range' ? (p.values || []).join(', ') : '')}" ${p.by === 'range' ? '' : 'hidden'}>
      ${holders.length ? `<p class="ip-hint">Уже у: ${holders.map((h) => `${esc(h.person)} (${esc(partLabel(h.part))})`).join('; ')}</p>` : ''}
    </div>`;
  };
  // Назначение описи без объекта: опись — весь состав, раскрыта; документов нет.
  if (c.inv) {
    return wrap(`<section class="ip-sec"><h3>Опись</h3>${c.inventories.map((d) => docLine(d, pick.inv.has(d.id), 'data-ip-f-inv') + invPart(d)).join('')}</section>`);
  }
  const inv = `<details class="ip-sec ip-fold" ${Object.keys(parts).length || pick.inv.size ? 'open' : ''}><summary><h3>Описи</h3><span class="ip-fold-n">${c.inventories.length ? `отмечено ${pick.inv.size} из ${c.inventories.length}` : 'нет'}</span></summary>
      ${c.inventories.length ? c.inventories.map((d) => docLine(d, pick.inv.has(d.id), 'data-ip-f-inv') + invPart(d)).join('')
        : '<p class="ip-hint">У учреждения записи описей в базе нет.</p>'}
    </details>`;
  return wrap(oi + docs + inv);
}

// Состав по умолчанию: свободные ОИ (у свободного объекта — целиком), отмеченные по умолчанию документы, у описи — она сама.
const defaultPick = (t, c) => ({ oi: new Set(freeOiIds(t.typeId, t.ocId)),
  docs: new Set(c.groups.flatMap((g) => g.docs).filter((d) => d.def).map((d) => d.id)), inv: new Set(c.inv ? [t.ocId] : []) });
const scopeSum = (c, pick) => [c.oi.length ? (pick.oi.size ? `ОИ ${pick.oi.size}` : 'объект целиком') : '',
  c.inv ? '' : `док. ${pick.docs.size}`, pick.inv.size && !c.inv ? `описей ${pick.inv.size}` : ''].filter(Boolean).join(' · ');

// Состав осмотрщика who по объектам (пользователь 07.12.2026: «при множественном выборе необходимо уметь указать, какие
// ОИ осматриваем, какие доки прикрепляем и т.д. Функционал персонального назначения утерян»; ответ «И то, и другое» —
// свой состав у каждого объекта и у каждого осмотрщика). Один объект — форма как есть; несколько — свёрнутой строкой
// на объект, в строке — что отмечено.
// ctl(t) — приоритет и «убрать» в строке объекта (у основного осмотрщика пачки); вне summary, чтобы не сворачивать строку.
function setHTML(who, items, prev, pi, ctl = null) {
  const sid = (t) => `${who}§${t.typeId}|${t.ocId}`;
  if (items.length === 1 && !ctl) return contentsHTML(items[0].c, items[0].pick, prev, sid(items[0].t), `${pi}`);
  return `<div class="ip-tgts">${items.map(({ t, c, pick }, i) => `<div class="ip-tgt${ctl ? ' has-ctl' : ''}"><details class="ip-tgt-fold"><summary><span class="ell">${esc(t.title)}</span>
      <span class="ip-fold-n" data-ip-scope-n>${scopeSum(c, pick)}</span></summary>${contentsHTML(c, pick, null, sid(t), `${pi}-${i}`)}</details>${ctl ? ctl(t) : ''}</div>`).join('')}</div>`;
}

// Приоритет объекта пачки и «Убрать из выбора» (пользователь 14.12.2026: «Вот тут ставим приоритеты вместо дат»).
function rowCtl(prio, prioOf) {
  return (t) => {
    const k = t.typeId + '|' + t.ocId;
    const cur = String(prioOf[k] || prio || PRIORITY_NORMAL);
    return `<span class="ip-tgt-ctl"><select class="select" data-ip-f-oprio="${esc(k)}" aria-label="Приоритет: ${esc(t.title)}">
      ${PRIORITIES.map((p) => `<option value="${p.level}"${cur === String(p.level) ? ' selected' : ''}>${esc(p.label)}</option>`).join('')}</select>
      <button type="button" class="ip-x" data-ip-unpick="${esc(k)}" aria-label="Убрать из выбора" title="Убрать из выбора">×</button></span>`;
  };
}

// «Вместе с»: у каждого добавленного — «Тот же состав» (по умолчанию), снят — свой состав по объектам.
function coSetsHTML(co, main, items) {
  return co.map((p, i) => `<div class="ip-coset" data-ip-coset="${esc(p)}">
    <h3 class="ip-set-h"><i class="h${(i + 1) % 5}" aria-hidden="true"></i>${esc(p)}</h3>
    <label class="ip-check"><input type="checkbox" data-ip-same="${esc(p)}" checked> Тот же состав<span class="ip-muted"> · ${esc(main || 'выбранный осмотрщик')}</span></label>
    <div class="ip-coset-body" hidden>${setHTML(p, items.map((x) => ({ ...x, pick: defaultPick(x.t, x.c) })), null, i + 1)}</div></div>`).join('');
}

// target — { typeId, ocId, title, sub, eni }; targets — для нескольких;
// prev — действующее назначение.
// plan — вставки планирования (inspections.js planHTML): «Кого назначить»,
// срок, контакты на месте; prio — выбранный в панели приоритет (черновик).
// Цель назначения (пользователь 08.12.2026: «Осмотрщиков к слову бывает отправляют чисто за документами в ОЦ»): осмотр
// или выезд за документами — тогда без выбора ОИ и описей; строки запроса ЦОД — блоком ниже, регионал их дописывает.
function purposeHTML(purpose) {
  const b = (k, label) => `<label><input type="radio" name="ip-purpose" data-ip-purpose value="${k}"${purpose === k ? ' checked' : ''}><span>${label}</span></label>`;
  return `<section class="ip-sec"><h3 id="ip-purpose-h">Цель</h3><div class="ip-segf" role="radiogroup" aria-labelledby="ip-purpose-h">${b('', 'Осмотр')}${b('docs', 'Документы')}</div></section>`;
}

export function paneHTML({ mode, people, person, target, targets = [], prev = null, plan = null, transfer = null, co = [], purpose = '', prio, prioOf = {}, link = null, withInv = [] }) {
  const docsTrip = purpose === 'docs';
  if (mode === 'none') {
    return `<aside class="ip-pane ip-pane-none" aria-label="Назначение"><div class="ip-pane-body"><p class="ip-hint">Выберите объект в списке.</p></div></aside>`;
  }

  if (mode === 'many') {
    const items = targets.map((t) => { const c = objectContents(t.typeId, t.ocId); return c ? { t, c, pick: defaultPick(t, c) } : null; }).filter(Boolean);
    return `<aside class="ip-pane" aria-label="Назначение">
      <header class="ip-pane-head"><h2>Выбрано объектов: ${targets.length}</h2>
        <p class="ip-pane-sub">Документы у каждого — по умолчанию: технический паспорт, кадастровый и ситуационный планы.</p></header>
      <div class="ip-pane-body">
        ${purposeHTML(purpose)}
        ${whoWhen(people, person, plan, targets, co, prio)}
        ${docsTrip ? `<section class="ip-sec"><h3>Объекты</h3>
          <ul class="ip-picked ip-picked-days">${targets.map((t) => `<li><span class="ell">${esc(t.title)}</span>${rowCtl(prio, prioOf)(t)}</li>`).join('')}</ul>
        </section>
        ${targets.map((t) => docReqHTML(t, true, true)).join('')}` : `<section class="ip-sec"><h3 class="ip-set-h">${co.length ? `<i class="h0" aria-hidden="true"></i>${esc(person || 'Выбранный осмотрщик')}` : 'Состав'}</h3>
          ${setHTML('', items, null, 0, rowCtl(prio, prioOf))}</section>
        ${co.length ? `<section class="ip-sec">${coSetsHTML(co, person, items)}</section>` : ''}`}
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
    : { oi: new Set(freeOi), docs: new Set(c.groups.flatMap((g) => g.docs).filter((d) => d.def).map((d) => d.id)), inv: new Set(c.inv ? [target.ocId] : withInv) };
  const coList = c.inv ? [] : co;
  const main = (prev && prev.person) || person;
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
        ${parcelsHTML(c.rec)}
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
    </header>
    <div class="ip-pane-body">
      ${c.inv ? '' : parcelsHTML(c.rec)}
      ${c.inv ? '' : purposeHTML(purpose)}
      ${whoWhen(people, (prev && prev.person) || person, plan, [target], c.inv ? null : co, prio)}
      ${c.inv ? '' : docReqHTML(target, docsTrip)}
      ${docsTrip || prev ? '' : linkHTML(link, pick)}
      ${docsTrip ? '' : `${coList.length ? `<h3 class="ip-set-h ip-set-h-main"><i class="h0" aria-hidden="true"></i>${esc(main || 'Выбранный осмотрщик')}</h3>` : ''}
      ${contentsHTML(c, pick, prev, `§${target.typeId}|${target.ocId}`)}
      ${coList.length ? `<section class="ip-sec">${coSetsHTML(coList, main, [{ t: target, c, pick }])}</section>` : ''}`}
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

// Связанное в «К назначению»: у ОЦ — его опись, у описи — её ОЦ (пользователь 14.12.2026). Отмеченная опись
// предложением больше не показывается.
function linkHTML(link, pick) {
  if (!link) return '';
  if (link.kind === 'inv') {
    const rest = link.items.filter((d) => !pick.inv.has(d.id));
    return rest.length ? `<section class="ip-sec ip-link"><h3>В «К назначению» и опись учреждения</h3>
      ${rest.map((d) => `<p class="ip-line"><span class="ell">${esc(d.title)}</span><button type="button" class="btn btn-ghost btn-sm" data-ip-link-inv="${esc(d.id)}">Назначить вместе</button></p>`).join('')}</section>` : '';
  }
  return `<section class="ip-sec ip-link"><h3>В «К назначению» и ОЦ с этой описью</h3>
    ${link.items.map((x) => `<p class="ip-line"><span class="ell">${esc(x.title)}</span><button type="button" class="btn btn-ghost btn-sm" data-ip-link-oc="${esc(x.key)}" data-ip-link-of="${esc(link.inv)}">Назначить вместе с ОЦ</button></p>`).join('')}</section>`;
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
export function submitPane(root, { targets, prev, purpose = '' }) {
  const docsTrip = purpose === 'docs';
  const $ = (q) => root.querySelector(q);
  const person = $('[data-ip-f-person]') ? $('[data-ip-f-person]').value : '';
  if (!person) return { error: 'Выберите осмотрщика', focus: '[data-ip-f-person]' };
  const co = [...root.querySelectorAll('[data-ip-co]')].map((x) => x.dataset.ipCo).filter((p) => p && p !== person);
  const many = targets.length > 1;
  // Состав осмотрщика who по объекту t — из его области формы; области нет (объект без состава) — по умолчанию.
  const read = (who, t) => {
    const box = root.querySelector(`[data-ip-scope="${CSS.escape(`${who}§${t.typeId}|${t.ocId}`)}"]`);
    const label = [who, many ? t.title : ''].filter(Boolean).join(' · ');
    const fail = (text) => { const d = box && box.closest('details'); if (d) d.open = true; return { error: label ? `${label}: ${text}` : text }; };
    if (!box) return { oiIds: earlyScopeOf(t.typeId, t.ocId) ? freeOiIds(t.typeId, t.ocId) : [], docs: t.typeId === 'inv' ? [] : undefined, inventories: t.typeId === 'inv' ? [t.ocId] : [], invParts: {} };
    const whole = box.querySelector('[data-ip-f-whole]');
    const oiIds = whole && !whole.checked ? [...box.querySelectorAll('[data-ip-f-oi]:checked')].map((x) => x.dataset.ipFOi) : [];
    if (whole && !whole.checked && !oiIds.length) return fail('отметьте ОИ или «Объект целиком»');
    // Назначение описи без объекта — без отмеченной описи назначать нечего.
    if (t.typeId === 'inv' && !box.querySelector('[data-ip-f-inv]:checked')) return fail('отметьте опись');
    return { oiIds, docs: [...box.querySelectorAll('[data-ip-f-doc]:checked')].map((x) => x.dataset.ipFDoc),
      inventories: [...box.querySelectorAll('[data-ip-f-inv]:checked')].map((x) => x.dataset.ipFInv), invParts: invPartsOf(box) };
  };
  const common = {
    note: $('[data-ip-f-note]') ? $('[data-ip-f-note]').value.trim() : '',
  };
  // Сначала весь состав и его проверка — ни одного назначения, пока где-то не отмечено нужное.
  const plan = [];
  for (const t of targets) {
    // Выезд за документами — без ОИ, описей и документов для осмотра: строки запроса ЦОД приходят осмотрщику сами.
    const mine = docsTrip ? { oiIds: [], docs: [], inventories: [], invParts: {} } : read('', t);
    if (mine.error) return mine;
    plan.push({ t, who: person, set: mine, prevId: prev ? prev.id : '' });
    for (const p of co) {
      const same = root.querySelector(`[data-ip-same="${CSS.escape(p)}"]`);
      const set = docsTrip || !same || same.checked ? mine : read(p, t);
      if (set.error) return set;
      plan.push({ t, who: p, set, prevId: '' });
    }
  }
  // Уволенного с даты увольнения не назначить (пользователь 07.12.2026); день выезда выбирает осмотрщик — проверка на сегодня.
  const off = plan.find((x) => firedOn(x.who, todayIso()));
  if (off) {
    const fd = profileOf(off.who).firedDate;
    return { error: `${off.who}: уволен${fd ? ` с ${fmtDate(fd)}` : ''} — назначить нельзя` };
  }
  const made = plan.map(({ t, who, set, prevId }) => assign({
    person: who, note: common.note, typeId: t.typeId, ocId: t.ocId,
    oiIds: [...set.oiIds], docs: set.docs ? [...set.docs] : undefined, inventories: [...set.inventories], invParts: { ...set.invParts }, prevId, purpose,
  })).filter(Boolean);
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

// Запрос ЦОД «Запросить документы» — виден при назначении объекта (пользователь 26.11.2026: «Эта вещь показывается
// при назначении обьекта»). Подтверждать его не нужно (08.12.2026: «Он может их дополнить при назначении и все»):
// строки без ответа и поле «+ документ» — дописанное сразу уходит в запрос. docsTrip — выезд за документами: без
// открытого запроса — пояснение, что везти будет нечего. brief — краткий вид в пачке объектов.
function docReqHTML(target, docsTrip = false, brief = false) {
  const list = openDocRequestsOf(target.typeId, target.ocId);
  if (!list.length) return docsTrip ? `<section class="ip-sec"><h3>Документы по запросу ЦОД${brief ? ` · ${esc(target.title)}` : ''}</h3><p class="ip-hint">Открытых запросов документов нет.</p></section>` : '';
  if (brief) {
    const n = list.reduce((k, r) => k + docReqRowsState(r).filter((x) => !x.cad || !x.cad.result).length, 0);
    return `<p class="ip-line">${esc(target.title)} — документов по запросу ЦОД: ${n}</p>`;
  }
  return `<section class="ip-sec ip-dq-pane"><h3>Документы по запросу ЦОД</h3>
    ${list.map((r) => `<div class="ip-dq-req" data-ip-dq-req="${esc(r.id)}"><p class="ip-hint">Запрос № ${esc(String(r.no))} · ${esc(r.by || '—')} · ${esc(fmtDate(r.at))}${r.note ? ` · ${esc(r.note)}` : ''}</p>
      <ul class="ip-dq-list">${docReqRowsState(r).map(({ row, cad, label }) => `<li><span>${esc(docReqRowLabel(row))}</span>${cad && cad.result ? `<small>${esc(label)}</small>` : ''}</li>`).join('')}</ul>
      <div class="ip-dq-addrow"><input class="input" data-ip-dq-new placeholder="Вид документа" aria-label="Документ к запросу № ${esc(String(r.no))}" autocomplete="off">
        <button type="button" class="btn btn-ghost btn-sm" data-ip-dq-addrow="${esc(r.id)}">+ документ</button></div></div>`).join('')}</section>`;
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
