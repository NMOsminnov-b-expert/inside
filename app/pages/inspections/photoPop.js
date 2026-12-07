// Снимок крупно — окно рядом с панелью (не на весь экран), пользователь 07.12.2026: «с возможностью открыть
// фотографию крупно. Люди то фотографируют мелкие цифры издалека».
//
// Навигация — как в просмотрщике документов (пользователь 07.12.2026: «навигацию надо сделать как в просмотрщике по
// кнопкам. единообразие»): клавиши — та же таблица KEYMAP (kernel/viewer/keys.js; ← → и PageUp/PageDown — соседний
// снимок, Home/End, + − и 0, P и Ctrl+0 — целиком, W и Ctrl+2 — по ширине, Ctrl+1 — реальный размер, Ctrl+Alt+R и
// Ctrl+Shift+= / − — поворот, Esc); панель — те же группы и значки (kernel/viewer/tools.js, icons.js): «‹ n / N ›»,
// «− 100% +», «по ширине», «целиком», поворот; масштаб — те же шаги (ZOOM_STEPS), 100% — выбранный режим вписывания;
// Ctrl+колесо — масштаб, колесо — прокрутка снимка; перетаскивание — рукой.
//
// Миниатюра — кнопка [data-ip-photo] с <img> и подписью data-ip-photo-cap; соседние снимки — кнопки той же группы
// [data-ip-photo-group] (у отчёта дня — утро, пересадки, вечер).
import { KEYMAP } from '../../kernel/viewer/keys.js';
import { ICON_FIT_WIDTH, ICON_FIT_PAGE, ICON_ROTATE } from '../../kernel/viewer/icons.js';
import { stepZoom, wheelZoom } from '../../kernel/viewer/state.js';

const ZMIN = 40;
const ZMAX = 500;

