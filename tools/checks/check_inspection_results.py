# -*- coding: utf-8 -*-
"""
Приёмка осмотра у ЦОД в карточке ОЦ и срез реестра.

С 14.12.2026 (пользователь: «Туда комментарии и значения как раз выйдет убрать. Тогда и экран уже не
нужен будет») у недвижимости и ТС нет вкладки «Результаты осмотра»: поля с осмотра подсвечены в
карточке, остальное — в закладке ящика «С осмотров», в шапке — «Удостоверить после осмотра» и
«Вернуть на доосмотр…» (pages/inspection/cardReview.js). Вкладка осталась у механизмов.

Что ловит сценарий:
  * у объекта с осмотром нет закладки «С осмотров» (или у объекта без осмотров она есть), у
    недвижимости или ТС осталась вкладка «Результаты осмотра»;
  * просмотр закладки создаёт пустые записи результатов (они уйдут в файл сотрудника);
  * у объекта из демо-объёма (срез ЦОД) в закладке нет значений или снимков по ОИ;
  * поле с осмотра не подсвечено, «Принять» не переносит значение в карточку, «Отменить» не
    возвращает прежнее, «Отклонить» меняет карточку;
  * «Принять ОИ» не принимает, «Удостоверить после осмотра» не ставит статус или принимает
    отклонённое;
  * «Вернуть на доосмотр…» возвращает без причины или все ОИ вместо отмеченных;
  * старая ссылка ?tab=inspection не ведёт в закладку;
  * на 760–1920 закладка обрезана или страница уезжает вбок;
  * срез ЦОД «Осмотр закончен — проверить» не находит объект с законченным осмотром;
  * у механизмов пропала вкладка или ход по описи;
  * осталась загрузка архива приложения «Осмотр» (от архива отказались 23.11.2026).
"""
from card_review import TAB, BOX, GET, STATUS, head_tabs, has_review, open_review, close_review, section, open_section, field, toasts

NAME = 'приёмка осмотра в карточке ОЦ'

TOUCHES = (
    'app/pages/inspection/cardReview.js', 'app/pages/inspection/cardReview.css',
    'app/pages/inspection/results.js', 'app/pages/inspection/results.css', 'app/pages/inspection/tasks.js',
    'app/pages/inspection/form.js', 'app/kernel/inspectionTab.js', 'app/kernel/ocHead.js', 'app/shell/shell.js',
    'app/kernel/inspections.js', 'app/kernel/inspectionResults.js', 'app/kernel/inspectionsDemo.js', 'app/kernel/scanQueue.js',
    'app/kernel/registryRows.js',
    'app/modules/*/card/ocCard.view.js', 'app/modules/*/card/ocCard.ctrl.js', 'app/modules/*/index.js',
    'app/modules/*/data/query.js', 'app/modules/vehicle/view.js', 'app/modules/mechanisms/view.js',
    'app/pages/ocMenu/slices.js', 'app/pages/ocMenu/state.js', 'app/pages/ocMenu/ocMenu.js',
)

KI = "await import('./app/kernel/inspections.js')"
N_RES = "async () => (await import('./app/kernel/inspectionResults.js')).allResults().length"


