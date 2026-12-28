import { esc } from '../../kernel/dom.js';
import { testDataOn } from '../../kernel/testData.js';
import { sortedTypes, getType } from '../../kernel/registry.js';
import { build, MENU_HREF } from '../../kernel/router.js';
import { selectDialog } from '../../kernel/dialog.js';
import { session } from '../../kernel/session.js';
import {
  createState, applyQueryToState, hashFor, emptyFilter, isFilterEmpty, rolePerms, ROLES, FLAG_LABELS,
  tabOf, tabOfType, colDefs, colDefaults, colOrder, colWidths, setColOrder, resetCols, queryFilter,
} from './state.js';
import { setActiveNav } from '../../shell/shell.js';
import {
  queryAll, countAll, facetsAll, setBulkTotal, bulkTotal, totalObjects, mutate,
} from './query.js';
import { locatorHTML, locatorSingle } from './locator.js';
import { slicesHTML, sliceDefs, sliceLabel, filterForSlice, invalidateSliceCounts } from './slices.js';
import {
  facetsHTML, toggleSection, toggleExpanded, setSearch, columnOptions,
} from './facets.js';
import { rowH, tableHeadHTML, rowsHTML, columnsMenuHTML, csvOf, tableVarsStyle, activeColumns } from './table.js';
import { bindColumnResize, bindColumnReorder, normalizeOrder, applyFit } from '../../kernel/columns.js';
import { columnsButtonHTML, bindColumnsMenu } from '../../kit/kernel/columns.js';
import { pagerHTML, pageCountOf, bindListControls, savePageSize, PAGE_SIZES } from '../../kit/kernel/dataTable.js';
import { bindLegend } from '../../kit/kernel/tableLegend.js';
import { typeIconHTML } from '../../kit/kernel/typeIcons.js';
import { showFilter } from '../../kit/kernel/tableFilters.js';
import { previewHTML } from './preview.js';
import { legendHTML } from './legend.js';
import { registerPersisted } from '../../kernel/persist.js';
import { canSendEarly, sendEarly } from '../../kernel/earlyInspection.js';
import { geoByEni, eniByAddress, centerOf } from '../../kernel/cadastreGeo.js';
import { eniCodesOf } from '../../kernel/eniField.js';
import { localIso } from '../../kernel/fmt.js';
import { sideResize } from '../../kernel/sideResize.js';

// Главная — реестр объектов оценки (канва и решения 01.10.2026, задача графа
// glavnaya-vkladki-nedvizhimoe-dvizhimoe, практика reestr-vkladki-vidy-filtry):
//
//   заголовок · вкладки «Недвижимое / Движимое» · поиск · «+ Создать ОЦ»
//   строка видов: «Все», мои задачи, «Внимание» · «Фильтры» · «⋯»
//   применённые фильтры чипами (или полоса действий с выбранными)
//   [панель фильтров] таблица [превью]
//
// У вкладок свои срезы, фильтры и столбцы (пользователь: «По категориям
// свои»). Роль и демо-объём макета — в меню пользователя в шапке
// (shell.js, setUserMenuExtra), а не в рабочей зоне.

// Состояние переживает уход в карточку и возврат: фильтр не сбрасывается.
const state = createState();
// Ход «Координаты из Кадастра» по отмеченным (geoBulk ниже): объявлен до
// первой отрисовки — строку действий рисуют раньше, чем доходит до geoBulk.
let geoRun = null;

// Что открыто и как разложены столбцы — переживает перезагрузку (замечание
// пользователя 09.09.2026). Сами ЗНАЧЕНИЯ фильтров сюда не входят: они живут в
// адресе, чтобы ссылку на подборку можно было переслать коллеге (state.js), и
// второй источник тех же значений разошёлся бы с адресом.
const UI_KEEP = ['facetsOpen', 'columns', 'colWidths', 'columnsMov', 'colWidthsMov', 'dense'];

// v2 (23.11.2026): вид рабочей системы — плотные строки, другие столбцы, фильтры открыты; прежние сохранённые
// настройки не применяются, иначе вид у пользователя не сменился бы.
registerPersisted('ui.registry.v3', {
  snapshot: () => Object.fromEntries(UI_KEEP.map((k) => [k, state[k]])),
  restore: (saved) => {
    if (!saved || typeof saved !== 'object') return;
    UI_KEEP.forEach((k) => {
      if (saved[k] !== undefined) state[k] = saved[k];
    });
  },
});
// Узкий экран (уже 1200): открытая панель фильтров отнимала у таблицы половину ширины — там она свёрнута в полосу,
// пока её не откроют; выбор на узком экране живёт до перезагрузки и сохранённую настройку широкого экрана не трогает.
const NARROW = 1200;
let facetsNarrow = null;
const isNarrow = () => window.innerWidth < NARROW;
const facetsShown = () => (isNarrow() ? !!facetsNarrow : state.facetsOpen);
let dataVersion = 0;      // растёт при изменении данных — сбрасывает кэш срезов
let cursor = -1;
// Меню «⋯» держим открытым между перерисовками: состав столбцов меняют сразу
// по нескольким, а строка видов перерисовывается на каждое изменение и иначе
// схлопывала бы меню после первого щелчка.
let moreMenuOpen = false;
let colsObserver = null;   // следит за шириной таблицы, см. fitColumns()

const EXPORT_LIMIT = 20000;

