import { initShell, contentRoot, setCrumbs, setDrawer, updateDrawer, setActiveNav, setUserMenuExtra, navOfType } from '../shell/shell.js';
import { createScope } from './scope.js';
import { esc } from './dom.js';
import { closePopout } from './viewer/popout.js';
import { start, parse, build, go, MENU_HREF, INST_HREF, DOCS_HREF } from './router.js';
import { ensureStyle, PHONE_MEDIA } from './css.js';
import { toast } from './toast.js';
import { takeLoadProblem } from './persist.js';
import { confirmDialog, promptDialog, selectDialog, closeModals } from './dialog.js';
import { installOverflowTip } from './overflowTip.js';
import { installSelectWatcher } from './dropdown.js';
import { installKit } from '../kit/index.js';
import { seesSection, seesRoute, homeOf } from './roles.js';
import { openSystem } from '../system/open.js';
import { installDayPickers } from './dayPickers.js';
import { installPlateShape } from '../kit/kernel/plateShape.js';
import { installDevNoteBounds } from './devNote.js';
import { setInstitutionProbe } from './archive.js';
import { allNodes } from './institutions.js';
import { OC_TYPES, getType } from './registry.js';
import { mountOcMenu } from '../pages/ocMenu/ocMenu.js';
import { mountArchive, canViewArchive } from '../pages/archive/archive.js';
import { mountDocs } from '../pages/docs/docs.js';
import { mountDicts } from '../pages/dicts/dicts.js';
import { mountInstitutions } from '../pages/institutions/institutions.js';
// Вкладка «Результаты осмотра» карточек ОЦ регистрируется в ядре при загрузке
// (kernel/inspectionTab.js) — до первой карточки. Прежде её подгружал экран
// осмотрщика #/insp, убранный 16.11.2026 (осмотрщики — приложение «Осмотр»).
import '../pages/inspection/results.js';
// Поездка выбранной пилюли переключателей (data-glide) — на весь макет.
import './glide.js';
import { mountInspections } from '../pages/inspections/inspections.js';
import { mountScans } from '../pages/scans/scans.js';
import { mountOsmotr } from '../pages/osmotr/osmotr.js';

// Телефонный слой набора: на узком экране — всегда (ширину проверяет сам стиль, css.js),
// на компьютере — только у экрана осмотрщика
const phoneKit = (on) => document.querySelectorAll('link[data-module-style*="kit/phone"]').forEach((l) => { l.media = on ? 'all' : PHONE_MEDIA; });

let current = null;   // { kind: 'menu' | typeId, instance, scope }

function resetShellSlots() {
  setDrawer(null);
  setUserMenuExtra(null);
  document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
}

function unmount() {
  if (!current) return;
  // Окно просмотра держит контекст уходящего модуля — закрываем без
  // перерисовки карточки, которой уже нет.
  closePopout({ quiet: true });
  if (current.instance && current.instance.destroy) current.instance.destroy();
  if (current.scope) current.scope.destroy();
  delete document.body.dataset.module;
  delete document.body.dataset.page;
  current = null;
}


// --- откуда пришли ---------------------------------------------------------
//
// Карточку ОЦ открывают из двух мест: из реестра объектов и из раздела
// «Учреждения». Путь в крошках и кнопка возврата должны вести туда же, откуда
// пришли, поэтому адрес несёт метку: ?from=inst&node=<id>&name=<название>.
// Название в адресе — чтобы крошка была осмысленной сразу, без обращения к
// дереву учреждений (оно живёт в другом разделе и может быть ещё не собрано).

function origin(route) {
  const q = (route && route.query) || {};
  if (q.from !== 'inst') return null;
  return { node: q.node || '', name: q.name || 'Учреждение' };
}

