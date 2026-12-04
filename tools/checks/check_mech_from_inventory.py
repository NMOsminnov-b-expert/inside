# -*- coding: utf-8 -*-
"""Карточки механизмов из групп описи после осмотра; шкала ОЦ механизмов с «Осмотрен».

Задание графа tz-mehanizmy-kartochki-iz-opisi-osmotrschik-gruppiruet-cod-validiruet: пользователь 23.11.2026
«Сгруппированные папки переводятся в карточки и направляются в ЦОД»; 04.12.2026 «Карточки появляются на экране
оборудования (раздел) после осмотра», «фото забираются из группы», шкала — с «Осмотрен», поля из описи — только
чтение, ручное заведение — запасным путём.

Что ловит сценарий:
  * законченное назначение с описью не даёт карточку группы, или карточка не «Осмотрен», не с учреждением описи,
    без ссылок на строки описи и без снимков группы;
  * позиция вне групп попадает в карточку;
  * повторный осмотр плодит вторую карточку той же группы, не дописывает новую позицию или возвращает позицию,
    которую ЦОД убрал из карточки;
  * шкала ОЦ механизмов не с «Осмотрен» (или шкала других типов задета); наименование из описи правится;
  * возврат на доосмотр ставит ОЦ механизмов «Направлен на осмотр» — статус не из его шкалы;
  * заведённая вручную карточка — не с начала шкалы;
  * демо-данные (04.12.2026 «пара чистых описей, несколько карточек с описями и карточками»): нет карточек из
    демо-осмотра описей, они не «Осмотрен», нет двух чистых описей или нет описи «в работе»; при выключенном
    тумблере «Тестовые данные» видны демо-карточки или демо-отметки описей;
  * блок «Опись» карточки: место позиции не то (эта / другая карточка со ссылкой / вне карточки); «В эту карточку»
    не берёт позицию вне карточки со снимком или копирует, а не переносит позицию из другой карточки; «В новую
    карточку» даёт не «Осмотрен», не того учреждения, оставляет позицию в прежней или теряет снимки.
"""
NAME = 'механизмы: карточки из описи'

TOUCHES = ('app/modules/mechanisms/*', 'app/kernel/status/*', 'app/kernel/inspectionsDemo.js', 'app/kernel/testData.js', 'app/kernel/ocHead.js', 'app/kernel/inspections.js',
           'app/kernel/inventories.js')

WHO = 'Айдай'
K = "await import('./app/kernel/inspections.js')"
I = "await import('./app/kernel/inventories.js')"
M = "(await import('./app/kernel/registry.js')).getType('mechanisms').records"
CARDS = "async ([key]) => { const M = %s; return M.allRecords().filter((r) => r.src && r.src.key === key).map((r) => ({ id: r.id, status: r.status, institution: r.institution, podved: r.podved, units: r.mech.mechanisms.map((u) => ({ item: (u.src || {}).itemId, name: u.name, photos: (r.mech.photos || {})[u.id] || 0 })) })); }" % M


