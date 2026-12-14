# -*- coding: utf-8 -*-
"""
Веб-страница осмотрщика (17.11.2026): «Планы» — как в приложении «Осмотр» (EstateDay.kt, PlansScreen, TakeDialog).

Что ловит сценарий:
  * в «Планах» не 28 дней вперёд; выезд дня не в своём дне; нет области из плана месяца; нет отсутствия;
    выходной не помечен «Нерабочий»;
  * просроченный выезд не в «Не сделано раньше»;
  * задача без дня не в «День не выбран»; «Взять на день» берёт только на сегодня, а не на выбранный день из 28;
    взятое не уходит в назначение (plannedAt) и не попадает в свой день;
  * на «Сегодня» нет строки «День не выбран» или она не ведёт к разделу;
  * (с 14.12.2026, приоритет вместо плановой даты) у задачи нет значка приоритета, приоритет регионала
    не доходит до осмотрщика, «День не выбран» не упорядочен по приоритету;
  * на 360 пикселях «Планы» прокручиваются вбок.
"""
import datetime

from harness import use_cadastre_fixture

NAME = 'планы осмотрщика (веб)'

TOUCHES = ('app/pages/osmotr/*', 'app/kernel/inspections.js')


def iso(days=0):
    return (datetime.date.today() + datetime.timedelta(days=days)).isoformat()


def run(t):
    pg = t.page
    use_cadastre_fixture(pg)
    pg.set_viewport_size({'width': 400, 'height': 860})
    t.open('#/osmotr', wait='.om-app[data-v="today"]')
    # Данные: один выезд — без дня, другой — вчера (просрочен), третий — через 3 дня; план и отсутствие.
    setup = pg.evaluate("""async ([late, d3, d5]) => {
      const k = await import('./app/kernel/inspections.js'); const s = (await import('./app/kernel/session.js')).session.state;
      const objs = (await import('./app/pages/osmotr/data.js')).myObjects(s.person).filter((o) => o.state !== 'done' && !o.removed);
      const pick = objs.slice(0, 3); if (pick.length < 3) return null;
      const set = (o, day) => k.myAssignsOn(s.person, o.typeId, o.ocId).filter(k.isLive).forEach((a) => { a.plannedAt = day; });
      set(pick[0], ''); set(pick[1], late); set(pick[2], d3);
      k.setPlan(s.person, d3, { region: 'Проверочная обл.' });
      k.addAbsence(s.person, { kind: k.ABSENCE_KINDS[0].key, from: d5, to: d5, note: 'проверка' });
      k.changed();
      return pick.map((o) => ({ id: o.id, typeId: o.typeId, ocId: o.ocId })); }""", [iso(-1), iso(3), iso(5)])
    if not t.ck(setup, 'нет трёх открытых объектов — сценарию не на чем проверить'):
        return
    nod, late, later = setup

    # Приоритет ставит регионал (kernel setPriority) — у осмотрщика значок словом.
    pg.evaluate("async ([tp, oc]) => { const k = await import('./app/kernel/inspections.js'); k.setPriority([tp + '|' + oc], 1); }", [nod['typeId'], nod['ocId']])
    t.ck(t.wait_until("() => [...document.querySelectorAll('.om-row')].some((r) => r.textContent.includes('День не выбран'))"), 'на «Сегодня» нет строки «День не выбран»')
    pg.locator('.om-row', has_text='День не выбран').click()
    t.ck(t.wait_until("() => /v=plans/.test(location.hash) && !!document.querySelector('#om-nodate')"), '«День не выбран» не ведёт в «Планы»')
    t.ck(t.wait_until("() => { const r = document.querySelector('#om-nodate').getBoundingClientRect(); return r.top >= 0 && r.top < innerHeight; }"),
         '«День не выбран» с «Сегодня» не прокручивает к разделу')
    prio = pg.evaluate("(id) => { const a = document.querySelector('[data-take=\"' + id + '\"]'); const r = a && a.closest('.om-group') && [...a.closest('.om-group').children].find((x) => x.contains(a));"
                       " const p = r && r.querySelector('.pill-prio'); return p ? p.textContent : ''; }", nod['id'])
    t.ck(prio == 'Срочно', 'у задачи без дня не «Срочно» после приоритета регионала: %r' % prio)
    order = pg.evaluate("() => [...document.querySelectorAll('#om-nodate + .om-group .pill-prio')].map((p) => Number(p.dataset.p))")
    t.ck(order and order == sorted(order), '«День не выбран» не по приоритету: %s' % order)

    t.ck(pg.locator('.om-day').count() == 28, 'в «Планах» не 28 дней: %d' % pg.locator('.om-day').count())
    day3 = pg.locator('.om-day[data-day="%s"]' % iso(3))
    t.ck('Проверочная обл.' in day3.inner_text(), 'нет области из плана месяца')
    t.ck(day3.locator('a[href*="%s"]' % later['id'].split('|')[1]).count() >= 1, 'выезд через три дня не в своём дне')
    t.ck('проверка' in pg.locator('.om-day[data-day="%s"]' % iso(5)).inner_text(), 'нет отсутствия в дне')
    sat = next(i for i in range(7) if (datetime.date.today() + datetime.timedelta(days=i)).weekday() == 5)
    t.ck('Нерабочий' in pg.locator('.om-day[data-day="%s"]' % iso(sat)).inner_text(), 'суббота не помечена «Нерабочий»')
    over = pg.locator('.om-sec', has_text='Не сделано раньше')
    t.ck(over.count() == 1, 'нет раздела «Не сделано раньше»')
    t.ck(pg.locator('.om-group a[href*="%s"]' % late['id'].split('|')[1]).count() >= 1, 'просроченный выезд не в «Не сделано раньше»')

    # Взять на день: не сегодня, а через 2 дня.
    btn = pg.locator('[data-take="%s"]' % nod['id'])
    t.ck(btn.count() == 1, 'у задачи без дня нет «Взять на день»')
    btn.click()
    t.wait_for('[data-take-form]')
    t.ck(pg.locator('[data-take-form] input[name=day]').count() == 28, 'выбор дня — не из 28 дней')
    pg.locator('[data-take-form] label.om-seg').nth(2).click()
    t.ck(t.wait_until("(d) => !!document.querySelector('[data-take-form] input[value=\"' + d + '\"]:checked')", iso(2)), 'день не выбирается')
    pg.locator('[data-take-form] button[type=submit]').click()
    t.ck(t.wait_until("""async ([tp, oc, d]) => { const k = await import('./app/kernel/inspections.js'); const s = (await import('./app/kernel/session.js')).session.state;
      const l = k.myAssignsOn(s.person, tp, oc).filter(k.isLive); return l.length && l.every((a) => a.plannedAt === d); }""", [nod['typeId'], nod['ocId'], iso(2)]),
         'взятое на день не ушло в назначение')
    t.ck(t.wait_until("([d, id]) => !!document.querySelector('.om-day[data-day=\"' + d + '\"] a[href*=\"' + encodeURIComponent(id) + '\"]')", [iso(2), nod['id']]),
         'взятое не появилось в своём дне')
    t.ck(pg.locator('[data-take="%s"]' % nod['id']).count() == 0, 'взятое осталось в «День не выбран»')

    pg.set_viewport_size({'width': 360, 'height': 780})
    t.open('#/osmotr?v=plans', wait='.om-days')
    w = pg.evaluate("() => { const s = document.querySelector('.om-scr'); return s.scrollWidth - s.clientWidth; }")
    t.ck(w <= 0, '«Планы» на 360 px прокручиваются вбок на %d px' % w)
