# -*- coding: utf-8 -*-
"""Статус ОЦ и шкала ОИ следуют за осмотром; пустой ОИ не принимается.

Решения пользователя 06.11.2026 по сквозному разбору «от вноса актива до результатов»:
«Шаг — по приёмке ЦОД» («Сам список не меняем»): назначение — ОЦ «Направлен на осмотр»,
снятие всех назначений — снова «Удостоверен по документам», приём ОИ — шкала ОИ «Осмотрено»,
возврат на доосмотр — ОИ «Заполнено», ОЦ «Направлен на осмотр». Пустой ОИ (ни снимка, ни
значения) — «Запрещать». С 14.12.2026: «Осмотрен» — когда осмотрщики сдали осмотр, приёмка ЦОД
(«Удостоверить после осмотра» в шапке карточки) — «Удостоверен после осмотра»; приёмка ОИ и
возврат — в закладке «С осмотров» карточки.

Что ловит сценарий:
  * назначение не двигает статус ОЦ или снятие не возвращает его;
  * объект с частью назначенных ОИ выпадает из «К назначению» после смены статуса;
  * ОИ без снимков и значений принимается;
  * приём ОИ не ставит «Осмотрено», возврат не откатывает ОИ и ОЦ;
  * сданный осмотр не ставит «Осмотрен»;
  * «Удостоверить после осмотра» проходит, пока не приняты все ОИ объекта (решение 04.12.2026 «На приемке нужны все ОИ»):
    у объекта сценария ОИ бывает больше двух — остальные на осмотр не назначены;
  * приёмка ЦОД не ставит «Удостоверен после осмотра»;
  * под шагом нет подписи, где осмотр (назначен, ждёт приёмки, на доосмотре).
"""
from card_review import open_review, close_review, open_section, section, last_toast, certify, reopen

NAME = 'статус от осмотра'

TOUCHES = ('app/kernel/inspections.js', 'app/pages/inspection/results.js', 'app/pages/inspection/cardReview.js', 'app/pages/inspection/tasks.js',
           'app/pages/inspections/model.js', 'app/kernel/oiStage.js', 'app/kernel/status/flow.view.js', 'app/kernel/ocHead.js',
           'app/kernel/inspectionTab.js', 'app/kernel/cards.css')

K = "await import('./app/kernel/inspections.js')"
PICK = """async () => { const R = await import('./app/kernel/registry.js'); const K = %s; const T = await import('./app/pages/inspection/tasks.js');
  const t = R.getType('civil'); const rows = t.records.queryRecords({ filter: { status: ['Удостоверен по документам'] }, offset: 0, limit: 400 }).rows;
  for (const s of rows) { if (K.assignmentsOf('civil', s.id, { live: false }).length) continue;
    const ois = T.ownOis(t.records.loadRecord(s.id)); if (ois.length >= 2) return [s.id, ois[0].id, ois[1].id]; }
  return null; }""" % K
STATE = """async ([oc, a, b]) => { const R = await import('./app/kernel/registry.js'); const S = await import('./app/kernel/oiStage.js');
  const rec = R.getType('civil').records.loadRecord(oc); const st = (id) => S.stageOf(rec.oi.find((o) => o.id === id));
  return { status: rec.status, a: st(a), b: st(b) }; }"""
SUB = "() => ((document.querySelector('.st-full .st-cur .st-sub') || {}).textContent || '')"
QN = "() => +((document.querySelector('[data-ip-team=\"queue\"] b') || {}).textContent || -1)"


def accept(t, pg, oc, oi):
    """«Принять ОИ» в закладке «С осмотров»; возвращает сообщение."""
    open_review(t, '#/oc/civil/%s' % oc)
    pg.evaluate("() => window.dispatchEvent(new CustomEvent('inside:redraw'))")
    key = 'civil|%s|%s' % (oc, oi)
    open_section(t, key)
    btn = section(pg, key).locator('[data-cr-oi-accept]')
    if not btn.count():
        close_review(t)
        return ''
    n = pg.locator('#toastWrap .toast').count()
    btn.click()
    t.wait_until("([n]) => document.querySelectorAll('#toastWrap .toast').length > n", [n])
    msg = last_toast(pg)
    close_review(t)
    return msg


