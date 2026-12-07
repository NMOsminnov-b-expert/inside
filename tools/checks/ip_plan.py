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
