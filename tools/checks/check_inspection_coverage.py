# -*- coding: utf-8 -*-
"""Покрытие осмотров: каждый тип ОЦ × каждый вид ОИ — от схемы полей осмотра до
вкладки «Результаты осмотра» у ЦОД.

Указание пользователя 02.11.2026: «Все карточки имеют осмотры, все подключено и
работает корректно… тщательно проверяй каждый тип ОЦ и ОИ. Включая движимое и
оборудование».

Для каждого типа ОЦ (жилой дом, квартира, нежилое здание, участок, ТС,
механизмы и оборудование) и каждого вида ОИ, который в нём встречается
(строение, квартира, участок, механизмы, ТС; у ТС-ОЦ и механизмов-ОЦ — сама
запись), сценарий:
  * берёт схему полей осмотра этого ОИ (pages/inspection/form.js) — поля есть;
  * вносит значения (до трёх полей: выбор — первым вариантом, число — 3) и
    снимок, завершает осмотр;
  * открывает карточку ОЦ у ЦОД: закладка «С осмотров» есть (с 14.12.2026 вместо
    вкладки «Результаты осмотра»; у механизмов-ОЦ — по-прежнему вкладка), у каждого
    ОИ — свой раздел с внесёнными значениями и снимком, осмотр сдан (в шапке —
    «Удостоверить после осмотра»).
Механизмов-ОЦ в демо нет — запись заводится в сценарии. Форму у осмотрщика
сценарий прежде открывал на экране #/insp; экран убран 16.11.2026, осмотрщики
работают в приложении «Осмотр» (его проверяет веб-страница осмотрщика, check_osmotr_web*.py).
"""
from card_review import BOX, open_review, close_review, open_section, section, reopen

NAME = 'осмотры: все типы ОЦ и ОИ'

TOUCHES = (
    'app/pages/inspection/*', 'app/kernel/inspectionTab.js', 'app/kernel/ocHead.js', 'app/kernel/inspections.js',
    'app/kernel/inspectionResults.js', 'app/kernel/fieldSchema.js', 'app/kernel/registry.js',
    'app/modules/*/card/ocCard.view.js', 'app/modules/*/index.js', 'app/modules/*/data/seed.js',
    'app/modules/vehicle/view.js', 'app/modules/mechanisms/view.js', 'app/modules/mechanisms/records.js',
    'app/modules/*/records.js', 'app/modules/mechanisms/form/model.js',
)

INSP = 'Айдай'

# Внести значения во все ОИ записи и завершить осмотр — в странице.
FILL = """async ([ty, id, who]) => {
  const R = await import('./app/kernel/registry.js'); const K = await import('./app/kernel/inspections.js');
  const I = await import('./app/kernel/inspectionResults.js'); const S = await import('./app/kernel/fieldSchema.js');
  const F = await import('./app/pages/inspection/form.js'); const T = await import('./app/pages/inspection/tasks.js');
  const rec = R.getType(ty).records.loadRecord(id);
  // Осмотр одного осмотрщика: прежние (демо) назначения записи сняты — иначе приёмка ждёт и их осмотрщиков.
  K.assignmentsOf(ty, id).forEach((a) => K.unassign(a.id));
  K.assign({ typeId: ty, ocId: id, person: who });
  const out = [];
  for (const oi of T.ownOis(rec)) {
    const fields = F.allFields(ty, oi).filter((f) => f.key && (!f.visible || typeof f.visible !== 'function'));
    const vals = I.valuesOf(ty, id, oi.id); let n = 0;
    for (const f of fields) {
      if (n >= 3) break;
      const opts = Array.isArray(f.opts) ? f.opts.filter((o) => typeof o === 'string' && o) : [];
      const v = opts.length ? (f.multi ? [opts[0]] : opts[0]) : '3';
      S.setValue(vals, f.key, v); n += 1;
    }
    I.addResultPhoto(ty, id, new File([new Uint8Array([137, 80, 78, 71])], 'снимок.png', { type: 'image/png' }), { oiId: oi.id, cat: 'Прочее', at: new Date().toISOString() });
    out.push({ id: oi.id, card: oi.card, label: T.oiLabel(oi), fields: F.allFields(ty, oi).length, filled: n });
  }
  I.saveResults(); K.finishWork(who, ty, id, true);
  return out;
}"""

