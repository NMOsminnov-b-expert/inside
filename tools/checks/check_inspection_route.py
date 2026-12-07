# -*- coding: utf-8 -*-
"""План месяца, маршрут дня и нормы осмотра.

ТЗ рабочего дня осмотрщика, раздел 7 (запись графа tz-rabota-osmotrschika).

Что ловит сценарий:
  * план месяца не сохраняется из ячейки или не виден в календаре выездов;
  * маршрут дня не строится от дома и обратно, нет карты;
  * точка дома не ставится щелчком по карте;
  * убранный из предложений объект остаётся в маршруте;
  * «Назначить выбранные» доступна без отметок, назначает неотмеченные предложенные или не назначает отмеченный;
  * щелчок по предложенному не раскрывает сводку «ОЦ + ОИ» или в ней не все ОИ с состоянием;
  * правка нормы осмотра не меняет расчёт маршрута; прогноз времени осмотра
    снова виден на экране (убран 13.10.2026);
  * в консоли ошибки.

Тайлы OSM в проверке подменяются пустой картинкой: сценарий не зависит от
сети и не нагружает общедоступный сервер подложки.
"""
import base64

NAME = 'маршрут дня'

TOUCHES = ('app/pages/inspections/*', 'app/kernel/inspections.js', 'app/kernel/inspectionsDemo.js', 'app/vendor/maplibre/*', 'app/kernel/mapgl.js', 'app/kernel/cadastreLayersGL.js')

PNG = base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==')
K = "import('./app/kernel/inspections.js')"
WHO = 'Абдылдаев Айсултан Марсович'


