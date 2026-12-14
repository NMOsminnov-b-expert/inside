import { inspectionViewerCtx, syncInspectionViewer, cardDrawer, markInspectionFields, REVIEW_TAB_KEY } from '../../kernel/inspectionTab.js';
import { archiveOi } from '../../kernel/archive.js';
import { migrateAreaList } from '../../kernel/areaList.js';
import { migrateAnnexList } from './oi/building/annexes.js';
import { migrateFloorAreas } from './oi/building/floors.model.js';
import { migrateTempMode } from './oi/building/tempMode.js';
// Карточка ЗУ у всех модулей одна — из land-plot (см. oi/land/index.js),
// поэтому и перевод её данных берётся оттуда же.
import { migrateUtilities } from '../land-plot/oi/land/utilities.js';
import { migrateImprovements } from '../land-plot/oi/land/improvements.js';
import { migrateLandDicts } from '../land-plot/oi/land/dictMigrate.js';
import { migrateStruct } from './parts/struct/ms.js';
import { migrateLiterKinds } from './oi/building/migrate.js';
import { migrateSpecials } from '../../kernel/specials/model.js';
import { fmtEni } from '../../kernel/fmt.js';
import { manifest } from './manifest.js';
import { setActiveOcType } from '../../kernel/ocType.js';
import { getOi, ui, resetViewer, closePhotoPop } from './data/store.js';
import { loadRecord } from './records.js';
import { viewOC, COMPARATIVE_HIDDEN } from './card/ocCard.view.js';
import { bindOcCard } from './card/ocCard.ctrl.js';
import { viewOCForm } from './card/ocForm.view.js';
import { bindOcForm } from './card/ocForm.ctrl.js';
import { viewOCCreate } from './card/ocCreateForm.view.js';
import { bindOcCreate } from './card/ocCreateForm.ctrl.js';
import { ctxPlate, updatePlate, bindPlateActions } from './card/ctxPlate.js';
import { OI_CARDS, cardMeta } from './oi/registry.js';
import { drawerNotesHTML, drawerCount } from './parts/notes/view.js';
import { bindDrawerNotes } from '../../kernel/notes/ctrl.js';
import { bindViewer, bindViewerHotkeys } from '../../kernel/viewer/ctrl.js';
import { setViewerDeps } from '../../kernel/viewer/deps.js';
import { viewerDeps } from './parts/docs/viewerDeps.js';
import { bindFileDrop } from '../../kernel/viewer/files.js';
import { takeSnapshot, recordChanges, pushOiDeletionLog } from './audit/model.js';
import { bindSplitPanes } from '../../kernel/viewer/shell.js';
import { bindStickyHead } from '../../kernel/stickyHead.js';
import { migrateMovable, migrateMechUnits } from '../mechanisms/card.js';

import { bindCardToggles, applyCardToggles } from '../../kernel/cardToggle.js';
// Тип ОЦ записи — «Нежилое здание»: гражданское оно, производственное или
// смешанное, считает система (card/typology.js, решение пользователя
// 28.09.2026). Записи, заведённые «Гражданским зданием» или
// «Производственным строением», переводятся при загрузке.
function migrateOcType(rec) {
  if (!rec) return;
  rec.typeId = manifest.id;
  rec.type = manifest.label;
}

