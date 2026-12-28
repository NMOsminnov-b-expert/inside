# -*- coding: utf-8 -*-
"""Строение описывается одинаково во всех типах объекта оценки.

Одна и та же литера-строение заводится в любом ОЦ, но карточка у каждого модуля
своя, и наборы полей разъезжались. Сверка 04.09.2026 нашла девять расхождений;
решения пользователя по ним:

  * права на строение — заводим везде (были в трёх типах из пяти);
  * износ конструктивных элементов — распространяем, с заметкой о том, что вид
    износа ещё обсуждается;
  * категория ОИ (сгруппированный справочник классов) — распространяем;
  * лоджии, балконы и террасы — нужны всем, включая производственное и участок;
  * «Тип строения» (дом · пристройка · гараж…) — распространяем; название
    освободилось после переименования buildType в «Расположение строения»;
  * внутренние стены и арендные площади по этажам — распространяем (05.09.2026):
    одно и то же гражданское здание описывалось полнее, если заведено в
    гражданском ОЦ, и беднее — если в квартирном или участке.

Намеренно оставлено расхождением: категория ОИ против назначения по техпаспорту
у ключа catClass — состав полей у нежилых типов другой по делу.

Отдельное правило про ЖИЛОЙ ДОМ (решение пользователя 05.09.2026): у него нет
ни «Категории ОИ» с классами капитальности, ни блока «Площади и стоимость
аренды по этажам» — и то и другое описывает нежилые здания. Правило действует во
всех пяти типах ОЦ; у гражданского и производственного строения оба элемента
остаются. Сценарий сторожит обе стороны сразу, иначе очередное «выравнивание»
карточек вернуло бы поля жилому дому.

Состояние (внутреннее / внешнее / итоговое) с 08.09.2026 наоборот — у ВСЕХ
строений: «правки по износу и состоянию надо распространить» (указание
пользователя). Раньше блок показывался только жилому дому, хотя состояние
описывает любое здание.
"""
import json

NAME = 'строение единообразно'

# Файлы, после правки которых сценарий обязателен (отбор в run.py --changed).
TOUCHES = (
    'app/modules/*/oi/building/*', 'app/modules/*/parts/struct/*',
    'app/modules/*/data/*', 'app/kernel/multiSelect.js',
    'app/kernel/cards.css', 'app/kernel/typeChange.js',
    'app/kernel/emptyOption.js',
)

ROUTES = {
    'квартира': '#/oc/apartment/oc-ap-1',
    'жилой дом': '#/oc/residential-house/oc-rh-1',
    'гражданское': '#/oc/civil/oc-cv-1',
    'производственное': '#/oc/production/oc-pr-1',
    'участок': '#/oc/land-plot/oc-lp-1',
}

# Что должно быть в карточке строения в ЛЮБОМ типе ОЦ.
MUST = [
    ('[data-bld-rights]', 'права на строение'),
    ('[data-bld-rights-other]', 'ручной ввод права «Иное»'),
    ('[data-oi-category]', 'категория ОИ'),
    ('[data-wear]', 'износ конструктивных элементов'),
    # Ищем сам блок пристроек, а не класс «.al»: тот был общим для списков
    # площадей и поэтажной развёртки, и проверка проходила за счёт развёртки —
    # даже если бы пристройки из карточки пропали. Развёртка с 14.09.2026 стала
    # обычной таблицей, и подмена вскрылась.
    ('[data-ax-add]', 'пристрои, балконы и лоджии'),
    ('[data-struct-field="wallsInt"]', 'внутренние стены'),
    ('[data-rent-add]', 'площади и стоимость аренды по этажам'),
]

# Что должно появляться у строения с производственным назначением — в любом ОЦ.
MUST_PROD = [
    ('#q-prod', 'блок доп. параметров производственного строения'),
    ('[data-prod-height]', 'высота по техпаспорту'),
    ('[data-prod-frame]', 'конструктив'),
    ('[data-prod-floors]', 'полы по несущей способности'),
    ('[data-prod-crane]', 'кран-балка'),
    ('[data-temp-field]', 'температурный режим'),
    ('[data-struct-strength]', 'усиленность конструкции'),
]

