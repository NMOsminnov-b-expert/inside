"""Тёмная тема и обычный регистр подписей: читает стили страниц и строит app/kernel/new-style-dark.css.

В стилях сотни цветов вписаны напрямую, поэтому тёмная тема собирается, а не пишется руками:
каждое цветовое объявление повторяется в том же порядке с пересчитанным цветом.
Запуск из корня: python3 tools/new_style_dark.py
"""
import colorsys, pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
FIRST = ['kernel/tokens.css', 'kernel/motion.css', 'shell/shell.css', 'kernel/cards.css', 'kernel/ocParts.css', 'kernel/viewer.css', 'kernel/contacts.css']
SKIP = ('vendor/', 'pages/osmotr/', 'new-style', 'kit/')
OUT = ROOT / 'app/kernel/new-style-dark.css'
PROP = re.compile(r'^(--[\w-]+|color|fill|stroke|background(-[\w-]+)?|border(?!-(radius|collapse|spacing|\w+-\w+-radius))(-[\w-]+)?|box-shadow|outline(-color)?|caret-color|accent-color|text-decoration(-color)?|column-rule(-color)?)$')
COLOR = re.compile(r'#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)|\bwhite\b|\bblack\b')


def parse(c):
    if c == 'white': return 1, 1, 1, 1
    if c == 'black': return 0, 0, 0, 1
    if c[0] == '#':
        h = c[1:]
        if len(h) in (3, 4): h = ''.join(x * 2 for x in h)
        v = [int(h[i:i + 2], 16) / 255 for i in range(0, len(h), 2)]
        return (*v[:3], v[3] if len(v) > 3 else 1)
    p = re.findall(r'[\d.]+%?', c)
    n = [float(x.rstrip('%')) / (100 if x.endswith('%') else 1) for x in p]
    return n[0] / 255, n[1] / 255, n[2] / 255, n[3] if len(n) > 3 else 1


def out(r, g, b, a=1):
    v = ' '.join(str(round(x * 255)) for x in (r, g, b))
    return f'rgb({v})' if a >= .995 else f'rgb({v} / {round(a * 100)}%)'


def hexa(h, a=1): return out(*parse(h)[:3], a)


def dark(prop, c):
    r, g, b, a = parse(c)
    h, l, s = colorsys.rgb_to_hls(r, g, b)
    chroma = max(r, g, b) - min(r, g, b)
    if prop == 'box-shadow':
        if chroma > .35: return c
        return out(0, 0, 0, min(.6, a * 2.6)) if l < .6 else out(1, 1, 1, a * .1)
    if prop in ('color', 'fill', 'stroke', 'caret-color') or prop.startswith('text-'):
        if l > .985: return c
        if l > .8: return hexa('#2b3846', a) if prop != 'color' else c
        return out(*colorsys.hls_to_rgb(h, max(.6, 1 - l * .75), min(s, .62)), a)
    if prop.startswith(('border', 'outline', 'column-rule')):
        if chroma > .45: return c
        if l > .66: return hexa('#2b3846', a) if chroma < .17 else out(*colorsys.hls_to_rgb(h, .33, .4), a)
        return c if chroma > .2 else hexa('#5e7693', a)
    # фон и свои переменные
    if l > .8:
        if chroma < .075:
            return hexa('#161e29' if l > .985 else '#1b2532' if l > .965 else '#202c3b' if l > .93 else '#26333f', a)
        return out(*colorsys.hls_to_rgb(h, .55, .55), .17 * a)
    if l > .45 and chroma < .2: return hexa('#3d4f63', a)
    return c


def split(css):
    """Правила верхнего уровня: (заголовок, тело)."""
    i, n = 0, len(css)
    while i < n:
        j = css.find('{', i)
        if j < 0: return
        head = css[i:j]
        if ';' in head: head = head[head.rfind(';') + 1:]
        d, k = 1, j + 1
        while k < n and d:
            d += {'{': 1, '}': -1}.get(css[k], 0); k += 1
        yield head.strip(), css[j + 1:k - 1]
        i = k


def decls(body):
    parts, d, cur = [], 0, ''
    for ch in body:
        d += {'(': 1, ')': -1}.get(ch, 0)
        if ch == ';' and d == 0: parts.append(cur); cur = ''
        else: cur += ch
    parts.append(cur)
    for p in parts:
        if ':' in p:
            k, v = p.split(':', 1)
            yield k.strip().lower(), ' '.join(v.split())


def commas(sel):
    d, cur, res = 0, '', []
    for ch in sel:
        d += {'(': 1, '[': 1, ')': -1, ']': -1}.get(ch, 0)
        if ch == ',' and d == 0: res.append(cur); cur = ''
        else: cur += ch
    return [x.strip() for x in res + [cur]]


KIT = set()


def convert(css, ind='', own=False):
    res = []
    for head, body in split(css):
        if head.startswith('@'):
            if head.startswith(('@media', '@supports', '@container', '@layer')):
                if 'print' in head: continue
                inner = convert(body, ind + '  ', own)
                if inner: res.append(f'{ind}{head}{{\n{inner}\n{ind}}}')
            continue
        if ':root' in head or head == 'html': continue
        if own:
            head = ','.join(x for x in commas(' '.join(head.split())) if x not in KIT)
            if not head: continue
        ds = []
        for k, v in decls(body):
            if not PROP.match(k): continue
            if k.startswith('--') and not (COLOR.search(v) or 'var(' in v): continue
            ds.append(f'{k}:' + COLOR.sub(lambda m: dark(k, m.group()), v))
        if ds:
            # правила для голых тегов не усиливаем: иначе они перебьют классы страниц
            sel = ','.join((':root[data-theme=dark] ' if re.search(r'[.#\[]', x) else ':where(:root[data-theme=dark]) ') + x for x in commas(' '.join(head.split())))
            res.append(f'{ind}{sel}{{{";".join(ds)}}}')
    return '\n'.join(res)


def plain_caps(css):
    """Подписи заглавными — обычным регистром и не мельче 12px, как в рабочей системе."""
    res = []
    for head, body in split(css):
        if head.startswith('@'): continue
        if any(k == 'text-transform' and v.startswith('uppercase') for k, v in decls(body)):
            sel = ','.join(':root:root ' + x for x in commas(' '.join(head.split())))
            res.append(f'{sel}{{text-transform:none;letter-spacing:0;font-size:12px}}')
    return '\n'.join(res)


def main():
    app = ROOT / 'app'
    rest = sorted(p.relative_to(app).as_posix() for p in app.rglob('*.css'))
    files = FIRST + [f for f in rest if f not in FIRST and not any(s in f for s in SKIP)]
    chunks = []
    kit = re.sub(r'/\*.*?\*/', '', (app / 'kit/kit.css').read_text(encoding='utf-8'), flags=re.S)
    for head, _ in split(kit): KIT.update(commas(' '.join(head.split())))
    for f in files:
        css = re.sub(r'/\*.*?\*/', '', (app / f).read_text(encoding='utf-8'), flags=re.S)
        chunks.append(f'/* {f} */\n{convert(css, own=f in FIRST[:2])}\n{plain_caps(css)}')
    OUT.write_text('/* Собрано tools/new_style_dark.py — руками не править. */\n' + '\n'.join(chunks) + '\n', encoding='utf-8')
    print(len(files), 'файлов,', OUT.stat().st_size // 1024, 'КБ')


if __name__ == '__main__':
    main()