export function mountOcMenu(host) {
  const scope = host.scope;

  host.setDrawer(null);
  host.ensureStyle('./app/pages/ocMenu/ocMenu.css');

  applyQueryToState(state, host.route.query || {});
  restoreSlice();

  let locatorTimer = null;
  let lastTotal = 0;
  // Отсортированная выборка — одна на отрисовку данных: прокрутка берёт из неё
  // срез. Прежде каждое событие прокрутки заново собирало и сортировало
  // offset+limit строк со всех модулей — у конца реестра на 20 000 записей
  // 50–64 мс на событие даже на быстрой машине (замер 12.10.2026, код-ревью).
  // Сбрасывается там, где пересчитывается число строк (данные, фильтр, порядок).
  let rowsCache = null;
  const rowsAt = (offset, limit) => {
    if (!rowsCache) rowsCache = queryAll({ filter: F(), sort: state.sort, offset: 0, limit: Math.max(lastTotal, 1) }).rows;
    return rowsCache.slice(offset, offset + limit);
  };
  let alive = true;   // после ухода со страницы отложенные рендеры не выполняются
  let lastFacets = { status: {}, region: {}, city: {}, institution: {}, insp: {}, typeId: {}, flags: {} };

  const F = () => queryFilter(state);
  const ROW = () => rowH(state);

  // --- Адрес --------------------------------------------------------------
  function syncHash() {
    if (!alive) return;
    const h = hashFor(state);
    if (location.hash !== h) history.replaceState(null, '', h);
  }

  function plural(n, forms = ['объект', 'объекта', 'объектов']) {
    const a = n % 10, b = n % 100;
    if (a === 1 && b !== 11) return forms[0];
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return forms[1];
    return forms[2];
  }

  // --- Меню пользователя: демо-объём и клавиши --------------------------------
  // Роль — в общем меню оболочки (она действует и в карточках); здесь — то,
  // что относится только к реестру.
  host.setUserMenuExtra && host.setUserMenuExtra({
    // Объём генерации — только при включённых тестовых данных (kernel/testData.js).
    html: () => `${testDataOn() ? `<div class="um-h">Демо-объём реестра</div>
      <div class="um-pad um-seg" role="group" aria-label="Демо-объём реестра">
        ${[0, 1000, 5000, 20000].map((n) => `<button class="um-seg-b ${bulkTotal() === n ? 'on' : ''}" data-um-bulk="${n}">${n ? n.toLocaleString('ru') : 'Сид'}</button>`).join('')}
      </div>` : ''}
      <div class="um-h">Клавиши реестра</div>
      <div class="um-pad um-keys"><kbd>/</kbd> поиск · <kbd>j</kbd> <kbd>k</kbd> по списку · <kbd>Enter</kbd> карточка · <kbd>Space</kbd> превью · <kbd>Esc</kbd> закрыть</div>`,
    bind: (box) => {
      box.querySelectorAll('[data-um-bulk]').forEach((b) => b.onclick = (e) => {
        e.stopPropagation();
        const n = +b.dataset.umBulk;
        setBulkTotal(n);
        dataVersion++;
        invalidateSliceCounts();
        state.selected.clear();
        cursor = -1;
        host.toast(n ? `Загружено ${n.toLocaleString('ru')} синтетических записей` : 'Синтетические записи выключены', 'ok');
        box.querySelectorAll('[data-um-bulk]').forEach((x) => x.classList.toggle('on', x === b));
        if (alive) renderShell();
      });
    },
  });

  // Роль сменили в меню пользователя: «мои…» срезы зависят от неё.
  const unsubscribe = session.subscribe(() => {
    if (!alive) return;
    const perms = rolePerms(state.role);
    if (state.sliceKey && state.sliceKey.startsWith('my-') && !perms.slices.includes(state.sliceKey)) {
      state.filter = emptyFilter();
      state.sliceKey = null;
      state.selected.clear();
      cursor = -1;
    } else if (state.filter.mine) {
      state.filter.mine = { role: state.filter.mine.role, person: state.person };
    }
    invalidateSliceCounts();
    renderData();
  });

  // --- Фрагменты разметки ---------------------------------------------------
  // Каждый фрагмент рендерится в свой контейнер (data-region-*), поэтому
  // ввод в поиске/фильтре не задевает остальную страницу.

  function createDdHTML() {
    const perms = rolePerms(state.role);
    if (!perms.create) return '';
    const types = sortedTypes();
    const role = ROLES.find((r) => r.key === state.role);
    const btns = (list) => list.map((t) => `<button data-create="${esc(t.manifest.id)}">${typeIconHTML(t.manifest.id)} ${esc(t.manifest.label)}</button>`).join('');
    const own = types.filter((t) => tabOfType(t.manifest.id) === state.tab);
    const rest = types.filter((t) => tabOfType(t.manifest.id) !== state.tab);
    const title = perms.create ? '' : `Роль «${esc(role ? role.label : '')}» новые ОЦ не создаёт`;
    return `<div class="dd reg-create"><button class="btn btn-primary" data-dd-toggle ${perms.create ? '' : 'disabled'} title="${title}">+ Создать ОЦ ▾</button>
      <div class="dd-menu reg-create-menu">
        <div class="dd-group">${esc(tabOf(state.tab).label)}</div>${btns(own)}
        <div class="dd-group">Другие объекты оценки</div>${btns(rest)}</div></div>`;
  }

  // Счётчик, выгрузка, столбцы и создание — одной строкой с поиском.
  function toolbarHTML(total) {
    return `<div class="reg-count reg-total"><b>${total.toLocaleString('ru')}</b><span>${plural(total)}</span>
        ${isFilterEmpty(state.filter) ? '' : '<button class="btn btn-ghost btn-sm" data-reset-filters>Сбросить фильтр</button>'}</div>
      <div class="reg-tools">
        <button type="button" class="btn btn-ghost btn-sm" data-export title="Выгрузить ${state.selected.size ? 'выбранные' : 'текущую выборку'} в CSV для Excel">Экспорт</button>
        <div class="dd reg-more ${moreMenuOpen ? 'open' : ''}" data-more-dd>${columnsButtonHTML('Столбцы: состав, порядок, плотность')}<div class="dd-menu reg-cols">${columnsMenuHTML(state)}</div></div>
        ${createDdHTML()}
      </div>`;
  }

  // Недавно открытые объекты — меню в строке видов (раньше — отдельная
  // секция «Недавние» под срезами).
  function recentHTML() {
    const list = state.recent.filter((r) => {
      const t = getType(r.typeId);
      return t && tabOfType(t.manifest.id) === state.tab;
    });
    if (!list.length) return '';
    return `<div class="dd reg-bar-dd" data-bar-dd="recent">
      <button class="btn btn-ghost btn-sm reg-bar-btn" data-dd-toggle aria-haspopup="true"><svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M8 4.8V8l2.2 1.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg><span>Недавние</span><b class="reg-bar-badge">${list.length}</b><span class="reg-bar-caret" aria-hidden="true">▾</span></button>
      <div class="dd-menu reg-bar-menu reg-bar-menu-recent"><h4 class="reg-recent-h">Недавно открытые</h4><div class="reg-recent">
        ${list.map((r) => `<button class="reg-chip" data-row="${esc(r.typeId)}|${esc(r.id)}" title="${esc(r.title)}">${typeIconHTML(r.typeId)}<span>${esc(r.title)}</span></button>`).join('')}
      </div></div>
    </div>`;
  }

  // Число применённых фильтров — на полосе «Фильтры»: видно и при свёрнутой панели.
  function filterCount() {
    const f = state.filter;
    return ['status', 'typeId', 'region', 'city', 'institution', 'insp', 'flags'].reduce((n, k) => n + (f[k] || []).length, 0)
      + (f.staleDays ? 1 : 0) + (f.mine ? 1 : 0) + (f.keys ? 1 : 0);
  }

  function barHTML() {
    return slicesHTML(state, dataVersion) + recentHTML();
  }

  // Обозначения слева, страницы справа.
  function footHTML() {
    return `${legendHTML(state.tab)}${pagerHTML({ page: state.page, pageSize: state.pageSize, total: lastTotal, sizes: PAGE_SIZES })}`;
  }
  const pageRows = () => Math.max(0, Math.min(state.pageSize, lastTotal - (state.page - 1) * state.pageSize));

  // Подписи применённых фильтров — чипами с крестиком.
  function chipList() {
    const f = state.filter;
    const out = [];
    if (state.sliceKey) out.push({ key: 'slice', value: '', label: `Срез: ${sliceLabel(state.tab, state.sliceKey)}` });
    if (f.q) out.push({ key: 'q', value: '', label: `Поиск: «${f.q}»` });
    const names = { status: 'Статус', typeId: 'Тип', region: 'Область', city: 'Город', institution: 'Учреждение', insp: 'Осмотрщик' };
    Object.keys(names).forEach((k) => (f[k] || []).forEach((v) => {
      const t = k === 'typeId' ? (getType(String(v).split(':')[0]) || {}).manifest : null;
      const label = k === 'typeId' ? (String(v).includes(':') ? String(v).split(':')[1] : (t ? t.label : v)) : v;
      out.push({ key: k, value: v, label: `${names[k]}: ${label}` });
    }));
    if (!state.sliceKey) {
      (f.flags || []).forEach((v) => out.push({ key: 'flags', value: v, label: FLAG_LABELS[v] || v }));
      if (f.staleDays) out.push({ key: 'stale', value: '', label: `Без движения ${f.staleDays}+ дней` });
      if (f.mine) out.push({ key: 'mine', value: '', label: 'Мои объекты' });
      if (f.keys) out.push({ key: 'keys', value: '', label: 'Осмотр закончен' });
    }
    return out;
  }

  function chipsHTML(total) {
    const perms = rolePerms(state.role);
    const sel = state.selected.size;

    if (sel) {
      return `<div class="reg-bulkbar" role="toolbar" aria-label="Действия с выбранными">
        <b>Выбрано ${sel.toLocaleString('ru')}</b><span class="reg-bulk-of">из ${total.toLocaleString('ru')}</span>
        ${sel < total && total <= EXPORT_LIMIT ? `<button class="reg-bulk-link" data-select-all>выбрать все ${total.toLocaleString('ru')}</button>` : ''}
        <span class="reg-bulk-sep"></span>
        ${perms.setStatus ? '<button class="btn btn-sm" data-bulk="status">Сменить статус</button>' : ''}
        ${perms.early ? '<button class="btn btn-sm" data-bulk="early" title="Флаг «Досрочно направлен на осмотр»: статус не меняется, объект появляется у регионала">Досрочно на осмотр</button>' : ''}
        <button class="btn btn-sm" data-export>Экспорт выбранных</button>
        ${geoRun && geoRun.live ? '' : '<button class="btn btn-sm" data-bulk="geo" title="Рамка и контур участка — по ЕНИ, а без ЕНИ — по адресу">Координаты из Кадастра</button>'}
        <span class="reg-grow"></span>
        <button class="btn btn-sm" data-bulk="clear">Снять выбор</button>
      </div>${geoLineHTML()}`;
    }
    if (geoRun) return geoLineHTML();

    if (isFilterEmpty(state.filter) && !state.sliceKey) return '';
    const all = totalObjects(state.tab);
    return `<div class="reg-chips">
      ${chipList().map((c) => `<span class="reg-chip-f">${esc(c.label)}<button type="button" data-chip-remove="${esc(c.key)}|${esc(c.value)}"
        aria-label="Снять: ${esc(c.label)}" title="Снять">×</button></span>`).join('')}
      <button type="button" class="reg-chips-reset" data-reset-filters>Сбросить всё</button>
      <span class="reg-chips-n">найдено <b>${total.toLocaleString('ru')}</b> из ${all.toLocaleString('ru')}</span>
    </div>`;
  }

  // Пустая таблица: категория пустая — предложить создать; отбор пустой —
  // сказать, что смягчить (практика APCS tri-sostoyaniya-ozhidanie-pustota-otkaz).
  function emptyHTML() {
    if (!totalObjects(state.tab)) {
      const types = sortedTypes().filter((t) => tabOfType(t.manifest.id) === state.tab);
      return `<div class="reg-empty">
        <b>${esc(tabOf(state.tab).label)}: объектов пока нет</b>
        <span>Объекты появятся здесь после создания.</span>
        <div class="reg-empty-acts">${rolePerms(state.role).create ? types.map((t, i) => `<button class="btn ${i ? 'btn-ghost' : 'btn-primary'} btn-sm" data-create="${esc(t.manifest.id)}">+ ${esc(t.manifest.label)}</button>`).join('') : ''}</div>
      </div>`;
    }
    const chips = chipList();
    const first = chips[chips.length - 1];
    return `<div class="reg-empty">
      <b>По условиям ничего не найдено</b>
      <span>Смягчите условия: снимите последний фильтр или сбросьте все.</span>
      <div class="reg-empty-acts">
        ${first ? `<button class="btn btn-primary btn-sm" data-chip-remove="${esc(first.key)}|${esc(first.value)}">Снять «${esc(first.label)}»</button>` : ''}
        <button class="btn btn-ghost btn-sm" data-reset-filters>Сбросить всё</button>
      </div>
    </div>`;
  }

  // --- Полный рендер: каркас страницы --------------------------------------
  // Вызывается при заходе на страницу, смене вкладки и демо-объёма. Любое
  // взаимодействие внутри (поиск, фильтры, срезы, сортировка, превью) идёт
  // через renderData() — без пересборки всего блока, поэтому не теряются
  // фокус в поиске и скролл в фильтрах.
  function disposeColsObserver() {
    if (colsObserver) { colsObserver.disconnect(); colsObserver = null; }
  }

  function renderShell() {
    if (!alive) return;

    // Уход в карточку и возврат — самый частый повод для renderShell.
    // Позицию в списке терять нельзя: сохраняем и восстанавливаем скролл.
    const vpOld = scope.$('[data-viewport]');
    const scrollTop = vpOld ? vpOld.scrollTop : 0;

    lastFacets = facetsAll(F());
    const total = countAll(F());
    lastTotal = total;
    rowsCache = null;

    disposeColsObserver();

    setActiveNav(tabOf(state.tab).nav);
    host.setCrumbs([{ label: 'Главная', to: MENU_HREF }, { label: tabOf(state.tab).label, current: true }]);
    scope.setHTML(`
      <div class="reg">
        <div class="reg-search-row page-topline">
          <h2 class="reg-h1">${esc(tabOf(state.tab).label)}</h2>
          ${locatorHTML(state)}
          <div class="reg-toolbar" data-region-toolbar>${toolbarHTML(total)}</div>
          <div class="reg-bar" data-region-bar>${barHTML()}</div>
        </div>
        <div data-region-chips>${chipsHTML(total)}</div>

        <div class="reg-main">
          <button type="button" class="reg-facets-tab" data-facets-toggle aria-controls="regFacets" aria-expanded="${facetsShown()}"
            title="${facetsShown() ? 'Свернуть фильтры' : 'Развернуть фильтры'}"><span class="reg-facets-tab-arrow ${facetsShown() ? '' : 'closed'}">◂</span><span class="reg-facets-tab-label">Фильтры</span><b class="reg-rail-n" data-rail-n ${filterCount() ? '' : 'hidden'}>${filterCount()}</b></button>
          <aside class="reg-facets-wrap ${facetsShown() ? '' : 'closed'}" data-facets-wrap aria-label="Фильтры" id="regFacets">
            <div class="reg-facets"><div data-region-facets>${facetsHTML(state, lastFacets)}</div></div>
          </aside>

          <section class="reg-body" aria-label="${esc(tabOf(state.tab).label)}">
            <div class="reg-view-box ${state.dense ? 'compact' : ''}" role="grid" data-cols-box style="${tableVarsStyle(state)}">
              <div data-region-thead>${tableHeadHTML(state, allSelected(total))}</div>
              <div class="reg-viewport" data-viewport>
                <div class="reg-spacer" data-spacer></div>
                <div class="reg-rows" data-rows></div>
              </div>
            </div>
          </section>

          <aside class="reg-preview ${state.previewId ? '' : 'hidden'}" aria-label="Превью объекта"><div class="reg-preview-in" data-region-preview>${previewHTML(state)}</div></aside>
        </div>
        <div class="reg-foot" data-region-foot>${footHTML()}</div>
      </div>`);

    bindShell();
    bindData();
    bindPreview();
    // Ширина «Фильтров» и превью — за край (правило «боковые панели расширяются и сжимаются», 24.11.2026).
    const reg = scope.$('.reg');
    const v = (name) => (px) => { if (px) reg.style.setProperty(name, `${px}px`); else reg.style.removeProperty(name); fitColumns(); };
    sideResize(scope.$('.reg-facets-wrap'), { key: 'reg-facets', edge: 'right', min: 200, max: 480, apply: v('--facets-w'), label: 'Ширина фильтров' });
    sideResize(scope.$('.reg-preview'), { key: 'reg-preview', edge: 'left', min: 260, max: 640, apply: v('--preview-w'), label: 'Ширина превью' });

    const vp = scope.$('[data-viewport]');
    if (vp) vp.scrollTop = scrollTop;
    fitColumns();
    updateRows();
    syncHash();
  }

  function allSelected(total) {
    return total > 0 && state.selected.size >= total;
  }

  // --- Частичный рендер: всё, что зависит от фильтра/поиска/данных --------
  function renderData() {
    if (!alive) return;

    lastFacets = facetsAll(F());
    const total = countAll(F());
    lastTotal = total;
    rowsCache = null;

    state.page = Math.min(state.page, pageCountOf(total, state.pageSize));
    const toolbar = scope.$('[data-region-toolbar]');
    if (toolbar) toolbar.innerHTML = toolbarHTML(total);
    const foot = scope.$('[data-region-foot]');
    if (foot) foot.innerHTML = footHTML();

    const bar = scope.$('[data-region-bar]');
    if (bar) bar.innerHTML = barHTML();

    const chips = scope.$('[data-region-chips]');
    if (chips) chips.innerHTML = chipsHTML(total);
    const railN = scope.$('[data-rail-n]');
    if (railN) { railN.textContent = filterCount(); railN.hidden = !filterCount(); }

    const facetsBox = scope.$('[data-region-facets]');
    if (facetsBox) {
      const facetsScroll = facetsBox.scrollTop;
      facetsBox.innerHTML = facetsHTML(state, lastFacets);
      facetsBox.scrollTop = facetsScroll;
    }

    const thead = scope.$('[data-region-thead]');
    if (thead) thead.innerHTML = tableHeadHTML(state, allSelected(total));

    // Переменные ширины переобъявляем вместе с шапкой: состав столбцов мог
    // измениться, а растягивание пишет их напрямую в style контейнера.
    const colsBox = scope.$('[data-cols-box]');
    if (colsBox) colsBox.setAttribute('style', tableVarsStyle(state));

    bindData();
    fitColumns();
    updateRows();
    syncHash();
  }

  // Раскладка столбцов: ширины точные, их сумма подгоняется под ширину
  // таблицы (kernel/columns.js, fitWidths). Мерить можно только по факту, из
  // DOM, поэтому это отдельный проход после отрисовки шапки.
  const CHECK_COL_W = 34;   // служебный столбец с флажком, в механике не участвует
  let fitting = false;

  function fitColumns() {
    const box = scope.$('[data-cols-box]');
    if (!box || fitting) return;
    fitting = true;
    // Результат подгонки НЕ сохраняем: в состоянии лежит исходная раскладка.
    applyFit(box, activeColumns(state), colWidths(state), CHECK_COL_W);
    fitting = false;
  }

  // --- Виртуализация --------------------------------------------------------
  function updateRows() {
    const vp = scope.$('[data-viewport]');
    const spacer = scope.$('[data-spacer]');
    const rowsEl = scope.$('[data-rows]');
    if (!vp || !spacer || !rowsEl) return;
    const h = ROW();

    spacer.style.height = (pageRows() * h) + 'px';

    if (!lastTotal) {
      rowsEl.innerHTML = `<div class="reg-empty-row">${emptyHTML()}</div>`;
      rowsEl.style.transform = 'translateY(0)';
      bindEmpty();
      return;
    }

    const visible = Math.ceil(vp.clientHeight / h) + 8;
    const offset = Math.max(0, Math.floor(vp.scrollTop / h) - 4);
    const from = (state.page - 1) * state.pageSize;
    const rows = rowsAt(from + offset, Math.min(visible, pageRows() - offset));

    rowsEl.style.transform = `translateY(${offset * h}px)`;
    rowsEl.innerHTML = rowsHTML(state, rows, from + offset);

    if (cursor >= 0) {
      const el = rowsEl.querySelector(`[data-index="${cursor}"]`);
      if (el) el.classList.add('cur');
    }

    bindRows();
  }

  // --- Обработчики --------------------------------------------------------
  function openRow(typeId, id, rest = []) {
    // Уходим со страницы: снимаем отложенный рендер, иначе он перепишет адрес.
    clearTimeout(locatorTimer);
    alive = false;

    const t = getType(typeId);
    const summary = t ? t.records.getSummary(id) : null;

    if (summary) {
      state.recent = [{ typeId, id, title: summary.title, typeIcon: summary.typeIcon }]
        .concat(state.recent.filter((r) => r.id !== id))
        .slice(0, 6);
    }

    location.hash = build({ typeId, ocId: id, rest });
  }

  function bindRows() {
    scope.$$('[data-row]').forEach((el) => {
      el.onclick = (e) => {
        if (e.target.closest('input')) return;
        const [typeId, id] = el.dataset.row.split('|');
        if (e.metaKey || e.ctrlKey) { togglePreview(typeId, id); return; }
        openRow(typeId, id);
      };
    });

    scope.$$('[data-select]').forEach((cb) => {
      cb.onclick = (e) => e.stopPropagation();
      cb.onchange = () => {
        const row = cb.closest('[data-row]');
        const [typeId, id] = row.dataset.row.split('|');
        if (cb.checked) state.selected.set(id, typeId);
        else state.selected.delete(id);
        renderData();
      };
    });
  }

  function bindEmpty() {
    scope.$$('[data-rows] [data-reset-filters]').forEach((b) => b.onclick = resetFilters);
    scope.$$('[data-rows] [data-chip-remove]').forEach((b) => b.onclick = () => removeChip(b.dataset.chipRemove));
    scope.$$('[data-rows] [data-create]').forEach((b) => b.onclick = (e) => createOc(e, b.dataset.create));
  }

  // Превью — постоянный контейнер в разметке (data-region-preview), просто
  // прячется классом hidden.
  function updatePreview() {
    const box = scope.$('[data-region-preview]');
    if (!box) return;
    box.parentElement.classList.toggle('hidden', !state.previewId);
    box.innerHTML = previewHTML(state);
    bindPreview();
  }

  function bindPreview() {
    const peekClose = scope.$('[data-peek-close]');
    if (peekClose) peekClose.onclick = closePreview;

    const openPeek = scope.$('[data-open-peek]');
    if (openPeek) openPeek.onclick = () => openRow(state.previewType, state.previewId);
  }

  function closePreview() {
    state.previewId = null;
    state.previewType = null;
    updatePreview();
  }

  function togglePreview(typeId, id) {
    if (state.previewId === id) { state.previewId = null; state.previewType = null; }
    else { state.previewId = id; state.previewType = typeId; }
    updatePreview();
  }

  function resetFilters() {
    state.page = 1;
    state.filter = emptyFilter();
    state.sliceKey = null;
    state.selected.clear();
    cursor = -1;
    const loc = scope.$('[data-locator]');
    if (loc) loc.value = '';
    renderData();
  }

  function removeChip(spec) {
    const [key, value] = String(spec).split('|');
    const f = state.filter;
    if (key === 'slice') { resetFilters(); return; }
    if (key === 'q') {
      f.q = '';
      const loc = scope.$('[data-locator]');
      if (loc) loc.value = '';
    } else if (key === 'stale') f.staleDays = 0;
    else if (key === 'mine') f.mine = null;
    else if (key === 'keys') f.keys = null;
    else if (Array.isArray(f[key])) f[key] = f[key].filter((x) => x !== value);
    state.sliceKey = null;
    state.page = 1;
    cursor = -1;
    renderData();
  }

  // Срез из адреса (?slice=) — его отбор: в адресе только имя среза, а отбор по назначениям и «не назначен»
  // туда не пишется — без этого после перезагрузки срез был подписан, но не отбирал.
  function restoreSlice() {
    if (!state.sliceKey) return;
    const def = sliceDefs(state.tab).find((d) => d.key === state.sliceKey);
    if (def) state.filter = filterForSlice(def, state.person);
    else state.sliceKey = null;
  }

  // Смена реестра (пункт меню → адрес ?tab=): отбор, выбор и превью — с чистого листа.
  function resetForTab() {
    state.page = 1;
    state.selected.clear();
    state.previewId = null;
    state.previewType = null;
    cursor = -1;
  }

  function switchTab(key) {
    if (state.tab === key) return;
    state.tab = key;
    state.filter = emptyFilter();
    state.sliceKey = null;
    state.selected.clear();
    state.previewId = null;
    state.previewType = null;
    cursor = -1;
    // Столбцы у вкладок разные — каркас таблицы пересобирается целиком.
    renderShell();
  }

  function createOc(e, typeId) {
    e.stopPropagation();
    document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
    moreMenuOpen = false;

    if (!rolePerms(state.role).create) return;

    const type = getType(typeId);
    if (!type || !type.records.createRecord) {
      host.toast('Раздел находится в разработке', 'warn');
      return;
    }

    const rec = type.records.createRecord();
    dataVersion++;
    invalidateSliceCounts();
    host.toast('Объект оценки создан — заполните форму', 'ok');
    openRow(type.manifest.id, rec.id, ['create']);
  }

  // --- координаты из Кадастра по отмеченным (решение пользователя 13.10.2026
  // «Массово из реестра по отмеченным») ----------------------------------------
  //
  // По ЕНИ; без ЕНИ — по адресу (один участок — берём, несколько — запись
  // пропускается: выбрать в карточке). Ход и итог — строкой под панелью
  // действий, с причинами; «Остановить» прерывает после текущей записи.
  // ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: фоновой задачей бэкенда с отчётом, а не циклом во
  // вкладке; портал не любит частых запросов — очередь с паузами.
  function geoLineHTML() {
    if (!geoRun) return '';
    const g = geoRun;
    const why = Object.entries(g.why).map(([k, n]) => `${esc(k)} — ${n}`).join('; ');
    return `<div class="reg-geo" role="status">
      <span><b>Координаты из Кадастра:</b> ${g.done} из ${g.total} · нашлось <b>${g.ok}</b>${g.done - g.ok ? ` · не нашлось ${g.done - g.ok}` : ''}</span>
      ${why ? `<span class="reg-geo-why">${why}</span>` : ''}
      ${g.live ? '<button class="btn btn-sm" data-geo-stop>Остановить</button>' : '<button class="reg-bulk-link" data-geo-close>Закрыть</button>'}
    </div>`;
  }
  const geoPaint = () => { const c = scope.$('[data-region-chips]'); if (c) c.innerHTML = chipsHTML(lastTotal); bindData(); };
  async function geoBulk(ids) {
    geoRun = { total: ids.length, done: 0, ok: 0, why: {}, live: true, stop: false };
    geoPaint();
    const miss = (k) => { geoRun.why[k] = (geoRun.why[k] || 0) + 1; };
    const one = async ([id, typeId]) => {
      let rec = null;
      mutate(typeId, id, (api) => { rec = api.loadRecord(id); });
      if (!rec) { miss('запись не открылась'); return; }
      let code = String(eniCodesOf(rec.eni || '')[0] || '').replace(/\D/g, '');
      let by = 'ЕНИ';
      // Неполный ЕНИ (не 13 цифр) — как без ЕНИ: ищем по адресу.
      if (code.length !== 13) {
        if (code && (!rec.street || !(rec.city || rec.region))) { miss('ЕНИ не из 13 цифр, адреса нет'); return; }
        code = '';
      }
      if (!code) {
        if (!rec.street || !(rec.city || rec.region)) { miss('нет ни ЕНИ, ни адреса'); return; }
        const found = await eniByAddress({ region: rec.region, district: rec.district, city: rec.city, street: rec.street, house: rec.house });
        if (found.error) { miss('адрес не нашёлся в Кадастре'); return; }
        const plots = found.candidates.filter((c) => !/кв\./.test(c.address));
        if (plots.length !== 1) { miss('по адресу несколько участков — выбрать в карточке'); return; }
        code = plots[0].eni;
        by = 'адрес';
      }
      const res = await geoByEni(code);
      if (res.error) {
        miss(/не знает/.test(res.error) ? 'Кадастр не знает ЕНИ' : /13 цифр/.test(res.error) ? 'ЕНИ не из 13 цифр' : 'Кадастр не ответил');
        return;
      }
      mutate(typeId, id, (api) => {
        const r = api.loadRecord(id);
        r.geo = { extent: res.extent, contour: res.contour, house: res.house, eni: res.eni, at: res.at, src: res.src, by };
        r.gps = centerOf(res.extent);
        r.updatedAt = localIso();
      });
      geoRun.ok += 1;
    };
    // По три запроса разом: портал отвечает за доли секунды, но сотни
    // одновременных он не любит.
    const queue = ids.slice();
    const worker = async () => {
      while (queue.length && !geoRun.stop) {
        await one(queue.shift());
        geoRun.done += 1;
        geoPaint();
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    geoRun.live = false;
    if (geoRun.stop) geoRun.total = geoRun.done;
    geoPaint();
    host.toast(`Координаты из Кадастра: нашлось ${geoRun.ok} из ${geoRun.done}`, geoRun.ok ? 'ok' : 'warn');
  }

  async function bulkAction(kind) {
    const perms = rolePerms(state.role);
    const ids = [...state.selected.entries()];
    if (!ids.length) return;

    if (kind === 'clear') { state.selected.clear(); renderData(); return; }
    if (kind === 'geo') { geoBulk(ids); return; }
    if (kind === 'status' && !perms.setStatus) return;
    if (kind === 'early' && !perms.early) return;

    // Досрочно на осмотр (kernel/earlyInspection.js): только записи со статусом до «Направлен на осмотр» и без флага;
    // остальные пропускаются — их число в итоге.
    if (kind === 'early') {
      const ok = await host.confirm({ title: `Досрочно на осмотр (${ids.length})`,
        text: 'Флаг «Досрочно направлен на осмотр» — весь объект, без комментария. Статус не меняется.',
        note: 'Пропускаются механизмы, записи со статусом «Направлен на осмотр» и дальше и записи, где флаг уже стоит. ОИ и комментарий — в карточке, на шкале статусов.',
        okLabel: 'Направить' });
      if (!ok) return;
      let sent = 0;
      ids.forEach(([id, typeId]) => mutate(typeId, id, (api) => {
        const r = api.loadRecord(id);
        if (r && canSendEarly(r, typeId)) { sendEarly(r, typeId, {}); sent += 1; }
      }));
      const skip = ids.length - sent;
      host.toast(`Досрочно на осмотр: ${sent}${skip ? ` · пропущено ${skip}` : ''}`, sent ? 'ok' : 'warn');
    }

    if (kind === 'status') {
      const stages = Object.keys(lastFacets.status || {});
      const stage = await selectDialog({ title: `Сменить статус (${ids.length})`, options: stages });
      if (!stage) return;
      ids.forEach(([id, typeId]) => mutate(typeId, id, (api) => api.setStatus(id, stage)));
      host.toast(`Статус изменён: ${stage} (${ids.length})`, 'ok');
    }

    state.selected.clear();
    dataVersion++;
    invalidateSliceCounts();
    renderData();
  }

  function exportCsv() {
    const all = queryAll({ filter: F(), sort: state.sort, offset: 0, limit: EXPORT_LIMIT }).rows;
    const rows = state.selected.size ? all.filter((r) => state.selected.has(r.id)) : all;

    const csv = csvOf(state, rows);
    const blob = new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `oc-reestr-${{ estate: 'nedvizhimoe', vehicle: 'transport', mech: 'oborudovanie' }[state.tab] || 'nedvizhimoe'}-${localIso()}.csv`;
    a.click();
    // Ссылку отзываем, когда скачивание уже началось: сразу после click() в
    // части браузеров оно обрывалось (код-ревью 09.10.2026).
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);

    host.toast(`Выгружено строк: ${rows.length}${lastTotal > EXPORT_LIMIT ? ' (ограничение ' + EXPORT_LIMIT + ')' : ''}`, 'ok');
  }

  // «Выбрать все» — вся выборка (до предела выгрузки), а не первые 200 строк,
  // как было раньше (обход главной 01.10.2026).
  function selectAll(on) {
    const rows = queryAll({ filter: F(), sort: state.sort, offset: 0, limit: EXPORT_LIMIT }).rows;
    if (on) rows.forEach((r) => state.selected.set(r.id, r.typeId));
    else state.selected.clear();
    renderData();
  }

  // Вешается один раз при построении каркаса (renderShell) — элементы,
  // которые renderData() не пересобирает: поиск, вьюпорт таблицы.
  function bindShell() {
    const s = scope;

    const loc = s.$('[data-locator]');
    const clear = s.$('[data-locator-clear]');
    const kbd = s.$('.reg-kbd');
    if (loc) {
      loc.oninput = () => {
        state.filter.q = loc.value.trim().toLowerCase();
        if (clear) clear.classList.toggle('hidden', !state.filter.q);
        if (kbd) kbd.classList.toggle('hidden', !!state.filter.q);
        clearTimeout(locatorTimer);
        locatorTimer = setTimeout(() => renderData(), 170);
      };
      loc.onkeydown = (e) => {
        if (e.key === 'Enter') {
          const single = locatorSingle(state.filter.q, state.tab);
          if (single) openRow(single.typeId, single.id);
        }
        if (e.key === 'Escape' && loc.value) { e.stopPropagation(); clear && clear.click(); }
      };
    }
    if (clear) clear.onclick = () => {
      state.filter.q = '';
      if (loc) { loc.value = ''; loc.focus(); }
      clear.classList.add('hidden');
      if (kbd) kbd.classList.remove('hidden');
      renderData();
    };

    const vp = s.$('[data-viewport]');
    // Не чаще раза в кадр: событий прокрутки за кадр бывает несколько.
    let scrollFrame = 0;
    if (vp) vp.addEventListener('scroll', () => {
      if (scrollFrame) return;
      scrollFrame = requestAnimationFrame(() => { scrollFrame = 0; updateRows(); });
    });

    // Ширина таблицы меняется и от окна, и от панели фильтров и превью —
    // следим за самим блоком, а не за окном.
    const colsBox = scope.$('[data-cols-box]');
    if (colsBox && typeof ResizeObserver === 'function') {
      const ro = new ResizeObserver(() => fitColumns());
      ro.observe(colsBox);
      colsObserver = ro;
    }
  }

  function setFacetsOpen(open) {
    if (isNarrow()) facetsNarrow = open; else state.facetsOpen = open;
    const wrap = scope.$('[data-facets-wrap]');
    if (wrap) wrap.classList.toggle('closed', !open);
    scope.$('.reg-facets-tab-arrow')?.classList.toggle('closed', !open);
    const btn = scope.$('[data-facets-toggle]');
    if (btn) {
      btn.classList.toggle('on', open);
      btn.setAttribute('aria-expanded', String(open));
      btn.title = open ? 'Свернуть фильтры' : 'Развернуть фильтры';
    }
    fitColumns();
  }

  // Переключатели внутри регионов, которые пересобираются при каждом
  // изменении фильтра/поиска — навешиваются заново после каждой замены.
  function bindData() {
    const s = scope;

    const geoStop = s.$('[data-geo-stop]');
    if (geoStop) geoStop.onclick = () => { if (geoRun) geoRun.stop = true; geoStop.disabled = true; geoStop.textContent = 'Останавливаю…'; };
    const geoClose = s.$('[data-geo-close]');
    if (geoClose) geoClose.onclick = () => { geoRun = null; geoPaint(); };

    s.$$('[data-tab]').forEach((b) => b.onclick = () => switchTab(b.dataset.tab));
    s.$$('[data-create]').forEach((b) => b.onclick = (e) => createOc(e, b.dataset.create));

    const viewAll = s.$('[data-view-all]');
    if (viewAll) viewAll.onclick = resetFilters;

    s.$$('[data-slice]').forEach((b) => b.onclick = () => {
      const def = sliceDefs(state.tab).find((d) => d.key === b.dataset.slice);
      if (!def) return;
      if (state.sliceKey === def.key) { resetFilters(); return; }
      state.filter = filterForSlice(def, state.person);
      state.sliceKey = def.key;
      state.page = 1;
      state.selected.clear();
      cursor = -1;
      renderData();
    });

    const facetsToggle = s.$('[data-facets-toggle]');
    if (facetsToggle) facetsToggle.onclick = () => setFacetsOpen(!facetsShown());
    const facetsReset = s.$('[data-facets-reset]');
    if (facetsReset) facetsReset.onclick = resetFilters;

    s.$$('[data-facet]').forEach((cb) => cb.onchange = () => {
      const key = cb.dataset.facet;
      const v = cb.value;
      const list = state.filter[key];
      state.filter[key] = cb.checked ? [...list, v] : list.filter((x) => x !== v);
      state.page = 1;
      state.sliceKey = null;
      renderData();
    });

    s.$$('[data-facet-toggle]').forEach((b) => b.onclick = () => { toggleSection(b.dataset.facetToggle); renderData(); });
    s.$$('[data-facet-more]').forEach((b) => b.onclick = () => { toggleExpanded(b.dataset.facetMore); renderData(); });

    s.$$('[data-facet-search]').forEach((inp) => inp.oninput = () => {
      setSearch(inp.dataset.facetSearch, inp.value);
      clearTimeout(locatorTimer);
      locatorTimer = setTimeout(() => {
        renderData();
        const again = scope.$(`[data-facet-search="${inp.dataset.facetSearch}"]`);
        if (again) { again.focus(); again.setSelectionRange(again.value.length, again.value.length); }
      }, 170);
    });

    const stale = s.$('[data-stale]');
    if (stale) stale.onchange = () => { state.filter.staleDays = stale.checked ? 30 : 0; state.page = 1; state.sliceKey = null; renderData(); };

    s.$$('[data-reset-filters]').forEach((b) => b.onclick = resetFilters);
    s.$$('[data-chip-remove]').forEach((b) => b.onclick = () => removeChip(b.dataset.chipRemove));

    const selPage = s.$('[data-select-page]');
    if (selPage) selPage.onchange = () => selectAll(selPage.checked);
    const selAllBtn = s.$('[data-select-all]');
    if (selAllBtn) selAllBtn.onclick = () => selectAll(true);

    s.$$('[data-bulk]').forEach((b) => b.onclick = () => bulkAction(b.dataset.bulk));

    s.$$('[data-density]').forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      state.dense = b.dataset.density === 'compact';
      s.$('[data-cols-box]')?.classList.toggle('compact', state.dense);
      renderData();
    });

    // Воронка столбца — тот же поповер, что в реестре E-state.
    s.$$('[data-col-filter]').forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      const key = b.dataset.colFilter;
      const picked = state.filter[key].map(String);
      const title = colDefs(state).find((c) => c.key === b.closest('[data-col]')?.dataset.col)?.label || '';
      showFilter(b, { kind: 'list', title, options: columnOptions(lastFacets, key, picked), count: async (v) => countAll({ ...F(), [key]: v || [] }) }, picked.length ? picked : null, (v) => {
        state.filter[key] = v || [];
        state.sliceKey = null;
        state.page = 1;
        renderData();
      });
    });

    const foot = s.$('[data-region-foot]');
    if (foot) bindListControls(foot, {
      onPage: (n) => { state.page = n; cursor = -1; const v = s.$('[data-viewport]'); if (v) v.scrollTop = 0; renderData(); },
      onSize: (n) => { state.pageSize = n; state.page = 1; savePageSize('mockup.registry.size', n); renderData(); },
    });

    // Состав, порядок и ширина столбцов — общим механизмом ядра
    // (kernel/columns.js), отдельно для каждой вкладки.
    const applyOrder = (order) => {
      setColOrder(state, normalizeOrder(colDefs(state), order, colDefaults(state)));
      renderData();
    };

    bindColumnsMenu(s, {
      defs: colDefs(state),
      order: colOrder(state),
      onOrder: applyOrder,
      onReset() {
        resetCols(state);
        renderData();
      },
    });

    bindColumnReorder(s, { headSel: '[data-region-thead]', order: colOrder(state), onCommit: applyOrder });

    bindColumnResize(s, {
      rootSel: '[data-cols-box]',
      cols: activeColumns(state),
      widths: colWidths(state),
      onCommit(patch) {
        // Перерисовка не нужна: ширины уже показали переменные на контейнере.
        // Пишем, чтобы они уцелели при следующей перерисовке.
        Object.assign(colWidths(state), patch);
      },
    });

    s.$$('[data-dd-toggle]').forEach((b) => b.onclick = (e) => {
      e.stopPropagation();
      const dd = b.closest('.dd');
      const wasOpen = dd.classList.contains('open');
      document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
      if (!wasOpen) dd.classList.add('open');
      moreMenuOpen = dd.hasAttribute('data-more-dd') && !wasOpen;
    });

    s.$$('[data-sort]').forEach((th) => th.onclick = (e) => {
      // Ручка изменения ширины живёт внутри ячейки шапки — клик по ней
      // сортировкой не является.
      if (e.target.closest('[data-col-grip],[data-col-filter]')) return;
      const key = th.dataset.sort;
      state.page = 1;
      state.sort = (state.sort.key === key)
        ? { key, dir: state.sort.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: 'desc' };
      renderData();
    });

    s.$$('[data-export]').forEach((b) => b.onclick = (e) => { e.stopPropagation(); exportCsv(); });

    bindRows();
  }

  // Закрытие выпадающих меню по клику вне них — один раз на срок жизни
  // страницы (scope.onDocument копил бы слушатели при каждом рендере).
  scope.onDocument('click', (e) => {
    if (e.target.closest('.dd')) return;
    document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
    moreMenuOpen = false;
  });

  bindLegend(scope);

  // --- Клавиатура ---------------------------------------------------------
  scope.onDocument('keydown', (e) => {
    const inField = e.target.matches('input, select, textarea');

    if (e.key === '/' && !inField) {
      e.preventDefault();
      const inp = scope.$('[data-locator]');
      if (inp) inp.focus();
      return;
    }

    if (inField) return;

    if (e.key === 'j' || e.key === 'ArrowDown') { e.preventDefault(); moveCursor(1); }
    else if (e.key === 'k' || e.key === 'ArrowUp') { e.preventDefault(); moveCursor(-1); }
    else if (e.key === 'Enter' && cursor >= 0) { e.preventDefault(); actOnCursor(true); }
    else if (e.key === ' ' && cursor >= 0) { e.preventDefault(); actOnCursor(false); }
    else if (e.key === 'Escape') {
      if (state.previewId) closePreview();
    }
  });

  function moveCursor(delta) {
    if (!lastTotal) return;
    const h = ROW();

    const from = (state.page - 1) * state.pageSize;
    cursor = Math.max(from, Math.min(from + pageRows() - 1, (cursor < 0 ? from - 1 : cursor) + delta));

    const vp = scope.$('[data-viewport]');
    if (vp) {
      const top = (cursor - from) * h;
      if (top < vp.scrollTop) vp.scrollTop = top;
      else if (top + h > vp.scrollTop + vp.clientHeight) vp.scrollTop = top + h - vp.clientHeight;
    }

    updateRows();
  }

  function actOnCursor(open) {
    const res = queryAll({ filter: F(), sort: state.sort, offset: cursor, limit: 1 });
    const s = res.rows[0];
    if (!s) return;
    if (open) openRow(s.typeId, s.id);
    else togglePreview(s.typeId, s.id);
  }

  renderShell();

  return {
    onRoute(route) {
      alive = true;
      const was = state.tab;
      applyQueryToState(state, route.query || {});
      restoreSlice();
      if (state.tab !== was) resetForTab();
      renderShell();
    },
    destroy() {
      alive = false;
      clearTimeout(locatorTimer);
      unsubscribe();
    },
  };
}
