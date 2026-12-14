import { $, esc } from '../kernel/dom.js';
import { testDataOn, setTestDataOn } from '../kernel/testData.js';
import { createScope } from '../kernel/scope.js';
import { MENU_HREF, ARCHIVE_HREF, DOCS_HREF, DICTS_HREF, INST_HREF, OSMOTR_HREF, INSPECTIONS_HREF, SCANS_HREF } from '../kernel/router.js';
import { session, seesEverything, seesInspectors, myInstitutions, ROLES, roleLabel } from '../kernel/session.js';
import { registerPersisted } from '../kernel/persist.js';
import { scanCounts } from '../kernel/scanQueue.js';
import { mountGoto } from './goto.js';

// Каркас окна. Ничего не знает про ОЦ/ОИ: рисует только то, что ему отдали.
const state = { collapsed: false, drawer: null, drawerOpen: false, drawerTab: '', userExtra: null };
let drawerScope = null;

export function initShell() {
  bindSidebar();
  mountGoto();
  bindDrawerTab();
  bindNav();
  bindUserMenu();
}

// --- Меню пользователя ---------------------------------------------------------
// Роль и «мои учреждения» — переключатели макета (настоящей авторизации нет,
// kernel/session.js). Раньше они стояли строкой «я: … роль» в рабочей зоне
// реестра и мешали работе; роль общая для всего макета (действует и в
// карточках), поэтому её место — у имени пользователя в шапке (обход главной
// 01.10.2026, практика reestr-vkladki-vidy-filtry). Страница может добавить
// свой раздел (setUserMenuExtra) — у реестра это демо-объём.
//
// ДЛЯ СЕРВЕРНОЙ ВЕРСИИ: роль и учреждения придут из учётной записи; меню
// останется под профиль и личные настройки. Развилка — дать ли пользователю с
// несколькими ролями переключать их здесь же или входить под нужной.
function userMenuHTML() {
  const st = session.state;
  const showInst = st.role !== 'admin' && st.role !== 'any';
  const extra = state.userExtra ? state.userExtra.html() : '';
  return `<div class="um-h">Роль — только в макете</div>
    ${ROLES.map((r) => `<label class="um-item" title="${esc(r.hint)}"><input type="radio" name="um-role" value="${esc(r.key)}" ${st.role === r.key ? 'checked' : ''}>${esc(r.label[0].toUpperCase() + r.label.slice(1))}</label>`).join('')}
    ${showInst ? `<div class="um-h">Мои учреждения</div>
      <div class="um-pad"><input class="input" data-um-inst placeholder="через запятую" value="${esc((st.institutions || []).join(', '))}"
        title="Сотрудник видит в логе действий и архиве только объекты этих учреждений"></div>` : ''}
    <div class="um-sep"></div>
    <div class="um-h">Данные — только в макете</div>
    <label class="um-item" title="Демо-записи и сгенерированный объём: включено — видны, выключено — скрыты, видны только заведённые вручную. Страница перезагрузится">
      <input type="checkbox" role="switch" data-um-test ${testDataOn() ? 'checked' : ''}>Тестовые данные</label>
    ${extra ? `<div class="um-sep"></div>${extra}` : ''}`;
}

function renderUserMenu() {
  const box = $('[data-user-menu]');
  const role = $('[data-user-role]');
  if (role) role.textContent = '· ' + roleLabel(session.state.role);
  if (!box) return;
  box.innerHTML = userMenuHTML();
  box.querySelectorAll('input[name="um-role"]').forEach((r) => r.onchange = () => session.set({ role: r.value }));
  const inst = box.querySelector('[data-um-inst]');
  if (inst) inst.onchange = () => session.set({ institutions: inst.value.split(',').map((x) => x.trim()).filter(Boolean) });
  const test = box.querySelector('[data-um-test]');
  if (test) test.onchange = () => setTestDataOn(test.checked);
  if (state.userExtra && state.userExtra.bind) state.userExtra.bind(box);
}

function bindUserMenu() {
  const wrap = $('#userMenu');
  const btn = $('[data-user-toggle]');
  if (!wrap || !btn) return;
  btn.onclick = (e) => {
    e.stopPropagation();
    const open = !wrap.classList.contains('open');
    document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
    wrap.classList.toggle('open', open);
    btn.setAttribute('aria-expanded', String(open));
    if (open) renderUserMenu();
  };
  document.addEventListener('click', (e) => {
    if (!wrap.contains(e.target)) { wrap.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && wrap.classList.contains('open')) { wrap.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.focus(); }
  });
  session.subscribe(() => renderUserMenu());
  renderUserMenu();
}

// Раздел страницы в меню пользователя: { html: () => string, bind: (box) => void } | null.
export function setUserMenuExtra(conf) {
  state.userExtra = conf;
  renderUserMenu();
}

