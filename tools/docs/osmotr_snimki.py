# -*- coding: utf-8 -*-
"""Снимки экранов макета с разметкой для описания осмотра: рамки, номера-метки и подписи, как в программе
«Разметка документов», но без интерактива. Правило dokumenty-v-confluence-s-razmechennymi-snimkami-ekranov-i-shemami-kart
(17.12.2026): к каждому экрану — снимок с метками, под ним — пояснение по номерам.

Снимок задаётся в тексте подстраницы вызовом snimok(...) (tools/docs/osmotr_tekst/*.py):
    snimok('ключ', 'Подпись под рисунком',
           role='rm', route='#/inspections?s=today', size=(1600, 1000),
           steps=[('click', 'css:.ip-x'), ('wait', 500)],
           clip='css:.main',                       # часть экрана; без него — весь экран
           marks=[('css:.ip-sections', 'Режимы экрана: …'), ('text:Мои', 'Срез …')])
Цель метки: 'css:<селектор>' (можно с ' >> nth=1'), 'all:<селектор>' (рамка вокруг всех совпадений; 'all:a || b' — вокруг первых совпадений a и b),
'text:<надпись целиком>', 'has:<css>|<текст внутри>' или рамка
[x, y, w, h] в пикселях страницы.

Снимки берутся с макета на демо-данных (сервер поднимается сам). Дата в макете — сегодняшняя.
"""
import os
import subprocess
import sys
import time

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
PORT = 8933
SCALE = 2  # снимки — с двойной плотностью: на странице Confluence они уменьшаются и остаются чёткими
COLORS = [(220, 38, 38), (37, 99, 235), (217, 119, 6), (22, 163, 74), (147, 51, 234), (8, 145, 178), (219, 39, 119),
          (101, 163, 13), (79, 70, 229), (234, 88, 12)]
FONT = 'C:/Windows/Fonts/segoeuib.ttf'


def _locate(pg, target):
    if isinstance(target, (list, tuple)):
        return {'x': target[0], 'y': target[1], 'width': target[2], 'height': target[3]}
    kind, _, val = target.partition(':')
    if kind == 'all':  # общая рамка вокруг всех видимых совпадений
        if '||' in val:  # несколько селекторов — рамка вокруг первых совпадений каждого
            bs = [b for b in (pg.locator(v.strip()).first.bounding_box() for v in val.split('||')) if b]
        else:
            bs = [b for b in (x.bounding_box() for x in pg.locator(val + ' >> visible=true').all()) if b]
        if not bs:
            raise RuntimeError('не нашлось на экране: ' + target)
        x0, y0 = min(b['x'] for b in bs), min(b['y'] for b in bs)
        x1, y1 = max(b['x'] + b['width'] for b in bs), max(b['y'] + b['height'] for b in bs)
        return {'x': x0, 'y': y0, 'width': x1 - x0, 'height': y1 - y0}
    if kind == 'css':
        # видимый: в разметке бывают скрытые двойники (узкая и широкая раскладка)
        loc = pg.locator(val + ('' if 'nth=' in val else ' >> visible=true')).first
    elif kind == 'text':
        loc = pg.get_by_text(val, exact=True).first
    elif kind == 'has':
        css, _, txt = val.partition('|')
        txt, *rest = txt.split(' >> ')  # продолжение цепочки: 'has:tr|Текст >> td >> nth=2'
        loc = pg.locator(css, has_text=txt).filter(visible=True).first
        for r in rest:
            loc = loc.nth(int(r[4:])) if r.startswith('nth=') else loc.locator(r)
        loc = loc.first
    else:
        raise ValueError('цель метки: ' + target)
    box = loc.bounding_box()
    if not box:
        raise RuntimeError('не нашлось на экране: ' + target)
    return box