# Гражданское здание с 23.09.2026 опережает остальные типы ОЦ (решение
# пользователя: «реализуем внутри гражданского», распространение — потом):
# при создании заводится просто «Здание», вид литеры выбирают внутри карточки,
# класс ОИ считается по признакам в блоке «Класс капитальности». Пока
# остальные модули не догнали, у гражданского свои селекторы — ниже.
CIVIL_MUST = {'[data-oi-category]': '[data-cap-class]'}
CIVIL_PROD = {
    '[data-prod-frame]': '[data-cap-ms="frame"]',
    '[data-prod-floors]': '[data-cap-ms="floors"]',
    '[data-prod-crane]': '[data-cap-sign="crane"]',
}


# С 13.10.2026 литера нежилого здания — во всех типах ОЦ (дверь
# civil/card.js): «Здание» одно, вид и класс — внутри карточки. Прежняя
# ветка «только в гражданском» стала общей (запись графа
# civil-kategorii-liter-i-ts: «при распространении её убрать»).
def _civil(t):
    return True


LABELS = r"""() => [...document.querySelectorAll('.oi-stack .field > label')]
  .map((e) => e.textContent.replace(/\s+/g, ' ').replace('*', '').trim())"""


def _add(t, kind='Гражданское здание'):
    pg = t.page
    lit = None
    if _civil(t) and kind in ('Гражданское здание', 'Производственное строение'):
        lit = 'civil' if kind == 'Гражданское здание' else 'prod'
        kind = 'Здание'
    pg.locator('[data-dd-toggle]').first.click()
    t.wait_for('[data-add-oi]')
    item = pg.locator('[data-add-oi="%s"]' % kind)
    if not item.count():
        return False
    before = set(pg.eval_on_selector_all(
        'tr[data-open-oi]', 'els => els.map((e) => e.dataset.openOi)'))
    item.first.click()

    # С 11.09.2026 создание НЕ переходит в карточку (решение пользователя:
    # объекты заводят пачкой). Открываем новую строку сами — ищем её по
    # идентификатору, а не «последнюю»: строки группируются по участкам, и
    # новая встаёт не обязательно в конец.
    t.wait(400)
    new_ids = [x for x in pg.eval_on_selector_all(
        'tr[data-open-oi]', 'els => els.map((e) => e.dataset.openOi)') if x not in before]
    if not new_ids:
        return False
    pg.locator('tr[data-open-oi="%s"]' % new_ids[0]).first.click()

    # Ждём признак карточки ОИ, а не .card-idx: номера блоков есть и у карточки
    # объекта оценки, поэтому по ним ожидание проходит, не дождавшись перехода.
    ok = t.wait_for('.oi-stack') and t.wait_for('[data-status]')
    if ok and lit:
        pg.click('[data-lit-kind="%s"]' % lit)
        ok = t.wait_for('[data-lit-kind="%s"].on' % lit)
    return ok