// kind — куда возвращаться, если метки происхождения нет: 'menu' (реестр
// объектов, по умолчанию) или 'docs' (реестр документов).
function backHref(route, kind) {
  const from = origin(route);
  if (!from) return kind === 'docs' ? DOCS_HREF : MENU_HREF;

  // И идентификатор, и название: id ведёт точно, а название выручает, если
  // страницу успели перезагрузить — узлы дерева живут в памяти вкладки.
  const parts = [];
  if (from.node) parts.push('node=' + encodeURIComponent(from.node));
  if (from.name) parts.push('name=' + encodeURIComponent(from.name));
  return INST_HREF + (parts.length ? '?' + parts.join('&') : '');
}

function backLabel(route, kind) {
  if (origin(route)) return 'К учреждению';
  return kind === 'docs' ? 'К документам' : 'К объектам оценки';
}

// Реестр карточки в крошках — по типу ОЦ: «Недвижимое», «Транспорт», «Оборудование» (три реестра, 23.11.2026).
function registryCrumb(typeId) {
  const nav = navOfType(typeId);
  if (nav === 'oc-vehicle') return { label: 'Транспорт', to: `${MENU_HREF}?tab=vehicle` };
  if (nav === 'oc-mech') return { label: 'Оборудование', to: `${MENU_HREF}?tab=mech` };
  return { label: 'Недвижимое', to: MENU_HREF };
}

function originCrumbs(route, kind) {
  const from = origin(route);
  if (!from) {
    return kind === 'docs'
      ? [{ label: 'Главная', to: MENU_HREF }, { label: 'Документы', to: DOCS_HREF }]
      : [{ label: 'Главная', to: MENU_HREF }, registryCrumb(route.typeId)];
  }
  return [
    { label: 'Главная', to: MENU_HREF },
    { label: 'Учреждения', to: INST_HREF },
    { label: from.name, to: backHref(route, kind) },
  ];
}

function makeHost(route, scope, typeId) {
  // Вызовы от уже разобранного экрана — пустые: его запоздавшая асинхронная
  // отрисовка иначе перебивала крошки, ящик заметок и даже адрес нового
  // экрана (корень разобранной области — отсоединённый узел, kernel/scope.js).
  const live = (fn) => (...args) => (scope.root.isConnected ? fn(...args) : undefined);
  return {
    root: scope.root,
    scope,
    route,
    typeId,

    // Навигация
    toMenu: () => go(backHref(route)),

    // Начало крошек и адрес возврата зависят от того, откуда пришли: из реестра
    // объектов или из раздела «Учреждения» (метка ?from=inst&node=<id> в адресе).
    // Модулю знать про разделы не нужно — он берёт готовое.
    originCrumbs: (kind) => originCrumbs(route, kind),
    backHref: (kind) => backHref(route, kind),
    backLabel: (kind) => backLabel(route, kind),
    navigate: live((patch) => go(build({
      typeId: patch.typeId !== undefined ? patch.typeId : typeId,
      ocId: patch.ocId !== undefined ? patch.ocId : route.ocId,
      rest: patch.rest !== undefined ? patch.rest : route.rest,
      query: patch.query !== undefined ? patch.query : {},
    }), { replace: !!patch.replace })),
    hrefFor: (patch) => build({
      typeId: patch.typeId !== undefined ? patch.typeId : typeId,
      ocId: patch.ocId !== undefined ? patch.ocId : route.ocId,
      rest: patch.rest || [],
      query: patch.query || {},
    }),

    // Каркас
    setCrumbs: live(setCrumbs),
    setDrawer: live(setDrawer),
    setUserMenuExtra: live(setUserMenuExtra),
    updateDrawer: live(updateDrawer),

    // Общий визуал служебных вещей
    toast,
    confirm: confirmDialog,
    prompt: promptDialog,
    select: selectDialog,
    ensureStyle,
  };
}

// Номер последнего перехода. Переходы асинхронные (модуль и стили грузятся),
// и если новый пришёл, пока старый ждал загрузки, старый не должен монтировать
// экран: иначе на одном месте оказывались два экземпляра со своими
// обработчиками.
// Имя раздела, под которым его знают стили
const SYSTEM_PAGE = { cod: 'institutions', inst: 'institutions', positions: 'users', approaches: 'valuation', dict: 'valuation' };

let routeSeq = 0;

