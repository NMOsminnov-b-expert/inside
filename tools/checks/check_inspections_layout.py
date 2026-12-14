# -*- coding: utf-8 -*-
"""Групповое назначение с приоритетом и назначение на день из «Табеля» (прежде — «Загрузка»).

С 14.12.2026 (запись графа prioritet-osmotra-vmesto-planovoy-daty-5-urovney-stavit-regional-po-ka) раскладки
пачки по дням нет: регионал ставит осмотрщику приоритет и крайний срок в назначении, день выезда выбирает осмотрщик.

Что ловит сценарий:
  * в панели группового назначения остались поля дня (раскладка, «Плановая дата»);
  * «Приоритет для всех» не доходит до каждого объекта пачки, а назначения уходят с днём;
  * приоритет не записан в само назначение; при переназначении срок и приоритет не переходят или остаётся
    день прежнего осмотрщика; снятие не убирает их, «Отменить» не возвращает;
  * «Поставить приоритет» в «Назначено» не меняет приоритет или «Отменить» его не возвращает;
  * «Назначить осмотрщику» из «Табеля» не сужает очередь, «Показать все» не возвращает её.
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

    # Срок и приоритет — на самих назначениях (снимешь назначение — уходят, переназначишь — переходят).
    t.ck(pg.evaluate("""async ([ks, p]) => { const m = %s; return ks.every((k) => { const [ty, oc] = k.split('|');
      const a = m.assignmentsOf(ty, oc).find((x) => x.person === p); return a && a.priority === 2; }); }""" % K, [keys, person]),
         'приоритет не записан в назначение')
    # Переназначение: срок и приоритет переходят новому осмотрщику, выбранный прежним день — нет.
    # Снятие: объект возвращается в очередь без приоритета; «Отменить» возвращает и приоритет.
    moved = pg.evaluate("""async ([k, p]) => { const m = %s; const [ty, oc] = k.split('|');
      const a = m.assignmentsOf(ty, oc).find((x) => x.person === p && ['assigned', 'progress'].includes(x.state));
      m.setDeadline([k], '2099-01-31'); m.takeForDay(a.id, '2099-01-20');
      const to = m.allAssignments().map((x) => x.person).find((n) => n && n !== p);
      const b = m.reassign(a.id, to);
      const r1 = b ? [b.person === to, b.plannedAt || '', b.priority, m.deadlineOf(ty, oc)] : null;
      const was = m.unassignMany([b.id]);
      const r2 = [m.priorityOf(ty, oc), m.deadlineOf(ty, oc)];
      m.restoreMany(was);
      return [r1, r2, [m.priorityOf(ty, oc), m.deadlineOf(ty, oc)]]; }""" % K, [keys[0], person])
    t.ck(moved[0] and moved[0][0] and moved[0][1] == '' and moved[0][2] == 2 and moved[0][3] == '2099-01-31',
         'переназначение: срок и приоритет не перешли или день остался: %s' % moved)
    t.ck(moved[1] == [3, ''], 'снятое назначение оставило приоритет или срок: %s' % moved)
    t.ck(moved[2] == [2, '2099-01-31'], '«Отменить» снятие не вернуло срок и приоритет: %s' % moved)
    pg.evaluate("() => window.dispatchEvent(new CustomEvent('inside:redraw'))")

    # «Назначено»: массовое «Поставить приоритет» и отмена.
    if pg.locator('.ip-pane [data-ip-bulk-clear]').count():
        pg.click('.ip-pane [data-ip-bulk-clear]')
    pg.click('[data-ip-team="assigned"]')
    t.wait_for('[data-ip-aperson]')
    if pg.locator('[data-ip-aperson="%s"]' % person).count():
        pg.click('[data-ip-aperson="%s"]' % person)
    t.wait_for('[data-ip-acheck]')
    ids = [pg.locator('[data-ip-acheck]').nth(i).get_attribute('data-ip-acheck') for i in range(2)]
    for i in range(2):
        pg.locator('[data-ip-acheck]').nth(i).check()
    two = pg.evaluate("async (ids) => { const m = %s; return [...new Set(ids.map((id) => m.allAssignments().find((a) => a.id === id)).map((a) => a.typeId + '|' + a.ocId))]; }" % K, ids)
    was = pg.evaluate(PRIO, two)
    t.wait_for('[data-ip-pr-set]')
    pg.evaluate("() => { const s = document.querySelector('[data-ip-pr-level]'); s.value = '1'; s.dispatchEvent(new Event('change', { bubbles: true })); }")
    pg.click('[data-ip-pr-set]')
    t.ck(t.wait_until("async (ks) => { const m = %s; return ks.every((k) => { const [t, id] = k.split('|'); return m.priorityOf(t, id) === 1; }); }" % K, two),
         '«Поставить приоритет» не поставил «Срочно»: %s' % pg.evaluate(PRIO, two))
    t.ck(t.wait_until("() => [...document.querySelectorAll('#toastWrap .toast')].some((x) => x.textContent.includes('Приоритет «Срочно»'))"), 'нет сообщения о приоритете')
    pg.locator('#toastWrap .toast', has_text='Приоритет «Срочно»').get_by_text('Отменить').click()
    t.ck(t.wait_until("async ([ks, w]) => { const m = %s; return ks.every((k, i) => { const [t, id] = k.split('|'); return m.priorityOf(t, id) === w[i]; }); }" % K, [two, was]),
         '«Отменить» не вернул прежний приоритет: было %s, стало %s' % (was, pg.evaluate(PRIO, two)))
    if pg.locator('[data-ip-bulk-clear]').count():
        pg.locator('[data-ip-bulk-clear]').first.click()

    # «Назначить осмотрщику» из «Табеля» у «Всех осмотрщиков» — очередь «К назначению» с этим осмотрщиком,
    # только подходящие; дня выезда регионал не ставит (14.12.2026).
    t.open('#/inspections?s=people&t=tabel', wait='.ip-tabel [data-ip-load]')
    pg.locator('.ip-tabel tr.tb-mark .tb-c.m-work.is-ahead [data-ip-load]').nth(1).click()
    if not t.ck(t.wait_for('[data-ip-load-assign]', timeout=5000), 'в «Дне осмотрщика» нет «Назначить осмотрщику»'):
        return
    t.ck('Назначить осмотрщику' in pg.inner_text('[data-ip-load-assign]'), 'у кнопки прежняя подпись')
    pg.locator('[data-ip-load-assign]').first.click()
    t.ck(t.wait_for('.ip-assign-who [data-ip-assign-fit]'), 'назначение не показывает «подходит N из M»')
    note = pg.inner_text('.ip-assign-who')
    t.ck('подходит' in note and ' на ' not in note.split('·')[0], 'нет счёта подходящих или в строке остался день: %r' % note)
    n_fit = pg.locator('tr[data-ip-row]').count()
    pg.click('.ip-assign-who [data-ip-assign-fit]')
    t.ck(t.wait_until("([n]) => document.querySelectorAll('tr[data-ip-row]').length >= n && document.querySelectorAll('tr[data-ip-row]').length > 0", [n_fit]),
         '«Показать все» не вернуло очередь')