export function bindPhotoPop(scope) {
  let pop = null;
  let items = [];
  let idx = 0;
  let fit = 'page';                     // режим вписывания: page — целиком, width — по ширине (как у фото в просмотрщике)
  let st = { z: 100, rot: 0, tx: 0, ty: 0 };
  let opener = null;
  let drag = null;

  const hide = () => {
    if (!pop) return;
    pop.remove();
    pop = null;
    document.removeEventListener('keydown', onKey, true);
    if (opener && opener.isConnected) opener.focus();
    opener = null;
  };

  const $ = (sel) => pop.querySelector(sel);

  // Масштаб 100%: снимок по выбранному режиму с учётом поворота.
  const baseScale = () => {
    const stage = $('[data-pp-stage]');
    const img = $('[data-pp-img]');
    const side = st.rot % 180 !== 0;
    const w = (side ? img.naturalHeight : img.naturalWidth) || 1;
    const h = (side ? img.naturalWidth : img.naturalHeight) || 1;
    return fit === 'width' ? stage.clientWidth / w : Math.min(stage.clientWidth / w, stage.clientHeight / h);
  };

  // Сдвиг — в пределах снимка, как прокрутка у просмотрщика (пользователь 07.12.2026: «почему я могу ушуршать
  // там в казахстан? Нет ограничений по прокрутке»): край снимка не отходит от края окна; меньше окна — по центру.
  const clamp = (s) => {
    const stage = $('[data-pp-stage]');
    const img = $('[data-pp-img]');
    const side = st.rot % 180 !== 0;
    const w = ((side ? img.naturalHeight : img.naturalWidth) || 0) * s;
    const h = ((side ? img.naturalWidth : img.naturalHeight) || 0) * s;
    const mx = Math.max(0, (w - stage.clientWidth) / 2);
    const my = Math.max(0, (h - stage.clientHeight) / 2);
    st.tx = Math.max(-mx, Math.min(mx, st.tx));
    st.ty = Math.max(-my, Math.min(my, st.ty));
  };

  const apply = () => {
    if (!pop) return;
    const s = baseScale() * st.z / 100;
    clamp(s);
    $('[data-pp-img]').style.transform = `translate(-50%, -50%) translate(${st.tx}px, ${st.ty}px) rotate(${st.rot}deg) scale(${s})`;
    $('[data-pp-zoom]').textContent = `${Math.round(st.z)}%`;
    pop.querySelectorAll('[data-pp-fit]').forEach((b) => { const on = b.dataset.ppFit === fit; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
  };

  // Масштаб к точке (px от центра области): точка под курсором остаётся на месте.
  const zoomTo = (z, px = 0, py = 0) => {
    const z2 = Math.max(ZMIN, Math.min(ZMAX, z));
    const k = z2 / st.z;
    st.tx = px - (px - st.tx) * k;
    st.ty = py - (py - st.ty) * k;
    st.z = z2;
    apply();
  };
  const setFit = (m) => { fit = m; st.z = 100; st.tx = 0; st.ty = 0; apply(); };
  // Реальный размер — пиксель снимка в пиксель экрана.
  const actualSize = () => { st.tx = 0; st.ty = 0; st.z = Math.max(ZMIN, Math.min(ZMAX, 100 / baseScale())); apply(); };
  const rotate = (deg) => { st.rot = (st.rot + deg + 360) % 360; st.tx = 0; st.ty = 0; apply(); };

  const show = (i) => {
    idx = Math.max(0, Math.min(items.length - 1, i));
    st = { z: 100, rot: 0, tx: 0, ty: 0 };
    const it = items[idx];
    $('[data-pp-cap]').textContent = it.cap;
    $('[data-pp-page]').value = String(idx + 1);
    const img = $('[data-pp-img]');
    img.onload = apply;
    img.src = it.src;
    img.alt = it.cap;
    if (img.complete) apply();
  };

  // Окно — слева от панели, где миниатюра (панель отчёта справа); не хватает места — по центру.
  const place = (btn) => {
    const host = btn.closest('aside, .ip-detail') || btn;
    const r = host.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const room = r.left - 16;
    const w = room >= 420 ? Math.min(860, room - 8) : Math.min(860, vw - 16);
    const h = Math.min(vh - 16, Math.round(w * 0.75) + 52);
    const left = room >= 420 ? r.left - 8 - w : Math.max(8, (vw - w) / 2);
    const top = Math.max(8, Math.min(vh - h - 8, (vh - h) / 2));
    Object.assign(pop.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` });
  };

  const open = (btn) => {
    const group = btn.closest('[data-ip-photo-group]');
    const btns = group ? [...group.querySelectorAll('[data-ip-photo]')] : [btn];
    items = btns.map((b) => ({ src: (b.querySelector('img') || {}).src || '', cap: b.dataset.ipPhotoCap || 'Снимок' })).filter((x) => x.src);
    if (!items.length) return;
    const first = !pop;
    if (first) {
      pop = document.createElement('div');
      pop.className = 'ip-pp';
      pop.setAttribute('role', 'dialog');
      pop.setAttribute('aria-label', 'Снимок крупно');
      document.body.appendChild(pop);
      document.addEventListener('keydown', onKey, true);
    }
    // Группы панели — как у просмотрщика (kernel/viewer/tools.js): листание, масштаб и вписывание, поворот.
    pop.innerHTML = `<header class="ip-pp-head">
        <b class="ip-pp-cap" data-pp-cap></b>
        ${items.length > 1 ? `<div class="tool-group">
          <button type="button" class="tool-btn" data-pp-prev title="Предыдущий (←)" aria-label="Предыдущий">‹</button>
          <input class="page-input" data-pp-page value="1" aria-label="Номер снимка"><span class="muted">/ ${items.length}</span>
          <button type="button" class="tool-btn" data-pp-next title="Следующий (→)" aria-label="Следующий">›</button>
        </div>` : '<input type="hidden" data-pp-page value="1">'}
        <div class="tool-group">
          <button type="button" class="tool-btn" data-pp-zoom-out title="Уменьшить (−)" aria-label="Уменьшить">−</button>
          <span class="zoom-label" data-pp-zoom title="Масштаб; 0 — вернуть 100%">100%</span>
          <button type="button" class="tool-btn" data-pp-zoom-in title="Увеличить (+)" aria-label="Увеличить">+</button>
          <button type="button" class="tool-btn" data-pp-fit="width" title="По ширине (W)" aria-label="По ширине">${ICON_FIT_WIDTH}</button>
          <button type="button" class="tool-btn" data-pp-fit="page" title="Снимок целиком (P)" aria-label="Снимок целиком">${ICON_FIT_PAGE}</button>
        </div>
        <div class="tool-group"><button type="button" class="tool-btn" data-pp-rot title="Повернуть (Ctrl+Alt+R)" aria-label="Повернуть">${ICON_ROTATE}</button></div>
        <div class="tool-group right"><button type="button" class="tool-btn" data-pp-close title="Закрыть (Esc)" aria-label="Закрыть">×</button></div>
      </header>
      <div class="ip-pp-stage" data-pp-stage><img data-pp-img alt="" draggable="false"></div>`;
    wire();
    opener = btn;
    fit = 'page';
    place(btn);
    show(Math.max(0, btns.indexOf(btn)));
    $('[data-pp-close]').focus();
  };

  function wire() {
    const stage = $('[data-pp-stage]');
    const center = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
    pop.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-pp-close')) hide();
      else if (b.hasAttribute('data-pp-prev')) show(idx - 1);
      else if (b.hasAttribute('data-pp-next')) show(idx + 1);
      else if (b.hasAttribute('data-pp-zoom-in')) zoomTo(stepZoom(st.z, 1));
      else if (b.hasAttribute('data-pp-zoom-out')) zoomTo(stepZoom(st.z, -1));
      else if (b.dataset.ppFit) setFit(b.dataset.ppFit);
      else if (b.hasAttribute('data-pp-rot')) rotate(90);
    });
    const page = $('[data-pp-page]');
    page.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      const n = parseInt(page.value, 10);
      if (n) show(n - 1); else page.value = String(idx + 1);
    });
    // Как в просмотрщике: Ctrl+колесо — масштаб, колесо — прокрутка (здесь — сдвиг снимка).
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (e.ctrlKey) { const [x, y] = center(e); zoomTo(wheelZoom(st.z, e.deltaY < 0), x, y); return; }
      st.tx -= e.shiftKey ? e.deltaY : e.deltaX;
      st.ty -= e.shiftKey ? 0 : e.deltaY;
      apply();
    }, { passive: false });
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      drag = { x: e.clientX, y: e.clientY, tx: st.tx, ty: st.ty };
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('drag');
    });
    stage.addEventListener('pointermove', (e) => {
      if (!drag) return;
      st.tx = drag.tx + e.clientX - drag.x;
      st.ty = drag.ty + e.clientY - drag.y;
      apply();
    });
    const end = () => { drag = null; stage.classList.remove('drag'); };
    stage.addEventListener('pointerup', end);
    stage.addEventListener('pointercancel', end);
  }

  // Действия для таблицы клавиш просмотрщика; чего у снимка нет (вкладки, печать, миниатюры…) — клавиша не трогается.
  const ACTIONS = {
    page: (dir) => show(idx + dir),
    jump: (n) => show(n < 0 ? items.length - 1 : n - 1),
    goto: () => { const i = $('[data-pp-page]'); if (i && i.type !== 'hidden') { i.focus(); i.select(); } },
    fit: (m) => setFit(m === 'width' ? 'width' : 'page'),
    actualSize,
    zoom: (d) => zoomTo(stepZoom(st.z, d)),
    zoomReset: () => { st.tx = 0; st.ty = 0; zoomTo(100); },
    rotate,
    escape: hide,
  };
  function onKey(e) {
    if (!pop) return;
    const t = e.target;
    if (t && t.closest && t.closest('input, textarea, select, [contenteditable="true"]')) {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); }
      return;
    }
    const k = KEYMAP.find((x) => !x.doc && x.match(e));
    if (!k) return;
    let used = false;
    const a = new Proxy(ACTIONS, { get: (o, name) => (o[name] ? (...args) => { used = true; return o[name](...args); } : () => {}) });
    k.run(a, e);
    if (used) { e.preventDefault(); e.stopPropagation(); }
  }

  scope.on('click', '[data-ip-photo]', (e, b) => { e.preventDefault(); open(b); });
  const onDown = (e) => { if (pop && !pop.contains(e.target) && !e.target.closest('[data-ip-photo]')) hide(); };
  document.addEventListener('mousedown', onDown, true);
  window.addEventListener('resize', hide);

  return {
    hide,
    destroy() {
      hide();
      document.removeEventListener('mousedown', onDown, true);
      window.removeEventListener('resize', hide);
    },
  };
}
