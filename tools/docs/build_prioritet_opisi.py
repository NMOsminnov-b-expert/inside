# -*- coding: utf-8 -*-
"""Приоритет позиции описи у осмотрщика — правило и примеры (задача
tz-osmotrschik-i-priemka-prioritet-poziciy-opisi-snimok-iz-spiska-1-in, 14.12.2026).

Книга для человека без контекста (пользователь 14.12.2026: «оформи понятным человеку образом»): зачем приоритет,
откуда исходный, правило словами, пример по шагам, таблицы с подписями словами; формула — отдельным блоком.
Позиции сгенерированы (пользователь: «Ты можешь и сгенерировать подобные данные»); подобные — в рамках одной описи.
Карманы — как в обработанных описях (лист «Правила»). В книге формулы Excel: порог меняется на первом листе.

    python tools/docs/build_prioritet_opisi.py      # docs/осмотры/prioritet-poziciy-opisi.xlsx
"""
import os

from openpyxl import Workbook
from openpyxl.formatting.rule import FormulaRule
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter as L

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'docs', 'осмотры', 'prioritet-poziciy-opisi.xlsx')

HEAD = PatternFill('solid', fgColor='1F4E79')
SUB = PatternFill('solid', fgColor='DCE6F1')
BAND = PatternFill('solid', fgColor='F2F2F2')
ORANGE = PatternFill('solid', fgColor='F8CBAD')
INPUT = PatternFill('solid', fgColor='FFF2CC')
WHITE = Font(bold=True, color='FFFFFF')
BOLD = Font(bold=True)
H1 = Font(bold=True, size=15)
H2 = Font(bold=True, size=12, color='1F4E79')
MUTED = Font(italic=True, color='595959')
THIN = Side(style='thin', color='BFBFBF')
BOX = Border(left=THIN, right=THIN, top=THIN, bottom=THIN)
CENTER = Alignment(horizontal='center', vertical='center', wrap_text=True)
WRAP = Alignment(vertical='top', wrap_text=True)
LEFT = Alignment(vertical='center', wrap_text=True)
SHEET1 = 'Правило'
T = f"'{SHEET1}'!$C$4"  # порог «фотографировать всегда»

BANDS = [(1, 'от 1 000 000'), (2, 'от 500 000 до 1 000 000'), (3, 'от 100 000 до 500 000'),
         (4, 'от 20 000 до 100 000'), (5, 'до 20 000')]

# Сгенерированные позиции: наименование, стоимость строки (сом), сколько таких строк в описи.
ITEMS = [
    ('Рентгеновский аппарат цифровой', 4600000, 1),
    ('Котёл газовый водогрейный', 1840000, 2),
    ('Генератор дизельный 100 кВт', 1250000, 3),
    ('УЗИ-аппарат', 850000, 2),
    ('Станок токарно-винторезный', 720000, 4),
    ('Трансформаторная подстанция', 640000, 6),
    ('Сервер стоечный', 310000, 3),
    ('Копировальный аппарат', 180000, 5),
    ('Кондиционер канальный', 140000, 12),
    ('Ноутбук', 62000, 25),
    ('МФУ лазерное', 34000, 10),
    ('Монитор 24"', 24000, 40),
    ('Системный блок', 18500, 60),
    ('Принтер лазерный', 12000, 15),
    ('Источник бесперебойного питания', 6800, 30),
]
# Доля от m — обычным округлением и не больше «все, кроме одной»: иначе при малом m столбцы идут не по порядку.
def part(q):
    return lambda m: max(min(int(m * q + .5), m - 1), min(1, m - 1))


SCEN = [('ни одной', lambda m: 0), ('одна', lambda m: min(1, m)), ('около четверти', part(.25)),
        ('около половины', part(.5)), ('около трёх четвертей', part(.75)),
        ('все, кроме одной', lambda m: max(m - 1, 0)), ('все', lambda m: m)]


def k_of(c):
    return f'IF({c}>=1000000,1,IF({c}>=500000,2,IF({c}>=100000,3,IF({c}>=20000,4,5))))'


def p_of(c, k, n, m):
    # Вариант А (пользователь 14.12.2026): P̃ = k + (6 − k) · s^(6 − k) — дорогие теряют приоритет плавно.
    return f'=IF({c}>={T},1,MIN(5,INT({k}+(6-{k})*({n}/{m})^(6-{k}))))'


