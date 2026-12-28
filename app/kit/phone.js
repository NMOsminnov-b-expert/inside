// Телефон E-state: каркас и общие элементы экранов. Стили — app/kit/phone.css (собирает tools/kit/sync.mjs).
// Экран — корень .mshell: шапка, полоса разделов, содержимое, нижняя панель, листы снизу.
const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

const line = (body, w = 1.8, box = 24) => ({ body, box, attr: `fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"` });
const solid = (body) => ({ body, box: 24, attr: 'fill="currentColor"' });
const ICONS = {
  search: line('<circle cx="10.5" cy="10.5" r="6.5"/><path d="m15.5 15.5 5 5"/>', 2),
  chat: line('<path d="M5 3.5h14a3 3 0 0 1 3 3v9a3 3 0 0 1-3 3H9L3 22v-4.3a3 3 0 0 1-1-2.2v-9a3 3 0 0 1 3-3ZM7 9h10M7 13h6"/>'),
  bell: line('<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9"/><path d="M10 21a2 2 0 0 0 4 0"/>'),
  more: solid('<circle cx="5" cy="12" r="1.7"/><circle cx="12" cy="12" r="1.7"/><circle cx="19" cy="12" r="1.7"/>'),
  back: line('<path d="m15 6-6 6 6 6"/>', 2.4),
  down: line('<path d="m5 8 5 5 5-5"/>', 2, 20),
  x: line('<path d="m6 6 12 12M18 6 6 18"/>'),
  filter: line('<path d="M3 7h4m6 0h8M3 17h8m6 0h4"/><circle cx="10" cy="7" r="3"/><circle cx="14" cy="17" r="3"/>'),
  over: line('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M8 9.5h8M8 13h8M8 16.5h4.5"/>'),
  home: line('<path d="M3.2 9 10 3.6 16.8 9"/><path d="M5 7.8V16h10V7.8"/><path d="M8.4 16v-4.2h3.2V16"/>', 1.6, 20),
  notes: line('<path d="M4 3.6h12a1.4 1.4 0 0 1 1.4 1.4v7.6a1.4 1.4 0 0 1-1.4 1.4h-4.4l-3.4 2.8v-2.8H4a1.4 1.4 0 0 1-1.4-1.4V5A1.4 1.4 0 0 1 4 3.6Z"/><path d="M5.8 7.2h8.4M5.8 10.2h5.4"/>', 1.6, 20),
  menu: line('<path d="M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z"/>'),
  task: line('<path d="M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h4"/>', 1.7),
  doc: line('<path d="M14 3H6v18h12V7zM14 3v4h4M9 12h6M9 16h6"/>', 1.7),
  photo: line('<path d="M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M16 9h.01"/>', 1.7),
  camera: line('<path d="M3 7h4l2-3h6l2 3h4v13H3zM16 13a4 4 0 1 0-8 0 4 4 0 0 0 8 0"/>', 1.9),
  route: line('<path d="M3 11 21 3l-8 18-2-8z"/>', 1.9),
  cal: line('<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', 1.9),
  report: line('<path d="M9 4h6v3H9zM15 5h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h2M9 14l2 2 4-4"/>', 1.9),
  clock: line('<path d="M12 7v5l3 2M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"/>', 1.9),
  flag: line('<path d="M6 21V4M6 5h11l-2 4 2 4H6"/>', 1.9),
  check: line('<path d="M5 12.5l4.5 4.5L19 7.5"/>', 2.8),
  copy: line('<path d="M9 9h11v11H9zM5 15H4V4h11v1"/>'),
  chev: line('<path d="m9 5 7 7-7 7"/>', 2),
  estate: line('<path d="M4 21V8l8-5 8 5v13M9 21v-6h6v6"/>', 1.9),
  vehicle: line('<path d="M2.6 5.4h8.6v8.4H2.6z"/><path d="M11.2 8.2h3.2l2.8 2.9v2.7h-6"/><circle cx="5.6" cy="14.6" r="1.6"/><circle cx="14" cy="14.6" r="1.6"/>', 1.6, 20),
  mech: line('<path d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>', 1.9),
  book: line('<path d="M4 4h7a3 3 0 0 1 3 3v13a2 2 0 0 0-2-2H4zM20 4h-6M20 4v14h-6"/>'),
  stats: line('<path d="M4 20h16M7 16v-5M11 16V7M15 16v-7M19 16v-3"/>', 1.9),
  land: line('<path d="M12 3 2 8l10 5 10-5zM2 13l10 5 10-5"/>', 1.9),
  phone: line('<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2"/>'),
  mail: line('<path d="M3 6h18v12H3zM3 7l9 6 9-6"/>'),
  plus: line('<path d="M12 5v14M5 12h14"/>', 2),
  trash: line('<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>'),
  alert: line('<path d="M12 3 2 20h20zM12 10v4M12 17h.01"/>', 1.9),
  contact: line('<path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21a8 8 0 0 1 16 0"/>'),
};
export const icon = (name, size = 18) => {
  const i = ICONS[name] || ICONS.doc;
  return `<svg width="${size}" height="${size}" viewBox="0 0 ${i.box} ${i.box}" ${i.attr} aria-hidden="true">${i.body}</svg>`;
};
export const CHEV = '<span class="ps-ch" aria-hidden="true">›</span>';

