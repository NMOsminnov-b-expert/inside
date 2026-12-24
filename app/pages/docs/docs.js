// Документы — общесистемная вкладка сайдбара (решение пользователя 2026-09-02):
// реестр документов, не привязанных ни к одному типу ОЦ (см. заглавный
// комментарий kernel/documentsRegistry.js). Каркас страницы и её монтирование —
// по образцу app/pages/archive/archive.js (единый файл, state на уровне
// модуля, viewHTML()/render()/bind(), mountDocs(host) → {onRoute, destroy}).
//
// Список и карточка документа (#/docs/<id>) живут в одном монтировании, как
// вкладки/литеры внутри модуля ОЦ: boot.js не размонтирует страницу между
// ними (route.name==='docs' в обоих случаях), меняется только host.route.id.
import { esc } from '../../kernel/dom.js';
import { MENU_HREF, DOCS_HREF } from '../../kernel/router.js';
import { setCrumbs, setActiveNav } from '../../shell/shell.js';
import { bindPageViewerKeys } from '../../kernel/viewer/pageViewer.js';
import { queryDocuments, getDocument } from '../../kernel/documentsRegistry.js';
import { openDocumentModal } from './create.js';
import { cardDocuments, inventoryDocument } from '../../kernel/allDocs.js';
import { pageViewerHTML, bindPageViewer } from '../../kernel/viewer/pageViewer.js';
import { detailHTML, bindDetail } from './detail.js';
import { createTable } from '../../kit/table.js';
import { chipHTML, toneOf } from '../../kit/kernel/chip.js';
import { fmtDate } from '../../kit/kernel/fmt.js';

// Реестр документов: таблица, фильтры, столбцы и страницы — из набора E-state (app/kit/table.js).
const SOURCE = { registry: 'Реестр документов', card: 'Карточки ОЦ и ОИ', inventory: 'Позиции описей' };
const STATUS_TONE = { Загружен: 'blue', Проверен: 'green', Нечитабелен: 'rose', 'Не валиден': 'amber' };
const cut = (v) => `<span class="ell" title="${esc(v || '')}">${esc(v || '—')}</span>`;
const date = (key) => (r) => esc(fmtDate(r[key]) || '—');
const COLS = [
  { key: 'n', label: '№', width: 60, num: true },
  { key: 'type', label: 'Тип', width: 140, filter: 'list', html: (r) => chipHTML(r.type || '—', { tone: toneOf(r.type) }) },
  { key: 'name', label: 'Наименование', width: 260, filter: 'text', html: (r) => cut(r.name) },
  { key: 'number', label: '№ документа', width: 120, filter: 'text' },
  { key: 'date', label: 'Дата', width: 110, filter: 'date', html: date('date') },
  { key: 'institution', label: 'От кого', width: 210, filter: 'list', html: (r) => cut(r.institution) },
  { key: 'regAuthority', label: 'Орган регистрации', width: 180, filter: 'list', html: (r) => cut(r.regAuthority) },
  { key: 'regDate', label: 'Дата регистрации', width: 130, filter: 'date', html: date('regDate') },
  { key: 'affiliation', label: 'Принадлежность', width: 180, filter: 'text', html: (r) => cut(r.affiliation) },
  { key: 'status', label: 'Состояние', width: 130, filter: 'list', html: (r) => chipHTML(r.status, { tone: STATUS_TONE[r.status], dot: true }) },
  { key: 'place', label: 'Где лежит', width: 160, filter: 'list', html: (r) => cut(r.place) },
];
const docName = (d) => {
  const file = (d.files || [])[0];
  return d.title ? d.title : `${d.type || 'Документ'}${file ? ` · ${file.name}` : ''}`;
};
const allRows = () => queryDocuments({ extra: cardDocuments(), offset: 0, limit: 1e6 }).rows
  .map((d, i) => ({ ...d, n: i + 1, name: docName(d), place: SOURCE[d.source || 'registry'] || SOURCE.registry }));

// Соседние документы — те, между которыми человек и переключается: если пришли
// из учреждения, это его документы, иначе — текущая выборка реестра с её
// фильтрами. Без этого из карточки приходилось возвращаться в список ради
// каждого следующего документа.
function siblingsFor(doc, route) {
  const q = (route && route.query) || {};

  const filter = q.from === 'inst' && q.name ? { institution: q.name, limit: 200 } : { limit: 200 };

  const { rows } = queryDocuments(filter);
  const list = rows.length ? rows : [doc];
  const index = Math.max(0, list.findIndex((d) => d.id === doc.id));

  return { list, index, scope: q.from === 'inst' ? (q.name || 'учреждение') : 'реестр' };
}

