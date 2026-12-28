/* Карточка по правам роли. Экраны карточек рисуют все действия, а здесь лишнее
   прячется и поля закрываются — одно место вместо проверок в шести модулях. */
import { session } from '../kernel/session.js';
import { rights } from '../kernel/roles.js';

const FIELDS = 'input:not([type=search]):not([type=radio][name^=um]),select,textarea';
const CLOSED = new WeakSet();

export function installCardRights(root) {
  const apply = () => {
    const card = !!document.body.dataset.module;
    const r = rights();
    const off = (name, on) => document.body.toggleAttribute(name, card && !on);
    off('data-no-edit', r.edit); off('data-no-del', r.del); off('data-no-status', r.status); off('data-no-docs', r.docs);
    root.querySelectorAll('.split .grow').forEach((pane) => pane.querySelectorAll(FIELDS).forEach((el) => {
      if (!r.edit && !el.disabled) { el.disabled = true; CLOSED.add(el); } else if (r.edit && CLOSED.has(el)) { el.disabled = false; CLOSED.delete(el); }
    }));
  };
  let wait = 0;
  const later = () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; apply(); }); };
  new MutationObserver(later).observe(root, { childList: true, subtree: true });
  session.subscribe(later);
  window.addEventListener('hashchange', later);
}
