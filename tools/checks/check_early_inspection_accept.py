# -*- coding: utf-8 -*-
"""Приёмка досрочного осмотра: флаг вместо статуса.

Пользователь 23.11.2026 (запись графа tz-dosrochnoe-napravlenie-oc-oi-na-osmotr-flag-filtr-i-rekomendacii-u): «Статус
при этом не переводится в осмотрен… Ставится флаг»; «После повторного направления на осмотр просто разрешаем при
наличии завершенного осмотра сразу перевести в статус осмотрен». 04.12.2026 (сверка карточек, регионалов и
осмотрщиков): «Не ставится статус осмотрен. Ставится флаг».

Что ловит сценарий:
  * «Удостоверить после осмотра» (шапка карточки, с 14.12.2026 вместо «Принять осмотр» во вкладке) у досрочно
    направленного объекта «В заполнении» меняет статус;
  * флаг не переходит в «Осмотр проведён досрочно»; объект остаётся в очереди регионала досрочным;
  * до обычного направления у принятого досрочно остаётся кнопка приёмки;
  * после обычного направления приёмка не ставит «Удостоверен после осмотра» (приёмка ЦОД с 14.12.2026),
    кнопки нет или флаг теряется;
  * в приложении «Осмотр» нет пометки «Досрочно» у досрочного объекта.
"""
from card_review import certify

NAME = 'досрочный осмотр: приёмка ЦОД'

TOUCHES = ('app/kernel/earlyInspection.js', 'app/pages/inspection/results.js', 'app/pages/inspection/cardReview.js', 'app/kernel/inspections.js',
           'app/pages/osmotr/data.js', 'app/pages/osmotr/osmotr.js')

K = "(await import('./app/kernel/inspections.js'))"
REC = "(await import('./app/kernel/registry.js')).getType('civil').records.loadRecord(id)"
WHO = 'Айдай'
# Нежилое здание «В заполнении» с ОИ, без назначений и без флага.
PICK = """async () => { const R = await import('./app/kernel/registry.js'); const K = %s; const T = await import('./app/pages/inspection/tasks.js');
  const t = R.getType('civil');
  for (const s of t.records.queryRecords({ filter: {}, offset: 0, limit: 600 }).rows) {
    const r = t.records.loadRecord(s.id);
    if (r && r.status === 'В заполнении' && !r.early && T.ownOis(r).length >= 1 && !K.assignmentsOf('civil', s.id, { live: false }).length) return s.id; }
  return null; }""" % K
STATE = """async ([id]) => { const r = %s; const E = await import('./app/kernel/earlyInspection.js');
  const f = E.earlyFlags(r); return { status: r.status, early: (r.early || {}).state || '', sent: f.earlySent, done: f.earlyDone }; }""" % REC
def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1440, 'height': 900})
    t.open('#/', wait='body')
    pg.evaluate("async () => (await import('./app/kernel/session.js')).session.set({ person: 'Осминнов Н.', role: 'any' })")
    oc = pg.evaluate(PICK)
    if not t.ck(oc, 'нет нежилого здания «В заполнении» с ОИ без назначений'):
        return
    ois = pg.evaluate("async ([id]) => (await import('./app/pages/inspection/tasks.js')).ownOis(%s).map((o) => o.id)" % REC, [oc])

    # ЦОД направляет весь объект досрочно, регионал назначает, осмотрщик снимает каждый ОИ и заканчивает.
    pg.evaluate("""async ([id, who]) => { const E = await import('./app/kernel/earlyInspection.js'); const K = %s;
      const IR = await import('./app/kernel/inspectionResults.js'); const T = await import('./app/pages/inspection/tasks.js');
      const r = %s; E.sendEarly(r, 'civil', {}); K.assign({ typeId: 'civil', ocId: id, person: who });
      const res = IR.resultsOf('civil', id);
      T.ownOis(r).forEach((o, i) => res.photos.push({ id: 'ea-' + i, name: 'a.jpg', dataUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=', oiId: o.id, cat: 'Фасад', at: new Date().toISOString(), by: who }));
      IR.saveResults(); K.finishWork(who, 'civil', id, true); }""" % (K, REC), [oc, WHO])

    # Приложение «Осмотр»: досрочный объект — с пометкой.
    early = pg.evaluate("async ([id, who]) => { const D = await import('./app/pages/osmotr/data.js'); const o = D.myObjects(who).find((x) => x.ocId === id); return o ? o.early : null; }", [oc, WHO])
    t.ck(early is True, 'в приложении «Осмотр» у досрочного объекта нет признака early: %s' % early)

    # Приёмка: флаг «Осмотр проведён досрочно», статус прежний, из очереди регионала ушёл.
    msg = certify(t, '#/oc/civil/%s' % oc)
    st = pg.evaluate(STATE, [oc])
    t.ck(msg, 'у досрочно осмотренного объекта нет «Удостоверить после осмотра»')
    t.ck(st['status'] == 'В заполнении', 'приёмка досрочного осмотра сменила статус: %s · %r' % (st, msg))
    t.ck(st['early'] == 'done' and st['done'] and not st['sent'], 'флаг не перешёл в «Осмотр проведён досрочно»: %s' % st)
    t.ck('проведён досрочно' in msg, 'сообщение приёмки не говорит о флаге: %r' % msg)
    sent = pg.evaluate("async ([id]) => (await import('./app/pages/inspection/tasks.js')).isEarlySent({ flags: (await import('./app/kernel/earlyInspection.js')).earlyFlags(%s) })" % REC, [oc])
    t.ck(sent is False, 'после приёмки объект остался досрочным в очереди регионала')

    # До обычного направления — принимать нечего: кнопки нет, статус прежний.
    t.ck(t.wait_until("() => !document.querySelector('[data-cr-certify]')"), 'у принятого досрочно до направления осталась кнопка приёмки')
    t.ck(pg.evaluate(STATE, [oc])['status'] == 'В заполнении', 'статус сменился до направления')

    # Обычное направление: приёмка ставит «Удостоверен после осмотра», флаг остаётся.
    pg.evaluate("async ([id]) => { (await import('./app/kernel/statusStamp.js')).setRecStatus(%s, 'Направлен на осмотр'); }" % REC, [oc])
    msg = certify(t, '#/oc/civil/%s' % oc)
    st = pg.evaluate(STATE, [oc])
    t.ck(st['status'] == 'Удостоверен после осмотра', 'после направления приёмка не поставила «Удостоверен после осмотра»: %s · %r' % (st, msg))
    t.ck(st['done'], 'флаг «Осмотр проведён досрочно» потерян после приёмки: %s' % st)
