// Витрина набора: каждый контрол живой, под ним — код, которым он вызван.
import * as kit from './index.js';

const { esc, chipHTML } = kit;
const code = (text) => `<details><summary>Код</summary><pre>${esc(text.trim())}</pre></details>`;
const btn = (cls, label, attrs = '') => `<button type="button" class="btn ${cls}" ${attrs}>${label}</button>`;

const sections = [
  ['colors', 'Цвета', `<div class="kg">${['bg', 'panel', 'surface-5', 'line', 'ink', 'muted', 'blue-600', 'blue-100', 'teal-600', 'amber-600', 'violet-600', 'danger'].map((c) =>
    `<span class="k-color"><i style="background:var(--${c})"></i>--${c}</span>`).join('')}</div>`, 'color: var(--ink); background: var(--panel); border: 1px solid var(--line);'],
  ['buttons', 'Кнопки', `<div class="kr">${btn('btn-primary', 'Основная')}${btn('btn-ghost', 'Обычная')}${btn('btn-ok', 'Принять')}${btn('btn-danger', 'Удалить')}${btn('btn-ghost', 'Недоступна', 'disabled')}</div>
    <h3>Мелкие</h3><div class="kr">${btn('btn-primary btn-sm', 'Основная')}${btn('btn-ghost btn-sm', 'Обычная')}${btn('btn-danger btn-sm', 'Удалить')}</div>
    <h3>Меню</h3><div class="kr"><div class="dd">${btn('btn-ghost', 'Действия ▾', 'data-dd-toggle')}<div class="dd-menu"><button type="button">Открыть карточку</button><button type="button">Показать на карте</button><button type="button">Скопировать ЕНИ</button></div></div>${btn('btn-ghost', 'Меню со значением', 'data-glass')}</div>`,
  '<button class="btn btn-primary">Основная</button>\n<button class="btn btn-ghost btn-sm">Обычная мелкая</button>\n<div class="dd"><button class="btn btn-ghost" data-dd-toggle>Действия ▾</button><div class="dd-menu">…</div></div>\n\nconst key = await glassMenu({ anchor, actions: [{ key: \'open\', label: \'Открыть\' }] });'],
  ['fields', 'Поля', `<div class="kg">
    <div class="field"><label>Адрес <span class="req">*</span></label><input class="input" value="г. Бишкек, ул. Тестовая, д. 5"></div>
    <div class="field"><label>Статус</label><select class="select"><option>В заполнении</option><option>Осмотрен</option><option>Готов к оценке</option></select></div>
    <div class="field"><label>Область (с поиском)</label><select class="select">${['Чуйская', 'Ошская', 'Таласская', 'Нарынская', 'Иссык-Кульская', 'Баткенская', 'Джалал-Абадская', 'г. Бишкек', 'г. Ош', 'Не указана'].map((x) => `<option>${x}</option>`).join('')}</select></div>
    <div class="field"><label>Материал стен</label>${kit.multiSelectHTML({ key: 'walls', label: 'Материал стен', options: ['Кирпич', 'Бетон', 'Дерево', 'Саман', 'Пеноблок', 'Металл'], selected: ['Кирпич'] })}</div>
    <div class="field"><label>Срок осмотра</label>${kit.dateFieldHTML({ value: '2026-12-24', label: 'Срок осмотра', calendar: true, attrs: 'data-due' })}</div>
    <div class="field"><label>Недоступно</label><input class="input" value="Только чтение" disabled></div>
    <div class="field"><label>Комментарий</label><textarea class="textarea" rows="3" placeholder="Что важно знать"></textarea></div>
    <div class="field"><label>Архив</label>${kit.switchHTML({ label: 'Показывать архив', on: true })}</div>
    <div class="field"><label>Вид</label><div data-seg-box></div></div></div>`,
  "multiSelectHTML({ key: 'walls', options, selected });  bindMultiSelects(root, (key, values) => …);\ndateFieldHTML({ value: '2026-12-24', attrs: 'data-due', calendar: true });  bindDayPickers(root, '2026-12-24');\nswitchHTML({ label: 'Показывать архив', on: true });\nsegHTML({ items: [{ key: 'grid', label: 'Сетка' }], active: 'grid' });\n// <select class=\"select\"> одевается сам"],
  ['chips', 'Метки и вкладки', `<div class="kr">${[['В заполнении', 'amber'], ['Осмотрен', 'violet'], ['Проверен', 'blue'], ['Готов', 'teal'], ['Оценён', 'green'], ['Исключён', 'rose'], ['В архиве', 'slate']].map(([l, tone]) => chipHTML(l, { tone, dot: true })).join('')}</div>
    <h3>Вкладки</h3><div data-tabs-box></div>`, "chipHTML('Осмотрен', { tone: 'violet', dot: true });\ntabsHTML({ items: [{ key: 'main', label: 'Сведения', badge: 4 }], active: 'main' });"],
  ['dialogs', 'Окна и сообщения', `<div class="kr">${['confirm:Подтверждение', 'danger:Опасное действие', 'choice:Три исхода', 'notice:Сообщение', 'prompt:Одно поле', 'form:Форма', 'select:Выбор', 'sheet:Список действий'].map((x) => { const [k, l] = x.split(':'); return btn('btn-ghost', l, `data-dlg="${k}"`); }).join('')}</div>
    <h3>Уведомления</h3><div class="kr">${['ok:Готово', 'info:Обычное', 'warn:Внимание', 'err:Ошибка', 'undo:С отменой'].map((x) => { const [k, l] = x.split(':'); return btn('btn-ghost btn-sm', l, `data-toast="${k}"`); }).join('')}</div>`,
  "if (await confirmDialog({ title: 'Удалить снимок?', text: '…', okLabel: 'Удалить', danger: true })) …\nconst values = await formDialog({ title: 'Новый объект', fields: [{ key: 'name', label: 'Название', required: true }] });\ntoast('Сохранено', 'ok');"],
  ['table', 'Таблица', '<div data-table></div>', "createTable(host, {\n  id: 'objects', title: 'Объекты',\n  cols: [\n    { key: 'eni', label: 'Код ЕНИ', width: 170, filter: 'text' },\n    { key: 'status', label: 'Статус', width: 150, filter: 'list', html: (r) => chipHTML(r.status) },\n    { key: 'area', label: 'Площадь', width: 110, num: true, filter: 'number' },\n  ],\n  rows, onRow: (row) => …,\n});"],
  ['tree', 'Дерево', '<div class="k-tree" data-tree></div>', "const pane = createTreePane({ key: 'inst', title: 'Учреждения', width: 300, search: 'Поиск' });\nhost.innerHTML = pane.html({ nodes, selected, q, count });\npane.bind(host, { onSelect: (id) => …, onSearch: (q) => … });"],
  ['cards', 'Секции карточки', `<div class="card t-blue"><div class="card-head"><span class="card-idx">01</span><h3>Общие сведения</h3><span class="hint">адрес и назначение</span></div><div class="card-body-wrap"><div class="card-pad"><div class="kg"><div class="field"><label>Назначение</label><input class="input" value="Административное"></div><div class="field"><label>Год постройки</label><input class="input" value="1984"></div></div></div></div></div>
    <div class="card t-teal" style="margin-top:12px"><div class="card-head"><span class="card-idx">02</span><h3>Конструктив</h3></div><div class="card-body-wrap"><div class="card-pad">Кирпич, бетон</div></div></div>`,
  '<div class="card t-blue"><div class="card-head"><span class="card-idx">01</span><h3>Общие сведения</h3></div>\n  <div class="card-body-wrap"><div class="card-pad">…</div></div></div>\n\nequipCards(root); bindCardToggle();'],
  ['states', 'Загрузка и ошибка', `<div data-skel></div><h3>Ошибка</h3>${kit.loadErrorHTML(new Error('Сервис не ответил'))}`, "skeletonHTML({ key: 'list', cols: 4, rows: 4 });\nloadErrorHTML(error, { retryAttr: 'data-retry' });"],
  ['phone', 'Телефон', `<div class="kr" style="align-items:flex-start;gap:20px">${[['today', 'Обзор'], ['trips', 'Список'], ['obj&id=civil%7Coc-cv-1', 'Карточка'], ['report', 'Форма']].map(([v, l]) =>
    `<figure style="margin:0"><figcaption style="margin:0 0 6px">${l}</figcaption><iframe src="./app.html#/osmotr?v=${v}" title="${l}" loading="lazy" style="width:390px;height:760px;border:1px solid var(--line);border-radius:28px"></iframe></figure>`).join('')}</div>`,
  "import * as ph from './app/kit/phone.js';\n// стили: ensureStyle('./app/kit/phone.css'), корень — .om-app.mshell\n\nph.topHTML({ title: 'Выезды', inbox: href, unread: 3 });   // шапка раздела\nph.stripHTML(…);  ph.tabBarHTML(…);                         // полоса разделов и нижняя панель\nph.groupHTML(…);  ph.rowHTML(…);  ph.pairHTML(…);           // плита, строка, «подпись — значение»\nph.tileHTML(…);   ph.numTileHTML(…);  ph.ringHTML(…);       // значок, номер, кольцо заполнения\nph.sheetHTML(…);  ph.segsHTML(…);  ph.countsHTML(…);        // лист снизу, переключатель, счётчики"],
];

