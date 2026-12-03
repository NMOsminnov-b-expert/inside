# -*- coding: utf-8 -*-
"""«Сегодня» регионала — один экран утреннего обхода.

Решение пользователя 05.11.2026 на вопрос «Открытые вопросы разбора 12.10: «Сегодня»
регионала и слияние подразделов»: делать «Сегодня» — горящие, просроченные, отсутствия,
уведомления; слияние подразделов карточки осмотрщика — не делать.

Что ловит сценарий:
  * нет раздела «Сегодня» или он не открывается по адресу ?s=today;
  * объект со сроком сегодня без назначения не в «Горит срок»; строка не ведёт в очередь;
  * осмотрщик в отпуске сегодня не в «Отсутствуют сегодня» или без числа выездов; строка не ведёт к нему;
  * пустые блоки без пояснения; страница уезжает вбок на 760–1920;
  * «Сегодня» не разделами (26.11.2026: «Уходи от карточек! Нужны нормальные разделы!»): слева — четыре группы
    (требует действия, сроки, люди сегодня, уведомления) с разделами и числами, справа — список выбранного; пустой
    раздел открывается.
"""
NAME = 'сегодня регионала'

TOUCHES = ('app/pages/inspections/inspections.js', 'app/pages/inspections/inspections.css', 'app/shell/goto.js')

K = "await import('./app/kernel/inspections.js')"


