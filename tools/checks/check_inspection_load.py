# -*- coding: utf-8 -*-
"""«Табель» у «Всех осмотрщиков» — как лист «Сводка по дням» выгрузки xlsx; «День осмотрщика»; назначение осмотрщику.

Прежде — «Загрузка» раздела «Осмотрщики и назначения» (решение пользователя 29.10.2026), с 17.11.2026 —
центр Планирования. С 05.12.2026 сетка из Планирования снята («Сетку на главной вырезаем полностью»)
и живёт в «Люди → Все осмотрщики → Табель» («Надо сделать возможность навигации через табель»);
в тот же день — вид листа xlsx («табель оформить как в excel отчет, а не как была сетка на главной»).

Что ловит сценарий:
  * меню не в одну строку «Сегодня · Планирование · Люди · Кадастр · Журнал»; снова есть
    отдельная полоса режимов; у Планирования нет переключателя «К назначению · Назначено»;
  * в Планировании осталась сетка или переключатель «Сетка | Карта»; нет переключателя
    «По объектам | По осмотрщику»;
  * в «Табеле» не те осмотрщики (в штате в месяце), не все дни месяца, нет строки дня недели;
    отметка дня, число выездов или итоги не совпадают с данными выгрузки xlsx (tabelData);
    «Итого» под днём — не число отработавших; сегодняшний день не выделен; прошедшие дни
    отмечены как будущие;
  * месяц ‹ › не листается, «Текущий месяц» не возвращает; у «Табель xlsx» не тот месяц;
  * в легенде не все отметки;
  * клетка не открывает «День осмотрщика» справа: выезды дня, отчёты, «Маршрут дня»,
    «Назначить осмотрщику» (и у нерабочего дня — дня регионал не ставит, 14.12.2026);
  * «Маршрут дня» открывает не того осмотрщика или не тот день; «Назад» не возвращает выбранный день;
    месяц из адреса (tm) не открывается;
  * «Назначить осмотрщику» не открывает Планирование «По осмотрщику» с этим осмотрщиком (без дня), не подставляет
    осмотрщика в панель, в панели есть плановая дата; назначение ложится с днём и прибавляет выезд в «Табеле»;
  * прежний адрес «Загрузки» (s=people&t=load) не ведёт в «Табель»;
  * прокрутка страницы вбок на 1600, 1100, 760 (таблица листается внутри своей рамки);
  * ошибки консоли.
"""
from ip_plan import pick_row

NAME = 'табель: вид листа xlsx у «Всех осмотрщиков»'

TOUCHES = ('app/pages/inspections/*', 'app/kernel/inspections.js', 'app/kernel/overflowTip.js')

TRIPS = """async ([name, day]) => { const M = await import('./app/pages/inspections/model.js'); return M.tripsOfDay(M.summaries(), name, day).length; }"""
# Ожидаемый табель месяца — те же данные, что у выгрузки xlsx: осмотрщики в штате в месяце, отметки, выезды, итоги.
WANT = """async (ym) => { const M = await import('./app/pages/inspections/model.js'); const T = await import('./app/pages/inspections/tabel.js');
  const k = await import('./app/kernel/inspections.js');
  const per = T.monthPeriod(ym);
  const d = new Date(); const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const names = M.inspectorRows(M.summaries()).filter((x) => { const pr = k.profileOf(x.name);
    return (!x.fired || !pr.firedDate || pr.firedDate > per.from) && !(pr.startDate && pr.startDate > per.to); }).map((x) => x.name);
  const { days, data } = T.tabelData(M.summaries(), names, per, today);
  return { today, days, names, rows: data.map((p) => ({ name: p.name,
    marks: p.rows.map((x) => T.MARKS[x.m.key].code), trips: p.rows.map((x) => String(T.tripCell(x)[0] || '')),
    tots: T.TOTALS.map(([, g]) => g(p.t) ? String(g(p.t)).replace('.', ',') : '') })),
    worked: days.map((iso, i) => iso <= today ? String(data.filter((p) => T.MARKS[p.rows[i].m.key].work).length) : '') }; }"""
