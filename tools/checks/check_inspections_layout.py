# -*- coding: utf-8 -*-
"""Групповое назначение с приоритетом и назначение на день из «Табеля» (прежде — «Загрузка»).

С 14.12.2026 (запись графа prioritet-osmotra-vmesto-planovoy-daty-5-urovney-stavit-regional-po-ka) раскладки
пачки по дням нет: регионал ставит приоритет каждому ОЦ и крайний срок группе, день выезда выбирает осмотрщик.

Что ловит сценарий:
  * в панели группового назначения остались поля дня (раскладка, «Плановая дата»);
  * «Приоритет для всех» не доходит до каждого объекта пачки, а назначения уходят с днём;
  * «Поставить приоритет» в массовых действиях не меняет приоритет или «Отменить» его не возвращает;
  * «Назначить на этот день» не сужает очередь, «Показать все» не возвращает её.
"""
from ip_plan import open_pane, pick_person

NAME = 'групповое назначение с приоритетом'

TOUCHES = ('app/pages/inspections/route.js', 'app/pages/inspections/assignPane.js', 'app/pages/inspections/inspections.js',
           'app/kernel/inspections.js')

K = "await import('./app/kernel/inspections.js')"
PRIO = "async (ks) => { const m = %s; return ks.map((k) => { const [t, id] = k.split('|'); return m.priorityOf(t, id); }); }" % K


def run(t):
    pg = t.page
    t.open('#/inspections?s=people', wait='.ip-person-main')
    pg.click('[data-ip-section="assign"]'); pg.click('[data-ip-team="queue"]')
    t.wait_for('[data-ip-check]')

    # Массовое «Поставить приоритет» и отмена.
    for i in range(2):
        pg.locator('[data-ip-check]').nth(i).check()
    two = [pg.locator('[data-ip-check]').nth(i).get_attribute('data-ip-check') for i in range(2)]
    was = pg.evaluate(PRIO, two)
    pg.select_option('[data-ip-pr-level]', '1')
    pg.click('[data-ip-pr-set]')
    t.ck(t.wait_until("async (ks) => { const m = %s; return ks.every((k) => { const [t, id] = k.split('|'); return m.priorityOf(t, id) === 1; }); }" % K, two),
         '«Поставить приоритет» не поставил «Срочно»: %s' % pg.evaluate(PRIO, two))
    t.ck(t.wait_until("() => [...document.querySelectorAll('#toastWrap .toast')].some((x) => x.textContent.includes('Приоритет «Срочно»: 2'))"), 'нет сообщения о приоритете')
    pg.locator('#toastWrap .toast', has_text='Приоритет «Срочно»').get_by_text('Отменить').click()
    t.ck(t.wait_until("async ([ks, w]) => { const m = %s; return ks.every((k, i) => { const [t, id] = k.split('|'); return m.priorityOf(t, id) === w[i]; }); }" % K, [two, was]),
         '«Отменить» не вернул прежний приоритет: было %s, стало %s' % (was, pg.evaluate(PRIO, two)))
    if pg.locator('[data-ip-bulk-clear]').count():
        pg.click('[data-ip-bulk-clear]')

    # Групповое назначение: без дней, приоритет для всех.
    t.wait_for('[data-ip-check]')
    for i in range(3):
        pg.locator('[data-ip-check]').nth(i).check()
    open_pane(t, pg)
    t.wait_until("() => /Выбрано объектов: 3/.test(document.querySelector('.ip-pane').innerText)")
    keys = [pg.locator('[data-ip-check]').nth(i).get_attribute('data-ip-check') for i in range(3)]
    # Осмотрщик — первый из подбора «Кого назначить» (или из списка, если подбора нет).
    t.wait_for('[data-ip-pick-person], select[data-ip-f-person]')
    person = (pg.get_attribute('[data-ip-pick-person]', 'data-ip-pick-person') if pg.locator('[data-ip-pick-person]').count()
              else pg.eval_on_selector('select[data-ip-f-person]', "s => s.options[1].value"))
    pick_person(t, pg, person)
    t.ck(pg.locator('.ip-pane [data-ip-lay], .ip-pane [data-ip-f-date]').count() == 0, 'в панели остались поля дня выезда')
    t.ck('Приоритет для всех' in pg.inner_text('.ip-pane'), 'нет поля «Приоритет для всех»')
    pg.select_option('[data-ip-f-prio]', '2')
    pg.click('[data-ip-f-ok]')
    got = pg.evaluate("""async ([ks, p]) => { const m = %s; return ks.map((k) => { const [ty, oc] = k.split('|');
      const a = m.assignmentsOf(ty, oc).find((x) => x.person === p); return a ? [a.plannedAt || '', m.priorityOf(ty, oc)] : null; }); }""" % K, [keys, person])
    t.ck(all(g and g[0] == '' for g in got), 'назначения ушли с днём выезда или не легли: %s' % got)
    t.ck(all(g and g[1] == 2 for g in got), '«Приоритет для всех» дошёл не до всех: %s' % got)

    # «Назначить на этот день» из «Табеля» у «Всех осмотрщиков» (с 05.12.2026; прежде — сетка Планирования) —
    # Планирование «По осмотрщику», очередь только подходящих.
    if pg.locator('[data-ip-bulk-clear]').count():
        pg.click('[data-ip-bulk-clear]')
    t.open('#/inspections?s=people&t=tabel', wait='.ip-tabel [data-ip-load]')
    # Клетка отметки рабочего дня впереди (Р) — у нерабочего и прошедшего дня кнопки назначения нет.
    pg.locator('.ip-tabel tr.tb-mark .tb-c.m-work.is-ahead [data-ip-load]').nth(1).click()
    if not t.ck(t.wait_for('[data-ip-load-assign]', timeout=5000), 'в «Дне осмотрщика» нет «Назначить на этот день»'):
        return
    pg.locator('[data-ip-load-assign]').first.click()
    t.ck(t.wait_for('.ip-assign-who [data-ip-assign-fit]'), 'назначение на день не показывает «подходит N из M»')
    note = pg.inner_text('.ip-assign-who')
    t.ck('подходит' in note, 'нет счёта подходящих: %r' % note)
    n_fit = pg.locator('tr[data-ip-row]').count()
    pg.click('.ip-assign-who [data-ip-assign-fit]')
    t.ck(t.wait_until("([n]) => document.querySelectorAll('tr[data-ip-row]').length >= n && document.querySelectorAll('tr[data-ip-row]').length > 0", [n_fit]),
         '«Показать все» не вернуло очередь')
