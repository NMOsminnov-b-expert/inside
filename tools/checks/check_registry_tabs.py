# -*- coding: utf-8 -*-
"""Главная: три реестра — «Недвижимое», «Транспорт», «Оборудование» — и доработка реестра (01.10.2026).

С 23.11.2026 вместо вкладок «Недвижимое / Движимое» — три пункта меню, как в рабочей системе (пользователь: «макет вот
в такой формат приведи… Проще будет на демонстрациях»; запись графа maket-v-format-rabochey-sistemy-…). Ловит ещё:
  * пункт меню не открывает свой реестр или не подсвечен; заголовок и число объектов не того реестра; старая ссылка
    ?tab=movable не ведёт на «Транспорт»; в крошках не название реестра; в карточке ТС подсвечен не «Транспорт».

Что ловит сценарий (обход главной и канва 01.10.2026, задача графа
glavnaya-vkladki-nedvizhimoe-dvizhimoe):

  * ТС и механизмы не фильтровались поиском (их модули искали в
    несуществующем filter.search), не проверяли «мои», признаки и давность —
    попадали во все срезы и завышали счётчики;
  * превью ТС и механизмов падало с ошибкой (rec.oi у них нет);
  * демо-объём 20 000 давал около 13 300 — доля движимого пропадала;
  * «Выбрать все» брал первые 200 строк, а не всю выборку;
  * фильтр «Область» не попадал в адрес;
  * при переносе в новую раскладку не потерялись столбцы: у каждой вкладки
    свой состав, включение столбца в одной не трогает другую;
  * роль и демо-объём — в меню пользователя, а не строкой на главной;
  * на 1280 и 1024 строки заголовка и видов не вылезают за край.
"""
NAME = 'главная: три реестра и реестр'

TOUCHES = (
    'app/pages/ocMenu/*', 'app/kernel/registryRows.js', 'app/kernel/columns.js',
    'app/shell/*', 'app/kernel/boot.js', 'app/kernel/session.js',
    'app/modules/vehicle/records.js', 'app/modules/mechanisms/records.js',
)

HEADS = "() => [...document.querySelectorAll('.reg-th')].map((e) => e.innerText.trim()).filter(Boolean)"


