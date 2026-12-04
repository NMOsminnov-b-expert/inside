# -*- coding: utf-8 -*-
"""Приёмка досрочного осмотра: флаг вместо статуса.

Пользователь 23.11.2026 (запись графа tz-dosrochnoe-napravlenie-oc-oi-na-osmotr-flag-filtr-i-rekomendacii-u): «Статус
при этом не переводится в осмотрен… Ставится флаг»; «После повторного направления на осмотр просто разрешаем при
наличии завершенного осмотра сразу перевести в статус осмотрен». 04.12.2026 (сверка карточек, регионалов и
осмотрщиков): «Не ставится статус осмотрен. Ставится флаг».

Что ловит сценарий:
  * «Принять осмотр» у досрочно направленного объекта «В заполнении» ставит «Осмотрен»;
  * флаг не переходит в «Осмотр проведён досрочно»; объект остаётся в очереди регионала досрочным;
  * повторное «Принять осмотр» до обычного направления ставит «Осмотрен»;
  * после обычного направления «Принять осмотр» не ставит «Осмотрен», флаг теряется;
  * в приложении «Осмотр» нет пометки «Досрочно» у досрочного объекта.
"""
NAME = 'досрочный осмотр: приёмка ЦОД'

TOUCHES = ('app/kernel/earlyInspection.js', 'app/pages/inspection/results.js', 'app/kernel/inspections.js',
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
MSG = "() => ((document.querySelector('.ir-msg') || {}).textContent || '')"


def accept_all(t, pg, oc, ois):
    t.open('#/oc/civil/%s?tab=inspection' % oc, wait='.ir')
    for oi in ois:
        pg.click('[data-ir-sel="%s"]' % oi)
        t.wait_until("(id) => !!document.querySelector('.ir-det[data-oi=\"' + id + '\"]')", oi)
        if 'принят' not in pg.inner_text('.ir-nav-tbl tr.on'):
            pg.click('[data-ir-accept]')
            t.wait_until("() => /принят/.test(document.querySelector('.ir-nav-tbl tr.on').textContent)")
    pg.click('[data-ir-accept-all]')
    t.wait_until("() => /Осмотр|осмотр/.test((document.querySelector('.ir-msg') || {}).textContent || '')")
    return pg.evaluate(MSG)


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
    msg = accept_all(t, pg, oc, ois)
    st = pg.evaluate(STATE, [oc])
    t.ck(st['status'] == 'В заполнении', 'приёмка досрочного осмотра сменила статус: %s · %r' % (st, msg))
    t.ck(st['early'] == 'done' and st['done'] and not st['sent'], 'флаг не перешёл в «Осмотр проведён досрочно»: %s' % st)
    t.ck('проведён досрочно' in msg, 'сообщение приёмки не говорит о флаге: %r' % msg)
    sent = pg.evaluate("async ([id]) => (await import('./app/pages/inspection/tasks.js')).isEarlySent({ flags: (await import('./app/kernel/earlyInspection.js')).earlyFlags(%s) })" % REC, [oc])
    t.ck(sent is False, 'после приёмки объект остался досрочным в очереди регионала')

    # Повторное «Принять осмотр» до обычного направления — статус не трогает.
    pg.click('[data-ir-accept-all]')
    t.wait_until("() => /уже принят/.test((document.querySelector('.ir-msg') || {}).textContent || '')")
    st = pg.evaluate(STATE, [oc])
    t.ck(st['status'] == 'В заполнении', 'повторная приёмка поставила статус до направления: %s · %r' % (st, pg.evaluate(MSG)))

    # Обычное направление: приёмка ставит «Осмотрен», флаг остаётся.
    pg.evaluate("async ([id]) => { (await import('./app/kernel/statusStamp.js')).setRecStatus(%s, 'Направлен на осмотр'); }" % REC, [oc])
    msg = accept_all(t, pg, oc, ois)
    st = pg.evaluate(STATE, [oc])
    t.ck(st['status'] == 'Осмотрен', 'после направления приёмка не поставила «Осмотрен»: %s · %r' % (st, msg))
    t.ck(st['done'], 'флаг «Осмотр проведён досрочно» потерян после перевода в «Осмотрен»: %s' % st)
