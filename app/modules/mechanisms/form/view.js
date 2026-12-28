// Форма «Механизмы и оборудование»: перечень единиц и карточка выбранной.
// Одна на весь проект — в объекте имущества любого типа ОЦ и в ОЦ «Механизмы и
// оборудование» (двери — ../card.js). Разметку вокруг (просмотрщик, шапка ОЦ)
// добавляет тот, кто форму показывает.
//
// Устройство — «перечень и подробная карточка»: сверху таблица единиц техники,
// под ней карточка выбранной единицы (практика stacked master-detail, Oracle
// APEX «Master Detail Forms»). Таблица нужна, чтобы единицы сравнивать и видеть
// итог по количеству и стоимости; подробная карточка — чтобы уместить
// классификацию и параметры, которые в строку таблицы не помещаются.
//
// Параметры единицы берутся из классификатора (data/mechClassifier.js, собран
// из таблицы «Группы движимого имущества»): класс → подгруппа → тип, и у
// подгруппы свой набор основных и дополнительных параметров. Так устроен лист
// «Модель» той же таблицы: три зависимых списка и параметры выбранного типа.
import { dateFieldHTML } from '../../../kit/kernel/dateField.js';
import { esc } from '../../../kernel/dom.js';
import { fmtNum } from '../../../kernel/fmt.js';
import { numText } from '../../../kernel/numField.js';
import { rangeText } from '../../../kernel/rangeField.js';
import { catSearchHTML } from './catSearch.js';
import { devNote } from '../../../kernel/devNote.js';
import { blockNumbers } from '../../../kernel/blockIndex.js';
import { photoFileAt } from '../photos.js';
import { inventoryById, itemDocsOf } from '../../../kernel/inventories.js';
import {
  mechUnits, classNames, classOf, subgroupOf, hasSubgroups, paramsOf, asksCountry,
  unitParam, unitParamUnit, unitTitle, unitClassPath, totalQty, totalCost, hasCost,
  unitPhotoCount, hasLineModules, showsModules,
} from './model.js';
import { MASS, MECH_STATES, MECH_STATE_NOTES, MECH_REPAIR } from '../data/mechFields.js';

// Стоимость — балансовая (уточнение пользователя 17.09.2026). За единицу она
// или за всё количество в строке, по-прежнему не решено.
const COST_NOTE = 'Балансовая стоимость — за единицу или за всё количество в строке, пока '
  + 'не решено. Итог складывает столбец как есть, без умножения на количество.';

const CLASS_NOTE = 'На схеме «Группы движимого имущества» есть класс «Технологическое '
  + '(производственное) оборудование» — станки, технологические линии, печи, насосы. '
  + 'В классификаторе строк по нему нет, поэтому и в списке его нет: параметры для '
  + 'него не заданы.';

// Выбранная единица. Хранится по ОИ: у каждого ОИ своя, и при возврате в
// карточку открывается та, с которой работали.
export function selectedUnit(ctx, oi) {
  const list = mechUnits(oi);
  const sel = (ctx.ui.mechSel || {})[oi.id];
  return list.find((u) => u.id === sel) || list[0] || null;
}

const optionHTML = (value, current) => `<option ${value === current ? 'selected' : ''}>${esc(value)}</option>`;

// Пустой пункт — подсказка, что выбирать. Пока родитель не выбран, список
// заблокирован и говорит, чего ему не хватает (практика каскадных списков).
function selectField({ label, attr, options, value, placeholder, locked, lockedText }) {
  return `<div class="field">
    <label>${label}</label>
    <select class="select" data-mu-${attr} ${locked ? 'disabled' : ''}>
      <option value="">${esc(locked ? lockedText : placeholder)}</option>
      ${options.map((o) => optionHTML(o, value)).join('')}
    </select>
  </div>`;
}

function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

// --- Перечень единиц --------------------------------------------------------

// Экспортируется ради точечного обновления: пока правят поля единицы, таблица
// над ней пересчитывает строку и итог без отрисовки всей карточки.
// Состояние в таблице — коротко, полное — в подсказке: колонка узкая, а
// «Условно пригодное» распирало таблицу состава.
const stateShort = (st) => st.replace('Условно', 'Усл.');

