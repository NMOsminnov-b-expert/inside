# -*- coding: utf-8 -*-
"""Планирование: порядок назначения «По объектам | По осмотрщику»; Бишкек и Чуйская область — одна зона.

Пользователь 05.12.2026: «Теперь у нас будет 2 режима. Сначала выбрать осмотрщика, потом учреждения на
назначения. 2 режим как сейчас. список -> осмотрщик (который для этого доступен по регионам)»;
«Если осмотрщик обитает в Бишкеке, то его и в область можно посылать… в выборе чуй и город обьединяем»;
учреждения — «Из областей осмотрщика». Граф: perestroyka-maketa-regionala-po-zametkam-05-12-2026-….

Что ловит сценарий:
  * зона подбора: Бишкек не подходит к Чуйской области (и наоборот) или подходит к чужой;
  * «По осмотрщику» без выбранного — не список осмотрщиков; число объектов у осмотрщика не по его
    областям с учётом зоны; поиск по фамилии не сужает список; режим и осмотрщик не в адресе;
  * выбран осмотрщик — нет строки «Осмотрщик … · подходит N из M» или N не по областям; в очереди
    объекты чужих областей; очередь не по учреждениям или остался выбор группировки; отметка группы
    не «объекты учреждения»;
  * пилюля «Все» считает всю очередь, а не очередь осмотрщика;
  * в панели не подставлен выбранный осмотрщик; в «Кого назначить» осмотрщики без области объекта;
  * отмечено учреждение целиком — в панели «многих» не подставлен осмотрщик;
  * «Показать все» не возвращает всю очередь и обратно;
  * «Назад» не возвращает к выбору осмотрщика; «×» не возвращает к выбору;
  * у осмотрщика без объектов в его областях — пустая очередь без объяснения (объект без области
    осмотрщику с областями не подходит, как и прежде в подборе на день);
  * «По объектам» подставляет в панель осмотрщика, выбранного раньше в «По осмотрщику»;
  * кнопка окна назначения при выбранном осмотрщике не «Назначить · Фамилия И.» (перестройка 05.12.2026);
  * выбор областей не объединяет Бишкек и Чуй (пользователь 05.12.2026: «В личной карточке просил тебя
    обьединить Бишкек и Чуй»): в личной карточке — не одна отметка «Бишкек и Чуй» или число объектов не сумма
    двух; сохранённая отметка не кладёт в профиль обе области; в отборе «Все области» — не один пункт или он
    не оставляет осмотрщиков обеих областей; в столбце «Области» таблицы — не «Бишкек и Чуй»;
  * ошибки консоли.
"""
from ip_plan import open_pane, pick_row

NAME = 'планирование: назначение по осмотрщику, зона Бишкек + Чуй'

TOUCHES = ('app/pages/inspections/*', 'app/kernel/overflowTip.js')

M = "await import('./app/pages/inspections/model.js')"
K = "await import('./app/kernel/inspections.js')"
# Объектов очереди в областях осмотрщика (срез пустой: «Все», без области и учреждения).
FIT_N = """async (name) => { const M = %s; const K = %s; const regs = K.profileOf(name).regions || [];
  return M.queueBase(M.summaries()).filter((s) => M.regionFits(regs, M.regionOf(s))).length; }""" % (M, K)
ROWS_FIT = """async ([name, keys]) => { const M = %s; const K = %s; const all = M.summaries(); const regs = K.profileOf(name).regions || [];
  return keys.filter((k) => { const s = all.get(k); return s && !M.regionFits(regs, M.regionOf(s)); }); }""" % (M, K)
QUEUE_N = """async () => { const M = %s; return M.queueBase(M.summaries()).length; }""" % M