def cell(ws, r, c, v, fill=None, font=None, al=CENTER, fmt=None, box=True):
    x = ws.cell(r, c, v)
    if box: x.border = BOX
    x.alignment = al
    if fill: x.fill = fill
    if font: x.font = font
    if fmt: x.number_format = fmt
    return x


def text(ws, r, v, font=None, span=4, height=None):
    x = ws.cell(r, 1, v)
    x.alignment = WRAP
    if font: x.font = font
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=span)
    if height: ws.row_dimensions[r].height = height
    return r + 1


def sheet_rule(wb):
    ws = wb.active
    ws.title = SHEET1
    for col, w in zip('ABCD', (34, 30, 22, 60)):
        ws.column_dimensions[col].width = w
    r = text(ws, 1, 'Приоритет позиции описи у осмотрщика', H1)
    r = text(ws, r, 'Где это: приложение «Осмотр» на телефоне осмотрщика → объект → опись оборудования учреждения. '
             'Опись — это список имущества учреждения (сотни строк: компьютеры, мебель, котлы, станки). Осмотрщик '
             'фотографирует позиции описи, по снимкам потом оценивают имущество. Приоритет — цифра от 1 до 5 в строке '
             'описи: 1 — снимать в первую очередь, 5 — в последнюю. Список описи упорядочен по приоритету.', height=78)
    r += 1
    cell(ws, r, 1, 'Порог «фотографировать всегда», сом', INPUT, BOLD, LEFT)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
    cell(ws, r, 3, 1500000, INPUT, Font(bold=True, size=12), fmt='# ##0')
    cell(ws, r, 4, 'Значение можно поменять (например, на 1 000 000) — пересчитаются все примеры в книге.', None, MUTED, LEFT, box=False)
    assert r == 4, 'адрес порога T — C4'
    r += 2

    r = text(ws, r, '1. Исходный приоритет — из описи', H2)
    r = text(ws, r, 'При обработке описи каждой строке уже присвоен приоритет по её первоначальной стоимости (стоимость всей '
             'строки, как в описи):', height=32)
    cell(ws, r, 1, 'Первоначальная стоимость строки, сом', HEAD, WHITE)
    ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
    cell(ws, r, 3, 'Приоритет', HEAD, WHITE)
    r += 1
    for k, rng in BANDS:
        cell(ws, r, 1, rng, al=LEFT)
        ws.merge_cells(start_row=r, start_column=1, end_row=r, end_column=2)
        cell(ws, r, 3, k, None, BOLD)
        r += 1
    r += 1

    r = text(ws, r, '2. Что меняется: приоритет снижается, когда такие же позиции уже сфотографированы', H2)
    r = text(ws, r, 'В описи часто много одинаковых строк: 25 ноутбуков, 60 системных блоков, 12 кондиционеров. Для оценки '
             'не нужно снимать каждый — достаточно части. Поэтому чем больше таких же позиций этой описи уже '
             'сфотографировано, тем ниже приоритет оставшихся: осмотрщик сначала снимает то, чего ещё нет на снимках.', height=62)
    r = text(ws, r, '«Такие же» — строки той же описи с тем же наименованием (без учёта заглавных букв и лишних пробелов). '
             'Другие описи и другие учреждения не учитываются. Модели в описях нет, поэтому сравнивается только наименование.', height=46)
    r = text(ws, r, 'Правило:', BOLD)
    for line in [
        '• Позиция дороже порога (ячейка выше) — всегда приоритет 1, сколько бы таких же ни сфотографировали.',
        '• Остальные позиции опускаются от исходного приоритета к 5 по мере того, как растёт доля сфотографированных '
        'таких же. Ничего не снято — приоритет исходный; снято всё — приоритет 5.',
        '• Чем дороже позиция, тем дольше она держит приоритет: дешёвые опускаются равномерно с каждым снимком, '
        'дорогие — почти не меняются, пока не снята бо́льшая часть таких же, и опускаются под конец. Так второй из двух '
        'УЗИ-аппаратов за 850 000 после первого снимка остаётся с приоритетом 2, а не падает до уровня ноутбуков.',
        '• Если хотя бы одна такая же позиция сфотографирована, строка в описи окрашивается оранжевым — осмотрщик видит, '
        'что на неё можно не тратить время. На позиции дороже порога это не распространяется.',
        '• Позиции с исходным приоритетом 5 ниже не опускаются — им остаётся только оранжевая отметка.',
    ]:
        r = text(ws, r, line, height=32)
    r += 1

    r = text(ws, r, '3. Пример по шагам', H2)
    r = text(ws, r, 'В описи школы 10 одинаковых строк «Кондиционер канальный», каждая — 140 000 сом. Исходный приоритет — 3 '
             '(от 100 000 до 500 000).', height=32)
    for line in [
        '• Ни одного не сфотографировано — у всех 10 приоритет 3.',
        '• Сфотографирован 1 — у оставшихся 9 приоритет всё ещё 3, но строки уже оранжевые.',
        '• Сфотографировано до 6 — приоритет оставшихся всё ещё 3.',
        '• Сфотографировано 7 или 8 — у оставшихся приоритет 4.',
        '• Сфотографировано 9 — у последнего приоритет 5.',
        'Если бы кондиционер стоил 1 800 000 (дороже порога), все 10 оставались бы с приоритетом 1 до конца.',
    ]:
        r = text(ws, r, line)
    r += 1

    # Формула системой (пользователь 14.12.2026: «математически записанная формула. непрерывная. Если система формул —
    # оформи как систему»). P̃ — непрерывный приоритет, на экране — его целая часть (INT в формулах листов).
    r = text(ws, r, '4. Формула', H2)
    r = text(ws, r, 'Обозначения: C — первоначальная стоимость строки, сом; T — порог «фотографировать всегда» (ячейка C4); '
             'm — строк с тем же наименованием в описи (включая эту); n — сколько из них сфотографировано; '
             's = n / m — доля сфотографированных, от 0 до 1.', height=46)
    mono = Font(name='Consolas', size=11)
    for block in [
        ['           ⎧ 1,   C ≥ 1 000 000',
         '           ⎪ 2,   500 000 ≤ C < 1 000 000',
         ' k(C)  =   ⎨ 3,   100 000 ≤ C < 500 000          исходный приоритет из описи',
         '           ⎪ 4,   20 000 ≤ C < 100 000',
         '           ⎩ 5,   C < 20 000'],
        [' P̃(C, s)  =  k(C) + (6 − k(C)) · s^(6 − k(C)),    s = n / m ∈ [0; 1]',
         '                     непрерывный приоритет: при s = 0 равен k, при s = 1 равен 6;',
         '                     степень 6 − k: у дешёвых (k = 5) рост равномерный, у дорогих (k = 1, 2) —',
         '                     медленный в начале и быстрый под конец'],
        ['              ⎧ 1,                  C ≥ T',
         ' P(C, s)  =   ⎨                                приоритет на экране, целое от 1 до 5',
         '              ⎩ min(5; ⌊P̃(C, s)⌋),  C < T'],
        ['              ⎧ 1,   n ≥ 1  и  C < T',
         ' O(C, n)  =   ⎨                                оранжевая строка (1 — да, 0 — нет)',
         '              ⎩ 0,   иначе'],
        [' Порядок описи: по P по возрастанию; при равном P — по P̃ по возрастанию; затем по номеру строки.'],
    ]:
        for line in block:
            r = text(ws, r, line, mono)
        r += 1
    r = text(ws, r, 'Пример: кондиционер 140 000 сом, k = 3, в описи 10 таких же, сфотографировано 7: s = 0,7; '
             'P̃ = 3 + 3 · 0,7³ = 3 + 3 · 0,343 = 4,03; P = ⌊4,03⌋ = 4; строка оранжевая.', height=32)
    r += 1
    text(ws, r, 'Позиции в примерах книги придуманы для наглядности; стоимости и число одинаковых строк — типичные для описей.', MUTED)


