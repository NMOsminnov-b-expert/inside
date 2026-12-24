// Раздел «Справочники» — перечни значений для полей карточек.
// ТЗ: docs/тз/10-spravochniki.md.
//
// Устройство (решения пользователя 02.09.2026):
//   * одно поле — один справочник, всегда: у каждого типа ОИ на каждое поле
//     свой уникальный перечень;
//   * справочники одноимённых полей связаны: правку значения можно применить
//     сразу ко всем выбранным (аккордеон «Связанные справочники»);
//   * слева дерево каталогов «тип ОЦ → тип ОИ»: справочник лежит там, где
//     применяется, и искать его больше негде;
//   * перенос в другой каталог перевешивает привязку на одноимённое поле, а
//     если такого нет — спрашивает, ничего не меняя до ответа;
//   * поля в таблицах невидимы до нажатия: сорок рамок подряд рябят в глазах;
//   * системные перечни отделены разделом, а не подписью;
//   * правят администратор и роль «любая».
import { esc } from '../../kernel/dom.js';
import { createTreePane } from '../../kit/kernel/treePane.js';
import { createTable } from '../../kit/table.js';
import { fmtEni, plural, foldSearch } from '../../kernel/fmt.js';
import { setCrumbs, setActiveNav } from '../../shell/shell.js';
import { session, roleLabel } from '../../kernel/session.js';
import { sortedTypes } from '../../kernel/registry.js';
import {
  allDicts, getDict, CARD_LABEL, canEditDicts, usageOf, dictUsage,
  catalogTree, catalogKey, dictCatalog, createDict, copyDict, removeDict,
  renameDict, setDictNote, addItem, renameItem, removeItem, hasValue, moveItem,
  bindSlot, unbindSlot, freeSlots, moveToCatalog, setFolder, foldersOf, mainSlot,
  slotsWithOwners, linkedDicts, diffWith, addItemTo, removeItemFrom, renameItemIn,
} from '../../kernel/dicts.js';
import { persistView } from '../../kernel/viewState.js';

// Вид — E-state: слева каталог (панель-дерево), справа плашка справочника,
// таблица значений и панель правки. Значение правят в панели, а не в ячейке.
const state = {
  editing: null,       // id значения в панели справа, 'new' — добавление
  props: false,        // открыта панель «Привязка и связи»
  picked: {},          // отмеченные значения справочника: { id: true }
  selected: null,
  q: '',
  showSystem: true,
  // Раскрытые узлы дерева. По умолчанию свёрнуто всё: 130 справочников разом
  // никому не нужны, а сворачивать их вручную при каждом заходе — работа
  // впустую (требование пользователя 02.09.2026).
  open: {},
  creating: false,     // строка ввода названия нового справочника
  removing: null,      // значение, для которого открыт диалог замены
  rmPick: '',         // выбранная в диалоге замена
  replaceMode: 'existing',
  dragItem: null,
  moveOpen: false,     // открыт выбор каталога для переноса
  folderOpen: false,   // открыт выбор папки внутри каталога
  // Аккордеон связанных справочников: раскрыт ли он и какие из них выбраны.
  // По умолчанию выбраны ВСЕ связанные — так просил пользователь; выбор живёт
  // на время работы с этим справочником.
  linkedOff: {},       // id справочников, с которых галочку сняли
  movePick: null,      // автопривязка не сработала — спрашиваем поле
};

// Вид страницы переживает перезагрузку и уход с неё (решение пользователя
// 09.10.2026: «в каком виде мы страницу закрываем, в таком же она потом
// должна открываться», kernel/viewState.js). Меню, отмеченные значения,
// диалоги и перетаскивание — сиюминутные, не сохраняются.
persistView('dicts', state, ['selected', 'q', 'showSystem', 'open']);

const ICON_LOCK = `<svg viewBox="0 0 12 12" width="11" height="11" aria-hidden="true">
  <path d="M3.2 5.4V4a2.8 2.8 0 0 1 5.6 0v1.4M2.6 5.4h6.8v5H2.6z"
    fill="none" stroke="currentColor" stroke-width="1.1" stroke-linejoin="round"/></svg>`;

const ICON_GRIP = `<svg viewBox="0 0 10 14" width="10" height="14" aria-hidden="true">
  <circle cx="3" cy="3" r="1.1"/><circle cx="7" cy="3" r="1.1"/>
  <circle cx="3" cy="7" r="1.1"/><circle cx="7" cy="7" r="1.1"/>
  <circle cx="3" cy="11" r="1.1"/><circle cx="7" cy="11" r="1.1"/></svg>`;

const ICON_FOLDER = `<svg viewBox="0 0 14 12" width="12" height="11" aria-hidden="true">
  <path d="M1.4 3V2.1h4l1 1.3h6.2v7.5H1.4z" fill="none" stroke="currentColor"
    stroke-width="1.1" stroke-linejoin="round"/></svg>`;

