// Карточки ОЦ «Механизмы и оборудование» из описи — после осмотра (задание
// графа tz-mehanizmy-kartochki-iz-opisi-osmotrschik-gruppiruet-cod-validiruet,
// пользователь 23.11 и 04.12.2026: «На осмотр мы отправляем опись. Осмотрщик по
// описи фотает, группирует… Сгруппированные папки переводятся в карточки и
// направляются в ЦОД»; «Карточки появляются на экране оборудования (раздел)
// после осмотра»).
//
// Как устроено. Осмотрщик в приложении «Осмотр» собирает позиции описи в
// карточку — общая метка group у отметок позиций (kernel/inventories.js). Когда
// назначение с этой описью закончено, каждая его группа становится ОЦ со
// статусом «Осмотрен» (шкала ОЦ механизмов начинается с него — manifest.js
// statusFrom): учреждение и подвед — описи; единица — позиции описи
// (наименование, инв. номер, количество, балансовая стоимость; эти поля в
// карточке только для чтения — ответ 04.12.2026) со ссылкой на строку описи;
// снимки — снимки позиций группы («фото забираются из группы»); состояние
// «Нерабочее» и комментарий — из отметки.
//
// Повторный осмотр той же группы (назначение снова «В работе» и снова
// закончено) дописывает в её карточку новые позиции группы. Позиция, однажды
// взятая в карточку, второй раз не добавляется: ЦОД мог убрать её из карточки
// или перенести — его решение не отменяется новым проходом.
//
// Осмотренная позиция вне групп карточки не получает — в описи она «вне
// карточки» (ответ 23.11.2026); ЦОД может добавить её в карточку сам.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: здесь карточки собираются в браузере по событию
// «inside:inspections». На сервере — обработчик закрытия назначения в одной
// транзакции с ним (иначе две вкладки соберут одну группу дважды); снимки —
// ссылки на файлы хранилища, а не копии.
import { allAssignments } from '../../kernel/inspections.js';
import { inventoryById, markOf } from '../../kernel/inventories.js';
import { scheduleSave } from '../../kernel/persist.js';
import { localIso } from '../../kernel/fmt.js';
import { createUnit, syncMechName } from './form/model.js';

// Записи ОЦ передаёт records.js (store: allRecords, createRecord) — без обратного импорта, чтобы не было круга.

const BROKEN = 'Нерабочее';

// Карточка группы — по ключу «опись|группа».
const keyOf = (invId, group) => `${invId}|${group}`;
const cardOfGroup = (store, key) => store.allRecords().find((r) => r.src && r.src.key === key) || null;

// Позиция описи → единица карточки.
function unitOf(inv, it, mark) {
  return createUnit({
    name: it.name || '',
    inv: it.inv || '',
    qty: String(it.qty || 1),
    cost: it.costBalance != null && it.costBalance !== '' ? String(it.costBalance) : '',
    year: it.year ? String(it.year) : '',
    state: mark.cond === BROKEN ? BROKEN : '',
    comment: mark.comment || '',
    src: { invId: inv.id, itemId: it.id },
  });
}

// Снимки позиции — к единице (категория снимка = id единицы, mechanisms/photos.js).
function takePhotos(holder, unit, mark) {
  const list = (mark.photos || []).filter((p) => p && p.dataUrl && !p.deleted);
  if (!list.length) return;
  holder.photos = holder.photos || {};
  holder.photoFiles = holder.photoFiles || {};
  holder.photoFiles[unit.id] = list.map((p) => ({ id: p.id, name: p.name || 'Снимок', dataUrl: p.dataUrl, at: p.at, by: p.by }));
  holder.photos[unit.id] = list.length;
}