const root = document.getElementById('kit');
root.innerHTML = `<header class="kh"><h1>Контролы E-state</h1>${btn('btn-ghost', 'Сменить тему', 'data-theme-btn')}<a class="btn btn-ghost" href="./app.html">Открыть макет</a></header>
  <nav class="kn">${sections.map(([id, title]) => `<a href="#${id}">${title}</a>`).join('')}</nav>
  ${sections.map(([id, title, html, sample]) => `<section class="ks" id="${id}"><h2>${title}</h2>${html}${code(sample)}</section>`).join('')}`;
const $ = (q) => root.querySelector(q);

kit.installKit();
kit.equipCards(root);
kit.bindCardToggle();
kit.bindMultiSelects(root);
kit.bindDayPickers(root, '2026-12-24');
$('[data-skel]').innerHTML = kit.skeletonHTML({ key: 'demo', cols: 4, rows: 4 });

$('[data-theme-btn]').onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  document.documentElement.dataset.theme = next;
  localStorage.setItem('ns-theme', next);
};

const seg = (active) => {
  $('[data-seg-box]').innerHTML = kit.segHTML({ items: [{ key: 'grid', label: 'Сетка' }, { key: 'map', label: 'Карта' }], active, label: 'Вид' });
  root.querySelectorAll('[data-seg]').forEach((b) => { b.onclick = () => seg(b.dataset.seg); });
};
seg('grid');
const tabs = (active) => {
  $('[data-tabs-box]').innerHTML = kit.tabsHTML({ items: [{ key: 'main', label: 'Сведения' }, { key: 'photo', label: 'Фото', badge: 12 }, { key: 'docs', label: 'Документы', badge: 3 }, { key: 'log', label: 'История' }], active, label: 'Разделы' });
  root.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => tabs(b.dataset.tab); });
};
tabs('main');