def run(t):
    pg = t.page

    for oc, route in ROUTES.items():
        t.open(route, wait='[data-open-oi]')
        t.wait(300)
        if not t.ck(_add(t), 'в %s не заводится строение' % oc):
            continue

        for sel, what in MUST:
            if _civil(t):
                sel = CIVIL_MUST.get(sel, sel)
            t.ck(pg.locator(sel).count() > 0, 'в %s у строения нет: %s' % (oc, what))

        labels = pg.evaluate(LABELS)

        # Подписи одного и того же поля должны совпадать во всех типах ОЦ.
        t.ck('Расположение строения' in labels,
             'в %s поле расположения подписано иначе: %s' % (oc, labels[:6]))
        t.ck('Общая по правоустанавливающим документам, м²' in labels,
             'в %s площадь по ПУД подписана сокращением' % oc)

        # «Тип строения» — только у вспомогательной литеры, зато во всех ОЦ.
        t.ck('Тип строения' not in labels,
             'в %s «Тип строения» показан у основного строения' % oc)
        pg.select_option('[data-status]', 'Вспомогательное')
        t.wait_for('[data-structure-kind]')
        t.ck(pg.locator('[data-structure-kind]').count() == 1,
             'в %s у вспомогательного строения нет «Типа строения»' % oc)

        kinds = pg.eval_on_selector_all(
            '[data-structure-kind] option', 'els => els.map((e) => e.textContent.trim())')
        t.ck(len(kinds) >= 10, 'в %s перечень типов строения короткий: %s' % (oc, kinds))

    # --- производственное назначение открывает свой блок в любом ОЦ ---
    #
    # Производственное строение заводится в любом объекте оценки, а описать его
    # было нечем в трёх типах из пяти: блок доп. параметров жил только в
    # гражданском и производственном, а температурный режим с усиленностью —
    # вообще только в производственном (правка 05.09.2026, эталон — он же).
    for oc, route in ROUTES.items():
        t.open(route, wait='[data-open-oi]')
        t.wait(300)
        if not t.ck(_add(t, 'Производственное строение'),
                    'в %s не заводится производственное строение' % oc):
            continue
        for sel, what in MUST_PROD:
            if _civil(t):
                sel = CIVIL_PROD.get(sel, sel)
            t.ck(pg.locator(sel).count() > 0,
                 'в %s у производственного строения нет: %s' % (oc, what))

    # --- категория ОИ показывает классы своей группы ---
    #
    # Решение пользователя 05.09.2026: производственно-складские классы — у
    # производственного строения, остальные — у гражданского и прочих; «Прочие
    # постройки низкого качества» нужны и там и там. Раньше поле показывало оба
    # раздела сразу — восемь пунктов, где классы называются одинаково и
    # различаются только заголовком раздела.
    CAT_GROUPS = """() => {
      const s = document.querySelector('[data-oi-category]');
      if (!s) return null;
      return JSON.stringify({
        groups: [...s.querySelectorAll('optgroup')]
          .map((g) => [...g.children].map((o) => o.value.split('-')[0])[0]),
        other: [...s.children].some((n) => n.tagName === 'OPTION' && n.value === 'other'),
        firstEmpty: s.options[0] ? s.options[0].value === '' : false,
        value: s.value,
      });
    }"""

    WANT = {
        'Гражданское здание': ['admin'],
        'Производственное строение': ['prod'],
        'Прочее строение': ['admin'],
    }

    for oc, route in ROUTES.items():
        for kind, want in WANT.items():
            t.open(route, wait='[data-open-oi]')
            t.wait(300)
            if not t.ck(_add(t, kind), 'в %s не заводится «%s»' % (oc, kind)):
                continue

            if _civil(t):
                # Класс считает система: у нового здания признаки не заполнены,
                # у прочего строения класса нет — «прочие постройки».
                text = pg.inner_text('[data-cap-class]') if pg.locator('[data-cap-class]').count() else ''
                want_text = 'Прочие постройки' if kind == 'Прочее строение' else 'Не хватает'
                t.ck(want_text in text, 'в %s у «%s» класс ОИ: %r' % (oc, kind, text))
                continue
            got = pg.evaluate(CAT_GROUPS)
            if not t.ck(got, 'в %s у «%s» нет поля категории ОИ' % (oc, kind)):
                continue
            g = json.loads(got)

            t.ck(g['groups'] == want,
                 'в %s у «%s» в категории ОИ разделы %s, ожидались %s'
                 % (oc, kind, g['groups'], want))
            t.ck(g['other'],
                 'в %s у «%s» нет пункта «прочие постройки низкого качества»'
                 % (oc, kind))

            # Новая литера не должна получать класс, которого никто не выбирал
            # (решение пользователя 05.09.2026).
            t.ck(g['firstEmpty'],
                 'в %s у «%s» в категории ОИ нет пустого пункта' % (oc, kind))
            t.ck(g['value'] == '',
                 'в %s у новой литеры «%s» категория заполнена сама: %s'
                 % (oc, kind, g['value']))

    # --- смена назначения применяется и не теряет выбранную категорию ---
    #
    # Диалог подтверждения асинхронный, а поле возвращалось к прежнему значению
    # сразу же — обработчик применял старое значение, и назначение не менялось
    # вовсе (дефект найден 05.09.2026). Заодно проверяем, что выбранный ранее
    # производственный класс остаётся виден и после смены назначения.
    t.open(ROUTES['квартира'], wait='[data-open-oi]')
    t.wait(300)
    # С 13.10.2026 класс ОИ во всех типах ОЦ считает система по признакам
    # (поле только для чтения, проверка «класс капитальности») — выбирать его
    # руками больше негде; шаг идёт, только если ручной выбор где-то остался.
    if _add(t, 'Производственное строение') and pg.locator('select[data-oi-category]').count():
        pg.select_option('[data-oi-category]', 'prod-2')
        t.wait(200)
        # Назначение по тех паспорту — текстовое поле во всех типах ОЦ с
        # 11.09.2026 (карточка строения выровнена по эталонной, гражданской).
        # Раньше в квартире, доме и участке тут стоял справочник, и сценарий
        # выбирал значение через select_option.
        pg.fill('[data-catclass]', 'Гражданское здание')
        pg.dispatch_event('[data-catclass]', 'change')
        t.wait_for('[data-modal-ok]')
        pg.locator('[data-modal-ok]').first.click()
        t.wait_until("""() => !document.querySelector('#q-prod')""")

        t.ck(pg.eval_on_selector('[data-catclass]', 'e => e.value') == 'Гражданское здание',
             'смена назначения не применилась после подтверждения')
        t.ck(pg.eval_on_selector('[data-oi-category]', 'e => e.value') == 'prod-2',
             'выбранная категория потерялась при смене назначения')
        g = json.loads(pg.evaluate(CAT_GROUPS))
        t.ck('prod' in g['groups'],
             'раздел с выбранной категорией пропал из списка: %s' % g['groups'])

    # --- жилой дом: без класса капитальности и без аренды по этажам ---
    for oc, route in ROUTES.items():
        t.open(route, wait='[data-open-oi]')
        t.wait(300)
        if not t.ck(_add(t, 'Жилой дом'), 'в %s не заводится жилой дом' % oc):
            continue

        t.ck(pg.locator('[data-oi-category], [data-cap-class], #q-capclass').count() == 0,
             'в %s у жилого дома показан класс капитальности' % oc)
        t.ck('аренды по этажам' not in pg.locator('.oi-stack').inner_text(),
             'в %s у жилого дома показан блок аренды по этажам' % oc)
        t.ck(pg.locator('[data-rescat]').count() == 1,
             'в %s у жилого дома пропала категория жилого строения' % oc)

        # Убранный блок не должен оставлять дырку в нумерации: номер занимает
        # тот блок, который отрисовался (kernel/blockIndex.js).
        idxs = pg.eval_on_selector_all('.oi-stack .card-idx',
                                       'els => els.map((e) => e.textContent.trim())')
        t.ck(idxs == ['%02d' % (i + 1) for i in range(len(idxs))],
             'в %s номера блоков жилого дома идут с пропуском: %s' % (oc, idxs))

    # --- раскладка блока материалов и износа одинакова везде ---
    #
    # Замечание пользователя 05.09.2026 «износ съехал»: в квартире и жилом
    # здании раздел износа вместе с «Особенностями» был завёрнут в лишний
    # `.grid g-2`, и девять полей сжимались в половину ширины карточки, тогда
    # как в остальных модулях шли на всю. Сторожим числом: сетка износа должна
    # занимать почти всю ширину блока, и колонок в ней должно быть столько же,
    # сколько у соседей.
    # Конструктив и износ идут одной таблицей: строка — элемент, рядом его
    # материалы и износ (решение пользователя 05.09.2026 по заметке «все поля в
    # износе в формате материал — износ, построчно»). Сторожим состав таблицы, а
    # не прежнюю сетку: у неё была своя болезнь — износ сжимался в половину
    # ширины карточки, и в новом виде повториться она не может.
    TABLE = r"""() => {
      const t = document.querySelector('.oi-stack .struct-tbl');
      if (!t) return null;
      const rows = [...t.querySelectorAll('tbody tr')].map((tr) => ({
        el: tr.children[0].textContent.replace(/\s+/g, ' ').trim(),
        material: !!tr.children[1].querySelector('[data-struct-field], [data-heat-field]'),
        wear: !!tr.children[2].querySelector('[data-wear]'),
      }));
      const pad = t.closest('.card-pad');
      return {
        head: [...t.querySelectorAll('thead th')].map((th) => th.textContent.replace(/\s+/g, ' ').trim()),
        rows,
        note: !!t.querySelector('thead .dev-note'),
        share: t.getBoundingClientRect().width / pad.getBoundingClientRect().width,
      };
    }"""

    tables = {}
    for oc, route in ROUTES.items():
        t.open(route, wait='[data-open-oi]')
        t.wait(300)
        if not _add(t):
            continue

        got = pg.evaluate(TABLE)
        if not t.ck(got, 'в %s нет блока «Конструктив и износ»' % oc):
            continue
        tables[oc] = got

        t.ck(len(got['rows']) >= 11,
             'в %s в таблице конструктива %d строк' % (oc, len(got['rows'])))

        # Материал обязателен у ВСЕХ строк, включая отделку и утепление: с
        # 11.09.2026 у покрытий есть свои перечни (решение пользователя). До
        # этого на их месте стоял прочерк, и записать, чем помещение отделано,
        # было негде — сценарий сторожил как раз прочерк, теперь наоборот.
        COVERINGS = ('Отделка', 'Утепление')
        no_mat = [r['el'] for r in got['rows'] if not r['material']]
        t.ck(not no_mat, 'в %s есть строка без выбора материала: %s' % (oc, no_mat))

        for name in COVERINGS:
            row = next((r for r in got['rows'] if r['el'] == name), None)
            t.ck(row is not None, 'в %s нет строки «%s»' % (oc, name))

        # Износ обязателен у ВСЕХ строк, включая покрытия: ради него они и есть.
        t.ck(all(r['wear'] for r in got['rows']),
             'в %s есть строка без износа: %s'
             % (oc, [r['el'] for r in got['rows'] if not r['wear']]))
        t.ck(got['note'],
             'в %s у столбца износа нет заметки о том, что вид ещё обсуждается' % oc)
        t.ck(got['share'] > 0.95,
             'в %s таблица занимает %d%% ширины блока вместо всей'
             % (oc, round(got['share'] * 100)))

    # Состав строк одинаков во всех типах ОЦ — это та же карточка строения.
    sets = {oc: tuple(r['el'] for r in v['rows']) for oc, v in tables.items()}
    t.ck(len(set(sets.values())) <= 1, 'строки конструктива различаются: %s' % sets)

    # --- состояние: отдельный блок из трёх полей у ЛЮБОГО строения ---
    #
    # До 08.09.2026 блок висел на признаке «жилое», и состояния не было ни у
    # гражданского, ни у производственного здания — при том, что износ по
    # элементам у них уже был. Указание пользователя: «правки по износу и
    # состоянию надо распространить». Сценарий сторожит обе стороны: и что
    # блок есть у жилого дома, и что он есть у нежилых.
    for kind in ('Жилой дом', 'Гражданское здание'):
        for oc, route in ROUTES.items():
            t.open(route, wait='[data-open-oi]')
            t.wait(300)
            if not _add(t, kind):
                continue
            t.ck(pg.locator('[data-condition]').count() == 3,
                 'в %s у «%s» не три поля состояния: %d'
                 % (oc, kind, pg.locator('[data-condition]').count()))
            t.ck(pg.locator('#q-cond').count() == 1,
                 'в %s состояние у «%s» не отдельным блоком' % (oc, kind))

    check_block_styles(t)

