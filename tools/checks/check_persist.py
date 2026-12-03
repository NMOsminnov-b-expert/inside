# -*- coding: utf-8 -*-
"""Введённое переживает перезагрузку страницы — по всему проекту.

Требования пользователя 09.09.2026: «те данные, что вбились, не должны
пропадать после перезагрузки», «сохраняем только ОЦ, ОИ, в остальные разделы не
лезь». Учреждения, справочники, архив и реестр документов НЕ сохраняются —
механика для них готова и помечена в самих файлах, но выключена.
Механика — kernel/persist.js: один снимок JSON под ключом inside:data:v1,
части объявляют сами владельцы данных. С 06.10.2026 записи ОЦ хранятся в нём
правками к засеву (часть mine), состояние экрана — целиком (часть data); на
сервере макета правки уходят ещё и в файл сотрудника (check_persist_shared.py).

Почему на это нужен отдельный сценарий (слова пользователя — «эта штука
важна»): молчаливая потеря данных не видна ни на одном экране. Приложение
работает, засев на месте — и только человек, который вчера час вносил объект,
обнаруживает, что его нет. Поэтому здесь проверяется не наличие кода, а
поведение: правим, перезагружаем, ищем своё.

Ломкие места, за которыми сценарий следит отдельно:
  * ленивая загрузка модулей — тип ОЦ грузится при открытии своего экрана, и
    его часть снимка восстанавливается позже остальных;
  * удаление: оно тоже должно пережить перезагрузку, иначе удалённое воскресает;
  * испорченный снимок не должен ронять приложение — только вернуть засев;
  * ссылки на файлы (blob:) в снимок не попадают: после перезагрузки они ведут
    в никуда.
"""
NAME = 'сохранение данных'

TOUCHES = (
    'app/kernel/persist.js', 'app/modules/*/data/store.js',
)

KEY = 'inside:data:v1'

CIVIL = '#/oc/civil/oc-cv-1'
APART = '#/oc/apartment/oc-ap-1'

# Части снимка, без которых сохранение неполное. Имя не PARTS: так в run.py
# называется разбиение сценария на куски, и каркас начал бы звать run(t, part).
SNAPSHOT = ['records.civil', 'records.apartment', 'ui.civil']


def _save_now(t):
    """Дожать отложенную запись: сценарий не ждёт таймер вслепую."""
    t.page.evaluate("""async () => {
      const m = await import('./app/kernel/persist.js');
      m.saveNow();
    }""")


def _purpose(t, module, rec_id):
    return t.page.evaluate("""async ([mod, id]) => {
      const m = await import(`./app/modules/${mod}/records.js`);
      const r = m.allRecords().find((x) => x.id === id);
      return r ? r.purposeTP : null;
    }""", [module, rec_id])


