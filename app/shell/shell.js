import { phoneTitle } from './phoneShell.js';
import { $, esc } from '../kernel/dom.js';
import { testDataOn, setTestDataOn } from '../kernel/testData.js';
import { createScope } from '../kernel/scope.js';
import { MENU_HREF, ARCHIVE_HREF, DOCS_HREF, DICTS_HREF, INST_HREF, OSMOTR_HREF, INSPECTIONS_HREF, SCANS_HREF, SYSTEM } from '../kernel/router.js';
import { session, seesEverything, myInstitutions } from '../kernel/session.js';
import { roleName, seesSection } from '../kernel/roles.js';
import { installViewAs, viewAsHTML } from './viewAs.js';
import { registerPersisted } from '../kernel/persist.js';
import { scanCounts } from '../kernel/scanQueue.js';
import { mountGoto } from './goto.js';
import { toast } from '../kernel/toast.js';

// Каркас окна. Ничего не знает про ОЦ/ОИ: рисует только то, что ему отдали.
const state = { collapsed: false, drawer: null, drawerOpen: false, drawerTab: '', userExtra: null };
let drawerScope = null;

// Разделы E-state, которых в макете нет: экраны приехали вместе с оформлением и
// живут на условных данных. В меню не показываются, открыты по адресу; убрать
// ключ отсюда — раздел появится в меню.
const SYSTEM_ONLY = new Set(['cod', 'cod-reports', 'photos', 'notes', 'stats', 'distribution', 'upvs', 'approaches', 'positions', 'bug-reports']);

export function initShell() {
  bindSidebar();
  mountGoto();
  bindDrawerTab();
  bindNav();
  bindUserMenu();
  bindSettings();
  installViewAs(() => { if (!$('#userMenu').classList.contains('open')) $('[data-user-toggle]').click(); });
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
  return `${viewAsHTML()}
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
  if (role) role.textContent = roleName();
  if (!box) return;
  box.innerHTML = userMenuHTML();
  const inst = box.querySelector('[data-um-inst]');
  if (inst) inst.onchange = () => session.set({ institutions: inst.value.split(',').map((x) => x.trim()).filter(Boolean) });
  const test = box.querySelector('[data-um-test]');
  if (test) test.onchange = () => setTestDataOn(test.checked);
  if (state.userExtra && state.userExtra.bind) state.userExtra.bind(box);
}

// Плашка под кнопкой шапки: щелчок мимо, Escape и крестик закрывают
function bindPop(wrap, btn, onOpen = () => {}) {
  const pop = wrap.querySelector('[role=dialog]');
  const show = (open) => { wrap.classList.toggle('open', open); btn.setAttribute('aria-expanded', String(open)); pop.inert = !open; if (open) onOpen(); };
  btn.onclick = () => show(!wrap.classList.contains('open'));
  pop.querySelector('[data-pop-close]').onclick = () => { show(false); btn.focus(); };
  document.addEventListener('click', (e) => { if (wrap.classList.contains('open') && e.target.isConnected && !wrap.contains(e.target)) show(false); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && wrap.classList.contains('open')) { show(false); btn.focus(); } });
}

function bindSettings() {
  const root = document.documentElement;
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* приватный режим */ } };
  const paint = () => document.querySelectorAll('[data-set-theme]').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.setTheme === (read('ns-theme') || 'light'))));
  document.querySelectorAll('[data-set-theme]').forEach((b) => { b.onclick = () => {
    const mode = b.dataset.setTheme;
    save('ns-theme', mode);
    root.dataset.theme = mode === 'system' ? (matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light') : mode;
    paint();
  }; });
  const glow = $('[data-set-glow]');
  const setGlow = (on) => { root.dataset.glow = on ? 'on' : 'off'; glow.setAttribute('aria-checked', String(on)); };
  setGlow(read('ns-glow') !== 'off');
  glow.onclick = () => { const on = root.dataset.glow === 'off'; save('ns-glow', on ? 'on' : 'off'); setGlow(on); };
  bindPop($('#topSet'), $('[data-set-toggle]'), paint);
  document.querySelectorAll('[data-no-mock]').forEach((b) => { b.onclick = () => toast(`${b.dataset.noMock}: в макете не показано`); });
  document.querySelectorAll('[data-go]').forEach((b) => { b.onclick = () => { location.hash = b.dataset.go; }; });
  $('[data-home]').onclick = () => { location.hash = MENU_HREF; };
}

function bindUserMenu() {
  const wrap = $('#userMenu');
  const btn = $('[data-user-toggle]');
  if (!wrap || !btn) return;
  bindPop(wrap, btn, renderUserMenu);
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
      // Экраны E-state: ключ меню совпадает с адресом
      if (!['inst', 'users'].includes(b.dataset.nav) && SYSTEM.includes(b.dataset.nav)) location.hash = `#/${b.dataset.nav}`;
      if (b.dataset.nav === 'cod-reports') location.hash = '#/cod?view=report';
    };
  });

  // Раздел, закрытый роли, из меню исчезает — как в E-state (kernel/roles.js).
  // Архив — ещё и по учреждениям: сотруднику без них смотреть там нечего.
  const syncNav = () => {
    document.querySelectorAll('.nav-item').forEach((el) => {
      el.hidden = SYSTEM_ONLY.has(el.dataset.nav) || !seesSection(el.dataset.nav) || (el.dataset.nav === 'archive' && !(seesEverything() || myInstitutions().length > 0));
    });
    let first = true;
    document.querySelectorAll('.nav-section').forEach((s) => {
      s.hidden = !s.querySelector('.nav-item:not([hidden])');
      s.classList.toggle('ns-first', !s.hidden && first);
      if (!s.hidden) first = false;
    });
  };
  syncNav();
  session.subscribe(syncNav);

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
    toggle.setAttribute('aria-expanded', String(!state.collapsed));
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
  phoneTitle(items);

  box.innerHTML = items.map((it, i) => {
    const sep = i ? '<span class="crumb-sep" aria-hidden="true">/</span>' : '';
    if (it.current) return `${sep}<b aria-current="page">${esc(it.label)}</b>`;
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
        <span class="notes-tab-label">${esc(t.label)}</span><span class="notes-tab-count pill-mini ${n ? 'pill-pend' : 'pill-done'}">${n}</span></button>`;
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