function newCard(store, inv, group, a) {
  const rec = store.createRecord();
  Object.assign(rec, {
    status: 'Осмотрен',
    institution: inv.institution || '',
    podved: inv.podved || '',
    // demo — карточка из демо-осмотра (kernel/inspectionsDemo.js): её скрывает тумблер «Тестовые данные».
    src: { key: keyOf(inv.id, group), invId: inv.id, group, assignId: a.id, by: a.person, at: a.doneAt || localIso(), items: [], ...(a.demo ? { demo: true } : {}) },
  });
  rec.mech.mechanisms = [];
  return rec;
}

// Группы описи, собранные осмотрщиком этого назначения: группа → позиции.
function groupsOf(inv, a) {
  const out = new Map();
  inv.items.forEach((it) => {
    const m = markOf(inv.id, it.id);
    if (!m || !m.group || (m.assignId !== a.id && m.by !== a.person)) return;
    if (!out.has(m.group)) out.set(m.group, []);
    out.get(m.group).push({ it, m });
  });
  return out;
}

export function syncFromInventories(store) {
  let made = 0;
  allAssignments().filter((a) => a.state === 'done' && (a.inventories || []).length).forEach((a) => {
    a.inventories.forEach((invId) => {
      const inv = inventoryById(invId);
      if (!inv) return;
      groupsOf(inv, a).forEach((members, group) => {
        const rec = cardOfGroup(store, keyOf(invId, group));
        const fresh = members.filter(({ it }) => !rec || !rec.src.items.includes(it.id));
        if (!fresh.length) return;
        const card = rec || newCard(store, inv, group, a);
        fresh.forEach(({ it, m }) => {
          const unit = unitOf(inv, it, m);
          card.mech.mechanisms.push(unit);
          takePhotos(card.mech, unit, m);
          card.src.items.push(it.id);
        });
        syncMechName(card.mech);
        card.updatedAt = localIso();
        made += fresh.length;
      });
    });
  });
  if (made) scheduleSave();
  return made;
}

// Где позиция описи сейчас: карточка, куда она взята, или null («вне карточки»).
export function cardOfItem(store, invId, itemId) {
  return store.allRecords().find((r) => ((r.mech || {}).mechanisms || []).some((u) => u.src && u.src.invId === invId && u.src.itemId === itemId)) || null;
}

// --- Правка состава ЦОД по описи ----------------------------------------------
// (задание графа tz-mehanizmy-kartochki-iz-opisi-osmotrschik-gruppiruet-cod-validiruet: ЦОД правит состав карточки
// и обращается к исходной описи; ответ 04.12.2026 «Да, любую» — добавить можно любую позицию описи, в том числе
// «вне карточки» и не осмотренную.) Позиция описи лежит не больше чем в одной карточке: взятая из другой карточки
// переезжает со своими снимками, а не копируется. Карточку, из которой ушла последняя позиция, ЦОД убирает сам —
// пустая карточка остаётся.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: перенос между карточками — одна транзакция на две записи (иначе позиция окажется в двух
// карточках или ни в одной); в журнал карточек — кто, когда и откуда перенёс.

// Все карточки, где лежит позиция описи: «опись|позиция» → запись.
export function itemCards(store, invId) {
  const out = new Map();
  store.allRecords().forEach((r) => ((r.mech || {}).mechanisms || []).forEach((u) => {
    if (u.src && u.src.invId === invId) out.set(u.src.itemId, r);
  }));
  return out;
}

const unitOfItem = (rec, invId, itemId) => ((rec.mech || {}).mechanisms || []).find((u) => u.src && u.src.invId === invId && u.src.itemId === itemId) || null;