# Что на экране: по осмотрщику — отметки, выезды, итоги; строка «Итого».
SHOWN = """() => { const rows = [...document.querySelectorAll('.ip-tabel-tbl tbody tr.tb-mark')].map((tr) => ({
    name: tr.querySelector('.ip-ld-name').dataset.ipPerson,
    marks: [...tr.querySelectorAll('.tb-c')].map((c) => c.textContent.trim()),
    trips: [...tr.nextElementSibling.querySelectorAll('.tb-c')].map((c) => c.textContent.trim()),
    tots: [...tr.querySelectorAll('td.tb-tot')].map((c) => c.textContent.trim()) }));
  const tot = document.querySelector('.ip-tabel-tbl tr.tb-total');
  return { rows, worked: tot ? [...tot.querySelectorAll('.tb-c')].map((c) => c.textContent.trim()) : null,
    nums: [...document.querySelectorAll('.ip-tabel-tbl thead .tb-dnum th')].map((e) => e.textContent.trim()),
    wks: document.querySelectorAll('.ip-tabel-tbl thead .tb-dwk th').length,
    month: (document.querySelector('.ip-tabel-bar .ip-repmonth') || {}).textContent || '',
    ym: (document.querySelector('[data-ip-tabel-ym]') || { dataset: {} }).dataset.ipTabelYm || '' }; }"""
TABEL = '#/inspections?s=people&t=tabel'
MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь']


def no_hscroll(t, where):
    t.ck(t.page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'прокрутка вбок: ' + where)


def ru_date(day):
    y, m, d = day.split('-')
    return '%s.%s.%s' % (d, m, y)


def shift_ym(ym, k):
    y, m = map(int, ym.split('-'))
    m += k
    y += (m - 1) // 12
    m = (m - 1) % 12 + 1
    return '%d-%02d' % (y, m)


def same_tabel(t, ym, where):
    """Экран против данных выгрузки за месяц ym."""
    pg = t.page
    want = pg.evaluate(WANT, ym)
    got = pg.evaluate(SHOWN)
    y, m = ym.split('-')
    t.ck(got['month'] == '%s %s' % (MONTHS[int(m) - 1], y) and got['ym'] == ym, 'месяц табеля не %s (%s): %r / %r' % (ym, where, got['month'], got['ym']))
    t.ck(got['nums'] == [str(int(d[8:])) for d in want['days']] and got['wks'] == len(want['days']), 'дни месяца не те (%s): %s' % (where, got['nums'][:5]))
    t.ck([r['name'] for r in got['rows']] == want['names'], 'осмотрщики табеля не те (%s): %s / %s' % (where, [r['name'] for r in got['rows']], want['names']))
    bad = [(w['name'], k) for w, g in zip(want['rows'], got['rows']) for k in ('marks', 'trips', 'tots') if w[k] != g[k]]
    t.ck(not bad, 'табель не совпадает с выгрузкой (%s): %s' % (where, bad[:4]))
    if len(want['names']) > 1:
        t.ck(got['worked'] == want['worked'], '«Итого» под днями не число отработавших (%s): %s / %s' % (where, got['worked'][:8], want['worked'][:8]))
    return want