export function unitsTable(ctx, oi, current) {
  const list = mechUnits(oi);

  const rows = list.map((u) => {
    const path = unitClassPath(u);
    const photos = unitPhotoCount(oi, u);
    const on = current && u.id === current.id;
    return `<tr class="mu-row ${on ? 'on' : ''}" data-mu-pick="${u.id}" aria-selected="${on}"
        tabindex="0" title="Открыть карточку единицы">
      <td class="mu-c-name">
        <div class="mu-name mu-clip" title="${esc(unitTitle(u))}">${esc(unitTitle(u))}</div>
        <div class="mu-path mu-clip ${path ? '' : 'mu-path-empty'}" title="${esc(path)}">${esc(path || 'Класс не выбран')}</div>
      </td>
      <td class="mu-c-state">${u.state ? `<span class="mu-state mu-state-${MECH_STATES.indexOf(u.state)}" title="${esc(u.state)}">${esc(stateShort(u.state))}</span>` : '—'}</td>
      <td class="mu-c-num">${esc(u.year || '—')}</td>
      <td class="mu-c-num">${esc(u.qty || '—')}</td>
      <td class="mu-c-num">${String(u.cost || '').trim() ? fmtNum(u.cost) : '—'}</td>
      <td class="mu-c-num">${photos || '—'}</td>
      <td class="mu-c-act"><button class="ax-x mu-del" data-mu-del="${u.id}"
        title="${fromInv(u) ? 'Убрать из карточки — в описи позиция остаётся' : 'Убрать единицу из перечня'}" aria-label="Убрать ${esc(unitTitle(u))}">×</button></td>
    </tr>`;
  }).join('');

  return `<div class="mu-table-wrap">
    <table class="tbl mu-tbl">
      <colgroup><col><col style="width:120px"><col style="width:72px"><col style="width:70px"><col style="width:124px">
        <col style="width:58px"><col style="width:36px"></colgroup>
      <thead><tr>
        <th title="Наименование и классификация">Наименование</th>
        <th>Состояние</th>
        <th class="mu-c-num" title="Год ввода в эксплуатацию">Ввод, г.</th>
        <th class="mu-c-num" title="Количество, шт.">Кол-во</th>
        <th class="mu-c-num" title="Балансовая стоимость, сом">Бал. стоимость</th>
        <th class="mu-c-num">Фото</th>
        <th></th>
      </tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr class="oi-total">
        <td>Итого: ${list.length} ${plural(list.length, 'позиция', 'позиции', 'позиций')}</td>
        <td></td>
        <td></td>
        <td class="mu-c-num">${totalQty(oi)} шт.</td>
        <td class="mu-c-num" title="Сумма балансовой стоимости, сом">${hasCost(oi) ? fmtNum(totalCost(oi)) : '—'}</td>
        <td></td><td></td>
      </tr></tfoot>
    </table>
  </div>`;
}

function listCard(ctx, oi, current, idx) {
  return `<div class="card t-blue" id="q-mech-list">
    <div class="card-head" data-card-toggle>
      <span class="card-idx">${String(idx).padStart(2, '0')}</span>
      <h3>Состав</h3>
      <span class="hint">единицы техники в этом объекте имущества</span>
      <button class="btn btn-primary btn-sm" data-mu-add style="margin-left:auto" title="Добавить единицу техники в состав">+ Добавить ОИ</button>
      <span class="chev" style="margin-left:8px">▾</span>
    </div>
    <div class="card-body-wrap">${groupRow(oi)}${contactsHTML(oi)}${unitsTable(ctx, oi, current)}</div>
  </div>`;
}

// Название списка — то, под чем эта техника числится: название списка, номер
// счёта по бухгалтерскому балансу или материально ответственное лицо
// (уточнение пользователя 17.09.2026). Показывается всегда: список по счёту или
// МОЛ бывает и у одной единицы. Пока не заполнено, ОИ в перечне называется по
// первой единице — это и сказано в подсказке поля.
//
// Пояснение — строкой под подписью, как у комментария единицы: что именно
// вписывать, надо видеть до ввода, а не после наведения.
function groupRow(oi) {
  const list = mechUnits(oi);
  const fallback = list.length ? `${unitTitle(list[0])}${list.length > 1 ? ` (+${list.length - 1})` : ''}` : '';
  return `<div class="mu-group field">
    <label for="mu-group">Название списка</label>
    <span class="mu-hint" id="mu-group-hint">Можно указать номер счёта по бухгалтерскому балансу (ББ)
      или материально ответственное лицо (МОЛ)</span>
    <input class="input" id="mu-group" data-mu-group value="${esc(oi.groupName || '')}"
      aria-describedby="mu-group-hint"
      placeholder="${esc(fallback ? `Если не указано — «${fallback}»` : '')}">
  </div>`;
}

