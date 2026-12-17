# -*- coding: utf-8 -*-
"""«Осмотр: полное описание» — текст без схем для страницы ЦОД «Осмотр» в Confluence и docx для проверки.

Просьба пользователя 14.12.2026: «оформить все же без диаграмм… подними ВСЕ по осмотрам и текущим процессам. Все,
что связано с осмотрами, регионалами, осмотрщиками… Личных карточек, отчетов, да и много чего еще нет».
Источник — нынешнее поведение макета (надписи экранов регионала, осмотрщика, приёмки ЦОД, сканов) и решения графа.
Один текст — два вывода: docx (главы — заголовки 1-го уровня) и разметка хранения Confluence (главы — H3, разделы — H4,
потому что на странице они стоят под H2 «Макет осмотра…»).

    python tools/docs/build_osmotr_polnoe.py   # → docs/осмотры/osmotr-polnoe-opisanie.docx и …/confluence/osmotr-polnoe.xhtml
"""
import datetime
import html
import os
import sys

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
OUT_DOCX = os.path.join(ROOT, 'docs', 'осмотры', 'osmotr-polnoe-opisanie.docx')
OUT_DIAG = os.path.join(ROOT, 'docs', 'осмотры', 'osmotr-polnoe-s-diagrammami.docx')
OUT_XHTML = os.path.join(ROOT, 'docs', 'осмотры', 'confluence', 'osmotr-polnoe.xhtml')

# Блоки: ('h1', текст) — глава; ('h2', текст) — раздел; ('p', текст); ('ul', [пункты]); ('ol', [пункты]);
# ('t', [шапка], [[строки]]). В пунктах «Слово: текст» — слово до двоеточия жирным.
B = []


def h1(t): B.append(('h1', t))
def h2(t): B.append(('h2', t))
def p(t): B.append(('p', t))
def ul(*items): B.append(('ul', list(items)))
def ol(*items): B.append(('ol', list(items)))
def t(head, *rows): B.append(('t', head, list(rows)))
def img(key, caption): B.append(('img', key, caption))  # схема процесса (build_processy_osmotrov)
def snimok(key, caption, **o): B.append(('snimok', key, caption, o))  # размеченный снимок экрана (osmotr_snimki)


# Текст — по файлу на подстраницу в tools/docs/osmotr_tekst/ (развёрнуто, правило 14.12.2026
# dokumenty-dlya-cheloveka-razvernuto-i-ponyatno-cheloveku-vne-konteksta). Файлы исполняются по порядку в общем
# пространстве имён с помощниками h1/h2/p/ul/ol/t; блоки каждого файла запоминаются для его подстраницы.
TEXT_DIR = os.path.join(os.path.dirname(__file__), 'osmotr_tekst')
PAGE_FILES = [
    ('Осмотр: путь объекта, понятия, статусы', 'p1_put.py'),
    ('Осмотр: экран регионала', 'p2_regional.py'),
    ('Осмотр: личная карточка осмотрщика', 'p3_kartochka.py'),
    ('Осмотр: страница осмотрщика', 'p4_osmotrschik.py'),
    ('Осмотр: описи, механизмы, ТС', 'p5_opisi_ts.py'),
    ('Осмотр: приёмка ЦОД и сканы', 'p6_priemka.py'),
    ('Осмотр: уведомления', 'p7_uvedomleniya.py'),
]
PAGE_BLOCKS = []
_ns = {'h1': h1, 'h2': h2, 'p': p, 'ul': ul, 'ol': ol, 't': t, 'img': img, 'snimok': snimok}
for _title, _fn in PAGE_FILES:
    _start = len(B)
    with open(os.path.join(TEXT_DIR, _fn), encoding='utf-8') as _f:
        exec(compile(_f.read(), _fn, 'exec'), _ns)
    PAGE_BLOCKS.append((_title, B[_start:]))


# --- вывод ---------------------------------------------------------------------------------------------------------------

def split_word(it):
    word, sep, rest = it.partition(': ')
    if sep and len(word) <= 48 and '.' not in word and not word.startswith('«') and not word.startswith('Если'):
        return word, rest
    return None, it


def set_cell_bg(cell, hexcolor):
    tcpr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hexcolor)
    tcpr.append(shd)


