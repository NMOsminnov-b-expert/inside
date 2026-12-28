# -*- coding: utf-8 -*-
"""
Общие шаги проверок приёмки осмотра в карточке ОЦ (app/pages/inspection/cardReview.js).

С 14.12.2026 отдельной вкладки «Результаты осмотра» у недвижимости и ТС нет: поля с осмотра
подсвечены в карточке (метка .cr-chip у поля → окно у поля с «Принять» / «Отклонить» /
«Отменить»), всё остальное — в закладке ящика «С осмотров» (#drawerTabs [data-drawer-tab="insp"]),
в шапке — «Удостоверить после осмотра» и «Вернуть на доосмотр…». Вкладка осталась у механизмов.
"""

TAB = '#drawerTabs [data-drawer-tab="insp"]'
BOX = '#drawerNotes .cr'

# Значение поля записи (или ОИ) по пути — прямо из хранилища модуля.
GET = """async ([t, oc, oi, path]) => { const R = await import('./app/kernel/registry.js'); const rec = R.getType(t).records.loadRecord(oc);
  const o = oi ? (rec.oi || []).find((x) => x.id === oi) : rec; const v = path.split('.').reduce((x, k) => x && x[k], o); return v === undefined ? null : v; }"""
STATUS = "async ([t, oc]) => { const R = await import('./app/kernel/registry.js'); return R.getType(t).records.loadRecord(oc).status; }"


def head_tabs(pg):
    return pg.eval_on_selector_all('[data-oc-head] .tabs [data-tab]', 'els => els.map((e) => e.dataset.tab)')


def has_review(pg):
    return pg.locator(TAB).count() == 1


def open_review(t, route):
    """Открыть карточку и в ней закладку «С осмотров». Возвращает False, если закладки нет."""
    pg = t.page
    t.open(route, wait='[data-oc-head]')
    if not has_review(pg):
        return False
    if not (pg.locator('#notesDrawer.open').count() and pg.locator(TAB + '.on').count()):
        pg.click(TAB)
    return t.wait_until("() => !!document.querySelector('#drawerNotes .cr')")


def close_review(t):
    pg = t.page
    if pg.locator('#notesDrawer.open').count():
        pg.click(TAB)
        t.wait_until("() => !document.querySelector('#notesDrawer.open')")


def section(pg, key):
    """Раздел закладки по ключу «тип|ОЦ|id» (id ОИ или __obj)."""
    return pg.locator('%s .cr-sec' % BOX, has=pg.locator('[data-cr-open="%s"]' % key))


def open_section(t, key):
    pg = t.page
    if not section(pg, key).count():
        return False
    if 'open' not in (section(pg, key).get_attribute('class') or ''):
        pg.click('%s [data-cr-open="%s"]' % (BOX, key))
        t.wait_until("(k) => [...document.querySelectorAll('#drawerNotes .cr-sec.open [data-cr-open]')].some((n) => n.dataset.crOpen === k)", key)
    return True


def field(pg, label):
    """Поле карточки по подписи (.field > label)."""
    return pg.locator('.field', has=pg.locator('xpath=./label[normalize-space(.)="%s"]' % label)).first


def toasts(pg):
    return pg.inner_text('#toastWrap') if pg.locator('#toastWrap').count() else ''


def toast_after(t, action):
    """Сообщение, которое появилось после действия (пусто — не появилось). Ловится наблюдателем: счёт показанных
    ненадёжен — прежние сообщения исчезают, пока появляется новое."""
    pg = t.page
    pg.evaluate("""() => { window.__toastNew = []; if (window.__toastObs) window.__toastObs.disconnect();
      window.__toastObs = new MutationObserver((l) => l.forEach((m) => m.addedNodes.forEach((n) => window.__toastNew.push(n.textContent))));
      window.__toastObs.observe(document.querySelector('#toastWrap'), { childList: true }); }""")
    action()
    t.wait_until("() => window.__toastNew.length > 0")
    return pg.evaluate("() => window.__toastNew[window.__toastNew.length - 1] || ''")


def certify(t, route):
    """«Удостоверить после осмотра» в шапке карточки; возвращает текст сообщения (пусто — кнопки нет)."""
    pg = t.page
    t.open(route, wait='[data-oc-head]')
    # Тот же адрес не перерисовывает карточку, а статус сценарий мог сменить из кода — перерисовать.
    pg.evaluate("() => window.dispatchEvent(new CustomEvent('inside:redraw'))")
    if not t.wait_until("() => !!document.querySelector('[data-cr-certify]')", timeout=3000):
        return ''
    msg = toast_after(t, lambda: pg.click('[data-cr-certify]'))
    return msg


def reopen(t, route):
    """Открыть карточку и перерисовать: тот же адрес не перерисовывает, а сценарий меняет данные из кода."""
    t.open(route, wait='[data-oc-head]')
    t.page.evaluate("() => window.dispatchEvent(new CustomEvent('inside:redraw'))")
    t.wait_for('[data-oc-head]')


def act(t, sel):
    """Щелчок по кнопке приёмки; возвращает текст появившегося сообщения."""
    pg = t.page
    msg = toast_after(t, lambda: pg.click(sel))
    return msg