// --- каркас -----------------------------------------------------------------------------------------------
const count = (n) => (n > 99 ? '99+' : String(n));
/** Кнопки шапки одной плашкой: поиск, чат и «входящие» либо «⋯» с числом новых. */
const actsHTML = ({ inbox = '', unread = 0, more = false }) => `<div class="mtop-acts">
  <button type="button" class="micon msearch" data-ps-search aria-label="Поиск">${icon('search', 20)}</button>
  <button type="button" class="micon" data-ps-chat aria-label="Чаты сотрудников">${icon('chat', 20)}</button>
  ${inbox ? `<a class="micon mbell" href="${esc(inbox)}" aria-label="Входящие${unread ? `, непрочитанных: ${unread}` : ''}">${icon('bell', 20)}${unread ? `<b class="mbell-n" aria-hidden="true">${count(unread)}</b>` : ''}</a>` : ''}
  ${more ? `<button type="button" class="micon mmore" data-ps-sheet="more" aria-haspopup="dialog" aria-label="Действия">${icon('more', 22)}${unread ? `<b class="mbell-n" aria-hidden="true">${count(unread)}</b>` : ''}</button>` : ''}</div>`;
/** Шапка раздела; avatar — инициалы, на «Обзоре». */
export const topHTML = ({ title, avatar = '', ...acts }) => `<header class="mtop"><div class="mtop-titles"><h1 class="mtop-title">${esc(title)}</h1></div>${actsHTML(acts)}${avatar
  ? `<button type="button" class="micon mavatar" data-ps-sheet="more" aria-label="Профиль">${esc(avatar)}</button>` : ''}</header>`;
/** Шапка вложенного экрана: «Назад» и кнопки справа. */
export const backTopHTML = ({ to, label, right = '' }) => `<div class="ps-top"><a class="ps-back" href="${esc(to)}" aria-label="Назад: ${esc(label)}">${icon('back', 19)}<span>${esc(label)}</span></a><span class="ps-mid"></span><span class="ps-right"><button type="button" class="ps-btn ps-search" data-ps-search aria-label="Поиск">${icon('search', 18)}</button>${right}</span></div>`;
/** Переход кнопкой: data-ps-go — адрес; обработчик — у экрана.
 * Полоса разделов под шапкой: [ключ, подпись, адрес]; последняя — «Ещё» листом. */