function showRouteError(route, e) {
  console.error('[boot] экран не открылся:', e);
  try { unmount(); } catch (x) { /* экран уже разобран */ }
  const scope = createScope(contentRoot());
  scope.setHTML(`<div class="card card-pad">Не удалось открыть экран${route && route.typeId ? ` «${esc(route.typeId)}»` : ''}.
    Обновите страницу; если повторится — сообщите, что делали перед этим.
    <button class="btn btn-ghost btn-sm" data-back-menu style="margin-left:10px">В меню</button></div>`);
  const back = scope.$('[data-back-menu]');
  if (back) back.onclick = () => go(MENU_HREF);
}

async function onRoute(route) {
  const seq = ++routeSeq;
  const stale = () => seq !== routeSeq;
  // Окно прежнего экрана с ним и уходит (kernel/dialog.js closeModals).
  closeModals();
  // Рабочее место регионала — «Осмотры»: реестр ему закрыт, как в E-state.
  if (route.name === 'menu' && !seesSection('oc-estate')) { location.replace(homeOf()); return; }

  // Экраны E-state целиком: код — app/system, данные — app/system/server.
  if (route.name === 'system') {
    // «Обзор» в E-state — экран телефона, на компьютере вместо него стартовый раздел роли
    if (!seesRoute(route) || (route.section === 'work' && !matchMedia(PHONE_MEDIA).matches)) { location.replace(homeOf()); return; }
    document.body.dataset.page = SYSTEM_PAGE[route.section] || route.section;
    if (current && current.kind === 'system') { await current.instance.onRoute(route); return; }
    unmount();
    resetShellSlots();
    document.body.dataset.page = SYSTEM_PAGE[route.section] || route.section;
    const scope = createScope(contentRoot());
    phoneKit(false);
    const page = await openSystem(scope.root);
    const instance = { onRoute: page.onRoute, destroy() { page.destroy(); } };
    if (stale()) { instance.destroy(); scope.destroy(); return; }
    current = { kind: 'system', instance, scope };
    return;
  }

  if (route.name === 'dicts') {
    // Раздел открыт всем: состав перечней полезно видеть и оценщику, чтобы
    // понимать, откуда взялся список. Правит только администратор — это
    // решается внутри экрана (kernel/dicts.js, canEditDicts).
    unmount();
    resetShellSlots();
    const scope = createScope(contentRoot());
    const host = makeHost(route, scope, null);
    await host.ensureStyle('./app/pages/dicts/dicts.css');
    if (stale()) { scope.destroy(); return; }
    const instance = mountDicts(host);
    current = { kind: 'dicts', instance, scope };
    return;
  }

  if (route.name === 'inspections') {
    // Панель осмотров — экран регионального менеджера: кого, куда и с какими
    // документами отправить на осмотр.
    if (current && current.kind === 'inspections') {
      current.instance.onRoute(route);
      return;
    }
    unmount();
    resetShellSlots();
    setActiveNav('insp');
    document.body.dataset.page = 'inspections';
    const scope = createScope(contentRoot());
    const host = makeHost(route, scope, null);
    await host.ensureStyle('./app/pages/inspections/inspections.css');
    if (stale()) { scope.destroy(); return; }
    const instance = mountInspections(host);
    current = { kind: 'inspections', instance, scope };
    return;
  }

  if (route.name === 'osmotr') {
    // Осмотры (осмотрщики) — веб-страница осмотрщика во всю область; экраны —
    // запросом адреса (?v=…), смена экрана — без перемонтирования.
    if (current && current.kind === 'osmotr') { current.instance.onRoute(route); return; }
    unmount();
    resetShellSlots();
    const scope = createScope(contentRoot());
    const host = makeHost(route, scope, null);
    // Набор телефона действует только на этом экране: его правила рассчитаны на всю страницу.
    await host.ensureStyle('./app/kit/phone.css');
    await host.ensureStyle('./app/pages/osmotr/osmotr.css');
    if (stale()) { scope.destroy(); return; }
    phoneKit(true);
    const page = mountOsmotr(host);
    const instance = { onRoute: (r) => page.onRoute(r), destroy() { page.destroy(); phoneKit(false); } };
    current = { kind: 'osmotr', instance, scope };
    return;
  }

  if (route.name === 'scans') {
    // Очередь «Сканы с осмотров»: что осмотрщики сняли на месте и что ответил
    // кадастр, ждёт разбора ЦОД и регионала (kernel/scanQueue.js).
    if (current && current.kind === 'scans') {
      current.instance.onRoute(route);
      return;
    }
    unmount();
    resetShellSlots();
    setActiveNav('scans');
    document.body.dataset.page = 'docs';
    const scope = createScope(contentRoot());
    const host = makeHost(route, scope, null);
    await host.ensureStyle('./app/pages/scans/scans.css');
    if (stale()) { scope.destroy(); return; }
    const instance = mountScans(host);
    current = { kind: 'scans', instance, scope };
    return;
  }

  if (route.name === 'institutions') {
    // Раздел открыт всем: он только показывает, что уже есть в объектах и
    // документах, и уводит туда же с готовым фильтром.
    unmount();
    resetShellSlots();
    const scope = createScope(contentRoot());
    const host = makeHost(route, scope, null);
    await host.ensureStyle('./app/pages/institutions/institutions.css');
    if (stale()) { scope.destroy(); return; }
    const instance = mountInstitutions(host);
    current = { kind: 'institutions', instance, scope };
    return;
  }

  if (route.name === 'archive') {
    // Доступ к архиву — тот же принцип, что у лога действий: администратор и
    // «любая роль» видят всё, сотрудник — свои учреждения. Кому показывать
    // нечего, тот не должен попасть на экран и по прямой ссылке.
    unmount();
    resetShellSlots();
    setActiveNav('archive');

    const scope = createScope(contentRoot());
    const host = makeHost(route, scope, null);
    await host.ensureStyle('./app/pages/archive/archive.css');
    if (stale()) { scope.destroy(); return; }

    if (!canViewArchive()) {
      document.body.dataset.page = 'archive';
      scope.setHTML(`<div class="card card-pad">Архив доступен администратору и сотрудникам,
        за которыми закреплены учреждения. Выберите роль или учреждения в реестре объектов оценки.
        <button class="btn btn-ghost btn-sm" data-back-menu style="margin-left:10px">К объектам оценки</button></div>`);
      scope.on('click', '[data-back-menu]', () => go(MENU_HREF));
      current = { kind: 'archive-denied', instance: null, scope };
      return;
    }

    const instance = mountArchive(host);
    current = { kind: 'archive', instance, scope };
    return;
  }

  if (route.name === 'docs') {
    // Реестр «Документы» — виден всем без ограничений (не зависит от типов ОЦ
    // и от учреждений, в отличие от архива).
    if (current && current.kind === 'docs') {
      current.instance.onRoute(route);
      return;
    }
    unmount();
    resetShellSlots();
    setActiveNav('docs');

    const scope = createScope(contentRoot());
    const host = makeHost(route, scope, null);
    await host.ensureStyle('./app/pages/docs/docs.css');
    if (stale()) { scope.destroy(); return; }

    const instance = mountDocs(host);
    current = { kind: 'docs', instance, scope };
    return;
  }

  if (route.name === 'menu') {
    if (current && current.kind === 'menu') {
      current.instance.onRoute(route);
      return;
    }
    unmount();
    resetShellSlots();
    setActiveNav('oc');

    document.body.dataset.page = 'oc-menu';

    const scope = createScope(contentRoot());
    const host = makeHost(route, scope, null);
    const instance = mountOcMenu(host);
    current = { kind: 'menu', instance, scope };
    return;
  }

  const type = getType(route.typeId);

  // Адрес по прежнему имени типа (manifest.aliases) — на нынешнее имя: дальше
  // модуль строит ссылки своим id, и в адресной строке должно стоять оно же.
  if (type && type.manifest.id !== route.typeId) {
    go(build({ typeId: type.manifest.id, ocId: route.ocId, rest: route.rest, query: route.query }), { replace: true });
    return;
  }

  if (!type) {
    unmount();
    resetShellSlots();
    const scope = createScope(contentRoot());
    scope.setHTML(`<div class="card card-pad">Тип ОЦ «${esc(route.typeId)}» не зарегистрирован.
      <button class="btn btn-ghost btn-sm" data-back-menu style="margin-left:10px">В меню</button></div>`);
    scope.on('click', '[data-back-menu]', () => go(MENU_HREF));
    current = { kind: 'missing', instance: null, scope };
    return;
  }

  if (current && current.kind === route.typeId) {
    current.instance.onRoute(route);
    return;
  }

  unmount();
  resetShellSlots();
  setActiveNav(navOfType(type.manifest.id));

  const mod = await type.load();
  if (stale()) return;

  // Карточки перерисовываются почти на каждый щелчок — сверкой дерева, а не
  // заменой (kernel/morph.js): фокус, каретка и прокрутка блоков сохраняются.
  const scope = createScope(contentRoot(), { morph: true });
  const host = makeHost(route, scope, route.typeId);

  document.body.dataset.module = route.typeId;
  // Свой файл стилей есть не у каждого типа ОЦ: общее оформление карточек
  // лежит в ядре (kernel/ocParts.css), своё — только у тех, у кого оно есть.
  // Файлов может быть несколько: гражданское здание берёт ещё стили карточки
  // ТС, которая живёт у него объектом имущества (vehicle/card.js).
  for (const href of [].concat(type.styleHref || [])) await host.ensureStyle(href);
  if (stale()) { scope.destroy(); return; }

  const instance = mod.main(host);
  current = { kind: route.typeId, instance, scope };
}

