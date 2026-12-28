/* Роль в макете: какие разделы видит. Сами роли и подсказки к ним — session.js. */
import { session, ROLES, roleLabel, seesInspectors } from './session.js';
import { MENU_HREF } from './router.js';

const NAV = ['oc-estate', 'oc-vehicle', 'oc-mech', 'insp', 'insp-field', 'scans', 'cod', 'cod-reports', 'inst', 'docs', 'photos', 'notes', 'archive',
  'stats', 'distribution', 'upvs', 'approaches', 'dict', 'users', 'positions', 'bug-reports'];
// Разделы видят все роли; «Осмотры» регионалов — только регионал и администратор (session.js seesInspectors), «Архив» —
// ещё и по учреждениям (shell.js).
const TONE = { any: 'slate', admin: 'rose', codChief: 'violet', op: 'amber', reviewer: 'slate', lawyer: 'slate', cod: 'blue', rm: 'violet', insp: 'teal', appr: 'green', gov: 'slate' };
export const roleKey = () => session.state.role;
export const roleName = (key = roleKey()) => roleLabel(key);
export const roleTone = (key) => TONE[key];
export const roleDoes = (key = roleKey()) => ROLES.find((r) => r.key === key).hint;
export const roleKeys = () => ROLES.map((r) => r.key);
export const seesSection = (nav) => (nav === 'insp' ? seesInspectors() : NAV.includes(nav));
export const navCount = () => NAV.filter(seesSection).length;
// Свои входящие и «Обзор» телефона открыты каждому — пункта меню у них нет
export const seesRoute = ({ section }) => ['inbox', 'work'].includes(section) || seesSection(section);
export const homeOf = () => MENU_HREF;
export const switchRole = (key) => session.set({ role: key });
