/* Телефонный каркас E-state для всех экранов макета: шапка, нижняя панель, «Меню».
   Разметка и вид — из набора (app/kit/phone.js, phone.css). У осмотрщика каркас свой — pages/osmotr. */
import { icon, tabBarHTML } from '../kit/phone.js';
import { esc } from '../kernel/dom.js';
import { session } from '../kernel/session.js';
import { roleKey, roleName, seesSection } from '../kernel/roles.js';
import { ensureStyle } from '../kernel/css.js';
import { pickRole } from './viewAs.js';

const PHONE = matchMedia('(max-width: 767px)');
const HOME = { rm: ['Осмотры', 'report', '#/inspections'], cod: ['Проверка', 'report', '#/'], codChief: ['Проверка', 'report', '#/'], op: ['Карточки', 'estate', '#/'], appr: ['Оценка', 'estate', '#/'], reviewer: ['Проверка', 'report', '#/'], admin: ['Реестр', 'home', '#/'], insp: ['Выезды', 'home', '#/osmotr'] };
const GROUPS = [
  ['Имущество', 'blue', [['oc-estate', 'home', 'blue'], ['oc-vehicle', 'vehicle', 'indigo'], ['oc-mech', 'mech', 'orange']]],
  ['Работа', 'green', [['insp', 'report', 'green'], ['scans', 'doc', 'indigo'], ['docs', 'doc', 'amber'], ['photos', 'photo', 'pink'], ['stats', 'stats', 'green'], ['users', 'contact', 'indigo']]],
  // В E-state эти разделы только на компьютере; в макете до них нужно добраться и с телефона
  ['Только на компьютере', 'slate', [['cod', 'estate', 'violet'], ['cod-reports', 'report', 'violet'], ['inst', 'estate', 'slate'], ['archive', 'doc', 'slate'], ['distribution', 'route', 'blue'], ['upvs', 'book', 'amber'], ['approaches', 'stats', 'amber'], ['dict', 'book', 'slate'], ['positions', 'contact', 'indigo'], ['bug-reports', 'alert', 'rose']]],
];
const TAB_ICONS = { 'st-overview': 'menu', 'st-estate': 'home', 'st-vehicle': 'vehicle', 'st-mechanisms': 'mech', docs: 'doc', photo: 'photo', notes: 'notes', audit: 'clock', items: 'land' };
const main = () => document.querySelector('.main');
const navItem = (key) => document.querySelector(`.nav-item[data-nav="${key}"]`);
const label = (key) => navItem(key)?.querySelector('.nav-label')?.textContent || '';

let tabs = null, menuOpen = false, title = '', depth = 0, tag = '';
// Телефонный вид — только у экрана осмотрщика; остальные экраны на узком экране — как на компьютере.
let installed = false;
export const isPhone = () => installed && PHONE.matches && document.body.dataset.page !== 'osmotr';

/** Свои вкладки экрана внизу (разделы «Статистики»), как shellStore.cardTabs в E-state */
export function setPhoneTabs(next) { tabs = next; paint(); }

