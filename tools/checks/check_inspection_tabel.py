# -*- coding: utf-8 -*-
"""Табель осмотрщиков: выгрузка xlsx на один лист (tabel.js).

Запись графа tabel-osmotrschikov-vygruzka-xlsx-na-odin-list-setka-osmotrschik-dni-i:
табель на всех — из «Итогов» за выбранный период; на одного — из вкладки
«Выезды» карточки осмотрщика за показанный там месяц («Вкладка выезды и есть
тот табель»).

Что ловит сценарий:
  * выгрузка не одним листом или без заголовка с именем осмотрщика;
  * в сетке не все дни периода (месяца календаря);
  * «Осмотрено объектов» в табеле расходится с завершёнными назначениями
    осмотрщика за прошедшие дни месяца;
  * в деталях («Выезды по дням») не по строке на каждый день;
  * отпуск без сохранения зарплаты не отмечен «ДО» и не посчитан отдельно от
    оплачиваемого (пользователь 04.12.2026: «Отпуск может быть оплачиваемый, а
    может и нет»);
  * «Переезд» остался среди видов работы вне выездов («Переезд из опций убираем»);
  * в пояснении нет строки «Выгружены данные в период с … по …»;
  * табель на всех — не все осмотрщики из «Итогов», нет строки «Итого»;
  * в консоли ошибки.
"""
import calendar
import os
import tempfile

NAME = 'табель осмотрщиков'

TOUCHES = ('app/pages/inspections/*', 'app/kernel/inspections.js', 'app/kernel/xlsx.js')

KEEP = os.environ.get('TABEL_KEEP')   # папка: оставить выгрузки для просмотра


def save(dl, name):
    out = os.path.join(KEEP or tempfile.gettempdir(), name)
    dl.value.save_as(out)
    return out


def find(ws, text, col=None):
    """Первая ячейка с этим текстом: (строка, столбец)."""
    for row in ws.iter_rows():
        for c in row:
            if c.value == text and (col is None or c.column == col):
                return c.row, c.column
    return None