// Вынуть единицу из карточки вместе со снимками.
function takeUnit(rec, unit) {
  const m = rec.mech;
  m.mechanisms = m.mechanisms.filter((u) => u !== unit);
  const files = (m.photoFiles || {})[unit.id];
  const count = (m.photos || {})[unit.id];
  if (m.photoFiles) delete m.photoFiles[unit.id];
  if (m.photos) delete m.photos[unit.id];
  syncMechName(m);
  rec.updatedAt = localIso();
  return { unit, files, count };
}
function putUnit(rec, { unit, files, count }) {
  const m = rec.mech;
  // Пустая единица ручной карточки (заведена без состава) уступает место позиции описи.
  m.mechanisms = m.mechanisms.filter((u) => u.src || String(u.name || '').trim());
  m.mechanisms.push(unit);
  if (files) { m.photoFiles = m.photoFiles || {}; m.photoFiles[unit.id] = files; }
  if (count) { m.photos = m.photos || {}; m.photos[unit.id] = count; }
}

// Взять позиции описи в карточку rec: из другой карточки — переносом, вне карточки — новой единицей со снимками
// отметки. Возвращает { added, moved }.
export function takeItems(store, rec, invId, itemIds) {
  const inv = inventoryById(invId);
  if (!inv) return { added: 0, moved: 0 };
  const where = itemCards(store, invId);
  let added = 0;
  let moved = 0;
  if (!rec.mech) rec.mech = { mechanisms: [] };
  itemIds.forEach((id) => {
    const it = inv.items.find((x) => x.id === id);
    if (!it) return;
    const from = where.get(id);
    if (from === rec) return;
    if (from) {
      putUnit(rec, takeUnit(from, unitOfItem(from, invId, id)));
      moved += 1;
    } else {
      const mark = markOf(invId, id) || {};
      const unit = unitOf(inv, it, mark);
      putUnit(rec, { unit });
      takePhotos(rec.mech, unit, mark);
      added += 1;
    }
  });
  if (added || moved) {
    // Ручная карточка получает ссылку на опись: по ней блок «Опись» карточки открывает её сразу.
    if (!rec.src) rec.src = { invId, items: [] };
    syncMechName(rec.mech);
    rec.updatedAt = localIso();
    scheduleSave();
  }
  return { added, moved };
}

// --- «Нет в описи» ------------------------------------------------------------
// Предмет, найденный на месте сверх описи (kernel/inventories.js addExtra), ЦОД берёт в карточку (ответ пользователя
// 08.12.2026 «разбирает ЦОД»): новая единица с наименованием и комментарием осмотрщика. В описи такого предмета нет,
// поэтому поля единицы правятся (src.extra, а не src.invId — не «из описи»). Где он сейчас — по ссылке в единице:
// убрали единицу из карточки — предмет снова ждёт разбора.
export function extraCards(store, invId) {
  const out = new Map();
  store.allRecords().forEach((r) => ((r.mech || {}).mechanisms || []).forEach((u) => {
    if (u.src && u.src.extra && u.src.extra.invId === invId) out.set(u.src.extra.id, r);
  }));
  return out;
}

export function takeExtra(store, rec, invId, x) {
  if (!x || extraCards(store, invId).has(x.id)) return null;
  if (!rec.mech) rec.mech = { mechanisms: [] };
  const unit = createUnit({ name: x.name || '', qty: '1', comment: x.comment || '', src: { extra: { invId, id: x.id } } });
  putUnit(rec, { unit });
  syncMechName(rec.mech);
  rec.updatedAt = localIso();
  scheduleSave();
  return unit;
}

// Выделить позиции в новую карточку «Осмотрен» того же учреждения; возвращает новую запись.
export function splitItems(store, rec, invId, itemIds) {
  const card = store.createRecord();
  Object.assign(card, {
    status: 'Осмотрен',
    institution: rec.institution || '',
    podved: rec.podved || '',
    ...(rec.institutionId ? { institutionId: rec.institutionId } : {}),
    // Собственники и ответственные — те же, что у карточки, из которой выделена.
    owners: [...(rec.owners || [])],
    resp: { ...(rec.resp || {}) },
    src: { invId, items: [], from: rec.id, ...(rec.src && rec.src.demo ? { demo: true } : {}) },
  });
  card.mech.mechanisms = [];
  takeItems(store, card, invId, itemIds);
  return card;
}