// Контакты — люди на месте, через которых попадают к технике: один набор на
// весь перечень, а не на единицу (заметки пользователя 30.09.2026, ответ «ко
// всему перечню»). Сколько их — заранее неизвестно, поэтому строки
// добавляются по одной («+ Контакт»), как свои поля единицы; в строке только
// три поля, обязательных нет (практика повторяющихся групп: FormAssembly,
// GC Forms «Allowing for multiple entries»). Телефон — type="tel": на планшете
// открывается цифровая клавиатура, формат не навязывается.
function contactsHTML(oi) {
  const list = oi.contacts || [];
  const rows = list.map((c) => `<tr>
      <td><input class="ax-cell" data-mu-cname="${c.id}" value="${esc(c.name)}"
        placeholder="Имя" aria-label="Имя"></td>
      <td><input class="ax-cell" type="tel" inputmode="tel" data-mu-cphone="${c.id}" value="${esc(c.phone)}"
        placeholder="Телефон" aria-label="Телефон"></td>
      <td><input class="ax-cell" data-mu-cnote="${c.id}" value="${esc(c.comment)}"
        placeholder="Должность, иная информация" aria-label="Комментарий: должность, иная информация"></td>
      <td class="mu-c-act"><button class="ax-x mu-del" data-mu-cdel="${c.id}"
        title="Убрать контакт" aria-label="Убрать контакт ${esc(c.name)}">×</button></td>
    </tr>`).join('');

  return `<div class="mu-contacts">
    <div class="mu-contacts-h"><span class="mu-contacts-t">Контакты</span>
      <button type="button" class="btn btn-ghost btn-sm" data-mu-cadd>+ Контакт</button></div>
    ${rows ? `<div class="mu-contacts-wrap"><table class="tbl mu-xtbl mu-ctbl">
      <colgroup><col style="width:30%"><col style="width:24%"><col><col style="width:40px"></colgroup>
      <thead><tr><th>Имя</th><th>Телефон</th><th title="Должность, иная информация">Комментарий</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table></div>` : '<div class="mu-empty">Контактов нет.</div>'}
  </div>`;
}

// --- Карточка единицы -------------------------------------------------------

// Поле параметра по описанию из справочника полей (data/mechFields.js).
//
// Число с единицей измерения — одно слитное поле: число и список единиц в общей
// рамке, подпись одна на оба (практика Filament FusedGroup, UX Collective).
// Единственная единица списком не выбирается — она стоит в подписи через
// запятую, как в остальных карточках макета («Высота, м»).
function fieldHTML(unit, f) {
  const value = unitParam(unit, f.key);
  const id = 'mu-f-' + f.key;
  const one = f.units && f.units.length === 1 ? f.units[0] : '';
  const many = f.units && f.units.length > 1 ? f.units : null;
  const label = esc(f.label + (one ? ', ' + one : ''));

  const control = () => {
    if (f.type === 'select') {
      return `<select class="select" id="${id}" data-mu-f="${esc(f.key)}">
        <option value="">Не выбрано</option>
        ${f.options.map((o) => `<option ${o === value ? 'selected' : ''}>${esc(o)}</option>`).join('')}
      </select>`;
    }
    if (f.type === 'date') {
      return `${dateFieldHTML({ value: value, attrs: `id="${id}" data-mu-f="${esc(f.key)}"`, calendar: true })}`;
    }
    if (f.type === 'checks') return checksHTML(f, value);

    // Числовое поле — общее для всего макета (kernel/numField.js): разряды,
    // запятая и вычисление выражения. `data-num` говорит контроллеру, какая это
    // величина: «int» — штуки, дробной части у них не бывает.
    // Интервал (kernel/rangeField.js) — свободная запись «5-10»: выражений в
    // нём нет, минус означает интервал.
    const numeric = f.type === 'num' || f.type === 'int';
    const ranged = f.type === 'range';
    const kind = f.type === 'int' ? 'int' : 'dec';
    const shown = numeric ? numText(value, kind) : ranged ? rangeText(value) : value;
    const input = `<input class="input ${numeric || ranged ? 'mu-num' : ''}" id="${id}" data-mu-f="${esc(f.key)}"
      ${numeric ? `data-num="${kind}"` : ''}${ranged ? ' data-range placeholder="7,5 или 5-10"' : ''} value="${esc(shown)}">`;

    if (!many) return input;
    const chosen = unitParamUnit(unit, f);
    return `<span class="mu-unit-group">${input}
      <select class="select mu-unit" data-mu-unit="${esc(f.key)}" aria-label="Единица измерения: ${label}">
        ${many.map((u) => `<option ${u === chosen ? 'selected' : ''}>${esc(u)}</option>`).join('')}
      </select></span>`;
  };

  // Флажки — группа с общей подписью (fieldset/legend): подпись относится ко
  // всем флажкам сразу, а не к первому.
  if (f.type === 'checks') {
    return `<fieldset class="field mu-param mu-checks-field">
      <legend class="lbl">${label}</legend>
      ${f.hint ? `<span class="mu-hint">${esc(f.hint)}</span>` : ''}
      ${control()}
    </fieldset>`;
  }

  return `<div class="field mu-param">
    <label for="${id}">${label}</label>
    ${f.hint ? `<span class="mu-hint">${esc(f.hint)}</span>` : ''}
    ${f.type === 'text' && f.cap ? control().replace('<input ', '<input data-cap ') : control()}
  </div>`;
}