# По каждому типу ОЦ — записи, покрывающие все виды ОИ этого типа.
PICK = """async () => {
  const R = await import('./app/kernel/registry.js'); const T = await import('./app/pages/inspection/tasks.js');
  const K = await import('./app/kernel/inspections.js');
  const out = [];
  for (const t of R.sortedTypes()) {
    const rows = t.records.queryRecords({ filter: {}, offset: 0, limit: 100000 }).rows;
    const seen = new Set(); const picks = [];
    for (const s of rows) {
      const rec = t.records.loadRecord(s.id); if (!rec) continue;
      const kinds = T.ownOis(rec).map((o) => o.card);
      if (kinds.includes('movable')) out.movable = (out.movable || 0) + 1;
      if (!kinds.some((k) => !seen.has(k))) continue;
      kinds.forEach((k) => seen.add(k)); picks.push(s.id);
    }
    out.push({ ty: t.manifest.id, label: t.manifest.label, picks, kinds: [...seen] });
  }
  return { plan: out, movable: out.movable || 0 };
}"""


def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1600, 'height': 900})
    t.open('', wait='.reg-tr')

    # Механизмы-ОЦ: в демо нет — заводим.
    pg.click('.reg-create [data-dd-toggle]')
    pg.click('.reg-create [data-create="mechanisms"]')
    t.wait_until("() => location.hash.includes('mechanisms')")
    t.open('', wait='.reg-tr')

    got = pg.evaluate(PICK)
    plan = got['plan']
    # Прежний вид «movable» переводится при чтении записи (loadRecord, 04.11.2026) —
    # осмотры его видеть не должны.
    t.ck(got['movable'] == 0, 'записей с ОИ прежнего вида «movable» при чтении: %d' % got['movable'])
    want = {'residential-house': {'building', 'land'}, 'apartment': {'apartment'}, 'civil': {'building', 'mech', 'vehicle', 'land'},
            'land-plot': {'land'}, 'vehicle': {'vehicle'}, 'mechanisms': {'mech'}}
    for p in plan:
        t.ck(want.get(p['ty'], set()) <= set(p['kinds']), '%s: в данных нет видов ОИ %s (есть %s)' % (
            p['label'], sorted(want.get(p['ty'], set()) - set(p['kinds'])), p['kinds']))

    for p in plan:
        for oc in p['picks']:
            ty = p['ty']
            done = pg.evaluate(FILL, [ty, oc, INSP])
            t.ck(done, '%s %s: у записи нет ОИ для осмотра' % (p['label'], oc))
            # Схема полей осмотра каждого ОИ.
            for oi in done:
                t.ck(oi['fields'] > 0, '%s %s · %s: у формы осмотра нет полей' % (p['label'], oc, oi['label']))
            if ty == 'mechanisms':
                tab_check(t, pg, p, oc, done)
            else:
                card_check(t, pg, p, oc, done)