def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1440, 'height': 900})
    # С 13.10.2026 демо-объём по умолчанию — 1000 (решение пользователя); счёт
    # вкладок ниже — по сиду, поэтому сид включается явно.
    t.open('', wait='.reg-tr')
    t.set_bulk(0)
    # Демо-записи движимого — генераторами (ТС; механизмы — из демо-описей, 04.12.2026), их число не зашито:
    # ждём столько, сколько было до проверки, плюс заведённая.
    before = pg.evaluate("async () => { const Q = await import('./app/pages/ocMenu/query.js'); return ['estate', 'vehicle', 'mech'].map((k) => Q.totalObjects(k)); }")

    # --- заводим по одной записи ТС и механизмов ----------------------------------
    for kind in ('vehicle', 'mechanisms'):
        t.open('', wait='.reg-tr')
        pg.click('.reg-create [data-dd-toggle]')
        pg.click('.reg-create [data-create="%s"]' % kind)
        t.wait_until("() => location.hash.includes('/create')")
        if kind == 'vehicle':
            pg.select_option('[data-ts-cat]', 'Грузовое')
            t.wait_for('[data-ts-base]:not([disabled])')
            pg.select_option('[data-ts-base]', 'Седельное ТС')

    # --- вкладки ---------------------------------------------------------------------
    # Переход на главную перезагружает страницу, а объём не сохраняется между
    # перезагрузками — сид включается снова.
    t.open('', wait='.reg-tr')
    t.set_bulk(0)
    total = lambda: int(pg.locator('.reg-total b').inner_text().replace(' ', '').replace(' ', ''))
    want = pg.evaluate("async () => { const Q = await import('./app/pages/ocMenu/query.js'); return ['estate', 'vehicle', 'mech'].map((k) => Q.totalObjects(k)); }")
    t.ck(want[1:] == [before[1] + 1, before[2] + 1], 'в реестрах транспорта и оборудования не на одну запись больше: было %s, стало %s' % (before, want))
    t.ck(pg.locator('.reg-h1').inner_text().strip() == 'Недвижимое' and total() == want[0], 'заголовок или число не «Недвижимое %d»: %s %s' % (want[0], pg.locator('.reg-h1').inner_text(), total()))
    t.ck(pg.locator('.nav-item.active').get_attribute('data-nav') == 'oc-estate', 'в меню подсвечено не «Недвижимое»')
    t.ck('Недвижимое' in pg.inner_text('#crumbs'), 'в крошках нет «Недвижимое»')
    t.ck(pg.locator('.reg-tab').count() == 0, 'остались вкладки «Недвижимое / Движимое»')
    estate_heads = pg.evaluate(HEADS)
    t.ck(estate_heads[:5] == ['КОД ЕНИ', 'АДРЕС', 'ТИП ОЦ', 'СТАТУС', 'УЧРЕЖДЕНИЕ'], 'столбцы недвижимого не как в рабочей системе: %s' % estate_heads)
    t.ck(pg.locator('.reg-tr .reg-ti').count() > 0, 'в строке нет значка вида ОЦ')
    t.ck('Признаки' in pg.text_content('.reg-legend') and 'Виды ОЦ' in pg.text_content('.reg-legend'), 'нет легенды «Признаки / Виды ОЦ»')
    t.ck(pg.locator('.reg-tr .reg-obj-s').count() > 0, 'у объекта нет второй строки (тип · учреждение)')

    pg.click('[data-nav="oc-vehicle"]')
    t.wait_until("() => location.hash.includes('tab=vehicle')")
    t.ck(t.wait_until("() => document.querySelectorAll('.reg-tr').length === 5"), 'в «Транспорте» не пять записей (4 демо ТС + заведённая)')
    t.ck(pg.locator('.reg-h1').inner_text().strip() == 'Транспорт' and total() == 5, 'заголовок или число не «Транспорт 5»')
    t.ck(pg.locator('.nav-item.active').get_attribute('data-nav') == 'oc-vehicle', 'в меню подсвечен не «Транспорт»')
    mov_heads = pg.evaluate(HEADS)
    t.ck('КОД ЕНИ' not in mov_heads and 'ПОЗИЦИЙ' in mov_heads and 'РЕГ. / ИНВ. №' in mov_heads,
         'столбцы движимого не те: %s' % mov_heads)
    views = pg.eval_on_selector_all('[data-slice]', 'els => els.map((e) => e.dataset.slice)')
    t.ck('defects' not in views and 'ml' not in views, 'у движимого остались срезы ТП и ML: %s' % views)

    # Поиск фильтрует движимое (раньше ТС и механизмы были видны при любом запросе).
    pg.fill('[data-locator]', 'тягач')
    t.wait_until("() => document.querySelectorAll('.reg-tr').length === 1")
    pg.fill('[data-locator]', 'нет-такого-объекта')
    t.wait_until("() => !document.querySelector('.reg-tr') && !!document.querySelector('.reg-empty')")
    t.ck('ничего не найдено' in pg.locator('.reg-empty').inner_text(), 'пустой отбор без пояснения')
    pg.locator('[data-chip-remove^="q|"]').first.click()
    t.wait_until("() => document.querySelectorAll('.reg-tr').length === 5")

    # Превью движимого открывается без ошибки, состав — от модуля.
    before = len(t.console)
    pg.locator('.reg-tr').first.click(modifiers=['Control'])
    t.wait_for('.reg-peek')
    t.ck(len(t.console) == before, 'превью движимого дало ошибку в консоли')
    secs = pg.locator('.reg-peek-sec').all_inner_texts()
    t.ck(not any('Состав ОИ' in x for x in secs), 'в превью движимого «Состав ОИ»: %s' % secs)
    pg.keyboard.press('Escape')

    # Столбцы у вкладок свои: включили «Учреждение» у движимого — у недвижимого
    # состав прежний.
    pg.click('.reg-more [data-dd-toggle]')
    t.wait_for('.reg-more.open')
    pg.locator('[data-column="institution"]').check()
    t.wait_until("() => [...document.querySelectorAll('.reg-th')].some((e) => e.innerText.trim() === 'УЧРЕЖДЕНИЕ')")
    t.ck(pg.locator('.reg-more.open').count() == 1, 'меню «⋯» закрылось после включения столбца')
    pg.locator('.reg-h1').click()
    # Оборудование — свой реестр, столбцы движимого.
    pg.click('[data-nav="oc-mech"]')
    t.wait_until("() => location.hash.includes('tab=mech')")
    t.ck(t.wait_until("() => document.querySelectorAll('.reg-tr').length === %d" % want[2]), 'в «Оборудовании» не %d записей (демо + заведённая)' % want[2])
    t.ck(pg.locator('.reg-h1').inner_text().strip() == 'Оборудование', 'заголовок не «Оборудование»')
    pg.click('[data-nav="oc-estate"]')
    t.wait_until("() => !location.hash.includes('tab=') && document.querySelector('.reg-h1').textContent.trim() === 'Недвижимое'")
    t.ck(pg.evaluate(HEADS) == estate_heads, 'включение столбца у движимого изменило столбцы недвижимого: %s → %s' % (estate_heads, pg.evaluate(HEADS)))
    # Старая ссылка ?tab=movable — «Транспорт»; карточка ТС подсвечивает «Транспорт».
    t.open('#/?tab=movable', wait='.reg-tr')
    t.ck(t.wait_until("() => document.querySelector('.reg-h1').textContent.trim() === 'Транспорт'"), 'ссылка ?tab=movable не ведёт на «Транспорт»')
    vid = pg.evaluate("async () => (await import('./app/kernel/registry.js')).getType('vehicle').records.queryRecords({ filter: {}, offset: 0, limit: 1 }).rows[0].id")
    t.open('#/oc/vehicle/' + vid, wait='[data-oc-head]')
    t.ck(pg.locator('.nav-item.active').get_attribute('data-nav') == 'oc-vehicle' and 'Транспорт' in pg.inner_text('#crumbs'), 'в карточке ТС не подсвечен «Транспорт» или нет его в крошках')
    t.open('', wait='.reg-tr')
    t.set_bulk(0)

    # --- срезы, фильтры, чипы ---------------------------------------------------------------
    # Срезы — во всплывающем окне «Срезы», четыре группы.
    t.ck(not pg.locator('.reg-slices-menu').is_visible(), 'окно срезов открыто без нажатия')
    pg.click('.reg-slices-btn')
    pg.wait_for_selector('.reg-slices-menu', state='visible')
    groups = pg.locator('.reg-sl-g h4').all_text_contents()
    t.ck(groups == ['Моя работа', 'Требуют внимания', 'Не назначены ответственные', 'Распознавание ML'], 'группы срезов не те: %s' % groups)
    n_notes = int(pg.locator('[data-slice="notes"] b').inner_text().replace(' ', '').replace(' ', ''))
    pg.click('[data-slice="notes"]')
    t.wait_until("() => !!document.querySelector('.reg-chip-f')")
    t.ck(pg.locator('.reg-tr').count() == n_notes, 'срез «Заметки» показал не столько, сколько обещал счётчик: %d / %d' % (pg.locator('.reg-tr').count(), n_notes))
    t.ck(pg.locator('.reg-chip-f').count() == 1, 'нет чипа среза')
    pg.click('.reg-chips-reset')
    t.wait_until("() => !document.querySelector('.reg-chip-f')")
    pg.click('.reg-slices-btn')
    pg.wait_for_selector('.reg-slices-menu', state='visible')
    n_ni = int(pg.locator('[data-slice="no-insp"] b').inner_text().replace(' ', '').replace(' ', ''))
    pg.click('[data-slice="no-insp"]')
    t.wait_until("() => !!document.querySelector('.reg-chip-f')")
    t.ck(total() == n_ni, 'срез «Не назначен осмотрщик»: число %s, счётчик %s' % (total(), n_ni))
    pg.click('.reg-chips-reset')
    t.wait_until("() => !document.querySelector('.reg-chip-f')")

    # Фильтры — панель слева, открыта; сворачивается в полосу с числом фильтров.
    t.ck(t.wait_until("() => !document.querySelector('[data-facets-wrap]').classList.contains('closed')"), 'панель фильтров закрыта по умолчанию')
    pg.click('[data-facet-toggle="region"]')
    pg.locator('[data-facet="region"]').first.check()
    t.wait_until("() => location.hash.includes('region=')")
    t.ck(pg.locator('.reg-chip-f').count() == 1 and 'Область' in pg.locator('.reg-chip-f').inner_text(), 'нет чипа области')
    pg.click('[data-facets-toggle]')
    t.ck(t.wait_until("() => document.querySelector('[data-facets-wrap]').classList.contains('closed')"), 'полоса «Фильтры» не свернула панель')
    t.ck(pg.locator('[data-rail-n]').is_visible() and pg.locator('[data-rail-n]').inner_text().strip() == '1', 'на свёрнутой полосе нет числа фильтров')
    pg.click('[data-facets-toggle]')
    t.wait_until("() => !document.querySelector('[data-facets-wrap]').classList.contains('closed')")
    pg.click('[data-facets-reset]')
    t.wait_until("() => !location.hash.includes('region=')")

    # --- плотность и «выбрать все» ---------------------------------------------------------
    pg.click('.reg-more [data-dd-toggle]')
    pg.click('[data-density="compact"]')
    t.wait_until("() => Math.round(document.querySelector('.reg-tr').getBoundingClientRect().height) === 36")
    pg.click('[data-density="normal"]')
    t.wait_until("() => Math.round(document.querySelector('.reg-tr').getBoundingClientRect().height) === 48")
    pg.click('[data-density="compact"]')
    pg.locator('.reg-h1').click()

    pg.locator('[data-select]').nth(1).check()
    t.wait_for('.reg-bulkbar')
    pg.click('[data-select-all]')
    t.wait_until("() => document.querySelector('.reg-bulkbar b').textContent.includes('16')")
    t.ck(pg.locator('[data-select-page]').is_checked(), 'флажок шапки не отмечен при выбранной выборке')
    pg.click('[data-bulk="clear"]')
    t.wait_until("() => !document.querySelector('.reg-bulkbar')")

    # --- меню пользователя: роль и демо-объём ------------------------------------------------
    t.ck(pg.locator('#content [data-role], #content [data-bulk-count]').count() == 0, 'роль или демо-объём остались на главной')
    t.set_role('insp')
    t.wait_until("() => !document.querySelector('[data-slice=\"my-appr\"]')")
    t.ck('осмотрщик' in pg.locator('.view-as-chip').inner_text(), 'роль не видна в шапке')
    t.set_role('any')
    t.set_bulk(20000)
    est = total()
    t.ck(est == 20018, 'демо-объём 20 000 дал не 20 018 недвижимых: %s' % est)
    t.set_bulk(0)

    # --- узкие ширины -------------------------------------------------------------------------
    for w, h in ((1280, 800), (1024, 768)):
        pg.set_viewport_size({'width': w, 'height': h})
        t.wait(300)
        over = pg.evaluate("""() => [document.documentElement.scrollWidth > innerWidth,
          ...[...document.querySelectorAll('.reg-head, .reg-bar')].map((e) => e.scrollWidth > e.clientWidth + 1)]""")
        t.ck(not any(over), 'на ширине %d что-то вылезает за край: %s' % (w, over))
    pg.set_viewport_size({'width': 1440, 'height': 900})

    # Уже 1200 панель фильтров открывается свёрнутой (на 1024 открытая отнимала у таблицы половину ширины); на широком
    # экране после перезагрузки — снова открыта: выбор на узком экране сохранённую настройку не трогает.
    closed = "() => document.querySelector('[data-facets-wrap]').classList.contains('closed')"
    pg.set_viewport_size({'width': 1024, 'height': 768})
    pg.reload()
    t.wait_for('.reg-tr')
    t.ck(t.wait_until(closed), 'на 1024 панель фильтров открыта сразу')
    pg.click('[data-facets-toggle]')
    t.ck(t.wait_until("() => !(%s)()" % closed), 'на 1024 полоса «Фильтры» не развернула панель')
    pg.click('[data-facets-toggle]')
    pg.set_viewport_size({'width': 1440, 'height': 900})
    pg.reload()
    t.wait_for('.reg-tr')
    t.ck(t.wait_until("() => !(%s)()" % closed), 'после узкого экрана панель на широком закрыта')