// Несколько значений из короткого списка — флажки столбцом, а не выпадающий
// мультивыбор: при пяти вариантах и меньше все они видны сразу, выбор — одним
// нажатием, и сразу понятно, что отметить можно несколько (UX Planet
// «Checkboxes vs multi-select dropdown», правило SSW о списках с флажками).
// Прежнее одиночное значение (строка) читается как отмеченный один вариант.
function checksHTML(f, value) {
  const on = [].concat(value || []);
  return `<div class="mu-checks">${f.options.map((o) => `<label class="mu-check">
      <input type="checkbox" data-mu-check="${esc(f.key)}" value="${esc(o)}" ${on.includes(o) ? 'checked' : ''}>
      <span>${esc(o)}</span></label>`).join('')}</div>`;
}

function classificationHTML(unit) {
  const c = classOf(unit.cls);
  const s = subgroupOf(unit.cls, unit.sub);
  const withSubs = !unit.cls || hasSubgroups(unit.cls);

  return `<div class="mu-sec">
    <div class="sec-h">Классификация${devNote(CLASS_NOTE)}</div>
    ${catSearchHTML()}
    <div class="grid mu-grid-class">
      ${selectField({ label: 'Класс', attr: 'cls', options: classNames(), value: unit.cls, placeholder: 'Выберите класс' })}
      ${withSubs ? selectField({
    label: 'Подгруппа', attr: 'sub', options: c ? c.subgroups.map((x) => x.name) : [], value: unit.sub,
    placeholder: 'Выберите подгруппу', locked: !c, lockedText: 'Сначала выберите класс',
  }) : ''}
      ${withSubs ? selectField({
    label: 'Тип', attr: 'type', options: s ? s.types : [], value: unit.type,
    placeholder: 'Выберите тип', locked: !s, lockedText: 'Сначала выберите подгруппу',
  }) : ''}
    </div>
    ${withSubs ? '' : '<div class="mu-note">У этого класса нет подгрупп и типов — '
      + 'поля заданы на сам класс.</div>'}
  </div>`;
}

function whyNoFields(unit) {
  if (!unit.cls) return 'Выберите класс и подгруппу — здесь появятся параметры этой категории.';
  if (hasSubgroups(unit.cls) && !unit.sub) return 'Выберите подгруппу — здесь появятся параметры этой категории.';
  return 'Для этой категории параметры не заданы — опишите механизм своими полями ниже.';
}

// Наименование, инвентарный номер и основные параметры — одним разделом:
// параметры подняты к наименованию (требование пользователя 17.09.2026), потому
// что по ним механизм и узнают, а год и стоимость — учётные сведения.
// Единица из описи (src — строка описи; карточки из групп осмотрщика, fromInventory.js): наименование, инв.
// номер, количество и балансовая стоимость — как в описи, в карточке только для чтения (ответ пользователя
// 04.12.2026); остальное ЦОД заполняет сам.
const fromInv = (unit) => !!(unit && unit.src && unit.src.invId);
const lockAttr = (unit) => (fromInv(unit) ? ' readonly aria-readonly="true" title="Из описи — не правится в карточке"' : '');
function srcHTML(unit) {
  // Предмет «Нет в описи», взятый ЦОД в карточку (fromInventory.js takeExtra): в описи строки нет — поля правятся.
  if (unit && unit.src && unit.src.extra) {
    const inv = inventoryById(unit.src.extra.invId);
    return `<p class="mu-hint mu-src" data-mu-src>Нет в описи: ${esc(inv ? inv.title : unit.src.extra.invId)}</p>`;
  }
  if (!fromInv(unit)) return '';
  const inv = inventoryById(unit.src.invId);
  const it = inv && inv.items.find((x) => x.id === unit.src.itemId);
  // Документы позиции — сканы, принятые ЦОД к позиции описи (kernel/scanQueue.js, В13): «доки берутся там же на
  // осмотре» (пользователь 04.12.2026).
  const docs = itemDocsOf(unit.src.invId, unit.src.itemId);
  return `<p class="mu-hint mu-src" data-mu-src>Из описи: ${esc(inv ? inv.title : unit.src.invId)}${it ? ` · № ${esc(String(it.no))}` : ''}</p>
    ${docs.length ? `<p class="mu-hint mu-src-docs" data-mu-src-docs>Документы позиции: ${docs.map((d) => esc(d.name + (d.type ? ` (${d.type})` : ''))).join('; ')}</p>` : ''}`;
}

