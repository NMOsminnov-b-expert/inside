# -*- coding: utf-8 -*-
"""Запрос документов: документ целиком или страницы документа; образец страницы у осмотрщика.

Пользователь 05.12.2026: «Осмотрщики не факт что все знают, какой страницы не хватает. Нужны примеры. У нас есть
руководство по страницам… Для ПУД понятное дело не нужны примеры». Страницу указывает ЦОД; образцы — «Все виды
документа»; картинки — локально, вне git (data/local/obrazcy-stranic, tools/docs/import_obrazcy_stranic.py).
Затем: «Мы можем запросить документ. Мы можем запросить страницу документа… Страница документа это часть документа
а не весь док»: две кнопки «+ документ» и «+ страница документа»; документ страницы — из документов карточки или
вписать («Оба варианта»); страниц в строке — несколько.

Что ловит сценарий:
  * нет кнопки «+ страница документа»; у строки документа есть выбор страниц;
  * у строки страниц документ по умолчанию не из карточки (у oc-cv-1 — «Гос. акт №7/09» земельного участка),
    нет флажков страниц госакта;
  * «Нет в карточке» не даёт вписать вид; у вписанного техпаспорта нет флажков; у ПУД они есть;
  * строка страниц без отмеченных страниц уходит, нет сообщения;
  * отмеченные страницы (несколько) и документ карточки не доходят до запроса и подписи;
  * вид поменяли на ПУД — страницы остались;
  * у регионала нет «страницы: …»; после подтверждения страниц нет в запросе «Документы на месте»;
  * у осмотрщика: у строки страниц нет «Образцы страниц · N», у строки документа есть образец; пилюли страниц не
    меняют снимок; виды документа пилюлями; без образцов — нет «Образцов нет»;
  * страница прокручивается вбок; ошибки консоли.
"""
from urllib.parse import quote

NAME = 'запросить документы: страница документа и образец'

TOUCHES = ('app/kernel/docPages.js', 'app/kernel/docRequests.js', 'app/pages/osmotr/osmotr.js', 'app/pages/osmotr/osmotr.css',
           'app/pages/inspections/inspections.js', 'app/kernel/ocParts.css')

DQ = "(await import('./app/kernel/docRequests.js'))"
K = "(await import('./app/kernel/inspections.js'))"