def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1600, 'height': 950})
    t.open('#/inspections?s=assign&t=queue', wait='.ip-qswitch')

    # Зона подбора — правило model.js.
    z = pg.evaluate("""async () => { const M = %s; return [M.regionFits(['Бишкек'], 'Чуй'), M.regionFits(['Чуй'], 'Бишкек'),
      M.regionFits(['Бишкек'], 'Бишкек'), M.regionFits(['Ош'], 'Чуй'), M.regionFits(['Бишкек'], 'Ош'), M.regionFits([], 'Ош'), M.regionFits(['Бишкек'], '')]; }""" % M)
    t.ck(z == [True, True, True, False, False, True, False], 'зона «Бишкек + Чуй» не та: %s' % z)

    pg.click('.ip-slice [data-ip-mode="all"]')
    pg.click('[data-ip-qmode="person"]')
    t.ck(t.wait_for('.ip-qpeople [data-ip-qperson]'), '«По осмотрщику» не показал список осмотрщиков')
    t.ck(t.wait_until("() => location.hash.includes('qm=person')"), 'порядок «По осмотрщику» не в адресе: %s' % pg.evaluate('location.hash'))
    t.ck(pg.locator('.ip-pane').count() == 0, 'при выборе осмотрщика справа панель назначения')
    rows = pg.eval_on_selector_all('.ip-qpeople [data-ip-qperson]', "els => els.map((e) => [e.dataset.ipQperson, +e.querySelector('.ip-aperson-n b').textContent])")
    bad = [(n, shown, pg.evaluate(FIT_N, n)) for n, shown in rows if pg.evaluate(FIT_N, n) != shown]
    t.ck(rows and not bad, 'число объектов у осмотрщика не по его областям: %s' % bad[:3])
    # Бишкекский осмотрщик — объекты Чуйской области тоже его.
    bish = pg.evaluate("""async (names) => { const K = %s; return names.find((n) => { const r = K.profileOf(n).regions || []; return r.includes('Бишкек') && !r.includes('Чуй'); }) || ''; }""" % K,
                       [n for n, _ in rows])
    if t.ck(bish, 'в данных нет осмотрщика из Бишкека без Чуйской области'):
        chuy = pg.evaluate("""async (name) => { const M = %s; return M.queueBase(M.summaries()).filter((s) => ['Бишкек', 'Чуй'].includes(M.regionOf(s))).length; }""" % M, bish)
        t.ck(dict(rows)[bish] == chuy, 'у бишкекского осмотрщика не Бишкек + Чуй: %s из %s' % (dict(rows)[bish], chuy))

    # Поиск по фамилии сужает список.
    part = bish[:4] if bish else rows[0][0][:4]
    pg.fill('.ip-toolbar [data-ip-q]', part)
    t.ck(t.wait_until("(p) => { const n = [...document.querySelectorAll('.ip-qpeople [data-ip-qperson]')].map((e) => e.dataset.ipQperson);"
                      " return n.length > 0 && n.every((x) => x.toLowerCase().includes(p.toLowerCase())); }", part), 'поиск по фамилии не сузил список')
    pg.fill('.ip-toolbar [data-ip-q]', '')

    # Выбран осмотрщик — очередь его областей, по учреждениям; осмотрщик в панели.
    name = bish or rows[0][0]
    pg.click('.ip-qpeople [data-ip-qperson="%s"]' % name)
    t.ck(t.wait_for('.ip-assign-who'), 'нет строки «Осмотрщик …» над очередью')
    line = pg.inner_text('.ip-assign-who')
    fit, total = pg.evaluate(FIT_N, name), pg.evaluate(QUEUE_N)
    t.ck(name in line and ('подходит %d из %d' % (fit, total)) in ' '.join(line.split()), 'строка выбранного не та: %r (ждали %d из %d)' % (line, fit, total))
    t.ck(t.wait_until("(n) => decodeURIComponent(location.hash).includes('qp=' + n)", name), 'осмотрщик не в адресе')
    allp = pg.inner_text('.ip-types [data-ip-type=""] b') if pg.locator('.ip-types [data-ip-type=""]').count() else ''
    t.ck(allp == str(fit), 'пилюля «Все» считает не очередь осмотрщика: %r, подходит %d' % (allp, fit))
    t.wait_for('tr[data-ip-row]')
    keys = pg.eval_on_selector_all('tr[data-ip-row]', 'els => els.map((e) => e.dataset.ipRow)')
    t.ck(not pg.evaluate(ROWS_FIT, [name, keys]), 'в очереди объекты чужих областей')
    t.ck(pg.locator('[data-ip-qgroup]').count() == 0, 'в «По осмотрщику» остался выбор группировки')
    t.ck(pg.locator('.ip-grp').count() > 0, 'очередь не по учреждениям')
    lab = pg.get_attribute('[data-ip-gcheck]', 'aria-label') if pg.locator('[data-ip-gcheck]').count() else ''
    t.ck(lab == 'Отметить объекты учреждения', 'отметка группы не «объекты учреждения»: %r' % lab)
    fio = name.split()
    short = fio[0] + (' %s.' % fio[1][0] if len(fio) > 1 else '')
    pick_row(t, pg, keys[0])
    btn = ' '.join(pg.inner_text('[data-ip-plan-pop]').split())
    t.ck(('· ' + short) in btn, 'кнопка окна назначения не называет осмотрщика: %r (ждали «· %s»)' % (btn, short))
    t.ck(t.wait_until("(n) => (document.querySelector('[data-ip-f-person]') || {}).value === n", name), 'в панели не подставлен %s' % name)
    ranked = pg.eval_on_selector_all('.ip-rank-b[data-ip-pick-person]', 'els => els.map((e) => e.dataset.ipPickPerson)')
    cur = pg.eval_on_selector('tr[data-ip-row].cur', 'e => e.dataset.ipRow') if pg.locator('tr[data-ip-row].cur').count() else keys[0]
    alien = pg.evaluate("""async ([names, key, keep]) => { const M = %s; const K = %s; const s = M.summaries().get(key); const r = M.regionOf(s);
      return names.filter((n) => n !== keep && !M.regionFits(K.profileOf(n).regions || [], r)); }""" % (M, K), [ranked, cur, name])
    t.ck(ranked and not alien, 'в «Кого назначить» осмотрщики без области объекта: %s' % alien)

    # Учреждение целиком — панель «многих», осмотрщик подставлен.
    gsize = pg.evaluate("() => { const b = document.querySelector('tbody.ip-grp-body'); return b ? b.querySelectorAll('tr[data-ip-row]').length : 0; }")
    if gsize > 1:
        pg.locator('[data-ip-gcheck]').first.check()
        open_pane(t, pg)
        t.ck(t.wait_until("(n) => document.querySelector('.ip-pane') && (document.querySelector('[data-ip-f-person]') || {}).value === n && document.querySelectorAll('[data-ip-check]:checked').length > 1", name),
             'отмечено учреждение — в панели «многих» не подставлен осмотрщик')
        if pg.locator('[data-ip-bulk-clear]').count():
            pg.click('[data-ip-bulk-clear]')

    # «Показать все» — вся очередь; «Только подходящие» — обратно.
    pg.click('.ip-assign-who [data-ip-assign-fit]')
    t.ck(t.wait_until("() => /Только подходящие/.test(document.querySelector('.ip-assign-who').textContent)"), '«Показать все» не переключилось')
    t.ck(t.wait_until("([k]) => document.querySelectorAll('tr[data-ip-row]').length >= k", [len(keys)]),
         '«Показать все» не вернуло очередь: строк %s, было %d, в очереди %d' % (pg.evaluate("document.querySelectorAll('tr[data-ip-row]').length"), len(keys), total))
    pg.click('.ip-assign-who [data-ip-assign-fit]')
    t.wait_until("() => /Показать все/.test(document.querySelector('.ip-assign-who').textContent)")

    # «Назад» — к выбору осмотрщика; снова выбрать и «×» — тоже к выбору.
    pg.go_back()
    t.ck(t.wait_for('.ip-qpeople [data-ip-qperson]', timeout=6000), '«Назад» не вернуло к выбору осмотрщика')
    pg.click('.ip-qpeople [data-ip-qperson="%s"]' % name)
    t.wait_for('.ip-assign-who')
    pg.click('[data-ip-qperson-clear]')
    t.ck(t.wait_for('.ip-qpeople [data-ip-qperson]'), '«×» не вернуло к выбору осмотрщика')

    # Осмотрщик без объектов в своих областях — объяснение и «Показать все» (области — на время сценария).
    regs0 = pg.evaluate("""async (n) => { const K = %s; const p = K.profileOf(n); K.saveProfile(n, { ...p, regions: ['Проверка'] }); return p.regions || []; }""" % K, name)
    pg.click('.ip-qpeople [data-ip-qperson="%s"]' % name)
    t.wait_for('.ip-assign-who')
    t.ck(t.wait_until("() => /В областях осмотрщика объектов к назначению нет/.test((document.querySelector('.ip-work .ip-emptystate') || {}).textContent || '')"),
         'у осмотрщика без своих объектов пустая очередь без объяснения')
    pg.click('.ip-work .ip-emptystate [data-ip-assign-fit]')
    t.ck(t.wait_for('tr[data-ip-row]'), '«Показать все» в пустой очереди не показало объекты')

    # «По объектам» — осмотрщик из «По осмотрщику» в панель не подставляется.
    pg.click('[data-ip-qmode="obj"]')
    t.ck(t.wait_until("() => !document.querySelector('.ip-assign-who') && !!document.querySelector('[data-ip-qgroup]')"), '«По объектам» не вернул прежний вид очереди')
    t.ck(t.wait_until("() => !location.hash.includes('qm=person')"), '«По объектам» — в адресе остался qm=person')
    t.wait_for('tr[data-ip-row]')
    pg.locator('tr[data-ip-row] td:nth-child(3)').first.click()
    open_pane(t, pg)
    t.wait_for('[data-ip-f-person]')
    t.ck(pg.eval_on_selector('[data-ip-f-person]', 'e => e.value') == '', '«По объектам» подставил осмотрщика из «По осмотрщику»')
    pg.evaluate("""async ([n, r]) => { const K = %s; K.saveProfile(n, { ...K.profileOf(n), regions: r }); }""" % K, [name, regs0])

    # Выбор областей: Бишкек и Чуй — одна отметка в карточке, один пункт отбора, одна подпись в таблице.
    if not bish:
        return
    regs_b = pg.evaluate("""async (n) => { const K = %s; return K.profileOf(n).regions || []; }""" % K, bish)
    t.open('#/inspections?s=people&p=%s&t=profile' % bish, wait='.ip-reglist')
    labels = pg.eval_on_selector_all('.ip-reglist label span', 'els => els.map((e) => e.textContent.trim())')
    t.ck('Бишкек и Чуй' in labels and 'Бишкек' not in labels and 'Чуй' not in labels, 'в карточке Бишкек и Чуй не одной отметкой: %s' % labels)
    zone = '[data-ip-c-region][value="Чуй"]'
    t.ck(pg.is_checked('.ip-reglist ' + zone), 'у осмотрщика из Бишкека не отмечено «Бишкек и Чуй»')
    n_want = pg.evaluate("""async (n) => { const M = %s; const p = M.inspectorRows(M.summaries()).find((x) => x.name === n) || {}; const b = p.byRegion || {};
      return (b['Бишкек'] || 0) + (b['Чуй'] || 0); }""" % M, bish)
    n_shown = pg.inner_text('.ip-reglist label:has(%s) b' % zone).strip()
    t.ck(n_shown == (str(n_want) if n_want else ''), 'число объектов у «Бишкек и Чуй» не сумма двух областей: %r / %s' % (n_shown, n_want))
    pg.locator('.ip-reglist label:has(%s)' % zone).click()
    pg.locator('.ip-reglist label:has(%s)' % zone).click()
    pg.click('[data-ip-c-save]')
    saved = pg.evaluate("""async (n) => { const K = %s; return K.profileOf(n).regions || []; }""" % K, bish)
    t.ck('Бишкек' in saved and 'Чуй' in saved, 'отметка «Бишкек и Чуй» не сохранила обе области: %s' % saved)
    opts = pg.eval_on_selector_all('[data-ip-region] option', 'els => els.map((o) => [o.value, o.textContent.trim()])')
    t.ck(['Чуй', 'Бишкек и Чуй'] in opts and not any(v == 'Бишкек' for v, _ in opts), 'в отборе областей Бишкек и Чуй не одним пунктом: %s' % opts)
    t.open('#/inspections?s=people&r=Чуй', wait='.ip-page')
    want_p = pg.evaluate("""async () => { const M = %s; return M.inspectorRows(M.summaries()).filter((p) => p.regions.some((r) => ['Бишкек', 'Чуй'].includes(r))).map((p) => p.name).sort(); }""" % M)
    t.ck(t.wait_until("(w) => JSON.stringify([...new Set([...document.querySelectorAll('.ip-person-main[data-ip-person]')].map((b) => b.dataset.ipPerson).filter(Boolean))].sort()) === JSON.stringify(w)", want_p),
         'отбор «Бишкек и Чуй» оставил не осмотрщиков обеих областей: ждали %s' % want_p)
    t.open('#/inspections?s=people&t=table', wait='.ip-page')
    t.ck(t.wait_until("() => document.body.innerText.includes('Бишкек и Чуй')"), 'в столбце «Области» таблицы нет «Бишкек и Чуй»')
    pg.evaluate("""async ([n, r]) => { const K = %s; K.saveProfile(n, { ...K.profileOf(n), regions: r }); }""" % K, [bish, regs_b])
