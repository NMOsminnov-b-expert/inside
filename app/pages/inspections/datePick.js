// Календарь выбора даты при назначении (пользователь 07.12.2026: «при назначении надо как то в календаре отмечать
// рабочий день или нет. Цветами. Возможно, придется делать кастомный календарь под наши задачи»).
//
// Всплывает у поля даты (обычное <input type="date"> — ввод с клавиатуры остаётся, своя кнопка браузера скрыта).
// День окрашен по осмотрщику, выбранному в панели: рабочий, выходной по графику, отсутствие (отпуск, больничный…),
// не работает (до приёма, после увольнения) — workdayOf ядра. Цифра в углу — сколько объектов осмотрщику уже
// назначено на день; рамкой — крайний срок осмотра; прошедшие дни (раньше min поля) не выбираются. Значение дня —
// не только цветом: подпись дня (title, aria-label) называет его словами.
//
// Выбор пишет значение в поле и шлёт input и change — дальше работают обработчики панели, как при ручном вводе.
import { workdayOf, allAssignments, isLive } from '../../kernel/inspections.js';
import { esc } from '../../kernel/dom.js';
import { plural } from '../../kernel/fmt.js';

const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dayD = (iso) => new Date(iso + 'T00:00:00');
const plusDays = (iso, n) => { const d = dayD(iso); d.setDate(d.getDate() + n); return isoOf(d); };
const ddmmyyyy = (iso) => iso.split('-').reverse().join('.');
const WD = ['вс', 'пн', 'вт', 'ср', 'чт', 'пт', 'сб'];

// Вид дня: work — рабочий, off — выходной по графику, away — отсутствие, none — не работает (до приёма, уволен).
// Без осмотрщика графика нет — приглушены только суббота и воскресенье.
function kindOf(person, iso) {
  if (!person) { const w = dayD(iso).getDay(); return w === 0 || w === 6 ? { k: 'off', text: 'выходной' } : { k: '', text: '' }; }
  const w = workdayOf(person, iso);
  if (w.ok) return { k: 'work', text: 'рабочий день' };
  if (w.absence) return { k: 'away', text: w.reason };
  if (/выходной/.test(w.reason)) return { k: 'off', text: w.reason };
  return { k: 'none', text: w.reason };
}

// Сколько объектов осмотрщику назначено по дням (действующие назначения с плановой датой).
function loadOf(person) {
  const by = new Map();
  if (!person) return by;
  allAssignments().forEach((a) => {
    if (a.person !== person || !isLive(a) || !a.plannedAt) return;
    if (!by.has(a.plannedAt)) by.set(a.plannedAt, new Set());
    by.get(a.plannedAt).add(a.typeId + '|' + a.ocId);
  });
  return by;
}