def run(t):
    pg = t.page
    pg.set_viewport_size({'width': 1440, 'height': 900})
    t.open('#/oc/civil/oc-cv-1', wait='[data-oc-head]')

    # --- ЦОД: строка документа и строка страниц ---
    t.wait_for('[data-dq-new]')
    pg.click('[data-dq-new]')
    t.wait_for('[data-dq-form]')
    base = pg.locator('[data-dq-row]').count()
    pg.click('[data-dq-add]')
    doc = '[data-dq-row="%d"]' % base
    pg.fill(doc + ' [data-dq-k="type"]', 'Постановление')
    t.ck(pg.get_attribute(doc, 'data-dq-kind') == 'doc' and pg.locator(doc + ' [data-dq-pg], ' + doc + ' [data-dq-k="ref"]').count() == 0,
         'у строки документа есть выбор страниц')
    if not t.ck(pg.locator('[data-dq-add-page]').count() == 1, 'нет кнопки «+ страница документа»'):
        return
    pg.click('[data-dq-add-page]')
    ga = '[data-dq-row="%d"]' % (base + 1)
    t.wait_for(ga + ' [data-dq-k="ref"]')
    ref = pg.eval_on_selector(ga + ' [data-dq-k="ref"]', 's => s.options[s.selectedIndex].textContent')
    t.ck(ref.startswith('Гос. акт на землю · Гос. акт №7/09'), 'документ по умолчанию: %r' % ref)
    labels = pg.eval_on_selector_all(ga + ' .dq-pg', 'ls => ls.map((l) => l.textContent.trim())')
    t.ck('План земельного участка' in labels and 'Описание смежеств' in labels, 'страницы госакта: %s' % labels)
    t.ck(pg.locator(ga + ' [data-dq-k="type"]').count() == 0, 'у документа из карточки можно вписать вид')
    # Без отмеченных страниц — не уходит.
    pg.click('[data-dq-send]')
    t.ck(t.wait_until("() => /^Не отмечены страницы: Гос\\. акт на землю/.test(document.querySelector('[data-dq-err]:not([hidden])')?.textContent || '')"),
         'строка страниц без страниц ушла или нет сообщения')
    pg.locator(ga + ' .dq-pg', has_text='План земельного участка').click()
    pg.locator(ga + ' .dq-pg', has_text='Описание смежеств').click()
    # Вторая строка страниц — документа нет в карточке, вид вписан.
    pg.click('[data-dq-add-page]')
    tp = '[data-dq-row="%d"]' % (base + 2)
    t.wait_for(tp + ' [data-dq-k="ref"]')
    pg.select_option(tp + ' [data-dq-k="ref"]', '')
    if t.ck(t.wait_for(tp + ' [data-dq-k="type"]'), '«Нет в карточке» не даёт вписать вид'):
        t.ck(pg.locator(tp + ' [data-dq-pg]').count() == 0, 'у пустого вида есть флажки страниц')
        pg.fill(tp + ' [data-dq-k="type"]', 'Решение')
        pg.dispatch_event(tp + ' [data-dq-k="type"]', 'change')
        t.ck(t.wait_until("(s) => document.querySelector(s + ' .dq-pgs-none')", tp) and pg.locator(tp + ' [data-dq-pg]').count() == 0,
             'у ПУД есть флажки страниц')
        pg.fill(tp + ' [data-dq-k="type"]', 'Технический паспорт')
        pg.dispatch_event(tp + ' [data-dq-k="type"]', 'change')
        t.ck(t.wait_for(tp + ' [data-dq-pg]'), 'у вписанного техпаспорта нет флажков страниц')
        pg.locator(tp + ' .dq-pg', has_text='Экспликация к плану строений').click()
    t.ck(pg.locator(ga + ' [data-dq-pg]:checked').count() == 2, 'добавление строки сбросило отмеченные страницы')
    pg.click('[data-dq-send]')
    t.ck(t.wait_until("async () => %s.docRequestsOf('civil', 'oc-cv-1').some((r) => r.state === 'review' && r.rows.some((x) => x.kind === 'page'))" % DQ),
         'запрос со страницами не создан')
    rid, rows = pg.evaluate("async () => { const dq = %s; const r = dq.docRequestsOf('civil', 'oc-cv-1').find((x) => x.state === 'review' && x.rows.some((y) => y.kind === 'page'));"
                            " return [r.id, r.rows.slice(-3).map((x) => [x.kind, dq.docReqRowLabel(x), x.ref || '', x.pages || null])]; }" % DQ)
    t.ck(rows[0][:2] == ['doc', 'Постановление'] and rows[0][3] is None, 'строка документа: %s' % rows[0])
    t.ck(rows[1] == ['page', 'Гос. акт на землю (Гос. акт №7/09) от 18.04.2009 — План земельного участка, Описание смежеств', rows[1][2], ['plan', 'smezh']]
         and rows[1][2].endswith('|cv1-ld1'), 'строка страниц госакта: %s' % rows[1])
    t.ck(rows[2] == ['page', 'Технический паспорт — Экспликация к плану строений', '', ['eksplikaciya']], 'строка страниц техпаспорта: %s' % rows[2])
    t.ck(t.wait_until("() => [...document.querySelectorAll('[data-dq] .dq-rows li')].some((li) => li.textContent.includes('План земельного участка, Описание смежеств'))"),
         'в карточке у запроса нет страниц')
    # Вид поменяли на ПУД — страницы отбрасываются.
    kept = pg.evaluate("async (id) => { const dq = %s; const r = dq.docRequest(id); const n = r.rows.length - 1;"
                       " dq.updateDocRequest(id, { rows: r.rows.map((x, i) => (i === n ? { ...x, type: 'Решение' } : x)) }); return dq.docRequest(id).rows[n].pages; }" % DQ, rid)
    t.ck(kept == [], 'вид поменяли на «Решение», а страницы остались: %r' % kept)
    pg.evaluate("async (id) => { const dq = %s; const r = dq.docRequest(id); const n = r.rows.length - 1;"
                " dq.updateDocRequest(id, { rows: r.rows.map((x, i) => (i === n ? { ...x, type: 'Технический паспорт', pages: ['eksplikaciya', 'poetazh'] } : x)) }); }" % DQ, rid)

    # --- регионал: страницы видны в строке; подтверждение несёт их в запрос «Документы на месте» ---
    t.open('#/inspections?s=today', wait='[data-ip-today-sec]')
    if pg.locator('.ip-slice [data-ip-mode="all"][aria-pressed="false"]').count():
        pg.click('.ip-slice [data-ip-mode="all"]')
    pg.click('[data-ip-today-sec="dq"]')
    t.wait_for('[data-ip-today-open="%s"]' % rid)
    pg.click('[data-ip-today-open="%s"]' % rid)
    li = '[data-ip-dq="%s"]' % rid
    t.wait_for(li)
    txt = pg.inner_text(li)
    t.ck('страницы: План земельного участка, Описание смежеств' in txt and 'страницы: Экспликация к плану строений, Поэтажный план' in txt,
         'у регионала в строке нет страниц: %r' % txt[:400])
    pg.click(li + ' [data-ip-dq-ok]')
    t.ck(t.wait_until("async (id) => %s.docRequest(id).state === 'approved'" % DQ, rid), '«Подтвердить» не подтвердил')
    spec = pg.evaluate("async (id) => { const c = %s.cadRequest(%s.docRequest(id).cadId); return c ? c.rows.slice(-2).map((x) => [x.spec.kind, x.spec.pages, !!x.spec.ref]) : null; }" % (K, DQ), rid)
    t.ck(spec == [['page', ['plan', 'smezh'], True], ['page', ['eksplikaciya', 'poetazh'], False]], 'страницы не дошли до «Документов на месте»: %s' % spec)

    # --- осмотрщик: образцы под строкой (демо: «Техпаспорт — экспликация, поэтажный план») ---
    has = pg.evaluate("async () => { try { const r = await fetch('data/local/obrazcy-stranic/index.json', { cache: 'no-cache' }); return r.ok; } catch (e) { return false; } }")
    pg.set_viewport_size({'width': 400, 'height': 860})
    t.open('#/osmotr?v=obj&id=' + quote('civil|oc-cv-1', safe=''), wait='.om-app[data-v="obj"]')
    if not t.ck(t.wait_for('#om-site'), 'у осмотрщика нет блока «Запросить документы»'):
        return
    rows = pg.eval_on_selector_all('#om-site .om-site-row', 'rs => rs.map((r) => [r.querySelector(".om-row-tx b").textContent, r.querySelector("[data-ask-sample]")?.textContent.trim() || ""])')
    demo = [r for r in rows if r[0] == 'Техпаспорт — Экспликация к плану строений, Поэтажный план']
    t.ck(demo and demo[0][1] == 'Образцы страниц · 2', 'у строки страниц нет «Образцы страниц · 2»: %s' % rows)
    t.ck(all(not r[1] for r in rows if '—' not in r[0]), 'у строки документа есть образец: %s' % rows)
    btn = pg.locator('#om-site .om-site-row', has_text='Техпаспорт — Экспликация к плану строений, Поэтажный план').locator('[data-ask-sample]')
    if btn.count():
        btn.click()
        if has:
            img = "() => { const i = document.querySelector('.om-sample img'); return i && i.complete && i.naturalWidth > 0; }"
            t.ck(t.wait_until(img), 'снимок образца не загрузился')
            tabs = pg.eval_on_selector_all('.om-sample [data-ask-sample-p]', 'bs => bs.map((b) => b.textContent)')
            t.ck(tabs == ['Экспликация к плану строений', 'Поэтажный план'], 'пилюли страниц: %s' % tabs)
            n = pg.locator('.om-sample [data-ask-sample-v]').count()
            t.ck(n >= 2, 'видов документа пилюлями: %d' % n)
            src0 = pg.get_attribute('.om-sample img', 'src')
            if n >= 2:
                pg.locator('.om-sample [data-ask-sample-v="1"]').click()
                t.ck(t.wait_until("(s) => document.querySelector('.om-sample img')?.getAttribute('src') !== s", src0), 'переключение вида не сменило снимок')
            pg.locator('.om-sample [data-ask-sample-p="1"]').click()
            t.ck(t.wait_until("() => /-poetazh-/.test(document.querySelector('.om-sample img')?.getAttribute('src') || '')"), 'пилюля страницы не сменила снимок')
            t.ck(t.wait_until(img), 'снимок поэтажного плана не загрузился')
        else:
            t.ck(t.wait_until("() => document.querySelector('.om-sample-none')?.textContent === 'Образцов нет'"), 'без образцов нет «Образцов нет»')
        t.ck(pg.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'страница прокручивается вбок')
        btn.click()
        t.ck(t.wait_until("() => !document.querySelector('.om-sample, .om-sample-none')"), '«Скрыть образцы» не свернул')
