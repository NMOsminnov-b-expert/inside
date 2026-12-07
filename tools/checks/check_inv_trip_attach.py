# -*- coding: utf-8 -*-
"""Опись без объекта — назначение и поездка осмотрщика; «Прикрепить к ОЦ» у карточки механизмов; сканы держат приёмку.

Задание графа tz-mehanizmy-kartochki-iz-opisi-osmotrschik-gruppiruet-cod-validiruet, решения пользователя 04.12.2026:
назначение описи без ОЦ — «Делаем» (у регионала — «Все описи» в «К назначению», пилюли «По каждому типу ОЦ»; у
осмотрщика — отдельная поездка по описи); «Добавь возможность прикрепить к ОЦ через кнопку в карточке» — «Уходит из
ОЦ», «Того же учреждения, либо к его подведу (грубо говоря по поддереву)»; приёмка — «На приемке нужны все ОИ. И да,
ждем» (сканы объекта без разбора держат «Принять осмотр»).

Что ловит сценарий:
  * у очереди регионала нет пилюли «Описи» или по ней нет строк описей; окно назначения описи не отмечает опись,
    назначение не даёт строке «выдана»; в заголовке группы описи считаются как ОИ;
  * у осмотрщика нет поездки по назначенной описи, она не «Опись — <учреждение>», не с описью в работе;
    законченная поездка не даёт карточку механизмов из группы;
  * окно «Прикрепить к ОЦ» предлагает ОЦ не из поддерева учреждения карточки или ТС и механизмы; после прикрепления
    в ОЦ нет ОИ механизмов с составом карточки, карточка остаётся в реестре «Оборудование» или без ссылки на ОЦ;
  * «Принять осмотр» проходит при скане объекта без разбора;
  * «Принять осмотр» проходит при неразобранном выявленном; отклонение проходит без причины; подтверждённое здание
    не становится ОИ состава (без буквы литеры, origin 'found') или отклонённое не уходит из черновиков.
"""
from ip_plan import open_pane

NAME = 'опись без объекта, прикрепление к ОЦ, приёмка ждёт сканов и выявленного'

TOUCHES = ('app/pages/inspections/*', 'app/pages/osmotr/data.js', 'app/pages/osmotr/osmotr.js', 'app/modules/mechanisms/attach.js',
           'app/modules/mechanisms/records.js', 'app/modules/mechanisms/view.js', 'app/modules/mechanisms/ctrl.js',
           'app/pages/inspection/results.js', 'app/kernel/scanQueue.js')

K = "await import('./app/kernel/inspections.js')"
I = "await import('./app/kernel/inventories.js')"
M = "(await import('./app/kernel/registry.js')).getType('mechanisms').records"
ME = 'Осминнов Н.'


