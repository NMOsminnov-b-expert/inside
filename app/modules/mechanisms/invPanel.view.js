// Блок «Опись» карточки ОЦ «Механизмы и оборудование» — исходная опись карточки глазами ЦОД (задание графа
// tz-mehanizmy-kartochki-iz-opisi-osmotrschik-gruppiruet-cod-validiruet: «ЦОД может править состав карточки и
// обращаться к исходной описи»; ответ 04.12.2026 «Да, любую» — в карточку можно взять любую позицию описи).
//
// Позиции описи: номер, наименование и модель, инвентарный номер, отметка осмотра, где позиция сейчас — в этой
// карточке, в другой (ссылка) или вне карточки. Отмеченные позиции берутся в эту карточку (из другой — переносом)
// или выделяются в новую (fromInventory.js takeItems, splitItems). Поиск и фильтры — у списка, как у каждого
// списка макета; описи бывают в тысячи строк — показывается не больше SHOW (без «показать всё»), остальное — поиском.
import { esc } from '../../kernel/dom.js';
import { inventoryById, inventoriesForRecord, markOf, extrasOf } from '../../kernel/inventories.js';
import { allRecords } from './records.js';
import { itemCards, extraCards } from './fromInventory.js';
import { syncMechName } from './form/model.js';

const SHOW = 200;
const SEARCH_ICON = `<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
  <circle cx="6" cy="6" r="4.1" fill="none" stroke="currentColor" stroke-width="1.4"/>
  <path d="M9.2 9.2 12.4 12.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
// «Разные отметки» — позиции, по которым два осмотрщика отметили разное; разбирает ЦОД (ответ 08.12.2026).
export const INV_TABS = [['all', 'Все'], ['here', 'В этой карточке'], ['out', 'Вне карточки'], ['other', 'В других'], ['conf', 'Расхождения']];
const inTab = (r, tab) => (tab === 'all' ? true : tab === 'conf' ? !!(r.mark && r.mark.conflict) : r.place === tab);

const norm = (v) => String(v || '').toLowerCase().replace(/ё/g, 'е');

// Описи, к которым карточка может обратиться: своя (src.invId) и описи учреждения карточки.
export function invChoices(rec) {
  const own = rec.src && rec.src.invId ? inventoryById(rec.src.invId) : null;
  const list = inventoriesForRecord(rec);
  return own && !list.some((d) => d.id === own.id) ? [own, ...list] : list;
}

// Состояние блока — в ctx.ui (опись, поиск, фильтр, отмеченные позиции).
export function invState(ctx) {
  const choices = invChoices(ctx.rec);
  const st = ctx.ui.mechInv || (ctx.ui.mechInv = { invId: '', q: '', tab: 'all', sel: [] });
  if (!choices.some((d) => d.id === st.invId)) st.invId = (ctx.rec.src && ctx.rec.src.invId) || (choices[0] || {}).id || '';
  return st;
}

const cardName = (r) => (r.mech && (r.mech.groupName || r.mech.name)) || r.id;

// Позиции описи с их местом: here | other | out.
export function invRows(rec, invId) {
  const inv = inventoryById(invId);
  if (!inv) return [];
  const where = itemCards({ allRecords }, invId);
  return inv.items.map((it) => {
    const card = where.get(it.id) || null;
    return { it, mark: markOf(invId, it.id), card, place: !card ? 'out' : card === rec ? 'here' : 'other' };
  });
}

const stateWord = (state, off) => (state === 'missing' ? 'не найдена' : off ? 'списана' : state ? 'осмотрена' : 'не отмечена');

function markText(m) {
  if (!m || !m.state) return '<span class="mu-inv-dim">не осмотрена</span>';
  return `${stateWord(m.state, m.off)}${m.cond ? ` · ${esc(m.cond)}` : ''}${m.group ? ' · в группе' : ''}${m.conflict ? '<span class="mu-inv-conf">разные отметки</span>' : ''}`;
}

// Две отметки позиции — последняя и прежняя другого осмотрщика; ЦОД признаёт верной одну из них.
function conflictHTML(r) {
  const m = r.mark;
  const one = (who, state, cond, pick) => `<div class="mu-inv-cmark"><span><b>${esc(who || '—')}</b>: ${stateWord(state)}${cond ? ` · ${esc(cond)}` : ''}</span>
      <button type="button" class="btn btn-ghost btn-sm" data-mi-conf="${esc(r.it.id)}" data-pick="${pick}">Верна</button></div>`;
  return `<tr class="mu-inv-crow"><td></td><td colspan="4">${one(m.by, m.state, m.cond, 'now')}${one(m.conflict.by, m.conflict.state, m.conflict.cond, 'was')}</td></tr>`;
}

// «Нет в описи» — предметы, найденные осмотрщиком сверх описи: в карточку или отклонить с причиной.
function extrasHTML(ctx, st) {
  const list = extrasOf(st.invId);
  if (!list.length) return '';
  const where = extraCards({ allRecords }, st.invId);
  const row = (x) => {
    const card = where.get(x.id);
    const who = [x.by, x.at ? x.at.slice(0, 10).split('-').reverse().join('.') : ''].filter(Boolean).join(' · ');
    let state;
    if (card) state = card === ctx.rec ? '<span class="pill pill-status">в этой карточке</span>'
      : `<a href="#/oc/mechanisms/${esc(card.id)}" class="mu-clip" title="${esc(cardName(card))}">${esc(cardName(card))}</a>`;
    else if (x.rejected) state = `<span class="mu-inv-dim">отклонено: ${esc(x.rejected.reason)}</span>
      <button type="button" class="btn btn-ghost btn-sm" data-mi-ex-back="${esc(x.id)}">Вернуть</button>`;
    else if (st.rejecting === x.id) state = `<span class="mu-inv-rej"><input class="input" data-mi-ex-why maxlength="300" placeholder="Причина" aria-label="Причина отклонения">
      <button type="button" class="btn btn-primary btn-sm" data-mi-ex-rej-go="${esc(x.id)}">Отклонить</button>
      <button type="button" class="btn btn-ghost btn-sm" data-mi-ex-rej-cancel>Отмена</button></span>`;
    else state = `<button type="button" class="btn btn-primary btn-sm" data-mi-ex-take="${esc(x.id)}">В эту карточку</button>
      <button type="button" class="btn btn-ghost btn-sm" data-mi-ex-rej="${esc(x.id)}">Отклонить…</button>`;
    return `<li class="mu-inv-ex"><div class="mu-inv-ex-tx"><b>${esc(x.name)}</b>${x.comment ? `<small>${esc(x.comment)}</small>` : ''}${who ? `<small class="mu-inv-dim">${esc(who)}</small>` : ''}</div>
      <div class="mu-inv-ex-st">${state}</div></li>`;
  };
  const open = list.filter((x) => !where.has(x.id) && !x.rejected).length;
  return `<div class="mu-inv-exs"><div class="sec-h">Нет в описи · ${list.length}${open ? ` · к разбору ${open}` : ''}</div><ul>${list.map(row).join('')}</ul></div>`;
}

function placeHTML(row) {
  if (row.place === 'here') return '<span class="pill pill-status">в этой карточке</span>';
  if (row.place === 'out') return '<span class="mu-inv-dim">вне карточки</span>';
  syncMechName(row.card.mech);
  return `<a href="#/oc/mechanisms/${esc(row.card.id)}" class="mu-clip" title="${esc(cardName(row.card))}">${esc(cardName(row.card))}</a>`;
}

export function invPanelHTML(ctx, idx) {
  const choices = invChoices(ctx.rec);
  const num = String(idx).padStart(2, '0');
  const head = `<div class="card-head" data-card-toggle><span class="card-idx">${num}</span><h3>Опись</h3>
    <span class="hint">позиции исходной описи и их карточки</span><span class="chev" style="margin-left:auto">▾</span></div>`;
  if (!choices.length) {
    return `<div class="card t-slate" id="q-mech-inv">${head}<div class="card-body-wrap"><div class="card-pad">
      <div class="mu-empty">У учреждения карточки нет описей.</div></div></div></div>`;
  }
  const st = invState(ctx);
  const rows = invRows(ctx.rec, st.invId);
  const count = (k) => rows.filter((r) => inTab(r, k)).length;
  const words = norm(st.q).split(/\s+/).filter(Boolean);
  const hit = rows.filter((r) => inTab(r, st.tab)
    && words.every((w) => norm(`${r.it.no} ${r.it.name} ${r.it.model} ${r.it.inv} ${r.it.place}`).includes(w)));
  const shown = hit.slice(0, SHOW);
  const sel = new Set(st.sel);
  const picked = rows.filter((r) => sel.has(r.it.id));
  const canTake = picked.some((r) => r.place !== 'here');

  const body = shown.map((r) => `<tr class="mu-row${sel.has(r.it.id) ? ' on' : ''}">
      <td class="mu-c-act"><input type="checkbox" data-mi-sel="${esc(r.it.id)}" ${sel.has(r.it.id) ? 'checked' : ''}
        aria-label="Отметить позицию ${esc(r.it.no)}"></td>
      <td class="mu-c-num">${esc(r.it.no)}</td>
      <td><div class="mu-name mu-clip" title="${esc(r.it.name)}">${esc(r.it.name)}</div>
        <div class="mu-path mu-clip" title="${esc([r.it.model, r.it.inv].filter(Boolean).join(' · '))}">${esc([r.it.model, r.it.inv && `инв. ${r.it.inv}`].filter(Boolean).join(' · '))}</div></td>
      <td>${markText(r.mark)}</td>
      <td>${placeHTML(r)}</td>
    </tr>${st.tab === 'conf' && r.mark && r.mark.conflict ? conflictHTML(r) : ''}`).join('');

  return `<div class="card t-slate" id="q-mech-inv">${head}<div class="card-body-wrap"><div class="card-pad">
    ${choices.length > 1 ? `<div class="field mu-inv-pick"><label for="mi-inv">Опись</label>
      <select class="select" id="mi-inv" data-mi-inv>${choices.map((d) => `<option value="${esc(d.id)}" ${d.id === st.invId ? 'selected' : ''}>${esc(d.title)}</option>`).join('')}</select></div>`
      : `<p class="mu-hint">${esc(choices[0].title)}</p>`}
    <div class="itoolbar">
      <span class="isearch">${SEARCH_ICON}<input data-mi-q value="${esc(st.q)}" autocomplete="off" placeholder="Номер, наименование, модель, инв. номер" aria-label="Поиск по описи">
        ${st.q ? '<button class="isearch-clear" data-mi-q-clear title="Очистить" aria-label="Очистить поиск">×</button>' : ''}</span>
    </div>
    <div class="itabs mu-inv-tabs" data-glide="mech-inv" role="tablist" aria-label="Позиции описи">${INV_TABS.map(([k, l]) =>
      `<button type="button" class="itab${st.tab === k ? ' on' : ''}" role="tab" aria-selected="${st.tab === k}" data-mi-tab="${k}">${l} <b>${count(k)}</b></button>`).join('')}</div>
    ${picked.length ? `<div class="mu-inv-acts">
      <span>Отмечено: ${picked.length}</span>
      <button class="btn btn-primary btn-sm" data-mi-take ${canTake ? '' : 'disabled'} title="Взять отмеченные позиции в эту карточку; из другой карточки — переносом">В эту карточку</button>
      <button class="btn btn-ghost btn-sm" data-mi-split title="Выделить отмеченные позиции в новую карточку того же учреждения">В новую карточку</button>
      <button class="isearch-clear" data-mi-sel-clear title="Снять отметки" aria-label="Снять отметки">×</button>
    </div>` : ''}
    ${hit.length ? `<div class="mu-table-wrap"><table class="tbl mu-tbl mu-inv-tbl">
      <colgroup><col style="width:34px"><col style="width:44px"><col><col style="width:132px"><col style="width:150px"></colgroup>
      <thead><tr><th><input type="checkbox" data-mi-sel-all ${shown.length && shown.every((r) => sel.has(r.it.id)) ? 'checked' : ''} aria-label="Отметить показанные"></th>
        <th class="mu-c-num">№</th><th title="Наименование, модель и инвентарный номер">Наименование</th><th>Осмотр</th><th>Карточка</th></tr></thead>
      <tbody>${body}</tbody></table></div>` : '<div class="mu-empty">Позиций не найдено.</div>'}
    ${hit.length > SHOW ? `<p class="mu-hint">Показано ${SHOW} из ${hit.length} </p>` : ''}
    ${extrasHTML(ctx, st)}
  </div></div></div>`;
}