$('[data-glass]').onclick = async (e) => {
  const key = await kit.glassMenu({ anchor: e.currentTarget, actions: [{ key: 'open', label: 'Открыть' }, { key: 'copy', label: 'Скопировать' }, { divider: true }, { key: 'del', label: 'Удалить', danger: true }] });
  if (key) kit.toast(`Выбрано: ${key}`);
};

const dialogs = {
  confirm: () => kit.confirmDialog({ title: 'Сдать осмотр?', text: 'После сдачи поля закроются для правки.', okLabel: 'Сдать' }),
  danger: () => kit.confirmDialog({ title: 'Удалить снимок?', text: 'Снимок уйдёт в архив.', okLabel: 'Удалить', danger: true }),
  choice: () => kit.choiceDialog({ title: 'Есть несохранённые правки', choices: [{ key: 'drop', label: 'Не сохранять', danger: true }, { key: 'save', label: 'Сохранить', primary: true }], stayLabel: 'Остаться' }),
  notice: () => kit.noticeDialog({ title: 'Не удалось принять', text: 'Проверьте:', items: ['Не указан год постройки', 'Нет снимка фасада'] }),
  prompt: () => kit.promptDialog({ title: 'Причина возврата', label: 'Причина', placeholder: 'Например: снимок смазан', maxlength: 200 }),
  form: () => kit.formDialog({ title: 'Новый объект', fields: [{ key: 'name', label: 'Название', required: true }, { key: 'type', label: 'Вид', options: [{ value: 1, label: 'Жилое здание' }, { value: 2, label: 'Земельный участок' }] }] }),
  select: () => kit.selectDialog({ title: 'Вид документа', options: ['Техпаспорт', 'Госакт', 'Акт осмотра'], value: 'Госакт' }),
  sheet: () => kit.actionSheet({ title: 'Литера А', actions: [{ key: 'photo', label: 'Снять фото' }, { key: 'note', label: 'Оставить заметку' }, { divider: true }, { key: 'del', label: 'Удалить', danger: true }] }),
};
root.querySelectorAll('[data-dlg]').forEach((b) => { b.onclick = () => dialogs[b.dataset.dlg](); });
root.querySelectorAll('[data-toast]').forEach((b) => {
  b.onclick = () => (b.dataset.toast === 'undo'
    ? kit.toast('Снимок удалён', 'removed', { action: { label: 'Отменить', run: () => kit.toast('Снимок возвращён', 'ok') } })
    : kit.toast({ ok: 'Осмотр сохранён', info: 'Список обновлён', warn: 'Нет связи, правки сохранены на устройстве', err: 'Не удалось сохранить' }[b.dataset.toast], b.dataset.toast));
});