def to_docx(path, images=None):
    doc = Document()
    sec = doc.sections[0]
    sec.left_margin = sec.right_margin = Cm(2)
    sec.top_margin = sec.bottom_margin = Cm(1.8)
    doc.styles['Normal'].font.name = 'Calibri'
    doc.styles['Normal'].font.size = Pt(11)
    for s in ('Title', 'Heading 1', 'Heading 2'):
        doc.styles[s].font.color.rgb = RGBColor(0x1E, 0x29, 0x3B)
    doc.add_heading('Осмотр: полное описание', 0)
    m = doc.add_paragraph('Осмотры, регионалы и осмотрщики: экраны, действия и правила. Состояние на %s.'
                          % datetime.date.today().strftime('%d.%m.%Y'))
    m.runs[0].italic = True
    fig = 0
    for b in B:
        k = b[0]
        if k in ('img', 'snimok'):
            if images and b[1] in images:
                from PIL import Image
                from docx.enum.text import WD_ALIGN_PARAGRAPH
                w, h = Image.open(images[b[1]]).size
                doc.add_picture(images[b[1]], width=Cm(min(16.5, 23.5 * w / h, b[3].get('width', 900) / 900 * 16.5 if k == 'snimok' else 16.5)))
                doc.paragraphs[-1].alignment = WD_ALIGN_PARAGRAPH.CENTER
                doc.paragraphs[-1].paragraph_format.keep_with_next = True
                fig += 1
                cap = doc.add_paragraph('Рисунок %d. %s' % (fig, b[2]))
                cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
                cap.runs[0].italic = True
                cap.runs[0].font.size = Pt(10)
                if k == 'snimok':
                    for i, (_, txt) in enumerate(b[3].get('marks', []), 1):
                        par = doc.add_paragraph()
                        par.paragraph_format.left_indent = Cm(0.6)
                        par.paragraph_format.space_after = Pt(2)
                        par.add_run('%d — ' % i).bold = True
                        par.add_run(txt)
            continue
        if k == 'h1':
            doc.add_heading(b[1], 1)
        elif k == 'h2':
            doc.add_heading(b[1], 2)
        elif k == 'p':
            doc.add_paragraph(b[1])
        elif k in ('ul', 'ol'):
            for it in b[1]:
                par = doc.add_paragraph(style='List Bullet' if k == 'ul' else 'List Number')
                w, rest = split_word(it) if k == 'ul' else (None, it)
                if w:
                    par.add_run(w + ': ').bold = True
                par.add_run(rest)
        elif k == 't':
            head, rows = b[1], b[2]
            tb = doc.add_table(rows=1, cols=len(head))
            tb.style = 'Table Grid'
            tb.alignment = WD_TABLE_ALIGNMENT.CENTER
            for i, h in enumerate(head):
                c = tb.rows[0].cells[i]
                c.text = ''
                c.paragraphs[0].add_run(h).bold = True
                set_cell_bg(c, 'E8EEF6')
            for r in rows:
                cells = tb.add_row().cells
                for i, v in enumerate(r):
                    cells[i].text = v
            for row in tb.rows:
                for c in row.cells:
                    for pp in c.paragraphs:
                        pp.paragraph_format.space_after = Pt(0)
                        for rr in pp.runs:
                            rr.font.size = Pt(10)
            doc.add_paragraph()
    os.makedirs(os.path.dirname(path), exist_ok=True)
    doc.save(path)


def e(s):
    return html.escape(s, quote=False)


FIG = [0]


def att_name(b):
    return ('osm-snimok-%s.png' if b[0] == 'snimok' else 'osm-shema-%s.png') % b[1]


def to_xhtml(path):
    out = []
    for b in B:
        k = b[0]
        if k in ('img', 'snimok'):
            FIG[0] += 1
            out.append('<p style="text-align: center;"><ac:image ac:align="center" ac:width="%d"><ri:attachment ri:filename="%s" />'
                       '</ac:image></p>' % (b[3].get('width', 900) if k == 'snimok' else 1000, e(att_name(b))))
            out.append('<p style="text-align: center;"><em>Рисунок %d. %s</em></p>' % (FIG[0], e(b[2])))
            if k == 'snimok' and b[3].get('marks'):
                out.append('<ol>%s</ol>' % ''.join('<li>%s</li>' % e(txt) for _, txt in b[3]['marks']))
            continue
        if k == 'h1':
            out.append('<h3>%s</h3>' % e(b[1]))
        elif k == 'h2':
            out.append('<h4>%s</h4>' % e(b[1]))
        elif k == 'p':
            out.append('<p>%s</p>' % e(b[1]))
        elif k in ('ul', 'ol'):
            li = []
            for it in b[1]:
                w, rest = split_word(it) if k == 'ul' else (None, it)
                li.append('<li>%s%s</li>' % ('<strong>%s:</strong> ' % e(w) if w else '', e(rest)))
            out.append('<%s>%s</%s>' % (k, ''.join(li), k))
        elif k == 't':
            head, rows = b[1], b[2]
            tr = ['<tr>%s</tr>' % ''.join('<th>%s</th>' % e(h) for h in head)]
            tr += ['<tr>%s</tr>' % ''.join('<td>%s</td>' % e(v) for v in r) for r in rows]
            out.append('<table><tbody>%s</tbody></table>' % ''.join(tr))
    if path is None:
        return '\n'.join(out)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, 'w', encoding='utf-8') as f:
        f.write('\n'.join(out))