// scope — область страницы (scope.on — делегирование); selector — поля даты; ctx(input) → { person, deadline }.
// Возвращает { hide, destroy }.
export function bindDatePick(scope, { selector, ctx }) {
  let pop = null;
  let input = null;
  let ym = null;           // { y, m } — показанный месяц
  let focus = '';          // день под фокусом клавиатуры
  let info = { person: '', deadline: '' };
  let load = new Map();

  const hide = () => { if (pop) { pop.remove(); pop = null; } input = null; };

  const html = () => {
    const today = isoOf(new Date());
    const min = input.min || '';
    const val = input.value || '';
    const first = new Date(ym.y, ym.m, 1);
    const lead = (first.getDay() + 6) % 7;
    const start = plusDays(isoOf(first), -lead);
    const weeks = [];
    for (let w = 0; w < 6; w++) {
      const row = [];
      for (let i = 0; i < 7; i++) row.push(plusDays(start, w * 7 + i));
      if (w > 3 && dayD(row[0]).getMonth() !== ym.m) break;
      weeks.push(row);
    }
    const cell = (d) => {
      const dt = dayD(d);
      const out = dt.getMonth() !== ym.m;
      const past = !!min && d < min;
      const kd = kindOf(info.person, d);
      const n = (load.get(d) || new Set()).size;
      const dl = info.deadline && d === info.deadline;
      const late = info.deadline && d > info.deadline;
      const label = [`${WD[dt.getDay()]}, ${ddmmyyyy(d)}`, kd.text, n ? `назначено ${n} ${plural(n, 'объект', 'объекта', 'объектов')}` : '',
        dl ? 'крайний срок' : late ? 'позже крайнего срока' : '', past ? 'прошедший день' : ''].filter(Boolean).join(' · ');
      const cls = ['ip-dp-d', kd.k && `k-${kd.k}`, out && 'out', d === today && 'today', d === val && 'sel', dl && 'dl'].filter(Boolean).join(' ');
      return `<td><button type="button" class="${cls}" data-dp-day="${d}" tabindex="${d === focus ? 0 : -1}" ${past ? 'disabled' : ''}
        aria-label="${esc(label)}" title="${esc(label)}" ${d === val ? 'aria-pressed="true"' : ''}>${dt.getDate()}${n ? `<i>${n}</i>` : ''}</button></td>`;
    };
    return `<header>
        <button type="button" class="ip-dp-nav" data-dp-m="-1" aria-label="Предыдущий месяц">‹</button>
        <b>${MONTHS[ym.m]} ${ym.y}</b>
        <button type="button" class="ip-dp-nav" data-dp-m="1" aria-label="Следующий месяц">›</button>
      </header>
      <p class="ip-dp-who">${info.person ? esc(info.person) : 'Осмотрщик не выбран'}</p>
      <table class="ip-dp-grid" role="grid">
        <thead><tr>${['пн', 'вт', 'ср', 'чт', 'пт', 'сб', 'вс'].map((x) => `<th scope="col">${x}</th>`).join('')}</tr></thead>
        <tbody>${weeks.map((w) => `<tr>${w.map(cell).join('')}</tr>`).join('')}</tbody>
      </table>
      <p class="ip-dp-legend">${info.person ? '<span><i class="k-work"></i>рабочий</span><span><i class="k-off"></i>выходной</span><span><i class="k-away"></i>отсутствие</span>' : '<span><i class="k-off"></i>выходной</span>'}${info.deadline ? '<span><i class="k-dl"></i>крайний срок</span>' : ''}${info.person ? '<span><b>2</b> назначено объектов</span>' : ''}</p>`;
  };

  const place = () => {
    if (!pop || !input) return;
    const r = input.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8));
    const below = r.bottom + 4;
    const top = below + h <= window.innerHeight - 8 ? below : Math.max(8, r.top - h - 4);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  };

  const draw = (keepFocus = false) => {
    if (!pop) return;
    pop.innerHTML = html();
    place();
    if (keepFocus) { const b = pop.querySelector(`[data-dp-day="${focus}"]`); if (b) b.focus(); }
  };

  const open = (el) => {
    if (pop && input === el) return;
    hide();
    input = el;
    info = { person: '', deadline: '', ...(ctx(el) || {}) };
    load = loadOf(info.person);
    const base = el.value || (el.min && el.min > isoOf(new Date()) ? el.min : isoOf(new Date()));
    ym = { y: dayD(base).getFullYear(), m: dayD(base).getMonth() };
    focus = base;
    pop = document.createElement('div');
    pop.className = 'ip-dp';
    pop.setAttribute('role', 'dialog');
    pop.setAttribute('aria-label', 'Выбор даты');
    document.body.appendChild(pop);
    pop.addEventListener('mousedown', (e) => e.preventDefault());   // фокус остаётся в поле
    pop.addEventListener('click', onPopClick);
    pop.addEventListener('keydown', onPopKey);
    draw();
  };

  const pick = (d) => {
    const el = input;
    if (!el) return;
    el.value = d;
    hide();
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };

  const month = (k) => {
    const d = new Date(ym.y, ym.m + k, 1);
    ym = { y: d.getFullYear(), m: d.getMonth() };
    focus = isoOf(d);
  };

  function onPopClick(e) {
    const m = e.target.closest('[data-dp-m]');
    if (m) { month(Number(m.dataset.dpM)); draw(); return; }
    const b = e.target.closest('[data-dp-day]');
    if (b && !b.disabled) pick(b.dataset.dpDay);
  }

  function onPopKey(e) {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (e.key === 'Escape') { e.preventDefault(); const el = input; hide(); if (el) el.focus(); return; }
    if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); month(e.key === 'PageUp' ? -1 : 1); draw(true); return; }
    if (!step || !e.target.closest('[data-dp-day]')) return;
    e.preventDefault();
    focus = plusDays(focus, step);
    const d = dayD(focus);
    if (d.getMonth() !== ym.m || d.getFullYear() !== ym.y) ym = { y: d.getFullYear(), m: d.getMonth() };
    draw(true);
  }

  // Щелчок по полю — календарь; Alt+↓ — календарь с фокусом на дне; ручной ввод — календарь следует за значением.
  scope.on('click', selector, (e, el) => open(el));
  scope.on('keydown', selector, (e, el) => {
    if (e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); open(el); draw(true); }
    else if (e.key === 'Escape' && pop) { e.preventDefault(); hide(); }
    else if (e.key === 'Tab') hide();
  });
  scope.on('input', selector, (e, el) => {
    if (!pop || input !== el || !el.value) return;
    const d = dayD(el.value);
    if (Number.isNaN(d.getTime())) return;
    ym = { y: d.getFullYear(), m: d.getMonth() };
    focus = el.value;
    draw();
  });

  const onDown = (e) => { if (pop && !pop.contains(e.target) && e.target !== input) hide(); };
  const onScroll = (e) => { if (pop && !pop.contains(e.target)) hide(); };
  document.addEventListener('mousedown', onDown, true);
  window.addEventListener('scroll', onScroll, true);
  window.addEventListener('resize', hide);

  return {
    hide,
    destroy() {
      hide();
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', hide);
    },
  };
}
