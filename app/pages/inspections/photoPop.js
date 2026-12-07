// Снимок крупно — окно рядом с панелью (не на весь экран), пользователь 07.12.2026: «с возможностью открыть
// фотографию крупно. Люди то фотографируют мелкие цифры издалека».
//
// Миниатюра — кнопка [data-ip-photo] с <img> и подписью data-ip-photo-cap; соседние снимки — кнопки той же группы
// [data-ip-photo-group] (у отчёта дня — утро, пересадки, вечер), между ними — ‹ › и стрелки клавиатуры.
// Увеличение: колесо (к точке под курсором), кнопки − +, двойной щелчок; перетаскивание — мышью; поворот на 90° —
// снимок бывает снят боком; «Вписать» — снимок целиком. Escape или щелчок мимо — закрыть.

const ZMIN = 1;
const ZMAX = 8;
const ROT_SVG = '<svg viewBox="0 0 16 16" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M13 8a5 5 0 1 1-1.5-3.6"/><path d="M13 2.5v2.6h-2.6"/></svg>';

export function bindPhotoPop(scope) {
  let pop = null;
  let items = [];
  let idx = 0;
  let st = { z: 1, rot: 0, tx: 0, ty: 0 };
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

  const els = () => ({ stage: pop.querySelector('[data-pp-stage]'), img: pop.querySelector('[data-pp-img]') });

  // Масштаб «вписать»: снимок целиком в области с учётом поворота.
  const baseScale = () => {
    const { stage, img } = els();
    const w = img.naturalWidth || 1;
    const h = img.naturalHeight || 1;
    const side = st.rot % 180 !== 0;
    return Math.min(stage.clientWidth / (side ? h : w), stage.clientHeight / (side ? w : h));
  };

  const apply = () => {
    if (!pop) return;
    const { img } = els();
    const s = baseScale() * st.z;
    img.style.transform = `translate(-50%, -50%) translate(${st.tx}px, ${st.ty}px) rotate(${st.rot}deg) scale(${s})`;
    pop.querySelector('[data-pp-zoom]').textContent = `${Math.round(st.z * 100)}%`;
    pop.querySelector('[data-pp-stage]').classList.toggle('zoomed', st.z > 1);
  };

  // Увеличение к точке (px от центра области): точка под курсором остаётся на месте.
  const zoomTo = (z, px = 0, py = 0) => {
    const z2 = Math.max(ZMIN, Math.min(ZMAX, z));
    const k = z2 / st.z;
    st.tx = px - (px - st.tx) * k;
    st.ty = py - (py - st.ty) * k;
    st.z = z2;
    if (st.z === 1) { st.tx = 0; st.ty = 0; }
    apply();
  };

  const show = (i) => {
    idx = (i + items.length) % items.length;
    st = { z: 1, rot: 0, tx: 0, ty: 0 };
    const it = items[idx];
    pop.querySelector('[data-pp-cap]').textContent = it.cap;
    pop.querySelector('[data-pp-n]').textContent = items.length > 1 ? `${idx + 1} из ${items.length}` : '';
    const { img } = els();
    img.onload = apply;
    img.src = it.src;
    img.alt = it.cap;
    if (img.complete) apply();
  };

  // Окно — слева от панели, где миниатюра (панель отчёта справа); не хватает места — поверх панели.
  const place = (btn) => {
    const host = btn.closest('aside, section, .ip-detail') || btn;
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
      pop.innerHTML = `<header class="ip-pp-head">
          <b data-pp-cap></b><span class="ip-pp-n" data-pp-n></span>
          <span class="ip-pp-tools">
            <button type="button" class="btn btn-ghost btn-sm" data-pp-prev aria-label="Предыдущий снимок" title="Предыдущий снимок (←)">‹</button>
            <button type="button" class="btn btn-ghost btn-sm" data-pp-next aria-label="Следующий снимок" title="Следующий снимок (→)">›</button>
            <button type="button" class="btn btn-ghost btn-sm" data-pp-out aria-label="Уменьшить" title="Уменьшить (−)">−</button>
            <span class="ip-pp-zoom" data-pp-zoom aria-live="polite">100%</span>
            <button type="button" class="btn btn-ghost btn-sm" data-pp-in aria-label="Увеличить" title="Увеличить (+)">+</button>
            <button type="button" class="btn btn-ghost btn-sm" data-pp-fit title="Снимок целиком (0)">Вписать</button>
            <button type="button" class="btn btn-ghost btn-sm" data-pp-rot aria-label="Повернуть" title="Повернуть на 90° (R)">${ROT_SVG}</button>
            <button type="button" class="btn btn-ghost btn-sm" data-pp-close aria-label="Закрыть" title="Закрыть (Esc)">×</button>
          </span></header>
        <div class="ip-pp-stage" data-pp-stage><img data-pp-img alt="" draggable="false"></div>`;
      document.body.appendChild(pop);
      wire();
      document.addEventListener('keydown', onKey, true);
    }
    opener = btn;
    pop.querySelectorAll('[data-pp-prev], [data-pp-next]').forEach((b) => { b.hidden = items.length < 2; });
    place(btn);
    show(Math.max(0, btns.indexOf(btn)));
    if (first) pop.querySelector('[data-pp-close]').focus();
  };

  function wire() {
    const { stage } = els();
    const center = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2]; };
    pop.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.hasAttribute('data-pp-close')) hide();
      else if (b.hasAttribute('data-pp-prev')) show(idx - 1);
      else if (b.hasAttribute('data-pp-next')) show(idx + 1);
      else if (b.hasAttribute('data-pp-in')) zoomTo(st.z * 1.5);
      else if (b.hasAttribute('data-pp-out')) zoomTo(st.z / 1.5);
      else if (b.hasAttribute('data-pp-fit')) { st.tx = 0; st.ty = 0; zoomTo(1); }
      else if (b.hasAttribute('data-pp-rot')) { st.rot = (st.rot + 90) % 360; st.tx = 0; st.ty = 0; apply(); }
    });
    stage.addEventListener('wheel', (e) => {
      e.preventDefault();
      const [x, y] = center(e);
      zoomTo(st.z * (e.deltaY < 0 ? 1.25 : 0.8), x, y);
    }, { passive: false });
    stage.addEventListener('dblclick', (e) => { const [x, y] = center(e); zoomTo(st.z > 1 ? 1 : 3, x, y); });
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || st.z <= 1) return;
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

  function onKey(e) {
    if (!pop) return;
    const t = e.target;
    if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    const k = e.key;
    if (k === 'Escape') { e.preventDefault(); e.stopPropagation(); hide(); }
    else if (k === 'ArrowLeft' && items.length > 1) { e.preventDefault(); show(idx - 1); }
    else if (k === 'ArrowRight' && items.length > 1) { e.preventDefault(); show(idx + 1); }
    else if (k === '+' || k === '=') { e.preventDefault(); zoomTo(st.z * 1.5); }
    else if (k === '-') { e.preventDefault(); zoomTo(st.z / 1.5); }
    else if (k === '0') { e.preventDefault(); zoomTo(1); }
    else if (k === 'r' || k === 'R' || k === 'к' || k === 'К') { e.preventDefault(); st.rot = (st.rot + 90) % 360; st.tx = 0; st.ty = 0; apply(); }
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