const TONE = { 'В заполнении': 'amber', Осмотрен: 'violet', Проверен: 'blue', 'Готов к оценке': 'teal' };
const pick = (list, i) => list[i % list.length];
const rows = Array.from({ length: 137 }, (_, i) => ({
  eni: `1-03-07-0040-${String(1000 + i * 7)}`, address: `г. Бишкек, ул. ${pick(['Тестовая', 'Примерная', 'Садовая'], i)}, д. ${1 + (i * 3) % 90}`,
  type: pick(['Жилое здание', 'Нежилое здание', 'Земельный участок'], i), status: pick(Object.keys(TONE), i * 5 + (i >> 2)),
  area: 40 + ((i * 53) % 900), due: `2026-12-${String(1 + (i % 28)).padStart(2, '0')}`,
}));
kit.createTable($('[data-table]'), {
  id: 'showcase', title: 'Объекты', rows, actions: btn('btn-primary', '+ Добавить'),
  cols: [
    { key: 'eni', label: 'Код ЕНИ', width: 170, minWidth: 120, filter: 'text' },
    { key: 'address', label: 'Адрес', minWidth: 140, filter: 'text' },
    { key: 'type', label: 'Вид', width: 160, minWidth: 110, filter: 'list' },
    { key: 'status', label: 'Статус', width: 150, minWidth: 110, filter: 'list', html: (r) => chipHTML(r.status, { tone: TONE[r.status], dot: true }) },
    { key: 'area', label: 'Площадь, м²', width: 120, minWidth: 90, num: true, filter: 'number' },
    { key: 'due', label: 'Срок', width: 120, minWidth: 90, filter: 'date', html: (r) => r.due.split('-').reverse().join('.') },
  ],
  onRow: (r) => kit.toast(r.address),
});

const nodes = [
  { id: 'min', label: 'Министерство (пример)', count: 12, open: true, pick: true, children: [{ id: 'a', label: 'Департамент А', count: 7 }, { id: 'b', label: 'Департамент Б', count: 5 }] },
  { id: 'fund', label: 'Фонд (пример)', count: 4, pick: true, children: [{ id: 'c', label: 'Филиал', count: 4 }] },
  { id: 'agency', label: 'Агентство (пример)', count: 2 },
];
const pane = kit.createTreePane({ key: 'kit-demo', title: 'Учреждения', width: 300, reserve: 240, search: 'Поиск учреждения' });
const tree = { nodes, selected: 'a', q: '', count: 18 };
const filterNodes = (list, q) => list.map((n) => ({ ...n, children: n.children && filterNodes(n.children, q) }))
  .filter((n) => n.label.toLowerCase().includes(q) || n.children?.length);
const view = () => ({ ...tree, nodes: tree.q ? filterNodes(nodes, tree.q.toLowerCase()) : nodes, empty: 'Ничего не найдено' });
$('[data-tree]').innerHTML = `${pane.html(view())}<p data-picked>Выбрано: Департамент А</p>`;
pane.bind(root, {
  onSelect(id) { tree.selected = id; pane.select(id); $('[data-picked]').textContent = `Выбрано: ${$(`[data-tp-id="${id}"]`)?.title || id}`; },
  onSearch(q) { tree.q = q; pane.refresh(view()); },
});