function nameHTML(unit) {
  const { main } = paramsOf(unit);
  const example = unit.type ? `Например: ${unit.type.toLowerCase()}` : 'Например: трансформатор ТМ-400';

  return `<div class="mu-sec">
    <div class="sec-h">Наименование и основные параметры</div>
    ${srcHTML(unit)}
    <div class="grid mu-grid-name">
      <div class="field mu-f-name">
        <label for="mu-name">Наименование</label>
        <input class="input" id="mu-name" data-mu-name value="${esc(unit.name || '')}" placeholder="${esc(example)}"${lockAttr(unit)}>
      </div>
      <div class="field">
        <label for="mu-inv">Инвентарный номер</label>
        <input class="input" id="mu-inv" data-mu-inv value="${esc(unit.inv || '')}"${lockAttr(unit)}>
      </div>
    </div>
    ${main.length ? `<div class="grid g-2 mu-params">${main.map((f) => fieldHTML(unit, f)).join('')}</div>`
    : `<div class="mu-empty">${esc(whyNoFields(unit))}</div>`}
    ${commonHTML(unit)}
  </div>`;
}

// Общее для любой единицы — в основных параметрах, после полей категории
// (заметки пользователя 01.10.2026): страна происхождения, масса, год выпуска,
// год ввода в эксплуатацию, состояние. Раньше страна и годы стояли в учётных
// сведениях.
//
// Под строкой — описание выбранного состояния (таблица пользователя
// 28.10.2026): каким состояние считается, видно на месте, без подсказки.
function commonHTML(unit) {
  const note = MECH_STATE_NOTES[unit.state] || '';
  return `<div class="grid g-2 mu-params mu-common">
    ${asksCountry(unit) ? `<div class="field">
      <label for="mu-country">Страна происхождения</label>
      <input class="input" id="mu-country" data-mu-country value="${esc(unit.country || '')}">
    </div>` : ''}
    ${fieldHTML(unit, MASS)}
    <div class="field">
      <label for="mu-made">Год выпуска</label>
      <input class="input mu-num" id="mu-made" data-mu-made value="${esc(unit.madeYear || '')}"
        inputmode="numeric" maxlength="4" placeholder="ГГГГ">
    </div>
    <div class="field">
      <label for="mu-year">Год ввода в эксплуатацию</label>
      <input class="input mu-num" id="mu-year" data-mu-year value="${esc(unit.year || '')}"
        inputmode="numeric" maxlength="4" placeholder="ГГГГ">
    </div>
    <div class="field">
      <label for="mu-state">Состояние</label>
      <select class="select" id="mu-state" data-mu-state${note ? ' aria-describedby="mu-state-note"' : ''}>
        <option value="">Не выбрано</option>
        ${MECH_STATES.map((o) => `<option ${o === unit.state ? 'selected' : ''} title="${esc(MECH_STATE_NOTES[o])}">${esc(o)}</option>`).join('')}
      </select>
    </div>
  </div>
  ${note ? `<p class="mu-hint mu-state-note" id="mu-state-note" data-mu-state-note><b>${esc(unit.state)}</b> — ${esc(note)}</p>` : ''}`;
}

// Учётные сведения: количество и балансовая стоимость. Год выпуска и год
// ввода в эксплуатацию (разные даты — станок 2015 года могли ввести в 2020-м;
// решение пользователя 30.09.2026) и страна происхождения — с 01.10.2026 в
// основных параметрах (commonHTML).
function accountingHTML(unit) {
  return `<div class="mu-sec">
    <div class="sec-h">Учётные сведения</div>
    <div class="grid mu-grid-general">
      <div class="field">
        <label for="mu-qty">Количество, шт.</label>
        <input class="input mu-num" id="mu-qty" data-mu-qty value="${esc(numText(unit.qty, 'int'))}"
          inputmode="numeric"${lockAttr(unit)}>
      </div>
      <div class="field">
        <label for="mu-cost">Балансовая стоимость, сом${devNote(COST_NOTE)}</label>
        <input class="input mu-num" id="mu-cost" data-mu-cost value="${esc(unit.cost || '')}"
          inputmode="decimal" placeholder="не указана"${lockAttr(unit)}>
      </div>
    </div>
  </div>`;
}

function paramsHTML(unit) {
  const { extra } = paramsOf(unit);
  if (!extra.length) return '';

  return `<div class="mu-sec">
    <div class="sec-h">Дополнительные параметры</div>
    <div class="grid g-2 mu-params">${extra.map((f) => fieldHTML(unit, f)).join('')}</div>
  </div>`;
}