export const stripHTML = (items, at, moreOn = false) => `<nav class="ps-strip" aria-label="Осмотры">${items.map(([k, label, to]) => `<button type="button" data-ps-go="${esc(to)}" aria-pressed="${k === at}">${esc(label)}</button>`).join('')}<button type="button" data-ps-sheet="strip" aria-haspopup="dialog" aria-pressed="${moreOn}">Ещё${icon('down', 16)}</button></nav>`;
/** Нижняя панель: { key, label, icon, href | sheet, badge, html }. card — вкладки карточки. */
export function tabBarHTML(items, at, { card = false, label = 'Основные разделы' } = {}) {
  const i = Math.max(0, items.findIndex((x) => x.key === at));
  const tab = (x) => {
    const on = x.key === at;
    const inner = `<span class="mtab-ico">${icon(x.icon, 24)}${x.badge ? `<span class="mtab-badge" aria-hidden="true">${count(x.badge)}</span>` : ''}</span><span class="mtab-label">${esc(x.label)}</span>`;
    if (x.html) return x.html;
    if (x.sheet) return `<button type="button" class="mtab" data-ps-sheet="${esc(x.sheet)}" aria-haspopup="dialog">${inner}</button>`;
    return `<a class="mtab${on ? ' active' : ''}" href="${esc(x.href)}"${on ? ' aria-current="page"' : ''}>${inner}</a>`;
  };
  return `<nav class="bnav mtabbar ios${card ? ' card-tabs' : ''}" aria-label="${esc(label)}"><div class="mtab-cap" style="--n:${items.length};--at:${i}"><span class="mtab-drop" aria-hidden="true"></span>${items.map(tab).join('')}</div></nav>`;
}
/** Кнопка спуска вместо вкладки «Фото»: input — поле файла. */
export const shutterHTML = (input) => `<label class="mtab active pp-shutter" title="Снять"><span class="mtab-ico">${icon('camera', 25)}</span><span class="sr-only">Снять</span>${input}</label>`;
/** Лист снизу. Закрывает [data-ps-close] — крестик и фон. */
export const sheetHTML = (title, body, foot = '') => `<div class="msheet-back" data-ps-back><div class="msheet" role="dialog" aria-modal="true" aria-label="${esc(title)}"><div class="msheet-heading"><h2>${esc(title)}</h2><button type="button" class="msheet-close micon" data-ps-close aria-label="Закрыть">${icon('x', 22)}</button></div><div class="msheet-body">${body}</div>${foot}</div></div>`;
export const sheetItems = (items) => `<div class="msheet-group">${items.map((x) => (x.href ? `<a class="msheet-item" href="${esc(x.href)}"${x.on ? ' aria-current="page"' : ''}>` : `<button type="button" class="msheet-item" ${x.attr || ''}>`)
  + `${esc(x.label)}${x.n ? `<span class="msheet-unread">${x.n}</span>` : ''}${x.on ? '<span aria-hidden="true">✓</span>' : ''}${x.href ? '</a>' : '</button>'}`).join('')}</div>`;

// --- группы и строки ----------------------------------------------------------------------------------------
export const headHTML = (label, n = '') => `<h3 class="ps-h">${esc(label)}${n === '' ? '' : `<b>${esc(String(n))}</b>`}</h3>`;
export const groupHTML = (body, cls = '') => `<div class="ps-gl${cls ? ` ${cls}` : ''}">${body}</div>`;
export const tileHTML = (name, tone = 'blue') => `<span class="ps-sq ps-num" style="--c:var(--tone-${tone})">${icon(name, 18)}</span>`;
export const numTileHTML = (n, tone = 'blue') => `<span class="ps-sq ps-num" style="--c:var(--tone-${tone})">${esc(n)}</span>`;
/** Строка: плитка, подпись, пояснения, значение справа. href — ссылка, attr — кнопка, иначе просто строка. */
export function rowHTML({ tile = '', title, subs = [], value = '', tone = '', href = '', attr = '', cls = '', data = '', chev = true }) {
  const inner = `${tile}<span class="ps-tx"><b>${esc(title)}</b>${subs.filter(Boolean).map((x) => (typeof x === 'string' ? `<small>${esc(x)}</small>` : `<small class="${x.cls}">${esc(x.text)}</small>`)).join('')}</span>${value === '' ? '' : `<span class="ps-v iv-num"${tone ? ` style="color:var(--tone-${tone})"` : ''}>${esc(String(value))}</span>`}${chev && (href || attr) ? CHEV : ''}`;
  const c = `ps-r${cls ? ` ${cls}` : ''}`;
  if (href) return `<a class="${c}" href="${esc(href)}" ${data}>${inner}</a>`;
  return attr ? `<button type="button" class="${c}" ${attr}>${inner}</button>` : `<div class="${c}" ${data}>${inner}</div>`;
}
/** Пара «подпись — значение»; длинное значение — под подписью. */
export const pairHTML = (label, value, stack = false) => (stack ? `<div class="ps-r ps-stack"><small>${esc(label)}</small><b>${esc(value)}</b></div>`
  : `<div class="ps-r"><span class="ps-l">${esc(label)}</span><span class="ps-v">${esc(value)}</span></div>`);