def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1440, 'height': 900})
    t.open('#/', wait='body')
    pg.evaluate("async () => (await import('./app/kernel/session.js')).session.set({ person: 'Осминнов Н.', role: 'any' })")

    # --- Регионал: пилюля «Описи», назначение описи ---
    # Чистая опись: без назначений и отметок.
    inv = pg.evaluate("""async () => { const K = %s; const I = %s; const busy = new Set(K.allAssignments().flatMap((a) => a.inventories || []));
      const d = I.allInventories().find((x) => !busy.has(x.id) && !x.items.some((it) => I.markOf(x.id, it.id)));
      return d && { id: d.id, title: d.title }; }""" % (K, I))
    if not t.ck(inv, 'нет чистой описи (без назначений и отметок)'):
        return
    t.open('#/inspections', wait='[data-ip-type]')
    t.ck(pg.locator('[data-ip-type="inv"]').count() == 1, 'у очереди нет пилюли «Описи»')
    pg.click('[data-ip-type="inv"]')
    row = '[data-ip-row="inv|%s"]' % inv['id']
    t.ck(t.wait_for(row), 'по пилюле «Описи» нет строки чистой описи %s' % inv['id'])
    t.ck(pg.evaluate("() => [...document.querySelectorAll('[data-ip-row]')].every((r) => r.dataset.ipRow.startsWith('inv|'))"),
         'по пилюле «Описи» в очереди не только описи')
    heads = pg.evaluate("() => [...document.querySelectorAll('.ip-grp')].map((x) => x.textContent).join(' | ')")
    t.ck('свободных ОИ' not in heads, 'в заголовке группы описей — «свободных ОИ»: %r' % heads[:200])
    pg.click(row + ' td:nth-child(3)')
    open_pane(t, pg)
    t.ck(t.wait_for('[data-ip-f-inv="%s"]:checked' % inv['id']), 'окно назначения описи не отмечает опись')
    pg.select_option('[data-ip-f-person]', ME)
    pg.click('[data-ip-f-ok]')
    t.ck(t.wait_until("([sel]) => /выдана: Осминнов/.test((document.querySelector(sel) || {}).textContent || '')", [row]),
         'после назначения у строки описи нет «выдана: Осминнов Н.»')
    a = pg.evaluate("async ([id]) => { const K = %s; const x = K.allAssignments().find((y) => y.typeId === 'inv' && y.ocId === id && y.state !== 'removed'); return x && { id: x.id, inv: x.inventories, person: x.person }; }" % K, [inv['id']])
    t.ck(a and a['inv'] == [inv['id']] and a['person'] == ME, 'назначение описи не то: %s' % a)

    # --- Осмотрщик: поездка по описи, конец — карточка из группы ---
    trip = pg.evaluate("""async ([id, me]) => { const d = await import('./app/pages/osmotr/data.js');
      const o = d.myObjects(me).find((x) => x.id === 'inv|' + id);
      return o && { title: o.title, entity: o.entity, label: o.typeLabel, inv: o.inventories.map((x) => x.id), ois: o.ois.length }; }""", [inv['id'], ME])
    t.ck(trip, 'у осмотрщика нет поездки по описи')
    if trip:
        t.ck(trip['title'].startswith('Опись — ') and trip['label'] == 'Опись' and trip['entity'] == 'inventory', 'поездка по описи не та: %s' % trip)
        t.ck(trip['inv'] == [inv['id']] and trip['ois'] == 0, 'в поездке по описи не опись или есть ОИ: %s' % trip)
    t.open('#/osmotr?v=obj&id=' + 'inv%7C' + inv['id'], wait='.om-app')
    t.ck(t.wait_for('[data-finish-ask]'), 'у поездки по описи нет «Осмотр закончен»')
    pg.evaluate("""async ([id, aid, me]) => { const I = %s; const d = I.inventoryById(id);
      d.items.slice(0, 2).forEach((it) => I.markItem(id, it.id, { state: 'seen', group: 'Группа проверки' }, { by: me, assignId: aid })); }""" % I, [inv['id'], a['id'] if a else '', ME])
    pg.click('[data-finish-ask]')
    pg.click('[data-finish]')
    t.ck(t.wait_until("async ([id]) => (%s).allRecords().some((r) => r.src && r.src.invId === id && r.src.group === 'Группа проверки' && r.mech.mechanisms.length === 2)" % M, [inv['id']]),
         'законченная поездка по описи не дала карточку группы с двумя позициями')

    # --- «Прикрепить к ОЦ» ---
    card = pg.evaluate("async ([id]) => { const r = (%s).allRecords().find((x) => x.src && x.src.invId === id && x.src.group === 'Группа проверки'); return r && { id: r.id, inst: r.institution, podved: r.podved || '' }; }" % M, [inv['id']])
    if not t.ck(card, 'нет карточки для прикрепления'):
        return
    live0 = pg.evaluate("async () => (%s).totalCount()" % M)
    t.open('#/oc/mechanisms/%s' % card['id'], wait='[data-mech-attach]')
    pg.click('[data-mech-attach]')
    t.wait_for('.mu-att-pop')
    rows = pg.evaluate("() => [...document.querySelectorAll('.mu-att-pop [data-mu-att]')].map((b) => b.dataset.muAtt)")
    t.ck(rows, 'окно «Прикрепить к ОЦ» пустое — у учреждения %s нет ОЦ с ОИ механизмов' % card)
    t.ck(all(not r.startswith(('vehicle|', 'mechanisms|')) for r in rows), 'окно предлагает ТС или механизмы: %s' % rows)
    bad = pg.evaluate("""async ([rows, inst, podved]) => { const R = await import('./app/kernel/registry.js'); const N = await import('./app/kernel/institutions.js');
      const name = podved || inst; const node = N.allNodes().find((n) => n.name === name && (!podved || (N.pathOf(n.id)[1] || {}).name === inst));
      const ok = new Set(N.subtreeOf(node.id).map((n) => n.name));
      return rows.filter((k) => { const [t, id] = k.split('|'); const r = R.getType(t).records.loadRecord(id); return !(r.institution === inst && (ok.has(r.podved || r.institution))); }); }""", [rows, card['inst'], card['podved']])
    t.ck(not bad, 'окно предлагает ОЦ не из поддерева учреждения карточки: %s' % bad)
    if not rows:
        return
    pg.click('.mu-att-pop [data-mu-att="%s"]' % rows[0])
    pg.click('[data-mu-att-go]')
    typeId, ocId = rows[0].split('|')
    t.ck(t.wait_until("([h]) => location.hash.startsWith(h)", ['#/oc/%s/%s' % (typeId, ocId)]), 'после прикрепления нет перехода в ОЦ')
    res = pg.evaluate("""async ([cid, t, id]) => { const R = await import('./app/kernel/registry.js'); const M = R.getType('mechanisms').records;
      const rec = R.getType(t).records.loadRecord(id); const oi = (rec.oi || []).find((o) => o.from && o.from.ocId === cid);
      return { oi: oi && { card: oi.card, units: oi.mechanisms.length }, att: M.loadRecord(cid).attached || null, live: M.totalCount() }; }""", [card['id'], typeId, ocId])
    t.ck(res['oi'] == {'card': 'mech', 'units': 2}, 'в ОЦ нет ОИ механизмов с составом карточки: %s' % res)
    t.ck(res['att'] and res['att']['ocId'] == ocId, 'у карточки нет отметки, к какому ОЦ прикреплена: %s' % res)
    t.ck(res['live'] == live0 - 1, 'карточка осталась в реестре «Оборудование»: было %s, стало %s' % (live0, res['live']))
    t.open('#/oc/mechanisms/%s' % card['id'], wait='[data-oc-head]')
    t.ck(pg.locator('a[href="#/oc/%s/%s"]' % (typeId, ocId)).count() >= 1, 'у прикреплённой карточки нет ссылки на ОЦ')
    t.ck(pg.locator('[data-mech-attach]').count() == 0, 'у прикреплённой карточки осталась кнопка «Прикрепить к ОЦ»')

    # --- Скан без разбора держит «Принять осмотр» ---
    oc = pg.evaluate("""async () => { const R = await import('./app/kernel/registry.js'); const K = %s; const T = await import('./app/pages/inspection/tasks.js');
      const IR = await import('./app/kernel/inspectionResults.js'); const t = R.getType('civil');
      const s = t.records.queryRecords({ filter: { status: ['Удостоверен по документам'] }, offset: 0, limit: 400 }).rows.find((x) => !K.assignmentsOf('civil', x.id, { live: false }).length);
      if (!s) return null; const rec = t.records.loadRecord(s.id);
      K.assign({ typeId: 'civil', ocId: s.id, person: 'Айдай' });
      T.ownOis(rec).forEach((o) => IR.setReview('civil', s.id, o.id, { state: 'accepted', by: 'проверка' }));
      IR.addResultScan('civil', s.id, [new File([new Uint8Array([137, 80, 78, 71])], 'скан.png', { type: 'image/png' })], { title: 'Акт проверки', by: 'Айдай' });
      return s.id; }""" % K)
    if not t.ck(oc, 'нет нежилого здания «Удостоверен по документам» без назначений'):
        return
    t.open('#/oc/civil/%s?tab=inspection' % oc, wait='.ir')
    pg.click('[data-ir-accept-all]')
    t.ck(t.wait_until("() => /после разбора сканов/.test((document.querySelector('.ir-msg') || {}).textContent || '')"),
         '«Принять осмотр» не остановлен сканом без разбора: %r' % (pg.inner_text('.ir-msg') if pg.locator('.ir-msg').count() else ''))
    st = pg.evaluate("async ([id]) => (await import('./app/kernel/registry.js')).getType('civil').records.loadRecord(id).status", [oc])
    t.ck(st != 'Осмотрен', 'ОЦ «Осмотрен» при скане без разбора')

    # --- Выявленное: приёмка ждёт разбора; подтвердить — ОИ состава, отклонить — с причиной ---
    f = pg.evaluate("""async () => { const R = await import('./app/kernel/registry.js'); const K = %s; const T = await import('./app/pages/inspection/tasks.js');
      const IR = await import('./app/kernel/inspectionResults.js'); const t = R.getType('civil');
      const s = t.records.queryRecords({ filter: { status: ['Удостоверен по документам'] }, offset: 0, limit: 400 }).rows.find((x) => !K.assignmentsOf('civil', x.id, { live: false }).length);
      if (!s) return null;
      K.assign({ typeId: 'civil', ocId: s.id, person: 'Айдай' });
      T.ownOis(t.records.loadRecord(s.id)).forEach((o) => IR.setReview('civil', s.id, o.id, { state: 'accepted', by: 'проверка' }));
      const f1 = T.addFoundOi('civil', s.id, { cat: 'prod', name: 'Склад у ворот', by: 'Айдай' });
      const f2 = T.addFoundOi('civil', s.id, { cat: 'other', name: 'Навес', by: 'Айдай' });
      K.finishWork('Айдай', 'civil', s.id, true);
      return { oc: s.id, f1: f1.id, f2: f2.id }; }""" % K)
    if not t.ck(f, 'нет второго нежилого здания «Удостоверен по документам» без назначений'):
        return
    t.open('#/oc/civil/%s?tab=inspection' % f['oc'], wait='.ir')
    msg = "() => (document.querySelector('.ir-msg') || {}).textContent || ''"
    pg.click('[data-ir-accept-all]')
    t.ck(t.wait_until("() => /после разбора выявленного/.test((document.querySelector('.ir-msg') || {}).textContent || '')"),
         '«Принять осмотр» не остановлен неразобранным выявленным: %r' % pg.evaluate(msg))
    pg.click('[data-ir-sel="%s"]' % f['f1'])
    t.ck(t.wait_for('[data-ir-found-ok]'), 'у выявленного нет «Подтвердить»')
    pg.click('[data-ir-found-ok]')
    t.ck(t.wait_until("() => /подтверждено/.test((document.querySelector('.ir-msg') || {}).textContent || '')"), 'подтверждение выявленного без отклика')
    pg.click('[data-ir-sel="%s"]' % f['f2'])
    pg.click('[data-ir-found-no]')
    pg.click('[data-ir-found-no-go]')
    t.ck(t.wait_until("() => /Укажите причину/.test((document.querySelector('.ir-msg') || {}).textContent || '')"), 'отклонение без причины не остановлено')
    pg.fill('[data-ir-reason]', 'Временный навес')
    pg.click('[data-ir-found-no-go]')
    t.ck(t.wait_until("() => /отклонено/.test((document.querySelector('.ir-msg') || {}).textContent || '')"), 'отклонение выявленного без отклика')
    res = pg.evaluate("""async ([oc, f1, f2]) => { const R = await import('./app/kernel/registry.js'); const IR = await import('./app/kernel/inspectionResults.js');
      const rec = R.getType('civil').records.loadRecord(oc); const r = IR.resultsOf('civil', oc); const oi = (rec.oi || []).find((o) => o.id === f1);
      return { oi: oi && { card: oi.card, letter: oi.letter || '', origin: oi.origin }, found: r.found.length,
        rej: (r.foundDecided || []).filter((x) => x.id === f2).map((x) => [x.decision.state, x.decision.reason]) }; }""", [f['oc'], f['f1'], f['f2']])
    t.ck(res['oi'] == {'card': 'building', 'letter': '', 'origin': 'found'}, 'подтверждённое здание не стало ОИ состава: %s' % res)
    t.ck(res['found'] == 0, 'разобранное осталось в черновиках выявленного: %s' % res)
    t.ck(res['rej'] == [['rejected', 'Временный навес']], 'отклонение не записано с причиной: %s' % res)
    pg.click('[data-ir-accept-all]')
    t.ck(t.wait_until("() => /Не приняты/.test((document.querySelector('.ir-msg') || {}).textContent || '')"),
         'после разбора «Принять осмотр» не просит принять ОИ из выявленного: %r' % pg.evaluate(msg))