// Модули линии — список со сводкой и раскрытием (пользователь 01.10.2026:
// «стоит проработать по ним навигацию... Сейчас это несворачиваемые блоки»).
// Свёрнутый модуль — одна строка: номер, название, модель, количество и
// сколько своих полей; по ней и находят нужный. Раскрывать можно несколько
// сразу, «Развернуть все / Свернуть все» — в заголовке раздела (практика
// аккордеона: LogRocket «Accordion UI design», Eleken «Accordion UI»).
// Вид — как у списка модулей ТС: правило макета сильнее чужой статьи.
// Новый модуль раскрыт сразу, курсор — в его названии.
//
// open — множество раскрытых модулей (ctx.ui, на время работы с карточкой).
function modulesHTML(unit, open) {
  if (!showsModules(unit)) return '';
  const mods = unit.modules || [];
  const stray = !hasLineModules(unit);

  const fieldRows = (m) => (m.extra || []).map((f) => `<tr>
      <td><input class="ax-cell" data-mu-mxlabel="${m.id}|${f.id}" value="${esc(f.label)}"
        placeholder="Название поля" aria-label="Название поля"></td>
      <td><input class="ax-cell" data-mu-mxvalue="${m.id}|${f.id}" value="${esc(f.value)}"
        placeholder="Значение" aria-label="Значение поля"></td>
      <td class="mu-c-act"><button class="ax-x mu-del" data-mu-mxdel="${m.id}|${f.id}"
        title="Убрать поле" aria-label="Убрать поле">×</button></td>
    </tr>`).join('');

  const summary = (m) => {
    const n = (m.extra || []).length;
    return [m.model, String(m.qty || '').trim() ? `${numText(m.qty, 'int')} шт.` : '', n ? `своих полей ${n}` : '']
      .filter(Boolean).join(' · ');
  };

  const tones = modTones(mods);
  const item = (m, i) => {
    const on = open.has(m.id);
    return `<section class="mu-mod ${on ? 'open' : ''}" data-mu-mod="${m.id}" style="${tones.get(m.id)}">
      <div class="mu-mod-row">
        <button type="button" class="mu-mod-toggle" data-mu-mtoggle="${m.id}" aria-expanded="${on}"
          aria-controls="mu-mod-b-${m.id}" title="${on ? 'Свернуть' : 'Развернуть'}">
          <span class="mu-mod-n" aria-hidden="true">${i + 1}</span>
          <span class="mu-mod-name ell">${esc(m.name || 'Модуль без названия')}</span>
          <span class="mu-mod-sum ell">${esc(summary(m))}</span>
          <span class="mu-mod-chev" aria-hidden="true">${on ? '▴' : '▾'}</span>
        </button>
        <button class="ax-x mu-del" data-mu-mdel="${m.id}" title="Убрать модуль"
          aria-label="Убрать модуль ${esc(m.name || String(i + 1))}">×</button>
      </div>
      ${on ? `<div class="mu-mod-b" id="mu-mod-b-${m.id}">
        <div class="grid mu-mod-grid">
          <div class="field">
            <label for="mu-mname-${m.id}">Название</label>
            <input class="input" id="mu-mname-${m.id}" data-mu-mname="${m.id}" value="${esc(m.name || '')}"
              placeholder="Например: экструдер">
          </div>
          <div class="field">
            <label for="mu-mmodel-${m.id}">Модель</label>
            <input class="input" id="mu-mmodel-${m.id}" data-mu-mmodel="${m.id}" value="${esc(m.model || '')}">
          </div>
          <div class="field">
            <label for="mu-mqty-${m.id}" title="Количество таких агрегатов в линии">Количество, шт.</label>
            <input class="input mu-num" id="mu-mqty-${m.id}" data-mu-mqty="${m.id}" value="${esc(numText(m.qty, 'int'))}" inputmode="numeric">
          </div>
        </div>
        <div class="field">
          <label for="mu-mnote-${m.id}">Комментарий</label>
          <span class="mu-hint" id="mu-mnote-hint-${m.id}">Назначение модуля: что он делает в линии, на каком участке стоит, особенности</span>
          <textarea class="input mu-comment" id="mu-mnote-${m.id}" data-mu-mnote="${m.id}" rows="2"
            aria-describedby="mu-mnote-hint-${m.id}">${esc(m.comment || '')}</textarea>
        </div>
        <div class="mu-mod-fh"><span class="mu-mod-ft">Свои поля модуля</span>
          <button class="btn btn-ghost btn-sm" data-mu-mxadd="${m.id}">+ Поле</button></div>
        ${(m.extra || []).length ? `<table class="tbl mu-xtbl">
          <colgroup><col style="width:38%"><col><col style="width:40px"></colgroup>
          <thead><tr><th>Поле</th><th>Значение</th><th></th></tr></thead>
          <tbody>${fieldRows(m)}</tbody>
        </table>` : '<div class="mu-empty">Своих полей нет.</div>'}
      </div>` : ''}
    </section>`;
  };

  const allOpen = mods.length && mods.every((m) => open.has(m.id));
  return `<div class="mu-sec">
    <div class="sec-h">Модули линии${mods.length ? ` <span class="mu-mods-n">${mods.length}</span>` : ''}
      <span class="mu-sec-hint">${stray ? 'у этого типа модулей не бывает — перенесите или уберите' : 'агрегаты в составе линии'}</span>
      ${mods.length > 1 ? `<button class="btn btn-ghost btn-sm" data-mu-mall="${allOpen ? '0' : '1'}">${allOpen ? 'Свернуть все' : 'Развернуть все'}</button>` : ''}
    </div>
    ${mods.length ? `<div class="mu-mods">${mods.map(item).join('')}</div>` : ''}
    ${stray ? '' : '<button type="button" class="mu-madd" data-mu-madd>+ Модуль</button>'}
  </div>`;
}