def sheet_examples(wb):
    ws = wb.create_sheet('Примеры')
    span = 4 + 2 * len(SCEN)
    r = text(ws, 1, 'Как меняется приоритет: 15 позиций, от самых дорогих к самым дешёвым', H1, span)
    r = text(ws, r, 'Каждая строка — одна позиция описи. Справа — что будет с её приоритетом, если таких же позиций в описи '
             'сфотографировано ни одной, одна, четверть и так далее. Оранжевая ячейка — строка в описи у осмотрщика '
             'будет оранжевой. Порог «фотографировать всегда» — на листе «Правило».', None, span, 48)
    r += 1
    h1, h2 = r, r + 1
    for j, h in enumerate(['Исходный приоритет (из описи)', 'Позиция', 'Стоимость строки, сом', 'Таких же строк в описи'], 1):
        cell(ws, h1, j, h, HEAD, WHITE)
        ws.merge_cells(start_row=h1, start_column=j, end_row=h2, end_column=j)
    for s, (label, _) in enumerate(SCEN):
        c = 5 + s * 2
        cell(ws, h1, c, f'Сфотографировано таких же: {label}', HEAD, WHITE)
        ws.merge_cells(start_row=h1, start_column=c, end_row=h1, end_column=c + 1)
        cell(ws, h2, c, 'снято, шт', SUB, BOLD)
        cell(ws, h2, c + 1, 'приоритет', SUB, BOLD)
    ws.row_dimensions[h1].height = 46
    first = h2 + 1
    for i, (name, cost, m) in enumerate(ITEMS, first):
        fill = BAND if ((i - first) // 3) % 2 else None
        cell(ws, i, 1, f'={k_of(f"C{i}")}', fill, BOLD)
        cell(ws, i, 2, name, fill, al=LEFT)
        cell(ws, i, 3, cost, fill, fmt='# ##0')
        cell(ws, i, 4, m, fill)
        for s, (_, nf) in enumerate(SCEN):
            c = 5 + s * 2
            cell(ws, i, c, nf(m), fill)
            cell(ws, i, c + 1, p_of(f'$C{i}', f'$A{i}', f'{L(c)}{i}', f'$D{i}'), fill, BOLD)
            ws.conditional_formatting.add(f'{L(c + 1)}{i}', FormulaRule(formula=[f'AND({L(c)}{i}>=1,$C{i}<{T})'], fill=ORANGE))
    for j, w in enumerate([12, 32, 13, 11] + [8, 10] * len(SCEN), 1):
        ws.column_dimensions[L(j)].width = w
    ws.freeze_panes = ws.cell(first, 5)


def sheet_progress(wb):
    ws = wb.create_sheet('По одному снимку')
    cols = [('Котёл газовый', 1840000), ('Генератор дизельный', 1250000), ('Станок токарный', 720000),
            ('Сервер стоечный', 310000), ('Ноутбук', 62000), ('Системный блок', 18500)]
    m = 10
    span = 1 + len(cols)
    r = text(ws, 1, 'Снимок за снимком: в описи по 10 одинаковых строк', H1, span)
    r = text(ws, r, 'Шесть позиций из разных ценовых групп. Каждой — по 10 одинаковых строк в описи. Строки таблицы — сколько '
             'из 10 уже сфотографировано, в ячейках — приоритет оставшихся. Генератор (1 250 000) показывает разницу '
             'порогов: при пороге 1 500 000 он опускается, при пороге 1 000 000 — всегда приоритет 1.', None, span, 62)
    r += 1
    cell(ws, r, 1, 'Позиция', HEAD, WHITE)
    cell(ws, r + 1, 1, 'Стоимость строки, сом', SUB, BOLD)
    cell(ws, r + 2, 1, 'Исходный приоритет', SUB, BOLD)
    cell(ws, r + 3, 1, 'Сфотографировано из 10', HEAD, WHITE)
    for j, (name, cost) in enumerate(cols, 2):
        cell(ws, r, j, name, HEAD, WHITE)
        cell(ws, r + 1, j, cost, SUB, fmt='# ##0')
        cell(ws, r + 2, j, f'={k_of(f"{L(j)}${r + 1}")}', SUB, BOLD)
        cell(ws, r + 3, j, 'приоритет оставшихся', HEAD, WHITE)
    base = r + 4
    for n in range(m + 1):
        row = base + n
        cell(ws, row, 1, n, None, BOLD)
        for j in range(2, 2 + len(cols)):
            cell(ws, row, j, p_of(f'{L(j)}${r + 1}', f'{L(j)}${r + 2}', f'$A{row}', m), None, BOLD)
            ws.conditional_formatting.add(f'{L(j)}{row}', FormulaRule(formula=[f'AND($A{row}>=1,{L(j)}${r + 1}<{T})'], fill=ORANGE))
    ws.column_dimensions['A'].width = 24
    for j in range(2, 2 + len(cols)):
        ws.column_dimensions[L(j)].width = 17
    ws.freeze_panes = ws.cell(base, 2)


def main():
    wb = Workbook()
    sheet_rule(wb)
    sheet_examples(wb)
    sheet_progress(wb)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    wb.save(OUT)
    print(OUT)


if __name__ == '__main__':
    main()