def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1440, 'height': 900})
    t.open('#/', wait='body')
    pg.evaluate("async () => (await import('./app/kernel/session.js')).session.set({ person: 'Осминнов Н.', role: 'any' })")

    # Демо: карточки из демо-осмотра описей — все «Осмотрен»; описи всех трёх этапов.
    t.wait_until("async () => (%s).allRecords().some((r) => r.src && r.src.demo)" % M)
    demo = pg.evaluate("""async () => { const K = %s; const I = %s; const M = %s;
      const cards = M.allRecords().filter((r) => r.src && r.src.demo);
      const by = (d) => K.allAssignments().filter((a) => (a.inventories || []).includes(d.id));
      const stage = (d) => { const a = by(d); const marked = d.items.some((it) => I.markOf(d.id, it.id));
        return !a.length && !marked ? 'чистая' : a.some((x) => x.state === 'done') ? 'осмотрена' : marked ? 'в работе' : 'назначена'; };
      return { cards: cards.length, statuses: [...new Set(cards.map((r) => r.status))], units: cards.every((r) => r.mech.mechanisms.length >= 2),
        stages: I.allInventories().map(stage) }; }""" % (K, I, M))
    t.ck(demo['cards'] >= 3, 'карточек из демо-осмотра описей меньше трёх: %s' % demo)
    t.ck(demo['statuses'] == ['Осмотрен'], 'карточки из демо-осмотра не все «Осмотрен»: %s' % demo['statuses'])
    t.ck(demo['units'], 'в карточке из демо-осмотра меньше двух позиций описи')
    st = demo['stages']
    t.ck(st.count('чистая') >= 2 and 'в работе' in st and 'осмотрена' in st, 'этапы демо-описей не все: %s' % st)

    # Чистая опись (демо-генератор оставляет такие: без назначений и отметок) и нежилое здание её учреждения без назначений.
    found = pg.evaluate("""async () => { const R = await import('./app/kernel/registry.js'); const K = %s; const I = %s;
      const busy = new Set(K.allAssignments().flatMap((a) => a.inventories || []));
      const t = R.getType('civil');
      const recs = t.records.queryRecords({ filter: {}, offset: 0, limit: 800 }).rows.map((s) => t.records.loadRecord(s.id)).filter(Boolean)
        .filter((r) => !K.assignmentsOf('civil', r.id, { live: false }).length);
      for (const d of I.allInventories()) {
        if (busy.has(d.id) || d.items.some((it) => I.markOf(d.id, it.id))) continue;
        const r = recs.find((x) => I.inventoriesForRecord(x).some((v) => v.id === d.id));
        if (r) return [d.id, r.id]; }
      return null; }""" % (K, I))
    if not t.ck(found, 'нет чистой описи с нежилым зданием её учреждения без назначений'):
        return
    INV, oc = found
    items = pg.evaluate("async (inv) => (%s).inventoryById(inv).items.slice(0, 4).map((x) => ({ id: x.id, name: x.name }))" % I, INV)
    k1, k2, k3, k4 = [x['id'] for x in items]

    # Регионал назначает объект с описью; осмотрщик собирает k1 и k2 в одну карточку со снимками, k3 — осмотрена вне групп.
    aid = pg.evaluate("""async ([oc, who, inv, k1, k2, k3]) => { const K = %s; const I = %s;
      const a = K.assign({ typeId: 'civil', ocId: oc, person: who, inventories: [inv] });
      const png = () => new File([new Uint8Array([137, 80, 78, 71])], 'p.png', { type: 'image/png' });
      [k1, k2].forEach((k) => { I.addItemPhoto(inv, k, png(), { by: who, assignId: a.id });
        I.markItem(inv, k, { state: 'seen', group: 'g-ck' }, { by: who, assignId: a.id }); });
      I.markItem(inv, k2, { cond: 'Нерабочее' }, { by: who, assignId: a.id });
      I.addItemPhoto(inv, k3, png(), { by: who, assignId: a.id });
      I.markItem(inv, k3, { state: 'seen' }, { by: who, assignId: a.id });
      K.finishWork(who, 'civil', oc, true); return a.id; }""" % (K, I), [oc, WHO, INV, k1, k2, k3])
    key = '%s|g-ck' % INV
    t.wait_until("async (key) => (%s).allRecords().some((r) => r.src && r.src.key === key)" % M, key)
    cards = pg.evaluate(CARDS, [key])
    t.ck(len(cards) == 1, 'группа дала не одну карточку: %s' % cards)
    c = cards[0]
    t.ck(c['status'] == 'Осмотрен', 'карточка из описи не «Осмотрен»: %s' % c)
    inv = pg.evaluate("async (i) => { const v = (%s).inventoryById(i); return { institution: v.institution, podved: v.podved }; }" % I, INV)
    t.ck(c['institution'] == inv['institution'] and c['podved'] == inv['podved'], 'учреждение карточки не из описи: %s / %s' % (c, inv))
    t.ck(sorted(u['item'] for u in c['units']) == sorted([k1, k2]), 'состав карточки не группа осмотрщика: %s' % c['units'])
    t.ck(all(u['photos'] == 1 for u in c['units']), 'снимки группы не перешли в карточку: %s' % c['units'])
    names = {x['id']: x['name'] for x in items}
    t.ck(all(u['name'] == names[u['item']] for u in c['units']), 'наименование единицы не из описи: %s' % c['units'])
    state = pg.evaluate("async ([id, k]) => (%s).loadRecord(id).mech.mechanisms.find((u) => u.src.itemId === k).state" % M, [c['id'], k2])
    t.ck(state == 'Нерабочее', '«Нерабочее» из отметки не перешло в состояние единицы: %r' % state)
    outside = pg.evaluate("async ([k]) => (%s).allRecords().some((r) => (r.mech.mechanisms || []).some((u) => u.src && u.src.itemId === k))" % M, [k3])
    t.ck(outside is False, 'позиция вне групп попала в карточку')

    # Карточка: шкала с «Осмотрен», наименование из описи — только чтение, подпись «Из описи».
    t.open('#/oc/mechanisms/%s' % c['id'], wait='.st-flow')
    steps = pg.evaluate("() => [...document.querySelectorAll('.st-line .st-step .st-lbl')].map((x) => x.textContent.trim())")
    t.ck(steps[:1] == ['Осмотрен'] and len(steps) == 6, 'шкала ОЦ механизмов не с «Осмотрен»: %s' % steps)
    t.ck(pg.evaluate("() => !!document.querySelector('[data-mu-name][readonly]') && !!document.querySelector('[data-mu-cost][readonly]')"),
         'наименование или стоимость из описи правятся в карточке')
    t.ck('Из описи' in (pg.evaluate("() => (document.querySelector('[data-mu-src]') || {}).textContent || ''")), 'нет подписи «Из описи»')
    t.open('#/oc/civil/%s' % oc, wait='.st-flow')
    n = pg.evaluate("() => document.querySelectorAll('.st-line .st-step').length")
    t.ck(n == 9, 'шкала нежилого здания задета: шагов %s' % n)

    # Повторный осмотр: ЦОД убрал k1 из карточки, осмотрщик добавил k4 в группу — карточка та же, k1 не вернулся.
    pg.evaluate("""async ([id, aid, inv, k1, k4, who]) => { const K = %s; const I = %s; const M = %s;
      const r = M.loadRecord(id); r.mech.mechanisms = r.mech.mechanisms.filter((u) => u.src.itemId !== k1);
      K.setAssignState(aid, 'progress');
      I.markItem(inv, k4, { state: 'seen', group: 'g-ck' }, { by: who, assignId: aid });
      K.setAssignState(aid, 'done'); }""" % (K, I, M), [c['id'], aid, INV, k1, k4, WHO])
    t.wait_until("async ([key, k4]) => (%s).allRecords().some((r) => r.src && r.src.key === key && r.mech.mechanisms.some((u) => u.src && u.src.itemId === k4))" % M, [key, k4])
    cards = pg.evaluate(CARDS, [key])
    t.ck(len(cards) == 1, 'повторный осмотр завёл вторую карточку группы: %s' % cards)
    t.ck(sorted(u['item'] for u in cards[0]['units']) == sorted([k2, k4]), 'повторный осмотр: состав не тот (убранная ЦОД позиция вернулась?): %s' % cards[0]['units'])

    # Блок «Опись» (ЦОД правит состав по описи): k3 «вне карточки» — в эту карточку со снимком; k1, убранная ЦОД,
    # — тоже; затем k2 выделяется в новую карточку того же учреждения, позиция переезжает, а не копируется.
    k5 = pg.evaluate("async (inv) => (%s).inventoryById(inv).items[4].id" % I, INV)
    t.open('#/oc/mechanisms/%s' % c['id'], wait='#q-mech-inv')
    pg.evaluate("(inv) => { const s = document.querySelector('[data-mi-inv]'); if (s && s.value !== inv) { s.value = inv; s.dispatchEvent(new Event('change')); } }", INV)
    t.wait_until("() => document.querySelectorAll('#q-mech-inv [data-mi-sel]').length > 0")
    place = pg.evaluate("([k2, k3]) => [k2, k3].map((k) => { const tr = document.querySelector('[data-mi-sel=\"' + k + '\"]').closest('tr'); return tr.lastElementChild.textContent.trim(); })", [k2, k3])
    t.ck(place == ['в этой карточке', 'вне карточки'], 'место позиций в блоке «Опись» не то: %s' % place)
    for k in (k3, k1):
        pg.click('[data-mi-sel="%s"]' % k)
        t.wait_until("(k) => { const c = document.querySelector('[data-mi-sel=\"' + k + '\"]'); return c && c.checked; }", k)
    pg.click('[data-mi-take]')
    t.wait_until("async ([id, k]) => (%s).loadRecord(id).mech.mechanisms.some((u) => u.src && u.src.itemId === k)" % M, [c['id'], k3])
    got = pg.evaluate("async ([id, k3]) => { const r = (%s).loadRecord(id); const u = r.mech.mechanisms.find((x) => x.src && x.src.itemId === k3); return { items: r.mech.mechanisms.map((x) => (x.src || {}).itemId), photos: (r.mech.photos || {})[u.id] || 0 }; }" % M, [c['id'], k3])
    t.ck(sorted(got['items']) == sorted([k1, k2, k3, k4]), '«В эту карточку»: состав не тот: %s' % got['items'])
    t.ck(got['photos'] == 1, 'позиция «вне карточки» пришла без снимка отметки: %s' % got)
    # Перенос из другой карточки: k5 — в отдельной ручной карточке, затем берётся сюда.
    other = pg.evaluate("""async ([inv, k5]) => { const M = %s; const F = await import('./app/modules/mechanisms/fromInventory.js');
      const r = M.createRecord(); F.takeItems({ allRecords: M.allRecords, createRecord: M.createRecord }, r, inv, [k5]); return r.id; }""" % M, [INV, k5])
    t.open('#/oc/mechanisms/%s' % other, wait='#q-mech-inv')
    t.open('#/oc/mechanisms/%s' % c['id'], wait='#q-mech-inv')
    link = pg.evaluate("(k) => { const a = document.querySelector('[data-mi-sel=\"' + k + '\"]').closest('tr').querySelector('a'); return a ? a.getAttribute('href') : ''; }", k5)
    t.ck(link == '#/oc/mechanisms/%s' % other, 'позиция в другой карточке без ссылки на неё: %r' % link)
    pg.click('[data-mi-sel="%s"]' % k5)
    pg.wait_for_selector('[data-mi-take]:not([disabled])')
    pg.click('[data-mi-take]')
    t.wait_until("async ([id, k]) => (%s).loadRecord(id).mech.mechanisms.some((u) => u.src && u.src.itemId === k)" % M, [c['id'], k5])
    left = pg.evaluate("async ([o, k]) => (%s).loadRecord(o).mech.mechanisms.filter((u) => u.src && u.src.itemId === k).length" % M, [other, k5])
    t.ck(left == 0, 'перенос из другой карточки оставил позицию и там')
    # В новую карточку.
    pg.click('[data-mi-sel="%s"]' % k2)
    pg.wait_for_selector('[data-mi-split]')
    pg.click('[data-mi-split]')
    t.wait_until("async ([id, k]) => (%s).allRecords().some((r) => r.id !== id && r.src && r.src.from === id && r.mech.mechanisms.some((u) => u.src && u.src.itemId === k))" % M, [c['id'], k2])
    sp = pg.evaluate("""async ([id, k]) => { const M = %s; const n = M.allRecords().find((r) => r.src && r.src.from === id);
      const o = M.loadRecord(id); return { status: n.status, inst: n.institution === o.institution && n.podved === o.podved,
        stay: o.mech.mechanisms.some((u) => u.src && u.src.itemId === k), photos: Object.keys(n.mech.photos || {}).length }; }""" % M, [c['id'], k2])
    t.ck(sp['status'] == 'Осмотрен' and sp['inst'], 'новая карточка не «Осмотрен» или не того учреждения: %s' % sp)
    t.ck(not sp['stay'], 'выделенная позиция осталась и в прежней карточке')
    t.ck(sp['photos'] == 1, 'выделенная позиция ушла без снимков: %s' % sp)

    # Возврат на доосмотр ОЦ механизмов — статус остаётся в его шкале.
    # Осмотр самой карточки (досмотр на месте) заводится здесь: демо таких назначений не даёт — ОЦ механизмов
    # приходит из описи уже осмотренным.
    back = pg.evaluate("""async ([id, who]) => { const K = %s; const M = %s;
      K.assign({ typeId: 'mechanisms', ocId: id, person: who }); K.finishWork(who, 'mechanisms', id, true);
      K.returnOis('mechanisms', id, ['mech'], 'проверка'); return M.loadRecord(id).status; }""" % (K, M), [c['id'], WHO])
    t.ck(back == 'Осмотрен', 'возврат на доосмотр увёл ОЦ механизмов из шкалы: %r' % back)

    # Ручная карточка — запасной путь, с начала шкалы.
    st = pg.evaluate("async () => { const M = %s; const r = M.createRecord(); const s = r.status; M.takeRecord(r.id); return s; }" % M)
    t.ck(st == 'Осмотрен', 'заведённая вручную карточка не с «Осмотрен»: %r' % st)

    # Тумблер «Тестовые данные» выключен: демо-карточек и демо-отметок нет — описи чистые.
    pg.evaluate("() => localStorage.setItem('inside.testData', 'off')")
    pg.reload()
    pg.wait_for_selector('body')
    off = pg.evaluate("""async () => { const I = %s; const M = %s;
      const rows = M.queryRecords({ filter: {}, offset: 0, limit: 500 }).rows.map((s) => M.loadRecord(s.id)).filter(Boolean);
      return { cards: rows.filter((r) => r.src && r.src.demo).length,
        marks: I.allInventories().filter((d) => d.items.some((it) => { const m = I.markOf(d.id, it.id); return m && String(m.assignId).startsWith('demo-'); })).map((d) => d.id) }; }""" % (I, M))
    pg.evaluate("() => localStorage.removeItem('inside.testData')")
    t.ck(off['cards'] == 0, 'при выключенных тестовых данных видны карточки из демо-осмотра: %s' % off)
    t.ck(not off['marks'], 'при выключенных тестовых данных у описей демо-отметки: %s' % off['marks'])