def run(t):
    pg = t.page
    t.open('#/inspections?s=people', wait='.ip-person-main')
    st = pg.evaluate("""async () => { const K = %s; const M = await import('./app/pages/inspections/model.js'); const R = await import('./app/kernel/registry.js');
      const d = new Date(); const iso = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const t = R.getType('civil'); const s = t.records.queryRecords({ filter: { status: ['Удостоверен по документам'] }, offset: 0, limit: 300 }).rows
        .find((x) => !K.assignmentsOf('civil', x.id, { live: false }).length);
      K.setDeadline(['civil|' + s.id], iso);
      const other = t.records.queryRecords({ filter: { status: ['Удостоверен по документам'] }, offset: 0, limit: 300 }).rows
        .find((x) => x.id !== s.id && !K.assignmentsOf('civil', x.id, { live: false }).length);
      K.assign({ typeId: 'civil', ocId: other.id, person: 'Айдай', plannedAt: iso });
      K.addAbsence('Айдай', { kind: K.absenceKinds()[0].key, from: iso, to: iso });
      return { key: 'civil|' + s.id, title: s.title }; }""" % K)
    t.open('#/inspections?s=today', wait='.ip-today')
    # Четыре группы разделов слева (ответ пользователя 26.11.2026: наверху — все четыре).
    groups = pg.eval_on_selector_all('.ip-today-g', 'els => els.map((e) => e.firstChild.textContent.trim())')
    t.ck(groups == ['Требует действия', 'Сроки', 'Люди сегодня', 'Уведомления'], 'группы «Сегодня» не те: %s' % groups)
    pg.click('.ip-slice [data-ip-mode="all"]')
    t.wait_for('[data-ip-today-sec="hot"]')
    # Меню зонами (03.12.2026 «есть проблемки с разделением на зоны даже в меню»): каждая группа — зона со своими
    # разделами; «Горит срок» — в зоне «Сроки».
    zones = pg.evaluate("() => [...document.querySelectorAll('.ip-today-zone')].map((z) => [z.querySelector('.ip-today-g').firstChild.textContent.trim(), z.querySelectorAll('[data-ip-today-sec]').length])")
    t.ck(len(zones) == 4 and all(n > 0 for _, n in zones) and pg.locator('.ip-today-zone', has=pg.locator('[data-ip-today-sec="hot"]')).locator('.ip-today-g', has_text='Сроки').count() == 1,
         'меню «Сегодня» не зонами по группам: %s' % zones)

    # «Обзор дня» (ответ пользователя 03.12.2026 «Сегодня выглядит сейчас очень слабо» — вариант «Обзор дня»): открыт по
    # умолчанию, отмечен один пункт слева; четыре плитки групп; первый запрос ЦОД — формой; выезжающие — с У и В.
    t.ck(t.wait_for('.ip-tov'), '«Сегодня» открылся не «Обзором дня»')
    t.ck(pg.locator('.ip-today-secs .ip-person.on').count() == 1 and pg.locator('.ip-today-secs .ip-person.on [data-ip-today-sec=""]').count() == 1,
         'слева отмечен не один «Обзор дня»')
    tiles = pg.eval_on_selector_all('.ip-tov-tile h3 span', 'els => els.map((e) => e.textContent.trim())')
    t.ck(tiles == ['Требует действия', 'Сроки', 'Люди сегодня', 'Уведомления'], 'плитки обзора не те: %s' % tiles)
    if pg.locator('.ip-tov-tile [data-ip-today-sec="dq"]').count():
        t.ck(pg.locator('.ip-tov [data-ip-dq-ok]').count() == 1, 'в обзоре первый запрос ЦОД не раскрыт формой')
    t.ck(pg.locator('.ip-tov-people .ip-tov-p').count() > 0 and pg.locator('.ip-tov-people .ip-fx').count() >= 2,
         'в обзоре нет выезжающих с отметками У и В')
    t.ck(pg.locator('.ip-tov-p.is-away', has_text='переназначить').count() >= 1, 'в обзоре нет отсутствующего с выездом')
    # По высоте экрана (03.12.2026 «приходится прокручивать… а тут и вовсе разрез»): тело обзора не прокручивается,
    # плитки целиком в нём; прокрутка — только внутри колонок.
    pg.set_viewport_size({'width': 1600, 'height': 900})
    fit = pg.evaluate("""() => { const b = document.querySelector('.ip-tov .ip-card-body'), r = b.getBoundingClientRect();
      const tl = [...document.querySelectorAll('.ip-tov-tile')].every((x) => { const q = x.getBoundingClientRect(); return q.top >= r.top && q.bottom <= r.bottom; });
      return { over: b.scrollHeight - b.clientHeight, tl }; }""")
    t.ck(fit['over'] <= 1 and fit['tl'], '«Обзор дня» не по высоте экрана: %s' % fit)
    pg.click('.ip-tov-tile [data-ip-today-sec="hot"]')
    t.ck(t.wait_until("() => !document.querySelector('.ip-tov') && document.querySelector('.ip-today-secs [data-ip-today-sec=\"hot\"][aria-current=\"true\"]')"),
         'раздел в плитке обзора не открыл раздел')
    pg.click('.ip-today-secs [data-ip-today-sec=""]')
    t.ck(t.wait_for('.ip-tov'), '«Обзор дня» слева не вернул обзор')
    pg.click('[data-ip-today-sec="hot"]')
    hot = pg.locator('[data-ip-today-q="%s"]' % st['key'])
    t.ck(t.wait_until("(k) => !!document.querySelector('[data-ip-today-q=\"' + k + '\"]')", st['key']), 'объект со сроком сегодня не в «Горит срок»')
    # «Выезжают» — с отметками отчётов У и В, как в обзоре.
    pg.click('.ip-today-secs [data-ip-today-sec="trips"]')
    t.ck(t.wait_until("() => document.querySelectorAll('[data-ip-today-day] .ip-fx').length >= 2"), 'в «Выезжают» нет отметок У и В')
    t.ck(pg.locator('.ip-today-q [data-ip-q]').count() == 1 and pg.locator('[data-ip-today-f="rep"]').count() == 1, 'у списка «Выезжают» нет поиска и фильтра по отчёту')
    pg.click('[data-ip-today-sec="away"]')
    away = pg.locator('[data-ip-today-p="Айдай"]', has_text='переназначить')
    t.ck(t.wait_until("() => [...document.querySelectorAll('[data-ip-today-p]')].some((x) => x.textContent.includes('переназначить'))"),
         'осмотрщик в отсутствии с выездом сегодня не в «Отсутствуют»')
    t.ck(away.count() >= 1, 'у отсутствующего нет числа выездов')
    t.ck(pg.locator('.ip-today .ip-card-body li, .ip-today .ip-card-body .ip-hint').count() > 0, 'раздел «Сегодня» пуст без пояснения')
    pg.click('[data-ip-today-sec="hot"]')
    t.wait_until("(k) => !!document.querySelector('[data-ip-today-q=\"' + k + '\"]')", st['key'])
    for w in (1920, 1280, 900, 760):
        pg.set_viewport_size({'width': w, 'height': 900})
        t.ck(pg.evaluate("() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth"), '%d: «Сегодня» уезжает вбок' % w)
    pg.set_viewport_size({'width': 1600, 'height': 900})
    if hot.count():
        hot.click()
        t.ck(t.wait_until("() => /s=assign/.test(location.hash) && /t=queue/.test(location.hash)"), 'строка «Горит срок» не ведёт в очередь: %s' % pg.evaluate('location.hash'))
    t.open('#/inspections?s=today', wait='.ip-today')
    pg.click('.ip-slice [data-ip-mode="all"]')
    pg.click('[data-ip-today-sec="away"]')
    t.wait_until("() => !!document.querySelector('[data-ip-today-p]')")
    if t.ck(pg.locator('[data-ip-today-p="Айдай"]').count(), 'нет строки осмотрщика'):
        pg.locator('[data-ip-today-p="Айдай"]').first.click()
        t.ck(t.wait_until("() => /s=people/.test(location.hash) && /p=%D0%90/.test(location.hash)"), 'строка осмотрщика не ведёт к нему: %s' % pg.evaluate('location.hash'))

    # Сводка разрезами, затем список (26.11.2026: «не утопить в данных, а показать сводку… тогда уже детализацию»).
    t.open('#/inspections?s=today', wait='[data-ip-today-sec]')
    big = pg.evaluate("() => [...document.querySelectorAll('.ip-today-secs [data-ip-today-sec]')].filter((b) => b.dataset.ipTodaySec).map((b) => [b.dataset.ipTodaySec, +b.querySelector('b').textContent]).find((x) => x[1] > 8 && !['trips', 'away'].includes(x[0]))")
    if t.ck(big, 'в демо нет раздела «Сегодня» больше 8 записей — сводку нечем проверить'):
        pg.click('[data-ip-today-sec="%s"]' % big[0])
        t.ck(t.wait_until("() => document.querySelectorAll('.ip-tslice').length >= 2 && !document.querySelector('.ip-today-detail')"),
             'большой раздел «Сегодня» открылся списком, а не сводкой')
        pg.locator('[data-ip-today-slice]').first.click()
        n = int(pg.locator('[data-ip-today-slice]').first.locator('b').inner_text())
        t.wait_for('.ip-today-detail .ip-today-list > li')
        t.ck(pg.locator('.ip-today-detail .ip-today-list > li').count() == n,
             'строка сводки не открыла список своих записей (%d): %s' % (n, pg.evaluate("() => [document.querySelectorAll('.ip-today-detail .ip-today-list > li').length, (document.querySelector('.ip-today-dh') || {}).textContent]")))
        # Фильтры сочетаются (03.12.2026 «везде добавь возможность фильтрации. Есть список — нужен поиск и фильтрация»):
        # к строке сводки — второй признак выпадающим списком; в списке — записи под оба, число в шапке списка — их.
        rows = "() => document.querySelectorAll('.ip-today-detail .ip-today-list > li').length"
        # Выпадающий список ядро заменяет кнопкой с классами селекта — отмеченный фильтр это .ip-filter.on.
        dim1 = pg.locator('[data-ip-today-slice]').first.get_attribute('data-ip-today-slice').split('|')[0]
        dim2 = pg.evaluate("(d1) => { const s = [...document.querySelectorAll('[data-ip-today-f]')].find((x) => x.dataset.ipTodayF !== d1 && x.options.length > 1); return s ? s.dataset.ipTodayF : null; }", dim1)
        if t.ck(dim2, 'у большого раздела нет второго фильтра'):
            pg.select_option('[data-ip-today-f="%s"]' % dim2, index=1)
            t.wait_until("() => document.querySelectorAll('.ip-today-q .ip-filter.on').length === 2")
            both = pg.evaluate(r"() => [document.querySelectorAll('.ip-today-detail .ip-today-list > li').length, document.querySelector('.ip-today-dh').textContent.replace(/\s+/g, ' ')]")
            m = __import__('re').search(r'· (\d+)', both[1])
            t.ck(m and int(m.group(1)) == both[0] and both[0] <= n and both[1].count(':') == 2, 'два фильтра не сочетаются: %s' % both)
            pg.click('.ip-today-dh [data-ip-today-slice=""]')
            t.wait_until("() => !document.querySelector('.ip-today-detail')")
            want = int(pg.evaluate("(d) => document.querySelector('[data-ip-today-f=\"' + d + '\"]').options[1].textContent.split('· ').pop()", dim2))
            pg.select_option('[data-ip-today-f="%s"]' % dim2, index=1)
            t.ck(t.wait_until("(k) => document.querySelectorAll('.ip-today-detail .ip-today-list > li').length === +k", str(want)), 'фильтр выпадающим списком не отобрал записи: %s из %s' % (pg.evaluate(rows), want))
        pg.click('.ip-today-dh [data-ip-today-slice=""]')
        t.ck(t.wait_until("() => !document.querySelector('.ip-today-detail')"), '«Снять отбор» не вернул сводку')