const active = () => {
  const h = location.hash;
  if (menuOpen) return 'menu';
  if (h.startsWith('#/work')) return 'work';
  if (h.startsWith('#/notes')) return 'notes';
  const home = (HOME[roleKey()] || HOME.admin)[2];
  return home === '#/' ? (/^#?\/?(\?|$)/.test(h.replace('#/', '')) ? 'role' : '') : h.startsWith(home) ? 'role' : '';
};
const initials = () => (session.state.person || '').split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '·';
const chev = '<svg class="mlx-chev" width="8" height="14" viewBox="0 0 8 14" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m1 1 6 6-6 6"/></svg>';

function menuHTML() {
  let i = 0;
  const row = (attr, name, text, tone) => `<button type="button" class="mlx-row" style="--i:${i += 1}" ${attr}><span class="mlx-icon sm" data-tone="${tone}">${icon(name)}</span><span class="mlx-row-label">${esc(text)}</span>${chev}</button>`;
  return `<div class="mlx" role="dialog" aria-label="Основные разделы"><div class="mlx-back" data-ph-menu></div><div class="mlx-body"><header class="mlx-head"><h2>Меню</h2></header>
    <div class="mlx-panel mlx-list"><button type="button" class="mlx-row mlx-me" data-ph-role style="--i:0"><span class="mlx-avatar" aria-hidden="true">${esc(initials())}</span><span class="mlx-me-txt"><b>${esc(session.state.person || '')}</b><small>${esc(roleName())} · сменить роль</small></span>${chev}</button>
      ${row('data-ph-go="#/inbox"', 'bell', 'Входящие', 'blue')}${row('data-ph-go="#/bug-reports?mine=1"', 'alert', 'Мои обращения', 'rose')}${row('data-ns-theme', 'over', 'Сменить тему', 'slate')}</div>
    ${GROUPS.map(([name, tone, items]) => {
    const rows = items.filter(([key]) => seesSection(key) && navItem(key) && !navItem(key).hidden).map(([key, ico, t]) => row(`data-ph-nav="${key}"`, ico, label(key), t)).join('');
    return rows ? `<section class="mlx-group"><h3 class="mlx-h">${name}</h3><div class="mlx-panel mlx-list" data-tone="${tone}">${rows}</div></section>` : '';
  }).join('')}
    <div class="mlx-version">E-state · макет</div></div></div>`;
}

function headHTML(root) {
  const h = location.hash;
  const views = document.querySelector('#content :is([data-pho-pview],[data-docs-pview],[data-inbox-pview])');
  const filters = document.querySelector('#content [data-m-filters]');
  const btn = (attr, name, text) => `<button type="button" class="micon" ${attr} aria-label="${text}">${icon(name, 20)}</button>`;
  return `${root ? '' : `<button type="button" class="micon mback mback-cap" data-ph-back aria-label="Назад">${icon('back', 20)}</button>`}
    <div class="mtop-titles">${root ? `<h1 class="mtop-title">${esc(title)}</h1>` : `<b class="mtop-stuck" aria-hidden="true">${esc(title)}</b>`}</div>
    <div class="mtop-acts">${btn('data-ph-search', 'search', 'Поиск')}${root ? btn('data-ph-go="#/inbox"', 'bell', 'Входящие') : ''}${views ? btn('data-ph-view', 'menu', 'Вид') : ''}${filters ? btn('data-ph-filters', 'filter', 'Фильтры') : ''}
      ${h.startsWith('#/stats') ? btn('data-ph-press="[data-st-reload]"', 'clock', 'Обновить') + btn('data-ph-press="[data-st-show]"', 'route', 'Режим показа') : ''}</div>`;
}

let drawn = '';
function paint() {
  const el = main();
  if (!el) return;
  const on = isPhone();
  document.documentElement.classList.toggle('ns-phone', on);
  el.classList.toggle('mshell', on);
  el.classList.toggle('sections-open', on && menuOpen);
  if (!on) { el.querySelectorAll('[data-ph]').forEach((n) => n.remove()); drawn = ''; menuOpen = false; return; }
  const at = active(), root = !!at || depth < 2 && !tabs && at !== '';
  const home = HOME[roleKey()] || HOME.admin;
  const bar = tabs && !menuOpen
    ? tabBarHTML([...tabs.items.map((x) => ({ key: x.key, label: x.label, icon: TAB_ICONS[x.icon || x.key] || 'doc', href: '#' })), { key: 'more', label: 'Ещё', icon: 'more', href: '#' }], tabs.active, { card: true, label: 'Разделы экрана' })
    : tabBarHTML([{ key: 'work', label: 'Обзор', icon: 'over', href: '#/work' }, { key: 'role', label: home[0], icon: home[1], href: home[2] }, { key: 'notes', label: 'Заметки', icon: 'notes', href: '#/notes' }, { key: 'menu', label: 'Меню', icon: 'menu', href: '#' }].filter((x) => x.key !== 'notes' || seesSection('notes')), at);
  const html = `<header class="mtop" data-ph>${headHTML(root)}</header>|${root ? '' : `<h1 class="mtop-title mtop-big" data-ph>${esc(title)}</h1>`}|${bar.replace('<nav ', `<nav data-ph${at || tabs ? '' : ' data-none'} `)}|${menuOpen ? menuHTML().replace('<div class="mlx"', '<div data-ph class="mlx"') : ''}`;
  if (html === drawn) return;
  drawn = html;
  el.querySelectorAll(':scope > [data-ph]').forEach((n) => n.remove());
  const [head, big, nav, menu] = html.split('|');
  el.querySelector('.main-row').insertAdjacentHTML('beforebegin', head + big);
  el.insertAdjacentHTML('beforeend', nav + menu);
  document.documentElement.style.setProperty('--mtop-h', `${el.querySelector('.mtop').offsetHeight}px`);
}

/** Шапка макета сменилась — телефонная повторяет её последнюю крошку */
export function phoneTitle(crumbs) {
  title = crumbs.length ? crumbs[crumbs.length - 1].label : 'E-state';
  depth = crumbs.length;
  paint();
}

export function installPhoneShell() {
  installed = true;
  ensureStyle('./app/kit/phone.css');
  ensureStyle('./app/shell/phoneShell.css');
  const close = () => { menuOpen = false; paint(); };
  document.addEventListener('click', (e) => {
    if (!isPhone() || !(e.target instanceof Element)) return;
    const hit = (s) => e.target.closest(`.main > [data-ph] ${s}, .main > [data-ph]${s}`);
    const tab = hit('.mtab');
    if (tab) {
      const list = [...tab.parentElement.querySelectorAll('.mtab')], i = list.indexOf(tab);
      if (tabs && !menuOpen) {
        e.preventDefault();
        const it = tabs.items[i];
        document.querySelector(it ? (tabs.segSel || '.mshell .pc-segs [data-pc-seg="%"]').replace('%', it.key) : tabs.moreSel || '.mshell .pc [data-pc-more]')?.click();
      } else if (i === list.length - 1) { e.preventDefault(); menuOpen = !menuOpen; paint(); } else if (menuOpen) close();
      return;
    }
    const go = hit('[data-ph-go]');
    if (go) { close(); location.hash = go.dataset.phGo; return; }
    const nav = hit('[data-ph-nav]');
    if (nav) { close(); navItem(nav.dataset.phNav).click(); return; }
    if (hit('[data-ph-menu]')) { close(); return; }
    const role = hit('[data-ph-role]');
    if (role) { pickRole(role); return; }
    if (hit('[data-ph-back]')) { if (history.length > 1) history.back(); else location.hash = '#/work'; return; }
    if (hit('[data-ph-filters]')) { document.querySelector('#content [data-m-filters]')?.click(); return; }
    const press = hit('[data-ph-press]');
    if (press) { document.querySelector(`#content ${press.dataset.phPress}`)?.click(); return; }
    if (hit('[data-ph-search]')) {
      const box = [...document.querySelectorAll('#content :is([data-locator],[data-search],input[data-q],[data-dc-q],[data-inbox-q],input[type=search])')].find((x) => x.offsetParent);
      if (box) { box.scrollIntoView({ block: 'center' }); box.focus(); } else document.querySelector('.goto-in input, [data-goto]')?.focus();
      return;
    }
    const view = hit('[data-ph-view]');
    if (view) {
      const all = [...document.querySelectorAll('#content :is([data-pho-pview],[data-docs-pview],[data-inbox-pview])')];
      all[(all.findIndex((b) => b.getAttribute('aria-selected') === 'true') + 1) % all.length]?.click();
    }
  }, true);
  window.addEventListener('hashchange', () => { menuOpen = false; setTimeout(paint, 0); });
  PHONE.addEventListener('change', paint);
  session.subscribe(paint);
  // Кнопки шапки зависят от того, что нарисовал экран
  new MutationObserver(() => { clearTimeout(tag); tag = setTimeout(paint, 60); }).observe(document.getElementById('content'), { childList: true, subtree: true });
  new MutationObserver(paint).observe(document.body, { attributeFilter: ['data-page'] });
  const root = document.documentElement;
  window.addEventListener('scroll', () => { root.classList.toggle('m-under', scrollY > 4); root.classList.toggle('m-scrolled', scrollY > 52); }, { passive: true });
  paint();
}
