/* «Смотреть как» — контрол E-state. В макете роль видна всегда: ради неё его и открывают. */
import { session } from '../kernel/session.js';
import { esc } from '../kernel/dom.js';
import { glassMenu } from '../kit/index.js';
import { roleKey, roleKeys, roleName, roleTone, roleDoes, navCount, switchRole } from '../kernel/roles.js';

const cap = (s) => s[0].toUpperCase() + s.slice(1);
const EYE = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="2.6"/></svg>';
const CHECK = '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m2.5 6.2 2.3 2.3 4.7-5"/></svg>';

export function viewAsHTML() {
  const now = roleKey();
  return `<div class="head-section head-teal"><div class="head-section-bar"><button type="button" tabindex="-1" class="view-as-title">${EYE.replaceAll('"13"', '"16"')}<b>Смотреть как</b><small>${esc(roleName())}</small></button></div>
    <div class="head-fold"><div><div class="head-fold-body"><div class="view-as-options" role="radiogroup" aria-label="Смотреть как">${roleKeys().map((k) =>
    `<label class="chip chip-${roleTone(k)} view-as-pill${k === now ? ' on' : ''}" title="${esc(roleDoes(k))}"><input type="radio" class="view-as-radio" name="um-role" value="${k}" ${k === now ? 'checked' : ''}><i></i><span class="chip-txt">${esc(roleName(k))}</span>${k === now ? CHECK : ''}</label>`).join('')}</div>
      <p class="view-as-does">${esc(cap(roleDoes()))}. Разделов в меню: ${navCount()}.</p></div></div></div></div>`;
}

export async function pickRole(anchor) {
  // Экран осмотрщика открывается и от администратора — там выбранной считается роль экрана.
  const now = document.querySelector('.om-app') ? 'insp' : roleKey();
  const key = await glassMenu({ anchor, actions: roleKeys().map((k) => ({ key: k, label: cap(roleName(k)), ...(k === now ? { icon: 'M5 12.5 10 17 19 7' } : {}) })) });
  if (key && key !== now) switchRole(key);
}

export function installViewAs(openMenu) {
  const user = document.getElementById('userMenu');
  user.insertAdjacentHTML('beforebegin', '<span class="view-as-chip" role="status"></span>');
  const chip = user.previousElementSibling;
  document.querySelector('.main').insertAdjacentHTML('afterbegin', '<div class="view-as-bar ns-role-bar" role="status"></div>');
  const bar = document.querySelector('.ns-role-bar');
  const paint = () => {
    const own = roleKey() === 'any';
    document.body.dataset.role = roleKey();
    chip.classList.toggle('own', own);
    chip.innerHTML = `<button type="button" class="view-as-open" data-view-as-open title="Сменить роль">${EYE}<span>как: ${esc(roleName())}</span></button>${own ? '' : `<button type="button" data-view-as="any" aria-label="Выйти из режима «Смотреть как»" title="Выйти из режима «Смотреть как»"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>`}`;
    bar.innerHTML = `<span>Вы смотрите как: ${esc(roleName())}</span><button type="button" data-role-pick>Сменить роль</button>`;
    user.querySelector('.avatar').classList.toggle('as', !own);
  };
  document.addEventListener('click', (e) => {
    const el = e.target instanceof Element ? e.target : null;
    const to = el && el.closest('[data-view-as]');
    if (to) {
      const close = user.classList.contains('open') && user.querySelector('[data-pop-close]');
      if (close) close.click();
      switchRole(to.dataset.viewAs);
      return;
    }
    if (el && el.closest('[data-view-as-open]')) { e.stopPropagation(); openMenu(); return; }
    const pick = el && el.closest('[data-role-pick]');
    if (pick) pickRole(pick);
  });
  document.addEventListener('change', (e) => { if (e.target instanceof Element && e.target.matches('input[name="um-role"]')) switchRole(e.target.value); });
  session.subscribe(paint);
  paint();
}