def run(t):
    pg = t.page

    # --- 1. правка записи переживает перезагрузку --------------------------
    t.open(CIVIL + '/form', wait='#fPurpose')
    pg.fill('#fPurpose', 'СОХРАНЕНО-ЦИВИЛ')
    pg.dispatch_event('#fPurpose', 'change')
    pg.locator('#btnSaveOc').click()
    t.wait_for('[data-oc-head]')
    _save_now(t)

    pg.reload()
    t.wait_for('[data-oc-head]')
    t.ck(_purpose(t, 'civil', 'oc-cv-1') == 'СОХРАНЕНО-ЦИВИЛ',
         'правка записи не пережила перезагрузку')

    # --- 2. другой тип ОЦ: модуль грузится лениво --------------------------
    #
    # Его часть снимка восстанавливается позже остальных — в тот момент, когда
    # модуль впервые понадобился. Если восстановление привязать к старту
    # приложения, эта правка потеряется.
    t.open(APART + '/form', wait='#fPurpose')
    pg.fill('#fPurpose', 'СОХРАНЕНО-КВАРТИРА')
    pg.dispatch_event('#fPurpose', 'change')
    pg.locator('#btnSaveOc').click()
    t.wait_for('[data-oc-head]')
    _save_now(t)

    pg.reload()
    t.wait_for('[data-oc-head]')
    t.ck(_purpose(t, 'apartment', 'oc-ap-1') == 'СОХРАНЕНО-КВАРТИРА',
         'правка в другом типе ОЦ не пережила перезагрузку')

    # Первая правка при этом никуда не делась: части снимка не затирают друг
    # друга.
    t.ck(_purpose(t, 'civil', 'oc-cv-1') == 'СОХРАНЕНО-ЦИВИЛ',
         'сохранение одного типа ОЦ затёрло данные другого')

    # --- 3. состав снимка --------------------------------------------------
    snap = pg.evaluate("""() => {
      const raw = localStorage.getItem('%s');
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return { версия: parsed.v, части: [...Object.keys(parsed.data || {}), ...Object.keys(parsed.mine || {})] };
    }""" % KEY)

    t.ck(snap, 'снимок не сохранён вовсе')
    if snap:
        for part in SNAPSHOT:
            t.ck(part in snap['части'], 'в снимке нет части «%s»: %s' % (part, snap['части']))

    # --- 4. новая запись и удаление ----------------------------------------
    made = pg.evaluate("""async () => {
      const m = await import('./app/modules/civil/records.js');
      const store = await import('./app/modules/civil/data/store.js');
      const rec = { id: 'oc-test-persist', typeId: 'civil', type: 'Гражданское здание',
                    category: 'Недвижимое', eni: '1475616819999', status: 'В заполнении',
                    purposeTP: 'НОВАЯ-ЗАПИСЬ', institution: '', podved: '', city: 'г. Бишкек',
                    owners: [], users: [], resp: {}, oi: [], docs: [], notes: [] };
      store.addRecord(rec);
      const before = m.allRecords().length;
      return before;
    }""")
    t.ck(made > 0, 'не удалось завести запись для проверки')
    _save_now(t)

    pg.reload()
    t.wait_for('[data-oc-head]')
    t.ck(_purpose(t, 'civil', 'oc-test-persist') == 'НОВАЯ-ЗАПИСЬ',
         'заведённая запись не пережила перезагрузку')

    pg.evaluate("""async () => {
      const store = await import('./app/modules/civil/data/store.js');
      store.removeRecord('oc-test-persist');
    }""")
    _save_now(t)

    pg.reload()
    t.wait_for('[data-oc-head]')
    t.ck(_purpose(t, 'civil', 'oc-test-persist') is None,
         'удалённая запись вернулась после перезагрузки')

    # --- 4b. объекты имущества записи ---------------------------------------
    #
    # ОИ живут внутри записи, отдельной части снимка у них нет: если сохранять
    # запись «плоско», литеры и участки потеряются молча.
    t.open(CIVIL, wait='[data-open-oi]')
    pg.locator('tr[data-open-oi]').first.click()
    t.wait_for('[data-oi-name], [data-oi-year]')
    pg.evaluate("""async () => {
      const store = await import('./app/modules/civil/data/store.js');
      const rec = store.getRecord('oc-cv-1');
      const oi = rec.oi.find((o) => o.card === 'building');
      oi.year = '1999';
      oi.name = 'ЛИТЕРА-СОХРАНЕНА';
    }""")
    _save_now(t)

    pg.reload()
    t.wait_for('[data-oc-head]')
    oi_kept = pg.evaluate("""async () => {
      const store = await import('./app/modules/civil/data/store.js');
      const rec = store.getRecord('oc-cv-1');
      const oi = (rec.oi || []).find((o) => o.card === 'building');
      return oi ? { name: oi.name, year: oi.year } : null;
    }""")
    t.ck(oi_kept and oi_kept['name'] == 'ЛИТЕРА-СОХРАНЕНА' and oi_kept['year'] == '1999',
         'правка объекта имущества не пережила перезагрузку: %s' % oi_kept)

    # --- 4c. положение и состояние элементов карточки -----------------------
    #
    # Требование пользователя 09.09.2026: «внутри ОЦ ОИ так же запоминай
    # положение и статус элементов (просмотрщик, его размеры, положения
    # элементов в таблицах)». Раскладку человек настраивает под себя один раз, и
    # возвращать её после каждой перезагрузки — та же потеря работы.
    t.open(CIVIL, wait='[data-oc-head]')
    pg.evaluate("""async () => {
      const store = await import('./app/modules/civil/data/store.js');
      store.ui.oiColWidths = { name: 321 };
      store.ui.oiCols = ['letter', 'eni', 'name'];
      store.ui.viewer = { mode: 'doc' };
      store.ui.splitVW = { doc: 44 };
      store.ui.railCollapsed = true;
    }""")
    _save_now(t)

    pg.reload()
    t.wait_for('[data-oc-head]')
    kept_ui = pg.evaluate("""async () => {
      const store = await import('./app/modules/civil/data/store.js');
      const u = store.ui;
      return { ширина: (u.oiColWidths || {}).name, столбцы: (u.oiCols || []).length,
               просмотрщик: u.viewer && u.viewer.mode, размер: (u.splitVW || {}).doc,
               рейка: u.railCollapsed };
    }""")
    t.ck(kept_ui['ширина'] == 321, 'ширина столбца не пережила перезагрузку: %s' % kept_ui)
    t.ck(kept_ui['столбцы'] == 3, 'порядок столбцов не пережил перезагрузку: %s' % kept_ui)
    t.ck(kept_ui['просмотрщик'] == 'doc', 'просмотрщик не пережил перезагрузку: %s' % kept_ui)
    t.ck(kept_ui['размер'] == 44, 'размер просмотрщика не пережил перезагрузку: %s' % kept_ui)
    t.ck(kept_ui['рейка'] is True, 'свёрнутая рейка не пережила перезагрузку: %s' % kept_ui)

    # --- 5. испорченный снимок не роняет приложение -------------------------
    #
    # Снимок правят руками и он переживает смену формата — приложение обязано
    # подняться на засеве, а не встать с ошибкой.
    # Возвращаемся на карточку ОЦ явно: предыдущий блок оставил экран на
    # карточке литеры, а перезагрузка сохраняет маршрут.
    t.open(CIVIL, wait='[data-oc-head]')
    pg.evaluate("() => localStorage.setItem('%s', '{ это не json')" % KEY)
    pg.reload()
    t.wait_for('[data-oc-head]')
    t.ck(pg.locator('[data-oc-head]').count() == 1,
         'испорченный снимок уронил карточку — приложение должно подняться на засеве')

    # Консольное предупреждение о нечитаемом снимке — ожидаемое, не провал:
    # каркас считает ошибками только console.error, а тут console.warn.

    # --- 6. ссылки на файлы в снимок не попадают ----------------------------
    blob_saved = pg.evaluate("""async () => {
      const store = await import('./app/modules/civil/data/store.js');
      const m = await import('./app/kernel/persist.js');
      const rec = store.records[0];
      rec.docs = rec.docs || [];
      rec.docs.push({ id: 'doc-blob-test', type: 'Прочее', name: 'Файл',
                      file: { name: 'f.pdf', dataUrl: 'blob:http://x/y' } });
      m.saveNow();
      const raw = localStorage.getItem('%s') || '';
      return raw.includes('blob:http://x/y');
    }""" % KEY)
    t.ck(not blob_saved,
         'ссылка на файл (blob:) попала в снимок — после перезагрузки она ведёт в никуда')

    # --- 7. снимок больше предела — в IndexedDB ------------------------------
    #
    # 03.12.2026: предел localStorage (4 МБ) срабатывал у пользователя, и данные
    # переставали сохраняться. Теперь снимок больше предела уходит в IndexedDB,
    # в localStorage — метка; меньше предела — снова строкой в localStorage.
    # Предел снижается выключателем «inside.persist.max», чтобы не набирать 4 МБ.
    # Заодно — часть снятой вкладки «Аналитика» (analytics.aimaks) в снимок не
    # переписывается.
    t.open(CIVIL, wait='[data-oc-head]')
    pg.evaluate("""async () => {
      const store = await import('./app/modules/civil/data/store.js');
      store.getRecord('oc-cv-1').purposeTP = 'ДО-ПЕРЕНОСА';
      (await import('./app/kernel/persist.js')).saveNow();
    }""")
    # Снимок правится на странице без приложения: приложение при уходе
    # переписывает его своим.
    origin = pg.evaluate('() => location.origin')
    pg.goto(origin + '/data/local/manifest.json')
    pg.evaluate("""(k) => {
      const s = JSON.parse(localStorage.getItem(k));
      s.data['analytics.aimaks'] = [{ code: '1-03-07', name: 'Проверочный а.а.' }];
      localStorage.setItem(k, JSON.stringify(s));
      localStorage.setItem('inside.persist.max', '2000');
    }""", KEY)
    t.open(CIVIL, wait='[data-oc-head]')
    t.ck(_purpose(t, 'civil', 'oc-cv-1') == 'ДО-ПЕРЕНОСА', 'снимок из localStorage не прочитан')
    pg.evaluate("""async () => {
      const store = await import('./app/modules/civil/data/store.js');
      store.getRecord('oc-cv-1').purposeTP = 'В-INDEXEDDB';
      (await import('./app/kernel/persist.js')).saveNow();
    }""")
    marked = t.wait_until("""(k) => { const raw = localStorage.getItem(k) || ''; return raw.length < 200 && /"idb"/.test(raw); }""", KEY)
    t.ck(marked, 'снимок больше предела не ушёл в IndexedDB: в localStorage нет метки')

    pg.reload()
    t.wait_for('[data-oc-head]')
    t.ck(_purpose(t, 'civil', 'oc-cv-1') == 'В-INDEXEDDB', 'снимок из IndexedDB не прочитан после перезагрузки')
    big = pg.evaluate("""(k) => new Promise((resolve) => {
      const req = indexedDB.open('inside-data', 1);
      req.onsuccess = () => { const g = req.result.transaction('snapshot').objectStore('snapshot').get(k);
        g.onsuccess = () => { const s = JSON.parse(g.result || '{}'); resolve({ data: Object.keys(s.data || {}), mine: Object.keys(s.mine || {}) }); }; };
      req.onerror = () => resolve(null);
    })""", KEY)
    t.ck(big and 'records.civil' in big['mine'], 'в снимке IndexedDB нет правок записей: %s' % big)
    t.ck(big and 'analytics.aimaks' not in big['data'], 'часть снятой «Аналитики» осталась в снимке: %s' % big)

    # Предел снова обычный — снимок возвращается строкой в localStorage.
    pg.evaluate("""async () => {
      localStorage.removeItem('inside.persist.max');
      (await import('./app/kernel/persist.js')).saveNow();
    }""")
    back = pg.evaluate("(k) => { const s = JSON.parse(localStorage.getItem(k) || '{}'); return !!(s.data && s.mine && !s.idb); }", KEY)
    t.ck(back, 'снимок меньше предела не вернулся в localStorage')
