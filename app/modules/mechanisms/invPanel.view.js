// Блок «Опись» карточки ОЦ «Механизмы и оборудование» — исходная опись карточки глазами ЦОД (задание графа
// tz-mehanizmy-kartochki-iz-opisi-osmotrschik-gruppiruet-cod-validiruet: «ЦОД может править состав карточки и
// обращаться к исходной описи»; ответ 04.12.2026 «Да, любую» — в карточку можно взять любую позицию описи).
//
// Позиции описи: номер, наименование и модель, инвентарный номер, отметка осмотра, где позиция сейчас — в этой
// карточке, в другой (ссылка) или вне карточки. Отмеченные позиции берутся в эту карточку (из другой — переносом)
// или выделяются в новую (fromInventory.js takeItems, splitItems). Поиск и фильтры — у списка, как у каждого
// списка макета; описи бывают в тысячи строк — показывается не больше SHOW (без «показать всё»), остальное — поиском.
import { esc } from '../../kernel/dom.js';
import { inventoryById, inventoriesForRecord, markOf } from '../../kernel/inventories.js';
import { allRecords } from './records.js';
import { itemCards } from './fromInventory.js';
import { syncMechName } from './form/model.js';

const SHOW = 200;
const SEARCH_ICON = `<svg viewBox="0 0 14 14" width="13" height="13" aria-hidden="true">
  <circle cx="6" cy="6" r="4.1" fill="none" stroke="currentColor" stroke-width="1.4"/>
  <path d="M9.2 9.2 12.4 12.4" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>`;
export const INV_TABS = [['all', 'Все'], ['here', 'В этой карточке'], ['out', 'Вне карточки'], ['other', 'В других']];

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

function markText(m) {
  if (!m || !m.state) return '<span class="mu-inv-dim">не осмотрена</span>';
  const t = m.state === 'missing' ? 'не найдена' : m.off ? 'списана' : 'осмотрена';
  return `${t}${m.cond ? ` · ${esc(m.cond)}` : ''}${m.group ? ' · в группе' : ''}`;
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
  const count = (k) => (k === 'all' ? rows.length : rows.filter((r) => r.place === k).length);
  const words = norm(st.q).split(/\s+/).filter(Boolean);
  const hit = rows.filter((r) => (st.tab === 'all' || r.place === st.tab)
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
    </tr>`).join('');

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
  </div></div></div>`;
}