def run(t):
    pg = t.page
    t.open('#/inspections?s=people', wait='.ip-person-main')
    pick = pg.evaluate(PICK)
    if not t.ck(pick, 'нет гражданского ОЦ «Удостоверен по документам» без назначений и с двумя ОИ'):
        return
    oc, a, b = pick
    keys = [oc, a, b]
    pg.click('[data-ip-section="assign"]'); pg.click('[data-ip-team="queue"]')
    t.wait_for('[data-ip-team="queue"] b')
    n0 = pg.evaluate(QN)

    # Часть ОИ — статус «Направлен на осмотр», объект остаётся в очереди (свободный ОИ).
    pg.evaluate("async ([oc, a]) => (%s).assign({ typeId: 'civil', ocId: oc, person: 'Айдай', oiIds: [a] })" % K, [oc, a])
    st = pg.evaluate(STATE, keys)
    t.ck(st['status'] == 'Направлен на осмотр', 'назначение не перевело ОЦ в «Направлен на осмотр»: %s' % st)
    t.ck(t.wait_until("([n]) => +((document.querySelector('[data-ip-team=\"queue\"] b') || {}).textContent || -1) === n", [n0]),
         'объект с частью назначенных ОИ выпал из «К назначению»: было %s, стало %s' % (n0, pg.evaluate(QN)))
    t.open('#/oc/civil/%s' % oc, wait='[data-oc-head]')
    t.ck(pg.evaluate(SUB) == 'назначен', 'под шагом «Направлен на осмотр» нет подписи «назначен»: %r' % pg.evaluate(SUB))
    # Сняли все назначения — снова «Удостоверен по документам».
    pg.evaluate("async (oc) => { const K = %s; K.assignmentsOf('civil', oc).forEach((x) => K.unassign(x.id)); }" % K, oc)
    t.ck(pg.evaluate(STATE, keys)['status'] == 'Удостоверен по документам', 'снятие всех назначений не вернуло «Удостоверен по документам»')

    # Осмотр закончен: у ОИ a — снимок, у ОИ b — ничего.
    pg.evaluate("""async ([oc, a, b]) => { const K = %s; const IR = await import('./app/kernel/inspectionResults.js');
      K.assign({ typeId: 'civil', ocId: oc, person: 'Айдай', oiIds: [a, b] });
      const r = IR.resultsOf('civil', oc);
      r.photos.push({ id: 'st-a', name: 'a.jpg', dataUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', oiId: a, cat: 'Фасад', at: new Date().toISOString(), by: 'Айдай' });
      IR.saveResults(); K.finishWork('Айдай', 'civil', oc, true); }""" % K, [oc, a, b])
    reopen(t, '#/oc/civil/%s' % oc)
    t.ck(pg.evaluate(STATE, keys)['status'] == 'Осмотрен', 'сданный осмотр не поставил «Осмотрен»: %s' % pg.evaluate(STATE, keys))
    t.ck(pg.evaluate(SUB) == 'ждёт приёмки', 'нет подписи «ждёт приёмки» под шагом: %r' % pg.evaluate(SUB))
    msg = accept(t, pg, oc, b)
    t.ck('нет ни снимков, ни значений' in msg, 'пустой ОИ не остановлен при приёмке: %r' % msg)
    t.ck(pg.evaluate(STATE, keys)['b'] != 'Осмотрено', 'пустой ОИ принят')
    msg = accept(t, pg, oc, a)
    t.ck('принят' in msg, 'ОИ со снимком не принят: %r' % msg)
    t.ck(pg.evaluate(STATE, keys)['a'] == 'Осмотрено', 'приём ОИ не поставил «Осмотрено»: %s' % pg.evaluate(STATE, keys))

    # b получает снимок — принимается.
    pg.evaluate("""async ([oc, b]) => { const IR = await import('./app/kernel/inspectionResults.js'); const r = IR.resultsOf('civil', oc);
      r.photos.push({ id: 'st-b', name: 'b.jpg', dataUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', oiId: b, cat: 'Фасад', at: new Date().toISOString(), by: 'Айдай' }); IR.saveResults(); }""", [oc, b])
    msg = accept(t, pg, oc, b)
    t.ck('принят' in msg, 'ОИ со снимком (b) не принят: %r' % msg)
    # Остальные ОИ объекта на осмотр не назначали — приёмка отказывает и статус не меняется.
    rest = pg.evaluate("async ([oc, a, b]) => { const T = await import('./app/pages/inspection/tasks.js'); const R = await import('./app/kernel/registry.js'); return T.ownOis(R.getType('civil').records.loadRecord(oc)).map((o) => o.id).filter((id) => id !== a && id !== b); }", keys)
    if rest:
        msg = certify(t, '#/oc/civil/%s' % oc)
        t.ck('нельзя' in msg, '«Удостоверить после осмотра» прошло без приёмки всех ОИ: %r' % msg)
        t.ck(pg.evaluate(STATE, keys)['status'] == 'Осмотрен', 'статус сменился без приёмки всех ОИ: %s' % pg.evaluate(STATE, keys))

    # Возврат ОИ a: ОИ — «Заполнено», ОЦ — «Направлен на осмотр».
    open_review(t, '#/oc/civil/%s' % oc)
    pg.evaluate("() => window.dispatchEvent(new CustomEvent('inside:redraw'))")
    open_section(t, 'civil|%s|%s' % (oc, a))
    section(pg, 'civil|%s|%s' % (oc, a)).locator('[data-cr-return]').click()
    t.wait_for('.cr-ret-pop #cr-ret-why')
    pg.fill('#cr-ret-why', 'Нет снимков кровли')
    pg.click('.cr-ret-pop [data-cr-ret-go]')
    t.wait_until("() => !document.querySelector('.cr-ret-pop')")
    st = pg.evaluate(STATE, keys)
    t.ck(st['a'] == 'Заполнено' and st['b'] == 'Осмотрено', 'возврат не откатил шкалу ОИ: %s' % st)
    t.ck(st['status'] == 'Направлен на осмотр', 'возврат не вернул ОЦ в «Направлен на осмотр»: %s' % st)
    t.ck(t.wait_until("() => ((document.querySelector('.st-full .st-cur .st-sub') || {}).textContent || '') === 'на доосмотре'"),
         'нет подписи «на доосмотре» под шагом: %r' % pg.evaluate(SUB))
    close_review(t)

    # Доосмотр сдан, остальные ОИ приняты — приёмка ЦОД: «Удостоверен после осмотра».
    pg.evaluate("async ([oc, ids]) => { const K = %s; const IR = await import('./app/kernel/inspectionResults.js'); K.finishWork('Айдай', 'civil', oc, true); ids.forEach((id) => IR.setReview('civil', oc, id, { state: 'accepted', by: 'проверка' })); }" % K, [oc, rest])
    msg = certify(t, '#/oc/civil/%s' % oc)
    t.ck(pg.evaluate(STATE, keys)['status'] == 'Удостоверен после осмотра', 'приёмка ЦОД не поставила «Удостоверен после осмотра»: %s · %r' % (pg.evaluate(STATE, keys), msg))
