/* Экраны E-state внутри макета: роль, стили и шапка — отсюда, сам экран — из app/system/pages. */
import { __css } from './env.js';
import { setCrumbs, setDrawer, updateDrawer, setActiveNav } from '../shell/shell.js';
import { setPhoneTabs } from '../shell/phoneShell.js';
import { roleKey } from '../kernel/roles.js';

// Стили разделов, которых нет в наборе; порядок — как в main.tsx системы
const STYLES = ['kernel/photoAlbum', 'pages/users/users', 'pages/photos/photos', 'pages/notes/notes', 'shell/inbox', 'pages/valuation/valuation', 'shell/responsive', 'shell/mobile-shared'];
const styles = (on) => document.querySelectorAll('link[data-system-style]').forEach((l) => { l.disabled = !on; });

let parts = null;
function load() {
  return (parts ??= (async () => {
    // Данные собираются из карточек макета — когда все виды имущества уже на месте
    const { AUTH, setRole } = await import('./server/index.js');
    const enter = (role) => { setRole(role); localStorage.setItem('inside.auth', JSON.stringify(AUTH)); };
    // Экраны читают вошедшего при загрузке кода, поэтому код — после записи роли
    enter(roleKey());
    for (const f of STYLES) __css(new URL(`./${f}.css`, import.meta.url).href);
    const [mount, store, session, router, lang, layers] = await Promise.all([import('./kernel/mount.js'), import('./shell/shellStore.js'), import('./kernel/session.js'), import('./kernel/router.js'), import('./localization/index.js'), import('./kernel/layers.js')]);
    await lang.localeReady;
    layers.installLayers?.();
    return { ...mount, enter, shellStore: store.shellStore, loadCurrentUser: session.loadCurrentUser, parse: router.parse };
  })());
}

const navOf = (key, query) => (key === 'cod' && query.view ? 'cod-reports' : key);

/** Экран системы в узле макета. Возвращает { onRoute, destroy }, как экраны макета. */
export async function openSystem(root) {
  let role = null, page = null, dead = false, off = () => {};
  styles(true);
  const el = document.createElement('div');
  el.className = 'sys-page';
  root.replaceChildren(el);
  const close = () => { setPhoneTabs(null); off(); page?.destroy(); page = null; el.replaceChildren(); };

  async function show() {
    const { enter, mountScreen, screenKey, shellStore, loadCurrentUser, parse } = await load();
    if (dead) return;
    const route = parse(), key = screenKey(route);
    if (page && page.key === key && role === roleKey()) { page.view.onRoute?.(route); setActiveNav(navOf(shellStore.state.activeNav, route.query)); return; }
    close();
    if (role !== roleKey()) {
      role = roleKey();
      enter(role);
      await loadCurrentUser();
      if (dead) return;
    }
    let crumbs = null, drawer = null, tabs = null, tick = 0;
    const paint = () => {
      const s = shellStore.state;
      if (s.crumbs !== crumbs) { crumbs = s.crumbs; setCrumbs(crumbs); }
      if (s.drawer !== drawer) { drawer = s.drawer; setDrawer(drawer); } else if (s.drawerTick !== tick) updateDrawer();
      tick = s.drawerTick;
      if (s.cardTabs !== tabs) { tabs = s.cardTabs; setPhoneTabs(tabs); }
      setActiveNav(navOf(s.activeNav, parse().query));
    };
    off = shellStore.subscribe(paint);
    const view = await mountScreen(route, el);
    if (dead) { view?.destroy?.(); return; }
    page = { key, view: view || {}, destroy: () => view?.destroy?.() };
    paint();
  }
  await show();
  return { onRoute: show, destroy() { dead = true; close(); styles(false); } };
}
