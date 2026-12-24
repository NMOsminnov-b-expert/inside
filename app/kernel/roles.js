/* Роль в макете: какие разделы видит, с чего начинает и что может в карточке.
   Состав — как в E-state (navigation.ts и права сервера); меняется там — менять и здесь. */
import { session, ROLES } from './session.js';
import { MENU_HREF, INSPECTIONS_HREF, OSMOTR_HREF } from './router.js';

const REG = ['oc-estate', 'oc-vehicle', 'oc-mech'];
// Разделы, которые в E-state видят все, кроме осмотрщика, оператора и регионала
const COMMON = ['cod', 'cod-reports', 'inst', 'docs', 'photos', 'notes', 'archive', 'stats', 'upvs'];
const ALL = [...REG, 'insp', 'insp-field', 'scans', ...COMMON, 'distribution', 'approaches', 'dict', 'users', 'positions', 'bug-reports'];
const VIEW = {
  admin: { nav: ALL, edit: true, del: true, status: true, docs: true, visits: true },
  codChief: { nav: [...REG, 'insp', 'scans', ...COMMON, 'distribution'], edit: false, del: false, status: false, docs: false },
  cod: { nav: [...REG, 'insp', 'scans', ...COMMON], edit: true, del: false, status: true, docs: true },
  op: { nav: ['oc-estate', 'oc-vehicle', 'notes'], edit: true, del: false, status: true, docs: false },
  rm: { nav: ['insp', 'docs'], home: INSPECTIONS_HREF, visits: true, edit: false, del: false, status: false, docs: false },
  insp: { nav: ['insp-field', ...REG, 'docs'], home: OSMOTR_HREF, edit: false, del: false, status: false, docs: true },
  appr: { nav: [...REG, ...COMMON], edit: true, del: false, status: true, docs: true },
  reviewer: { nav: [...REG, ...COMMON], edit: false, del: false, status: false, docs: false },
  lawyer: { nav: [...REG, ...COMMON], edit: false, del: false, status: false, docs: false },
  gov: { nav: [...REG, ...COMMON], edit: false, del: false, status: false, docs: false },
};
const TONE = { admin: 'rose', codChief: 'violet', op: 'amber', reviewer: 'slate', lawyer: 'slate', cod: 'blue', rm: 'violet', insp: 'teal', appr: 'green', gov: 'slate' };
const DOES = {
  admin: 'всё: карточки, удаление, справочники, пользователи',
  cod: 'заводит и правит карточки, ведёт статусы, разбирает сканы; осмотры только смотрит',
  codChief: 'следит за сбором документов и распределяет карточки между людьми; осмотры только смотрит',
  op: 'вводит данные по своим карточкам и передаёт их дальше',
  reviewer: 'смотрит карточки, документы и сводки; ничего не правит',
  lawyer: 'смотрит карточки и документы; ничего не правит',
  rm: 'назначает и планирует выезды; карточки только смотрит',
  insp: 'осматривает на месте: поля, снимки, документы',
  appr: 'заводит и правит карточки, ведёт оценку',
  gov: 'только смотрит карточки и документы',
};

// «Любая роль» прежнего макета — те же права, что у администратора.
export const roleKey = () => (VIEW[session.state.role] ? session.state.role : 'admin');
export const roleName = (key = roleKey()) => ROLES.find((r) => r.key === key).label;
export const roleTone = (key) => TONE[key];
export const roleDoes = (key = roleKey()) => DOES[key];
export const roleKeys = () => Object.keys(VIEW);
export const rights = () => VIEW[roleKey()];
export const seesSection = (nav) => rights().nav.includes(nav);
// Свои входящие, свои обращения и «Обзор» телефона открыты каждому — пункта меню у них нет
export const seesRoute = ({ section, query }) => ['inbox', 'work'].includes(section) || (section === 'bug-reports' && !!query.mine) || seesSection(section === 'cod' && query.view ? 'cod-reports' : section === 'inst' ? 'cod' : section === 'dict' ? 'approaches' : section);
export const homeOf = (key = roleKey()) => VIEW[key].home || MENU_HREF;

export function restoreRole() {
  let saved = '';
  try { saved = localStorage.getItem('ns-role') || ''; } catch { /* приватный режим */ }
  session.set({ role: VIEW[saved] ? saved : 'admin' });
}

export function switchRole(key) {
  try { localStorage.setItem('ns-role', key); } catch { /* приватный режим */ }
  session.set({ role: key });
  const to = homeOf(key);
  if (location.hash === to) window.dispatchEvent(new HashChangeEvent('hashchange')); else location.hash = to;
}