def card_check(t, pg, p, oc, done):
    """Закладка «С осмотров» карточки ОЦ: раздел каждого ОИ со значениями и снимком; ширины."""
    ty = p['ty']
    reopen(t, '#/oc/%s/%s' % (ty, oc))
    t.ck(pg.locator('[data-cr-certify]').count() == 1, '%s %s: осмотр не сдан — в шапке нет «Удостоверить после осмотра»' % (p['label'], oc))
    if not t.ck(open_review(t, '#/oc/%s/%s' % (ty, oc)), '%s %s: нет закладки «С осмотров»' % (p['label'], oc)):
        return
    for oi in done:
        key = '%s|%s|%s' % (ty, oc, oi['id'])
        if not t.ck(open_section(t, key), '%s %s: нет ОИ «%s» в закладке' % (p['label'], oc, oi['label'])):
            continue
        sec = section(pg, key)
        rows, ph = sec.locator('.cr-row').count(), sec.locator('.cr-thumb').count()
        t.ck(rows >= min(oi['filled'], 1), '%s · %s: значения осмотра не показаны (%d из %d)' % (p['label'], oi['label'], rows, oi['filled']))
        t.ck(ph >= 1, '%s · %s: снимок не показан' % (p['label'], oi['label']))
    # Узкая и широкая ширина — у каждого типа ОЦ.
    for w in (760, 1920):
        pg.set_viewport_size({'width': w, 'height': 900})
        t.wait_until("() => document.scrollingElement.scrollWidth <= document.scrollingElement.clientWidth")
        m = pg.evaluate("""() => { const d = document.scrollingElement;
          const cut = [...document.querySelectorAll('#drawerNotes .cr .cr-sec-t, #drawerNotes .cr .cr-row-l, #drawerNotes .cr .btn')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim().slice(0, 30));
          return { hscroll: d.scrollWidth > d.clientWidth, cut }; }""")
        t.ck(not m['hscroll'] and not m['cut'], '%s %s, %d: вбок или обрезано: %s' % (p['label'], oc, w, m))
    pg.set_viewport_size({'width': 1600, 'height': 900})
    close_review(t)


def tab_check(t, pg, p, oc, done):
    """Механизмы-ОЦ: вкладка «Результаты осмотра» (приёмка по описи осталась во вкладке)."""
    ty = p['ty']
    t.open('#/oc/%s/%s?tab=inspection' % (ty, oc), wait='[data-oc-head]')
    t.ck(pg.locator('[data-tab="inspection"]').count() == 1, '%s %s: нет вкладки «Результаты осмотра»' % (p['label'], oc))
    t.ck(t.wait_until("() => !!document.querySelector('.ir')"), '%s %s: вкладка не открылась' % (p['label'], oc))
    items = pg.evaluate("() => [...document.querySelectorAll('.ir [data-ir-sel]')].map((b) => b.dataset.irSel)")
    for oi in done:
        t.ck(oi['id'] in items, '%s %s: нет ОИ «%s» в списке вкладки' % (p['label'], oc, oi['label']))
        if oi['id'] not in items:
            continue
        pg.click('.ir [data-ir-sel="%s"]' % oi['id'])
        t.wait_until("(id) => !!document.querySelector('.ir-det[data-oi=\"' + id + '\"]')", oi['id'])
        b = pg.evaluate("""(id) => { const c = document.querySelector('.ir-det[data-oi="' + id + '"]');
          return c && { dd: c.querySelectorAll('.ir-cmp td[data-l="На осмотре"]').length, ph: +(((document.querySelector('.viewer [data-vmode=photo]') || {}).textContent || '').replace(/\\D/g, '') || 0) }; }""", oi['id'])
        t.ck(b, '%s %s: подробности ОИ «%s» не открылись' % (p['label'], oc, oi['label']))
        if b:
            t.ck(b['dd'] >= min(oi['filled'], 1), '%s · %s: значения осмотра не показаны (%d из %d)' % (p['label'], oi['label'], b['dd'], oi['filled']))
            t.ck(b['ph'] >= 1, '%s · %s: снимок не показан' % (p['label'], oi['label']))
    t.ck('Осмотр закончен' in pg.inner_text('.ir'), '%s %s: осмотр не «закончен» во вкладке' % (p['label'], oc))
    # Узкая и широкая ширина — у каждого типа ОЦ.
    for w in (760, 1920):
        pg.set_viewport_size({'width': w, 'height': 900})
        m = pg.evaluate("""() => { const d = document.scrollingElement;
          const cut = [...document.querySelectorAll('.ir dt, .ir dd, .ir th, .ir td, .ir .card-head h3, .ir-rowbtn')].filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.trim().slice(0, 30));
          return { hscroll: d.scrollWidth > d.clientWidth, cut }; }""")
        t.ck(not m['hscroll'] and not m['cut'], '%s %s, %d: вбок или обрезано: %s' % (p['label'], oc, w, m))
    pg.set_viewport_size({'width': 1600, 'height': 900})
