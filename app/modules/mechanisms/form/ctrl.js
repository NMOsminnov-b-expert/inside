// Контроллер формы «Механизмы и оборудование» (объект имущества любого типа
// ОЦ и ОЦ «Механизмы и оборудование» — двери в ../card.js).
//
// Правило на всю карточку: пока человек печатает, карточка целиком не
// перерисовывается — полная отрисовка заменила бы поле вместе с курсором.
// Набранное пишется в данные сразу, а таблица состава над карточкой единицы
// обновляется точечно (refreshList). Полная отрисовка — только там, где меняется
// сам состав карточки: выбор в классификаторе, добавление и удаление.
import { confirmDialog } from '../../../kernel/dialog.js';
import { bindNumField, isExpr } from '../../../kernel/numField.js';
import { bindRangeField } from '../../../kernel/rangeField.js';
import { bindCatSearch } from './catSearch.js';
import { bindAutoGrowAll } from '../../../kernel/autoGrow.js';
import { bindCheckedField, setFieldError } from '../../../kernel/fieldError.js';
import { openPhotoInPlace } from '../../../kernel/viewer/state.js';
import { pickFile, attachedFileFrom, isFileTooLarge, MAX_DOC_FILE_MB } from '../../../kernel/fileUpload.js';
import { addPhotoFile, photoPages } from '../photos.js';
import { unitsTable, selectedUnit, modOpen } from './view.js';
import { MECH_REPAIR } from '../data/mechFields.js';
import {
  mechUnits, createUnit, setClass, setSub, unitTitle, dropUnitPhotos, syncMechName,
} from './model.js';

let fieldSeq = 1;

// Первая буква — заглавная, прямо в поле; курсор остаётся там, где был.
function capInput(el) {
  const v = el.value;
  const up = v.charAt(0).toLocaleUpperCase('ru') + v.slice(1);
  if (up !== v) {
    const at = el.selectionStart;
    el.value = up;
    try { el.setSelectionRange(at, at); } catch (e) { /* поле без выделения */ }
  }
  return up;
}

const MIN_YEAR = 1900;

function yearError(v) {
  const t = String(v || '').trim();
  if (!t) return '';
  if (!/^\d{4}$/.test(t)) return 'Год — четыре цифры';
  const y = +t;
  const max = new Date().getFullYear();
  if (y < MIN_YEAR || y > max) return `Год от ${MIN_YEAR} до ${max}`;
  return '';
}

function qtyError(v) {
  const t = String(v || '').trim();
  if (!t) return 'Укажите количество';
  if (!/^\d+$/.test(t) || +t < 1) return 'Целое число, не меньше 1';
  return '';
}