def _step(pg, st):
    kind = st[0]
    if kind == 'wait':
        pg.wait_for_timeout(st[1])
        return
    if kind == 'eval':
        pg.evaluate(st[1])
        pg.wait_for_timeout(600)
        return
    if kind == 'key':
        pg.keyboard.press(st[1])
        pg.wait_for_timeout(400)
        return
    if kind == 'goto':
        pg.goto('http://127.0.0.1:%d/app.html%s' % (PORT, st[1]))
        pg.wait_for_timeout(1800)
        return
    target = st[1]
    k, _, val = target.partition(':')
    loc = (pg.get_by_text(val, exact=True) if k == 'text' else
           pg.locator(val.partition('|')[0], has_text=val.partition('|')[2]) if k == 'has' else pg.locator(val)).first
    if kind == 'click':
        loc.click()
    elif kind == 'hover':
        loc.hover()
    elif kind == 'fill':
        loc.fill(st[2])
    elif kind == 'scroll':
        loc.scroll_into_view_if_needed()
    pg.wait_for_timeout(700)


def _draw(png, out, marks, origin):
    im = Image.open(png).convert('RGB')
    d = ImageDraw.Draw(im)
    f = ImageFont.truetype(FONT, 15 * SCALE)
    ox, oy = origin
    W, H = im.size
    for i, (b, _) in enumerate(marks):
        c = COLORS[i % len(COLORS)]
        pad = 3
        x0 = max(1, (b['x'] - ox - pad) * SCALE)
        y0 = max(1, (b['y'] - oy - pad) * SCALE)
        x1 = min(W - 2, (b['x'] - ox + b['width'] + pad) * SCALE)
        y1 = min(H - 2, (b['y'] - oy + b['height'] + pad) * SCALE)
        d.rounded_rectangle([x0, y0, x1, y1], radius=6 * SCALE, outline=c, width=3 * SCALE)
        # номер — кружок на правом верхнем углу рамки, внутри картинки
        r = 13 * SCALE
        cx = min(W - r - 2, max(r + 2, x1))
        cy = min(H - r - 2, max(r + 2, y0))
        d.ellipse([cx - r, cy - r, cx + r, cy + r], fill=c, outline=(255, 255, 255), width=2 * SCALE)
        t = str(i + 1)
        tw = d.textlength(t, font=f)
        d.text((cx - tw / 2, cy - 11 * SCALE), t, font=f, fill=(255, 255, 255))
    im.save(out, optimize=True)


def capture(shots, folder):
    """shots: [(ключ, параметры)] — снимает и размечает; возвращает {ключ: путь}."""
    from playwright.sync_api import sync_playwright
    os.makedirs(folder, exist_ok=True)
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PORT), '-d', ROOT],
                           stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.2)
    out, errors = {}, []
    try:
        with sync_playwright() as p:
            br = p.chromium.launch()
            for key, o in shots:
                w, h = o.get('size', (1600, 1000))
                ctx = br.new_context(viewport={'width': w, 'height': h}, device_scale_factor=SCALE,
                                     is_mobile=o.get('mobile', False), has_touch=o.get('mobile', False))
                pg = ctx.new_page()
                pg.on('pageerror', lambda e, k=key: errors.append('%s: %s' % (k, e)))
                pg.goto('http://127.0.0.1:%d/app.html#/' % PORT)
                pg.wait_for_timeout(1200)
                pg.evaluate("async (r) => (await import('./app/kernel/session.js')).session.set({ role: r })", o.get('role', 'rm'))
                pg.goto('http://127.0.0.1:%d/app.html%s' % (PORT, o['route']))
                pg.wait_for_timeout(2200)
                for st in o.get('steps', []):
                    _step(pg, st)
                pg.mouse.move(1, h - 1)
                pg.wait_for_timeout(300)
                marks = [(_locate(pg, t), txt) for t, txt in o.get('marks', [])]
                clip = _locate(pg, o['clip']) if o.get('clip') else {'x': 0, 'y': 0, 'width': w, 'height': h}
                raw = os.path.join(folder, key + '.raw.png')
                pg.screenshot(path=raw, clip=clip)
                path = os.path.join(folder, key + '.png')
                _draw(raw, path, marks, (clip['x'], clip['y']))
                os.remove(raw)
                out[key] = path
                ctx.close()
            br.close()
    finally:
        srv.terminate()
    for e in errors:
        print('ОШИБКА СТРАНИЦЫ', e)
    return out