function todayStr() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()}`;
}

// ГЛАВНАЯ ФУНКЦИЯ МОДУЛЯ: её вызывает меню ОЦ при клике по объекту этого типа.
// Открыть закладку «С осмотров» после перехода со старой ссылки «?tab=inspection» (draw).
let openReview = false;

export function main(host) {
  // Открыт экран этого типа ОЦ: справочники карточек читаются по нему,
  // включая карточки, приехавшие из чужих модулей (kernel/ocType.js).
  setActiveOcType(manifest.id);

  const scope = host.scope;
  const cardCache = new Map();

  let route = host.route;
  let rec = loadRecord(route.ocId);

  // Контекст, который получают все виды и контроллеры этого модуля.
  const ctx = {
    host,
    scope,
    manifest,
    today: todayStr(),
    ui,
    get rec() { return rec; },
    get route() { return route; },
    get view() { return viewName(); },
    // Вкладки «Результаты осмотра» у карточки нет (приёмка — в самой карточке, kernel/inspectionTab.js): старые
    // ссылки «?tab=inspection» ведут на «Общие данные» с открытой закладкой «С осмотров» (draw).
    get tab() { const t = route.query.tab || 'general'; return t === 'inspection' ? 'general' : t; },
    get oi() { return route.rest[0] === 'oi' ? getOi(rec, route.rest[1]) : null; },

    toast: host.toast,
    resetViewer,
    navigate: (patch) => host.navigate(Object.assign({ ocId: rec.id }, patch)),
    // render и renderKeepScroll были одним и тем же вызовом с разным
    // поведением по умолчанию — 217 мест в пяти модулях звали именно
    // render() и теряли скролл на каждом клике. Скролл теперь сохраняется
    // всегда, поэтому оставлен один метод (см. draw()).
    render: () => draw(),
    updatePlate: () => { updatePlate(ctx); refreshDrawer(); },

    async deleteOi(id) {
      const oi = getOi(rec, id);
      if (!oi) return;

      const label = oi.letter ? 'Литера ' + oi.letter : 'ОИ';
      const ok = await host.confirm({
        title: 'Удаление ОИ',
        text: `Удалить «${label}» (${oi.name})? Действие нельзя отменить.`,
        okLabel: 'Удалить',
        danger: true,
      });
      if (!ok) return;

      // Фото литеры не пропадают вместе с ней — переезжают в «Фото без литеры»
      // на уровне ОЦ, а сам факт удаления каскадом попадает в лог поле за полем
      // (см. audit/model.js), поэтому литера остаётся видна в логе как «удалена».
      const photos = oi.photos || {};
      const hasPhotos = Object.values(photos).some((n) => n > 0);
      if (hasPhotos) {
        rec.ocOrphanPhotos = rec.ocOrphanPhotos || [];
        rec.ocOrphanPhotos.push({
          fromOiId: oi.id, letter: oi.letter, name: oi.name,
          photos: { ...photos }, photoFiles: { ...(oi.photoFiles || {}) },
        });
      }
      pushOiDeletionLog(rec, oi, hasPhotos ? photos : null);
      // Удаление участка не уносит литеры: они остаются в записи и теряют
      // привязку, то есть уезжают в группу «Без участка» (Л2.1, Л2.2).
      if (oi.card === 'land') {
        rec.oi.forEach((o) => { if (o.landId === oi.id) o.landId = null; });
      }


      // Литера уезжает в архив, а не удаляется: снимок уносит её площади,
      // документы и фото, и её можно вернуть (ТЗ docs/тз/20-arhiv.md, §4.3).
      archiveOi({
        typeId: 'civil', typeLabel: manifest.label,
        rec, oi, movedPhotos: hasPhotos ? photos : null, today: ctx.today,
      });

      if (ctx.oi && ctx.oi.id === id) {
        ui.letterEdit = false;
        ctx.navigate({ rest: [] });
      } else {
        migrateOcType(rec);
        migrateSpecials(rec);
        migrateStruct(rec);
        migrateLiterKinds(rec);
        migrateAnnexes(rec);
        draw();
      }
      host.toast(label + ' удалён');
    },
  };

  function viewName() {
    if (route.rest[0] === 'oi') return 'oi';
    if (route.rest[0] === 'form') return 'form';
    if (route.rest[0] === 'create') return 'create';
    return 'oc';
  }

  function refreshDrawer() {
    host.updateDrawer();
  }

  function crumbs() {
    // Начало пути даёт ядро: из реестра объектов это «Главная / Объекты
    // оценки», из раздела «Учреждения» — «Главная / Учреждения / <учреждение>».
    const items = host.originCrumbs();

    const ocHref = host.hrefFor({ ocId: rec.id, rest: [] });

    if (ctx.view === 'oc') {
      items.push({ label: manifest.label, current: true });
      return items;
    }

    items.push({ label: `Объект ${fmtEni(rec.eni)}`, to: ocHref });

    if (ctx.view === 'form') items.push({ label: 'Редактирование ОЦ', current: true });
    else if (ctx.view === 'mech') items.push({ label: 'Создание объекта', current: true });
    else if (ctx.view === 'create') items.push({ label: 'Создание ОЦ', current: true });
    else if (ctx.oi) items.push({ label: cardMeta(ctx.oi).crumbLabel(ctx.oi), current: true });
    else items.push({ label: manifest.label, current: true });

    return items;
  }

  // Общие для модуля переключатели: карточки, аккордеоны, дропдауны.
  function bindCommonUI() {
    scope.on('click', '[data-acc-toggle]', (e, head) => {
      if (e.target.closest('button') || e.target.closest('input')
        || e.target.closest('select') || e.target.closest('.dd')) return;
      e.stopPropagation();
      const acc = head.closest('.acc');
      if (!acc) return;
      acc.classList.toggle('open');
      ui.accOpen[head.dataset.accToggle] = acc.classList.contains('open');
    });

    // Свёрнутые блоки помнятся в ui и переживают перерисовку и перезагрузку
    // (kernel/cardToggle.js).
    bindCardToggles(scope, ui);

    scope.on('click', '[data-dd-toggle]', (e, btn) => {
      const dd = btn.closest('.dd');
      if (!dd) return;
      const wasOpen = dd.classList.contains('open');
      scope.$$('.dd.open').forEach((d) => d.classList.remove('open'));
      if (!wasOpen) dd.classList.add('open');
    });

    scope.on('click', '[data-back]', () => {
      ui.letterEdit = false;
      ui.heatOpen = false;
      resetViewer();
      ctx.navigate({ rest: [] });
    });

    // Закрытие дропдаунов по клику вне них.
    scope.onDocument('click', (e) => {
      if (!e.target.closest('.dd')) {
        document.querySelectorAll('.dd.open').forEach((d) => d.classList.remove('open'));
      }
    });
  }

  async function ensureCard(oi) {
    const meta = OI_CARDS[oi.card];
    // Своего экрана нет у вспомогательной постройки: её правят в перечне ОЦ.
    if (!meta || !meta.load) return null;
    if (!cardCache.has(oi.card)) {
      const mod = await meta.load();
      cardCache.set(oi.card, mod.card);
    }
    const card = cardCache.get(oi.card);
    if (card.init) card.init(oi);
    return card;
  }

  // Номер отрисовки: пока одна ждёт загрузку кода карточки ОИ, могла начаться
  // следующая (переход к другой записи или ОИ того же модуля) — запоздавшая
  // тогда выходит, а не рисует прежнюю поверх (сверка поведения 09.10.2026).
  let drawTurn = 0;
  async function draw() {
    const turn = ++drawTurn;
    if (!rec) {
      scope.setHTML(`<div class="card card-pad">Объект оценки не найден.
        <button class="btn btn-ghost btn-sm" data-to-menu style="margin-left:10px">В меню</button></div>`);
      scope.$('[data-to-menu]').onclick = () => host.toMenu();
      host.setCrumbs([...host.originCrumbs(), { label: 'Объект не найден', current: true }]);
      host.setDrawer(null);
      return;
    }
    // Старая ссылка на вкладку «Результаты осмотра» — «Общие данные» с закладкой «С осмотров».
    if (!route.rest.length && route.query.tab === 'inspection') { openReview = true; ctx.navigate({ rest: [], query: {}, replace: true }); return; }

    // Каждый клик (добавить документ, снять ответственного, отметить
    // заметку и т.д.) раньше пересобирал экран с нуля и отбрасывал вверх —
    // скролл теперь сохраняется всегда, а не только при явном keepScroll.
    const top = scope.root.scrollTop;

    let body = '';
    let bindBody = () => {};

    if (ctx.view === 'oi') {
      const oi = ctx.oi;
      if (!oi) { ctx.navigate({ rest: [], replace: true }); return; }
      const card = await ensureCard(oi);
      if (turn !== drawTurn) return;
      // Своего экрана нет (вспомогательная постройка правится в перечне ОЦ):
      // по прямому адресу такого ОИ — в карточку ОЦ, а не пустой экран с
      // ошибкой (найдено сравнением поведения 09.10.2026).
      if (!card) { ctx.navigate({ rest: [], replace: true }); return; }
      body = card.render(ctx, oi);
      bindBody = () => card.bind(ctx, oi);
    } else if (ctx.view === 'form') {
      body = viewOCForm(ctx);
      bindBody = () => bindOcForm(ctx);
    } else if (ctx.view === 'create') {
      body = viewOCCreate(ctx);
      bindBody = () => bindOcCreate(ctx);
    } else {
      body = viewOC(ctx);
      bindBody = () => bindOcCard(ctx);
    }

    const plate = ctxPlate(ctx);
    scope.setHTML(`<div id="ctxPlateWrap" style="${plate ? '' : 'display:none'}">${plate || ''}</div>` + body);
    applyCardToggles(scope.root, ui);

    host.setCrumbs(crumbs());

    // Ящик заметок показывается там же, где и в макете:
    // общие данные ОЦ и карточка ОИ.
    const showDrawer = (ctx.view === 'oc' && ctx.tab === 'general') || ctx.view === 'oi';
    // Закладки ящика: «Заметки» и «С осмотров» — значения, снимки и история осмотров (kernel/inspectionTab.js).
    const drawerOi = ctx.view === 'oi' ? ctx.oi : null;
    host.setDrawer(showDrawer ? cardDrawer(manifest.id, rec, drawerOi, {
      count: () => drawerCount(rec),
      html: () => drawerNotesHTML(rec, ui),
      bind: (drawerScope) => bindDrawerNotes(drawerScope, {
        rec,
        ui,
        refresh: () => { host.updateDrawer(); updatePlate(ctx); },
        toast: host.toast,
      }),
    }) : null);
    if (showDrawer && openReview) { openReview = false; host.openDrawerTab(REVIEW_TAB_KEY); }

    bindBody();
    // Поля, пришедшие с осмотра, — подсветка и решение у поля.
    if (showDrawer) markInspectionFields(scope.root, manifest.id, rec, drawerOi);
    bindPlateActions(ctx);
    // Окно просмотра на втором мониторе bindViewer перерисовывает сам.
    // На вкладке «Результаты осмотра» — снимки осмотра (kernel/inspectionTab.js).
    bindViewer(inspectionViewerCtx(ctx));
    bindSplitPanes(ctx);

    scope.root.scrollTop = top;
    if (scope.watchStickyHead) scope.watchStickyHead();
    if (scope.syncStickyHead) scope.syncStickyHead();
  }

  // Просмотрщик по умолчанию должен быть виден всегда — прячется только явным
  // закрытием (крестик, data-vclose). Если что-то оставило его пустым (первая
  // загрузка, переход без явного выбора режима), включаем режим документов; при
  // их отсутствии viewerHTML сам покажет приглашение прикрепить документ.
  function ensureViewerDefault() {
    // Исключение — вкладка «Логи»: она на всю ширину, просмотрщику там не место.
    // Так же и «Сравнительный подход»: широкая таблица аналогов (пока вкладка
    // спрятана — COMPARATIVE_HIDDEN, card/ocCard.view.js — её адрес ведёт на
    // «Общие данные», и просмотрщик там нужен).
    const wide = COMPARATIVE_HIDDEN ? ['audit'] : ['audit', 'comparative'];
    if (route.rest.length === 0 && wide.includes(route.query.tab)) return;
    // Закрыли крестиком — не возвращаем: открыть можно закладкой «Документы».
    if (ui.viewerClosed) return;
    if (!ui.viewer) ui.viewer = { mode: 'doc' };

    // Фото и сравнение — про литеру: и то и другое берётся из ctx.oi. На
    // экранах уровня ОЦ (формы редактирования и создания, мастер объекта) литеры
    // нет, и оставшийся с прошлого экрана режим «Фото» открыл бы просмотрщик
    // пустым. Вкладка «Фото» самой карточки ОЦ — исключение: там режим фото
    // осмысленный (плитки по литерам, см. parts/photos/explorer.js).
    const onOi = route.rest[0] === 'oi';
    const onOcPhotoTab = route.rest.length === 0 && route.query.tab === 'photo';
    // «Результаты осмотра»: фото — снимки осмотра выбранного во вкладке.
    const onInsp = route.rest.length === 0 && route.query.tab === 'inspection';
    syncInspectionViewer(ui, onInsp);
    if (!onOi && !onOcPhotoTab && !onInsp && ui.viewer.mode !== 'doc') ui.viewer = { mode: 'doc' };
  }

  // Лог действий (вкладка «Логи»): снимок записи снимается ПОСЛЕ отрисовки,
  // сравнивается с текущим состоянием при уходе со страницы. Снимок именно
  // после draw() — иначе ленивая инициализация карточки ОИ попадала бы в дифф
  // как правка пользователя (см. audit/model.js).
  let recSnapshot = null;
  function resnapshot() { recSnapshot = rec ? takeSnapshot(rec) : null; }
  function flushAuditLog() { if (recSnapshot) recordChanges(rec, recSnapshot, rec); }

  // Лоджии и балконы: было количество и общая площадь, стало список с площадью
  // у каждого (Л2.9). Перевод идёт до отрисовки, иначе попал бы в лог правок
  // как правка пользователя.
  function migrateAnnexes(r) {
    if (!r || !Array.isArray(r.oi)) return;
    r.oi.forEach((o) => {
      // Коммуникации участка были объектом с четырьмя флажками, стали списком
      // (инженерное оснащение). Перевод до отрисовки, иначе попал бы в лог
      // правок как правка пользователя.
      if (o.card === 'land') {
        migrateUtilities(o); migrateImprovements(o); migrateLandDicts(o);
      }
      // Колонка «Площадь внешн.» слилась с застройкой — переносим значения.
      migrateFloorAreas(o);
      // Температурный режим был строкой, стал списком (Л6.2).
      migrateTempMode(o);
      migrateAreaList(o, 'loggias', 'loggiasCount', 'loggias');
      migrateAreaList(o, 'balconies', 'balconiesCount', 'balconies');
      // Террасы отделены от балконов (решение пользователя 2026-08-27):
      // раньше это была одна графа, переносить в неё из старых данных нечего.
      o.terraces = o.terraces || [];
      migrateAreaList(o, 'loggias', 'loggiaCount', 'loggiaBuildArea');
      migrateAreaList(o, 'balconies', 'balconyCount', 'balconyBuildArea');
      if (o.apartment) {
        migrateAreaList(o.apartment, 'loggias', 'loggiaCount', 'loggiaBuildArea');
        migrateAreaList(o.apartment, 'balconies', 'balconyCount', 'balconyBuildArea');
        o.apartment.terraces = o.apartment.terraces || [];
      }

      // Три списка лоджий/балконов/террас у литеры стали одной таблицей
      // пристроек с литерой, видом и материалами (решение пользователя
      // 09.09.2026). Перевод идёт ПОСЛЕ migrateAreaList: тот приводит старые
      // счётчики к спискам, а этот собирает списки в таблицу.
      if (o.card === 'building' || o.card === 'apartment') migrateAnnexList(o);
    });
  }



  // Просмотрщик живёт в ядре и данные модуля получает отсюда (deps.js).
  setViewerDeps(viewerDeps);

  bindCommonUI();
  bindStickyHead(scope);
  // Клавиши просмотрщика — однократно на монтирование модуля, рядом с
  // bindCommonUI: из draw()/bindViewer их вешать нельзя, слушатели накапливались
  // бы на каждую перерисовку (см. комментарий у bindViewerHotkeys).
  bindViewerHotkeys(ctx);
  // Файлы: перетаскивание на карточку и вставка Ctrl+V (kernel/viewer/files.js).
  bindFileDrop(ctx);
  ensureViewerDefault();
  migrateMovable(rec);
  migrateMechUnits(rec);
  migrateOcType(rec);
  migrateSpecials(rec);
  migrateStruct(rec);
  migrateLiterKinds(rec);
  migrateAnnexes(rec);
  draw().then(resnapshot);

  return {
    onRoute(next) {
      flushAuditLog();
      closePhotoPop();
      route = next;
      const nextRec = loadRecord(next.ocId);
      if (nextRec !== rec) {
        rec = nextRec;
        resetViewer();
      }
      ensureViewerDefault();
      migrateMovable(rec);
      migrateMechUnits(rec);
      migrateOcType(rec);
      migrateSpecials(rec);
      migrateStruct(rec);
      migrateLiterKinds(rec);
      migrateAnnexes(rec);
      draw().then(resnapshot);
    },
    destroy() {
      flushAuditLog();
      closePhotoPop();
      resetViewer();
    },
  };
}

export { manifest };