const ICON_CHEV = `<svg class="dc-tree-chev" viewBox="0 0 12 12" width="10" height="10" aria-hidden="true">
  <path d="M4.4 2.6 7.8 6l-3.4 3.4" fill="none" stroke="currentColor" stroke-width="1.6"
    stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// --- дерево каталогов ------------------------------------------------------

function matchesDict(d) {
  if (!state.showSystem && d.system) return false;
  if (!state.q) return true;
  // «ё» приводится к «е» с обеих сторон (foldSearch): её пишут вперемешку, а
  // ищут по памяти, не думая о двух точках.
  const hay = foldSearch([d.name, d.note, ...d.items.map((i) => i.value)].join(' '));
  return foldSearch(state.q).split(/\s+/).filter(Boolean).every((w) => hay.includes(w));
}

const ICON_PATH = {
  'residential-house': '<path d="M4 20V9l8-5 8 5v11M9 20v-6h6v6"/>',
  civil: '<path d="M4 21h16M6 21V5h8v16M14 9h4v12M9 9h2M9 13h2M9 17h2"/>',
  apartment: '<path d="M5 21V4h14v17M9 8h2M13 8h2M9 12h2M13 12h2M10 21v-4h4v4"/>',
  'land-plot': '<path d="M3 18 9 6l4 7 3-4 5 9z"/>',
  mechanisms: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
  vehicle: '<path d="M3 16V8h11v8M14 11h4l3 3v2h-7"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
  '': '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
};
const TONE = { 'residential-house': 'blue', civil: 'teal', apartment: 'violet', 'land-plot': 'green', mechanisms: 'amber', vehicle: 'rose' };
const toneOfType = (id) => TONE[id] || 'slate';
const icon = (id, s = 14) => `<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON_PATH[id] || ICON_PATH['']}</svg>`;
const ICON_CLOSE = '<svg width="14" height="14" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m3 3 6 6M9 3l-6 6"/></svg>';
const pane = createTreePane({ key: 'mockup.dicts', title: 'Справочники', search: 'Справочник или значение', width: 340, min: 260, max: 560 });

const leaf = (d) => ({ id: `d|${d.id}`, label: d.name, title: d.note || d.name, count: d.items.length, pick: true, cls: 'dc-leaf',
  mark: d.system ? `<span class="dc-flags"><i class="dc-flag" title="Системный">${ICON_LOCK}</i></span>` : '' });

// Тип ОЦ → карточка → папка → справочник. При поиске ветки раскрыты: иначе найденное не увидеть.
function treeNodes() {
  const find = !!state.q.trim();
  const open = (id) => find || !!state.open[id];
  const branch = (id, label, count, children, more = {}) => ({ id, label, count, children, open: open(id), ...more });
  return catalogTree().map((type) => {
    let total = 0;
    const cards = type.cards.map((c) => {
      const folders = (c.folders || []).map((f) => ({ ...f, dicts: f.dicts.filter(matchesDict) })).filter((f) => f.dicts.length || !find);
      const own = c.dicts.filter(matchesDict);
      const n = own.length + folders.reduce((a, f) => a + f.dicts.length, 0);
      if (!n) return null;
      total += n;
      return branch(`c|${c.key}`, c.label, n, [...folders.map((f) => branch(`f|${f.key}`, f.name, f.dicts.length, f.dicts.map(leaf), { cls: 'dc-folder' })), ...own.map(leaf)], { cls: 'dc-folder' });
    }).filter(Boolean);
    return total ? branch(`t|${type.typeId}`, type.label, total, cards, { cls: `dc-group dc-tone-${toneOfType(type.typeId)}`, icon: `<span class="dc-gicon">${icon(type.typeId)}</span>` }) : null;
  }).filter(Boolean);
}

function catalogHTML() {
  const sys = allDicts().filter((d) => d.system).length;
  return pane.html({ nodes: treeNodes(), q: state.q, selected: state.selected ? `d|${state.selected}` : null, count: allDicts().length, empty: 'Ничего не найдено',
    filters: `<div class="dc-chips"><button type="button" class="dc-chip" data-dc-sys aria-pressed="${state.showSystem}" title="Системные перечни управляют логикой карточек и правке не подлежат">Системные<span>${sys}</span></button></div>`,
    foot: canEditDicts() ? (state.creating
      ? '<div class="dc-new"><input class="input" data-dc-new-name autocomplete="off" placeholder="Название справочника — Enter"><button type="button" class="btn btn-ghost" data-dc-new-cancel>Отмена</button></div>'
      : '<button type="button" class="btn btn-primary dc-add" data-dc-new>+ Справочник</button>') : '' });
}

const editable = (d) => canEditDicts() && !d.system;

function headHTML(d) {
  const slot = mainSlot(d);
  const used = d.items.filter((it) => usageOf(d, it.value).count).length;
  return `<header class="dc-head plate">
    <div class="dc-head-main">
      <button type="button" class="dc-back" data-dc-back>‹ Справочники</button>
      <div class="dc-eyebrow dc-tone-${toneOfType(slot && slot.typeId)}"><span>${icon(slot ? slot.typeId : '', 13)}</span>${slot
    ? `${esc(slot.typeLabel)}<span class="dc-sep">›</span>${esc(CARD_LABEL[slot.card] || slot.card)}${d.folder ? `<span class="dc-sep">›</span>${esc(d.folder)}` : ''}` : 'Не привязан к полю'}</div>
      <h2 class="dc-title">${esc(d.name)}</h2>
      <div class="dc-badges">
        ${slot ? `<span class="dc-badge dc-tone-blue" title="Поле карточки">${esc(slot.label)}</span>` : '<span class="dc-badge dc-tone-amber">Не привязан</span>'}
        <span class="dc-badge">${d.kind === 'group' ? 'С разделами' : 'Плоский перечень'}</span>
        ${d.system ? `<span class="dc-badge">${ICON_LOCK}Системный</span>` : ''}
        <button type="button" class="btn btn-ghost btn-sm" data-dc-props aria-pressed="${state.props}">Привязка и связи</button>
      </div>
    </div>
    <div class="dc-stats">
      <div class="dc-stat"><b>${d.items.length}</b><span>${plural(d.items.length, 'значение', 'значения', 'значений')}</span></div>
      <div class="dc-stat dc-stat-used"><b>${used}</b><span>выбрано хоть раз</span></div>
      <div class="dc-use"><div class="dc-ring" style="--p:${d.items.length ? Math.round((used / d.items.length) * 100) : 0}"></div>
        <div class="dc-stat"><b>${dictUsage(d)}</b><span>${plural(dictUsage(d), 'вхождение', 'вхождения', 'вхождений')}</span></div></div>
    </div>
  </header>`;
}

// Строка массовых действий появляется над таблицей, когда значения отмечены
function pickedHTML(d) {
  const n = d.items.filter((it) => state.picked[it.id]).length;
  return n ? `<div class="dc-bar"><b>Выбрано ${n}</b><button type="button" class="btn btn-ghost btn-sm" data-pick-link title="Добавить выбранные значения в отмеченные связанные справочники">Догрузить в связанные</button>
    <button type="button" class="btn btn-danger btn-sm" data-pick-del>Удалить выбранные</button><span class="dc-sp"></span><button type="button" class="btn btn-ghost btn-sm" data-pick-none>Снять</button></div>` : '';
}

const zone = (tone, n, title, body) => `<section class="ft-zone ft-zone-${tone}"><div class="ft-zone-head"><span class="ft-zone-index">${n}</span><b>${title}</b></div><div class="ft-zone-body">${body}</div></section>`;

// Панель справа: значение, новое значение или привязка справочника
function plateHTML(d) {
  const edit = editable(d);
  const shut = `<button type="button" class="dc-x" data-dc-close aria-label="Закрыть" title="Закрыть">${ICON_CLOSE}</button>`;
  const wrap = (kind, name, body, foot = '') => `<aside class="dc-plate" data-dc-plate role="dialog" aria-label="${esc(kind)}">
    <div class="dc-plate-h"><span class="dc-plate-ty">${esc(kind)}</span><b>${esc(name)}</b>${shut}</div>
    <div class="dc-plate-b ft-inner">${body}</div>${foot ? `<div class="dc-plate-f">${foot}</div>` : ''}</aside>`;
  const field = (label, input) => `<label class="dc-field"><span class="dc-lbl">${label}</span>${input}</label>`;
  if (state.editing === 'new') {
    return wrap('Новое', 'Новое значение', zone('blue', 1, 'Название', field('Значение', '<input class="input" data-item-new placeholder="Введите и нажмите Enter" autocomplete="off">')),
      '<span class="dc-sp"></span><button type="button" class="btn btn-ghost" data-dc-close>Отмена</button><button type="button" class="btn btn-primary" data-item-create>Добавить</button>');
  }
  const it = d.items.find((x) => x.id === state.editing);
  if (it) {
    const { count } = usageOf(d, it.value);
    return wrap('Значение', it.value,
      zone('blue', 1, 'Название', field('Значение', `<input class="input" data-item-value="${esc(it.id)}" value="${esc(it.value)}" ${edit ? '' : 'disabled'}>`)
        + field('Пояснение', `<textarea class="textarea dc-desc" rows="2" data-item-note="${esc(it.id)}" ${edit ? '' : 'disabled'}>${esc(it.note || '')}</textarea>`))
      + zone('teal', 2, 'Применение', `<div class="dc-usecard"><b>${count}</b><span>${count ? `${plural(count, 'объект', 'объекта', 'объектов')} с этим значением` : 'Значение ни разу не выбрано'}</span></div>
        ${count ? `<button type="button" class="btn btn-ghost btn-sm" data-item-usage="${esc(it.id)}">Показать объекты</button>` : ''}`),
      edit ? `<button type="button" class="btn btn-danger btn-ghost" data-item-del="${esc(it.id)}">Удалить</button><span class="dc-sp"></span><button type="button" class="btn btn-primary" data-dc-close>Готово</button>` : '');
  }
  if (!state.props) return '';
  return wrap('Справочник', d.name,
    zone('blue', 1, 'Название', field('Название', `<input class="input" data-dc-name value="${esc(d.name)}" ${edit ? '' : 'disabled'}>`)
      + field('Пояснение', `<input class="input" data-dc-note value="${esc(d.note)}" placeholder="Когда применять" ${edit ? '' : 'disabled'}>`)
      + `<div class="dc-hint">Создан: ${esc(d.createdBy)}${d.createdAt !== '—' ? ` · ${esc(d.createdAt)}` : ''}<br>Изменён: ${d.updatedAt ? `${esc(d.updatedBy)} · ${esc(d.updatedAt)}` : 'не менялся'}</div>`)
    + zone('violet', 2, 'Где применяется', whereHTML(d)) + zone('teal', 3, 'Связанные справочники', linkedHTML(d)),
    canEditDicts() ? `${editable(d) && !mainSlot(d) ? '<button type="button" class="btn btn-danger btn-ghost" data-dc-del>Удалить</button>' : ''}<span class="dc-sp"></span><button type="button" class="btn btn-ghost" data-dc-copy title="Копия со всеми значениями, без привязки к полю">Копировать</button>` : '');
}

function overviewHTML() {
  const tiles = catalogTree().map((t) => {
    const ds = t.cards.flatMap((c) => [...c.dicts, ...(c.folders || []).flatMap((f) => f.dicts)]);
    if (!ds.length) return '';
    const vals = ds.reduce((n, d) => n + d.items.length, 0);
    return `<button type="button" class="dc-tile dc-tone-${toneOfType(t.typeId)}" data-dc-tile="t|${esc(t.typeId)}"><span class="dc-gicon">${icon(t.typeId, 16)}</span><b>${esc(t.label)}</b>
      <span class="dc-tile-n"><span><b>${ds.length}</b>${plural(ds.length, 'справочник', 'справочника', 'справочников')}</span><span><b>${vals.toLocaleString('ru')}</b>${plural(vals, 'значение', 'значения', 'значений')}</span></span></button>`;
  }).join('');
  const longest = allDicts().slice().sort((a, b) => b.items.length - a.items.length).slice(0, 6);
  return `<section class="dc-ov plate"><h2>Справочники</h2><p>Перечни значений для полей карточек. Выберите раздел слева или начните с плитки.</p>
    <div class="dc-tiles">${tiles}</div>
    <h3>Самые длинные</h3><div class="dc-toplist">${longest.map((d) => `<button type="button" data-dict="${esc(d.id)}"><span class="dc-ell">${esc(d.name)}</span><span class="muted">${d.items.length}</span></button>`).join('')}</div></section>`;
}

const VALUE_COLS = [
  { key: 'pick', label: '', width: 40, html: (r) => (r.edit ? `<input type="checkbox" data-item-pick="${esc(r.id)}" ${state.picked[r.id] ? 'checked' : ''} aria-label="Выбрать «${esc(r.value)}»">` : '') },
  { key: 'ord', label: '№', width: 64, html: (r) => `<span class="dc-c-ord">${r.edit ? `<span class="dc-grip" title="Перетащите, чтобы изменить порядок">${ICON_GRIP}</span>` : ''}<span class="dc-ord">${r.ord}</span></span>` },
  { key: 'value', label: 'Значение', minWidth: 220, filter: 'text', pinned: true, html: (r) => `<span class="dc-vname">${esc(r.value)}</span>` },
  { key: 'note', label: 'Пояснение', width: 280, filter: 'text', html: (r) => (r.note ? esc(r.note) : '<span class="muted">—</span>') },
  { key: 'use', label: 'Объектов', width: 150, num: true, filter: 'number', html: (r) => (r.use ? `<span class="dc-usebar"><span class="dc-track"><i style="width:${Math.max(6, (r.use / r.max) * 100)}%"></i></span><b>${r.use}</b></span>` : '<span class="muted">—</span>') },
];
const table = { key: '', t: null };

function whereHTML(d) {
  const edit = canEditDicts() && !d.system;
  const slot = mainSlot(d);

  // Цепочка привязки — одной строкой, как блок-схема: три коробки в столбик
  // занимали пол-экрана ради трёх слов (пользователь 03.09.2026). Ширина шагов
  // подбирается по содержимому, длинные названия сжимаются с многоточием.
  const chain = slot ? `<div class="dc-chain">
      <span class="dc-chain-step" title="Тип объекта оценки: ${esc(slot.typeLabel)}">${esc(slot.typeLabel)}</span>
      <span class="dc-chain-arrow">${ICON_CHEV}</span>
      <span class="dc-chain-step" title="Тип объекта имущества: ${esc(CARD_LABEL[slot.card] || slot.card)}">${esc(CARD_LABEL[slot.card] || slot.card)}</span>
      <span class="dc-chain-arrow">${ICON_CHEV}</span>
      <span class="dc-chain-step field" title="Поле карточки: ${esc(slot.label)}">${esc(slot.label)}</span>
      ${d.folder ? `<span class="dc-chain-folder" title="Папка внутри каталога">${ICON_FOLDER}${esc(d.folder)}</span>` : ''}
    </div>`
    : `<div class="dc-chain empty">Ни к чему не привязан — карточки его не видят${
        edit ? ', нажмите «Привязать к полю»' : ''}</div>`;

  const act = (attr, label, primary) => `<button type="button" class="btn ${primary ? 'btn-primary' : 'btn-ghost'} btn-sm" ${attr}>${label}</button>`;
  const acts = !canEditDicts() ? '' : d.system ? '<div class="dc-hint">Системный перечень: привязку менять нельзя.</div>'
    : `<div class="dc-acts">${slot ? act('data-folder-open', 'Папка') + act('data-move-open', 'Перенести') + act('data-unbind', 'Отвязать') : act('data-move-open', 'Привязать к полю', true)}</div>`;
  return `${chain}${acts}${state.folderOpen && edit ? folderPickerHTML(d) : ''}${state.moveOpen && canEditDicts() ? movePickerHTML(d) : ''}${state.movePick && canEditDicts() ? moveChoiceHTML(d) : ''}`;
}

// Выбор папки внутри того же каталога: существующая, новая или без папки.
// Пользователь: «раз есть папки, можно перемещать в эту папку справочник
// внутри ОИ».
function folderPickerHTML(d) {
  const main = mainSlot(d);
  const list = main ? foldersOf(main.typeId, main.card) : [];

  return `<div class="dc-picker">
    <div class="dc-picker-head">Папка внутри каталога
      <button class="btn btn-ghost btn-sm" data-folder-close style="margin-left:auto">Закрыть</button></div>
    <div class="dc-picker-note">Папки группируют справочники одного типа ОИ — например,
      разделы конструктивного состава. Привязка к полю от папки не зависит.</div>
    <div class="dc-picker-slots">
      <button class="dc-slot ${d.folder ? '' : 'here'}" data-folder-set=""
        ${d.folder ? '' : 'disabled'}><b>Без папки</b><span>прямо в каталоге</span></button>
      ${list.map((f) => `<button class="dc-slot ${f === d.folder ? 'here' : ''}"
        data-folder-set="${esc(f)}" ${f === d.folder ? 'disabled' : ''}>
        <b>${esc(f)}</b><span>${f === d.folder ? 'здесь сейчас' : 'перенести сюда'}</span></button>`).join('')}
    </div>
    <div class="dc-field dc-field-folder">
      <input data-folder-new autocomplete="off" placeholder="Новая папка — введите название и нажмите Enter">
    </div>
  </div>`;
}

// Выбор каталога для переноса: тип ОЦ → тип ОИ. Поле подбирается по ключу.
function movePickerHTML(d) {
  const tree = catalogTree().filter((t) => t.typeId);
  const here = dictCatalog(d);
  const main = mainSlot(d);

  return `<div class="dc-picker">
    <div class="dc-picker-head">${main ? 'Куда перенести' : 'Куда привязать'}
      <button class="btn btn-ghost btn-sm" data-move-close style="margin-left:auto">Закрыть</button></div>
    <div class="dc-picker-note">${main
      ? 'Привязка перейдёт на одноимённое поле выбранного каталога. Если такого поля там нет — спросим, к какому привязать.'
      : 'Выберите каталог — дальше покажем свободные поля в нём.'}</div>
    ${tree.map((t) => `<div class="dc-picker-type">${esc(t.label)}</div>
      <div class="dc-picker-slots">
        ${t.cards.map((c) => `<button class="dc-slot ${c.key === here ? 'here' : ''}"
          data-move-to="${esc(c.typeId)}|${esc(c.card)}" ${c.key === here ? 'disabled' : ''}>
          <b>${esc(c.label)}</b><span>${c.key === here ? 'здесь сейчас'
            : `${c.dicts.length} ${plural(c.dicts.length, 'справочник', 'справочника', 'справочников')}`}</span>
        </button>`).join('')}
      </div>`).join('')}
  </div>`;
}

// Одноимённого поля не нашлось (или оно занято) — спрашиваем, ничего не меняя.
function moveChoiceHTML() {
  const { options, targetLabel, taken, busySlots } = state.movePick;
  const busy = busySlots || [];

  const slotBtn = (s, byName) => `<button class="dc-slot ${byName ? 'busy' : ''}"
    data-bind-slot="${esc(s.typeId)}|${esc(s.card)}|${esc(s.field)}|${esc(s.label)}"
    ${byName ? `data-bind-busy="${esc(byName)}"` : ''}>
    <b>${esc(s.label)}</b>
    <span>${byName ? `занято: ${esc(byName)}` : esc(CARD_LABEL[s.card] || s.card)}</span>
  </button>`;

  return `<div class="dc-picker warn">
    <div class="dc-picker-head">${taken
      ? `Одноимённое поле занято справочником «${esc(taken)}»`
      : `В каталоге «${esc(targetLabel)}» нет поля с тем же названием`}
      <button class="btn btn-ghost btn-sm" data-move-cancel style="margin-left:auto">Отмена</button></div>
    <div class="dc-picker-note">Выберите поле, к которому привязать справочник.
      Пока не выберете — ничего не изменится.</div>

    ${options.length ? `<div class="dc-picker-sub">Свободные поля</div>
      <div class="dc-picker-slots">${options.map((s) => slotBtn(s, '')).join('')}</div>` : ''}

    ${busy.length ? `<div class="dc-picker-sub">Занятые поля — можно заменить</div>
      <div class="dc-picker-note">У поля уже есть справочник. Если выбрать его,
        прежний перечень отвяжется и уйдёт в «Не привязаны» — значения при этом
        сохранятся.</div>
      <div class="dc-picker-slots">${busy.map((s) => slotBtn(s, s.byName)).join('')}</div>` : ''}

    ${!options.length && !busy.length
      ? '<div class="dc-empty">В этом каталоге нет ни одного поля.</div>' : ''}
  </div>`;
}


// --- блок 05: связанные справочники ---------------------------------------
//
// Связаны те, что привязаны к одноимённым полям: «Фундамент» у гражданского,
// производственного и жилого зданий. Общего перечня нет — каждый живёт сам,
// но правку значения можно применить ко всем отмеченным разом. Отмечены по
// умолчанию все (решение пользователя 02.09.2026).

function linkedTargets(d) {
  return linkedDicts(d).filter((x) => !state.linkedOff[x.id]);
}

// Чего не хватает связанным справочникам. Считаем УНИКАЛЬНЫЕ значения, а не
// сумму по справочникам: «не хватает 25» при двух реально разных значениях —
// это про количество записей, а человек считает значения (пользователь
// 03.09.2026). Отдельно считаем то же по неотмеченным: если догружать нечего
// только потому, что галочки сняты, это надо сказать, а не отвечать «всё есть».
function gapsOf(d, chosen, linked) {
  const uniq = (list) => {
    const set = new Set();
    list.forEach((x) => diffWith(d, x).onlyMine.forEach((v) => set.add(v)));
    return set.size;
  };

  const off = linked.filter((x) => !chosen.includes(x));

  return {
    values: uniq(chosen),
    dicts: chosen.filter((x) => diffWith(d, x).onlyMine.length).length,
    records: chosen.reduce((n, x) => n + diffWith(d, x).onlyMine.length, 0),
    offValues: uniq(off),
  };
}

function linkedHTML(d) {
  const linked = d && !d.system ? linkedDicts(d) : [];

  if (!linked.length) return `<div class="dc-hint">${d && d.system ? 'Системный перечень правится только вместе с кодом.' : 'У этого поля нет одноимённых в других типах объектов.'}</div>`;

  const chosen = linkedTargets(d);
  const gaps = gapsOf(d, chosen, linked);

  return `<div class="dc-hint">То же поле «${esc(mainSlot(d).label)}» у других типов объектов. Отмеченные (${chosen.length} из ${linked.length}) меняются вместе с этим.
      <button type="button" class="linklike" data-linked-all="${chosen.length === linked.length ? 'off' : 'on'}">${chosen.length === linked.length ? 'снять все' : 'выбрать все'}</button></div>
    <div class="dc-side-body">
      ${linked.map((x) => {
        const on = !state.linkedOff[x.id];
        const diff = diffWith(d, x);
        const same = !diff.onlyMine.length && !diff.onlyTheirs.length;
        return `<label class="dc-linked-row ${on ? 'on' : ''}">
          <input type="checkbox" data-linked="${esc(x.id)}" ${on ? 'checked' : ''}>
          <span class="dc-linked-main">
            <b>${esc(x.slot.typeLabel)}</b>
            <span>${esc(CARD_LABEL[x.slot.card] || x.slot.card)} · ${x.items.length}
              ${plural(x.items.length, 'значение', 'значения', 'значений')}</span>
          </span>
          <span class="dc-linked-diff ${same ? 'same' : ''}">${same
            ? 'состав совпадает'
            : `${diff.onlyMine.length ? `нет ${diff.onlyMine.length}` : ''}${
                diff.onlyMine.length && diff.onlyTheirs.length ? ' · ' : ''}${
                diff.onlyTheirs.length ? `лишних ${diff.onlyTheirs.length}` : ''}`}</span>
        </label>`;
      }).join('')}
    </div>

    ${canEditDicts() ? `<div class="dc-side-foot">
      <button class="btn btn-ghost btn-sm" data-linked-sync
        title="Добавить отмеченным справочникам значения, которых у них нет">
        Догрузить недостающие${gaps.values ? ` · ${gaps.values}` : ''}</button>
      ${!gaps.values && gaps.offValues
        ? `<div class="dc-side-tip">У отмеченных всё есть.
            Не хватает ${gaps.offValues} ${plural(gaps.offValues, 'значения', 'значений', 'значений')}
            у неотмеченных — отметьте их, чтобы догрузить.</div>` : ''}
    </div>` : ''}`;
}

// --- диалог удаления значения ---------------------------------------------
//
// Пользователь 02.09.2026: «текущее окно удаления значения при использовании в
// ОИ/ОЦ не проработано по дизайну». Переделано: сверху — что произойдёт и со
// сколькими объектами, дальше выбор замены крупными карточками, внизу таблица
// затронутых объектов со статусами. Кнопка называет действие, а не «ОК».

function removeDialogHTML(d) {
  const it = state.removing;
  if (!it) return '';
  const { count, places } = usageOf(d, it.value);
  const others = d.items.filter((x) => x.id !== it.id);
  // Замена — выбранное в списке (state.rmPick), а не всегда первое: подсказка
  // «Объекты перейдут на …» называла первое значение, что бы ни выбрали
  // (код-ревью 09.10.2026).
  const replaceTo = others.some((x) => x.value === state.rmPick) ? state.rmPick
    : (others[0] ? others[0].value : '');

  return `<div class="dc-modal-back" data-rm-back>
    <div class="dc-modal wide" role="dialog" aria-label="Удаление значения">
      <div class="dc-modal-head">
        <span class="dc-modal-kicker">Удаление значения справочника</span>
        <b>${esc(it.value)}</b>
      </div>

      <div class="dc-modal-body">
        <div class="dc-warn-box">
          <span class="dc-warn-n">${count}</span>
          <span class="dc-warn-text">
            ${plural(count, 'объект использует', 'объекта используют', 'объектов используют')}
            это значение в поле «${esc(mainSlot(d) ? mainSlot(d).label : d.name)}».
            <i>Просто удалить нельзя: в карточках осталось бы значение, которого нет
            в справочнике. Выберите, на что заменить.</i>
          </span>
        </div>

        <div class="dc-choices">
          <label class="dc-choice ${state.replaceMode === 'existing' ? 'on' : ''}">
            <input type="radio" name="rm-mode" data-rm-mode="existing"
              ${state.replaceMode === 'existing' ? 'checked' : ''}>
            <span class="dc-choice-body">
              <b>Заменить существующим значением</b>
              <i>Объекты перейдут на выбранное, «${esc(it.value)}» исчезнет из перечня.</i>
              <select class="select" data-rm-existing ${state.replaceMode === 'existing' ? '' : 'disabled'}>
                ${others.length ? others.map((x) => `<option ${x.value === replaceTo ? 'selected' : ''}>${esc(x.value)}</option>`).join('')
                  : '<option value="">других значений нет</option>'}
              </select>
            </span>
          </label>

          <label class="dc-choice ${state.replaceMode === 'new' ? 'on' : ''}">
            <input type="radio" name="rm-mode" data-rm-mode="new"
              ${state.replaceMode === 'new' ? 'checked' : ''}>
            <span class="dc-choice-body">
              <b>Переименовать</b>
              <i>Новое название встанет и в перечне, и во всех ${count}
                ${plural(count, 'объекте', 'объектах', 'объектах')}.</i>
              <input class="input" data-rm-new placeholder="Новое название"
                ${state.replaceMode === 'new' ? '' : 'disabled'}>
            </span>
          </label>
        </div>

        ${places.length ? `<div class="dc-sub">Затронутые объекты
            <span class="dc-count">${count}</span></div>
          <div class="dc-places">
            <div class="dc-place head">
              <span>Код ЕНИ</span><span>Адрес</span><span>Карточка</span><span>Статус</span>
            </div>
            ${places.slice(0, 10).map((p) => `<div class="dc-place">
              <span class="mono">${esc(fmtEni(p.eni))}</span>
              <span class="ell" title="${esc(p.title)}">${esc(p.title)}</span>
              <span class="ell muted">${esc(p.card)}${p.oiName ? ' · ' + esc(p.oiName) : ''}</span>
              <span class="ell muted">${esc(p.status || '—')}</span>
            </div>`).join('')}
            ${count > 10 ? `<div class="dc-place more">…и ещё ${count - 10}
              ${plural(count - 10, 'объект', 'объекта', 'объектов')}</div>` : ''}
          </div>` : ''}
      </div>

      <div class="dc-modal-foot">
        <span class="dc-modal-hint">${state.replaceMode === 'new'
          ? 'Значение будет переименовано во всех объектах'
          : (replaceTo ? `Объекты перейдут на «${esc(replaceTo)}»` : 'Выберите замену')}</span>
        <button class="btn btn-ghost" data-rm-cancel>Отмена</button>
        <button class="btn btn-primary" data-rm-ok>${state.replaceMode === 'new'
          ? 'Переименовать' : 'Заменить и удалить'}</button>
      </div>
    </div>
  </div>`;
}

// --- сборка ----------------------------------------------------------------

function viewHTML() {
  const d = state.selected ? getDict(state.selected) : null;
  const notice = canEditDicts() ? '' : `<div class="dc-notice">Справочники правят администратор и роль «любая». Ваша роль — «${esc(roleLabel(session.state.role))}»: состав и привязки видны, изменения недоступны.</div>`;
  const side = d ? plateHTML(d) : '';
  return `<div class="dc${d ? ' has-dict' : ''}">${notice}<div class="dc-layout">${catalogHTML()}
    <div class="dc-work">${d ? `${headHTML(d)}<div class="dc-body"><section class="dc-values plate">${pickedHTML(d)}<div class="dc-host" data-values></div></section>
      <div class="dc-formwrap${side ? '' : ' closed'}">${side ? `<div class="dc-scrim" data-dc-close></div>${side}` : ''}</div></div>` : overviewHTML()}</div></div>
    ${d ? removeDialogHTML(d) : ''}</div>`;
}

export function mountDicts(host) {
  const scope = host.scope;
  document.body.dataset.page = 'dictionaries';
  setActiveNav('dict');
  setCrumbs([{ label: 'Главная', to: '#/' }, { label: 'Справочники', current: true }]);

  function render() {
    scope.setHTML(viewHTML());
    const d = state.selected ? getDict(state.selected) : null;
    const box = scope.$('[data-values]');
    if (d && box) {
      const max = Math.max(1, ...d.items.map((it) => usageOf(d, it.value).count));
      const rows = d.items.map((it, i) => ({ id: it.id, ord: i + 1, value: it.value, note: it.note || '', group: it.group || '', use: usageOf(d, it.value).count, max, edit: editable(d), on: state.editing === it.id }));
      table.t = createTable(box, { id: 'dict-values', page: true, rows, cols: editable(d) ? VALUE_COLS : VALUE_COLS.slice(1), state: table.key === d.id ? table.t : null,
        word: ['значение', 'значения', 'значений'], placeholder: 'Найти значение', group: rows.some((r) => r.group) ? (r) => r.group || 'Без раздела' : null,
        actions: editable(d) ? '<button type="button" class="btn btn-primary btn-sm" data-item-add>+ Значение</button>' : '', empty: ['Значений пока нет', 'Добавьте первое значение — оно появится в поле карточки'],
        onRow: (r) => { state.editing = r.id; state.props = false; render(); }, onPaint: () => bindRows(d, box) });
      table.key = d.id;
    }
    bind();
  }

  // Строки таблицы: отметка и перетаскивание порядка. Порядок меняют только в исходной сортировке.
  function bindRows(d, box) {
    box.querySelectorAll('[data-item-pick]').forEach((cb) => {
      cb.closest('td').onclick = (e) => e.stopPropagation();
      cb.onchange = () => { if (cb.checked) state.picked[cb.dataset.itemPick] = true; else delete state.picked[cb.dataset.itemPick]; render(); };
      const tr = cb.closest('tr');
      const st = table.key === d.id && table.t ? table.t.state : {};
      if (st.sort || st.q) return;
      tr.dataset.item = cb.dataset.itemPick;
      tr.draggable = true;
      tr.ondragstart = () => { state.dragItem = tr.dataset.item; tr.classList.add('dragging'); };
      tr.ondragend = () => { state.dragItem = null; render(); };
      tr.ondragover = (e) => { if (!state.dragItem || state.dragItem === tr.dataset.item) return; e.preventDefault(); box.querySelectorAll('tr[data-item]').forEach((x) => x.classList.toggle('drop-over', x === tr)); };
      tr.ondrop = (e) => { e.preventDefault(); if (!state.dragItem) return; moveItem(d, state.dragItem, tr.dataset.item); state.dragItem = null; render(); };
    });
  }

  function choose(id) {
    Object.assign(state, { selected: id, editing: null, props: false, moveOpen: false, folderOpen: false, movePick: null, linkedOff: {}, picked: {} });
    render();
  }

  function bind() {
    pane.bind(scope.root, {
      onSelect(id) { if (id.startsWith('d|')) choose(id.slice(2)); else { state.open[id] = !state.open[id]; render(); } },
      onToggle(id, open) { state.open[id] = open; render(); },
      onSearch(v) { state.q = v; render(); },
    });
    scope.$$('[data-dc-tile]').forEach((b) => b.onclick = () => { state.open[b.dataset.dcTile] = true; render(); });
    scope.$$('[data-dict]').forEach((b) => b.onclick = () => choose(b.dataset.dict));
    const props = scope.$('[data-dc-props]');
    if (props) props.onclick = () => { state.props = !state.props || !!state.editing; state.editing = null; render(); };
    scope.$$('[data-dc-close]').forEach((b) => b.onclick = () => { state.editing = null; state.props = false; render(); });

    const pickNone = scope.$('[data-pick-none]');
    if (pickNone) pickNone.onclick = () => { state.picked = {}; render(); };

    // Догрузить выбранные значения в отмеченные связанные справочники — та же
    // операция, что и поштучное добавление, только пачкой.
    const pickLink = scope.$('[data-pick-link]');
    if (pickLink) pickLink.onclick = () => {
      const targets = linkedTargets(d);
      if (!targets.length) { host.toast('Не выбран ни один связанный справочник', 'warn'); return; }

      let added = 0;
      d.items.filter((it) => state.picked[it.id])
        .forEach((it) => { added += addItemTo(targets, it.value, it.group); });

      state.picked = {};
      render();
      host.toast(added ? `Добавлено значений: ${added}` : 'У связанных справочников всё уже есть',
        added ? 'ok' : 'warn');
    };

    // Массовое удаление: используемые значения не трогаем — для них нужна
    // замена, а она выбирается по одному (блок «удаление с заменой»).
    const pickDel = scope.$('[data-pick-del]');
    if (pickDel) pickDel.onclick = async () => {
      const chosen = d.items.filter((it) => state.picked[it.id]);
      const used = chosen.filter((it) => usageOf(d, it.value).count);
      const free = chosen.filter((it) => !usageOf(d, it.value).count);

      if (!free.length) {
        host.toast('Все выбранные значения используются — удалять их нужно с заменой', 'warn');
        return;
      }

      const ok = await host.confirm({
        title: 'Удаление значений',
        okLabel: `Удалить ${free.length}`,
        danger: true,
        text: `Будет удалено ${free.length} ${plural(free.length, 'значение', 'значения', 'значений')}.`
          + (used.length ? ` Ещё ${used.length} используются в объектах — они останутся,`
            + ' такие значения удаляются по одному, с заменой.' : ''),
      });
      if (!ok) return;

      // Те же значения — из отмеченных связанных справочников: перечни
      // одноимённых полей должны оставаться в согласии.
      const targets = linkedTargets(d);
      let alsoDicts = 0;
      free.forEach((it) => {
        removeItem(d, it, null);
        alsoDicts = Math.max(alsoDicts, removeItemFrom(targets, it.value, null).dicts);
      });

      state.picked = {};
      render();
      host.toast(alsoDicts
        ? `Удалено ${free.length}; затронуто связанных справочников: ${alsoDicts}`
        : `Удалено значений: ${free.length}`, 'ok');
    };

    const toList = scope.$('[data-dc-back]');
    if (toList) toList.onclick = () => choose(null);
    const sys = scope.$('[data-dc-sys]');
    if (sys) sys.onclick = () => { state.showSystem = !state.showSystem; render(); };

    // --- создание строкой, без отдельного окна ---
    const add = scope.$('[data-dc-new]');
    if (add) add.onclick = () => {
      state.creating = true;
      render();
      const field = scope.$('[data-dc-new-name]');
      if (field) field.focus();
    };

    const newName = scope.$('[data-dc-new-name]');
    if (newName) {
      // Enter уводит фокус, а blur снова зовёт commit — второй вызов рвал DOM.
      let committed = false;
      const commit = () => {
        if (committed) return;
        committed = true;

        const name = (newName.value || '').trim();
        if (!name) { state.creating = false; render(); return; }
        const d = createDict(name);
        state.creating = false;
        if (!d) { render(); return; }

        state.selected = d.id;
        state.editing = 'new';
        render();
        host.toast('Справочник создан — привяжите его к полю', 'ok');
        const first = scope.$('[data-item-new]');
        if (first) first.focus();
      };

      newName.onkeydown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); commit(); }
        if (e.key === 'Escape') { state.creating = false; render(); }
      };
      newName.onblur = () => { if ((newName.value || '').trim()) commit(); };
    }

    const newCancel = scope.$('[data-dc-new-cancel]');
    if (newCancel) newCancel.onmousedown = (e) => {
      // mousedown, а не click: blur поля успел бы создать справочник раньше.
      e.preventDefault();
      state.creating = false;
      render();
    };

    const d = state.selected ? getDict(state.selected) : null;
    if (!d) return;

    // --- блок 01 ---
    const nm = scope.$('[data-dc-name]');
    if (nm) nm.onchange = () => { renameDict(d, nm.value); render(); };

    const note = scope.$('[data-dc-note]');
    if (note) note.onchange = () => { setDictNote(d, note.value); };

    const copy = scope.$('[data-dc-copy]');
    if (copy) copy.onclick = () => {
      const c = copyDict(d);
      if (c) {
        state.selected = c.id;
        render();
        host.toast('Создана копия — привяжите её к полю', 'ok');
      }
    };

    const del = scope.$('[data-dc-del]');
    if (del) del.onclick = async () => {
      const ok = await host.confirm({
        title: 'Удалить справочник', okLabel: 'Удалить', danger: true,
        text: `Удалить «${d.name}»? Значения будут потеряны.`,
      });
      if (!ok) return;
      if (removeDict(d)) { state.selected = null; render(); host.toast('Справочник удалён', 'ok'); }
    };

    // --- блок 02 ---
    const nw = scope.$('[data-item-new]');
    const commitNew = () => {
      const value = (nw.value || '').trim();
      if (!value) return;
      if (hasValue(d, value)) {
        host.toast('Такое значение уже есть в справочнике', 'warn');
        return;
      }
      addItem(d, value);

      // Те же значения — в отмеченные связанные справочники: перечни
      // одноимённых полей должны держаться вместе (синхронизация).
      const targets = linkedTargets(d);
      const alsoIn = addItemTo(targets, value);

      nw.value = '';
      render();
      const again = scope.$('[data-item-new]');
      if (again) again.focus();

      if (alsoIn) {
        host.toast(`Добавлено здесь и ещё в ${alsoIn} `
          + `${plural(alsoIn, 'справочник', 'справочника', 'справочников')}`, 'ok');
      }
    };

    if (nw) {
      nw.onkeydown = (e) => {
        if (e.key === 'Enter') { e.preventDefault(); commitNew(); }
        if (e.key === 'Escape') { state.editing = null; render(); }
      };
      scope.$('[data-item-create]').onclick = commitNew;
    }

    const iadd = scope.$('[data-item-add]');
    if (iadd) iadd.onclick = () => {
      state.editing = 'new'; state.props = false; render();
      scope.$('[data-item-new]').focus();
    };

    scope.$$('[data-item-value]').forEach((input) => {
      input.onchange = () => {
        const it = d.items.find((x) => x.id === input.dataset.itemValue);
        if (!it || input.value.trim() === it.value) return;

        const was = it.value;
        const to = input.value.trim();
        if (!renameItem(d, it, to)) {
          host.toast('Такое значение уже есть — переименование отменено', 'warn');
          render();
          return;
        }

        // Переименование в связанных: иначе перечни расходятся с первой опечатки.
        const res = renameItemIn(linkedTargets(d), was, to);
        render();
        if (res.dicts) {
          host.toast(`Переименовано здесь и ещё в ${res.dicts} `
            + `${plural(res.dicts, 'справочнике', 'справочниках', 'справочниках')}`
            + (res.objects ? `, объектов затронуто ${res.objects}` : ''), 'ok');
        }
      };
      input.onkeydown = (e) => { if (e.key === 'Enter') input.blur(); };
    });

    scope.$$('[data-item-note]').forEach((input) => {
      input.onchange = () => {
        const it = d.items.find((x) => x.id === input.dataset.itemNote);
        if (it) it.note = input.value;
      };
      input.onkeydown = (e) => { if (e.key === 'Enter') input.blur(); };
    });

    scope.$$('[data-item-del]').forEach((b) => b.onclick = async () => {
      const it = d.items.find((x) => x.id === b.dataset.itemDel);
      if (!it) return;
      const { count } = usageOf(d, it.value);

      // Гибридное правило: не используется — убираем сразу.
      if (!count) {
        const ok = await host.confirm({
          title: 'Удалить значение', okLabel: 'Удалить', danger: true,
          text: `Удалить «${it.value}»? Значение нигде не используется.`,
        });
        if (!ok) return;
        removeItem(d, it, null);
        const alsoDel = removeItemFrom(linkedTargets(d), it.value, null);
        render();
        host.toast(alsoDel.dicts
          ? `Удалено здесь и ещё в ${alsoDel.dicts} `
            + plural(alsoDel.dicts, 'справочнике', 'справочниках', 'справочниках')
          : 'Значение удалено', 'ok');
        return;
      }

      state.removing = it;
      state.rmPick = '';
      state.replaceMode = 'existing';
      render();
    });

    scope.$$('[data-item-usage]').forEach((b) => b.onclick = () => {
      const it = d.items.find((x) => x.id === b.dataset.itemUsage);
      if (!it) return;
      const { places, count } = usageOf(d, it.value);
      host.select({
        title: `«${it.value}» — ${count} ${plural(count, 'объект', 'объекта', 'объектов')}`,
        options: places.slice(0, 25).map((p) => `${fmtEni(p.eni)} · ${p.title} · ${p.card}${p.oiName ? ' «' + p.oiName + '»' : ''}`),
      });
    });

    // --- блок 03: привязка и перенос ---
    // --- связанные справочники ---
    scope.$$('[data-linked]').forEach((cb) => cb.onchange = () => {
      const id = cb.dataset.linked;
      if (cb.checked) delete state.linkedOff[id];
      else state.linkedOff[id] = true;
      render();
    });

    const linkedAll = scope.$('[data-linked-all]');
    if (linkedAll) linkedAll.onclick = (e) => {
      e.stopPropagation();
      const on = linkedAll.dataset.linkedAll === 'on';
      linkedDicts(d).forEach((x) => {
        if (on) delete state.linkedOff[x.id];
        else state.linkedOff[x.id] = true;
      });
      render();
    };

    // Догрузить связанным то, чего у них нет: самый частый случай
    // синхронизации — «добавили материал здесь, нужен и там».
    const linkedSync = scope.$('[data-linked-sync]');
    if (linkedSync) linkedSync.onclick = async () => {
      const all = linkedDicts(d);
      const targets = linkedTargets(d);
      const gaps = gapsOf(d, targets, all);

      if (!targets.length) {
        host.toast(all.length
          ? 'Ни один связанный справочник не отмечен — отметьте те, куда догружать'
          : 'Связанных справочников нет', 'warn');
        return;
      }

      if (!gaps.values) {
        host.toast(gaps.offValues
          ? `У отмеченных всё есть; не хватает у неотмеченных (${gaps.offValues}) — отметьте их`
          : 'У выбранных справочников всё уже есть', 'warn');
        return;
      }

      const ok = await host.confirm({
        title: 'Догрузить значения',
        okLabel: 'Догрузить',
        text: `${gaps.dicts} ${plural(gaps.dicts, 'справочнику', 'справочникам', 'справочникам')} `
          + `не хватает ${gaps.values} ${plural(gaps.values, 'значения', 'значений', 'значений')}`
          + (gaps.records !== gaps.values ? ` — всего ${gaps.records} `
            + `${plural(gaps.records, 'запись', 'записи', 'записей')}.` : '.'),
      });
      if (!ok) return;

      let added = 0;
      d.items.forEach((it) => { added += addItemTo(targets, it.value, it.group); });
      render();
      host.toast(`Догружено: ${gaps.values} `
        + `${plural(gaps.values, 'значение', 'значения', 'значений')} `
        + `в ${gaps.dicts} ${plural(gaps.dicts, 'справочник', 'справочника', 'справочников')}`
        + (added !== gaps.values ? ` (${added} записей)` : ''), 'ok');
    };

    // --- папка внутри каталога ---
    const folderOpen = scope.$('[data-folder-open]');
    if (folderOpen) folderOpen.onclick = () => {
      state.folderOpen = true;
      state.moveOpen = false;
      render();
    };

    const folderClose = scope.$('[data-folder-close]');
    if (folderClose) folderClose.onclick = () => { state.folderOpen = false; render(); };

    scope.$$('[data-folder-set]').forEach((b) => b.onclick = () => {
      setFolder(d, b.dataset.folderSet);
      state.folderOpen = false;
      render();
      host.toast(b.dataset.folderSet
        ? `Перенесён в папку «${b.dataset.folderSet}»`
        : 'Вынесен из папки', 'ok');
    });

    const folderNew = scope.$('[data-folder-new]');
    if (folderNew) folderNew.onkeydown = (e) => {
      if (e.key === 'Escape') { state.folderOpen = false; render(); return; }
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const name = (folderNew.value || '').trim();
      if (!name) return;
      setFolder(d, name);
      state.folderOpen = false;
      render();
      host.toast(`Создана папка «${name}»`, 'ok');
    };

    const moveOpen = scope.$('[data-move-open]');
    if (moveOpen) moveOpen.onclick = () => {
      state.moveOpen = true;
      state.movePick = null;
      render();
    };

    const moveClose = scope.$('[data-move-close]');
    if (moveClose) moveClose.onclick = () => { state.moveOpen = false; render(); };

    const moveCancel = scope.$('[data-move-cancel]');
    if (moveCancel) moveCancel.onclick = () => { state.movePick = null; render(); };

    scope.$$('[data-move-to]').forEach((b) => b.onclick = () => {
      const [typeId, card] = b.dataset.moveTo.split('|');

      // Непривязанный справочник переносить нечего — сразу выбираем поле.
      // У непривязанного переносить нечего — сразу показываем поля каталога:
      // свободные и занятые (занятые можно заменить, спросив подтверждение).
      const cat = catalogKey(typeId, card);
      const res = mainSlot(d)
        ? moveToCatalog(d, typeId, card)
        : {
          ok: false,
          reason: 'выбор',
          options: freeSlots(cat),
          busySlots: slotsWithOwners(cat)
            .filter((x) => x.owner && x.owner !== d)
            .map((x) => ({ ...x, byName: x.owner.name })),
        };

      if (res.ok) {
        // Папка принадлежит каталогу: в новом каталоге её может не быть.
        setFolder(d, '');
        state.moveOpen = false;
        state.movePick = null;
        render();
        host.toast(`Перенесён: ${res.slot.typeLabel} · ${CARD_LABEL[res.slot.card]} · ${res.slot.label}`, 'ok');
        return;
      }

      // Автопривязка не сработала — спрашиваем, ничего не меняя.
      state.moveOpen = false;
      state.movePick = {
        options: res.options || [],
        targetLabel: CARD_LABEL[card] || card,
        taken: res.by ? res.by.name : '',
        busySlots: res.busySlots || [],
      };
      render();
    });

    scope.$$('[data-bind-slot]').forEach((b) => b.onclick = async () => {
      const [typeId, card, field, label] = b.dataset.bindSlot.split('|');
      const busyBy = b.dataset.bindBusy || '';

      // Замена — потеря привязки у чужого справочника, поэтому спрашиваем.
      if (busyBy) {
        const ok = await host.confirm({
          title: 'Заменить справочник у поля',
          okLabel: 'Заменить',
          text: `Поле «${label}» сейчас использует справочник «${busyBy}». `
            + 'Он отвяжется и уйдёт в «Не привязаны» — значения сохранятся.',
        });
        if (!ok) return;
      }

      const type = sortedTypes().find((t) => t.manifest.id === typeId);
      bindSlot(d, { typeId, typeLabel: type ? type.manifest.label : typeId, card, field, label });
      state.movePick = null;
      state.moveOpen = false;
      render();
      host.toast(busyBy ? `Поле «${label}» теперь берёт значения отсюда`
        : `Привязан к полю «${label}»`, 'ok');
    });

    const unbind = scope.$('[data-unbind]');
    if (unbind) unbind.onclick = async () => {
      const ok = await host.confirm({
        title: 'Отвязать справочник',
        okLabel: 'Отвязать',
        text: `Поле «${mainSlot(d).label}» вернётся к встроенному перечню.`
          + ' Справочник останется в разделе «Не привязаны».',
      });
      if (!ok) return;
      unbindSlot(d);
      render();
      host.toast('Справочник отвязан', 'ok');
    };

    // --- диалог удаления значения ---
    scope.$$('[data-rm-mode]').forEach((r) => r.onchange = () => {
      state.replaceMode = r.dataset.rmMode;
      render();
      const field = state.replaceMode === 'new' ? scope.$('[data-rm-new]') : scope.$('[data-rm-existing]');
      if (field) field.focus();
    });

    const pick = scope.$('[data-rm-existing]');
    if (pick) pick.onchange = () => {
      state.rmPick = pick.value;
      const hint = scope.$('.dc-modal-hint');
      if (hint && state.replaceMode !== 'new') hint.textContent = pick.value ? `Объекты перейдут на «${pick.value}»` : 'Выберите замену';
    };

    const cancel = scope.$('[data-rm-cancel]');
    if (cancel) cancel.onclick = () => { state.removing = null; state.rmPick = ''; render(); };

    const back = scope.$('[data-rm-back]');
    if (back) back.onclick = (e) => {
      if (e.target === back) { state.removing = null; render(); }
    };

    const rmOk = scope.$('[data-rm-ok]');
    if (rmOk) rmOk.onclick = () => {
      const it = state.removing;
      if (!it) return;
      const replacement = state.replaceMode === 'new'
        ? (scope.$('[data-rm-new]').value || '').trim()
        : (scope.$('[data-rm-existing]').value || '');

      if (!replacement) {
        host.toast('Укажите, чем заменить значение', 'warn');
        return;
      }

      const res = removeItem(d, it, replacement);
      // Та же замена — в отмеченных связанных справочниках: где значение
      // используется, объекты переедут на замену; где нет — просто исчезнет.
      const also = removeItemFrom(linkedTargets(d), it.value, replacement);

      state.removing = null;
      render();
      if (res) {
        const objects = res.touched + also.objects;
        host.toast(`Заменено в ${objects} ${plural(objects, 'объекте', 'объектах', 'объектах')}`
          + (also.dicts ? `, справочников затронуто ${also.dicts + 1}` : ''), 'ok');
      }
    };
  }

  render();
  const off = session.subscribe(() => render());

  return {
    onRoute() { render(); },
    destroy() { if (off) off(); },
  };
}