def run(t):
    import openpyxl
    pg = t.page
    t.open('#/inspections', wait='[data-ip-section]')
    who = pg.evaluate("""async () => { const k = await import('./app/kernel/inspections.js');
      const n = new Map(); k.allAssignments().filter((a) => a.state === 'done').forEach((a) => n.set(a.person, (n.get(a.person) || 0) + 1));
      return [...n].sort((x, y) => y[1] - x[1]).map((x) => x[0])[0] || null; }""")
    if not t.ck(who, 'нет осмотрщика с завершёнными осмотрами'):
        return
    # Отпуск без сохранения зарплаты — 1-го числа текущего месяца (день прошёл — входит в итоги).
    pg.evaluate("""async (w) => { const k = await import('./app/kernel/inspections.js');
      const d = new Date(); const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-01';
      k.addAbsence(w, { kind: 'unpaid', from: day, to: day }); }""", who)
    kinds = pg.evaluate("async () => (await import('./app/kernel/inspections.js')).activityKinds().map((k) => k.label)")
    t.ck(not any('Переезд' in k for k in kinds), '«Переезд» остался среди видов работы вне выездов: %s' % kinds)
    ab = pg.evaluate("async () => (await import('./app/kernel/inspections.js')).absenceKinds().map((k) => k.label)")
    t.ck('Отпуск оплачиваемый' in ab and 'Отпуск без сохранения зарплаты' in ab, 'виды отпуска: %s' % ab)

    # --- один осмотрщик: вкладка «Выезды», месяц календаря
    pg.click('[data-ip-section="people"]')
    pg.locator('.ip-person-main[data-ip-person="%s"]' % who).click()
    pg.click('[data-ip-ptab="trips"]')
    if not t.ck(t.wait_for('.ipc-cal [data-ip-tabel], [data-ip-tabel][data-ip-tabel-ym]'), 'во вкладке «Выезды» нет кнопки табеля'):
        return
    ym = pg.get_attribute('[data-ip-tabel-ym]', 'data-ip-tabel-ym')
    y, m = int(ym[:4]), int(ym[5:])
    ndays = calendar.monthrange(y, m)[1]
    with pg.expect_download(timeout=15000) as dl:
        pg.click('[data-ip-tabel-ym]')
    out = save(dl, '_tmp_tabel_one.xlsx')
    wb = openpyxl.load_workbook(out)
    ws = wb.worksheets[0]
    t.ck(len(wb.sheetnames) == 1, 'табель осмотрщика не на одном листе: %s' % wb.sheetnames)
    t.ck(str(ws.cell(1, 1).value or '') == 'Табель осмотрщика: %s' % who, 'заголовок табеля: %r' % ws.cell(1, 1).value)
    h = find(ws, 'Осмотрщик', 2)
    if t.ck(h, 'в табеле нет шапки сетки'):
        hr = h[0]
        days = [ws.cell(hr + 1, c).value for c in range(3, 3 + ndays)]
        t.ck(days == list(range(1, ndays + 1)), 'в сетке не все дни месяца: %s' % days)
        pr = hr + 3
        t.ck(ws.cell(pr, 2).value == who, 'строка осмотрщика: %r' % ws.cell(pr, 2).value)
        dc = find(ws, 'Осмотрено объектов', None)
        done_x = ws.cell(pr, dc[1]).value or 0 if dc else None
        done_m = pg.evaluate("""async ([w, ym]) => { const k = await import('./app/kernel/inspections.js');
          const md = await import('./app/pages/inspections/model.js');
          const today = md.dayOf(new Date().toISOString());
          return k.allAssignments().filter((a) => a.person === w && a.state === 'done' && a.doneAt
            && md.dayOf(a.doneAt).startsWith(ym) && md.dayOf(a.doneAt) <= today).length; }""", [who, ym])
        t.ck(done_x == done_m, '«Осмотрено объектов» в табеле %s, завершённых назначений за месяц %s' % (done_x, done_m))
        t.ck(ws.cell(pr, 3).value == 'ДО', 'отпуск без сохранения 1-го числа отмечен %r, а не «ДО»' % ws.cell(pr, 3).value)
        uc = find(ws, 'Отпуск без сохранения', None)
        t.ck(uc and ws.cell(pr, uc[1]).value == 1, 'в итогах нет дня отпуска без сохранения')
    note = ' '.join(str(ws.cell(r, 1).value or '') for r in range(1, 5))
    t.ck('Выгружены данные в период с 01.%s.%s по ' % (ym[5:], ym[:4]) in note, 'в пояснении нет периода выгрузки: %r' % note[-120:])
    d = find(ws, 'Дата', 1)
    if t.ck(d, 'в табеле нет раздела «Выезды по дням»'):
        n = 0
        r = d[0] + 1
        while ws.cell(r, 1).value:
            n += 1
            r += 1
        t.ck(n == ndays, 'в деталях %s строк дней вместо %s' % (n, ndays))
    if not KEEP:
        os.remove(out)

    # --- все осмотрщики: «Итоги», период «Итогов»
    pg.locator('.ip-person-main[data-ip-person=""]').click()
    pg.click('.ip-allview [data-ip-atab="stats"]'); pg.click('.ip-jumps [data-ip-atab="totals"]')
    if not t.ck(t.wait_for('.ip-sumtbl tbody tr') and t.wait_for('[data-ip-tabel=""]'), 'в «Итогах» нет кнопки табеля'):
        return
    names = pg.eval_on_selector_all('.ip-sumtbl tbody tr', 'rs => rs.map((r) => r.getAttribute("data-ip-sum-open"))')
    with pg.expect_download(timeout=30000) as dl:
        pg.locator('[data-ip-tabel=""]').first.click()
    out = save(dl, '_tmp_tabel_all.xlsx')
    wb = openpyxl.load_workbook(out)
    ws = wb.worksheets[0]
    t.ck(len(wb.sheetnames) == 1 and ws.cell(1, 1).value == 'Табель осмотрщиков', 'табель на всех: %s %r' % (wb.sheetnames, ws.cell(1, 1).value))
    h = find(ws, 'Осмотрщик', 2)
    tot = find(ws, 'Итого', 2)
    if t.ck(h and tot, 'в табеле на всех нет сетки или строки «Итого»'):
        got = [ws.cell(r, 2).value for r in range(h[0] + 3, tot[0], 2)]
        miss = [n for n in names if n not in got]
        t.ck(not miss, 'в табеле на всех нет осмотрщиков из «Итогов»: %s' % miss[:5])
    if not KEEP:
        os.remove(out)
    t.ck(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'страница прокручивается вбок')