function bindNav() {
  document.querySelectorAll('.nav-item').forEach((b) => {
    b.onclick = () => {
      // Три реестра вместо вкладок «Недвижимое / Движимое» (как в рабочей системе, 23.11.2026).
      if (b.dataset.nav === 'oc-estate') location.hash = MENU_HREF;
      if (b.dataset.nav === 'oc-vehicle') location.hash = `${MENU_HREF}?tab=vehicle`;
      if (b.dataset.nav === 'oc-mech') location.hash = `${MENU_HREF}?tab=mech`;
      if (b.dataset.nav === 'archive') location.hash = ARCHIVE_HREF;
      if (b.dataset.nav === 'docs') location.hash = DOCS_HREF;
      if (b.dataset.nav === 'dict') location.hash = DICTS_HREF;
      if (b.dataset.nav === 'inst') location.hash = INST_HREF;
      // Осмотры — два пункта (решение пользователя 14.10.2026: «выносим это
      // дело в сайдбар в осмотры (осмотрщики). Интерфейс региональных
      // менеджеров в сайдбаре помечаем как регионалы»): панель менеджеров и
      // экран выездных осмотрщиков — приложение «Осмотр» (03.11.2026).
      if (b.dataset.nav === 'insp') location.hash = INSPECTIONS_HREF;
      if (b.dataset.nav === 'insp-field') location.hash = OSMOTR_HREF;
      if (b.dataset.nav === 'scans') location.hash = SCANS_HREF;
    };
  });

  // Пункт «Архив» виден только тем, кому есть что в нём смотреть: администратору,
  // роли «любая» и сотруднику с закреплёнными учреждениями. Роль переключается
  // на ходу, поэтому пересчитываем при каждом изменении сессии.
  // Осмотрщику панель регионалов не нужна — у него свой пункт.
  const rmBtn = $('[data-nav="insp"]');
  if (rmBtn) {
    // Экран «Регионалы» — только региональному менеджеру и администратору (kernel/session.js seesInspectors).
    const syncRm = () => { rmBtn.hidden = !seesInspectors(); };
    syncRm();
    session.subscribe(syncRm);
  }

  // Число ждущих разбора на «Сканы с осмотров» (решение пользователя 06.11.2026 «В ленту и
  // число на меню»): пересчёт при правках осмотров и сканов, смене роли и переходах.
  const scanCount = $('[data-nav-count="scans"]');
  if (scanCount) {
    const syncScans = () => {
      const n = scanCounts().wait;
      scanCount.textContent = n > 99 ? '99+' : String(n);
      scanCount.hidden = !n;
      scanCount.closest('.nav-item').setAttribute('aria-label', `Сканы с осмотров${n ? `, ждут разбора: ${n}` : ''}`);
    };
    window.addEventListener('inside:inspections', syncScans);
    window.addEventListener('hashchange', syncScans);
    session.subscribe(syncScans);
    setTimeout(syncScans, 0);
  }

  const archiveBtn = $('[data-nav="archive"]');
  if (archiveBtn) {
    const sync = () => { archiveBtn.hidden = !(seesEverything() || myInstitutions().length > 0); };
    sync();
    session.subscribe(sync);
  }
}

export function contentRoot() {
  return $('#content');
}

function bindSidebar() {
  const sidebar = $('#appSidebar');
  const toggle = $('[data-sidebar-toggle]');
  if (!sidebar || !toggle) return;

  const apply = () => {
    sidebar.classList.toggle('collapsed', state.collapsed);
    toggle.textContent = state.collapsed ? '▶' : '◀';
    toggle.title = state.collapsed ? 'Развернуть меню' : 'Свернуть меню';
  };

  // Свёрнутое меню переживает перезагрузку: его сворачивают, чтобы освободить
  // место под таблицу, и разворачивать заново после каждого обновления
  // страницы — лишняя работа (замечание пользователя 09.09.2026).
  // Регистрируем ДО apply(): восстановление идёт сразу при регистрации.
  registerPersisted('ui.shell', {
    snapshot: () => ({ collapsed: state.collapsed }),
    restore: (saved) => {
      if (saved && typeof saved.collapsed === 'boolean') state.collapsed = saved.collapsed;
    },
  });

  apply();
  toggle.onclick = () => { state.collapsed = !state.collapsed; apply(); };
}