def run(t):
    pg = t.page
    pg.route('https://tile.openstreetmap.org/**', lambda r: r.fulfill(status=200, content_type='image/png', body=PNG))
    # Кадастровые слои (участки и строения вокруг, с масштаба 16) — пустым
    # ответом: проверка не зависит ни от прокси, ни от портала.
    EMPTY = '{"type":"FeatureCollection","features":[]}'
    pg.route('http://127.0.0.1:8787/portal/**', lambda r: r.fulfill(status=200, content_type='application/json', body=EMPTY))
    pg.route('**/cadastre/**', lambda r: r.fulfill(status=200, content_type='application/json', body=EMPTY))
    t.open('#/inspections', wait='[data-ip-section]')
    pg.click('[data-ip-section="people"]')
    pg.locator('.ip-person-main[data-ip-person="%s"]' % WHO).click()

    # --- план месяца ----------------------------------------------------------
    pg.click('[data-ip-ptab="plan"]')
    t.wait_for('[data-ip-plan]')
    sel = pg.locator('select[data-ip-plan]').last
    day = sel.get_attribute('data-ip-plan')
    # Область — домашняя у осмотрщика (Бишкек): с 14.10.2026 демо-объекты
    # стоят на настоящих участках, и Нарын (≈ 255 км от дома) в день с
    # возвращением не укладывается — предложений там честно нет.
    sel.select_option('Бишкек')
    t.ck(t.wait_until("async ([w, d]) => ((await %s).planOf(w, d) || {}).region === 'Бишкек'" % K, [WHO, day]),
         'область плана месяца не сохранилась из ячейки')
    pg.click('[data-ip-ptab="trips"]')
    t.wait_for('.ipc-cal')
    if day[:7] != pg.evaluate("() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }"):
        pg.click('[data-ipc-month="1"]')
    t.ck(t.wait_until("(d) => /Бишкек/.test(document.querySelector('.ipc-cal-d[aria-label*=\"' + d.slice(8, 10) + '.' + d.slice(5, 7) + '\"] .ipc-plan')?.textContent || '')", day),
         'область плана не видна в календаре выездов')

    # --- маршрут --------------------------------------------------------------
    pg.click('[data-ip-ptab="route"]')
    t.ck(t.wait_for('.ip-map.maplibregl-map', timeout=15000), 'карта маршрута не нарисована')
    t.ck(pg.locator('.ip-stop.home').count() == 2, 'маршрут не начинается и не кончается домом')
    # Значки ставятся после загрузки стиля карты — ждать их, а не считать сразу (падало примерно раз в три прогона).
    t.ck(t.wait_until("() => document.querySelectorAll('.ip-pin').length >= 2"), 'на карте нет точек маршрута')

    # Зум кнопкой и колесом: масштаб меняется, значки стоят на своих точках
    # (замечания пользователя 13.10.2026: «при прокрутке маркеры слетают»,
    # «зум перестал работать» — перегруппировка значков при каждом масштабе
    # и перевписывание маршрута по наблюдателю размера ставили значки мимо
    # точек и перехватывали зум).
    # Карта — MapLibre (13.10.2026): значок — HTML-элемент у своей точки,
    # box._pins — значки и их координаты.
    drift = """() => { const box = document.querySelector('[data-ip-map]'); const map = box._map; const b = box.getBoundingClientRect(); let d = 0;
      (box._pins || []).forEach(({ el, ll }) => { const p = map.project(ll); const r = el.getBoundingClientRect();
        d = Math.max(d, Math.abs(r.left + r.width / 2 - b.left - p.x), Math.abs(r.top + r.height / 2 - b.top - p.y)); });
      return [map.getZoom(), Math.round(d)]; }"""
    idle = "() => { const b = document.querySelector('[data-ip-map]'); const m = b && b._map; return !!m && m.loaded() && !m.isMoving() && !m.isZooming(); }"
    t.wait_until(idle)
    t.wait(300)
    z0, _ = pg.evaluate(drift)
    pg.click('[data-ip-map] .maplibregl-ctrl-zoom-in')   # своя кнопка: у «Осмотров» есть ещё карта-сцена
    # Масштаб — списком: число вторым доводом wait_until считает пределом ожидания.
    t.wait_until("([z]) => { const m = document.querySelector('[data-ip-map]')._map; return m.getZoom() > z && !m.isMoving() && !m.isZooming(); }", [z0])
    z1, d1 = pg.evaluate(drift)
    t.ck(z1 > z0 and d1 <= 3, 'зум кнопкой: масштаб %s → %s, значки мимо точек на %s px' % (z0, z1, d1))
    mb = pg.locator('.ip-map').bounding_box()
    pg.mouse.move(mb['x'] + mb['width'] * 0.7, mb['y'] + mb['height'] * 0.4)
    for _ in range(3):
        pg.mouse.wheel(0, -250)
        t.wait(90)
    t.wait_until("([z]) => { const m = document.querySelector('[data-ip-map]')._map; return m.getZoom() > z && !m.isMoving() && !m.isZooming(); }", [z1])
    t.wait(500)
    z2, d2 = pg.evaluate(drift)
    t.ck(z2 > z1 and d2 <= 3, 'зум колесом: масштаб %s → %s, значки мимо точек на %s px' % (z1, z2, d2))

    # дом — щелчком по карте
    before = pg.evaluate("async (w) => (await %s).profileOf(w).homeGps" % K, WHO)
    pg.click('[data-ip-route-home]')
    t.wait_for('.ip-map-wrap.picking .ip-map.maplibregl-map')
    # Карта после нажатия пересоздаётся: щелчок — когда она загружена и слушает (иначе уходил в пустоту).
    t.wait_until(idle)
    box = pg.locator('.ip-map').bounding_box()
    pg.mouse.click(box['x'] + box['width'] * 0.3, box['y'] + box['height'] * 0.7)
    t.ck(t.wait_until("async ([w, b]) => { const h = (await %s).profileOf(w).homeGps; return !!h && h !== b; }" % K, [WHO, before]),
         'точка дома не сохранилась щелчком по карте')

    # Предложения на день скрыты по умолчанию (29.10.2026 «По умолчанию пускай
    # будет скрыто») — вкладка «Предложено» под маршрутом (24.11.2026: «Вкладкой, на карте — при открытой»).
    t.wait_for('.ip-stop.home')
    # Щелчок проверил сохранение дома; точка щелчка зависит от того, во что вписана карта, и уводила дом
    # за 240 км (Токтогул, 05.12.2026) — предложений с возвращением тогда честно нет. Дальше — дом в Бишкеке.
    pg.evaluate("async (w) => { const K = await %s; K.saveProfile(w, { ...K.profileOf(w), homeGps: '42.874600, 74.569800' }); }" % K, WHO)
    # День без назначений: ближайший рабочий бывал занят демо-выездом в другую область, и день переполнен —
    # предлагать нечего (выходной 05.12.2026 → понедельник с выездом в Джалал-Абад).
    free = pg.evaluate("""async (w) => { const R = await import('./app/pages/inspections/route.js'); const M = await import('./app/pages/inspections/model.js');
      const K = await %s; const all = M.summaries(); const d = new Date();
      for (let i = 0; i < 30; i++, d.setDate(d.getDate() + 1)) { const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        if (!K.workdayOf(w, iso).ok) continue; const r = R.dayRoute(all, w, iso); if (!r.stops.some((x) => x.fixed)) return iso; } return ''; }""" % K, WHO)
    if free and pg.input_value('[data-ip-route-set]') != free:
        pg.fill('[data-ip-route-set]', free)
        pg.dispatch_event('[data-ip-route-set]', 'change')
        t.wait_until("([d]) => (document.querySelector('[data-ip-route-set]') || {}).value === d", [free])
        t.wait_for('.ip-stop.home')
    t.ck(pg.locator('.ip-stop.cand.prop').count() == 0, 'предложения на день видны по умолчанию')
    pg.click('[data-ip-route-add="prop"]')
    t.ck(t.wait_until("() => document.querySelectorAll('.ip-stop.cand.prop').length > 0"), 'вкладка «Предложено» не показала предложения на день: дом %s, %s' % (pg.evaluate("async (w) => (await %s).profileOf(w).homeGps" % K, WHO),
         pg.evaluate("async ([w, d]) => { const R = await import('./app/pages/inspections/route.js'); const M = await import('./app/pages/inspections/model.js'); const r = R.dayRoute(M.summaries(), w, d); const all = M.summaries(); const c = M.queueBase(all).filter((s) => M.regionFits(r.regions, M.regionOf(s))); return { far: r.far && r.far.km, prop: r.proposed.length, work: r.work.ok, regions: r.regions, day: d, stops: r.stops.length, over: r.over, end: r.end, cand: c.length, gps: c.filter((s) => R.gpsOfObject && R.gpsOfObject(s.typeId, s.id)).length }; }", [WHO, pg.input_value('[data-ip-route-set]')])))
    # Список прокручивается колесом (замечание 29.10.2026), шапка на месте.
    lst = pg.locator('.ip-route-side')
    if pg.viewport_size['width'] > 1100 and pg.evaluate("() => { const l = document.querySelector('.ip-route-side'); return l.scrollHeight > l.clientHeight; }"):
        bb = lst.bounding_box()
        pg.mouse.move(bb['x'] + 40, bb['y'] + 40)
        pg.mouse.wheel(0, 300)
        t.ck(t.wait_until("() => document.querySelector('.ip-route-side').scrollTop > 0"), 'список остановок не прокручивается колесом')
    # убрать предложенное
    skip = pg.locator('[data-ip-route-skip]')
    if skip.count():
        key = skip.first.get_attribute('data-ip-route-skip')
        skip.first.click()
        t.ck(t.wait_until("(k) => !document.querySelector('[data-ip-route-skip=\"' + k + '\"]')", key), 'убранный объект остался в маршруте')

    # Предложенное выбирают, а не назначают всё (пользователь 24.11.2026: «выбрали - добавили»); щелчок по названию —
    # сводка «ОЦ + ОИ» под строкой.
    if pg.locator('[data-ip-route-assign]').count():
        t.ck(pg.is_disabled('[data-ip-route-assign]'), '«Поставить на …» доступна, хотя ничего не отмечено')
        first = pg.locator('.ip-stop.cand.prop [data-ip-route-open]').first
        okey = first.get_attribute('data-ip-route-open')
        first.click()
        t.ck(t.wait_until("(k) => !!document.querySelector('[data-ip-stop-more=\"' + k + '\"] .ip-sum-oc')", okey), 'щелчок по предложенному не раскрыл сводку по объекту')
        more = pg.inner_text('[data-ip-stop-more="%s"]' % okey)
        nois = pg.evaluate("async (k) => { const [ty, id] = k.split('|'); return ((await import('./app/kernel/registry.js')).getType(ty).records.loadRecord(id).oi || []).length; }", okey)
        t.ck(pg.locator('[data-ip-stop-more="%s"] .ip-sum-ois li' % okey).count() == nois and ('свободен' in more or 'назначен' in more or nois == 0),
             'в сводке не все ОИ объекта или нет их состояния (ОИ %s): %r' % (nois, more[:300]))
        rday = pg.input_value('[data-ip-route-set]')
        cnt = "async ([w, d]) => (await %s).allAssignments().filter((a) => a.person === w && a.plannedAt === d && a.state !== 'removed').length" % K
        n0 = pg.evaluate(cnt, [WHO, rday])
        props = pg.locator('[data-ip-route-pick]').count()
        pg.locator('[data-ip-route-pick]').first.check()
        t.ck(t.wait_until("() => !document.querySelector('[data-ip-route-assign]').disabled && /· 1/.test(document.querySelector('[data-ip-route-assign]').textContent)"),
             'после отметки кнопка не «Поставить на … · 1»')
        pg.click('[data-ip-route-assign]')
        t.ck(t.wait_until("async ([w, d, n]) => (await %s).allAssignments().filter((a) => a.person === w && a.plannedAt === d && a.state !== 'removed').length === n" % K, [WHO, rday, n0 + 1]),
             '«Поставить на …» назначило не один отмеченный объект на %s (было %s, предложено %s): %s' % (rday, n0, props, pg.evaluate(cnt, [WHO, rday])))
    else:
        t.ck(False, 'в маршруте дня нет предложенных объектов (демо)')

    # --- нормы осмотра ---------------------------------------------------------
    # С 13.10.2026 время осмотра в маршруте не показывается (указание
    # пользователя «Прогнозируемое время осмотра надо убрать»; «Только скрыть
    # в маршруте») — нормы проверяются по расчёту маршрута, а на экране —
    # что прогноза нет.
    stop_t = pg.locator('.ip-stop:not(.home)').first.inner_text()
    t.ck('осмотр' not in stop_t and '→' not in stop_t, 'в маршруте снова прогноз времени осмотра: «%s»' % stop_t)
    t.ck(pg.locator('.ip-tile', has_text='Осмотры').count() == 0 and pg.locator('.ip-tile', has_text='Возвращение').count() == 0,
         'в плитках маршрута снова «Осмотры» или «Возвращение»')
    INSP = """async (w) => { const m = await import('./app/pages/inspections/model.js'); const r = await import('./app/pages/inspections/route.js'); const day = document.querySelector('[data-ip-route-set]').value; return r.dayRoute(m.summaries(), w, day, new Set()).stops.map((x) => x.inspect).join(','); }"""
    first = pg.evaluate(INSP, WHO)
    pg.locator('.ip-person-main[data-ip-person=""]').click()
    pg.click('[data-ip-atab="norms"]')
    t.wait_for('[data-ip-norm]')
    t.ck(pg.locator('[data-ip-norm-take]').count() >= 1, 'нет норм «по факту» из истории осмотров')
    for k in ('production', 'civil', 'house', 'flat', 'land', 'other'):
        # Правка уходит при уходе из ячейки — как у человека (Tab), а не
        # отдельным событием: второй change от удаляемого поля запускал бы
        # перерисовку внутри перерисовки.
        pg.fill('[data-ip-norm="%s"][data-k="base"]' % k, '120')
        pg.press('[data-ip-norm="%s"][data-k="base"]' % k, 'Tab')
        t.wait_until("(k) => document.querySelector('[data-ip-norm=\"' + k + '\"][data-k=\"base\"]').value === '120'", k)
    pg.locator('.ip-person-main[data-ip-person="%s"]' % WHO).click()
    # Карточка открывается на последней вкладке — маршрут уже открыт, тогда «Маршрут →» в ней нет.
    t.wait_until("() => !!document.querySelector('[data-ip-ptab=\"route\"], .ip-week')")
    if pg.locator('[data-ip-ptab="route"]').count():
        pg.click('[data-ip-ptab="route"]')
    t.wait_for('.ip-stop:not(.home) .ip-stop-leg')
    after = pg.evaluate(INSP, WHO)
    t.ck(pg.locator('.toast').filter(has_text='не сохранил').count() == 0, 'правка норм не сохранилась: %s' % pg.locator('.toast').all_inner_texts())
    t.ck(first != after, 'правка нормы не изменила расчёт времени осмотра в маршруте: «%s» → «%s»' % (first, after))
    t.ck(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'страница прокручивается вбок')

    # «День / Все объекты» (29.10.2026, «Нужен просмотр и всех обьектов»):
    # все объекты осмотрщика в работе — по датам; дата ведёт в маршрут дня.
    pg.click('[data-ip-route-mode="all"]')
    t.ck(t.wait_for('.ip-dgroup'), 'нет режима «Все объекты»')
    live = pg.evaluate("async (w) => { const k = await %s; return k.allAssignments().filter((a) => a.person === w && k.isLive(a)).length; }" % K, WHO)
    t.ck(pg.locator('.ip-dgroup .ip-stop').count() == live, 'в «Все объекты» не все объекты в работе: %d / %d' % (pg.locator('.ip-dgroup .ip-stop').count(), live))
    t.ck(t.wait_until("() => document.querySelectorAll('.ip-pin').length > 0", 9000), 'на карте «Все объекты» нет значков')
    goday = pg.locator('[data-ip-route-goday]').first
    day = goday.get_attribute('data-ip-route-goday')
    goday.click()
    t.ck(t.wait_until("([d]) => (document.querySelector('[data-ip-route-set]') || {}).value === d", [day]), 'дата из «Все объекты» не открыла маршрут дня %s' % day)

    # «К назначению»: выбор осмотрщика ставит на карту его дом (29.10.2026).
    t.open('#/inspections?s=assign&t=queue', wait='[data-ip-pick-person]')
    t.ck(pg.locator('.ip-pin-home').count() == 0, 'дом на карте до выбора осмотрщика')
    # В «Кого назначить» — только осмотрщики с областью объекта (05.12.2026): их может быть и один.
    for i in range(min(2, pg.locator('[data-ip-pick-person]').count())):
        b = pg.locator('[data-ip-pick-person]').nth(i)
        who = b.get_attribute('data-ip-pick-person')
        b.click()
        t.ck(t.wait_until("([w]) => { const e = document.querySelector('.ip-pin-home'); return !!e && e.title.includes(w); }", [who]),
             'на карте нет дома выбранного осмотрщика %s' % who)