// Цвет шапки модуля — по хешу его id (пользователь 01.10.2026: «шапку им
// сделай немного цветной. И что бы цвета у них отличались», затем «Давай без
// повторов. Пускай лучше выбирается на основе хешей из приятных цветов в
// стилистике»). Тон держится за модулем: не меняется, когда добавляют или
// убирают соседей. Светлота и насыщенность одни на все — цвета мягкие, как
// остальные тона макета; жёлто-зелёные (грязные на светлом) пропускаются.
// Тон, слишком близкий к занятому в этом списке, сдвигается золотым углом —
// одинаковых шапок в списке нет.
const hashOf = (str) => {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const MOD_HUE_GAP = 26;
const badHue = (h) => h >= 48 && h <= 96;
function modTones(mods) {
  const used = [];
  const out = new Map();
  mods.forEach((m) => {
    let hue = hashOf(m.id) % 360;
    for (let k = 0; k < 24 && (badHue(hue) || used.some((u) => Math.min(Math.abs(u - hue), 360 - Math.abs(u - hue)) < MOD_HUE_GAP)); k++) {
      hue = (hue + 137.5) % 360;
    }
    used.push(hue);
    const h = Math.round(hue);
    out.set(m.id, `--mod-bg:hsl(${h} 62% 95%);--mod-line:hsl(${h} 45% 82%);--mod-ink:hsl(${h} 48% 32%)`);
  });
  return out;
}

// Раскрытые модули единицы — в ctx.ui: на время работы с карточкой.
export function modOpen(ctx, unit) {
  ctx.ui.muModOpen = ctx.ui.muModOpen || {};
  if (!ctx.ui.muModOpen[unit.id]) ctx.ui.muModOpen[unit.id] = new Set();
  return ctx.ui.muModOpen[unit.id];
}

// Свои поля — то, чего нет в справочнике полей, но есть у конкретной единицы:
// код ЕНИ, узел комплекса, особые отметки (конструктор полей из ветки mech).
function extraHTML(unit) {
  const rows = (unit.extra || []).map((f) => `<tr>
      <td><input class="ax-cell" data-mu-xlabel="${f.id}" value="${esc(f.label)}"
        placeholder="Название поля" aria-label="Название поля"></td>
      <td><input class="ax-cell" data-mu-xvalue="${f.id}" value="${esc(f.value)}"
        placeholder="Значение" aria-label="Значение поля"></td>
      <td class="mu-c-act"><button class="ax-x mu-del" data-mu-xdel="${f.id}"
        title="Убрать поле" aria-label="Убрать поле">×</button></td>
    </tr>`).join('');

  return `<div class="mu-sec">
    <div class="sec-h">Свои поля
      <span class="mu-sec-hint">то, чего нет среди полей категории</span>
      <button class="btn btn-ghost btn-sm" data-mu-xadd>+ Поле</button>
    </div>
    ${rows ? `<table class="tbl mu-xtbl">
      <colgroup><col style="width:38%"><col><col style="width:40px"></colgroup>
      <thead><tr><th>Поле</th><th>Значение</th><th></th></tr></thead>
      <tbody>${rows}</tbody>
    </table>` : '<div class="mu-empty">Своих полей нет.</div>'}
  </div>`;
}

// Комментарий — место для сведений, которым не нашлось поля, и для сомнений в
// значении (требование пользователя 17.09.2026). Пояснение стоит под подписью
// строкой, а не подсказкой внутри поля: у свободного текста нет формата, и
// пример в поле читался бы как образец, который надо повторить (практика
// helper text, PatternFly, CFPB).
// При состоянии «В ремонте» комментарий обязателен: в нём — причина ремонта
// (таблица состояний пользователя 28.10.2026).
function commentHTML(unit) {
  const repair = unit.state === MECH_REPAIR;
  return `<div class="mu-sec">
    <div class="sec-h">Комментарий${repair ? ' <i class="req" aria-hidden="true">*</i>' : ''}</div>
    <div class="field mu-comment-field">
      <label for="mu-comment" class="sr-only">Комментарий${repair ? ' — причина ремонта' : ''}</label>
      <span class="mu-hint" id="mu-comment-hint">${repair ? 'Состояние «В ремонте»: укажите причину ремонта.'
    : `Не нашли подходящего поля или сомневаетесь в значении —
        опишите здесь своими словами.`}</span>
      <textarea class="input mu-comment" id="mu-comment" data-mu-comment rows="3"
        aria-describedby="mu-comment-hint"${repair ? ' aria-required="true"' : ''}>${esc(unit.comment || '')}</textarea>
    </div>
  </div>`;
}

function photosHTML(oi, unit) {
  const n = unitPhotoCount(oi, unit);
  const tiles = Array.from({ length: n }, (_, i) => {
    const f = photoFileAt(oi, unit.id, i);
    return `<button class="ph mu-ph" data-mu-photo="${i}" title="Открыть фото ${i + 1} в просмотрщике">${
      f && f.dataUrl ? `<img class="ph-img" src="${esc(f.dataUrl)}" alt="${esc(f.name)}">` : `фото ${i + 1}`}</button>`;
  }).join('');

  return `<div class="mu-sec">
    <div class="sec-h">Фото${n ? ` <span class="mu-sec-hint">${n}</span>` : ''}
      <button class="btn btn-ghost btn-sm" data-mu-photo-add>+ Фото</button>
    </div>
    ${n ? `<div class="ph-row">${tiles}</div>` : '<div class="mu-empty">Фото этой единицы не загружены.</div>'}
  </div>`;
}

function unitCard(ctx, oi, unit, idx) {
  const num = String(idx).padStart(2, '0');

  if (!unit) {
    return `<div class="card t-teal"><div class="card-head"><span class="card-idx">${num}</span>
      <h3>Механизм</h3></div><div class="card-pad"><div class="mu-empty">В составе нет единиц.
      Добавьте первую кнопкой «+ Добавить ОИ».</div></div></div>`;
  }

  const list = mechUnits(oi);
  const pos = list.indexOf(unit) + 1;

  return `<div class="card t-teal" id="q-mech-unit" data-mu-unit="${unit.id}">
    <div class="card-head" data-card-toggle>
      <span class="card-idx">${num}</span>
      <h3 class="mu-title ell">${esc(unitTitle(unit))}</h3>
      ${list.length > 1 ? `<span class="mu-pager">
        <button class="btn btn-ghost btn-sm" data-mu-step="-1" ${pos <= 1 ? 'disabled' : ''}
          title="Предыдущая единица" aria-label="Предыдущая единица">‹</button>
        <span class="mu-pos">${pos} из ${list.length}</span>
        <button class="btn btn-ghost btn-sm" data-mu-step="1" ${pos >= list.length ? 'disabled' : ''}
          title="Следующая единица" aria-label="Следующая единица">›</button>
      </span>` : ''}
      <span class="chev" style="margin-left:${list.length > 1 ? '8px' : 'auto'}">▾</span>
    </div>
    <div class="card-body-wrap"><div class="card-pad">
      ${classificationHTML(unit)}
      ${nameHTML(unit)}
      ${accountingHTML(unit)}
      ${paramsHTML(unit)}
      ${extraHTML(unit)}
      ${modulesHTML(unit, modOpen(ctx, unit))}
      ${commentHTML(unit)}
      ${photosHTML(oi, unit)}
    </div></div>
  </div>`;
}

// Форма целиком. holder — держатель перечня (объект имущества или rec.mech);
// idx — счётчик номеров блоков: у ОЦ перед формой стоит блок сторон, и нумерация
// продолжается с него; без счётчика форма нумерует свои блоки с 01.
export function mechFormHTML(ctx, holder, { idx = blockNumbers(), before = '', after = null } = {}) {
  const unit = selectedUnit(ctx, holder);
  return `<div class="oi-stack mu-stack">
    ${before}
    ${listCard(ctx, holder, unit, idx())}
    ${unitCard(ctx, holder, unit, idx())}
    ${after ? after(idx()) : ''}
  </div>`;
}