export function mountDocs(host) {
  const scope = host.scope;
  let route = host.route;
  let preset = {};
  document.body.dataset.page = 'docs';
  // Клавиши просмотрщика — один раз за монтирование раздела: слушатель только
  // добавляется, и на каждой отрисовке они бы накапливались (pageViewer.js).
  bindPageViewerKeys(scope);

  // Подсвечиваем тот раздел, из которого пришли: документ, открытый из
  // учреждения, принадлежит его контексту — путь и возврат ведут туда же.
  const cameFromInst = !!(host.route && host.route.query && host.route.query.from === 'inst');
  setActiveNav(cameFromInst ? 'inst' : 'docs');

  // Фильтр из адреса: из раздела «Учреждения» сюда приходят ссылкой
  // #/docs?institution=<название>, как в реестре объектов оценки.
  if (route && route.query && route.query.institution) {
    preset = { institution: [route.query.institution] };
  }

  // Документ позиции описи — только просмотр: название, откуда, вид и дата, файл в просмотрщике.
  function renderInventoryDoc(id) {
    setActiveNav('docs');
    const doc = inventoryDocument(id);
    setCrumbs([{ label: 'Главная', to: MENU_HREF }, { label: 'Документы', to: DOCS_HREF }, { label: doc ? (doc.title || doc.type) : 'Не найден', current: true }]);
    if (!doc) {
      scope.setHTML(`<div class="card card-pad">Документ позиции описи не найден.
        <button class="btn btn-ghost btn-sm" data-docs-back-menu style="margin-left:10px">К документам</button></div>`);
      const b = scope.$('[data-docs-back-menu]');
      if (b) b.onclick = () => { location.hash = DOCS_HREF; };
      return;
    }
    const row = (k, v) => (v ? `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>` : '');
    scope.setHTML(`<div class="docs-inv">
      <section class="card card-pad docs-inv-head">
        <button class="btn btn-ghost btn-sm" data-docs-back-menu>‹ К документам</button>
        <h2>${esc(doc.title || doc.type)}</h2>
        <dl class="docs-inv-dl">${row('Вид', doc.type)}${row('Откуда', doc.affiliation)}${row('Учреждение', doc.institution)}${row('Дата', doc.date)}${row('Статус', doc.status)}</dl>
      </section>
      <section class="card docs-inv-view">${doc.files.length ? pageViewerHTML(doc, {}) : '<p class="card-pad">Файл документа недоступен — он не сохранился после перезагрузки.</p>'}</section>
    </div>`);
    const b = scope.$('[data-docs-back-menu]');
    if (b) b.onclick = () => { location.hash = DOCS_HREF; };
    if (doc.files.length) bindPageViewer(scope, doc, { host, onChange: () => renderInventoryDoc(id) });
  }

  function render() {
    const id = route && route.id;
    const fromInst = !!(route && route.query && route.query.from === 'inst');
    setActiveNav(fromInst ? 'inst' : 'docs');

    if (id && id.startsWith('inv:')) { renderInventoryDoc(id); return; }
    if (id) {
      const doc = getDocument(id);
      if (!doc) {
        setCrumbs([...host.originCrumbs('docs'), { label: 'Не найден', current: true }]);
        scope.setHTML(`<div class="card card-pad">Документ не найден.
          <button class="btn btn-ghost btn-sm" data-docs-back-menu style="margin-left:10px">К документам</button></div>`);
        const b = scope.$('[data-docs-back-menu]');
        if (b) b.onclick = () => { location.hash = DOCS_HREF; };
        return;
      }

      // Откуда пришли — туда и вернёмся: из учреждения путь идёт через него,
      // из реестра — как раньше. Начало крошек и адрес возврата даёт ядро.
      setCrumbs([...host.originCrumbs('docs'), { label: doc.type || 'Документ', current: true }]);

      const siblings = siblingsFor(doc, route);
      scope.setHTML(detailHTML(doc, siblings));
      bindDetail(scope, {
        doc, host, siblings,
        onBack: () => { location.hash = host.backHref('docs'); },
        onOpen: (id) => {
          const q = route && route.query ? route.query : {};
          const tail = q.from === 'inst'
            ? `?from=inst&node=${encodeURIComponent(q.node || '')}&name=${encodeURIComponent(q.name || '')}`
            : '';
          location.hash = DOCS_HREF + '/' + encodeURIComponent(id) + tail;
        },
        onChanged: render,
      });
      return;
    }

    setCrumbs([{ label: 'Главная', to: MENU_HREF }, { label: 'Документы', current: true }]);
    scope.setHTML('<div data-docs-table></div>');
    createTable(scope.$('[data-docs-table]'), {
      id: 'documents', page: true, size: 50, title: 'Документы', cols: COLS, rows: allRows(), fields: preset,
      word: ['документ', 'документа', 'документов'], placeholder: 'Поиск по типу, файлу, номеру и учреждению',
      actions: '<button type="button" class="btn btn-primary" data-docs-create>+ Создать документ</button>',
      onRow: (r) => { location.hash = r.href || `${DOCS_HREF}/${encodeURIComponent(r.id)}`; },
    });
    scope.$('[data-docs-create]').onclick = () => openDocumentModal(host, { onSaved: render });
  }

  render();

  return {
    onRoute(next) { route = next; render(); },
    destroy() {},
  };
}