GL = '<ac:link ac:anchor="%s"><ri:page ri:content-title="Глоссарий" ri:space-key="BE" /><ac:plain-text-link-body><![CDATA[%s]]></ac:plain-text-link-body></ac:link>'
USERS = ', '.join('<ac:link><ri:user ri:userkey="%s" /></ac:link>' % k for k in
                  ('ff808181a139e59301a139ea7093008e', 'ff808181a139e59301a139ea708b006e', 'ff808181a1ba6f9801a1d08b44e00002'))
DOCX_NAME = 'Осмотры — бизнес-процессы (обновлённая версия 14.12.2026).docx'


def head_xhtml():
    rows = [('Владелец', GL % ('cod', 'ЦОД')),
            ('Статус', '<ac:structured-macro ac:name="status" ac:schema-version="1"><ac:parameter ac:name="colour">Yellow</ac:parameter>'
                       '<ac:parameter ac:name="title">На проверке</ac:parameter></ac:structured-macro>'),
            ('Проверяющие', USERS),
            ('Источник', 'Макет осмотра на %s; файл «%s» на странице «Осмотр»' % (datetime.date.today().strftime('%d.%m.%Y'), e(DOCX_NAME))),
            ('В системе', 'Макет: экран регионала, страница осмотрщика, приёмка ЦОД')]
    tb = ''.join('<tr><th>%s</th><td>%s</td></tr>' % r for r in rows)
    return '<ac:structured-macro ac:name="details" ac:schema-version="1"><ac:rich-text-body><table><tbody>%s</tbody></table></ac:rich-text-body></ac:structured-macro>' % tb


def to_pages(folder, images=None):
    import json
    import shutil
    manifest = []
    for i, (title, blocks) in enumerate(PAGE_BLOCKS, 1):
        FIG[0] = 0
        with open(os.path.join(folder, 'podstr-%d.xhtml' % i), 'w', encoding='utf-8') as f:
            f.write(head_xhtml() + '<p><strong>%s</strong></p>' % e(title) + body_levels(blocks))
        files = []
        for b in blocks:
            if b[0] in ('img', 'snimok') and images and b[1] in images:
                dst = os.path.join(folder, 'img', att_name(b))
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                shutil.copy2(images[b[1]], dst)
                files.append(dst)
        manifest.append({'title': title, 'xhtml': os.path.join(folder, 'podstr-%d.xhtml' % i), 'images': files})
    with open(os.path.join(folder, 'podstr.json'), 'w', encoding='utf-8') as f:
        json.dump(manifest, f, ensure_ascii=False, indent=1)


def body_levels(blocks):
    global B
    keep = B
    B = blocks
    s = to_xhtml(None)
    B = keep
    return s.replace('<h3>', '<h2>').replace('</h3>', '</h2>').replace('<h4>', '<h3>').replace('</h4>', '</h3>')


def words():
    n = 0
    for b in B:
        if b[0] in ('h1', 'h2', 'p'):
            n += len(b[1].split())
        elif b[0] in ('ul', 'ol'):
            n += sum(len(x.split()) for x in b[1])
        elif b[0] == 't':
            n += sum(len(v.split()) for r in [b[1]] + b[2] for v in r)
        elif b[0] == 'snimok':
            n += sum(len(x.split()) for _, x in b[3].get('marks', []))
    return n


if __name__ == '__main__':
    to_docx(OUT_DOCX)
    images = None
    if '--diagrams' in sys.argv or '--images' in sys.argv:
        import tempfile
        sys.path.insert(0, os.path.dirname(__file__))
        from build_processy_osmotrov import render, SPECS
        folder = tempfile.mkdtemp(prefix='osm_diag_')
        images = render(SPECS, folder)
        if '--images' in sys.argv:
            from osmotr_snimki import capture
            only = [a.split('=', 1)[1] for a in sys.argv if a.startswith('--only=')]
            shots = [(b[1], b[3]) for b in B if b[0] == 'snimok' and (not only or b[1] in only[0].split(','))]
            images.update(capture(shots, os.path.join(ROOT, 'docs', 'осмотры', 'snimki')))
        to_docx(OUT_DIAG, images)
        print(OUT_DIAG)
    to_xhtml(OUT_XHTML)
    to_pages(os.path.dirname(OUT_XHTML), images)
    print(OUT_DOCX)
    print(OUT_XHTML)
    print('слов:', words())