// Закладки ящика — вертикальными ярлыками у правого края: «Заметки» и «С осмотров» (пользователь 14.12.2026: «В карточку
// добавь закладку заметки с осмотров (как с заметками)»). Щелчок по открытой — закрыть, по другой — переключить.
function bindDrawerTab() {
  const box = $('#drawerTabs');
  if (!box) return;
  box.onclick = (e) => {
    const b = e.target.closest('[data-drawer-tab]');
    if (!b) return;
    const key = b.dataset.drawerTab;
    if (state.drawerOpen && state.drawerTab === key) state.drawerOpen = false;
    else { state.drawerOpen = true; state.drawerTab = key; }
    const dr = $('#notesDrawer');
    if (dr) dr.classList.toggle('open', state.drawerOpen);
    updateDrawer();
  };
}
// Настройка ящика: { tabs: [{ key, label, tone, count, html, bind }] } или одна закладка { count, html, bind } — «Заметки».
const drawerTabs = (conf) => (!conf ? [] : conf.tabs ? conf.tabs.filter(Boolean) : [{ key: 'notes', label: 'Заметки', ...conf }]);
// Открыть ящик на закладке (кнопка «С осмотров» в шапке карточки, подсвеченное поле).
export function openDrawerTab(key) {
  if (!drawerTabs(state.drawer).some((t) => t.key === key)) return;
  state.drawerOpen = true;
  state.drawerTab = key;
  const dr = $('#notesDrawer');
  if (dr) dr.classList.add('open');
  updateDrawer();
}

export function setCrumbs(items = []) {
  const box = $('#crumbs');
  if (!box) return;

  box.innerHTML = items.map((it, i) => {
    const sep = i ? '<span>/</span>' : '';
    if (it.current) return `${sep}<b>${esc(it.label)}</b>`;
    return `${sep}<span data-crumb data-crumb-to="${esc(it.to || MENU_HREF)}">${esc(it.label)}</span>`;
  }).join('');

  box.querySelectorAll('[data-crumb]').forEach((s) => {
    s.onclick = () => { location.hash = s.dataset.crumbTo; };
  });

  // Заголовок вкладки браузера — из крошек: у открытых рядом вкладок иначе
  // одинаковое имя, и найти нужную можно только перебором.
  const here = items.filter((it) => it.label && it.label !== 'Главная');
  const tail = here.length ? here[here.length - 1].label : '';
  document.title = tail ? `${tail} — E•state` : 'E•state — Объекты оценки';
}

// conf = { count: () => number, html: () => string, bind: (scope) => void } | null
//
// Новая настройка — новая область ящика: обработчики модуля замыкают запись,
// и при переходе к другой записи того же модуля прежние слушатели писали бы
// заметки в прежнюю запись. Привязка — один раз на область (drawerBound), а
// не на каждое обновление: слушатели делегированные и переживают замену
// разметки. Раньше модули держали флаг в dataset корня ящика, а он переживал
// снятие слушателей — после ухода на вкладку без ящика кнопки заметок
// умирали (код-ревью 09.10.2026).
let drawerBound = false;
export function setDrawer(conf) {
  state.drawer = conf;

  const dr = $('#notesDrawer');
  if (!dr) return;

  if (drawerScope) { drawerScope.destroy(); drawerScope = null; }
  drawerBound = false;

  if (!conf) {
    dr.classList.add('hidden');
    return;
  }

  dr.classList.remove('hidden');
  dr.classList.toggle('open', state.drawerOpen);
  updateDrawer();
}

export function updateDrawer() {
  const conf = state.drawer;
  const box = $('#drawerNotes');
  if (!conf || !box) return;

  const tabs = drawerTabs(conf);
  if (!tabs.some((t) => t.key === state.drawerTab)) state.drawerTab = tabs[0].key;
  const cur = tabs.find((t) => t.key === state.drawerTab);
  if (!drawerScope) drawerScope = createScope(box);
  drawerScope.setHTML(cur.html());
  // Обработчики закладок делегированные — привязываются все и один раз на область.
  if (!drawerBound) { drawerBound = true; tabs.forEach((t) => t.bind && t.bind(drawerScope)); }

  const strip = $('#drawerTabs');
  if (strip) {
    strip.innerHTML = tabs.map((t) => {
      const n = t.count ? t.count() : 0;
      const on = state.drawerOpen && t.key === state.drawerTab;
      return `<button type="button" class="notes-tab${t.tone ? ' notes-tab-' + esc(t.tone) : ''}${on ? ' on' : ''}" data-drawer-tab="${esc(t.key)}" aria-pressed="${on}">
        <span>${esc(t.label)}</span><span class="pill-mini ${n ? 'pill-pend' : 'pill-done'}">${n}</span></button>`;
    }).join('');
  }
}

// Активный пункт бокового меню (пока в макете один рабочий раздел).
// Пункт реестра по типу ОЦ: ТС — «Транспорт», механизмы — «Оборудование», остальное — «Недвижимое».
export const navOfType = (typeId) => (typeId === 'vehicle' ? 'oc-vehicle' : typeId === 'mechanisms' ? 'oc-mech' : 'oc-estate');

export function setActiveNav(key0) {
  // «oc» — прежнее имя пункта «Объекты оценки»: теперь это «Недвижимое».
  const key = key0 === 'oc' ? 'oc-estate' : key0;
  document.querySelectorAll('.nav-item').forEach((b) => {
    b.classList.toggle('active', b.dataset.nav === key);
  });
}
