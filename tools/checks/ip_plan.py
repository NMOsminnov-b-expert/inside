# -*- coding: utf-8 -*-
"""Общее для сценариев «Планирования» (pages/inspections).

С перестройки 05.12.2026 панель назначения — во всплывающем окне у кнопки
«Назначить» внизу рамки: строку выбирают щелчком (Ctrl — добавить), окно
открывают кнопкой.
"""


def open_pane(t, pg):
    """Открыть окно назначения, если оно ещё закрыто; True — панель на месте."""
    if pg.locator('.ip-pane').count():
        return True
    t.wait_until("() => { const b = document.querySelector('[data-ip-plan-pop]'); return b && !b.disabled; }")
    pg.click('[data-ip-plan-pop]')
    return t.wait_for('.ip-pane')


def pick_row(t, pg, key, cell=3):
    """Щелчок по строке очереди или «Назначено» и окно назначения."""
    pg.locator('tr[data-ip-row="%s"] td:nth-child(%d)' % (key, cell)).click()
    t.wait_for('tr.cur[data-ip-row="%s"]' % key)
    return open_pane(t, pg)


def pick_person(t, pg, name):
    """Осмотрщик в окне назначения: из подбора (поиском по фамилии) или из списка, если подбора нет."""
    if pg.locator('select[data-ip-f-person]').count():
        pg.select_option('select[data-ip-f-person]', name)
        return True
    pg.fill('[data-ip-who-q]', name.split()[0])
    sel = '[data-ip-pick-person="%s"]' % name
    if not t.wait_for(sel):
        return False
    pg.click(sel)
    return t.wait_until("([n]) => (document.querySelector('[data-ip-f-person]') || {}).value === n", [name])