def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1600, 'height': 900})

    # --- недвижимость: закладка, вкладки нет, просмотр ничего не пишет ---------------------
    n0 = None
    t.open('#/oc/civil/oc-cv-1', wait='[data-oc-head]')
    t.ck('inspection' not in head_tabs(pg), 'у недвижимости осталась вкладка «Результаты осмотра»: %s' % head_tabs(pg))
    n0 = pg.evaluate(N_RES)
    if t.ck(open_review(t, '#/oc/civil/oc-cv-1'), 'у объекта с осмотром нет закладки «С осмотров»'):
        t.ck(pg.locator(BOX + ' .cr-sec').count() > 0, 'в закладке нет разделов ОИ')
        t.ck(pg.evaluate(N_RES) == n0, 'просмотр закладки создал записи результатов')
        if open_section(t, 'civil|oc-cv-1|__obj'):
            t.ck(pg.locator(BOX + ' a[href*="#/scans"]').count() > 0, 'у сканов нет ссылки на разбор')
        close_review(t)

    # --- объект среза из демо-объёма: значения и снимки по ОИ дописываются при открытии ----
    sl = pg.evaluate("""async () => { const R = await import('./app/kernel/inspectionResults.js');
      const r = R.allResults().find((x) => x.demo && /-b\\d+$/.test(x.ocId) && (x.voices || []).length && (x.scans || []).length);
      return r ? [r.typeId, r.ocId] : null; }""")
    if t.ck(sl, 'нет демо-осмотра объекта из демо-объёма (срез ЦОД)') and t.ck(open_review(t, '#/oc/%s/%s' % tuple(sl)), 'у объекта среза нет закладки'):
        keys = pg.eval_on_selector_all(BOX + ' [data-cr-open]', 'els => els.map((e) => e.dataset.crOpen).filter((k) => !k.endsWith("|__obj"))')
        empty = []
        for k in keys:
            open_section(t, k)
            sec = section(pg, k)
            if not (sec.locator('.cr-row').count() and sec.locator('.cr-thumb').count()):
                empty.append(k.split('|')[-1])
        t.ck(keys and not empty, 'у ОИ объекта среза нет значений или снимков: %s из %d' % (empty, len(keys)))
        close_review(t)

    # --- архива приложения «Осмотр» нет (пользователь 23.11.2026) -----------------------------
    t.open('#/oc/residential-house/oc-rh-2', wait='[data-oc-head]')
    t.ck(pg.locator('[data-ir-zip], .ir-imp').count() == 0, 'осталась загрузка архива приложения «Осмотр»')

    # --- приёмка в карточке ОИ: подсветка полей, принять / отменить / отклонить ----------------
    T, OC, OI = 'civil', 'oc-pr-1', 'oi-pr1-a'
    t.open('#/oc/%s/%s' % (T, OC), wait='[data-oc-head]')
    t.ck(pg.locator('[data-cr-certify]').count() == 1 and pg.locator('[data-cr-return-all]').count() == 1,
         'в шапке нет «Удостоверить после осмотра» и «Вернуть на доосмотр…»')
    t.open('#/oc/%s/%s/oi/%s' % (T, OC, OI), wait='.field.cr-mark-new')
    t.ck(pg.locator('.field.cr-mark-new').count() >= 3, 'полей с осмотра подсвечено меньше трёх')
    f = field(pg, 'Наличие канализации')
    if not f.is_visible():
        pg.locator('.card-head .cr-head-chip').first.click()
        t.wait_until("() => [...document.querySelectorAll('.field.cr-mark-new')].some((n) => n.offsetParent)")
    before = pg.evaluate(GET, [T, OC, OI, 'nets.sewerage'])
    f.locator('.cr-chip').click()
    t.wait_for('.apop.cr-pop [data-cr-accept]')
    pg.click('.apop.cr-pop [data-cr-accept]')
    t.ck(t.wait_until("() => !!document.querySelector('.cr-chip-accepted')"), 'поле не помечено «Принято с осмотра»')
    after = pg.evaluate(GET, [T, OC, OI, 'nets.sewerage'])
    t.ck(after and after != before, '«Принять» не перенесло значение: %r → %r' % (before, after))
    field(pg, 'Наличие канализации').locator('.cr-chip').click()
    t.wait_for('.apop.cr-pop [data-cr-undo]')
    pg.click('.apop.cr-pop [data-cr-undo]')
    t.wait_until("() => !document.querySelector('.cr-chip-accepted')")
    t.ck(pg.evaluate(GET, [T, OC, OI, 'nets.sewerage']) == before, '«Отменить» не вернуло прежнее значение')
    gas0 = pg.evaluate(GET, [T, OC, OI, 'nets.gasification'])
    field(pg, 'Наличие газификации').locator('.cr-chip').click()
    t.wait_for('.apop.cr-pop [data-cr-reject]')
    pg.click('.apop.cr-pop [data-cr-reject]')
    t.ck(t.wait_until("() => !!document.querySelector('.cr-chip-rejected')"), 'поле не помечено «Отклонено»')
    t.ck(pg.evaluate(GET, [T, OC, OI, 'nets.gasification']) == gas0, '«Отклонить» изменило карточку')
    # «С осмотров» в строке осмотра ОИ — закладка, раздел этого ОИ первым.
    pg.click('.ir-oistrip-go')
    t.ck(t.wait_until("() => !!document.querySelector('#notesDrawer.open #drawerNotes .cr')"), '«С осмотров» в строке осмотра ОИ не открывает закладку')
    first = pg.locator(BOX + ' .cr-sec').first.locator('[data-cr-open]').get_attribute('data-cr-open') or ''
    t.ck(first.endswith('|' + OI), 'раздел открытого ОИ не первым: %s' % first)
    t.ck(pg.locator(BOX + ' .cr-row.cr-rejected').count() == 1, 'в закладке нет строки «отклонено»')
    for w in (1920, 1280, 1100, 900, 760):
        pg.set_viewport_size({'width': w, 'height': 900})
        # Ящик после смены ширины доезжает с анимацией — ждать, пока страница встанет.
        t.wait_until("() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth")
        m = pg.evaluate("""() => { const d = document.scrollingElement;
          const cut = [...document.querySelectorAll('#drawerNotes .cr .cr-sec-t, #drawerNotes .cr .cr-row-l, #drawerNotes .cr .btn')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim().slice(0, 30));
          return { hscroll: d.scrollWidth > d.clientWidth, cut}; }""")
        t.ck(not m['hscroll'] and not m['cut'], '%d: вбок или обрезано: %s' % (w, m))
    pg.set_viewport_size({'width': 1600, 'height': 900})
    close_review(t)

    # --- «Удостоверить после осмотра»: принимает ждущее, отклонённое не трогает ---------------
    t.open('#/oc/%s/%s' % (T, OC), wait='[data-cr-certify]')
    pg.click('[data-cr-certify]')
    t.ck(t.wait_until("([t, oc]) => import('./app/kernel/registry.js').then((R) => R.getType(t).records.loadRecord(oc).status === 'Удостоверен после осмотра')", [T, OC]),
         'статус после «Удостоверить» не «Удостоверен после осмотра»: %s · %s' % (pg.evaluate(STATUS, [T, OC]), toasts(pg)[:200]))
    t.ck(pg.evaluate(GET, [T, OC, OI, 'nets.gasification']) == gas0, '«Удостоверить» приняло отклонённое значение')
    t.ck(t.wait_until("() => !document.querySelector('[data-cr-certify]')"), 'после удостоверения кнопки приёмки остались')

    # --- «Принять ОИ» и возврат на доосмотр по отмеченным ОИ ---------------------------------
    T2, OC2 = 'residential-house', 'oc-rh-2'
    if t.ck(open_review(t, '#/oc/%s/%s' % (T2, OC2)), 'у %s нет закладки' % OC2):
        k = '%s|%s|oi-rh2-l' % (T2, OC2)
        open_section(t, k)
        btn = section(pg, k).locator('[data-cr-oi-accept]')
        if t.ck(btn.count() == 1, 'у ОИ нет «Принять ОИ»'):
            btn.click()
            t.ck(t.wait_until("() => /принят/.test(document.getElementById('toastWrap').textContent)"), '«Принять ОИ»: нет сообщения о приёмке · %s' % toasts(pg)[:200])
        close_review(t)
    t.open('#/oc/%s/%s' % (T2, OC2), wait='[data-cr-return-all]')
    pg.click('[data-cr-return-all]')
    t.wait_for('.cr-ret-pop [data-cr-ret-oi]')
    boxes = pg.locator('.cr-ret-pop [data-cr-ret-oi]')
    t.ck(boxes.count() == 2 and pg.locator('.modal').count() == 0, 'возврат: ОИ в окне %d или окно поверх экрана' % boxes.count())
    pg.click('.cr-ret-pop [data-cr-ret-go]')
    t.ck(t.wait_until("() => /причину/.test(document.querySelector('.cr-ret-pop .cr-pop-msg').textContent)"), 'возврат без причины не остановлен')
    ids = pg.eval_on_selector_all('.cr-ret-pop [data-cr-ret-oi]', 'els => els.map((e) => e.dataset.crRetOi)')
    boxes.nth(1).uncheck()
    pg.fill('#cr-ret-why', 'Нет снимков кровли')
    pg.click('.cr-ret-pop [data-cr-ret-go]')
    t.wait_until("() => !document.querySelector('.cr-ret-pop')")
    st = pg.evaluate("""async ([ty, oc, ids]) => { const K = await import('./app/kernel/inspections.js'); const I = await import('./app/kernel/inspectionResults.js');
      const R = await import('./app/kernel/registry.js');
      return { status: R.getType(ty).records.loadRecord(oc).status, rv: ids.map((id) => (I.reviewOf(ty, oc, id) || {}).state || null),
        ev: K.eventsOf({ ocId: oc }).filter((e) => e.kind === 'returned').map((e) => e.text) }; }""", [T2, OC2, ids])
    t.ck(st['status'] == 'Направлен на осмотр' and st['rv'][0] == 'returned' and st['rv'][1] != 'returned' and 'Нет снимков кровли' in st['ev'],
         'возврат отмеченного ОИ с причиной не сработал: %s' % st)

    # --- старая ссылка на вкладку ведёт в закладку --------------------------------------------
    t.open('#/oc/land-plot/oc-lp-1?tab=inspection', wait='[data-oc-head]')
    t.ck(t.wait_until("() => !/tab=inspection/.test(location.hash) && !!document.querySelector('#notesDrawer.open #drawerNotes .cr')"),
         'старая ссылка ?tab=inspection не открыла закладку «С осмотров»')
    close_review(t)

    # --- ТС: вкладки нет, закладка одна, поле подсвечено --------------------------------------
    t.open('#/oc/vehicle/oc-vehicle-d2', wait='[data-oc-head]')
    t.ck(head_tabs(pg) == ['general'], 'вкладки ТС не те: %s' % head_tabs(pg))
    dt = pg.locator('#drawerTabs [data-drawer-tab]').all_inner_texts()
    t.ck(len(dt) == 1 and 'С осмотров' in dt[0], 'у ТС закладки ящика не те: %s' % dt)
    t.ck(t.wait_until("() => !!document.querySelector('.field .cr-chip')"), 'у ТС не подсвечены поля с осмотра')

    # --- объект без осмотров — вкладки нет; механизмы — появляется после назначения ---
    none = pg.evaluate("""async () => { const R = await import('./app/kernel/registry.js'); const I = await import('./app/kernel/inspectionTab.js');
      for (const t of R.sortedTypes()) { const s = t.records.queryRecords({ filter: {}, offset: 0, limit: 400 }).rows.find((x) => !I.hasInspection(t.manifest.id, x.id));
        if (s) return [t.manifest.id, s.id]; } return null; }""")
    t.open('#/oc/%s/%s' % tuple(none), wait='[data-oc-head]')
    t.ck(not has_review(pg) and 'inspection' not in head_tabs(pg), 'закладка или вкладка у объекта без осмотров: %s' % none)
    mech = pg.evaluate("""async () => { const R = await import('./app/kernel/registry.js'); const t = R.getType('mechanisms');
      const s = t && t.records.queryRecords({ filter: {}, offset: 0, limit: 50 }).rows[0]; return s ? s.id : null; }""")
    if mech:
        pg.evaluate("async (id) => (%s).assign({ typeId: 'mechanisms', ocId: id, person: 'Айдай' })" % KI, mech)
        t.open('#/oc/mechanisms/%s' % mech, wait='[data-oc-head]')
        t.ck('inspection' in head_tabs(pg), 'у механизмов с назначением нет вкладки')
        pg.click('[data-tab="inspection"]')
        t.ck(t.wait_until("() => !!document.querySelector('.ir')"), 'вкладка механизмов не открылась')

    # --- срез ЦОД «Осмотр закончен — проверить» ---------------------------------------
    t.open('#/', wait='[data-slice]')
    me = pg.evaluate("async () => (await import('./app/kernel/session.js')).session.state.person")
    pick = pg.evaluate("""async (me) => { const R = await import('./app/kernel/registry.js'); const K = %s;
      for (const t of R.sortedTypes()) { const s = t.records.queryRecords({ filter: { status: ['Удостоверен по документам'], mine: { role: 'cod', person: me } }, offset: 0, limit: 50 }).rows
        .find((x) => !K.assignmentsOf(t.manifest.id, x.id, { live: false }).length); if (s) return [t.manifest.id, s.id, s.title]; } return null; }""" % KI, me)
    t.ck(pick, 'нет записи ЦОД без назначений для сценария')
    if not pick:
        return
    pg.evaluate("""async ([ty, id]) => { const K = %s; K.assign({ typeId: ty, ocId: id, person: 'Айдай' }); K.finishWork('Айдай', ty, id, true); }""" % KI, pick[:2])
    t.open('#/?x=1', wait='[data-slice="my-cod-insp"]')
    t.open('#/', wait='[data-slice="my-cod-insp"]')
    # Срезы — в окне под кнопкой «Срезы» (вид рабочей системы, 23.11.2026).
    pg.click('.reg-slices-btn')
    pg.click('[data-slice="my-cod-insp"]')
    t.ck(t.wait_until("(t) => document.body.innerText.includes(t)", pick[2]), 'объекта с законченным осмотром нет в срезе')
    n = pg.text_content('[data-slice="my-cod-insp"]')
    rows = pg.locator('[data-row], tbody tr').count()
    t.ck(any(ch.isdigit() for ch in n) and int(''.join(ch for ch in n if ch.isdigit())) >= 1, 'счётчик среза не обновился: %s (строк %d)' % (n, rows))
    t.ck('Осмотр закончен' in t.text() or pg.locator('text=Срез: Осмотр закончен').count() > 0, 'нет метки отбора среза')
    pg.evaluate("async ([ty, id]) => (%s).finishWork('Айдай', ty, id, false)" % KI, pick[:2])
    t.ck(not pg.evaluate("async (k) => (%s).finishedObjects().has(k)" % KI, '%s|%s' % (pick[0], pick[1])),
         'после снятия отметки объект остался законченным')

    # --- механизмы по описи (решение 04.11.2026 «Истина - опись») ---
    # ОЦ «Механизмы и оборудование»: все единицы отмечены «Найдено» в значениях
    # осмотра — ОИ «механизмы» осмотрен по описи без «Осмотр закончен», ход виден
    # во вкладке «Результаты осмотра».
    mech = pg.evaluate("""async () => { const R = await import('./app/kernel/registry.js'); const T = await import('./app/pages/inspection/tasks.js');
      const t = R.getType('mechanisms'); const rec = (t.records.allRecords() || []).find((r) => r.mech && (r.mech.mechanisms || []).length > 1);
      if (!rec) return null; const oi = T.ownOis(rec).find((o) => o.card === 'mech'); return [rec.id, oi.id, oi.mechanisms.map((u) => u.id)]; }""")
    if t.ck(mech, 'нет ОЦ «Механизмы» с несколькими единицами'):
        oc, oid, units = mech
        pg.evaluate("""async ([oc, oid, units]) => { const IR = await import('./app/kernel/inspectionResults.js'); const F = await import('./app/kernel/fieldSchema.js');
          const v = IR.valuesOf('mechanisms', oc, oid); units.forEach((u, i) => F.setValue(v, 'u.' + u + '.found', i === 0 ? 'Не найдено' : 'Найдено'));
          F.setValue(v, 'u.' + units[1] + '.state', 'Нерабочее'); IR.saveResults(); }""", [oc, oid, units])
        pr = pg.evaluate("""async ([oc, oid]) => { const IR = await import('./app/kernel/inspectionResults.js'); const T = await import('./app/pages/inspection/tasks.js');
          const R = await import('./app/kernel/registry.js'); const rec = R.getType('mechanisms').records.loadRecord(oc);
          const oi = T.ownOis(rec).find((o) => o.id === oid); return T.mechProgress(oi, IR.peekResults('mechanisms', oc).assets[oid]); }""", [oc, oid])
        t.ck(pr['total'] == len(units) and pr['seen'] == len(units) - 1 and pr['missing'] == 1 and pr['broken'] == 1 and pr['done'],
             'ход механизмов по описи посчитан неверно: %s' % pr)
        pg.evaluate("async (oc) => (%s).assign({ typeId: 'mechanisms', ocId: oc, person: 'Айдай' })" % KI, oc)
        t.open('#/oc/mechanisms/%s?tab=inspection' % oc, wait='.ir')
        txt = pg.inner_text('.ir')
        t.ck('по описи: осмотрено %d из %d' % (len(units), len(units)) in txt and 'не найдено 1' in txt and 'нерабочих 1' in txt,
             'во «Результатах осмотра» нет хода механизмов по описи: %s' % txt[:300])
        t.ck('ждёт приёмки' in txt, 'механизмы, отмеченные по описи полностью, не ждут приёмки')