/** Действие строкой: «Добавить контакт», «Отсканировать документ». input — поле файла внутри. */
export const actRowHTML = ({ name = 'plus', title, attr = '', input = '' }) => {
  const inner = `<span class="ps-sq" aria-hidden="true">${icon(name, 18)}</span><span class="ps-tx"><b>${esc(title)}</b></span>${input}`;
  return input ? `<label class="ps-r iv-act">${inner}</label>` : `<button type="button" class="ps-r iv-act" ${attr}>${inner}</button>`;
};
export function ringHTML(n, m, tone = 'blue') {
  const len = 2 * Math.PI * 11;
  const part = m > 0 ? Math.max(0, Math.min(1, n / m)) : 0;
  return `<svg class="ps-ring" data-tone="${tone}" viewBox="0 0 28 28" aria-hidden="true"><circle cx="14" cy="14" r="11"/>${part ? `<circle class="ps-ring-on" cx="14" cy="14" r="11" stroke-dasharray="${(len * part).toFixed(1)} ${len.toFixed(1)}"/>` : ''}</svg>`;
}
/** Точка на линии дел: '' — впереди, now — сейчас, ok — сделано. */
export const nodeHTML = (mark, state = '') => `<span class="ps-node${state ? ` ${state}` : ''}" aria-hidden="true">${state === 'ok' ? icon('check', 18) : mark}</span>`;
export const nowStepHTML = (mark, card) => `<div class="ps-nowstep">${nodeHTML(mark, 'now')}${card}</div>`;
/** Буква литеры: цвет — по букве. */
export const letterColor = (l) => { const i = 'АБВГДЕЖЗИКЛМНОПРСТУФХ'.indexOf(String(l || '').charAt(0).toUpperCase()); return i < 0 ? 0 : i % 7; };
export const letterHTML = (l, cls = 'ps-lb') => `<span class="${cls}" data-item-color="${letterColor(l)}">${esc(l)}</span>`;
/** Переключатель: [ключ, подпись, адрес, число]. */
export const segsHTML = (items, at, label, cls = '') => `<div class="insp-segs${cls ? ` ${cls}` : ''}" role="tablist" aria-label="${esc(label)}">${items.map(([k, l, to, n]) => `<a role="tab" class="insp-seg" href="${esc(to)}" aria-selected="${k === at}">${esc(l)}${n == null ? '' : `<span class="insp-seg-n">${n}</span>`}</a>`).join('')}</div>`;
export const countsHTML = (items) => `<div class="iv-counts">${items.map(([l, n, to]) => `<button type="button" data-ps-go="${esc(to)}"><b>${n}</b>${esc(l)}</button>`).join('')}</div>`;
export const emptyHTML = (text, extra = '') => `<div class="ps-gl"><div class="ps-r"><span class="ps-tx"><b>${esc(text)}</b>${extra}</span></div></div>`;

// --- адрес в строке: улица и дом заголовком, город подписью --------------------------------------------------------
const STREET = /(^|\s)(ул|улица|пр|пр-т|просп|проспект|пер|бул|б-р|мкр|мкрн|ш|тракт|проезд)\.?(\s|$)/i;
export function splitAddress(title) {
  const parts = String(title || '').split(',').map((p) => p.trim()).filter(Boolean);
  const place = [];
  while (parts.length > 1 && !STREET.test(parts[0]) && parts.some((x) => STREET.test(x))) place.push(parts.shift());
  return { street: parts.join(', ').replace(/(^|[\s(])(д|кв|ул|пр|пер|корп|стр|с|г)\. (?=\S)/g, '$1$2.\u00a0'), place: place.map((p) => p.replace(/^г\.\s*/, '')).join(', ') };
}