# --- оформление блоков одинаково во всех модулях -------------------------
#
# Стили карточек живут в module.css КАЖДОГО модуля — styles/app.css в app.html
# не подключён вовсе. Поэтому правка оформления, сделанная в одном месте, до
# остальных не доходит: так и получилось со скруглением шапки блока (заливка
# цветной разметки была прямоугольной и срезала скруглённый угол).
def check_block_styles(t):
    pg = t.page

    STYLES = """() => {
      const out = [];
      document.querySelectorAll('.oi-stack .card').forEach((c) => {
        const cs = getComputedStyle(c);
        const h = c.querySelector('.card-head');
        const idx = c.querySelector('.card-idx');
        out.push({
          block: cs.borderRadius,
          stripe: cs.borderLeftWidth,
          head: h ? getComputedStyle(h).borderRadius : null,
          idx: idx ? getComputedStyle(idx).borderRadius : null,
        });
      });
      return out;
    }"""

    seen = {}
    for oc, route in ROUTES.items():
        t.open(route, wait='[data-open-oi]')
        t.wait(300)
        if not _add(t):
            continue

        rows = pg.evaluate(STYLES)
        t.ck(bool(rows), 'в %s не нашёл блоков карточки' % oc)

        for r in rows:
            t.ck(r['head'] and r['head'] != '0px',
                 'в %s заливка шапки блока не скруглена: %s' % (oc, r['head']))
            t.ck(r['stripe'] == '1px',
                 'в %s цветная полоса блока другой толщины: %s' % (oc, r['stripe']))
            t.ck(r['idx'] == '999px',
                 'в %s метка номера блока другого скругления: %s' % (oc, r['idx']))

        # Между модулями оформление должно совпадать до пикселя.
        key = (rows[0]['block'], rows[0]['head'], rows[0]['stripe'], rows[0]['idx'])
        seen.setdefault(key, []).append(oc)

    t.ck(len(seen) == 1,
         'оформление блоков различается между типами ОЦ: %s'
         % {str(k): v for k, v in seen.items()})