export function bindMechForm(ctx, oi) {
  const s = ctx.scope;
  // Плашка с подписью объекта есть у карточки ОИ; у ОЦ «Механизмы» её нет.
  const updatePlate = () => { if (ctx.updatePlate) ctx.updatePlate(); };
  const unit = selectedUnit(ctx, oi);

  const select = (id) => {
    ctx.ui.mechSel = { ...(ctx.ui.mechSel || {}), [oi.id]: id };
  };

  // Отрисовка асинхронная: карточка подгружается лениво. Всё, что после неё
  // работает с разметкой (фокус, прокрутка), должно её дождаться — иначе
  // фокус ставится на элемент, которого уже нет.
  const rerender = () => {
    syncMechName(oi);
    return ctx.render();
  };

  // --- Перечень единиц -----------------------------------------------------

  // Таблица перерисовывается целиком, но это отдельный блок: поле, в котором
  // стоит курсор, живёт в карточке единицы ниже и не задевается.
  const refreshList = () => {
    syncMechName(oi);
    const wrap = s.$('.mu-table-wrap');
    if (wrap) {
      wrap.outerHTML = unitsTable(ctx, oi, selectedUnit(ctx, oi));
      bindList();
    }
    const title = s.$('.mu-title');
    if (title && unit) title.textContent = unitTitle(unit);
    updatePlate();
  };

  function bindList() {
    s.$$('[data-mu-pick]').forEach((tr) => {
      tr.onclick = (e) => {
        if (e.target.closest('button')) return;
        select(tr.dataset.muPick);
        ctx.render();
      };
      // С клавиатуры строка выбирается так же, как щелчком: Enter или пробел.
      tr.onkeydown = async (e) => {
        if (e.target !== tr || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        select(tr.dataset.muPick);
        await ctx.render();
        const again = s.$(`[data-mu-pick="${tr.dataset.muPick}"]`);
        if (again) again.focus();
      };
    });

    s.$$('[data-mu-del]').forEach((b) => b.onclick = async (e) => {
      e.stopPropagation();
      const list = mechUnits(oi);
      const u = list.find((x) => x.id === b.dataset.muDel);
      if (!u) return;

      // Удаление единицы уносит её параметры и фото — спрашиваем. Последняя
      // единица не удаляется, а очищается: ОИ без состава не бывает, убрать
      // объект целиком можно в перечне ОИ записи.
      const last = list.length === 1;
      // Единица из описи (fromInventory.js) убирается из карточки, а в описи позиция остаётся — «вне карточки»
      // (задание «механизмы — карточки из описи», 23.11.2026: «Удалить элемент. (в описи он сохраняется)»).
      const fromInv = !!(u.src && u.src.invId);
      const ok = await confirmDialog({
        title: last ? 'Очистить единицу' : 'Убрать единицу',
        text: last
          ? `«${unitTitle(u)}» — единственная единица в составе. Её сведения и фото будут очищены.${fromInv ? ' В описи позиция остаётся.' : ''}`
          : `Убрать «${unitTitle(u)}» из состава? Её сведения и фото будут удалены.${fromInv ? ' В описи позиция остаётся.' : ''}`,
        okLabel: last ? 'Очистить' : 'Убрать',
        danger: true,
      });
      if (!ok) return;

      dropUnitPhotos(oi, u);
      const at = list.indexOf(u);
      if (last) {
        list.splice(0, 1, createUnit());
        select(list[0].id);
      } else {
        list.splice(at, 1);
        select(list[Math.min(at, list.length - 1)].id);
      }
      rerender();
      ctx.toast(last ? 'Единица очищена' : 'Единица убрана', 'ok');
    });
  }
  bindList();

  const add = s.$('[data-mu-add]');
  if (add) add.onclick = async (e) => {
    e.stopPropagation();
    const u = createUnit();
    mechUnits(oi).push(u);
    select(u.id);
    await rerender();
    // Новая единица начинается с классификации — туда и ставим фокус. Фокус —
    // на видимую кнопку списка: нативный <select> скрыт (kernel/dropdown.js),
    // и фокус на нём с клавиатуры не виден и не открывает список.
    const cls = s.$('[data-mu-cls]');
    const q = s.$('#q-mech-unit');
    if (q) q.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    const btn = cls && cls.parentElement ? cls.parentElement.querySelector('[data-pick-btn]') : null;
    (btn || cls)?.focus();
  };

  // Название списка — производная подпись ОИ меняется по ходу набора,
  // карточка при этом не перерисовывается.
  const group = s.$('[data-mu-group]');
  if (group) group.oninput = () => {
    oi.groupName = group.value.trim();
    syncMechName(oi);
    updatePlate();
  };

  // Контакты перечня: имя, телефон, комментарий; строки добавляются по одной.
  const contactOf = (id) => (oi.contacts || []).find((c) => c.id === id);
  [['muCname', 'name'], ['muCphone', 'phone'], ['muCnote', 'comment']].forEach(([attr, field]) => {
    const sel = '[data-' + attr.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase()) + ']';
    s.$$(sel).forEach((inp) => inp.oninput = () => {
      const c = contactOf(inp.dataset[attr]);
      if (c) c[field] = inp.value;
    });
  });
  s.$$('[data-mu-cdel]').forEach((b) => b.onclick = () => {
    oi.contacts = (oi.contacts || []).filter((c) => c.id !== b.dataset.muCdel);
    ctx.render();
  });
  const cadd = s.$('[data-mu-cadd]');
  if (cadd) cadd.onclick = async (e) => {
    e.stopPropagation();
    const c = { id: `mc-${Date.now().toString(36)}-${fieldSeq++}`, name: '', phone: '', comment: '' };
    oi.contacts = [...(oi.contacts || []), c];
    await ctx.render();
    const inp = s.$(`[data-mu-cname="${c.id}"]`);
    if (inp) inp.focus();
  };

  s.$$('[data-mu-step]').forEach((b) => b.onclick = (e) => {
    e.stopPropagation();
    const list = mechUnits(oi);
    const at = list.indexOf(unit) + +b.dataset.muStep;
    if (at < 0 || at >= list.length) return;
    select(list[at].id);
    ctx.render();
  });

  if (!unit) return;
  select(unit.id);

  // --- Классификация --------------------------------------------------------

  bindCatSearch(s, unit, () => rerender());

  const cls = s.$('[data-mu-cls]');
  if (cls) cls.onchange = () => { setClass(unit, cls.value); rerender(); };

  const sub = s.$('[data-mu-sub]');
  if (sub) sub.onchange = () => { setSub(unit, sub.value); rerender(); };

  const type = s.$('[data-mu-type]');
  if (type) type.onchange = () => { unit.type = type.value; rerender(); };

  // --- Общие сведения -------------------------------------------------------

  const name = s.$('[data-mu-name]');
  if (name) name.oninput = () => { unit.name = name.value; refreshList(); };

  const inv = s.$('[data-mu-inv]');
  if (inv) inv.oninput = () => { unit.inv = inv.value; };

  // Страна всегда с заглавной (заметки пользователя 30.09.2026) — правится
  // прямо при наборе, курсор остаётся на месте.
  const country = s.$('[data-mu-country]');
  if (country) country.oninput = () => { unit.country = capInput(country); };

  // Состояние — в строку состава сразу (колонка «Состояние»). Карточка
  // перерисовывается: под полем — описание состояния, у «В ремонте»
  // комментарий становится обязательным.
  const stateSel = s.$('[data-mu-state]');
  if (stateSel) stateSel.onchange = () => { unit.state = stateSel.value; rerender(); };

  const made = s.$('[data-mu-made]');
  bindCheckedField(made, yearError, (v) => { unit.madeYear = v; });

  const year = s.$('[data-mu-year]');
  bindCheckedField(year, yearError, (v) => { unit.year = v; refreshList(); });

  // Количество — такое же числовое поле, как остальные величины: принимает и
  // «3*4». Своя проверка навешана отдельно, потому что bindCheckedField писал
  // бы значение вторым обработчиком, поверх нормализованного.
  const qty = s.$('[data-mu-qty]');
  if (qty) {
    bindNumField(qty, (v) => {
      if (setFieldError(qty, qtyError(v))) return;
      unit.qty = v;
      refreshList();
    }, 'int');
    // Пока набирают выражение, ошибку не показываем: «3*» — это не ошибка, это
    // недонабранное выражение.
    qty.addEventListener('input', () => {
      setFieldError(qty, isExpr(qty.value) ? '' : qtyError(qty.value));
    });
  }

  bindNumField(s.$('[data-mu-cost]'), (v) => { unit.cost = v; refreshList(); });

  // --- Параметры ------------------------------------------------------------

  // Поля категории (data/mechFields.js). Все виды значений пишутся одинаково —
  // по ключу поля; единица измерения лежит отдельным ключом «<ключ>@unit», это
  // разные сведения: «400» и «кВА».
  //
  // Списки и даты пишутся по change, текст и числа — по ходу набора: список
  // меняется целиком, а в текст можно вписать что угодно и передумать.
  const write = (key, value) => {
    unit.params = unit.params || {};
    if (value) unit.params[key] = value;
    else delete unit.params[key];
  };

  s.$$('[data-mu-f]').forEach((el) => {
    const key = el.dataset.muF;
    if (el.dataset.num) {
      bindNumField(el, (v) => write(key, v), el.dataset.num);
      return;
    }
    if (el.hasAttribute('data-range')) {
      bindRangeField(el, (v) => write(key, v));
      return;
    }
    const set = () => write(key, el.hasAttribute('data-cap') ? capInput(el) : el.value);
    if (el.tagName === 'SELECT' || el.type === 'date') el.onchange = set;
    else el.oninput = set;
  });

  // Флажки: значение — массив отмеченных в порядке списка.
  s.$$('[data-mu-check]').forEach((el) => {
    el.onchange = () => {
      const key = el.dataset.muCheck;
      const on = s.$$(`[data-mu-check="${key}"]`).filter((x) => x.checked).map((x) => x.value);
      write(key, on.length ? on : '');
    };
  });

  s.$$('[data-mu-unit]').forEach((el) => {
    el.onchange = () => write(el.dataset.muUnit + '@unit', el.value);
  });

  // --- Комментарий ----------------------------------------------------------
  // Поле растёт по тексту: прокрутка внутри маленького окошка прячет
  // написанное, а комментарий как раз и читают целиком.
  const comment = s.$('[data-mu-comment]');
  if (comment) {
    // «В ремонте» без причины — сообщение у поля, пока причину не впишут.
    const repairCheck = () => setFieldError(comment,
      unit.state === MECH_REPAIR && !comment.value.trim() ? 'Укажите причину ремонта' : '');
    repairCheck();
    comment.oninput = () => { unit.comment = comment.value; repairCheck(); };
  }

  // Многострочные поля растут под текст, а после ручной растяжки держат размер.
  ctx.ui.growSizes = ctx.ui.growSizes || {};
  bindAutoGrowAll(s, ctx.ui.growSizes);

  // --- Свои поля ------------------------------------------------------------

  const fieldOf = (id) => (unit.extra || []).find((f) => f.id === id);

  s.$$('[data-mu-xlabel]').forEach((inp) => inp.oninput = () => {
    const f = fieldOf(inp.dataset.muXlabel);
    if (f) f.label = inp.value;
  });
  s.$$('[data-mu-xvalue]').forEach((inp) => inp.oninput = () => {
    const f = fieldOf(inp.dataset.muXvalue);
    if (f) f.value = inp.value;
  });
  s.$$('[data-mu-xdel]').forEach((b) => b.onclick = () => {
    unit.extra = (unit.extra || []).filter((f) => f.id !== b.dataset.muXdel);
    ctx.render();
  });

  const xadd = s.$('[data-mu-xadd]');
  if (xadd) xadd.onclick = async () => {
    const f = { id: `mf-${Date.now().toString(36)}-${fieldSeq++}`, label: '', value: '' };
    unit.extra = [...(unit.extra || []), f];
    await ctx.render();
    const inp = s.$(`[data-mu-xlabel="${f.id}"]`);
    if (inp) inp.focus();
  };

  // --- Модули линии ---------------------------------------------------------
  // Название, комментарий и свои поля пишутся по ходу набора; добавление и
  // удаление перерисовывают карточку, фокус — в новое поле.
  const modOf = (id) => (unit.modules || []).find((m) => m.id === id);
  const opened = modOpen(ctx, unit);
  // Раскрыть или свернуть модуль; «Развернуть все / Свернуть все».
  s.$$('[data-mu-mtoggle]').forEach((b) => b.onclick = async () => {
    const id = b.dataset.muMtoggle;
    if (opened.has(id)) opened.delete(id); else opened.add(id);
    await ctx.render();
    const again = s.$(`[data-mu-mtoggle="${id}"]`);
    if (again) again.focus();
  });
  const mall = s.$('[data-mu-mall]');
  if (mall) mall.onclick = () => {
    (unit.modules || []).forEach((m) => (mall.dataset.muMall === '1' ? opened.add(m.id) : opened.delete(m.id)));
    ctx.render();
  };
  const modField = (key) => { const [mid, fid] = key.split('|'); const m = modOf(mid); return m && (m.extra || []).find((f) => f.id === fid); };
  // Название и сводка в строке модуля обновляются по ходу набора, без перерисовки.
  const syncRow = (m) => {
    const row = s.$(`[data-mu-mod="${m.id}"]`);
    if (!row) return;
    const nm = row.querySelector('.mu-mod-name');
    if (nm) nm.textContent = m.name || 'Модуль без названия';
  };
  s.$$('[data-mu-mname]').forEach((inp) => inp.oninput = () => { const m = modOf(inp.dataset.muMname); if (m) { m.name = inp.value; syncRow(m); } });
  s.$$('[data-mu-mnote]').forEach((inp) => inp.oninput = () => { const m = modOf(inp.dataset.muMnote); if (m) m.comment = inp.value; });
  // Модель модуля (пользователь 01.10.2026: «В модули добавляем марку и
  // модель», затем «Заместо марки оставляем модель»).
  s.$$('[data-mu-mmodel]').forEach((inp) => inp.oninput = () => { const m = modOf(inp.dataset.muMmodel); if (m) m.model = inp.value; });
  // Количество таких агрегатов в линии (пользователь 01.10.2026: «Надо
  // добавить количество таких агрегатов в модулях. рядом с моделью»).
  s.$$('[data-mu-mqty]').forEach((inp) => bindNumField(inp, (v) => { const m = modOf(inp.dataset.muMqty); if (m) m.qty = v; }, 'int'));
  s.$$('[data-mu-mxlabel]').forEach((inp) => inp.oninput = () => { const f = modField(inp.dataset.muMxlabel); if (f) f.label = inp.value; });
  s.$$('[data-mu-mxvalue]').forEach((inp) => inp.oninput = () => { const f = modField(inp.dataset.muMxvalue); if (f) f.value = inp.value; });
  s.$$('[data-mu-mxdel]').forEach((b) => b.onclick = () => {
    const [mid, fid] = b.dataset.muMxdel.split('|');
    const m = modOf(mid);
    if (m) m.extra = (m.extra || []).filter((f) => f.id !== fid);
    ctx.render();
  });
  s.$$('[data-mu-mxadd]').forEach((b) => b.onclick = async () => {
    const m = modOf(b.dataset.muMxadd);
    if (!m) return;
    const f = { id: `mf-${Date.now().toString(36)}-${fieldSeq++}`, label: '', value: '' };
    m.extra = [...(m.extra || []), f];
    await ctx.render();
    const inp = s.$(`[data-mu-mxlabel="${m.id}|${f.id}"]`);
    if (inp) inp.focus();
  });
  s.$$('[data-mu-mdel]').forEach((b) => b.onclick = async () => {
    const m = modOf(b.dataset.muMdel);
    if (!m) return;
    // Пустой модуль убирается молча, заполненный — с вопросом: в нём могли
    // быть записаны сведения, которые жалко потерять случайным щелчком.
    const filled = [m.name, m.model, m.qty, m.comment].some((x) => String(x || '').trim()) || (m.extra || []).length;
    if (filled) {
      const ok = await ctx.host.confirm({ title: 'Убрать модуль', text: `Модуль «${m.name || 'без названия'}» уберётся вместе с комментарием и своими полями.`, okLabel: 'Убрать', danger: true });
      if (!ok) return;
    }
    unit.modules = (unit.modules || []).filter((x) => x.id !== m.id);
    ctx.render();
  });
  const madd = s.$('[data-mu-madd]');
  if (madd) madd.onclick = async () => {
    const m = { id: `mm-${Date.now().toString(36)}-${fieldSeq++}`, name: '', model: '', qty: '', comment: '', extra: [] };
    unit.modules = [...(unit.modules || []), m];
    opened.add(m.id);
    await ctx.render();
    const inp = s.$(`[data-mu-mname="${m.id}"]`);
    if (inp) inp.focus();
  };

  // --- Фото -----------------------------------------------------------------

  const padd = s.$('[data-mu-photo-add]');
  if (padd) padd.onclick = async () => {
    const file = await pickFile('image/*');
    if (!file) return;
    if (isFileTooLarge(file)) {
      ctx.toast(`Файл слишком большой (максимум ${MAX_DOC_FILE_MB} МБ)`, 'warn');
      return;
    }
    addPhotoFile(oi, unit.id, await attachedFileFrom(file));
    ctx.render();
    ctx.toast('Фото загружено: ' + file.name, 'ok');
  };

  // Фото открывается в общем просмотрщике — с лентой, зумом и поворотом, как
  // у литер. Номер страницы — сквозной по всем снимкам ОИ.
  s.$$('[data-mu-photo]').forEach((b) => b.onclick = () => {
    const i = +b.dataset.muPhoto;
    const at = photoPages(oi).findIndex((p) => p.cat === unit.id && p.i === i);
    openPhotoInPlace(ctx, oi.id, at + 1);
  });
}
