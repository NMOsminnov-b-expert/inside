// Пилюли переключателей переезжают на новое место, а не появляются на нём сразу
// (пользователь 03.12.2026: «Подобные пилюли пускай ездят а не телепортируются»).
//
// Устройство. Экраны перерисовываются целиком (scope.setHTML), и выбранная
// пилюля после щелчка — уже другой элемент. Поэтому после каждой отрисовки
// («inside:rendered») выбранная пилюля группы сравнивается с прежним местом той
// же группы; если сдвинулась — заливка (псевдоэлемент группы, tokens.css
// «[data-glide]») едет от прежнего места к новому, а сама пилюля до прибытия
// без заливки. Группа — элемент с data-glide="<имя>"; выбранная — прямой
// потомок с .on, aria-pressed, aria-selected или aria-current = true.
// «Меньше движения» в системе — без поездки.

const ACTIVE = ':scope > .on, :scope > [aria-pressed="true"], :scope > [aria-selected="true"], :scope > [aria-current="true"]';
const MS = 300;
const last = new Map();      // имя группы → место выбранной пилюли { x, y, w, h }
// Место пилюли — от самой группы (с её прокруткой), а не от offsetParent: у группы без position им
// оказывался дальний предок, и заливка уезжала за край группы.
const box = (el, group) => {
  const r = el.getBoundingClientRect();
  const g = group.getBoundingClientRect();
  return { x: Math.round(r.left - g.left - group.clientLeft + group.scrollLeft), y: Math.round(r.top - g.top - group.clientTop + group.scrollTop), w: Math.round(r.width), h: Math.round(r.height) };
};
const px = (b) => ({ '--gl-x': b.x + 'px', '--gl-y': b.y + 'px', '--gl-w': b.w + 'px', '--gl-h': b.h + 'px' });
const setVars = (el, vars) => Object.entries(vars).forEach(([k, v]) => el.style.setProperty(k, v));

function slide(group, on, from, to) {
  // Цвета — конечные: при бережной перерисовке (morph) кнопка та же, и её заливка в этот миг ещё плавно
  // проявляется из прозрачной; без перехода читается то, к чему она придёт.
  const off = [...group.children].find((c) => c !== on && c.tagName === on.tagName);
  const read = (el) => { const t = el.style.transition; el.style.transition = 'none'; const cs = getComputedStyle(el);
    const out = { bg: cs.backgroundColor, r: cs.borderRadius, sh: cs.boxShadow, ink: cs.color }; el.style.transition = t; return out; };
  const a = read(on);
  setVars(group, { ...px(from), '--gl-bg': a.bg, '--gl-r': a.r, '--gl-sh': a.sh, '--gl-ink': off ? read(off).ink : a.ink });
  group.classList.add('is-gliding');
  on.classList.add('glide-hold');
  group.getBoundingClientRect();   // прежнее место применено — дальше поездка
  setVars(group, px(to));
  clearTimeout(group.glideTimer);
  group.glideTimer = setTimeout(() => {
    group.classList.remove('is-gliding');
    on.classList.remove('glide-hold');
  }, MS + 30);
}

function onRendered() {
  const seen = new Set();
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-glide]').forEach((group) => {
    const key = group.dataset.glide;
    if (seen.has(key)) return;
    seen.add(key);
    const on = group.querySelector(ACTIVE);
    if (!on || !group.offsetParent) { last.delete(key); return; }
    const to = box(on, group);
    const from = last.get(key);
    last.set(key, to);
    if (still || !from || (from.x === to.x && from.y === to.y && from.w === to.w)) return;
    slide(group, on, from, to);
  });
  [...last.keys()].forEach((k) => { if (!seen.has(k)) last.delete(k); });
}

document.addEventListener('inside:rendered', onRendered);
