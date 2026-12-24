/* «Осмотры» по правам роли: выезды ведут регионал и администратор, ЦОД смотрит.
   Действия раздела перечислены здесь — новая кнопка, меняющая выезд, добавляется в список. */
import { session } from '../kernel/session.js';
import { rights } from '../kernel/roles.js';

const at = (names) => names.split(' ').map((n) => `[data-ip-${n}]`).join();
// Кнопки: назначение, маршрут, решения по просьбам, карточка осмотрщика, график.
const ACTIONS = at('f-ok remove relayout ts-pass ts-go early-sync dq-ok dq-no dq-refuse dq-goto dq-add dq-del move-ok move-no move-refuse assign-to assign-fit load-assign route-assign route-add route-skip route-unskip route-home rg rg-ok dl-set ba-remove ba-reassign ba-move ab-add ab-fix ab-del act-add act-del c-save car-save cf-add cf-del cf-open co-add co-x norm-take grid-import imp-apply reason-add reason-del dp-edit cad-new cad-create cad-add cad-edit cad-del cad-close cad-reopen cad-remind rday-set check gcheck all aall acheck adcheck bulk-clear');
// Поля: форма назначения и карточка осмотрщика; поиск, отборы и период остаются.
const FIELDS = at('f-person f-date f-deadline f-note f-oi f-whole f-doc f-inv f-invpart f-invrange co-add c c-radio c-time c-day c-region car car-radio cf cf-radio cfn norm ab profile ba-person ba-date dl-date act plan cfn-req reason-new').split(',')
  .flatMap((s) => [`${s}:is(input,select,textarea)`, `${s} :is(input,select,textarea)`]).join();
const closed = new WeakSet();

export function installVisitRights(root) {
  const off = () => document.body.dataset.page === 'inspections' && !rights().visits;
  const apply = () => {
    const no = off();
    document.body.toggleAttribute('data-no-visits', no);
    root.querySelectorAll(ACTIONS).forEach((el) => el.toggleAttribute('data-role-off', no));
    root.querySelectorAll(FIELDS).forEach((el) => {
      if (no && !el.disabled) { el.disabled = true; closed.add(el); } else if (!no && closed.has(el)) { el.disabled = false; closed.delete(el); }
    });
    root.querySelectorAll('tr[data-ip-row][draggable]').forEach((el) => { el.draggable = !no; });
  };
  let wait = 0;
  const later = () => { if (!wait) wait = requestAnimationFrame(() => { wait = 0; apply(); }); };
  new MutationObserver(later).observe(root, { childList: true, subtree: true });
  session.subscribe(later);
  window.addEventListener('hashchange', later);
}