export function boot() {
  initShell();
  // Сбои сохранения — человеку (kernel/persist.js шлёт событие; сам persist
  // интерфейса не знает). И то, что сохранённое при открытии не прочиталось.
  document.addEventListener('inside:save-failed', (e) => toast(e.detail.text, 'warn'));
  const problem = takeLoadProblem();
  if (problem) setTimeout(() => toast(problem, 'warn'), 0);
  // Полный текст обрезанного значения при наведении — один механизм на весь
  // проект (Л1.4), см. kernel/overflowTip.js.
  installOverflowTip();
  // Выпадающие списки — свои, а не нативные (kernel/dropdown.js): наблюдатель
  // подхватывает и те, что появляются мимо scope.setHTML.
  installSelectWatcher();
  installKit({ selects: false });
  installDayPickers();
  installPlateShape();
  // Заметки «i» не должны уезжать за край экрана (kernel/devNote.js).
  installDevNoteBounds();
  // Архив спрашивает, живо ли учреждение (возврат объекта после каскада), но
  // не импортирует дерево: иначе получился бы цикл, ведь учреждения зовут
  // архив сами. Проверку связываем здесь, в одной точке сборки.
  setInstitutionProbe((name) => allNodes().some((n) => n.name === name));
  // Сбой при открытии экрана (модуль не загрузился, ошибка в его main) —
  // карточка с сообщением и выходом в меню, а не пустой экран без единого
  // слова (код-ревью 09.10.2026).
  start((route) => { onRoute(route).catch((e) => showRouteError(route, e)); });
  // Перерисовать смонтированный экран с теми же данными маршрута — например,
  // когда из хранилища браузера вернулись файлы документов (kernel/localFiles.js).
  // Открытое меню, окно или набор в поле перерисовка сбросила бы — ждём.
  const redraw = () => {
    const a = document.activeElement;
    if (document.querySelector('.dd.open, .modal-back, .vmenu')
      || (a && a.matches && a.matches('input, textarea, select, [contenteditable="true"]'))) {
      setTimeout(redraw, 400);
      return;
    }
    if (current && current.instance && typeof current.instance.onRoute === 'function') current.instance.onRoute(parse());
  };
  window.addEventListener('inside:redraw', redraw);
}

export { OC_TYPES, parse };
