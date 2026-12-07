# -*- coding: utf-8 -*-
"""Совместный осмотр: один ОЦ — нескольким осмотрщикам; значения у каждого свои; ЦОД — сводка и приёмка по осмотрщику.

Запись графа sovmestnyy-osmotr-odin-oc-ili-literu-naznachayut-neskolkim-osmotrschik, ответы пользователя 04.12.2026:
назначение — «Несколько в одном окне» (и «добавить на обьект осмотрщика уже после назначения»); разные значения —
«Оба значения, выбирает ЦОД»; осмотрщик — «Только своё»; ОИ принят, когда ЦОД принял у всех, кто по нему что-то
внёс («Если осмотрщик не смотрел литеру, его не ждем»).

Что ловит сценарий:
  * «Вместе с» в окне назначения не даёт второму осмотрщику своего назначения с тем же составом ОИ;
  * значение одного осмотрщика видно другому в приложении осмотров или затирает его значение;
  * разные значения не попадают в «Разные значения» или ОИ принимается без выбора ЦОД;
  * возврат одному осмотрщику возвращает и другого; решение по данным одного не видно отдельно;
  * после приёмки у всех и выбора значения ОИ не принят или в сводке не выбранное значение;
  * осмотрщик, ничего не внёсший по ОИ, держит его приёмку.
"""
from ip_plan import open_pane

NAME = 'совместный осмотр: несколько осмотрщиков на ОЦ'

TOUCHES = ('app/kernel/inspectionResults.js', 'app/kernel/inspections.js', 'app/pages/inspections/assignPane.js',
           'app/pages/inspections/inspections.js', 'app/pages/osmotr/osmotr.js', 'app/pages/osmotr/data.js',
           'app/pages/inspection/results.js', 'app/pages/inspection/tasks.js')

K = "await import('./app/kernel/inspections.js')"
IR = "await import('./app/kernel/inspectionResults.js')"
SESSION = "async ([p]) => (await import('./app/kernel/session.js')).session.set({ person: p, role: 'any' })"
MSG = "() => (document.querySelector('.ir-msg') || {}).textContent || ''"


def msg_has(t, word, what):
    t.ck(t.wait_until("([w]) => ((document.querySelector('.ir-msg') || {}).textContent || '').includes(w)", [word]),
         '%s: %r' % (what, t.page.evaluate(MSG)))


