# -*- coding: utf-8 -*-
"""Совместный осмотр: один ОЦ — нескольким осмотрщикам; значения у каждого свои; ЦОД — сводка и приёмка по осмотрщику.

Запись графа sovmestnyy-osmotr-odin-oc-ili-literu-naznachayut-neskolkim-osmotrschik, ответы пользователя 04.12.2026:
назначение — «Несколько в одном окне» (и «добавить на обьект осмотрщика уже после назначения»); разные значения —
«Оба значения, выбирает ЦОД»; осмотрщик — «Только своё»; ОИ принят, когда ЦОД принял у всех, кто по нему что-то
внёс («Если осмотрщик не смотрел литеру, его не ждем»).

Что ловит сценарий:
  * «Вместе с» в окне назначения не даёт второму осмотрщику своего назначения с тем же составом ОИ;
  * значение одного осмотрщика видно другому в приложении осмотров или затирает его значение;
  * разные значения не попадают в «Разные значения у осмотрщиков» закладки «С осмотров» или ОИ принимается без
    выбора ЦОД;
  * после выбора значения «Принять ОИ» не принимает или в сводке не выбранное значение;
  * осмотрщик, ничего не внёсший по ОИ, держит его приёмку.

С 14.12.2026 приёмка — в карточке ОЦ (pages/inspection/cardReview.js): «Принять ОИ» принимает данные всех, кто
вносил; приёмки и возврата по отдельному осмотрщику в карточке нет — сценарий их не проверяет.
"""
from card_review import open_review, close_review, open_section, section, last_toast
from ip_plan import open_pane

NAME = 'совместный осмотр: несколько осмотрщиков на ОЦ'

TOUCHES = ('app/kernel/inspectionResults.js', 'app/kernel/inspections.js', 'app/pages/inspections/assignPane.js',
           'app/pages/inspections/inspections.js', 'app/pages/osmotr/osmotr.js', 'app/pages/osmotr/data.js',
           'app/pages/inspection/results.js', 'app/pages/inspection/tasks.js', 'app/pages/inspection/cardReview.js')

K = "await import('./app/kernel/inspections.js')"
IR = "await import('./app/kernel/inspectionResults.js')"
SESSION = "async ([p]) => (await import('./app/kernel/session.js')).session.set({ person: p, role: 'any' })"


def oi_accept(t, pg, key):
    """«Принять ОИ» в разделе закладки; возвращает сообщение."""
    n = pg.locator('#toastWrap .toast').count()
    section(pg, key).locator('[data-cr-oi-accept]').click()
    t.wait_until("([n]) => document.querySelectorAll('#toastWrap .toast').length > n", [n])
    return last_toast(pg)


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
    # Подбор показывает осмотрщиков области; второго — поиском по фамилии (буква есть почти в каждой).
    A = pg.get_attribute('[data-ip-pick-person]', 'data-ip-pick-person')
    pg.click('[data-ip-pick-person="%s"]' % A)
    pg.fill('[data-ip-who-q]', 'а')
    t.wait_until("([a]) => [...document.querySelectorAll('[data-ip-co-toggle]')].some((e) => e.dataset.ipCoToggle !== a)", [A])
    names = [n for n in pg.eval_on_selector_all('[data-ip-co-toggle]', 'els => els.map((e) => e.dataset.ipCoToggle)') if n != A]
    if not t.ck(A and names, 'для совместного осмотра нужны два осмотрщика: %s, %s' % (A, names)):
        return
    B = names[0]
    t.ck(t.wait_for('[data-ip-co-toggle="%s"]' % B), 'в окне назначения нет «+ вместе»')
    pg.click('[data-ip-co-toggle="%s"]' % B)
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

    # --- ЦОД: выбор из разных значений и «Принять ОИ» в закладке «С осмотров» ---
    pg.evaluate(SESSION, ['Осминнов Н.'])
    k = '%s|%s|%s' % (typeId, ocId, lit)
    if not t.ck(open_review(t, '#/oc/%s/%s' % (typeId, ocId)), 'у объекта совместного осмотра нет закладки «С осмотров»'):
        return
    open_section(t, k)
    t.ck(section(pg, k).locator('[data-cr-pick]').count() == 2, 'в «Разных значениях у осмотрщиков» нет выбора из двух значений')
    msg = oi_accept(t, pg, k)
    t.ck('выберите' in msg, 'ОИ с невыбранными разными значениями принят: %r' % msg)
    t.ck(pg.evaluate("async ([t, oc, lit]) => { const IR = %s; return (IR.reviewOf(t, oc, lit) || {}).state || ''; }" % IR, [typeId, ocId, lit]) != 'accepted',
         'ОИ принят без выбора разных значений')
    section(pg, k).locator('[data-cr-pick$="|%s"]' % B).click()
    t.wait_until("([k, b]) => !!document.querySelector('#drawerNotes [data-cr-pick$=\"|' + b + '\"].btn-primary')", [k, B])
    msg = oi_accept(t, pg, k)
    res = pg.evaluate("""async ([t, oc, lit, key, a, b]) => { const IR = %s; const S = await import('./app/kernel/fieldSchema.js');
      return { rv: (IR.reviewOf(t, oc, lit) || {}).state, sum: S.getValue(IR.peekResults(t, oc).assets[lit], key),
        a: (IR.reviewOf(t, oc, lit, a) || {}).state, b: (IR.reviewOf(t, oc, lit, b) || {}).state }; }""" % IR, [typeId, ocId, lit, key, A, B])
    t.ck(res == {'rv': 'accepted', 'sum': 'Значение Б', 'a': 'accepted', 'b': 'accepted'},
         'после выбора ОИ не принят у обоих или в сводке не выбранное значение: %s · %r' % (res, msg))

    # --- Не вносивший приёмку не держит ---
    if info['other']:
        k2 = '%s|%s|%s' % (typeId, ocId, info['other'])
        open_section(t, k2)
        msg = oi_accept(t, pg, k2)
        t.ck(t.wait_until("async ([t, oc, oi]) => ((%s).reviewOf(t, oc, oi) || {}).state === 'accepted'" % IR, [typeId, ocId, info['other']]),
             'ОИ, по которому вносил один осмотрщик, ждёт второго: %r' % msg)
    close_review(t)