def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1600, 'height': 950})
    t.open('#/inspections?s=people', wait='.ip-page')
    menu = pg.eval_on_selector_all('.ip-sections [data-ip-section]', "els => els.map((e) => [e.dataset.ipSection, e.textContent.replace(/\\s*\\d+\\s*$/, '').trim()])")  # «Журнал» — с числом событий
    t.ck(menu == [['today', 'Сегодня'], ['assign', 'Планирование'], ['people', 'Люди'], ['cadastre', 'Кадастр'], ['history', 'Журнал']],
         'меню не «Сегодня · Планирование · Люди · Кадастр · Журнал»: %s' % menu)
    t.ck(pg.locator('[data-ip-team]').count() == 0, 'у «Людей» осталась полоса режимов')
    pg.click('.ip-slice [data-ip-mode="all"]')
    pg.click('[data-ip-section="assign"]')
    t.wait_for('.ip-qswitch')
    modes = pg.eval_on_selector_all('.ip-work .ip-qswitch [data-ip-team]', 'els => els.map((e) => e.dataset.ipTeam)')
    t.ck(modes == ['queue', 'assigned'], 'переключатель очереди в списке не тот: %s' % modes)
    t.ck(pg.locator('.ip-board, [data-ip-center]').count() == 0, 'в Планировании осталась сетка или «Сетка | Карта»')
    qm = pg.eval_on_selector_all('.ip-qmode [data-ip-qmode]', 'els => els.map((e) => e.textContent.trim())')
    t.ck(qm == ['По объектам', 'По осмотрщику'], 'переключатель порядка назначения не тот: %s' % qm)

    t.open(TABEL, wait='.ip-page')
    t.ck(t.wait_for('.ip-tabel .ip-tabel-tbl'), 'в «Табеле» нет таблицы табеля')
    t.ck(pg.locator('.ip-allview [data-ip-atab="tabel"][aria-pressed="true"]').count() == 1, '«Табель» не выбран в «Все осмотрщики»')
    ym = pg.evaluate("() => { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'); }")
    want = same_tabel(t, ym, 'текущий месяц')
    today = want['today']
    t.ck(pg.locator('.ip-tabel-tbl thead .tb-d.is-today').count() == 2, 'сегодняшний день не выделен в шапке')
    past_ahead = pg.evaluate("(d) => [...document.querySelectorAll('.ip-tabel-tbl .tb-c [data-ip-load]')].filter((b) => (b.dataset.ipLoad.split('|')[1] <= d) === b.parentElement.classList.contains('is-ahead')).length", today)
    t.ck(past_ahead == 0, 'прошедшие и будущие дни перепутаны: %d клеток' % past_ahead)
    legend = pg.eval_on_selector_all('.ip-tabel-legend .tb-lg[class*="m-"]', 'els => els.map((e) => e.textContent.trim())')
    t.ck(legend == ['Р', 'Д', 'К', 'ПТ', 'В', 'ОТ', 'ДО', 'Б', 'Др', '—'], 'в легенде не все отметки: %s' % legend)
    no_hscroll(t, 'табель 1600')

    # Месяц: вперёд, назад от текущего, «Текущий месяц».
    pg.click('[data-ip-tmonth="1"]')
    t.wait_until("(m) => (document.querySelector('[data-ip-tabel-ym]') || { dataset: {} }).dataset.ipTabelYm === m", shift_ym(ym, 1))
    same_tabel(t, shift_ym(ym, 1), 'следующий месяц')
    pg.click('[data-ip-tmonth="-1"]')
    pg.click('[data-ip-tmonth="-1"]')
    t.wait_until("(m) => (document.querySelector('[data-ip-tabel-ym]') || { dataset: {} }).dataset.ipTabelYm === m", shift_ym(ym, -1))
    same_tabel(t, shift_ym(ym, -1), 'прошлый месяц')
    pg.click('[data-ip-tmonth="0"]')
    t.ck(t.wait_until("(m) => (document.querySelector('[data-ip-tabel-ym]') || { dataset: {} }).dataset.ipTabelYm === m", ym)
         and pg.locator('[data-ip-tmonth="0"]').count() == 0, '«Текущий месяц» не вернул %s' % ym)

    # Нерабочий день — «Назначить осмотрщику» тоже есть: дня регионал не ставит (14.12.2026).
    off = pg.locator('.ip-tabel tr.tb-mark .tb-c.m-off [data-ip-load]')
    if off.count():
        off.first.click()
        t.ck(t.wait_for('.ip-detail-pane'), 'нерабочий день не открылся справа')
        t.ck(pg.locator('.ip-detail-pane [data-ip-load-assign]').count() == 1 and pg.locator('.ip-detail-pane [data-ip-load-route]').count() == 1,
             'у нерабочего дня нет «Назначить осмотрщику» или «Маршрут дня»')

    # Рабочий день впереди с назначенными — «День осмотрщика» справа.
    cell = pg.locator('.ip-tabel tr.tb-trips .tb-c.t-plan.is-ahead [data-ip-load]').first
    key = cell.get_attribute('data-ip-load')
    name, day = key.split('|')
    cell.click()
    t.ck(t.wait_until("(k) => document.querySelectorAll(`.tb-c.on [data-ip-load=\"${k}\"]`).length === 2", key), 'клетки дня не выбраны')
    t.ck(t.wait_until("(n) => (document.querySelector('.ip-detail-pane h2') || {}).textContent === n", name), 'справа не «День осмотрщика» %s' % name)
    n_trips = pg.evaluate(TRIPS, [name, day])
    t.ck(pg.locator('.ip-detail-pane .ip-dp-trip').count() == n_trips, 'выездов дня в панели не %d' % n_trips)
    heads = pg.eval_on_selector_all('.ip-detail-pane .ip-sec h3', 'els => els.map((e) => e.textContent.trim())')
    t.ck('Утренний отчёт' in heads and 'Вечерний отчёт' in heads, 'в «Дне осмотрщика» нет отчётов: %s' % heads)

    # Маршрут дня — тот осмотрщик и тот день.
    pg.click('.ip-detail-pane [data-ip-load-route]')
    t.ck(t.wait_until("(d) => (document.querySelector('[data-ip-route-set]') || {}).value === d", day), 'маршрут открыт не на день %s' % day)
    t.ck(name in pg.inner_text('.ip-card-head'), 'маршрут открыт не у %s' % name)
    # «Назад» — тот же день табеля выбран и открыт справа (день — в адресе).
    pg.go_back()
    t.ck(t.wait_until("(k) => document.querySelectorAll(`.tb-c.on [data-ip-load=\"${k}\"]`).length === 2", key)
         and t.wait_until("(n) => (document.querySelector('.ip-detail-pane h2') || {}).textContent === n", name),
         '«Назад» из маршрута не вернул выбранный день табеля')
    # Месяц — в адресе: ссылка открывает табель на нём.
    t.open(TABEL + '&tm=' + shift_ym(ym, 1), wait='.ip-tabel-tbl')
    t.ck(pg.evaluate("() => (document.querySelector('[data-ip-tabel-ym]') || { dataset: {} }).dataset.ipTabelYm") == shift_ym(ym, 1), 'месяц из адреса не открылся')

    # «Назначить осмотрщику» — Планирование «По осмотрщику» с этим осмотрщиком, без дня: день выезда выбирает
    # осмотрщик (14.12.2026), поэтому выездов дня в «Табеле» не прибавляется.
    t.open(TABEL, wait='.ip-tabel [data-ip-load]')
    trips_cell = '.ip-tabel tr.tb-trips [data-ip-load="%s"]' % key
    before_shown = pg.inner_text(trips_cell).strip()
    pg.click(trips_cell)
    t.ck('Назначить осмотрщику' in pg.inner_text('.ip-detail-pane [data-ip-load-assign="%s"]' % key), 'у кнопки прежняя подпись')
    pg.click('.ip-detail-pane [data-ip-load-assign="%s"]' % key)
    t.ck(t.wait_for('.ip-assign-who'), 'нет строки «Осмотрщик …» над очередью')
    who_line = pg.inner_text('.ip-assign-who')
    t.ck(name in who_line and ru_date(day) not in who_line, 'в строке не осмотрщик или остался день: %r' % who_line)
    t.ck(pg.locator('[data-ip-team="queue"][aria-selected="true"]').count() == 1, 'не открыт режим «К назначению»')
    t.ck(pg.locator('[data-ip-qmode="person"][aria-pressed="true"]').count() == 1, 'не открыт порядок «По осмотрщику»')
    if pg.locator('tr[data-ip-row]').count() == 0:
        pg.click('.ip-assign-who [data-ip-assign-fit]')
        t.wait_for('tr[data-ip-row]')
    pick_row(t, pg, pg.get_attribute('tr[data-ip-row]', 'data-ip-row'))
    t.wait_for('[data-ip-f-ok]')
    t.ck(pg.locator('.ip-pane [data-ip-f-date]').count() == 0, 'в панели осталась плановая дата')
    who = pg.eval_on_selector('[data-ip-f-person]', 'e => e.value') if pg.locator('[data-ip-f-person]').count() else ''
    t.ck(who == name, 'в панели не %s: %s' % (name, who))
    NO_DAY = "async ([n]) => { const k = await import('./app/kernel/inspections.js'); return k.allAssignments().filter((a) => a.person === n && !a.plannedAt && k.isLive(a)).length; }"
    before = pg.evaluate(NO_DAY, [name])
    pg.click('[data-ip-f-ok]')
    t.ck(t.wait_until(NO_DAY.replace('.length; }', '.length === %d; }' % (before + 1)), [name], 9000), 'назначение не легло осмотрщику без дня')
    t.open(TABEL, wait='.ip-tabel [data-ip-load]')
    t.ck(t.wait_until("([sel, n]) => { const b = document.querySelector(sel); return !!b && b.textContent.trim() === n; }",
                      [trips_cell, before_shown]), 'выездов дня в «Табеле» стало больше, хотя день не ставился')
    same_tabel(t, ym, 'после назначения')

    # Прежний адрес «Загрузки» — в «Табель».
    t.open('#/inspections?s=people&t=load', wait='.ip-page')
    t.ck(t.wait_for('.ip-tabel .ip-tabel-tbl') and pg.locator('[data-ip-section="people"][aria-selected="true"]').count() == 1,
         'прежний адрес «Загрузки» не открыл «Табель»')

    for w in (1100, 760):
        pg.set_viewport_size({'width': w, 'height': 900})
        pg.wait_for_timeout(200)
        no_hscroll(t, 'табель %d' % w)