def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1440, 'height': 900})
    t.open('#/', wait='body')
    pg.evaluate(SESSION, ['Осминнов Н.'])

    # --- Регионал: «Вместе с» — два назначения на один объект ---
    t.open('#/inspections?s=assign&t=queue', wait='tr[data-ip-row]')
    pg.locator('tr[data-ip-row] td:nth-child(3)').first.click()
    open_pane(t, pg)
    href = pg.evaluate("() => { const a = document.querySelector('.ip-pane-sub a[href^=\"#/oc/\"]'); return a && a.getAttribute('href'); }")
    if not t.ck(href, 'в панели назначения нет объекта'):
        return
    typeId, ocId = href.split('/')[2], href.split('/')[3]
    names = pg.evaluate("() => [...document.querySelectorAll('[data-ip-f-person] option')].map((o) => o.value).filter(Boolean)")
    if not t.ck(len(names) >= 2, 'для совместного осмотра нужны два осмотрщика: %s' % names):
        return
    A, B = names[0], names[1]
    pg.select_option('[data-ip-f-person]', A)
    t.ck(t.wait_for('[data-ip-co-add]'), 'в окне назначения нет «Вместе с»')
    pg.select_option('[data-ip-co-add]', B)
    t.ck(t.wait_for('[data-ip-co="%s"]' % B), '«Вместе с» не показывает выбранного осмотрщика')
    pg.click('[data-ip-f-ok]')
    t.ck(t.wait_until("async ([t, oc, a, b]) => { const K = %s; const l = K.assignmentsOf(t, oc); const x = l.find((y) => y.person === a), z = l.find((y) => y.person === b); return !!(x && z && String(x.oiIds) === String(z.oiIds)); }" % K,
                      [typeId, ocId, A, B]), '«Вместе с» не дал второму осмотрщику назначения с тем же составом ОИ')

    info = pg.evaluate("""async ([t, oc]) => { const R = await import('./app/kernel/registry.js'); const T = await import('./app/pages/inspection/tasks.js');
      const K = %s; const a = K.assignmentsOf(t, oc)[0]; const ois = T.ownOis(R.getType(t).records.loadRecord(oc)).filter((o) => K.coversOi(a, o.id));
      const lit = ois.find((o) => o.card === 'building') || ois[0]; const other = ois.find((o) => o.id !== lit.id);
      return { lit: lit.id, other: other ? other.id : '' }; }""" % K, [typeId, ocId])
    lit = info['lit']
    oi_href = '#/osmotr?v=oi&id=%s%%7C%s&oi=%s' % (typeId, ocId, lit)

    # --- Осмотрщики: значения у каждого свои ---
    pg.evaluate(SESSION, [A])
    t.open(oi_href, wait='.om-app')
    if not t.ck(t.wait_for('textarea[data-f]'), 'в форме ОИ нет поля комментария'):
        return
    key = pg.get_attribute('textarea[data-f]', 'data-f')
    pg.fill('textarea[data-f]', 'Значение А')
    pg.evaluate(SESSION, [B])
    t.open('#/', wait='body')  # тот же адрес без перехода не перерисует форму
    t.open(oi_href, wait='.om-app')
    t.wait_for('textarea[data-f]')
    t.ck(pg.input_value('textarea[data-f="%s"]' % key) == '', 'осмотрщику %s видно значение другого осмотрщика' % B)
    pg.fill('textarea[data-f="%s"]' % key, 'Значение Б')
    # Второй ОИ — вносит только A: B по нему ничего не внёс и приёмку не держит.
    if info['other']:
        pg.evaluate("""async ([t, oc, oi, a]) => { const IR = %s; IR.personValuesOf(t, oc, oi, a).note = 'только А'; IR.saveResults(); }""" % IR, [typeId, ocId, info['other'], A])
    pg.evaluate("async ([t, oc, a, b]) => { const K = %s; K.finishWork(a, t, oc, true); K.finishWork(b, t, oc, true); }" % K, [typeId, ocId, A, B])
    m = pg.evaluate("async ([t, oc, lit]) => { const IR = %s; return IR.mergeOf(t, oc, lit).conflicts; }" % IR, [typeId, ocId, lit])
    t.ck(len(m) == 1 and set(m[0]['by'].values()) == {'Значение А', 'Значение Б'}, 'значения осмотрщиков не разошлись в сводке: %s' % m)

    # --- ЦОД: приёмка по осмотрщику ---
    pg.evaluate(SESSION, ['Осминнов Н.'])
    t.open('#/oc/%s/%s?tab=inspection' % (typeId, ocId), wait='.ir')
    pg.click('[data-ir-sel="%s"]' % lit)
    t.ck(t.wait_for('.ir-team [data-ir-person="%s"]' % A), 'у ОИ нет таблицы «Осмотрщики»')
    t.ck(pg.locator('.ir-conf [data-ir-pick]').count() == 2, 'в «Разных значениях» нет выбора из двух значений')
    pg.click('[data-ir-p-accept="%s"]' % A)
    msg_has(t, 'Ждут приёмки: ' + B, 'приёмка данных одного не говорит, кого ещё ждём')
    pg.click('[data-ir-p-return="%s"]' % B)
    pg.fill('[data-ir-reason]', 'Переснять фасад')
    pg.click('[data-ir-return-go]')
    msg_has(t, 'возвращён на доосмотр: ' + B, 'возврат одному осмотрщику')
    st = pg.evaluate("""async ([t, oc, lit, a, b]) => { const K = %s; const IR = %s; const l = K.assignmentsOf(t, oc, { live: false });
      return { a: l.find((x) => x.person === a).state, b: l.find((x) => x.person === b).state, ra: (IR.reviewOf(t, oc, lit, a) || {}).state, rb: (IR.reviewOf(t, oc, lit, b) || {}).state }; }""" % (K, IR),
                     [typeId, ocId, lit, A, B])
    t.ck(st == {'a': 'done', 'b': 'progress', 'ra': 'accepted', 'rb': 'returned'}, 'возврат одному осмотрщику задел другого: %s' % st)
    pg.evaluate("async ([t, oc, b]) => { const K = %s; K.finishWork(b, t, oc, true); }" % K, [typeId, ocId, B])
    t.open('#/oc/%s/%s?tab=inspection' % (typeId, ocId), wait='.ir')
    pg.click('[data-ir-sel="%s"]' % lit)
    t.wait_for('[data-ir-p-accept="%s"]' % B)
    pg.click('[data-ir-p-accept="%s"]' % B)
    msg_has(t, 'Выберите разные значения', 'ОИ с невыбранными разными значениями')
    t.ck(pg.evaluate("async ([t, oc, lit]) => { const IR = %s; return (IR.reviewOf(t, oc, lit) || {}).state || ''; }" % IR, [typeId, ocId, lit]) != 'accepted',
         'ОИ принят без выбора разных значений')
    pg.click('.ir-conf [data-ir-pick$="|%s"]' % B)
    msg_has(t, 'принят', 'выбор значения после приёмки у всех не принял ОИ')
    res = pg.evaluate("""async ([t, oc, lit, key]) => { const IR = %s; const S = await import('./app/kernel/fieldSchema.js');
      return { rv: (IR.reviewOf(t, oc, lit) || {}).state, sum: S.getValue(IR.peekResults(t, oc).assets[lit], key) }; }""" % IR, [typeId, ocId, lit, key])
    t.ck(res == {'rv': 'accepted', 'sum': 'Значение Б'}, 'после выбора ОИ не принят или в сводке не выбранное значение: %s' % res)

    # --- Не вносивший приёмку не держит ---
    if info['other']:
        pg.click('[data-ir-sel="%s"]' % info['other'])
        t.wait_for('.ir-team')
        pg.click('[data-ir-accept]')
        t.ck(t.wait_until("async ([t, oc, oi]) => ((%s).reviewOf(t, oc, oi) || {}).state === 'accepted'" % IR, [typeId, ocId, info['other']]),
             'ОИ, по которому вносил один осмотрщик, ждёт второго: %r' % pg.evaluate(MSG))
